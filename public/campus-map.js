import './leaflet.js';
import { campusBasemap } from './campus-basemap.js';
import { campusBounds, livePlaces, liveRestaurants } from './live-data.js';
import { escape } from './ui.js';

const L = globalThis.L;
const venuePoints = [...livePlaces, ...liveRestaurants];
const area = L.latLngBounds(campusBounds);
const colors = ['#a5324e', '#2b6853'];
const namedRoads = new Set([
  'Đường Đại Cồ Việt',
  'Đường Giải Phóng',
  'Phố Trần Đại Nghĩa',
  'Phố Tạ Quang Bửu',
  'Phố Lê Thanh Nghị',
  'Phố Đại La'
]);
const layerStyles = {
  'main-road': { color: '#d5ae76', weight: 5, opacity: 1 },
  street: { color: '#fffdf6', weight: 2.8, opacity: 1 },
  footpath: { color: '#718477', weight: 1.25, opacity: 0.72, dashArray: '2 4' },
  building: { stroke: false, fillColor: '#c4cdc3', fillOpacity: 1 },
  green: { stroke: false, fillColor: '#c0d6b8', fillOpacity: 1 },
  water: { color: '#7bb4c6', weight: 0.8, fillColor: '#a2cfda', fillOpacity: 1 }
};

function mapIcon(type, { mark = '', label = '', count = 0 } = {}) {
  return L.divIcon({
    className: `campus-pin campus-pin-${type}`,
    html:
      `<span class="campus-pin-body" aria-hidden="true">${mark ? escape(mark) : `<i class="campus-glyph campus-glyph-${type === 'building' ? 'building' : 'meal'}"></i>`}${count ? `<b>${count}</b>` : ''}</span>` +
      (label ? `<span class="campus-pin-label" aria-hidden="true">${escape(label)}</span>` : ''),
    iconSize: [40, 40],
    iconAnchor: [20, 20]
  });
}

function pinIcon(place, order = -1) {
  if (order >= 0) return mapIcon('stop', { mark: String(order + 1) });
  return place.menu ? mapIcon('venue') : mapIcon('building', { label: place.id });
}

function bindPlaceName(marker, name) {
  marker.bindTooltip(escape(name), { direction: 'top', offset: [0, -17], className: 'campus-place-tooltip' });
  marker.on('popupopen', () => marker.closeTooltip());
  return marker;
}

