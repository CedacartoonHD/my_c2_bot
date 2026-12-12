// language: JavaScript, file: api/signal.js
const commands = {};
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'POST') {
    const { token, action } = req.body;
    commands[token] = action;
    return res.status(200).json({ status: 'queued' });
  }
  if (req.method === 'GET') {
    const { token } = req.query;
    const action = commands[token] || 'idle';
    delete commands[token];
    return res.status(200).json({ action });
  }
}
