import { createAdminToken, verifyPasswordText } from '../../lib/cf-auth.js';

const NO_CACHE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0'
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: NO_CACHE_HEADERS });
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  try {
    const rawText = await request.text();
    const body = rawText ? JSON.parse(rawText) : {};
    const input = String(body?.password ?? '');

    if (!(await verifyPasswordText(input, env))) {
      return jsonResponse({ ok: false, error: 'Incorrect password' }, 401);
    }
    const token = await createAdminToken(env);
    return jsonResponse({ ok: true, token }, 200);
  } catch (_) {
    return jsonResponse({ ok: false, error: 'Invalid request' }, 400);
  }
}
