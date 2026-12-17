// language: JavaScript, file: api/resolve.js
const store = globalThis.__SHORT_STORE || (globalThis.__SHORT_STORE = new Map());

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const { code } = req.query || {};
  if (!code) return res.status(400).json({ error: 'no code' });
  const entry = store.get(code);
  if (!entry) return res.status(404).json({ error: 'not found' });
  res.status(200).json(entry);
}
