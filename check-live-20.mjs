const BASE = 'https://offerzone-shop.pages.dev';
const BOT = 'Googlebot/2.1 (+http://www.google.com/bot.html)';

const res = await fetch(BASE + '/products', { headers: { 'user-agent': BOT } });
const html = await res.text();
const cards = [...html.matchAll(/<a class="pcard" href="\/product\/([^"]+)">[\s\S]*?<div class="pname">([^<]+)<\/div>/g)]
  .map(m => ({ slug: m[1], name: m[2] }));
console.log('status', res.status, '| cards', cards.length);
cards.forEach((c, i) => console.log(`${i + 1}. ${c.slug}`));

const imgUrls = [...new Set([...html.matchAll(/<img src="([^"]+)"/g)].map(m => m[1]))];
console.log('images in html:', imgUrls.length);

let ok = 0;
for (const u of imgUrls.slice(0, 6)) {
  const abs = u.startsWith('http') ? u : BASE + u;
  const r = await fetch(abs, { headers: { 'user-agent': BOT } });
  const buf = await r.arrayBuffer();
  const good = r.status === 200 && /image\//i.test(r.headers.get('content-type') || '') && buf.byteLength > 500;
  if (good) ok++;
  console.log(good ? 'OK' : 'BROKEN', r.status, r.headers.get('content-type'), buf.byteLength + 'B', u.slice(0, 70));
}
console.log('image check:', ok, '/', Math.min(6, imgUrls.length));
