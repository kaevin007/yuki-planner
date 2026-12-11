// Small helpers shared by the API routes.
function json(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return {}; } }
    if (Buffer.isBuffer(req.body)) { try { return JSON.parse(req.body.toString('utf8')); } catch (e) { return {}; } }
    return req.body;
  }
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 3 * 1024 * 1024) throw new Error('too-large');
    chunks.push(c);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (e) { return {}; }
}

// Blocks cross-site form posts: real requests from our page always send this header.
function sameApp(req) { return req.headers['x-app'] === '1'; }

function ip(req) {
  const f = req.headers['x-forwarded-for'];
  return (f ? String(f).split(',')[0] : (req.socket && req.socket.remoteAddress) || 'x').trim();
}
function isHttps(req) { return req.headers['x-forwarded-proto'] === 'https' || !!process.env.VERCEL; }
// The public address of the site (Google needs the exact same address every time).
function origin(req) {
  if (process.env.APP_URL) return String(process.env.APP_URL).replace(/\/+$/, '');
  const proto = req.headers['x-forwarded-proto'] || (req.socket && req.socket.encrypted ? 'https' : 'http');
  return proto + '://' + (req.headers['x-forwarded-host'] || req.headers.host || 'localhost');
}
function redirect(res, to, cookies) {
  res.statusCode = 302; res.setHeader('Location', to); res.setHeader('Cache-Control', 'no-store');
  if (cookies && cookies.length) res.setHeader('Set-Cookie', cookies);
  res.end();
}

module.exports = { json, readBody, sameApp, ip, isHttps, origin, redirect };
