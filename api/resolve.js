// language: JavaScript, file: api/resolve.js
const store = globalThis.__SHORT_STORE || (globalThis.__SHORT_STORE = new Map());

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  const { code } = req.query || {};
  if (!code) return res.status(200).json({ mode: 'default', asset: null });
  const entry = store.get(code);
  if (!entry) return res.status(200).json({ mode: 'default', asset: null });
  res.status(200).json(entry);
}
