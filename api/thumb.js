// language: JavaScript, file: api/thumb.js
// v4.1 — if src proxy fails, ALWAYS returns valid image (SVG gradient)
import axios from 'axios';

const PALETTES = {
  facebook: [['#1877f2', '#0a4aab'], ['#1c3f94', '#0f2d6b']],
  instagram: [['#833ab4', '#fd1d1d'], ['#e6683c', '#dc2743']],
  youtube: [['#ff0000', '#8b0000'], ['#ff4444', '#a00000']],
  tiktok: [['#000000', '#25f4ee'], ['#fe2c55', '#000000']],
  photo: [['#1877f2', '#4a9bff'], ['#1a1a1a', '#3a3a3a']],
  video: [['#fe2c55', '#8b0033'], ['#000000', '#25f4ee']],
  other: [['#1a1a1a', '#3a3a3a'], ['#00c6ff', '#0072ff']],
};

function makeFallbackSvg(id, platform) {
  const pal = PALETTES[platform] || PALETTES.other;
  const seed = String(id).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const [c1, c2] = pal[seed % pal.length];
  const angle = seed % 360;
  const label = platform.charAt(0).toUpperCase() + platform.slice(1);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%" gradientTransform="rotate(${angle} 0.5 0.5)">
      <stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
    <radialGradient id="r" cx="50%" cy="50%" r="60%">
      <stop offset="0%" stop-color="rgba(255,255,255,0.18)"/>
      <stop offset="100%" stop-color="rgba(0,0,0,0.45)"/>
    </radialGradient>
  </defs>
  <rect width="1080" height="1920" fill="url(#g)"/>
  <rect width="1080" height="1920" fill="url(#r)"/>
  <circle cx="540" cy="900" r="120" fill="rgba(255,255,255,0.95)"/>
  <polygon points="500,840 500,960 620,900" fill="${c1}"/>
  <text x="540" y="1180" font-family="system-ui,sans-serif" font-size="46" fill="rgba(255,255,255,0.92)" text-anchor="middle" font-weight="700">${label}</text>
  <text x="540" y="1300" font-family="system-ui,sans-serif" font-size="22" fill="rgba(255,255,255,0.4)" text-anchor="middle">Tap to watch</text>
</svg>`;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, immutable');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const platform = String(req.query.platform || req.query.fallback || 'other');
  const token = String(req.query.token || req.query.id || '');
  const srcB64 = req.query.s;
  const srcRaw = req.query.src;

  let src = null;
  if (srcB64) { try { src = Buffer.from(String(srcB64), 'base64url').toString('utf8'); } catch (e) {} }
  else if (srcRaw) { try { src = decodeURIComponent(String(srcRaw)); } catch (e) { src = String(srcRaw); } }

  if (src) {
    try {
      const r = await axios.get(src, {
        responseType: 'arraybuffer', timeout: 10000, maxRedirects: 5,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'image/avif,image/webp,image/*,*/*;q=0.8',
          'Referer': 'https://www.facebook.com/',
        },
        validateStatus: s => s < 400,
      });
      const ct = r.headers['content-type'] || 'image/jpeg';
      if (r.data.length > 100 && (/^image\//.test(ct) || r.data.length > 500)) {
        res.setHeader('Content-Type', ct);
        return res.status(200).send(Buffer.from(r.data));
      }
    } catch (e) {}
  }

  const svg = makeFallbackSvg(token || 'unknown', platform);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  return res.status(200).send(svg);
}
