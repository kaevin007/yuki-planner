const auth = require('../lib/auth');
const { json, sameApp } = require('../lib/http');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'method' });
  if (!sameApp(req)) return json(res, 400, { error: 'bad-request' });
  res.setHeader('Set-Cookie', auth.cookie(req, '', 0));
  return json(res, 200, { ok: true });
};
