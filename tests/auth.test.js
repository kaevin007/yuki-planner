// Runs the whole account system against a temporary database. No network, no packages: `npm test`.
// Google's servers are replaced by a fake so the sign-in flow can be tested too.
const os = require('os'), fs = require('fs'), path = require('path'), assert = require('assert');
process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), 'yuki-test-')));          // fresh .data.json
Object.assign(process.env, { SESSION_SECRET: 'test-secret-test-secret-123456', GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'csecret', APP_URL: 'http://localhost:3999' });
delete process.env.VERCEL; delete process.env.RESEND_API_KEY; delete process.env.BREVO_API_KEY; delete process.env.EMAIL_PROVIDER;
const realFetch = global.fetch;
let googleClaims = null;
global.fetch = async (url, opt) => {                                           // fake Google
  if (String(url).includes('oauth2.googleapis.com/token')) {
    const id = 'x.' + Buffer.from(JSON.stringify(googleClaims)).toString('base64url') + '.y';
    return { ok: !!googleClaims, json: async () => ({ id_token: id }) };
  }
  if (String(url).includes('turnstile/v0/siteverify')) { const ok = new URLSearchParams(String(opt.body)).get('response') === 'good-token'; return { ok: true, json: async () => ({ success: ok }) }; }
  return realFetch(url, opt);
};
const quiet = console.log; console.log = () => {};                              // hide the "email" the dev mailer prints
const server = require('../dev-server');

