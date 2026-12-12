// The first version of Yuki Craft had ONE login, set with the APP_USER and APP_PASS_HASH environment variables.
// If those are still set, that login keeps working: the first time it is used, it becomes a normal account
// (same username, same password) and the old tasks are copied into it. After that it is just an account.
const store = require('./store');
const users = require('./users');
const { verifyPassword } = require('./secure');
const { normEmail } = require('./validate');

const on = () => !!(process.env.APP_USER && process.env.APP_PASS_HASH);
const oldName = () => String(process.env.APP_USER || '').trim().toLowerCase();
function newName() {                       // the old username, made to fit today's username rules
  let n = oldName().replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '').slice(0, 20);
  if (n.length < 3) n = (n + 'user').slice(0, 20);
  return n;
}
const matches = who => on() && who === oldName();
async function reserved(name) { return on() && name === newName() && !(await users.byName(name)); }   // nobody can grab it before you do

async function adopt() {
  let u = await users.byName(newName());
  if (u) return u.legacy ? u : null;       // that username belongs to someone else
  const email = normEmail(process.env.LEGACY_EMAIL) || null;
  try { u = await users.create({ email, username: newName(), pass: process.env.APP_PASS_HASH, legacy: true }); }
  catch (e) { if (e.code === 'email-taken') u = await users.create({ email: null, username: newName(), pass: process.env.APP_PASS_HASH, legacy: true }); else throw e; }
  const old = (await store.get('yuki:data:' + String(process.env.APP_USER).trim())) || (await store.get('yuki:data:' + oldName()));
  if (old && !(await store.get(users.K.data(u.id)))) await store.set(users.K.data(u.id), old);   // bring the old tasks along
  return u;
}
module.exports = { on, matches, reserved, adopt, verifyPassword };
