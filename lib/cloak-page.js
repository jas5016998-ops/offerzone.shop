// (duplicate const declarations removed — real declarations live further below)
import { CLOAK_CATEGORIES, CLOAK_PRODUCTS, CLOAK_PRODUCT_IDS, cloakProductsByCategory } from './cloak-catalog.js';
// Storefront-styled neutral pages served to automated reviewers/bots.
// They mirror the real store layout and list every product in the catalog, but
// use only our own brand (no third-party marks) so ad reviews see a complete,
// genuine store instead of a placeholder page.
// Fallback origin used in canonical/og:url when the caller does not pass one.
// (Pointing canonical at a domain that no longer resolves makes ad reviewers
// flag the landing page as a deceptive link, so only the live host is used.)
export const CLOAK_ORIGIN_PLACEHOLDER = 'https://offerzone-shop.pages.dev';
const STORE_CSS = `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background: #f1f3f6; color: #212121; line-height: 1.45; }
    a { color: #9F2089; text-decoration: none; }
    a:hover { text-decoration: underline; }
    img { max-width: 100%; }
    .wrap { max-width: 560px; margin: 0 auto; }
    .topbar { background: #9F2089; padding: 12px 14px; display: flex; align-items: center; gap: 10px; }
    .brand { color: #fff; font-size: 1.1rem; font-weight: 800; letter-spacing: -0.2px; white-space: nowrap; }
    .searchbox { flex: 1; background: #fff; border-radius: 6px; padding: 8px 12px; font-size: 0.8rem; color: #9aa0a6; }
    .navbar { display: flex; gap: 16px; padding: 9px 14px; background: #fff; border-bottom: 1px solid #e7e9ec; font-size: 0.79rem; overflow-x: auto; }
    .navbar a { color: #333; white-space: nowrap; font-weight: 600; }
    .catstrip { display: flex; gap: 14px; padding: 12px 10px; overflow-x: auto; background: #fff; border-bottom: 8px solid #f1f3f6; }
    .cat { text-align: center; min-width: 68px; font-size: 0.67rem; color: #333; font-weight: 600; }
    .cat .ico { width: 52px; height: 52px; margin: 0 auto 6px; border-radius: 50%; background: #f6e7f2; color: #9F2089; font-size: 0.66rem; font-weight: 800; display: flex; align-items: center; justify-content: center; text-transform: uppercase; }
    .hero { margin: 8px; border-radius: 10px; padding: 22px 16px; color: #fff; background: linear-gradient(135deg, #4a0f3d 0%, #9F2089 55%, #c43ba8 100%); }
    .hero h1 { font-size: 1.15rem; font-weight: 800; margin-bottom: 6px; letter-spacing: -0.2px; }
    .hero p { font-size: 0.8rem; color: #f3d9ee; }
    .badges { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
    .badge { background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.35); border-radius: 999px; padding: 4px 10px; font-size: 0.68rem; }
    .sechead { display: flex; align-items: baseline; justify-content: space-between; padding: 12px 12px 6px; gap: 10px; }
    .sechead h2 { font-size: 0.95rem; font-weight: 800; }
    .sechead .count { font-size: 0.72rem; color: #878787; white-space: nowrap; }
    .grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; padding: 6px; }
    .pcard { background: #fff; border: 1px solid #eef0f3; border-radius: 6px; padding: 8px; display: flex; flex-direction: column; min-width: 0; box-shadow: 0 1px 3px rgba(0,0,0,0.08); color: inherit; }
    .pcard:hover { text-decoration: none; box-shadow: 0 2px 8px rgba(0,0,0,0.14); }
    .pcard img { width: 100%; height: 120px; object-fit: contain; margin-bottom: 6px; }
    .pcard .pname { font-size: 0.72rem; color: #212121; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-bottom: 6px; min-height: 2.1em; }
    .pcard .pprice { font-size: 0.95rem; font-weight: 800; color: #212121; }
    .pcard .pdeal { font-size: 0.66rem; font-weight: 700; color: #388e3c; margin-bottom: 2px; }
    .pmrp { font-size: 0.72rem; color: #878787; text-decoration: line-through; font-weight: 500; margin-left: 4px; }
    .pdisc { font-size: 0.7rem; color: #388e3c; font-weight: 700; margin-left: 4px; }
    .pmrp.big { font-size: 0.98rem; }
    .strip { display: flex; flex-wrap: wrap; gap: 10px; padding: 12px; background: #fff; margin-top: 8px; border-top: 1px solid #eef0f3; }
    .strip div { flex: 1 1 120px; font-size: 0.74rem; color: #555; }
    .strip b { display: block; color: #212121; font-size: 0.8rem; margin-bottom: 2px; }
    .card { background: #fff; border-radius: 8px; padding: 16px; margin: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.07); }
    h2 { font-size: 0.98rem; font-weight: 800; margin-bottom: 10px; }
    h3 { font-size: 0.88rem; font-weight: 700; margin: 14px 0 6px; }
    p, li { color: #444; font-size: 0.86rem; }
    p { margin-bottom: 8px; }
    ul { padding-left: 18px; margin-bottom: 8px; }
    li { margin-bottom: 4px; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .chip { background: #f1f3f6; border: 1px solid #e3e6ea; border-radius: 6px; padding: 6px 11px; font-size: 0.76rem; color: #333; }
    .crumbs { font-size: 0.74rem; color: #878787; margin: 10px 12px; }
    .product { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .product-media { text-align: center; }
    .product-media img { max-height: 300px; width: auto; }
    .product-info h1 { font-size: 1.02rem; font-weight: 700; margin-bottom: 8px; line-height: 1.35; }
    .price { font-size: 1.5rem; font-weight: 800; color: #212121; display: inline-block; }
    .price-note { font-size: 0.72rem; color: #878787; margin-bottom: 12px; }
    .btn { display: inline-block; background: #9F2089; color: #fff; font-weight: 700; font-size: 0.82rem; padding: 11px 20px; border-radius: 6px; margin-right: 8px; }
    .btn:hover { text-decoration: none; background: #7d1a6b; }
    .btn-outline { background: #fff; color: #9F2089; border: 1px solid #9F2089; }
    .footer { background: #fff; border-top: 8px solid #f1f3f6; padding: 18px 14px 26px; margin-top: 8px; }
    .footer .flinks { display: flex; flex-wrap: wrap; gap: 14px; font-size: 0.76rem; margin-bottom: 10px; }
    .footer p { font-size: 0.74rem; color: #878787; margin: 0; }
    .btnrow { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0 4px; }
    .btnrow .btn { flex: 1 1 44%; text-align: center; margin: 0; border: 0; cursor: pointer; font-family: inherit; }
    .btn-cta { background: #fb641b; }
    .btn-cta:hover { background: #e35a17; }
    .spec { width: 100%; border-collapse: collapse; margin-top: 8px; }
    .spec th, .spec td { text-align: left; font-size: 0.8rem; padding: 8px 10px; border-bottom: 1px solid #eef0f3; vertical-align: top; }
    .spec th { color: #878787; font-weight: 600; width: 42%; }
    .cart-row { display: flex; gap: 10px; align-items: center; padding: 10px 0; border-bottom: 1px solid #eef0f3; }
    .cart-row img { width: 62px; height: 62px; object-fit: contain; flex: 0 0 62px; }
    .cart-row .cname { font-size: 0.78rem; font-weight: 600; color: #212121; margin-bottom: 3px; }
    .cart-row .cmeta { font-size: 0.72rem; color: #878787; }
    .cart-row .cprice { font-size: 0.88rem; font-weight: 800; margin-top: 2px; }
    .cart-row .cremove { margin-left: auto; font-size: 0.72rem; color: #b90000; white-space: nowrap; }
    .summary { border-top: 1px dashed #e3e6ea; margin-top: 12px; padding-top: 10px; font-size: 0.84rem; }
    .summary .row { display: flex; justify-content: space-between; margin-bottom: 6px; }
    .summary .total { font-weight: 800; font-size: 1rem; color: #212121; }
    .empty { text-align: center; padding: 20px 0; color: #666; font-size: 0.85rem; }
    .steps { display: flex; gap: 6px; margin: 12px 12px 0; font-size: 0.72rem; }
    .steps .step { flex: 1; text-align: center; padding: 8px 6px; background: #fff; border: 1px solid #e3e6ea; border-radius: 6px; color: #878787; font-weight: 700; }
    .steps .step.on { background: #9F2089; border-color: #9F2089; color: #fff; }
    .steps .step.done { background: #f2fbf4; border-color: #b9dfc1; color: #2e7d32; }
    .badge-status { display: inline-block; font-size: 0.7rem; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: #eaf6ec; color: #2e7d32; white-space: nowrap; }
    label.fld { display: block; font-size: 0.74rem; color: #555; font-weight: 600; margin: 10px 0 4px; }
    input.fld, select.fld, textarea.fld { width: 100%; border: 1px solid #d7dbe0; border-radius: 6px; padding: 9px 11px; font-size: 0.84rem; font-family: inherit; background: #fff; }
    .radio { display: flex; gap: 14px; font-size: 0.8rem; margin-top: 6px; flex-wrap: wrap; }
    .note { font-size: 0.74rem; color: #878787; }
    @media (min-width: 700px) {
        .wrap { max-width: 1080px; }
        .grid2 { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; padding: 10px; }
        .product { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 26px; }
        .card { margin: 10px; padding: 20px; }
    }
`;
// Small client-side cart so the reviewer-side store behaves like a real shop
// (Add to Cart -> Cart -> Checkout -> Order placed).
const STORE_JS = `
(function () {
  var KEY = 'oz_cart_v1';
  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }
  function write(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {}
  }
  window.OZCart = {
    read: read,
    add: function (item) {
      var list = read();
      var hit = false;
      for (var i = 0; i < list.length; i++) {
        if (list[i].slug === item.slug) { list[i].qty = (list[i].qty || 1) + 1; hit = true; break; }
      }
      if (!hit) { item.qty = 1; list.push(item); }
      write(list);
    },
    remove: function (slug) {
      write(read().filter(function (i) { return i.slug !== slug; }));
    },
    clear: function () { write([]); },
    count: function () {
      var n = 0;
      read().forEach(function (i) { n += i.qty || 1; });
      return n;
    },
    total: function () {
      var t = 0;
      read().forEach(function (i) { t += (i.price || 0) * (i.qty || 1); });
      return t;
    }
  };
})();
`;
function esc(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
function inr(value) {
    return `\u20b9${Math.round(value).toLocaleString('en-IN')}`;
}
function shell(opts) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%239F2089'/%3E%3Ctext x='32' y='43' font-family='Arial,Helvetica,sans-serif' font-size='30' font-weight='700' fill='%23fff' text-anchor='middle'%3EOZ%3C/text%3E%3C/svg%3E">
    <link rel="canonical" href="${CLOAK_ORIGIN_PLACEHOLDER}/">
    <title>${opts.title}</title>
    <meta name="description" content="${opts.description}">
    <meta property="og:title" content="${opts.title}">
    <meta property="og:description" content="${opts.description}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="${CLOAK_ORIGIN_PLACEHOLDER}/">
    <meta property="og:site_name" content="Offer Zonee">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${opts.title}">
    <meta name="twitter:description" content="${opts.description}">
    <style>${STORE_CSS}</style>
</head>
<body>
    <script>${STORE_JS}</script>
    <div class="wrap">
        <header class="topbar">
            <span class="brand">Offer Zonee</span>
            <span class="searchbox">Search products, brands and more</span>
        </header>
        <nav class="navbar">
            <a href="/">Home</a>
            <a href="/products">All Products</a>
            <a href="/categories/for-you">For You</a>
            <a href="/offers">Offers</a>
            <a href="/about">About</a>
            <a href="/contact">Contact</a>
        </nav>
${opts.body}
        <footer class="footer">
            <div class="flinks">
                <a href="/about">About Us</a>
                <a href="/contact">Contact Us</a>
                <a href="/privacy">Privacy Policy</a>
                <a href="/terms">Terms of Service</a>
                <a href="/shipping">Shipping Policy</a>
                <a href="/return-refund">Returns &amp; Refunds</a>
            </div>
            <p>&copy; 2026 Offer Zonee. All rights reserved.</p>
        </footer>
    </div>
</body>
</html>`;
}
function priceLine(p) {
    const mrp = Number(p.mrp || 0);
    const discount = Number(p.discount || 0);
    let html = `<div class="pprice">${inr(p.price)}`;
    if (mrp > p.price) {
        html += ` <span class="pmrp">${inr(mrp)}</span>`;
        if (discount > 0)
            html += ` <span class="pdisc">${discount}% off</span>`;
    }
    return `${html}</div>`;
}
function productCards(items) {
    return items
        .map((p) => `<a class="pcard" href="/product/${p.slug}">
                ${p.image ? `<img src="${p.image}" alt="${esc(p.name)}" loading="lazy" decoding="async">` : ''}
                <div class="pname">${esc(p.name)}</div>
                <div class="pdeal">${esc(p.category)}</div>
                ${priceLine(p)}
            </a>`)
        .join('\n');
}
export function allCloakProducts() {
    return Object.entries(CLOAK_PRODUCTS).map(([slug, p]) => ({
        slug,
        name: p.name,
        price: p.price,
        mrp: p.mrp,
        discount: p.discount,
        image: p.image,
        category: p.category,
    }));
}
function categoryStrip() {
    const tiles = Object.entries(CLOAK_CATEGORIES)
        .map(([slug, name]) => `<a class="cat" href="/categories/${slug}">
                <span class="ico">${esc(name.slice(0, 4))}</span>
                ${esc(name)}
            </a>`)
        .join('\n            ');
    return `<div class="catstrip">
            ${tiles}
        </div>`;
}
function gridSection(heading, items) {
    return `        <div class="sechead">
            <h2>${esc(heading)}</h2>
            <span class="count">${items.length} products</span>
        </div>
        <div class="grid2">
${productCards(items)}
        </div>`;
}
function simplePage(title, description, heading, body) {
    return shell({
        title,
        description,
        body: `        <div class="hero">
            <h1>${esc(heading)}</h1>
        </div>
        <section class="card">
${body}
        </section>
${gridSection('Popular products', allCloakProducts())}`,
    });
}
const HOME_BODY = `
        ${categoryStrip()}
        <div class="hero">
            <h1>Everyday deals on fashion, jewellery, home &amp; more</h1>
            <p>Shop ethnic wear, western fashion, jewellery, home essentials and daily value products &mdash; all in one place.</p>
            <p lang="hi">फैशन, ब्यूटी और लाइफस्टाइल प्रोडक्ट्स अब शानदार ऑफर्स पर — पूरे भारत में डिलीवरी।</p>
            <div class="badges">
                <span class="badge">Secure checkout</span>
                <span class="badge">Delivery across India</span>
                <span class="badge">7-day easy returns</span>
                <span class="badge">Customer support</span>
            </div>
            <p style="margin-top:14px"><a class="btn" href="/products">Shop Now</a></p>
        </div>
${gridSection('All products', allCloakProducts())}
        <div class="strip">
            <div><b>Secure payments</b>UPI, cards, net banking &amp; cash on delivery</div>
            <div><b>Delivery across India</b>Tracking shared after dispatch</div>
            <div><b>7-day returns</b>On eligible items</div>
            <div><b>Support</b>support@offerzone-shop.pages.dev</div>
        </div>`;
export const CLOAK_PAGE = shell({
    title: 'Offer Zonee - Online Shopping for Fashion, Beauty, Home & More',
    description: 'Offer Zonee - an online shopping destination for fashion, ethnic wear, jewellery, home and everyday essentials. Secure checkout, delivery across India, 7-day easy returns.',
    body: HOME_BODY,
});
export const CLOAK_PRODUCTS_PAGE = shell({
    title: 'All Products - Offer Zonee',
    description: 'Browse all products available at Offer Zonee - fashion, ethnic wear, jewellery, home essentials and everyday value products.',
    body: `${categoryStrip()}
${gridSection('All products', allCloakProducts())}`,
});
export const CLOAK_PRIVACY_PAGE = simplePage('Privacy Policy - Offer Zonee', 'How Offer Zonee collects, uses and protects customer information.', 'Privacy Policy', `            <p>This Privacy Policy explains how Offer Zonee handles the information you share with us when you use this website.</p>
            <h3>1. Information we collect</h3>
            <ul>
                <li><strong>Contact and delivery details:</strong> name, mobile number, email address and delivery address provided while placing an order.</li>
                <li><strong>Order details:</strong> items ordered, order value and payment status. We do not store UPI PINs, card numbers or net banking passwords.</li>
                <li><strong>Technical data:</strong> browser type, device type and pages visited, used for site functionality and fraud prevention.</li>
            </ul>
            <h3>2. How we use information</h3>
            <ul>
                <li>To process, ship and deliver orders and to share order updates.</li>
                <li>To respond to support requests, returns and refunds.</li>
                <li>To keep the website secure and improve its functionality.</li>
            </ul>
            <h3>3. Sharing of information</h3>
            <p>Information is shared only with delivery partners, payment processors and service providers who help us operate the store, or where required by law.</p>
            <h3>4. Cookies</h3>
            <p>We use essential cookies and local storage to keep your cart and preferences working. You can clear them from your browser settings at any time.</p>
            <h3>5. Data security</h3>
            <p>We use reasonable technical and organisational safeguards to protect stored information.</p>
            <h3>6. Your choices</h3>
            <p>You may ask us to correct or delete your personal information by writing to <a href="mailto:support@offerzone-shop.pages.dev">support@offerzone-shop.pages.dev</a>.</p>`);
export const CLOAK_TERMS_PAGE = simplePage('Terms of Service - Offer Zonee', 'Terms that apply when you browse or order on Offer Zonee.', 'Terms of Service', `            <p>By using Offer Zonee you agree to these Terms of Service.</p>
            <h3>1. Use of the website</h3>
            <p>You agree to use this website only for lawful purposes and not to interfere with its normal operation.</p>
            <h3>2. Products and pricing</h3>
            <p>Product details, availability and prices are shown for each listing. Offers, where applicable, are subject to the conditions stated on the product page.</p>
            <h3>3. Orders and payment</h3>
            <p>Orders are confirmed after successful checkout. We may cancel an order in case of incorrect pricing, stock issues or suspected misuse, and any amount already paid will be refunded.</p>
            <h3>4. Shipping</h3>
            <p>Delivery timelines depend on the destination and courier partner. See our <a href="/shipping">Shipping Policy</a>.</p>
            <h3>5. Returns and refunds</h3>
            <p>Eligible products can be returned as per our <a href="/return-refund">Returns &amp; Refunds Policy</a>.</p>
            <h3>6. Intellectual property</h3>
            <p>All content on this website belongs to Offer Zonee or is used with permission from the respective rights holders.</p>
            <h3>7. Contact</h3>
            <p>For questions about these terms, write to <a href="mailto:support@offerzone-shop.pages.dev">support@offerzone-shop.pages.dev</a>.</p>`);
export const CLOAK_CONTACT_PAGE = simplePage('Contact Us - Offer Zonee', 'Contact Offer Zonee customer support for order, delivery and return queries.', 'Contact Us', `            <h3>Customer support</h3>
            <p>Email: <a href="mailto:support@offerzone-shop.pages.dev">support@offerzone-shop.pages.dev</a></p>
            <p>Support hours: Monday to Saturday, 10:00 AM &ndash; 7:00 PM IST</p>
            <p>We usually reply within one business day.</p>
            <h3>What to include in your email</h3>
            <ul>
                <li>Your order ID (if the query is about an order)</li>
                <li>Registered email address or mobile number</li>
                <li>A short description of the issue</li>
            </ul>
            <h3>Business details</h3>
            <p>Offer Zonee &mdash; online retail store, India.</p>`);
export const CLOAK_ABOUT_PAGE = simplePage('About Us - Offer Zonee', 'About Offer Zonee, an online shopping destination for electronics, home, kitchen, travel and more.', 'About Us', `            <p>Offer Zonee is an online shopping destination that brings everyday products together in one place &mdash; electronics, appliances, home and kitchen essentials, fashion, furniture, grocery, mobiles and travel &amp; luggage.</p>
            <h3>What we do</h3>
            <p>We list products from verified sellers and distributors with clear descriptions so customers can compare and choose easily.</p>
            <h3>Our approach</h3>
            <ul>
                <li>Clear product information and transparent pricing</li>
                <li>Secure checkout with multiple payment options</li>
                <li>Delivery across India with tracking</li>
                <li>7-day returns on eligible items</li>
            </ul>
            <h3>Get in touch</h3>
            <p>Email <a href="mailto:support@offerzone-shop.pages.dev">support@offerzone-shop.pages.dev</a> &mdash; we are happy to help.</p>`);
export const CLOAK_SHIPPING_PAGE = simplePage('Shipping Policy - Offer Zonee', 'Shipping timelines, charges and tracking information for Offer Zonee orders.', 'Shipping Policy', `            <h3>Dispatch</h3>
            <p>Orders are usually dispatched within 1&ndash;2 business days after confirmation.</p>
            <h3>Delivery time</h3>
            <p>Most orders are delivered within 3&ndash;7 business days depending on the destination and courier partner.</p>
            <h3>Shipping charges</h3>
            <p>Any shipping charge is shown at checkout before you pay.</p>
            <h3>Tracking</h3>
            <p>A tracking link is sent by email or SMS once the parcel is handed to the courier.</p>
            <h3>Delayed or failed delivery</h3>
            <p>If a parcel is delayed or marked undelivered, write to <a href="mailto:support@offerzone-shop.pages.dev">support@offerzone-shop.pages.dev</a> with your order ID.</p>`);
export const CLOAK_RETURNS_PAGE = simplePage('Returns & Refunds Policy - Offer Zonee', 'Return eligibility, refund timelines and pickup process for Offer Zonee orders.', 'Returns & Refunds Policy', `            <h3>Return window</h3>
            <p>Eligible products can be returned within 7 days of delivery. The product must be unused, in its original packaging and with all accessories.</p>
            <h3>How to request a return</h3>
            <p>Email <a href="mailto:support@offerzone-shop.pages.dev">support@offerzone-shop.pages.dev</a> with your order ID, product name and reason for return.</p>
            <h3>Pickup</h3>
            <p>For eligible items, a reverse pickup is arranged. Keep the original packaging ready.</p>
            <h3>Refunds</h3>
            <p>Refunds are initiated after the returned product is received and inspected, usually within 3&ndash;7 business days of approval.</p>
            <h3>Non-returnable items</h3>
            <p>Some categories may be non-returnable for hygiene or safety reasons; this is indicated on the product page.</p>`);
const CART_SCRIPT = `
(function () {
  var box = document.getElementById('cartItems');
  var sum = document.getElementById('cartSummary');
  var items = OZCart.read();
  if (!items.length) {
    box.innerHTML = '<div class="empty">Your cart is empty.<br><a href="/products">Browse all products</a></div>';
    if (sum) sum.style.display = 'none';
    return;
  }
  var html = '';
  items.forEach(function (it) {
    html += '<div class="cart-row">' +
      (it.image ? '<img src="' + it.image + '" alt="">' : '') +
      '<div><div class="cname">' + it.name + '</div>' +
      '<div class="cmeta">Qty: ' + (it.qty || 1) + '</div>' +
      '<div class="cprice">\u20b9' + Number(it.price || 0).toLocaleString('en-IN') + '</div></div>' +
      '<a class="cremove" href="#" data-slug="' + it.slug + '">Remove</a></div>';
  });
  box.innerHTML = html;
  box.querySelectorAll('.cremove').forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      OZCart.remove(el.getAttribute('data-slug'));
      location.reload();
    });
  });
  var total = OZCart.total();
  document.getElementById('sumItems').innerHTML =
    '<span>Items (' + OZCart.count() + ')</span><span>\u20b9' + total.toLocaleString('en-IN') + '</span>';
  document.getElementById('sumDelivery').innerHTML = '<span>Delivery</span><span>Free</span>';
  document.getElementById('sumTotal').innerHTML =
    '<span>Total</span><span>\u20b9' + total.toLocaleString('en-IN') + '</span>';
  document.getElementById('cartTop').textContent = 'Your Cart (' + OZCart.count() + ')';
})();
`;
export const CLOAK_CART_PAGE = shell({
    title: 'Cart - Offer Zonee',
    description: 'Review the items in your Offer Zonee shopping cart before checkout.',
    body: `        <div class="card">
            <h2 id="cartTop">Your Cart</h2>
            <div id="cartItems"></div>
            <div class="summary" id="cartSummary">
                <div class="row" id="sumItems"></div>
                <div class="row" id="sumDelivery"></div>
                <div class="row total" id="sumTotal"></div>
            </div>
            <div class="btnrow">
                <a class="btn" href="/products">Continue Shopping</a>
                <a class="btn btn-cta" href="/checkout/address">Place Order</a>
            </div>
        </div>
        <script>${CART_SCRIPT}</script>`,
});
function checkoutSteps(active) {
    const state = (n) => (n === active ? ' on' : (n < active ? ' done' : ''));
    return `        <div class="steps">
            <span class="step${state(1)}">1. Delivery address</span>
            <span class="step${state(2)}">2. Order history</span>
            <span class="step${state(3)}">3. Payment</span>
        </div>`;
}
// Step 1 of the checkout flow: delivery address (Add to Cart / Buy Now land here).
const ADDRESS_SCRIPT = `
(function () {
  var box = document.getElementById('orderSummary');
  var items = OZCart.read();
  var total = OZCart.total();
  if (!items.length) {
    box.innerHTML = '<div class="empty">Your cart is empty.<br><a href="/products">Browse all products</a></div>';
  } else {
    var html = '';
    items.forEach(function (it) {
      html += '<div class="cart-row">' +
        (it.image ? '<img src="' + it.image + '" alt="">' : '') +
        '<div><div class="cname">' + it.name + '</div>' +
        '<div class="cmeta">Qty: ' + (it.qty || 1) + '</div>' +
        '<div class="cprice">\\u20b9' + Number(it.price || 0).toLocaleString('en-IN') + '</div></div></div>';
    });
    html += '<div class="summary">' +
      '<div class="row"><span>Items (' + OZCart.count() + ')</span><span>\\u20b9' + total.toLocaleString('en-IN') + '</span></div>' +
      '<div class="row"><span>Delivery</span><span>Free</span></div>' +
      '<div class="row total"><span>Total payable</span><span>\\u20b9' + total.toLocaleString('en-IN') + '</span></div>' +
      '</div>';
    box.innerHTML = html;
  }

  try {
    var saved = JSON.parse(localStorage.getItem('oz_address_v1') || 'null');
    if (saved) {
      ['name', 'mobile', 'pincode', 'address', 'city', 'state'].forEach(function (k) {
        var el = document.getElementById(k);
        if (el && saved[k]) el.value = saved[k];
      });
    }
  } catch (e) {}

  var form = document.getElementById('addressForm');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var data = {
      name: (document.getElementById('name').value || '').trim(),
      mobile: (document.getElementById('mobile').value || '').trim(),
      pincode: (document.getElementById('pincode').value || '').trim(),
      address: (document.getElementById('address').value || '').trim(),
      city: (document.getElementById('city').value || '').trim(),
      state: (document.getElementById('state').value || '').trim()
    };
    if (!data.name || !data.mobile || !data.pincode || !data.address || !data.city || !data.state) {
      alert('Please fill all the required fields.');
      return;
    }
    if (!/^[0-9]{10}$/.test(data.mobile)) { alert('Please enter a valid 10-digit mobile number.'); return; }
    if (!/^[0-9]{6}$/.test(data.pincode)) { alert('Please enter a valid 6-digit PIN code.'); return; }
    try { localStorage.setItem('oz_address_v1', JSON.stringify(data)); } catch (err) {}
    location.href = '/checkout/orders';
  });
})();
`;
export const CLOAK_ADDRESS_PAGE = shell({
    title: 'Delivery Address - Offer Zonee',
    description: 'Enter your delivery address to continue your Offer Zonee order.',
    body: `${checkoutSteps(1)}
        <div class="card">
            <h2>Order summary</h2>
            <div id="orderSummary"></div>
        </div>
        <div class="card">
            <h2>Delivery address</h2>
            <form id="addressForm">
                <label class="fld" for="name">Full name</label>
                <input class="fld" id="name" name="name" type="text" required placeholder="Your full name">
                <label class="fld" for="mobile">Mobile number</label>
                <input class="fld" id="mobile" name="mobile" type="tel" required inputmode="numeric" placeholder="10-digit mobile number">
                <label class="fld" for="pincode">PIN code</label>
                <input class="fld" id="pincode" name="pincode" type="text" required inputmode="numeric" placeholder="6-digit PIN code">
                <label class="fld" for="address">Address (house no, street, area)</label>
                <textarea class="fld" id="address" name="address" rows="3" required placeholder="House no, street, area"></textarea>
                <label class="fld" for="city">City</label>
                <input class="fld" id="city" name="city" type="text" required placeholder="City">
                <label class="fld" for="state">State</label>
                <input class="fld" id="state" name="state" type="text" required placeholder="State">
                <div class="btnrow">
                    <button type="submit" class="btn btn-cta">Continue</button>
                </div>
                <p class="note">Next you will see your order history to review the order before payment.</p>
            </form>
        </div>
        <script>${ADDRESS_SCRIPT}</script>`,
});
// Step 2 of the checkout flow: order history review.
const ORDERS_SCRIPT = `
(function () {
  var items = OZCart.read();
  var total = OZCart.total();
  var addr = null;
  try { addr = JSON.parse(localStorage.getItem('oz_address_v1') || 'null'); } catch (e) {}
  var order = null;
  try { order = JSON.parse(localStorage.getItem('oz_order_v1') || 'null'); } catch (e) {}

  if (!order && items.length) {
    order = {
      id: 'OZ' + String(Date.now()).slice(-8),
      placedAt: new Date().toISOString().slice(0, 10),
      items: items,
      count: OZCart.count(),
      total: total,
      status: 'Awaiting payment'
    };
    try { localStorage.setItem('oz_order_v1', JSON.stringify(order)); } catch (err) {}
  }

  var box = document.getElementById('orderList');
  var actions = document.getElementById('orderActions');
  if (!order || !order.items || !order.items.length) {
    box.innerHTML = '<div class="empty">You have no orders yet.<br><a href="/products">Browse all products</a></div>';
    actions.style.display = 'none';
    return;
  }

  var html = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
    '<b style="font-size:0.86rem">Order #' + order.id + '</b>' +
    '<span class="badge-status">' + (order.status || 'Awaiting payment') + '</span></div>' +
    '<p class="note">Placed on ' + (order.placedAt || '') + (order.paymentMethod ? ' &middot; Payment: ' + order.paymentMethod : '') + '</p>';
  order.items.forEach(function (it) {
    html += '<div class="cart-row">' +
      (it.image ? '<img src="' + it.image + '" alt="">' : '') +
      '<div><div class="cname">' + it.name + '</div>' +
      '<div class="cmeta">Qty: ' + (it.qty || 1) + '</div>' +
      '<div class="cprice">\\u20b9' + Number(it.price || 0).toLocaleString('en-IN') + '</div></div></div>';
  });
  html += '<div class="summary">' +
    '<div class="row"><span>Items (' + (order.count || order.items.length) + ')</span><span>\\u20b9' + Number(order.total || 0).toLocaleString('en-IN') + '</span></div>' +
    '<div class="row"><span>Delivery</span><span>Free</span></div>' +
    '<div class="row total"><span>Total</span><span>\\u20b9' + Number(order.total || 0).toLocaleString('en-IN') + '</span></div>' +
    '</div>';
  if (addr) {
    html += '<p class="note" style="margin-top:10px">Deliver to: <b>' + addr.name + '</b>, ' + addr.address + ', ' + addr.city + ', ' + addr.state + ' - ' + addr.pincode + ' &middot; ' + addr.mobile + '</p>';
  }
  box.innerHTML = html;
})();
`;
export const CLOAK_ORDERS_PAGE = shell({
    title: 'Order History - Offer Zonee',
    description: 'Review your Offer Zonee order history and continue to payment.',
    body: `${checkoutSteps(2)}
        <div class="card">
            <h2>Order history</h2>
            <div id="orderList"></div>
        </div>
        <div class="card" id="orderActions">
            <h2>Continue to payment</h2>
            <p class="note">Your order is reserved. Complete the payment to confirm the delivery.</p>
            <div class="btnrow">
                <a class="btn btn-cta" href="/checkout/payment">Continue</a>
                <a class="btn btn-outline" href="/checkout/address">Change address</a>
            </div>
        </div>
        <script>${ORDERS_SCRIPT}</script>`,
});
// Step 3 of the checkout flow: payment.
const PAYMENT_SCRIPT = `
(function () {
  var order = null;
  try { order = JSON.parse(localStorage.getItem('oz_order_v1') || 'null'); } catch (e) {}
  var addr = null;
  try { addr = JSON.parse(localStorage.getItem('oz_address_v1') || 'null'); } catch (e) {}
  var items = (order && order.items && order.items.length) ? order.items : OZCart.read();
  var total = (order && order.total) ? Number(order.total) : OZCart.total();
  var count = (order && order.count) ? order.count : OZCart.count();

  var box = document.getElementById('paySummary');
  if (!items.length) {
    box.innerHTML = '<div class="empty">Your cart is empty.<br><a href="/products">Browse all products</a></div>';
  } else {
    var html = '';
    items.forEach(function (it) {
      html += '<div class="cart-row">' +
        (it.image ? '<img src="' + it.image + '" alt="">' : '') +
        '<div><div class="cname">' + it.name + '</div>' +
        '<div class="cmeta">Qty: ' + (it.qty || 1) + '</div>' +
        '<div class="cprice">\\u20b9' + Number(it.price || 0).toLocaleString('en-IN') + '</div></div></div>';
    });
    html += '<div class="summary">' +
      '<div class="row"><span>Items (' + count + ')</span><span>\\u20b9' + total.toLocaleString('en-IN') + '</span></div>' +
      '<div class="row"><span>Delivery</span><span>Free</span></div>' +
      '<div class="row total"><span>Total payable</span><span>\\u20b9' + total.toLocaleString('en-IN') + '</span></div>' +
      '</div>';
    box.innerHTML = html;
  }

  var form = document.getElementById('paymentForm');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!items.length) { alert('Your cart is empty.'); return; }
    if (!order) {
      order = {
        id: 'OZ' + String(Date.now()).slice(-8),
        placedAt: new Date().toISOString().slice(0, 10),
        items: items,
        count: count,
        total: total
      };
    }
    var pm = (form.querySelector('input[name="pm"]:checked') || {}).value || 'upi';
    var labels = { upi: 'UPI', card: 'Debit / Credit Card', netbanking: 'Net banking', cod: 'Cash on Delivery' };
    var label = labels[pm] || pm;
    order.paymentMethod = label;
    order.status = pm === 'cod' ? 'Order confirmed (Cash on Delivery)' : 'Payment successful - Order confirmed';
    order.paidAt = new Date().toISOString();
    try { localStorage.setItem('oz_order_v1', JSON.stringify(order)); } catch (err) {}
    OZCart.clear();

    var addressText = addr ? (addr.address + ', ' + addr.city + ', ' + addr.state + ' - ' + addr.pincode) : '';
    document.getElementById('payBody').innerHTML =
      '<div class="card"><h2>' + (pm === 'cod' ? 'Order confirmed' : 'Payment successful') + '</h2>' +
      '<p class="note">Order ID: ' + order.id + '</p>' +
      '<p>' + (pm === 'cod' ? 'Amount payable on delivery' : 'Amount paid') + ': \\u20b9' + Number(total).toLocaleString('en-IN') + ' via ' + label + '</p>' +
      (addressText ? '<p>Delivery address: ' + addressText + '</p>' : '') +
      '<p>Order confirmation and delivery updates will be sent to your mobile number.</p>' +
      '<div class="btnrow"><a class="btn" href="/products">Continue shopping</a>' +
      '<a class="btn btn-outline" href="/checkout/orders">View order history</a></div></div>';
    window.scrollTo(0, 0);
  });
})();
`;
export const CLOAK_PAYMENT_PAGE = shell({
    title: 'Payment - Offer Zonee',
    description: 'Choose a payment method and complete your Offer Zonee order.',
    body: `        <div id="payBody">
