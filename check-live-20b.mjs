const BASE = 'https://offerzone-shop.pages.dev';
const BOT = 'Googlebot/2.1 (+http://www.google.com/bot.html)';

async function page(path) {
  const res = await fetch(BASE + path, { headers: { 'user-agent': BOT } });
  const html = await res.text();
  const cards = (html.match(/class="pcard"/g) || []).length;
  console.log(path, '=>', res.status, '| cards', cards, '| OZ', html.includes('Offer Zonee'), '| Meesho', html.includes('Meesho'), '| len', html.length);
}

await page('/');
await page('/products');
await page('/categories/for-you');
await page('/product/preppy-cotton-cable-half-zip');
await page('/privacy');
await page('/terms');
await page('/about');
