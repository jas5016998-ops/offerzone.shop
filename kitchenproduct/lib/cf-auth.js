const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function getAdminPassword(env) {
  return env?.ADMIN_PASSWORD || 'Assam@123';
}

function getSigningSecret(env) {
  return env?.ADMIN_TOKEN_SECRET || env?.BLOB_READ_WRITE_TOKEN || getAdminPassword(env);
}

export function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function utf8ToBase64(str) {
  return bytesToBase64(encoder.encode(String(str ?? '')));
}

export function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(b64u) {
  const norm = String(b64u || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const binary = atob(norm + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function timingSafeEqualBytes(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array) || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function sha256Bytes(str) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(String(str ?? '')));
  return new Uint8Array(digest);
}

export async function sha256Hex(str) {
  const bytes = await sha256Bytes(str);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyPasswordText(input, env) {
  const expected = getAdminPassword(env);
  const [inHash, expHash] = await Promise.all([sha256Bytes(input), sha256Bytes(expected)]);
  return timingSafeEqualBytes(inHash, expHash);
}

async function signPayloadB64(payloadB64, env) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(getSigningSecret(env)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  return bytesToBase64Url(new Uint8Array(sigBuf));
}

export async function createAdminToken(env) {
  const now = Date.now();
  const payload = {
    role: 'admin',
    iat: now,
    exp: now + TOKEN_TTL_MS
  };
  const payloadB64 = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
  const sig = await signPayloadB64(payloadB64, env);
  return `${payloadB64}.${sig}`;
}

export async function verifyAdminToken(token, env) {
  if (typeof token !== 'string') return false;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return false;

  const expectedSig = await signPayloadB64(payloadB64, env);
  if (!timingSafeEqualBytes(encoder.encode(sig), encoder.encode(expectedSig))) {
    return false;
  }

  try {
    const payload = JSON.parse(decoder.decode(base64UrlToBytes(payloadB64)));
    if (!payload || payload.role !== 'admin') return false;
    if (!Number.isFinite(payload.exp) || Date.now() > payload.exp) return false;
    return true;
  } catch (_) {
    return false;
  }
}

export async function isAuthorizedAdminRequest(request, env) {
  const headers = request?.headers;
  if (!headers) return false;
  const rawHeader = headers.get('x-admin-token') || headers.get('X-Admin-Token') || '';
  if (rawHeader && (await verifyAdminToken(rawHeader, env))) {
    return true;
  }
  const auth = headers.get('authorization') || headers.get('Authorization') || '';
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    return await verifyAdminToken(auth.slice(7), env);
  }
  return false;
}
