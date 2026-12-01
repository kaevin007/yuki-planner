const auth = require('../lib/auth');
const { json } = require('../lib/http');

module.exports = async (req, res) => {
  res.setHeader('Set-Cookie', auth.cookie(req, '', 0));
  return json(res, 200, { ok: true });
};
