// One serverless function for every account action, reached as /api/auth/<action>
// (vercel.json rewrites that to /api/auth?action=<action>; the dev server does the same).
const store = require('../../lib/store');
const users = require('../../lib/users');
const auth = require('../../lib/auth');
const mail = require('../../lib/mail');
const { hashPassword, verifyPassword, code6, codeHash, safeEq, rand, secret } = require('../../lib/secure');
const legacy = require('../../lib/legacy');
const turnstile = require('../../lib/turnstile');
const { TERMS_V, maskEmail } = require('../../lib/policy');
const { normEmail, normName, passError } = require('../../lib/validate');
const { json, readBody, sameApp, ip, origin, redirect } = require('../../lib/http');

const CODE_TTL = 15 * 60;          // a code works for 15 minutes
const MAX_TRIES = 5;               // wrong guesses before the code is thrown away
const K = users.K;
const dev = () => !process.env.VERCEL && mail.provider() === 'console';   // local testing: show the code in the response
const googleOn = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

async function tooMany(res, key, max, sec, msg) {
  if (await store.hit(key, max, sec)) return false;
  json(res, 429, { error: msg || 'Too many tries. Please wait a few minutes.' });
  return true;
}
function signedIn(req, res, user, extra) {
  res.setHeader('Set-Cookie', auth.sessionCookie(req, user));
  return json(res, 200, Object.assign({ ok: true, user: users.pub(user) }, extra || {}));
}
async function sendMail(res, msg) {
  try { await mail.send(msg); return true; }
  catch (e) {
    console.error('mail error:', e.message);
    json(res, e.code === 'mail-not-set' ? 503 : 502, { error: e.code === 'mail-not-set' ? 'Email sending is not set up on this server yet. (Server owner: open /api/auth/config to see what is missing.)' : 'We could not send the email. Please try again in a moment.' });
    return false;
  }
}
const left = rec => Math.max(1, Math.ceil((rec.exp - Date.now()) / 1000));

const H = {};
async function notify(email, subject, lines) {   // a heads-up email; never blocks or breaks the action it is about
  if (!email) return;
  try { await mail.send(mail.noticeMail(email, subject, lines)); } catch (e) { console.error('notice mail failed:', e.message); }
}

/* ---------- info ---------- */
H.config = async (req, res) => {       // also a handy "is my setup right?" page: just open /api/auth/config in the browser
  const problems = [];
  try { secret(); } catch (e) { problems.push({ code: 'secret', text: 'SESSION_SECRET is missing. Run "npm run secret" and add the value as an environment variable.' }); }
  try { await store.get('yuki:ping'); } catch (e) { problems.push({ code: 'db', text: 'The database is not connected. Add Upstash Redis under Storage in your Vercel project.' }); }
  if (!mail.ready()) problems.push({ code: 'mail', text: 'Email sending is not set up, so new accounts cannot be confirmed. Add SMTP_USER and SMTP_PASS (a Gmail app password), or RESEND_API_KEY, or BREVO_API_KEY.' });
  const warnings = [];
  if (process.env.VERCEL && !turnstile.on()) warnings.push({ code: 'bots', text: 'Bot protection is off. Anyone can trigger sign-up emails until you add TURNSTILE_SITE_KEY and TURNSTILE_SECRET (free at Cloudflare).' });
  return json(res, 200, { google: googleOn(), dev: dev(), mail: mail.ready(), provider: mail.provider(), problems, warnings, turnstile: turnstile.on() ? process.env.TURNSTILE_SITE_KEY : null, contact: process.env.CONTACT_EMAIL || process.env.LEGACY_EMAIL || process.env.SMTP_USER || null, termsVersion: TERMS_V });
};
H.me = async (req, res) => {
  const u = await auth.userFromReq(req);
  return u ? json(res, 200, { user: users.pub(u) }) : json(res, 401, { error: 'auth' });
};

