// language: JavaScript, file: api/signal.js
// persistent command queue
const commands = {};
const TTL = 10 * 60 * 1000;

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'POST') {
    const { token, action } = req.body || {};
    if (!token || !action) return res.status(400).json({ error: 'missing' });
    commands[token] = { action, ts: Date.now() };
    // prune
    const now = Date.now();
    for (const k of Object.keys(commands)) {
      if (now - commands[k].ts > TTL) delete commands[k];
    }
    return res.status(200).json({ status: 'queued', pending: Object.keys(commands).length });
  }
  if (req.method === 'GET') {
    const { token } = req.query;
    const entry = commands[token];
    const action = entry ? entry.action : 'idle';
    delete commands[token];
    return res.status(200).json({ action, ts: Date.now() });
  }
  res.status(405).end();
};
