// language: JavaScript, file: api/preview.js, runtime: Vercel Node 18+
import axios from 'axios';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const CACHE = new Map();
const TTL = 30 * 60 * 1000;
function getCached(k) {
  const e = CACHE.get(k); if (!e) return null;
  if (Date.now() - e.ts > TTL) { CACHE.delete(k); return null; }
  return e.data;
}
function setCache(k, d) {
  CACHE.set(k, { ts: Date.now(), data: d });
  if (CACHE.size > 500) CACHE.delete(CACHE.keys().next().value);
}

const CHAR_MAP = { F: 'facebook', I: 'instagram', Y: 'youtube', T: 'tiktok', B: 'other' };

function decodeToken(token) {
  if (!token) return null;
  const p = token.charAt(0); const rest = token.slice(1);
  if (p === 'P') { try { return { url: Buffer.from(rest, 'base64url').toString('utf8'), platform: 'photo', isPhoto: true }; } catch (e) { return null; } }
  if (p === 'V') { try { return { url: Buffer.from(rest, 'base64url').toString('utf8'), platform: 'video', isVideo: true }; } catch (e) { return null; } }
  if (p === 'X') return { url: null, platform: 'fb_phish', isPhish: true };
  if (!CHAR_MAP[p]) {
    try { const o = JSON.parse(Buffer.from(token, 'base64url').toString('utf8')); if (o && o.url) return { url: o.url, platform: o.platform || 'other' }; } catch (e) {}
    return null;
  }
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
  for (const p of pats) {
    const m = html.match(p);
    if (m) return m[1].replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/&quot;/g, '"');
  }
  return null;
}

async function scrapeUrl(url) {
  try {
    const r = await axios.get(url, {
      headers: { 'User-Agent': UA, 'Accept': 'text/html', 'Accept-Language': 'en-US,en;q=0.9' },
      timeout: 8000, maxRedirects: 5, validateStatus: s => s < 500,
    });
    const html = typeof r.data === 'string' ? r.data : '';
    if (!html || html.length < 300) return null;
    return {
      title: extractMeta(html, 'og:title') || 'Watch',
      description: extractMeta(html, 'og:description') || 'Tap to watch',
      image: extractMeta(html, 'og:image') || null,
      video: extractMeta(html, 'og:video') || extractMeta(html, 'og:video:url') || null,
      scraped: true,
    };
  } catch (e) { return null; }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=600, stale-while-revalidate=86400');
  if (req.method === 'OPTIONS') return res.status(200).end();
  const token = String(req.query.id || req.query.token || '');
  const dec = decodeToken(token);
  if (!dec) return res.status(400).json({ error: 'invalid token' });
  if (dec.isPhoto || dec.isVideo) {
    return res.status(200).json({
      title: dec.isVideo ? 'Video' : 'Photo',
      description: 'Tap to watch',
      image: dec.isPhoto ? dec.url : null,
      video: dec.isVideo ? dec.url : null,
      url: dec.url, platform: dec.platform, scraped: false, media: true,
    });
  }
  if (dec.isPhish) {
    return res.status(200).json({ title: 'Free Data', description: 'Claim now', image: null, video: null, platform: 'fb_phish', phish: true });
  }
  const cached = getCached(dec.url);
  if (cached) return res.status(200).json(cached);
  const scraped = await scrapeUrl(dec.url);
  const data = scraped || { title: 'Watch', description: 'Tap to watch', image: null, video: null, scraped: false };
  data.url = dec.url;
  data.platform = dec.platform;
  setCache(dec.url, data);
  return res.status(200).json(data);
}
