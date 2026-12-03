import { get, put } from '@vercel/blob';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const p = String(req.query?.p || '').trim();
      if (!p || !p.startsWith('media/')) {
        return res.status(400).json({ ok: false, error: 'Invalid media path' });
      }
      const result = await get(p, { access: 'private', useCache: false });
      if (!result || result.statusCode !== 200 || !result.stream) {
        return res.status(404).end('Not found');
      }
      const buf = Buffer.from(await new Response(result.stream).arrayBuffer());
      res.setHeader('Content-Type', result.blob?.contentType || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.status(200).send(buf);
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const dataUrl = String(body.dataUrl || '');
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        return res.status(400).json({ ok: false, error: 'Valid base64 image dataUrl required' });
      }
      const mime = match[1];
      const ext = mime.includes('png') ? 'png' : (mime.includes('webp') ? 'webp' : 'jpg');
      const rawBuf = Buffer.from(match[2], 'base64');
      const safeName = String(body.name || `img-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '');
      const pathname = `media/${safeName}-${Date.now()}.${ext}`;
      await put(pathname, rawBuf, {
        access: 'private',
        allowOverwrite: true,
        addRandomSuffix: false,
        contentType: mime
      });
      return res.status(200).json({ ok: true, url: `/api/media?p=${encodeURIComponent(pathname)}` });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('API /api/media error:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Media error' });
  }
}
