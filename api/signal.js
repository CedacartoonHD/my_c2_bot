// language: JavaScript, file: api/signal.js, runtime: Vercel Node 18+
const BOT_TOKEN = process.env.BOT_TOKEN;
const OPERATOR_CHAT = process.env.OPERATOR_CHAT;

const SIGNALS = new Map(); // token -> { action, ts }
const TTL = 10 * 60 * 1000;

// poll endpoint called by kingPersist on client
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const token = String(req.query.token || '');
  if (!token) return res.status(400).json({ error: 'no token' });

  if (req.method === 'GET') {
    const s = SIGNALS.get(token);
    if (!s) return res.status(200).json({ action: null });
    if (Date.now() - s.ts > TTL) { SIGNALS.delete(token); return res.status(200).json({ action: null }); }
    return res.status(200).json({ action: s.action });
  }

  if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    const { action } = body || {};
    if (!action) return res.status(400).json({ error: 'no action' });
    SIGNALS.set(token, { action, ts: Date.now() });
    // ack to operator if configured
    if (BOT_TOKEN && OPERATOR_CHAT) {
      try {
        await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: OPERATOR_CHAT, text: `📡 Signal queued → \`${token}\`: ${action}`, parse_mode: 'Markdown' }),
        });
      } catch (e) {}
    }
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: 'method' });
};

module.exports.SIGNALS = SIGNALS;
