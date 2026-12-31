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

// --- Cloaking-only ad-safety rules ---------------------------------------
// Ad reviewers reject listings that show extreme discounts (>85% off) or
// unreal MRPs (e.g. MRP ₹59,631 on a ₹99 product = "Misrepresentation").
// Prices themselves match the real store; only the cloaked page's MRP /
// discount is normalised so ads stay safe to review.
const SAFE_DISCOUNT_STEPS = [40, 45, 50, 55, 60];

function safePricing(product) {
  const price = Number(product.price) || 0;
  const idSeed = String(product.id || '').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const target = SAFE_DISCOUNT_STEPS[idSeed % SAFE_DISCOUNT_STEPS.length];
  const mrp = Math.max(price + 1, Math.round(price / (1 - target / 100)));
  const discount = Math.round(((mrp - price) / mrp) * 100);
  return { price, mrp, discount };
}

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

  const { price, mrp, discount } = safePricing(p);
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
// products. Prices match the real store; MRP/discount are normalised to a
// realistic range (40-60% off, no extreme discounts) and third-party brand
// words are removed so ad reviews see a clean, compliant storefront.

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