/* ---------- create an account with email + username + password ---------- */
H.register = async (req, res) => {
  const b = await readBody(req), email = normEmail(b.email), name = normName(b.username), pw = String(b.password || '');
  if (!email) return json(res, 400, { error: 'Enter a valid email address.' });
  if (!name) return json(res, 400, { error: 'Usernames are 3 to 20 characters: letters, numbers and underscores.' });
  const pe = passError(pw, email, name); if (pe) return json(res, 400, { error: pe });
  if (b.agree !== true) return json(res, 400, { error: 'Please confirm that you are 13 or older and agree to the Terms and Privacy Policy.' });
  if (await tooMany(res, 'yuki:rl:reg:ip:' + ip(req), 12, 3600)) return;
  if (!(await turnstile.verify(b.ts, ip(req)))) return json(res, 400, { error: 'Please complete the human check and try again.' });
  if (await tooMany(res, 'yuki:rl:mail:' + email, 5, 3600, 'We already sent several emails to that address. Try again in an hour.')) return;
  if ((await users.byName(name)) || (await legacy.reserved(name))) return json(res, 409, { error: 'That username is taken.' });

  const existing = await users.byEmail(email);
  if (existing) {   // same answer as a fresh sign-up, so nobody can use this form to find out who has an account
    if (!(await sendMail(res, mail.existsMail(email)))) return;
    return json(res, 200, { ok: true, email });
  }
  const code = code6();
  await store.setex(K.pend(email), { username: name, pass: await hashPassword(pw), terms: { v: TERMS_V, t: Date.now() }, ch: codeHash('signup', email, code), exp: Date.now() + CODE_TTL * 1000, tries: 0 }, CODE_TTL + 60);
  if (!(await sendMail(res, mail.signupMail(email, code)))) return;
  return json(res, 200, Object.assign({ ok: true, email }, dev() ? { devCode: code } : {}));
};

/* ---------- confirm the code from the email: this is what actually creates the account ---------- */
H.verify = async (req, res) => {
  const b = await readBody(req), email = normEmail(b.email), code = String(b.code || '').replace(/\s/g, '');
  if (!email || !/^\d{6}$/.test(code)) return json(res, 400, { error: 'Enter the 6-digit code from the email.' });
  if (await tooMany(res, 'yuki:rl:ver:' + email, 12, 900)) return;
  const pend = await store.get(K.pend(email));
  if (!pend || pend.exp < Date.now()) return json(res, 400, { error: 'That code has expired. Request a new one.' });
  if (pend.tries >= MAX_TRIES) { await store.del(K.pend(email)); return json(res, 429, { error: 'Too many wrong codes. Request a new one.' }); }
  if (!safeEq(codeHash('signup', email, code), pend.ch)) {
    pend.tries++; await store.setex(K.pend(email), pend, left(pend));
    return json(res, 400, { error: 'That code is not right. ' + (MAX_TRIES - pend.tries) + ' tries left.' });
  }
  let user;
  try { user = await users.create({ email, username: pend.username, pass: pend.pass, terms: pend.terms }); }
  catch (e) {
    if (e.code === 'name-taken') { await store.del(K.pend(email)); return json(res, 409, { error: 'Someone just took that username. Go back and pick another.' }); }
    if (e.code === 'email-taken') { await store.del(K.pend(email)); return json(res, 409, { error: 'This email already has an account. Sign in instead.' }); }
    throw e;
  }
  await store.del(K.pend(email));
  return signedIn(req, res, user);
};

H.resend = async (req, res) => {
  const b = await readBody(req), email = normEmail(b.email);
  if (!email) return json(res, 400, { error: 'Enter a valid email address.' });
  if (await tooMany(res, 'yuki:rl:resend:' + email, 3, 600, 'Please wait a few minutes before asking for another code.')) return;
  if (await tooMany(res, 'yuki:rl:mail:' + email, 5, 3600, 'We already sent several emails to that address. Try again in an hour.')) return;
  const pend = await store.get(K.pend(email));
  if (!pend || pend.exp < Date.now()) return json(res, 200, { ok: true });   // nothing pending: say nothing
  const code = code6(); pend.ch = codeHash('signup', email, code); pend.tries = 0; pend.exp = Date.now() + CODE_TTL * 1000;
  await store.setex(K.pend(email), pend, CODE_TTL + 60);
  if (!(await sendMail(res, mail.signupMail(email, code)))) return;
  return json(res, 200, Object.assign({ ok: true }, dev() ? { devCode: code } : {}));
};

