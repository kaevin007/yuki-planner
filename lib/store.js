// Storage: Upstash Redis (REST) on Vercel, a local JSON file when running `npm run dev`.
const fs = require('fs');
const path = require('path');

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const FILE = path.join(process.cwd(), '.data.json');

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
  if (URL_ && TOKEN) { const v = await cmd(['GET', key]); return v ? JSON.parse(v) : null; }
  if (process.env.VERCEL) throw new Error('no-store');
  return readFile()[key] || null;
}

async function set(key, val) {
  if (URL_ && TOKEN) { await cmd(['SET', key, JSON.stringify(val)]); return; }
  if (process.env.VERCEL) throw new Error('no-store');
  const d = readFile(); d[key] = val; fs.writeFileSync(FILE, JSON.stringify(d));
}

// tiny rate limiter for login attempts (only when Redis is available)
async function hit(key, limit, seconds) {
  if (!(URL_ && TOKEN)) return true;
  try {
    const n = await cmd(['INCR', key]);
    if (n === 1) await cmd(['EXPIRE', key, String(seconds)]);
    return n <= limit;
  } catch (e) { return true; }
}

module.exports = { get, set, hit };
