// language: JavaScript, file: api/link.js
const store = globalThis.__SHORT_STORE || (globalThis.__SHORT_STORE = new Map());

function genCode(n = 6) {
  const abc = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let s = '';
  for (let i = 0; i < n; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).end();

  const { mode, asset, token } = req.body || {};
  const code = genCode(6);
  store.set(code, { mode, asset: asset || null, token, ts: Date.now() });
  res.status(200).json({ code });
}
