import { CLOAK_PRODUCTS } from './lib/cloak-catalog.js';

const rows = Object.entries(CLOAK_PRODUCTS).map(([slug, p]) => ({
  id: p.id, name: p.name, price: p.price, mrp: p.mrp, discount: p.discount,
  offerPrice: p.offerPrice, discountOffMrp: p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0
}));
console.table(rows.map(r => ({ id: r.id, price: r.price, mrp: r.mrp, disc: r.discount + '%', name: r.name.slice(0, 46) })));
console.log('max discount:', Math.max(...rows.map(r => r.discount)));
const banned = ['puma', 'reebok', "levi", 'hilfiger', 'ralph lauren', 'dopamean'];
const hits = rows.filter(r => banned.some(b => r.name.toLowerCase().includes(b)));
console.log('brand-name hits:', hits.length, hits.map(h => h.name));
