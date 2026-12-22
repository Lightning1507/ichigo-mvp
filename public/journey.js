import { initialWait, estimateRestaurant, findPlans, getLocation, walk } from './model.js';

export const demoDefaults = Object.freeze({ start: 'C1', destination: 'D3', now: 705, deadline: 750, meal: 15, buffer: 5, budget: 40000 });

export function beginJourney(input, plan, day) {
  return {
    status: 'SELECTED', origin: input.start, position: input.start, destination: input.destination,
    startedAt: input.now, stageAt: input.now, day, deadline: input.deadline, meal: input.meal, buffer: input.buffer, mode: input.mode ?? 'demo',
    original: { ...input, restaurantId: plan.restaurant.id, dishIndex: plan.item.index, estimatedArrival: plan.estimatedArrival },
    restaurantId: plan.restaurant.id, dishIndex: plan.item.index, waitingUntil: {}, visits: [], changes: []
  };
}

export function journeyInput(journey, now, { budget, sort, relevance } = {}) {
  return {
    start: journey.position, destination: journey.destination, now, deadline: journey.deadline,
    meal: journey.meal, buffer: journey.buffer, waitingUntil: journey.waitingUntil, budget, sort, relevance, mode: journey.mode
  };
}

export function currentEstimate(journey, now, overrides = {}) {
  const remainingWalk = journey.status === 'TRAVELLING'
    ? Math.max(0, walk(journey.position, journey.restaurantId, journey.mode) - Math.max(0, now - journey.stageAt))
    : undefined;
  return estimateRestaurant(journeyInput(journey, now, overrides), getLocation(journey.restaurantId), { dishIndex: journey.dishIndex, travelMinutes: remainingWalk });
}

export function compareJourney(journey, now, preferences = {}) {
  const current = currentEstimate(journey, now);
  const input = journeyInput(journey, now, preferences);
  const { options, tight = [], overBudget = [] } = findPlans(input);
  const byTime = (a, b) => a.estimatedArrival - b.estimatedArrival || (a.priceEstimate ?? Infinity) - (b.priceEstimate ?? Infinity);
  const safe = options.filter(plan => plan.restaurant.id !== journey.restaurantId).sort(byTime);
  const limited = tight.filter(plan => plan.restaurant.id !== journey.restaurantId).sort(byTime);
  return { current, safe, limited, overBudget: overBudget.filter(plan => plan.restaurant.id !== journey.restaurantId), alternative: safe[0] ?? limited[0] };
}

const canReport = status => status === 'ARRIVED' || status === 'REPLANNING';
export const canChoose = status => !status || ['SELECTED', 'TRAVELLING', 'ARRIVED', 'REPLANNING', 'COMPLETED'].includes(status);

export function advanceJourney(journey, action, now) {
  if (!journey || !Number.isInteger(now) || now < journey.stageAt) return null;
  const { status } = journey;
  const patch = changes => ({ ...journey, ...changes });
  const progress = (next, changes = {}) => patch({ status: next, stageAt: now, ...changes });
  switch (action.type) {
    case 'depart':
      return status === 'SELECTED' ? progress('TRAVELLING') : null;
    case 'arrive':
      if (!['SELECTED', 'TRAVELLING'].includes(status)) return null;
      return progress('ARRIVED', {
        position: journey.restaurantId, arrivedAt: now, quotedAt: null,
        waitingUntil: { [journey.restaurantId]: now + initialWait(getLocation(journey.restaurantId)) },
        visits: [...journey.visits, { id: journey.restaurantId, arrivedAt: now }]
      });
    case 'unknown-wait':
      return canReport(status) ? progress('REPLANNING', { quotedAt: null, waitingUntil: {} }) : null;
    case 'report':
      if (!canReport(status) || !Number.isInteger(action.wait) || action.wait < 0 || action.wait > 240) return null;
      return progress('REPLANNING', { quotedAt: now, waitingUntil: { ...journey.waitingUntil, [journey.restaurantId]: now + action.wait } });
    case 'meal':
      if (!canReport(status) || !Number.isInteger(action.minutes) || action.minutes < 5 || action.minutes > 60) return null;
      return patch({ meal: action.minutes });
    case 'keep':
      return status === 'REPLANNING' ? progress('ARRIVED') : null;
    case 'switch': {
      const plan = action.plan;
      if (!plan || !canChoose(status) || status === 'COMPLETED' || plan.actualMargin < 0) return null;
      if (plan.restaurant.id === journey.restaurantId) return patch({ dishIndex: plan.item.index });

      const oldArrival = journey.waitingUntil[journey.restaurantId] == null ? null : currentEstimate(journey, now).estimatedArrival;
      return progress('TRAVELLING', {
        restaurantId: plan.restaurant.id, dishIndex: plan.item.index, arrivedAt: null, quotedAt: null, waitingUntil: {},
        changes: [...journey.changes, { from: journey.restaurantId, to: plan.restaurant.id, minutes: oldArrival == null ? null : oldArrival - plan.estimatedArrival }]
      });
    }
    case 'dine':
      return canReport(status) ? progress('DINING', { servedAt: now }) : null;
    case 'finish':
      return status === 'DINING' ? progress('RETURNING', { finishedAt: now }) : null;
    case 'return':
      return canChoose(status) && status !== 'COMPLETED' ? progress('RETURNING', { skippedMeal: true }) : null;
    case 'complete':
      return status === 'RETURNING' ? progress('COMPLETED', { position: journey.destination, completedAt: now }) : null;
    default:
      return null;
  }
}

export function returnWalk(journey) {
  return walk(journey.position, journey.destination, journey.mode);
}

// Chênh lệch ngày dùng cho hành trình thực còn mở qua nửa đêm.
export function clockForDay(minute, currentDay, startedDay) {
  return minute + Math.round((Date.parse(currentDay) - Date.parse(startedDay)) / 86400000) * 1440;
}
