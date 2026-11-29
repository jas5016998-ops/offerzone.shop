import { get } from '@vercel/blob';

const CATALOG_PATH = 'store/catalog.json';

async function readCatalog() {
  try {
    const result = await get(CATALOG_PATH, { access: 'private', useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    return await new Response(result.stream).json();
  } catch (_) {
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const payType = String(body.payType || 'phonepe').trim();
    const amountNum = Number(body.amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid payment amount' });
    }

    const catalog = await readCatalog();
    const payCfg = (catalog && catalog.settings && catalog.settings.payment) || {};
    const pa = String(body.fallbackUpiId || payCfg.upiId || 'offerzonee@ybl').trim();
    const pn = String(payCfg.payeeName || 'OfferZone').trim();
    const prefix = payCfg.txNotePrefix !== undefined ? String(payCfg.txNotePrefix) : 'OrderNo: ';
    const tr = String(body.orderRef || Math.floor(1000000000 + Math.random() * 9000000000));
    const tn = `${prefix}${tr}`.trim();
    const am = amountNum.toFixed(2).replace(/\.00$/, '');

    const qs = `pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&tr=${encodeURIComponent(tr)}&tn=${encodeURIComponent(tn)}&am=${encodeURIComponent(am)}&cu=INR`;

    if (payType === 'qr_code') {
      return res.status(200).json({
        success: true,
        kind: 'qr',
        qrPayload: `upi://pay?${qs}`,
        customQrImage: payCfg.qrImage || '',
        tr,
        tn,
        amount: am
      });
    }

    if (payType === 'gpay') {
      return res.status(200).json({
        success: true,
        kind: 'gpay',
        url: `tez://upi/pay?${qs}`,
        pa,
        pn,
        tr,
        tn,
        amount: am
      });
    }

    if (payType === 'phonepe') {
      return res.status(200).json({
        success: true,
        kind: 'phonepe',
        url: `phonepe://pay?${qs}`,
        tr,
        tn,
        amount: am
      });
    }

    if (payType === 'paytm') {
      return res.status(200).json({
        success: true,
        kind: 'paytm',
        url: `paytmmp://pay?${qs}`,
        tr,
        tn,
        amount: am
      });
    }

    return res.status(200).json({
      success: true,
      kind: payType,
      url: `upi://pay?${qs}`,
      tr,
      tn,
      amount: am
    });
  } catch (err) {
    console.error('payment-intent error:', err);
    return res.status(500).json({ success: false, message: 'Unable to initiate payment' });
  }
}
