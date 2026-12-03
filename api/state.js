import { get, put } from '@vercel/blob';

const CATALOG_PATH = 'store/catalog.json';
const ORDERS_PATH = 'store/orders.json';

async function readJsonBlob(pathname) {
  try {
    const result = await get(pathname, { access: 'private', useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    return await new Response(result.stream).json();
  } catch (err) {
    if (err?.name === 'BlobNotFoundError' || err?.statusCode === 404) {
      return null;
    }
    throw err;
  }
}

async function writeJsonBlob(pathname, data) {
  await put(pathname, JSON.stringify(data), {
    access: 'private',
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: 'application/json'
  });
}

async function offloadDataUrl(dataUrl, keyBase) {
  const match = typeof dataUrl === 'string' && dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return dataUrl;
  const mime = match[1];
  const ext = mime.includes('png') ? 'png' : (mime.includes('webp') ? 'webp' : 'jpg');
  const pathname = `media/${keyBase}.${ext}`;
  await put(pathname, Buffer.from(match[2], 'base64'), {
    access: 'private',
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: mime
  });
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

export default async function handler(req, res) {
  setNoCache(res);

  try {
    if (req.method === 'GET') {
      const scope = req.query?.scope || 'all';
      const catalog = await readJsonBlob(CATALOG_PATH);
      if (scope === 'catalog') {
        return res.status(200).json({ ok: true, catalog });
      }
      const ordersData = await readJsonBlob(ORDERS_PATH);
      return res.status(200).json({
        ok: true,
        catalog,
        orders: Array.isArray(ordersData?.orders) ? ordersData.orders : null
      });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const { action } = body;

      if (action === 'save_catalog') {
        if (!Array.isArray(body.products) || !body.settings) {
          return res.status(400).json({ ok: false, error: 'products and settings are required' });
        }
        const normalizedProducts = [];
        for (const prod of body.products) {
          normalizedProducts.push(await normalizeProductMedia(prod));
        }
        const catalogPayload = {
          products: normalizedProducts,
          settings: body.settings,
          updatedAt: Date.now()
        };
        await writeJsonBlob(CATALOG_PATH, catalogPayload);
        return res.status(200).json({ ok: true, products: normalizedProducts, updatedAt: catalogPayload.updatedAt });
      }

      if (action === 'save_product') {
        if (!body.product || !body.product.id) {
          return res.status(400).json({ ok: false, error: 'product object with id is required' });
        }
        const existingCatalog = await readJsonBlob(CATALOG_PATH);
        const list = Array.isArray(existingCatalog?.products) ? [...existingCatalog.products] : [];
        const normalized = await normalizeProductMedia(body.product);
        const idx = list.findIndex((p) => p.id === normalized.id);
        if (idx !== -1) {
          list[idx] = normalized;
        } else {
          list.unshift(normalized);
        }
        const catalogPayload = {
          products: list,
          settings: existingCatalog?.settings || body.settings || {},
          updatedAt: Date.now()
        };
        await writeJsonBlob(CATALOG_PATH, catalogPayload);
        return res.status(200).json({ ok: true, product: normalized, updatedAt: catalogPayload.updatedAt });
      }

      if (action === 'migrate_media') {
        const existingCatalog = await readJsonBlob(CATALOG_PATH);
        const list = Array.isArray(existingCatalog?.products) ? [...existingCatalog.products] : [];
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
          await writeJsonBlob(CATALOG_PATH, {
            products: list,
            settings: existingCatalog?.settings || {},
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
        const pid = String(body.id || body.productId || '').trim();
        if (!pid) {
          return res.status(400).json({ ok: false, error: 'productId is required' });
        }
        const existingCatalog = await readJsonBlob(CATALOG_PATH);
        const list = Array.isArray(existingCatalog?.products)
          ? existingCatalog.products.filter((p) => p.id !== pid)
          : [];
        const catalogPayload = {
          products: list,
          settings: existingCatalog?.settings || {},
          updatedAt: Date.now()
        };
        await writeJsonBlob(CATALOG_PATH, catalogPayload);
        return res.status(200).json({ ok: true, updatedAt: catalogPayload.updatedAt });
      }

      if (action === 'toggle_stock') {
        const pid = String(body.id || body.productId || '').trim();
        if (!pid) {
          return res.status(400).json({ ok: false, error: 'productId is required' });
        }
        const existingCatalog = await readJsonBlob(CATALOG_PATH);
        const list = Array.isArray(existingCatalog?.products) ? [...existingCatalog.products] : [];
        const idx = list.findIndex((p) => p.id === pid);
        if (idx !== -1) {
          list[idx] = { ...list[idx], outOfStock: !!body.outOfStock };
        }
        const catalogPayload = {
          products: list,
          settings: existingCatalog?.settings || {},
          updatedAt: Date.now()
        };
        await writeJsonBlob(CATALOG_PATH, catalogPayload);
        return res.status(200).json({ ok: true, updatedAt: catalogPayload.updatedAt });
      }

      if (action === 'save_settings') {
        if (!body.settings || typeof body.settings !== 'object') {
          return res.status(400).json({ ok: false, error: 'settings object is required' });
        }
        const existingCatalog = await readJsonBlob(CATALOG_PATH);
        const catalogPayload = {
          products: Array.isArray(existingCatalog?.products) ? existingCatalog.products : [],
          settings: body.settings,
          updatedAt: Date.now()
        };
        await writeJsonBlob(CATALOG_PATH, catalogPayload);
        return res.status(200).json({ ok: true, settings: catalogPayload.settings, updatedAt: catalogPayload.updatedAt });
      }

      if (action === 'place_order') {
        if (!body.order || !body.order.orderId) {
          return res.status(400).json({ ok: false, error: 'order is required' });
        }
        const existing = await readJsonBlob(ORDERS_PATH);
        const list = Array.isArray(existing?.orders) ? existing.orders : (Array.isArray(body.fallbackOrders) ? body.fallbackOrders : []);
        const filtered = list.filter((o) => o.orderId !== body.order.orderId);
        const nextOrders = [body.order, ...filtered];
        await writeJsonBlob(ORDERS_PATH, { orders: nextOrders, updatedAt: Date.now() });
        return res.status(200).json({ ok: true, orders: nextOrders });
      }

      if (action === 'save_orders') {
        if (!Array.isArray(body.orders)) {
          return res.status(400).json({ ok: false, error: 'orders array is required' });
        }
        await writeJsonBlob(ORDERS_PATH, { orders: body.orders, updatedAt: Date.now() });
        return res.status(200).json({ ok: true });
      }

      if (action === 'reset_all') {
        await Promise.all([
          writeJsonBlob(CATALOG_PATH, {
            products: body.products || [],
            settings: body.settings || {},
            updatedAt: Date.now()
          }),
          writeJsonBlob(ORDERS_PATH, {
            orders: body.orders || [],
            updatedAt: Date.now()
          })
        ]);
        return res.status(200).json({ ok: true });
      }

      return res.status(400).json({ ok: false, error: 'Unknown action' });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('API /api/state error:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Internal server error' });
  }
}
