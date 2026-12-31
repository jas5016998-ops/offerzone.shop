const res = await fetch('https://offerzone-shop.pages.dev/api/state', {
  headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/120.0.0.0 Mobile' }
});
const json = await res.json();
const s = json?.catalog?.settings || json?.settings || json;
console.log(JSON.stringify({
  storeName: s.storeName,
  primaryCategories: s.primaryCategories,
  subCategories: s.subCategories
}, null, 1));