/* ---------- sign in ---------- */
H.login = async (req, res) => {
  const b = await readBody(req), who = String(b.identifier || b.username || b.email || '').trim().toLowerCase().slice(0, 254), pw = String(b.password || '').slice(0, 200);
  if (!who || !pw) return json(res, 400, { error: 'Enter your email or username and your password.' });
  const kIp = 'yuki:rl:login:ip:' + ip(req), kWho = 'yuki:rl:login:id:' + who;
  if ((await store.attempts(kIp)) >= 12 || (await store.attempts(kWho)) >= 8) return json(res, 429, { error: 'Too many wrong tries. Wait 15 minutes, or use "Forgot password".' });
  let user = await users.byLogin(who);
  const oldLogin = !user && legacy.matches(who);             // the original single login from the first version
  const ok = await verifyPassword(pw, oldLogin ? process.env.APP_PASS_HASH : (user && user.pass));   // runs even when there is no such user, so timing does not give it away
  if (oldLogin && ok) user = await legacy.adopt();
  if (!user || !user.pass || !ok) {
    await store.fail(kIp, 900); await store.fail(kWho, 900);
    return json(res, 401, { error: 'Wrong email, username or password.' });
  }
  await store.clear(kWho);   // a correct sign-in never counts against you
  if (user.twofa && user.email) return challenge(req, res, user);   // two-step sign-in is on: email a code first
  return signedIn(req, res, user);
};

/* ---------- two-step sign-in: the password is right, now prove you can read the account's email ---------- */
async function challenge(req, res, user) {
  if (await tooMany(res, 'yuki:rl:l2mail:' + user.id, 10, 3600, 'Too many sign-in codes were sent. Try again in an hour.')) return;
  const token = rand(24), code = code6();
  await store.setex('yuki:l2:' + token, { uid: user.id, ch: codeHash('login2', user.id, code), exp: Date.now() + 10 * 60 * 1000, tries: 0 }, 10 * 60 + 60);
  if (!(await sendMail(res, mail.loginMail(user.email, code)))) return;
  return json(res, 200, Object.assign({ ok: true, step: '2fa', token, hint: maskEmail(user.email) }, dev() ? { devCode: code } : {}));
}
H.login2 = async (req, res) => {
  const b = await readBody(req), token = String(b.token || ''), code = String(b.code || '').replace(/\s/g, '');
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token) || !/^\d{6}$/.test(code)) return json(res, 400, { error: 'Enter the 6-digit code from the email.' });
  if (await tooMany(res, 'yuki:rl:l2:ip:' + ip(req), 20, 900)) return;
  const rec = await store.get('yuki:l2:' + token);
  if (!rec || rec.exp < Date.now()) return json(res, 400, { error: 'That sign-in expired. Please sign in again.' });
  if (rec.tries >= MAX_TRIES) { await store.del('yuki:l2:' + token); return json(res, 429, { error: 'Too many wrong codes. Please sign in again.' }); }
  if (!safeEq(codeHash('login2', rec.uid, code), rec.ch)) { rec.tries++; await store.setex('yuki:l2:' + token, rec, left(rec)); return json(res, 400, { error: 'That code is not right. ' + (MAX_TRIES - rec.tries) + ' tries left.' }); }
  const user = await users.byId(rec.uid); await store.del('yuki:l2:' + token);   // a code works once
  if (!user) return json(res, 400, { error: 'That sign-in expired. Please sign in again.' });
  return signedIn(req, res, user);
};
H['login2-resend'] = async (req, res) => {
  const b = await readBody(req), token = String(b.token || '');
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return json(res, 400, { error: 'That sign-in expired. Please sign in again.' });
  if (await tooMany(res, 'yuki:rl:l2r:' + token, 3, 600, 'Please wait a few minutes before asking for another code.')) return;
  const rec = await store.get('yuki:l2:' + token), user = rec && rec.exp > Date.now() ? await users.byId(rec.uid) : null;
  if (!user || !user.email) return json(res, 400, { error: 'That sign-in expired. Please sign in again.' });
  const code = code6(); rec.ch = codeHash('login2', user.id, code); rec.tries = 0; rec.exp = Date.now() + 10 * 60 * 1000;
  await store.setex('yuki:l2:' + token, rec, 10 * 60 + 60);
  if (!(await sendMail(res, mail.loginMail(user.email, code)))) return;
  return json(res, 200, Object.assign({ ok: true }, dev() ? { devCode: code } : {}));
};
H.logout = async (req, res) => { res.setHeader('Set-Cookie', auth.clearCookie(req)); return json(res, 200, { ok: true }); };

