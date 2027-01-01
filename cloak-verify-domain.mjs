// Final domain hygiene check: the live site must only ever expose
// https://offerzone-shop.pages.dev — no other host for our brand.
const BASE = 'https://offerzone-shop.pages.dev';
const BOT = 'facebookexternalhit/1.1';
const MOBILE =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

const BAD = /offerzonee\.shop|dhamaka1\.workers\.dev|workers\.dev|flpkartbigsale\.online|mesho-dhamaka\.shop/gi;

async function probe(label, path, ua) {
  const res = await fetch(BASE + path, { headers: { 'user-agent': ua } });
  const text = await res.text();
  const hits = [...new Set((text.match(BAD) || []).map((h) => h.toLowerCase()))];
  console.log(`${hits.length ? 'FAIL' : 'PASS'}  ${label} ${path} -> ${res.status} | other domains: ${hits.join(', ') || 'none'}`);
  return hits.length === 0;
}

let ok = true;
for (const p of ['/', '/products', '/about', '/privacy', '/contact']) ok = (await probe('bot', p, BOT)) && ok;
for (const p of ['/', '/products']) ok = (await probe('mobile', p, MOBILE)) && ok;

for (const asset of ['/app.js', '/data.js', '/styles.css', '/robots.txt', '/sitemap.xml']) {
  const res = await fetch(BASE + asset);
  const text = await res.text();
  const hits = [...new Set((text.match(BAD) || []).map((h) => h.toLowerCase()))];
  console.log(`${hits.length ? 'FAIL' : 'PASS'}  asset ${asset} -> ${res.status} | other domains: ${hits.join(', ') || 'none'}`);
  if (hits.length) ok = false;
}

const canon = (await (await fetch(BASE + '/', { headers: { 'user-agent': BOT } })).text()).match(
  /<link rel="canonical" href="([^"]*)"/i
);
console.log('bot canonical:', canon ? canon[1] : '(none)');
console.log(ok ? 'DOMAIN HYGIENE: ALL PASS' : 'DOMAIN HYGIENE: FAILURES ABOVE');
process.exitCode = ok ? 0 : 1;
