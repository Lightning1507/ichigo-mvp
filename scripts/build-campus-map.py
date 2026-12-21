"""Build the bundled HUST map from a read-only OpenStreetMap JSON extract."""

import heapq
import json
import math
import sys
from collections import defaultdict
from pathlib import Path


# Building entrance where mapped, otherwise the mapped building or business footprint.
# Values refer to OpenStreetMap node and way IDs from the linked sources in live-data.js.
POINTS = {
    'C1': ('way', 158465672, 'main'),
    'D3': ('way', 136174988, 'nearest'),
    'D9': ('way', 1518312981, 'edge'),
    'B1': ('way', 184021007, 'main'),
    'hanoi-kombo': ('way', 708550660, None),
    'hanoi-hai-yen': ('node', 11186157294, None),
    'hanoi-a15': ('way', 824889327, None),
    'hanoi-popeyes': ('node', 11335544623, None),
    'hanoi-lotteria': ('node', 6224015609, None),
    'hanoi-phu-cuong': ('node', 11015659150, None),
    'hanoi-dung-hanh': ('node', 11672848991, None),
    'hanoi-chuc-thuy': ('pin', (105.8507764, 21.0094505), None),
    # Point published by the verified merchant profile at momo.vn/page/1031940.
    'hanoi-xoi-yen': ('pin', (105.8488312, 21.0007896), None),
    # Public map entries at the full branch addresses in campus-venues.js.
    'hanoi-zin-chicken': ('pin', (105.8488743, 21.0034729), None),
    'hanoi-ga-zon': ('pin', (105.8465267, 21.0001683), None),
    'hanoi-ririmimi': ('pin', (105.8438628, 21.0017531), None),
    'hanoi-my-beo': ('pin', (105.8455119, 20.9978954), None),
    'hanoi-vi-nha': ('pin', (105.8493257, 21.0031968), None),
    'hanoi-kfc-ltn': ('pin', (105.8443584, 21.0026319), None),
    # Pins on the MoMo location pages linked from campus-venues.js.
    'hanoi-nam-phuong': ('pin', (105.8490939, 21.0024168), None),
    'hanoi-bun-duc': ('pin', (105.8474426, 21.0079517), None),
    'hanoi-com-tho-k2': ('pin', (105.849339, 21.001251), None),
    'hanoi-com-tho-tdd': ('pin', (105.845474, 21.0013002), None),
    'hanoi-ba-tam': ('pin', (105.8488083, 21.0024376), None),
    'hanoi-bun-ca-cham': ('pin', (105.8471146, 21.0050240), None),
    'hanoi-co-lien': ('pin', (105.849375, 21.0011764), None),
    'hanoi-hong-dong': ('pin', (105.8467484, 21.0037537), None),
}

