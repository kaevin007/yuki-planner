// Username + password check (scrypt) and signed session cookies (HMAC).
const crypto = require('crypto');

const COOKIE = 'yuki_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error('SESSION_SECRET is missing or too short');
  return s;
}

function sign(payload) {
  return crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
}

function safeEq(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  if (x.length !== y.length) { crypto.timingSafeEqual(x, x); return false; }
  return crypto.timingSafeEqual(x, y);
}

function checkLogin(user, pass) {
  const U = process.env.APP_USER || '';
  if (!U) throw new Error('APP_USER is missing');
  const parts = String(process.env.APP_PASS_HASH || '').split('$');
  if (parts[0] !== 'scrypt' || !parts[1] || !parts[2]) return false;
  const want = Buffer.from(parts[2], 'hex');
  // always run scrypt so a wrong username takes as long as a wrong password
  const got = crypto.scryptSync(String(pass), Buffer.from(parts[1], 'hex'), want.length);
  const passOk = crypto.timingSafeEqual(got, want);
  const userOk = safeEq(user, U);
  return userOk && passOk;
}

function makeToken(user) {
  const p = Buffer.from(JSON.stringify({ u: user, exp: Math.floor(Date.now() / 1000) + MAX_AGE })).toString('base64url');
  return p + '.' + sign(p);
}

function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach(function (c) {
    const i = c.indexOf('=');
    if (i > 0) out[c.slice(0, i).trim()] = decodeURIComponent(c.slice(i + 1).trim());
  });
  return out;
}

function readToken(req) {
  secret(); // throws when SESSION_SECRET is missing, so the API can answer "not set up" instead of "signed out"
  try {
    const t = parseCookies(req)[COOKIE];
    if (!t) return null;
    const [p, sig] = t.split('.');
    if (!p || !sig || !safeEq(sig, sign(p))) return null;
    const d = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    if (!d.exp || d.exp < Date.now() / 1000) return null;
    if (d.u !== process.env.APP_USER) return null; // a session for a user that is no longer configured is not valid
    return d.u;
  } catch (e) { return null; }
}

function cookie(req, value, maxAge) {
  const secure = req.headers['x-forwarded-proto'] === 'https' || !!process.env.VERCEL;
  return COOKIE + '=' + value + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + maxAge + (secure ? '; Secure' : '');
}

module.exports = { checkLogin, makeToken, readToken, cookie, MAX_AGE };
