import { clock } from './model.js';
import { $, $$, escape, icon } from './ui.js';

const formatMeters = (meters) =>
  meters < 1000
    ? `${Math.round(meters)} m`
    : `${(meters / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} km`;
const fixPeriod = 24000;
const rerouteCooldown = 9000;
const offRouteDuration = 4000;

function template({ heading, fromName, toName, active, maps, primary, simulation }) {
  return `<div class="walking-header">
    <div><button class="text-button walking-back" type="button" data-guide="back">← ${active ? 'Chi tiết hành trình' : 'Quay lại kế hoạch'}</button>
      <h1 id="walking-title" tabindex="-1">${escape(heading)}</h1><p>${escape(fromName)} → ${escape(toName)}</p></div>
    <div class="walking-time">${simulation ? '<span>Giờ mô phỏng <strong data-guide-value="simulation-time" aria-live="polite">—</strong></span>' : ''}<span>Hạn về lớp <strong data-guide-value="deadline">—</strong></span><span>Dự kiến về <strong data-guide-value="eta">—</strong></span></div>
  </div>
  <div class="walking-layout">
    <div class="walking-map-panel">
      <div class="campus-map walking-map" id="walking-map" role="region" aria-label="Bản đồ chặng đi bộ" tabindex="0"><p role="status">Đang tải tuyến đi bộ…</p></div>
      <button class="button button-plain walking-center" type="button" data-guide="center" disabled>${icon('pin')} <span>Về điểm xuất phát</span></button>
    </div>
    <section class="walking-side" aria-label="Chỉ dẫn chặng đi bộ">
      <div class="notice6" role="status" hidden></div><div class="walking-next"><span aria-hidden="true" data-guide-value="arrow">↑</span><div><h2 data-guide-value="instruction">Đang tải chỉ dẫn…</h2><p data-guide-value="step-distance">Từ ${escape(fromName)}</p></div></div>
      <div class="walking-remaining"><strong data-guide-value="minutes">—</strong><span data-guide-value="meters">Đang tính quãng đường</span></div>
      <p class="walking-gps-note" data-guide-value="gps" role="status" hidden></p>
      <div class="walking-details">
        <ol class="walking-steps" data-guide-value="steps"></ol>
        <div class="walking-step-actions"><button class="text-button" type="button" data-guide="previous" disabled>Bước trước</button><button class="text-button" type="button" data-guide="next" disabled>Bước sau</button></div>
      </div>
      <div class="walking-actions">
        <button class="button button-primary" type="button" data-guide="primary">${escape(primary)}</button>
        ${simulation ? '<button class="button button-plain" type="button" data-guide="simulate" disabled>Đi thêm 1 phút</button><button type="button" class="button button-plain" data-guide="skip">Tua tới nơi</button>' : active ? `<button class="button button-plain" type="button" data-guide="gps">${icon('pin')} <span>Bật GPS</span></button>` : ''}
      </div>
      <a class="button map-link" href="${escape(maps)}" target="_blank" rel="noopener noreferrer">${icon('pin')} Mở bằng Google Maps ↗</a>
    </section>
  </div>`;
}

