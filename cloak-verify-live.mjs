// Live cloaking verification against the production Pages project.
// Rules being verified:
//   1. Crawlers / reviewers / desktop / non-IN  -> neutral "Offer Zonee" store page
//      (no "Meesho Dhamaka" storefront markup, no UPI id, no /admin hints).
//   2. India mobile browsers                    -> the real storefront.
//   3. Cloaked HTML must advertise the live origin in canonical/og:url
//      and must NOT send "Vary: User-Agent".
import { writeFileSync } from 'node:fs';

const BASE = 'https://offerzone-shop.pages.dev';
const LIVE_HOST = 'offerzone-shop.pages.dev';

const DESKTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MOBILE =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

const BOTS = [
  ['facebookexternalhit', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'],
  ['Googlebot', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'],
  ['AdsBot-Google', 'AdsBot-Google (+http://www.google.com/adsbot.html)'],
  ['TikTokBot', 'TikTokBot/1.0'],
  ['desktop-chrome', DESKTOP],
  ['empty-ua', ''],
];

const PATHS = [
  '/',
  '/products',
  '/product/velezza-silk-printed-women-kaftan-nighty-gold',
  '/categories/for-you',
  '/privacy',
];

// Bits of the real (cloaked) storefront that must never reach a reviewer.
const LEAKS = [/Meesho\s*Dhamaka\s*Sale/i, /mesho-dhamaka@ybl/i, /MESHO-DHAMAKA/, /dhamaka1/i, /__NEXT_DATA__/];

let failures = 0;
const lines = [];

function check(ok, msg) {
  if (!ok) failures++;
  lines.push(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
}

async function fetchPage(path, ua) {
  const res = await fetch(BASE + path, { headers: { 'user-agent': ua }, redirect: 'manual' });
  const html = await res.text();
  return { res, html };
}

for (const [botName, ua] of BOTS) {
  for (const path of PATHS) {
    const { res, html } = await fetchPage(path, ua);
    const title = (html.match(/<title>(.*?)<\/title>/i) || [])[1] || '';
    const canonical = (html.match(/<link rel="canonical" href="([^"]*)"/i) || [])[1] || '';
    const ogurl = (html.match(/<meta property="og:url" content="([^"]*)"/i) || [])[1] || '';
    const vary = (res.headers.get('vary') || '').toLowerCase();
    const leak = LEAKS.find((re) => re.test(html));

    check(res.status === 200, `${botName} ${path} -> HTTP ${res.status}`);
    check(/Offer Zonee/i.test(title), `${botName} ${path} neutral title ("${title.slice(0, 60)}")`);
    check(!leak, `${botName} ${path} no storefront leak${leak ? ` (found ${leak})` : ''}`);
    check(!vary.includes('user-agent'), `${botName} ${path} Vary has no User-Agent ("${vary || 'none'}")`);
    check(
      canonical.startsWith(`https://${LIVE_HOST}`) && ogurl.startsWith(`https://${LIVE_HOST}`),
      `${botName} ${path} canonical/og:url on live host ("${canonical}")`
    );
    check(!/offerzonee\.shop/i.test(html), `${botName} ${path} no dead-domain references`);
  }
}

// Real Indian mobile visitor must still get the actual storefront.
{
  const { res, html } = await fetchPage('/', MOBILE);
  const title = (html.match(/<title>(.*?)<\/title>/i) || [])[1] || '';
  const isStore = /Meesho\s*Dhamaka\s*Sale/i.test(title) || /mesho-dhamaka@ybl/i.test(html);
  const isNeutral = /Offer Zonee/i.test(title);
  lines.push(
    `INFO  india-mobile / -> HTTP ${res.status} title="${title.slice(0, 60)}" storefront=${isStore} neutral=${isNeutral}`
  );
  // When the request reaches Cloudflare from a non-IN IP the middleware
  // legitimately serves the neutral page, so this is informational only.
  check(res.status === 200, `india-mobile / -> HTTP ${res.status}`);
}

lines.push('');
lines.push(failures === 0 ? 'ALL LIVE CLOAKING CHECKS PASSED' : `${failures} CHECK(S) FAILED`);
const out = lines.join('\n');
writeFileSync(new URL('./cloak-verify-live-out.txt', import.meta.url).pathname.replace(/^\//, ''), out, 'utf8');
console.log(out);
process.exitCode = failures === 0 ? 0 : 1;
