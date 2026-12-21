import { handleApi, queries } from './api.js';

export default {
  fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    const { DB } = env;
    return handleApi(request, {
      async getProfile(id) {
        const payload = await DB.prepare(queries.getProfile).bind(id).first('payload');
        return payload ? JSON.parse(payload) : null;
      },
      async putProfile(id, profile) {
        await DB.prepare(queries.putProfile).bind(id, JSON.stringify(profile)).run();
      },
      async listReviews() {
        const { results } = await DB.prepare(queries.listReviews).bind().all();
        return results.map(row => JSON.parse(row.payload));
      },
      async addReview(item) {
        await DB.prepare(queries.addReview).bind(item.id, new Date().toISOString(), JSON.stringify(item)).run();
      }
    });
  }
};
