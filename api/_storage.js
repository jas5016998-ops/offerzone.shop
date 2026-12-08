import crypto from 'node:crypto';
import { getAdminPassword } from './_auth.js';

const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://mmhzcabbdkxenpjgjmrp.supabase.co').replace(/\/+$/, '');
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_uQEYifT1hkue7ZCX_8iG5g_eEaXLWAw';

export function getAdminPasswordSha256() {
  return crypto.createHash('sha256').update(getAdminPassword(), 'utf8').digest('hex');
}

function buildHeaders(extra = {}) {
  const headers = {
    apikey: SUPABASE_KEY,
    ...extra
  };
  if (!SUPABASE_KEY.startsWith('sb_publishable_')) {
    headers.Authorization = `Bearer ${SUPABASE_KEY}`;
  }
  return headers;
}

async function parseErrorMessage(res) {
  const text = await res.text().catch(() => '');
  try {
    const json = JSON.parse(text);
    return json.message || json.error || json.hint || text || `HTTP ${res.status}`;
  } catch (_) {
    return text || `HTTP ${res.status}`;
  }
}

export async function readJsonStore(key) {
  const url = `${SUPABASE_URL}/rest/v1/store_kv?key=eq.${encodeURIComponent(key)}&select=value`;
  const res = await fetch(url, {
    method: 'GET',
    headers: buildHeaders({ Accept: 'application/json' }),
    cache: 'no-store'
  });
  if (!res.ok) {
    throw new Error(`Supabase readJsonStore(${key}) failed: ${await parseErrorMessage(res)}`);
  }
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) {
    return null;
  }
  return rows[0]?.value ?? null;
}

export async function writeJsonStore(key, value) {
  const url = `${SUPABASE_URL}/rest/v1/rpc/admin_upsert_kv`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders({
      'Content-Type': 'application/json',
      Accept: 'application/json'
    }),
    body: JSON.stringify({
      p_pass_sha256: getAdminPasswordSha256(),
      p_key: key,
      p_value: value
    })
  });
  if (!res.ok) {
    throw new Error(`Supabase writeJsonStore(${key}) failed: ${await parseErrorMessage(res)}`);
  }
  return await res.json();
}

export async function placeOrderInStore(order) {
  const url = `${SUPABASE_URL}/rest/v1/rpc/public_place_order`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders({
      'Content-Type': 'application/json',
      Accept: 'application/json'
    }),
    body: JSON.stringify({
      p_order: order
    })
  });
  if (!res.ok) {
    throw new Error(`Supabase placeOrderInStore failed: ${await parseErrorMessage(res)}`);
  }
  return await res.json();
}

export async function saveMediaBase64(pathname, contentType, base64Data) {
  const url = `${SUPABASE_URL}/rest/v1/rpc/admin_save_media`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders({
      'Content-Type': 'application/json',
      Accept: 'application/json'
    }),
    body: JSON.stringify({
      p_pass_sha256: getAdminPasswordSha256(),
      p_pathname: pathname,
      p_content_type: contentType,
      p_data_base64: base64Data
    })
  });
  if (!res.ok) {
    throw new Error(`Supabase saveMediaBase64(${pathname}) failed: ${await parseErrorMessage(res)}`);
  }
  return await res.json();
}

export async function readMedia(pathname) {
  const url = `${SUPABASE_URL}/rest/v1/store_media?pathname=eq.${encodeURIComponent(pathname)}&select=content_type,data_base64`;
  const res = await fetch(url, {
    method: 'GET',
    headers: buildHeaders({ Accept: 'application/json' }),
    cache: 'no-store'
  });
  if (!res.ok) {
    throw new Error(`Supabase readMedia(${pathname}) failed: ${await parseErrorMessage(res)}`);
  }
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.data_base64) {
    return null;
  }
  return {
    contentType: rows[0].content_type || 'image/jpeg',
    buffer: Buffer.from(rows[0].data_base64, 'base64')
  };
}
