// Local dev server: serves /public and runs the /api functions. No dependencies.
const http = require('http');
const fs = require('fs');
const path = require('path');

try { // tiny .env loader
  fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split('\n').forEach(l => {
    const m = l.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
} catch (e) {}

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.mp4': 'video/mp4', '.webm': 'video/webm' };

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/')) {
    const parts = u.pathname.slice(5).split('/').filter(Boolean).map(p => p.replace(/[^a-z0-9_-]/gi, ''));   // "auth/login" -> ["auth","login"]
    let file = path.join(__dirname, 'api', parts.join('/') + '.js'), query = Object.fromEntries(u.searchParams);
    if (!fs.existsSync(file) && parts.length === 2) { file = path.join(__dirname, 'api', parts[0], '[action].js'); query.action = parts[1]; }   // dynamic route, like Vercel
    if (!parts.length || !fs.existsSync(file)) { res.statusCode = 404; return res.end('not found'); }
    req.query = query;
    try { return await require(file)(req, res); }
    catch (e) { console.error(e); res.statusCode = 500; return res.end('error'); }
  }
  let p = path.join(__dirname, 'public', u.pathname === '/' ? 'index.html' : u.pathname);
  if (!p.startsWith(path.join(__dirname, 'public'))) { res.statusCode = 403; return res.end(); }
  fs.readFile(p, (err, buf) => {
    if (err) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('Content-Type', types[path.extname(p)] || 'application/octet-stream');
    res.end(buf);
  });
});

module.exports = server;
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  server.listen(PORT, () => console.log('Yuki Craft running at http://localhost:' + PORT));
}