let n = 0, bad = 0;
const t = async (name, fn) => { try { await fn(); n++; quiet('  ok   ' + name); } catch (e) { bad++; quiet('  FAIL ' + name + '\n       ' + (e.message || e)); } };
function jar() {
  const c = {}, ipAddr = '10.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250);   // each simulated device has its own address
  return {
    c, ip: ipAddr,
    eat(res) { (res.headers.getSetCookie ? res.headers.getSetCookie() : []).forEach(s => { const [kv] = s.split(';'), i = kv.indexOf('='), k = kv.slice(0, i), v = kv.slice(i + 1); if (/Max-Age=0/i.test(s) || !v) delete c[k]; else c[k] = v; }); },
    header() { return Object.entries(c).map(([k, v]) => k + '=' + v).join('; '); }
  };
}
let base;
async function call(j, method, p, body, extra) {
  const res = await fetch(base + p, { method, redirect: 'manual', headers: Object.assign({ 'content-type': 'application/json', 'x-app': '1', cookie: j.header(), 'x-forwarded-for': j.ip }, extra || {}), body: body ? JSON.stringify(body) : undefined });
  j.eat(res); let data = {}; try { data = await res.json(); } catch (e) {}
  return { status: res.status, data, res };
}
const post = (j, p, b, x) => call(j, 'POST', '/api/auth/' + p, p === 'register' && b && b.agree === undefined ? Object.assign({ agree: true }, b) : (b || {}), x), get = (j, p) => call(j, 'GET', '/api/auth/' + p);

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port;
  const A = jar(), B = jar(), A2 = jar(), G = jar(), anon = jar();
  let codeA;

  quiet('\nSign up');
  await t('config says Google is on and we are in dev mode', async () => { const r = await get(anon, 'config'); assert.deepStrictEqual([r.data.google, r.data.dev], [true, true]); });
  await t('rejects a bad email, bad username and weak password', async () => {
    assert.strictEqual((await post(anon, 'register', { email: 'nope', username: 'alice', password: 'longenough1' })).status, 400);
    assert.strictEqual((await post(anon, 'register', { email: 'a@x.io', username: 'a!', password: 'longenough1' })).status, 400);
    assert.strictEqual((await post(anon, 'register', { email: 'a@x.io', username: 'alice', password: 'password' })).status, 400);
  });
  await t('refuses requests without the x-app header (CSRF guard)', async () => {
    const res = await fetch(base + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); assert.strictEqual(res.status, 400);
  });
  await t('sign-up needs the Terms / age box ticked', async () => assert.strictEqual((await post(anon, 'register', { email: 'zed@example.com', username: 'zed', password: 'zeds long pass 4', agree: false })).status, 400));
  await t('register sends a code and creates NO account yet', async () => {
    const r = await post(A, 'register', { email: 'Alice@Example.com', username: 'Alice', password: 'correct horse 1' });
    assert.strictEqual(r.status, 200); assert.ok(/^\d{6}$/.test(r.data.devCode)); codeA = r.data.devCode;
    assert.strictEqual((await get(A, 'me')).status, 401);
    assert.strictEqual((await post(anon, 'login', { identifier: 'alice', password: 'correct horse 1' })).status, 401);
  });
  await t('a wrong code is rejected and counted', async () => { const r = await post(A, 'verify', { email: 'alice@example.com', code: codeA === '000000' ? '111111' : '000000' }); assert.strictEqual(r.status, 400); assert.ok(/4 tries left/.test(r.data.error)); });
  await t('the right code creates the account and signs you in', async () => {
    const r = await post(A, 'verify', { email: 'alice@example.com', code: codeA }); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.user.username, 'alice');
    assert.ok(A.c.yuki_session); assert.strictEqual((await get(A, 'me')).data.user.email, 'alice@example.com');
  });
  await t('a used code cannot be used again', async () => assert.strictEqual((await post(anon, 'verify', { email: 'alice@example.com', code: codeA })).status, 400));
  await t('the username is now taken', async () => assert.strictEqual((await post(anon, 'register', { email: 'bob@example.com', username: 'ALICE', password: 'another pass 9' })).status, 409));
  await t('registering an existing email looks identical (no account enumeration) and gives no code', async () => {
    const r = await post(anon, 'register', { email: 'alice@example.com', username: 'alice2', password: 'another pass 9' }); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.devCode, undefined);
  });
  await t('five wrong codes burn the code', async () => {
    const r0 = await post(B, 'register', { email: 'bob@example.com', username: 'bob', password: 'bobs password 7' }); const real = r0.data.devCode, wrong = real === '123456' ? '654321' : '123456';
    for (let i = 0; i < 5; i++) await post(B, 'verify', { email: 'bob@example.com', code: wrong });
    const r = await post(B, 'verify', { email: 'bob@example.com', code: real }); assert.strictEqual(r.status, 429);
    const r2 = await post(B, 'resend', { email: 'bob@example.com' }); assert.strictEqual(r2.status, 200);   // nothing pending now: generic answer
    const r3 = await post(B, 'register', { email: 'bob@example.com', username: 'bob', password: 'bobs password 7' });
    assert.strictEqual((await post(B, 'verify', { email: 'bob@example.com', code: r3.data.devCode })).status, 200);
  });

  quiet('\nSign in');
  await t('login works with username and with email, case-insensitive', async () => {
    assert.strictEqual((await post(A2, 'login', { identifier: 'ALICE', password: 'correct horse 1' })).status, 200);
    assert.strictEqual((await post(jar(), 'login', { identifier: 'Alice@Example.com', password: 'correct horse 1' })).status, 200);
  });
  await t('wrong password and unknown user give the same answer', async () => {
    const a = await post(jar(), 'login', { identifier: 'alice', password: 'nope nope nope' }), b = await post(jar(), 'login', { identifier: 'ghost', password: 'nope nope nope' });
    assert.strictEqual(a.status, 401); assert.deepStrictEqual(a.data, b.data);
  });
  await t('repeated wrong passwords lock that account for a while, a correct one resets the count', async () => {
    for (let i = 0; i < 3; i++) await post(jar(), 'login', { identifier: 'bob', password: 'wrongwrong' + i });
    assert.strictEqual((await post(jar(), 'login', { identifier: 'bob', password: 'bobs password 7' })).status, 200);   // resets
    for (let i = 0; i < 8; i++) await post(jar(), 'login', { identifier: 'carol', password: 'wrongwrong' + i });
    assert.strictEqual((await post(jar(), 'login', { identifier: 'carol', password: 'anything' })).status, 429);
  });

  quiet('\nTask data is private per account');
  await t('each account only sees its own tasks', async () => {
    const put = await call(A, 'PUT', '/api/data', { rev: 0, data: { v: 2, tasks: [{ id: 't1', title: 'alice task', notes: '' }], log: [], ach: { first: 123 } } }); assert.strictEqual(put.status, 200);
    const a = await call(A, 'GET', '/api/data'), b = await call(B, 'GET', '/api/data'), n = await call(anon, 'GET', '/api/data');
    assert.strictEqual(a.data.data.tasks[0].title, 'alice task'); assert.strictEqual(a.data.data.ach.first, 123);
    assert.strictEqual(b.data.data.tasks.length, 0); assert.strictEqual(n.status, 401);
  });

  quiet('\nForgot password');
  await t('forgot answers the same for unknown emails', async () => {
    const r = await post(anon, 'forgot', { email: 'nobody@example.com' }); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.devCode, undefined);
  });
  let resetCode;
  await t('forgot sends a code to a real account', async () => { const r = await post(anon, 'forgot', { email: 'alice@example.com' }); assert.ok(/^\d{6}$/.test(r.data.devCode)); resetCode = r.data.devCode; });
  await t('"send a new code" on the reset screen gives a fresh working code', async () => {
    const r = await post(anon, 'forgot-resend', { email: 'alice@example.com' }); assert.strictEqual(r.status, 200); assert.ok(/^\d{6}$/.test(r.data.devCode)); resetCode = r.data.devCode;
    assert.strictEqual((await post(anon, 'forgot-resend', { email: 'nobody@example.com' })).data.devCode, undefined);
  });
  await t('reset rejects a wrong code and a weak password', async () => {
    assert.strictEqual((await post(anon, 'reset', { email: 'alice@example.com', code: resetCode === '000000' ? '111111' : '000000', password: 'brand new pass 2' })).status, 400);
    assert.strictEqual((await post(anon, 'reset', { email: 'alice@example.com', code: resetCode, password: 'short' })).status, 400);
  });
  await t('reset sets the new password, signs in, and signs out every other device', async () => {
    assert.strictEqual((await get(A, 'me')).status, 200);
    const r = await post(anon, 'reset', { email: 'alice@example.com', code: resetCode, password: 'brand new pass 2' }); assert.strictEqual(r.status, 200);
    assert.strictEqual((await get(A, 'me')).status, 401);        // old cookie no longer valid
    assert.strictEqual((await get(anon, 'me')).status, 200);     // the device that reset is signed in
    assert.strictEqual((await post(jar(), 'login', { identifier: 'alice', password: 'correct horse 1' })).status, 401);
    assert.strictEqual((await post(A, 'login', { identifier: 'alice', password: 'brand new pass 2' })).status, 200);
    assert.strictEqual((await call(A, 'GET', '/api/data')).data.data.tasks[0].title, 'alice task');   // data survived
  });
  await t('a reset code only works once', async () => assert.strictEqual((await post(jar(), 'reset', { email: 'alice@example.com', code: resetCode, password: 'yet another 33' })).status, 400));

  quiet('\nAccount settings');
  await t('changing the password needs the current one and signs out other devices', async () => {
    const other = jar(); await post(other, 'login', { identifier: 'alice', password: 'brand new pass 2' });
    assert.strictEqual((await post(A, 'password', { current: 'wrong', password: 'third pass word 4' })).status, 403);
    assert.strictEqual((await post(A, 'password', { current: 'brand new pass 2', password: 'third pass word 4' })).status, 200);
    assert.strictEqual((await get(A, 'me')).status, 200); assert.strictEqual((await get(other, 'me')).status, 401);
  });
  await t('"sign out everywhere" kills every session', async () => {
    const s2 = jar(); await post(s2, 'login', { identifier: 'alice', password: 'third pass word 4' });
    assert.strictEqual((await post(A, 'logout-all')).status, 200); assert.strictEqual((await get(s2, 'me')).status, 401); assert.strictEqual((await get(A, 'me')).status, 401);
    await post(A, 'login', { identifier: 'alice', password: 'third pass word 4' });
  });

  quiet('\nSign in with Google');
  await t('start redirects to Google with a state cookie', async () => {
    const r = await get(G, 'google'); assert.strictEqual(r.status, 302);
    const loc = new URL(r.res.headers.get('location')); assert.strictEqual(loc.host, 'accounts.google.com'); assert.strictEqual(loc.searchParams.get('redirect_uri'), 'http://localhost:3999/api/auth/google-callback');
    assert.strictEqual(loc.searchParams.get('state'), G.c.yuki_oauth);
  });
  const claims = (o) => Object.assign({ iss: 'https://accounts.google.com', aud: 'cid', exp: Math.floor(Date.now() / 1000) + 600, sub: 'g-123', email: 'gina@gmail.com', email_verified: true, name: 'Gina' }, o);
  await t('a wrong state is refused', async () => { const r = await call(G, 'GET', '/api/auth/google-callback?code=abc&state=forged'); assert.ok(/auth_error=google_state/.test(r.res.headers.get('location'))); });
  await t('a valid callback creates a verified account with no password and signs in', async () => {
    googleClaims = claims(); await get(G, 'google');
    const r = await call(G, 'GET', '/api/auth/google-callback?code=abc&state=' + G.c.yuki_oauth); assert.strictEqual(r.res.headers.get('location'), '/');
    const me = await get(G, 'me'); assert.strictEqual(me.data.user.email, 'gina@gmail.com'); assert.strictEqual(me.data.user.hasPassword, false); assert.strictEqual(me.data.user.google, true);
  });
  await t('signing in with Google again finds the same account', async () => {
    const G2 = jar(); await get(G2, 'google'); await call(G2, 'GET', '/api/auth/google-callback?code=abc&state=' + G2.c.yuki_oauth);
    assert.strictEqual((await get(G2, 'me')).data.user.id, (await get(G, 'me')).data.user.id);
  });
  await t('an id_token for another app or with an unverified email is refused', async () => {
    for (const bad of [{ aud: 'other' }, { email_verified: false }, { exp: 1 }]) {
      googleClaims = claims(Object.assign({ sub: 'g-evil', email: 'evil@gmail.com' }, bad)); const J = jar(); await get(J, 'google');
      const r = await call(J, 'GET', '/api/auth/google-callback?code=abc&state=' + J.c.yuki_oauth); assert.ok(/auth_error=google_failed/.test(r.res.headers.get('location'))); assert.strictEqual((await get(J, 'me')).status, 401);
    }
  });
  await t('Google with the email of an existing password account links to it (same person, same data)', async () => {
    googleClaims = claims({ sub: 'g-alice', email: 'alice@example.com' }); const J = jar(); await get(J, 'google'); await call(J, 'GET', '/api/auth/google-callback?code=abc&state=' + J.c.yuki_oauth);
    const me = await get(J, 'me'); assert.strictEqual(me.data.user.username, 'alice'); assert.strictEqual(me.data.user.google, true);
    assert.strictEqual((await call(J, 'GET', '/api/data')).data.data.tasks[0].title, 'alice task');
  });
  await t('a Google-only user can set a password with "forgot password"', async () => {
    const f = await post(anon, 'forgot', { email: 'gina@gmail.com' }); const r = await post(jar(), 'reset', { email: 'gina@gmail.com', code: f.data.devCode, password: 'ginas new pass 5' }); assert.strictEqual(r.status, 200);
    assert.strictEqual((await post(jar(), 'login', { identifier: 'gina', password: 'ginas new pass 5' })).status, 200);
  });

  quiet('\nDelete account');
  await t('needs DELETE and the password, then removes everything', async () => {
    assert.strictEqual((await post(B, 'delete', { confirm: 'nope', password: 'bobs password 7' })).status, 400);
    assert.strictEqual((await post(B, 'delete', { confirm: 'DELETE', password: 'wrong' })).status, 403);
    assert.strictEqual((await post(B, 'delete', { confirm: 'DELETE', password: 'bobs password 7' })).status, 200);
    assert.strictEqual((await get(B, 'me')).status, 401); assert.strictEqual((await post(jar(), 'login', { identifier: 'bob', password: 'bobs password 7' })).status, 401);
    const r = await post(jar(), 'register', { email: 'bob@example.com', username: 'bob', password: 'bobs password 7' }); assert.strictEqual(r.status, 200);   // the name and email are free again
  });

  quiet('\nEmail over SMTP (a fake mail server stands in for Gmail)');
  const net = require('net'), mails = [];
  const smtp = await new Promise(r => { const sv = net.createServer(sock => {
    let st = 'cmd', data = '', buf = ''; sock.write('220 fake ready\r\n');
    const line = l => {
      if (st === 'data') { if (l === '.') { mails.push(data); data = ''; st = 'cmd'; sock.write('250 queued\r\n'); } else data += l.replace(/^\.\./, '.') + '\n'; return; }
      if (st === 'user') { st = 'pass'; return sock.write('334 UGFzc3dvcmQ6\r\n'); }
      if (st === 'pass') { st = 'cmd'; return sock.write(l === Buffer.from('app-pass-1234').toString('base64') ? '235 ok\r\n' : '535 bad credentials\r\n'); }
      if (/^EHLO/.test(l)) sock.write('250 hi\r\n'); else if (/^AUTH LOGIN/.test(l)) { st = 'user'; sock.write('334 VXNlcm5hbWU6\r\n'); }
      else if (/^(MAIL FROM|RCPT TO)/.test(l)) sock.write('250 ok\r\n'); else if (/^DATA/.test(l)) { st = 'data'; sock.write('354 go\r\n'); } else if (/^QUIT/.test(l)) { sock.write('221 bye\r\n'); sock.end(); } else sock.write('500 ?\r\n');
    };
    sock.on('data', d => { buf += d.toString(); let i; while ((i = buf.indexOf('\r\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); line(l); } });
  }); sv.listen(0, '127.0.0.1', () => r(sv)); });
  Object.assign(process.env, { SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.address().port), SMTP_SECURE: 'false', SMTP_USER: 'owner@gmail.com', SMTP_PASS: 'app-pass-1234' });
  const codeFromMail = m => { const part = /Content-Type: text\/plain[^\n]*\n[^\n]*\n\n([\s\S]*?)--yuki/.exec(m)[1].replace(/\s/g, ''); return /\b(\d{6})\b/.exec(Buffer.from(part, 'base64').toString('utf8'))[1]; };
  await t('a sign-up code is delivered by SMTP and works (no code leaks into the response)', async () => {
    const r = await post(jar(), 'register', { email: 'dave@example.com', username: 'dave', password: 'daves long pass 3' }); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.devCode, undefined);
    assert.strictEqual(mails.length, 1); assert.ok(/To: <dave@example.com>/.test(mails[0])); assert.ok(/From: .*<owner@gmail.com>/.test(mails[0]));
    const j = jar(); assert.strictEqual((await post(j, 'verify', { email: 'dave@example.com', code: codeFromMail(mails[0]) })).status, 200); assert.strictEqual((await get(j, 'me')).data.user.username, 'dave');
  });
  await t('a wrong mail password is reported as a sending problem, not a crash', async () => {
    process.env.SMTP_PASS = 'wrong'; const r = await post(jar(), 'register', { email: 'erin@example.com', username: 'erin', password: 'erins long pass 3' }); assert.strictEqual(r.status, 502); process.env.SMTP_PASS = 'app-pass-1234';
  });
  smtp.close(); ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS'].forEach(k => delete process.env[k]);

  quiet('\nOld single-user login (from the first version)');
  const store = require('../lib/store'), { hashPassword } = require('../lib/secure');
  process.env.APP_USER = 'Ichiraku'; process.env.APP_PASS_HASH = await hashPassword('old-env-password-1');
  await store.set('yuki:data:Ichiraku', { rev: 3, data: { v: 2, tasks: [{ id: 'old1', title: 'task from the old version', notes: '' }], log: [] } });
  await t('nobody can register the old username before its owner signs in', async () => assert.strictEqual((await post(jar(), 'register', { email: 'x@example.com', username: 'ichiraku', password: 'sneaky long pass 1' })).status, 409));
  const O = jar();
  await t('the old username and password sign in, and tasks come along', async () => {
    assert.strictEqual((await post(jar(), 'login', { identifier: 'ichiraku', password: 'wrong' })).status, 401);
    const r = await post(O, 'login', { identifier: 'Ichiraku', password: 'old-env-password-1' }); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.user.username, 'ichiraku'); assert.strictEqual(r.data.user.email, null);
    assert.strictEqual((await call(O, 'GET', '/api/data')).data.data.tasks[0].title, 'task from the old version');
  });
  await t('it is a normal account afterwards (works again, and with the env vars removed)', async () => {
    assert.strictEqual((await post(jar(), 'login', { identifier: 'ichiraku', password: 'old-env-password-1' })).status, 200);
    delete process.env.APP_USER; delete process.env.APP_PASS_HASH;
    assert.strictEqual((await post(jar(), 'login', { identifier: 'ichiraku', password: 'old-env-password-1' })).status, 200);
    assert.strictEqual((await post(jar(), 'login', { identifier: 'ichiraku', password: 'nope nope nope' })).status, 401);
  });

  quiet('\nSetup report');
  await t('/api/auth/config tells the owner what is missing on a live site', async () => {
    process.env.VERCEL = '1'; const r = await get(jar(), 'config'); delete process.env.VERCEL;
    const codes = r.data.problems.map(p => p.code); assert.ok(codes.includes('mail') && codes.includes('db'), codes.join());
    const ok = await get(jar(), 'config'); assert.deepStrictEqual(ok.data.problems, []);
  });

  quiet('\nHuman check (Cloudflare Turnstile)');
  await t('with the keys set, sign-up and forgot-password need a valid token', async () => {
    Object.assign(process.env, { TURNSTILE_SITE_KEY: 'site', TURNSTILE_SECRET: 'sec' });
    assert.strictEqual((await get(jar(), 'config')).data.turnstile, 'site');
    const body = { email: 'tina@example.com', username: 'tina', password: 'tinas long pass 8' };
    assert.strictEqual((await post(jar(), 'register', body)).status, 400);
    assert.strictEqual((await post(jar(), 'register', Object.assign({ ts: 'bad-token' }, body))).status, 400);
    assert.strictEqual((await post(jar(), 'register', Object.assign({ ts: 'good-token' }, body))).status, 200);
    assert.strictEqual((await post(jar(), 'forgot', { email: 'tina@example.com' })).status, 400);
    assert.strictEqual((await post(jar(), 'forgot', { email: 'tina@example.com', ts: 'good-token' })).status, 200);
    delete process.env.TURNSTILE_SITE_KEY; delete process.env.TURNSTILE_SECRET;
    assert.strictEqual((await get(jar(), 'config')).data.turnstile, null);
  });

  quiet('\nChange email');
  async function signup(email, name, pw) { const j = jar(), r = await post(j, 'register', { email, username: name, password: pw }); await post(j, 'verify', { email, code: r.data.devCode }); return j; }
  const F = await signup('frank@example.com', 'frank', 'franks long pass 6');
  await t('needs your password, then a code sent to the NEW address', async () => {
    assert.strictEqual((await post(F, 'email-start', { email: 'frank2@example.com', password: 'wrong' })).status, 403);
    assert.strictEqual((await post(F, 'email-start', { email: 'nope', password: 'franks long pass 6' })).status, 400);
    const r = await post(F, 'email-start', { email: 'frank2@example.com', password: 'franks long pass 6' }); assert.strictEqual(r.status, 200); assert.ok(/^\d{6}$/.test(r.data.devCode));
    assert.strictEqual((await post(F, 'email-confirm', { code: r.data.devCode === '000000' ? '111111' : '000000' })).status, 400);
    const ok = await post(F, 'email-confirm', { code: r.data.devCode }); assert.strictEqual(ok.status, 200); assert.strictEqual(ok.data.user.email, 'frank2@example.com');
  });
  await t('the new address signs in, the old one is free again', async () => {
    assert.strictEqual((await post(jar(), 'login', { identifier: 'frank2@example.com', password: 'franks long pass 6' })).status, 200);
    assert.strictEqual((await post(jar(), 'login', { identifier: 'frank@example.com', password: 'franks long pass 6' })).status, 401);
    assert.strictEqual((await post(jar(), 'register', { email: 'frank@example.com', username: 'frank_b', password: 'franks long pass 6' })).data.devCode.length, 6);
  });
  await t('an address that belongs to someone else gets no code and the same answer', async () => {
    const r = await post(F, 'email-start', { email: 'alice@example.com', password: 'franks long pass 6' }); assert.strictEqual(r.status, 200); assert.strictEqual(r.data.devCode, undefined);
    assert.strictEqual((await post(F, 'email-confirm', { code: '123456' })).status, 400);
  });
  await t('your old account (no email yet) can add one, and then use forgot password', async () => {
    const r = await post(O, 'email-start', { email: 'ichi@example.com', password: 'old-env-password-1' }); assert.strictEqual(r.status, 200);
    assert.strictEqual((await post(O, 'email-confirm', { code: r.data.devCode })).data.user.email, 'ichi@example.com');
    assert.ok((await post(jar(), 'forgot', { email: 'ichi@example.com' })).data.devCode);
  });

  quiet('\nTwo-step sign-in (email code)');
  let tfTok, tfCode;
  await t('turning it on needs the password and a code from your email', async () => {
    assert.strictEqual((await post(F, 'twofa-start', { enable: true, password: 'wrong' })).status, 403);
    const r = await post(F, 'twofa-start', { enable: true, password: 'franks long pass 6' }); assert.strictEqual(r.status, 200);
    assert.strictEqual((await post(F, 'twofa-confirm', { code: r.data.devCode === '000000' ? '111111' : '000000' })).status, 400);
    assert.strictEqual((await post(F, 'twofa-confirm', { code: r.data.devCode })).data.user.twofa, true);
  });
  await t('then a correct password alone no longer signs you in', async () => {
    const L = jar(), r = await post(L, 'login', { identifier: 'frank', password: 'franks long pass 6' });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.data.step, '2fa'); assert.ok(r.data.hint.includes('***')); assert.strictEqual(L.c.yuki_session, undefined); assert.strictEqual((await get(L, 'me')).status, 401);
    tfTok = r.data.token; tfCode = r.data.devCode;
  });
  await t('a wrong code fails, the right one signs in, and it works only once', async () => {
    const L = jar();
    assert.strictEqual((await post(L, 'login2', { token: tfTok, code: tfCode === '000000' ? '111111' : '000000' })).status, 400);
    assert.strictEqual((await post(L, 'login2', { token: tfTok, code: tfCode })).status, 200); assert.strictEqual((await get(L, 'me')).data.user.username, 'frank');
    assert.strictEqual((await post(jar(), 'login2', { token: tfTok, code: tfCode })).status, 400);
    assert.strictEqual((await post(jar(), 'login2', { token: 'x'.repeat(30), code: '123456' })).status, 400);
  });
  await t('five wrong codes cancel that sign-in, and "send again" gives a fresh code', async () => {
    const r = await post(jar(), 'login', { identifier: 'frank', password: 'franks long pass 6' }), wrong = r.data.devCode === '123456' ? '654321' : '123456';
    for (let i = 0; i < 5; i++) await post(jar(), 'login2', { token: r.data.token, code: wrong });
    assert.strictEqual((await post(jar(), 'login2', { token: r.data.token, code: r.data.devCode })).status, 429);
    const r2 = await post(jar(), 'login', { identifier: 'frank', password: 'franks long pass 6' }), re = await post(jar(), 'login2-resend', { token: r2.data.token });
    assert.strictEqual(re.status, 200); assert.notStrictEqual(re.data.devCode, undefined);
    const L = jar(); assert.strictEqual((await post(L, 'login2', { token: r2.data.token, code: re.data.devCode })).status, 200);
  });
  await t('turning it off also needs a code, then password-only sign-in works again', async () => {
    const r = await post(F, 'twofa-start', { enable: false, password: 'franks long pass 6' }); assert.strictEqual(r.status, 200);
    assert.strictEqual((await post(F, 'twofa-confirm', { code: r.data.devCode })).data.user.twofa, false);
    const L = jar(); assert.strictEqual((await post(L, 'login', { identifier: 'frank', password: 'franks long pass 6' })).data.step, undefined); assert.strictEqual((await get(L, 'me')).status, 200);
  });
  await t('without the password nobody can switch it on or off for you (even with your session)', async () => {
    assert.strictEqual((await post(F, 'twofa-start', { enable: true })).status, 403);
    assert.strictEqual((await post(jar(), 'twofa-start', { enable: true, password: 'x' })).status, 401);   // not signed in at all
  });

  quiet('\nDownload my data');
  await t('export returns only your own data, as a download', async () => {
    await call(F, 'PUT', '/api/data', { rev: 0, data: { v: 2, tasks: [{ id: 'f1', title: 'frank task', notes: '' }], log: [], ach: { first: 1 } } });
    const r = await get(F, 'export'); assert.strictEqual(r.status, 200); assert.ok(/attachment/.test(r.res.headers.get('content-disposition')));
    assert.strictEqual(r.data.account.username, 'frank'); assert.strictEqual(r.data.calendar.tasks[0].title, 'frank task'); assert.strictEqual(JSON.stringify(r.data).includes('alice task'), false);
    assert.ok(!JSON.stringify(r.data).includes('scrypt$'));                                   // never the password hash
    assert.strictEqual((await get(jar(), 'export')).status, 401);
  });

  server.close();
  quiet('\n' + n + ' passed, ' + bad + ' failed\n');
  process.exit(bad ? 1 : 0);
})().catch(e => { quiet(e); process.exit(1); });
