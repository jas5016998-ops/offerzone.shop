// Generates sitemap.xml for the neutral Offer Zonee storefront from the
// cloaked catalog, so the landing pages referenced by ads resolve to a real,
// indexable store (a robots.txt sitemap pointing at a dead domain is a
// common "deceptive link" trigger in ad reviews).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOAK_PRODUCTS, CLOAK_CATEGORIES } from '../lib/cloak-catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'https://offerzone-shop.pages.dev';
const today = new Date().toISOString().slice(0, 10);

const urls = [
  { loc: '/', priority: '1.0' },
  { loc: '/products', priority: '0.9' },
  { loc: '/about', priority: '0.4' },
  { loc: '/contact', priority: '0.4' },
  { loc: '/privacy', priority: '0.3' },
  { loc: '/terms', priority: '0.3' },
  { loc: '/shipping', priority: '0.3' },
  { loc: '/return-refund', priority: '0.3' },
];

for (const slug of Object.keys(CLOAK_CATEGORIES)) {
  urls.push({ loc: `/categories/${slug}`, priority: '0.7' });
}
for (const slug of Object.keys(CLOAK_PRODUCTS)) {
  urls.push({ loc: `/product/${slug}`, priority: '0.8' });
}

const body = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls.map(
    (u) =>
      `  <url><loc>${ORIGIN}${u.loc}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>${u.priority}</priority></url>`
  ),
  '</urlset>',
  '',
].join('\n');

fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), body, 'utf8');
console.log(`wrote sitemap.xml with ${urls.length} urls`);
