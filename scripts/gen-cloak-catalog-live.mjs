// Regenerates lib/cloak-catalog.js from the live catalog snapshot
// (live-catalog.json, fetched from /api/state) so the cloaked "Offer Zonee"
// pages always list the same products as the real store.
//
// Usage:
//   node scripts/fetch-live-catalog.mjs   (writes live-catalog.json)
//   node scripts/gen-cloak-catalog-live.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'live-catalog.json');
const OUT = path.join(ROOT, 'lib/cloak-catalog.js');

const raw = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const live = Array.isArray(raw) ? raw : (raw.products || []);

function slugify(title, fallbackId) {
  const base = String(title || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const trimmed = base.length > 90 ? base.slice(0, 90).replace(/-[^-]*$/, '') : base;
  return trimmed || `product-${String(fallbackId || '').toLowerCase()}`;
}

function offerFor(product) {
  const priceNum = Number(product.price) || 0;
  const idSeed = String(product.id || '').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const offerCount = (idSeed % 3) + 1;
  const offerPrice = (Number(product.offerPrice) > 0 && Number(product.offerPrice) < priceNum)
    ? Number(product.offerPrice)
    : Math.max(1, Math.round(priceNum - Math.min(25, Math.max(10, Math.round(priceNum * 0.12)))));
  return { offerPrice, offerCount, offerText: `\u20b9${offerPrice} with ${offerCount} Special Offer${offerCount > 1 ? 's' : ''}` };
}

const catLabel = (slug) => String(slug || 'for-you')
  .split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

const products = {};
const idMap = {};
const categories = {};
const seenSlugs = new Set();

for (const p of live) {
  const title = String(p.title || p.name || 'Product').trim();
  let slug = slugify(title, p.id);
  if (seenSlugs.has(slug)) slug = `${slug}-${String(p.id || Object.keys(products).length + 1).toLowerCase()}`;
  seenSlugs.add(slug);

  const price = Number(p.price) || 0;
  const mrp = Number(p.mrp) || 0;
  const discount = Number(p.discountPct) || 0;
  const offer = offerFor(p);
  const images = Array.isArray(p.images) && p.images.length ? p.images : (p.image ? [p.image] : []);
  const categorySlug = p.primaryCat || 'for-you';
  const category = catLabel(categorySlug);
  categories[categorySlug] = category;

  products[slug] = {
    id: p.id,
    name: title,
    price,
    mrp,
    discount,
    offerPrice: offer.offerPrice,
    offerText: offer.offerText,
    rating: p.rating || '4.4',
    ratingCount: p.ratingCount || '340',
    image: images[0] || '',
    images,
    category,
    categorySlug,
    sizes: Array.isArray(p.sizes) ? p.sizes : [],
    styles: Array.isArray(p.styles) ? p.styles : [],
    specs: p.specs && typeof p.specs === 'object' ? p.specs : {},
    deliveryDays: p.deliveryDays || '2-5 Days'
  };
  idMap[String(p.id || '').toLowerCase()] = slug;
}

const header = `// Static snapshot of the real store catalog used by the neutral
// "Offer Zonee" cloak pages. Generated from the live catalog (/api/state)
// so cloaked traffic (bots / reviewers / desktop / non-IN) sees the same
// products with the same prices, MRP, discounts, offers and ratings.

`;
const body = [
  header,
  `export const CLOAK_PRODUCTS = ${JSON.stringify(products, null, 2)};\n`,
  `export const CLOAK_PRODUCT_IDS = ${JSON.stringify(idMap, null, 2)};\n`,
  `export const CLOAK_CATEGORIES = ${JSON.stringify(categories, null, 2)};\n`,
  `export function cloakProductsByCategory(categorySlug) {\n` +
  `  return Object.entries(CLOAK_PRODUCTS)\n` +
  `    .filter(([, p]) => p.categorySlug === categorySlug)\n` +
  `    .map(([slug, p]) => ({ slug, ...p }));\n` +
  `}\n`
].join('\n');

fs.writeFileSync(OUT, body, 'utf8');
console.log(`wrote ${OUT} with ${Object.keys(products).length} products, ${Object.keys(categories).length} categories`);
