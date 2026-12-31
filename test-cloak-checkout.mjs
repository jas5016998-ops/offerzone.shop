// Functional test for the cloaked checkout flow:
// product page buttons -> /checkout/address -> /checkout/orders -> /checkout/payment.
// Runs the inline scripts of each cloaked page against a tiny DOM shim.
import { CLOAK_PATHS, cloakProductPage } from './lib/cloak-page.js';

let failures = 0;
function check(name, ok, extra) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ` -> ${extra}` : ''}`);
}

function scriptsOf(html) {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
}

function makeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

function makeElement(id) {
  return {
    id,
    value: '',
    innerHTML: '',
    textContent: '',
    style: {},
    _handlers: {},
    addEventListener(type, fn) { this._handlers[type] = fn; },
    querySelector(sel) { return sel.includes('pm') ? { value: 'upi' } : null; },
    querySelectorAll() { return []; },
  };
}

function boot(html, storage, cart) {
  const els = new Map();
  const document = {
    getElementById(id) {
      if (!els.has(id)) els.set(id, makeElement(id));
      return els.get(id);
    },
  };
  const location = { href: '' };
  const alerts = [];
  const window = { scrollTo() {} };
  const scripts = scriptsOf(html);
  if (!scripts.length) throw new Error('no inline scripts found');

  // 1st script block in every cloaked page is the shared cart helper.
  new Function('window', 'localStorage', scripts[0])(window, storage);
  if (cart) cart.forEach((it) => window.OZCart.add(it));

  // page-specific scripts
  for (const code of scripts.slice(1)) {
    new Function('document', 'localStorage', 'location', 'alert', 'window', 'OZCart', code)(
      document, storage, location, (m) => alerts.push(m), window, window.OZCart
    );
  }
  return { document, location, alerts, window };
}

// ---- 1. Product page buttons must land on the delivery address page -------
const productHtml = cloakProductPage('velezza-silk-printed-women-kaftan-nighty-gold')
  || cloakProductPage('mithra-kaftan-nighty');
check('product page: Add to Cart -> /checkout/address', /location\.href='\/checkout\/address';return false;">Add to Cart/.test(productHtml));
check('product page: Buy Now -> /checkout/address', /location\.href='\/checkout\/address';return false;">Buy Now/.test(productHtml));

// The cart JSON sits inside a double-quoted HTML attribute: its quotes must be
// HTML-escaped, otherwise the attribute gets cut off and clicking does nothing.
const onclickAttr = /onclick="([^"]*)"/.exec(productHtml);
let decodedOnclick = onclickAttr
  ? onclickAttr[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  : '';
let addedItem = null;
let navTo = '';
try {
  new Function('OZCart', 'location', decodedOnclick)(
    { add(it) { addedItem = it; } },
    { set href(v) { navTo = v; }, get href() { return navTo; } }
  );
} catch (e) {
  decodedOnclick = '';
}
check('product page: Buy Now onclick is valid JS after HTML decode', !!addedItem && navTo === '/checkout/address', `nav=${navTo}`);

// ---- 2. Step 1: delivery address ---------------------------------------
const routeAddress = CLOAK_PATHS['/checkout/address'];
check('route /checkout/address serves the delivery address page', /Delivery address/.test(routeAddress) && /id="addressForm"/.test(routeAddress));
check('/checkout also serves the delivery address page', CLOAK_PATHS['/checkout'] === routeAddress);

const storage = makeStorage();
let ctx = boot(routeAddress, storage, [{ slug: 'kaftan-gold', name: 'VELEZZA Silk Printed Kaftan Nighty', price: 99, image: '' }]);
check('address page: order summary renders the cart item', /VELEZZA Silk Printed/.test(ctx.document.getElementById('orderSummary').innerHTML));

const form = ctx.document.getElementById('addressForm');
['name', 'mobile', 'pincode', 'address', 'city', 'state'].forEach((k) => { ctx.document.getElementById(k).value = k === 'mobile' ? '9876543210' : (k === 'pincode' ? '400001' : `${k}-value`); });
form._handlers.submit({ preventDefault() {} });
check('address page: Continue navigates to order history', ctx.location.href === '/checkout/orders', ctx.location.href);
check('address page: address saved in localStorage', !!storage.getItem('oz_address_v1'));

// ---- 3. Step 2: order history ------------------------------------------
const routeOrders = CLOAK_PATHS['/checkout/orders'];
check('route /checkout/orders serves the order history page', /Order history/.test(routeOrders));
check('order history page has Continue -> /checkout/payment', routeOrders.includes('href="/checkout/payment"'));

ctx = boot(routeOrders, storage);
const orderListHtml = ctx.document.getElementById('orderList').innerHTML;
check('order history: shows the order id + status', /Order #OZ\d+/.test(orderListHtml) && /Awaiting payment/.test(orderListHtml));
check('order history: lists the ordered item and total', /VELEZZA Silk Printed/.test(orderListHtml) && /99/.test(orderListHtml));
check('order history: shows saved delivery address', /deliver/i.test(orderListHtml) || /Deliver to/.test(orderListHtml));

// ---- 4. Step 3: payment -------------------------------------------------
const routePayment = CLOAK_PATHS['/checkout/payment'];
check('route /checkout/payment serves the payment page', /Payment method/.test(routePayment) && /id="paymentForm"/.test(routePayment));

ctx = boot(routePayment, storage);
check('payment page: amount payable rendered', /Total payable/.test(ctx.document.getElementById('paySummary').innerHTML));
const payForm = ctx.document.getElementById('paymentForm');
payForm._handlers.submit({ preventDefault() {} });
const payBodyHtml = ctx.document.getElementById('payBody').innerHTML;
check('payment: submits and shows confirmation', /Payment successful/.test(payBodyHtml) && /Order ID: OZ\d+/.test(payBodyHtml));
check('payment: cart cleared after payment', ctx.window.OZCart.read().length === 0);
check('payment: order marked confirmed', /Order confirmed/.test(storage.getItem('oz_order_v1') || ''));

// ---- 5. Sanity: cart page CTA also goes to the address step ------------
check('cart page: Place Order -> /checkout/address', CLOAK_PATHS['/cart'].includes('href="/checkout/address"'));

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checkout-flow checks passed');
process.exit(failures ? 1 : 0);
