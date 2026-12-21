import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { places, restaurants } from '../public/data.js';
import { findPlans, findRestaurants, findReviewMatches, planChoices, summarizeRatings, validateProfile, validateReview } from '../public/model.js';
import { createApp } from '../server.js';

const sample = { start: 'C1', destination: 'D3', now: 705, deadline: 750, buffer: 5, meal: 15 };
const profile = { tastes: ['Đậm vị'], budget: 40000, needs: ['Ít dầu'] };
const review = {
  restaurantId: restaurants[0].id, dish: 'Cơm gà', price: 35000, date: '2026-12-07',
  rating: 4, liked: 'Gà mềm và cơm nóng.', note: 'Nên ghé trước 12 giờ.'
};

test('tính đủ năm chặng, xếp theo giờ về và giữ phương án vừa khít', () => {
  const { options } = findPlans(sample);
  assert.ok(options.length > 2);
  assert.deepEqual(options.map(p => p.returnAt), options.map(p => p.returnAt).toSorted((a, b) => a - b));
  const first = options[0];
  assert.equal(first.returnAt, sample.now + first.outbound + first.wait + first.meal + first.inbound + first.buffer);
  assert.equal(findPlans({ ...sample, deadline: first.returnAt }).options[0].spare, 0);
  assert.equal(findPlans({ ...sample, deadline: first.returnAt - 1 }).options.length, 0);
});

test('gợi ý dự phòng tách khỏi lựa chọn và quán đã chọn luôn nằm trong cặp so sánh', () => {
  const { options } = findPlans(sample);
  const initial = planChoices(options);
  assert.equal(initial.chosen, undefined);
  assert.equal(initial.suggested, options[0]);
  assert.equal(initial.backup, options[1]);
  assert.deepEqual(initial.ordered, options);

  const second = planChoices(options, options[1].restaurant.id);
  assert.equal(second.chosen, options[1]);
  assert.equal(second.backup, options[0]);
  assert.deepEqual(second.ordered, options);

  const third = planChoices(options, options[2].restaurant.id);
  assert.deepEqual(third.ordered.slice(0, 3), [options[0], options[2], options[1]]);
  assert.equal(planChoices(options.slice(0, 1), options[2].restaurant.id).backup, undefined);
  assert.deepEqual(planChoices([]).ordered, []);
});

test('tính lại khi đã đến quán, báo chờ thêm và loại kế hoạch cũ nếu không kịp', () => {
  const active = findPlans(sample).options[0];
  const waitingUntil = { [active.restaurant.id]: 712 + active.wait + 25 };
  const changed = findPlans({ ...sample, start: active.restaurant.id, now: 712, activeId: active.restaurant.id, waitingUntil });
  assert.equal(changed.active.outbound, 0);
  assert.equal(changed.active.wait, active.wait + 25);
  assert.ok(changed.active.spare < 0);
  assert.ok(changed.options.length > 0);
  assert.ok(changed.options.every(plan => plan.restaurant.id !== active.restaurant.id));
  const later = findPlans({ ...sample, start: active.restaurant.id, now: 715, activeId: active.restaurant.id, waitingUntil });
  assert.equal(later.active.wait, changed.active.wait - 3);
  assert.equal(later.options.length, 0);
});

test('báo lỗi vị trí không có dữ liệu và giờ quay lại đã qua', () => {
  assert.ok(findPlans({ ...sample, start: 'không có' }).error);
  assert.ok(findPlans({ ...sample, now: 750 }).error);
  assert.ok(findPlans({ ...sample, buffer: -1 }).error);
  assert.ok(places.length > 2);
});

test('danh sách quán đầy đủ và tìm được theo tên, món, khu vực dù nhập không dấu', () => {
  assert.deepEqual(findRestaurants(' '), restaurants);
  assert.deepEqual(findRestaurants('  GOC   truong  ').map(place => place.id), ['com-ga']);
  assert.deepEqual(findRestaurants('đậu sốt').map(place => place.id), ['com-chay']);
  assert.deepEqual(findRestaurants('le thanh nghi').map(place => place.id), ['bun-ca', 'pho-bo']);
  assert.deepEqual(findRestaurants('không tồn tại'), []);
});

