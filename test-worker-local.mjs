import worker from './dist/_worker.js';

async function check(path, ua) {
  const res = await worker.fetch(
    new Request('https://offerzone-shop.pages.dev' + path, { headers: { 'user-agent': ua } }),
    {},
    {}
  );
  const text = await res.text();
  console.log(path, '| status', res.status, '| len', text.length, '| RoyalBlue:', text.includes('Royal Blue'), '| pcards:', (text.match(/pcard/g) || []).length);
}

await check('/', 'Googlebot/2.1 (+http://www.google.com/bot.html)');
await check('/privacy', 'Googlebot/2.1 (+http://www.google.com/bot.html)');
await check('/products', 'Googlebot/2.1 (+http://www.google.com/bot.html)');
await check('/product/rajasthani-red-gold-lac-bridal-bangles-combo-set', 'Googlebot/2.1 (+http://www.google.com/bot.html)');

// Asset requests (product images) must pass through to the ASSETS handler
async function checkAsset(path) {
  const res = await worker.fetch(
    new Request('https://offerzone-shop.pages.dev' + path, { headers: { 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' } }),
    {
      ASSETS: {
        fetch: async (req) => new Response('ASSET:' + new URL(req.url).pathname, {
          status: 200,
          headers: { 'Content-Type': 'image/jpeg' }
        })
      }
    },
    {}
  );
  const text = await res.text();
  console.log(path, '| status', res.status, '| ct', res.headers.get('content-type'), '| body', text.slice(0, 60));
}

await checkAsset('/assets/prod-dress.jpg');
await checkAsset('/assets/prod-saree.jpg');
