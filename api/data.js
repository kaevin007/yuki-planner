const auth = require('../lib/auth');
const store = require('../lib/store');
const users = require('../lib/users');
const { json, readBody, sameApp } = require('../lib/http');

const EMPTY = { rev: 0, data: { v: 2, tasks: [], log: [], ach: {} } };

// Hard limits enforced on the server. The page uses tighter ones (80 characters for a title,
// 500 for notes); these are a safety net so nobody can store huge values by calling the API directly.
const MAX = { tasks: 5000, log: 20000, title: 200, notes: 2000, ach: 300, bytes: 2 * 1024 * 1024 };

function clip(v, n) { return String(v == null ? '' : v).slice(0, n); }

function clean(d) {
  const tasks = d.tasks
    .filter(t => t && typeof t === 'object')
    .map(t => Object.assign({}, t, { title: clip(t.title, MAX.title), notes: clip(t.notes, MAX.notes) }));
  const log = (d.log || [])
    .filter(l => l && typeof l === 'object')
    .map(l => Object.assign({}, l, { title: clip(l.title, MAX.title) }));
  const ach = {};   // unlocked achievements: { id: unlock time }
  if (d.ach && typeof d.ach === 'object' && !Array.isArray(d.ach)) {
    Object.keys(d.ach).slice(0, MAX.ach).forEach(k => { if (/^[a-z0-9_]{1,40}$/.test(k) && Number.isFinite(Number(d.ach[k]))) ach[k] = Number(d.ach[k]); });
  }
  return { v: 2, tasks, log, ach };
}

module.exports = async (req, res) => {
  let user;
  try { user = await auth.userFromReq(req); }
  catch (e) { return json(res, /SESSION_SECRET/.test(String(e.message)) ? 500 : 503, { error: /SESSION_SECRET/.test(String(e.message)) ? 'setup' : 'storage' }); }
  if (!user) return json(res, 401, { error: 'auth' });
  const key = users.K.data(user.id);   // every account has its own data, addressed by its random id

  if (req.method === 'GET') {
    try { return json(res, 200, (await store.get(key)) || EMPTY); }
    catch (e) { return json(res, 503, { error: 'storage' }); }
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    if (!sameApp(req)) return json(res, 400, { error: 'bad-request' });
    try {
      const body = await readBody(req);
      const d = body.data;
      if (!d || !Array.isArray(d.tasks) || (d.log && !Array.isArray(d.log)) || !Number.isInteger(body.rev)) return json(res, 400, { error: 'bad-data' });
      if (d.tasks.length > MAX.tasks || (d.log && d.log.length > MAX.log)) return json(res, 413, { error: 'too-large' });
      const dataJson = JSON.stringify(clean(d));
      if (dataJson.length > MAX.bytes) return json(res, 413, { error: 'too-large' });
      const out = await store.save(key, body.rev, dataJson);
      if (!out.ok) return json(res, 409, out.cur);
      return json(res, 200, { rev: out.rev });
    } catch (e) {
      return json(res, e && e.message === 'too-large' ? 413 : 503, { error: e && e.message === 'too-large' ? 'too-large' : 'storage' });
    }
  }

  return json(res, 405, { error: 'method' });
};
