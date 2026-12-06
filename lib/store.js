// Storage: Upstash Redis (REST) on Vercel, a local JSON file when running `npm run dev`.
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

function readFile() { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return {}; } }

async function get(key) {
  if (REDIS) { const v = await cmd(['GET', key]); return v ? JSON.parse(v) : null; }
  if (process.env.VERCEL) throw new Error('no-store');
  return readFile()[key] || null;
}

// Save only if the stored revision is still the one the client saw. The check and the write
// happen in one step, so two devices saving at the same moment can never overwrite each other.
// Returns { ok: true, rev } or { ok: false, cur } (cur = what is stored now).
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
  if (process.env.VERCEL) throw new Error('no-store');
  const d = readFile(), cur = d[key] || null, r = cur ? cur.rev : 0;
  if (cur && r !== expectRev) return { ok: false, cur };
  const next = { rev: r + 1, data: JSON.parse(dataJson) };
  d[key] = next;
  fs.writeFileSync(FILE, JSON.stringify(d));
  return { ok: true, rev: next.rev };
}

/* Login rate limit. Only failed attempts count, and a good login resets the counter.
   Uses Redis when it is connected, otherwise memory (fine for local development). */
const mem = new Map();
const COUNT = "local n = redis.call('INCR', KEYS[1]) if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return n";

async function attempts(key) {
  if (REDIS) { try { return parseInt(await cmd(['GET', key]), 10) || 0; } catch (e) { return 0; } }
  const m = mem.get(key);
  if (!m || m.until < Date.now()) { mem.delete(key); return 0; }
  return m.n;
}
async function fail(key, seconds) {
  if (REDIS) { try { await cmd(['EVAL', COUNT, '1', key, String(seconds)]); } catch (e) {} return; }
  const m = mem.get(key);
  if (!m || m.until < Date.now()) mem.set(key, { n: 1, until: Date.now() + seconds * 1000 });
  else m.n++;
}
async function clear(key) {
  if (REDIS) { try { await cmd(['DEL', key]); } catch (e) {} return; }
  mem.delete(key);
}

module.exports = { get, save, attempts, fail, clear };
