import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoReviews, restaurants } from '../public/data.js';
import { advanceJourney, beginJourney, clockForDay, compareJourney, currentEstimate, demoDefaults, journeyInput } from '../public/journey.js';
import { clock, estimateRestaurant, findPlans, parseEnteredClock, reviewRelevance, summarizeRatings, validateProfile, validateReview, walk } from '../public/model.js';

const defaults = { ...demoDefaults };
const bunCa = restaurants.find(venue => venue.id === 'bun-ca');
const bread = restaurants.find(venue => venue.id === 'banh-mi');
const step = (journey, type, minute, extra) => advanceJourney(journey, { type, ...extra }, minute);

function atBunCa() {
  const chosen = estimateRestaurant(defaults, bunCa);
  return step(beginJourney(defaults, chosen, '2026-12-08'), 'arrive', 712);
}

test('1. Dự kiến về, mốc dự phòng và quỹ giờ của ba gợi ý đầu', () => {
  const { available, options } = findPlans(defaults);
  assert.equal(available, 45);
  assert.deepEqual(options.slice(0, 3).map(plan => [plan.restaurant.id, clock(plan.estimatedArrival), clock(plan.safeArrival)]), [
    ['com-ga', '12:14', '12:19'], ['bun-ca', '12:16', '12:21'], ['banh-mi', '12:18', '12:23']
  ]);
});

test('2. Đọc khẩu vị lưu trước đây và tách ngân sách khỏi điểm chung', () => {
  const profile = validateProfile({ tastes: ['Vị nhẹ (nêm nhẹ)'], needs: ['Không cay'], budget: 40000 }).value;
  const review = demoReviews.find(row => row.alias === 'Minh Hoàng');
  assert.deepEqual(reviewRelevance(profile, review), {
    common: ['Cùng thích vị nhẹ (nêm nhẹ)', 'Cùng ưu tiên không cay'], inBudget: true
  });
  assert.match(review.note, /để ớt riêng/);
  assert.deepEqual(reviewRelevance({ budget: 40000 }, review), { common: [], inBudget: true });
});

test('3. Đến Bún cá sau 7 phút và giữ nguyên điểm quay lại', () => {
  const selected = beginJourney(defaults, estimateRestaurant(defaults, bunCa), '2026-12-08');
  const travelling = step(selected, 'depart', 705);
  assert.equal(currentEstimate(travelling, 708).outbound, 2);
  assert.equal(travelling.position, 'C1');
  const journey = atBunCa();
  const plan = currentEstimate(journey, 712);
  assert.equal(journey.position, 'bun-ca');
  assert.equal(journey.arrivedAt, 712);
  assert.equal(journey.deadline - 712, 38);
  assert.equal(journey.destination, 'D3');
  assert.equal(plan.inbound, 4);
  assert.equal(plan.maxWait, 14);
});

for (const [number, wait, ready, arrival, safe, spare, status] of [
  [4, 10, 722, 741, 746, 4, 'Còn dư 4 phút sau dự phòng'],
  [5, 14, 726, 745, 750, 0, 'Vừa đủ thời gian dự phòng'],
  [6, 15, 727, 746, 751, -1, 'Kịp giờ nhưng thiếu 1 phút dự phòng'],
  [7, 30, 742, 761, 766, -16, 'Muộn 11 phút']
]) {
  test(`${number}. Dự báo khi còn chờ ${wait} phút`, () => {
    const journey = step(atBunCa(), 'report', 712, { wait });
    const plan = currentEstimate(journey, 712);
    assert.equal(journey.stageAt, 712);
    assert.deepEqual([plan.readyAt, plan.estimatedArrival, plan.safeArrival, plan.remainingMinutes, plan.status.label], [ready, arrival, safe, spare, status]);
    assert.ok(step(journey, 'keep', 712));
    if (wait === 30) assert.equal(journey.deadline - plan.readyAt, 8);
  });
}

test('8–9. Báo chờ, xác nhận đổi quán rồi về đúng theo thời gian thực nhập', () => {
  let journey = step(atBunCa(), 'report', 712, { wait: 30 });
  const report = compareJourney(journey, 712, { budget: 40000 });
  assert.equal(journey.restaurantId, 'bun-ca');
  assert.equal(journey.position, 'bun-ca');
  assert.equal(report.alternative.restaurant.id, bread.id);
  const next = report.alternative;
  assert.deepEqual([next.outbound, next.wait, next.meal, next.inbound, next.buffer], [5, 4, 15, 5, 5]);
  assert.deepEqual([next.estimatedArrival, next.safeArrival, next.remainingMinutes, next.latestDeparture], [741, 746, 4, 740]);
  assert.equal(next.item.price, 28000);

  journey = step(journey, 'switch', 712, { plan: next });
  assert.equal(journey.restaurantId, bread.id);
  assert.equal(journey.position, bunCa.id);
  assert.equal(journey.deadline, defaults.deadline);
  assert.equal(journey.startedAt, defaults.now);
  assert.equal(journey.original.restaurantId, bunCa.id);
  assert.equal(journey.changes[0].minutes, 20);
  assert.equal(step(journey, 'report', 712, { wait: 4 }), null);
  journey = step(journey, 'arrive', 717);
  journey = step(journey, 'dine', 721);
  journey = step(journey, 'finish', 736);
  journey = step(journey, 'complete', 741);
  assert.equal(journey.status, 'COMPLETED');
  assert.deepEqual(journey.visits, [{ id: bunCa.id, arrivedAt: 712 }, { id: bread.id, arrivedAt: 717 }]);
  assert.equal(journey.deadline - journey.completedAt, 9);
  assert.equal(journey.deadline - journey.completedAt - journey.buffer, 4);
});

