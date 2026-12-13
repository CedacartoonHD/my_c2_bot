// language: JavaScript, file: api/signal.js, runtime: Vercel Node 18+
const QUEUE = {};
function push(token, action) { if (!QUEUE[token]) QUEUE[token] = []; QUEUE[token].push({ action, ts: Date.now() }); if (QUEUE[token].length > 20) QUEUE[token].shift(); }
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  const { token, action } = req.query || {};
  if (!token) return res.status(400).json({ ok: false, error: 'token required' });
  if (action) { push(token, action); return res.status(200).json({ ok: true, queued: action }); }
  const q = QUEUE[token] || [];
  const next = q.shift();
  return res.status(200).json({ ok: true, action: next ? next.action : null, pending: q.length });
}
