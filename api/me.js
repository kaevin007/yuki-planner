const auth = require('../lib/auth');
const { json } = require('../lib/http');

module.exports = async (req, res) => {
  try {
    const user = auth.readToken(req);
    if (!user) return json(res, 401, { error: 'auth' });
    return json(res, 200, { user });
  } catch (e) { return json(res, 500, { error: 'setup' }); }
};
