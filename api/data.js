const auth = require('../lib/auth');
const store = require('../lib/store');
const { json, readBody, sameApp } = require('../lib/http');

const EMPTY = { rev: 0, data: { v: 2, tasks: [], log: [] } };

module.exports = async (req, res) => {
  let user;
  try { user = auth.readToken(req); } catch (e) { return json(res, 500, { error: 'setup' }); }
  if (!user) return json(res, 401, { error: 'auth' });
  const key = 'yuki:data:' + user;

  if (req.method === 'GET') {
    try { return json(res, 200, (await store.get(key)) || EMPTY); }
    catch (e) { return json(res, 503, { error: 'storage' }); }
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    if (!sameApp(req)) return json(res, 400, { error: 'bad-request' });
    try {
      const body = await readBody(req);
      const d = body.data;
      if (!d || !Array.isArray(d.tasks) || (d.log && !Array.isArray(d.log))) return json(res, 400, { error: 'bad-data' });
      if (JSON.stringify(d).length > 2 * 1024 * 1024) return json(res, 413, { error: 'too-large' });
      const cur = await store.get(key);
      const curRev = cur ? cur.rev : 0;
      if (cur && body.rev !== curRev) return json(res, 409, cur);
      const next = { rev: curRev + 1, data: { v: 2, tasks: d.tasks, log: d.log || [] } };
      await store.set(key, next);
      return json(res, 200, { rev: next.rev });
    } catch (e) { return json(res, 503, { error: 'storage' }); }
  }

  return json(res, 405, { error: 'method' });
};
