import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAccurateFix, isOffRoute, matchRoute, metersBetween, routeBetweenStops, routeFromPosition, routeRemainder } from '../public/campus-navigation.js';
import { livePlaces, liveRestaurants, walkingLeg } from '../public/live-data.js';

const destination = 'hanoi-hai-yen';

test('Mạng dẫn đường giữ đích và thời gian đã dùng khi lập kế hoạch', () => {
  const stops = [...livePlaces, ...liveRestaurants];
  for (const from of stops) for (const to of stops) {
    const guide = routeBetweenStops(from.id, to.id);
    const plan = walkingLeg(from.id, to.id);
    assert.ok(guide);
    assert.ok(Math.abs(guide.meters - plan.meters) < 1.1);
    assert.ok(Math.abs(guide.seconds - plan.seconds) < 1.1);
    assert.equal(Math.ceil(guide.seconds / 60), plan.minutes);
    assert.ok(metersBetween(guide.coordinates.at(-1), [to.map.lng, to.map.lat]) < 0.1);
  }
});

test('Chỉ dẫn bám theo hình học tuyến và tính phần đường đã đi', () => {
  const guide = routeBetweenStops('C1', destination);
  const part = guide.parts.find(row => row.start > 130);
  const current = matchRoute(guide, part.from);
  assert.ok(current.meters > 100 && current.meters < guide.meters);
  assert.ok(current.seconds > 0 && current.seconds < guide.seconds);
  assert.deepEqual(routeRemainder(guide, current)[0], current.coordinate);
  assert.equal(isOffRoute(current, 5), false);
  assert.ok(guide.steps.some(step => /Rẽ/.test(step.text)));
  assert.equal(guide.steps.at(-1).at, guide.meters);
});

test('Lệch tuyến ở B1 thì tìm đường từ mạng đi bộ gần GPS đến đúng quán', () => {
  const start = livePlaces.find(place => place.id === 'B1').map;
  const point = [start.lng, start.lat];
  const original = routeBetweenStops('C1', destination);
  assert.equal(isOffRoute(matchRoute(original, point), 6), true);
  assert.equal(isAccurateFix({ accuracy: 65 }), false);
  assert.equal(isAccurateFix({ accuracy: 6 }), true);
  const updated = routeFromPosition(point, destination);
  assert.ok(updated && updated.accessGap < 40);
  assert.ok(metersBetween(updated.coordinates[0], point) < 40);
  assert.ok(metersBetween(updated.coordinates.at(-1), original.coordinates.at(-1)) < 0.02);
  assert.notEqual(Math.round(updated.meters), Math.round(original.meters));
  assert.equal(routeFromPosition([105.89, 21.05], destination), null);
});