export function mountWalkingGuide(host, options) {
  host.innerHTML = template(options);
  const value = (name) => $(`[data-guide-value="${name}"]`, host);
  const button = (name) => $(`[data-guide="${name}"]`, host);
  const mapNode = $('#walking-map', host);
  let model;
  let map;
  let route;
  let fix;
  let lastAccurateFix;
  let lastMatch;
  let manualIndex = 0;
  let watching;
  let generation = 0;
  let gpsWanted = false;
  let visible = false;
  let disposed = false;
  let offRouteSince = null;
  let lastReroute = -Infinity;
  let gpsText = '';
  let routeError = false;
  let lastStep = -1;
  let showingFix = false;
  let simulationNote = '';

  function activeFix() {
    return lastAccurateFix && performance.now() - lastAccurateFix.received <= fixPeriod ? lastAccurateFix : null;
  }

  function simulatedMatch() {
    if (!options.simulation || !route) return null;
    return model.progressAfter(
      route,
      (options.simulation.elapsed() - (options.simulation.detour()?.elapsed ?? 0)) * 60
    );
  }

  function remainingMinutes(match) {
    return route ? Math.ceil(Math.max(0, route.seconds - (match?.seconds ?? 0)) / 60) : null;
  }

  function refresh() {
    if (disposed) return;
    const simulated = simulatedMatch();
    const match = simulated ?? (activeFix() && lastMatch);
    const tracked = Boolean(match);
    const progress = match?.meters ?? 0;
    const minutes = remainingMinutes(match);
    const timing = options.timing(minutes, tracked);
    if (options.simulation) value('simulation-time').textContent = clock(options.simulation.minute());
    value('deadline').textContent = clock(timing.deadline);
    const eta = timing.arrival == null ? Math.max(0, timing.maxWait) + ' phút' : clock(timing.arrival);
    value('eta').parentElement.firstChild.textContent = timing.arrival == null ? 'Chờ tối đa ' : 'Dự kiến về ';
    value('eta').textContent = eta;
    value('eta')
      .closest('span')
      .classList.toggle('walking-late', timing.arrival > timing.deadline);
    if (route) {
      value('minutes').textContent = `${minutes} phút`;
      value('meters').textContent = tracked
        ? `Còn ${formatMeters(route.meters - progress)}`
        : `${formatMeters(route.meters)} · Cả chặng`;
      const next = tracked ? route.steps.findIndex((step) => step.at > progress + 5) : manualIndex;
      const index = next < 0 ? route.steps.length - 1 : next;
      const step = route.steps[index];
      value('arrow').textContent = step.icon;
      value('instruction').textContent = step.text;
      value('step-distance').textContent =
        tracked && step.at - progress > 8
          ? `Sau ${formatMeters(step.at - progress)}`
          : `${route.steps[index + 1] ? 'Đi ' + formatMeters(route.steps[index + 1].at - step.at) : options.toName}`;
      if (index !== lastStep) {
        const items = $$('li', value('steps'));
        items[lastStep]?.removeAttribute('aria-current');
        items[index]?.setAttribute('aria-current', 'step');
        lastStep = index;
        const list = value('steps');
        if (items[index]) list.scrollTop += items[index].getBoundingClientRect().top - list.getBoundingClientRect().top;
      }
      button('previous').disabled = tracked || manualIndex === 0;
      button('next').disabled = tracked || manualIndex === route.steps.length - 1;
    } else if (routeError) {
      value('instruction').textContent = 'Chưa tải được chỉ dẫn';
      value('step-distance').textContent = 'Có thể thử lại tuyến hoặc dùng Google Maps bên dưới.';
    }
    let status = simulated ? (minutes ? simulationNote : 'Vị trí mô phỏng đã tới điểm đến.') : gpsText;
    if (gpsWanted && fix && performance.now() - fix.received > fixPeriod)
      status = 'GPS chưa cập nhật. Hãy dùng danh sách bước hoặc chờ tín hiệu rõ hơn.';
    value('gps').hidden = !status;
    if (value('gps').textContent !== status) value('gps').textContent = status;
    if (button('gps')) {
      $('span:last-child', button('gps')).textContent = gpsWanted ? 'Tắt GPS' : 'Bật GPS';
      button('gps').setAttribute('aria-pressed', String(gpsWanted));
    }
    const near =
      options.active &&
      route &&
      (simulated
        ? minutes === 0
        : activeFix() &&
          fix === lastAccurateFix &&
          fix.accuracy <= 25 &&
          model.metersBetween(fix.point, [options.destination.map.lng, options.destination.map.lat]) <= 25);
    const box = $('.notice6', host);
    box.hidden = !near;
    host.classList.toggle('near6', !!near);
    if (near) {
      const label = (simulated ? 'Đã tới ' : 'Bạn đang ở gần ') + options.toName;
      if (box.dataset.label !== label) {
        box.dataset.label = label;
        box.innerHTML = icon('check') + '<h2>' + escape(label) + '</h2><p>Xác nhận khi bạn đã tới nơi.</p>';
      }
    }
    if (options.simulation) {
      button('skip').disabled = !route || !minutes;
      button('primary').hidden = !near;
    }
    const bar = $('#pulse .ribbon div:last-child b');
    if (bar && options.active) bar.textContent = eta;
    host.style.setProperty('--walk6', (route && route.meters ? (100 * progress) / route.meters : 0) + '%');
    button('center').disabled = !map || !route;
    $('span:last-child', button('center')).textContent = simulated
      ? 'Vị trí của tôi'
      : activeFix()
        ? 'Về vị trí của tôi'
        : 'Về điểm xuất phát';
    button('reroute')?.toggleAttribute('disabled', !activeFix() || !model);
    button('simulate')?.toggleAttribute('disabled', !minutes);
  }

  function paintProgress() {
    if (!map || !route) return;
    const simulated = simulatedMatch();
    const current = simulated ? { point: simulated.coordinate, accuracy: 0 } : activeFix();
    const matching = simulated ?? (current ? lastMatch : null);
    map.showFix(current);
    showingFix = Boolean(current && !simulated);
    map.drawProgress(matching, model.routeRemainder(route, matching));
  }

  function replaceRoute(nextRoute, matching = null) {
    route = nextRoute;
    lastMatch = matching;
    lastStep = -1;
    manualIndex = 0;
    value('steps').replaceChildren(
      ...route.steps.map((step, i) => {
        const li = document.createElement('li');
        const hop = route.steps[i + 1]?.at - step.at;
        li.innerHTML = `<button type="button" class="turn5"><i>${step.icon}</i><span>${escape(i === route.steps.length - 1 ? options.toName : step.text)}</span><small>${hop > 0 ? formatMeters(hop) : ''}</small></button>`;
        li.firstChild.onclick = () => {
          if (!options.simulation && !activeFix()) {
            manualIndex = i;
            refresh();
          }
          map?.focusStep(step.coordinate);
          for (const el of value('steps').children) el.classList.toggle('inspected', el === li);
        };
        return li;
      })
    );
    map?.showRoute(route);
    paintProgress();
  }

  function reroute() {
    const current = activeFix();
    if (!model || !current) return;
    lastReroute = performance.now();
    const replacement = model.routeFromPosition(current.point, options.to);
    if (!replacement) {
      gpsText = 'Chưa có lối đi gần vị trí này. Tuyến cũ vẫn hiển thị để tham khảo.';
      refresh();
      return;
    }
    offRouteSince = null;
    gpsText =
      replacement.accessGap > 14
        ? 'Đã tính lại. Hãy đi tới đầu tuyến được đánh dấu gần vị trí của bạn.'
        : 'Đã cập nhật tuyến theo vị trí của bạn.';
    replaceRoute(replacement, model.matchRoute(replacement, current.point));
    refresh();
  }

  function simulateDetour() {
    const match = simulatedMatch();
    if (!match) return;
    const detour = model.nearbyDetour(route, match.coordinate, options.to);
    if (detour) {
      options.simulation.saveDetour({ point: detour.point, elapsed: options.simulation.elapsed() });
      simulationNote = 'Đã tính lại tuyến từ vị trí đi lệch mô phỏng.';
      replaceRoute(detour.replacement);
    } else {
      simulationNote = 'Không có lối đi lệch gần vị trí mô phỏng này.';
    }
    refresh();
  }

  function receivePosition(position) {
    const { longitude, latitude, accuracy } = position.coords;
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || !Number.isFinite(accuracy)) return;
    if (fix && position.timestamp <= fix.timestamp) return;
    const received = performance.now();
    fix = { point: [longitude, latitude], accuracy, received, timestamp: position.timestamp };
    if (!model?.isAccurateFix(fix) || !route) {
      offRouteSince = null;
      gpsText =
        accuracy > 35
          ? `GPS sai số khoảng ${Math.round(accuracy)} m. Đang chờ tín hiệu rõ hơn.`
          : 'Đang ghép vị trí với tuyến.';
      refresh();
      return;
    }
    lastAccurateFix = fix;
    const next = model.matchRoute(route, fix.point, lastMatch?.meters);
    if (model.isOffRoute(next, accuracy)) {
      offRouteSince ??= received;
      gpsText =
        received - lastReroute < rerouteCooldown ? gpsText : 'Bạn đang lệch tuyến. Ichigo đang kiểm tra lại vị trí.';
      if (received - offRouteSince >= offRouteDuration && received - lastReroute >= rerouteCooldown) reroute();
    } else {
      offRouteSince = null;
      lastMatch = next;
      gpsText =
        route.meters - next.meters < 12
          ? 'Bạn đang ở gần điểm đến.'
          : `GPS đang bật · sai số ${Math.round(accuracy)} m`;
    }
    paintProgress();
    refresh();
  }

  function stopWatch() {
    generation++;
    if (watching !== undefined) navigator.geolocation.clearWatch(watching);
    watching = undefined;
    fix = undefined;
    lastAccurateFix = undefined;
    lastMatch = null;
    offRouteSince = null;
    paintProgress();
  }

  function startWatch() {
    if (!options.active || !gpsWanted || !visible || watching !== undefined || disposed) return;
    if (!window.isSecureContext || !navigator.geolocation) {
      gpsText = 'GPS cần trình duyệt hỗ trợ trên HTTPS hoặc localhost. Bạn vẫn có thể xem từng bước.';
      gpsWanted = false;
      refresh();
      return;
    }
    const token = ++generation;
    gpsText = 'Đang lấy vị trí GPS…';
    try {
      watching = navigator.geolocation.watchPosition(
        (position) => {
          if (token === generation && visible && !disposed) receivePosition(position);
        },
        (error) => {
          if (token !== generation || disposed) return;
          if (error.code === 1) {
            gpsWanted = false;
            stopWatch();
            gpsText = 'Bạn chưa cho phép truy cập vị trí. Hãy xem các bước hoặc cấp quyền trong trình duyệt.';
          } else {
            gpsText = 'Chưa lấy được vị trí. Bạn vẫn có thể xem tuyến và các bước đi bộ.';
          }
          refresh();
        },
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 14000 }
      );
    } catch {
      gpsWanted = false;
      gpsText = 'Trình duyệt chưa cấp quyền định vị. Bạn vẫn có thể xem các bước.';
    }
    refresh();
  }

  function moveStep(delta) {
    if (!route || (activeFix() && lastMatch)) return;
    manualIndex = Math.min(route.steps.length - 1, Math.max(0, manualIndex + delta));
    map?.focusStep(route.steps[manualIndex].coordinate);
    refresh();
  }

  function handleClick(event) {
    const action = event.target.closest('[data-guide]')?.dataset.guide;
    switch (action) {
      case 'back':
        options.back();
        break;
      case 'primary':
        options.confirm(options.simulation ? remainingMinutes(simulatedMatch()) : undefined);
        break;
      case 'center':
        for (const el of value('steps').children) el.classList.remove('inspected');
        map?.center();
        break;
      case 'previous':
        moveStep(-1);
        break;
      case 'next':
        moveStep(1);
        break;
      case 'reroute':
        reroute();
        break;
      case 'skip':
      case 'simulate':
        map?.center();
        for (const el of value('steps').children) el.classList.remove('inspected');
        options.simulation.advance(action === 'skip' ? remainingMinutes(simulatedMatch()) : 1);
        paintProgress();
        refresh();
        break;

      case 'gps':
        gpsWanted = !gpsWanted;
        if (gpsWanted) startWatch();
        else {
          stopWatch();
          gpsText = 'GPS đã tắt. Bạn có thể xem các bước đi bộ.';
        }
        refresh();
        break;
    }
  }

  host.addEventListener('click', handleClick);
  import('./campus-navigation.js')
    .then((module) => {
      if (disposed) return;
      model = module;
      const detour = options.simulation?.detour();
      const initial =
        (detour && model.routeFromPosition(detour.point, options.to)) ??
        model.routeBetweenStops(options.from, options.to);
      if (!initial) throw new Error('Route unavailable');
      replaceRoute(initial);
      if (fix) {
        const pending = fix;
        fix = undefined;
        receivePosition({
          coords: { longitude: pending.point[0], latitude: pending.point[1], accuracy: pending.accuracy },
          timestamp: pending.timestamp
        });
      }
      refresh();
      import('./campus-map.js')
        .then(({ renderWalkingMap }) => {
          if (disposed) return;
          map = renderWalkingMap(mapNode, options.destination);
          map.showRoute(route);
          paintProgress();
          refresh();
        })
        .catch(() => {
          if (!disposed) mapNode.textContent = 'Chưa tải được bản đồ. Các chỉ dẫn từng bước vẫn có ở bên cạnh.';
        });
    })
    .catch(() => {
      if (disposed) return;
      routeError = true;
      gpsWanted = false;
      stopWatch();
      mapNode.textContent = 'Chưa tải được tuyến đi bộ.';
      refresh();
    });

  refresh();
  return {
    visible(next) {
      if (next === visible || disposed) return;
      visible = next;
      if (next) {
        map?.refresh();
        startWatch();
      } else if (watching !== undefined) {
        stopWatch();
        gpsText = 'Định vị tạm dừng khi rời màn dẫn đường.';
      }
      refresh();
    },
    refresh() {
      if (options.simulation || (showingFix && !activeFix())) paintProgress();
      refresh();
    },
    remove() {
      disposed = true;
      stopWatch();
      map?.remove();
      host.removeEventListener('click', handleClick);
      host.replaceChildren();
    }
  };
}
