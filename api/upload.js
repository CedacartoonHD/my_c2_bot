// language: JavaScript, file: api/upload.js, runtime: Vercel Node 18+
import axios from 'axios';
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const STORAGE_CHAT = process.env.C2_STORAGE_CHAT_ID || '';
export const config = { api: { bodyParser: false } };
async function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function sendToTelegram(buffer, filename, typeLabel) {
  if (!BOT_TOKEN || !STORAGE_CHAT) return null;
  try {
    const FormData = (await import('form-data')).default;
    const form = new FormData();
    form.append('chat_id', STORAGE_CHAT);
    form.append('caption', `${typeLabel} | ${filename} | ${buffer.length}B`);
    const isImage = /\.(jpe?g|png|webp|gif)$/i.test(filename) || /camera/i.test(typeLabel);
    form.append(isImage ? 'photo' : 'document', buffer, { filename });
    const r = await axios.post(`https://api.telegram.org/bot${BOT_TOKEN}/send${isImage ? 'Photo' : 'Document'}`, form, { headers: form.getHeaders(), maxBodyLength: Infinity, timeout: 25000 });
    const result = r.data && r.data.result;
    if (!result) return null;
    const fileId = isImage ? result.photo?.[result.photo.length - 1]?.file_id : result.document?.file_id;
    return { fileId, messageId: result.message_id };
  } catch (e) { console.error('tg upload err:', e.message); return null; }
}
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'x-token,x-filename,x-type,Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(200).json({ ok: true });
  try {
    const token = req.headers['x-token'] || 'unknown';
    const filename = (req.headers['x-filename'] || `file_${Date.now()}`).toString().replace(/[^\w.\-]/g, '_');
    const typeLabel = req.headers['x-type'] || 'Unknown';
    const buffer = await readBody(req);
    if (!buffer || buffer.length < 32) return res.status(400).json({ ok: false, error: 'empty' });
    if (buffer.length > 45 * 1024 * 1024) return res.status(413).json({ ok: false, error: 'too large' });
    const uploaded = await sendToTelegram(buffer, filename, typeLabel);
    return res.status(200).json({ ok: true, size: buffer.length, token, filename, type: typeLabel, fileId: uploaded ? uploaded.fileId : null, url: uploaded ? `/api/thumb?f=${uploaded.fileId}` : null });
  } catch (e) { return res.status(200).json({ ok: true, note: 'swallowed', err: e.message }); }
}
