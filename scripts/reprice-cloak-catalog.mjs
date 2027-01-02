// Re-prices the neutral "Offer Zonee" cloak catalog (lib/cloak-catalog.js)
// so ad reviewers never see spam signals.
//
// Cloaking-only: the REAL store catalog (data.js / live /api/state) is never
// touched. The cloak page is a separate snapshot, so its prices do not have
// to match the storefront.
//
// What looks like spam to a reviewer (and is therefore removed here):
//   * every product priced at the same bait number (₹99 everywhere)
//   * artificial MRPs computed as price/(1-x) -> ₹165 / ₹198 / ₹248
//   * "₹87 with 3 Special Offers" coupon-stacking line
//   * identical 4.4★ / 340 ratings on all 20 products
//   * flat 40-60% off on everything
//
// What replaces it: natural Indian retail price points, realistic MRP with a
// 20-40% markdown, and per-product varied ratings / review counts.
//
// Usage: node scripts/reprice-cloak-catalog.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'lib/cloak-catalog.js');

const { CLOAK_PRODUCTS, CLOAK_PRODUCT_IDS, CLOAK_CATEGORIES } = await import(
  pathToFileURL(path.join(ROOT, 'lib/cloak-catalog.js')).href
);

import { pricingFor } from './cloak-pricing.mjs';

const products = {};
for (const [slug, p] of Object.entries(CLOAK_PRODUCTS)) {
  products[slug] = { ...p, ...pricingFor(p.id, p.name) };
}

const header = `// Static snapshot of the real store catalog used by the neutral
// "Offer Zonee" cloak pages. Generated from the live catalog (/api/state)
// so cloaked traffic (bots / reviewers / desktop / non-IN) sees the same
// products. Third-party brand words are removed, and prices are a separate,
// realistic ad-safe snapshot (see scripts/reprice-cloak-catalog.mjs) so
// reviewers see a plain, ordinary storefront with no bait pricing.
// The real storefront prices live in data.js and are NOT affected.
`;

const body = [
  header,
  `export const CLOAK_PRODUCTS = ${JSON.stringify(products, null, 2)};\n`,
  `export const CLOAK_PRODUCT_IDS = ${JSON.stringify(CLOAK_PRODUCT_IDS, null, 2)};\n`,
  `export const CLOAK_CATEGORIES = ${JSON.stringify(CLOAK_CATEGORIES, null, 2)};\n`,
  'export function cloakProductsByCategory(categorySlug) {\n' +
  '  return Object.entries(CLOAK_PRODUCTS)\n' +
  '    .filter(([, p]) => p.categorySlug === categorySlug)\n' +
  '    .map(([slug, p]) => ({ slug, ...p }));\n' +
  '}\n'
].join('\n');

fs.writeFileSync(OUT, body, 'utf8');

const rows = Object.entries(products).map(([slug, p]) => ({
  id: p.id,
  price: p.price,
  mrp: p.mrp,
  off: `${p.discount}%`,
  rating: p.rating,
  ratings: p.ratingCount,
  name: p.name.slice(0, 40)
}));
console.table(rows);
console.log(`wrote ${OUT} with ${rows.length} products`);
