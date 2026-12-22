import { places, restaurants, tasteOptions, needOptions } from './data.js';
import { livePlaces, liveRestaurants, walkingLeg } from './live-data.js';

const placesByMode = { demo: places, live: livePlaces };
const restaurantsByMode = { demo: restaurants, live: liveRestaurants };
const demoLocations = new Map([...places, ...restaurants].map(place => [place.id, place]));
const liveLocations = new Map([...livePlaces, ...liveRestaurants].map(place => [place.id, place]));
const restaurantIds = new Set([...restaurants, ...liveRestaurants].map(restaurant => restaurant.id));
const moneyFormatter = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const vietnamClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const vietnamCalendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' });

export const parseClock = value => /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value)
  ? parseInt(value.slice(0, 2), 10) * 60 + parseInt(value.slice(3), 10)
  : NaN;

export function parseEnteredClock(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  const parts = /^(\d{1,2}):?(\d{2})$/.exec(text);
  return parts ? parseClock(parts[1].padStart(2, '0') + ':' + parts[2]) : NaN;
}
export function clock(minute) {
  if (!Number.isInteger(minute)) return '—';
  const day = Math.floor(minute / 1440);
  const time = ((minute % 1440) + 1440) % 1440;
  const label = [Math.floor(time / 60), time % 60].map(part => String(part).padStart(2, '0')).join(':');
  if (day < 0) return label + (day === -1 ? ' hôm trước' : ` (${day} ngày)`);
  return day > 0 ? label + (day === 1 ? ' hôm sau' : ` (+${day} ngày)`) : label;
}
export const nowMinutes = () => parseClock(vietnamClock.format(new Date()));
export const today = () => vietnamCalendar.format(new Date());
export const money = value => moneyFormatter.format(value);
const within = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;

function searchText(value) {
  return value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
}

export const placesForMode = (mode = 'demo') => placesByMode[mode];
export const restaurantsForMode = (mode = 'demo') => restaurantsByMode[mode];

export function findRestaurants(query, mode = 'demo') {
  const terms = searchText(query).trim().split(/\s+/);
  return restaurantsForMode(mode).filter(({ name, area, menu }) => {
    const text = searchText([name, area, ...menu.map(item => item.dish)].join(' '));
    return terms.every(term => text.includes(term));
  });
}

export function getLocation(id, mode) {
  if (mode === 'live') return liveLocations.get(id);
  if (mode === 'demo') return demoLocations.get(id);
  return liveLocations.get(id) ?? demoLocations.get(id);
}

export function walk(fromId, toId, mode = 'demo') {
  if (mode === 'live') return walkingLeg(fromId, toId)?.minutes ?? null;
  const from = demoLocations.get(fromId);
  const to = demoLocations.get(toId);
  if (!from || !to) return null;
  if (fromId === toId) return 0;
  return Math.max(1, Math.ceil(Math.hypot(from.x - to.x, from.y - to.y) * 1.6));
}

export function timeStatus(actualMargin, remainingMinutes) {
  if (actualMargin < 0) return { tone: 'late', label: `Muộn ${-actualMargin} phút` };
  if (remainingMinutes < 0) return { tone: 'warning', label: `Kịp giờ nhưng thiếu ${-remainingMinutes} phút dự phòng` };
  if (remainingMinutes === 0) return { tone: 'safe', label: 'Vừa đủ thời gian dự phòng' };
  return { tone: 'safe', label: `Còn dư ${remainingMinutes} phút sau dự phòng` };
}

export function estimateTiming({ now, deadline, outbound, wait, meal, inbound, buffer }) {
  const readyAt = now + outbound + wait;
  const finishAt = readyAt + meal;
  const estimatedArrival = finishAt + inbound;
  const safeArrival = estimatedArrival + buffer;
  const remainingMinutes = deadline - safeArrival;
  const actualMargin = deadline - estimatedArrival;
  return {
    now, deadline, outbound, wait, meal, inbound, buffer, readyAt, finishAt, estimatedArrival, safeArrival,
    latestDeparture: deadline - inbound - buffer, actualMargin, remainingMinutes,
    maxWait: deadline - now - outbound - meal - inbound - buffer,
    status: timeStatus(actualMargin, remainingMinutes),
    // Giữ hợp đồng của findPlans với các phiên bản và bài kiểm thử cũ.
    total: safeArrival - now, returnAt: safeArrival, spare: remainingMinutes
  };
}

