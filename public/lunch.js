import { syncGame } from './wait.js';
import { walkingLeg } from './live-data.js';
import {
  clock,
  estimateRestaurant,
  findPlans,
  getLocation,
  initialWait,
  money,
  nowMinutes,
  parseEnteredClock,
  placesForMode,
  restaurantsForMode,
  reviewRelevance,
  today,
  walk
} from './model.js';
import {
  advanceJourney,
  beginJourney,
  canChoose,
  clockForDay,
  compareJourney,
  currentEstimate,
  demoDefaults,
  journeyInput,
  returnWalk
} from './journey.js';
import {
  bufferImpact,
  displayPrice,
  drawJourneySteps,
  emptyCard,
  placeName,
  planCard,
  renderJourneyStage,
  timingStatus
} from './lunch-view.js';
import { focusResults, revealCards, revealPage } from './motion.js';
import { $, $$, escape, icon, setErrors, setOptions } from './ui.js';
import { mountWalkingGuide } from './walking-guide.js';

function read(storage, key) {
  try {
    return JSON.parse(window[storage].getItem(key));
  } catch {
    return null;
  }
}

function write(storage, key, value) {
  try {
    if (value === null) window[storage].removeItem(key);
    else window[storage].setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const deadlineKey = 'ichigo.deadline';
const sessionKey = (mode) => 'ichigo.lunch.v4.' + mode;
const planner = $('#planner');
const form = $('#journey-form');
const dialog = $('#journey-dialog');
const journeyNode = $('#journey');
const walkingNode = $('#walking-guide');
const planningMapNode = $('#planning-map');
const fields = $('#journey-dialog-fields');
const preview = $('#journey-preview');
const resultsList = $('#results-list');
const number = (value) => (value === '' ? NaN : Number(value));
const validMinutes = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;

const minuteInput = (name, label, value, min = 0, max = 240) =>
  `<label class="field">${label}<input type="number" inputmode="numeric" name="${name}" value="${value}" min="${min}" max="${max}" step="1" required></label>`;

function mapsUrl(from, to) {
  const start = getLocation(from, 'live')?.map;
  const end = getLocation(to, 'live')?.map;
  if (!end) return '';
  const query = new URLSearchParams({ api: '1', destination: `${end.lat},${end.lng}`, travelmode: 'walking' });
  if (start) query.set('origin', `${start.lat},${start.lng}`);
  return 'https://www.google.com/maps/dir/?' + query.toString();
}

export function mountLunch({ venueRating, getProfile, getReviews, onModeChange, onReview, toast }) {
  const realNow = nowMinutes;
  $('#food-layer').onchange = () => syncPlanningMap();
  const edit = document.createElement('button');
  edit.className = 'text-button edit-plan';
  edit.textContent = 'Chỉnh kế hoạch';
  $('.planning-map-heading').append(edit);
  edit.onclick = () => {
    $('#planner-view').classList.add('editing');
    state.searched = false;
    render();
    window.scrollTo(0, 0);
    window.dispatchEvent(new Event('resize'));
  };
  $('#planning-form form').addEventListener('submit', () => {
    $('#planner-view').classList.remove('editing');
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  });

  let mode = new URL(location.href).searchParams.get('mode') === 'demo' ? 'demo' : 'live';
  let state = read('sessionStorage', sessionKey(mode)) ?? fresh(mode);
  let savedDeadline = read('localStorage', deadlineKey);
  let sort = 'time';
  let shortlist;
  let modal;
  let disposeMap;
  let renderedStatus;
  let lastTick;
  let previewRoute;
  let walkingGuide;
  let guideKey;
  let planningMap;
  let mapImport;
  let mapVisible = false;

  const demo = () => mode === 'demo';
  const journey = () => state.journey;
  const now = () => (demo() ? state.minute : journey() ? clockForDay(realNow(), today(), journey().day) : realNow());
  const persist = () => write('sessionStorage', sessionKey(mode), state);
  const hasJourney = () => Boolean(journey());

  function guideContext() {
    if (previewRoute) return previewRoute;
    const current = journey();
    if (state.guide === 'outbound' && current?.status === 'TRAVELLING') {
      return { phase: 'outbound', from: current.position, to: current.restaurantId };
    }
    if (state.guide === 'return' && current?.status === 'RETURNING') {
      return { phase: 'return', from: current.position, to: current.destination };
    }
    return null;
  }

  function dismissGuide() {
    previewRoute = undefined;
    delete state.guide;
    persist();
    render();
    afterRender();
  }

  function guideTiming(context, minutes, tracked) {
    const current = journey();
    const minute = now();
    const active = ['outbound', 'return'].includes(context.phase);
    const planned = walk(context.from, context.to, 'live');
    let remainingWalk = minutes ?? planned ?? 0;
    if (active && !tracked) remainingWalk = Math.max(0, remainingWalk - Math.max(0, minute - current.stageAt));
    if (context.phase === 'return' || context.phase === 'return-preview') {
      const readyToLeave =
        context.phase === 'return-preview' ? Math.max(minute, current.servedAt + current.meal) : minute;
      return { deadline: current.deadline, arrival: readyToLeave + remainingWalk };
    }
    const input = planInput();
    const venue = getLocation(context.to, 'live');
    const plan = estimateRestaurant(input, venue, {
      dishIndex: active ? current.dishIndex : context.dishIndex,
      travelMinutes: remainingWalk
    });
    return { deadline: input.deadline, arrival: plan?.estimatedArrival };
  }

  function updateGuideVisibility() {
    walkingGuide?.visible(!$('#planner-view').hidden && !document.hidden);
  }

  function renderGuide(context) {
    walkingNode.hidden = !context;
    const key = context && `${mode}/${context.phase}/${context.from}/${context.to}/${context.dishIndex ?? ''}`;
    if (key !== guideKey) {
      walkingGuide?.remove();
      walkingGuide = undefined;
      guideKey = key;
      if (context) {
        const active = ['outbound', 'return'].includes(context.phase);
        const toClass = context.phase === 'return' || context.phase === 'return-preview';
        const primary = {
          outbound: 'Đã đến quán',
          return: 'Đã về lớp',
          'return-preview': 'Tôi đã ăn xong',
          preview: 'Chọn quán và bắt đầu đi'
        }[context.phase];
        const simulation =
          demo() && active
            ? {
                minute: now,
                elapsed: () => now() - journey().stageAt,
                advance(n = 1) {
                  state.minute += n;
                  persist();
                  updateClocks();
                },
                detour: () => state.guideDetour,
                saveDetour(detour) {
                  state.guideDetour = detour;
                  persist();
                }
              }
            : null;
        walkingGuide = mountWalkingGuide(walkingNode, {
          ...context,
          active,
          primary,
          simulation,
          fromName: placeName(context.from),
          toName: placeName(context.to),
          heading: active
            ? toClass
              ? 'Đi bộ về lớp'
              : 'Đi bộ đến quán'
            : toClass
              ? 'Xem tuyến về lớp'
              : 'Xem tuyến đến quán',
          destination: getLocation(context.to, 'live'),
          maps: mapsUrl(active && !demo() ? undefined : context.from, context.to),
          timing: (minutes, tracked) => guideTiming(context, minutes, tracked),
          back: dismissGuide,
          confirm: (minutes) => {
            const action = { outbound: 'arrive', return: 'complete', 'return-preview': 'finish' }[context.phase];
            if (!action) changePlan(context.to, context.dishIndex, true);
            else if (demo()) confirmStage(action, active ? minutes : undefined);
            else transition({ type: action });
          }
        });
      }
    }
    updateGuideVisibility();
    walkingGuide?.refresh();
  }

  function fresh(next) {
    if (next === 'demo')
      return { minute: demoDefaults.now, draft: { ...demoDefaults, deadline: 755 }, searched: false };
    const previous = read('sessionStorage', 'ichigo.lunch.v2.live')?.draft;
    const stored = read('localStorage', deadlineKey);
    return {
      draft: {
        start: getLocation(previous?.start, 'live')?.id ?? '',
        destination: placesForMode('live').find((place) => place.id === previous?.destination)?.id ?? '',
        deadline: previous?.deadline ?? (Number.isInteger(stored) && stored > realNow() ? stored : null),
        meal: previous?.meal ?? 15,
        buffer: previous?.buffer ?? 5
      },
      searched: false
    };
  }

  function preferences() {
    const profile = getProfile(mode);
    const relevance = {};
    if (profile.tastes?.length || profile.needs?.length)
      for (const review of getReviews()) {
        if (review.simulated && !demo()) continue;
        const match = reviewRelevance(profile, review).common.length;
        relevance[review.restaurantId] = Math.max(relevance[review.restaurantId] ?? 0, match);
      }
    return { budget: profile.budget ?? (demo() ? demoDefaults.budget : null), sort, relevance };
  }

  function draftInput() {
    return { ...state.draft, mode: 'live', now: now(), ...preferences() };
  }

  function planInput() {
    return journey() && journey().status !== 'COMPLETED' ? journeyInput(journey(), now(), preferences()) : draftInput();
  }

  function detailPlan(id, dishIndex) {
    const restaurant = getLocation(id, 'live');
    if (!restaurant?.menu || (!hasJourney() && !state.searched)) return null;
    const input = planInput();
    if (
      !getLocation(input.start, 'live') ||
      !placesForMode('live').some((place) => place.id === input.destination) ||
      !Number.isInteger(input.deadline)
    )
      return null;
    return estimateRestaurant(input, restaurant, { dishIndex });
  }

  function fillPlanner() {
    const places = placesForMode('live');
    setOptions(planner.elements.start, places, 'Chọn vị trí');
    const group = document.createElement('optgroup');
    group.label = 'Quán trong danh sách';
    for (const restaurant of restaurantsForMode('live')) group.append(new Option(restaurant.name, restaurant.id));
    planner.elements.start.append(group);
    setOptions(planner.elements.destination, places, 'Chọn điểm về');
    const { start, destination, deadline, meal, buffer } = state.draft;
    for (const [name, value] of Object.entries({
      start,
      destination,
      deadline: Number.isInteger(deadline) ? clock(deadline) : '',
      meal,
      buffer
    })) {
      planner.elements[name].value = value ?? '';
    }
  }

  function syncDraft() {
    const { start, destination, deadline, meal, buffer } = planner.elements;
    const parsed = parseEnteredClock(deadline.value);
    const parsedMeal = number(meal.value);
    const parsedBuffer = number(buffer.value);
    state.draft = {
      start: start.value,
      destination: destination.value,
      deadline: Number.isFinite(parsed) ? parsed : null,
      meal: Number.isFinite(parsedMeal) ? parsedMeal : null,
      buffer: Number.isFinite(parsedBuffer) ? parsedBuffer : null
    };
  }

  function updateClocks() {
    const minute = now();
    $('#demo-bar').hidden = !demo();
    $('#normal-note').hidden = demo();
    $('#mode-name').textContent = demo() ? 'Trình chiếu' : 'Giờ thực';
    document.body.classList.toggle('sim', demo());
    $('#regular').setAttribute('aria-pressed', String(!demo()));
    $('#present').setAttribute('aria-pressed', String(demo()));
    const trip = journey(),
      limit = trip?.deadline ?? state.draft.deadline;
    const pulse = $('#pulse');
    const key = trip?.status ?? 'PLAN';
    const idx =
      { PLAN: 0, SELECTED: 1, TRAVELLING: 1, ARRIVED: 2, REPLANNING: 2, DINING: 3, RETURNING: 4, COMPLETED: 5 }[key] ??
      0;
    const ready = state.searched && Number.isInteger(limit) && (trip || !findPlans(draftInput()).error);
    const planner = $('#planner-view');
    planner.classList.toggle('compact', !!ready && !trip && !planner.classList.contains('editing'));
    const eta = !trip
      ? null
      : key === 'RETURNING'
        ? Math.max(minute, trip.stageAt + returnWalk(trip))
        : key === 'DINING'
          ? Math.max(minute, trip.servedAt + trip.meal) + currentEstimate(trip, minute).inbound
          : (trip.completedAt ?? currentEstimate(trip, minute).estimatedArrival);
    const arr = [
      [demo() ? 'Mô phỏng' : 'Hiện tại', clock(minute)],
      ['Còn lại', Math.max(0, limit - minute) + ' phút'],
      ['Hạn về ' + (trip?.destination ?? state.draft.destination), clock(limit)],
      trip
        ? [
            key === 'REPLANNING' ? 'Nếu chờ tiếp' : key === 'COMPLETED' ? 'Đã về lớp' : 'Dự kiến về',
            eta == null ? '—' : clock(eta)
          ]
        : ['Xuất phát', state.draft.start]
    ];
    if (key === 'COMPLETED') {
      pulse.innerHTML = '';
      return;
    }
    if (['SELECTED', 'TRAVELLING'].includes(key)) arr[3][0] = 'Về ước tính';
    if (trip && ['ARRIVED', 'REPLANNING'].includes(key)) {
      const expired = minute >= trip.waitingUntil[trip.restaurantId];
      if (trip.waitingUntil[trip.restaurantId] == null) arr[3] = ['Dự kiến về', 'Chưa rõ'];
      else if (expired) arr[3] = ['Dự kiến về', 'Cập nhật'];
      else if (trip.quotedAt == null) arr[3][0] = 'Về ước tính';
    }
    const view =
      (ready && !planner.classList.contains('editing')) || trip
        ? '<div class="ribbon">' +
          arr.map(([l, v]) => '<div><small>' + l + '</small><b>' + v + '</b></div>').join('') +
          '</div><div class="seq">' +
          ['Chọn quán', 'Đến quán', key === 'REPLANNING' ? 'Tính lại' : 'Chờ món', 'Dùng bữa', 'Về lớp']
            .map(
              (x, i) =>
                '<span class="' +
                (idx === i ? 'current' : idx > i ? 'passed' : '') +
                '"><b>' +
                (idx > i ? '✓' : i + 1) +
                '</b>' +
                x +
                '</span>'
            )
            .join('<i></i>') +
          '</div>'
        : '';
    if (pulse.innerHTML !== view) pulse.innerHTML = view;

    $('#demo-time').textContent = demo() ? clock(minute) : '';
    for (const node of $$('[data-live-only]')) node.hidden = demo();
    $('#planning-clock').textContent = `${demo() ? 'Giờ mô phỏng' : 'Giờ hiện tại'} ${clock(minute)}`;
    $('#deadline-actions').hidden = false;
    $('[data-lunch="forget-deadline"]').hidden = !Number.isInteger(savedDeadline);
    const deadline = state.draft.deadline;
    const left = deadline - minute;
    $('#lunch-window').textContent = Number.isInteger(deadline)
      ? left > 0
        ? `Bạn có ${left} phút để ăn trưa và quay lại lớp.`
        : 'Giờ cần về đã qua. Chọn giờ muộn hơn trong hôm nay.'
      : !demo() && savedDeadline != null && savedDeadline <= minute
        ? `Giờ đã lưu (${clock(savedDeadline)}) đã qua hôm nay. Hãy chọn lại.`
        : 'Chọn giờ cần về để biết bạn còn bao nhiêu phút.';
    const { budget } = preferences();
    $('#plan-budget').innerHTML =
      (budget ? `Ngân sách ${money(budget)}` : 'Chưa đặt ngân sách') +
      ' · <button type="button" class="text-button" data-open="profile">Chỉnh khẩu vị</button>';
    const guide = Boolean(guideContext() && !$('#planner-view').hidden);
    $('#journey-nav').hidden = !hasJourney() || guide;
    $('#journey-bar').hidden = !hasJourney() || journey().status === 'COMPLETED' || guide;
    if (!$('#planner-view').hidden)
      for (const page of ['ke-hoach', 'hanh-trinh']) {
        const link = $(`[data-page="${page}"]`);
        if ((hasJourney() && !guide ? 'hanh-trinh' : 'ke-hoach') === page) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      }
    if (hasJourney()) {
      const remaining = journey().deadline - minute;
      $('#journey-clock').innerHTML =
        `<time>${clock(minute)}</time><span>${remaining >= 0 ? `Còn ${remaining} phút` : `Qua hạn ${-remaining} phút`}</span><span>Hạn về ${clock(journey().deadline)}</span>`;
    }
  }

  function syncPlanningMap() {
    const visible = !$('#planner-view').hidden && !$('#planning-form').hidden;
    if (!visible) {
      if (mapVisible) planningMap?.closePopup();
      mapVisible = false;
      return;
    }
    if (!planningMap) {
      mapImport ??= import('./campus-map.js')
        .then(({ renderPlanningMap }) => {
          planningMap = renderPlanningMap(planningMapNode, {
            pick(field, id) {
              const select = planner.elements[field];
              select.value = id;
              select.dispatchEvent(new Event('input', { bubbles: true }));
              select.focus({ preventScroll: true });
            },
            preview: (id, dishIndex) => directions(false, id, dishIndex)
          });
          syncPlanningMap();
        })
        .catch(() => {
          planningMapNode.textContent = 'Chưa tải được bản đồ. Bạn vẫn có thể chọn vị trí trong form bên cạnh.';
        });
      return;
    }
    const { start, destination } = state.draft;
    const options = shortlist?.options ?? [];
    const note = $('#planning-map-note');
    const instruction = matchMedia('(pointer: coarse)').matches
      ? 'Kéo hoặc chụm hai ngón để xem bản đồ. Chạm ghim để chọn điểm.'
      : 'Kéo để di chuyển. Nhấp vào bản đồ rồi cuộn để zoom.';
    note.textContent = instruction;
    $('#planning-map-fit').disabled = false;
    $('#planning-key-start').hidden = !getLocation(start, 'live');
    $('#planning-key-back').hidden = !getLocation(destination, 'live');
    $('#planning-key-options').hidden = !options.length;
    const results = state.searched && !$('#planner-view').classList.contains('editing') && !shortlist?.error;
    $('#food-layer').parentElement.hidden = results;
    planningMap.update({
      mode,
      start,
      destination,
      options: results ? options : [],
      layer: results ? 'results' : $('#food-layer').checked ? 'food' : 'campus'
    });
    if (!mapVisible) planningMap.refresh();
    mapVisible = true;
  }

  function renderResults() {
    const error = $('#planner-error');
    const summary = $('#results-summary');
    $('#sort-field').hidden = true;
    summary.textContent = '';
    const input = draftInput();
    shortlist = state.searched ? findPlans(input) : undefined;
    syncPlanningMap();
    if (!state.searched) {
      error.hidden = true;
      resultsList.innerHTML = emptyCard(
        'Tìm quán theo giờ về lớp',
        'Các quán có đủ thời gian dự phòng sẽ được ưu tiên.'
      );
      return;
    }
    error.textContent = shortlist.error ?? '';
    error.hidden = !shortlist.error;
    if (shortlist.error) {
      resultsList.innerHTML = emptyCard('Chưa tính được kế hoạch', shortlist.error);
      return;
    }
    const { options, tight, overBudget, available } = shortlist;
    $('#sort-field').hidden = options.length + tight.length + overBudget.length < 2;
    summary.textContent = `${available} phút · ${placeName(input.start)} → ${placeName(input.destination)} · Hạn ${clock(input.deadline)} · ${options.length} quán đủ dự phòng${tight.length ? `, ${tight.length} quán kịp giờ nhưng thiếu dự phòng` : ''}`;
    const card = (p, main = false) => {
      const { restaurant: r, item, estimatedArrival: end, remainingMinutes: spare, priceEstimate: price } = p;
      const attrs = ' data-venue="' + escape(r.id) + '" data-dish="' + item.index + '"';
      const delta = p.actualMargin;
      const note =
        spare < 0 ? 'Thiếu ' + -spare + ' phút dự phòng' : delta === 0 ? 'Vừa kịp' : 'Sớm ' + delta + ' phút';
      const priceText = price ? displayPrice(item.price, r) : '';
      const steps = [
        ['Đi', p.outbound, 'M13 4a1 1 0 1 1 0 .1M6 13l2-4 5-2 2 5 4 1M13 8l-2 6 4 3 1 5M11 14l-2 5-4 2'],
        ['Chờ', p.wait, 'M12 3a9 9 0 1 0 .01 0M12 7v5l3 2'],
        ['Ăn', p.meal, 'M4 3v5q0 4 3 4t3-4V3M7 3v18M19 21V3q-5 3-4 11h4'],
        ['Về', p.inbound, 'M3 11l9-8 9 8M5 10v11h14V10M10 21v-7h4v7']
      ];
      const line = steps
        .map(
          ([title, n, path]) =>
            `<div><svg viewBox="0 0 24 24"><path d="${path}"/></svg><span>${title} <b>${n} phút</b></span></div>`
        )
        .join('');
      return `<article class="choice5 ${main ? 'lead5' : ''}" data-plan="${escape(r.id)}">
      ${main ? '' : `<a href="#quan/${r.id}" class="photo5" aria-label="${escape(r.name)}">${icon('pin')}${r.image ? '<img loading="lazy" referrerpolicy="no-referrer" alt="" src="' + escape(r.image) + '">' : ''}</a>`}
      <div class="name5"><a href="#quan/${r.id}">${escape(r.name)}</a>${main ? venueRating(r, 'popup') : '<small>' + escape(item.dish) + (priceText ? ' · ' + priceText : '') + '</small>'}</div>
      <div class="eta5"><span>Về ${escape(input.destination)}</span> <b>${clock(end)}</b><em class="${spare < 0 ? 'risk' : ''}">${note}</em></div>
      ${main ? '<div class="line5">' + line + '</div>' : ''}
      <div class="act5">${main ? '<button class="button button-plain" data-lunch="route-plan"' + attrs + '>Xem tuyến</button>' : ''}<button class="button button-primary" data-lunch="${main ? 'go-now' : 'route-plan'}"${attrs}>${main ? 'Bắt đầu đi' : 'Xem tuyến'} ${icon('arrow')}</button></div></article>`;
    };
    const section = (kind, label, items) =>
      items.length
        ? `<section class="collection ${kind}"><h3>${label} <small>${items.length}</small></h3>${items.map((p) => card(p)).join('')}</section>`
        : '';
    resultsList.innerHTML =
      (options.length
        ? `<p class="wait-note9">Thời gian chờ là ước tính riêng của từng quán.</p><div class="featured-plans">${options
            .slice(0, 2)
            .map((p) => card(p, true))
            .join('')}</div>`
        : emptyCard('Chưa có quán phù hợp', 'Thử đổi giờ về hoặc thời gian ăn.')) +
      section('remaining', 'Các quán khác', options.slice(2)) +
      section('tight', 'Không đủ thời gian dự phòng', tight) +
      section('budget', 'Vượt ngân sách ' + (input.budget ? money(input.budget) : ''), overBudget);
  }

  function renderJourney() {
    if (!journey()) return;
    let content = $('#journey-stage');
    if (!content) {
      journeyNode.innerHTML =
        '<div class="journey-shell"><div class="journey-top"><div class="ux u444"><ol class="u444-st" aria-label="Tiến độ hành trình"></ol></div><button type="button" class="text-button" data-lunch="cancel">Hủy hành trình</button></div><div id="journey-stage"></div></div>';
      content = $('#journey-stage');
    }
    const current = journey();
    drawJourneySteps($('.u444-st', journeyNode), current.status, renderedStatus);
    $('[data-lunch="cancel"]', journeyNode).hidden = current.status === 'COMPLETED';
    const expanded = $('.other-choices', content)?.open;
    const openTimings = new Set(
      $$('.path-card .plan-timing[open]', content).map((node) => node.closest('.path-card').dataset.venue)
    );
    const previousFocus = document.activeElement;
    content.innerHTML = renderJourneyStage(current, compareJourney(current, now(), preferences()), {
      demo: demo(),
      now: now(),
      venueRating
    });
    if (expanded && $('.other-choices', content)) $('.other-choices', content).open = true;
    for (const details of $$('.path-card .plan-timing', content))
      details.open = openTimings.has(details.closest('.path-card').dataset.venue);
    if (previousFocus?.dataset.lunch && !previousFocus.isConnected) {
      $$('[data-lunch]', content)
        .find(
          (button) =>
            button.dataset.lunch === previousFocus.dataset.lunch && button.dataset.venue === previousFocus.dataset.venue
        )
        ?.focus({ preventScroll: true });
    }
    syncGame();
    renderedStatus = current.status;
  }

  function render() {
    const context = guideContext();
    const j = journey();
    if (j?.status === 'REPLANNING' && j.quotedAt != null && now() >= j.waitingUntil[j.restaurantId]) {
      state.journey = advanceJourney(j, { type: 'keep' }, now());
      persist();
    }
    updateClocks();
    $('#planner-view').setAttribute(
      'aria-labelledby',
      context ? 'walking-title' : hasJourney() ? 'journey-title' : 'planner-title'
    );
    $('#planning-form').hidden = hasJourney() || Boolean(context);
    $('#planning-results').hidden = hasJourney() || Boolean(context);
    journeyNode.hidden = !hasJourney() || Boolean(context);
    renderGuide(context);
    if (context || hasJourney()) syncPlanningMap();
    if (context) {
      syncGame();
      return;
    }
    if (hasJourney()) renderJourney();
    else {
      journeyNode.replaceChildren();
      syncGame();
      renderedStatus = undefined;
      renderResults();
    }
  }

  function tick() {
    walkingGuide?.refresh();
    const minute = now();
    if (lastTick === minute) return;
    lastTick = minute;
    if (!demo()) render();
    if (modal?.type === 'delay') updateDelayPreview();
  }

  function changeMode(next, reset = false) {
    $('#planner-view').classList.remove('editing');

    previewRoute = undefined;
    mode = next;
    state = (reset ? null : read('sessionStorage', sessionKey(mode))) ?? fresh(mode);
    sort = 'time';
    $('#plan-sort').value = sort;
    fillPlanner();
    const url = new URL(location.href);
    if (demo()) url.searchParams.set('mode', 'demo');
    else url.searchParams.delete('mode');
    url.hash = hasJourney() ? 'hanh-trinh' : 'ke-hoach';
    const reloadPage = url.hash !== location.hash;
    const nextHash = url.hash;
    url.hash = location.hash;
    history.replaceState(history.state, '', url);
    if (reloadPage) location.hash = nextHash;
    persist();
    onModeChange();
    render();
    afterRender();
  }

  function afterRender(element) {
    if (!element && !$('#planner-view').hidden) {
      if (
        matchMedia('(max-width:949px)').matches &&
        $('#planner-view').classList.contains('compact') &&
        !guideContext()
      )
        $('#results-title').scrollIntoView({ block: 'start', behavior: 'instant' });
      else window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    const heading =
      element ?? $(guideContext() ? '#walking-title' : hasJourney() ? '#journey-title' : '#results-title');
    if ($('#planner-view').hidden || !heading) return;
    focusResults(heading);
    revealPage(heading.closest('.journey-title, .section-heading') ?? heading);
  }

  function setJourney(next, minute, guide = null) {
    if (!next) return false;
    state.journey = next;
    previewRoute = undefined;
    if (guide) state.guide = guide;
    else delete state.guide;
    delete state.guideDetour;
    if (demo()) state.minute = minute;
    persist();
    render();
    return true;
  }

  function transition(action, minute = now(), focus = true) {
    const next = advanceJourney(journey(), action, minute);
    const guide = next?.status === 'RETURNING' ? 'return' : action.type === 'depart' ? 'outbound' : null;
    if (!setJourney(next, minute, guide)) return false;
    if (focus && !dialog.open) afterRender();
    return true;
  }

  function open(type, title, description, html, button, handler) {
    modal = { type, handler };
    $('#journey-dialog-title').textContent = title;
    $('#journey-dialog-description').textContent = description;
    fields.innerHTML = html ?? '';
    preview.hidden = true;
    preview.innerHTML = '';
    const submit = $('#journey-dialog-submit');
    submit.hidden = !button;
    submit.textContent = button ?? '';
    $('#journey-dialog-close').textContent = button ? 'Hủy' : 'Đóng';
    setErrors(form, {});
    dialog.showModal();
  }

  function changePlan(id, index, start = false) {
    const current = journey();
    if (!canChoose(current?.status)) return;
    const chosen = detailPlan(id, index);
    if (!chosen || chosen.actualMargin < 0)
      return toast('Quán này không còn kịp giờ về. Bạn có thể tìm phương án khác.');
    const first = !current || current.status === 'COMPLETED';
    const changing = !first && current.restaurantId !== id;
    function confirm() {
      const plan = detailPlan(id, index);
      if (!plan || plan.actualMargin < 0) return 'Quán này không còn kịp giờ về. Hãy chọn phương án khác.';
      const minute = now();
      let next = first
        ? beginJourney({ ...planInput(), now: minute }, plan, today())
        : advanceJourney(journey(), { type: 'switch', plan }, minute);
      if (start && next?.status === 'SELECTED') next = advanceJourney(next, { type: 'depart' }, minute);
      if (!setJourney(next, minute, (start || changing) && next?.status === 'TRAVELLING' ? 'outbound' : null))
        return 'Bạn đang ở một chặng khác. Hãy quay lại hành trình.';
      if (location.hash !== '#hanh-trinh') location.hash = '#hanh-trinh';
      else if (!dialog.open) afterRender();
      return undefined;
    }
    if (changing || !chosen.inBudget || chosen.remainingMinutes < 0) {
      open(
        'choose',
        changing ? 'Xác nhận đổi quán' : 'Xác nhận chọn quán',
        `${chosen.restaurant.name} · ${chosen.item.dish} · ${displayPrice(chosen.item.price, chosen.restaurant)}`,
        timingStatus(chosen) +
          (!chosen.inBudget ? '<p class="journey-lead">Giá tham khảo vượt ngân sách của bạn.</p>' : ''),
        changing ? 'Đổi quán' : 'Chọn quán',
        confirm
      );
    } else {
      const error = confirm();
      if (error) toast(error);
    }
  }

  function campusMap(from, target) {
    const journeyPoints = [...new Set([from, target].filter(Boolean))];
    const leg = journeyPoints.length === 2 ? walkingLeg(from, target) : null;
    const legs = leg ? [{ from, to: target, ...leg }] : [];
    const title = leg ? 'Tuyến đi bộ' : target ? placeName(target) : 'Bản đồ quanh Bách Khoa';
    const description = leg
      ? journeyPoints.map(placeName).join(' → ')
      : target
        ? (getLocation(target, 'live')?.area ?? getLocation(target, 'live')?.access)
        : 'Các giảng đường và quán đã đối chiếu địa chỉ.';
    const maps = mapsUrl(from, target);
    const distance = (meters) =>
      meters < 1000 ? `${meters} m` : `${(meters / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} km`;
    open(
      'map',
      title,
      description,
      `<div id="campus-map" class="campus-map${leg ? ' campus-map-route' : ''}" aria-label="Bản đồ đi bộ Bách Khoa" role="region" tabindex="0"><p role="status">Đang tải bản đồ…</p></div>
      ${leg ? `<p class="route-estimate"><strong>${leg.minutes} phút · ${distance(leg.meters)}</strong></p>` : !target ? '<p class="campus-key"><span><i></i> Giảng đường</span><span><i></i> Quán ăn</span></p>' : ''}
      <p class="journey-lead">${target ? 'Tuyến đi bộ ước tính theo bản đồ. Lối vào và giờ mở cổng có thể thay đổi.' : 'Chọn một ghim để xem tên và địa chỉ.'}</p>
      ${maps ? `<details class="walking-options"><summary>Tùy chọn</summary><a class="button button-text" href="${escape(maps)}" target="_blank" rel="noopener noreferrer">Mở Google Maps ↗</a></details>` : ''}`
    );
    dialog.classList.add('campus-map-dialog');
    const host = $('#campus-map');
    Promise.all([import('./campus-map.js'), import('./campus-paths.js')])
      .then(([{ renderCampusMap }, { campusPaths }]) => {
        if (dialog.open && host.isConnected)
          disposeMap = renderCampusMap(host, { journeyPoints, legs, target, paths: campusPaths });
      })
      .catch(() => {
        if (host.isConnected)
          host.textContent = 'Chưa tải được bản đồ. Bạn có thể dùng thông tin tuyến hoặc mở Google Maps.';
      });
  }

  function directions(isReturn, id, dishIndex) {
    const current = journey();
    const target = isReturn ? current?.destination : (id ?? current?.restaurantId);
    const from = current && current.status !== 'COMPLETED' ? current.position : state.draft.start;
    if (!getLocation(target, 'live') || (from && !walkingLeg(from, target)))
      return toast('Chưa có tuyến đi bộ cho hai điểm này.');
    if ($('#planner-view').hidden) {
      campusMap(from, target);
      return;
    }
    if (!from) return toast('Chọn vị trí hiện tại trong Kế hoạch để xem đường đi.');
    if (!isReturn && !id && current?.status === 'SELECTED') return transition({ type: 'depart' });
    if (isReturn && current?.status === 'RETURNING') state.guide = 'return';
    else if (!isReturn && (!id || id === current?.restaurantId) && current?.status === 'TRAVELLING')
      state.guide = 'outbound';
    else previewRoute = { phase: isReturn ? 'return-preview' : 'preview', from, to: target, dishIndex };
    persist();
    render();
    afterRender();
  }

  function confirmStage(type, left) {
    const j = journey();
    const extra = {
      arrive: currentEstimate(j, now()).outbound,
      complete: Math.max(0, j.stageAt + returnWalk(j) - now()),
      dine: 0,
      finish: Math.max(0, j.servedAt + j.meal - now())
    };
    transition({ type }, now() + (demo() ? (left ?? extra[type]) : 0));
  }
  function updateDelayPreview() {
    const j = journey(),
      at = now(),
      n = number(form.elements.wait.value);
    const max = j.deadline - at - j.meal - currentEstimate(j, at).inbound - j.buffer;
    $('#spent').textContent = 'Đã chờ ' + (at - j.arrivedAt) + ' phút';
    $('#limit6').textContent = max < 0 ? 'Không còn đủ dự phòng' : 'Có thể chờ thêm ' + max + ' phút để giữ dự phòng';
    const custom = !fields.querySelector('.custom6').hidden;
    for (const b of fields.querySelectorAll('[data-extra]'))
      b.setAttribute('aria-pressed', String(custom ? b.dataset.extra === 'other' : +b.dataset.extra === n));
    const valid = form.elements.wait.value !== '' && validMinutes(n, 0, 240);
    $('#journey-dialog-submit').disabled = !valid;
    preview.hidden = false;
    if (!valid) {
      preview.hidden = true;
      return;
    }
    const result = estimateRestaurant(journeyInput(j, at), getLocation(j.restaurantId, 'live'), {
      dishIndex: j.dishIndex,
      wait: n
    });
    preview.innerHTML = '<small>Nếu tiếp tục chờ</small>' + timingStatus(result);
  }
  function delay() {
    const j = journey();
    open(
      'delay',
      'Quán báo còn chờ bao lâu?',
      'Hỏi nhân viên số phút còn phải chờ để tính lại giờ về.',
      `
      <div class="spent6"><b id="spent"></b><span id="limit6"></span></div>
      <div class="presets6">${[5, 10, 15, 20, 25].map((n) => '<button type="button" data-extra="' + n + '">' + n + ' phút</button>').join('')}<button type="button" data-extra="other">Khác</button></div>
      <label class="custom6" ${demo() && j.changes.length ? '' : 'hidden'}>Số phút còn chờ<input type="number" name="wait" min="0" max="240" placeholder="Ví dụ 12" value="${demo() ? (j.changes.length ? initialWait(getLocation(j.restaurantId)) : 25) : ''}"></label>
      <button type="button" class="text-button" data-lunch="unknown-wait">Chưa rõ, tìm quán khác</button>`,
      'Tính lại giờ về',
      () => {
        const wait = number(form.elements.wait.value);
        if (!validMinutes(wait, 0, 240)) return 'Kiểm tra số phút chờ.';
        if (!transition({ type: 'report', wait }, now())) return 'Hãy xác nhận đã đến quán.';
      }
    );
    for (const b of fields.querySelectorAll('[data-extra]'))
      b.onclick = () => {
        const custom = b.dataset.extra === 'other',
          input = form.elements.wait;
        const label = fields.querySelector('.custom6');
        if (custom && label.hidden) input.value = '';
        if (!custom) input.value = b.dataset.extra;
        label.hidden = !custom;
        updateDelayPreview();
        if (custom) input.focus();
      };
    updateDelayPreview();
  }

  function endJourney() {
    delete state.journey;
    delete state.guide;
    delete state.guideDetour;
    previewRoute = undefined;
    persist();
    render();
    if (location.hash === '#ke-hoach') afterRender();
    else location.hash = '#ke-hoach';
  }

  const actions = {
    demo: () => changeMode('demo'),
    live: () => changeMode('live'),
    reset: () =>
      open(
        'reset',
        'Đặt lại tình huống mẫu?',
        'Hành trình, khẩu vị và đánh giá thử của tình huống này sẽ được đặt lại.',
        '',
        'Đặt lại',
        () => {
          write('sessionStorage', 'ichigo.demo.profile', null);
          write('sessionStorage', 'ichigo.demo.reviews', null);
          changeMode('demo', true);
        }
      ),
    clock: () =>
      open(
        'clock',
        'Chỉnh giờ mô phỏng',
        'Đồng hồ giữ nguyên cho đến khi bạn xác nhận một mốc mới.',
        `<label class="field">Giờ hiện tại<input inputmode="numeric" name="minute" placeholder="VD 11:45" value="${now() < 1440 ? clock(now()) : ''}" maxlength="5" autocomplete="off" data-clock-input required></label>`,
        'Cập nhật giờ',
        (values) => {
          const minute = parseEnteredClock(values.get('minute'));
          if (!Number.isInteger(minute)) return 'Chọn giờ mô phỏng hợp lệ.';
          if (journey() && (minute < now() || journey().status === 'COMPLETED'))
            return 'Hãy chọn giờ từ mốc hiện tại trở đi hoặc đặt lại tình huống.';
          state.minute = minute;
          persist();
          render();
        }
      ),
    'save-deadline': () => {
      syncDraft();
      const { deadline } = state.draft;
      if (!Number.isInteger(deadline) || deadline <= now())
        return toast('Chọn giờ cần về muộn hơn giờ hiện tại rồi lưu.');
      if (!write('localStorage', deadlineKey, deadline)) return toast('Trình duyệt chưa cho phép lưu giờ này.');
      savedDeadline = deadline;
      updateClocks();
      toast(`Đã lưu giờ cần về ${clock(deadline)}.`);
    },
    'forget-deadline': () => {
      if (!write('localStorage', deadlineKey, null)) return toast('Trình duyệt chưa cho phép xóa giờ đã lưu.');
      savedDeadline = null;
      updateClocks();
      toast('Đã xóa giờ cần về thường dùng.');
    },
    'go-now': (button) => changePlan(button.dataset.venue, Number(button.dataset.dish), true),
    choose: (button) => changePlan(button.dataset.venue, Number(button.dataset.dish)),
    'map-overview': () => campusMap(),
    'map-fit': () => planningMap?.fit(),
    'route-plan': (button) => directions(false, button.dataset.venue, Number(button.dataset.dish)),
    'route-out': (button) => directions(false, button.dataset.venue),
    'route-return': () => directions(true),
    arrive: () => confirmStage('arrive'),
    'skip-wait': (b) => {
      if (demo() && journey()?.status === 'ARRIVED') {
        state.minute += Number(b.dataset.add);
        persist();
        render();
      }
    },
    delay,
    'unknown-wait': () => {
      dialog.close();
      transition({ type: 'unknown-wait' });
    },
    keep: () => transition({ type: 'keep' }),
    meal: () =>
      open(
        'meal',
        'Chỉnh thời gian ăn',
        'Hạn về và thời gian dự phòng giữ nguyên.',
        minuteInput('meal', 'Dùng bữa (phút)', journey().meal, 5, 60),
        'Tính lại',
        (values) =>
          transition({ type: 'meal', minutes: number(values.get('meal')) }) ? undefined : 'Nhập từ 5 đến 60 phút.'
      ),
    dine: () => confirmStage('dine'),
    'correct-time': () => {
      const j = journey();
      open(
        'served',
        'Bạn nhận món lúc mấy giờ?',
        'Điều chỉnh nếu bạn quên xác nhận.',
        `<label class="field">Giờ nhận món<input name="served" type="time" value="${clock(j.servedAt % 1440)}"></label>`,
        'Lưu giờ nhận',
        (values) => {
          const t = parseEnteredClock(values.get('served'));
          const at = t + (t < j.arrivedAt % 1440 ? 1440 : 0) + Math.floor(j.arrivedAt / 1440) * 1440;
          if (!Number.isInteger(at) || at < j.arrivedAt || at > now())
            return 'Chọn thời điểm từ khi đến quán tới hiện tại.';
          setJourney({ ...j, servedAt: at, stageAt: at }, now());
        }
      );
    },
    finish: () => confirmStage('finish'),
    return: () => transition({ type: 'return' }),
    complete: () => confirmStage('complete'),
    review: () => {
      const current = journey();
      const restaurant = getLocation(current.restaurantId);
      const dayOffset = Math.floor(current.arrivedAt / 1440);
      const visitDate = new Date(Date.parse(current.day) + dayOffset * 86400000).toISOString().slice(0, 10);
      const waitMinutes = current.servedAt - current.arrivedAt;
      onReview(restaurant.id, {
        ...restaurant.menu[current.dishIndex],
        date: demo() ? today() : visitDate,
        visitTime: clock(current.arrivedAt % 1440),
        waitMinutes: validMinutes(waitMinutes, 0, 240) ? waitMinutes : undefined
      });
    },
    cancel: () =>
      open('cancel', 'Hủy hành trình này?', 'Bạn có thể quay về lập kế hoạch mới.', '', 'Hủy hành trình', endJourney),
    new: endJourney
  };

  fillPlanner();
  planner.addEventListener('input', () => {
    syncDraft();
    state.searched = false;
    persist();
    updateClocks();
    renderResults();
  });
  planner.addEventListener('submit', (event) => {
    event.preventDefault();
    syncDraft();
    state.searched = true;
    persist();
    render();
    if (!shortlist?.error) {
      revealCards($('.featured-plans', resultsList));
      afterRender();
    }
  });
  $('#plan-sort').addEventListener('change', (event) => {
    sort = event.target.value;
    renderResults();
  });
  form.addEventListener('input', () => {
    if (modal?.type === 'delay') updateDelayPreview();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!modal?.handler) return;
    const error = modal.handler(new FormData(form));
    if (error) setErrors(form, { general: error });
    else {
      dialog.close();
      if (hasJourney() && !$('#planner-view').hidden) afterRender();
    }
  });
  dialog.addEventListener('close', () => {
    modal = null;
    disposeMap?.();
    disposeMap = undefined;
    dialog.classList.remove('campus-map-dialog');
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-lunch]');
    if (button) actions[button.dataset.lunch]?.(button);
  });
  window.addEventListener('pageshow', tick);
  document.addEventListener('visibilitychange', () => {
    updateGuideVisibility();
    if (!document.hidden) tick();
  });
  setInterval(() => {
    if (!demo() && !document.hidden) tick();
  }, 1000);
  return {
    mode: () => mode,
    journey,
    render,
    detailPlan,
    venueContext: () => planInput().start,
    guideActive: () => Boolean(guideContext()),
    updateGuideVisibility() {
      updateClocks();
      updateGuideVisibility();
      syncPlanningMap();
    }
  };
}

document.addEventListener(
  'error',
  (event) => {
    if (event.target.matches?.('.photo5 img')) event.target.remove();
  },
  true
);
