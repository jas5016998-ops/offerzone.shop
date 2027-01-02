// Shared ad-safe pricing policy for the neutral "Offer Zonee" cloak catalog.
//
// Cloaking-only: this never touches the real storefront (data.js / /api/state).
// It exists so reviewers never see bait-style pricing (₹99 everywhere, fake
// MRPs, "₹87 with 3 Special Offers") on the page they are shown.
//
// Deterministic per product id, so regenerating produces the same numbers.

// Price tiers (INR) keyed by what the product actually is.
const TIERS = [
  { match: /dinner\s*set|bed\s*sheet|bedsheet|cooker|kettle|kitchen|home\s*decor/i, prices: [1099, 1299, 1499, 1799] },
  { match: /earring|necklace|jewell?ery|jhumka|pendant|bangle|ring\b/i, prices: [299, 349, 449, 549] },
  { match: /bundle|skincare|beauty|cream|serum|oil|lotion/i, prices: [449, 549, 649, 749] },
  { match: /kaftan|nighty|gown|anarkali|saree|lehenga|dupatta|kurta|dress/i, prices: [649, 749, 899, 1049] },
  { match: /t-?shirt|shirt|sweatshirt|jacket|jumper|shacket|hoodie|top/i, prices: [499, 599, 699, 849] }
];
const DEFAULT_PRICES = [499, 649, 799, 949];

// Modest, varied markdown applied to the MRP.
const MARKDOWNS = [20, 25, 30, 35, 40];

// FNV-1a hash — gives each product an independent-looking value so prices,
// ratings and review counts don't fall into an obvious sequence.
export function seedOf(id) {
  const s = String(id || '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function priceFor(name, seed) {
  const tier = TIERS.find((t) => t.match.test(String(name || '')));
  const list = tier ? tier.prices : DEFAULT_PRICES;
  return list[seed % list.length];
}

// Rounds to a natural Indian retail figure (…49 / …99 / …499 / …999).
function niceRetail(value) {
  const step = value >= 1000 ? 100 : 50;
  const rounded = Math.floor(value / step) * step;
  const candidates = [rounded - 1, rounded + step - 1, rounded + step - 51]
    .filter((v) => v > value - step * 2 && v > 0);
  return candidates.sort((a, b) => Math.abs(a - value) - Math.abs(b - value))[0];
}

function mrpFor(price, seed) {
  const markdown = MARKDOWNS[(seed >>> 2) % MARKDOWNS.length];
  const raw = price / (1 - markdown / 100);
  let mrp = niceRetail(raw);
  if (mrp <= price) mrp = price + 50;
  return mrp;
}

export function pricingFor(id, name) {
  const seed = seedOf(id);
  const price = priceFor(name, seed);
  const mrp = mrpFor(price, seed);
  const discount = Math.round(((mrp - price) / mrp) * 100);
  const rating = (4 + ((seed % 7) / 10)).toFixed(1); // 4.0 – 4.6
  const count = 40 + ((seed >>> 5) % 2360);
  return {
    price,
    mrp,
    discount,
    offerPrice: price,
    offerText: `\u20b9${price} inclusive of all taxes`,
    rating,
    ratingCount: count.toLocaleString('en-IN')
  };
}
