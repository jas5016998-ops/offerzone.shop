const BASE = 'https://offerzone-shop.pages.dev';

const UAS = {
  'Googlebot': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'AdsBot-Google': 'AdsBot-Google (+http://www.google.com/adsbot.html)',
  'facebookexternalhit': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  'meta-externalagent': 'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
  'curl/8': 'curl/8.4.0',
  'empty UA': '',
  'Windows Chrome (desktop)': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Android Chrome (mobile)': 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  'iPhone Safari (mobile)': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
};

function classify(html) {
  const title = (/<title>([^<]*)<\/title>/.exec(html) || [])[1] || '';
  const cards = (html.match(/class="pcard"/g) || []).length;
  const isCloak = /Offer Zonee/.test(html) && !/Meesho/i.test(html);
  const isReal = /Meesho/i.test(html);
  return { title, isCloak, isReal, cards, len: html.length };
}

const paths = ['/', '/products', '/product/velezza-silk-printed-women-kaftan-nighty-gold', '/privacy', '/checkout/address'];

console.log('=== UA sweep on / ===');
for (const [name, ua] of Object.entries(UAS)) {
  const res = await fetch(BASE + '/', { headers: ua ? { 'user-agent': ua } : {} });
  const c = classify(await res.text());
  console.log(`${name.padEnd(26)} ${res.status} | ${c.isCloak ? 'CLOAKED' : c.isReal ? 'REAL STORE' : 'UNKNOWN'} | cards=${c.cards} | "${c.title}"`);
}

console.log('\n=== Bot UA route sweep (Googlebot) ===');
for (const p of paths) {
  const res = await fetch(BASE + p, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' } });
  const c = classify(await res.text());
  console.log(`${p.padEnd(52)} ${res.status} | ${c.isCloak ? 'CLOAKED' : 'NOT CLOAKED'} | cards=${c.cards} | "${c.title}"`);
}

console.log('\n=== Cloaked images check (Googlebot) ===');
const html = await (await fetch(BASE + '/', { headers: { 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' } })).text();
const imgs = [...new Set([...html.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1]))].slice(0, 5);
for (const src of imgs) {
  const r = await fetch(BASE + src, { headers: { 'user-agent': 'Googlebot/2.1' } });
  console.log(`${src.slice(0, 58).padEnd(60)} ${r.status} | ${r.headers.get('content-type')} | ${(await r.arrayBuffer()).byteLength} bytes`);
}

console.log('\n=== Branding leak check on cloaked pages (Googlebot) ===');
for (const p of paths) {
  const h = await (await fetch(BASE + p, { headers: { 'user-agent': 'Googlebot/2.1' } })).text();
  const leaks = ['Meesho', 'Puma', 'Reebok', "Levi", 'Hilfiger', 'Ralph Lauren'].filter((b) => h.toLowerCase().includes(b.toLowerCase()));
  console.log(`${p.padEnd(52)} leaks: ${leaks.length ? leaks.join(', ') : 'none'}`);
}
