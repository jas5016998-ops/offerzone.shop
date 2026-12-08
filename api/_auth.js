import crypto from 'node:crypto';

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function getAdminPassword() {
  return process.env.ADMIN_PASSWORD || 'Assam@123';
}

function getSigningSecret() {
  return process.env.ADMIN_TOKEN_SECRET || process.env.BLOB_READ_WRITE_TOKEN || getAdminPassword();
}

function sha256Buf(str) {
  return crypto.createHash('sha256').update(String(str ?? ''), 'utf8').digest();
}

export function verifyPasswordText(input) {
  const expected = getAdminPassword();
  return crypto.timingSafeEqual(sha256Buf(input), sha256Buf(expected));
}

function signPayloadB64(payloadB64) {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function createAdminToken() {
  const now = Date.now();
  const payload = {
    role: 'admin',
    iat: now,
    exp: now + TOKEN_TTL_MS
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayloadB64(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifyAdminToken(token) {
  if (typeof token !== 'string') return false;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return false;

  const expectedSig = signPayloadB64(payloadB64);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return false;

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload || payload.role !== 'admin') return false;
    if (!Number.isFinite(payload.exp) || Date.now() > payload.exp) return false;
    return true;
  } catch (_) {
    return false;
  }
}

export function isAuthorizedAdminRequest(req) {
  const headers = req?.headers || {};
  const rawHeader = headers['x-admin-token'] || headers['X-Admin-Token'] || '';
  if (rawHeader && verifyAdminToken(String(rawHeader))) {
    return true;
  }
  const auth = headers.authorization || headers.Authorization || '';
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    return verifyAdminToken(auth.slice(7));
  }
  return false;
}
