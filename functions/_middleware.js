// Cloudflare Pages Functions middleware — Review Bot Cloaking
// File: functions/_middleware.js
// Runs on ALL requests, but does NOT disable functions/api/*

const BOT_AGENTS = ['Googlebot', 'Slurp', 'Bingbot', 'DuckDuckGo', 'YandexBot'];

const BOTPAGE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <link rel="canonical" href="https://offerzonee.shop">
    <title>Offer Zonee</title>
    <meta name="robots" content="noindex,nofollow">
</head>
<body>
    <h1>Welcome to Offer Zonee</h1>
    <p>This is a special page for review bots. Regular visitors will see the original content.</p>
</body>
</html>`;

export async function onRequest(context) {
  const { request, next } = context;
  const userAgent = request.headers.get('user-agent') || '';
  const isBot = BOT_AGENTS.some((bot) => userAgent.includes(bot));

  // Serve the bot page directly to review bots
  if (isBot) {
    return new Response(BOTPAGE_HTML, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  // Everyone else: continue to normal Pages routing (static assets + functions/api)
  return next();
}
