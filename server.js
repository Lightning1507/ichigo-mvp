import { mkdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { handleApi, json, queries, securityHeaders } from './api.js';

const root = dirname(fileURLToPath(import.meta.url));
const publicDir = join(root, 'public');
const schema = readFileSync(new URL('./migrations/0001_initial.sql', import.meta.url), 'utf8');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

async function send(response, result) {
  const body = Buffer.from(await result.arrayBuffer());
  response.writeHead(result.status, Object.fromEntries(result.headers));
  response.end(body);
}

export function createApp({ file = join(root, 'data', 'ichigo.sqlite') } = {}) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const database = new DatabaseSync(file);
  database.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  database.exec(schema);
  const getProfile = database.prepare(queries.getProfile);
  const putProfile = database.prepare(queries.putProfile);
  const listReviews = database.prepare(queries.listReviews);
  const addReview = database.prepare(queries.addReview);
  const store = {
    getProfile(id) {
      const row = getProfile.get(id);
      return row ? JSON.parse(row.payload) : null;
    },
    putProfile(id, profile) {
      putProfile.run(id, JSON.stringify(profile));
    },
    listReviews() {
      return listReviews.all().map(row => JSON.parse(row.payload));
    },
    addReview(item) {
      addReview.run(item.id, new Date().toISOString(), JSON.stringify(item));
    }
  };

  async function handle(request, response) {
    const { method, url } = request;
    const address = new URL(url, request.socket.encrypted ? 'https://localhost' : 'http://localhost');
    const { pathname } = address;
    if (pathname.startsWith('/api/')) {
      const withBody = method !== 'GET' && method !== 'HEAD';
      const input = new Request(address, {
        method, headers: request.headers, body: withBody ? Readable.toWeb(request) : undefined, duplex: 'half'
      });
      const result = await handleApi(input, store);
      request.resume();
      return send(response, result);
    }
    const asset = pathname === '/' ? '/index.html' : pathname;
    const type = types[extname(asset)];
    if (!['GET', 'HEAD'].includes(method) || !type || !/^\/(?:assets\/)?[a-zA-Z0-9_-]+\.[a-z]+$/.test(asset)) {
      return send(response, json(404, { message: 'Không tìm thấy trang.' }));
    }
    try {
      const fileData = await readFile(join(publicDir, asset.slice(1)));
      response.writeHead(200, { ...securityHeaders, 'Content-Type': type, 'Content-Length': fileData.length });
      response.end(method === 'HEAD' ? undefined : fileData);
    } catch (error) {
      if (error.code === 'ENOENT') return send(response, json(404, { message: 'Không tìm thấy tệp.' }));
      throw error;
    }
  }

  const server = createServer((request, response) => {
    handle(request, response).catch(async error => {
      console.error(error);
      if (!response.headersSent) await send(response, json(500, { message: 'Không thể xử lý lúc này. Hãy thử lại.' }));
      else response.end();
    });
  });
  return {
    server,
    async close() {
      await new Promise((done, fail) => server.close(error => error ? fail(error) : done()));
      database.close();
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { server } = createApp({ file: process.env.ICHIGO_DB });
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 4173);
  server.listen(port, host, () => console.log('Ichigo đang chạy tại http://' + host + ':' + server.address().port));
}