export function pickMenuItem(restaurant, budget, sort, dishIndex) {
  const indexed = restaurant.menu.map((item, index) => ({ ...item, index }));
  if (indexed[dishIndex]) return indexed[dishIndex];
  if (sort === 'price') return indexed.reduce((lowest, item) => (item.price ?? Infinity) < (lowest.price ?? Infinity) ? item : lowest);
  return indexed.find(item => !budget || (item.price != null && item.price <= budget)) ?? pickMenuItem(restaurant, budget, 'price');
}

export const DEFAULT_WAIT = 8;

export function initialWait(restaurant) {
  return restaurant.wait ?? DEFAULT_WAIT;
}

export function estimateRestaurant(input, restaurant, { dishIndex, wait, travelMinutes } = {}) {
  const outbound = travelMinutes ?? walk(input.start, restaurant.id, input.mode);
  const inbound = walk(restaurant.id, input.destination, input.mode);
  if (outbound === null || inbound === null) return null;
  const reportedUntil = input.waitingUntil?.[restaurant.id];
  const unknownWait = wait == null && !Number.isInteger(reportedUntil);
  const waiting = wait ?? (Number.isInteger(reportedUntil)
    ? Math.max(0, reportedUntil - input.now - outbound)
    : initialWait(restaurant));
  const item = pickMenuItem(restaurant, input.budget, input.sort, dishIndex);
  const priceEstimate = item.price ?? restaurant.typicalPrice ?? null;
  return {
    ...estimateTiming({ ...input, outbound, inbound, wait: waiting }), defaultWait: unknownWait, restaurant, item,
    priceEstimate, budget: input.budget, inBudget: !input.budget || priceEstimate == null || priceEstimate <= input.budget,
    matchingReview: (input.relevance?.[restaurant.id] ?? 0) > 0
  };
}

export function findPlans(input) {
  const { start, destination, now, deadline, buffer, meal, activeId, budget, sort, relevance = {}, mode = 'demo' } = input;
  const departure = getLocation(start, mode);
  const arrival = placesForMode(mode).find(place => place.id === destination);
  if (!departure || !arrival) return { error: 'Chọn vị trí hiện tại và điểm quay lại.', options: [] };
  if (!within(now, 0, 1439) || !within(deadline, 0, 1439) || deadline <= now) {
    return { error: 'Giờ quay lại cần muộn hơn giờ hiện tại trong cùng ngày.', options: [] };
  }
  if (!within(buffer, 0, 30) || !within(meal, 5, 60)) {
    return { error: 'Kiểm tra lại thời gian ăn và thời gian dự phòng.', options: [] };
  }
  const comparePrice = (a, b) => (a.priceEstimate ?? Infinity) - (b.priceEstimate ?? Infinity);
  const compareBy = {
    price: comparePrice,
    wait: (a, b) => a.wait - b.wait,
    taste: (a, b) => (relevance[b.restaurant.id] ?? 0) - (relevance[a.restaurant.id] ?? 0)
  }[sort];
  const plans = restaurantsForMode(mode).map(restaurant => estimateRestaurant(input, restaurant)).filter(Boolean)
    .sort((a, b) => (compareBy?.(a, b) ?? 0) || a.estimatedArrival - b.estimatedArrival || comparePrice(a, b));
  const safe = plans.filter(plan => plan.remainingMinutes >= 0);
  return {
    options: safe.filter(plan => plan.inBudget),
    tight: plans.filter(plan => plan.actualMargin >= 0 && plan.remainingMinutes < 0 && plan.inBudget),
    overBudget: budget ? safe.filter(plan => !plan.inBudget) : [],
    available: deadline - now,
    active: plans.find(plan => plan.restaurant.id === activeId)
  };
}

export function planChoices(options, selectedId) {
  const chosen = options.find(option => option.restaurant.id === selectedId);
  const suggested = chosen ? undefined : options[0];
  const main = chosen ?? suggested;
  const backup = options.find(option => option !== main);
  const inComparison = option => option === main || option === backup;
  const ordered = [...options.filter(inComparison), ...options.filter(option => !inComparison(option))];
  return { chosen, suggested, backup, ordered };
}

