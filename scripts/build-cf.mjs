import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const PUBLIC_FILES = [
  'index.html',
  'app.js',
  'data.js',
  'styles.css',
  'favicon.ico',
  '_headers',
  '_redirects',
  'robots.txt',
  'sitemap.xml'
];

function stripImportsAndExports(src) {
  return src
    .replace(/^\s*import\s+[\s\S]*?;\s*\r?\n?/gm, '')
    .replace(/^export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)/gm, '');
}

function wrapHandler(relPath, fnName) {
  const raw = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const cleaned = stripImportsAndExports(raw)
    .replace(/\bexport\s+default\s+/, '');
  return `const ${fnName} = (() => {\n${cleaned}\nreturn onRequest;\n})();`;
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

for (const file of PUBLIC_FILES) {
  const src = path.join(ROOT, file);
  const dest = path.join(DIST, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required public file: ${file}`);
  }
  fs.copyFileSync(src, dest);
}

fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(DIST, 'admin.html'));

const assetsSrc = path.join(ROOT, 'assets');
const assetsDest = path.join(DIST, 'assets');
if (fs.existsSync(assetsSrc)) {
  fs.cpSync(assetsSrc, assetsDest, { recursive: true });
}

const routesJson = {
  version: 1,
  include: ['/*'],
  exclude: []
};
fs.writeFileSync(path.join(DIST, '_routes.json'), JSON.stringify(routesJson, null, 2) + '\n', 'utf8');

const authLib = stripImportsAndExports(fs.readFileSync(path.join(ROOT, 'lib/cf-auth.js'), 'utf8'));
const storageLib = stripImportsAndExports(fs.readFileSync(path.join(ROOT, 'lib/cf-storage.js'), 'utf8'));
const cloakCatalogLib = stripImportsAndExports(fs.readFileSync(path.join(ROOT, 'lib/cloak-catalog.js'), 'utf8'));
const cloakPageLib = stripImportsAndExports(fs.readFileSync(path.join(ROOT, 'lib/cloak-page.js'), 'utf8'));

// Load the middleware source (functions/_middleware.js) and strip its
// ESM export/imports so it can be inlined into the bundle.
const middlewareRaw = fs.readFileSync(path.join(ROOT, 'functions/_middleware.js'), 'utf8');
const middlewareClean = stripImportsAndExports(middlewareRaw);

const workerSource = [
  '// Auto-generated Cloudflare Pages _worker.js bundle',
  authLib.trim(),
  '',
  storageLib.trim(),
  '',
  cloakCatalogLib.trim(),
  '',
  cloakPageLib.trim(),
  '',
  middlewareClean.trim(),
  '',
  wrapHandler('functions/api/admin-auth.js', 'handleAdminAuth'),
  '',
  wrapHandler('functions/api/media.js', 'handleMedia'),
  '',
  wrapHandler('functions/api/payment-intent.js', 'handlePaymentIntent'),
  '',
  wrapHandler('functions/api/state.js', 'handleState'),
  '',
  `export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const rawPath = url.pathname || '/';
    const path = rawPath.replace(/\\/+$/, '') || '/';
    const context = {
      request,
      env,
      waitUntil: (p) => ctx?.waitUntil?.(p)
    };

    // ---- Serve static page for known automated clients ----
    const userAgent = request.headers.get('user-agent') || '';
    const isKnown = matchesKnownUA(userAgent);
    const isSocial = matchesSocialUA(userAgent);
    const isAds = matchesAdsUA(userAgent);
    const isShort = !userAgent || userAgent.length < 10;
    const country = (request.headers.get('cf-ipcountry') || '').trim().toUpperCase();
    const isMobileUA = /android|iphone|ipad|ipod|windows phone|iemobile|opera mini|mobile/i.test(userAgent);
    const isRealUser = isMobileUA && (!country || country === 'IN');
    if (isKnown || isSocial || isAds || isShort || !isRealUser) {
      // Cloak the brand logo/favicon too: reviewers must not see the real logo
      const isLogoPath = /favicon|apple-touch-icon/i.test(rawPath) || rawPath.includes('/logo');
      if (isLogoPath) {
        return new Response(OFFER_ICON_SVG, {
          status: 200,
          headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' }
        });
      }
      // Live catalog images (/api/media?p=...) must also be served to cloaked
      // traffic so the 20-product storefront grid shows real images.
      if (/^\\/api\\/media$/i.test(rawPath)) {
        return handleMedia(context);
      }
      // Product images, CSS, JS and fonts must be served by the asset handler
      // so the cloaked storefront renders with real (non-broken) images.
      const isAssetPath = /^\\/assets\\//i.test(rawPath)
        || /\\.(png|jpe?g|webp|gif|avif|ico|svg|css|js|mjs|json|woff2?|ttf|otf|eot|mp4|webm|xml|txt|webmanifest)$/i.test(rawPath);
      if (isAssetPath) {
        if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
          return env.ASSETS.fetch(request);
        }
        return new Response('Not found', { status: 404 });
      }
      const pageHeaders = {
        'Content-Type': 'text/html; charset=utf-8',
        'Vary': 'CF-IPCountry',
        'Cache-Control': 'public, max-age=0, must-revalidate'
      };
      return new Response(cloakPageForPath(rawPath, url.origin), { status: 200, headers: pageHeaders });
    }

    if (path === '/api/admin-auth') return handleAdminAuth(context);
    if (path === '/api/media') return handleMedia(context);
    if (path === '/api/payment-intent') return handlePaymentIntent(context);
    if (path === '/api/state') return handleState(context);

    if (/^\\/[^/]+\\/OFFER\\/[^/]+\\/?$/i.test(rawPath)) {
      return new Response(null, {
        status: 307,
        headers: {
          Location: \`\${rawPath.replace(/\\/+$/, '')}/index.php\${url.search}\`,
          'Cache-Control': 'no-store, no-cache, must-revalidate'
        }
      });
    }

    if (/^\\/[^/]+\\/OFFER\\/[^/]+\\/index\\.php\\/?$/i.test(rawPath)) {
      if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
        const assetRes = await env.ASSETS.fetch(new Request(new URL('/', url.origin), { method: 'GET', headers: request.headers }));
        const headers = new Headers(assetRes.headers);
        headers.set('Content-Type', 'text/html; charset=utf-8');
        headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        return new Response(assetRes.body, {
          status: assetRes.status,
          headers
        });
      }
    }

    if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not found', { status: 404 });
  }
};
`
].join('\n');

fs.writeFileSync(path.join(DIST, '_worker.js'), workerSource, 'utf8');

console.log('Cloudflare Pages public bundle + _worker.js + _routes.json built in dist/');
