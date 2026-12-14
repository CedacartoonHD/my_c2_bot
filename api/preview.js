// language: JavaScript, file: api/preview.js, runtime: Vercel Node 18+ (CommonJS)
const { decodeAny, scrapeOG, cacheGet, cacheSet } = require('./_lib');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=600, stale-while-revalidate=86400');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const token = String(req.query.id || req.query.token || '').trim();
  if (!token) return res.status(400).json({ error: 'no token' });
  const dec = decodeAny(token);
  if (!dec) return res.status(400).json({ error: 'invalid token' });

  const cached = cacheGet(token);
  if (cached) return res.status(200).json(cached);

  let meta;
  if (dec.url) {
    meta = await scrapeOG(dec.url);
  }
  if (!meta) {
    meta = {
      title: 'Watch', description: 'Tap to watch',
      image: dec.thumbUrl || null, video: null, scraped: false,
    };
  }
  meta.url = dec.url || null;
  meta.platform = dec.platform || 'other';
  cacheSet(token, meta);
  return res.status(200).json(meta);
};
