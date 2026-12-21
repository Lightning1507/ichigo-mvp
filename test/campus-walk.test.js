import assert from 'node:assert/strict';
import { test } from 'node:test';
import { campusPaths } from '../public/campus-paths.js';
import { advanceJourney, beginJourney, compareJourney, currentEstimate, returnWalk } from '../public/journey.js';
import { livePlaces, liveRestaurants, walkingLeg } from '../public/live-data.js';
import { estimateRestaurant, findPlans, findRestaurants, validateReview, walk } from '../public/model.js';

const lunch = { mode: 'live', start: 'C1', destination: 'D3', now: 705, deadline: 770, meal: 15, buffer: 5 };

test('Bốn điểm trong trường và các quán thật đều có tuyến đi bộ hai chiều', () => {
  assert.deepEqual(livePlaces.map(place => place.id), ['C1', 'D3', 'D9', 'B1']);
  assert.ok(liveRestaurants.length >= 20);
  assert.equal(liveRestaurants.find(venue => venue.id === 'hanoi-zin-chicken')?.area, '60 Lê Thanh Nghị');
  for (const venue of liveRestaurants) {
    assert.ok(venue.source.startsWith('https://'), venue.id);
    assert.ok(livePlaces.some(place => walkingLeg(place.id, venue.id)?.minutes <= 15), venue.id);
  }
  const photos = liveRestaurants.flatMap(venue => venue.image ? [venue.image] : []);
  assert.equal(new Set(photos).size, photos.length);
  const stops = [...livePlaces, ...liveRestaurants];
  for (const from of stops) for (const to of stops) {
    const leg = walkingLeg(from.id, to.id);
    if (from === to) {
      assert.deepEqual(leg, { seconds: 0, meters: 0, minutes: 0 });
      continue;
    }
    const shape = campusPaths[from.id][to.id];
    assert.ok(leg.seconds > 0 && leg.meters > 0 && shape.length > 1, `${from.id}: ${to.id}`);
    assert.equal(leg.minutes, Math.ceil(leg.seconds / 60));
    assert.ok(Math.abs(shape[0][0] - from.map.lng) < 0.000001);
    assert.ok(Math.abs(shape.at(-1)[1] - to.map.lat) < 0.000001);
  }
});

test('Giờ về thực cộng phút theo hai chặng trên bản đồ, tách khỏi tình huống mẫu', () => {
  const plan = findPlans(lunch).options.find(item => item.restaurant.id === 'hanoi-hai-yen');
  assert.ok(plan);
  assert.equal(plan.outbound, walkingLeg('C1', plan.restaurant.id).minutes);
  assert.equal(plan.inbound, walkingLeg(plan.restaurant.id, 'D3').minutes);
  assert.equal(plan.estimatedArrival, lunch.now + plan.outbound + plan.wait + lunch.meal + plan.inbound);
  assert.equal(plan.safeArrival, plan.estimatedArrival + lunch.buffer);
  assert.equal(walk('C1', 'com-ga', 'live'), null);
  assert.equal(walk('C1', 'com-ga', 'demo'), 5);
  assert.ok(findPlans({ ...lunch, destination: 'B5' }).error);
  assert.equal(findRestaurants('20 le dai hanh', 'live')[0].id, 'hanoi-dung-hanh');
});

test('Đổi quán thật dùng tuyến đi từ quán hiện tại và giữ nguyên B1 là điểm về', () => {
  const input = { ...lunch, destination: 'B1' };
  const restaurant = liveRestaurants.find(venue => venue.id === 'hanoi-hai-yen');
  const chosen = estimateRestaurant(input, restaurant);
  const arrivedAt = input.now + chosen.outbound;
  const selected = beginJourney(input, chosen, '2026-12-08');
  const arrived = advanceJourney(selected, { type: 'arrive' }, arrivedAt);
  const crowded = advanceJourney(arrived, { type: 'report', wait: 50 }, arrivedAt);
  const comparison = compareJourney(crowded, arrivedAt);
  const next = comparison.alternative;
  assert.ok(next);
  assert.notEqual(next.restaurant.id, restaurant.id);
  assert.equal(next.outbound, walkingLeg(restaurant.id, next.restaurant.id).minutes);
  const switched = advanceJourney(crowded, { type: 'switch', plan: next }, arrivedAt);
  assert.equal(switched.destination, 'B1');
  assert.equal(switched.position, restaurant.id);
  assert.equal(currentEstimate(switched, arrivedAt).inbound, walkingLeg(next.restaurant.id, 'B1').minutes);
  const arrivedAgain = advanceJourney(switched, { type: 'arrive' }, arrivedAt + next.outbound);
  assert.equal(returnWalk(arrivedAgain), next.inbound);
});

test('Quán thật nhận đánh giá đã xác thực và dùng giá thực trả do người dùng nhập', () => {
  const input = { restaurantId: 'hanoi-a15', price: 35000, dish: 'Cơm suất', date: '2026-12-08', liked: 'Cơm và canh.', rating: 4 };
  assert.equal(validateReview(input, '2026-12-08').value.price, 35000);
});
