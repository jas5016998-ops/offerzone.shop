(() => {
  const DATA = window.APP_DATA;
  const STORAGE_KEY = 'offer_zonee_state_v2';

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          activeTab: 'home',
          activePrimary: parsed.activePrimary || 'for-you',
          activeSub: parsed.activeSub !== undefined ? parsed.activeSub : 'face-wash',
          subFilterActive: !!parsed.subFilterActive,
          searchQuery: '',
          location: parsed.location || { city: 'Nagaon', pin: '782123', state: 'Assam' },
          products: Array.isArray(parsed.products) && parsed.products.length ? parsed.products : clone(DATA.products),
          settings: {
            ...clone(DATA.defaultSettings),
            ...(parsed.settings || {}),
            payment: {
              ...clone(DATA.defaultSettings.payment),
              ...((parsed.settings && parsed.settings.payment) || {})
            }
          },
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
      location: { city: 'Nagaon', pin: '782123', state: 'Assam' },
      products: clone(DATA.products),
      settings: clone(DATA.defaultSettings),
      cart: clone(DATA.defaultCart),
      wishlist: [],
      orders: clone(DATA.defaultOrders)
    };
  }

  let state = loadState();
  let currentPdp = null;
  let pdpSelectedSize = '';
  let pdpSelectedStyle = '';
  let pdpActivePhotoIdx = 0;
  let checkoutStep = 1;
  let selectedPayment = 'phonepe';
  let upiAwaitingConfirm = false;
  let draftUtr = '';
  let checkoutOrderRef = '';

  function getCheckoutOrderRef() {
    if (!checkoutOrderRef) {
      checkoutOrderRef = `${Math.floor(1000000000 + Math.random() * 9000000000)}`;
    }
    return checkoutOrderRef;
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
    if (Array.isArray(p?.images) && p.images.length) return p.images.slice(0, 8);
    if (p?.image) return [p.image];
    return ['assets/prod-dress.jpg'];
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

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        activePrimary: state.activePrimary,
        activeSub: state.activeSub,
        subFilterActive: state.subFilterActive,
        location: state.location,
        products: state.products,
        settings: state.settings,
        cart: state.cart,
        wishlist: state.wishlist,
        orders: state.orders
      }));
    } catch (err) {
      showToast('Storage full! Use smaller image or URL.');
    }
  }

  let cloudSyncInFlight = false;
  function refreshAllVisibleViews() {
    syncTimersFromProducts();
    initMetaPixel();
    updateBadges();
    renderHomeProducts();
    if (state.activeTab === 'categories') renderCategoriesTab();
    if (state.activeTab === 'mall') renderMallTab();
    if (state.activeTab === 'videos') renderVideosTab();
    if (state.activeTab === 'orders') renderOrdersTab();
    if (!$('adminOverlay').classList.contains('hidden')) renderAdminDashboard();
  }

  async function postStateApi(payload) {
    try {
      const res = await fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) return { ok: false };
      return await res.json();
    } catch (_) {
      return { ok: false };
    }
  }

  async function syncCatalogToCloud() {
    const resp = await postStateApi({
      action: 'save_catalog',
      products: state.products,
      settings: state.settings
    });
    if (!resp.ok && window.location.hostname !== '127.0.0.1' && window.location.hostname !== 'localhost') {
      showToast('Cloud sync failed — please retry');
    }
    return resp.ok;
  }

  async function syncOrdersToCloud() {
    return postStateApi({
      action: 'save_orders',
      orders: state.orders
    });
  }

  async function loadFromCloud(isBackground = false) {
    if (cloudSyncInFlight) return;
    cloudSyncInFlight = true;
    try {
      const res = await fetch(`/api/state?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (!data?.ok) return;

      let changed = false;
      if (data.catalog) {
        if (Array.isArray(data.catalog.products) && data.catalog.products.length) {
          state.products = data.catalog.products;
          changed = true;
        }
        if (data.catalog.settings) {
          state.settings = {
            ...clone(DATA.defaultSettings),
            ...data.catalog.settings,
            payment: {
              ...clone(DATA.defaultSettings.payment),
              ...(data.catalog.settings.payment || {})
            }
          };
          changed = true;
        }
      }
      if (Array.isArray(data.orders)) {
        state.orders = data.orders;
        changed = true;
      }

      if (changed) {
        // Avoid overwriting an actively open Admin product form while typing
        const isEditingProduct = !$('adminOverlay').classList.contains('hidden') && editingProductId !== null;
        saveState();
        if (!isEditingProduct || !isBackground) {
          refreshAllVisibleViews();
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
    return state.products.find((p) => p.id === id);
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

  function syncOverlayScrollLock() {
    const anyOpen = !(
      $('pdpOverlay').classList.contains('hidden') &&
      $('cartOverlay').classList.contains('hidden') &&
      $('wishlistOverlay').classList.contains('hidden') &&
      $('policyOverlay').classList.contains('hidden') &&
      $('adminOverlay').classList.contains('hidden') &&
      $('upiPayScreen').classList.contains('hidden')
    );
    document.body.classList.toggle('overlay-open', anyOpen);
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

    const wCount = state.wishlist.length;
    $('wishlistBadge').textContent = wCount;
    $('wishlistBadge').classList.toggle('hidden', wCount === 0);

    $('locationLabel').textContent = `${state.location.city} - ${state.location.pin}`;
    renderStoreFooterMeta();
  }

  function renderStoreFooterMeta() {
    const s = state.settings;
    const el = $('footerBizMeta');
    if (!el) return;
    el.innerHTML = `
      <strong>${escapeHtml(s.storeName)}</strong> (${escapeHtml(s.domain)}) &bull; ${escapeHtml(s.businessAddress)}<br/>
      Support: ${escapeHtml(s.supportEmail)} &bull; ${escapeHtml(s.supportPhone)}
    `;
    if ($('adminBrandTitle')) {
      $('adminBrandTitle').textContent = `${s.storeName} Admin`;
    }
    document.title = `${s.storeName} - Online Shopping for Women, Men, Kids Fashion & Lifestyle`;
  }

  // ================= RENDER HOME CATEGORIES =================
  function renderPrimaryCategories() {
    const row = $('primaryCatsRow');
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

    row.querySelectorAll('.primary-cat-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activePrimary = btn.dataset.primary;
        state.subFilterActive = false;
        saveState();
        renderPrimaryCategories();
        renderSubCategories();
        renderHomeProducts();
      });
    });
  }

  function renderSubCategories() {
    const row = $('subCatsRow');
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
      });
    });
  }

  // ================= RENDER PRODUCT CARD =================
  function buildProductCardHtml(p) {
    const wished = state.wishlist.includes(p.id);
    const hasTimer = p.isMall && p.timerSeconds > 0;
    const timerStr = hasTimer ? formatTimer(timers[p.id] ?? p.timerSeconds) : '';

    return `
      <article class="product-card" data-pid="${escapeHtml(p.id)}">
        <div class="product-img-wrap">
          <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" loading="lazy" />
          <button class="wish-circle-btn ${wished ? 'wished' : ''}" data-wish="${escapeHtml(p.id)}" aria-label="Toggle Wishlist">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#353543" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
            </svg>
          </button>
          ${p.isMall ? `
            <div class="mall-timer-row">
              <span class="mall-pill">✓ Mall</span>
              ${hasTimer ? `<span class="timer-pill" data-timer-id="${escapeHtml(p.id)}">⏱ ${timerStr}</span>` : ''}
            </div>
          ` : ''}
        </div>
        <div class="product-info">
          <div class="product-tags-row">
            ${p.isAd ? `<span class="tag-ad">Ad</span>` : ''}
            ${(p.tags || []).map((t) => `<span class="tag-chip">${escapeHtml(t)}</span>`).join('')}
          </div>
          <div class="product-price-row">
            <span class="price-now">₹${p.price}</span>
            ${p.mrp ? `<span class="price-mrp">${p.mrp}</span>` : ''}
            ${p.discountPct ? `<span class="price-off">${p.discountPct}% off</span>` : ''}
          </div>
          <div class="special-offer-line">${escapeHtml(p.offerText || `₹${p.offerPrice || p.price} with 1 Special Offer`)}</div>
          <div class="rating-row">
            <span class="rating-pill">${escapeHtml(p.rating || '4.2')} ★</span>
            <span class="rating-count">(${escapeHtml(p.ratingCount || '120')})</span>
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
    } else {
      if (state.activePrimary !== 'for-you') {
        const byPrimary = list.filter((p) => p.primaryCat === state.activePrimary);
        const rest = list.filter((p) => p.primaryCat !== state.activePrimary);
        list = [...byPrimary, ...rest];
      }
      if (state.subFilterActive) {
        list = list.filter((p) => p.subCat === state.activeSub);
      }
    }
    return list;
  }

  function renderHomeProducts() {
    const grid = $('homeProductGrid');
    const empty = $('homeEmptyState');
    const filterBar = $('activeFilterBar');
    const list = getFilteredHomeProducts();

    const hasSearch = state.searchQuery.trim().length > 0;
    const hasFilter = hasSearch || state.activePrimary !== 'for-you' || state.subFilterActive;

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
  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.tab-view').forEach((v) => v.classList.add('hidden'));
    $(`view-${tab}`).classList.remove('hidden');

    document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    $('floatingMicBtn').classList.toggle('hidden', tab !== 'home');

    if (tab === 'categories') renderCategoriesTab();
    if (tab === 'mall') renderMallTab();
    if (tab === 'videos') renderVideosTab();
    if (tab === 'orders') renderOrdersTab();
    window.scrollTo({ top: 0, behavior: 'instant' });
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
          const img = p ? p.image : (it.image || 'assets/prod-dress.jpg');
          return `
            <div class="order-item-row" data-pid="${escapeHtml(it.productId)}">
              <img src="${escapeHtml(img)}" alt="${escapeHtml(title)}" />
              <div class="order-item-meta">
                <h4>${escapeHtml(title)}</h4>
                <p>Size: <strong>${escapeHtml(it.size)}</strong> &bull; Style: ${escapeHtml(it.style)}</p>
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

  // ================= PRODUCT DETAIL OVERLAY (SIZE, STYLE & 1-8 GALLERY) =================
  function openPdp(pid) {
    const p = getProduct(pid);
    if (!p) return;
    currentPdp = p;
    pdpActivePhotoIdx = 0;
    pdpSelectedSize = (p.sizes && p.sizes[0]) || 'Free Size';
    pdpSelectedStyle = (p.styles && p.styles[0]) || 'Standard';

    $('pdpHeaderTitle').textContent = p.title;
    renderPdpBody();
    $('pdpOverlay').classList.remove('hidden');
    syncOverlayScrollLock();

    trackFbEvent('ViewContent', {
      content_ids: [p.id],
      content_name: p.title,
      content_type: 'product',
      value: p.offerPrice || p.price,
      currency: 'INR'
    });
  }

  function renderPdpBody() {
    const p = currentPdp;
    const wished = state.wishlist.includes(p.id);
    const photos = getProductImages(p);
    if (pdpActivePhotoIdx >= photos.length) pdpActivePhotoIdx = 0;
    const mainPhoto = photos[pdpActivePhotoIdx];
    const specsHtml = Object.entries(p.specs || {})
      .map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`)
      .join('');

    $('pdpBody').innerHTML = `
      <div class="pdp-hero-img">
        <img src="${escapeHtml(mainPhoto)}" alt="${escapeHtml(p.title)}" />
        ${photos.length > 1 ? `<span class="pdp-gallery-count">${pdpActivePhotoIdx + 1} / ${photos.length}</span>` : ''}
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
          ${p.isMall ? `<span class="mall-pill">✓ Mall</span>` : ''}
          ${(p.tags || []).map((t) => `<span class="tag-chip">${escapeHtml(t)}</span>`).join('')}
        </div>
        <h1 class="pdp-title">${escapeHtml(p.title)}</h1>
        <div class="pdp-id-line">Product ID: <strong>${escapeHtml(p.id)}</strong></div>
        <div class="pdp-price-big">
          <span class="now">₹${p.price}</span>
          ${p.mrp ? `<span class="mrp">₹${p.mrp}</span>` : ''}
          ${p.discountPct ? `<span class="off">${p.discountPct}% off</span>` : ''}
        </div>
        <div class="pdp-offer-box">${escapeHtml(p.offerText || `₹${p.offerPrice || p.price} with 1 Special Offer`)} (Applied automatically in Cart)</div>
        <div class="rating-row" style="margin-top:9px;">
          <span class="rating-pill">${escapeHtml(p.rating || '4.2')} ★</span>
          <span class="rating-count">${escapeHtml(p.ratingCount || '120')} Ratings &amp; Reviews</span>
        </div>
        <div class="pdp-delivery-pill">
          🚚 Free Delivery to ${escapeHtml(state.location.city)} - ${escapeHtml(state.location.pin)} in ${escapeHtml(p.deliveryDays || state.settings.shippingWindow)}
        </div>
      </div>

      <div class="pdp-section">
        <div class="pdp-option-title">Select Size: <span style="color:var(--meesho-purple);">${escapeHtml(pdpSelectedSize)}</span></div>
        <div class="size-chips">
          ${(p.sizes || ['Free Size']).map((sz) => `
            <button class="size-chip ${pdpSelectedSize === sz ? 'active' : ''}" data-size="${escapeHtml(sz)}">${escapeHtml(sz)}</button>
          `).join('')}
        </div>
      </div>

      <div class="pdp-section">
        <div class="pdp-option-title">Select Style / Variant: <span style="color:var(--meesho-purple);">${escapeHtml(pdpSelectedStyle)}</span></div>
        <div class="style-chips">
          ${(p.styles || ['Standard']).map((st) => `
            <button class="style-chip ${pdpSelectedStyle === st ? 'active' : ''}" data-style="${escapeHtml(st)}">${escapeHtml(st)}</button>
          `).join('')}
        </div>
      </div>

      <div class="pdp-section">
        <div class="pdp-option-title">Product Details</div>
        <dl class="pdp-spec-list">${specsHtml}</dl>
      </div>
    `;

    $('pdpWishBtn').addEventListener('click', () => {
      toggleWishlist(p.id);
      renderPdpBody();
    });

    $('pdpBody').querySelectorAll('[data-pdp-photo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pdpActivePhotoIdx = Number(btn.dataset.pdpPhoto);
        renderPdpBody();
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
      value: product.offerPrice || product.price,
      currency: 'INR'
    });
  }

  // ================= CART & CHECKOUT =================
  function openCartOverlay(startStep = 1) {
    checkoutStep = startStep;
    renderCartOverlay();
    $('cartOverlay').classList.remove('hidden');
    syncOverlayScrollLock();
  }

  function calcCartTotals() {
    let selling = 0;
    let offerTotal = 0;
    state.cart.forEach((item) => {
      const p = getProduct(item.productId);
      if (!p) return;
      selling += p.price * item.qty;
      offerTotal += (p.offerPrice || p.price) * item.qty;
    });
    return {
      selling,
      offerTotal,
      discount: Math.max(0, selling - offerTotal)
    };
  }

  let draftCustomer = { name: 'Rahul Sharma', phone: '9876543210', addressLine: '' };

  function renderCartOverlay() {
    const body = $('cartBody');
    const footer = $('cartFooter');
    const stepPill = $('checkoutStepPill');

    if (state.cart.length === 0 && checkoutStep !== 4) {
      $('cartHeaderTitle').textContent = 'CART';
      stepPill.classList.add('hidden');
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

    stepPill.classList.remove('hidden');
    const totals = calcCartTotals();

    if (checkoutStep === 1) {
      $('cartHeaderTitle').textContent = `CART (${getTotalCartQty()})`;
      stepPill.textContent = 'Step 1 of 3';
      footer.classList.remove('hidden');
      $('cartFooterTotal').textContent = `₹${totals.offerTotal}`;
      $('cartContinueBtn').textContent = 'Continue';

      body.innerHTML = `
        <div class="location-bar" style="margin-bottom:6px;">
          <span>Delivering to <strong>${escapeHtml(state.location.city)} - ${escapeHtml(state.location.pin)}</strong></span>
        </div>
        ${state.cart.map((item, idx) => {
          const p = getProduct(item.productId);
          if (!p) return '';
          return `
            <div class="cart-item-card">
              <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" />
              <div class="cart-item-info">
                <h4>${escapeHtml(p.title)}</h4>
                <div class="cart-item-meta">Size: <strong>${escapeHtml(item.size)}</strong> &bull; Style: ${escapeHtml(item.style)}</div>
                <div class="product-price-row">
                  <span class="price-now" style="font-size:15px;">₹${p.offerPrice || p.price}</span>
                  <span class="price-mrp">₹${p.price}</span>
                  <span class="price-off">Special Offer</span>
                </div>
                <div class="qty-row">
                  <div class="qty-box">
                    <button data-qty-dec="${idx}">-</button>
                    <span>${item.qty}</span>
                    <button data-qty-inc="${idx}">+</button>
                  </div>
                  <button class="remove-link" data-remove="${idx}">REMOVE</button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
        <div class="pdp-section">
          <div class="pdp-option-title">Price Details (${getTotalCartQty()} Items)</div>
          <dl class="pdp-spec-list">
            <dt>Total Product Price</dt><dd>₹${totals.selling}</dd>
            <dt>Special Offer Discount</dt><dd style="color:var(--meesho-green);">- ₹${totals.discount}</dd>
            <dt>Delivery Charges</dt><dd style="color:var(--meesho-green);">FREE</dd>
            <dt style="font-weight:700;color:var(--ink-primary);">Order Total</dt><dd style="font-weight:800;">₹${totals.offerTotal}</dd>
          </dl>
        </div>
      `;

      body.querySelectorAll('[data-qty-inc]').forEach((b) => {
        b.addEventListener('click', () => {
          state.cart[Number(b.dataset.qtyInc)].qty += 1;
          saveState(); updateBadges(); renderCartOverlay();
        });
      });
      body.querySelectorAll('[data-qty-dec]').forEach((b) => {
        b.addEventListener('click', () => {
          const idx = Number(b.dataset.qtyDec);
          if (state.cart[idx].qty > 1) state.cart[idx].qty -= 1;
          else state.cart.splice(idx, 1);
          saveState(); updateBadges(); renderCartOverlay();
        });
      });
      body.querySelectorAll('[data-remove]').forEach((b) => {
        b.addEventListener('click', () => {
          state.cart.splice(Number(b.dataset.remove), 1);
          saveState(); updateBadges(); renderCartOverlay();
        });
      });
    } else if (checkoutStep === 2) {
      $('cartHeaderTitle').textContent = 'DELIVERY ADDRESS';
      stepPill.textContent = 'Step 2 of 3';
      footer.classList.remove('hidden');
      $('cartFooterTotal').textContent = `₹${totals.offerTotal}`;
      $('cartContinueBtn').textContent = 'Save & Continue';

      const defaultAddr = state.location.city === 'Nagaon'
        ? 'Near Station Road, Haibargaon'
        : `Main Market Road, ${state.location.city}`;

      body.innerHTML = `
        <div class="checkout-form">
          <div class="form-field">
            <label>Full Name</label>
            <input type="text" id="addrName" value="${escapeHtml(draftCustomer.name)}" />
          </div>
          <div class="form-field">
            <label>Mobile Number</label>
            <input type="tel" id="addrPhone" value="${escapeHtml(draftCustomer.phone)}" />
          </div>
          <div class="form-field">
            <label>House No., Building, Road / Area</label>
            <textarea id="addrLine" rows="2">${escapeHtml(draftCustomer.addressLine || defaultAddr)}</textarea>
          </div>
          <div class="form-field">
            <label>Pincode</label>
            <input type="text" id="addrPin" value="${escapeHtml(state.location.pin)}" />
          </div>
          <div class="form-field">
            <label>City &amp; State</label>
            <input type="text" id="addrCity" value="${escapeHtml(state.location.city)}, ${escapeHtml(state.location.state)}" />
          </div>
        </div>
      `;
    } else if (checkoutStep === 3) {
      $('cartHeaderTitle').textContent = 'Payments';
      stepPill.innerHTML = '<span class="pay-secure-pill">🔒 100% SECURE</span>';
      footer.classList.add('hidden');

      const payCfg = state.settings.payment || DATA.defaultSettings.payment;
      const firstCartProd = getProduct(state.cart[0]?.productId);
      const upiId = (payCfg.upiId || 'offerzonee@ybl').trim();
      const payeeName = (payCfg.payeeName || 'OfferZone').trim();
      const txNotePrefix = (payCfg.txNotePrefix || `Paying To ${payeeName} ORDER`).trim();
      const orderRef = getCheckoutOrderRef();
      const txNote = `${txNotePrefix}${orderRef}`;
      const amount = totals.offerTotal;
      const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&tr=ORDER${orderRef}&tn=${encodeURIComponent(txNote)}&am=${amount}&cu=INR&mode=02`;
      const qrSrc = payCfg.qrImage
        ? payCfg.qrImage
        : `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(upiUri)}`;

      // Ensure selectedPayment points to an enabled option
      const enabledList = [];
      if (payCfg.enablePhonePe) enabledList.push('phonepe');
      if (payCfg.enablePaytm) enabledList.push('paytm');
      if (payCfg.enableScanQr) enabledList.push('scanqr');
      if (payCfg.enableCod) enabledList.push('cod');
      if (!enabledList.includes(selectedPayment) && enabledList.length) {
        selectedPayment = enabledList[0];
      }

      body.innerHTML = `
        <div class="pay-page-wrap">
          <!-- 3-Step Stepper -->
          <div class="pay-stepper">
            <div class="pay-step-node"><span class="pay-step-circle">✓</span><span>Address</span></div>
            <div class="pay-step-line"></div>
            <div class="pay-step-node"><span class="pay-step-circle">✓</span><span>Order Summary</span></div>
            <div class="pay-step-line"></div>
            <div class="pay-step-node current"><span class="pay-step-circle">3</span><span>Payment</span></div>
          </div>

          <!-- Order Summary Card -->
          <div class="pay-amount-card">
            ${firstCartProd ? `
              <div class="pay-amount-top">
                <img src="${escapeHtml(firstCartProd.image)}" alt="${escapeHtml(firstCartProd.title)}" />
                <div style="flex:1;min-width:0;">
                  <div style="font-size:13px;font-weight:700;color:#111827;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    ${escapeHtml(firstCartProd.title)}${state.cart.length > 1 ? ` + ${state.cart.length - 1} more` : ''}
                  </div>
                  <div style="margin-top:3px;display:flex;align-items:baseline;gap:6px;">
                    <span style="font-size:15.5px;font-weight:800;color:#2874F0;">₹${amount}</span>
                    ${totals.discount > 0 ? `<span style="font-size:12px;color:#94A3B8;text-decoration:line-through;">₹${totals.selling}</span>` : ''}
                  </div>
                </div>
              </div>
            ` : ''}
            <div class="pay-amount-bottom">
              <span style="color:#2874F0;font-size:13.5px;font-weight:700;">Total Amount</span>
              <span style="color:#111827;font-size:16px;font-weight:800;">₹${amount}</span>
            </div>
          </div>

          <!-- UPI Header -->
          <div class="upi-section-head">
            <span class="upi-box-badge">UPI</span>
            <div>
              <div style="font-size:15px;font-weight:800;color:#111827;">UPI</div>
              <div style="font-size:11.5px;color:#64748B;">Pay by any UPI app</div>
            </div>
          </div>

          <!-- UPI Options Card (PhonePe, Paytm, Scan QR Code) -->
          <div class="upi-options-card">
            ${payCfg.enablePhonePe ? `
              <div class="upi-row ${selectedPayment === 'phonepe' ? 'selected' : ''}" data-pay="phonepe">
                <div class="upi-row-top">
                  <div class="upi-row-left">
                    <span class="upi-radio"></span>
                    <span class="upi-row-label">PhonePe</span>
                    ${payCfg.showFastestBadge ? `<span class="upi-fastest-badge">Fastest</span>` : ''}
                  </div>
                  <img src="assets/pay-phonepe.png" alt="PhonePe" class="upi-brand-icon" />
                </div>
                ${selectedPayment === 'phonepe' ? `
                  <button type="button" class="upi-yellow-btn" id="payPhonePeBtn">Pay ₹${amount}</button>
                  ${upiAwaitingConfirm ? `
                    <div class="upi-qr-panel">
                      <div style="display:inline-block;background:#F1F5F9;border:1px solid #CBD5E1;border-radius:999px;padding:4px 12px;font-size:11.5px;font-weight:600;color:#334155;margin-bottom:6px;">
                        ${escapeHtml(txNote)}
                      </div>
                      <div style="font-size:12px;font-weight:700;color:#111827;">Payee: <strong>${escapeHtml(payeeName)}</strong> &bull; UPI: <span style="color:#2874F0;">${escapeHtml(upiId)}</span></div>
                      <input type="text" id="utrInput" class="admin-input" style="margin-top:8px;font-size:12.5px;" value="${escapeHtml(draftUtr)}" placeholder="${payCfg.requireUtrOnUpi ? 'Enter 12-digit UTR / Ref No. *' : 'UTR / Transaction ID (Optional)'}" />
                      <button type="button" class="pdp-btn-solid" id="confirmUpiOrderBtn" style="width:100%;margin-top:8px;">I Have Paid ₹${amount} — Confirm Order</button>
                    </div>
                  ` : ''}
                ` : ''}
              </div>
            ` : ''}

            ${payCfg.enablePaytm ? `
              <div class="upi-row ${selectedPayment === 'paytm' ? 'selected' : ''}" data-pay="paytm">
                <div class="upi-row-top">
                  <div class="upi-row-left">
                    <span class="upi-radio"></span>
                    <span class="upi-row-label">Paytm</span>
                  </div>
                  <img src="assets/pay-paytm.png" alt="Paytm" class="upi-brand-icon" />
                </div>
                ${selectedPayment === 'paytm' ? `
                  <button type="button" class="upi-yellow-btn" id="payPaytmBtn">Pay ₹${amount}</button>
                  ${upiAwaitingConfirm ? `
                    <div class="upi-qr-panel">
                      <div style="display:inline-block;background:#F1F5F9;border:1px solid #CBD5E1;border-radius:999px;padding:4px 12px;font-size:11.5px;font-weight:600;color:#334155;margin-bottom:6px;">
                        ${escapeHtml(txNote)}
                      </div>
                      <div style="font-size:12px;font-weight:700;color:#111827;">Payee: <strong>${escapeHtml(payeeName)}</strong> &bull; UPI: <span style="color:#2874F0;">${escapeHtml(upiId)}</span></div>
                      <input type="text" id="utrInput" class="admin-input" style="margin-top:8px;font-size:12.5px;" value="${escapeHtml(draftUtr)}" placeholder="${payCfg.requireUtrOnUpi ? 'Enter 12-digit UTR / Ref No. *' : 'UTR / Transaction ID (Optional)'}" />
                      <button type="button" class="pdp-btn-solid" id="confirmUpiOrderBtn" style="width:100%;margin-top:8px;">I Have Paid ₹${amount} — Confirm Order</button>
                    </div>
                  ` : ''}
                ` : ''}
              </div>
            ` : ''}

            ${payCfg.enableScanQr ? `
              <div class="upi-row ${selectedPayment === 'scanqr' ? 'selected' : ''}" data-pay="scanqr">
                <div class="upi-row-top">
                  <div class="upi-row-left">
                    <span class="upi-radio"></span>
                    <span class="upi-row-label">Scan QR Code</span>
                  </div>
                  <img src="assets/pay-scan.png" alt="Scan QR Code" class="upi-brand-icon" />
                </div>
                ${selectedPayment === 'scanqr' ? `
                  <div class="upi-qr-panel">
                    <div style="font-size:12.5px;font-weight:700;color:#111827;">Scan with PhonePe, Paytm, GPay or any UPI App</div>
                    <img src="${escapeHtml(qrSrc)}" alt="UPI Payment QR Code" />
                    <div style="display:inline-block;background:#F1F5F9;border:1px solid #CBD5E1;border-radius:999px;padding:3px 10px;font-size:11px;font-weight:600;color:#334155;margin-bottom:5px;">
                      ${escapeHtml(txNote)}
                    </div>
                    <div style="font-size:11.5px;color:#475569;margin-bottom:6px;">
                      Payee: <strong>${escapeHtml(payeeName)}</strong> &bull; UPI: <strong>${escapeHtml(upiId)}</strong>
                      <button type="button" id="copyUpiIdBtn" style="margin-left:5px;color:#2874F0;font-weight:700;">Copy</button>
                    </div>
                    <input type="text" id="utrInput" class="admin-input" style="margin-top:4px;font-size:12.5px;" value="${escapeHtml(draftUtr)}" placeholder="${payCfg.requireUtrOnUpi ? 'Enter 12-digit UTR / Ref No. *' : 'UTR / Transaction ID (Optional)'}" />
                    <button type="button" class="upi-yellow-btn" id="confirmQrOrderBtn" style="margin-top:8px;">Verify Payment &amp; Place Order (₹${amount})</button>
                  </div>
                ` : ''}
              </div>
            ` : ''}
          </div>

          <!-- Cash on Delivery Card -->
          <div class="pay-other-card">
            ${payCfg.enableCod ? `
              <div class="upi-row ${selectedPayment === 'cod' ? 'selected' : ''}" data-pay="cod">
                <div class="upi-row-top">
                  <div class="upi-row-left">
                    <span class="upi-radio"></span>
                    <span class="upi-row-label">Cash on Delivery (COD)</span>
                  </div>
                  <span style="font-size:11px;font-weight:700;color:#15803D;">Available</span>
                </div>
                ${selectedPayment === 'cod' ? `
                  <button type="button" class="upi-yellow-btn" id="payCodBtn">Place Order (Cash on Delivery ₹${amount})</button>
                ` : ''}
              </div>
            ` : `
              <div class="upi-row" style="cursor:not-allowed;opacity:0.6;">
                <div class="upi-row-top">
                  <span style="font-size:14px;font-weight:600;color:#64748B;">Cash on Delivery</span>
                  <span style="font-size:12px;color:#64748B;">Unavailable</span>
                </div>
              </div>
            `}
          </div>

          <!-- Price Details -->
          <div class="pay-price-details">
            <div style="font-size:15px;font-weight:800;color:#111827;margin-bottom:8px;">Price Details</div>
            <div class="pay-price-row"><span>Price (${getTotalCartQty()} item)</span><span>₹${totals.selling}</span></div>
            <div class="pay-price-row"><span>Discount</span><span style="color:#15803D;font-weight:700;">- ₹${totals.discount}</span></div>
            <div class="pay-price-row"><span>Delivery Charges</span><span style="color:#15803D;font-weight:700;">FREE</span></div>
            <div class="pay-price-row" style="border-top:1px dashed #CBD5E1;margin-top:6px;padding-top:8px;font-size:15px;font-weight:800;color:#111827;">
              <span>Amount Payable</span><span>₹${amount}</span>
            </div>
            ${totals.discount > 0 ? `<div style="font-size:12.5px;font-weight:700;color:#15803D;margin-top:6px;">You will save ₹${totals.discount} on this order</div>` : ''}
          </div>
        </div>
      `;

      body.querySelectorAll('.upi-row[data-pay]').forEach((row) => {
        row.addEventListener('click', (e) => {
          if (e.target.closest('button, input')) return;
          if (selectedPayment !== row.dataset.pay) {
            selectedPayment = row.dataset.pay;
            upiAwaitingConfirm = false;
            renderCartOverlay();
          }
        });
      });

      $('utrInput')?.addEventListener('input', (e) => {
        draftUtr = e.target.value;
      });

      $('copyUpiIdBtn')?.addEventListener('click', () => {
        navigator.clipboard?.writeText(upiId).catch(() => {});
        showToast(`Copied UPI ID: ${upiId}`);
      });

      function openUpiPayScreen(appScheme) {
        const screen = $('upiPayScreen');
        const initialChar = (payeeName || 'O').trim().charAt(0).toUpperCase();
        let appLaunched = false;

        function renderPayScreen() {
          if (appScheme === 'phonepe') {
            screen.innerHTML = `
              <div class="upi-app-screen">
                <div class="upi-app-topbar">
                  <div class="upi-app-topbar-left">
                    <button type="button" id="upiScreenBackBtn" aria-label="Back" style="padding:4px;">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1A1A1A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M19 12H5M12 19l-7-7 7-7"/>
                      </svg>
                    </button>
                    <span>Pay</span>
                  </div>
                  <button type="button" id="upiHelpBtn" aria-label="Help" style="width:26px;height:26px;border-radius:50%;border:1.6px solid #333;font-weight:700;font-size:14px;">?</button>
                </div>

                <div class="phonepe-pay-card">
                  <div class="phonepe-payee-row">
                    <span class="phonepe-avatar">${escapeHtml(initialChar)}</span>
                    <div>
                      <div class="phonepe-payee-name">${escapeHtml(payeeName)}</div>
                      <div class="phonepe-payee-sub">${escapeHtml(upiId)} &bull; ${escapeHtml(txNote)}</div>
                    </div>
                  </div>
                  <div class="phonepe-amount-box">₹ ${amount}</div>
                  ${appLaunched ? `
                    <div style="margin-top:14px;">
                      <input type="text" id="screenUtrInput" class="admin-input" value="${escapeHtml(draftUtr)}" placeholder="${payCfg.requireUtrOnUpi ? 'Enter 12-digit UTR / Ref No. *' : 'UTR / Transaction ID (Optional)'}" />
                    </div>
                  ` : ''}
                </div>

                <div class="phonepe-bottom-bar">
                  ${!appLaunched
                    ? `<button type="button" class="phonepe-proceed-btn" id="upiProceedLaunchBtn">Proceed To Pay</button>`
                    : `<button type="button" class="phonepe-proceed-btn" style="background:var(--meesho-green);" id="upiConfirmDoneBtn">I Have Paid ₹${amount} — Confirm Order</button>`
                  }
                </div>
              </div>
            `;
          } else {
            screen.innerHTML = `
              <div class="upi-app-screen" style="background:#FFFFFF;">
                <div class="upi-app-topbar">
                  <div class="upi-app-topbar-left">
                    <button type="button" id="upiScreenBackBtn" aria-label="Back" style="padding:4px;">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1A1A1A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M19 12H5M12 19l-7-7 7-7"/>
                      </svg>
                    </button>
                  </div>
                  <span></span>
                </div>

                <div class="paytm-pay-wrap">
                  <div class="paytm-shop-circle">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#0066B2" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M6 7h12l1 12H5L6 7z"/>
                      <path d="M9 7a3 3 0 0 1 6 0"/>
                    </svg>
                  </div>
                  <div class="paytm-payee-title">
                    <span>${escapeHtml(payeeName)}</span>
                    <span class="paytm-verified-tick">✓</span>
                  </div>
                  <div style="font-size:11.5px;color:#6B7280;margin-top:2px;">${escapeHtml(upiId)}</div>

                  <div class="paytm-big-amount">
                    <span class="rs">₹</span><span>${amount}</span>
                  </div>
                  <div class="paytm-words">Rupees ${escapeHtml(amountToWords(amount))} Only</div>

                  ${appLaunched ? `
                    <div style="width:100%;margin-top:18px;">
                      <input type="text" id="screenUtrInput" class="admin-input" value="${escapeHtml(draftUtr)}" placeholder="${payCfg.requireUtrOnUpi ? 'Enter 12-digit UTR / Ref No. *' : 'UTR / Transaction ID (Optional)'}" />
                    </div>
                  ` : ''}

                  <div class="paytm-note-pill">${escapeHtml(txNote)}</div>

                  ${!appLaunched
                    ? `<button type="button" class="paytm-proceed-btn" id="upiProceedLaunchBtn">🛡️ Proceed Securely</button>`
                    : `<button type="button" class="paytm-proceed-btn" style="background:var(--meesho-green);" id="upiConfirmDoneBtn">✓ Confirm Payment &amp; Place Order</button>`
                  }
                </div>
              </div>
            `;
          }

          $('upiScreenBackBtn').addEventListener('click', () => {
            screen.classList.add('hidden');
            syncOverlayScrollLock();
          });

          $('upiHelpBtn')?.addEventListener('click', () => {
            showToast(`Payee: ${payeeName} • Support: ${state.settings.supportPhone}`);
          });

          $('screenUtrInput')?.addEventListener('input', (e) => {
            draftUtr = e.target.value;
          });

          $('upiProceedLaunchBtn')?.addEventListener('click', () => {
            appLaunched = true;
            renderPayScreen();
            try {
              const link = document.createElement('a');
              link.href = appScheme === 'phonepe'
                ? upiUri.replace('upi://pay', 'phonepe://pay')
                : upiUri.replace('upi://pay', 'paytmmp://pay');
              link.click();
            } catch (_) {}
            showToast(`Opening ${appScheme === 'phonepe' ? 'PhonePe' : 'Paytm'} for ${payeeName}...`);
          });

          $('upiConfirmDoneBtn')?.addEventListener('click', () => {
            const utr = ($('screenUtrInput')?.value || '').trim();
            if (payCfg.requireUtrOnUpi && utr.length < 6) {
              showToast('Please enter valid UTR / Transaction ID');
              return;
            }
            draftUtr = utr;
            screen.classList.add('hidden');
            syncOverlayScrollLock();
            placeOrder();
          });
        }

        renderPayScreen();
        screen.classList.remove('hidden');
        syncOverlayScrollLock();
      }

      $('payPhonePeBtn')?.addEventListener('click', () => openUpiPayScreen('phonepe'));
      $('payPaytmBtn')?.addEventListener('click', () => openUpiPayScreen('paytm'));

      function submitPaidOrder() {
        const utr = ($('utrInput')?.value || '').trim();
        if (payCfg.requireUtrOnUpi && utr.length < 6) {
          showToast('Please enter valid UTR / Transaction ID');
          return;
        }
        draftUtr = utr;
        placeOrder();
      }

      $('confirmUpiOrderBtn')?.addEventListener('click', submitPaidOrder);
      $('confirmQrOrderBtn')?.addEventListener('click', submitPaidOrder);
      $('payCodBtn')?.addEventListener('click', () => {
        draftUtr = '';
        placeOrder();
      });
    } else if (checkoutStep === 4) {
      $('cartHeaderTitle').textContent = 'ORDER CONFIRMED';
      stepPill.classList.add('hidden');
      footer.classList.add('hidden');

      const latest = state.orders[0];
      body.innerHTML = `
        <div class="empty-state" style="padding-top:44px;">
          <div class="empty-emoji">🎉</div>
          <h3 style="font-size:18px;color:var(--meesho-green);">Order Placed Successfully!</h3>
          <p style="margin-top:8px;">Order ID: <strong>#${escapeHtml(latest.orderId)}</strong></p>
          <p>Delivering to <strong>${escapeHtml(latest.deliveryTo)}</strong></p>
          <div style="display:flex;gap:10px;justify-content:center;margin-top:16px;">
            <button class="btn-primary-sm" id="viewOrdersAfterPay">View My Orders</button>
            <button class="size-chip" id="continueShopAfterPay">Continue Shopping</button>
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

  function placeOrder() {
    const payMap = {
      phonepe: 'PhonePe UPI',
      paytm: 'Paytm UPI',
      scanqr: 'Scan QR UPI',
      cod: 'Cash on Delivery'
    };
    const baseLabel = payMap[selectedPayment] || 'UPI';
    const payLabel = draftUtr ? `${baseLabel} (UTR: ${draftUtr})` : baseLabel;
    const totals = calcCartTotals();
    const newOrder = {
      orderId: `OZ-${Math.floor(100000 + Math.random() * 900000)}`,
      date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      status: 'Order Confirmed',
      customerName: draftCustomer.name,
      customerPhone: draftCustomer.phone,
      addressLine: draftCustomer.addressLine || `Main Road, ${state.location.city}`,
      deliveryTo: `${state.location.city} - ${state.location.pin}`,
      paymentMethod: payLabel,
      items: state.cart.map((it) => {
        const p = getProduct(it.productId);
        return {
          productId: it.productId,
          title: p ? p.title : it.productId,
          image: p ? p.image : '',
          size: it.size,
          style: it.style,
          qty: it.qty,
          pricePaid: (p ? (p.offerPrice || p.price) : 0) * it.qty
        };
      })
    };
    state.orders.unshift(newOrder);
    state.cart = [];
    checkoutOrderRef = '';
    draftUtr = '';
    upiAwaitingConfirm = false;
    saveState();
    postStateApi({ action: 'place_order', order: newOrder, fallbackOrders: state.orders }).then((r) => {
      if (r?.ok && Array.isArray(r.orders)) {
        state.orders = r.orders;
        saveState();
      }
    });
    updateBadges();
    trackFbEvent('Purchase', { value: totals.offerTotal, currency: 'INR' });
    checkoutStep = 4;
    renderCartOverlay();
  }

  // ================= WISHLIST OVERLAY =================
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
  function openPolicyPage(type) {
    const s = state.settings;
    const titles = {
      about: `About ${s.storeName}`,
      contact: 'Contact Us',
      privacy: 'Privacy Policy',
      refund: 'Return & Refund Policy',
      shipping: 'Shipping & Delivery Policy',
      terms: 'Terms & Conditions'
    };
    $('policyTitle').textContent = titles[type] || 'Store Policy';

    const contentMap = {
      about: `
        <h3>Who We Are</h3>
        <p><strong>${escapeHtml(s.storeName)}</strong> (${escapeHtml(s.domain)}) is an independent Indian online retail store offering curated ethnic wear, western tops, skincare essentials, jewellery, footwear, and mobile accessories at transparent, value-driven prices.</p>
        <h3>Why Shop With Us</h3>
        <ul>
          <li>Clear pricing with no hidden checkout surprises</li>
          <li>${escapeHtml(s.returnDays)} hassle-free return and exchange support</li>
          <li>Cash on Delivery (COD) &amp; UPI available across serviceable Indian pincodes</li>
          <li>Dedicated customer support at ${escapeHtml(s.supportEmail)}</li>
        </ul>
      `,
      contact: `
        <h3>Customer Support &amp; Business Details</h3>
        <p>We are committed to resolving all order, sizing, return, and shipping queries promptly.</p>
        <ul>
          <li><strong>Business Name:</strong> ${escapeHtml(s.storeName)}</li>
          <li><strong>Website:</strong> ${escapeHtml(s.domain)}</li>
          <li><strong>Email:</strong> ${escapeHtml(s.supportEmail)}</li>
          <li><strong>Phone / WhatsApp:</strong> ${escapeHtml(s.supportPhone)}</li>
          <li><strong>Address:</strong> ${escapeHtml(s.businessAddress)}</li>
          <li><strong>Working Hours:</strong> ${escapeHtml(s.businessHours)}</li>
        </ul>
      `,
      privacy: `
        <h3>Privacy Policy</h3>
        <p>${escapeHtml(s.storeName)} respects your privacy and protects your personal information under applicable Indian data protection standards.</p>
        <h3>Information We Collect</h3>
        <ul>
          <li>Order &amp; delivery details: Name, mobile number, shipping address, and pincode solely to fulfill your order.</li>
          <li>Cookies &amp; Analytics: Standard browser storage and advertising measurement pixels (such as Meta Pixel, when enabled) to improve shopping experience and measure ad performance.</li>
        </ul>
        <h3>Data Protection</h3>
        <p>We never sell, rent, or trade customer phone numbers or personal data to third parties. For deletion requests, email <strong>${escapeHtml(s.supportEmail)}</strong>.</p>
      `,
      refund: `
        <h3>${escapeHtml(s.returnDays)} Easy Return &amp; Exchange Policy</h3>
        <p>If you receive a damaged, defective, or wrong size/item, you can request a return or replacement within <strong>${escapeHtml(s.returnDays)}</strong> of delivery.</p>
        <ul>
          <li>Items must be unused, unwashed, with original tags and packaging intact.</li>
          <li>Prepaid/UPI refunds are credited back within 5–7 business days after quality check.</li>
          <li>COD order refunds are processed via UPI or bank transfer upon confirmation.</li>
        </ul>
        <p>Email <strong>${escapeHtml(s.supportEmail)}</strong> or call <strong>${escapeHtml(s.supportPhone)}</strong> with your Order ID.</p>
      `,
      shipping: `
        <h3>Shipping &amp; Delivery Policy</h3>
        <ul>
          <li><strong>Dispatch Time:</strong> Orders are processed and dispatched within 24–48 business hours.</li>
          <li><strong>Estimated Delivery:</strong> ${escapeHtml(s.shippingWindow)} across major cities and serviceable pincodes in India.</li>
          <li><strong>Shipping Charges:</strong> Free standard shipping on eligible orders.</li>
          <li><strong>Order Tracking:</strong> Live status updates are available anytime inside the <em>My Orders</em> tab.</li>
        </ul>
      `,
      terms: `
        <h3>Terms &amp; Conditions</h3>
        <p>By placing an order on <strong>${escapeHtml(s.storeName)}</strong> (${escapeHtml(s.domain)}), you agree to provide accurate delivery and contact information.</p>
        <ul>
          <li>Product colors may vary slightly due to photographic lighting and mobile display calibration.</li>
          <li>All listed prices are in Indian Rupees (INR) inclusive of applicable taxes.</li>
          <li>Orders may be cancelled prior to dispatch by contacting support at ${escapeHtml(s.supportEmail)}.</li>
        </ul>
      `
    };

    $('policyBody').innerHTML = contentMap[type] || contentMap.about;
    $('policyOverlay').classList.remove('hidden');
    syncOverlayScrollLock();
  }

  // ================= ADMIN DASHBOARD (PRODUCT UPLOAD, EDIT, DELETE, ORDERS, FB ADS) =================
  function openAdminDashboard(tabName) {
    if (tabName) adminTab = tabName;
    if (window.location.hash !== '#admin') {
      history.replaceState(null, '', '#admin');
    }
    $('adminOverlay').classList.remove('hidden');
    syncOverlayScrollLock();
    renderAdminDashboard();
  }

  function closeAdminDashboard() {
    $('adminOverlay').classList.add('hidden');
    if (window.location.hash === '#admin') {
      history.replaceState(null, '', '#');
    }
    syncOverlayScrollLock();
    renderHomeProducts();
    updateBadges();
  }

  function getComplianceChecks() {
    const s = state.settings;
    const restrictedWords = ['miracle', 'cure', '100% guarantee', 'weight loss', 'before and after', 'replica', 'first copy', 'meesho official'];
    const flaggedProducts = state.products.filter((p) => {
      const text = `${p.title} ${(p.tags || []).join(' ')}`.toLowerCase();
      return restrictedWords.some((w) => text.includes(w));
    });

    return [
      {
        label: 'Business Name & Store Domain Configured',
        ok: Boolean(s.storeName.trim() && s.domain.trim()),
        detail: `${s.storeName} (${s.domain})`
      },
      {
        label: 'Real Support Email & Phone Visible in Footer',
        ok: Boolean(s.supportEmail.includes('@') && s.supportPhone.trim().length >= 8),
        detail: `${s.supportEmail} / ${s.supportPhone}`
      },
      {
        label: 'Physical Business Address Listed',
        ok: Boolean(s.businessAddress.trim().length >= 10),
        detail: s.businessAddress
      },
      {
        label: 'Privacy, Terms, Return & Shipping Policies Linked',
        ok: true,
        detail: 'All 6 policy pages active on storefront footer'
      },
      {
        label: 'Product Titles Clean (No Restricted Ad Claims)',
        ok: flaggedProducts.length === 0,
        detail: flaggedProducts.length === 0
          ? `All ${state.products.length} products pass keyword check`
          : `Flagged: ${flaggedProducts.map((x) => x.id).join(', ')}`
      },
      {
        label: 'Meta / Facebook Pixel ID Connected',
        ok: /^\d{10,20}$/.test((s.metaPixelId || '').trim()),
        detail: s.metaPixelId ? `Pixel ID: ${s.metaPixelId}` : 'Add your 15-digit Meta Pixel ID below'
      }
    ];
  }

  function renderAdminDashboard() {
    document.querySelectorAll('#adminTabsBar .admin-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.admintab === adminTab);
    });

    const body = $('adminBody');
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
    editingProductImages = ['assets/prod-dress.jpg'];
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
          const maxW = 420;
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.68));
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
        image: editingProductImages[0] || 'assets/prod-dress.jpg',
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
              <label style="font-size:12px;font-weight:600;">Special Offer Price (₹)</label>
              <input type="number" id="admOfferPrice" class="admin-input" value="${p.offerPrice || p.price}" />
            </div>

            <div>
              <label style="font-size:12px;font-weight:600;">Delivery Estimate</label>
              <input type="text" id="admDelivery" class="admin-input" value="${escapeHtml(p.deliveryDays || '3-5 Days')}" />
            </div>

            <div class="admin-span-2">
              <label style="font-size:12px;font-weight:600;">Sizes (comma separated)</label>
              <input type="text" id="admSizes" class="admin-input" value="${escapeHtml((p.sizes || []).join(', '))}" placeholder="S, M, L, XL, XXL" />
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
                <input type="checkbox" id="admIsMall" ${p.isMall ? 'checked' : ''} /> ✓ Mall + Timer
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
                Sizes: ${escapeHtml((p.sizes || []).join('/'))}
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
        const toProcess = files.slice(0, remaining);
        for (const f of toProcess) {
          const dataUrl = await compressImageFile(f);
          if (dataUrl) editingProductImages.push(dataUrl);
        }
        e.target.value = '';
        refreshPhotoSlots();
        showToast(`${editingProductImages.length}/8 photos ready`);
      });

      $('adminProductForm').addEventListener('submit', (e) => {
        e.preventDefault();
        if (editingProductImages.length < 1 || editingProductImages.length > 8) {
          showToast('Please keep 1 to 8 photos');
          return;
        }
        const isNew = editingProductId === 'NEW';
        const id = isNew ? (editingAutoId || generateUniqueProductId()) : editingProductId;
        const price = Math.max(1, Number($('admPrice').value) || 1);
        const mrpRaw = Number($('admMrp').value);
        const mrp = mrpRaw > price ? mrpRaw : null;
        const discountPct = mrp ? Math.round(((mrp - price) / mrp) * 100) : null;
        const offerPrice = Number($('admOfferPrice').value) || price;
        const isMall = $('admIsMall').checked;
        const existing = isNew ? null : getProduct(editingProductId);
        const photos = editingProductImages.slice(0, 8);

        const prodObj = {
          id,
          title: $('admTitle').value.trim(),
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
          offerPrice,
          offerText: `₹${offerPrice} with 1 Special Offer`,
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
          showToast(`Product ${prodObj.id} uploaded (${photos.length} photos)!`);
        } else {
          const idx = state.products.findIndex((x) => x.id === editingProductId);
          if (idx !== -1) state.products[idx] = prodObj;
          showToast(`Product ${prodObj.id} updated (${photos.length} photos)!`);
        }

        syncTimersFromProducts();
        saveState();
        syncCatalogToCloud();
        renderHomeProducts();
        editingProductId = null;
        editingProductImages = [];
        renderAdminDashboard();
      });
    }

    body.querySelectorAll('[data-edit-pid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        startEditProductForm(btn.dataset.editPid);
        renderAdminDashboard();
        body.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    body.querySelectorAll('[data-dup-pid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const orig = getProduct(btn.dataset.dupPid);
        if (!orig) return;
        const copy = clone(orig);
        copy.id = generateUniqueProductId();
        copy.title = `${orig.title} (Copy)`;
        state.products.unshift(copy);
        saveState();
        syncCatalogToCloud();
        renderHomeProducts();
        renderAdminDashboard();
        showToast(`Duplicated as ${copy.id}`);
      });
    });

    body.querySelectorAll('[data-stock-pid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prod = getProduct(btn.dataset.stockPid);
        if (!prod) return;
        prod.outOfStock = !prod.outOfStock;
        saveState();
        syncCatalogToCloud();
        renderHomeProducts();
        renderAdminDashboard();
        showToast(prod.outOfStock ? 'Marked Out of Stock' : 'Marked In Stock');
      });
    });

    body.querySelectorAll('[data-del-pid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.delPid;
        state.products = state.products.filter((x) => x.id !== pid);
        state.cart = state.cart.filter((c) => c.productId !== pid);
        state.wishlist = state.wishlist.filter((w) => w !== pid);
        saveState();
        syncCatalogToCloud();
        updateBadges();
        renderHomeProducts();
        renderAdminDashboard();
        showToast(`Deleted product ${pid}`);
      });
    });
  }

  function renderAdminOrders(body) {
    const statuses = ['Order Confirmed', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'];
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
                <strong>${escapeHtml(it.productId)}</strong> &bull; Size: ${escapeHtml(it.size)} &bull; Style: ${escapeHtml(it.style)} &bull; Qty: ${it.qty} &bull; <strong>₹${it.pricePaid}</strong>
              </div>
            `).join('')}
          </div>
        `).join('') || '<p style="font-size:12.5px;color:var(--ink-muted);">No orders placed yet.</p>'}
      </div>
    `;

    body.querySelectorAll('[data-ord-status]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const idx = Number(sel.dataset.ordStatus);
        state.orders[idx].status = sel.value;
        saveState();
        syncOrdersToCloud();
        showToast(`Order #${state.orders[idx].orderId} -> ${sel.value}`);
      });
    });

    body.querySelectorAll('[data-ord-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.orders.splice(Number(btn.dataset.ordDel), 1);
        saveState();
        syncOrdersToCloud();
        renderAdminDashboard();
        showToast('Order deleted');
      });
    });
  }

  function renderAdminPayments(body) {
    const p = state.settings.payment || clone(DATA.defaultSettings.payment);
    const previewQr = p.qrImage || `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(`upi://pay?pa=${p.upiId || 'offerzonee@ybl'}&pn=${p.payeeName || 'Offer Zonee'}&cu=INR`)}`;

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
            <input type="text" id="payPayeeName" class="admin-input" required value="${escapeHtml(p.payeeName || 'OfferZone')}" placeholder="OfferZone" />
          </div>
          <div class="admin-span-2">
            <label style="font-size:12px;font-weight:600;">UPI Payment Note Prefix (Shown in Paytm/PhonePe)</label>
            <input type="text" id="payTxNotePrefix" class="admin-input" required value="${escapeHtml(p.txNotePrefix || 'Paying To OfferZone ORDER')}" placeholder="Paying To OfferZone ORDER" />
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

          <div class="admin-span-2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;padding-top:4px;">
            <label class="pay-option" style="margin:0;padding:10px;justify-content:flex-start;gap:8px;">
              <input type="checkbox" id="payEnPhonePe" ${p.enablePhonePe ? 'checked' : ''} />
              <img src="assets/pay-phonepe.png" style="width:22px;height:22px;border-radius:4px;" alt="" />
              <span style="font-size:12.5px;font-weight:700;">PhonePe</span>
            </label>
            <label class="pay-option" style="margin:0;padding:10px;justify-content:flex-start;gap:8px;">
              <input type="checkbox" id="payEnPaytm" ${p.enablePaytm ? 'checked' : ''} />
              <img src="assets/pay-paytm.png" style="width:22px;height:22px;border-radius:4px;" alt="" />
              <span style="font-size:12.5px;font-weight:700;">Paytm</span>
            </label>
            <label class="pay-option" style="margin:0;padding:10px;justify-content:flex-start;gap:8px;">
              <input type="checkbox" id="payEnScanQr" ${p.enableScanQr ? 'checked' : ''} />
              <img src="assets/pay-scan.png" style="width:22px;height:22px;border-radius:4px;" alt="" />
              <span style="font-size:12.5px;font-weight:700;">Scan QR Code</span>
            </label>
            <label class="pay-option" style="margin:0;padding:10px;justify-content:flex-start;gap:8px;">
              <input type="checkbox" id="payEnCod" ${p.enableCod ? 'checked' : ''} />
              <span style="font-size:12.5px;font-weight:700;">Cash on Delivery</span>
            </label>
          </div>

          <div class="admin-span-2" style="display:flex;flex-wrap:wrap;gap:14px;">
            <label style="font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:6px;">
              <input type="checkbox" id="payFastestBadge" ${p.showFastestBadge ? 'checked' : ''} /> Show "Fastest" badge on PhonePe
            </label>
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

    $('clearCustomQrBtn')?.addEventListener('click', () => {
      pendingQrData = '';
      state.settings.payment.qrImage = '';
      saveState();
      syncCatalogToCloud();
      renderAdminDashboard();
      showToast('Switched back to Auto UPI QR');
    });

    $('adminPaymentForm').addEventListener('submit', (e) => {
      e.preventDefault();
      state.settings.payment = {
        upiId: $('payUpiId').value.trim() || 'offerzonee@ybl',
        payeeName: $('payPayeeName').value.trim() || 'OfferZone',
        txNotePrefix: $('payTxNotePrefix').value.trim() || 'Paying To OfferZone ORDER',
        qrImage: pendingQrData,
        enablePhonePe: $('payEnPhonePe').checked,
        showFastestBadge: $('payFastestBadge').checked,
        enablePaytm: $('payEnPaytm').checked,
        enableScanQr: $('payEnScanQr').checked,
        enableCod: $('payEnCod').checked,
        requireUtrOnUpi: $('payReqUtr').checked
      };
      saveState();
      syncCatalogToCloud();
      renderAdminDashboard();
      showToast('PhonePe, Paytm & QR settings saved & synced!');
    });
  }

  function renderAdminFbAds(body) {
    const s = state.settings;
    const checks = getComplianceChecks();

    body.innerHTML = `
      <div class="admin-card">
        <div class="admin-card-title">
          <span>Facebook / Meta Ads Anti-Rejection Checklist</span>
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
            <label style="font-size:12px;font-weight:600;">Physical Business Address (Required by Meta Commerce)</label>
            <input type="text" id="setAddress" class="admin-input" required value="${escapeHtml(s.businessAddress)}" />
          </div>
          <div class="admin-span-2">
            <button type="submit" class="pdp-btn-solid" style="width:100%;">Save Store &amp; Pixel Settings</button>
          </div>
        </form>
      </div>

      <div class="admin-card">
        <div class="admin-card-title"><span>Store Backup &amp; Reset</span></div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button class="adm-btn adm-btn-green" id="exportStoreBtn">⬇ Export Store Backup (JSON)</button>
          <button class="adm-btn adm-btn-del" id="resetDemoBtn">↺ Reset Store to Default Demo</button>
        </div>
      </div>
    `;

    $('adminSettingsForm').addEventListener('submit', (e) => {
      e.preventDefault();
      state.settings = {
        ...state.settings,
        metaPixelId: $('setPixelId').value.trim(),
        storeName: $('setStoreName').value.trim() || 'Offer Zonee',
        domain: $('setDomain').value.trim() || 'offer-zonee.shop',
        supportEmail: $('setEmail').value.trim(),
        supportPhone: $('setPhone').value.trim(),
        returnDays: $('setReturnDays').value.trim() || '7 Days',
        businessAddress: $('setAddress').value.trim()
      };
      saveState();
      syncCatalogToCloud();
      updateBadges();
      initMetaPixel();
      renderAdminDashboard();
      showToast('Settings & Pixel saved & synced!');
    });

    $('exportStoreBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ products: state.products, orders: state.orders, settings: state.settings }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'offer-zonee-backup.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Backup downloaded!');
    });

    $('resetDemoBtn').addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEY);
      state = loadState();
      syncTimersFromProducts();
      saveState();
      postStateApi({
        action: 'reset_all',
        products: state.products,
        settings: state.settings,
        orders: state.orders
      });
      updateBadges();
      renderHomeProducts();
      renderAdminDashboard();
      showToast('Reset to default catalog & synced!');
    });
  }

  // ================= BOTTOM SHEETS (Location, Refer, Voice, Camera, Profile) =================
  function openSheet(title, htmlContent) {
    $('sheetTitle').textContent = title;
    $('sheetContent').innerHTML = htmlContent;
    $('sheetBackdrop').classList.remove('hidden');
  }

  function closeSheet() {
    $('sheetBackdrop').classList.add('hidden');
  }

  function openLocationSheet() {
    openSheet('Select Delivery Location', `
      <p style="font-size:12.5px;color:var(--ink-secondary);margin-bottom:10px;">
        Enter your pincode or pick a city for accurate delivery speed &amp; offers.
      </p>
      <div style="display:flex;gap:8px;margin-bottom:14px;">
        <input id="customPinInput" type="text" maxlength="6" placeholder="Enter 6-digit Pincode (e.g. 782123)"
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
    `);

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
        <img src="assets/gift-icon.png" alt="" style="width:48px;height:48px;margin-bottom:8px;" />
        <h4 style="font-size:16px;font-weight:800;">Invite Friends &amp; Earn Rewards</h4>
        <p style="font-size:12.5px;color:var(--ink-secondary);margin:6px 0 14px;">
          Share your referral code with friends. You earn <strong>₹100 cashback</strong> on their first order!
        </p>
        <div style="background:#FCEEF8;border:1.5px dashed var(--meesho-purple);border-radius:10px;padding:11px;font-weight:800;color:var(--meesho-purple);letter-spacing:1px;margin-bottom:12px;">
          OFFERZONEE100
        </div>
        <button class="pdp-btn-solid" id="copyReferBtn" style="width:100%;">Copy Referral Code</button>
      </div>
    `);
    $('copyReferBtn').addEventListener('click', () => {
      navigator.clipboard?.writeText('OFFERZONEE100').catch(() => {});
      showToast('Referral code OFFERZONEE100 copied!');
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
    `);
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
          <img src="assets/prod-dress.jpg" alt="Dress" />
          <span>Blue Dress</span>
        </button>
        <button class="cat-detail-tile" data-camq="Face Wash">
          <img src="assets/prod-facewash.png" alt="Face Wash" />
          <span>Face Wash</span>
        </button>
        <button class="cat-detail-tile" data-camq="Kurti">
          <img src="assets/prod-kurti-dup.jpg" alt="Kurti" />
          <span>Kurti Set</span>
        </button>
      </div>
    `);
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
        <img src="assets/avatar.png" alt="Avatar" style="width:48px;height:48px;border-radius:50%;border:1.5px solid #D7ECFA;" />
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
    `);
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
    $('profileBtn').addEventListener('click', openProfileSheet);
    $('referBtn').addEventListener('click', openReferSheet);
    $('locationBtn').addEventListener('click', openLocationSheet);

    $('wishlistHeaderBtn').addEventListener('click', () => {
      renderWishlistOverlay();
      $('wishlistOverlay').classList.remove('hidden');
      syncOverlayScrollLock();
    });
    $('wishlistBackBtn').addEventListener('click', () => {
      $('wishlistOverlay').classList.add('hidden');
      syncOverlayScrollLock();
    });

    $('cartHeaderBtn').addEventListener('click', () => openCartOverlay(1));
    $('pdpCartBtn').addEventListener('click', () => {
      $('pdpOverlay').classList.add('hidden');
      openCartOverlay(1);
    });

    $('cartBackBtn').addEventListener('click', () => {
      if (checkoutStep > 1 && checkoutStep < 4) {
        checkoutStep -= 1;
        renderCartOverlay();
      } else {
        $('cartOverlay').classList.add('hidden');
        syncOverlayScrollLock();
      }
    });

    $('cartContinueBtn').addEventListener('click', () => {
      if (checkoutStep === 1) {
        checkoutStep = 2;
        trackFbEvent('InitiateCheckout', { value: calcCartTotals().offerTotal, currency: 'INR' });
        renderCartOverlay();
      } else if (checkoutStep === 2) {
        draftCustomer = {
          name: $('addrName')?.value.trim() || 'Shopper',
          phone: $('addrPhone')?.value.trim() || '9876543210',
          addressLine: $('addrLine')?.value.trim() || ''
        };
        const pin = $('addrPin')?.value.trim();
        if (pin && /^\d{6}$/.test(pin)) {
          const cityRaw = $('addrCity')?.value.split(',')[0]?.trim() || state.location.city;
          state.location = { city: cityRaw, pin, state: state.location.state };
          saveState();
          updateBadges();
        }
        checkoutStep = 3;
        renderCartOverlay();
      } else if (checkoutStep === 3) {
        placeOrder();
      }
    });

    $('pdpBackBtn').addEventListener('click', () => {
      $('pdpOverlay').classList.add('hidden');
      syncOverlayScrollLock();
    });
    $('pdpShareBtn').addEventListener('click', () => showToast(`Shared ${currentPdp.id} link!`));

    $('pdpAddToCartBtn').addEventListener('click', () => {
      addToCart(currentPdp, pdpSelectedSize, pdpSelectedStyle);
      showToast('Added to Cart!');
    });

    $('pdpBuyNowBtn').addEventListener('click', () => {
      addToCart(currentPdp, pdpSelectedSize, pdpSelectedStyle);
      $('pdpOverlay').classList.add('hidden');
      openCartOverlay(1);
    });

    $('searchInput').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      $('searchClearBtn').classList.toggle('hidden', !state.searchQuery);
      if (state.activeTab !== 'home') switchTab('home');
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
      $('searchClearBtn').classList.add('hidden');
      saveState();
      renderPrimaryCategories();
      renderSubCategories();
      renderHomeProducts();
    }

    $('resetFilterBtn').addEventListener('click', resetAllFilters);
    $('emptyResetBtn').addEventListener('click', resetAllFilters);

    $('voiceSearchBarBtn').addEventListener('click', openVoiceSearchSheet);
    $('floatingMicBtn').addEventListener('click', openVoiceSearchSheet);
    $('cameraSearchBtn').addEventListener('click', openCameraSearchSheet);

    $('sheetCloseBtn').addEventListener('click', closeSheet);
    $('sheetBackdrop').addEventListener('click', (e) => {
      if (e.target === $('sheetBackdrop')) closeSheet();
    });

    document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Legal Footer & Policy Overlay
    document.querySelectorAll('[data-policy]').forEach((btn) => {
      btn.addEventListener('click', () => openPolicyPage(btn.dataset.policy));
    });
    $('policyBackBtn').addEventListener('click', () => {
      $('policyOverlay').classList.add('hidden');
      syncOverlayScrollLock();
    });

    // Admin Dashboard Triggers (Direct #admin route only; hidden from storefront UI)
    $('adminBackBtn').addEventListener('click', closeAdminDashboard);
    $('adminQuickUploadBtn').addEventListener('click', () => {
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

    window.addEventListener('hashchange', handleHashRoute);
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

  function handleHashRoute() {
    const h = window.location.hash.replace('#', '').toLowerCase();
    if (h === 'admin') {
      openAdminDashboard('overview');
    } else if (['privacy', 'terms', 'refund', 'shipping', 'contact', 'about'].includes(h)) {
      openPolicyPage(h);
    }
  }

  // Live countdown ticker
  setInterval(() => {
    Object.keys(timers).forEach((pid) => {
      if (timers[pid] > 0) timers[pid] -= 1;
      document.querySelectorAll(`[data-timer-id="${pid}"]`).forEach((el) => {
        el.textContent = `⏱ ${formatTimer(timers[pid])}`;
      });
    });
  }, 1000);

  // Boot app & immediately sync latest products/settings/orders from Vercel Cloud
  initMetaPixel();
  updateBadges();
  renderPrimaryCategories();
  renderSubCategories();
  renderHomeProducts();
  bindEvents();
  handleHashRoute();
  loadFromCloud(false);
})();