function createCampusMap(host, { zoomSnap = 1 } = {}) {
  host.replaceChildren();
  const map = L.map(host, {
    minZoom: 14.25,
    maxZoom: 19,
    zoomSnap,
    zoomDelta: 0.75,
    maxBounds: area.pad(0.2),
    maxBoundsViscosity: 0.8,
    dragging: true,
    touchZoom: true,
    doubleClickZoom: true,
    keyboard: true,
    bounceAtZoomLimits: false,
    scrollWheelZoom: false,
    wheelPxPerZoomLevel: 82,
    zoomControl: false,
    preferCanvas: false,
    zoomAnimation: false,
    fadeAnimation: false
  });
  map.setView(area.getCenter(), 15, { animate: false });
  L.control.zoom({ position: 'topright', zoomInTitle: 'Phóng to', zoomOutTitle: 'Thu nhỏ' }).addTo(map);
  const enableWheel = () => map.scrollWheelZoom.enable();
  const disableWheel = (event) => {
    if (!host.contains(event.relatedTarget)) map.scrollWheelZoom.disable();
  };
  host.addEventListener('focusin', enableWheel);
  host.addEventListener('focusout', disableWheel);
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution(
    '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">Báo lỗi bản đồ</a>'
  );
  L.control.scale({ imperial: false, position: 'bottomleft', maxWidth: 90 }).addTo(map);
  map.createPane('campus-background').style.zIndex = '394';
  map.createPane('campus-small-paths').style.zIndex = '397';
  L.geoJSON(campusBasemap, {
    filter: (feature) => feature.properties.layer !== 'footpath',
    style: (feature) => layerStyles[feature.properties.layer],
    interactive: false,
    pane: 'campus-background'
  }).addTo(map);
  const smallPaths = L.geoJSON(campusBasemap, {
    filter: (feature) => feature.properties.layer === 'footpath',
    style: layerStyles.footpath,
    interactive: false,
    pane: 'campus-small-paths'
  });
  const pane = map.createPane('street-labels');
  Object.assign(pane.style, { zIndex: 398, pointerEvents: 'none' });
  const ns = 'http://www.w3.org/2000/svg';
  const svg = (name, attrs) => {
    const el = document.createElementNS(ns, name);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };
  const node = svg('svg', { 'aria-hidden': 'true' });
  pane.append(node);
  const roads = campusBasemap.features
    .filter(
      (f) =>
        f.properties.name && f.geometry.type === 'LineString' && ['street', 'main-road'].includes(f.properties.layer)
    )
    .map((f) => ({
      name: f.properties.name,
      main: f.properties.layer === 'main-road',
      pts: f.geometry.coordinates.map(([x, y]) => [y, x])
    }));
  const links = new Map();
  const key = (r, p) => r.name + '|' + p.join(',');
  for (const r of roads)
    for (const p of [r.pts[0], r.pts.at(-1)]) {
      const k = key(r, p);
      if (!links.has(k)) links.set(k, []);
      links.get(k).push(r);
    }
  const visited = new Set();
  const joined = [];
  for (const r of roads) {
    if (visited.has(r)) continue;
    visited.add(r);
    const pts = r.pts.slice();
    for (let end = 0; end < 2; end++) {
      pts.reverse();
      while (true) {
        const last = pts.at(-1);
        const next = links.get(key(r, last)).filter((f) => !visited.has(f));
        if (next.length !== 1) break;
        const n = next[0];
        visited.add(n);
        const extra = n.pts[0].join(',') === last.join(',') ? n.pts : n.pts.slice().reverse();
        pts.push(...extra.slice(1));
      }
    }
    joined.push({ ...r, pts });
  }
  const paintNames = () => {
    if (!host.isConnected || !host.clientWidth) return;
    node.replaceChildren();
    const size = map.getSize(),
      w = size.x,
      h = size.y,
      z = map.getZoom();
    node.setAttribute('width', w);
    node.setAttribute('height', h);
    L.DomUtil.setPosition(node, map.containerPointToLayerPoint([0, 0]));
    const used = [],
      names = new Set(),
      choices = [];
    const rect = host.getBoundingClientRect();
    for (const m of host.querySelectorAll('.leaflet-marker-icon,.waypoint span,.leaflet-control-zoom')) {
      const r = m.getBoundingClientRect();
      used.push([r.left - rect.left - 3, r.top - rect.top - 3, r.right - rect.left + 3, r.bottom - rect.top + 3]);
    }
    const bounds = map.getBounds().pad(0.2);
    const ctx = document.createElement('canvas').getContext('2d');
    for (const r of joined) {
      if (!r.main && z < 16) continue;
      if (!r.pts.some((p) => bounds.contains(p)) && !L.latLngBounds(r.pts).intersects(bounds)) continue;
      const pts = r.pts.map((p) => map.latLngToContainerPoint(p));
      const font = r.main ? 12 : 11;
      ctx.font = '600 ' + font + 'px Arial';
      const len = ctx.measureText(r.name).width + 10;
      let path = [],
        dist = 0;
      const submit = () => {
        if (dist >= len)
          choices.push({
            ...r,
            font,
            len,
            path,
            dist,
            weight: (namedRoads.has(r.name) ? 2000 : r.main ? 1000 : 0) + dist
          });
        path = [];
        dist = 0;
      };
      for (let i = 1; i < pts.length; i++) {
        const seg = L.LineUtil.clipSegment(pts[i - 1], pts[i], L.bounds([10, 12], [w - 10, h - 14]));
        if (!seg) {
          submit();
          continue;
        }
        if (path.length && !path.at(-1).equals(seg[0])) submit();
        if (!path.length) path.push(seg[0]);
        path.push(seg[1]);
        dist += seg[0].distanceTo(seg[1]);
      }
      submit();
    }
    for (const c of choices.sort((a, b) => b.weight - a.weight)) {
      if (names.has(c.name)) continue;
      const p = c.path;
      if (p[0].x > p.at(-1).x) p.reverse();
      const at = (d) => {
        for (let j = 1; j < p.length; j++) {
          const l = p[j].distanceTo(p[j - 1]);
          if (l > 0 && d <= l) return p[j - 1].add(p[j].subtract(p[j - 1]).multiplyBy(d / l));
          d -= l;
        }
        return p.at(-1);
      };
      for (const f of [0.5, 0.28, 0.72, 0.14, 0.86]) {
        const mid = f * c.dist;
        if (mid < c.len / 2 || c.dist - mid < c.len / 2) continue;
        const a = at(mid - c.len / 2),
          b = at(mid + c.len / 2);
        if (a.distanceTo(b) < c.len * 0.965) continue;
        const box = [Math.min(a.x, b.x) - 8, Math.min(a.y, b.y) - 10, Math.max(a.x, b.x) + 8, Math.max(a.y, b.y) + 10];
        if (used.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;
        const id = 'road-' + host.id + '-' + names.size;
        const line = svg('path', {
          id,
          d: 'M' + p.map((t) => t.x + ',' + t.y).join('L'),
          fill: 'none',
          stroke: 'none'
        });
        const label = svg('text', {
          'font-family': 'Arial',
          'font-size': c.font,
          'font-weight': 600,
          fill: c.main ? '#605340' : '#56625b',
          stroke: '#fffdf6',
          'stroke-width': 3,
          'stroke-linejoin': 'round',
          'paint-order': 'stroke',
          dy: 4,
          'text-anchor': 'middle'
        });
        const text = svg('textPath', { href: '#' + id, startOffset: mid });
        text.textContent = c.name;
        label.append(text);
        node.append(line, label);
        used.push(box);
        names.add(c.name);
        break;
      }
    }
  };
  let frame;
  function queueLabels() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(paintNames);
  }
  map.on('moveend zoomend resize popupclose', queueLabels);
  queueLabels();
  const labels = { addTo: queueLabels, remove: queueLabels };

  const updateDetail = () => {
    if (map.getZoom() >= 15) labels.addTo(map);
    else labels.remove();
    if (map.getZoom() >= 16.25) smallPaths.addTo(map);
    else smallPaths.remove();
  };
  map.on('zoomend', updateDetail);
  map.on('popupopen', (event) =>
    event.popup.getElement()?.querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', 'Đóng thông tin')
  );
  const resize = new ResizeObserver(() => {
    if (host.clientWidth && host.clientHeight) map.invalidateSize({ animate: false, debounceMoveend: true });
  });
  resize.observe(host);
  host.dataset.mapReady = 'true';
  return {
    map,
    updateDetail,
    remove() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      host.removeEventListener('focusin', enableWheel);
      host.removeEventListener('focusout', disableWheel);
      map.remove();
      delete host.dataset.mapReady;
    }
  };
}

