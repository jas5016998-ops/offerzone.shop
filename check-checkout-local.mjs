import worker from './dist/_worker.js';

const BOT = 'Googlebot/2.1 (+http://www.google.com/bot.html)';

async function check(path) {
  const res = await worker.fetch(
    new Request('https://offerzone-shop.pages.dev' + path, { headers: { 'user-agent': BOT } }),
    {},
    {}
  );
  const html = await res.text();
  const title = (/<title>([^<]*)<\/title>/.exec(html) || [])[1] || '';
  const markers = [
    'id="addressForm"', 'id="orderList"', 'id="paymentForm"',
    'href="/checkout/orders"', 'href="/checkout/payment"', '/checkout/address'
  ].filter((m) => html.includes(m));
  console.log(`${path} => ${res.status} | "${title}" | markers: ${markers.join(', ') || '-'}`);
}

for (const p of ['/checkout/address', '/checkout/orders', '/checkout/payment', '/checkout', '/cart', '/product/velEzza-silk-printed-women-kaftan-nighty-gold']) {
  await check(p);
}
