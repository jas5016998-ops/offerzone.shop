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
        const catalogPayload = {
          products: body.products,
          settings: body.settings,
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
