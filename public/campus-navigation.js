import { campusNetwork } from './campus-network.js';
import { campusBounds } from './live-data.js';

const { nodes, segments, stops, names, kinds } = campusNetwork;
const longitudeScale = 111320 * Math.cos(21 * Math.PI / 180);
const latitudeScale = 111320;
const incoming = Array.from(nodes, () => []);
const reverseRoutes = new Map();

for (const [index, [a, b, , , , , direction]] of segments.entries()) {
  if (direction !== 2) incoming[b].push({ from: a, index });
  if (direction !== 1) incoming[a].push({ from: b, index });
}

function push(queue, entry) {
  let i = queue.length;
  queue.push(entry);
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (queue[parent][0] <= entry[0]) break;
    queue[i] = queue[parent];
    i = parent;
  }
  queue[i] = entry;
}

function pop(queue) {
  const first = queue[0];
  const last = queue.pop();
  if (!queue.length) return first;
  let i = 0;
  while (i * 2 + 1 < queue.length) {
    const left = i * 2 + 1;
    const right = left + 1;
    const child = right < queue.length && queue[right][0] < queue[left][0] ? right : left;
    if (queue[child][0] >= last[0]) break;
    queue[i] = queue[child];
    i = child;
  }
  queue[i] = last;
  return first;
}

function shortestTo(target) {
  if (!Object.hasOwn(stops, target)) return null;
  if (reverseRoutes.has(target)) return reverseRoutes.get(target);
  const end = stops[target];
  const seconds = new Float64Array(nodes.length).fill(Infinity);
  const next = new Int32Array(nodes.length).fill(-1);
  const edge = new Int32Array(nodes.length).fill(-1);
  const queue = [[0, end]];
  seconds[end] = 0;
  while (queue.length) {
    const [cost, to] = pop(queue);
    if (seconds[to] !== cost) continue;
    for (const { from, index } of incoming[to]) {
      const duration = cost + segments[index][3];
      if (duration >= seconds[from]) continue;
      seconds[from] = duration;
      next[from] = to;
      edge[from] = index;
      push(queue, [duration, from]);
    }
  }
  const route = { seconds, next, edge, end };
  reverseRoutes.set(target, route);
  return route;
}

const interpolate = (a, b, fraction) => [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction];

export const metersBetween = (a, b) => Math.hypot((a[0] - b[0]) * longitudeScale, (a[1] - b[1]) * latitudeScale);

function project(point, a, b) {
  const x = (b[0] - a[0]) * longitudeScale;
  const y = (b[1] - a[1]) * latitudeScale;
  const length = x * x + y * y;
  const progress = length ? (((point[0] - a[0]) * longitudeScale * x) + ((point[1] - a[1]) * latitudeScale * y)) / length : 0;
  const fraction = Math.max(0, Math.min(1, progress));
  const coordinate = interpolate(a, b, fraction);
  return { fraction, coordinate, gap: metersBetween(point, coordinate) };
}

function segmentFor(index, from, to, portion = 1) {
  const [, , meters, seconds, name, kind] = segments[index];
  return { from, to, meters: meters * portion, seconds: seconds * portion, name: names[name], kind: kinds[kind] };
}

function materialize(tree, source, first) {
  if (!Number.isFinite(tree.seconds[source])) return null;
  const parts = first?.meters > 0.01 ? [first] : [];
  for (let a = source; a !== tree.end; a = tree.next[a]) {
    const b = tree.next[a];
    if (b < 0) return null;
    const part = segmentFor(tree.edge[a], nodes[a], nodes[b]);
    if (part.meters > 0.01) parts.push(part);
  }
  return buildRoute(parts, nodes[tree.end]);
}

export function routeBetweenStops(from, to) {
  const tree = shortestTo(to);
  if (!tree || !Object.hasOwn(stops, from)) return null;
  return materialize(tree, stops[from]);
}

export function routeFromPosition(point, to) {
  const [[south, west], [north, east]] = campusBounds;
  if (point[0] < west || point[0] > east || point[1] < south || point[1] > north) return null;
  const tree = shortestTo(to);
  if (!tree) return null;
  let nearest;
  for (const [index, [a, b, meters, seconds, , kind, direction]] of segments.entries()) {
    const type = kinds[kind];
    if (meters < 0.01 || type === 'approach') continue;
    const match = project(point, nodes[a], nodes[b]);
    const rank = match.gap + (['primary', 'secondary', 'tertiary'].includes(type) ? 6 : 0);
    if (match.gap > 40 || (nearest && rank >= nearest.rank)) continue;
    const toA = direction !== 1 ? tree.seconds[a] + match.fraction * seconds : Infinity;
    const toB = direction !== 2 ? tree.seconds[b] + (1 - match.fraction) * seconds : Infinity;
    if (!Number.isFinite(Math.min(toA, toB))) continue;
    const useA = toA <= toB;
    nearest = { rank, start: useA ? a : b, gap: match.gap,
      first: segmentFor(index, match.coordinate, nodes[useA ? a : b], useA ? match.fraction : 1 - match.fraction) };
  }
  if (!nearest) return null;
  const route = materialize(tree, nearest.start, nearest.first);
  return route ? { ...route, accessGap: nearest.gap } : null;
}

