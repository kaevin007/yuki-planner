// Sessions: a signed cookie that holds the user id and a "session version". Changing a password (or
// "sign out everywhere") bumps the version stored on the user, which instantly kills every old cookie.
const crypto = require('crypto');
const { secret, safeEq } = require('./secure');
const users = require('./users');
const { isHttps } = require('./http');

const COOKIE = 'yuki_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function sign(payload) { return crypto.createHmac('sha256', secret()).update(payload).digest('base64url'); }

function makeToken(user) {
  const p = Buffer.from(JSON.stringify({ u: user.id, sv: user.sv, exp: Math.floor(Date.now() / 1000) + MAX_AGE })).toString('base64url');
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
  secret(); // throws when SESSION_SECRET is missing, so the API can say "not set up" instead of "signed out"
  try {
    const t = parseCookies(req)[COOKIE];
    if (!t) return null;
    const [p, sig] = t.split('.');
    if (!p || !sig || !safeEq(sig, sign(p))) return null;
    const d = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    if (!d.u || !d.exp || d.exp < Date.now() / 1000) return null;
    return d;
  } catch (e) { return null; }
}
async function userFromReq(req) {
  const t = readToken(req);
  if (!t) return null;
  const u = await users.byId(t.u);
  return u && u.sv === t.sv ? u : null;
}
function cookie(req, name, value, maxAge, path) {
  return name + '=' + value + '; HttpOnly; SameSite=Lax; Path=' + (path || '/') + '; Max-Age=' + maxAge + (isHttps(req) ? '; Secure' : '');
}
const sessionCookie = (req, user) => cookie(req, COOKIE, makeToken(user), MAX_AGE);
const clearCookie = req => cookie(req, COOKIE, '', 0);

module.exports = { userFromReq, readToken, parseCookies, cookie, sessionCookie, clearCookie };