function planningPin(place, type, suggested) {
  if (!type) return suggested ? mapIcon('planning-option') : pinIcon(place, -1);
  const start = type === 'start',
    both = type === 'both';
  const title = both ? 'Đi & về' : start ? 'Đi' : 'Về';
  const label = place.menu ? '' : place.id;
  return L.divIcon({
    className: 'waypoint ' + type,
    iconSize: [44, 53],
    iconAnchor: [22, 51],
    html:
      '<svg viewBox="0 0 44 53" aria-hidden="true"><path fill="currentColor" stroke="white" stroke-width="2.5" d="M22 51C18 45 2 34 2 22a20 20 0 1 1 40 0c0 12-16 23-20 29Z"/><text x="22" y="28" text-anchor="middle" font-size="16" font-weight="700" fill="white">' +
      (both ? 'A/B' : start ? 'A' : 'B') +
      '</text></svg><span>' +
      title +
      ' ' +
      escape(label) +
      '</span>'
  });
}

function venueGroups(map, venues) {
  const groups = [];
  for (const entry of venues) {
    const point = map.latLngToLayerPoint(entry.marker.getLatLng());
    const close = groups.filter((group) => group.some((item) => item.point.distanceTo(point) < 35));
    const next = [{ entry, point }, ...close.flat()];
    for (const group of close) groups.splice(groups.indexOf(group), 1);
    groups.push(next);
  }
  return groups.filter((group) => group.length > 1).map((group) => group.map((item) => item.entry));
}