WALKABLE = {'steps', 'path', 'footway', 'pedestrian', 'living_street', 'service',
            'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'track', 'corridor'}
MAIN_ROADS = {'primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link'}
FOOT_ONLY = {'footway', 'steps', 'path', 'pedestrian', 'corridor'}
FORBIDDEN = {'no', 'private', 'use_sidepath'}


def distance(a, b):
    # Local tangent plane for this 1–2 km extract. Positions are WGS84 [lon, lat].
    east = (a[0] - b[0]) * 111320 * math.cos(math.radians((a[1] + b[1]) / 2))
    north = (a[1] - b[1]) * 111320
    return math.hypot(east, north)


def accessible(tags):
    foot = tags.get('foot')
    if foot:
        return foot not in FORBIDDEN
    return tags.get('access') not in FORBIDDEN and tags.get('barrier') not in {'wall', 'fence', 'hedge'}


def project(point, a, b):
    scale = math.cos(math.radians(point[1])) ** 2
    dx, dy = b[0] - a[0], b[1] - a[1]
    length = dx * dx * scale + dy * dy
    t = ((point[0] - a[0]) * dx * scale + (point[1] - a[1]) * dy) / length if length else 0
    t = min(1, max(0, t))
    return a[0] + dx * t, a[1] + dy * t


def add_path(graph, a, b, meters, seconds, direction=None):
    if direction != '-1':
        graph[a].append((b, meters, seconds))
    if direction not in {'yes', '1'}:
        graph[b].append((a, meters, seconds))


def path_style(tags):
    if tags.get('highway') == 'steps':
        return 0.75
    if tags.get('highway') in MAIN_ROADS:
        return 1.10
    return 1.25


def nearest_edge(point, edges, coords):
    best = None
    for index, (a, b, tags) in enumerate(edges):
        snapped = project(point, coords[a], coords[b])
        gap = distance(point, snapped)
        # Prefer pedestrian approaches over the centerline of a main road where equally close.
        rank = gap + (9 if tags.get('highway') in MAIN_ROADS else 0)
        if best is None or rank < best[0]:
            best = (rank, gap, index, snapped)
    return best


def routes_from(start, graph):
    times, lengths, previous = {start: 0}, {start: 0}, {}
    queue = [(0, start)]
    while queue:
        seconds, node = heapq.heappop(queue)
        if seconds != times[node]:
            continue
        for neighbor, meters, duration in graph[node]:
            new_time = seconds + duration
            if new_time < times.get(neighbor, math.inf):
                times[neighbor] = new_time
                lengths[neighbor] = lengths[node] + meters
                previous[neighbor] = node
                heapq.heappush(queue, (new_time, neighbor))
    return times, lengths, previous


def geometry(start, target, previous, coords):
    path = [target]
    while path[-1] != start:
        path.append(previous[path[-1]])
    result = []
    for node in reversed(path):
        point = tuple(round(value, 6) for value in coords[node])
        if not result or point != result[-1]:
            result.append(point)
    return result


def basemap(ways, coords):
    features = []
    for way in ways.values():
        tags = way.get('tags', {})
        ids = way.get('nodes', [])
        if not ids or any(node not in coords for node in ids):
            continue
        closed = len(ids) > 3 and ids[0] == ids[-1]
        if tags.get('natural') == 'water' and closed:
            layer = 'water'
        elif tags.get('leisure') in {'park', 'garden', 'pitch'} and closed:
            layer = 'green'
        elif tags.get('building') and closed:
            layer = 'building'
        elif tags.get('highway') in MAIN_ROADS:
            layer = 'main-road'
        elif tags.get('highway') in WALKABLE:
            layer = 'footpath' if tags['highway'] in FOOT_ONLY else 'street'
        else:
            continue
        points = [[round(num, 6) for num in coords[node]] for node in ids]
        polygon = layer in {'water', 'green', 'building'}
        if polygon:
            points = [points]
        properties = {'layer': layer}
        if tags.get('name') and layer in {'main-road', 'street', 'water'}:
            properties['name'] = tags['name']
        features.append({'type': 'Feature', 'properties': properties,
                         'geometry': {'type': 'Polygon' if polygon else 'LineString', 'coordinates': points}})
    rank = ['water', 'green', 'building', 'main-road', 'street', 'footpath']
    features.sort(key=lambda feature: rank.index(feature['properties']['layer']))
    return {'type': 'FeatureCollection', 'features': features}


def export_js(directory, filename, name, value):
    header = '// © OpenStreetMap contributors, ODbL 1.0. Generated by scripts/build-campus-map.py.\n'
    payload = json.dumps(value, ensure_ascii=False, separators=(',', ':'))
    (directory / filename).write_text(f'{header}export const {name} = {payload};\n', encoding='utf-8')


def build(source, directory):
    elements = json.loads(source.read_text(encoding='utf-8'))['elements']
    nodes = {e['id']: e for e in elements if e['type'] == 'node'}
    ways = {e['id']: e for e in elements if e['type'] == 'way'}
    coords = {node: (e['lon'], e['lat']) for node, e in nodes.items()}
    map_data = basemap(ways, coords)
    edges = []
    for way in ways.values():
        tags = way.get('tags', {})
        if tags.get('highway') not in WALKABLE or not accessible(tags):
            continue
        for a, b in zip(way['nodes'], way['nodes'][1:]):
            if a in coords and b in coords and a != b and all(accessible(nodes[n].get('tags', {})) for n in (a, b)):
                edges.append((a, b, tags))

    # Use integer virtual nodes to split segments where a venue joins the walking network.
    graph = defaultdict(list)
    segments = []
    attach = defaultdict(list)
    point_nodes, location_data = {}, {}
    for index, (key, (kind, osm_id, entrance)) in enumerate(POINTS.items(), start=1):
        if kind == 'pin':
            candidates = [osm_id]
        else:
            record = (nodes if kind == 'node' else ways)[osm_id]
            location_nodes = [record] if kind == 'node' else [nodes[n] for n in dict.fromkeys(record['nodes'])]
            candidates = [coords[n['id']] for n in location_nodes if n.get('tags', {}).get('entrance') == 'main'] if entrance == 'main' else []
            if entrance == 'nearest':
                candidates = [coords[n['id']] for n in location_nodes if n.get('tags', {}).get('entrance') == 'yes']
            if entrance == 'edge':
                corners = [coords[n['id']] for n in location_nodes]
                candidates = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(corners, corners[1:] + corners[:1])]
            if not candidates:
                candidates = [tuple(sum(coords[n['id']][axis] for n in location_nodes) / len(location_nodes) for axis in (0, 1))]
        point = min(candidates, key=lambda p: nearest_edge(p, edges, coords)[0])
        _, gap, segment, snapped = nearest_edge(point, edges, coords)
        if gap > 55:
            raise ValueError(f'{key}: {gap:.1f} m from a mapped accessible segment')
        stop, junction = -index * 2, -index * 2 - 1
        coords[stop], coords[junction] = point, snapped
        attach[segment].append(junction)
        add_path(graph, stop, junction, gap, gap / 1.1)
        segments.append((stop, junction, gap, gap / 1.1, '', 'approach', 0))
        point_nodes[key] = stop
        location_data[key] = {'lat': round(point[1], 7), 'lng': round(point[0], 7), 'accessMeters': round(gap)}
        if kind != 'pin':
            location_data[key]['osm'] = f'{kind}/{osm_id}'

    for i, (a, b, tags) in enumerate(edges):
        stops = [a, *sorted(attach[i], key=lambda n: distance(coords[a], coords[n])), b]
        for first, second in zip(stops, stops[1:]):
            meters = distance(coords[first], coords[second])
            seconds = meters / path_style(tags)
            direction = tags.get('oneway:foot')
            add_path(graph, first, second, meters, seconds, direction)
            kind = 'crossing' if tags.get('footway') == 'crossing' else tags['highway']
            segments.append((first, second, meters, seconds, tags.get('name', ''), kind,
                             1 if direction in {'yes', '1'} else 2 if direction == '-1' else 0))

    durations, shapes = {}, {}
    for a, start in point_nodes.items():
        times, lengths, previous = routes_from(start, graph)
        durations[a], shapes[a] = {}, {}
        for b, target in point_nodes.items():
            if a == b:
                continue
            if target not in times:
                raise ValueError(f'No walking route: {a} to {b}')
            durations[a][b] = [math.ceil(times[target]), round(lengths[target])]
            shapes[a][b] = geometry(start, target, previous, coords)

    export_js(directory, 'campus-walk.js', 'campusWalking', {'points': location_data, 'routes': durations})
    export_js(directory, 'campus-paths.js', 'campusPaths', shapes)
    export_js(directory, 'campus-basemap.js', 'campusBasemap', map_data)
    used = dict.fromkeys(node for row in segments for node in row[:2])
    indexes = {node: index for index, node in enumerate(used)}
    kinds = list(dict.fromkeys(row[5] for row in segments))
    names = list(dict.fromkeys(row[4] for row in segments))
    export_js(directory, 'campus-network.js', 'campusNetwork', {
        'nodes': [[round(num, 7) for num in coords[node]] for node in used],
        'segments': [[indexes[a], indexes[b], round(m, 2), round(s, 2), names.index(name), kinds.index(kind), direction]
                     for a, b, m, s, name, kind, direction in segments],
        'stops': {key: indexes[node] for key, node in point_nodes.items()},
        'names': names, 'kinds': kinds
    })
    for key, value in location_data.items():
        print(key, value)
    print(f'{len(point_nodes)} stops, {sum(map(len, durations.values()))} directed routes')


if __name__ == '__main__':
    build(Path(sys.argv[1]), Path(__file__).resolve().parents[1] / 'public')
