// Storage: Upstash Redis (REST) on Vercel, a local JSON file when running `npm run dev`.
// Besides plain get/set it has what accounts need: expiry (for email codes), "set only if absent"
// (so two people cannot claim the same email), counters (for rate limits) and an atomic save for task data.
const fs = require('fs');
const path = require('path');

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const FILE = path.join(process.cwd(), '.data.json');
const REDIS = !!(URL_ && TOKEN);

async function cmd(args) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(args)
  });
  if (!r.ok) throw new Error('store ' + r.status);
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

function noStore() { if (process.env.VERCEL) throw new Error('no-store'); }
function readFile() { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return {}; } }
function writeFile(d) { fs.writeFileSync(FILE, JSON.stringify(d)); }
// local file: a value with an expiry is stored as { __ttl: <ms timestamp>, v: <value> }
function unwrap(x) { if (x && typeof x === 'object' && x.__ttl) return x.__ttl > Date.now() ? x.v : undefined; return x; }

async function get(key) {
  if (REDIS) { const v = await cmd(['GET', key]); return v ? JSON.parse(v) : null; }
  noStore();
  const v = unwrap(readFile()[key]); return v === undefined ? null : v;
}
async function set(key, val) {
  if (REDIS) { await cmd(['SET', key, JSON.stringify(val)]); return; }
  noStore(); const d = readFile(); d[key] = val; writeFile(d);
}
async function setex(key, val, seconds) {
  if (REDIS) { await cmd(['SET', key, JSON.stringify(val), 'EX', String(Math.max(1, Math.ceil(seconds)))]); return; }
  noStore(); const d = readFile(); d[key] = { __ttl: Date.now() + seconds * 1000, v: val }; writeFile(d);
}
async function setnx(key, val) {            // true if the key was free and is now yours
  if (REDIS) return (await cmd(['SET', key, JSON.stringify(val), 'NX'])) === 'OK';
  noStore(); const d = readFile(); if (unwrap(d[key]) !== undefined && d[key] !== undefined) return false; d[key] = val; writeFile(d); return true;
}
async function del(key) {
  if (REDIS) { await cmd(['DEL', key]); return; }
  noStore(); const d = readFile(); delete d[key]; writeFile(d);
}

// Save task data only if the stored revision is still the one the client saw (check and write in one step).
const CAS = [
  "local c = redis.call('GET', KEYS[1])",
  "local r = 0",
  "if c then r = cjson.decode(c).rev end",
  "if c and r ~= tonumber(ARGV[1]) then return c end",
  "local n = r + 1",
  "redis.call('SET', KEYS[1], '{\"rev\":' .. n .. ',\"data\":' .. ARGV[2] .. '}')",
  "return 'OK:' .. n"
].join('\n');
async function save(key, expectRev, dataJson) {
  if (REDIS) {
    const res = await cmd(['EVAL', CAS, '1', key, String(expectRev), dataJson]);
    if (typeof res === 'string' && res.indexOf('OK:') === 0) return { ok: true, rev: Number(res.slice(3)) };
    return { ok: false, cur: JSON.parse(res) };
  }
  noStore();
  const d = readFile(), cur = d[key] || null, r = cur ? cur.rev : 0;
  if (cur && r !== expectRev) return { ok: false, cur };
  const next = { rev: r + 1, data: JSON.parse(dataJson) };
  d[key] = next; writeFile(d);
  return { ok: true, rev: next.rev };
}

/* Counters for rate limits. Redis when connected, memory otherwise (fine for local development). */
const mem = new Map();
const COUNT = "local n = redis.call('INCR', KEYS[1]) if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return n";
function memCount(key, seconds, inc) {
  let m = mem.get(key);
  if (!m || m.until < Date.now()) { if (!inc) { mem.delete(key); return 0; } m = { n: 0, until: Date.now() + seconds * 1000 }; mem.set(key, m); }
  if (inc) m.n++;
  return m.n;
}
async function hit(key, limit, seconds) {   // counts this call; false once you are over the limit
  if (REDIS) { try { return Number(await cmd(['EVAL', COUNT, '1', key, String(seconds)])) <= limit; } catch (e) { return true; } }
  return memCount(key, seconds, true) <= limit;
}
async function attempts(key) {
  if (REDIS) { try { return parseInt(await cmd(['GET', key]), 10) || 0; } catch (e) { return 0; } }
  return memCount(key, 0, false);
}
async function fail(key, seconds) { await hit(key, Infinity, seconds); }
async function clear(key) {
  if (REDIS) { try { await cmd(['DEL', key]); } catch (e) {} return; }
  mem.delete(key);
}

module.exports = { get, set, setex, setnx, del, save, hit, attempts, fail, clear };