export function summarizeRatings(reviews) {
  const totals = new Map();
  for (const { restaurantId, rating, example = false, simulated = false } of reviews) {
    if (simulated) continue;
    if (!restaurantIds.has(restaurantId) || !within(rating, 1, 5)) continue;
    const current = totals.get(restaurantId);
    // Once someone posts a review, the demo reviews stop contributing to this quán's score.
    if (current && !current.example && example) continue;
    const previous = current?.example === example ? current : { count: 0, sum: 0 };
    totals.set(restaurantId, { count: previous.count + 1, sum: previous.sum + rating, example });
  }
  return new Map([...totals].map(([id, { sum, count, example }]) =>
    [id, { average: sum / count, count, example }]));
}

export const tasteLabel = value => value === 'Thanh vị' ? 'Vị nhẹ (nêm nhẹ)' : value;
const tasteValue = value => value === 'Vị nhẹ (nêm nhẹ)' || value === 'Vị nhẹ' ? 'Thanh vị' : value;

export function reviewRelevance(profile, review) {
  const author = review.authorProfile;
  const common = [];
  for (const taste of profile.tastes ?? []) {
    if (author?.tastes?.some(value => tasteValue(value) === tasteValue(taste))) {
      const label = tasteLabel(tasteValue(taste)).toLocaleLowerCase('vi');
      common.push(label.startsWith('thích ') ? 'Cùng ' + label : 'Cùng thích ' + label);
    }
  }
  for (const need of profile.needs ?? []) {
    if (author?.needs?.includes(need)) common.push('Cùng ưu tiên ' + need.toLocaleLowerCase('vi'));
  }
  return { common, inBudget: Boolean(profile.budget && review.price <= profile.budget) };
}

export function findReviewMatches(profile, review) {
  const { common, inBudget } = reviewRelevance(profile, review);
  return inBudget ? [...common, 'Món trong ngân sách của bạn'] : common;
}

function cleanOptions(value, allowed) {
  if (!Array.isArray(value)) return [];
  return allowed.filter(option => value.includes(option));
}

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function validateProfile(input = {}) {
  const budget = input?.budget;
  if (!within(budget, 1000, 1000000)) {
    return { errors: { budget: 'Nhập ngân sách từ 1.000 đến 1.000.000 ₫.' } };
  }
  const tastes = Array.isArray(input.tastes) ? input.tastes.map(tasteValue) : [];
  return { value: { tastes: cleanOptions(tastes, tasteOptions), budget, needs: cleanOptions(input.needs, needOptions) } };
}

function validDate(value, maximum) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '2000-01-01' || value > maximum) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function validateReview(input = {}, maximum = today()) {
  const { restaurantId, price, rating } = input ?? {};
  const date = cleanText(input?.date);
  const dish = cleanText(input?.dish);
  const alias = cleanText(input?.alias) || 'Sinh viên HUST';
  const liked = cleanText(input?.liked);
  const note = cleanText(input?.note);
  const visitTime = cleanText(input?.visitTime);
  const waitMinutes = input?.waitMinutes;
  const errors = {};
  if (!restaurantIds.has(restaurantId)) errors.restaurantId = 'Chọn quán bạn đã ghé.';
  if (!dish || dish.length > 80) errors.dish = 'Nhập tên món, tối đa 80 ký tự.';
  if (!within(price, 0, 10000000)) errors.price = 'Nhập số tiền thực trả bằng đồng, từ 0 đến 10.000.000 ₫.';
  if (!validDate(date, maximum)) errors.date = 'Chọn ngày ghé quán hợp lệ và không sau hôm nay.';
  if (!within(rating, 1, 5)) errors.rating = 'Chọn mức hài lòng từ 1 đến 5 sao.';
  if (!liked || liked.length > 500) errors.liked = 'Nhập điều bạn thích, tối đa 500 ký tự.';
  if (note.length > 500) errors.note = 'Điểm cần lưu ý có thể dài tối đa 500 ký tự.';
  if (alias.length > 35) errors.alias = 'Tên hiển thị có thể dài tối đa 35 ký tự.';
  if (visitTime && !Number.isFinite(parseClock(visitTime))) errors.visitTime = 'Nhập giờ ghé hợp lệ.';
  if (waitMinutes != null && !within(waitMinutes, 0, 240)) errors.waitMinutes = 'Nhập số phút chờ từ 0 đến 240.';
  if (Object.keys(errors).length) return { errors };
  const value = { restaurantId, dish, price, rating, date, alias, liked, note };
  if (visitTime) value.visitTime = visitTime;
  if (waitMinutes != null) value.waitMinutes = waitMinutes;
  return { value };
}