/* ---------- forgot password: email a code, then choose a new password ---------- */
H.forgot = async (req, res) => {
  const b = await readBody(req), email = normEmail(b.email);
  if (!email) return json(res, 400, { error: 'Enter a valid email address.' });
  if (await tooMany(res, 'yuki:rl:forgot:ip:' + ip(req), 10, 3600)) return;
  if (!(await turnstile.verify(b.ts, ip(req)))) return json(res, 400, { error: 'Please complete the human check and try again.' });
  if (await tooMany(res, 'yuki:rl:mail:' + email, 5, 3600, 'We already sent several emails to that address. Try again in an hour.')) return;
  const user = await users.byEmail(email);
  let devCode;
  if (user) {
    const code = code6();
    await store.setex(K.reset(email), { ch: codeHash('reset', email, code), exp: Date.now() + CODE_TTL * 1000, tries: 0 }, CODE_TTL + 60);
    if (!(await sendMail(res, mail.resetMail(email, code)))) return;
    if (dev()) devCode = code;
  }
  return json(res, 200, Object.assign({ ok: true }, devCode ? { devCode } : {}));   // identical answer whether or not the account exists
};
H['forgot-resend'] = async (req, res) => {   // "send a new code" on the reset screen (the human check was already passed to get here)
  const b = await readBody(req), email = normEmail(b.email);
  if (!email) return json(res, 400, { error: 'Enter a valid email address.' });
  if (await tooMany(res, 'yuki:rl:resend:' + email, 3, 600, 'Please wait a few minutes before asking for another code.')) return;
  if (await tooMany(res, 'yuki:rl:mail:' + email, 5, 3600, 'We already sent several emails to that address. Try again in an hour.')) return;
  const rec = await store.get(K.reset(email)), user = rec && rec.exp > Date.now() ? await users.byEmail(email) : null;
  if (!user) return json(res, 200, { ok: true });   // nothing to resend: say nothing
  const code = code6(); rec.ch = codeHash('reset', email, code); rec.tries = 0; rec.exp = Date.now() + CODE_TTL * 1000;
  await store.setex(K.reset(email), rec, CODE_TTL + 60);
  if (!(await sendMail(res, mail.resetMail(email, code)))) return;
  return json(res, 200, Object.assign({ ok: true }, dev() ? { devCode: code } : {}));
};
H.reset = async (req, res) => {
  const b = await readBody(req), email = normEmail(b.email), code = String(b.code || '').replace(/\s/g, ''), pw = String(b.password || '');
  if (!email || !/^\d{6}$/.test(code)) return json(res, 400, { error: 'Enter the 6-digit code from the email.' });
  const pe = passError(pw, email); if (pe) return json(res, 400, { error: pe });
  if (await tooMany(res, 'yuki:rl:reset:' + email, 12, 900)) return;
  const rec = await store.get(K.reset(email));
  if (!rec || rec.exp < Date.now()) return json(res, 400, { error: 'That code has expired. Request a new one.' });
  if (rec.tries >= MAX_TRIES) { await store.del(K.reset(email)); return json(res, 429, { error: 'Too many wrong codes. Request a new one.' }); }
  if (!safeEq(codeHash('reset', email, code), rec.ch)) {
    rec.tries++; await store.setex(K.reset(email), rec, left(rec));
    return json(res, 400, { error: 'That code is not right. ' + (MAX_TRIES - rec.tries) + ' tries left.' });
  }
  const user = await users.byEmail(email);
  if (!user) return json(res, 400, { error: 'That code has expired. Request a new one.' });
  user.pass = await hashPassword(pw); user.sv++;   // bumping the version signs out every other device
  await users.update(user); await store.del(K.reset(email));
  await notify(user.email, 'Your Yuki Craft password was changed', ['The password for @' + user.username + ' was just reset, and every other device was signed out.']);
  return signedIn(req, res, user);
};

