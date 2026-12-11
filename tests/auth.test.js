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
const post = (j, p, b, x) => call(j, 'POST', '/api/auth/' + p, b || {}, x), get = (j, p) => call(j, 'GET', '/api/auth/' + p);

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

  server.close();
  quiet('\n' + n + ' passed, ' + bad + ' failed\n');
  process.exit(bad ? 1 : 0);
})().catch(e => { quiet(e); process.exit(1); });
