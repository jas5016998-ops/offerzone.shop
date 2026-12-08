import { isAuthorizedAdminRequest } from './_auth.js';
import { placeOrderInStore, readJsonStore, saveMediaBase64, writeJsonStore } from './_storage.js';

const CATALOG_KEY = 'catalog';
const ORDERS_KEY = 'orders';

async function offloadDataUrl(dataUrl, keyBase) {
  const match = typeof dataUrl === 'string' && dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return dataUrl;
  const mime = match[1];
  const ext = mime.includes('png') ? 'png' : (mime.includes('webp') ? 'webp' : 'jpg');
  const pathname = `media/${keyBase}.${ext}`;
  await saveMediaBase64(pathname, mime, match[2]);
  return `/api/media?p=${encodeURIComponent(pathname)}`;
}

async function normalizeProductMedia(prod) {
  if (!prod || typeof prod !== 'object') return prod;
  const pid = String(prod.id || `p-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '');
  const imgs = Array.isArray(prod.images) && prod.images.length
    ? [...prod.images]
    : (prod.image ? [prod.image] : []);
  const nextImgs = [];
  for (let i = 0; i < imgs.length; i += 1) {
    const src = imgs[i];
    if (typeof src === 'string' && src.startsWith('data:image/')) {
      nextImgs.push(await offloadDataUrl(src, `${pid}-${i}-${Date.now()}`));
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

function setNoCache(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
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

export default async function handler(req, res) {
  setNoCache(res);

  try {
    if (req.method === 'GET') {
      const scope = req.query?.scope || 'all';
      const catalog = await readJsonStore(CATALOG_KEY);
      if (scope === 'catalog') {
        return res.status(200).json({ ok: true, catalog });
      }
      const ordersData = await readJsonStore(ORDERS_KEY);
      return res.status(200).json({
        ok: true,
        catalog,
        orders: Array.isArray(ordersData?.orders) ? ordersData.orders : null
      });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const { action } = body;

      if (action === 'place_order') {
        if (!body.order || !body.order.orderId) {
          return res.status(400).json({ ok: false, error: 'order is required' });
        }
        const nextOrders = await placeOrderInStore(body.order);
        return res.status(200).json({ ok: true, orders: nextOrders });
      }

      if (!isAuthorizedAdminRequest(req)) {
        return res.status(401).json({ ok: false, error: 'Admin authentication required' });
      }

      if (action === 'reset_all') {
        return res.status(403).json({ ok: false, error: 'Store reset is disabled to protect products' });
      }

      if (action === 'save_catalog') {
        if (!Array.isArray(body.products) || !body.settings) {
          return res.status(400).json({ ok: false, error: 'products and settings are required' });
        }
        const existingCatalog = await readJsonStore(CATALOG_KEY);
        const normalizedIncoming = [];
        for (const prod of body.products) {
          normalizedIncoming.push(await normalizeProductMedia(prod));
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
        await writeJsonStore(CATALOG_KEY, catalogPayload);
        return res.status(200).json({ ok: true, products: mergedProducts, updatedAt: catalogPayload.updatedAt });
      }

      if (action === 'save_product') {
        if (!body.product || !body.product.id) {
          return res.status(400).json({ ok: false, error: 'product object with id is required' });
        }
        const existingCatalog = await readJsonStore(CATALOG_KEY);
        const list = existingCatalog === null
          ? (Array.isArray(body.seedProducts) ? [...body.seedProducts] : [])
          : (Array.isArray(existingCatalog.products) ? [...existingCatalog.products] : []);
        const existingCount = Array.isArray(existingCatalog?.products) ? existingCatalog.products.length : 0;
        const normalized = await normalizeProductMedia(body.product);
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
        await writeJsonStore(CATALOG_KEY, catalogPayload);
        return res.status(200).json({ ok: true, product: normalized, updatedAt: catalogPayload.updatedAt });
      }

      if (action === 'migrate_media') {
        const existingCatalog = await readJsonStore(CATALOG_KEY);
        if (existingCatalog === null) {
          return res.status(200).json({ ok: true, migratedThisBatch: 0, remaining: 0, productCount: 0 });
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
            list[i] = await normalizeProductMedia(p);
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
          });
        }
        return res.status(200).json({
          ok: true,
          migratedThisBatch,
          remaining,
          productCount: list.length
        });
      }

      if (action === 'delete_product') {
        if (body.confirmDelete !== true) {
          return res.status(400).json({ ok: false, error: 'Explicit delete confirmation required' });
        }
        const pid = String(body.id || body.productId || '').trim();
        if (!pid) {
          return res.status(400).json({ ok: false, error: 'productId is required' });
        }
        const existingCatalog = await readJsonStore(CATALOG_KEY);
        const existingList = existingCatalog === null
          ? (Array.isArray(body.seedProducts) ? [...body.seedProducts] : null)
          : (Array.isArray(existingCatalog.products) ? existingCatalog.products : null);
        if (!Array.isArray(existingList)) {
          return res.status(404).json({ ok: false, error: 'Catalog not initialized' });
        }
        const targetExists = existingList.some((p) => p && p.id === pid);
        if (!targetExists) {
          return res.status(404).json({ ok: false, error: 'Product not found in cloud catalog' });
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
        await writeJsonStore(CATALOG_KEY, catalogPayload);
        return res.status(200).json({ ok: true, updatedAt: catalogPayload.updatedAt });
      }

      if (action === 'toggle_stock') {
        const pid = String(body.id || body.productId || '').trim();
        if (!pid) {
          return res.status(400).json({ ok: false, error: 'productId is required' });
        }
        const existingCatalog = await readJsonStore(CATALOG_KEY);
        const list = existingCatalog === null
          ? (Array.isArray(body.seedProducts) ? [...body.seedProducts] : null)
          : (Array.isArray(existingCatalog.products) ? [...existingCatalog.products] : null);
        if (!Array.isArray(list)) {
          return res.status(404).json({ ok: false, error: 'Catalog not initialized' });
        }
        const idx = list.findIndex((p) => p.id === pid);
        if (idx === -1) {
          return res.status(404).json({ ok: false, error: 'Product not found' });
        }
        list[idx] = { ...list[idx], outOfStock: !!body.outOfStock };
        const catalogPayload = {
          products: list,
          settings: existingCatalog?.settings || {},
          updatedAt: Date.now()
        };
        await writeJsonStore(CATALOG_KEY, catalogPayload);
        return res.status(200).json({ ok: true, updatedAt: catalogPayload.updatedAt });
      }

      if (action === 'save_settings') {
        if (!body.settings || typeof body.settings !== 'object') {
          return res.status(400).json({ ok: false, error: 'settings object is required' });
        }
        const existingCatalog = await readJsonStore(CATALOG_KEY);
        const preservedProducts = existingCatalog === null
          ? (Array.isArray(body.seedProducts) ? body.seedProducts : [])
          : (Array.isArray(existingCatalog.products) ? existingCatalog.products : []);
        const catalogPayload = {
          products: preservedProducts,
          settings: body.settings,
          updatedAt: Date.now()
        };
        await writeJsonStore(CATALOG_KEY, catalogPayload);
        return res.status(200).json({ ok: true, settings: catalogPayload.settings, updatedAt: catalogPayload.updatedAt });
      }

      if (action === 'update_order_status') {
        const orderId = String(body.orderId || '').trim();
        const status = String(body.status || '').trim();
        if (!orderId || !status) {
          return res.status(400).json({ ok: false, error: 'orderId and status are required' });
        }
        const existing = await readJsonStore(ORDERS_KEY);
        const list = Array.isArray(existing?.orders) ? [...existing.orders] : [];
        const idx = list.findIndex((o) => o && o.orderId === orderId);
        if (idx === -1) {
          return res.status(404).json({ ok: false, error: 'Order not found' });
        }
        list[idx] = { ...list[idx], status };
        await writeJsonStore(ORDERS_KEY, { orders: list, updatedAt: Date.now() });
        return res.status(200).json({ ok: true, orders: list });
      }

      if (action === 'delete_order') {
        if (body.confirmDelete !== true) {
          return res.status(400).json({ ok: false, error: 'Explicit delete confirmation required' });
        }
        const orderId = String(body.orderId || '').trim();
        if (!orderId) {
          return res.status(400).json({ ok: false, error: 'orderId is required' });
        }
        const existing = await readJsonStore(ORDERS_KEY);
        const list = Array.isArray(existing?.orders) ? existing.orders : [];
        const nextOrders = list.filter((o) => o && o.orderId !== orderId);
        await writeJsonStore(ORDERS_KEY, { orders: nextOrders, updatedAt: Date.now() });
        return res.status(200).json({ ok: true, orders: nextOrders });
      }

      if (action === 'save_orders') {
        if (!Array.isArray(body.orders)) {
          return res.status(400).json({ ok: false, error: 'orders array is required' });
        }
        const existing = await readJsonStore(ORDERS_KEY);
        const mergedOrders = mergeOrdersNonDestructive(existing?.orders, body.orders);
        await writeJsonStore(ORDERS_KEY, { orders: mergedOrders, updatedAt: Date.now() });
        return res.status(200).json({ ok: true, orders: mergedOrders });
      }

      return res.status(400).json({ ok: false, error: 'Unknown action' });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('API /api/state error:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Internal server error' });
  }
}
