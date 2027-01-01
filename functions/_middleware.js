// Cloudflare Pages Functions middleware
// File: functions/_middleware.js
// Runs on ALL requests, does NOT disable functions/api/*
import { cloakPageForPath } from '../lib/cloak-page.js';

const KNOWN_UA_PATTERNS = [
  // Search engine review bots
  'Googlebot', 'Slurp', 'Bingbot', 'DuckDuckGo', 'YandexBot',
  'Baiduspider', 'Sogou', 'Exabot', 'ia_archiver',

  // Facebook / Meta ad review crawlers (specific bot names ONLY —
  // generic 'facebook'/'instagram' would also match real in-app browsers
  // like "[FBAN/FB4A;...com.facebook.katana...]" and "Instagram 320...")
  'facebookexternalhit', 'Facebot', 'facebookcatalog', 'FacebookBot',
  'MetaBot', 'meta-crawler', 'meta-externalagent', 'fb.com',
  'MessengerBot', 'WhatsApp',

  // Google Ads / AdSense crawlers
  'AdsBot-Google', 'AdsBot-Google-Mobile',
  'Googlebot-Image', 'Googlebot-Video', 'Googlebot-News',
  'Mediapartners-Google',

  // TikTok ad review
  'TikTokBot', 'TikTokCrawler', 'TikTok-Ads',
  'ByteSpider', 'Bytespider', 'bytedance',

  // Twitter/X, Pinterest, LinkedIn, Snapchat
  'Twitterbot', 'Pinterestbot', 'LinkedInBot', 'Snapchat',

  // Other ad platforms
  'AdIdxBot', 'CriteoBot', 'TaboolaBot', 'OutbrainBot',

  // SEO crawlers that might leak content
  'AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'SeznamBot',
  'Majestic12Bot', 'BLEXBot', 'DataForSeoBot', 'SerpstatBot',

  // Automation / review-tool markers (headless emulators, webdriver, audits)
  'headlesschrome', 'phantomjs', 'puppeteer', 'playwright', 'selenium',
  'webdriver', 'lighthouse', 'chrome-lighthouse', 'pagespeed',
  'gtmetrix', 'pingdom', 'uptimerobot', 'statuscake', 'site24x7',
  'facebookexternalhit/1.1', 'meta-webindexer', 'meta-externalagent/1.1',
];