test('10a. Tính lại nhiều lần, chuyển quán liên tiếp và không cộng trùng phút đi', () => {
  let journey = step(atBunCa(), 'report', 712, { wait: 30 });
  journey = step(journey, 'report', 712, { wait: 10 });
  assert.equal(journey.arrivedAt, 712);
  assert.equal(journey.waitingUntil['bun-ca'], 722);
  assert.equal(currentEstimate(journey, 715).wait, 7);
  const first = compareJourney(journey, 712, { budget: defaults.budget }).alternative;
  journey = step(journey, 'switch', 712, { plan: first });
  journey = step(journey, 'arrive', 717);
  const second = compareJourney(journey, 717, { budget: 40000 }).alternative;
  assert.ok(second);
  journey = step(journey, 'switch', 717, { plan: second });
  assert.equal(currentEstimate(journey, 717).outbound, walk(first.restaurant.id, second.restaurant.id));
  assert.equal(journey.deadline, 750);
  assert.equal(journey.startedAt, 705);
  assert.equal(journey.changes.length, 2);
});

test('10b. Điều chỉnh giờ/vị trí, giá theo từng món, giờ qua hạn và về thẳng lớp', () => {
  assert.equal(parseEnteredClock('930'), 570);
  assert.equal(parseEnteredClock('12:30'), 750);
  assert.ok(Number.isNaN(parseEnteredClock('25:00')));
  const baseline = findPlans(defaults).options[0];
  assert.notEqual(findPlans({ ...defaults, now: 710 }).options[0].safeArrival, baseline.safeArrival);
  assert.notEqual(estimateRestaurant({ ...defaults, start: 'KTX' }, bunCa).outbound, estimateRestaurant(defaults, bunCa).outbound);
  assert.equal(findPlans({ ...defaults, deadline: 735 }).available, 30);
  assert.ok(findPlans({ ...defaults, deadline: 700 }).error);
  assert.equal(findPlans({ ...defaults, budget: 10000 }).options.length, 0);
  assert.equal(findPlans({ ...defaults, budget: 25000, sort: 'price' }).options[0].item.price, 22000);
  assert.equal(findPlans({ ...defaults, sort: 'wait' }).options[0].restaurant.id, bread.id);
  assert.equal(findPlans({ ...defaults, sort: 'taste', relevance: { 'bun-ca': 2 } }).options[0].restaurant.id, bunCa.id);
  const arrived = atBunCa();
  assert.equal(compareJourney(arrived, 749, { budget: 40000 }).alternative, undefined);
  assert.equal(currentEstimate(arrived, 749).maxWait, -23);
  const returning = step(arrived, 'return', 749);
  assert.equal(returning.position, 'bun-ca');
  assert.equal(step(returning, 'complete', 753).skippedMeal, true);
  assert.equal(step(returning, 'complete', 748), null);
  const afterMidnight = clockForDay(5, '2026-12-09', '2026-12-08');
  assert.equal(clock(afterMidnight), '00:05 hôm sau');
  assert.equal(journeyInput(arrived, 720).deadline, 750);
});

test('10c. Kiểm tra trường review tùy chọn và bỏ bài thử khỏi điểm sao', () => {
  const review = { ...demoReviews[1], visitTime: '11:52', waitMinutes: 7 };
  assert.equal(validateReview(review).value.visitTime, '11:52');
  assert.ok(validateReview({ ...review, waitMinutes: -1 }).errors.waitMinutes);
  assert.ok(validateReview({ ...review, visitTime: '24:01' }).errors.visitTime);
  assert.ok(validateReview({ ...review, liked: '  ' }).errors.liked);
  assert.ok(validateReview({ ...review, rating: 0 }).errors.rating);
  assert.ok(validateReview({ ...review, dish: ' ' }).errors.dish);
  assert.deepEqual(summarizeRatings([review, { ...review, rating: 1, simulated: true }]).get(review.restaurantId), { average: 4, count: 1, example: true });
});

test('Chưa rõ thời gian chờ vẫn tìm được quán khác và có thể báo lại sau', () => {
  const reported = step(atBunCa(), 'report', 713, { wait: 25 });
  const unknown = step(reported, 'unknown-wait', 714);
  assert.equal(unknown.status, 'REPLANNING');
  assert.equal(unknown.waitingUntil[bunCa.id], undefined);
  assert.equal(unknown.quotedAt, null);
  const plan = compareJourney(unknown, 714).alternative;
  assert.ok(plan);
  assert.equal(step(unknown, 'switch', 714, { plan }).changes[0].minutes, null);
  const kept = step(unknown, 'keep', 715);
  assert.equal(kept.arrivedAt, 712);
  assert.equal(currentEstimate(step(kept, 'report', 716, { wait: 10 }), 717).wait, 9);
});