test('điểm chung lấy từ hồ sơ tác giả và giá thực trả', () => {
  assert.equal(findReviewMatches({}, review).length, 0);
  assert.equal(findReviewMatches(profile, { ...review, price: 45000 }).length, 0);
  assert.equal(findReviewMatches(profile, { ...review, price: 35000 }).length, 1);
  assert.equal(findReviewMatches(profile, { ...review, authorProfile: profile }).length, 3);
  assert.equal(findReviewMatches(profile, { ...review, price: 50000, authorProfile: profile }).length, 2);
});

test('mỗi quán có thực đơn giá hợp lệ và tìm được theo món ngoài món gợi ý', () => {
  for (const restaurant of restaurants) {
    assert.equal(restaurant.menu.length, 3, restaurant.name);
    assert.deepEqual(restaurant.menu[0], { dish: restaurant.dish, price: restaurant.price });
    assert.equal(new Set(restaurant.menu.map(item => item.dish)).size, restaurant.menu.length);
    for (const item of restaurant.menu) {
      assert.ok(item.dish.trim() && Number.isInteger(item.price) && item.price > 0);
    }
  }
  assert.deepEqual(findRestaurants('com dui ga xot tieu').map(restaurant => restaurant.id), ['com-ga']);
});

test('điểm quán tính riêng theo lượt đánh giá đã đăng, có dữ liệu mẫu khi cần', () => {
  const ratings = summarizeRatings([
    { restaurantId: 'com-ga', rating: 4, example: true },
    { restaurantId: 'com-ga', rating: 5 },
    { restaurantId: 'com-ga', rating: 2 },
    { restaurantId: 'bun-ca', rating: 3, example: true },
    { restaurantId: 'bun-ca', rating: 4, example: true },
    { restaurantId: 'pho-bo', rating: 0 },
    { restaurantId: 'banh-mi', rating: 6 }
  ]);
  assert.deepEqual(ratings.get('com-ga'), { average: 3.5, count: 2, example: false });
  assert.deepEqual(ratings.get('bun-ca'), { average: 3.5, count: 2, example: true });
  assert.equal(ratings.has('pho-bo'), false);
  assert.equal(ratings.has('banh-mi'), false);
  assert.equal(summarizeRatings([]).size, 0);
});

test('xác thực nhu cầu, giá tiền, ngày và quán của review', () => {
  assert.deepEqual(validateProfile(profile).value, profile);
  assert.ok(validateProfile({ ...profile, budget: -1 }).errors.budget);
  assert.ok(validateProfile({ tastes: [], budget: null, needs: [] }).errors.budget);
  assert.ok(validateReview(review, '2026-12-08').value);
  for (const date of ['2026-02-30', '2026-12-09', '2026-1-2']) {
    assert.ok(validateReview({ ...review, date }, '2026-12-08').errors.date);
  }
  assert.ok(validateReview({ ...review, price: 27000.5 }, '2026-12-08').errors.price);
  assert.ok(validateReview({ ...review, restaurantId: 'fake' }, '2026-12-08').errors.restaurantId);
});

test('API lưu hồ sơ theo trình duyệt và review chung qua lần khởi động tiếp theo', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ichigo-test-'));
  const file = join(dir, 'lunch.sqlite');
  let app;
  async function start() {
    app = createApp({ file });
    await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
    return 'http://127.0.0.1:' + app.server.address().port;
  }
  const post = (method, body, cookie) => ({
    method, headers: { 'Content-Type': 'application/json', Cookie: cookie ?? '' }, body: JSON.stringify(body)
  });
  try {
    let url = await start();
    const first = await fetch(url + '/api/profile', post('PUT', profile));
    assert.equal(first.status, 200);
    const cookie = first.headers.get('set-cookie').split(';')[0];
    assert.deepEqual(await (await fetch(url + '/api/profile', { headers: { Cookie: cookie } })).json(), profile);
    const currentReview = { ...review, date: new Date().toISOString().slice(0, 10) };
    const invalid = await fetch(url + '/api/reviews', post('POST', { ...currentReview, price: -1 }, cookie));
    assert.equal(invalid.status, 422);
    const saved = await fetch(url + '/api/reviews', post('POST', currentReview, cookie));
    assert.equal(saved.status, 201);
    const row = await saved.json();
    assert.deepEqual(row.authorProfile, profile);
    await app.close();
    app = null;
    url = await start();
    const reviews = await (await fetch(url + '/api/reviews')).json();
    assert.ok(reviews.some(item => item.id === row.id && item.dish === row.dish));
    assert.deepEqual(await (await fetch(url + '/api/profile')).json(), { tastes: [], budget: null, needs: [] });
  } finally {
    if (app) await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
