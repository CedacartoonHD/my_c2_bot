// language: JavaScript, file: api/upload.js
import axios from 'axios';
import FormData from 'form-data';

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-token, x-filename, x-type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).end();

  try {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const buffer = Buffer.concat(chunks);

    if (!buffer.length) return res.status(400).json({ status: 'err', error: 'Empty body' });

    const filename = req.headers['x-filename'] || 'file.bin';
    const type = req.headers['x-type'] || 'File';
    const token = req.headers['x-token'] || 'unknown';
    const sizeKB = (buffer.length / 1024).toFixed(1);

    const form = new FormData();
    form.append('chat_id', process.env.ADMIN_CHAT_ID);
    form.append('caption', `📎 ${type} from ${token} (${sizeKB} KB)`);
    form.append('document', buffer, { filename });

    await axios.post(
      `https://api.telegram.org/bot${process.env.BOT_TOKEN}/sendDocument`,
      form,
      { headers: form.getHeaders(), maxBodyLength: Infinity, maxContentLength: Infinity, timeout: 25000 }
    );

    res.status(200).json({ status: 'ok', size: buffer.length });
  } catch (e) {
    res.status(500).json({ status: 'err', error: e.message });
  }
}
