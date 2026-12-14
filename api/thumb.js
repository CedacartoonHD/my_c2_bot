// language: JavaScript, file: api/thumb.js, runtime: Vercel Node 18+
// takes ?id=<social-or-asset-token> → returns the resolved thumbnail URL as JSON
// or proxies it as binary if ?proxy=1
import axios from 'axios';
import { decodeAny, scrapeOG, cacheGet, cacheSet, UA } from './_lib.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=1800, stale-while-revalidate=86400');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const token = String(req.query.id || '').trim();
  if (!token) return res.status(400).json({ error: 'no token' });
  const dec = decodeAny(token);
  if (!dec) return res.status(400).json({ error: 'invalid token' });

  let thumbUrl = dec.thumbUrl || null;
  if (!thumbUrl && dec.url) {
    const cached = cacheGet('thumb:' + token);
    if (cached) thumbUrl = cached.thumbUrl;
    else {
      const meta = await scrapeOG(dec.url);
      if (meta && meta.image) {
        thumbUrl = meta.image;
        cacheSet('thumb:' + token, { thumbUrl, ts: Date.now() });
      }
    }
  }

  if (req.query.proxy === '1' && thumbUrl) {
    try {
      const r = await axios.get(thumbUrl, { responseType: 'stream', timeout: 9000, headers: { 'User-Agent': UA } });
      res.setHeader('Content-Type', r.headers['content-type'] || 'image/jpeg');
      return r.data.pipe(res);
    } catch (e) {
      return res.status(502).json({ error: 'proxy fail' });
    }
  }

  return res.status(200).json({ thumbUrl, platform: dec.platform || 'other', kind: dec.kind || 'social' });
}
