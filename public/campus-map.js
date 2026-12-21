import './leaflet.js';
import { campusBasemap } from './campus-basemap.js';
import { campusBounds, livePlaces, liveRestaurants } from './live-data.js';
import { escape } from './ui.js';

const L = globalThis.L;
const venuePoints = [...livePlaces, ...liveRestaurants];
const area = L.latLngBounds(campusBounds);
const colors = ['#a5324e', '#2b6853'];
const namedRoads = new Set(['Đường Đại Cồ Việt', 'Đường Giải Phóng', 'Phố Trần Đại Nghĩa', 'Phố Tạ Quang Bửu', 'Phố Lê Thanh Nghị', 'Phố Đại La']);
const layerStyles = {
  'main-road': { color: '#d5ae76', weight: 5, opacity: 1 },
  street: { color: '#fffdf6', weight: 2.8, opacity: 1 },
  footpath: { color: '#718477', weight: 1.25, opacity: .72, dashArray: '2 4' },
  building: { stroke: false, fillColor: '#c4cdc3', fillOpacity: 1 },
  green: { stroke: false, fillColor: '#c0d6b8', fillOpacity: 1 },
  water: { color: '#7bb4c6', weight: .8, fillColor: '#a2cfda', fillOpacity: 1 }
};

function mapIcon(type, { mark = '', label = '', count = 0 } = {}) {
  return L.divIcon({
    className: `campus-pin campus-pin-${type}`,
    html: `<span class="campus-pin-body" aria-hidden="true">${mark ? escape(mark) : `<i class="campus-glyph campus-glyph-${type === 'building' ? 'building' : 'meal'}"></i>`}${count ? `<b>${count}</b>` : ''}</span>` +
      (label ? `<span class="campus-pin-label" aria-hidden="true">${escape(label)}</span>` : ''),
    iconSize: [40, 40], iconAnchor: [20, 20]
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
    minZoom: 14.25, maxZoom: 19, zoomSnap, zoomDelta: .75, maxBounds: area.pad(.2), maxBoundsViscosity: .8,
    dragging: true, touchZoom: true, doubleClickZoom: true, keyboard: true, bounceAtZoomLimits: false,
    scrollWheelZoom: false, wheelPxPerZoomLevel: 82, zoomControl: false,
    preferCanvas: true, zoomAnimation: false, fadeAnimation: false
  });
  map.setView(area.getCenter(), 15, { animate: false });
  L.control.zoom({ position: 'topright', zoomInTitle: 'Phóng to', zoomOutTitle: 'Thu nhỏ' }).addTo(map);
  const enableWheel = () => map.scrollWheelZoom.enable();
  const disableWheel = event => { if (!host.contains(event.relatedTarget)) map.scrollWheelZoom.disable(); };
  host.addEventListener('focusin', enableWheel);
  host.addEventListener('focusout', disableWheel);
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution('<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">Báo lỗi bản đồ</a>');
  L.control.scale({ imperial: false, position: 'bottomleft', maxWidth: 90 }).addTo(map);
  map.createPane('campus-background').style.zIndex = '394';
  map.createPane('campus-small-paths').style.zIndex = '397';
  L.geoJSON(campusBasemap, {
    filter: feature => feature.properties.layer !== 'footpath',
    style: feature => layerStyles[feature.properties.layer],
    interactive: false, pane: 'campus-background'
  }).addTo(map);
  const smallPaths = L.geoJSON(campusBasemap, {
    filter: feature => feature.properties.layer === 'footpath', style: layerStyles.footpath,
    interactive: false, pane: 'campus-small-paths'
  });
  const labels = L.layerGroup();
  for (const name of namedRoads) {
    const sections = campusBasemap.features.filter(feature => feature.properties.name === name && feature.geometry.type === 'LineString');
    if (!sections.length) continue;
    const longest = sections.reduce((best, feature) => feature.geometry.coordinates.length > best.geometry.coordinates.length ? feature : best);
    const points = longest.geometry.coordinates;
    const [lng, lat] = points[Math.floor(points.length / 2)];
    const icon = L.divIcon({ className: 'campus-street-name', html: `<span>${escape(name)}</span>`, iconSize: [0, 0] });
    L.marker([lat, lng], { icon, keyboard: false, interactive: false, zIndexOffset: -1000 }).addTo(labels);
  }
  const updateDetail = () => {
    if (map.getZoom() >= 15) labels.addTo(map);
    else labels.remove();
    if (map.getZoom() >= 16.25) smallPaths.addTo(map);
    else smallPaths.remove();
  };
  map.on('zoomend', updateDetail);
  map.on('popupopen', event => event.popup.getElement()?.querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', 'Đóng thông tin'));
  const resize = new ResizeObserver(() => {
    if (host.clientWidth && host.clientHeight) map.invalidateSize({ animate: false, debounceMoveend: true });
  });
  resize.observe(host);
  host.dataset.mapReady = 'true';
  return { map, updateDetail, remove() {
    resize.disconnect();
    host.removeEventListener('focusin', enableWheel);
    host.removeEventListener('focusout', disableWheel);
    map.remove();
    delete host.dataset.mapReady;
  } };
}

function planningPin(place, type, suggested) {
  if (!type && !suggested) return pinIcon(place, -1);
  const label = { start: 'A', back: 'B', both: 'A/B' }[type] ?? '';
  return mapIcon(`planning-${type || 'option'}`, { mark: label, label: !place.menu && type ? place.id : '' });
}

function venueGroups(map, venues) {
  const groups = [];
  for (const entry of venues) {
    const point = map.latLngToLayerPoint(entry.marker.getLatLng());
    const close = groups.filter(group => group.some(item => item.point.distanceTo(point) < 35));
    const next = [{ entry, point }, ...close.flat()];
    for (const group of close) groups.splice(groups.indexOf(group), 1);
    groups.push(next);
  }
  return groups.filter(group => group.length > 1).map(group => group.map(item => item.entry));
}

export function renderPlanningMap(host, { pick, preview }) {
  const base = createCampusMap(host, { zoomSnap: .25 });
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
    const candidates = [...markers.values()].filter(entry => entry.place.menu && !entry.type && !entry.marker.isPopupOpen());
    const groups = map.getZoom() < 18.5 ? venueGroups(map, candidates) : [];
    const clustered = new Set(groups.flat());
    const present = new Set();
    const occupied = [...markers.values()].filter(entry => !entry.place.menu || entry.type)
      .map(entry => map.latLngToLayerPoint(entry.marker.getLatLng()));

    for (const group of groups) {
      const ids = group.map(item => item.place.id).sort();
      const key = ids.join('|');
      const count = group.length;
      const placeBounds = L.latLngBounds(group.map(item => item.marker.getLatLng()));
      let position = map.latLngToLayerPoint(placeBounds.getCenter());
      for (const point of occupied) {
        const distance = position.distanceTo(point);
        if (distance < 37) position = point.add(distance ? position.subtract(point).multiplyBy(37 / distance) : [37, 0]);
      }
      occupied.push(position);
      const displayPoint = map.layerPointToLatLng(position);
      const suggested = group.every(item => item.suggested);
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
      button.addEventListener('click', () => { map.closePopup(); run(); });
      actions.append(button);
    };
    if (option) addAction('Xem tuyến', () => preview(place.id, option.item.index), 'primary');
    if (inputs.start !== place.id) addAction('Chọn làm điểm xuất phát', () => pick('start', place.id), 'plain');
    if (!place.menu && inputs.destination !== place.id) addAction('Chọn làm điểm quay lại', () => pick('destination', place.id), 'plain');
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
    plans = new Map(next.options.map(option => [option.restaurant.id, option]));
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
      color: colors[i % colors.length], weight: i ? 4 : 5, opacity: 1,
      dashArray: i ? '7 6' : null, renderer: L.svg(), className: 'campus-route-line', interactive: false
    }).addTo(map);
    base.bringToFront();
    trace.bringToFront();
    fit.extend(trace.getBounds());
  }

  for (const place of venuePoints) {
    const rank = legs.length ? journeyPoints.indexOf(place.id) : -1;
    if (legs.length && rank < 0) continue;
    const position = [place.map.lat, place.map.lng];
    const marker = bindPlaceName(L.marker(position, {
      icon: pinIcon(place, rank), alt: place.name,
      zIndexOffset: rank >= 0 ? 100 : 0
    }), place.name);
    const popup = L.DomUtil.create('div', 'campus-popup');
    popup.innerHTML = `<strong>${escape(place.name)}</strong><p>${escape(place.area ?? place.access)}</p>` +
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
const walkingPin = (className, size, label = '') => L.divIcon({
  className: 'walking-map-pin ' + className, html: `<span>${escape(label)}</span>`,
  iconSize: [size, size], iconAnchor: [size / 2, size / 2]
});

export function renderWalkingMap(host, point) {
  const base = createCampusMap(host);
  const { map } = base;
  const endpoint = [point.map.lat, point.map.lng];
  const renderer = L.svg();
  const complete = L.polyline([], { renderer, className: 'walking-completed-line', weight: 5, color: '#869688', interactive: false }).addTo(map);
  const outline = L.polyline([], { renderer, weight: 9, color: '#fffdf6', interactive: false }).addTo(map);
  const remaining = L.polyline([], { renderer, className: 'walking-active-line', weight: 5, color: '#286247', interactive: false }).addTo(map);
  L.marker(endpoint, { icon: walkingPin('walking-destination', 30, '●'), title: point.name, alt: point.name }).addTo(map)
    .bindTooltip(escape(point.name), { direction: 'bottom', offset: [0, 12] });
  const position = L.marker(endpoint, { icon: walkingPin('walking-origin', 18), title: 'Điểm xuất phát', interactive: false, keyboard: false }).addTo(map);
  const accuracy = L.circle(endpoint, { radius: 0, fillColor: '#307ba4', fillOpacity: .13, stroke: false, interactive: false });
  const entry = L.marker(endpoint, { icon: walkingPin('walking-entry', 15), title: 'Đầu tuyến đi bộ', alt: 'Đầu tuyến đi bộ' });
  const step = L.circleMarker(endpoint, { radius: 6, color: '#fffdf7', fill: true, fillColor: '#8f5b24', fillOpacity: 1, interactive: false, renderer });
  let route;
  let fix;
  let follow = true;

  map.on('dragstart zoomstart', () => { follow = false; });

  function center() {
    if (!route) return;
    if (fix) map.panTo(latLng(fix.point), { animate: false });
    else map.fitBounds(L.latLngBounds(route.coordinates.map(latLng)), { padding: [36, 38], maxZoom: 18, animate: false });
    follow = true;
  }

  function showRoute(nextRoute) {
    const fitRoute = !route || follow;
    route = nextRoute;
    step.remove();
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
    complete.setLatLngs(match && match.index >= 0
      ? [...route.coordinates.slice(0, match.index + 1), match.coordinate].map(latLng) : []);
  }

  function showFix(next) {
    if (next) step.remove();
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
    if (!coordinate || fix) return;
    const location = latLng(coordinate);
    step.setLatLng(location).addTo(map);
    map.panInside(location, { padding: [65, 65], animate: false });
  }

  return { showRoute, drawProgress, showFix, center, focusStep, refresh() { map.invalidateSize(); center(); }, remove: base.remove };
}