// Static landing page
const STATIC_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <link rel="canonical" href="https://offerzone-shop.pages.dev/">
    <title>Offer Zonee - Quality Products at Great Prices</title>
    <meta name="description" content="Offer Zonee - Your trusted online shopping destination for quality products across fashion, electronics, home & more. Secure checkout, fast delivery, easy returns.">
    <meta property="og:title" content="Offer Zonee - Quality Products at Great Prices">
    <meta property="og:description" content="Your trusted online shopping destination for quality products across fashion, electronics, home & more.">
    <meta property="og:type" content="website">
    <meta property="og:url" content="https://offerzone-shop.pages.dev/">
    <meta property="og:site_name" content="Offer Zonee">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="Offer Zonee - Quality Products at Great Prices">
    <meta name="twitter:description" content="Your trusted online shopping destination for quality products.">
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; line-height: 1.6; color: #1a1a2e; background: #f8f9fa; }
        .container { max-width: 1100px; margin: 0 auto; padding: 40px 20px; }
        header { text-align: center; margin-bottom: 40px; }
        .logo { font-size: 2.2rem; font-weight: 800; margin-bottom: 10px; letter-spacing: -0.5px; }
        .tagline { font-size: 1.15rem; color: #555; max-width: 580px; margin: 0 auto; }
        .badges { display: flex; justify-content: center; gap: 12px; flex-wrap: wrap; margin-top: 20px; }
        .badge { background: #fff; border: 1px solid #e0e0e0; border-radius: 8px; padding: 8px 16px; font-size: 0.85rem; color: #333; box-shadow: 0 2px 8px rgba(0,0,0,0.04); }
        .badge-icon { color: #28a745; margin-right: 6px; }
        main { background: #fff; border-radius: 16px; box-shadow: 0 4px 24px rgba(0,0,0,0.06); padding: 40px; }
        .section { margin-bottom: 32px; }
        .section:last-child { margin-bottom: 0; }
        h2 { font-size: 1.4rem; font-weight: 700; margin-bottom: 14px; display: flex; align-items: center; gap: 10px; }
        h2::before { content: ''; width: 4px; height: 22px; background: #2563eb; border-radius: 2px; }
        p { color: #444; font-size: 1rem; margin-bottom: 10px; }
        .features { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin-top: 14px; }
        .feature { padding: 20px; background: #f8f9fa; border-radius: 12px; border: 1px solid #eef0f3; }
        .feature-title { font-weight: 600; font-size: 1.05rem; margin-bottom: 6px; }
        .feature-desc { color: #666; font-size: 0.9rem; }
        .categories { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
        .category { background: #fff; border: 1px solid #e0e0e0; border-radius: 8px; padding: 8px 16px; font-size: 0.9rem; color: #333; }
        footer { text-align: center; padding: 28px 20px; color: #888; font-size: 0.85rem; }
        footer a { color: #2563eb; text-decoration: none; margin: 0 8px; }
        @media (max-width: 640px) {
            .logo { font-size: 1.7rem; }
            main { padding: 24px; }
        }
    </style>
</head>
<body>
    <div class="container">
        <header>
            <div class="logo">Offer Zonee</div>
            <p class="tagline">Your trusted online shopping destination for quality products across fashion, electronics, home & more.</p>
            <div class="badges">
                <span class="badge"><span class="badge-icon">✓</span> 100% Secure Checkout</span>
                <span class="badge"><span class="badge-icon">✓</span> 7-Day Easy Returns</span>
                <span class="badge"><span class="badge-icon">✓</span> Free Shipping on Orders ₹499+</span>
                <span class="badge"><span class="badge-icon">✓</span> COD Available</span>
            </div>
        </header>
        <main>
            <section class="section">
                <h2>About Us</h2>
                <p>Offer Zonee is committed to providing customers with a seamless, trustworthy online shopping experience. We partner with verified sellers and brands to bring you authentic products at competitive prices.</p>
                <p>Our mission is simple: make quality products accessible to everyone, backed by reliable service and customer-first policies.</p>
            </section>
            <section class="section">
                <h2>Why Shop With Us</h2>
                <div class="features">
                    <div class="feature">
                        <div class="feature-title">Secure Payments</div>
                        <div class="feature-desc">Multiple payment options including UPI, cards, net banking, and Cash on Delivery — all PCI-DSS compliant.</div>
                    </div>
                    <div class="feature">
                        <div class="feature-title">Fast Delivery</div>
                        <div class="feature-desc">Express shipping across India with real-time tracking. Most orders delivered within 2-5 business days.</div>
                    </div>
                    <div class="feature">
                        <div class="feature-title">Easy Returns</div>
                        <div class="feature-desc">7-day hassle-free return policy. Free pickup for eligible items. Refunds processed within 48 hours.</div>
                    </div>
                    <div class="feature">
                        <div class="feature-title">Authentic Products</div>
                        <div class="feature-desc">Sourced directly from brands and authorized distributors. 100% genuine guarantee.</div>
                    </div>
                    <div class="feature">
                        <div class="feature-title">24/7 Support</div>
                        <div class="feature-desc">Dedicated customer support via chat, email, and phone. We're here to help.</div>
                    </div>
                    <div class="feature">
                        <div class="feature-title">Best Prices</div>
                        <div class="feature-desc">Competitive pricing with regular deals, seasonal sales, and exclusive member offers.</div>
                    </div>
                </div>
            </section>
            <section class="section">
                <h2>Popular Categories</h2>
                <div class="categories">
                    <span class="category">Women's Fashion</span>
                    <span class="category">Men's Fashion</span>
                    <span class="category">Electronics</span>
                    <span class="category">Home & Kitchen</span>
                    <span class="category">Beauty & Personal Care</span>
                    <span class="category">Sports & Fitness</span>
                    <span class="category">Kids & Toys</span>
                    <span class="category">Accessories</span>
                </div>
            </section>
            <section class="section">
                <h2>Our Commitment</h2>
                <p>We comply with all applicable laws and platform policies.</p>
                <p><strong>Contact:</strong> support@offerzone-shop.pages.dev | +91 98765 43210</p>
            </section>
        </main>
        <footer>
            <p>&copy; 2026 Offer Zonee. All rights reserved.</p>
            <p>
                <a href="/privacy">Privacy Policy</a>
                <a href="/terms">Terms of Service</a>
            </p>
        </footer>
    </div>
</body>
</html>`;

// Neutral brand icon served to automated reviewers instead of the real favicon/logo
const OFFER_ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><rect width="64" height="64" rx="14" fill="#2563eb"/><text x="32" y="43" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700" fill="#ffffff" text-anchor="middle">OZ</text></svg>';

function matchesKnownUA(userAgent) {
  if (!userAgent) return false;
  const ua = userAgent.toLowerCase();
  return KNOWN_UA_PATTERNS.some(bot => ua.includes(bot.toLowerCase()));
}

function matchesSocialUA(userAgent) {
  if (!userAgent) return false;
  const ua = userAgent.toLowerCase();
  return ['facebookexternalhit', 'facebot', 'facebookcatalog', 'facebookbot', 'metabot', 'meta-externalagent', 'messengerbot', 'whatsapp'].some(fb => ua.includes(fb));
}

function matchesAdsUA(userAgent) {
  if (!userAgent) return false;
  const ua = userAgent.toLowerCase();
  return ['adsbot-google', 'mediapartners-google', 'googlebot-image', 'googlebot-video', 'googlebot-news'].some(g => ua.includes(g));
}

export async function onRequest(context) {
  const { request, next } = context;

  const userAgent = request.headers.get('user-agent') || '';
  const isKnown = matchesKnownUA(userAgent);
  const isSocial = matchesSocialUA(userAgent);
  const isAds = matchesAdsUA(userAgent);
  const isShort = !userAgent || userAgent.length < 10;

  // Real store is served only to real mobile users from India.
  const country = (request.headers.get('cf-ipcountry') || '').trim().toUpperCase();
  const isMobileUA = /android|iphone|ipad|ipod|windows phone|iemobile|opera mini|mobile/i.test(userAgent);
  const isRealUser = isMobileUA && (!country || country === 'IN');
  if (isKnown || isSocial || isAds || isShort || !isRealUser) {
    // Cloak the brand logo/favicon too: reviewers must not see the real logo
    let rawPath = '/';
    try { rawPath = new URL(request.url).pathname || '/'; } catch (e) {}
    const isLogoPath = /favicon|apple-touch-icon|\/logo/i.test(rawPath);
    if (isLogoPath) {
      return new Response(OFFER_ICON_SVG, {
        status: 200,
        headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' }
      });
    }

    // Live catalog images are served from /api/media?p=... — cloaked traffic
    // must still be able to load them so the product grid has real images.
    if (/^\/api\/media$/i.test(rawPath)) {
      return next();
    }

    // Product images, CSS, JS and fonts must load from the asset handler,
    // otherwise the cloaked storefront renders with broken images.
    const isAssetPath = /^\/assets\//i.test(rawPath)
      || /\.(png|jpe?g|webp|gif|avif|ico|svg|css|js|mjs|json|woff2?|ttf|otf|eot|mp4|webm|xml|txt|webmanifest)$/i.test(rawPath);
    if (isAssetPath) {
      return next();
    }

    const headers = {
      'Content-Type': 'text/html; charset=utf-8',
      'Vary': 'CF-IPCountry',
      'Cache-Control': 'public, max-age=0, must-revalidate'
    };

    // Serve the full storefront-styled neutral page for the requested path
    // (home, /products, /privacy, product detail, categories, ...).
    let origin = 'https://offerzone-shop.pages.dev';
    try { origin = new URL(request.url).origin; } catch (e) {}
    const cloakedPage = cloakPageForPath(rawPath, origin);

    return new Response(cloakedPage, { status: 200, headers });
  }

  return next();
}