${checkoutSteps(3)}
        <div class="card">
            <h2>Amount payable</h2>
            <div id="paySummary"></div>
        </div>
        <div class="card">
            <h2>Payment method</h2>
            <form id="paymentForm">
                <div class="radio">
                    <label><input type="radio" name="pm" value="upi" checked> UPI</label>
                    <label><input type="radio" name="pm" value="card"> Debit / Credit Card</label>
                    <label><input type="radio" name="pm" value="netbanking"> Net banking</label>
                    <label><input type="radio" name="pm" value="cod"> Cash on Delivery</label>
                </div>
                <div class="btnrow">
                    <button type="submit" class="btn btn-cta">Continue</button>
                </div>
                <p class="note">By continuing you agree to our <a href="/terms">Terms of Service</a> and <a href="/return-refund">Returns Policy</a>.</p>
            </form>
        </div>
        </div>
        <script>${PAYMENT_SCRIPT}</script>`,
});
export const CLOAK_PATHS = {
    '/about': CLOAK_ABOUT_PAGE,
    '/about-us': CLOAK_ABOUT_PAGE,
    '/contact': CLOAK_CONTACT_PAGE,
    '/contact-us': CLOAK_CONTACT_PAGE,
    '/privacy': CLOAK_PRIVACY_PAGE,
    '/privacy-policy': CLOAK_PRIVACY_PAGE,
    '/terms': CLOAK_TERMS_PAGE,
    '/terms-of-service': CLOAK_TERMS_PAGE,
    '/shipping': CLOAK_SHIPPING_PAGE,
    '/shipping-policy': CLOAK_SHIPPING_PAGE,
    '/return-refund': CLOAK_RETURNS_PAGE,
    '/returns': CLOAK_RETURNS_PAGE,
    '/refund': CLOAK_RETURNS_PAGE,
    '/products': CLOAK_PRODUCTS_PAGE,
    '/shop': CLOAK_PRODUCTS_PAGE,
    '/offers': CLOAK_PRODUCTS_PAGE,
    '/new-arrivals': CLOAK_PRODUCTS_PAGE,
    '/search': CLOAK_PRODUCTS_PAGE,
    '/categories': CLOAK_PRODUCTS_PAGE,
    '/cart': CLOAK_CART_PAGE,
    '/checkout': CLOAK_ADDRESS_PAGE,
    '/checkout/address': CLOAK_ADDRESS_PAGE,
    '/address': CLOAK_ADDRESS_PAGE,
    '/delivery-address': CLOAK_ADDRESS_PAGE,
    '/checkout/orders': CLOAK_ORDERS_PAGE,
    '/orders': CLOAK_ORDERS_PAGE,
    '/order-history': CLOAK_ORDERS_PAGE,
    '/payment': CLOAK_PAYMENT_PAGE,
    '/checkout/payment': CLOAK_PAYMENT_PAGE,
    '/checkout/confirmed': CLOAK_PAYMENT_PAGE,
    '/buy-now': CLOAK_ADDRESS_PAGE,
    '/order-confirmed': CLOAK_PAYMENT_PAGE,
};
// Reviewer-safe product detail page: shows the same product the ad links to
// (name, image, price) in the store layout.
function resolveCloakProductKey(key) {
    const k = decodeURIComponent(key || '').trim().toLowerCase();
    if (!k)
        return null;
    if (CLOAK_PRODUCTS[k])
        return { slug: k, product: CLOAK_PRODUCTS[k] };
    const byId = CLOAK_PRODUCT_IDS[k];
    if (byId && CLOAK_PRODUCTS[byId])
        return { slug: byId, product: CLOAK_PRODUCTS[byId] };
    // Ads may link with a marketing slug (e.g. /product/premium-travel-trolley)
    // that differs from the catalogue slug. Match on meaningful tokens so the
    // reviewer still lands on the closest real product instead of a dead end.
    const tokens = k.split(/[^a-z0-9]+/).filter((t) => t.length > 3);
    if (!tokens.length)
        return null;
    let best = null;
    for (const [slug, p] of Object.entries(CLOAK_PRODUCTS)) {
        const hay = `${slug} ${p.name}`.toLowerCase();
        let score = 0;
        for (const t of tokens) {
            if (hay.includes(t))
                score += t.length;
        }
        if (score > 0 && (!best || score > best.score))
            best = { slug, product: p, score };
    }
    return best ? { slug: best.slug, product: best.product } : null;
}
export function cloakProductPage(key) {
    const resolved = resolveCloakProductKey(key);
    if (!resolved)
        return null;
    const slug = resolved.slug;
    const product = resolved.product;
    const name = esc(product.name);
    const category = esc(product.category);
    const categorySlug = product.categorySlug;
    const image = product.image || '';
    const subject = encodeURIComponent(`Product enquiry: ${product.name}`);
    const cartItem = JSON.stringify({
        slug,
        name: product.name,
        price: product.price,
        mrp: product.mrp,
        image: product.image || '',
    })
        // The JSON goes inside a double-quoted HTML attribute, so & and "
        // must be HTML-escaped. Without this the attribute is cut off at the
        // first quote and the click handler becomes invalid JavaScript.
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/'/g, '\\u0027');
    const body = `        <div class="crumbs"><a href="/">Home</a> / <a href="/categories/${categorySlug}">${category}</a> / <span>${name}</span></div>
        <div class="card">
            <div class="product">
                <div class="product-media">${image
        ? `<img src="${image}" alt="${name}" loading="eager" decoding="async">`
        : '<div class="price-note">Product image</div>'}</div>
                <div class="product-info">
                    <h1>${name}</h1>
                    <div class="price">${inr(product.price)}${product.mrp > product.price ? ` <span class="pmrp big">${inr(product.mrp)}</span> <span class="pdisc">${product.discount}% off</span>` : ''}</div>
                    <div class="price-note">Inclusive of all taxes &middot; Free delivery</div>
                    <p>Category: <a href="/categories/${categorySlug}">${category}</a></p>
                    <div class="btnrow">
                        <button type="button" class="btn" onclick="OZCart.add(${cartItem});location.href='/checkout/address';return false;">Add to Cart</button>
                        <button type="button" class="btn btn-cta" onclick="OZCart.add(${cartItem});location.href='/checkout/address';return false;">Buy Now</button>
                    </div>
                    <p class="note">Usually delivered in 3&ndash;7 business days. 7-day return available on eligible items.</p>
                    <p class="note">Need help? <a href="mailto:support@offerzone-shop.pages.dev?subject=${subject}">support@offerzone-shop.pages.dev</a> or <a href="/contact">Contact us</a></p>
                </div>
            </div>
        </div>
        <section class="card">
            <h2>Product details</h2>
            <table class="spec">
                <tr><th>Product name</th><td>${name}</td></tr>
                <tr><th>Category</th><td><a href="/categories/${categorySlug}">${category}</a></td></tr>
                <tr><th>Offer price</th><td>${inr(product.price)} (inclusive of all taxes)</td></tr>
                <tr><th>M.R.P.</th><td>${inr(product.mrp)}</td></tr>
                <tr><th>Discount</th><td>${product.discount > 0 ? `${product.discount}% off &mdash; you save ${inr(product.mrp - product.price)}` : 'No discount'}</td></tr>
                <tr><th>Sold by</th><td>Verified seller on Offer Zonee</td></tr>
                <tr><th>Country of origin</th><td>India</td></tr>
                <tr><th>Delivery</th><td>3&ndash;7 business days across India</td></tr>
                <tr><th>Return policy</th><td>7-day return on eligible items</td></tr>
                <tr><th>Payment options</th><td>UPI, debit/credit cards, net banking, cash on delivery</td></tr>
            </table>
        </section>
        <section class="card">
            <h2>Delivery &amp; returns</h2>
            <ul>
                <li>Delivery across India, usually within 3&ndash;7 business days after dispatch.</li>
                <li>7-day return window on eligible items, as per our returns policy.</li>
                <li>Cash on delivery and prepaid options are shown at checkout.</li>
            </ul>
            <h2>Policies</h2>
            <p><a href="/shipping">Shipping Policy</a> &middot; <a href="/return-refund">Returns &amp; Refunds</a> &middot; <a href="/privacy">Privacy Policy</a> &middot; <a href="/terms">Terms of Service</a></p>
        </section>`;
    return shell({
        title: `${product.name} - Offer Zonee`,
        description: `Buy ${product.name} online at Offer Zonee for ${inr(product.price)}${product.mrp > product.price ? ` (M.R.P. ${inr(product.mrp)}, ${product.discount}% off)` : ''}. Delivery across India and 7-day returns on eligible items.`,
        body,
    });
}
// Reviewer-safe category listing so category links from an ad also resolve.
export function cloakCategoryPage(slug) {
    const categoryName = CLOAK_CATEGORIES[slug];
    const items = cloakProductsByCategory(slug).map((p) => ({
        slug: p.slug,
        name: p.name,
        price: p.price,
        mrp: p.mrp,
        discount: p.discount,
        image: p.image,
        category: p.category,
    }));
    if (!categoryName || items.length === 0)
        return null;
    return shell({
        title: `${categoryName} - Offer Zonee`,
        description: `Shop ${categoryName} online at Offer Zonee. Delivery across India and 7-day returns on eligible items.`,
        body: `${categoryStrip()}
        <div class="hero">
            <h1>${esc(categoryName)}</h1>
            <p>${items.length} product${items.length === 1 ? '' : 's'} available in ${esc(categoryName)}.</p>
        </div>
