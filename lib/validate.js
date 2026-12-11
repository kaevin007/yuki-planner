// Input rules for the sign-up form (the server is the one that decides, the page only helps).
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESERVED = new Set(['admin', 'root', 'support', 'help', 'yuki', 'yukicraft', 'system', 'null', 'undefined', 'me', 'api']);
const WEAK = new Set(['password', 'password1', '12345678', '123456789', '1234567890', 'qwertyui', 'qwerty123', '11111111', 'iloveyou', 'abc12345', 'letmein1', 'welcome1']);

function normEmail(v) { v = String(v == null ? '' : v).trim().toLowerCase(); return v.length <= 254 && EMAIL.test(v) ? v : null; }
function normName(v) { v = String(v == null ? '' : v).trim().toLowerCase(); return /^[a-z0-9_]{3,20}$/.test(v) && !RESERVED.has(v) ? v : null; }
function passError(pw, email, name) {
  pw = String(pw == null ? '' : pw);
  if (pw.length < 8) return 'Use at least 8 characters for your password.';
  if (pw.length > 128) return 'That password is too long (128 characters max).';
  const low = pw.toLowerCase();
  if (WEAK.has(low)) return 'That password is too easy to guess. Pick another.';
  if ((email && low === email) || (name && low === name)) return 'Your password should not be your email or username.';
  return null;
}
module.exports = { normEmail, normName, passError };
