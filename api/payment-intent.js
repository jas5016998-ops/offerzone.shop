import { get } from '@vercel/blob';

const CATALOG_PATH = 'store/catalog.json';
const PAYTM_CASH_WALLET_SIGN = 'AAuN7izDWN5cb8A5scnUiNME+LkZqI2DWgkXlN1McoP6WZABa/KkFTiLvuPRP6/nWK8BPg/rPhb+u4QMrUEX10UsANTDbJaALcSM9b8Wk218X+55T/zOzb7xoiB+BcX8yYuYayELImXJHIgL/c7nkAnHrwUCmbM97nRbCVVRvU0ku3Tr';
const LEGACY_BRAND_RE = /offer[\s_-]*zonee?/i;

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
    const rawPa = String(payCfg.upiId || body.fallbackUpiId || 'mesho-dhamaka@ybl').trim();
    const pa = LEGACY_BRAND_RE.test(rawPa) ? 'mesho-dhamaka@ybl' : rawPa;
    const rawPn = String(payCfg.payeeName || 'mesho-dhamaka').trim();
    const pn = LEGACY_BRAND_RE.test(rawPn) ? 'mesho-dhamaka' : rawPn;
    const rawPrefix = payCfg.txNotePrefix !== undefined ? String(payCfg.txNotePrefix) : 'OrderNo: ';
    const prefix = LEGACY_BRAND_RE.test(rawPrefix) ? 'OrderNo: ' : rawPrefix;
    const tr = String(body.orderRef || Math.floor(1000000000 + Math.random() * 9000000000));
    const tn = `${prefix}${tr}`.trim();
    const amFixed = amountNum.toFixed(2);
    const paise = Math.round(amountNum * 100);

    if (payType === 'phonepe') {
      const nativePayload = {
        p2pPaymentCheckoutParams: {
          checkoutType: 'COLLECT',
          initialAmount: paise,
          note: {
            type: 'text',
            message: `TXN${tr}`
          },
          supportedInstruments: -1
        },
        contact: {
          type: 'EXTERNAL_MERCHANT',
          name: pn,
          vpa: pa
        }
      };
      const b64 = Buffer.from(JSON.stringify(nativePayload), 'utf8').toString('base64');
      return res.status(200).json({
        success: true,
        kind: 'redirect',
        url: `phonepe://native?data=${encodeURIComponent(b64)}&id=p2ppayment`,
        tr,
        tn,
        amount: amFixed
      });
    }

    if (payType === 'paytm') {
      const paytmUrl = `paytmmp://cash_wallet?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&tr=&mc=8999&cu=INR&tn=${encodeURIComponent(tn)}&sign=${encodeURIComponent(PAYTM_CASH_WALLET_SIGN)}&featuretype=money_transfer`;
      return res.status(200).json({
        success: true,
        kind: 'redirect',
        url: paytmUrl,
        tr,
        tn,
        amount: amFixed
      });
    }

    if (payType === 'bhim_upi') {
      return res.status(200).json({
        success: true,
        kind: 'redirect',
        url: `bhim://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&tr=&mc=8999&cu=INR&tn=${encodeURIComponent(tn)}`,
        tr,
        tn,
        amount: amFixed
      });
    }

    if (payType === 'whatspp_pay') {
      return res.status(200).json({
        success: true,
        kind: 'redirect',
        url: `whatsapp://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&tr=&mc=8999&cu=INR&tn=${encodeURIComponent(tn)}`,
        tr,
        tn,
        amount: amFixed
      });
    }

    if (payType === 'qr_code') {
      const qrUri = `upi://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&cu=INR&tr=${encodeURIComponent(tr)}&tn=${encodeURIComponent(tr)}`;
      return res.status(200).json({
        success: true,
        kind: 'qr',
        url: qrUri,
        qrPayload: qrUri,
        customQrImage: payCfg.qrImage || '',
        tr,
        tn,
        amount: amFixed
      });
    }

    if (payType === 'gpay') {
      const gpayQs = `pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&tr=${encodeURIComponent(tr)}&tn=${encodeURIComponent(tn)}&am=${amFixed}&cu=INR&mc=8999`;
      return res.status(200).json({
        success: true,
        kind: 'gpay',
        url: `tez://upi/pay?${gpayQs}`,
        pa,
        pn,
        tr,
        tn,
        amount: amFixed
      });
    }

    return res.status(200).json({
      success: true,
      kind: 'redirect',
      url: `upi://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&cu=INR&tr=${encodeURIComponent(tr)}&tn=${encodeURIComponent(tn)}`,
      tr,
      tn,
      amount: amFixed
    });
  } catch (err) {
    console.error('payment-intent error:', err);
    return res.status(500).json({ success: false, message: 'Unable to initiate payment' });
  }
}
