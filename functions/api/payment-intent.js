import { utf8ToBase64 } from '../../lib/cf-auth.js';
import { readJsonStore } from '../../lib/cf-storage.js';

const PAYTM_CASH_WALLET_SIGN = 'AAuN7izDWN5cb8A5scnUiNME+LkZqI2DWgkXlN1McoP6WZABa/KkFTiLvuPRP6/nWK8BPg/rPhb+u4QMrUEX10UsANTDbJaALcSM9b8Wk218X+55T/zOzb7xoiB+BcX8yYuYayELImXJHIgL/c7nkAnHrwUCmbM97nRbCVVRvU0ku3Tr';
const LEGACY_BRAND_RE = /offer[\s_-]*zonee?/i;

const NO_CACHE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0'
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: NO_CACHE_HEADERS });
}

async function readCatalog(env) {
  try {
    return await readJsonStore('catalog', env);
  } catch (_) {
    return null;
  }
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== 'POST') {
    return jsonResponse({ success: false, message: 'Method not allowed' }, 405);
  }

  try {
    const rawText = await request.text();
    const body = rawText ? JSON.parse(rawText) : {};
    const payType = String(body?.payType || 'phonepe').trim();
    const amountNum = Number(body?.amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      return jsonResponse({ success: false, message: 'Invalid payment amount' }, 400);
    }

    const catalog = await readCatalog(env);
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
      const b64 = utf8ToBase64(JSON.stringify(nativePayload));
      return jsonResponse({
        success: true,
        kind: 'redirect',
        url: `phonepe://native?data=${encodeURIComponent(b64)}&id=p2ppayment`,
        tr,
        tn,
        amount: amFixed
      }, 200);
    }

    if (payType === 'paytm') {
      const paytmUrl = `paytmmp://cash_wallet?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&tr=&mc=8999&cu=INR&tn=${encodeURIComponent(tn)}&sign=${encodeURIComponent(PAYTM_CASH_WALLET_SIGN)}&featuretype=money_transfer`;
      return jsonResponse({
        success: true,
        kind: 'redirect',
        url: paytmUrl,
        tr,
        tn,
        amount: amFixed
      }, 200);
    }

    if (payType === 'bhim_upi') {
      return jsonResponse({
        success: true,
        kind: 'redirect',
        url: `bhim://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&tr=&mc=8999&cu=INR&tn=${encodeURIComponent(tn)}`,
        tr,
        tn,
        amount: amFixed
      }, 200);
    }

    if (payType === 'whatspp_pay') {
      return jsonResponse({
        success: true,
        kind: 'redirect',
        url: `whatsapp://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&tr=&mc=8999&cu=INR&tn=${encodeURIComponent(tn)}`,
        tr,
        tn,
        amount: amFixed
      }, 200);
    }

    if (payType === 'qr_code') {
      const qrUri = `upi://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&cu=INR&tr=${encodeURIComponent(tr)}&tn=${encodeURIComponent(tr)}`;
      return jsonResponse({
        success: true,
        kind: 'qr',
        url: qrUri,
        qrPayload: qrUri,
        customQrImage: payCfg.qrImage || '',
        tr,
        tn,
        amount: amFixed
      }, 200);
    }

    if (payType === 'gpay') {
      const gpayQs = `pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&tr=${encodeURIComponent(tr)}&tn=${encodeURIComponent(tn)}&am=${amFixed}&cu=INR&mc=8999`;
      return jsonResponse({
        success: true,
        kind: 'gpay',
        url: `tez://upi/pay?${gpayQs}`,
        pa,
        pn,
        tr,
        tn,
        amount: amFixed
      }, 200);
    }

    return jsonResponse({
      success: true,
      kind: 'redirect',
      url: `upi://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&cu=INR&tr=${encodeURIComponent(tr)}&tn=${encodeURIComponent(tn)}`,
      tr,
      tn,
      amount: amFixed
    }, 200);
  } catch (err) {
    console.error('payment-intent error:', err);
    return jsonResponse({ success: false, message: 'Unable to initiate payment' }, 500);
  }
}