/* ---------- account (needs to be signed in) ---------- */
async function need(req, res) {
  const u = await auth.userFromReq(req);
  if (!u) { json(res, 401, { error: 'auth' }); return null; }
  return u;
}
H.password = async (req, res) => {
  const u = await need(req, res); if (!u) return;
  const b = await readBody(req), pw = String(b.password || '');
  if (await tooMany(res, 'yuki:rl:pw:' + u.id, 10, 900)) return;
  if (u.pass && !(await verifyPassword(String(b.current || ''), u.pass))) return json(res, 403, { error: 'Your current password is wrong.' });
  const pe = passError(pw, u.email, u.username); if (pe) return json(res, 400, { error: pe });
  u.pass = await hashPassword(pw); u.sv++; await users.update(u);
  await notify(u.email, 'Your Yuki Craft password was changed', ['The password for @' + u.username + ' was just changed, and your other devices were signed out.']);
  return signedIn(req, res, u);          // this device stays signed in, every other one is signed out
};
H['email-start'] = async (req, res) => {
  const u = await need(req, res); if (!u) return;
  const b = await readBody(req), email = normEmail(b.email);
  if (!email) return json(res, 400, { error: 'Enter a valid email address.' });
  if (email === u.email) return json(res, 400, { error: 'That is already your email address.' });
  if (u.pass && !(await verifyPassword(String(b.password || ''), u.pass))) return json(res, 403, { error: 'Your password is wrong.' });
  if (await tooMany(res, 'yuki:rl:em:' + u.id, 5, 3600, 'Too many tries. Please wait an hour.')) return;
  if (await tooMany(res, 'yuki:rl:mail:' + email, 5, 3600, 'We already sent several emails to that address. Try again in an hour.')) return;
  if (await users.byEmail(email)) {                 // already someone's: same answer, and they get a heads-up instead of a code
    if (!(await sendMail(res, mail.existsMail(email)))) return;
    return json(res, 200, { ok: true, email });
  }
  const code = code6();
  await store.setex('yuki:em:' + u.id, { email, ch: codeHash('email', u.id + '|' + email, code), exp: Date.now() + CODE_TTL * 1000, tries: 0 }, CODE_TTL + 60);
  if (!(await sendMail(res, mail.emailChangeMail(email, code)))) return;
  return json(res, 200, Object.assign({ ok: true, email }, dev() ? { devCode: code } : {}));
};
H['email-confirm'] = async (req, res) => {
  const u = await need(req, res); if (!u) return;
  const b = await readBody(req), code = String(b.code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return json(res, 400, { error: 'Enter the 6-digit code from the email.' });
  if (await tooMany(res, 'yuki:rl:emc:' + u.id, 12, 900)) return;
  const rec = await store.get('yuki:em:' + u.id);
  if (!rec || rec.exp < Date.now()) return json(res, 400, { error: 'That code has expired. Start again.' });
  if (rec.tries >= MAX_TRIES) { await store.del('yuki:em:' + u.id); return json(res, 429, { error: 'Too many wrong codes. Start again.' }); }
  if (!safeEq(codeHash('email', u.id + '|' + rec.email, code), rec.ch)) { rec.tries++; await store.setex('yuki:em:' + u.id, rec, left(rec)); return json(res, 400, { error: 'That code is not right. ' + (MAX_TRIES - rec.tries) + ' tries left.' }); }
  if (!(await store.setnx(K.email(rec.email), u.id))) return json(res, 409, { error: 'That address was just taken by another account.' });
  const old = u.email; if (old) await store.del(K.email(old));
  u.email = rec.email; await users.update(u); await store.del('yuki:em:' + u.id);
  if (old) await notify(old, 'Your Yuki Craft email was changed', ['The email for @' + u.username + ' was changed to ' + maskEmail(u.email) + '.']);
  return json(res, 200, { ok: true, user: users.pub(u) });
};
H['twofa-start'] = async (req, res) => {
  const u = await need(req, res); if (!u) return;
  const b = await readBody(req), enable = b.enable === true;
  if (!u.email) return json(res, 400, { error: 'Add an email address to your account first.' });
  if (enable === !!u.twofa) return json(res, 400, { error: enable ? 'Two-step sign-in is already on.' : 'Two-step sign-in is already off.' });
  if (u.pass && !(await verifyPassword(String(b.password || ''), u.pass))) return json(res, 403, { error: 'Your password is wrong.' });
  if (await tooMany(res, 'yuki:rl:tf:' + u.id, 6, 3600, 'Too many tries. Please wait an hour.')) return;
  const code = code6();
  await store.setex('yuki:tf:' + u.id, { enable, ch: codeHash('twofa', u.id, code), exp: Date.now() + CODE_TTL * 1000, tries: 0 }, CODE_TTL + 60);
  if (!(await sendMail(res, mail.twofaMail(u.email, code, enable)))) return;
  return json(res, 200, Object.assign({ ok: true, hint: maskEmail(u.email) }, dev() ? { devCode: code } : {}));
};
H['twofa-confirm'] = async (req, res) => {
  const u = await need(req, res); if (!u) return;
  const b = await readBody(req), code = String(b.code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return json(res, 400, { error: 'Enter the 6-digit code from the email.' });
  if (await tooMany(res, 'yuki:rl:tfc:' + u.id, 12, 900)) return;
  const rec = await store.get('yuki:tf:' + u.id);
  if (!rec || rec.exp < Date.now()) return json(res, 400, { error: 'That code has expired. Start again.' });
  if (rec.tries >= MAX_TRIES) { await store.del('yuki:tf:' + u.id); return json(res, 429, { error: 'Too many wrong codes. Start again.' }); }
  if (!safeEq(codeHash('twofa', u.id, code), rec.ch)) { rec.tries++; await store.setex('yuki:tf:' + u.id, rec, left(rec)); return json(res, 400, { error: 'That code is not right. ' + (MAX_TRIES - rec.tries) + ' tries left.' }); }
  u.twofa = !!rec.enable; await users.update(u); await store.del('yuki:tf:' + u.id);
  await notify(u.email, 'Two-step sign-in is now ' + (u.twofa ? 'on' : 'off'), ['Two-step sign-in for @' + u.username + ' was just turned ' + (u.twofa ? 'on' : 'off') + '.']);
  return json(res, 200, { ok: true, user: users.pub(u) });
};
H.export = async (req, res) => {          // "download my data": everything we hold about you, as one file
  const u = await need(req, res); if (!u) return;
  const d = await store.get(K.data(u.id));
  const out = { exportedAt: new Date().toISOString(), account: { username: u.username, email: u.email, createdAt: new Date(u.created).toISOString(), signInMethods: [u.pass ? 'password' : null, u.google ? 'google' : null].filter(Boolean), twoStepSignIn: !!u.twofa, acceptedTerms: u.terms || null }, calendar: d ? d.data : { v: 2, tasks: [], log: [], ach: {} } };
  res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Disposition', 'attachment; filename="yuki-craft-data.json"'); res.end(JSON.stringify(out, null, 2));
};
H['logout-all'] = async (req, res) => {
  const u = await need(req, res); if (!u) return;
  u.sv++; await users.update(u); res.setHeader('Set-Cookie', auth.clearCookie(req));
  return json(res, 200, { ok: true });
};
H.delete = async (req, res) => {
  const u = await need(req, res); if (!u) return;
  const b = await readBody(req);
  if (await tooMany(res, 'yuki:rl:del:' + u.id, 5, 900)) return;
  if (String(b.confirm || '') !== 'DELETE') return json(res, 400, { error: 'Type DELETE to confirm.' });
  if (u.pass && !(await verifyPassword(String(b.password || ''), u.pass))) return json(res, 403, { error: 'Your password is wrong.' });
  await users.remove(u); res.setHeader('Set-Cookie', auth.clearCookie(req));
  return json(res, 200, { ok: true });
};

/* ---------- sign in with Google (OAuth 2.0 authorization-code flow) ---------- */
const OAUTH = 'yuki_oauth';
H.google = async (req, res) => {
  if (!googleOn()) return redirect(res, '/?auth_error=google_off');
  const state = rand(24);
  const q = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: origin(req) + '/api/auth/google-callback', response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' });
  return redirect(res, 'https://accounts.google.com/o/oauth2/v2/auth?' + q, [auth.cookie(req, OAUTH, state, 600, '/api/auth')]);
};
function usernameFrom(email, name) {
  let base = String(email.split('@')[0] || name || 'player').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 14);
  if (base.length < 3) base = 'player';
  return base;
}
H['google-callback'] = async (req, res) => {
  const bad = why => redirect(res, '/?auth_error=' + why, [auth.cookie(req, OAUTH, '', 0, '/api/auth')]);
  if (!googleOn()) return bad('google_off');
  const qs = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);   // Vercel fills req.query even after the rewrite
  const q = { get: k => (qs[k] == null ? null : String(qs[k])) }, cookieState = auth.parseCookies(req)[OAUTH];
  if (q.get('error')) return bad('google_denied');
  if (!cookieState || !q.get('state') || !safeEq(q.get('state'), cookieState) || !q.get('code')) return bad('google_state');
  let tok;
  try {
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: q.get('code'), client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: origin(req) + '/api/auth/google-callback', grant_type: 'authorization_code' }) });
    tok = await r.json(); if (!r.ok || !tok.id_token) return bad('google_failed');
  } catch (e) { return bad('google_failed'); }
  // The id_token came straight from Google over HTTPS, so reading its claims is enough; we still check who it is for.
  let c;
  try { c = JSON.parse(Buffer.from(tok.id_token.split('.')[1], 'base64url').toString('utf8')); } catch (e) { return bad('google_failed'); }
  const issOk = c.iss === 'https://accounts.google.com' || c.iss === 'accounts.google.com';
  if (!issOk || c.aud !== process.env.GOOGLE_CLIENT_ID || !c.exp || c.exp < Date.now() / 1000 || !c.sub || !c.email || c.email_verified !== true) return bad('google_failed');
  const email = normEmail(c.email); if (!email) return bad('google_failed');

  let user = await users.byGoogle(c.sub);
  if (!user) {
    const byMail = await users.byEmail(email);
    if (byMail) {                       // same verified email: connect Google to the existing account
      if (!byMail.google) { byMail.google = c.sub; await users.update(byMail); await store.setnx(K.google(c.sub), byMail.id); }
      user = byMail;
    } else {                            // brand new account, already verified by Google, no password yet
      const base = usernameFrom(email, c.name);
      for (let i = 0; i < 12 && !user; i++) {
        const name = i === 0 ? base : base + String(Math.floor(Math.random() * 9000) + 1000);
        try { user = await users.create({ email, username: name, pass: null, google: c.sub, terms: { v: TERMS_V, t: Date.now(), via: 'google' } }); }
        catch (e) { if (e.code === 'name-taken') continue; if (e.code === 'email-taken' || e.code === 'google-taken') { user = (await users.byGoogle(c.sub)) || (await users.byEmail(email)); break; } throw e; }
      }
      if (!user) return bad('google_failed');
    }
  }
  return redirect(res, '/', [auth.sessionCookie(req, user), auth.cookie(req, OAUTH, '', 0, '/api/auth')]);
};

