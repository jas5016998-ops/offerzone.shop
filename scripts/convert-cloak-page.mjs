// One-time generator: converts the compiled kitcchennproduct cloak page
// (cloak-test-out/cloak-page.js, CommonJS) into an ESM module tailored for
// the Meesho Dhamaka / Offer Zonee brand (lib/cloak-page.js).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'cloak-test-out/cloak-page.js'), 'utf8');

let out = src;
out = out.replace(/^"use strict";\r?\n/, '');
out = out.replace(/^Object\.defineProperty\(exports, "__esModule", \{ value: true \}\);\r?\n/m, '');
out = out.replace(/^exports\.[A-Za-z0-9_]+ = exports\.[A-Za-z0-9_]+ = exports\.[A-Za-z0-9_]+ = void 0;\r?\n/m, '');

// Remove single-line alias exports (exports.foo = foo;)
out = out.replace(/^exports\.(\w+) = \1;?\r?\n/gm, '');

// Convert `exports.NAME = <expr>` at line start into `export const NAME = <expr>`
out = out.replace(/^exports\.(\w+) = /gm, 'export const $1 = ');

// Any remaining `exports.X` references become plain `X`
out = out.replace(/exports\.(\w+)/g, '$1');

// require -> import
out = out.replace(
  /^const cloak_catalog_1 = require\("\.\/cloak-catalog"\);\r?\n/m,
  "import { CLOAK_CATEGORIES, CLOAK_PRODUCTS, CLOAK_PRODUCT_IDS, cloakProductsByCategory } from './cloak-catalog.js';\n"
);
out = out.replace(/cloak_catalog_1\.CLOAK_PRODUCTS/g, 'CLOAK_PRODUCTS');
out = out.replace(/cloak_catalog_1\.CLOAK_PRODUCT_IDS/g, 'CLOAK_PRODUCT_IDS');
out = out.replace(/cloak_catalog_1\.CLOAK_CATEGORIES/g, 'CLOAK_CATEGORIES');
out = out.replace(/\(0, cloak_catalog_1\.cloakProductsByCategory\)/g, 'cloakProductsByCategory');
out = out.replace(/cloak_catalog_1\.cloakProductsByCategory/g, 'cloakProductsByCategory');

// Export the function declarations
for (const fn of ['allCloakProducts', 'cloakProductPage', 'cloakCategoryPage', 'cloakPageForPath']) {
  out = out.replace(new RegExp(`^function ${fn}\\(`, 'm'), `export function ${fn}(`);
}

// ── Brand adaptation: Home Deals Hub -> Offer Zonee ────────────────────────
out = out.replace(
  'Home Deals Hub - Online Shopping for Electronics, Home, Travel, Fashion & More',
  'Offer Zonee - Online Shopping for Fashion, Beauty, Home & More'
);
out = out.replace(/Home Deals Hub/g, 'Offer Zonee');
out = out.replace(/homedealshub\.store/g, 'offerzonee.shop');
out = out.replace(/support@homedealshub\.store/g, 'support@offerzonee.shop');
out = out.replace(/%3EHD%3C/g, '%3EOZ%3C');
out = out.replace(/%232874f0/g, '%239F2089');
out = out.replace(/var KEY = 'hd_cart_v1'/, "var KEY = 'oz_cart_v1'");
out = out.replace(/window\.HDCart/g, 'window.OZCart');
out = out.replace(/HDCart\./g, 'OZCart.');
out = out.replace(/var orderId = 'HD'/g, "var orderId = 'OZ'");

// ── Colour theme: Flipkart blue -> Offer Zonee purple ───────────────────────
out = out.replace(/#2874f0/g, '#9F2089');
out = out.replace(/#1e60d5/g, '#7d1a6b');
out = out.replace(/#1a3a8f/g, '#4a0f3d');
out = out.replace(/#0f62fe/g, '#c43ba8');
out = out.replace(/#e8f0fe/g, '#f6e7f2');
out = out.replace(/#e3ecff/g, '#f3d9ee');

// ── Category / copy adaptation for the Meesho Dhamaka catalog ──────────────
out = out.replace(
  'Everyday deals on electronics, home, kitchen & travel',
  'Everyday deals on fashion, beauty, home & more'
);
out = out.replace(
  'Shop appliances, electronics, fashion, furniture, grocery, mobiles, kitchen essentials and travel &mdash; all in one place.',
  'Shop ethnic wear, western fashion, beauty essentials, footwear, accessories and more &mdash; all in one place.'
);
out = out.replace(/\/categories\/travel/g, '/categories/trending');
out = out.replace(/Travel & Luggage/g, 'Trending');

fs.writeFileSync(path.join(ROOT, 'lib/cloak-page.js'), out, 'utf8');
console.log('wrote lib/cloak-page.js (' + out.split('\n').length + ' lines)');
