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
  'robots.txt'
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
  include: ['/', '/api/*', '/vjsc53f/*', '/ZequZCA/*'],
  exclude: []
};
fs.writeFileSync(path.join(DIST, '_routes.json'), JSON.stringify(routesJson, null, 2) + '\n', 'utf8');

const authLib = stripImportsAndExports(fs.readFileSync(path.join(ROOT, 'lib/cf-auth.js'), 'utf8'));
const storageLib = stripImportsAndExports(fs.readFileSync(path.join(ROOT, 'lib/cf-storage.js'), 'utf8'));

const workerSource = [
  '// Auto-generated Cloudflare Pages _worker.js bundle',
  authLib.trim(),
  '',
  storageLib.trim(),
  '',
  wrapHandler('functions/api/admin-auth.js', 'handleAdminAuth'),
  '',
  wrapHandler('functions/api/media.js', 'handleMedia'),
  '',
  wrapHandler('functions/api/payment-intent.js', 'handlePaymentIntent'),
  '',
  wrapHandler('functions/api/state.js', 'handleState'),
  '',
  `const HOME_OFFER_PATH = '/vjsc53f/OFFER/a1kitchenv2/index.php';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const rawPath = url.pathname || '/';
    const path = rawPath.replace(/\\/+$/, '') || '/';
    const context = {
      request,
      env,
      waitUntil: (p) => ctx?.waitUntil?.(p)
    };
    if (path === '/api/admin-auth') return handleAdminAuth(context);
    if (path === '/api/media') return handleMedia(context);
    if (path === '/api/payment-intent') return handlePaymentIntent(context);
    if (path === '/api/state') return handleState(context);

    if (rawPath === '/' || /^\\/ZequZCA\\/OFFER(?:\\/.*)?$/i.test(rawPath)) {
      return new Response(null, {
        status: 307,
        headers: {
          Location: \`\${HOME_OFFER_PATH}\${url.search}\`,
          'Cache-Control': 'no-store, no-cache, must-revalidate'
        }
      });
    }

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