function bearing(a, b) {
  const east = (b[0] - a[0]) * longitudeScale;
  const north = (b[1] - a[1]) * latitudeScale;
  return (Math.atan2(east, north) * 180 / Math.PI + 360) % 360;
}

function pointAt(parts, meters) {
  const part = parts.find(row => row.end >= meters) ?? parts.at(-1);
  return interpolate(part.from, part.to, Math.max(0, Math.min(1, (meters - part.start) / part.meters)));
}

const compass = ['bắc', 'đông bắc', 'đông', 'đông nam', 'nam', 'tây nam', 'tây', 'tây bắc'];

function makeSteps(parts, total) {
  if (!parts.length) return [{ at: 0, icon: '●', text: 'Đã tới điểm cuối của tuyến' }];
  const first = parts[0];
  const direction = bearing(first.from, pointAt(parts, Math.min(22, total)));
  const steps = [{ at: 0, icon: '↑', text: first.name ? `Đi theo ${first.name}` : `Bắt đầu đi về hướng ${compass[Math.round(direction / 45) % 8]}` }];
  for (let i = 1; i < parts.length; i++) {
    const before = parts[i - 1];
    const part = parts[i];
    const at = part.start;
    if (part.kind === 'crossing' && before.kind !== 'crossing') {
      steps.push({ at, icon: '↑', text: 'Qua đường tại lối sang đường trên bản đồ' });
      continue;
    }
    if (part.kind === 'steps' && before.kind !== 'steps') {
      steps.push({ at, icon: '↑', text: 'Đi theo lối có bậc thang' });
      continue;
    }
    if (at < 12 || total - at < 13 || at - steps.at(-1).at < 18) continue;
    const incoming = bearing(pointAt(parts, at - 11), part.from);
    const outgoing = bearing(part.from, pointAt(parts, at + 13));
    const turn = ((outgoing - incoming + 540) % 360) - 180;
    if (Math.abs(turn) >= 57) {
      const right = turn > 0;
      steps.push({ at, icon: right ? '↱' : '↰', text: `Rẽ ${right ? 'phải' : 'trái'}${part.name ? ' vào ' + part.name : ' theo tuyến'}` });
    } else if (part.name && part.name !== before.name && part.meters >= 18) {
      steps.push({ at, icon: '↑', text: `Đi tiếp theo ${part.name}` });
    }
  }
  steps.push({ at: total, icon: '●', text: 'Đến điểm cuối của tuyến' });
  return steps;
}

function buildRoute(parts, endpoint) {
  let meters = 0;
  let seconds = 0;
  for (const part of parts) {
    part.start = meters;
    part.startSeconds = seconds;
    meters += part.meters;
    seconds += part.seconds;
    part.end = meters;
  }
  const coordinates = parts.length ? [parts[0].from, ...parts.map(part => part.to)] : [endpoint];
  const steps = makeSteps(parts, meters).map(step => ({ ...step, coordinate: parts.length ? pointAt(parts, step.at) : endpoint }));
  return { parts, meters, seconds, coordinates, steps };
}

export function matchRoute(route, point, previous = null) {
  if (!route.parts.length) return { coordinate: route.coordinates[0], gap: metersBetween(point, route.coordinates[0]), meters: 0, seconds: 0, index: -1 };
  let closest;
  for (const [index, part] of route.parts.entries()) {
    const projection = project(point, part.from, part.to);
    const meters = part.start + projection.fraction * part.meters;
    // Prefer the same section when a winding path brings two sections close together.
    const penalty = previous == null ? 0 : Math.min(12, Math.max(0, Math.abs(meters - previous) - 25) * .13);
    const score = projection.gap + penalty;
    if (!closest || score < closest.score) {
      closest = { ...projection, score, meters, seconds: part.startSeconds + projection.fraction * part.seconds, index };
    }
  }
  return closest;
}

export function routeRemainder(route, match) {
  if (!match || match.index < 0) return route.coordinates;
  return [match.coordinate, ...route.coordinates.slice(match.index + 1)];
}

export function progressAfter(route, seconds) {
  const elapsed = Math.min(route.seconds, Math.max(0, seconds));
  if (!route.parts.length) return { coordinate: route.coordinates[0], meters: 0, seconds: 0, index: -1 };
  const index = route.parts.findIndex(part => part.startSeconds + part.seconds >= elapsed);
  const part = route.parts[index];
  const fraction = part.seconds ? Math.min(1, (elapsed - part.startSeconds) / part.seconds) : 1;
  return { coordinate: interpolate(part.from, part.to, fraction), meters: part.start + fraction * part.meters, seconds: elapsed, index };
}

export function nearbyDetour(route, origin, to) {
  const nearby = nodes.map(point => ({ point, distance: metersBetween(point, origin) }))
    .filter(({ distance }) => distance >= 25 && distance <= 130)
    .sort((a, b) => a.distance - b.distance);
  for (const { point } of nearby) {
    if (!isOffRoute(matchRoute(route, point), 8)) continue;
    const replacement = routeFromPosition(point, to);
    if (replacement) return { point, replacement };
  }
  return null;
}

export const isAccurateFix = fix => Number.isFinite(fix?.accuracy) && fix.accuracy > 0 && fix.accuracy <= 35;
export const isOffRoute = (match, accuracy) => match.gap > Math.max(23, accuracy * 1.35);
