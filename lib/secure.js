// Password hashing (scrypt), one-time codes and small crypto helpers.
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error('SESSION_SECRET is missing or too short');
  return s;
}
function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  if (x.length !== y.length) { crypto.timingSafeEqual(x, x); return false; }
  return crypto.timingSafeEqual(x, y);
}
function hmac(s) { return crypto.createHmac('sha256', secret()).update(s).digest('base64url'); }
function rand(n) { return crypto.randomBytes(n || 24).toString('base64url'); }

// "scrypt$<salt hex>$<hash hex>": the password itself is never stored, and every user gets their own salt.
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = await scrypt(String(pw), salt, 64);
  return 'scrypt$' + salt.toString('hex') + '$' + h.toString('hex');
}
let DUMMY = null;   // used so a wrong username takes as long to reject as a wrong password
async function verifyPassword(pw, stored) {
  if (!stored) { DUMMY = DUMMY || hashPassword('dummy-password'); stored = await DUMMY; pw = pw + '\u0000'; }
  const p = String(stored).split('$');
  if (p[0] !== 'scrypt' || !p[1] || !p[2]) return false;
  const want = Buffer.from(p[2], 'hex');
  const got = await scrypt(String(pw), Buffer.from(p[1], 'hex'), want.length);
  return crypto.timingSafeEqual(got, want);
}

// Email codes: 6 digits, stored only as an HMAC so a database leak does not reveal live codes.
function code6() { return String(crypto.randomInt(0, 1000000)).padStart(6, '0'); }
function codeHash(purpose, email, code) { return hmac(purpose + '|' + email + '|' + code); }

module.exports = { secret, safeEq, hmac, rand, hashPassword, verifyPassword, code6, codeHash };
