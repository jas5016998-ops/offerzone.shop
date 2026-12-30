const BASE = process.argv[2] || 'https://e2cec692.offerzone-shop.pages.dev';
const BOT_UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const USER_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';

async function main() {
  // 1) HTML for bot vs user
  for (const [name, ua] of [['Bot', BOT_UA], ['User', USER_UA]]) {
    const res = await fetch(BASE + '/', { headers: { 'user-agent': ua } });
    const text = await res.text();
    console.log(`--- ${name} HTML status=${res.status} len=${text.length}`);
    console.log('   has Offer Zonee:', text.includes('Offer Zonee'));
    console.log('   has storefront (Meesho Dhamaka):', text.includes('Meesho Dhamaka'));
    console.log('   has cloaked page title:', text.includes('Offer Zonee - Online Shopping for Fashion'));
  }

  // 2) favicon for bot vs user
  const botIcon = await fetch(BASE + '/favicon.ico', { headers: { 'user-agent': BOT_UA } });
  const botIconText = await botIcon.text();
  console.log('\n--- Bot favicon status=' + botIcon.status + ' ct=' + botIcon.headers.get('content-type') + ' len=' + botIconText.length);
  console.log('   is OZ SVG:', botIconText.includes('>OZ</text>') || botIconText.includes('viewBox="0 0 64 64"'));

  const userIcon = await fetch(BASE + '/favicon.ico', { headers: { 'user-agent': USER_UA } });
  const userBuf = await userIcon.arrayBuffer();
  console.log('--- User favicon status=' + userIcon.status + ' ct=' + userIcon.headers.get('content-type') + ' len=' + userBuf.byteLength);

  // 3) empty UA (short)
  const shortRes = await fetch(BASE + '/', { headers: { 'user-agent': '' } });
  const shortText = await shortRes.text();
  console.log('\n--- Empty UA status=' + shortRes.status + ' len=' + shortText.length + ' cloaked=' + shortText.includes('Offer Zonee - Online Shopping for Fashion'));
}

main().catch((e) => { console.error(e); process.exit(1); });
