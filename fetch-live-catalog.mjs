const res = await fetch('https://offerzone-shop.pages.dev/api/state?scope=catalog', {
  headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/120.0.0.0 Mobile' }
});
console.log('status', res.status);
const json = await res.json();
const products = json?.catalog?.products || json?.products || [];
console.log('count', products.length);
const out = products.map(p => ({
  id: p.id, title: p.title, slug: p.slug, price: p.price, mrp: p.mrp,
  discountPct: p.discountPct, offerPrice: p.offerPrice, offerText: p.offerText,
  rating: p.rating, ratingCount: p.ratingCount,
  image: p.image, images: p.images, primaryCat: p.primaryCat, subCat: p.subCat,
  sizes: p.sizes, styles: p.styles, specs: p.specs, deliveryDays: p.deliveryDays
}));
console.log(JSON.stringify(out, null, 1));
await import('node:fs').then(fs => fs.writeFileSync('live-catalog.json', JSON.stringify(out, null, 1)));
