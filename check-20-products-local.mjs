import worker from './dist/_worker.js';

const BOT = 'Googlebot/2.1 (+http://www.google.com/bot.html)';

async function check(path, ua = BOT, env = {}) {
  const res = await worker.fetch(
    new Request('https://offerzone-shop.pages.dev' + path, { headers: { 'user-agent': ua } }),
    env,
    {}
  );
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('text/html')) {
    const html = await res.text();
    const cards = (html.match(/class="pcard"/g) || []).length;
    console.log(path, '=> status', res.status, '| cards', cards, '| len', html.length);
  } else {
    const buf = await res.arrayBuffer();
    console.log(path, '=> status', res.status, '| ct', ct, '| bytes', buf.byteLength);
  }
}

await check('/');
await check('/products');
await check('/categories/for-you');
await check('/product/preppy-cotton-cable-half-zip');
await check('/api/media?p=media%2FOS9yEcQy4KL-1jpg-1797152534186.jpg');
