import { walkingLeg } from './live-data.js';
import { clock, estimateRestaurant, findPlans, getLocation, money, nowMinutes, parseEnteredClock, placesForMode, restaurantsForMode, reviewRelevance, today, walk } from './model.js';
import { advanceJourney, beginJourney, canChoose, clockForDay, compareJourney, currentEstimate, demoDefaults, journeyInput, returnWalk } from './journey.js';
import { bufferImpact, displayPrice, drawJourneySteps, emptyCard, placeName, planCard, renderJourneyStage, timingStatus } from './lunch-view.js';
import { focusResults, revealCards, revealPage } from './motion.js';
import { $, $$, escape, icon, setErrors, setOptions } from './ui.js';
import { mountWalkingGuide } from './walking-guide.js';

function read(storage, key) {
  try { return JSON.parse(window[storage].getItem(key)); }
  catch { return null; }
}

function write(storage, key, value) {
  try {
    if (value === null) window[storage].removeItem(key);
    else window[storage].setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

const deadlineKey = 'ichigo.deadline';
const sessionKey = mode => 'ichigo.lunch.v3.' + mode;
const planner = $('#planner');
const form = $('#journey-form');
const dialog = $('#journey-dialog');
const journeyNode = $('#journey');
const walkingNode = $('#walking-guide');
const planningMapNode = $('#planning-map');
const fields = $('#journey-dialog-fields');
const preview = $('#journey-preview');
const resultsList = $('#results-list');
const number = value => value === '' ? NaN : Number(value);
const validMinutes = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;

const minuteInput = (name, label, value, min = 0, max = 240) => `<label class="field">${label}<input type="number" inputmode="numeric" name="${name}" value="${value}" min="${min}" max="${max}" step="1" required></label>`;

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
  const now = () => demo() ? state.minute : journey() ? clockForDay(realNow(), today(), journey().day) : realNow();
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
      const readyToLeave = context.phase === 'return-preview' ? Math.max(minute, current.servedAt + current.meal) : minute;
      return { deadline: current.deadline, arrival: readyToLeave + remainingWalk };
    }
    const input = planInput();
    const venue = getLocation(context.to, 'live');
    const plan = estimateRestaurant(input, venue, {
      dishIndex: active ? current.dishIndex : context.dishIndex, travelMinutes: remainingWalk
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
        const primary = { outbound: 'Đã đến quán', return: 'Đã về lớp', 'return-preview': 'Tôi đã ăn xong', preview: 'Chọn quán và bắt đầu đi' }[context.phase];
        const simulation = demo() && active ? {
          minute: now,
          elapsed: () => now() - journey().stageAt,
          advance() {
            state.minute++;
            persist();
            updateClocks();
          },
          detour: () => state.guideDetour,
          saveDetour(detour) {
            state.guideDetour = detour;
            persist();
          }
        } : null;
        walkingGuide = mountWalkingGuide(walkingNode, {
          ...context, active, primary, simulation, fromName: placeName(context.from), toName: placeName(context.to),
          heading: active ? (toClass ? 'Đi bộ về lớp' : 'Đi bộ đến quán') : (toClass ? 'Xem tuyến về lớp' : 'Xem tuyến đến quán'),
          destination: getLocation(context.to, 'live'), maps: mapsUrl(active && !demo() ? undefined : context.from, context.to),
          timing: (minutes, tracked) => guideTiming(context, minutes, tracked),
          back: dismissGuide,
          confirm: minutes => {
            const action = { outbound: 'arrive', return: 'complete', 'return-preview': 'finish' }[context.phase];
            if (!action) changePlan(context.to, context.dishIndex, true);
            else if (demo()) elapsedDialog(action, active ? minutes : undefined);
            else transition({ type: action });
          }
        });
      }
    }
    updateGuideVisibility();
    walkingGuide?.refresh();
  }

  function fresh(next) {
    if (next === 'demo') return { minute: demoDefaults.now, draft: { ...demoDefaults, deadline: 755 }, searched: true };
    const previous = read('sessionStorage', 'ichigo.lunch.v2.live')?.draft;
    const stored = read('localStorage', deadlineKey);
    return { draft: {
      start: getLocation(previous?.start, 'live')?.id ?? '',
      destination: placesForMode('live').find(place => place.id === previous?.destination)?.id ?? '',
      deadline: previous?.deadline ?? (Number.isInteger(stored) && stored > realNow() ? stored : null),
      meal: previous?.meal ?? 15, buffer: previous?.buffer ?? 5
    }, searched: false };
  }

  function preferences() {
    const profile = getProfile(mode);
    const relevance = {};
    if (profile.tastes?.length || profile.needs?.length) for (const review of getReviews()) {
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
    if (!getLocation(input.start, 'live') || !placesForMode('live').some(place => place.id === input.destination) || !Number.isInteger(input.deadline)) return null;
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
    for (const [name, value] of Object.entries({ start, destination, deadline: Number.isInteger(deadline) ? clock(deadline) : '', meal, buffer })) {
      planner.elements[name].value = value ?? '';
    }
  }

  function syncDraft() {
    const { start, destination, deadline, meal, buffer } = planner.elements;
    const parsed = parseEnteredClock(deadline.value);
    const parsedMeal = number(meal.value);
    const parsedBuffer = number(buffer.value);
    state.draft = { start: start.value, destination: destination.value, deadline: Number.isFinite(parsed) ? parsed : null,
      meal: Number.isFinite(parsedMeal) ? parsedMeal : null, buffer: Number.isFinite(parsedBuffer) ? parsedBuffer : null };
  }

  function updateClocks() {
    const minute = now();
    $('#demo-bar').hidden = !demo();
    $('#demo-time').textContent = demo() ? clock(minute) : '';
    for (const node of $$('[data-live-only]')) node.hidden = demo();
    $('#planning-clock').textContent = `Giờ hiện tại ${clock(minute)}`;
    $('#deadline-actions').hidden = demo();
    $('[data-lunch="forget-deadline"]').hidden = !Number.isInteger(savedDeadline);
    const deadline = state.draft.deadline;
    const left = deadline - minute;
    $('#lunch-window').textContent = Number.isInteger(deadline) ? left > 0
      ? `Bạn có ${left} phút để ăn trưa và quay lại lớp.` : 'Giờ cần về đã qua. Chọn giờ muộn hơn trong hôm nay.'
      : !demo() && savedDeadline != null && savedDeadline <= minute
        ? `Giờ đã lưu (${clock(savedDeadline)}) đã qua hôm nay. Hãy chọn lại.` : 'Chọn giờ cần về để biết bạn còn bao nhiêu phút.';
    const { budget } = preferences();
    $('#plan-budget').innerHTML = (budget ? `Ngân sách ${money(budget)}` : 'Chưa đặt ngân sách') + ' · <button type="button" class="text-button" data-open="profile">Chỉnh khẩu vị</button>';
    const guide = Boolean(guideContext() && !$('#planner-view').hidden);
    $('#journey-nav').hidden = !hasJourney() || guide;
    $('#journey-bar').hidden = !hasJourney() || journey().status === 'COMPLETED' || guide;
    if (!$('#planner-view').hidden) for (const page of ['ke-hoach', 'hanh-trinh']) {
      const link = $(`[data-page="${page}"]`);
      if ((hasJourney() && !guide ? 'hanh-trinh' : 'ke-hoach') === page) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (hasJourney()) {
      const remaining = journey().deadline - minute;
      $('#journey-clock').innerHTML = `<time>${clock(minute)}</time><span>${remaining >= 0 ? `Còn ${remaining} phút` : `Qua hạn ${-remaining} phút`}</span><span>Hạn về ${clock(journey().deadline)}</span>`;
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
      mapImport ??= import('./campus-map.js').then(({ renderPlanningMap }) => {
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
      }).catch(() => {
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
    planningMap.update({ mode, start, destination, options });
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
      resultsList.innerHTML = emptyCard('Tìm quán theo giờ về lớp', 'Các quán có đủ thời gian dự phòng sẽ được ưu tiên.');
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
    const expanded = new Set($$('.plan-timing[open]', resultsList).map(node => node.closest('[data-plan]')?.dataset.plan));
    const extra = new Set($$('.more-plans[open]', resultsList).map(node => node.dataset.group));
    const card = (option, tag = '') => planCard(option, venueRating, { tag, open: expanded.has(option.restaurant.id) });
    const grouped = (group, label, items) => items.length ? `<details class="more-plans" data-group="${group}"${extra.has(group) ? ' open' : ''}><summary>${label} (${items.length})</summary><div class="card-grid">${items.map(item => card(item)).join('')}</div></details>` : '';
    resultsList.innerHTML = (options.length ? `<div class="card-grid featured-plans">${options.slice(0, 2).map((option, i) => card(option, i ? 'Phương án dự phòng' : 'Gợi ý đầu tiên')).join('')}</div>`
      : emptyCard('Chưa có quán đáp ứng các điều kiện', overBudget.length ? 'Có quán còn kịp giờ, nhưng món rẻ nhất vẫn vượt ngân sách.'
        : tight.length ? 'Một số quán có thể về đúng hạn nếu bạn chấp nhận thiếu thời gian dự phòng.' : 'Bạn có thể chỉnh thời gian ăn hoặc chọn vị trí gần lớp hơn.')) +
      grouped('remaining', 'Các quán còn lại', options.slice(2)) + grouped('tight', 'Kịp giờ nhưng thiếu dự phòng', tight) + grouped('budget', 'Đủ thời gian, vượt ngân sách', overBudget);
  }

  function renderJourney() {
    if (!journey()) return;
    let content = $('#journey-stage');
    if (!content) {
      journeyNode.innerHTML = '<div class="journey-shell"><div class="journey-top"><div class="ux u444"><ol class="u444-st" aria-label="Tiến độ hành trình"></ol></div><button type="button" class="text-button" data-lunch="cancel">Hủy hành trình</button></div><div id="journey-stage"></div></div>';
      content = $('#journey-stage');
    }
    const current = journey();
    drawJourneySteps($('.u444-st', journeyNode), current.status, renderedStatus);
    $('[data-lunch="cancel"]', journeyNode).hidden = current.status === 'COMPLETED';
    const expanded = $('.other-choices', content)?.open;
    const openTimings = new Set($$('.path-card .plan-timing[open]', content).map(node => node.closest('.path-card').dataset.venue));
    const previousFocus = document.activeElement;
    content.innerHTML = renderJourneyStage(current, compareJourney(current, now(), preferences()), { demo: demo(), now: now(), venueRating });
    if (expanded && $('.other-choices', content)) $('.other-choices', content).open = true;
    for (const details of $$('.path-card .plan-timing', content)) details.open = openTimings.has(details.closest('.path-card').dataset.venue);
    if (previousFocus?.dataset.lunch && !previousFocus.isConnected) {
      $$('[data-lunch]', content).find(button => button.dataset.lunch === previousFocus.dataset.lunch &&
        button.dataset.venue === previousFocus.dataset.venue)?.focus({ preventScroll: true });
    }
    renderedStatus = current.status;
  }

  function render() {
    const context = guideContext();
    updateClocks();
    $('#planner-view').setAttribute('aria-labelledby', context ? 'walking-title' : hasJourney() ? 'journey-title' : 'planner-title');
    $('#planning-form').hidden = hasJourney() || Boolean(context);
    $('#planning-results').hidden = hasJourney() || Boolean(context);
    journeyNode.hidden = !hasJourney() || Boolean(context);
    renderGuide(context);
    if (context || hasJourney()) syncPlanningMap();
    if (context) return;
    if (hasJourney()) renderJourney();
    else {
      journeyNode.replaceChildren();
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
    const heading = element ?? $(guideContext() ? '#walking-title' : hasJourney() ? '#journey-title' : '#results-title');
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
    if (!chosen || chosen.actualMargin < 0) return toast('Quán này không còn kịp giờ về. Bạn có thể tìm phương án khác.');
    const first = !current || current.status === 'COMPLETED';
    const changing = !first && current.restaurantId !== id;
    function confirm() {
      const plan = detailPlan(id, index);
      if (!plan || plan.actualMargin < 0) return 'Quán này không còn kịp giờ về. Hãy chọn phương án khác.';
      const minute = now();
      let next = first ? beginJourney({ ...planInput(), now: minute }, plan, today()) : advanceJourney(journey(), { type: 'switch', plan }, minute);
      if (start && next?.status === 'SELECTED') next = advanceJourney(next, { type: 'depart' }, minute);
      if (!setJourney(next, minute, (start || changing) && next?.status === 'TRAVELLING' ? 'outbound' : null)) return 'Bạn đang ở một chặng khác. Hãy quay lại hành trình.';
      if (location.hash !== '#hanh-trinh') location.hash = '#hanh-trinh';
      else if (!dialog.open) afterRender();
      return undefined;
    }
    if (changing || !chosen.inBudget || chosen.remainingMinutes < 0) {
      open('choose', changing ? 'Xác nhận đổi quán' : 'Xác nhận chọn quán', `${chosen.restaurant.name} · ${chosen.item.dish} · ${displayPrice(chosen.item.price, chosen.restaurant)}`,
        timingStatus(chosen) + (!chosen.inBudget ? '<p class="journey-lead">Giá tham khảo vượt ngân sách của bạn.</p>' : ''), changing ? 'Đổi quán' : 'Chọn quán', confirm);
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
    const description = leg ? journeyPoints.map(placeName).join(' → ')
      : target ? getLocation(target, 'live')?.area ?? getLocation(target, 'live')?.access : 'Các giảng đường và quán đã đối chiếu địa chỉ.';
    const maps = mapsUrl(from, target);
    const distance = meters => meters < 1000 ? `${meters} m` : `${(meters / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} km`;
    open('map', title, description, `<div id="campus-map" class="campus-map${leg ? ' campus-map-route' : ''}" aria-label="Bản đồ đi bộ Bách Khoa" role="region" tabindex="0"><p role="status">Đang tải bản đồ…</p></div>
      ${leg ? `<p class="route-estimate"><strong>${leg.minutes} phút · ${distance(leg.meters)}</strong></p>` : !target ? '<p class="campus-key"><span><i></i> Giảng đường</span><span><i></i> Quán ăn</span></p>' : ''}
      <p class="journey-lead">${target ? 'Tuyến đi bộ ước tính theo bản đồ. Lối vào và giờ mở cổng có thể thay đổi.' : 'Chọn một ghim để xem tên và địa chỉ.'}</p>
      ${maps ? `<details class="walking-options"><summary>Tùy chọn</summary><a class="button button-text" href="${escape(maps)}" target="_blank" rel="noopener noreferrer">Mở Google Maps ↗</a></details>` : ''}`);
    dialog.classList.add('campus-map-dialog');
    const host = $('#campus-map');
    Promise.all([import('./campus-map.js'), import('./campus-paths.js')]).then(([{ renderCampusMap }, { campusPaths }]) => {
      if (dialog.open && host.isConnected) disposeMap = renderCampusMap(host, { journeyPoints, legs, target, paths: campusPaths });
    }).catch(() => {
      if (host.isConnected) host.textContent = 'Chưa tải được bản đồ. Bạn có thể dùng thông tin tuyến hoặc mở Google Maps.';
    });
  }

  function directions(isReturn, id, dishIndex) {
    const current = journey();
    const target = isReturn ? current?.destination : id ?? current?.restaurantId;
    const from = current && current.status !== 'COMPLETED' ? current.position : state.draft.start;
    if (!getLocation(target, 'live') || (from && !walkingLeg(from, target))) return toast('Chưa có tuyến đi bộ cho hai điểm này.');
    if ($('#planner-view').hidden) {
      campusMap(from, target);
      return;
    }
    if (!from) return toast('Chọn vị trí hiện tại trong Kế hoạch để xem đường đi.');
    if (!isReturn && !id && current?.status === 'SELECTED') return transition({ type: 'depart' });
    if (isReturn && current?.status === 'RETURNING') state.guide = 'return';
    else if (!isReturn && (!id || id === current?.restaurantId) && current?.status === 'TRAVELLING') state.guide = 'outbound';
    else previewRoute = { phase: isReturn ? 'return-preview' : 'preview', from, to: target, dishIndex };
    persist();
    render();
    afterRender();
  }

  function elapsedDialog(type, walkingMinutes) {
    const current = journey();
    const expected = currentEstimate(current, now());
    const configuration = {
      arrive: ['Xác nhận đã đến quán', `Đến ${expected.restaurant.name}`, `Đi bộ từ ${placeName(current.position)} dự kiến ${walk(current.position, current.restaurantId, 'live')} phút.`, expected.outbound, 'Xác nhận đã đến'],
      dine: ['Bắt đầu dùng bữa', `${expected.item.dish} · ${displayPrice(expected.item.price, expected.restaurant)}`, `Dự kiến còn chờ ${expected.wait} phút. Xác nhận khi đã nhận món.`, expected.wait, 'Đã nhận món'],
      finish: ['Xác nhận đã ăn xong', `Thời gian ăn dự kiến ${current.meal} phút.`, 'Xác nhận khi bạn đã dùng bữa xong.', current.meal, 'Xác nhận ăn xong'],
      complete: ['Xác nhận đã về lớp', `Điểm quay lại ${placeName(current.destination)}.`, `Dự kiến đi bộ ${returnWalk(current)} phút.`, returnWalk(current), 'Xác nhận đã về lớp']
    }[type];
    const [title, description, hint, duration, button] = configuration;
    const simulatedDefault = walkingMinutes ?? Math.max(0, duration - (['finish', 'complete'].includes(type) ? now() - current.stageAt : 0));
    open(type, title, description, `<p class="journey-lead">${hint}</p>${demo() ? minuteInput('elapsed', 'Số phút kể từ lúc này', simulatedDefault) : `<p>Giờ xác nhận theo đồng hồ Việt Nam · ${clock(now())}</p>`}`, button,
      values => {
        const elapsed = demo() ? number(values.get('elapsed')) : 0;
        if (!validMinutes(elapsed, 0, 240)) return 'Nhập số phút nguyên từ 0 đến 240.';
        const minute = now() + elapsed;
        if (!transition({ type }, minute)) return 'Chặng này đã thay đổi. Hãy thử lại từ hành trình.';
      });
  }

  function reportedInput() {
    const current = journey();
    const elapsed = demo() ? number(form.elements.elapsed.value) : 0;
    const wait = number(form.elements.wait.value);
    const at = now() + elapsed;
    if (!validMinutes(elapsed, 0, 240) || !validMinutes(wait, 0, 240)) return null;
    const estimate = estimateRestaurant(journeyInput(current, at), getLocation(current.restaurantId, 'live'), { dishIndex: current.dishIndex, wait });
    return { estimate, at, wait };
  }

  function updateDelayPreview() {
    const input = reportedInput();
    preview.hidden = !input;
    if (!input) return;
    const { estimate, at } = input;
    $('#delay-elapsed').textContent = `Tổng đã trôi qua từ lúc xuất phát ${Math.max(0, at - journey().startedAt)} phút`;
    preview.innerHTML = `<p>Giờ sau cập nhật <strong>${clock(at)}</strong> · Có món khoảng <strong>${clock(estimate.readyAt)}</strong></p>${timingStatus(estimate)}<p>Mốc có dự phòng <strong>${clock(estimate.safeArrival)}</strong>${bufferImpact(estimate)}.</p>`;
  }

  function delay() {
    const current = journey();
    const estimate = currentEstimate(current, now());
    open('delay', 'Quán đông, tính lại', `Đang ở ${placeName(current.position)} · Hạn về ${clock(current.deadline)}`,
      `<p class="journey-lead" id="delay-elapsed"></p>${demo() ? '<button class="button button-plain" type="button" data-lunch="delay-sample">Thử đợi 3 phút, còn chờ 25 phút</button>' + minuteInput('elapsed', 'Số phút đã trôi qua thêm', 0) : ''}${minuteInput('wait', 'Từ bây giờ còn phải chờ (phút)', estimate.wait)}`,
      'Tìm lại từ đây', () => {
        const input = reportedInput();
        if (!input) return 'Nhập số phút nguyên từ 0 đến 240.';
        if (!transition({ type: 'report', wait: input.wait }, input.at)) return 'Hãy xác nhận đã đến quán trước khi tính lại.';
      });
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
    reset: () => open('reset', 'Đặt lại tình huống mẫu?', 'Hành trình, khẩu vị và đánh giá thử của tình huống này sẽ được đặt lại.', '', 'Đặt lại', () => {
      write('sessionStorage', 'ichigo.demo.profile', null);
      write('sessionStorage', 'ichigo.demo.reviews', null);
      changeMode('demo', true);
    }),
    clock: () => open('clock', 'Chỉnh giờ mô phỏng', 'Đồng hồ giữ nguyên cho đến khi bạn xác nhận một mốc mới.',
      `<label class="field">Giờ hiện tại<input inputmode="numeric" name="minute" placeholder="VD 11:45" value="${now() < 1440 ? clock(now()) : ''}" maxlength="5" autocomplete="off" data-clock-input required></label>`, 'Cập nhật giờ', values => {
        const minute = parseEnteredClock(values.get('minute'));
        if (!Number.isInteger(minute)) return 'Chọn giờ mô phỏng hợp lệ.';
        if (journey() && (minute < now() || journey().status === 'COMPLETED')) return 'Hãy chọn giờ từ mốc hiện tại trở đi hoặc đặt lại tình huống.';
        state.minute = minute;
        persist();
        render();
      }),
    'save-deadline': () => {
      syncDraft();
      const { deadline } = state.draft;
      if (!Number.isInteger(deadline) || deadline <= realNow()) return toast('Chọn giờ cần về muộn hơn giờ hiện tại rồi lưu.');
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
    choose: button => changePlan(button.dataset.venue, Number(button.dataset.dish)),
    'map-overview': () => campusMap(),
    'map-fit': () => planningMap?.fit(),
    'route-plan': button => directions(false, button.dataset.venue, Number(button.dataset.dish)),
    'route-out': button => directions(false, button.dataset.venue),
    'route-return': () => directions(true),
    arrive: () => elapsedDialog('arrive'),
    delay,
    'delay-sample': () => {
      form.elements.elapsed.value = '3';
      form.elements.wait.value = '25';
      updateDelayPreview();
    },
    keep: () => transition({ type: 'keep' }),
    meal: () => open('meal', 'Chỉnh thời gian ăn', 'Hạn về và thời gian dự phòng giữ nguyên.', minuteInput('meal', 'Dùng bữa (phút)', journey().meal, 5, 60),
      'Tính lại', values => transition({ type: 'meal', minutes: number(values.get('meal')) }) ? undefined : 'Nhập từ 5 đến 60 phút.'),
    dine: () => elapsedDialog('dine'),
    finish: () => elapsedDialog('finish'),
    return: () => transition({ type: 'return' }),
    complete: () => elapsedDialog('complete'),
    review: () => {
      const current = journey();
      const restaurant = getLocation(current.restaurantId);
      const dayOffset = Math.floor(current.arrivedAt / 1440);
      const visitDate = new Date(Date.parse(current.day) + dayOffset * 86400000).toISOString().slice(0, 10);
      const waitMinutes = current.servedAt - current.arrivedAt;
      onReview(restaurant.id, { ...restaurant.menu[current.dishIndex], date: demo() ? today() : visitDate,
        visitTime: clock(current.arrivedAt % 1440), waitMinutes: validMinutes(waitMinutes, 0, 240) ? waitMinutes : undefined });
    },
    cancel: () => open('cancel', 'Hủy hành trình này?', 'Bạn có thể quay về lập kế hoạch mới.', '', 'Hủy hành trình', endJourney),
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
  planner.addEventListener('submit', event => {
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
  $('#plan-sort').addEventListener('change', event => { sort = event.target.value; renderResults(); });
  form.addEventListener('input', () => { if (modal?.type === 'delay') updateDelayPreview(); });
  form.addEventListener('submit', event => {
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
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-lunch]');
    if (button) actions[button.dataset.lunch]?.(button);
  });
  window.addEventListener('pageshow', tick);
  document.addEventListener('visibilitychange', () => {
    updateGuideVisibility();
    if (!document.hidden) tick();
  });
  setInterval(() => { if (!demo() && !document.hidden) tick(); }, 1000);
  return {
    mode: () => mode, journey, render, detailPlan, venueContext: () => planInput().start,
    guideActive: () => Boolean(guideContext()),
    updateGuideVisibility() { updateClocks(); updateGuideVisibility(); syncPlanningMap(); }
  };
}