export function renderPlanningMap(host, { pick, preview }) {
  const base = createCampusMap(host, { zoomSnap: 0.25 });
  const { map } = base;
  const markers = new Map();
  const clusters = new Map();
  let inputs;
  let plans = new Map();
  let bounds;

  function exposeMarker(entry) {
    const node = entry.marker.getElement();
    if (!node) return;
    node.setAttribute('aria-label', entry.label ?? entry.place.name);
    node.dataset.place = entry.place.id;
    node.removeAttribute('title');
  }

  function arrangeMarkers() {
    if (!inputs) return;
    const candidates = [...markers.values()].filter(
      (entry) => entry.place.menu && !entry.type && !entry.marker.isPopupOpen()
    );
    const groups = map.getZoom() < 18.5 ? venueGroups(map, candidates) : [];
    const clustered = new Set(groups.flat());
    const present = new Set();
    const occupied = [...markers.values()]
      .filter((entry) => !entry.place.menu || entry.type)
      .map((entry) => map.latLngToLayerPoint(entry.marker.getLatLng()));

    for (const group of groups) {
      const ids = group.map((item) => item.place.id).sort();
      const key = ids.join('|');
      const count = group.length;
      const placeBounds = L.latLngBounds(group.map((item) => item.marker.getLatLng()));
      let position = map.latLngToLayerPoint(placeBounds.getCenter());
      for (const point of occupied) {
        const distance = position.distanceTo(point);
        if (distance < 37)
          position = point.add(distance ? position.subtract(point).multiplyBy(37 / distance) : [37, 0]);
      }
      occupied.push(position);
      const displayPoint = map.layerPointToLatLng(position);
      const suggested = group.every((item) => item.suggested);
      const type = suggested ? 'cluster-option' : 'cluster';
      present.add(key);
      let entry = clusters.get(key);
      if (!entry) {
        const cluster = L.marker(displayPoint, { icon: mapIcon(type, { count }), alt: `${count} quán ăn` });
        cluster.addTo(map).on('click', () => {
          host.focus({ preventScroll: true });
          map.setView(placeBounds.getCenter(), Math.min(map.getZoom() + 1.5, map.getMaxZoom()), { animate: false });
        });
        entry = { marker: cluster, type };
        clusters.set(key, entry);
      } else if (entry.type !== type) {
        entry.type = type;
        entry.marker.setIcon(mapIcon(type, { count }));
      }
      if (!entry.marker.getLatLng().equals(displayPoint)) entry.marker.setLatLng(displayPoint);
      const node = entry.marker.getElement();
      node.dataset.clusterSize = count;
      node.setAttribute('aria-label', `Phóng to cụm ${count} quán${suggested ? ' đủ dự phòng' : ' ăn'}`);
    }
    for (const [key, cluster] of clusters) {
      if (present.has(key)) continue;
      cluster.marker.remove();
      clusters.delete(key);
    }
    for (const entry of markers.values()) {
      if (clustered.has(entry)) entry.marker.remove();
      else if (!map.hasLayer(entry.marker)) entry.marker.addTo(map);
      exposeMarker(entry);
    }
  }

  map.on('zoomend', arrangeMarkers);

  function popupFor(place) {
    const popup = L.DomUtil.create('div', 'campus-popup planning-popup');
    popup.innerHTML = `<strong>${escape(place.name)}</strong><p>${escape(place.area ?? place.access)}</p>`;
    const option = plans.get(place.id);
    const actions = L.DomUtil.create('div', 'planning-popup-actions', popup);
    const addAction = (label, run, variant) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `button button-${variant}`;
      button.textContent = label;
      button.addEventListener('click', () => {
        map.closePopup();
        run();
      });
      actions.append(button);
    };
    if (option) addAction('Xem tuyến', () => preview(place.id, option.item.index), 'primary');
    if (inputs.start !== place.id) addAction('Chọn làm điểm xuất phát', () => pick('start', place.id), 'plain');
    if (!place.menu && inputs.destination !== place.id)
      addAction('Chọn làm điểm quay lại', () => pick('destination', place.id), 'plain');
    if (place.menu) {
      const link = L.DomUtil.create('a', 'planning-map-detail', actions);
      link.href = '#quan/' + place.id;
      link.textContent = 'Xem chi tiết quán';
      link.addEventListener('click', () => map.closePopup());
    }
    return popup;
  }

  function fit() {
    if (!bounds?.isValid() || !host.clientWidth) return;
    map.invalidateSize({ pan: false });
    map.fitBounds(bounds, { padding: [25, 23], maxZoom: 17, animate: false });
    base.updateDetail();
    arrangeMarkers();
  }

  function update(next) {
    const reload = inputs?.mode !== next.mode;
    inputs = next;
    plans = new Map(next.options.map((option) => [option.restaurant.id, option]));
    if (reload) {
      map.closePopup();
      for (const { marker } of markers.values()) marker.remove();
      for (const { marker } of clusters.values()) marker.remove();
      markers.clear();
      clusters.clear();
      bounds = L.latLngBounds([]);
      for (const place of venuePoints) {
        const position = [place.map.lat, place.map.lng];
        const marker = bindPlaceName(L.marker(position, { icon: pinIcon(place), alt: place.name }), place.name);
        marker.bindPopup(() => popupFor(place), { maxWidth: 242 });
        markers.set(place.id, { marker, place });
        bounds.extend(position);
      }
    }
    let changed = reload;
    for (const [id, entry] of markers) {
      const starts = id === next.start;
      const ends = id === next.destination;
      const type = starts && ends ? 'both' : starts ? 'start' : ends ? 'back' : '';
      const suggested = plans.has(id);
      const style = `${type}:${suggested}`;
      if (entry.style === style) continue;
      changed = true;
      entry.style = style;
      entry.type = type;
      entry.suggested = suggested;
      entry.marker.setIcon(planningPin(entry.place, type, suggested));
      entry.marker.setZIndexOffset(type ? 1000 : !entry.place.menu ? 400 : suggested ? 150 : 0);
      const role = { start: 'Điểm xuất phát', back: 'Điểm quay lại', both: 'Điểm xuất phát và quay lại' }[type];
      const label = [role ?? (suggested ? 'Quán đủ dự phòng' : ''), entry.place.name].filter(Boolean).join(' · ');
      entry.label = label;
    }
    if (reload) fit();
    else if (changed) arrangeMarkers();
  }

  return { update, fit, refresh: () => map.invalidateSize({ pan: false }), closePopup: () => map.closePopup() };
}

