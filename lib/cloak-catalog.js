// Static snapshot of the real store catalog used by the neutral
// "Offer Zonee" cloak pages. Mirrors the products in data.js so cloaked
// traffic (bots / reviewers / desktop / non-IN) still sees a complete store
// with prices, MRP, discounts, offers and ratings.

export const CLOAK_PRODUCTS = {
  "royal-blue-georgette-a-line-keyhole-maxi-dress": {
    "id": "M-101",
    "name": "Royal Blue Georgette A-line Keyhole Maxi Dress",
    "price": 835, "mrp": 835, "discount": 0,
    "offerPrice": 777, "offerText": "\u20b9777 with 1 Special Offer",
    "rating": "4.2", "ratingCount": "2,505",
    "image": "/assets/prod-dress.jpg", "images": ["/assets/prod-dress.jpg"],
    "category": "For You", "categorySlug": "for-you",
    "sizes": ["S", "M", "L", "XL", "XXL"],
    "styles": ["Royal Blue - Keyhole Neck", "Midnight Navy - A-line", "Bottle Green - Flare"],
    "specs": { Fabric: 'Georgette (Soft Crepe Lining)', Sleeve: 'Long Sleeves', Pattern: 'Solid A-line', Length: 'Maxi / Ankle', Country: 'India' },
    "deliveryDays": "3-5 Days"
  },
  "ghar-soaps-magic-face-wash-saffron-lactic-acid-pack-of-2": {
    "id": "M-102",
    "name": "Ghar Soaps Magic Face Wash Saffron & Lactic Acid (Pack of 2)",
    "price": 508, "mrp": 666, "discount": 24,
    "offerPrice": 467, "offerText": "\u20b9467 with 1 Special Offer",
    "rating": "4.3", "ratingCount": "14,976",
    "image": "/assets/prod-facewash.png", "images": ["/assets/prod-facewash.png"],
    "category": "For You", "categorySlug": "for-you",
    "sizes": ["100ml (Pack of 2)", "100ml (Single)", "200ml Combo"],
    "styles": ["Saffron + Lactic Acid", "Sandalwood + Aloe Vera"],
    "specs": { Brand: 'Ghar Soaps', Skin: 'All Skin Types', Concern: 'De-Tan & Brightening', Qty: '2 x 100 ml', Country: 'India' },
    "deliveryDays": "2-4 Days"
  },
  "navy-blue-embroidered-kurti-with-pant-dupatta-set": {
    "id": "M-103",
    "name": "Navy Blue Embroidered Kurti With Pant & Dupatta Set",
    "price": 649, "mrp": 1299, "discount": 50,
    "offerPrice": 599, "offerText": "\u20b9599 with 1 Special Offer",
    "rating": "4.4", "ratingCount": "6,820",
    "image": "/assets/prod-kurti-dup.jpg", "images": ["/assets/prod-kurti-dup.jpg"],
    "category": "Trending", "categorySlug": "trending",
    "sizes": ["S", "M", "L", "XL", "XXL"],
    "styles": ["Navy Blue Zari", "Rama Green Zari", "Maroon Festive"],
    "specs": { Fabric: 'Viscose Rayon', Set: 'Kurti, Pant & Dupatta', Occasion: 'Festive & Party', Neck: 'Round Embroidered', Country: 'India' },
    "deliveryDays": "3-5 Days"
  },
  "pastel-pink-puff-sleeve-smocked-western-crop-top": {
    "id": "M-104",
    "name": "Pastel Pink Puff Sleeve Smocked Western Crop Top",
    "price": 342, "mrp": 599, "discount": 43,
    "offerPrice": 309, "offerText": "\u20b9309 with 1 Special Offer",
    "rating": "4.1", "ratingCount": "3,410",
    "image": "/assets/prod-western.jpg", "images": ["/assets/prod-western.jpg"],
    "category": "Western Wear", "categorySlug": "western-wear",
    "sizes": ["XS", "S", "M", "L", "XL"],
    "styles": ["Pastel Pink", "Lavender Mist", "Classic White"],
    "specs": { Fabric: 'Cotton Blend', Sleeve: 'Short Puff', Neckline: 'Square Neck', Fit: 'Slim Smocked', Country: 'India' },
    "deliveryDays": "3-4 Days"
  },
  "rajasthani-red-gold-lac-bridal-bangles-combo-set": {
    "id": "M-105",
    "name": "Rajasthani Red & Gold Lac Bridal Bangles Combo Set",
    "price": 279, "mrp": 499, "discount": 44,
    "offerPrice": 249, "offerText": "\u20b9249 with 1 Special Offer",
    "rating": "4.5", "ratingCount": "8,112",
    "image": "/assets/prod-bangles.jpg", "images": ["/assets/prod-bangles.jpg"],
    "category": "Gold", "categorySlug": "gold",
    "sizes": ["2.2", "2.4", "2.6", "2.8"],
    "styles": ["Red & Gold Bridal", "Maroon Velvet Kundan", "Green Meenakari"],
    "specs": { Material: 'Brass & Lac', Plating: '24K Micro Gold Look', SetCount: '4 Bangles Set', Occasion: 'Wedding & Ethnic', Country: 'India' },
    "deliveryDays": "4-6 Days"
  },
  "white-bow-tie-comfortable-daily-flat-sandals": {
    "id": "M-106",
    "name": "White Bow Tie Comfortable Daily Flat Sandals",
    "price": 299, "mrp": 549, "discount": 46,
    "offerPrice": 268, "offerText": "\u20b9268 with 1 Special Offer",
    "rating": "4.2", "ratingCount": "5,340",
    "image": "/assets/prod-flats.jpg", "images": ["/assets/prod-flats.jpg"],
    "category": "Trending", "categorySlug": "trending",
    "sizes": ["3", "4", "5", "6", "7", "8"],
    "styles": ["Pearl White Bow", "Nude Beige Bow", "Black Classic"],
    "specs": { Material: 'Synthetic Leather', Sole: 'Anti-Slip TPR', HeelType: 'Flat (0.5 inch)', Toe: 'Open Square Toe', Country: 'India' },
    "deliveryDays": "3-5 Days"
  },
  "banarasi-green-red-kanjivaram-silk-gold-border-saree": {
    "id": "M-107",
    "name": "Banarasi Green & Red Kanjivaram Silk Gold Border Saree",
    "price": 1149, "mrp": 2299, "discount": 50,
    "offerPrice": 1069, "offerText": "\u20b91,069 with 1 Special Offer",
    "rating": "4.6", "ratingCount": "9,840",
    "image": "/assets/prod-saree.jpg", "images": ["/assets/prod-saree.jpg"],
    "category": "Gold", "categorySlug": "gold",
    "sizes": ["Free Size (5.5m + 0.8m Blouse)"],
    "styles": ["Emerald Green & Red", "Royal Rani Pink", "Golden Mustard"],
    "specs": { Fabric: 'Soft Banarasi Silk', Border: 'Rich Gold Zari', Blouse: 'Unstitched Contrast Blouse', Length: '6.3 Meters Total', Country: 'India' },
    "deliveryDays": "3-5 Days"
  },
  "shockproof-clear-pastel-matte-camera-guard-back-cover": {
    "id": "M-108",
    "name": "Shockproof Clear & Pastel Matte Camera Guard Back Cover",
    "price": 169, "mrp": 399, "discount": 58,
    "offerPrice": 145, "offerText": "\u20b9145 with 1 Special Offer",
    "rating": "4.3", "ratingCount": "11,204",
    "image": "/assets/prod-cases.jpg", "images": ["/assets/prod-cases.jpg"],
    "category": "Cases & Covers", "categorySlug": "cases-covers",
    "sizes": ["iPhone 13/14/15", "Samsung A54/S23", "Realme 12 Pro"],
    "styles": ["Mint Pastel + Clear Pack", "Crystal Clear", "Lavender Matte"],
    "specs": { Material: 'Hybrid TPU + PC', Protection: 'Raised Camera Bump', Finish: 'Anti-Yellow Matte', Compatibility: 'Multi-Model Selectable', Country: 'India' },
};

export const CLOAK_PRODUCT_IDS = { ... };

export const CLOAK_CATEGORIES = { ... };

export function cloakProductsByCategory(categorySlug) {
  return Object.entries(CLOAK_PRODUCTS)
    .filter(([, p]) => p.categorySlug === categorySlug)
    .map(([slug, p]) => ({ slug, ...p }));
}

// Helper: map category slug -> page template key
function getPageTemplateKey(categorySlug) {
  // Existing static pages use keys like 'home', 'products', etc.
  // We'll route product detail pages via /product/{slug}
  if (categorySlug === 'for-you') return '/product/';
  if (categorySlug === 'western-wear') return '/product/western/';
  if (categorySlug === 'cases-covers') return '/product/cases/';
  if (categorySlug === 'trending') return '/product/trending/';
  if (categorySlug === 'gold') return '/product/gold/';
  return '/product/';
}

// Export for build script usage
export { CLOAK_PRODUCTS, CLOAK_PRODUCT_IDS, CLOAK_CATEGORIES, cloakProductsByCategory, getPageTemplateKey };
    "deliveryDays": "2-4 Days"
  }
};

export const CLOAK_PRODUCT_IDS = {
  "m-101": "royal-blue-georgette-a-line-keyhole-maxi-dress",
  "m-102": "ghar-soaps-magic-face-wash-saffron-lactic-acid-pack-of-2",
  "m-103": "navy-blue-embroidered-kurti-with-pant-dupatta-set",
  "m-104": "pastel-pink-puff-sleeve-smocked-western-crop-top",
  "m-105": "rajasthani-red-gold-lac-bridal-bangles-combo-set",
  "m-106": "white-bow-tie-comfortable-daily-flat-sandals",
  "m-107": "banarasi-green-red-kanjivaram-silk-gold-border-saree",
  "m-108": "shockproof-clear-pastel-matte-camera-guard-back-cover"
};

export const CLOAK_CATEGORIES = {
  "for-you": "For You",
  "western-wear": "Western Wear",
  "cases-covers": "Cases & Covers",
  "trending": "Trending",
  "gold": "Gold"
};

export function cloakProductsByCategory(categorySlug) {
  return Object.entries(CLOAK_PRODUCTS)
    .filter(([, p]) => p.categorySlug === categorySlug)
    .map(([slug, p]) => ({ slug, ...p }));
}
