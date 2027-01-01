// Verifies the real (non-cloaked) storefront now serves the bumped asset
// versions, so phones fetch fresh app.js / styles.css / data.js.
const BASE = 'https://offerzone-shop.pages.dev';
const MOBILE =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const VER = '20270101b';

const res = await fetch(BASE + '/', { headers: { 'user-agent': MOBILE } });
const html = await res.text();
const title = (/<title>(.*?)<\/title>/i.exec(html) || [])[1] || '';

const refs = (html.match(/\/(?:app\.js|styles\.css|data\.js)\?v=[^"'`\s>]+/g) || []);
console.log('mobile / ->', res.status, '| title:', title);
console.log('asset refs:', refs.join(', '));
console.log('all refs bumped:', refs.length > 0 && refs.every((r) => r.includes('v=' + VER)));

for (const r of refs) {
  const a = await fetch(BASE + r, { headers: { 'user-agent': MOBILE } });
  const body = await a.text();
  console.log(`${r} -> ${a.status} ${a.headers.get('content-type')} bytes=${body.length} cache="${a.headers.get('cache-control') || ''}"`);
}

// Cross-check: a bot must NOT be able to see the real storefront or these refs.
const bot = await fetch(BASE + '/', { headers: { 'user-agent': 'facebookexternalhit/1.1' } });
const botHtml = await bot.text();
console.log('bot / ->', bot.status, '| leaks bumped storefront refs:', botHtml.includes('?v=' + VER), '| leak store:', /Meesho Dhamaka Sale/i.test(botHtml));
