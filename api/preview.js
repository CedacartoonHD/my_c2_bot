// language: JavaScript, file: api/preview.js, runtime: Vercel Node 18+
import axios from 'axios';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const CACHE = new Map();
const TTL = 30 * 60 * 1000;

function getCached(k){const e=CACHE.get(k);if(!e)return null;if(Date.now()-e.ts>TTL){CACHE.delete(k);return null}return e.data}
function setCache(k,d){CACHE.set(k,{ts:Date.now(),data:d});if(CACHE.size>500){CACHE.delete(CACHE.keys().next().value)}}

function extractMeta(html, prop){
  const pats=[
    new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`,'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${prop}["']`,'i'),
    new RegExp(`<meta[^>]+name=["']${prop}["'][^>]+content=["']([^"']+)["']`,'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+name=["']${prop}["']`,'i'),
  ];
  for(const p of pats){const m=html.match(p);if(m)return m[1].replace(/&amp;/g,'&').replace(/&#039;/g,"'").replace(/&quot;/g,'"')}
  return null;
}

function decodeReelPayload(enc) {
  try {
    const json = Buffer.from(enc, 'base64url').toString('utf8');
    return JSON.parse(json);
  } catch (e) { return null; }
}

function normalizeUrl(rawUrl) {
  if (!rawUrl) return null;
  const s = String(rawUrl).trim();
  if (/^https?:\/\//i.test(s)) return s;
  if (/^\d{6,}$/.test(s)) return `https://www.facebook.com/reel/${s}`;
  return null;
}

async function scrapeUrl(url) {
  try {
    const r = await axios.get(url, {
      headers: {
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Sec-Fetch-Mode': 'navigate',
      },
      timeout: 8000, maxRedirects: 5, validateStatus: s => s < 500,
    });
    const html = typeof r.data === 'string' ? r.data : '';
    if (!html || html.length < 500) return null;
    const image = extractMeta(html, 'og:image');
    if (!image) return null;
    return {
      title: extractMeta(html, 'og:title') || 'Watch',
      description: extractMeta(html, 'og:description') || 'Tap to watch.',
      image,
      video: extractMeta(html, 'og:video') || extractMeta(html, 'og:video:url') || null,
      scraped: true,
    };
  } catch (e) {
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=600, stale-while-revalidate=86400');
  if (req.method === 'OPTIONS') return res.status(200).end();

  let reelUrl = null;
  let platform = 'other';

  // Case 1: ?id=<base64 payload>
  if (req.query.id) {
    const dec = decodeReelPayload(String(req.query.id));
    if (dec && dec.url) {
      reelUrl = dec.url;
      platform = dec.platform || 'other';
    } else {
      reelUrl = normalizeUrl(String(req.query.id));
    }
  }
  // Case 2: ?url=<full url>
  else if (req.query.url) {
    reelUrl = normalizeUrl(String(req.query.url));
  }

  if (!reelUrl) return res.status(400).json({ error: 'invalid reel url or payload' });

  const cacheKey = reelUrl;
  const cached = getCached(cacheKey);
  if (cached) return res.status(200).json(cached);

  const scraped = await scrapeUrl(reelUrl);
  const data = scraped || {
    title: 'Watch',
    description: 'Tap to watch.',
    image: null,
    video: null,
    scraped: false,
  };
  data.url = reelUrl;
  data.platform = platform;
  setCache(cacheKey, data);
  return res.status(200).json(data);
}
