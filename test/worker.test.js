import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import worker from '../worker.js';
import { campusExampleReviews, haiYenExampleReview } from '../public/data.js';
import { today } from '../public/model.js';

test('Worker lưu D1, đặt cookie cho HTTPS và trả review đó cho khách khác', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_initial.sql', import.meta.url), 'utf8'));
  const DB = {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        bind(...params) {
          return {
            async first(column) { return statement.get(...params)?.[column] ?? null; },
            async all() { return { results: statement.all(...params) }; },
            async run() { statement.run(...params); }
          };
        }
      };
    }
  };
  const request = (path, { method = 'GET', data, cookie = '' } = {}) => worker.fetch(
    new Request('https://ichigo.example/api/' + path, {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: data === undefined ? undefined : JSON.stringify(data)
    }), { DB }
  );

  try {
    const profile = { budget: 42000, tastes: ['Đậm vị'], needs: ['Ít dầu'] };
    const saved = await request('profile', { method: 'PUT', data: profile });
    assert.equal(saved.status, 200);
    assert.match(saved.headers.get('set-cookie'), /; Secure/);
    const cookie = saved.headers.get('set-cookie').split(';')[0];
    assert.deepEqual(await (await request('profile', { cookie })).json(), profile);
    assert.equal((await (await request('profile')).json()).budget, null);
    assert.equal((await request('reviews', { method: 'POST', data: { dish: 'x'.repeat(9000) } })).status, 413);

    const review = await request('reviews', {
      method: 'POST', cookie,
      data: { restaurantId: 'chao-suon', dish: 'Cháo sườn', price: 27000, date: today(), rating: 4, liked: 'Cháo nóng.' }
    });
    assert.equal(review.status, 201);
    const posted = await review.json();
    const guest = await request('reviews');
    assert.equal(guest.headers.get('cache-control'), 'no-store');
    const items = await guest.json();
    assert.deepEqual(items[0], posted);
    assert.deepEqual(posted.authorProfile, profile);
    const expected = [haiYenExampleReview, ...campusExampleReviews];
    assert.deepEqual(items.filter(item => item.example && item.restaurantId.startsWith('hanoi-')), expected);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM reviews').get().count, 1);
  } finally {
    db.close();
  }
});
