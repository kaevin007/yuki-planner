const auth = require('../lib/auth');
const store = require('../lib/store');
const { json, readBody, sameApp, ip } = require('../lib/http');

const LIMIT = 8, WINDOW = 900; // 8 wrong tries per 15 minutes per address

module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'method' });
  if (!sameApp(req)) return json(res, 400, { error: 'bad-request' });
  try {
    const rl = 'yuki:rl:' + ip(req);
    if ((await store.attempts(rl)) >= LIMIT) return json(res, 429, { error: 'Too many wrong tries. Wait 15 minutes.' });
    const body = await readBody(req);
    const user = String(body.username || '').trim().slice(0, 100);
    const pass = String(body.password || '').slice(0, 200);
    if (!auth.checkLogin(user, pass)) {
      await store.fail(rl, WINDOW);
      await new Promise(r => setTimeout(r, 500));
      return json(res, 401, { error: 'Wrong username or password.' });
    }
    await store.clear(rl); // a correct sign-in never counts against you
    res.setHeader('Set-Cookie', auth.cookie(req, auth.makeToken(user), auth.MAX_AGE));
    return json(res, 200, { ok: true, user });
  } catch (e) {
    return json(res, 500, { error: 'Server is not set up yet. Check the environment variables.' });
  }
};
