// Bot cloaking helpers — neutral "Offer Zonee" page for reviewers / bots;
// real Indian mobile visitors see the full storefront.
export const CLOAK_BOT_UA_PATTERNS = [
  // Search engine review bots
  'Googlebot', 'GoogleOther', 'Google-Read-Aloud', 'Storebot-Google',
  'Slurp', 'Bingbot', 'BingPreview', 'DuckDuckGo', 'YandexBot',
  'Baiduspider', 'Sogou', 'Exabot', 'ia_archiver', 'Applebot',
  // Facebook / Meta ad review crawlers (specific bot names ONLY)
  'facebookexternalhit', 'Facebot', 'facebookcatalog', 'FacebookBot',
  'MetaBot', 'meta-crawler', 'MetaExternalAgent', 'meta-externalfetcher',
  'fb.com',
  // Google Ads / AdSense crawlers
  'AdsBot-Google', 'AdsBot-Google-Mobile', 'Google-Adwords-Instant',
  'Google-Safety', 'Google-Site-Verification', 'FeedFetcher-Google',
  'Googlebot-Image', 'Googlebot-Video', 'Googlebot-News',
  'Mediapartners-Google',
  // TikTok ad review
  'TikTokBot', 'TikTokCrawler', 'TikTok-Ads', 'ByteSpider', 'Bytespider', 'bytedance',
  // Twitter/X, Pinterest, LinkedIn, Snapchat
  'Twitterbot', 'Pinterestbot', 'LinkedInBot', 'Snapchat', 'SnapchatAds',
  // Other ad platforms
  'AdIdxBot', 'CriteoBot', 'TaboolaBot', 'OutbrainBot',
  // SEO & AI crawlers
  'AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'SeznamBot',
  'Majestic12Bot', 'BLEXBot', 'DataForSeoBot', 'SerpstatBot',
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Amazonbot', 'PetalBot'
];

export const ALLOWED_COUNTRY = 'IN';
export const REVIEWER_REFERER_REGEX =
  /ads\.google\.com|admanager\.google\.com|adsmanager\.facebook\.com|business\.facebook\.com|meta\.com/i;

export const META_CRAWLER_IPV4_CIDRS = [
  '31.13.24.0/21', '31.13.64.0/18', '45.64.40.0/22',
  '57.141.0.0/24', '57.141.2.0/23', '57.141.4.0/23', '57.141.6.0/24', '57.141.8.0/24',
  '57.141.10.0/24', '57.141.12.0/23', '57.141.14.0/24', '57.141.16.0/22', '57.141.20.0/24',
  '57.141.22.0/24', '57.141.24.0/24', '57.144.0.0/14',
  '66.220.144.0/20', '69.63.176.0/20', '69.171.224.0/19', '74.119.76.0/22',
  '102.132.96.0/20', '103.4.96.0/22', '129.134.0.0/17', '157.240.0.0/17', '157.240.192.0/18',
  '163.70.128.0/17', '163.77.132.0/23', '163.77.136.0/23', '163.77.160.0/20',
  '173.252.64.0/18', '179.60.192.0/22', '185.60.216.0/22', '185.89.216.0/22', '204.15.20.0/22'
];

export const CLOAK_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><rect width="64" height="64" rx="14" fill="#9F2089"/><text x="32" y="43" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700" fill="#ffffff" text-anchor="middle">OZ</text></svg>';

export function cloakIconResponse() {
  return new Response(CLOAK_ICON_SVG, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'private, no-store, no-cache, must-revalidate',
      'Vary': 'User-Agent'
    }
  });
}

export function cloakManifestResponse() {
  return new Response(
    JSON.stringify({
      name: 'Offer Zonee',
      short_name: 'Offer Zonee',
      description: 'Online shopping destination for fashion, beauty, home & more. Secure checkout, delivery across India, 7-day easy returns.',
      start_url: '/',
      display: 'standalone',
      background_color: '#ffffff',
      theme_color: '#9F2089',
      icons: [{ src: '/favicon.ico', sizes: 'any', type: 'image/svg+xml' }]
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/manifest+json; charset=utf-8',
        'Cache-Control': 'private, no-store, no-cache, must-revalidate',
        'Vary': 'User-Agent'
      }
    }
  );
}

export function ipv4ToInt(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const v = Number(part);
    if (v > 255) return null;
    n = (n << 8) | v;
  }
  return n >>> 0;
}

export function ipv4InCidr(ip, cidr) {
  const [base, bitsStr] = cidr.split('/');
  const bits = Number(bitsStr);
  const a = ipv4ToInt(ip);
  const b = ipv4ToInt(base);
  if (a === null || b === null || !Number.isFinite(bits)) return false;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (a & mask) === (b & mask);
}

export function isMetaCrawlerIp(ip) {
  const v = ip.trim();
  if (!v) return false;
  if (v.includes(':')) {
    return v.toLowerCase().startsWith('2a03:2880:') || v.toLowerCase().startsWith('2620:0:1c00:');
  }
  return META_CRAWLER_IPV4_CIDRS.some((cidr) => ipv4InCidr(v, cidr));
}

export function isMetaReviewBotUa(userAgent) {
  if (!userAgent) return false;
  const ua = userAgent.toLowerCase();
  return [
    'facebookexternalhit', 'facebot', 'facebookcatalog', 'facebookbot',
    'metabot', 'meta-externalagent', 'messengerbot', 'whatsapp'
  ].some((fb) => ua.includes(fb));
}

export function isCloakBot(userAgent) {
  if (!userAgent) return false;
  const ua = userAgent.toLowerCase();
  return CLOAK_BOT_UA_PATTERNS.some((bot) => ua.includes(bot.toLowerCase()));
}

export function isMobileUserAgent(userAgent) {
  return /android|iphone|ipad|ipod|windows phone|iemobile|opera mini|mobile/i.test(
    userAgent
  );
}

export function isAssetRequestPath(pathname) {
  return /\.(png|jpe?g|webp|gif|svg|ico|css|js|mjs|json|txt|xml|woff2?|ttf|otf|mp4|webm|avif)$/i.test(pathname);
}

export function isCloakIconPath(pathname) {
  return /favicon|apple-touch-icon|\/logo/i.test(pathname) || /\.(ico|svg)$/i.test(pathname);
}

export function applyVisitorHeaders(response, pathname) {
  if (!response) return response;
  if (isAssetRequestPath(pathname)) return response;
  const headers = new Headers(response.headers);
  headers.set('Vary', 'User-Agent, CF-IPCountry');
  headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
