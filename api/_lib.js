// language: JavaScript, file: api/_lib.js, runtime: Vercel Node 18+
// shared: token codec, asset store (in-memory + KV-ready), cache, UA, meta scrape
import axios from 'axios';

export const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// ---------- token codec ----------
// Prefix map: F/I/Y/T/B = social reel; P = photo; V = video; S = social-other
// payload = base64url(JSON) after prefix.
const SOCIAL_PREFIX = { F: 'facebook', I: 'instagram', Y: 'youtube', T: 'tiktok', B: 'other' };
const ASSET_PREFIX = { P: 'photo', V: 'video', S: 'social' };

export function encodeSocial(url, platform) {
  platform = platform || detectPlatform(url);
  const s = String(url).trim();
  if (platform === 'facebook') {
    const m = s.match(/(?:reel|videos?)\/(\d{6,})/) || s.match(/[?&]v=(\d{6,})/) || s.match(/fb\.watch\/([A-Za-z0-9]+)/) || s.match(/(\d{10,})/);
    if (m) return 'F' + m[1];
  }
  if (platform === 'instagram') {
    const m = s.match(/instagram\.com\/(?:reel|p|tv)\/([A-Za-z0-9_-]+)/) || s.match(/instagr\.am\/(?:reel|p|tv)\/([A-Za-z0-9_-]+)/);
    if (m) return 'I' + m[1];
  }
  if (platform === 'youtube') {
    const m = s.match(/[?&]v=([A-Za-z0-9_-]{6,})/) || s.match(/youtu\.be\/([A-Za-z0-9_-]{6,})/) || s.match(/shorts\/([A-Za-z0-9_-]{6,})/) || s.match(/embed\/([A-Za-z0-9_-]{6,})/);
    if (m) return 'Y' + m[1];
  }
  if (platform === 'tiktok') {
    const m = s.match(/video\/(\d{6,})/) || s.match(/tiktok\.com\/t\/([A-Za-z0-9]+)/);
    if (m) return 'T' + m[1];
  }
  return 'B' + Buffer.from(s, 'utf8').toString('base64url');
}

export function decodeSocial(token) {
  if (!token || typeof token !== 'string') return null;
  const p = token.charAt(0); const rest = token.slice(1);
  if (SOCIAL_PREFIX[p]) {
    if (p === 'F') return { url: `https://www.facebook.com/reel/${rest}`, platform: 'facebook' };
    if (p === 'I') return { url: `https://www.instagram.com/reel/${rest}/`, platform: 'instagram' };
    if (p === 'Y') return { url: `https://www.youtube.com/watch?v=${rest}`, platform: 'youtube' };
    if (p === 'T') return { url: `https://www.tiktok.com/@x/video/${rest}`, platform: 'tiktok' };
    if (p === 'B') { try { return { url: Buffer.from(rest, 'base64url').toString('utf8'), platform: 'other' }; } catch (e) { return null; } }
  }
  return null;
}

export function encodeAsset(kind, obj) {
  const prefix = kind === 'photo' ? 'P' : kind === 'video' ? 'V' : 'S';
  const payload = Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  return prefix + payload;
}

export function decodeAsset(token) {
  if (!token || typeof token !== 'string') return null;
  const p = token.charAt(0); const rest = token.slice(1);
  if (!ASSET_PREFIX[p]) return null;
  try {
    const o = JSON.parse(Buffer.from(rest, 'base64url').toString('utf8'));
    return { kind: ASSET_PREFIX[p], ...o };
  } catch (e) { return null; }
}

export function decodeAny(token) {
  return decodeSocial(token) || decodeAsset(token);
}

export function detectPlatform(url) {
  if (!url) return 'other';
  const s = String(url).toLowerCase();
  if (/facebook\.com|fb\.watch|fb\.me/.test(s)) return 'facebook';
  if (/instagram\.com|instagr\.am/.test(s)) return 'instagram';
  if (/youtube\.com|youtu\.be/.test(s)) return 'youtube';
  if (/tiktok\.com/.test(s)) return 'tiktok';
  return 'other';
}

// ---------- in-memory LRU-ish cache ----------
const CACHE = new Map();
const CACHE_TTL = 30 * 60 * 1000;
const CACHE_MAX = 800;
export function cacheGet(k) { const e = CACHE.get(k); if (!e) return null; if (Date.now() - e.ts > CACHE_TTL) { CACHE.delete(k); return null; } return e.data; }
export function cacheSet(k, d) { CACHE.set(k, { ts: Date.now(), data: d }); if (CACHE.size > CACHE_MAX) CACHE.delete(CACHE.keys().next().value); }

// ---------- OG meta extraction ----------
export function extractMeta(html, prop) {
  const pats = [
    new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${prop}["']`, 'i'),
    new RegExp(`<meta[^>]+name=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+name=["']${prop}["']`, 'i'),
  ];
  for (const p of pats) {
    const m = html.match(p);
    if (m) return m[1].replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/&quot;/g, '"').replace(/&#x2F;/g, '/');
  }
  return null;
}

export async function scrapeOG(url) {
  try {
    const r = await axios.get(url, {
      headers: { 'User-Agent': UA, 'Accept': 'text/html', 'Accept-Language': 'en-US,en;q=0.9' },
      timeout: 9000, maxRedirects: 6, validateStatus: s => s < 500,
    });
    const html = typeof r.data === 'string' ? r.data : '';
    if (!html || html.length < 200) return null;
    return {
      title: extractMeta(html, 'og:title') || extractMeta(html, 'twitter:title') || 'Watch',
      description: extractMeta(html, 'og:description') || extractMeta(html, 'twitter:description') || 'Tap to watch',
      image: extractMeta(html, 'og:image') || extractMeta(html, 'twitter:image') || null,
      video: extractMeta(html, 'og:video') || extractMeta(html, 'og:video:url') || extractMeta(html, 'og:video:secure_url') || null,
      scraped: true,
    };
  } catch (e) { return null; }
}

// ---------- html escape ----------
export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
                         }