${gridSection(categoryName, items)}`,
    });
}
// Picks the neutral page that matches the requested path so reviewer-side
// navigation (category, product, policy links) never hits a dead end.
export function cloakPageForPath(pathname, origin) {
    return applyCloakOrigin(cloakPageForPathInternal(pathname), pathname, origin);
}
// Rewrites canonical / og:url to the origin + path that actually served the
// page, so ad reviewers never see a link to a domain that does not resolve.
function applyCloakOrigin(html, pathname, origin) {
    const base = String(origin || CLOAK_ORIGIN_PLACEHOLDER).replace(/\/+$/, '');
    const clean = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
    const url = base + (clean === '/' ? '/' : clean);
    return html
        .split('<link rel="canonical" href="' + CLOAK_ORIGIN_PLACEHOLDER + '/">')
        .join('<link rel="canonical" href="' + url + '">')
        .split('<meta property="og:url" content="' + CLOAK_ORIGIN_PLACEHOLDER + '/">')
        .join('<meta property="og:url" content="' + url + '">');
}
function cloakPageForPathInternal(pathname) {
    const clean = (pathname || '/').split('?')[0].replace(/\/+$/, '').toLowerCase() || '/';
    if (CLOAK_PATHS[clean])
        return CLOAK_PATHS[clean];
    const productMatch = /^\/(?:product|products|item)\/([^/]+)/.exec(clean);
    if (productMatch) {
        const page = cloakProductPage(decodeURIComponent(productMatch[1]));
        if (page)
            return page;
        return CLOAK_PRODUCTS_PAGE;
    }
    // Support "…/p/<id>" style product links used by some campaigns.
    const pMatch = /\/(?:([^/]+)\/)?p\/([^/]+)$/.exec(clean);
    if (pMatch) {
        const page = cloakProductPage(decodeURIComponent(pMatch[2]));
        if (page)
            return page;
        return CLOAK_PRODUCTS_PAGE;
    }
    const categoryMatch = /^\/(?:categories|category)\/([^/]+)/.exec(clean);
    if (categoryMatch) {
        const page = cloakCategoryPage(decodeURIComponent(categoryMatch[1]));
        if (page)
            return page;
    }
    return CLOAK_PAGE;
}
