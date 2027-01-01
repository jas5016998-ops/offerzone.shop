// Live sweep with an India-mobile UA: real users must get the app for every
// storefront path (SPA fallback), never the neutral page and never a 404.
const BASE = 'https://offerzone-shop.pages.dev';
const MOBILE =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

const paths = [
  '/',
  '/products',
  '/product/velezza-silk-printed-women-kaftan-nighty-gold',
  '/categories/for-you',
  '/cart',
  '/checkout/address',
  '/admin',
  '/privacy',
  '/order-confirmed',
];

let bad = 0;
for (const p of paths) {
  const res = await fetch(BASE + p, { headers: { 'user-agent': MOBILE }, redirect: 'manual' });
  const html = await res.text();
  const title = (/<title>(.*?)<\/title>/i.exec(html) || [])[1] || '';
  const store = /Meesho Dhamaka Sale/i.test(title);
  const neutral = /Offer Zonee/i.test(title);
  const ok = res.status === 200 && store && !neutral;
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${p} -> ${res.status} title="${title.slice(0, 40)}"`);
}
console.log(bad === 0 ? 'MOBILE SWEEP: ALL PASS' : `MOBILE SWEEP: ${bad} FAILED`);
process.exitCode = bad ? 1 : 0;
