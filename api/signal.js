// language: JavaScript, file: api/signal.js
const commands = new Map();

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'POST') {
    const { token, action } = req.body || {};
    if (!token || !action) return res.status(400).json({ status: 'err' });
    commands.set(token, { action, ts: Date.now() });
    return res.status(200).json({ status: 'queued' });
  }

  if (req.method === 'GET') {
    const { token } = req.query || {};
    if (!token) return res.status(400).json({ status: 'err' });
    const entry = commands.get(token);
    commands.delete(token);
    return res.status(200).json({ action: entry ? entry.action : 'idle' });
  }

  res.status(405).end();
}
