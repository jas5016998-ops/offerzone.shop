import { isAuthorizedAdminRequest } from './_auth.js';
import { readMedia, saveMediaBase64 } from './_storage.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const p = String(req.query?.p || '').trim();
      if (!p || !p.startsWith('media/')) {
        return res.status(400).json({ ok: false, error: 'Invalid media path' });
      }
      const media = await readMedia(p);
      if (!media || !media.buffer) {
        return res.status(404).end('Not found');
      }
      res.setHeader('Content-Type', media.contentType || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.status(200).send(media.buffer);
    }

    if (req.method === 'POST') {
      if (!isAuthorizedAdminRequest(req)) {
        return res.status(401).json({ ok: false, error: 'Admin authentication required' });
      }
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const dataUrl = String(body.dataUrl || '');
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        return res.status(400).json({ ok: false, error: 'Valid base64 image dataUrl required' });
      }
      const mime = match[1];
      const ext = mime.includes('png') ? 'png' : (mime.includes('webp') ? 'webp' : 'jpg');
      const safeName = String(body.name || `img-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '');
      const pathname = `media/${safeName}-${Date.now()}.${ext}`;
      await saveMediaBase64(pathname, mime, match[2]);
      return res.status(200).json({ ok: true, url: `/api/media?p=${encodeURIComponent(pathname)}` });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('API /api/media error:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Media error' });
  }
}
