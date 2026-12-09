import { isAuthorizedAdminRequest } from '../../lib/cf-auth.js';
import { placeOrderInStore, readJsonStore, saveMediaBase64, writeJsonStore } from '../../lib/cf-storage.js';

const CATALOG_KEY = 'catalog';
const ORDERS_KEY = 'orders';

const NO_CACHE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache'
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: NO_CACHE_HEADERS });
}

async function offloadDataUrl(dataUrl, keyBase, env) {
  const match = typeof dataUrl === 'string' && dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return dataUrl;
  const mime = match[1];
  const ext = mime.includes('png') ? 'png' : (mime.includes('webp') ? 'webp' : 'jpg');
  const pathname = `media/${keyBase}.${ext}`;
  await saveMediaBase64(pathname, mime, match[2], env);
  return `/api/media?p=${encodeURIComponent(pathname)}`;
}

async function normalizeProductMedia(prod, env) {
  if (!prod || typeof prod !== 'object') return prod;
  const pid = String(prod.id || `p-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '');
  const imgs = Array.isArray(prod.images) && prod.images.length
    ? [...prod.images]
    : (prod.image ? [prod.image] : []);
  const nextImgs = [];
  for (let i = 0; i < imgs.length; i += 1) {
    const src = imgs[i];
    if (typeof src === 'string' && src.startsWith('data:image/')) {
      nextImgs.push(await offloadDataUrl(src, `${pid}-${i}-${Date.now()}`, env));
    } else {
      nextImgs.push(src);
    }
  }
  return {
    ...prod,
    image: nextImgs[0] || prod.image || '',
    images: nextImgs.length ? nextImgs : prod.images
  };
}

function mergeCatalogProductsNonDestructive(existingProducts, incomingProducts) {
  const base = Array.isArray(existingProducts) ? [...existingProducts] : [];
  const incoming = Array.isArray(incomingProducts) ? incomingProducts : [];
  const newOnes = [];

  for (const prod of incoming) {
    if (!prod || !prod.id) continue;
    const idx = base.findIndex((p) => p && p.id === prod.id);
    if (idx !== -1) {
      base[idx] = prod;
    } else {
      newOnes.push(prod);
    }
  }
  return [...newOnes, ...base];
}

function mergeOrdersNonDestructive(existingOrders, incomingOrders) {
  const base = Array.isArray(existingOrders) ? [...existingOrders] : [];
  const incoming = Array.isArray(incomingOrders) ? incomingOrders : [];
  const newOnes = [];

  for (const ord of incoming) {
    if (!ord || !ord.orderId) continue;
    const idx = base.findIndex((o) => o && o.orderId === ord.orderId);
    if (idx !== -1) {
      base[idx] = ord;
    } else {
      newOnes.push(ord);
    }
  }
  return [...newOnes, ...base];
}

export async function onRequest(context) {
  const { request, env } = context;

  try {
    if (request.method === 'GET') {
      const url = new URL(request.url);
      const scope = url.searchParams.get('scope') || 'all';
      const catalog = await readJsonStore(CATALOG_KEY, env);
      if (scope === 'catalog') {
        return jsonResponse({ ok: true, catalog }, 200);
      }
      const ordersData = await readJsonStore(ORDERS_KEY, env);
      return jsonResponse({
        ok: true,
        catalog,
        orders: Array.isArray(ordersData?.orders) ? ordersData.orders : null
      }, 200);
    }

    if (request.method === 'POST') {
      const rawText = await request.text();
      const body = rawText ? JSON.parse(rawText) : {};
      const { action } = body;

      if (action === 'place_order') {
        if (!body.order || !body.order.orderId) {
          return jsonResponse({ ok: false, error: 'order is required' }, 400);
        }
        const nextOrders = await placeOrderInStore(body.order, env);
        return jsonResponse({ ok: true, orders: nextOrders }, 200);
      }

      if (!(await isAuthorizedAdminRequest(request, env))) {
        return jsonResponse({ ok: false, error: 'Admin authentication required' }, 401);
      }

      if (action === 'reset_all') {
        return jsonResponse({ ok: false, error: 'Store reset is disabled to protect products' }, 403);
      }

      if (action === 'save_catalog') {
        if (!Array.isArray(body.products) || !body.settings) {
          return jsonResponse({ ok: false, error: 'products and settings are required' }, 400);
        }
        const existingCatalog = await readJsonStore(CATALOG_KEY, env);
        const normalizedIncoming = [];
        for (const prod of body.products) {
          normalizedIncoming.push(await normalizeProductMedia(prod, env));
        }
        const mergedProducts = mergeCatalogProductsNonDestructive(existingCatalog?.products, normalizedIncoming);
        const existingCount = Array.isArray(existingCatalog?.products) ? existingCatalog.products.length : 0;
        if (mergedProducts.length < existingCount) {
          throw new Error('Non-deletion invariant violated on save_catalog');
        }
        const mergedSettings = {
          ...(existingCatalog?.settings || {}),
          ...body.settings,
          payment: {
            ...((existingCatalog?.settings && existingCatalog.settings.payment) || {}),
            ...(body.settings.payment || {})
          }
        };
        const catalogPayload = {
          products: mergedProducts,
          settings: mergedSettings,
          updatedAt: Date.now()
        };
        await writeJsonStore(CATALOG_KEY, catalogPayload, env);
        return jsonResponse({ ok: true, products: mergedProducts, updatedAt: catalogPayload.updatedAt }, 200);
      }

      if (action === 'save_product') {
        if (!body.product || !body.product.id) {
          return jsonResponse({ ok: false, error: 'product object with id is required' }, 400);
        }
        const existingCatalog = await readJsonStore(CATALOG_KEY, env);
        const list = existingCatalog === null
          ? (Array.isArray(body.seedProducts) ? [...body.seedProducts] : [])
          : (Array.isArray(existingCatalog.products) ? [...existingCatalog.products] : []);
        const existingCount = Array.isArray(existingCatalog?.products) ? existingCatalog.products.length : 0;
        const normalized = await normalizeProductMedia(body.product, env);
        const idx = list.findIndex((p) => p.id === normalized.id);
        if (idx !== -1) {
          list[idx] = normalized;
        } else {
          list.unshift(normalized);
        }
        if (list.length < existingCount) {
          throw new Error('Non-deletion invariant violated on save_product');
        }
        const catalogPayload = {
          products: list,
          settings: existingCatalog?.settings || body.settings || {},
          updatedAt: Date.now()
        };
        await writeJsonStore(CATALOG_KEY, catalogPayload, env);
        return jsonResponse({ ok: true, product: normalized, updatedAt: catalogPayload.updatedAt }, 200);
      }

      if (action === 'migrate_media') {
        const existingCatalog = await readJsonStore(CATALOG_KEY, env);
        if (existingCatalog === null) {
          return jsonResponse({ ok: true, migratedThisBatch: 0, remaining: 0, productCount: 0 }, 200);
        }
        const list = Array.isArray(existingCatalog.products) ? [...existingCatalog.products] : [];
        const batchSize = Math.max(1, Math.min(10, Number(body.batchSize) || 5));
        let migratedThisBatch = 0;
        let remaining = 0;
        for (let i = 0; i < list.length; i += 1) {
          const p = list[i];
          const imgs = Array.isArray(p?.images) ? p.images : (p?.image ? [p.image] : []);
          const hasInline = (typeof p?.image === 'string' && p.image.startsWith('data:image/'))
            || imgs.some((u) => typeof u === 'string' && u.startsWith('data:image/'));
          if (!hasInline) continue;
          if (migratedThisBatch < batchSize) {
            list[i] = await normalizeProductMedia(p, env);
            migratedThisBatch += 1;
          } else {
            remaining += 1;
          }
        }
        if (migratedThisBatch > 0) {
          await writeJsonStore(CATALOG_KEY, {
            products: list,
            settings: existingCatalog.settings || {},
            updatedAt: Date.now()
          }, env);
        }
        return jsonResponse({
          ok: true,
          migratedThisBatch,
          remaining,
          productCount: list.length
        }, 200);
      }

      if (action === 'delete_product') {
        if (body.confirmDelete !== true) {
          return jsonResponse({ ok: false, error: 'Explicit delete confirmation required' }, 400);
        }
        const pid = String(body.id || body.productId || '').trim();
        if (!pid) {
          return jsonResponse({ ok: false, error: 'productId is required' }, 400);
        }
        const existingCatalog = await readJsonStore(CATALOG_KEY, env);
        const existingList = existingCatalog === null
          ? (Array.isArray(body.seedProducts) ? [...body.seedProducts] : null)
          : (Array.isArray(existingCatalog.products) ? existingCatalog.products : null);
        if (!Array.isArray(existingList)) {
          return jsonResponse({ ok: false, error: 'Catalog not initialized' }, 404);
        }
        const targetExists = existingList.some((p) => p && p.id === pid);
        if (!targetExists) {
          return jsonResponse({ ok: false, error: 'Product not found in cloud catalog' }, 404);
        }
        const nextList = existingList.filter((p) => p.id !== pid);
        if (nextList.length !== existingList.length - 1) {
          throw new Error('Unexpected product count change during delete_product');
        }
        const catalogPayload = {
          products: nextList,
          settings: existingCatalog?.settings || {},
          updatedAt: Date.now()
        };
        await writeJsonStore(CATALOG_KEY, catalogPayload, env);
        return jsonResponse({ ok: true, updatedAt: catalogPayload.updatedAt }, 200);
      }

      if (action === 'toggle_stock') {
        const pid = String(body.id || body.productId || '').trim();
        if (!pid) {
          return jsonResponse({ ok: false, error: 'productId is required' }, 400);
        }
        const existingCatalog = await readJsonStore(CATALOG_KEY, env);
        const list = existingCatalog === null
          ? (Array.isArray(body.seedProducts) ? [...body.seedProducts] : null)
          : (Array.isArray(existingCatalog.products) ? [...existingCatalog.products] : null);
        if (!Array.isArray(list)) {
          return jsonResponse({ ok: false, error: 'Catalog not initialized' }, 404);
        }
        const idx = list.findIndex((p) => p.id === pid);
        if (idx === -1) {
          return jsonResponse({ ok: false, error: 'Product not found' }, 404);
        }
        list[idx] = { ...list[idx], outOfStock: !!body.outOfStock };
        const catalogPayload = {
          products: list,
          settings: existingCatalog?.settings || {},
          updatedAt: Date.now()
        };
        await writeJsonStore(CATALOG_KEY, catalogPayload, env);
        return jsonResponse({ ok: true, updatedAt: catalogPayload.updatedAt }, 200);
      }

      if (action === 'save_settings') {
        if (!body.settings || typeof body.settings !== 'object') {
          return jsonResponse({ ok: false, error: 'settings object is required' }, 400);
        }
        const existingCatalog = await readJsonStore(CATALOG_KEY, env);
        const preservedProducts = existingCatalog === null
          ? (Array.isArray(body.seedProducts) ? body.seedProducts : [])
          : (Array.isArray(existingCatalog.products) ? existingCatalog.products : []);
        const catalogPayload = {
          products: preservedProducts,
          settings: body.settings,
          updatedAt: Date.now()
        };
        await writeJsonStore(CATALOG_KEY, catalogPayload, env);
        return jsonResponse({ ok: true, settings: catalogPayload.settings, updatedAt: catalogPayload.updatedAt }, 200);
      }

      if (action === 'update_order_status') {
        const orderId = String(body.orderId || '').trim();
        const status = String(body.status || '').trim();
        if (!orderId || !status) {
          return jsonResponse({ ok: false, error: 'orderId and status are required' }, 400);
        }
        const existing = await readJsonStore(ORDERS_KEY, env);
        const list = Array.isArray(existing?.orders) ? [...existing.orders] : [];
        const idx = list.findIndex((o) => o && o.orderId === orderId);
        if (idx === -1) {
          return jsonResponse({ ok: false, error: 'Order not found' }, 404);
        }
        list[idx] = { ...list[idx], status };
        await writeJsonStore(ORDERS_KEY, { orders: list, updatedAt: Date.now() }, env);
        return jsonResponse({ ok: true, orders: list }, 200);
      }

      if (action === 'delete_order') {
        if (body.confirmDelete !== true) {
          return jsonResponse({ ok: false, error: 'Explicit delete confirmation required' }, 400);
        }
        const orderId = String(body.orderId || '').trim();
        if (!orderId) {
          return jsonResponse({ ok: false, error: 'orderId is required' }, 400);
        }
        const existing = await readJsonStore(ORDERS_KEY, env);
        const list = Array.isArray(existing?.orders) ? existing.orders : [];
        const nextOrders = list.filter((o) => o && o.orderId !== orderId);
        await writeJsonStore(ORDERS_KEY, { orders: nextOrders, updatedAt: Date.now() }, env);
        return jsonResponse({ ok: true, orders: nextOrders }, 200);
      }

      if (action === 'save_orders') {
        if (!Array.isArray(body.orders)) {
          return jsonResponse({ ok: false, error: 'orders array is required' }, 400);
        }
        const existing = await readJsonStore(ORDERS_KEY, env);
        const mergedOrders = mergeOrdersNonDestructive(existing?.orders, body.orders);
        await writeJsonStore(ORDERS_KEY, { orders: mergedOrders, updatedAt: Date.now() }, env);
        return jsonResponse({ ok: true, orders: mergedOrders }, 200);
      }

      return jsonResponse({ ok: false, error: 'Unknown action' }, 400);
    }

    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  } catch (err) {
    console.error('API /api/state error:', err);
    return jsonResponse({ ok: false, error: err?.message || 'Internal server error' }, 500);
  }
}
