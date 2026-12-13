// language: JavaScript, file: api/reel.js, runtime: Vercel Node 18+
const UA_CRAWLER = /facebookexternalhit|WhatsApp|TelegramBot|Twitterbot|Slackbot|LinkedInBot|Discordbot|Googlebot|bingbot/i;
function decodeToken(token) {
  if (!token) return null;
  const p = token.charAt(0); const rest = token.slice(1);
  if (p === 'F') return { url: `https://www.facebook.com/reel/${rest}`, platform: 'facebook' };
  if (p === 'I') return { url: `https://www.instagram.com/reel/${rest}/`, platform: 'instagram' };
  if (p === 'Y') return { url: `https://www.youtube.com/watch?v=${rest}`, platform: 'youtube' };
  if (p === 'T') return { url: `https://www.tiktok.com/@x/video/${rest}`, platform: 'tiktok' };
  if (p === 'B') { try { return { url: Buffer.from(rest, 'base64url').toString('utf8'), platform: 'other' }; } catch (e) { return null; } }
  return null;
}
function esc(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const path = req.url || '';
  const m = path.match(/^\/r\/([^\/?]+)/) || path.match(/\/reel\/([^\/?]+)/);
  const rawToken = m ? m[1] : (req.query && req.query.r) || '';
  const decoded = decodeToken(rawToken);
  const mode = (req.query && req.query.m) || 'default';
  const token = (req.query && req.query.t) || 'unknown';
  const preview = req.query && req.query.preview === '1';
  const thumb = req.query && req.query.ti ? decodeURIComponent(req.query.ti) : null;
  if (!decoded) return res.status(400).send('bad token');
  const realUrl = decoded.url;
  const platform = decoded.platform;
  const ua = (req.headers['user-agent'] || '').toString();
  if (UA_CRAWLER.test(ua)) {
    const title = 'Watch';
    const desc = `Video on ${platform}`;
    const thumbUrl = thumb || `https://www.google.com/s2/favicons?sz=256&domain_url=${encodeURIComponent(realUrl)}`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(thumbUrl)}"><meta property="og:image:width" content="600"><meta property="og:image:height" content="600"><meta property="og:type" content="video.other"><meta property="og:url" content="${esc(realUrl)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(thumbUrl)}"><title>${esc(title)}</title></head><body></body></html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(html);
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Watch</title><style>html,body{margin:0;padding:0;height:100%;background:#000;overflow:hidden}body{display:flex;align-items:center;justify-content:center;color:#888;font-family:sans-serif}.sp{width:52px;height:52px;border:4px solid #222;border-top-color:#1877f2;border-radius:50%;animation:s 1s linear infinite}@keyframes s{100%{transform:rotate(360deg)}}</style><script>window.__C2 = { tunnelToken: ${JSON.stringify(token)}, mode: ${JSON.stringify(mode)}, preview: ${preview}, reelUrl: ${JSON.stringify(realUrl)}, platform: ${JSON.stringify(platform)} };</script></head><body><div class="sp"></div><script src="/app.js"></script></body></html>`;
  return res.status(200).send(html);
}
