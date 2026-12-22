import { emptyProfile, seedReviews } from './public/data.js';
import { validateProfile, validateReview } from './public/model.js';

export const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' https://hust.edu.vn https://unireview.github.io https://img.mservice.com.vn https://attachment.momocdn.net https://image-fworker.momocdn.net https://cdn.mservice.io https://kombo.vn https://mms.img.susercontent.com https://toplist.vn https://banhtrangphucuong.vn https://static.riviu.vn https://cdn-images.vtv.vn; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
};

export const queries = {
  getProfile: 'SELECT payload FROM profiles WHERE id = ?',
  putProfile: 'INSERT INTO profiles VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload',
  listReviews: 'SELECT payload FROM reviews ORDER BY created_at DESC, rowid DESC',
  addReview: 'INSERT INTO reviews VALUES (?, ?, ?)'
};

export function json(status, payload, headers = {}) {
  return Response.json(payload, { status, headers: { ...securityHeaders, 'Cache-Control': 'no-store', ...headers } });
}

async function readJson(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
    throw json(415, { message: 'Yêu cầu phải ở định dạng JSON.' });
  }
  const maxBytes = 8192;
  const tooLong = () => json(413, { message: 'Nội dung gửi lên quá dài.' });
  if (Number(request.headers.get('content-length')) > maxBytes) throw tooLong();
  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  if (request.body) {
    const reader = request.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (size + value.byteLength > maxBytes) throw tooLong();
        bytes.set(value, size);
        size += value.byteLength;
      }
    } finally {
      reader.releaseLock();
    }
  }
  try {
    const data = JSON.parse(new TextDecoder().decode(bytes.subarray(0, size)));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {
    // JSON hỏng và dữ liệu sai cấu trúc dùng chung thông báo nhập liệu.
  }
  throw json(400, { message: 'Dữ liệu gửi lên không hợp lệ.' });
}

export async function handleApi(request, store) {
  const { pathname, protocol } = new URL(request.url);
  const session = /(?:^|;\s*)ichigo_session=([0-9a-f-]{36})(?:;|$)/.exec(request.headers.get('cookie') ?? '')?.[1];
  const loadProfile = async () => session ? (await store.getProfile(session)) ?? emptyProfile : emptyProfile;

  try {
    switch (request.method + ' ' + pathname) {
      case 'GET /api/profile':
        return json(200, await loadProfile());
      case 'GET /api/reviews':
        return json(200, [...await store.listReviews(), ...seedReviews]);
      case 'PUT /api/profile': {
        const { value, errors } = validateProfile(await readJson(request));
        if (errors) return json(422, { errors });
        const id = session ?? crypto.randomUUID();
        await store.putProfile(id, value);
        const secure = protocol === 'https:' ? '; Secure' : '';
        const headers = session ? {} : {
          'Set-Cookie': 'ichigo_session=' + id + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000' + secure
        };
        return json(200, value, headers);
      }
      case 'POST /api/reviews': {
        const { value, errors } = validateReview(await readJson(request));
        if (errors) return json(422, { errors });
        const item = { ...value, id: crypto.randomUUID(), authorProfile: await loadProfile(), example: false };
        await store.addReview(item);
        return json(201, item);
      }
      default:
        return json(404, { message: 'Không tìm thấy yêu cầu này.' });
    }
  } catch (error) {
    if (error instanceof Response) return error;
    console.error(error);
    return json(500, { message: 'Không thể xử lý lúc này. Hãy thử lại.' });
  }
}