const GETS = new Set(['config', 'me', 'google', 'google-callback', 'export']);
function actionOf(req) {
  if (req.query && req.query.action) return String(req.query.action);
  const p = new URL(req.url, 'http://x').pathname.split('/').filter(Boolean);
  return p[p.length - 1] === 'auth' ? '' : p[p.length - 1];
}

module.exports = async (req, res) => {
  const action = actionOf(req), fn = Object.prototype.hasOwnProperty.call(H, action) ? H[action] : null;
  if (!fn) return json(res, 404, { error: 'not-found' });
  if (GETS.has(action)) { if (req.method !== 'GET') return json(res, 405, { error: 'method' }); }
  else { if (req.method !== 'POST') return json(res, 405, { error: 'method' }); if (!sameApp(req)) return json(res, 400, { error: 'bad-request' }); }
  try { return await fn(req, res); }
  catch (e) {
    const m = String((e && e.message) || e);
    if (/SESSION_SECRET/.test(m)) return json(res, 500, { error: 'Server setup is incomplete: SESSION_SECRET is missing. (Server owner: open /api/auth/config.)' });
    if (/no-store|store \d|fetch failed/.test(m)) return json(res, 503, { error: 'The database is not connected yet. (Server owner: open /api/auth/config.)' });
    console.error('auth error:', e);
    return json(res, 500, { error: 'Something went wrong. Please try again.' });
  }
};
