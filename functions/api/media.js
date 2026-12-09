import { isAuthorizedAdminRequest } from '../../lib/cf-auth.js';
import { readMedia, saveMediaBase64 } from '../../lib/cf-storage.js';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
}

export async function onRequest(context) {
  const { request, env } = context;

  try {
    if (request.method === 'GET') {
      const url = new URL(request.url);
      const p = String(url.searchParams.get('p') || '').trim();
      if (!p || !p.startsWith('media/')) {
        return jsonResponse({ ok: false, error: 'Invalid media path' }, 400);
      }

      const edgeCache = typeof caches !== 'undefined' ? caches.default : null;
      const cacheKey = new Request(url.toString(), { method: 'GET' });
      if (edgeCache) {
        const cached = await edgeCache.match(cacheKey);
        if (cached) return cached;
      }

      const media = await readMedia(p, env);
      if (!media || !media.bytes) {
        return new Response('Not found', { status: 404 });
      }

      const response = new Response(media.bytes, {
        status: 200,
        headers: {
          'Content-Type': media.contentType || 'image/jpeg',
          'Cache-Control': 'public, max-age=31536000, immutable'
        }
      });

      if (edgeCache && typeof context.waitUntil === 'function') {
        context.waitUntil(edgeCache.put(cacheKey, response.clone()));
      }
      return response;
    }

    if (request.method === 'POST') {
      if (!(await isAuthorizedAdminRequest(request, env))) {
        return jsonResponse({ ok: false, error: 'Admin authentication required' }, 401);
      }
      const rawText = await request.text();
      const body = rawText ? JSON.parse(rawText) : {};
      const dataUrl = String(body?.dataUrl || '');
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        return jsonResponse({ ok: false, error: 'Valid base64 image dataUrl required' }, 400);
      }
      const mime = match[1];
      const ext = mime.includes('png') ? 'png' : (mime.includes('webp') ? 'webp' : 'jpg');
      const safeName = String(body?.name || `img-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '');
      const pathname = `media/${safeName}-${Date.now()}.${ext}`;
      await saveMediaBase64(pathname, mime, match[2], env);
      return jsonResponse({ ok: true, url: `/api/media?p=${encodeURIComponent(pathname)}` }, 200);
    }

    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  } catch (err) {
    console.error('API /api/media error:', err);
    return jsonResponse({ ok: false, error: err?.message || 'Media error' }, 500);
  }
}
