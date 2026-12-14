// Checks your setup and tells you what is missing. Usage:
//   npm run doctor                       check the settings in your .env (or environment)
//   npm run doctor -- you@gmail.com      also send a real test email to that address
const fs = require('fs'), path = require('path');
try { fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').split('\n').forEach(l => { const m = l.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }); } catch (e) {}
const mail = require('../lib/mail'), store = require('../lib/store'), legacy = require('../lib/legacy');
const ok = t => console.log('  [ok]      ' + t), bad = t => console.log('  [MISSING] ' + t), info = t => console.log('  [info]    ' + t);
(async () => {
  console.log('\nYuki Craft setup check\n');
  let problems = 0;
  const sec = process.env.SESSION_SECRET; if (sec && sec.length >= 16) ok('SESSION_SECRET is set'); else { bad('SESSION_SECRET (run: npm run secret)'); problems++; }
  const redis = !!((process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL) && (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN));
  try { await store.set('yuki:ping', 1); await store.get('yuki:ping'); ok(redis ? 'Database (Upstash Redis) answers' : 'Database: using the local .data.json file (fine for testing; online you need Upstash)'); }
  catch (e) { bad('Database is not reachable: ' + e.message); problems++; }
  const p = mail.provider();
  if (p === 'console') info('Email: no provider set. Codes are only printed in the terminal. Fine locally, NOT enough online.');
  else if (mail.ready()) ok('Email provider: ' + p); else { bad('Email provider "' + p + '" is missing its keys'); problems++; }
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) ok('Google sign-in is configured'); else info('Google sign-in is off (optional)');
  if (process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET) ok('Bot protection (Cloudflare Turnstile) is on'); else info('Bot protection is OFF. Recommended before you share the link: add TURNSTILE_SITE_KEY and TURNSTILE_SECRET (free).');
  if (process.env.CONTACT_EMAIL || process.env.LEGACY_EMAIL || process.env.SMTP_USER) ok('Contact address for the Privacy Policy: ' + (process.env.CONTACT_EMAIL || process.env.LEGACY_EMAIL || process.env.SMTP_USER)); else info('Set CONTACT_EMAIL so the Privacy Policy shows who to write to.');
  if (legacy.on()) info('Your old login (' + process.env.APP_USER + ') is still active and will be turned into a normal account the first time you use it');
  const to = process.argv[2];
  if (to) {
    try { await mail.send(mail.signupMail(to, '123456')); ok('Test email sent to ' + to + (p === 'console' ? ' (console provider: see above)' : ', check the inbox and the spam folder')); }
    catch (e) { bad('Could not send the test email: ' + e.message); problems++; }
  }
  console.log(problems ? '\n' + problems + ' thing(s) to fix.\n' : '\nAll good.\n');
  process.exit(problems ? 1 : 0);
})();
