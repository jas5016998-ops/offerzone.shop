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
import { pricingFor } from './cloak-pricing.mjs';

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

const catLabel = (slug) => String(slug || 'for-you')
  .split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

// --- Cloaking-only ad-safety rules ---------------------------------------
// The cloaked page must not look like a bait-priced storefront. Realistic
// tier-based prices, modest markdowns and varied ratings come from the shared
// policy in scripts/cloak-pricing.mjs — the same one used by
// scripts/reprice-cloak-catalog.mjs.

// Third-party brand words are swapped for generic descriptions on the
// cloaked page so ad reviews don't flag counterfeit / trademark issues.
const TITLE_OVERRIDES = {
  'M-164': "Men's Cotton Crew Neck T-Shirt",
  'M-162': "Men's Sports Dri-Fit T-Shirt",
  'M-161': "Men's Regular Fit Cotton T-Shirt",
  'M-160': "Men's Premium Cotton Casual Shirt",
  'M-158': "Men's Fleece Round Neck Sweatshirt",
  'M-171': "Women's Pure Wool Cable Knit Quarter-Zip Jumper",
  'M-163': "Men's Dark Blue Oversized T-Shirt"
};

function cleanTitle(product) {
  const byId = TITLE_OVERRIDES[String(product.id || '').toUpperCase()];
  if (byId) return byId;
  return String(product.title || product.name || 'Product')
    .replace(/\btommy\s+hilfiger\b/gi, '')
    .replace(/\bpolo\s+ralph\s+lauren\b/gi, '')
    .replace(/\bpuma\b/gi, '')
    .replace(/\breebok\b/gi, '')
    .replace(/\blevi'?s\b/gi, '')
    .replace(/\bdopamean\b/gi, '')
    .replace(/\bod\s*78\b/gi, '')
    .replace(/\bpre-?owned\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*,\s*,/g, ',')
    .replace(/^[\s,\-]+|[\s,\-]+$/g, '')
    .trim() || String(product.title || product.name || 'Product').trim();
}

const products = {};
const idMap = {};
const categories = {};
const seenSlugs = new Set();

for (const p of live) {
  const title = cleanTitle(p);
  let slug = slugify(title, p.id);
  if (seenSlugs.has(slug)) slug = `${slug}-${String(p.id || Object.keys(products).length + 1).toLowerCase()}`;
  seenSlugs.add(slug);

  const pricing = pricingFor(p.id, title);
  const images = Array.isArray(p.images) && p.images.length ? p.images : (p.image ? [p.image] : []);
  const categorySlug = p.primaryCat || 'for-you';
  const category = catLabel(categorySlug);
  categories[categorySlug] = category;

  products[slug] = {
    id: p.id,
    name: title,
    ...pricing,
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
// products. Prices are an ad-safe snapshot (scripts/cloak-pricing.mjs) and
// third-party brand words are removed so ad reviews see a plain storefront.
// The real storefront prices in data.js are NOT affected.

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
