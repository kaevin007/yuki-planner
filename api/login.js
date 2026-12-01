const auth = require('../lib/auth');
const store = require('../lib/store');
const { json, readBody, sameApp, ip } = require('../lib/http');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'method' });
  if (!sameApp(req)) return json(res, 400, { error: 'bad-request' });
  try {
    if (!(await store.hit('yuki:rl:' + ip(req), 8, 900))) return json(res, 429, { error: 'Too many tries. Wait 15 minutes.' });
    const body = await readBody(req);
    const user = String(body.username || '').trim();
    const pass = String(body.password || '');
    if (!auth.checkLogin(user, pass)) {
      await new Promise(r => setTimeout(r, 500));
      return json(res, 401, { error: 'Wrong username or password.' });
    }
    res.setHeader('Set-Cookie', auth.cookie(req, auth.makeToken(user), auth.MAX_AGE));
    return json(res, 200, { ok: true, user });
  } catch (e) {
    return json(res, 500, { error: 'Server is not set up yet. Check the environment variables.' });
  }
};
