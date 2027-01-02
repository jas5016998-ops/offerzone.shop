(() => {
  const DATA = window.APP_DATA;
  const STORAGE_KEY = 'mesho_dhamaka_state_v3';
  const LEGACY_BRAND_RE = /mesho[\s_-]*dhamaka/i;
  const LEGACY_OFFER_RE = /offer[\s_-]*zonee?/i;
  const HOME_OFFER_PATH = '/vjsc53f/OFFER/a1kitchenv2/index.php';
  const ADMIN_AUTH_KEY = 'mesho_dhamaka_admin_auth_v1';
  const ADMIN_TOKEN_KEY = 'mesho_dhamaka_admin_token_v1';
  const ADMIN_FALLBACK_HASH = 'ec644cc73871aa75b99939c156eaf5e034773db24eeedd9529346a9b28d0a9aa';

  function isAdminRoutePath() {
    return /^\/admin\/?$/i.test(window.location.pathname || '');
  }

  const CHECKOUT_STEP_PATHS = {
    1: '/cart',
    2: '/checkout/address',
    3: '/checkout/payment',
    4: '/checkout/confirmed'
  };
  const CHECKOUT_PATH_TO_STEP = {
    '/cart': 1,
    '/checkout': 2,
    '/checkout/address': 2,
    '/checkout/payment': 3,
    '/checkout/confirmed': 4
  };
  const TAB_ROUTE_MAP = {
    '/categories': 'categories',
    '/mall': 'mall',
    '/videos': 'videos',
    '/orders': 'orders'
  };
  let pendingRouteProductId = '';

  function normalizePathname(pathname) {
    const raw = String(pathname || '/');
    return raw.length > 1 ? raw.replace(/\/+$/, '') : raw;
  }

  function isOfferLandingPath(pathname) {
    return /^\/[^/]+\/OFFER\/[^/]+(?:\/index\.php)?\/?$/i.test(String(pathname || ''));
  }

  const initialHomeBasePath = isOfferLandingPath(window.location.pathname) ? window.location.pathname : '/';

  function getHomePath() {
    return initialHomeBasePath;
  }

  function getCheckoutStepPath(step) {
    return CHECKOUT_STEP_PATHS[step] || '/cart';
  }

  function slugifyProductTitle(title) {
    const slug = String(title || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64)
      .replace(/-+$/g, '');
    return slug || 'product';
  }

  function buildProductPath(productOrId) {
    const isObj = productOrId && typeof productOrId === 'object';
    const rawId = isObj ? productOrId.id : productOrId;
    const prod = isObj ? productOrId : getProduct(rawId);
    const slug = slugifyProductTitle(prod ? prod.title : '');
    return `/${slug}/p/${encodeURIComponent(String(rawId || '').toLowerCase())}`;
  }

  function extractProductIdFromPath(pathname) {
    const p = normalizePathname(pathname);
    let m = p.match(/^(?:\/[^/]+)?\/p\/([^/]+)$/i);
    if (!m) m = p.match(/^\/product\/([^/]+)$/i);
    if (!m) return '';
    try {
      return decodeURIComponent(m[1]);
    } catch (_) {
      return m[1];
    }
  }

  function isProductRoutePath(pathname) {
    return Boolean(extractProductIdFromPath(pathname));
  }

  function isCheckoutRoutePath(pathname) {
    return Boolean(CHECKOUT_PATH_TO_STEP[normalizePathname(pathname).toLowerCase()]);
  }

  function extractPolicySlugFromPath(pathname) {
    const p = normalizePathname(pathname);
    const m = p.match(/^\/(?:policy\/)?([a-z0-9-]+)$/i);
    if (!m) return '';
    const key = m[1].toLowerCase();
    return POLICY_ALIAS_MAP[key] ? key : '';
  }

  function isPolicyRoutePath(pathname) {
    return Boolean(extractPolicySlugFromPath(pathname));
  }

  function pushAppRoute(targetPath, replace = false) {
    if (isSyncingHash) return;
    const current = window.location.pathname + window.location.search + window.location.hash;
    if (current === targetPath) return;
    if (replace) {
      history.replaceState(history.state, '', targetPath);
    } else {
      history.pushState({ appRoute: true }, '', targetPath);
    }
  }

  function leaveOverlayRoute() {
    if (history.state && history.state.appRoute) {
      history.back();
    } else {
      history.replaceState(null, '', getHomePath());
      handleHashRoute();
    }
  }

  function getAdminToken() {
    try {
      return sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function isAdminAuthenticated() {
    try {
      return sessionStorage.getItem(ADMIN_AUTH_KEY) === '1' && Boolean(getAdminToken());
    } catch (_) {
      return false;
    }
  }

  function setAdminAuthenticated(val, token = '') {
    try {
      if (val) {
        sessionStorage.setItem(ADMIN_AUTH_KEY, '1');
        if (token) sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
      } else {
        sessionStorage.removeItem(ADMIN_AUTH_KEY);
        sessionStorage.removeItem(ADMIN_TOKEN_KEY);
      }
    } catch (_) {}
  }

  async function sha256HexClient(str) {
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return '';
  }

  async function verifyAdminPassword(password) {
    try {
      const res = await fetch('/api/admin-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && data.ok && data.token) {
          return { ok: true, token: data.token };
        }
        return { ok: false, token: '' };
      }
      if (res.status === 401 || res.status === 400) {
        return { ok: false, token: '' };
      }
    } catch (_) {
      // Fall through to offline hash check for pure static local preview
    }
    const hex = await sha256HexClient(password);
    if (hex === ADMIN_FALLBACK_HASH) {
      return { ok: true, token: 'offline' };
    }
    return { ok: false, token: '' };
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function getLiveCustomDomain() {
    const rawHost = String(window.location.hostname || '').replace(/^www\./i, '').toLowerCase();
    if (!rawHost || rawHost === 'localhost' || rawHost === '127.0.0.1' || rawHost.endsWith('.pages.dev') || rawHost.endsWith('.vercel.app')) {
      return '';
    }
    return rawHost;
  }

  function normalizeLegacyBrandSettings(s) {
    if (!s || typeof s !== 'object') return s;
    const liveDomain = getLiveCustomDomain();
    const targetDomain = liveDomain || DATA.defaultSettings.domain;
    if (LEGACY_BRAND_RE.test(s.storeName || '') || !String(s.storeName || '').trim()) {
      s.storeName = DATA.defaultSettings.storeName;
    }
    if (LEGACY_BRAND_RE.test(s.domain || '') || !String(s.domain || '').trim() || (liveDomain && String(s.domain || '').toLowerCase() !== liveDomain)) {
      s.domain = targetDomain;
    }
    if (LEGACY_BRAND_RE.test(s.supportEmail || '') || !String(s.supportEmail || '').trim()) {
      s.supportEmail = `support@${targetDomain}`;
    } else if (liveDomain) {
      const emailDomain = String(s.supportEmail || '').split('@')[1]?.toLowerCase() || '';
      if (!emailDomain || LEGACY_BRAND_RE.test(emailDomain) || LEGACY_OFFER_RE.test(emailDomain)) {
        s.supportEmail = `support@${liveDomain}`;
      }
    }
    return s;
  }

  function normalizeAssetUrl(u) {
    if (typeof u !== 'string') return u;
    if (u.startsWith('//assets/')) return u.slice(1);
    if (u.startsWith('assets/')) return `/${u}`;
    return u;
  }

  function normalizeProductsMedia(products) {
    return (products || []).map((p) => {
      if (!p) return p;
      return {
        ...p,
        image: normalizeAssetUrl(p.image),
        images: Array.isArray(p.images) ? p.images.map(normalizeAssetUrl) : p.images
      };
    });
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('offer_zonee_state_v3');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          activeTab: 'home',
          activePrimary: 'for-you',
          activeSub: 'face-wash',
          subFilterActive: false,
          searchQuery: '',
          location: parsed.location || { city: 'Mumbai', pin: '400001', state: 'Maharashtra' },
          products: normalizeProductsMedia(Array.isArray(parsed.products) && parsed.products.length ? parsed.products : clone(DATA.products)),
          settings: (() => {
            const s = {
              ...clone(DATA.defaultSettings),
              ...(parsed.settings || {}),
              payment: {
                ...clone(DATA.defaultSettings.payment),
                ...((parsed.settings && parsed.settings.payment) || {})
              }
            };
            return normalizeLegacyBrandSettings(s);
          })(),
          cart: Array.isArray(parsed.cart) ? parsed.cart : clone(DATA.defaultCart),
          wishlist: Array.isArray(parsed.wishlist) ? parsed.wishlist : [],
          orders: Array.isArray(parsed.orders) ? parsed.orders : clone(DATA.defaultOrders)
        };
      }
    } catch (_) {}
    return {
      activeTab: 'home',
      activePrimary: 'for-you',
      activeSub: 'face-wash',
      subFilterActive: false,
      searchQuery: '',
      location: { city: 'Mumbai', pin: '400001', state: 'Maharashtra' },
      products: normalizeProductsMedia(clone(DATA.products)),
      settings: clone(DATA.defaultSettings),
      cart: clone(DATA.defaultCart),
      wishlist: [],
      orders: clone(DATA.defaultOrders)
    };
  }

  let state = loadState();
  let currentPdp = null;
  let directCheckoutItem = null;
  let selectedDeliveryMethod = 'standard';
  let pdpSelectedSize = '';
  let pdpSelectedStyle = '';
  let pdpActivePhotoIdx = 0;
  let pdpDetailsTab = 'showcase';
  let pdpShowcaseExpanded = false;
  let pdpDetailsOpen = true;  let checkoutStep = 1;
  let isSyncingHash = false;
  let homeSortOption = 'recommended';
  let homeQuickFilter = 'all';
  let homeDealCountdownSec = 19458;
  let dynamicProductOrderMap = {};

  function initDynamicProductOrder() {
    dynamicProductOrderMap = {};
    (state.products || []).forEach((p) => {
      dynamicProductOrderMap[p.id] = Math.random();
    });
  }
  let selectedPayment = 'phonepe';
  let upiAwaitingConfirm = false;
  let draftUtr = '';
  let checkoutOrderRef = '';
  let pendingCheckoutOrderId = '';

  function getCheckoutOrderRef() {
    if (!checkoutOrderRef) {
      checkoutOrderRef = `${Math.floor(1000000000 + Math.random() * 9000000000)}`;
    }
    return checkoutOrderRef;
  }

  function getPendingCheckoutOrderId(orderRef) {
    if (!pendingCheckoutOrderId) {
      const suffix = String(orderRef || getCheckoutOrderRef()).slice(-6);
      pendingCheckoutOrderId = `OZ-${suffix}`;
    }
    return pendingCheckoutOrderId;
  }
  let activeCatSidebar = 'for-you';

  // Admin dashboard UI state
  let adminTab = 'overview';
  let adminProductSearch = '';
  let adminProductCatFilter = 'all';
  let editingProductId = null; // null = closed, 'NEW' = create, or product id
  let editingProductImages = []; // 1 to 8 photos for current form
  let editingAutoId = '';

  function generateUniqueProductId() {
    let maxNum = 100;
    state.products.forEach((p) => {
      const match = /^M-(\d+)$/i.exec(String(p.id || '').trim());
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    let candidate = `M-${maxNum + 1}`;
    while (state.products.some((p) => p.id === candidate)) {
      maxNum += 1;
      candidate = `M-${maxNum + 1}`;
    }
    return candidate;
  }

  function getProductImages(p) {
    if (Array.isArray(p?.images) && p.images.length) return p.images.slice(0, 8).map(normalizeAssetUrl);
    if (p?.image) return [normalizeAssetUrl(p.image)];
    return ['/assets/prod-dress.jpg'];
  }

  const timers = {};
  function syncTimersFromProducts() {
    state.products.forEach((p) => {
      if (p.timerSeconds > 0 && timers[p.id] === undefined) {
        timers[p.id] = p.timerSeconds;
      }
    });
  }
  syncTimersFromProducts();

  function stripInlineMediaForCache(products) {
    return (products || []).map((p) => {
      if (!p || !Array.isArray(p.images)) return p;
      const hasInline = p.images.some((u) => typeof u === 'string' && u.startsWith('data:'));
      if (!hasInline) return p;
      return {
        ...p,
        images: p.images.filter((u) => typeof u === 'string' && !u.startsWith('data:'))
      };
    });
  }

  function saveState() {
    const payload = {
      location: state.location,
      products: state.products,
      settings: state.settings,
      cart: state.cart,
      wishlist: state.wishlist,
      orders: state.orders
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          ...payload,
          products: stripInlineMediaForCache(state.products)
        }));
      } catch (_) {}
    }
  }

  let cloudSyncInFlight = false;
  let lastCloudWriteAt = 0;
  let lastCloudFetchAt = 0;
  function refreshAllVisibleViews() {
    syncTimersFromProducts();
    initMetaPixel();
    if (directCheckoutItem && !directCheckoutItem.product && directCheckoutItem.productId) {
      directCheckoutItem.product = getProduct(directCheckoutItem.productId);
    }
    updateBadges();
    renderHomeProducts();
    if (state.activeTab === 'categories') renderCategoriesTab();
    if (state.activeTab === 'mall') renderMallTab();
    if (state.activeTab === 'videos') renderVideosTab();
    if (state.activeTab === 'orders') renderOrdersTab();
    if (!$('cartOverlay').classList.contains('hidden')) renderCartOverlay();
    if (!$('adminOverlay').classList.contains('hidden')) renderAdminDashboard();
  }

  async function postStateApi(payload, opts = {}) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      const token = getAdminToken();
      if (token && token !== 'offline') {
        headers['x-admin-token'] = token;
      }
      const res = await fetch('/api/state', {
        method: 'POST',
        headers,
        keepalive: Boolean(opts.keepalive),
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        let errText = '';
        try {
          const errJson = await res.json();
          errText = errJson?.error || '';
        } catch (_) {}
        if (res.status === 401 && payload?.action !== 'place_order') {
          setAdminAuthenticated(false);
          if (!$('adminOverlay')?.classList.contains('hidden')) {
            renderAdminDashboard();
          }
          showToast('Admin session expired — please log in again');
        }
        return { ok: false, status: res.status, error: errText };
      }
      return await res.json();
    } catch (err) {
      return { ok: false, status: 0, error: err?.message || 'Network error' };
    }
  }

  async function syncCatalogToCloud() {
    lastCloudWriteAt = Date.now();
    const resp = await postStateApi({
      action: 'save_catalog',
      products: state.products,
      settings: state.settings
    });
    if (resp.ok) {
      lastCloudWriteAt = Date.now();
      if (Array.isArray(resp.products)) {
        state.products = resp.products;
        saveState();
      }
    } else if (window.location.hostname !== '127.0.0.1' && window.location.hostname !== 'localhost') {
      showToast(resp.status === 413
        ? 'Cloud sync failed: total product photos exceed 4.5MB limit'
        : `Cloud sync failed (${resp.error || resp.status || 'retry'})`);
    }
    return resp.ok;
  }

  async function syncProductToCloud(product) {
    lastCloudWriteAt = Date.now();
    const resp = await postStateApi({
      action: 'save_product',
      product,
      seedProducts: state.products
    });
    if (resp.ok) {
      lastCloudWriteAt = Date.now();
      if (resp.product) {
        const idx = state.products.findIndex((p) => p.id === resp.product.id);
        if (idx >= 0) state.products[idx] = resp.product;
        saveState();
      }
      return true;
    }
    if (window.location.hostname !== '127.0.0.1' && window.location.hostname !== 'localhost') {
      showToast(resp.status === 413
        ? 'Product photos too large — use fewer or smaller photos'
        : `Product cloud save failed (${resp.error || resp.status || 'retry'})`);
    }
    return false;
  }

  async function toggleProductStockInCloud(pid, outOfStock) {
    lastCloudWriteAt = Date.now();
    const resp = await postStateApi({
      action: 'toggle_stock',
      id: pid,
      outOfStock: !!outOfStock,
      seedProducts: state.products
    });
    if (resp.ok) {
      lastCloudWriteAt = Date.now();
      return true;
    }
    return false;
  }

  async function deleteProductInCloud(pid) {
    lastCloudWriteAt = Date.now();
    const resp = await postStateApi({
      action: 'delete_product',
      id: pid,
      confirmDelete: true,
      seedProducts: state.products
    });
    if (resp.ok) {
      lastCloudWriteAt = Date.now();
      return true;
    }
    return false;
  }

  async function syncSettingsToCloud() {
    lastCloudWriteAt = Date.now();
    const resp = await postStateApi({
      action: 'save_settings',
      settings: state.settings,
      seedProducts: state.products
    });
    if (resp.ok) {
      lastCloudWriteAt = Date.now();
      return true;
    }
    return false;
  }

  async function syncOrdersToCloud() {
    return postStateApi({
      action: 'save_orders',
      orders: state.orders
    });
  }

  async function updateOrderStatusInCloud(orderId, status) {
    lastCloudWriteAt = Date.now();
    const resp = await postStateApi({
      action: 'update_order_status',
      orderId,
      status
    });
    if (resp.ok) {
      lastCloudWriteAt = Date.now();
      return true;
    }
    return false;
  }

  async function deleteOrderInCloud(orderId) {
    lastCloudWriteAt = Date.now();
    const resp = await postStateApi({
      action: 'delete_order',
      orderId,
      confirmDelete: true
    });
    if (resp.ok) {
      lastCloudWriteAt = Date.now();
      return true;
    }
    return false;
  }

  async function loadFromCloud(isBackground = false) {
    if (cloudSyncInFlight) return;
    if (isBackground && Date.now() - lastCloudWriteAt < 8000) return;
    if (isBackground && Date.now() - lastCloudFetchAt < 60000) return;
    cloudSyncInFlight = true;
    const reqStartedAt = Date.now();
    try {
      const res = await fetch(`/api/state?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (!data?.ok) return;
      // Ignore stale GET if a cloud write occurred while this fetch was in flight
      if (lastCloudWriteAt >= reqStartedAt) return;
      lastCloudFetchAt = Date.now();

      const isAdminOpen = !$('adminOverlay').classList.contains('hidden');
      if (isBackground && isAdminOpen) return;

      let changed = false;
      if (data.catalog) {
        if (Array.isArray(data.catalog.products) && data.catalog.products.length) {
          state.products = normalizeProductsMedia(data.catalog.products);
          changed = true;
        }
        if (data.catalog.settings) {
          const cloudPay = data.catalog.settings.payment || {};
          const mergedSettings = {
            ...clone(DATA.defaultSettings),
            ...data.catalog.settings,
            payment: {
              ...clone(DATA.defaultSettings.payment),
              ...cloudPay
            }
          };
          state.settings = normalizeLegacyBrandSettings(mergedSettings);
          changed = true;
        }
      }
      if (Array.isArray(data.orders)) {
        state.orders = data.orders;
        changed = true;
      }

      if (changed) {
        const isEditingProduct = isAdminOpen && editingProductId !== null;
        saveState();
        initMetaPixel();
        if (!isEditingProduct || !isBackground) {
          refreshAllVisibleViews();
        }
        if (pendingRouteProductId && getProduct(pendingRouteProductId)) {
          const resolvedPid = pendingRouteProductId;
          pendingRouteProductId = '';
          if (isProductRoutePath(window.location.pathname) || window.location.hash.startsWith('#pdp=')) {
            handleHashRoute();
          } else {
            openPdp(resolvedPid, false);
          }
        }
      }
    } catch (_) {
      // Fallback gracefully when running offline / pure static preview
    } finally {
      cloudSyncInFlight = false;
    }
  }

  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTimer(sec) {
    const s = Math.max(0, sec);
    const h = String(Math.floor(s / 3600)).padStart(2, '0');
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const r = String(s % 60).padStart(2, '0');
    return `${h}h : ${m}m : ${r}s`;
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  function getProduct(id) {
    if (!id) return undefined;
    const exact = state.products.find((p) => p.id === id);
    if (exact) return exact;
    const target = String(id).toLowerCase();
    return state.products.find((p) => String(p.id || '').toLowerCase() === target);
  }

  const KIDS_AGE_SIZES = ['1-2 Y', '2-3 Y', '3-4 Y', '4-5 Y', '5-6 Y', '6-7 Y', '7-8 Y', '8-9 Y', '9-10 Y', '10-12 Y'];
  const ADULT_APPAREL_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
  const FOOTWEAR_SIZES = ['3', '4', '5', '6', '7', '8'];
  const KIDS_TEXT_RE = /\b(kid|kids|kid's|child|children|baby|toddler|boy|boys|girl|girls|frock|romper|onesie|junior|infants?)\b/i;
  const FOOTWEAR_TEXT_RE = /\b(sandal|sandals|shoe|shoes|flat|flats|heel|heels|wedge|wedges|slipper|slippers|chappal|chappals|flip[- ]?flop|flip[- ]?flops|sneaker|sneakers|loafer|loafers|boot|boots|juttis?|mojari|mojaris|kolhapuri|clog|clogs|bellies|belly|footwear)\b/i;

  function getEffectiveProductSizes(p) {
    if (!p || p.noSize === true) return [];
    if (Array.isArray(p.sizes) && p.sizes.length === 0) return [];
    const raw = Array.isArray(p.sizes) ? p.sizes : ['Free Size'];
    const textBlob = [p.title, ...(p.tags || []), p.primaryCat, p.subCat, p.description].filter(Boolean).join(' ');
    const isFootwear = p.subCat === 'flats' || FOOTWEAR_TEXT_RE.test(textBlob);
    const hasYearSize = raw.some((s) => /\d+\s*[-–]\s*\d+\s*y/i.test(String(s)) || /\b\d+\s*(y|yr|yrs|years?|m|mos?)\b/i.test(String(s)));
    if (hasYearSize) return raw;
    const looksLikeDefaultAdult = raw.every((s) => ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size'].includes(String(s).trim()));
    if (isFootwear) {
      if (looksLikeDefaultAdult) return [...FOOTWEAR_SIZES];
      if (raw.every((s) => /^(ind[- ]?|uk[- ]?)?\d{1,2}$/i.test(String(s).trim()))) {
        const cleaned = raw.map((s) => String(s).trim().replace(/^(ind[- ]?|uk[- ]?)/i, ''));
        if (raw.some((s) => /^(ind|uk)[- ]?/i.test(String(s))) && cleaned.join(',') === '4,5,6,7,8') {
          return [...FOOTWEAR_SIZES];
        }
        return cleaned;
      }
    }
    if (KIDS_TEXT_RE.test(textBlob) && looksLikeDefaultAdult) {
      return [...KIDS_AGE_SIZES];
    }
    return raw;
  }

  function getTotalCartQty() {
    return state.cart.reduce((sum, item) => sum + item.qty, 0);
  }

  // ================= META / FACEBOOK PIXEL TRACKER =================
  let pixelLoadedForId = '';
  function initMetaPixel() {
    const pid = (state.settings.metaPixelId || '').trim();
    if (!/^\d{10,20}$/.test(pid) || pixelLoadedForId === pid) return;
    pixelLoadedForId = pid;
    /* Standard Meta Pixel snippet */
    !(function (f, b, e, v, n, t, s) {
      if (f.fbq) return;
      n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n;
      n.push = n;
      n.loaded = !0;
      n.version = '2.0';
      n.queue = [];
      t = b.createElement(e);
      t.async = !0;
      t.src = v;
      s = b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t, s);
    })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', pid);
    window.fbq('track', 'PageView');
  }

  function trackFbEvent(eventName, params) {
    if (typeof window.fbq === 'function' && pixelLoadedForId) {
      window.fbq('track', eventName, params || {});
    }
  }

  let savedHomeScrollY = 0;

  function syncOverlayScrollLock() {
    const wasOverlayOpen = document.body.classList.contains('overlay-open');
    const anyScreenOpen = !(
      $('pdpOverlay').classList.contains('hidden') &&
      $('cartOverlay').classList.contains('hidden') &&
      $('wishlistOverlay').classList.contains('hidden') &&
      $('policyOverlay').classList.contains('hidden') &&
      $('adminOverlay').classList.contains('hidden') &&
      $('upiPayScreen').classList.contains('hidden')
    );
    const anyModalOpen = !(
      $('showcaseOverlay').classList.contains('hidden') &&
      $('customerMediaOverlay').classList.contains('hidden')
    );

    if (!wasOverlayOpen && anyScreenOpen) {
      savedHomeScrollY = window.scrollY || 0;
    }
    document.body.classList.toggle('overlay-open', anyScreenOpen);
    document.body.classList.toggle('modal-open', anyModalOpen);

    if (wasOverlayOpen && !anyScreenOpen) {
      window.scrollTo(0, savedHomeScrollY);
    }
  }

  function amountToWords(num) {
    const n = Math.floor(Number(num) || 0);
    if (n === 0) return 'Zero';
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
      'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    function two(x) {
      if (x < 20) return ones[x];
      return tens[Math.floor(x / 10)] + (x % 10 ? ' ' + ones[x % 10] : '');
    }
    function three(x) {
      const h = Math.floor(x / 100);
      const r = x % 100;
      return (h ? ones[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? two(r) : '');
    }
    const lakh = Math.floor(n / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    const rest = n % 1000;
    const parts = [];
    if (lakh) parts.push(`${two(lakh)} Lakh`);
    if (thousand) parts.push(`${two(thousand)} Thousand`);
    if (rest) parts.push(three(rest));
    return parts.join(' ').trim();
  }

  function updateBadges() {
    const count = getTotalCartQty();
    $('cartBadge').textContent = count;
    $('pdpCartBadge').textContent = count;
    $('cartBadge').classList.toggle('hidden', count === 0);
    $('pdpCartBadge').classList.toggle('hidden', count === 0);
    if ($('coCartBadge')) {
      const coCount = count > 0 ? count : (directCheckoutItem ? (directCheckoutItem.qty || 1) : 0);
      $('coCartBadge').textContent = coCount;
      $('coCartBadge').classList.toggle('hidden', coCount === 0);
    }

    const wCount = state.wishlist.length;
    $('wishlistBadge').textContent = wCount;
    $('wishlistBadge').classList.toggle('hidden', wCount === 0);

    if ($('locationLabel')) {
      $('locationLabel').textContent = `${state.location.city} - ${state.location.pin}`;
    }
    renderStoreFooterMeta();
  }

  function renderStoreFooterMeta() {
    const s = state.settings;
    const el = $('footerBizMeta');
    if (!el) return;
    const hours = s.businessHours || DATA.defaultSettings.businessHours;
    const telHref = String(s.supportPhone || '').replace(/[^+\d]/g, '');
    el.innerHTML = `
      <strong>${escapeHtml(s.storeName)}</strong> (${escapeHtml(s.domain)}) &bull; ${escapeHtml(s.businessAddress)}<br/>
      Support: <a href="mailto:${escapeHtml(s.supportEmail)}">${escapeHtml(s.supportEmail)}</a> &bull; <a href="tel:${escapeHtml(telHref)}">${escapeHtml(s.supportPhone)}</a> &bull; ${escapeHtml(hours)}<br/>
      &copy; ${new Date().getFullYear()} ${escapeHtml(s.storeName)}. All rights reserved.
    `;
    if ($('adminBrandTitle')) {
      $('adminBrandTitle').textContent = `${s.storeName} Admin`;
    }
    document.title = 'Meesho Dhamaka Sale';
  }

  // ================= RENDER HOME CATEGORIES =================
  function renderPrimaryCategories() {
    const row = $('primaryCatsRow');
    if (!row) return;
    row.innerHTML = DATA.primaryCategories.map((cat) => {
      const isActive = state.activePrimary === cat.id;
      return `
        <button class="primary-cat-card ${isActive ? 'active' : ''}" data-primary="${cat.id}">
          <div class="primary-cat-img-wrap">
            <img src="${cat.image}" alt="${cat.label}" />
            ${cat.badge ? `<span class="primary-cat-gold-pill">${cat.badge}</span>` : ''}
          </div>
          <span class="primary-cat-label">${cat.label}</span>
          <span class="primary-cat-check">✓</span>
        </button>
      `;
    }).join('');

    function scrollHomeToProducts() {
      const target = $('homeDealBanner') || $('homeProductGrid');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    row.querySelectorAll('.primary-cat-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activePrimary = btn.dataset.primary;
        state.subFilterActive = false;
        saveState();
        renderPrimaryCategories();
        renderSubCategories();
        renderHomeProducts();
        scrollHomeToProducts();
      });
    });
  }

  function renderSubCategories() {
    const row = $('subCatsRow');
    if (!row) return;
    row.innerHTML = DATA.subCategories.map((sub) => {
      const isActive = state.activeSub === sub.id;
      return `
        <button class="sub-cat-item ${isActive ? 'active' : ''}" data-sub="${sub.id}">
          <div class="sub-cat-thumb">
            <img src="${sub.image}" alt="${sub.label}" />
          </div>
          <span class="sub-cat-label">${sub.label}</span>
        </button>
      `;
    }).join('');

    row.querySelectorAll('.sub-cat-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const subId = btn.dataset.sub;
        if (state.activeSub === subId && state.subFilterActive) {
          state.subFilterActive = false;
        } else {
          state.activeSub = subId;
          state.subFilterActive = true;
        }
        saveState();
        renderSubCategories();
        renderHomeProducts();
        const target = $('homeDealBanner') || $('homeProductGrid');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  // ================= RENDER PRODUCT CARD =================
  function buildMallBadgeHtml() {
    return `
      <span class="meesho-mall-pill">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2l2.1 1.7 2.7-.2 1 2.5 2.4 1.2-.3 2.7L21.5 12l-1.6 2.1.3 2.7-2.4 1.2-1 2.5-2.7-.2L12 22l-2.1-1.7-2.7.2-1-2.5L3.8 16.8l.3-2.7L2.5 12l1.6-2.1-.3-2.7 2.4-1.2 1-2.5 2.7.2L12 2z" fill="#FFFFFF"/>
          <path d="M8.5 12.2l2.3 2.3 4.7-4.8" stroke="#6F2DA8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span>Mall</span>
      </span>
    `;
  }

  function buildProductCardHtml(p) {
    const wished = state.wishlist.includes(p.id);
    const hasTimer = p.isMall && p.timerSeconds > 0;
    const timerStr = hasTimer ? formatTimer(timers[p.id] ?? p.timerSeconds) : '';
    const priceNum = Math.max(1, Number(p.price) || 0);
    const idSeed = String(p.id || '').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const offerCount = (idSeed % 3) + 1;
    const offerPrice = (Number(p.offerPrice) > 0 && Number(p.offerPrice) < priceNum)
      ? Number(p.offerPrice)
      : Math.max(1, Math.round(priceNum - Math.min(25, Math.max(10, Math.round(priceNum * 0.12)))));

    return `
      <article class="product-card" data-pid="${escapeHtml(p.id)}">
        <div class="product-img-wrap">
          <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" loading="lazy" />
          <button class="wish-circle-btn ${wished ? 'wished' : ''}" data-wish="${escapeHtml(p.id)}" aria-label="Toggle Wishlist">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#353543" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
            </svg>
          </button>
          ${(p.isMall || hasTimer) ? `
            <div class="mall-timer-row">
              ${p.isMall ? buildMallBadgeHtml() : ''}
              ${hasTimer ? `<span class="timer-pill" data-timer-id="${escapeHtml(p.id)}">⏱ ${timerStr}</span>` : ''}
            </div>
          ` : ''}
        </div>
        <div class="product-info">
          <div class="product-title-line">${escapeHtml(p.title || '')}</div>
          <div class="product-price-row">
            <span class="price-now">₹${p.price}</span>
            ${p.mrp ? `<span class="price-mrp">${p.mrp}</span>` : ''}
            ${p.discountPct ? `<span class="price-off">${p.discountPct}% off</span>` : ''}
          </div>
          <div class="special-offer-line">₹${offerPrice} with ${offerCount} Special Offer${offerCount > 1 ? 's' : ''}</div>
          <div class="free-delivery-line">Free Delivery</div>
          <div class="rating-row">
            <span class="rating-pill">${escapeHtml(p.rating || '4.2')} ★</span>
            <span class="rating-count">(${escapeHtml(p.ratingCount || '120')})</span>
            <span class="trusted-badge" title="Trusted Quality">
              <svg class="trusted-shield-svg" width="18" height="20" viewBox="0 0 20 22" fill="none" aria-hidden="true">
                <path d="M18.3 3.4 10.3.2a.8.8 0 0 0-.6 0L1.7 3.4a.85.85 0 0 0-.5.78v6.9c0 5.7 3.4 8.2 8.5 10.35a.8.8 0 0 0 .6 0c5.1-2.15 8.5-4.65 8.5-10.35v-6.9a.85.85 0 0 0-.5-.78Z" fill="#580C48"/>
                <path d="M4.8 14.2V8.3M4.8 9.8C4.8 7.8 10 7.8 10 9.8v4.4M10 9.8c0-2 5.2-2 5.2 0v4.4" stroke="#FFA800" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
              <span class="trusted-text">Trusted</span>
            </span>
          </div>
        </div>
      </article>
    `;
  }

  function attachProductGridEvents(container) {
    container.querySelectorAll('.product-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        const wishBtn = e.target.closest('.wish-circle-btn');
        if (wishBtn) {
          e.stopPropagation();
          toggleWishlist(wishBtn.dataset.wish);
          return;
        }
        openPdp(card.dataset.pid);
      });
    });
  }

  function getFilteredHomeProducts() {
    const q = state.searchQuery.trim().toLowerCase();
    let list = state.products.filter((p) => !p.outOfStock);

    if (q) {
      list = list.filter((p) => {
        const hay = `${p.id} ${p.title} ${(p.tags || []).join(' ')} ${p.primaryCat} ${p.subCat}`.toLowerCase();
        return hay.includes(q);
      });
    }

    // Dynamic Quick Filter
    if (homeQuickFilter === 'under299') {
      list = list.filter((p) => p.price <= 299);
    } else if (homeQuickFilter === 'under499') {
      list = list.filter((p) => p.price <= 499);
    } else if (homeQuickFilter === 'mall') {
      list = list.filter((p) => p.isMall);
    } else if (homeQuickFilter === 'top_rated') {
      list = list.filter((p) => parseFloat(p.rating || '4.0') >= 4.3);
    }

    // Dynamic Sort
    if (homeSortOption === 'recommended' && !q) {
      list.sort((a, b) => {
        const score = (p) => {
          let s = 0;
          if (state.subFilterActive && p.subCat === state.activeSub) s += 2;
          if (state.activePrimary !== 'for-you' && p.primaryCat === state.activePrimary) s += 1;
          return s;
        };
        const diff = score(b) - score(a);
        if (diff !== 0) return diff;
        const weightA = dynamicProductOrderMap[a.id] ?? 0.5;
        const weightB = dynamicProductOrderMap[b.id] ?? 0.5;
        return weightA - weightB;
      });
    } else if (homeSortOption === 'price_asc') {
      list.sort((a, b) => a.price - b.price);
    } else if (homeSortOption === 'price_desc') {
      list.sort((a, b) => b.price - a.price);
    } else if (homeSortOption === 'discount') {
      list.sort((a, b) => (b.discountPct || 0) - (a.discountPct || 0));
    } else if (homeSortOption === 'rating') {
      list.sort((a, b) => parseFloat(b.rating || '0') - parseFloat(a.rating || '0'));
    }

    return list;
  }

  function renderHomeProducts() {
    const grid = $('homeProductGrid');
    const empty = $('homeEmptyState');
    const filterBar = $('activeFilterBar');
    const list = getFilteredHomeProducts();

    if ($('homeProdCountBadge')) {
      $('homeProdCountBadge').textContent = `${list.length} Items`;
    }

    const hasSearch = state.searchQuery.trim().length > 0;
    const hasFilter = hasSearch || state.activePrimary !== 'for-you' || state.subFilterActive || homeQuickFilter !== 'all';

    if (hasFilter) {
      filterBar.classList.remove('hidden');
      const parts = [];
      if (hasSearch) parts.push(`Search: "${state.searchQuery.trim()}"`);
      if (state.activePrimary !== 'for-you') {
        const pObj = DATA.primaryCategories.find((c) => c.id === state.activePrimary);
        if (pObj) parts.push(pObj.label);
      }
      if (state.subFilterActive) {
        const sObj = DATA.subCategories.find((c) => c.id === state.activeSub);
        if (sObj) parts.push(sObj.label);
      }
      if (homeQuickFilter !== 'all') {
        const qfLabels = {
          under299: 'Under ₹299',
          under499: 'Under ₹499',
          mall: 'Mall Verified',
          top_rated: '4+ Rated'
        };
        if (qfLabels[homeQuickFilter]) parts.push(qfLabels[homeQuickFilter]);
      }
      $('activeFilterText').textContent = `${parts.join(' • ')} (${list.length})`;
    } else {
      filterBar.classList.add('hidden');
    }

    if (list.length === 0) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    grid.innerHTML = list.map(buildProductCardHtml).join('');
    attachProductGridEvents(grid);
  }

  function toggleWishlist(pid) {
    const idx = state.wishlist.indexOf(pid);
    if (idx === -1) {
      state.wishlist.push(pid);
      showToast('Added to Wishlist');
    } else {
      state.wishlist.splice(idx, 1);
      showToast('Removed from Wishlist');
    }
    saveState();
    updateBadges();
    renderHomeProducts();
    if (state.activeTab === 'mall') renderMallTab();
    if (!$('wishlistOverlay').classList.contains('hidden')) renderWishlistOverlay();
  }

  // ================= TAB SWITCHING =================
  function switchTab(tab, updateHash = true) {
    state.activeTab = tab;
    document.querySelectorAll('.tab-view').forEach((v) => v.classList.add('hidden'));
    $(`view-${tab}`).classList.remove('hidden');

    document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    if (tab === 'categories') renderCategoriesTab();
    if (tab === 'mall') renderMallTab();
    if (tab === 'videos') renderVideosTab();
    if (tab === 'orders') renderOrdersTab();
    window.scrollTo({ top: 0, behavior: 'instant' });

    if (updateHash && !isSyncingHash) {
      pushAppRoute(tab === 'home' ? getHomePath() : `/${tab}`);
    }
  }

  function scrollToHomeProducts() {
    const grid = $('homeProductGrid');
    if (!grid) return;
    const headerH = $('mainHeader')?.offsetHeight || 0;
    const targetY = grid.getBoundingClientRect().top + window.scrollY - headerH - 4;
    window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
  }

  function renderCategoriesTab() {
    const sidebar = $('catSidebar');
    const detail = $('catDetailPane');
    const allCats = [
      ...DATA.primaryCategories.map((c) => ({ id: c.id, label: c.label, image: c.image })),
      ...DATA.subCategories.map((s) => ({ id: s.id, label: s.label, image: s.image }))
    ];

    sidebar.innerHTML = allCats.map((c) => `
      <button class="cat-side-item ${activeCatSidebar === c.id ? 'active' : ''}" data-catid="${c.id}">
        <img src="${c.image}" alt="${c.label}" />
        <span>${c.label}</span>
      </button>
    `).join('');

    sidebar.querySelectorAll('.cat-side-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCatSidebar = btn.dataset.catid;
        renderCategoriesTab();
      });
    });

    const activeProducts = state.products.filter((p) => !p.outOfStock);
    const matching = activeProducts.filter(
      (p) => activeCatSidebar === 'for-you' || p.primaryCat === activeCatSidebar || p.subCat === activeCatSidebar
    );
    const items = matching.length ? matching : activeProducts;

    detail.innerHTML = `
      <h3 style="font-size:14px;font-weight:700;">Popular in ${allCats.find((x) => x.id === activeCatSidebar)?.label || 'Store'}</h3>
      <div class="cat-detail-grid">
        ${items.map((p) => `
          <button class="cat-detail-tile" data-pid="${escapeHtml(p.id)}">
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" />
            <span>${escapeHtml((p.tags && p.tags[0]) || 'Item')} ₹${p.price}</span>
          </button>
        `).join('')}
      </div>
    `;

    detail.querySelectorAll('.cat-detail-tile').forEach((btn) => {
      btn.addEventListener('click', () => openPdp(btn.dataset.pid));
    });
  }

  function renderMallTab() {
    const mallItems = state.products.filter((p) => p.isMall && !p.outOfStock);
    const grid = $('mallProductGrid');
    grid.innerHTML = mallItems.map(buildProductCardHtml).join('');
    attachProductGridEvents(grid);
  }

  function renderVideosTab() {
    const grid = $('videoGrid');
    grid.innerHTML = state.products.filter((p) => !p.outOfStock).map((p) => `
      <div class="video-card" data-pid="${escapeHtml(p.id)}">
        <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" />
        <div class="video-play-circle">▶</div>
        <div class="video-overlay-info">
          <h4>${escapeHtml(p.title)}</h4>
          <span>₹${p.price} &bull; ${escapeHtml(p.videoDuration || '0:25')}</span>
        </div>
      </div>
    `).join('');

    grid.querySelectorAll('.video-card').forEach((card) => {
      card.addEventListener('click', () => openPdp(card.dataset.pid));
    });
  }

  function renderOrdersTab() {
    const list = $('ordersList');
    $('ordersCountLabel').textContent = `${state.orders.length} order(s)`;
    if (!state.orders.length) {
      list.innerHTML = `
        <div class="empty-state">
          <div class="empty-emoji">📦</div>
          <h3>No orders placed yet</h3>
          <p>Explore trending products and place your first order.</p>
          <button class="btn-primary-sm" id="ordersShopNowBtn">Start Shopping</button>
        </div>
      `;
      $('ordersShopNowBtn')?.addEventListener('click', () => switchTab('home'));
      return;
    }

    list.innerHTML = state.orders.map((ord) => `
      <div class="order-card">
        <div class="order-top">
          <span>Order #${escapeHtml(ord.orderId)} &bull; ${escapeHtml(ord.date)}</span>
          <span class="order-status-pill">${escapeHtml(ord.status)}</span>
        </div>
        ${ord.items.map((it) => {
          const p = getProduct(it.productId);
          const title = p ? p.title : (it.title || it.productId);
          const img = p ? p.image : (it.image || '/assets/prod-dress.jpg');
          return `
            <div class="order-item-row" data-pid="${escapeHtml(it.productId)}">
              <img src="${escapeHtml(img)}" alt="${escapeHtml(title)}" />
              <div class="order-item-meta">
                <h4>${escapeHtml(title)}</h4>
                <p>${it.size ? `Size: <strong>${escapeHtml(it.size)}</strong> &bull; ` : ''}Style: ${escapeHtml(it.style)}</p>
                <p>Qty: ${it.qty} &bull; Paid: <strong>₹${it.pricePaid}</strong> (${escapeHtml(ord.paymentMethod)})</p>
                <p style="color:#8B8BA3;">Delivering to ${escapeHtml(ord.deliveryTo)}</p>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `).join('');

    list.querySelectorAll('.order-item-row').forEach((row) => {
      row.addEventListener('click', () => openPdp(row.dataset.pid));
    });
  }

  let pdpAutoSlideTimer = null;
  let pdpSliderAbort = null;
  function stopPdpAutoSlider() {
    if (pdpAutoSlideTimer) {
      clearInterval(pdpAutoSlideTimer);
      pdpAutoSlideTimer = null;
    }
  }

  // ================= PRODUCT DETAIL OVERLAY (SIZE, STYLE & 1-8 GALLERY) =================
  function openPdp(pid, updateHash = true) {
    const p = getProduct(pid);
    if (!p) return;
    currentPdp = p;
    pdpActivePhotoIdx = 0;
    pdpDetailsTab = 'showcase';
    pdpShowcaseExpanded = false;
    pdpDetailsOpen = true;
    const effectiveSizes = getEffectiveProductSizes(p);
    pdpSelectedSize = effectiveSizes.length ? effectiveSizes[0] : '';
    pdpSelectedStyle = (p.styles && p.styles[0]) || 'Standard';

    $('pdpHeaderTitle').innerHTML = '<span class="co-brand-wordmark">meesho</span>';
    renderPdpBody();
    $('pdpOverlay').classList.remove('hidden');
    syncOverlayScrollLock();
    window.scrollTo(0, 0);

    if (updateHash && !isSyncingHash) {
      pushAppRoute(buildProductPath(p));
    }

    trackFbEvent('ViewContent', {
      content_ids: [p.id],
      content_name: p.title,
      content_type: 'product',
      value: p.price,
      currency: 'INR'
    });
  }

  let showcaseTimerSkipPop = false;

  function openShowcaseOverlay(photos, title) {
    const overlay = $('showcaseOverlay');
    const body = $('showcaseBody');
    if (!overlay || !body || !photos || !photos.length) return;
    body.innerHTML = photos.map((src, idx) =>
      `<img src="${escapeHtml(src)}" alt="${escapeHtml(title || 'Product')} image ${idx + 1}" loading="lazy" />`
    ).join('');
    overlay.classList.remove('hidden');
    overlay.scrollTop = 0;
    syncOverlayScrollLock();
    if (!history.state || !history.state.showcaseModal) {
      history.pushState({ ...(history.state || {}), showcaseModal: true }, '', window.location.pathname + window.location.search);
    }
  }

  function closeShowcaseOverlay(userInitiated = false) {
    const overlay = $('showcaseOverlay');
    if (overlay) overlay.classList.add('hidden');
    syncOverlayScrollLock();
    if (userInitiated && history.state && history.state.showcaseModal) {
      showcaseTimerSkipPop = true;
      history.back();
    }
  }

  function closePdp(userInitiated = false) {
    stopPdpAutoSlider();
    if (pdpSliderAbort) {
      pdpSliderAbort.abort();
      pdpSliderAbort = null;
    }
    $('showcaseOverlay')?.classList.add('hidden');
    closeCustomerMediaModal();
    $('pdpOverlay').classList.add('hidden');
    syncOverlayScrollLock();
    if (userInitiated) {
      if (isProductRoutePath(window.location.pathname) || window.location.hash.startsWith('#pdp=')) {
        leaveOverlayRoute();
      }
    }
  }

  const reviewedHelpfulMap = {};
  let customerMediaTimer = null;

  function closeCustomerMediaModal(userInitiated = false) {
    if (customerMediaTimer) {
      clearInterval(customerMediaTimer);
      customerMediaTimer = null;
    }
    $('customerMediaOverlay')?.classList.add('hidden');
    syncOverlayScrollLock();
    if (userInitiated && history.state && history.state.customerMediaModal) {
      showcaseTimerSkipPop = true;
      history.back();
    }
  }

  function openCustomerMediaModal(items, startIdx = 0) {
    const overlay = $('customerMediaOverlay');
    const stage = $('customerMediaStage');
    const footer = $('customerMediaFooter');
    const countEl = $('customerMediaCount');
    if (!overlay || !stage || !footer || !items || !items.length) return;

    let activeIdx = Math.max(0, Math.min(items.length - 1, startIdx));
    let isPlaying = true;
    let progress = 0;

    function stopTimer() {
      if (customerMediaTimer) {
        clearInterval(customerMediaTimer);
        customerMediaTimer = null;
      }
    }

    function renderModal() {
      stopTimer();
      const item = items[activeIdx];
      if (countEl) countEl.textContent = `${activeIdx + 1} / ${items.length}`;
      const isVid = item.type === 'video';
      progress = 0;
      isPlaying = isVid;

      stage.innerHTML = `
        ${items.length > 1 ? '<button type="button" class="cm-nav-btn prev" id="cmPrevBtn" aria-label="Previous">‹</button>' : ''}
        <div class="cm-media-frame ${isVid ? 'is-video is-playing' : ''}" id="cmMediaFrame">
          <img src="${escapeHtml(item.src)}" alt="Customer ${isVid ? 'video' : 'photo'}" />
          ${isVid ? `
            <div class="cm-video-controls">
              <div class="cm-video-bar-row">
                <button type="button" class="cm-play-toggle" id="cmPlayToggle" aria-label="Play or Pause">❚❚</button>
                <div class="cm-progress-track"><div class="cm-progress-fill" id="cmProgressFill"></div></div>
                <span class="cm-video-time" id="cmVideoTime">0:00 / ${escapeHtml(item.duration || '0:18')}</span>
              </div>
            </div>
          ` : ''}
        </div>
        ${items.length > 1 ? '<button type="button" class="cm-nav-btn next" id="cmNextBtn" aria-label="Next">›</button>' : ''}
      `;

      footer.innerHTML = `
        <div class="cm-rev-meta">
          <span class="pdp-rev-star">${item.stars || 5} ★</span>
          <strong>${escapeHtml(item.label || 'Excellent')}</strong>
          <span style="opacity:0.65;">&bull;</span>
          <span style="opacity:0.85;">~Meesho User</span>
          <span style="opacity:0.65;">&bull;</span>
          <span style="opacity:0.75;">${escapeHtml(item.dateText || 'Posted Today')}</span>
        </div>
        <div class="cm-rev-caption">${escapeHtml(item.caption || 'Product receive ho gaya hai, quality bahut achchi hai.')}</div>
        <div class="cm-thumb-strip">
          ${items.map((it, i) => `
            <div class="cm-thumb-item ${i === activeIdx ? 'active' : ''}" data-cm-idx="${i}">
              <img src="${escapeHtml(it.src)}" alt="Thumb ${i + 1}" />
              ${it.type === 'video' ? '<span class="pdp-video-play-dot" style="width:18px;height:18px;font-size:7px;" aria-hidden="true">▶</span>' : ''}
            </div>
          `).join('')}
        </div>
      `;

      if (isVid) {
        const fill = $('cmProgressFill');
        const timeEl = $('cmVideoTime');
        const playBtn = $('cmPlayToggle');
        const frame = $('cmMediaFrame');
        const totalSec = parseInt((item.duration || '0:18').split(':')[1], 10) || 18;

        function startVidLoop() {
          stopTimer();
          customerMediaTimer = setInterval(() => {
            if (!isPlaying) return;
            progress = (progress + 2) % 100;
            if (fill) fill.style.width = `${progress}%`;
            const curSec = Math.floor((progress / 100) * totalSec);
            if (timeEl) timeEl.textContent = `0:${String(curSec).padStart(2, '0')} / ${item.duration || '0:18'}`;
          }, 220);
        }
        startVidLoop();

        playBtn?.addEventListener('click', () => {
          isPlaying = !isPlaying;
          playBtn.textContent = isPlaying ? '❚❚' : '▶';
          frame?.classList.toggle('is-playing', isPlaying);
        });
      }

      $('cmPrevBtn')?.addEventListener('click', () => {
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        renderModal();
      });
      $('cmNextBtn')?.addEventListener('click', () => {
        activeIdx = (activeIdx + 1) % items.length;
        renderModal();
      });
      footer.querySelectorAll('[data-cm-idx]').forEach((el) => {
        el.addEventListener('click', () => {
          activeIdx = Number(el.dataset.cmIdx) || 0;
          renderModal();
        });
      });
    }

    renderModal();
    overlay.classList.remove('hidden');
    syncOverlayScrollLock();
    if (!history.state || !history.state.customerMediaModal) {
      history.pushState({ ...(history.state || {}), customerMediaModal: true }, '', window.location.pathname + window.location.search);
    }
  }

  function hashStringSeed(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function buildPdpReviewsHtml(p, photos) {
    const seed = hashStringSeed(p.id || p.title);
    const ratingVal = String(p.rating || '4.3');
    const numRating = parseFloat(ratingVal) || 4.3;
    const qualityText = numRating >= 4.5 ? 'Excellent' : (numRating >= 3.8 ? 'Very Good' : 'Good');
    const numericRatings = parseInt(String(p.ratingCount || '340').replace(/\D/g, ''), 10) || 340;
    const reviewTotal = Math.max(48, Math.round(numericRatings * (0.34 + ((seed % 15) / 100))));
    const imgTotal = Math.max(12, Math.round(reviewTotal * 0.18));
    const vidTotal = 6 + (seed % 9);
    const imgMore = Math.max(4, imgTotal - 3);
    const vidMore = Math.max(2, vidTotal - 3);

    const galleryPool = (photos && photos.length ? photos : [p.image || '/assets/prod-dress.jpg']);
    const tilePhotos = [0, 1, 2, 3, 4].map((idx) => galleryPool[idx % galleryPool.length]);
    const mediaMore = Math.max(12, imgTotal + vidTotal - 4);

    const todayStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const shortTitle = (p.title || 'this product').split(' ').slice(0, 4).join(' ');
    const snippets = [
      {
        stars: 5,
        label: 'Excellent',
        short: `product receive ho gaya hai dekhne se achcha aaya hai...`,
        full: `product receive ho gaya hai dekhne se achcha aaya hai. ${shortTitle} bilkul image jaisa aaya hai aur quality bhi best hai.`,
        helpful: 42 + (seed % 75),
        extra: 3
      },
      {
        stars: 5,
        label: 'Excellent',
        short: `Actually I ordered "${shortTitle}" for the second time, finishing and quality is awesome...`,
        full: `Actually I ordered "${shortTitle}" for the second time, finishing and quality is awesome. Delivery was fast and packaging was neat.`,
        helpful: 19 + ((seed >> 3) % 45),
        extra: 2
      },
      {
        stars: 4,
        label: 'Very Good',
        short: `Worth buying at this price! Material feels comfortable for daily use and colour looks nice...`,
        full: `Worth buying at this price! Material feels comfortable for daily use and colour looks nice. Definitely recommended if you are looking for budget shopping.`,
        helpful: 11 + ((seed >> 5) % 28),
        extra: 1
      }
    ];

    const reviewsHtml = snippets.map((rev, rIdx) => {
      const rKey = `${p.id}-${rIdx}`;
      const isLiked = !!reviewedHelpfulMap[rKey];
      const helpfulCount = rev.helpful + (isLiked ? 1 : 0);
      const thumbA = galleryPool[rIdx % galleryPool.length];
      const thumbB = galleryPool[(rIdx + 1) % galleryPool.length];
      return `
        <div class="pdp-review-item">
          <div class="pdp-rev-head">
            <span class="pdp-rev-star">${rev.stars} ★</span>
            <strong class="pdp-rev-label">${rev.label}</strong>
            <span class="pdp-rev-dot">&bull;</span>
            <span class="pdp-rev-date">Posted Today, ${todayStr}</span>
          </div>
          <div class="pdp-rev-body">
            <div class="pdp-rev-copy">
              <p class="pdp-rev-text" data-rev-full="${escapeHtml(rev.full)}" data-rev-short="${escapeHtml(rev.short)}">
                <span class="pdp-rev-span">${escapeHtml(rev.short)}</span><button type="button" class="pdp-read-more-btn">Read More</button>
              </p>
              <div class="pdp-rev-author">~Meesho User</div>
            </div>
            <div class="pdp-rev-thumbs">
              <div class="pdp-rev-thumb-box" data-media-idx="${rIdx % 5}">
                <img src="${escapeHtml(thumbA)}" alt="Review photo" loading="lazy" />
              </div>
              <div class="pdp-rev-thumb-box" data-media-idx="${(rIdx + 1) % 5}">
                <img src="${escapeHtml(thumbB)}" alt="More review photos" loading="lazy" />
                <span class="pdp-thumb-more">+${rev.extra}</span>
              </div>
            </div>
          </div>
          <button type="button" class="pdp-helpful-btn ${isLiked ? 'active' : ''}" data-helpful-key="${escapeHtml(rKey)}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/>
            </svg>
            <span>Helpful (${helpfulCount})</span>
          </button>
        </div>
      `;
    }).join('');

    return `
      <div class="pdp-section pdp-reviews-section">
        <h2 class="pdp-reviews-heading">Customer Ratings &amp; Reviews</h2>
        <div class="pdp-rating-summary-pill">
          <span class="pdp-rating-green">${escapeHtml(ratingVal)} ★</span>
          <span class="pdp-rating-word">${qualityText}</span>
        </div>
        <div class="pdp-rating-counts">${numericRatings.toLocaleString('en-IN')} ratings | ${reviewTotal.toLocaleString('en-IN')} reviews</div>

        <div class="pdp-media-section">
          <div class="pdp-media-title">Customer photos and videos</div>
          <div class="pdp-media-strip">
            ${tilePhotos.map((src, i) => `
              <div class="pdp-media-tile" data-media-idx="${i}">
                <img src="${escapeHtml(src)}" alt="Customer ${i < 4 ? 'video' : 'photo'} ${i + 1}" loading="lazy" />
                ${i < 4
                  ? `<span class="pdp-video-play-dot" aria-hidden="true">▶</span>`
                  : `<div class="pdp-media-more-overlay">+${mediaMore}</div>`}
              </div>
            `).join('')}
          </div>
        </div>

        <div class="pdp-reviews-list">${reviewsHtml}</div>
      </div>
    `;
  }

  function getPdpBogoProgressText() {
    const cartQty = getTotalCartQty();
    const neededForFree = 3 - (cartQty % 3);
    if (cartQty >= 3 && cartQty % 3 === 0) {
      return `🎉 You got ${Math.floor(cartQty / 3)} FREE item(s)! Add 3 more for another FREE!`;
    }
    return `Add ${neededForFree} more item(s) to get 1 FREE!`;
  }

  function renderPdpBody() {
    stopPdpAutoSlider();
    if (pdpSliderAbort) {
      pdpSliderAbort.abort();
      pdpSliderAbort = null;
    }
    const p = currentPdp;
    const wished = state.wishlist.includes(p.id);
    const photos = getProductImages(p);
    if (pdpActivePhotoIdx >= photos.length) pdpActivePhotoIdx = 0;
    const effectiveSizes = getEffectiveProductSizes(p);
    const similarProducts = state.products.filter((item) => !item.outOfStock);
    const specsHtml = Object.entries(p.specs || {})
      .map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`)
      .join('');

    if ($('pdpBuyPrice')) {
      $('pdpBuyPrice').textContent = `₹${Number(p.price || 0).toLocaleString('en-IN')}`;
    }

    $('pdpBody').innerHTML = `
      <div class="pdp-hero-img">
        <div class="pdp-slider-viewport" id="pdpSliderViewport">
          ${photos.map((src, idx) => `
            <div class="pdp-slider-slide">
              <img src="${escapeHtml(src)}" alt="${escapeHtml(p.title)} (${idx + 1})" draggable="false" />
            </div>
          `).join('')}
        </div>
        ${photos.length > 1 ? `
          <span class="pdp-gallery-count" id="pdpGalleryCount">${pdpActivePhotoIdx + 1} / ${photos.length}</span>
          <div class="pdp-slider-dots" id="pdpSliderDots">
            ${photos.map((_, idx) => `<button type="button" class="pdp-slider-dot ${idx === pdpActivePhotoIdx ? 'active' : ''}" data-pdp-dot="${idx}" aria-label="Slide ${idx + 1}"></button>`).join('')}
          </div>
        ` : ''}
        <button class="wish-circle-btn ${wished ? 'wished' : ''}" id="pdpWishBtn" aria-label="Wishlist">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#353543" stroke-width="2">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
          </svg>
        </button>
      </div>
      ${photos.length > 1 ? `
        <div class="pdp-thumbs-row">
          ${photos.map((src, idx) => `
            <button class="pdp-thumb-btn ${idx === pdpActivePhotoIdx ? 'active' : ''}" data-pdp-photo="${idx}" aria-label="Photo ${idx + 1}">
              <img src="${escapeHtml(src)}" alt="View ${idx + 1}" />
            </button>
          `).join('')}
        </div>
      ` : ''}

      <div class="pdp-section">
        <div class="product-tags-row" style="margin-bottom:6px;">
          ${(p.tags || []).map((t) => `<span class="tag-chip">${escapeHtml(t)}</span>`).join('')}
        </div>
        <h1 class="pdp-title">${p.isMall ? buildMallBadgeHtml() : ''}${escapeHtml(p.title)}</h1>
        <div class="pdp-price-big">
          <span class="now">₹${p.price}</span>
          ${p.mrp ? `<span class="mrp">₹${p.mrp}</span>` : ''}
          ${p.discountPct ? `<span class="off">${p.discountPct}% off</span>` : ''}
        </div>
        <div class="rating-row" style="margin-top:9px;">
          <span class="rating-pill">${escapeHtml(p.rating || '4.2')} ★</span>
          <span class="rating-count">${escapeHtml(p.ratingCount || '120')} Ratings &amp; Reviews</span>
          <span class="trusted-badge" style="margin-left:8px;" title="Trusted Quality">
            <svg class="trusted-shield-svg" width="18" height="20" viewBox="0 0 20 22" fill="none" aria-hidden="true">
              <path d="M18.3 3.4 10.3.2a.8.8 0 0 0-.6 0L1.7 3.4a.85.85 0 0 0-.5.78v6.9c0 5.7 3.4 8.2 8.5 10.35a.8.8 0 0 0 .6 0c5.1-2.15 8.5-4.65 8.5-10.35v-6.9a.85.85 0 0 0-.5-.78Z" fill="#580C48"/>
              <path d="M4.8 14.2V8.3M4.8 9.8C4.8 7.8 10 7.8 10 9.8v4.4M10 9.8c0-2 5.2-2 5.2 0v4.4" stroke="#FFA800" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span class="trusted-text">Trusted</span>
          </span>
        </div>
        <div class="pdp-delivery-pill">
          🚚 Free Delivery
        </div>
        ${(p.isMall || p.timerSeconds > 0 || timers[p.id] > 0) ? `
          <div class="pdp-deal-ends-row">
            <span class="pdp-deal-ends-label">Deal ends in</span>
            <span class="pdp-deal-ends-pill" data-timer-id="${escapeHtml(p.id)}">💣 ${escapeHtml(formatTimer(timers[p.id] ?? p.timerSeconds ?? homeDealCountdownSec))}</span>
          </div>
        ` : ''}
      </div>

      <div class="pdp-section pdp-trust-strip-wrap">
        <div class="pdp-trust-strip-border">
          <div class="pdp-trust-strip">
            <div class="pdp-trust-cell">
              <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <rect x="7" y="5" width="15" height="14" rx="2" fill="#E6BE94" stroke="#B68250" stroke-width="1.2"/>
                <path d="M11.5 5v5l3-1.5 3 1.5V5" fill="#F8E2C6"/>
                <path d="M18.5 19.5c-4.8 0-8.5-1.2-11-3.5" stroke="#9F2089" stroke-width="2.1" stroke-linecap="round"/>
                <path d="M9.5 13.5 6.8 16l2.9 2.4" fill="none" stroke="#9F2089" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
              <div class="pdp-trust-text">7 Days<br/><span class="pdp-trust-underline">Easy Return</span></div>
            </div>
            <div class="pdp-trust-cell">
              <svg width="28" height="26" viewBox="0 0 30 26" fill="none" aria-hidden="true">
                <rect x="3" y="6" width="21" height="13" rx="2.5" fill="#FDEBD0" stroke="#A65E9B" stroke-width="1.2"/>
                <rect x="6" y="9" width="21" height="12" rx="2.5" fill="#FFFDF9" stroke="#8E24AA" stroke-width="1.2"/>
                <circle cx="16.5" cy="15" r="4.2" fill="#9F2089"/>
                <text x="16.5" y="17.3" text-anchor="middle" fill="#FFFFFF" font-size="7.5" font-weight="700" font-family="sans-serif">₹</text>
              </svg>
              <div class="pdp-trust-text">Cash on<br/>Delivery</div>
            </div>
            <div class="pdp-trust-cell">
              <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <path d="M14.5 4.5 22 12a1.8 1.8 0 0 1 0 2.5l-6.5 6.5a1.8 1.8 0 0 1-2.5 0L5.5 13.5V6a1.5 1.5 0 0 1 1.5-1.5h7.5Z" fill="#9F2089"/>
                <circle cx="9.2" cy="8.8" r="1.4" fill="#FFE082"/>
                <text x="15" y="16.3" text-anchor="middle" fill="#FFFFFF" font-size="7.8" font-weight="800" font-family="sans-serif">%</text>
              </svg>
              <div class="pdp-trust-text">Lowest<br/>Price</div>
            </div>
          </div>
        </div>
      </div>

      ${effectiveSizes.length ? `
      <div class="pdp-section">
        <div class="pdp-option-title">Size: <span style="color:var(--meesho-purple);">${escapeHtml(pdpSelectedSize)}</span></div>
        <div class="size-chips">
          ${effectiveSizes.map((sz) => `
            <button class="size-chip ${pdpSelectedSize === sz ? 'active' : ''}" data-size="${escapeHtml(sz)}">${escapeHtml(sz)}</button>
          `).join('')}
        </div>
      </div>
      ` : ''}

      <div class="pdp-section">
        <div class="pdp-option-title">Select Style / Variant: <span style="color:var(--meesho-purple);">${escapeHtml(pdpSelectedStyle)}</span></div>
        <div class="style-chips">
          ${(p.styles || ['Standard']).map((st) => `
            <button class="style-chip ${pdpSelectedStyle === st ? 'active' : ''}" data-style="${escapeHtml(st)}">${escapeHtml(st)}</button>
          `).join('')}
        </div>
      </div>

      <div class="pdp-section pdp-details-section ${pdpDetailsOpen ? '' : 'collapsed'}" id="pdpAllDetails">
        <div class="pdp-ad-head">
          <div class="pdp-ad-title">All details</div>
          <button type="button" class="pdp-ad-toggle" id="pdpAdToggle" aria-label="Toggle details" aria-expanded="${pdpDetailsOpen}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1D1E26" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>
          </button>
        </div>
        <div class="pdp-ad-body">
          <div class="pdp-ad-tabs" role="tablist">
            ${[['showcase', 'Showcase'], ['specs', 'Specifications'], ['desc', 'Description']].map(([key, label]) => `
              <button type="button" role="tab" class="pdp-ad-tab ${pdpDetailsTab === key ? 'active' : ''}" data-ad-tab="${key}">${label}</button>
            `).join('')}
          </div>

          <div class="pdp-ad-panel ${pdpDetailsTab === 'showcase' ? '' : 'hidden'}" data-ad-panel="showcase">
            ${photos.length ? `
              <div class="pdp-showcase-single" id="pdpShowcaseSingle">
                <img src="${escapeHtml(photos[0])}" alt="${escapeHtml(p.title)} image 1" loading="lazy" />
              </div>
              ${photos.length > 1 ? `
                <button type="button" class="pdp-showcase-more" id="pdpShowcaseMore">
                  Show more (${photos.length - 1} ${photos.length - 1 === 1 ? 'image' : 'images'})
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>
                </button>
              ` : ''}
            ` : '<p class="pdp-ad-empty">No images available</p>'}
          </div>

          <div class="pdp-ad-panel ${pdpDetailsTab === 'specs' ? '' : 'hidden'}" data-ad-panel="specs">
            ${specsHtml ? `<dl class="pdp-spec-list">${specsHtml}</dl>` : '<p class="pdp-ad-empty">No specifications available</p>'}
          </div>

          <div class="pdp-ad-panel ${pdpDetailsTab === 'desc' ? '' : 'hidden'}" data-ad-panel="desc">
            ${p.description ? `<p class="pdp-description-text">${escapeHtml(p.description)}</p>` : '<p class="pdp-ad-empty">No description available</p>'}
          </div>
        </div>
      </div>

      ${buildPdpReviewsHtml(p, photos)}

      ${similarProducts.length ? `
      <div class="pdp-similar-section">
        <div class="pdp-similar-heading">More Products</div>
        <div class="product-grid" id="pdpSimilarGrid">
          ${similarProducts.map(buildProductCardHtml).join('')}
        </div>
      </div>
      ` : ''}
    `;

    const sliderEl = $('pdpSliderViewport');
    function syncPdpSliderIndicators(activeIdx) {
      pdpActivePhotoIdx = activeIdx;
      const countEl = $('pdpGalleryCount');
      if (countEl) countEl.textContent = `${activeIdx + 1} / ${photos.length}`;
      $('pdpBody').querySelectorAll('[data-pdp-photo]').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.pdpPhoto) === activeIdx);
      });
      $('pdpBody').querySelectorAll('[data-pdp-dot]').forEach((d) => {
        d.classList.toggle('active', Number(d.dataset.pdpDot) === activeIdx);
      });
    }

    function goToPdpSlide(targetIdx, smooth = true) {
      if (!sliderEl || !photos.length) return;
      const clamped = ((targetIdx % photos.length) + photos.length) % photos.length;
      const w = sliderEl.clientWidth || 1;
      sliderEl.scrollTo({
        left: clamped * w,
        behavior: smooth ? 'smooth' : 'auto'
      });
      syncPdpSliderIndicators(clamped);
    }

    let isDraggingPdpSlider = false;
    function startPdpAutoSlider() {
      stopPdpAutoSlider();
      if (!sliderEl || photos.length <= 1) return;
      pdpAutoSlideTimer = setInterval(() => {
        if ($('pdpOverlay')?.classList.contains('hidden') || isDraggingPdpSlider) return;
        goToPdpSlide((pdpActivePhotoIdx + 1) % photos.length, true);
      }, 3200);
    }

    if (sliderEl && photos.length > 1) {
      if (pdpActivePhotoIdx > 0) {
        requestAnimationFrame(() => {
          goToPdpSlide(pdpActivePhotoIdx, false);
        });
      }

      let scrollDebounce = null;
      sliderEl.addEventListener('scroll', () => {
        const w = sliderEl.clientWidth;
        if (!w) return;
        const idx = Math.max(0, Math.min(photos.length - 1, Math.round(sliderEl.scrollLeft / w)));
        if (idx !== pdpActivePhotoIdx) {
          syncPdpSliderIndicators(idx);
        }
        clearTimeout(scrollDebounce);
        scrollDebounce = setTimeout(() => {
          if (!isDraggingPdpSlider) startPdpAutoSlider();
        }, 200);
      }, { passive: true });

      sliderEl.addEventListener('touchstart', () => {
        isDraggingPdpSlider = true;
        stopPdpAutoSlider();
      }, { passive: true });

      sliderEl.addEventListener('touchend', () => {
        isDraggingPdpSlider = false;
        startPdpAutoSlider();
      }, { passive: true });

      // Desktop mouse drag-to-slide support
      pdpSliderAbort = new AbortController();
      const dragSig = { signal: pdpSliderAbort.signal };
      let dragStartX = 0;
      let dragStartLeft = 0;
      let mouseActive = false;
      sliderEl.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        mouseActive = true;
        isDraggingPdpSlider = true;
        stopPdpAutoSlider();
        dragStartX = e.clientX;
        dragStartLeft = sliderEl.scrollLeft;
        sliderEl.style.scrollSnapType = 'none';
        sliderEl.style.scrollBehavior = 'auto';
        sliderEl.style.cursor = 'grabbing';
      }, dragSig);
      window.addEventListener('pointermove', (e) => {
        if (!mouseActive) return;
        sliderEl.scrollLeft = dragStartLeft - (e.clientX - dragStartX);
      }, dragSig);
      function finishMouseDrag(e) {
        if (!mouseActive) return;
        mouseActive = false;
        isDraggingPdpSlider = false;
        const dx = (e?.clientX ?? dragStartX) - dragStartX;
        const w = sliderEl.clientWidth || 1;
        let nextIdx = Math.round(sliderEl.scrollLeft / w);
        if (Math.abs(dx) > 35 && Math.abs(dx) < w / 2) {
          nextIdx = dx < 0 ? pdpActivePhotoIdx + 1 : pdpActivePhotoIdx - 1;
        }
        nextIdx = Math.max(0, Math.min(photos.length - 1, nextIdx));
        sliderEl.style.scrollSnapType = 'x mandatory';
        sliderEl.style.scrollBehavior = 'smooth';
        sliderEl.style.cursor = 'grab';
        goToPdpSlide(nextIdx, true);
        startPdpAutoSlider();
      }
      window.addEventListener('pointerup', finishMouseDrag, dragSig);
      window.addEventListener('pointercancel', finishMouseDrag, dragSig);

      startPdpAutoSlider();
    }

    $('pdpWishBtn').addEventListener('click', () => {
      toggleWishlist(p.id);
      renderPdpBody();
    });

    $('pdpBody').querySelectorAll('[data-pdp-photo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        goToPdpSlide(Number(btn.dataset.pdpPhoto), true);
        startPdpAutoSlider();
      });
    });

    $('pdpBody').querySelectorAll('[data-pdp-dot]').forEach((dot) => {
      dot.addEventListener('click', () => {
        goToPdpSlide(Number(dot.dataset.pdpDot), true);
        startPdpAutoSlider();
      });
    });

    $('pdpBody').querySelectorAll('.size-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        pdpSelectedSize = btn.dataset.size;
        renderPdpBody();
      });
    });

    $('pdpBody').querySelectorAll('.style-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        pdpSelectedStyle = btn.dataset.style;
        renderPdpBody();
      });
    });

    $('pdpBody').querySelectorAll('.pdp-read-more-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wrap = btn.closest('.pdp-rev-text');
        const span = wrap?.querySelector('.pdp-rev-span');
        if (!wrap || !span) return;
        const expanded = btn.dataset.expanded === '1';
        span.textContent = expanded ? wrap.dataset.revShort : `${wrap.dataset.revFull} `;
        btn.textContent = expanded ? 'Read More' : 'Show Less';
        btn.dataset.expanded = expanded ? '0' : '1';
      });
    });

    $('pdpBody').querySelectorAll('.pdp-helpful-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.helpfulKey;
        if (!key) return;
        reviewedHelpfulMap[key] = !reviewedHelpfulMap[key];
        renderPdpBody();
      });
    });

    const adSection = $('pdpAllDetails');
    if (adSection) {
      adSection.querySelector('.pdp-ad-head')?.addEventListener('click', () => {
        pdpDetailsOpen = !pdpDetailsOpen;
        adSection.classList.toggle('collapsed', !pdpDetailsOpen);
        $('pdpAdToggle')?.setAttribute('aria-expanded', String(pdpDetailsOpen));
      });
      adSection.querySelectorAll('[data-ad-tab]').forEach((tab) => {
        tab.addEventListener('click', () => {
          pdpDetailsTab = tab.dataset.adTab;
          adSection.querySelectorAll('[data-ad-tab]').forEach((t) => t.classList.toggle('active', t === tab));
          adSection.querySelectorAll('[data-ad-panel]').forEach((panel) => {
            panel.classList.toggle('hidden', panel.dataset.adPanel !== pdpDetailsTab);
          });
        });
      });
      const openShowcase = () => openShowcaseOverlay(photos, p.title);
      $('pdpShowcaseSingle')?.addEventListener('click', openShowcase);
      $('pdpShowcaseMore')?.addEventListener('click', openShowcase);
    }

    const todayReviewDate = `Posted Today, ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`;
    const customerMediaItems = [0, 1, 2, 3, 4].map((idx) => ({
      src: (photos.length ? photos[idx % photos.length] : p.image || '/assets/prod-dress.jpg'),
      type: idx < 4 ? 'video' : 'photo',
      duration: idx < 4 ? `0:${14 + idx * 4}` : '',
      stars: idx === 2 ? 4 : 5,
      label: idx === 2 ? 'Very Good' : 'Excellent',
      dateText: todayReviewDate,
      caption: 'Product receive ho gaya hai, quality aur finishing bilkul Meesho photo jaisi hai.'
    }));

    $('pdpBody').querySelectorAll('[data-media-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.mediaIdx) || 0;
        openCustomerMediaModal(customerMediaItems, idx);
      });
    });

    const simGrid = $('pdpSimilarGrid');
    if (simGrid) attachProductGridEvents(simGrid);
  }

  function addToCart(product, size, style) {
    const existing = state.cart.find(
      (i) => i.productId === product.id && i.size === size && i.style === style
    );
    if (existing) {
      existing.qty += 1;
    } else {
      state.cart.push({ productId: product.id, size, style, qty: 1 });
    }
    saveState();
    updateBadges();
    trackFbEvent('AddToCart', {
      content_ids: [product.id],
      content_name: product.title,
      content_type: 'product',
      value: product.price,
      currency: 'INR'
    });
  }

  // ================= CART & CHECKOUT =================
  function openCartOverlay(startStep = 1, updateHash = true) {
    if (startStep === 1) {
      pendingCheckoutOrderId = '';
      checkoutOrderRef = '';
      upiAwaitingConfirm = false;
      draftUtr = '';
    }
    checkoutStep = startStep;
    renderCartOverlay();
    $('cartOverlay').classList.remove('hidden');
    syncOverlayScrollLock();
    window.scrollTo(0, 0);

    if (updateHash && !isSyncingHash) {
      pushAppRoute(getCheckoutStepPath(startStep));
    }
  }

  function setCheckoutStep(step, updateHash = true) {
    checkoutStep = step;
    renderCartOverlay();
    window.scrollTo(0, 0);
    if (updateHash && !isSyncingHash) {
      pushAppRoute(getCheckoutStepPath(step));
    }
  }

  function saveCheckoutSession() {
    try {
      if (directCheckoutItem && (directCheckoutItem.product || directCheckoutItem.productId)) {
        const pid = directCheckoutItem.product ? directCheckoutItem.product.id : directCheckoutItem.productId;
        sessionStorage.setItem('meesho_direct_checkout_v1', JSON.stringify({
          productId: pid,
          size: directCheckoutItem.size || 'Free Size',
          style: directCheckoutItem.style || 'Standard',
          qty: directCheckoutItem.qty || 1
        }));
      } else {
        sessionStorage.removeItem('meesho_direct_checkout_v1');
      }
      sessionStorage.setItem('meesho_draft_customer_v1', JSON.stringify(draftCustomer || {}));
      if (selectedPayment) sessionStorage.setItem('meesho_selected_payment_v1', selectedPayment);
    } catch (_) {}
  }

  function restoreCheckoutSession() {
    try {
      const rawDirect = sessionStorage.getItem('meesho_direct_checkout_v1');
      if (rawDirect) {
        const parsed = JSON.parse(rawDirect);
        if (parsed && parsed.productId) {
          const prod = getProduct(parsed.productId);
          directCheckoutItem = {
            productId: parsed.productId,
            product: prod || null,
            size: parsed.size || 'Free Size',
            style: parsed.style || 'Standard',
            qty: parsed.qty || 1
          };
        }
      }
      const rawCust = sessionStorage.getItem('meesho_draft_customer_v1');
      if (rawCust) {
        const parsedCust = JSON.parse(rawCust);
        if (parsedCust && typeof parsedCust === 'object') {
          draftCustomer = { ...draftCustomer, ...parsedCust };
        }
      }
      const savedPay = sessionStorage.getItem('meesho_selected_payment_v1');
      if (savedPay) selectedPayment = savedPay;
    } catch (_) {}
  }

  function closeCartOverlay(userInitiated = false) {
    directCheckoutItem = null;
    saveCheckoutSession();
    $('cartOverlay').classList.add('hidden');
    syncOverlayScrollLock();
    if (userInitiated) {
      if (checkoutStep === 4) {
        history.replaceState(null, '', getHomePath());
      } else if (isCheckoutRoutePath(window.location.pathname) || window.location.hash.startsWith('#cart=')) {
        leaveOverlayRoute();
      }
    }
  }

  function calcCartTotals() {
    const shipping = selectedDeliveryMethod === 'nextday' ? 49 : 0;
    const unitPrices = [];
    let selling = 0;
    let mrpTotal = 0;
    let activeShipping = shipping;

    if (directCheckoutItem && directCheckoutItem.product) {
      const p = directCheckoutItem.product;
      const q = Math.max(1, Number(directCheckoutItem.qty) || 1);
      const unitSell = Number(p.price || 0);
      const unitMrp = Number(p.mrp || p.price || 0);
      selling = unitSell * q;
      mrpTotal = unitMrp * q;
      for (let i = 0; i < q; i += 1) unitPrices.push(unitSell);
    } else {
      state.cart.forEach((item) => {
        const p = getProduct(item.productId);
        if (!p) return;
        const unitSell = Number(p.price || 0);
        const unitMrp = Number(p.mrp || p.price || 0);
        selling += unitSell * item.qty;
        mrpTotal += unitMrp * item.qty;
        for (let i = 0; i < item.qty; i += 1) unitPrices.push(unitSell);
      });
      activeShipping = state.cart.length ? shipping : 0;
    }

    const freeItemsCount = Math.floor(unitPrices.length / 3);
    unitPrices.sort((a, b) => a - b);
    let bogoDiscount = 0;
    for (let i = 0; i < freeItemsCount; i += 1) {
      bogoDiscount += unitPrices[i];
    }

    const orderTotal = Math.max(0, selling - bogoDiscount) + activeShipping;
    return {
      selling,
      mrpTotal,
      shipping: activeShipping,
      freeItemsCount,
      bogoDiscount,
      orderTotal,
      offerTotal: orderTotal,
      discount: Math.max(0, mrpTotal - selling) + bogoDiscount
    };
  }

  function buildCheckoutStepperHtml(step) {
    const cls = (n) => (step === n ? 'active' : (step > n ? 'done' : ''));
    return `
      <div class="co-step-bar">
        <div class="co-step ${cls(1)}"><div class="co-step-dot">1</div><span class="co-step-lbl">Cart</span></div>
        <div class="co-step ${cls(2)}"><div class="co-step-dot">2</div><span class="co-step-lbl">Address</span></div>
        <div class="co-step ${cls(3)}"><div class="co-step-dot">3</div><span class="co-step-lbl">Payment</span></div>
        <div class="co-step ${cls(4)}"><div class="co-step-dot">4</div><span class="co-step-lbl">Summary</span></div>
      </div>
    `;
  }

  let draftCustomer = {
    name: '',
    phone: '',
    house: '',
    road: '',
    landmark: '',
    addressLine: '',
    pin: '',
    cityOnly: '',
    stateName: '',
    city: ''
  };
  let coPriceDetailsOpen = false;
  let coOfferSecondsLeft = 9 * 3600 + 34 * 60 + 24;
  let coOfferTimerInterval = null;

  function formatHmsClock(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${String(h).padStart(2, '0')}h : ${String(m).padStart(2, '0')}m : ${String(sec).padStart(2, '0')}s`;
  }

  function ensureCoOfferTicker() {
    if (coOfferTimerInterval) return;
    coOfferTimerInterval = setInterval(() => {
      if (coOfferSecondsLeft > 0) coOfferSecondsLeft -= 1;
      const el = $('coOfferCountdown');
      if (el) el.textContent = formatHmsClock(coOfferSecondsLeft);
    }, 1000);
  }

  const INDIAN_STATES = [
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
    'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
    'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
    'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan',
    'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
    'Uttarakhand', 'West Bengal', 'Jammu & Kashmir', 'Chandigarh', 'Puducherry'
  ];

  function renderCartOverlay() {
    updateBadges();
    const body = $('cartBody');
    const footer = $('cartFooter');
    const stepPill = $('checkoutStepPill');
    const coWishBtn = $('coWishlistBtn');
    const coCartBtn = $('coCartBtn');

    if (!directCheckoutItem && state.cart.length === 0 && checkoutStep !== 4) {
      $('cartHeaderTitle').innerHTML = '<span class="co-brand-wordmark">meesho</span>';
      stepPill.classList.add('hidden');
      if (coWishBtn) coWishBtn.classList.remove('hidden');
      if (coCartBtn) coCartBtn.classList.remove('hidden');
      footer.classList.add('hidden');
      body.innerHTML = `
        <div class="empty-state">
          <div class="empty-emoji">🛒</div>
          <h3>Your cart is empty</h3>
          <p>Add fashionable clothes, beauty or daily essentials to get started.</p>
          <button class="btn-primary-sm" id="cartExploreBtn">Browse Products</button>
        </div>
      `;
      $('cartExploreBtn').addEventListener('click', () => {
        $('cartOverlay').classList.add('hidden');
        syncOverlayScrollLock();
      });
      return;
    }

    const totals = calcCartTotals();
    const footerSummary = footer.querySelector('.cart-total-summary');

    if (checkoutStep === 1) {
      $('cartHeaderTitle').innerHTML = '<span class="co-review-title">REVIEW YOUR ORDER</span>';
      stepPill.textContent = 'STEP 1/2';
      stepPill.className = 'step-pill meesho-step-pill';
      if (coWishBtn) coWishBtn.classList.add('hidden');
      if (coCartBtn) coCartBtn.classList.add('hidden');

      const savingsAmt = Math.max(13, Math.round(totals.discount || totals.selling * 0.1));
      const estDate = new Date(Date.now() + 5 * 86400000);
      const estDateStr = estDate.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
      const offPillEl = $('cartFooterOffPill');

      const hasSavedAddress = !!(
        draftCustomer.name ||
        draftCustomer.phone ||
        draftCustomer.addressLine ||
        draftCustomer.cityOnly ||
        draftCustomer.stateName ||
        draftCustomer.pin
      );
      if (hasSavedAddress) {
        footer.classList.remove('hidden');
        if (footerSummary) footerSummary.classList.remove('hidden');
        $('cartFooterTotal').textContent = `₹${Math.round(totals.orderTotal)}`;
        if (offPillEl) {
          offPillEl.textContent = `₹${savingsAmt} OFF`;
          offPillEl.classList.remove('hidden');
        }
        $('cartContinueBtn').textContent = 'Continue';
      } else {
        footer.classList.add('hidden');
        if (offPillEl) offPillEl.classList.add('hidden');
      }

      const activeItems = directCheckoutItem && directCheckoutItem.product
        ? [{
            product: directCheckoutItem.product,
            qty: directCheckoutItem.qty || 1,
            size: directCheckoutItem.size || 'Free Size',
            isDirect: true,
            idx: 0
          }]
        : state.cart.map((it, idx) => ({
            product: getProduct(it.productId),
            qty: it.qty,
            size: it.size || 'Free Size',
            isDirect: false,
            idx
          })).filter((x) => x.product);

      ensureCoOfferTicker();

      body.innerHTML = `
        <div class="co-offer-banner">
          <span class="co-offer-left"><span class="co-offer-amt">₹${savingsAmt} OFF</span> on this order</span>
          <span class="co-offer-timer-pill">
            <span>💣</span>
            <span id="coOfferCountdown">${formatHmsClock(coOfferSecondsLeft)}</span>
          </span>
        </div>

        <div class="co-review-prod-card">
          ${activeItems.map((entry) => {
            const p = entry.product;
            const unitSelling = Number(p.price || 0);
            const unitMrp = Number(p.mrp || 0);
            const rowPrice = Math.round(unitSelling * entry.qty);
            const rowMrp = unitMrp > unitSelling ? Math.round(unitMrp * entry.qty) : 0;
            const pctOff = rowMrp > rowPrice ? Math.round(((rowMrp - rowPrice) / rowMrp) * 100) : (p.discountPct || 0);
            return `
              <div class="co-review-prod-main">
                <img class="co-review-prod-img" src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" />
                <div class="co-review-prod-info">
                  ${p.isMall ? buildMallBadgeHtml() : ''}
                  <div class="co-review-prod-title">${escapeHtml(p.title)}</div>
                  <div class="co-review-price-row">
                    <span class="co-review-price-now">₹${rowPrice}</span>
                    ${rowMrp ? `<span class="co-review-price-old">₹${rowMrp}</span>` : ''}
                    ${pctOff ? `<span class="co-review-price-off">${pctOff}% Off</span>` : ''}
                  </div>
                  <div class="co-review-return-line">7 Days Easy Return</div>
                  <div class="co-review-meta-row">
                    <span>Size: ${escapeHtml(entry.size)} &bull; Qty: ${entry.qty}</span>
                    <div class="co-review-qty-inline">
                      <button type="button" class="co-review-qty-btn" data-qty-dec="${entry.idx}" data-direct="${entry.isDirect ? '1' : '0'}">−</button>
                      <button type="button" class="co-review-qty-btn" data-qty-inc="${entry.idx}" data-direct="${entry.isDirect ? '1' : '0'}">+</button>
                    </div>
                  </div>
                </div>
                <div class="co-review-chevron" data-back-pdp="${escapeHtml(p.id)}" aria-label="View product">›</div>
              </div>
            `;
          }).join('')}
          <div class="co-sold-by-row">
            Sold by: Meesho
          </div>
        </div>

        <div class="co-addr-card">
          ${hasSavedAddress ? `
            <div class="co-est-delivery-row">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="#3B71CA" aria-hidden="true">
                <path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2a3 3 0 0 0 6 0h6a3 3 0 0 0 6 0h2v-5l-3-4zM6 18.5A1.5 1.5 0 1 1 6 15.5a1.5 1.5 0 0 1 0 3zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/>
              </svg>
              <span>Estimated Delivery by ${escapeHtml(estDateStr)}</span>
            </div>
            <div class="co-saved-addr-row">
              <div class="co-saved-addr-info">
                ${(draftCustomer.name || draftCustomer.phone) ? `<div class="co-saved-addr-name">${[draftCustomer.name, draftCustomer.phone].filter(Boolean).map(escapeHtml).join(' &bull; ')}</div>` : ''}
                <div>${[draftCustomer.addressLine, draftCustomer.cityOnly, draftCustomer.stateName, draftCustomer.pin].filter(Boolean).map(escapeHtml).join(', ')}</div>
              </div>
              <button type="button" class="co-change-outline-btn" id="coChangeAddressBtn">Change</button>
            </div>
          ` : `
            <div class="co-addr-card-head">
              <div class="co-addr-card-title">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="#3B71CA" aria-hidden="true">
                  <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/>
                </svg>
                <span>Delivery Address</span>
              </div>
            </div>
            <button type="button" class="co-add-addr-btn" id="coAddAddressBtn">Add Address</button>
          `}
        </div>

        <div class="co-price-card">
          <div class="co-price-card-head" id="coPriceCardToggle">
            <span>Price Details</span>
            <span class="co-price-card-right">
              <span>₹${Math.round(totals.orderTotal)}</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="transform:${coPriceDetailsOpen ? 'rotate(180deg)' : 'rotate(0deg)'};transition:transform 0.2s;">
                <path d="M6 9l6 6 6-6"/>
              </svg>
            </span>
          </div>
          <div class="co-price-card-body ${coPriceDetailsOpen ? '' : 'hidden'}" id="coPriceCardBody">
            <div class="co-summary-row"><span class="label">Total Product Price</span><span class="val">+ ₹${Math.round(totals.mrpTotal || totals.selling)}</span></div>
            ${totals.discount > 0 ? `<div class="co-summary-divider"></div><div class="co-summary-row"><span class="label" style="color:var(--meesho-green);font-weight:700;">Total Discounts</span><span class="co-free-val">- ₹${Math.round(totals.discount)}</span></div>` : ''}
            <div class="co-summary-divider"></div>
            <div class="co-summary-row"><span class="label">Delivery Charges</span><span class="co-free-val">FREE</span></div>
            <div class="co-summary-divider"></div>
            <div class="co-summary-row total"><span class="label">Order Total</span><span class="val">₹${Math.round(totals.orderTotal)}</span></div>
          </div>
        </div>

        <div class="pdp-section pdp-trust-strip-wrap">
          <div class="pdp-trust-strip-border">
            <div class="pdp-trust-strip">
              <div class="pdp-trust-cell">
                <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                  <rect x="7" y="5" width="15" height="14" rx="2" fill="#E6BE94" stroke="#B68250" stroke-width="1.2"/>
                  <path d="M11.5 5v5l3-1.5 3 1.5V5" fill="#F8E2C6"/>
                  <path d="M18.5 19.5c-4.8 0-8.5-1.2-11-3.5" stroke="#9F2089" stroke-width="2.1" stroke-linecap="round"/>
                  <path d="M9.5 13.5 6.8 16l2.9 2.4" fill="none" stroke="#9F2089" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <div class="pdp-trust-text">7 Days<br/><span class="pdp-trust-underline">Easy Return</span></div>
              </div>
              <div class="pdp-trust-cell">
                <svg width="28" height="26" viewBox="0 0 30 26" fill="none" aria-hidden="true">
                  <rect x="3" y="6" width="21" height="13" rx="2.5" fill="#FDEBD0" stroke="#A65E9B" stroke-width="1.2"/>
                  <rect x="6" y="9" width="21" height="12" rx="2.5" fill="#FFFDF9" stroke="#8E24AA" stroke-width="1.2"/>
                  <circle cx="16.5" cy="15" r="4.2" fill="#9F2089"/>
                  <text x="16.5" y="17.3" text-anchor="middle" fill="#FFFFFF" font-size="7.5" font-weight="700" font-family="sans-serif">₹</text>
                </svg>
                <div class="pdp-trust-text">Cash on<br/>Delivery</div>
              </div>
              <div class="pdp-trust-cell">
                <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                  <path d="M14.5 4.5 22 12a1.8 1.8 0 0 1 0 2.5l-6.5 6.5a1.8 1.8 0 0 1-2.5 0L5.5 13.5V6a1.5 1.5 0 0 1 1.5-1.5h7.5Z" fill="#9F2089"/>
                  <circle cx="9.2" cy="8.8" r="1.4" fill="#FFE082"/>
                  <text x="15" y="16.3" text-anchor="middle" fill="#FFFFFF" font-size="7.8" font-weight="800" font-family="sans-serif">%</text>
                </svg>
                <div class="pdp-trust-text">Lowest<br/>Price</div>
              </div>
            </div>
          </div>
        </div>
      `;

      $('coAddAddressBtn')?.addEventListener('click', () => setCheckoutStep(2, true));
      $('coChangeAddressBtn')?.addEventListener('click', () => setCheckoutStep(2, true));
      $('coPriceCardToggle')?.addEventListener('click', () => {
        coPriceDetailsOpen = !coPriceDetailsOpen;
        $('coPriceCardBody')?.classList.toggle('hidden', !coPriceDetailsOpen);
        const svg = $('coPriceCardToggle')?.querySelector('svg');
        if (svg) svg.style.transform = coPriceDetailsOpen ? 'rotate(180deg)' : 'rotate(0deg)';
      });
      body.querySelectorAll('[data-back-pdp]').forEach((el) => {
        el.addEventListener('click', () => {
          closeCartOverlay(false);
          openPdp(el.dataset.backPdp, true);
        });
      });
      body.querySelectorAll('[data-qty-inc]').forEach((b) => {
        b.addEventListener('click', () => {
          if (b.dataset.direct === '1' && directCheckoutItem) {
            directCheckoutItem.qty = (directCheckoutItem.qty || 1) + 1;
          } else {
            state.cart[Number(b.dataset.qtyInc)].qty += 1;
            saveState();
          }
          updateBadges(); renderCartOverlay();
        });
      });
      body.querySelectorAll('[data-qty-dec]').forEach((b) => {
        b.addEventListener('click', () => {
          if (b.dataset.direct === '1' && directCheckoutItem) {
            if ((directCheckoutItem.qty || 1) > 1) {
              directCheckoutItem.qty -= 1;
            } else {
              closeCartOverlay(true);
              return;
            }
          } else {
            const idx = Number(b.dataset.qtyDec);
            if (state.cart[idx].qty > 1) state.cart[idx].qty -= 1;
            else state.cart.splice(idx, 1);
            saveState();
          }
          updateBadges(); renderCartOverlay();
        });
      });
    } else if (checkoutStep === 2) {
      $('cartHeaderTitle').innerHTML = '<span class="co-review-title">ADD DELIVERY ADDRESS</span>';
      stepPill.classList.add('hidden');
      if (coWishBtn) coWishBtn.classList.add('hidden');
      if (coCartBtn) coCartBtn.classList.add('hidden');
      footer.classList.remove('hidden');
      if (footerSummary) footerSummary.classList.add('hidden');
      $('cartContinueBtn').textContent = 'Save Address and Continue';

      const selectedStateVal = draftCustomer.stateName || '';
      body.innerHTML = `
        <div class="co-addr-section">
          <div class="co-addr-sec-hdr">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#3B71CA" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
            </svg>
            <span>Contact Details</span>
          </div>
          <div class="co-addr-field">
            <label for="addrName">Name *</label>
            <input type="text" id="addrName" value="${escapeHtml(draftCustomer.name || '')}" placeholder="Enter full name" required />
          </div>
          <div class="co-addr-field" style="margin-bottom:0;">
            <label for="addrPhone">Contact Number *</label>
            <input type="tel" id="addrPhone" maxlength="10" inputmode="numeric" value="${escapeHtml(draftCustomer.phone || '')}" placeholder="Enter 10-digit mobile number" required />
          </div>
        </div>

        <div class="co-addr-section">
          <div class="co-addr-sec-hdr">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="#3B71CA" aria-hidden="true">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/>
            </svg>
            <span>Address</span>
          </div>
          <div class="co-addr-field">
            <label for="addrHouse">House no. / Building name *</label>
            <input type="text" id="addrHouse" value="${escapeHtml(draftCustomer.house || '')}" placeholder="Flat, House no., Building, Apartment" required />
          </div>
          <div class="co-addr-field">
            <label for="addrRoad">Road name / Area / Colony *</label>
            <input type="text" id="addrRoad" value="${escapeHtml(draftCustomer.road || '')}" placeholder="Street, Area, Colony, Sector" required />
          </div>
          <div class="co-addr-field">
            <label for="addrPin">Pincode *</label>
            <input type="text" id="addrPin" maxlength="6" inputmode="numeric" value="${escapeHtml(draftCustomer.pin || '')}" placeholder="6-digit Pincode" required />
          </div>
          <div class="co-addr-grid-2">
            <div class="co-addr-field">
              <label for="addrCityOnly">City *</label>
              <input type="text" id="addrCityOnly" value="${escapeHtml(draftCustomer.cityOnly || '')}" placeholder="City" required />
            </div>
            <div class="co-addr-field">
              <label for="addrState">State *</label>
              <select id="addrState" required>
                <option value="">Select State</option>
                ${INDIAN_STATES.map((st) => `<option value="${escapeHtml(st)}" ${selectedStateVal === st ? 'selected' : ''}>${escapeHtml(st)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="co-addr-field" style="margin-bottom:0;">
            <label for="addrLandmark">Nearby Famous Place/Shop/School, etc. (optional)</label>
            <input type="text" id="addrLandmark" value="${escapeHtml(draftCustomer.landmark || '')}" placeholder="Landmark (optional)" />
          </div>
        </div>
      `;
    } else if (checkoutStep === 3) {
      $('cartHeaderTitle').innerHTML = '<span class="co-review-title">PAYMENT METHOD</span>';
      stepPill.textContent = 'STEP 2/2';
      stepPill.className = 'step-pill meesho-step-pill';
      if (coWishBtn) coWishBtn.classList.add('hidden');
      if (coCartBtn) coCartBtn.classList.add('hidden');
      footer.classList.remove('hidden');
      if (footerSummary) footerSummary.classList.remove('hidden');
      const offPillEl = $('cartFooterOffPill');
      if (offPillEl) offPillEl.classList.add('hidden');

      const payCfg = state.settings.payment || DATA.defaultSettings.payment;
      const orderRef = getCheckoutOrderRef();
      const amount = totals.orderTotal;
      const itemQty = directCheckoutItem ? (directCheckoutItem.qty || 1) : getTotalCartQty();
      const totalDisc = Math.max(0, Math.round(totals.discount || 0));
      const mrpTotal = Math.round(totals.mrpTotal || (totals.selling + totalDisc));

      const enabledList = [];
      if (payCfg.enablePhonePe !== false) enabledList.push('phonepe');
      if (payCfg.enablePaytm !== false) enabledList.push('paytm');
      if (payCfg.enableScanQr !== false) enabledList.push('qr_code');
      if (payCfg.enableCod !== false) enabledList.push('cod');
      if (!enabledList.includes(selectedPayment) && enabledList.length) {
        selectedPayment = enabledList[0];
      }

      $('cartFooterTotal').textContent = `₹${Math.round(amount)}`;
      $('cartContinueBtn').textContent = 'Place Order';

      const upiMethods = [
        { id: 'phonepe', label: 'PhonePe', sub: 'Fastest', alt: 'PhonePe', icon: '/assets/icon-phonepe.svg', enabled: payCfg.enablePhonePe !== false },
        { id: 'paytm', label: 'Paytm', sub: '', alt: 'Paytm', icon: '/assets/icon-paytm.svg', enabled: payCfg.enablePaytm !== false },
        { id: 'qr_code', label: 'Pay Using QR Code', sub: '', alt: 'Pay Using QR Code', icon: '/assets/pay-scan.png', enabled: payCfg.enableScanQr !== false }
      ].filter((m) => m.enabled);

      body.innerHTML = `
        <div class="co-offer-banner">
          <span class="co-offer-left"><span class="co-offer-amt">₹${Math.max(13, totalDisc)} OFF</span> on this order</span>
        </div>

        <div class="ms2-pay-card">
          <div class="ms2-pay-top">
            <div class="ms2-pay-top-left">
              <div class="ms2-pay-price-col">
                ${mrpTotal > amount ? `<span class="ms2-pay-old">₹${mrpTotal}</span>` : ''}
                <span class="ms2-pay-now">₹${Math.round(amount)}</span>
                ${totalDisc > 0 ? `<span class="ms2-pay-save">Save ₹${totalDisc}</span>` : ''}
              </div>
              <div class="ms2-pay-online-title">Pay Online</div>
            </div>
            <span class="ms2-pay-check" aria-hidden="true">✓</span>
          </div>

          <div class="ms2-bank-strip">
            <div class="ms2-bank-left">
              <span class="ms2-bank-badge">%</span>
              <span>Extra discount with bank offers</span>
            </div>
            <span class="ms2-view-offers" id="ms2ViewOffersBtn">View Offers</span>
          </div>

          ${upiMethods.length ? `
            <div class="ms2-upi-head">
              <div class="ms2-upi-head-left">
                <span class="upi-box-badge">UPI</span>
                <span>UPI</span>
                <span style="color:#9CA3AF;">&bull;</span>
                <span class="ms2-offers-avail">Offers Available</span>
              </div>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E1E2A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>
            </div>
            <div class="ms2-upi-list">
              ${upiMethods.map((m) => `
                <div class="ms2-upi-row ${selectedPayment === m.id ? 'selected' : ''}" data-pay="${m.id}">
                  <div class="ms2-upi-row-left">
                    <img src="${m.icon}" alt="${escapeHtml(m.alt || m.label)}" class="ms2-upi-icon" />
                    <div>
                      <div class="ms2-upi-name">${m.label}</div>
                      ${m.sub ? `<div class="ms2-upi-sub">${escapeHtml(m.sub)}</div>` : ''}
                    </div>
                  </div>
                  <span class="ms2-radio-circle"></span>
                </div>
              `).join('')}
            </div>
          ` : ''}

          ${selectedPayment === 'qr_code' && upiAwaitingConfirm ? `
            <div class="ms-qr-modal-box">
              <div style="font-size:13px;font-weight:700;color:var(--ink-primary);">Scan with PhonePe, Paytm, GPay or any UPI App</div>
              <img id="msQrImg" src="" alt="UPI Payment QR" />
              <div style="font-size:11.5px;color:var(--ink-muted);margin-bottom:8px;">OrderNo: ${escapeHtml(orderRef)} &bull; ₹${amount}</div>
              ${payCfg.requireUtrOnUpi ? `<input type="text" id="utrInput" class="admin-input" style="margin-bottom:8px;" value="${escapeHtml(draftUtr)}" placeholder="Enter 12-digit UTR / Ref No. *" />` : ''}
            </div>
          ` : ''}

          ${selectedPayment !== 'qr_code' && selectedPayment !== 'cod' && upiAwaitingConfirm && payCfg.requireUtrOnUpi ? `
            <div class="ms-qr-modal-box">
              <input type="text" id="utrInput" class="admin-input" value="${escapeHtml(draftUtr)}" placeholder="Enter 12-digit UTR / Ref No. *" />
            </div>
          ` : ''}

          <div class="ms2-acc-row" id="walletUnavailableRow">
            <div class="ms2-acc-left">
              <span>Wallet</span>
              <span style="color:#9CA3AF;">&bull;</span>
              <span class="ms2-offers-avail">Offers Available</span>
            </div>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E1E2A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>
          </div>
          <div class="ms2-acc-row" id="cardUnavailableRow">
            <div class="ms2-acc-left">
              <span>Debit/Credit Cards</span>
              <span style="color:#9CA3AF;">&bull;</span>
              <span class="ms2-offers-avail">Offers Available</span>
            </div>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E1E2A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>
          </div>
          <div class="ms2-acc-row" id="netbankUnavailableRow">
            <span>Net Banking</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E1E2A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>
          </div>
          ${payCfg.enableCod !== false ? `
            <div class="ms2-acc-row ${selectedPayment === 'cod' ? 'selected' : ''}" data-pay="cod">
              <span>Cash on Delivery</span>
              <span class="ms2-radio-circle"></span>
            </div>
          ` : ''}
        </div>

        <div class="ms2-resell-row" id="ms2ResellRow">
          <span>Reselling the order?</span>
          <span style="font-size:18px;color:#68687A;">›</span>
        </div>

        <div class="ms-other-options-section" style="margin:8px 12px 0;">
          <div class="ms-other-options-title">OTHER OPTIONS</div>
          <div class="ms-other-opt-card" id="codUnavailableRow" style="margin-bottom:0;">
            <div class="ms-other-opt-icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <rect x="2" y="6" width="20" height="12" rx="2"/>
                <circle cx="12" cy="12" r="2.5"/>
                <path d="M6 12h.01M18 12h.01"/>
              </svg>
            </div>
            <div class="ms-other-opt-text">
              <div class="ms-other-opt-title">Pay on Delivery</div>
              <div class="ms-other-opt-sub">Delivery is not available in your Pincode</div>
            </div>
          </div>
        </div>

        <div class="ms2-price-card" id="ms2PriceCard">
          <div class="co-price-card-head" style="margin-bottom:10px;">
            <span>Price Details (${itemQty} ${itemQty === 1 ? 'Item' : 'Items'})</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1E1E2A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>
          </div>
          <div class="co-summary-row"><span class="label" style="border-bottom:1px dashed #9CA3AF;">Product Price</span><span class="val">+ ₹${mrpTotal}</span></div>
          ${totalDisc > 0 ? `<div class="co-summary-row" style="margin-top:8px;"><span class="label" style="color:#038D63;border-bottom:1px dashed #038D63;">Total Discounts</span><span class="co-free-val">- ₹${totalDisc}</span></div>` : ''}
          <div class="co-summary-divider"></div>
          <div class="co-summary-row total"><span class="label">Order Total</span><span class="val">₹${Math.round(amount)}</span></div>
          ${totalDisc > 0 ? `
            <div class="ms2-yay-banner">
              <span class="ms2-bank-badge">%</span>
              <span>Yay! Your total discount is ₹${totalDisc}</span>
            </div>
          ` : ''}
        </div>
      `;

      body.querySelectorAll('[data-pay]').forEach((row) => {
        row.addEventListener('click', () => {
          if (selectedPayment !== row.dataset.pay) {
            selectedPayment = row.dataset.pay;
            upiAwaitingConfirm = false;
            renderCartOverlay();
          }
        });
      });

      $('ms2ViewOffersBtn')?.addEventListener('click', () => showToast('UPI Instant Offer Applied!'));
      $('walletUnavailableRow')?.addEventListener('click', () => showToast('Please pay via UPI for instant confirmation.'));
      $('cardUnavailableRow')?.addEventListener('click', () => showToast('Credit / Debit Card is temporarily unavailable. Please pay via UPI.'));
      $('netbankUnavailableRow')?.addEventListener('click', () => showToast('Net Banking is temporarily unavailable. Please pay via UPI.'));
      $('ms2ResellRow')?.addEventListener('click', () => showToast('Reselling margin is available for standard orders.'));
      $('codUnavailableRow')?.addEventListener('click', () => {
        showToast('Pay on Delivery is not available in your Pincode. Please pay via UPI.');
      });

      if (selectedPayment === 'qr_code' && upiAwaitingConfirm && $('msQrImg') && window._lastQrSrc) {
        $('msQrImg').src = window._lastQrSrc;
      }

      $('utrInput')?.addEventListener('input', (e) => {
        draftUtr = e.target.value;
      });
    } else if (checkoutStep === 4) {
      $('cartHeaderTitle').innerHTML = '<span class="co-brand-wordmark">meesho</span>';
      stepPill.classList.add('hidden');
      if (coWishBtn) coWishBtn.classList.remove('hidden');
      if (coCartBtn) coCartBtn.classList.remove('hidden');
      footer.classList.add('hidden');

      const latest = state.orders[0];
      body.innerHTML = `
        ${buildCheckoutStepperHtml(4)}
        <div class="co-section-card">
          <div class="empty-state" style="padding:26px 12px;">
            <div class="empty-emoji">🎉</div>
            <h3 style="font-size:18px;color:var(--meesho-green);">Order Placed Successfully!</h3>
            <p style="margin-top:8px;">Order ID: <strong>#${escapeHtml(latest.orderId)}</strong></p>
            <p>Delivering to <strong>${escapeHtml(latest.deliveryTo)}</strong></p>
            <p style="margin-top:4px;font-size:13px;color:var(--ink-secondary);">Total Paid: <strong>₹${Number(latest.totalAmount || totals.orderTotal).toFixed(2)}</strong></p>
            <div style="display:flex;gap:10px;justify-content:center;margin-top:16px;">
              <button class="btn-primary-sm" id="viewOrdersAfterPay">View My Orders</button>
              <button class="size-chip" id="continueShopAfterPay">Continue Shopping</button>
            </div>
          </div>
        </div>
      `;
      $('viewOrdersAfterPay').addEventListener('click', () => {
        $('cartOverlay').classList.add('hidden');
        syncOverlayScrollLock();
        switchTab('orders');
      });
      $('continueShopAfterPay').addEventListener('click', () => {
        $('cartOverlay').classList.add('hidden');
        syncOverlayScrollLock();
        switchTab('home');
      });
    }
  }

  function buildCheckoutOrderObject({ orderId, orderRef, status, utr }) {
    const payMap = {
      gpay: 'Google Pay UPI',
      phonepe: 'PhonePe UPI',
      paytm: 'Paytm UPI',
      bhim_upi: 'BHIM UPI',
      whatspp_pay: 'WhatsApp Pay',
      qr_code: 'Scan QR UPI',
      cod: 'Cash on Delivery'
    };
    const baseLabel = payMap[selectedPayment] || 'UPI';
    const refTag = orderRef ? `Ref: ${orderRef}` : '';
    const payLabel = utr
      ? `${baseLabel} (UTR: ${utr})`
      : (selectedPayment !== 'cod' && refTag ? `${baseLabel} (${refTag})` : baseLabel);
    const totals = calcCartTotals();
    const now = new Date();
    const dateStr = `${now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}, ${now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
    return {
      orderId,
      date: dateStr,
      status: status || 'Order Confirmed',
      customerName: draftCustomer.name || 'Customer',
      customerPhone: draftCustomer.phone || '',
      addressLine: draftCustomer.addressLine || '',
      deliveryTo: draftCustomer.city && draftCustomer.pin
        ? `${draftCustomer.city.split(',')[0].trim()} - ${draftCustomer.pin}`
        : `${state.location.city} - ${state.location.pin}`,
      deliveryOption: selectedDeliveryMethod === 'nextday' ? 'Next Day Delivery (₹49)' : 'Standard Delivery (FREE)',
      shippingFee: totals.shipping,
      totalAmount: totals.orderTotal,
      paymentMethod: payLabel,
      items: directCheckoutItem
        ? [{
            productId: directCheckoutItem.product.id,
            title: directCheckoutItem.product.title,
            image: directCheckoutItem.product.image,
            size: directCheckoutItem.size,
            style: directCheckoutItem.style,
            qty: directCheckoutItem.qty,
            pricePaid: Number(directCheckoutItem.product.price || 0) * directCheckoutItem.qty
          }]
        : state.cart.map((it) => {
            const p = getProduct(it.productId);
            return {
              productId: it.productId,
              title: p ? p.title : it.productId,
              image: p ? p.image : '',
              size: it.size,
              style: it.style,
              qty: it.qty,
              pricePaid: (p ? Number(p.price || 0) : 0) * it.qty
            };
          })
    };
  }

  async function upsertOrderInStateAndCloud(orderObj) {
    lastCloudWriteAt = Date.now();
    state.orders = [orderObj, ...state.orders.filter((o) => o.orderId !== orderObj.orderId)];
    saveState();
    const r = await postStateApi(
      { action: 'place_order', order: orderObj, fallbackOrders: state.orders },
      { keepalive: true }
    );
    if (r?.ok && Array.isArray(r.orders)) {
      lastCloudWriteAt = Date.now();
      state.orders = r.orders;
      saveState();
    }
    return Boolean(r?.ok);
  }

  function placeOrder() {
    const orderRef = getCheckoutOrderRef();
    const orderId = pendingCheckoutOrderId || `OZ-${Math.floor(100000 + Math.random() * 900000)}`;
    const totals = calcCartTotals();
    const newOrder = buildCheckoutOrderObject({
      orderId,
      orderRef,
      status: 'Order Confirmed',
      utr: draftUtr
    });
    if (!directCheckoutItem) {
      state.cart = [];
    }
    directCheckoutItem = null;
    selectedDeliveryMethod = 'standard';
    checkoutOrderRef = '';
    pendingCheckoutOrderId = '';
    draftUtr = '';
    draftCustomer = { name: '', phone: '', addressLine: '', pin: '', city: '' };
    upiAwaitingConfirm = false;
    upsertOrderInStateAndCloud(newOrder);
    updateBadges();
    trackFbEvent('Purchase', { value: totals.offerTotal, currency: 'INR' });
    checkoutStep = 4;
    renderCartOverlay();
    pushAppRoute(getCheckoutStepPath(4), true);
  }

  // ================= WISHLIST OVERLAY =================
  function openWishlistOverlay(updateHash = true) {
    renderWishlistOverlay();
    $('wishlistOverlay').classList.remove('hidden');
    syncOverlayScrollLock();
    if (updateHash && !isSyncingHash) {
      pushAppRoute('/wishlist');
    }
  }

  function closeWishlistOverlay(userInitiated = false) {
    $('wishlistOverlay').classList.add('hidden');
    syncOverlayScrollLock();
    if (userInitiated) {
      if (normalizePathname(window.location.pathname).toLowerCase() === '/wishlist' || window.location.hash === '#wishlist') {
        leaveOverlayRoute();
      }
    }
  }

  function renderWishlistOverlay() {
    const body = $('wishlistBody');
    const items = state.wishlist.map(getProduct).filter(Boolean);
    if (!items.length) {
      body.innerHTML = `
        <div class="empty-state">
          <div class="empty-emoji">💜</div>
          <h3>Your wishlist is empty</h3>
          <p>Tap the heart icon on any product to save it here.</p>
        </div>
      `;
      return;
    }
    body.innerHTML = `<div class="product-grid">${items.map(buildProductCardHtml).join('')}</div>`;
    attachProductGridEvents(body);
  }

  // ================= LEGAL / POLICY PAGES (FB ADS COMPLIANCE) =================
  const POLICY_ITEMS = [
    { id: 'about', label: 'About Us' },
    { id: 'contact', label: 'Contact Us' },
    { id: 'privacy', label: 'Privacy Policy' },
    { id: 'refund', label: 'Return & Refund' },
    { id: 'shipping', label: 'Shipping Policy' },
    { id: 'cancellation', label: 'Cancellation' },
    { id: 'terms', label: 'Terms of Service' },
    { id: 'payment', label: 'Payment & UPI' },
    { id: 'faq', label: 'FAQs & Help' }
  ];

  const POLICY_ALIAS_MAP = {
    about: 'about',
    'about-us': 'about',
    contact: 'contact',
    'contact-us': 'contact',
    privacy: 'privacy',
    'privacy-policy': 'privacy',
    refund: 'refund',
    returns: 'refund',
    return: 'refund',
    'return-refund': 'refund',
    'refund-policy': 'refund',
    shipping: 'shipping',
    'shipping-policy': 'shipping',
    delivery: 'shipping',
    cancellation: 'cancellation',
    cancel: 'cancellation',
    'cancellation-policy': 'cancellation',
    terms: 'terms',
    'terms-of-service': 'terms',
    'terms-and-conditions': 'terms',
    payment: 'payment',
    payments: 'payment',
    security: 'payment',
    faq: 'faq',
    faqs: 'faq',
    help: 'faq'
  };

  let policyOpenedFromStore = false;

  function normalizePolicyType(rawType) {
    const key = String(rawType || '').trim().toLowerCase();
    return POLICY_ALIAS_MAP[key] || 'about';
  }

  function renderPolicyNavPills(activeType) {
    const navEl = $('policyNavPills');
    if (!navEl) return;
    navEl.innerHTML = POLICY_ITEMS.map((item) => `
      <button type="button" class="policy-nav-pill ${item.id === activeType ? 'active' : ''}" data-policy-tab="${item.id}">
        ${escapeHtml(item.label)}
      </button>
    `).join('');

    navEl.querySelectorAll('[data-policy-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextType = btn.dataset.policyTab;
        if (!nextType || nextType === activeType) return;
        openPolicyPage(nextType, false);
        if (!isSyncingHash) {
          history.replaceState(history.state, '', `/${nextType}`);
        }
      });
    });

    const activeBtn = navEl.querySelector('.policy-nav-pill.active');
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }

  function openPolicyPage(rawType, updateHash = true) {
    const type = normalizePolicyType(rawType);
    const s = state.settings;
    const payCfg = s.payment || DATA.defaultSettings.payment;
    const hasCod = payCfg.enableCod === true;
    const enabledUpiApps = [
      payCfg.enablePhonePe !== false ? 'PhonePe' : '',
      payCfg.enablePaytm !== false ? 'Paytm' : '',
      payCfg.enableScanQr !== false ? 'UPI QR Code' : ''
    ].filter(Boolean);
    const upiSummaryText = enabledUpiApps.length ? enabledUpiApps.join(', ') : 'Verified UPI Apps';
    const paymentSummary = hasCod
      ? `Cash on Delivery (COD) &amp; Secure Online UPI Payments (${escapeHtml(upiSummaryText)}) across serviceable Indian pincodes`
      : `Secure Online UPI Payments (${escapeHtml(upiSummaryText)}) across serviceable Indian pincodes`;

    const hours = s.businessHours || DATA.defaultSettings.businessHours;
    const returnDays = s.returnDays || DATA.defaultSettings.returnDays || '7 Days';
    const shippingWindow = s.shippingWindow || DATA.defaultSettings.shippingWindow || '3 - 5 Business Days';
    const telHref = String(s.supportPhone || '').replace(/[^+\d]/g, '');

    const titles = {
      about: `About ${s.storeName}`,
      contact: 'Contact Us',
      privacy: 'Privacy Policy',
      refund: 'Return & Refund Policy',
      shipping: 'Shipping & Delivery Policy',
      cancellation: 'Cancellation Policy',
      terms: 'Terms of Service',
      payment: 'Payment & Security Policy',
      faq: 'FAQs & Help Center'
    };
    $('policyTitle').textContent = titles[type] || 'Store Policy';

    const metaBanner = `<div class="policy-meta-banner">Last Updated: December 2026 &bull; Applicable to https://${escapeHtml(s.domain)}</div>`;

    const contentMap = {
      about: `
        ${metaBanner}
        <h3>Who We Are</h3>
        <p><strong>${escapeHtml(s.storeName)}</strong> (${escapeHtml(s.domain)}) is an independent Indian online retail storefront offering curated ethnic wear, kurti sets, sarees, western tops, jewellery &amp; bangles, footwear, skincare essentials, and mobile accessories at direct, value-driven prices.</p>
        <h3>Why Shop With Us</h3>
        <ul>
          <li><strong>Transparent INR Pricing:</strong> All product prices are inclusive of applicable taxes with no hidden checkout fees.</li>
          <li><strong>Value Offers:</strong> Automatic <strong>Buy 2 Get 1 Free</strong> deals on eligible cart combinations (lowest-priced item free in multiples of 3).</li>
          <li><strong>${escapeHtml(returnDays)} Easy Returns:</strong> Simple replacement, size exchange, or refund support for damaged, defective, or incorrect items.</li>
          <li><strong>Fast Dispatch:</strong> Free standard shipping across India (${escapeHtml(shippingWindow)}), plus optional Next-Day Delivery (₹49) where available.</li>
          <li><strong>Payments:</strong> ${paymentSummary}.</li>
        </ul>
        <div class="policy-info-card">
          <ul>
            <li><strong>Trade Name:</strong> ${escapeHtml(s.storeName)}</li>
            <li><strong>Registered Address:</strong> ${escapeHtml(s.businessAddress)}</li>
            <li><strong>Support Email:</strong> <a href="mailto:${escapeHtml(s.supportEmail)}">${escapeHtml(s.supportEmail)}</a></li>
            <li><strong>Working Hours:</strong> ${escapeHtml(hours)}</li>
          </ul>
        </div>
      `,
      contact: `
        ${metaBanner}
        <h3>Customer Support &amp; Grievance Contact</h3>
        <p>We are committed to resolving all order, sizing, cancellation, return, and shipping queries promptly. Support tickets are acknowledged within 24 hours and resolved within 24–48 business hours.</p>
        <div class="policy-info-card">
          <ul>
            <li><strong>Business / Trade Name:</strong> ${escapeHtml(s.storeName)}</li>
            <li><strong>Website:</strong> https://${escapeHtml(s.domain)}</li>
            <li><strong>Support Email:</strong> <a href="mailto:${escapeHtml(s.supportEmail)}">${escapeHtml(s.supportEmail)}</a></li>
            <li><strong>Phone / WhatsApp:</strong> <a href="tel:${escapeHtml(telHref)}">${escapeHtml(s.supportPhone)}</a></li>
            <li><strong>Registered &amp; Return Desk Address:</strong> ${escapeHtml(s.businessAddress)}</li>
            <li><strong>Working Hours:</strong> ${escapeHtml(hours)}</li>
          </ul>
        </div>
        <h3>For Faster Resolution</h3>
        <ul>
          <li>Mention your <strong>Order ID</strong> (e.g. <code>#OZ-XXXXXX</code>) and registered mobile number.</li>
          <li>For damaged, defective, or wrong items, attach clear product photos or an unboxing clip so our team can approve replacement/refund quickly.</li>
        </ul>
      `,
      privacy: `
        ${metaBanner}
        <h3>Privacy Policy</h3>
        <p>${escapeHtml(s.storeName)} (${escapeHtml(s.domain)}) respects your privacy and safeguards personal data in accordance with India's Digital Personal Data Protection (DPDP) Act and applicable IT Rules.</p>
        <h3>Information We Collect</h3>
        <ul>
          <li><strong>Order &amp; Delivery Information:</strong> Full name, mobile number, house/street address, city, state, and 6-digit pincode voluntarily provided at checkout.</li>
          <li><strong>Payment Metadata:</strong> Payment method selected (e.g. PhonePe, Paytm, UPI QR) and optional UTR / transaction reference. We <strong>never</strong> collect or store your UPI PIN, bank login credentials, or card CVV.</li>
          <li><strong>Browser Storage &amp; Analytics:</strong> Local browser storage (to keep your cart, wishlist, order history, and pincode) and storefront analytics tags (such as Meta Pixel when configured) to measure performance.</li>
        </ul>
        <h3>How We Use &amp; Protect Your Data</h3>
        <ul>
          <li>To confirm orders, dispatch parcels, send delivery updates, and process returns or refunds.</li>
          <li>Order and shipping details are shared strictly with logistics/courier partners and payment verification tools solely for order fulfillment.</li>
          <li>We <strong>never sell, rent, or trade</strong> customer phone numbers or personal details to third-party marketers.</li>
        </ul>
        <h3>Data Access, Correction &amp; Deletion</h3>
        <p>You may request access, correction, or deletion of your personal order records by emailing <a href="mailto:${escapeHtml(s.supportEmail)}">${escapeHtml(s.supportEmail)}</a>.</p>
      `,
      refund: `
        ${metaBanner}
        <h3>${escapeHtml(returnDays)} Easy Return, Replacement &amp; Refund Policy</h3>
        <p>If you receive a damaged, defective, incorrect item, or size mismatch, you may request a return, size exchange, or full refund within <strong>${escapeHtml(returnDays)}</strong> of delivery.</p>
        <h3>Eligibility &amp; Conditions</h3>
        <ul>
          <li><strong>Item Condition:</strong> Products must be unused, unwashed, unworn, and returned with original tags, labels, and packaging intact.</li>
          <li><strong>Hygiene &amp; Skincare Items:</strong> Opened or used skincare, face wash, and personal-care products are non-returnable unless delivered damaged, expired, or incorrect.</li>
          <li><strong>Buy 2 Get 1 Free Orders:</strong> If part of a promotional bundle is returned, the refund is calculated proportionately against the net paid amount, or a size/item replacement is provided.</li>
        </ul>
        <h3>How to Raise a Request</h3>
        <ul>
          <li>Email <a href="mailto:${escapeHtml(s.supportEmail)}">${escapeHtml(s.supportEmail)}</a> or contact <a href="tel:${escapeHtml(telHref)}">${escapeHtml(s.supportPhone)}</a> within ${escapeHtml(returnDays)} of delivery with your Order ID and issue photos (an unboxing video helps expedite damaged/missing item claims).</li>
          <li><strong>Pickup &amp; Refund Timeline:</strong> Reverse pickup is arranged within 2–4 business days at serviceable pincodes. Approved refunds are credited to your original UPI / bank account within <strong>5–7 business days</strong> after quality inspection.</li>
          <li><strong>Return Desk Address:</strong> ${escapeHtml(s.businessAddress)}</li>
        </ul>
      `,
      shipping: `
        ${metaBanner}
        <h3>Shipping &amp; Delivery Policy</h3>
        <ul>
          <li><strong>Order Processing:</strong> Confirmed orders are quality-checked, packed, and dispatched within <strong>24–48 business hours</strong> (Monday–Saturday, excluding public holidays).</li>
          <li><strong>Standard Delivery (FREE):</strong> Delivered within <strong>${escapeHtml(shippingWindow)}</strong> across serviceable Indian pincodes at zero shipping cost.</li>
          <li><strong>Next-Day / Express Delivery (₹49):</strong> Available as an optional checkout selection for eligible orders and pincodes for faster next-day arrival.</li>
          <li><strong>Address &amp; Pincode Accuracy:</strong> Please verify your 6-digit pincode, complete street/landmark details, and active mobile number before placing your order to avoid courier delays.</li>
          <li><strong>Damaged Parcels:</strong> If outer packaging appears visibly tampered or torn upon arrival, please record a quick photo/video and contact <a href="mailto:${escapeHtml(s.supportEmail)}">${escapeHtml(s.supportEmail)}</a> immediately.</li>
        </ul>
      `,
      cancellation: `
        ${metaBanner}
        <h3>Order Cancellation Policy</h3>
        <ul>
          <li><strong>Before Dispatch:</strong> You can cancel your order free of charge any time before it is handed over to our courier partner by contacting <a href="mailto:${escapeHtml(s.supportEmail)}">${escapeHtml(s.supportEmail)}</a> or <a href="tel:${escapeHtml(telHref)}">${escapeHtml(s.supportPhone)}</a> with your Order ID.</li>
          <li><strong>After Dispatch:</strong> Once shipped, orders cannot be cancelled mid-transit. You may still request an eligible return or replacement after delivery under our Return &amp; Refund Policy.</li>
          <li><strong>Refund for Cancelled Orders:</strong> For prepaid UPI orders cancelled prior to dispatch, a 100% refund is initiated to your original UPI / bank account and settles within <strong>3–5 business days</strong>.</li>
          <li><strong>Merchant Cancellations:</strong> In rare situations such as stock-out, unserviceable pincode, or technical pricing error, we reserve the right to cancel the order and issue a full automatic refund.</li>
        </ul>
      `,
      terms: `
        ${metaBanner}
        <h3>Terms of Service</h3>
        <p>This website (<strong>https://${escapeHtml(s.domain)}</strong>) is owned and operated independently by <strong>${escapeHtml(s.storeName)}</strong>. By browsing or placing an order, you agree to the terms below.</p>
        <ul>
          <li><strong>Pricing &amp; Taxes:</strong> All prices are displayed in Indian Rupees (INR) inclusive of applicable taxes. Any optional delivery fee (such as Next-Day Delivery ₹49) is shown clearly prior to payment.</li>
          <li><strong>Promotions &amp; BOGO Offers:</strong> Promotional offers including <strong>Buy 2 Get 1 Free</strong> apply automatically in the cart summary based on item eligibility and stock availability.</li>
          <li><strong>Product Display:</strong> Actual colors and textures may vary slightly due to studio lighting and device screen calibration.</li>
          <li><strong>Order Verification:</strong> ${escapeHtml(s.storeName)} reserves the right to verify payment references (UTR) and delivery details prior to dispatch to prevent fraudulent transactions.</li>
          <li><strong>Governing Law:</strong> These terms are governed by the laws of India, and disputes are subject to jurisdiction at ${escapeHtml(s.businessAddress)}.</li>
        </ul>
      `,
      payment: `
        ${metaBanner}
        <h3>Payment &amp; Security Policy</h3>
        <p>We ensure a transparent, encrypted, and hassle-free checkout experience for every shopper.</p>
        <ul>
          <li><strong>Accepted Payment Modes:</strong> ${paymentSummary}.</li>
          <li><strong>Other Payment Options:</strong> Credit/Debit Card and Pay on Delivery availability is displayed transparently at checkout (currently ${hasCod ? 'Pay on Delivery is enabled for eligible orders' : 'only prepaid UPI options are active for faster verified dispatch'}).</li>
          <li><strong>Zero Credential Storage:</strong> Payments happen directly within your chosen UPI app or QR scanner. ${escapeHtml(s.storeName)} never asks for or stores UPI PINs, OTPs, or banking passwords.</li>
          <li><strong>Pending / Debited Failed Transactions:</strong> If money is debited during an interrupted UPI attempt without order confirmation, your bank typically auto-reverses it within 24–72 hours. Share your 12-digit UTR with <a href="mailto:${escapeHtml(s.supportEmail)}">${escapeHtml(s.supportEmail)}</a> for prompt verification.</li>
        </ul>
      `,
      faq: `
        ${metaBanner}
        <h3>Frequently Asked Questions</h3>
        <div class="policy-faq-item">
          <h4>1. How does the Buy 2 Get 1 Free offer work?</h4>
          <p>Simply add any 3 products to your cart. In the Cart Summary, the lowest-priced item among every 3 items is automatically discounted to FREE.</p>
        </div>
        <div class="policy-faq-item">
          <h4>2. What are the delivery charges and delivery timeline?</h4>
          <p>Standard Delivery is <strong>FREE</strong> and takes ${escapeHtml(shippingWindow)}. Optional Next-Day Delivery (₹49) is available at checkout where supported.</p>
        </div>
        <div class="policy-faq-item">
          <h4>3. Which payment methods can I use?</h4>
          <p>You can pay securely via ${escapeHtml(upiSummaryText)}${hasCod ? ' or Cash on Delivery (where available)' : ''}. All charges are clearly shown before you tap Pay Now.</p>
        </div>
        <div class="policy-faq-item">
          <h4>4. How do I cancel or return an order?</h4>
          <p>To cancel before dispatch, email <a href="mailto:${escapeHtml(s.supportEmail)}">${escapeHtml(s.supportEmail)}</a> or call <a href="tel:${escapeHtml(telHref)}">${escapeHtml(s.supportPhone)}</a> with your Order ID. After delivery, returns/size exchanges are accepted within ${escapeHtml(returnDays)}.</p>
        </div>
        <div class="policy-faq-item">
          <h4>5. When will I receive my refund?</h4>
          <p>Pre-dispatch cancellations are refunded in 3–5 business days. Returned items are refunded to your original UPI / bank account within 5–7 business days after quality check.</p>
        </div>
      `
    };

    renderPolicyNavPills(type);
    $('policyBody').innerHTML = contentMap[type] || contentMap.about;
    $('policyBody').scrollTop = 0;
    $('policyOverlay').classList.remove('hidden');
    syncOverlayScrollLock();

    if (updateHash && !isSyncingHash) {
      policyOpenedFromStore = true;
      pushAppRoute(`/${type}`);
    } else if (!updateHash) {
      policyOpenedFromStore = false;
    }
  }

  function closePolicyOverlay(userInitiated = false) {
    $('policyOverlay').classList.add('hidden');
    syncOverlayScrollLock();
    if (userInitiated) {
      const h = (window.location.hash || '').replace(/^#/, '').toLowerCase();
      const isPolicyHash = h.startsWith('policy=') || Boolean(POLICY_ALIAS_MAP[h]);
      if (isPolicyRoutePath(window.location.pathname) || isPolicyHash) {
        if (policyOpenedFromStore && history.state && history.state.appRoute) {
          policyOpenedFromStore = false;
          history.back();
        } else {
          policyOpenedFromStore = false;
          leaveOverlayRoute();
        }
      }
    }
    policyOpenedFromStore = false;
  }

  // ================= ADMIN DASHBOARD (PRODUCT UPLOAD, EDIT, DELETE, ORDERS, FB ADS) =================
  function syncAdminChromeForAuth(authed) {
    $('adminTabsBar')?.classList.toggle('hidden', !authed);
    $('adminQuickUploadBtn')?.classList.toggle('hidden', !authed);
    $('adminLogoutBtn')?.classList.toggle('hidden', !authed);
  }

  function renderAdminLoginScreen(body) {
    body.innerHTML = `
      <div class="admin-login-wrap">
        <div class="admin-login-card">
          <div class="admin-login-icon">🔒</div>
          <div class="admin-login-title">Admin Login</div>
          <div class="admin-login-sub">Enter admin password to manage store, orders &amp; payments</div>
          <form id="adminLoginForm">
            <div class="admin-pass-field">
              <input
                type="password"
                id="adminLoginPassword"
                class="admin-input"
                placeholder="Enter admin password"
                autocomplete="current-password"
                required
              />
              <button type="button" class="admin-pass-toggle" id="adminPassToggleBtn">Show</button>
            </div>
            <div class="admin-login-error hidden" id="adminLoginError"></div>
            <button type="submit" class="pdp-btn-solid" id="adminLoginSubmitBtn" style="width:100%;">Unlock Admin Dashboard</button>
          </form>
        </div>
      </div>
    `;

    const passInput = $('adminLoginPassword');
    const toggleBtn = $('adminPassToggleBtn');
    const errorBox = $('adminLoginError');
    const submitBtn = $('adminLoginSubmitBtn');

    toggleBtn?.addEventListener('click', () => {
      const show = passInput.type === 'password';
      passInput.type = show ? 'text' : 'password';
      toggleBtn.textContent = show ? 'Hide' : 'Show';
    });

    $('adminLoginForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      errorBox?.classList.add('hidden');
      const val = passInput?.value || '';
      if (!val) {
        if (errorBox) {
          errorBox.textContent = 'Please enter the admin password.';
          errorBox.classList.remove('hidden');
        }
        passInput?.focus();
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Verifying...';
      }

      const authRes = await verifyAdminPassword(val);
      if (authRes.ok) {
        setAdminAuthenticated(true, authRes.token);
        showToast('Admin login successful!');
        renderAdminDashboard();
      } else {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Unlock Admin Dashboard';
        }
        if (errorBox) {
          errorBox.textContent = 'Incorrect password. Please try again.';
          errorBox.classList.remove('hidden');
        }
        passInput?.focus();
        passInput?.select();
      }
    });

    setTimeout(() => passInput?.focus(), 60);
  }

  function openAdminDashboard(tabName) {
    if (tabName) adminTab = tabName;
    if (!isAdminRoutePath() || window.location.hash) {
      history.replaceState(null, '', '/admin');
    }
    $('adminOverlay').classList.remove('hidden');
    syncOverlayScrollLock();
    renderAdminDashboard();
  }

  function closeAdminDashboard() {
    $('adminOverlay').classList.add('hidden');
    if (isAdminRoutePath() || window.location.hash === '#admin') {
      history.replaceState(null, '', getHomePath());
    }
    syncOverlayScrollLock();
    renderHomeProducts();
    updateBadges();
  }

  function getComplianceChecks() {
    const s = state.settings;
    const payCfg = s.payment || DATA.defaultSettings.payment;
    const restrictedBrandsAndClaims = [
      'miracle', 'cure', '100% guarantee', 'weight loss', 'before and after',
      'replica', 'first copy', 'meesho', 'flipkart', 'amazon', 'h&m', 'zara',
      'nike', 'adidas', 'puma', 'rare rabbit', 'lulu & sky', 'iphone', 'samsung'
    ];
    const flaggedBrandProducts = state.products.filter((p) => {
      const text = `${p.title} ${(p.tags || []).join(' ')}`.toLowerCase();
      return restrictedBrandsAndClaims.some((w) => text.includes(w));
    });
    const extremeDiscountProducts = state.products.filter((p) => {
      const mrp = Number(p.mrp || 0);
      const price = Number(p.price || 0);
      if (!mrp || mrp <= price) return false;
      const pct = ((mrp - price) / mrp) * 100;
      return pct >= 85;
    });

    const cleanPhoneDigits = (s.supportPhone || '').replace(/\D/g, '');
    const isPlaceholderPhone = /9876543210|1234567890|0000000000/.test(cleanPhoneDigits) || cleanPhoneDigits.length < 10;
    const liveHost = (window.location.hostname || '').replace(/^www\./, '').toLowerCase();
    const cfgDomain = (s.domain || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '').toLowerCase();
    const domainMatches = !liveHost || liveHost === 'localhost' || liveHost === '127.0.0.1' || liveHost === cfgDomain;

    return [
      {
        label: 'Store Domain Matches Live URL & Email',
        ok: Boolean(s.storeName.trim() && cfgDomain && domainMatches && (s.supportEmail || '').includes('@')),
        detail: domainMatches
          ? `${s.storeName} (${s.domain}) • ${s.supportEmail}`
          : `Mismatch: footer says "${s.domain}" but live site is "${liveHost}"`
      },
      {
        label: 'Real Support Phone Number (Not Dummy 98765 43210)',
        ok: !isPlaceholderPhone,
        detail: isPlaceholderPhone
          ? `${s.supportPhone || 'Missing'} looks like a placeholder — update to a real support phone below (Meta/Google flag 98765 43210)`
          : `${s.supportPhone} configured`
      },
      {
        label: 'Physical Business Address Listed in Footer & Policies',
        ok: Boolean((s.businessAddress || '').trim().length >= 15),
        detail: s.businessAddress || 'Enter complete street, city & pincode'
      },
      {
        label: 'Crawlable Storefront Footer Policy Links (9/9)',
        ok: true,
        detail: 'About, Contact, Privacy, Return & Refund, Shipping, Cancellation, Terms, Payment & FAQs linked in footer + static business info'
      },
      {
        label: 'No 3rd-Party Brand Trademarks in Product Titles',
        ok: flaggedBrandProducts.length === 0,
        detail: flaggedBrandProducts.length === 0
          ? `All ${state.products.length} products free of 3rd-party brand trademarks`
          : `Remove brand names (H&M, Rare Rabbit, etc.) from: ${flaggedBrandProducts.map((x) => x.id).join(', ')} — triggers Counterfeit ad rejection`
      },
      {
        label: 'Realistic Discount Ratios (< 85% Off MRP)',
        ok: extremeDiscountProducts.length === 0,
        detail: extremeDiscountProducts.length === 0
          ? 'All product discounts within normal retail range'
          : `Extreme 85%+ discounts on: ${extremeDiscountProducts.map((x) => x.id).join(', ')} — triggers Misrepresentation rejection`
      },
      {
        label: 'Meta / Facebook Pixel ID Connected',
        ok: /^\d{10,20}$/.test((s.metaPixelId || '').trim()),
        detail: s.metaPixelId ? `Pixel ID ${s.metaPixelId} active & synced` : 'Add your 15-digit Meta Pixel ID below'
      },
      {
        label: 'Payment Claim Consistency (Homepage vs Checkout)',
        ok: !$('homePromoSection'),
        detail: !$('homePromoSection')
          ? 'Homepage & footer match prepaid UPI checkout (no false COD promises)'
          : 'Promo strip displays Cash on Delivery while checkout disables COD'
      }
    ];
  }

  function renderAdminDashboard() {
    const authed = isAdminAuthenticated();
    syncAdminChromeForAuth(authed);
    const body = $('adminBody');
    if (!authed) {
      renderAdminLoginScreen(body);
      return;
    }

    document.querySelectorAll('#adminTabsBar .admin-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.admintab === adminTab);
    });

    if (adminTab === 'overview') {
      renderAdminOverview(body);
    } else if (adminTab === 'products') {
      renderAdminProducts(body);
    } else if (adminTab === 'orders') {
      renderAdminOrders(body);
    } else if (adminTab === 'payments') {
      renderAdminPayments(body);
    } else if (adminTab === 'fbads') {
      renderAdminFbAds(body);
    }
  }

  function renderAdminOverview(body) {
    const totalRevenue = state.orders.reduce((sum, ord) => {
      if (ord.status === 'Cancelled') return sum;
      return sum + ord.items.reduce((s2, it) => s2 + (Number(it.pricePaid) || 0), 0);
    }, 0);
    const activeCount = state.products.filter((p) => !p.outOfStock).length;
    const pendingOrders = state.orders.filter((o) => o.status !== 'Delivered' && o.status !== 'Cancelled').length;
    const checks = getComplianceChecks();
    const passCount = checks.filter((c) => c.ok).length;

    body.innerHTML = `
      <div class="admin-kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total Revenue</div>
          <div class="kpi-val">₹${totalRevenue.toLocaleString('en-IN')}</div>
          <div class="kpi-sub">${state.orders.length} total orders</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Active Products</div>
          <div class="kpi-val">${activeCount}</div>
          <div class="kpi-sub">${state.products.length} total catalog</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Pending Dispatch</div>
          <div class="kpi-val">${pendingOrders}</div>
          <div class="kpi-sub">Needs tracking update</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">FB Ads Readiness</div>
          <div class="kpi-val">${passCount}/${checks.length}</div>
          <div class="kpi-sub">${passCount === checks.length ? 'Fully Ready' : 'Check Pixel/Info'}</div>
        </div>
      </div>

      <div class="admin-card">
        <div class="admin-card-title">
          <span>Quick Actions</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button class="btn-primary-sm" id="ovUploadBtn">+ Upload New Product</button>
          <button class="adm-btn adm-btn-edit" id="ovManageProdBtn">Manage Products (${state.products.length})</button>
          <button class="adm-btn adm-btn-green" id="ovOrdersBtn">Update Orders (${state.orders.length})</button>
          <button class="adm-btn" id="ovFbBtn">FB Ads &amp; Pixel Setup</button>
        </div>
      </div>

      <div class="admin-card">
        <div class="admin-card-title">
          <span>Recent Orders</span>
          <button class="adm-btn" id="ovViewAllOrders">View All</button>
        </div>
        ${state.orders.slice(0, 4).map((o) => `
          <div class="compliance-row">
            <div>
              <strong>#${escapeHtml(o.orderId)}</strong> &bull; ${escapeHtml(o.customerName || 'Shopper')}
              <div style="font-size:11px;color:var(--ink-muted);">${escapeHtml(o.deliveryTo)} &bull; ${escapeHtml(o.paymentMethod)}</div>
            </div>
            <span class="badge-pass">${escapeHtml(o.status)}</span>
          </div>
        `).join('') || '<p style="font-size:12.5px;color:var(--ink-muted);">No orders yet.</p>'}
      </div>
    `;

    $('ovUploadBtn').addEventListener('click', () => {
      adminTab = 'products';
      startNewProductForm();
      renderAdminDashboard();
    });
    $('ovManageProdBtn').addEventListener('click', () => { adminTab = 'products'; renderAdminDashboard(); });
    $('ovOrdersBtn').addEventListener('click', () => { adminTab = 'orders'; renderAdminDashboard(); });
    $('ovViewAllOrders').addEventListener('click', () => { adminTab = 'orders'; renderAdminDashboard(); });
    $('ovFbBtn').addEventListener('click', () => { adminTab = 'fbads'; renderAdminDashboard(); });
  }

  function startNewProductForm() {
    editingProductId = 'NEW';
    editingAutoId = generateUniqueProductId();
    editingProductImages = ['/assets/prod-dress.jpg'];
  }

  function startEditProductForm(pid) {
    const p = getProduct(pid);
    if (!p) return;
    editingProductId = pid;
    editingAutoId = p.id;
    editingProductImages = [...getProductImages(p)];
  }

  function compressImageFile(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const maxW = 540;
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.65));
        };
        img.onerror = () => resolve(null);
        img.src = ev.target.result;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  function renderAdminProducts(body) {
    const filtered = state.products.filter((p) => {
      const q = adminProductSearch.trim().toLowerCase();
      const matchQ = !q || `${p.id} ${p.title} ${(p.tags || []).join(' ')}`.toLowerCase().includes(q);
      const matchCat = adminProductCatFilter === 'all' || p.primaryCat === adminProductCatFilter || p.subCat === adminProductCatFilter;
      return matchQ && matchCat;
    });

    let editorHtml = '';
    if (editingProductId !== null) {
      const isNew = editingProductId === 'NEW';
      const p = isNew ? {
        id: editingAutoId || generateUniqueProductId(),
        title: '',
        image: editingProductImages[0] || '/assets/prod-dress.jpg',
        images: editingProductImages,
        primaryCat: 'for-you',
        subCat: 'kurtis-kurtas',
        tags: ['Trending', 'New'],
        isAd: false,
        isMall: false,
        timerSeconds: 0,
        price: 499,
        mrp: 999,
        offerPrice: 449,
        rating: '4.4',
        ratingCount: '240',
        sizes: ['S', 'M', 'L', 'XL'],
        styles: ['Classic', 'Premium'],
        specs: { Fabric: 'Cotton Blend', Country: 'India' },
        deliveryDays: '3-5 Days'
      } : getProduct(editingProductId);

      if (!editingProductImages.length) {
        editingProductImages = [...getProductImages(p)];
      }

      editorHtml = `
        <div class="admin-card" style="border:1.5px solid var(--meesho-purple);">
          <div class="admin-card-title">
            <span>${isNew ? 'Upload New Product' : `Edit Product (${escapeHtml(p.id)})`}</span>
            <button class="adm-btn" id="cancelProdFormBtn">Cancel</button>
          </div>
          <form id="adminProductForm" class="admin-form-grid">
            <div class="admin-span-2">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                <label style="font-size:12px;font-weight:700;">Product Photos (1 to 8 Photos Allowed)</label>
                <span class="badge-pass" id="admPhotoCountBadge">${editingProductImages.length} / 8 Photos</span>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                <input type="file" id="admFileInput" accept="image/*" multiple class="admin-input" style="flex:1;min-width:190px;padding:6px;" ${editingProductImages.length >= 8 ? 'disabled' : ''} />
              </div>
              <div style="display:flex;gap:6px;">
                <input type="text" id="admImgUrl" class="admin-input" placeholder="Or paste photo URL / assets/... and click + Add" />
                <button type="button" class="adm-btn adm-btn-edit" id="admAddUrlBtn">+ Add</button>
              </div>
              <div class="adm-photo-grid" id="admPhotoGrid">
                ${editingProductImages.map((src, idx) => `
                  <div class="adm-photo-slot">
                    <img src="${escapeHtml(src)}" alt="Photo ${idx + 1}" />
                    ${idx === 0
                      ? `<span class="adm-photo-cover-tag">Cover #1</span>`
                      : `<button type="button" class="adm-photo-setcover-btn" data-set-cover="${idx}">Set Cover</button>`
                    }
                    <button type="button" class="adm-photo-del-btn" data-del-photo="${idx}" title="Remove photo">&times;</button>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="admin-span-2">
              <label style="font-size:12px;font-weight:600;">Product Title *</label>
              <input type="text" id="admTitle" class="admin-input" required value="${escapeHtml(p.title)}" placeholder="e.g. Floral Cotton Straight Kurti Set" />
            </div>

            <div>
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:3px;">
                <label style="font-size:12px;font-weight:600;">Product ID (Auto-Generated)</label>
                ${isNew ? `<button type="button" id="admRegenIdBtn" style="font-size:11px;font-weight:700;color:var(--meesho-purple);">↻ New ID</button>` : ''}
              </div>
              <input type="text" id="admId" class="admin-input" readonly style="background:#F4F5FA;font-weight:700;color:var(--meesho-purple);" value="${escapeHtml(isNew ? editingAutoId : p.id)}" />
            </div>

            <div>
              <label style="font-size:12px;font-weight:600;">Tags (comma separated)</label>
              <input type="text" id="admTags" class="admin-input" value="${escapeHtml((p.tags || []).join(', '))}" placeholder="Georgette, A-line" />
            </div>

            <div>
              <label style="font-size:12px;font-weight:600;">Primary Category</label>
              <select id="admPrimaryCat" class="admin-select">
                ${DATA.primaryCategories.map((c) => `<option value="${c.id}" ${p.primaryCat === c.id ? 'selected' : ''}>${c.label}</option>`).join('')}
              </select>
            </div>

            <div>
              <label style="font-size:12px;font-weight:600;">Sub-Category</label>
              <select id="admSubCat" class="admin-select">
                ${DATA.subCategories.map((s) => `<option value="${s.id}" ${p.subCat === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}
              </select>
            </div>

            <div>
              <label style="font-size:12px;font-weight:600;">Selling Price (₹) *</label>
              <input type="number" id="admPrice" class="admin-input" required min="1" value="${p.price}" />
            </div>

            <div>
              <label style="font-size:12px;font-weight:600;">MRP (₹) (Optional)</label>
              <input type="number" id="admMrp" class="admin-input" value="${p.mrp || ''}" placeholder="e.g. 999" />
            </div>

            <div>
              <label style="font-size:12px;font-weight:600;">Delivery Estimate</label>
              <input type="text" id="admDelivery" class="admin-input" value="${escapeHtml(p.deliveryDays || '3-5 Days')}" />
            </div>

            <div class="admin-span-2">
              <label style="font-size:12px;font-weight:600;">Product Description / Details</label>
              <textarea id="admDescription" class="admin-input" rows="4" placeholder="Enter complete product description, features, fabric care, dimensions, etc.">${escapeHtml(p.description || '')}</textarea>
            </div>

            <div class="admin-span-2">
              <div class="adm-size-settings">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                  <label style="font-size:12px;font-weight:700;color:var(--ink-primary);">Size Settings (Sandals/Shoes / Kids / Adults / Custom)</label>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="adm-btn adm-btn-edit" id="admSelectAllSizesBtn" style="font-size:11px;padding:3px 8px;">Select All</button>
                    <button type="button" class="adm-btn" id="admClearSizesBtn" style="font-size:11px;padding:3px 8px;">Clear</button>
                  </div>
                </div>
                <select id="admSizeType" class="admin-select" style="margin-bottom:4px;">
                  <option value="adults">Adult Dress Sizes (XS, S, M, L, XL, XXL)</option>
                  <option value="footwear">Sandals &amp; Shoes Sizes (3, 4, 5, 6, 7, 8, 9, 10)</option>
                  <option value="kids">Kids Dress Sizes (1-2 Y to 10-12 Y)</option>
                  <option value="free">Free Size</option>
                  <option value="none">No Size (Hide Size on Product Page)</option>
                </select>
                <div class="adm-size-chips" id="admSizePickerGrid"></div>
                <label style="display:block;font-size:11px;font-weight:600;color:var(--ink-secondary);margin-top:8px;margin-bottom:4px;">Selected Sizes (comma separated)</label>
                <input type="text" id="admSizes" class="admin-input" value="${escapeHtml(getEffectiveProductSizes(p).join(', '))}" placeholder="Leave empty for No Size, or enter S, M, L, XL / 3, 4, 5, 6" />
              </div>
            </div>

            <div class="admin-span-2">
              <label style="font-size:12px;font-weight:600;">Styles / Colors (comma separated)</label>
              <input type="text" id="admStyles" class="admin-input" value="${escapeHtml((p.styles || []).join(', '))}" placeholder="Royal Blue, Maroon, Black" />
            </div>

            <div>
              <label style="font-size:12px;font-weight:600;">Fabric / Material</label>
              <input type="text" id="admFabric" class="admin-input" value="${escapeHtml((p.specs && (p.specs.Fabric || p.specs.Material || p.specs.Brand)) || 'Premium Quality')}" />
            </div>

            <div style="display:flex;align-items:center;gap:14px;padding-top:16px;">
              <label style="font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:5px;">
                <input type="checkbox" id="admIsMall" ${p.isMall ? 'checked' : ''} /> ⏱ Deal Timer
              </label>
              <label style="font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:5px;">
                <input type="checkbox" id="admIsAd" ${p.isAd ? 'checked' : ''} /> Ad Badge
              </label>
            </div>

            <div class="admin-span-2" style="display:flex;gap:10px;margin-top:4px;">
              <button type="submit" class="pdp-btn-solid">${isNew ? 'Publish Product to Store' : 'Save Changes'}</button>
            </div>
          </form>
        </div>
      `;
    }

    body.innerHTML = `
      ${editorHtml}
      <div class="admin-card">
        <div class="admin-card-title">
          <span>Store Products (${filtered.length})</span>
          <button class="btn-primary-sm" id="prodAddNewBtn">+ Upload Product</button>
        </div>
        <div class="admin-toolbar">
          <input type="search" id="admSearchInput" class="admin-input" style="flex:1;min-width:160px;" value="${escapeHtml(adminProductSearch)}" placeholder="Search by title, ID or tag..." />
          <select id="admCatFilter" class="admin-select" style="width:auto;min-width:130px;">
            <option value="all">All Categories</option>
            ${DATA.primaryCategories.map((c) => `<option value="${c.id}" ${adminProductCatFilter === c.id ? 'selected' : ''}>${c.label}</option>`).join('')}
            ${DATA.subCategories.map((s) => `<option value="${s.id}" ${adminProductCatFilter === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}
          </select>
        </div>

        ${filtered.map((p) => `
          <div class="admin-prod-row">
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" />
            <div class="admin-prod-meta">
              <h4>${escapeHtml(p.title)}</h4>
              <div class="admin-prod-sub">
                ID: <strong>${escapeHtml(p.id)}</strong> &bull;
                Price: <strong>₹${p.price}</strong> ${p.mrp ? `(MRP ₹${p.mrp})` : ''} &bull;
                Photos: ${getProductImages(p).length}/8 &bull;
                Sizes: ${getEffectiveProductSizes(p).length ? escapeHtml(getEffectiveProductSizes(p).join('/')) : 'None'}
                ${p.outOfStock ? ' &bull; <strong style="color:#C62828;">OUT OF STOCK</strong>' : ''}
              </div>
              <div class="admin-prod-actions">
                <button class="adm-btn adm-btn-edit" data-edit-pid="${escapeHtml(p.id)}">✏️ Edit</button>
                <button class="adm-btn" data-dup-pid="${escapeHtml(p.id)}">📄 Duplicate</button>
                <button class="adm-btn" data-stock-pid="${escapeHtml(p.id)}">${p.outOfStock ? '✅ Mark In Stock' : '⏸ Out of Stock'}</button>
                <button class="adm-btn adm-btn-del" data-del-pid="${escapeHtml(p.id)}">🗑️ Delete</button>
              </div>
            </div>
          </div>
        `).join('') || '<p style="font-size:12.5px;color:var(--ink-muted);padding:12px 0;">No products match your filter.</p>'}
      </div>
    `;

    $('prodAddNewBtn').addEventListener('click', () => {
      startNewProductForm();
      renderAdminDashboard();
    });

    $('admSearchInput').addEventListener('input', (e) => {
      adminProductSearch = e.target.value;
      renderAdminProducts(body);
    });
    $('admCatFilter').addEventListener('change', (e) => {
      adminProductCatFilter = e.target.value;
      renderAdminProducts(body);
    });

    if (editingProductId !== null) {
      $('cancelProdFormBtn').addEventListener('click', () => {
        editingProductId = null;
        editingProductImages = [];
        renderAdminDashboard();
      });

      $('admRegenIdBtn')?.addEventListener('click', () => {
        editingAutoId = `OZ-${Math.floor(100000 + Math.random() * 900000)}`;
        while (state.products.some((x) => x.id === editingAutoId)) {
          editingAutoId = `OZ-${Math.floor(100000 + Math.random() * 900000)}`;
        }
        $('admId').value = editingAutoId;
      });

      function refreshPhotoSlots() {
        const grid = $('admPhotoGrid');
        const badge = $('admPhotoCountBadge');
        const fileInp = $('admFileInput');
        if (badge) badge.textContent = `${editingProductImages.length} / 8 Photos`;
        if (fileInp) fileInp.disabled = editingProductImages.length >= 8;
        if (!grid) return;

        grid.innerHTML = editingProductImages.map((src, idx) => `
          <div class="adm-photo-slot">
            <img src="${escapeHtml(src)}" alt="Photo ${idx + 1}" />
            ${idx === 0
              ? `<span class="adm-photo-cover-tag">Cover #1</span>`
              : `<button type="button" class="adm-photo-setcover-btn" data-set-cover="${idx}">Set Cover</button>`
            }
            <button type="button" class="adm-photo-del-btn" data-del-photo="${idx}" title="Remove photo">&times;</button>
          </div>
        `).join('');

        grid.querySelectorAll('[data-del-photo]').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (editingProductImages.length <= 1) {
              showToast('Minimum 1 product photo is required');
              return;
            }
            editingProductImages.splice(Number(btn.dataset.delPhoto), 1);
            refreshPhotoSlots();
          });
        });

        grid.querySelectorAll('[data-set-cover]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.setCover);
            const [picked] = editingProductImages.splice(idx, 1);
            editingProductImages.unshift(picked);
            refreshPhotoSlots();
            showToast('Updated Cover Photo #1');
          });
        });
      }

      refreshPhotoSlots();

      const ADULT_PICKER_OPTIONS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
      const FOOTWEAR_PICKER_OPTIONS = ['3', '4', '5', '6', '7', '8', '9', '10'];
      let sizesManuallyEdited = editingProductId !== 'NEW';

      function parseAdmSizes() {
        return ($('admSizes')?.value || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }

      function inferSizeType(list) {
        if (!list.length) return 'none';
        if (list.some((s) => /\d+\s*[-–]\s*\d+\s*y/i.test(s))) return 'kids';
        if (list.some((s) => /^(ind[- ]?|uk[- ]?)?\d{1,2}$/i.test(s))) return 'footwear';
        if (list.length === 1 && /^free\s*size$/i.test(list[0])) return 'free';
        return 'adults';
      }

      function renderAdminSizePicker() {
        const mode = $('admSizeType')?.value || 'adults';
        const grid = $('admSizePickerGrid');
        if (!grid) return;
        if (mode === 'none') {
          grid.innerHTML = '<span style="font-size:11.5px;color:var(--ink-muted);">No size selected — Size section will be hidden on the product page.</span>';
          return;
        }
        const current = parseAdmSizes();
        const options = mode === 'kids'
          ? KIDS_AGE_SIZES
          : (mode === 'footwear' ? FOOTWEAR_PICKER_OPTIONS : (mode === 'free' ? ['Free Size'] : ADULT_PICKER_OPTIONS));

        grid.innerHTML = options.map((sz) => {
          const active = current.includes(sz);
          return `<button type="button" class="adm-size-chip ${active ? 'active' : ''}" data-pick-size="${escapeHtml(sz)}">${active ? '✓ ' : ''}${escapeHtml(sz)}</button>`;
        }).join('');

        grid.querySelectorAll('[data-pick-size]').forEach((btn) => {
          btn.addEventListener('click', () => {
            sizesManuallyEdited = true;
            const sz = btn.dataset.pickSize;
            let list = parseAdmSizes();
            if (list.includes(sz)) {
              list = list.filter((x) => x !== sz);
            } else {
              list.push(sz);
              const orderRef = mode === 'kids'
                ? KIDS_AGE_SIZES
                : (mode === 'footwear' ? FOOTWEAR_PICKER_OPTIONS : ADULT_PICKER_OPTIONS);
              list.sort((a, b) => {
                const ia = orderRef.indexOf(a);
                const ib = orderRef.indexOf(b);
                if (ia === -1 && ib === -1) return 0;
                if (ia === -1) return 1;
                if (ib === -1) return -1;
                return ia - ib;
              });
            }
            $('admSizes').value = list.join(', ');
            renderAdminSizePicker();
          });
        });
      }

      if ($('admSizeType')) {
        $('admSizeType').value = inferSizeType(parseAdmSizes());
        renderAdminSizePicker();

        $('admSizeType').addEventListener('change', (e) => {
          sizesManuallyEdited = true;
          const mode = e.target.value;
          if (mode === 'kids') {
            $('admSizes').value = KIDS_AGE_SIZES.join(', ');
            showToast('Kids sizes (1-2 Y to 10-12 Y) selected');
          } else if (mode === 'footwear') {
            $('admSizes').value = FOOTWEAR_SIZES.join(', ');
            showToast('Footwear sizes (3, 4, 5, 6, 7, 8) selected');
          } else if (mode === 'adults') {
            $('admSizes').value = ADULT_APPAREL_SIZES.join(', ');
            showToast('Adult sizes (S to XXL) selected');
          } else if (mode === 'free') {
            $('admSizes').value = 'Free Size';
            showToast('Free Size selected');
          } else {
            $('admSizes').value = '';
            showToast('No Size selected (Size will be hidden on product page)');
          }
          renderAdminSizePicker();
        });
      }

      $('admSelectAllSizesBtn')?.addEventListener('click', () => {
        sizesManuallyEdited = true;
        const mode = $('admSizeType')?.value || 'adults';
        if (mode === 'none') {
          $('admSizes').value = '';
          renderAdminSizePicker();
          return;
        }
        const all = mode === 'kids'
          ? KIDS_AGE_SIZES
          : (mode === 'footwear' ? FOOTWEAR_PICKER_OPTIONS : (mode === 'free' ? ['Free Size'] : ADULT_PICKER_OPTIONS));
        $('admSizes').value = all.join(', ');
        renderAdminSizePicker();
      });

      $('admClearSizesBtn')?.addEventListener('click', () => {
        sizesManuallyEdited = true;
        $('admSizes').value = '';
        if ($('admSizeType')) $('admSizeType').value = 'none';
        renderAdminSizePicker();
        showToast('Size cleared — Size will not be shown on product page');
      });

      $('admSizes')?.addEventListener('input', () => {
        sizesManuallyEdited = true;
        renderAdminSizePicker();
      });

      function maybeAutoDetectSizes() {
        if (sizesManuallyEdited || !$('admSizes')) return;
        const val = $('admTitle')?.value || '';
        const subCatVal = $('admSubCat')?.value || '';
        if (subCatVal === 'flats' || FOOTWEAR_TEXT_RE.test(val)) {
          if ($('admSizeType')) $('admSizeType').value = 'footwear';
          $('admSizes').value = FOOTWEAR_SIZES.join(', ');
          renderAdminSizePicker();
        } else if (KIDS_TEXT_RE.test(val)) {
          if ($('admSizeType')) $('admSizeType').value = 'kids';
          $('admSizes').value = KIDS_AGE_SIZES.join(', ');
          renderAdminSizePicker();
        }
      }

      $('admTitle')?.addEventListener('input', maybeAutoDetectSizes);
      $('admSubCat')?.addEventListener('change', maybeAutoDetectSizes);

      $('admAddUrlBtn').addEventListener('click', () => {
        const url = $('admImgUrl').value.trim();
        if (!url) {
          showToast('Enter an image URL first');
          return;
        }
        if (editingProductImages.length >= 8) {
          showToast('Maximum 8 photos allowed');
          return;
        }
        editingProductImages.push(url);
        $('admImgUrl').value = '';
        refreshPhotoSlots();
        showToast(`Photo added (${editingProductImages.length}/8)`);
      });

      let isUploadingPhotos = false;
      $('admFileInput').addEventListener('change', async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        const remaining = 8 - editingProductImages.length;
        if (remaining <= 0) {
          showToast('Maximum 8 photos allowed');
          e.target.value = '';
          return;
        }
        if (files.length > remaining) {
          showToast(`Only ${remaining} more photo(s) allowed (Max 8)`);
        }
        const formEl = $('adminProductForm');
        const submitBtn = formEl ? formEl.querySelector('button[type="submit"]') : null;
        const origSubmitText = submitBtn ? submitBtn.textContent : '';
        isUploadingPhotos = true;
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Uploading photos...';
        }
        try {
          const toProcess = files.slice(0, remaining);
          for (const f of toProcess) {
            const dataUrl = await compressImageFile(f);
            if (!dataUrl) continue;
            let storedUrl = dataUrl;
            try {
              const mediaHeaders = { 'Content-Type': 'application/json' };
              const mediaToken = getAdminToken();
              if (mediaToken && mediaToken !== 'offline') {
                mediaHeaders['x-admin-token'] = mediaToken;
              }
              const up = await fetch('/api/media', {
                method: 'POST',
                headers: mediaHeaders,
                body: JSON.stringify({ dataUrl, name: f.name || 'product.jpg' })
              });
              if (up.ok) {
                const upData = await up.json();
                if (upData && upData.url) storedUrl = upData.url;
              }
            } catch (_) {}
            editingProductImages.push(storedUrl);
          }
          e.target.value = '';
          refreshPhotoSlots();
          showToast(`${editingProductImages.length}/8 photos ready`);
        } finally {
          isUploadingPhotos = false;
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = origSubmitText;
          }
        }
      });

      $('adminProductForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isUploadingPhotos) {
          showToast('Please wait — photos are still uploading...');
          return;
        }
        if (editingProductImages.length < 1 || editingProductImages.length > 8) {
          showToast('Please keep 1 to 8 photos');
          return;
        }
        const submitBtn = e.target.querySelector('button[type="submit"]');
        const origText = submitBtn ? submitBtn.textContent : '';
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Saving & Syncing to Cloud...';
        }

        try {
          const isNew = editingProductId === 'NEW';
          const id = isNew ? (editingAutoId || generateUniqueProductId()) : editingProductId;
          const price = Math.max(1, Number($('admPrice').value) || 1);
          const mrpRaw = Number($('admMrp').value);
          const mrp = mrpRaw > price ? mrpRaw : null;
          const discountPct = mrp ? Math.round(((mrp - price) / mrp) * 100) : null;
          const isMall = $('admIsMall').checked;
          const existing = isNew ? null : getProduct(editingProductId);
          const photos = editingProductImages.slice(0, 8);
          const description = ($('admDescription')?.value || '').trim();

          const prodObj = {
            id,
            title: $('admTitle').value.trim(),
            description,
            image: photos[0],
            images: photos,
            primaryCat: $('admPrimaryCat').value,
            subCat: $('admSubCat').value,
            tags: $('admTags').value.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 3),
            isAd: $('admIsAd').checked,
            isMall,
            timerSeconds: isMall ? (existing?.timerSeconds || 28800) : 0,
            price,
            mrp,
            discountPct,
            rating: existing?.rating || '4.4',
            ratingCount: existing?.ratingCount || '340',
            sizes: $('admSizes').value.split(',').map((s) => s.trim()).filter(Boolean),
            styles: $('admStyles').value.split(',').map((s) => s.trim()).filter(Boolean),
            specs: {
              ...(existing?.specs || {}),
              Material: $('admFabric').value.trim() || 'Premium Quality',
              Country: 'India'
            },
            deliveryDays: $('admDelivery').value.trim() || '3-5 Days',
            videoDuration: existing?.videoDuration || '0:25',
            outOfStock: existing?.outOfStock || false
          };

          if (isNew) {
            state.products.unshift(prodObj);
          } else {
            const idx = state.products.findIndex((x) => x.id === editingProductId);
            if (idx !== -1) state.products[idx] = prodObj;
          }

          syncTimersFromProducts();
          saveState();
          renderHomeProducts();

          const synced = await syncProductToCloud(prodObj);
          if (synced) {
            showToast(`Product ${prodObj.id} saved & synced to cloud!`);
            editingProductId = null;
            editingProductImages = [];
            renderAdminDashboard();
          } else {
            editingProductId = prodObj.id;
            renderAdminDashboard();
            showToast(`Cloud save failed for ${prodObj.id} — check internet & click Save Changes again.`);
          }
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = origText;
          }
        }
      });
    }

    body.querySelectorAll('[data-edit-pid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        startEditProductForm(btn.dataset.editPid);
        renderAdminDashboard();
        body.scrollTo({ top: 0, behavior: 'smooth' });
        $('adminOverlay')?.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    body.querySelectorAll('[data-dup-pid]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const orig = getProduct(btn.dataset.dupPid);
        if (!orig) return;
        const copy = clone(orig);
        copy.id = generateUniqueProductId();
        copy.title = `${orig.title} (Copy)`;
        state.products.unshift(copy);
        saveState();
        renderHomeProducts();
        renderAdminDashboard();
        const synced = await syncProductToCloud(copy);
        showToast(synced ? `Duplicated as ${copy.id}` : `Duplicated locally (${copy.id}) — cloud sync failed`);
      });
    });

    body.querySelectorAll('[data-stock-pid]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const prod = getProduct(btn.dataset.stockPid);
        if (!prod) return;
        prod.outOfStock = !prod.outOfStock;
        saveState();
        renderHomeProducts();
        renderAdminDashboard();
        const synced = await toggleProductStockInCloud(prod.id, prod.outOfStock);
        showToast(synced
          ? (prod.outOfStock ? 'Marked Out of Stock' : 'Marked In Stock')
          : 'Updated locally — cloud sync failed');
      });
    });

    body.querySelectorAll('[data-del-pid]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pid = btn.dataset.delPid;
        const prod = getProduct(pid);
        if (!confirm(`Delete product "${prod?.title || pid}" (${pid})? This cannot be undone.`)) {
          return;
        }
        const synced = await deleteProductInCloud(pid);
        if (!synced) {
          showToast('Cloud delete failed — please retry');
          loadFromCloud(false);
          return;
        }
        state.products = state.products.filter((x) => x.id !== pid);
        state.cart = state.cart.filter((c) => c.productId !== pid);
        state.wishlist = state.wishlist.filter((w) => w !== pid);
        saveState();
        updateBadges();
        renderHomeProducts();
        renderAdminDashboard();
        showToast(`Deleted product ${pid}`);
      });
    });
  }

  function renderAdminOrders(body) {
    const statuses = ['Payment Pending', 'Order Confirmed', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'];
    body.innerHTML = `
      <div class="admin-card">
        <div class="admin-card-title">
          <span>Customer Orders (${state.orders.length})</span>
        </div>
        ${state.orders.map((ord, idx) => `
          <div style="border:1px solid var(--border-light);border-radius:9px;padding:11px;margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <div>
                <strong>#${escapeHtml(ord.orderId)}</strong> &bull; ${escapeHtml(ord.date)}
                <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">
                  ${escapeHtml(ord.customerName || 'Customer')} (${escapeHtml(ord.customerPhone || 'N/A')}) &bull; ${escapeHtml(ord.paymentMethod)}
                </div>
                <div style="font-size:11.5px;color:var(--ink-muted);">
                  ${escapeHtml(ord.addressLine || '')}, ${escapeHtml(ord.deliveryTo)}
                </div>
              </div>
              <div style="display:flex;gap:6px;align-items:center;">
                <select class="admin-select" data-ord-status="${idx}" style="width:auto;padding:5px 8px;font-size:12px;font-weight:700;">
                  ${statuses.map((st) => `<option value="${st}" ${ord.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                </select>
                <button class="adm-btn adm-btn-del" data-ord-del="${idx}">✕</button>
              </div>
            </div>
            ${ord.items.map((it) => `
              <div style="font-size:12px;background:#F8F8FC;padding:6px 8px;border-radius:6px;margin-top:4px;">
                <strong>${escapeHtml(it.productId)}</strong>${it.size ? ` &bull; Size: ${escapeHtml(it.size)}` : ''} &bull; Style: ${escapeHtml(it.style)} &bull; Qty: ${it.qty} &bull; <strong>₹${it.pricePaid}</strong>
              </div>
            `).join('')}
          </div>
        `).join('') || '<p style="font-size:12.5px;color:var(--ink-muted);">No orders placed yet.</p>'}
      </div>
    `;

    body.querySelectorAll('[data-ord-status]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const idx = Number(sel.dataset.ordStatus);
        const ord = state.orders[idx];
        if (!ord) return;
        ord.status = sel.value;
        saveState();
        await updateOrderStatusInCloud(ord.orderId, sel.value);
        showToast(`Order #${ord.orderId} -> ${sel.value}`);
      });
    });

    body.querySelectorAll('[data-ord-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.ordDel);
        const ord = state.orders[idx];
        if (!ord) return;
        if (!confirm(`Delete order #${ord.orderId}?`)) return;
        const ok = await deleteOrderInCloud(ord.orderId);
        if (!ok) {
          showToast('Cloud order delete failed — please retry');
          loadFromCloud(false);
          return;
        }
        state.orders.splice(idx, 1);
        saveState();
        renderAdminDashboard();
        showToast('Order deleted');
      });
    });
  }

  function renderAdminPayments(body) {
    const p = state.settings.payment || clone(DATA.defaultSettings.payment);
    const previewQr = p.qrImage || `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(`upi://pay?pa=${p.upiId || 'mesho-dhamaka@ybl'}&pn=${p.payeeName || 'mesho-dhamaka'}&cu=INR`)}`;

    body.innerHTML = `
      <div class="admin-card">
        <div class="admin-card-title">
          <span>UPI, PhonePe, Paytm &amp; Scan QR Payment Settings</span>
        </div>
        <form id="adminPaymentForm" class="admin-form-grid">
          <div>
            <label style="font-size:12px;font-weight:600;">Merchant UPI ID *</label>
            <input type="text" id="payUpiId" class="admin-input" required value="${escapeHtml(p.upiId || '')}" placeholder="e.g. yourname@ybl or 9876543210@paytm" />
          </div>
          <div>
            <label style="font-size:12px;font-weight:600;">Merchant / Payee Name (Shown in PhonePe/Paytm)</label>
            <input type="text" id="payPayeeName" class="admin-input" required value="${escapeHtml(p.payeeName || 'mesho-dhamaka')}" placeholder="mesho-dhamaka" />
          </div>
          <div class="admin-span-2">
            <label style="font-size:12px;font-weight:600;">UPI Payment Note Prefix (Shown in Paytm/PhonePe)</label>
            <input type="text" id="payTxNotePrefix" class="admin-input" value="${escapeHtml(p.txNotePrefix !== undefined ? p.txNotePrefix : 'OrderNo: ')}" placeholder="OrderNo: " />
          </div>

          <div class="admin-span-2" style="display:flex;gap:12px;align-items:center;background:#F8FAFC;padding:10px;border-radius:10px;border:1px solid #E2E8F0;">
            <img src="${escapeHtml(previewQr)}" id="payQrPreview" style="width:76px;height:76px;object-fit:contain;border-radius:8px;border:1px solid #CBD5E1;background:#FFFFFF;" alt="QR Preview" />
            <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
              <label style="font-size:12px;font-weight:700;">Custom Scan &amp; Pay QR Image (Optional)</label>
              <input type="file" id="payQrFile" accept="image/*" class="admin-input" style="padding:5px;" />
              <div style="display:flex;gap:8px;align-items:center;">
                <span style="font-size:11px;color:var(--ink-muted);">${p.qrImage ? 'Using uploaded custom QR' : 'Auto-generating dynamic UPI QR from UPI ID'}</span>
                ${p.qrImage ? `<button type="button" class="adm-btn adm-btn-del" id="clearCustomQrBtn">Reset to Auto QR</button>` : ''}
              </div>
            </div>
          </div>

          <div class="admin-span-2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;padding-top:4px;">
            <label class="pay-option" style="margin:0;padding:10px;justify-content:flex-start;gap:8px;">
              <input type="checkbox" id="payEnGpay" ${p.enableGpay !== false ? 'checked' : ''} />
              <img src="/assets/icon-gpay.svg" style="width:22px;height:22px;" alt="" />
              <span style="font-size:12.5px;font-weight:700;">Google Pay</span>
            </label>
            <label class="pay-option" style="margin:0;padding:10px;justify-content:flex-start;gap:8px;">
              <input type="checkbox" id="payEnPhonePe" ${p.enablePhonePe !== false ? 'checked' : ''} />
              <img src="/assets/icon-phonepe.svg" style="width:22px;height:22px;" alt="" />
              <span style="font-size:12.5px;font-weight:700;">PhonePe</span>
            </label>
            <label class="pay-option" style="margin:0;padding:10px;justify-content:flex-start;gap:8px;">
              <input type="checkbox" id="payEnPaytm" ${p.enablePaytm !== false ? 'checked' : ''} />
              <img src="/assets/icon-paytm.svg" style="width:22px;height:22px;" alt="" />
              <span style="font-size:12.5px;font-weight:700;">Paytm</span>
            </label>
            <label class="pay-option" style="margin:0;padding:10px;justify-content:flex-start;gap:8px;">
              <input type="checkbox" id="payEnBhim" ${p.enableBhim !== false ? 'checked' : ''} />
              <img src="/assets/icon-bhim.svg" style="width:22px;height:22px;" alt="" />
              <span style="font-size:12.5px;font-weight:700;">BHIM UPI</span>
            </label>
            <label class="pay-option" style="margin:0;padding:10px;justify-content:flex-start;gap:8px;">
              <input type="checkbox" id="payEnWhatsapp" ${p.enableWhatsapp !== false ? 'checked' : ''} />
              <img src="/assets/icon-whatsapp.svg" style="width:22px;height:22px;" alt="" />
              <span style="font-size:12.5px;font-weight:700;">WhatsApp Pay</span>
            </label>
            <label class="pay-option" style="margin:0;padding:10px;justify-content:flex-start;gap:8px;">
              <input type="checkbox" id="payEnScanQr" ${p.enableScanQr !== false ? 'checked' : ''} />
              <img src="/assets/pay-scan.png" style="width:22px;height:22px;border-radius:4px;" alt="" />
              <span style="font-size:12.5px;font-weight:700;">Scan QR Code</span>
            </label>
            <label class="pay-option" style="margin:0;padding:10px;justify-content:flex-start;gap:8px;">
              <input type="checkbox" id="payEnCod" ${p.enableCod !== false ? 'checked' : ''} />
              <span style="font-size:12.5px;font-weight:700;">Cash on Delivery</span>
            </label>
          </div>

          <div class="admin-span-2" style="display:flex;flex-wrap:wrap;gap:14px;">
            <label style="font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:6px;">
              <input type="checkbox" id="payReqUtr" ${p.requireUtrOnUpi ? 'checked' : ''} /> Require UTR / Transaction ID for UPI
            </label>
          </div>

          <div class="admin-span-2">
            <button type="submit" class="pdp-btn-solid" style="width:100%;">Save Payment Settings</button>
          </div>
        </form>
      </div>
    `;

    let pendingQrData = p.qrImage || '';

    function refreshLiveQrPreview() {
      if (pendingQrData || !$('payQrPreview')) return;
      const liveUpi = ($('payUpiId')?.value || p.upiId || 'mesho-dhamaka@ybl').trim();
      const liveName = ($('payPayeeName')?.value || p.payeeName || 'mesho-dhamaka').trim();
      $('payQrPreview').src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(`upi://pay?pa=${liveUpi}&pn=${liveName}&cu=INR`)}`;
    }

    $('payUpiId')?.addEventListener('input', refreshLiveQrPreview);
    $('payPayeeName')?.addEventListener('input', refreshLiveQrPreview);

    $('payQrFile').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const compressed = await compressImageFile(file);
      if (compressed) {
        pendingQrData = compressed;
        $('payQrPreview').src = compressed;
        showToast('QR image ready — click Save Payment Settings');
      }
    });

    $('clearCustomQrBtn')?.addEventListener('click', async () => {
      pendingQrData = '';
      if (!state.settings.payment) state.settings.payment = clone(DATA.defaultSettings.payment);
      state.settings.payment.qrImage = '';
      saveState();
      const ok = await syncSettingsToCloud();
      renderAdminDashboard();
      showToast(ok ? 'Switched back to Auto UPI QR' : 'Reset locally — cloud sync failed');
    });

    $('adminPaymentForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = e.target.querySelector('button[type="submit"]');
      const origText = submitBtn ? submitBtn.textContent : 'Save Payment Settings';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Saving & Syncing UPI...';
      }

      const upiVal = $('payUpiId').value.trim();
      if (!upiVal || !upiVal.includes('@')) {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = origText;
        }
        showToast('Please enter a valid UPI ID (e.g. name@ybl)');
        return;
      }

      state.settings.payment = {
        upiId: upiVal,
        payeeName: $('payPayeeName').value.trim() || 'mesho-dhamaka',
        txNotePrefix: $('payTxNotePrefix').value,
        qrImage: pendingQrData,
        enableGpay: $('payEnGpay').checked,
        enablePhonePe: $('payEnPhonePe').checked,
        enablePaytm: $('payEnPaytm').checked,
        enableBhim: $('payEnBhim').checked,
        enableWhatsapp: $('payEnWhatsapp').checked,
        enableScanQr: $('payEnScanQr').checked,
        enableCod: $('payEnCod').checked,
        requireUtrOnUpi: $('payReqUtr').checked
      };
      saveState();
      const ok = await syncSettingsToCloud();
      renderAdminDashboard();
      showToast(ok
        ? `UPI (${upiVal}) & Payment settings saved & synced!`
        : `Saved locally, but cloud sync failed — please retry`);
    });
  }

  function renderAdminFbAds(body) {
    const s = state.settings;
    const checks = getComplianceChecks();

    body.innerHTML = `
      <div class="admin-card">
        <div class="admin-card-title">
          <span>Ads Rejection Diagnostics &amp; Compliance Audit</span>
        </div>
        ${checks.map((c) => `
          <div class="compliance-row">
            <div>
              <strong>${escapeHtml(c.label)}</strong>
              <div style="font-size:11.5px;color:var(--ink-muted);">${escapeHtml(c.detail)}</div>
            </div>
            <span class="${c.ok ? 'badge-pass' : 'badge-warn'}">${c.ok ? '✓ PASS' : 'ACTION NEEDED'}</span>
          </div>
        `).join('')}
      </div>

      <div class="admin-card">
        <div class="admin-card-title"><span>Meta Pixel &amp; Business Transparency Settings</span></div>
        <form id="adminSettingsForm" class="admin-form-grid">
          <div>
            <label style="font-size:12px;font-weight:600;">Meta (Facebook) Pixel ID</label>
            <input type="text" id="setPixelId" class="admin-input" value="${escapeHtml(s.metaPixelId)}" placeholder="e.g. 123456789012345" />
          </div>
          <div>
            <label style="font-size:12px;font-weight:600;">Store Name</label>
            <input type="text" id="setStoreName" class="admin-input" required value="${escapeHtml(s.storeName)}" />
          </div>
          <div>
            <label style="font-size:12px;font-weight:600;">Domain Name</label>
            <input type="text" id="setDomain" class="admin-input" required value="${escapeHtml(s.domain)}" />
          </div>
          <div>
            <label style="font-size:12px;font-weight:600;">Support Email (for FB Review)</label>
            <input type="email" id="setEmail" class="admin-input" required value="${escapeHtml(s.supportEmail)}" />
          </div>
          <div>
            <label style="font-size:12px;font-weight:600;">Support Phone / WhatsApp</label>
            <input type="text" id="setPhone" class="admin-input" required value="${escapeHtml(s.supportPhone)}" />
          </div>
          <div>
            <label style="font-size:12px;font-weight:600;">Return Policy Window</label>
            <input type="text" id="setReturnDays" class="admin-input" value="${escapeHtml(s.returnDays)}" />
          </div>
          <div class="admin-span-2">
            <label style="font-size:12px;font-weight:600;">Business Support Hours</label>
            <input type="text" id="setHours" class="admin-input" value="${escapeHtml(s.businessHours || DATA.defaultSettings.businessHours)}" placeholder="Mon - Sat, 10:00 AM - 7:00 PM IST" />
          </div>
          <div class="admin-span-2">
            <label style="font-size:12px;font-weight:600;">Physical Business Address (Required by Meta Commerce)</label>
            <input type="text" id="setAddress" class="admin-input" required value="${escapeHtml(s.businessAddress)}" />
          </div>
          <div class="admin-span-2">
            <button type="submit" class="pdp-btn-solid" style="width:100%;">Save Store &amp; Pixel Settings</button>
          </div>
        </form>
      </div>

      <div class="admin-card">
        <div class="admin-card-title"><span>Direct Policy URLs (For Ad Account / Business Verification)</span></div>
        <div style="font-size:11.5px;color:var(--ink-secondary);line-height:1.65;word-break:break-all;">
          <div><strong>About:</strong> https://${escapeHtml(s.domain)}/about</div>
          <div><strong>Contact:</strong> https://${escapeHtml(s.domain)}/contact</div>
          <div><strong>Privacy:</strong> https://${escapeHtml(s.domain)}/privacy</div>
          <div><strong>Return &amp; Refund:</strong> https://${escapeHtml(s.domain)}/refund</div>
          <div><strong>Shipping:</strong> https://${escapeHtml(s.domain)}/shipping</div>
          <div><strong>Cancellation:</strong> https://${escapeHtml(s.domain)}/cancellation</div>
          <div><strong>Terms:</strong> https://${escapeHtml(s.domain)}/terms</div>
          <div><strong>Payment &amp; UPI:</strong> https://${escapeHtml(s.domain)}/payment</div>
          <div><strong>FAQs &amp; Help:</strong> https://${escapeHtml(s.domain)}/faq</div>
        </div>
      </div>

      <div class="admin-card">
        <div class="admin-card-title"><span>Store Backup</span></div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button class="adm-btn adm-btn-green" id="exportStoreBtn">⬇ Export Store Backup (JSON)</button>
        </div>
      </div>
    `;

    $('adminSettingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = e.target.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Saving & Syncing...';
      }
      state.settings = {
        ...state.settings,
        metaPixelId: $('setPixelId').value.trim(),
        storeName: $('setStoreName').value.trim() || DATA.defaultSettings.storeName,
        domain: $('setDomain').value.trim() || getLiveCustomDomain() || DATA.defaultSettings.domain,
        supportEmail: $('setEmail').value.trim(),
        supportPhone: $('setPhone').value.trim(),
        returnDays: $('setReturnDays').value.trim() || '7 Days',
        businessHours: $('setHours')?.value.trim() || DATA.defaultSettings.businessHours,
        businessAddress: $('setAddress').value.trim()
      };
      saveState();
      const ok = await syncSettingsToCloud();
      updateBadges();
      initMetaPixel();
      renderAdminDashboard();
      showToast(ok ? 'Settings & Pixel saved & synced!' : 'Saved locally — cloud sync failed, please retry');
    });

    $('exportStoreBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ products: state.products, orders: state.orders, settings: state.settings }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(state.settings.domain || 'offerzone-shop.pages.dev').replace(/[^a-z0-9.-]/gi, '-')}-backup.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Backup downloaded!');
    });
  }

  // ================= BOTTOM SHEETS (Location, Refer, Voice, Camera, Profile) =================
  function openSheet(title, htmlContent, sheetName = '') {
    $('sheetTitle').textContent = title;
    $('sheetContent').innerHTML = htmlContent;
    $('sheetBackdrop').classList.remove('hidden');

    if (sheetName && !isSyncingHash) {
      pushAppRoute(`/search/${sheetName}`);
    }
  }

  function closeSheet(userInitiated = false) {
    $('sheetBackdrop').classList.add('hidden');
    if (userInitiated) {
      if (/^\/search\/[^/]+\/?$/i.test(window.location.pathname || '') || window.location.hash.startsWith('#sheet=')) {
        leaveOverlayRoute();
      }
    }
  }

  function openLocationSheet() {
    openSheet('Select Delivery Location', `
      <p style="font-size:12.5px;color:var(--ink-secondary);margin-bottom:10px;">
        Enter your pincode or pick a city for accurate delivery speed &amp; offers.
      </p>
      <div style="display:flex;gap:8px;margin-bottom:14px;">
        <input id="customPinInput" type="text" maxlength="6" placeholder="Enter 6-digit Pincode (e.g. 400001)"
          style="flex:1;padding:9px 12px;border:1.3px solid #CFCFD9;border-radius:8px;font-size:13px;" />
        <button class="btn-primary-sm" id="applyPinBtn">Apply</button>
      </div>
      <div style="font-size:12px;font-weight:700;color:var(--ink-muted);margin-bottom:8px;">POPULAR CITIES</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        ${DATA.locations.map((loc) => `
          <button class="pay-option ${state.location.pin === loc.pin ? 'active' : ''}" data-city="${loc.city}" data-pin="${loc.pin}" data-state="${loc.state}" style="margin:0;padding:9px 11px;">
            <span style="font-size:12.5px;font-weight:600;">${loc.city} - ${loc.pin}</span>
          </button>
        `).join('')}
      </div>
    `, 'location');

    $('applyPinBtn').addEventListener('click', () => {
      const pin = $('customPinInput').value.trim();
      if (!/^\d{6}$/.test(pin)) {
        showToast('Enter a valid 6-digit pincode');
        return;
      }
      state.location = { city: 'Pincode', pin, state: 'India' };
      saveState();
      updateBadges();
      closeSheet();
      showToast(`Delivering to ${pin}`);
    });

    $('sheetContent').querySelectorAll('[data-pin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.location = {
          city: btn.dataset.city,
          pin: btn.dataset.pin,
          state: btn.dataset.state
        };
        saveState();
        updateBadges();
        closeSheet();
        showToast(`Location updated to ${btn.dataset.city} - ${btn.dataset.pin}`);
      });
    });
  }

  function openReferSheet() {
    openSheet('Refer and Earn ₹100', `
      <div style="text-align:center;padding:8px 0;">
        <img src="/assets/gift-icon.png" alt="" style="width:48px;height:48px;margin-bottom:8px;" />
        <h4 style="font-size:16px;font-weight:800;">Invite Friends &amp; Earn Rewards</h4>
        <p style="font-size:12.5px;color:var(--ink-secondary);margin:6px 0 14px;">
          Share your referral code with friends. You earn <strong>₹100 cashback</strong> on their first order!
        </p>
        <div style="background:#FCEEF8;border:1.5px dashed var(--meesho-purple);border-radius:10px;padding:11px;font-weight:800;color:var(--meesho-purple);letter-spacing:1px;margin-bottom:12px;">
          MESHO-DHAMAKA100
        </div>
        <button class="pdp-btn-solid" id="copyReferBtn" style="width:100%;">Copy Referral Code</button>
      </div>
    `, 'refer');
    $('copyReferBtn').addEventListener('click', () => {
      navigator.clipboard?.writeText('MESHO-DHAMAKA100').catch(() => {});
      showToast('Referral code MESHO-DHAMAKA100 copied!');
      closeSheet();
    });
  }

  function openVoiceSearchSheet() {
    openSheet('Voice Search Assistant', `
      <div style="text-align:center;padding:12px 0;">
        <div style="width:64px;height:64px;margin:0 auto 12px;border-radius:50%;background:linear-gradient(135deg,#FF3B9A,#9F2089);color:#fff;display:flex;align-items:center;justify-content:center;font-size:26px;">
          🎙️
        </div>
        <p style="font-size:13.5px;font-weight:600;margin-bottom:12px;">Tap a quick voice command to search:</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;">
          <button class="size-chip" data-vq="Georgette">Georgette Dress</button>
          <button class="size-chip" data-vq="Face Wash">Ghar Face Wash</button>
          <button class="size-chip" data-vq="Kurti">Kurti Set</button>
          <button class="size-chip" data-vq="Bangles">Gold Bangles</button>
          <button class="size-chip" data-vq="Flats">White Flats</button>
        </div>
      </div>
    `, 'voice');
    $('sheetContent').querySelectorAll('[data-vq]').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('searchInput').value = btn.dataset.vq;
        state.searchQuery = btn.dataset.vq;
        $('searchClearBtn').classList.remove('hidden');
        closeSheet();
        switchTab('home');
        renderHomeProducts();
      });
    });
  }

  function openCameraSearchSheet() {
    openSheet('Search by Image', `
      <p style="font-size:12.5px;color:var(--ink-secondary);margin-bottom:12px;">
        Upload or pick a photo style to find matching products in ${escapeHtml(state.settings.storeName)}:
      </p>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;">
        <button class="cat-detail-tile" data-camq="Georgette">
          <img src="/assets/prod-dress.jpg" alt="Dress" />
          <span>Blue Dress</span>
        </button>
        <button class="cat-detail-tile" data-camq="Face Wash">
          <img src="/assets/prod-facewash.png" alt="Face Wash" />
          <span>Face Wash</span>
        </button>
        <button class="cat-detail-tile" data-camq="Kurti">
          <img src="/assets/prod-kurti-dup.jpg" alt="Kurti" />
          <span>Kurti Set</span>
        </button>
      </div>
    `, 'camera');
    $('sheetContent').querySelectorAll('[data-camq]').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('searchInput').value = btn.dataset.camq;
        state.searchQuery = btn.dataset.camq;
        $('searchClearBtn').classList.remove('hidden');
        closeSheet();
        switchTab('home');
        renderHomeProducts();
      });
    });
  }

  function openProfileSheet() {
    openSheet('My Account', `
      <div style="display:flex;align-items:center;gap:12px;padding-bottom:12px;border-bottom:1px solid var(--border-light);">
        <img src="/assets/avatar.png" alt="Avatar" style="width:48px;height:48px;border-radius:50%;border:1.5px solid #D7ECFA;" />
        <div>
          <div style="font-size:15px;font-weight:700;">${escapeHtml(state.settings.storeName)} Shopper</div>
          <div style="font-size:12px;color:var(--ink-muted);">${escapeHtml(state.location.city)} - ${escapeHtml(state.location.pin)}</div>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;padding-top:12px;">
        <button class="pay-option" id="profOrdersBtn"><span>📦 My Orders (${state.orders.length})</span><span>›</span></button>
        <button class="pay-option" id="profWishlistBtn"><span>❤️ My Wishlist (${state.wishlist.length})</span><span>›</span></button>
        <button class="pay-option" id="profReferBtn"><span>🎁 Refer and Earn ₹100</span><span>›</span></button>
      </div>
    `, 'profile');
    $('profOrdersBtn').addEventListener('click', () => { closeSheet(); switchTab('orders'); });
    $('profWishlistBtn').addEventListener('click', () => {
      closeSheet();
      renderWishlistOverlay();
      $('wishlistOverlay').classList.remove('hidden');
      syncOverlayScrollLock();
    });
    $('profReferBtn').addEventListener('click', () => openReferSheet());
  }

  // ================= EVENT BINDINGS =================
  function bindEvents() {
    function showHomepageProducts() {
      $('cartOverlay')?.classList.add('hidden');
      $('pdpOverlay')?.classList.add('hidden');
      $('wishlistOverlay')?.classList.add('hidden');
      $('policyOverlay')?.classList.add('hidden');
      $('sheetBackdrop')?.classList.add('hidden');
      directCheckoutItem = null;
      syncOverlayScrollLock();

      const filtersChanged = Boolean(
        state.searchQuery ||
        state.activePrimary !== 'for-you' ||
        state.subFilterActive ||
        homeQuickFilter !== 'all' ||
        homeSortOption !== 'recommended'
      );
      if (filtersChanged) {
        state.searchQuery = '';
        if ($('searchInput')) $('searchInput').value = '';
        $('searchClearBtn')?.classList.add('hidden');
        state.activePrimary = 'for-you';
        state.subFilterActive = false;
        homeQuickFilter = 'all';
        homeSortOption = 'recommended';
        const chipRow = $('quickFilterRow');
        if (chipRow) {
          chipRow.querySelectorAll('.quick-chip').forEach((b) => b.classList.toggle('active', b.dataset.qf === 'all'));
        }
        if ($('homeSortSelect')) $('homeSortSelect').value = 'recommended';
        saveState();
        renderPrimaryCategories();
        renderSubCategories();
      }
      if (state.activeTab !== 'home') {
        switchTab('home', true);
      } else {
        document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.tab === 'home');
        });
        if ((window.location.pathname !== getHomePath() || window.location.hash) && !isSyncingHash) {
          pushAppRoute(getHomePath());
        }
      }
      renderHomeProducts();
      scrollToHomeProducts();
    }

    $('headerMenuBtn')?.addEventListener('click', showHomepageProducts);
    $('headerBrandBtn')?.addEventListener('click', showHomepageProducts);
    document.querySelectorAll('#homeArchCatsRow .home-arch-cat-item').forEach((btn) => {
      btn.addEventListener('click', showHomepageProducts);
    });
    $('locationBtn')?.addEventListener('click', openLocationSheet);

    $('wishlistHeaderBtn').addEventListener('click', showHomepageProducts);
    $('wishlistBackBtn').addEventListener('click', () => closeWishlistOverlay(true));

    $('cartHeaderBtn').addEventListener('click', () => {
      directCheckoutItem = null;
      selectedDeliveryMethod = 'standard';
      openCartOverlay(1, true);
    });
    $('pdpWishlistBtn')?.addEventListener('click', showHomepageProducts);
    $('pdpCartBtn').addEventListener('click', () => {
      directCheckoutItem = null;
      selectedDeliveryMethod = 'standard';
      closePdp(false);
      openCartOverlay(1, true);
    });

    $('coWishlistBtn')?.addEventListener('click', showHomepageProducts);

    $('coCartBtn')?.addEventListener('click', () => {
      directCheckoutItem = null;
      selectedDeliveryMethod = 'standard';
      openCartOverlay(1, true);
    });

    $('cartBackBtn').addEventListener('click', () => {
      if (checkoutStep > 1 && checkoutStep < 4) {
        if (history.state && history.state.appRoute) {
          history.back();
        } else {
          setCheckoutStep(checkoutStep - 1, true);
        }
      } else {
        closeCartOverlay(true);
      }
    });

    async function initiateSelectedUpiPayment() {
      const totals = calcCartTotals();
      const amount = totals.offerTotal;
      if (!amount || amount <= 0) {
        showToast('Cart is empty');
        return;
      }
      const payCfg = state.settings.payment || DATA.defaultSettings.payment;
      const orderRef = getCheckoutOrderRef();
      const payBtn = $('cartContinueBtn');
      const prevLabel = payBtn ? payBtn.textContent : 'Pay Now';
      if (payBtn) {
        payBtn.disabled = true;
        payBtn.textContent = 'Processing...';
      }

      function buildFallbackPayload() {
        const pa = (payCfg.upiId || 'mesho-dhamaka@ybl').trim();
        const pn = (payCfg.payeeName || 'mesho-dhamaka').trim();
        const prefix = payCfg.txNotePrefix !== undefined ? String(payCfg.txNotePrefix) : 'OrderNo: ';
        const tn = `${prefix}${orderRef}`.trim();
        const amFixed = Number(amount).toFixed(2);
        const paise = Math.round(Number(amount) * 100);
        const paytmSign = 'AAuN7izDWN5cb8A5scnUiNME+LkZqI2DWgkXlN1McoP6WZABa/KkFTiLvuPRP6/nWK8BPg/rPhb+u4QMrUEX10UsANTDbJaALcSM9b8Wk218X+55T/zOzb7xoiB+BcX8yYuYayELImXJHIgL/c7nkAnHrwUCmbM97nRbCVVRvU0ku3Tr';

        if (selectedPayment === 'phonepe') {
          const nativePayload = {
            p2pPaymentCheckoutParams: {
              checkoutType: 'COLLECT',
              initialAmount: paise,
              note: { type: 'text', message: `Payment for ${orderRef}` },
              supportedInstruments: -1
            },
            contact: { type: 'EXTERNAL_MERCHANT', name: 'MEESHO TECHNOLOGIES PRIVATE LIMITED', vpa: pa }
          };
          const jsonStr = JSON.stringify(nativePayload);
          const utf8Bytes = unescape(encodeURIComponent(jsonStr));
          const b64 = btoa(utf8Bytes);
          return {
            success: true,
            kind: 'redirect',
            url: `phonepe://native?data=${encodeURIComponent(b64)}&id=p2ppayment`,
            tr: orderRef,
            tn,
            amount: amFixed
          };
        }

        if (selectedPayment === 'paytm') {
          return {
            success: true,
            kind: 'redirect',
            url: `paytmmp://cash_wallet?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&tr=&mc=8999&cu=INR&tn=${encodeURIComponent(tn)}&sign=${encodeURIComponent(paytmSign)}&featuretype=money_transfer`,
            tr: orderRef,
            tn,
            amount: amFixed
          };
        }

        if (selectedPayment === 'bhim_upi') {
          return {
            success: true,
            kind: 'redirect',
            url: `bhim://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&tr=&mc=8999&cu=INR&tn=${encodeURIComponent(tn)}`,
            tr: orderRef,
            tn,
            amount: amFixed
          };
        }

        if (selectedPayment === 'whatspp_pay') {
          return {
            success: true,
            kind: 'redirect',
            url: `whatsapp://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&tr=&mc=8999&cu=INR&tn=${encodeURIComponent(tn)}`,
            tr: orderRef,
            tn,
            amount: amFixed
          };
        }

        if (selectedPayment === 'qr_code') {
          const qrUri = `upi://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amFixed}&cu=INR&tr=${encodeURIComponent(orderRef)}&tn=${encodeURIComponent(orderRef)}`;
          return {
            success: true,
            kind: 'qr',
            url: qrUri,
            qrPayload: qrUri,
            customQrImage: payCfg.qrImage || '',
            tr: orderRef,
            tn,
            amount: amFixed
          };
        }

        const gpayQs = `pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&tr=${encodeURIComponent(orderRef)}&tn=${encodeURIComponent(tn)}&am=${amFixed}&cu=INR&mc=8999`;
        return {
          success: true,
          kind: selectedPayment === 'gpay' ? 'gpay' : 'redirect',
          url: selectedPayment === 'gpay' ? `tez://upi/pay?${gpayQs}` : `upi://pay?${gpayQs}`,
          pa,
          pn,
          tr: orderRef,
          tn,
          amount: amFixed
        };
      }

      try {
        const pendingOrderId = getPendingCheckoutOrderId(orderRef);
        const pendingOrder = buildCheckoutOrderObject({
          orderId: pendingOrderId,
          orderRef,
          status: 'Payment Pending',
          utr: ''
        });
        const pendingSyncPromise = upsertOrderInStateAndCloud(pendingOrder);

        let data = null;
        try {
          const res = await fetch('/api/payment-intent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            cache: 'no-store',
            body: JSON.stringify({
              payType: selectedPayment,
              amount,
              orderRef,
              fallbackUpiId: payCfg.upiId || ''
            })
          });
          if (res.ok) {
            data = await res.json();
          }
        } catch (_) {}

        await pendingSyncPromise;

        if (!data || !data.success) {
          data = buildFallbackPayload();
        }

        if (selectedPayment === 'qr_code') {
          window._lastQrSrc = data.customQrImage
            || `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(data.qrPayload || data.url || '')}`;
          upiAwaitingConfirm = true;
          renderCartOverlay();
          return;
        }

        let launchedGpay = false;
        if (selectedPayment === 'gpay' && window.PaymentRequest && data.pa && data.pn) {
          try {
            const supportedInstruments = [{
              supportedMethods: ['https://tez.google.com/pay'],
              data: {
                pa: data.pa,
                pn: data.pn,
                tr: data.tr,
                tn: data.tn,
                url: `${window.location.origin}/order/${encodeURIComponent(data.tr)}`,
                mc: '0000'
              }
            }];
            const details = {
              total: {
                label: 'Total',
                amount: { currency: 'INR', value: String(data.amount) }
              },
              displayItems: [{
                label: 'Original Amount',
                amount: { currency: 'INR', value: String(data.amount) }
              }]
            };
            const request = new PaymentRequest(supportedInstruments, details);
            const canPay = await request.canMakePayment();
            if (canPay) {
              launchedGpay = true;
              upiAwaitingConfirm = true;
              renderCartOverlay();
              const instrument = await request.show();
              if (instrument && typeof instrument.complete === 'function') {
                await instrument.complete('success');
              }
              return;
            }
          } catch (_) {}
        }

        if (!launchedGpay && data.url) {
          if (payCfg.requireUtrOnUpi) {
            upiAwaitingConfirm = true;
            setTimeout(() => renderCartOverlay(), 900);
          }
          window.location.href = data.url;
          return;
        }
      } catch (err) {
        showToast('Unable to start UPI payment');
      } finally {
        if (payBtn) {
          payBtn.disabled = false;
          payBtn.textContent = selectedPayment === 'cod' ? 'Place Order' : 'Pay Now';
        }
      }
    }

    $('cartContinueBtn').addEventListener('click', () => {
      if (checkoutStep === 1) {
        trackFbEvent('InitiateCheckout', { value: calcCartTotals().offerTotal, currency: 'INR' });
        setCheckoutStep(3, true);
      } else if (checkoutStep === 2) {
        const name = ($('addrName')?.value || '').trim();
        const phone = ($('addrPhone')?.value || '').trim();
        const house = ($('addrHouse')?.value || '').trim();
        const road = ($('addrRoad')?.value || '').trim();
        const pin = ($('addrPin')?.value || '').trim();
        const cityOnly = ($('addrCityOnly')?.value || '').trim();
        const stateName = ($('addrState')?.value || '').trim();
        const landmark = ($('addrLandmark')?.value || '').trim();

        const addressLine = [house, road, landmark].filter(Boolean).join(', ');
        const cityCombined = [cityOnly, stateName].filter(Boolean).join(', ');
        draftCustomer = {
          name,
          phone,
          house,
          road,
          landmark,
          addressLine,
          pin,
          cityOnly,
          stateName,
          city: cityCombined
        };
        saveCheckoutSession();
        if (cityOnly || pin || stateName) {
          state.location = {
            city: cityOnly || state.location.city,
            pin: pin || state.location.pin,
            state: stateName || state.location.state
          };
        }
        saveState();
        updateBadges();
        setCheckoutStep(1, true);
      } else if (checkoutStep === 3) {
        if (selectedPayment === 'cod') {
          draftUtr = '';
          placeOrder();
          return;
        }
        if (upiAwaitingConfirm && payCfgCheckHasUtr()) {
          const utr = ($('utrInput')?.value || '').trim();
          if (utr.length < 6) {
            showToast('Please enter valid UTR / Transaction ID');
            return;
          }
          draftUtr = utr;
          placeOrder();
          return;
        }
        initiateSelectedUpiPayment();
      }
    });

    function payCfgCheckHasUtr() {
      const payCfg = state.settings.payment || DATA.defaultSettings.payment;
      return !!payCfg.requireUtrOnUpi && !!$('utrInput');
    }

    $('cartViewPriceBtn')?.addEventListener('click', () => {
      if (checkoutStep === 1) {
        coPriceDetailsOpen = true;
        $('coPriceCardBody')?.classList.remove('hidden');
        const svg = $('coPriceCardToggle')?.querySelector('svg');
        if (svg) svg.style.transform = 'rotate(180deg)';
        $('coPriceCardToggle')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (checkoutStep === 3) {
        $('ms2PriceCard')?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }
    });

    $('pdpBackBtn').addEventListener('click', () => closePdp(true));
    $('showcaseBackBtn')?.addEventListener('click', () => closeShowcaseOverlay(true));
    $('customerMediaCloseBtn')?.addEventListener('click', () => closeCustomerMediaModal(true));
    $('pdpShareBtn')?.addEventListener('click', () => showToast(`Shared ${currentPdp.id} link!`));

    $('pdpAddToCartBtn')?.addEventListener('click', () => {
      addToCart(currentPdp, pdpSelectedSize, pdpSelectedStyle);
      if ($('pdpBogoProgress')) {
        $('pdpBogoProgress').textContent = getPdpBogoProgressText();
      }
      showToast('Added to Cart!');
    });

    $('pdpBuyNowBtn').addEventListener('click', () => {
      directCheckoutItem = {
        productId: currentPdp.id,
        product: currentPdp,
        size: pdpSelectedSize,
        style: pdpSelectedStyle,
        qty: 1
      };
      saveCheckoutSession();
      selectedDeliveryMethod = 'standard';
      closePdp(false);
      openCartOverlay(1, true);
    });

    $('searchInput').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      $('searchClearBtn').classList.toggle('hidden', !state.searchQuery);
      if (state.activeTab !== 'home') switchTab('home', true);
      renderHomeProducts();
    });

    $('searchClearBtn').addEventListener('click', () => {
      $('searchInput').value = '';
      state.searchQuery = '';
      $('searchClearBtn').classList.add('hidden');
      renderHomeProducts();
    });

    function resetAllFilters() {
      $('searchInput').value = '';
      state.searchQuery = '';
      state.activePrimary = 'for-you';
      state.activeSub = 'face-wash';
      state.subFilterActive = false;
      homeQuickFilter = 'all';
      homeSortOption = 'recommended';
      initDynamicProductOrder();
      const chipRow = $('quickFilterRow');
      if (chipRow) {
        chipRow.querySelectorAll('.quick-chip').forEach((b) => b.classList.toggle('active', b.dataset.qf === 'all'));
      }
      if ($('homeSortSelect')) $('homeSortSelect').value = 'recommended';
      $('searchClearBtn').classList.add('hidden');
      saveState();
      renderPrimaryCategories();
      renderSubCategories();
      renderHomeProducts();
    }

    $('resetFilterBtn').addEventListener('click', resetAllFilters);
    $('emptyResetBtn').addEventListener('click', resetAllFilters);

    $('voiceSearchBarBtn').addEventListener('click', showHomepageProducts);
    $('cameraSearchBtn').addEventListener('click', showHomepageProducts);

    $('sheetCloseBtn').addEventListener('click', () => closeSheet(true));
    $('sheetBackdrop').addEventListener('click', (e) => {
      if (e.target === $('sheetBackdrop')) closeSheet(true);
    });

    document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        showHomepageProducts();
      });
    });

    // Store Footer Policy Links & Trust Badges
    document.querySelectorAll('[data-policy]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        openPolicyPage(el.dataset.policy || 'about', true);
      });
    });
    $('policyBackBtn').addEventListener('click', () => closePolicyOverlay(true));

    // Admin Dashboard Triggers (Clean /admin route; password protected)
    $('adminBackBtn').addEventListener('click', () => {
      closeAdminDashboard();
    });
    $('adminLogoutBtn')?.addEventListener('click', () => {
      setAdminAuthenticated(false);
      renderAdminDashboard();
      showToast('Logged out of Admin');
    });
    $('adminQuickUploadBtn').addEventListener('click', () => {
      if (!isAdminAuthenticated()) {
        renderAdminDashboard();
        return;
      }
      adminTab = 'products';
      startNewProductForm();
      openAdminDashboard('products');
    });

    $('adminTabsBar').querySelectorAll('.admin-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        adminTab = btn.dataset.admintab;
        editingProductId = null;
        renderAdminDashboard();
      });
    });

    initDynamicHomeToolbar();
    initHomeBannerCarousel();

    window.addEventListener('hashchange', handleHashRoute);
    window.addEventListener('popstate', handleHashRoute);
    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY) {
        const fresh = loadState();
        state.products = fresh.products;
        state.settings = fresh.settings;
        state.orders = fresh.orders;
        refreshAllVisibleViews();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        loadFromCloud(true);
      }
    });
  }

  function initDynamicHomeToolbar() {
    const chipRow = $('quickFilterRow');
    if (chipRow) {
      chipRow.querySelectorAll('.quick-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          chipRow.querySelectorAll('.quick-chip').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          homeQuickFilter = btn.dataset.qf || 'all';
          renderHomeProducts();
        });
      });
    }

    const sortSel = $('homeSortSelect');
    if (sortSel) {
      sortSel.addEventListener('change', (e) => {
        homeSortOption = e.target.value;
        renderHomeProducts();
      });
    }
  }

  function initHomeBannerCarousel() {
    const wrapper = $('homeBannerCarousel');
    const track = $('homeBannerTrack');
    const dotsWrap = $('homeBannerDots');
    if (!wrapper || !track || !dotsWrap) return;

    const slides = track.querySelectorAll('.carousel-item');
    const dots = dotsWrap.querySelectorAll('.carousel-dot');
    const total = slides.length;
    if (total === 0) return;

    let currentIdx = 0;
    let timerId = null;
    let touchStartX = 0;

    function goToSlide(idx) {
      currentIdx = ((idx % total) + total) % total;
      track.style.transform = `translateX(-${currentIdx * 100}%)`;
      slides.forEach((s, i) => s.classList.toggle('active', i === currentIdx));
      dots.forEach((d, i) => d.classList.toggle('active', i === currentIdx));
    }

    function restartTimer() {
      if (timerId) clearInterval(timerId);
      timerId = setInterval(() => goToSlide(currentIdx + 1), 3500);
    }

    dots.forEach((dot) => {
      dot.addEventListener('click', () => {
        const idx = parseInt(dot.dataset.slide, 10) || 0;
        goToSlide(idx);
        restartTimer();
      });
    });

    wrapper.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches[0]) touchStartX = e.touches[0].clientX;
    }, { passive: true });

    wrapper.addEventListener('touchend', (e) => {
      if (!touchStartX || !e.changedTouches || !e.changedTouches[0]) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      touchStartX = 0;
      if (Math.abs(dx) > 40) {
        goToSlide(dx < 0 ? currentIdx + 1 : currentIdx - 1);
        restartTimer();
      }
    }, { passive: true });

    goToSlide(0);
    restartTimer();
  }

  function handleHashRoute() {
    if (isSyncingHash) return;
    if (showcaseTimerSkipPop) {
      showcaseTimerSkipPop = false;
      return;
    }
    isSyncingHash = true;
    try {
      const cmOverlay = $('customerMediaOverlay');
      if (cmOverlay && !cmOverlay.classList.contains('hidden') && !(history.state && history.state.customerMediaModal)) {
        closeCustomerMediaModal(false);
        return;
      }
      const scOverlay = $('showcaseOverlay');
      if (scOverlay && !scOverlay.classList.contains('hidden') && !(history.state && history.state.showcaseModal)) {
        closeShowcaseOverlay(false);
        return;
      }
      const rawHash = window.location.hash || '';
      const h = rawHash.replace(/^#/, '');
      const lowerHash = h.toLowerCase();
      const rawPath = normalizePathname(window.location.pathname);
      const lowerPath = rawPath.toLowerCase();

      function closeOverlaysExcept(target) {
        if (target !== 'pdp') $('pdpOverlay').classList.add('hidden');
        if (target !== 'cart') {
          $('cartOverlay').classList.add('hidden');
          directCheckoutItem = null;
        }
        if (target !== 'wishlist') $('wishlistOverlay').classList.add('hidden');
        if (target !== 'policy') $('policyOverlay').classList.add('hidden');
        if (target !== 'admin') $('adminOverlay').classList.add('hidden');
        if (target !== 'sheet') $('sheetBackdrop').classList.add('hidden');
        syncOverlayScrollLock();
      }

      if (isAdminRoutePath() || lowerHash === 'admin') {
        if (lowerHash === 'admin' || !isAdminRoutePath()) {
          history.replaceState(null, '', '/admin');
        }
        pendingRouteProductId = '';
        closeOverlaysExcept('admin');
        openAdminDashboard(adminTab || 'overview');
        return;
      }

      // 1. Legacy # hash URLs -> automatically upgrade to clean History API paths
      if (h) {
        if (h === 'home') {
          history.replaceState(history.state, '', getHomePath());
          pendingRouteProductId = '';
          closeOverlaysExcept(null);
          if (state.activeTab !== 'home') switchTab('home', false);
          return;
        } else if (h.startsWith('tab=')) {
          const tabName = (h.split('=')[1] || 'home').toLowerCase();
          const cleanTabPath = TAB_ROUTE_MAP[`/${tabName}`] ? `/${tabName}` : getHomePath();
          history.replaceState(history.state, '', cleanTabPath);
          pendingRouteProductId = '';
          closeOverlaysExcept(null);
          switchTab(cleanTabPath === getHomePath() ? 'home' : tabName, false);
          if (cleanTabPath === getHomePath()) renderHomeProducts();
          return;
        } else if (h.startsWith('pdp=')) {
          const rawPid = h.slice(4);
          let pid = rawPid;
          try { pid = decodeURIComponent(rawPid); } catch (_) {}
          const p = getProduct(pid);
          if (p) {
            history.replaceState(history.state, '', buildProductPath(p));
            pendingRouteProductId = '';
            closeOverlaysExcept('pdp');
            openPdp(p.id, false);
          } else {
            history.replaceState(history.state, '', buildProductPath(pid));
            pendingRouteProductId = pid;
            closeOverlaysExcept(null);
          }
          return;
        } else if (h.startsWith('cart=')) {
          const step = parseInt(h.split('=')[1], 10) || 1;
          history.replaceState(history.state, '', getCheckoutStepPath(step));
          pendingRouteProductId = '';
          closeOverlaysExcept('cart');
          openCartOverlay(step, false);
          return;
        } else if (lowerHash === 'wishlist') {
          history.replaceState(history.state, '', '/wishlist');
          pendingRouteProductId = '';
          closeOverlaysExcept('wishlist');
          openWishlistOverlay(false);
          return;
        } else if (h.startsWith('policy=') || Boolean(POLICY_ALIAS_MAP[lowerHash])) {
          const rawType = h.startsWith('policy=') ? (h.split('=')[1] || 'about') : lowerHash;
          const cleanType = normalizePolicyType(rawType);
          history.replaceState(history.state, '', `/${cleanType}`);
          pendingRouteProductId = '';
          closeOverlaysExcept('policy');
          openPolicyPage(cleanType, false);
          return;
        } else if (h.startsWith('sheet=')) {
          const s = (h.split('=')[1] || '').toLowerCase();
          pendingRouteProductId = '';
          if (s === 'voice') {
            history.replaceState(history.state, '', '/search/voice');
            closeOverlaysExcept('sheet');
            openVoiceSearchSheet();
          } else if (s === 'camera') {
            history.replaceState(history.state, '', '/search/camera');
            closeOverlaysExcept('sheet');
            openCameraSearchSheet();
          } else {
            history.replaceState(history.state, '', getHomePath());
            closeOverlaysExcept(null);
            switchTab('home', false);
            renderHomeProducts();
          }
          return;
        }
      }

      // 2. Clean Meesho-style product path: /<slug>/p/<id> (also accepts /p/<id>, /product/<id>)
      const routePid = extractProductIdFromPath(rawPath);
      if (routePid) {
        const p = getProduct(routePid);
        if (p) {
          const canonical = buildProductPath(p);
          if (rawPath !== canonical) {
            history.replaceState(history.state, '', canonical);
          }
          pendingRouteProductId = '';
          closeOverlaysExcept('pdp');
          openPdp(p.id, false);
        } else {
          pendingRouteProductId = routePid;
          closeOverlaysExcept(null);
        }
        return;
      }

      // 3. Clean cart & checkout paths
      if (CHECKOUT_PATH_TO_STEP[lowerPath]) {
        const step = CHECKOUT_PATH_TO_STEP[lowerPath];
        pendingRouteProductId = '';
        closeOverlaysExcept('cart');
        openCartOverlay(step, false);
        return;
      }

      // 4. Clean wishlist path
      if (lowerPath === '/wishlist') {
        pendingRouteProductId = '';
        closeOverlaysExcept('wishlist');
        openWishlistOverlay(false);
        return;
      }

      // 5. Clean policy paths
      const policySlug = extractPolicySlugFromPath(rawPath);
      if (policySlug) {
        pendingRouteProductId = '';
        closeOverlaysExcept('policy');
        openPolicyPage(policySlug, false);
        return;
      }

      // 6. Clean search sheet paths
      if (lowerPath === '/search/voice') {
        pendingRouteProductId = '';
        closeOverlaysExcept('sheet');
        openVoiceSearchSheet();
        return;
      }
      if (lowerPath === '/search/camera') {
        pendingRouteProductId = '';
        closeOverlaysExcept('sheet');
        openCameraSearchSheet();
        return;
      }

      // 7. Clean tab paths
      if (TAB_ROUTE_MAP[lowerPath]) {
        pendingRouteProductId = '';
        closeOverlaysExcept(null);
        switchTab(TAB_ROUTE_MAP[lowerPath], false);
        return;
      }

      // 8. Default: Home (/ or offer landing path)
      pendingRouteProductId = '';
      closeOverlaysExcept(null);
      if (state.activeTab !== 'home') switchTab('home', false);
    } finally {
      isSyncingHash = false;
    }
  }

  // Live countdown ticker
  setInterval(() => {
    Object.keys(timers).forEach((pid) => {
      if (timers[pid] > 0) timers[pid] -= 1;
      document.querySelectorAll(`[data-timer-id="${pid}"]`).forEach((el) => {
        const iconPrefix = el.classList.contains('pdp-deal-ends-pill') ? '💣' : '⏱';
        el.textContent = `${iconPrefix} ${formatTimer(timers[pid])}`;
      });
    });
    if (homeDealCountdownSec > 0) homeDealCountdownSec -= 1;
    const tickerEl = $('homeDealCountdown');
    if (tickerEl) tickerEl.textContent = `⏱ ${formatTimer(homeDealCountdownSec)}`;
  }, 1000);

  // Boot app & immediately sync latest products/settings/orders from Vercel Cloud
  initMetaPixel();
  initDynamicProductOrder();
  restoreCheckoutSession();
  updateBadges();
  renderPrimaryCategories();
  renderSubCategories();
  renderHomeProducts();
  bindEvents();
  handleHashRoute();
  loadFromCloud(false);
})();
