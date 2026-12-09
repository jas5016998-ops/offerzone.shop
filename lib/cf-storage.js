import { getAdminPassword, sha256Hex } from './cf-auth.js';

const DEFAULT_SUPABASE_URL = 'https://mmhzcabbdkxenpjgjmrp.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_uQEYifT1hkue7ZCX_8iG5g_eEaXLWAw';

function getSupabaseConfig(env) {
  const url = String(env?.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const key = String(env?.SUPABASE_PUBLISHABLE_KEY || DEFAULT_SUPABASE_KEY);
  return { url, key };
}

function buildHeaders(key, extra = {}) {
  const headers = {
    apikey: key,
    ...extra
  };
  if (!key.startsWith('sb_publishable_')) {
    headers.Authorization = `Bearer ${key}`;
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

function base64ToBytes(b64) {
  const cleaned = String(b64 || '').replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function readJsonStore(key, env) {
  const { url: baseUrl, key: apiKey } = getSupabaseConfig(env);
  const url = `${baseUrl}/rest/v1/store_kv?key=eq.${encodeURIComponent(key)}&select=value`;
  const res = await fetch(url, {
    method: 'GET',
    headers: buildHeaders(apiKey, { Accept: 'application/json' }),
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

export async function writeJsonStore(key, value, env) {
  const { url: baseUrl, key: apiKey } = getSupabaseConfig(env);
  const passHash = await sha256Hex(getAdminPassword(env));
  const url = `${baseUrl}/rest/v1/rpc/admin_upsert_kv`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(apiKey, {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    }),
    body: JSON.stringify({
      p_pass_sha256: passHash,
      p_key: key,
      p_value: value
    })
  });
  if (!res.ok) {
    throw new Error(`Supabase writeJsonStore(${key}) failed: ${await parseErrorMessage(res)}`);
  }
  return await res.json();
}

export async function placeOrderInStore(order, env) {
  const { url: baseUrl, key: apiKey } = getSupabaseConfig(env);
  const url = `${baseUrl}/rest/v1/rpc/public_place_order`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(apiKey, {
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

export async function saveMediaBase64(pathname, contentType, base64Data, env) {
  const { url: baseUrl, key: apiKey } = getSupabaseConfig(env);
  const passHash = await sha256Hex(getAdminPassword(env));
  const url = `${baseUrl}/rest/v1/rpc/admin_save_media`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(apiKey, {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    }),
    body: JSON.stringify({
      p_pass_sha256: passHash,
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

export async function readMedia(pathname, env) {
  const { url: baseUrl, key: apiKey } = getSupabaseConfig(env);
  const url = `${baseUrl}/rest/v1/store_media?pathname=eq.${encodeURIComponent(pathname)}&select=content_type,data_base64`;
  const res = await fetch(url, {
    method: 'GET',
    headers: buildHeaders(apiKey, { Accept: 'application/json' }),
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
    bytes: base64ToBytes(rows[0].data_base64)
  };
}
