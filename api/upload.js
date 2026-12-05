// language: JavaScript, file: api/upload.js
import axios from 'axios';
import FormData from 'form-data';

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method !== 'POST') return res.status(405).end();

      try {
          const chunks = [];
              for await (const c of req) chunks.push(c);
                  const buffer = Buffer.concat(chunks);

                      const form = new FormData();
                          form.append('chat_id', process.env.ADMIN_CHAT_ID);
                              form.append('caption', `📎 ${req.headers['x-type'] || 'File'} from ${req.headers['x-token']}`);
                                  form.append('document', buffer, { filename: req.headers['x-filename'] || 'file.jpg' });

                                      await axios.post(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/sendDocument`, form, {
                                            headers: form.getHeaders(), maxBodyLength: Infinity
                                                });
                                                    res.status(200).json({ status: 'ok' });
                                                      } catch (e) {
                                                          res.status(500).json({ error: e.message });
                                                            }
                                                            }