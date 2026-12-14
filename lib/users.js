// Users live in the database under a random id. Separate small keys point at that id so we can look
// someone up by email, username or Google account, and so "set only if absent" can stop duplicates.
const store = require('./store');
const { rand } = require('./secure');

const K = {
  user: id => 'yuki:u:' + id, email: e => 'yuki:ue:' + e, name: n => 'yuki:un:' + n, google: s => 'yuki:ug:' + s,
  data: id => 'yuki:data:' + id, pend: e => 'yuki:pend:' + e, reset: e => 'yuki:reset:' + e
};

async function byId(id) { return id ? store.get(K.user(id)) : null; }
async function viaIndex(key) { const id = await store.get(key); return id ? byId(id) : null; }
const byEmail = e => viaIndex(K.email(e));
const byName = n => viaIndex(K.name(n));
const byGoogle = s => viaIndex(K.google(s));
async function byLogin(who) { who = String(who || '').trim().toLowerCase(); return who.indexOf('@') > 0 ? byEmail(who) : byName(who); }

// Claims the email, username (and Google id) first; if any is already taken, nothing is created.
async function create({ email, username, pass, google, legacy, terms }) {
  const id = rand(12), claimed = [];
  try {
    if (email) { if (!(await store.setnx(K.email(email), id))) { const e = new Error('email-taken'); e.code = 'email-taken'; throw e; } claimed.push(K.email(email)); }
    if (!(await store.setnx(K.name(username), id))) { const e = new Error('name-taken'); e.code = 'name-taken'; throw e; } claimed.push(K.name(username));
    if (google) { if (!(await store.setnx(K.google(google), id))) { const e = new Error('google-taken'); e.code = 'google-taken'; throw e; } claimed.push(K.google(google)); }
  } catch (e) { for (const k of claimed) await store.del(k).catch(() => {}); throw e; }
  const user = { id, email: email || null, username, pass: pass || null, google: google || null, legacy: !!legacy, twofa: false, terms: terms || null, sv: 1, created: Date.now() };
  await store.set(K.user(id), user);
  return user;
}
async function update(user) { await store.set(K.user(user.id), user); return user; }
async function remove(user) {
  await store.del(K.data(user.id)); if (user.email) await store.del(K.email(user.email)); await store.del(K.name(user.username));
  if (user.google) await store.del(K.google(user.google));
  await store.del(K.user(user.id));
}
function pub(u) { return { id: u.id, email: u.email || null, username: u.username, hasPassword: !!u.pass, google: !!u.google, twofa: !!u.twofa, created: u.created }; }

module.exports = { K, byId, byEmail, byName, byGoogle, byLogin, create, update, remove, pub };
