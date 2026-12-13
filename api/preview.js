// language: JavaScript, file: api/preview.js, runtime: Vercel Node 18+
import axios from 'axios';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const CACHE = new Map();
const TTL = 30 * 60 * 1000;
function getCached(k) { const e = CACHE.get(k); if (!e) return null; if (Date.now() - e.ts > TTL) { CACHE.delete(k); return null; } return e.data; }
function setCache(k, d) { CACHE.set(k, { ts: Date.now(), data: d }); if (CACHE.size > 500) CACHE.delete(CACHE.keys().next().value); }
const CHAR_MAP = { F: 'facebook', I: 'instagram', Y: 'youtube', T: 'tiktok', B: 'other' };
function decodeToken(token) {
  if (!token) return null;
  const p = token.charAt(0); const rest = token.slice(1);
  if (!CHAR_MAP[p]) { try { const o = JSON.parse(Buffer.from(token, 'base64url').toString('utf8')); if (o && o.url) return { url: o.url, platform: o.platform || 'other' }; } catch (e) {} return null; }
  if (p === 'F') return { url: `https://www.facebook.com/reel/${rest}`, platform: 'facebook' };
  if (p === 'I') return { url: `https://www.instagram.com/reel/${rest}/`, platform: 'instagram' };
  if (p === 'Y') return { url: `https://www.youtube.com/watch?v=${rest}`, platform: 'youtube' };
  if (p === 'T') return { url: `https://www.tiktok.com/@x/video/${rest}`, platform: 'tiktok' };
  if (p === 'B') { try { return { url: Buffer.from(rest, 'base64url').toString('utf8'), platform: 'other' }; } catch (e) { return null; } }
  return null;
}
function extractMeta(html, prop) {
  const pats = [
    new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${prop}["']`, 'i'),
    new RegExp(`<meta[^>]+name=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+name=["']${prop}["']`, 'i'),
  ];
  for (const p of pats) { const m = html.match(p); if (m) return m[1].replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/&quot;/g, '"'); }
  return null;
}
async function scrapeUrl(url) {
  try {
    const r = await axios.get(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html', 'Accept-Language': 'en-US,en;q=0.9' }, timeout: 8000, maxRedirects: 5, validateStatus: s => s < 500 });
    const html = typeof r.data === 'string' ? r.data : '';
    if (!html || html.length < 300) return null;
    return { title: extractMeta(html, 'og:title') || 'Watch', description: extractMeta(html, 'og:description') || 'Tap to watch', image: extractMeta(html, 'og:image') || null, video: extractMeta(html, 'og:video') || extractMeta(html, 'og:video:url') || null, scraped: true };
  } catch (e) { return null; }
}
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=1800');
  try {
    const token = (req.query && req.query.r) || (req.url.match(/\/r\/([^\/?]+)/) || [])[1];
    const decoded = decodeToken(token);
    if (!decoded) return res.status(400).json({ ok: false, error: 'bad token' });
    const cacheKey = `prev:${token}`;
    const cached = getCached(cacheKey);
    if (cached) return res.status(200).json({ ok: true, ...cached });
    const meta = await scrapeUrl(decoded.url);
    const result = meta || { title: 'Watch', description: 'Tap to watch', image: null, video: null, scraped: false };
    result.url = decoded.url;
    result.platform = decoded.platform;
    setCache(cacheKey, result);
    return res.status(200).json({ ok: true, ...result });
  } catch (e) { return res.status(500).json({ ok: false, error: e.message }); }
}