export function renderCampusMap(host, { journeyPoints, legs, target, paths }) {
  const base = createCampusMap(host);
  const { map } = base;
  const fit = L.latLngBounds([]);
  for (const [i, leg] of legs.entries()) {
    const coordinates = paths[leg.from]?.[leg.to];
    if (!coordinates) continue;
    const path = coordinates.map(([lng, lat]) => [lat, lng]);
    const base = L.polyline(path, { color: '#fffdf7', weight: 9, opacity: 0.94, interactive: false }).addTo(map);
    const trace = L.polyline(path, {
      color: colors[i % colors.length],
      weight: i ? 4 : 5,
      opacity: 1,
      dashArray: i ? '7 6' : null,
      renderer: L.svg(),
      className: 'campus-route-line',
      interactive: false
    }).addTo(map);
    base.bringToFront();
    trace.bringToFront();
    fit.extend(trace.getBounds());
  }

  for (const place of venuePoints) {
    const rank = legs.length ? journeyPoints.indexOf(place.id) : -1;
    if (legs.length && rank < 0) continue;
    const position = [place.map.lat, place.map.lng];
    const marker = bindPlaceName(
      L.marker(position, {
        icon: pinIcon(place, rank),
        alt: place.name,
        zIndexOffset: rank >= 0 ? 100 : 0
      }),
      place.name
    );
    const popup = L.DomUtil.create('div', 'campus-popup');
    popup.innerHTML =
      `<strong>${escape(place.name)}</strong><p>${escape(place.area ?? place.access)}</p>` +
      (place.menu ? `<a href="#quan/${place.id}">Xem chi tiết quán</a>` : '');
    popup.querySelector('a')?.addEventListener('click', () => host.closest('dialog')?.close());
    marker.addTo(map).bindPopup(popup);
    if (!target || rank >= 0 || place.id === target) fit.extend(position);
  }

  map.fitBounds(fit.isValid() ? fit : area, { padding: [28, 30], maxZoom: 17, animate: false });
  base.updateDetail();
  return base.remove;
}

