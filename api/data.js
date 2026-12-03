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
      const cats = Array.isArray(d.cats) ? d.cats.slice(0, 40).map(c => ({
        id: String((c && c.id) || '').slice(0, 24),
        name: String((c && c.name) || '').slice(0, 24),
        color: /^#[0-9a-fA-F]{6}$/.test(c && c.color) ? c.color : '#ff9a3c'
      })).filter(c => c.id) : undefined;
      const st = d.settings && typeof d.settings === 'object' ? d.settings : null;
      const settings = st ? {
        clock: st.clock === '12' ? '12' : '24',
        ws: st.ws === 'sun' ? 'sun' : 'mon',
        view: ['last', 'month', 'week', 'day', 'quest'].includes(st.view) ? st.view : 'last',
        zoom: ['compact', 'normal', 'large'].includes(st.zoom) ? st.zoom : 'normal'
      } : undefined;
      const next = { rev: curRev + 1, data: { v: 2, tasks: d.tasks, log: d.log || [], cats, settings } };
      await store.set(key, next);
      return json(res, 200, { rev: next.rev });
    } catch (e) { return json(res, 503, { error: 'storage' }); }
  }

  return json(res, 405, { error: 'method' });
};
