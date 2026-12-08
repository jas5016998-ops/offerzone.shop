import { createAdminToken, verifyPasswordText } from './_auth.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const input = String(body.password ?? '');

    if (!verifyPasswordText(input)) {
      return res.status(401).json({ ok: false, error: 'Incorrect password' });
    }
    return res.status(200).json({ ok: true, token: createAdminToken() });
  } catch (err) {
    return res.status(400).json({ ok: false, error: 'Invalid request' });
  }
}
