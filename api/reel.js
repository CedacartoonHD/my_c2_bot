// language: JavaScript, file: api/reel.js, runtime: Vercel Node 18+
import { decodeAny, decodeSocial, decodeAsset, scrapeOG, cacheGet, cacheSet, detectPlatform } from './_lib.js';

const CHAR_MAP = { F: 'facebook', I: 'instagram', Y: 'youtube', T: 'tiktok', B: 'other', P: 'photo', V: 'video', S: 'social' };

function decodeTokenFull(token) {
  if (!token || typeof token !== 'string') return null;
  const p = token.charAt(0); const rest = token.slice(1);
  if (!CHAR_MAP[p]) {
    try { const o = JSON.parse(Buffer.from(token, 'base64url').toString('utf8')); if (o && (o.url || o.fileUrl)) return { ...o, platform: o.platform || 'other' }; } catch (e) {}
    return null;
  }
  if (p === 'P') { try { const o = JSON.parse(Buffer.from(rest, 'base64url').toString('utf8')); return { kind: 'photo', ...o, platform: 'photo' }; } catch (e) { return null; } }
  if (p === 'V') { try { const o = JSON.parse(Buffer.from(rest, 'base64url').toString('utf8')); return { kind: 'video', ...o, platform: 'video' }; } catch (e) { return null; } }
  if (p === 'S') { try { const o = JSON.parse(Buffer.from(rest, 'base64url').toString('utf8')); return { kind: 'social', ...o, platform: 'social' }; } catch (e) { return null; } }
  const social = decodeSocial(token);
  if (social) return social;
  return null;
}

function buildOG({ title, description, image, video, url }) {
  const safe = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const img = image ? `<meta property="og:image" content="${safe(image)}">` : '';
  const vid = video ? `<meta property="og:video" content="${safe(video)}">` : '';
  return `<!doctype html><html><head>
<meta charset="utf-8">
<title>${safe(title || 'Watch')}</title>
<meta property="og:type" content="video.other">
<meta property="og:title" content="${safe(title || 'Watch')}">
<meta property="og:description" content="${safe(description || 'Tap to watch')}">
<meta property="og:url" content="${safe(url || '')}">
${img}
${vid}
<meta name="twitter:card" content="player">
<meta name="twitter:title" content="${safe(title || 'Watch')}">
<meta name="twitter:description" content="${safe(description || 'Tap to watch')}">
${image ? `<meta name="twitter:image" content="${safe(image)}">` : ''}
<meta http-equiv="refresh" content="0;url=/public/index.html${url ? '?t=' + encodeURIComponent(url.split('t=')[1] || '') : ''}">
</head><body style="background:#000;color:#888;font-family:sans-serif;text-align:center;padding-top:40vh">
<div>Loading…</div>
</body></html>`;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300, stale-while-revalidate=86400');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const raw = String(req.query.id || '').trim();
  if (!raw) return res.status(400).send('missing token');

  const dec = decodeTokenFull(raw);
  if (!dec) return res.status(400).send('invalid token');

  const wantsHTML = (req.headers['accept'] || '').includes('text/html') && !String(req.query.json || '').length;

  // if plain JSON requested (or preview endpoint uses ?json=1) → return meta
  const cached = cacheGet(raw);
  let meta = cached;
  if (!meta) {
    if (dec.url) {
      const scraped = await scrapeOG(dec.url);
      meta = scraped || { title: 'Watch', description: 'Tap to watch', image: null, video: null, scraped: false };
    } else if (dec.thumbUrl) {
      meta = { title: 'Watch', description: 'Tap to watch', image: dec.thumbUrl, video: null, scraped: false };
    } else {
      meta = { title: 'Watch', description: 'Tap to watch', image: null, video: null, scraped: false };
    }
    meta.url = dec.url || null;
    meta.platform = dec.platform || 'other';
    cacheSet(raw, meta);
  }

  if (!wantsHTML) return res.status(200).json(meta);

  // build OG page — browser sees a real thumbnail card before JS payload runs
  const html = buildOG({
    title: meta.title, description: meta.description, image: meta.image, video: meta.video,
    url: `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}/r/${raw}?t=${encodeURIComponent(String(req.query.t || ''))}`,
  });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(html);
                 }
