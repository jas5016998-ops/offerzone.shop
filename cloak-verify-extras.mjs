const BASE = 'https://offerzone-shop.pages.dev';
const BOT = 'facebookexternalhit/1.1';
const MOBILE =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

const robots = await (await fetch(BASE + '/robots.txt')).text();
console.log('robots:', (robots.match(/Sitemap: .*/) || [])[0]);

const sm = await fetch(BASE + '/sitemap.xml', { headers: { 'user-agent': BOT } });
const smText = await sm.text();
console.log('sitemap:', sm.status, sm.headers.get('content-type'), '| urls:', (smText.match(/<loc>/g) || []).length);

const home = await fetch(BASE + '/', { headers: { 'user-agent': BOT } });
console.log('bot headers  -> vary:', home.headers.get('vary'), '| cache:', home.headers.get('cache-control'));
const homeHtml = await home.text();
console.log('bot home -> canonical:', (/<link rel="canonical" href="([^"]*)"/.exec(homeHtml) || [])[1]);
console.log('bot home -> hindi hero present:', homeHtml.includes('फैशन'));

const mob = await fetch(BASE + '/', { headers: { 'user-agent': MOBILE } });
const mobHtml = await mob.text();
const mobTitle = (/<title>(.*?)<\/title>/i.exec(mobHtml) || [])[1] || '';
console.log('mobile (IN) -> title:', mobTitle, '| real storefront:', /Meesho Dhamaka Sale/i.test(mobTitle));

// Media asset must stay public for both bot and user.
const media = await fetch(BASE + '/api/media?p=media%2FOS9yEcQy4KL-1jpg-1797152534186.jpg', {
  headers: { 'user-agent': BOT }
});
console.log('bot media ->', media.status, media.headers.get('content-type'));