const latLng = ([lng, lat]) => [lat, lng];
const walkingPin = (className, size, label = '') =>
  L.divIcon({
    className: 'walking-map-pin ' + className,
    html: `<span>${escape(label)}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });

export function renderWalkingMap(host, point) {
  const base = createCampusMap(host);
  const { map } = base;
  const endpoint = [point.map.lat, point.map.lng];
  const renderer = L.svg();
  const complete = L.polyline([], {
    renderer,
    className: 'walking-completed-line',
    weight: 5,
    color: '#869688',
    interactive: false
  }).addTo(map);
  const outline = L.polyline([], { renderer, weight: 9, color: '#fffdf6', interactive: false }).addTo(map);
  const remaining = L.polyline([], {
    renderer,
    className: 'walking-active-line',
    weight: 5,
    color: '#286247',
    interactive: false
  }).addTo(map);
  L.marker(endpoint, { icon: walkingPin('walking-destination', 30, '●'), title: point.name, alt: point.name })
    .addTo(map)
    .bindTooltip(escape(point.name), { direction: 'bottom', offset: [0, 12] });
  const position = L.marker(endpoint, {
    icon: walkingPin('walking-origin', 18),
    title: 'Điểm xuất phát',
    interactive: false,
    keyboard: false
  }).addTo(map);
  const accuracy = L.circle(endpoint, {
    radius: 0,
    fillColor: '#307ba4',
    fillOpacity: 0.13,
    stroke: false,
    interactive: false
  });
  const entry = L.marker(endpoint, {
    icon: walkingPin('walking-entry', 15),
    title: 'Đầu tuyến đi bộ',
    alt: 'Đầu tuyến đi bộ'
  });
  const segment = L.polyline([], { renderer, color: '#176bce', weight: 8, opacity: 1, interactive: false });
  const step = L.circleMarker(endpoint, {
    radius: 10,
    color: '#fffdf7',
    fill: true,
    fillColor: '#176bce',
    fillOpacity: 1,
    interactive: false,
    renderer
  });
  let route;
  let fix;
  let follow = true;

  map.on('dragstart zoomstart', () => {
    follow = false;
  });

  function center() {
    step.remove();
    segment.remove();
    if (!route) return;
    if (fix)
      map.fitBounds(L.latLngBounds(route.coordinates.map(latLng)), { padding: [36, 38], maxZoom: 18, animate: false });
    else
      map.fitBounds(L.latLngBounds(route.coordinates.map(latLng)), { padding: [36, 38], maxZoom: 18, animate: false });
    follow = true;
  }

  function showRoute(nextRoute) {
    const fitRoute = !route || follow;
    route = nextRoute;
    step.remove();
    segment.remove();
    complete.setLatLngs([]);
    const full = route.coordinates.map(latLng);
    outline.setLatLngs(full);
    remaining.setLatLngs(full);
    if (!fix) position.setLatLng(full[0]);
    if (nextRoute.accessGap > 14) entry.setLatLng(full[0]).addTo(map);
    else entry.remove();
    if (fitRoute) {
      map.fitBounds(L.latLngBounds(full), { padding: [36, 38], maxZoom: 18, animate: false });
      follow = true;
    }
  }

  function drawProgress(match, remainder) {
    const tail = remainder.map(latLng);
    outline.setLatLngs(tail);
    remaining.setLatLngs(tail);
    complete.setLatLngs(
      match && match.index >= 0 ? [...route.coordinates.slice(0, match.index + 1), match.coordinate].map(latLng) : []
    );
  }

  function showFix(next) {
    if (next && follow) {
      step.remove();
      segment.remove();
    }
    if (Boolean(fix) !== Boolean(next)) position.setIcon(walkingPin(next ? 'walking-position' : 'walking-origin', 18));
    fix = next;
    if (!fix) {
      accuracy.remove();
      if (route) position.setLatLng(latLng(route.coordinates[0]));
      return;
    }
    const location = latLng(fix.point);
    position.setLatLng(location);
    accuracy.setLatLng(location).setRadius(fix.accuracy).addTo(map);
    if (follow) map.panInside(location, { padding: [65, 65], animate: false });
  }

  function focusStep(coordinate) {
    if (!coordinate || !route) return;
    const i = route.steps.findIndex((s) => s.coordinate === coordinate);
    if (i < 0) return;
    const at = route.steps[i].at;
    const end = route.steps[i + 1]?.at ?? route.meters;
    const line = [coordinate, ...route.parts.filter((p) => p.end > at && p.end <= end + 0.01).map((p) => p.to)].map(
      latLng
    );
    follow = false;
    segment.setLatLngs(line).addTo(map).bringToFront();
    step.setLatLng(line[0]).addTo(map).bringToFront();
    map.fitBounds(L.latLngBounds(line), { padding: [70, 66], maxZoom: 19, animate: false });
  }
  return {
    showRoute,
    drawProgress,
    showFix,
    center,
    focusStep,
    refresh() {
      map.invalidateSize();
      center();
    },
    remove: base.remove
  };
}
