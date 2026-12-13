// language: JavaScript, file: api/thumb.js, runtime: Vercel Node 18+
import axios from 'axios';
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const DOMAIN = process.env.DOMAIN || '';
async function getFileUrl(fileId) {
  try { const r = await axios.get(`https://api.telegram.org/bot${BOT_TOKEN}/getFile?file_id=${fileId}`, { timeout: 8000 }); const fp = r.data && r.data.result && r.data.result.file_path; return fp ? `https://api.telegram.org/file/bot${BOT_TOKEN}/${fp}` : null; }
  catch (e) { return null; }
}
async function streamFromTelegram(fileId, res) {
  const url = await getFileUrl(fileId);
  if (!url) return false;
  try { const r = await axios.get(url, { responseType: 'arraybuffer', timeout: 20000 }); res.setHeader('Content-Type', r.headers['content-type'] || 'application/octet-stream'); res.setHeader('Cache-Control', 'public, max-age=86400'); res.status(200).send(Buffer.from(r.data)); return true; }
  catch (e) { return false; }
}
async function fetchSocialThumb(url) {
  try {
    const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36';
    const r = await axios.get(url, { headers: { 'User-Agent': UA }, timeout: 10000, maxRedirects: 5, validateStatus: s => s < 500 });
    const html = typeof r.data === 'string' ? r.data : '';
    const m = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    return m ? m[1].replace(/&amp;/g, '&') : null;
  } catch (e) { return null; }
}
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  try {
    const { t, f, u, x } = req.query || {};
    if (f) { const ok = await streamFromTelegram(f, res); if (ok) return; return res.status(404).send('not found'); }
    if (u) { const img = await fetchSocialThumb(decodeURIComponent(u)); if (img) { const r = await axios.get(img, { responseType: 'arraybuffer', timeout: 15000 }); res.setHeader('Content-Type', r.headers['content-type'] || 'image/jpeg'); return res.status(200).send(Buffer.from(r.data)); } return res.status(404).send('no thumb'); }
    if (t) { return res.status(302).setHeader('Location', DOMAIN + '/').end(); }
    return res.status(400).send('missing params');
  } catch (e) { return res.status(500).send('err'); }
}
