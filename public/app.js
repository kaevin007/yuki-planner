(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };

/* =====================================================================
   Dates, tasks, rewards (pure data helpers)
   ===================================================================== */
var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
var DOW = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
var DOWF = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
var HP = 48, GW = 54;               // hour height and gutter width (px)
var XPV = [5, 10, 20], PRIN = ['Low', 'Normal', 'High'];
var REPN = { none: '', daily: 'daily', weekdays: 'weekdays', weekly: 'weekly', monthly: 'monthly', yearly: 'yearly', custom: 'custom days' };

function key(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function parse(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function tk() { return key(new Date()); }
function addDays(k, n) { var d = parse(k); d.setDate(d.getDate() + n); return key(d); }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function fm(m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function sd(k) { return parse(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); }
function uid() { return Math.random().toString(36).slice(2, 9); }
function weekDays(k) { var o = (parse(k).getDay() + 6) % 7, s = addDays(k, -o), r = []; for (var i = 0; i < 7; i++) r.push(addDays(s, i)); return r; }

function mkTask(o) {
  var t = { id: uid(), title: '', notes: '', pri: 1, date: null, start: null, end: null, rep: 'none', days: [], until: null, deadline: null, done: {}, ov: {}, skip: [], made: Date.now() };
  for (var k in o) t[k] = o[k];
  return t;
}
function norm(d) {
  d = d && Array.isArray(d.tasks) ? d : { v: 2, tasks: [], log: [] };
  d.v = 2; d.log = d.log || [];
  d.tasks = d.tasks.map(function (t) { var n = mkTask({}); for (var k in t) n[k] = t[k]; n.done = n.done || {}; n.ov = n.ov || {}; n.skip = n.skip || []; n.days = n.days || []; return n; });
  return d;
}

var ITEMS = [
  { id: 'snow', name: 'Snow Crystal', how: 'Common drop from low-priority tasks' },
  { id: 'frost', name: 'Frost Gem', how: 'Drops from low and normal tasks' },
  { id: 'moon', name: 'Moon Shard', how: 'Drops from normal and high tasks' },
  { id: 'star', name: 'Star Fragment', how: 'Drops from normal and high tasks' },
  { id: 'aurora', name: 'Aurora Pearl', how: 'Rare drop from high-priority tasks' },
  { id: 'sakura', name: 'Sakura Charm', how: 'Very rare drop from high-priority tasks' }
];
var TABLE = [
  [['snow', .7], ['frost', .2], ['moon', .1]],
  [['snow', .2], ['frost', .4], ['moon', .25], ['star', .15]],
  [['frost', .15], ['moon', .25], ['star', .3], ['aurora', .2], ['sakura', .1]]
];
function hsh(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function dropFor(id, pri, k) { var r = hsh(id + '|' + k), tb = TABLE[pri] || TABLE[1], a = 0; for (var i = 0; i < tb.length; i++) { a += tb[i][1]; if (r < a) return tb[i][0]; } return tb[tb.length - 1][0]; }
function itemName(id) { for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === id) return ITEMS[i].name; return id; }

var S = norm(null), ST = null;
function byId(id) { for (var i = 0; i < S.tasks.length; i++) if (S.tasks[i].id === id) return S.tasks[i]; return null; }

function occurs(t, k) {
  if (!t.date) return false;
  if (t.skip && t.skip.indexOf(k) >= 0) return false;
  if (t.rep === 'none') return t.date === k;
  if (k < t.date) return false;
  if (t.until && k > t.until) return false;
  var d = parse(k), o = parse(t.date), dw = (d.getDay() + 6) % 7;
  switch (t.rep) {
    case 'daily': return true;
    case 'weekdays': return dw < 5;
    case 'weekly': return dw === (o.getDay() + 6) % 7;
    case 'custom': return t.days.indexOf(dw) >= 0;
    case 'monthly': return d.getDate() === Math.min(o.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate());
    case 'yearly': return d.getMonth() === o.getMonth() && d.getDate() === o.getDate();
  }
  return false;
}
// time of a task on a given day (a single day can be overridden)
function tm(t, k) {
  var o = t.ov && t.ov[k];
  if (o) return { s: o.s, e: o.e };
  return { s: t.start, e: t.start != null ? (t.end == null ? t.start + 60 : t.end) : null };
}
function occ(k) {
  var r = S.tasks.filter(function (t) { return occurs(t, k); });
  r.sort(function (a, b) { var as = tm(a, k).s, bs = tm(b, k).s; as = as == null ? 1e4 : as; bs = bs == null ? 1e4 : bs; return as - bs || b.pri - a.pri; });
  return r;
}
function isDone(t, k) { return t.date ? !!t.done[k] : Object.keys(t.done).length > 0; }
function doneBase(t) { return t.date ? !!t.done[t.date] : Object.keys(t.done).length > 0; }
function dueOn(k) { return S.tasks.filter(function (t) { return t.rep === 'none' && t.deadline === k && !doneBase(t) && t.date !== k; }); }
function overdue() { var td = tk(); return S.tasks.filter(function (t) { return t.rep === 'none' && t.deadline && t.deadline < td && !doneBase(t); }); }
function inbox() { var td = tk(); return S.tasks.filter(function (t) { if (t.date) return false; var ks = Object.keys(t.done); return ks.length === 0 || ks.indexOf(td) >= 0; }); }

// Google-style lanes: overlapping blocks share width, and a block grows into free lanes.
function layoutBlocks(list) {
  list = list.slice().sort(function (a, b) { return a.s - b.s || b.e - a.e; });
  var out = [], cluster = [], cols = [], cend = 0;
  function flush() {
    var n = cols.length;
    cluster.forEach(function (b) {
      b.n = n; var span = 1;
      for (var c = b.c + 1; c < n; c++) {
        var hit = cluster.some(function (o) { return o.c === c && o.s < b.e && o.e > b.s; });
        if (hit) break; span++;
      }
      b.span = span;
    });
    out = out.concat(cluster); cluster = []; cols = []; cend = 0;
  }
  list.forEach(function (b) {
    b.e = Math.max(b.e, b.s + 15);
    if (cluster.length && b.s >= cend) flush();
    var c = 0; while (c < cols.length && cols[c] > b.s) c++;
    cols[c] = b.e; cend = Math.max(cend, b.e); b.c = c; cluster.push(b);
  });
  flush();
  return out;
}

function lvl(xp) { var n = Math.floor(Math.sqrt(xp / 15)) + 1, lo = 15 * (n - 1) * (n - 1), hi = 15 * n * n; return { n: n, lo: lo, hi: hi, p: (xp - lo) / (hi - lo) }; }
function stats() {
  if (ST) return ST;
  var c = {}, inv = {}, xp = 0, total = 0, log = [];
  function add(t, k, d) { c[k] = (c[k] || 0) + 1; total++; xp += XPV[t.pri] || 10; var it = dropFor(t.id, t.pri, k); inv[it] = (inv[it] || 0) + 1; log.push({ title: t.title, k: k, t: (d && d.t) || 0, item: it }); }
  S.tasks.forEach(function (t) { Object.keys(t.done).forEach(function (k) { add(t, k, t.done[k]); }); });
  S.log.forEach(function (l) { add({ id: l.id, pri: l.pri, title: l.title }, l.k, { t: l.t }); });
  var keys = Object.keys(c).sort(), best = 0, run = 0, prev = null, bd = 0;
  keys.forEach(function (k) { run = (prev && addDays(prev, 1) === k) ? run + 1 : 1; if (run > best) best = run; prev = k; if (c[k] > bd) bd = c[k]; });
  var cs = 0, d = tk(); if (!c[d]) d = addDays(d, -1); while (c[d]) { cs++; d = addDays(d, -1); }
  log.sort(function (a, b) { return b.t - a.t; });
  ST = { c: c, inv: inv, xp: xp, total: total, streak: cs, best: best, bestDay: bd, log: log };
  return ST;
}

/* pixel item icons */
var SHAPE = {
  flake: ['.....hh.....','.b...hh...b.','..b..hh..b..','...b.hh.b...','....bhhb....','bbhhhhhhhhbb','bbhhhhhhhhbb','....bhhb....','...b.hh.b...','..b..hh..b..','.b...hh...b.','.....hh.....'],
  gem: ['............','....hhhh....','..hhbbbbdd..','.hbbbbbbbbd.','.hbbbbbbbbd.','..bbbbbbbd..','...bbbbbd...','....bbbd....','.....bd.....','............','............','............'],
  crescent: ['....bbbb....','..bbbhh.....','.bbhh.......','.bbh........','bbh.........','bbh.........','bbh.........','.bbh........','.bbbh.......','..bbbdd.....','....dddd....','............'],
  star: ['.....bb.....','.....bb.....','....bhhb....','bbbbbhhbbbbb','.bbbhhhhbbb.','..bbhhhhbb..','...bhhhhb...','...bhbbhb...','..bbb..bbb..','..bb....bb..','.b........b.','............'],
  orb: ['............','....bbbb....','..bbhhhbbb..','.bhhhbbbbbd.','.bhhbbbbbbd.','.bhbbbbbbbd.','.bbbbbbbbdd.','.bbbbbbbddd.','..bbbbdddd..','....dddd....','............','............'],
  petal: ['............','..bb....bb..','.bhhb..bhhb.','.bhhbbbbhhb.','..bbbhhbbb..','...bhhhhb...','..bbhhhhbb..','.bhhbbbbhhb.','.bhhb..bhhb.','..bb....bb..','............','............']
};
var KIND = { snow: 'flake', frost: 'gem', moon: 'crescent', star: 'star', aurora: 'orb', sakura: 'petal' };
var PAL = {
  snow: { h: '#ffffff', b: '#cfe6ff', d: '#8fb4e6' }, frost: { h: '#e0fbff', b: '#6fd8ff', d: '#2c8fd0' },
  moon: { h: '#f4eeff', b: '#c3b4ff', d: '#7d68d8' }, star: { h: '#fff7c2', b: '#ffd86a', d: '#d99a1e' },
  aurora: { h: '#d9fff3', b: '#6ff0c8', d: '#2a9fd0' }, sakura: { h: '#ffe6f0', b: '#ff9ec8', d: '#d9608f' }
};
var ICO = {};
function icon(id) {
  if (ICO[id]) return ICO[id];
  var c = document.createElement('canvas'); c.width = 12; c.height = 12;
  var x = c.getContext('2d'), sh = SHAPE[KIND[id] || 'gem'], pl = PAL[id] || PAL.snow;
  for (var y = 0; y < 12; y++) for (var i = 0; i < 12; i++) { var ch = sh[y][i]; if (ch !== '.' && pl[ch]) { x.fillStyle = pl[ch]; x.fillRect(i, y, 1, 1); } }
  ICO[id] = c.toDataURL(); return ICO[id];
}

/* =====================================================================
   Account + cloud sync
   ===================================================================== */
var user = null, rev = 0, dirty = false, saving = false, ver = 0, pushTimer = null;
function api(path, opt) {
  opt = opt || {}; opt.credentials = 'same-origin';
  opt.headers = Object.assign({ 'content-type': 'application/json', 'x-app': '1' }, opt.headers || {});
  return fetch(path, opt);
}
function ck() { return 'yuki.cache.' + user; }
function setSync(t, err) { var s = $('sync'); s.textContent = t; s.classList.toggle('err', !!err); }
function persist() {
  ST = null; ver++; dirty = true;
  try { localStorage.setItem(ck(), JSON.stringify({ rev: rev, data: S })); } catch (e) {}
  setSync('Saving…'); clearTimeout(pushTimer); pushTimer = setTimeout(push, 600);
}
function push() {
  if (saving) { pushTimer = setTimeout(push, 300); return; }
  saving = true; var v = ver;
  api('/api/data', { method: 'PUT', body: JSON.stringify({ rev: rev, data: S }) }).then(function (r) {
    if (r.status === 401) { saving = false; toLogin('Your session ended. Please sign in again.'); return; }
    if (r.status === 409) return r.json().then(function (j) { S = norm(j.data); rev = j.rev; dirty = false; saving = false; ST = null; render(); setSync('Saved'); toast('<div><b>Updated from another device</b></div>'); });
    if (r.ok) return r.json().then(function (j) { rev = j.rev; saving = false; if (ver === v) { dirty = false; setSync('Saved'); } else push(); });
    saving = false;
    if (r.status === 503) setSync('Cloud storage not connected. Saved on this device only', true);
    else { setSync('Could not save. Retrying…', true); pushTimer = setTimeout(push, 5000); }
  }).catch(function () { saving = false; setSync('Offline. Saved on this device', true); pushTimer = setTimeout(push, 8000); });
}
function loadCache() { try { var c = JSON.parse(localStorage.getItem(ck()) || 'null'); return c && c.data ? c : null; } catch (e) { return null; } }
function loadData() {
  return api('/api/data').then(function (r) {
    if (r.status === 401) throw new Error('auth');
    if (r.ok) return r.json().then(function (j) {
      S = norm(j.data); rev = j.rev;
      var c = loadCache();
      if (j.rev === 0 && !S.tasks.length && c && c.data.tasks && c.data.tasks.length) { S = norm(c.data); persist(); }
      setSync('Saved');
    });
    var c2 = loadCache(); S = norm(c2 ? c2.data : null); rev = c2 ? c2.rev : 0;
    setSync(r.status === 503 ? 'Cloud storage not connected. Saved on this device only' : 'Could not reach storage', true);
  }).catch(function (e) {
    if (e && e.message === 'auth') throw e;
    var c = loadCache(); S = norm(c ? c.data : null); rev = c ? c.rev : 0; setSync('Offline. Using saved copy', true);
  });
}
function toLogin(msg) {
  user = null; document.body.classList.remove('booting'); closeEd(); closePop(true);
  $('app').hidden = true; $('login').hidden = false; $('lerr').textContent = msg || ''; $('lp').value = '';
  setTimeout(function () { $('lu').focus(); }, 50);
}
function boot() {
  api('/api/me').then(function (r) {
    if (!r.ok) { toLogin(''); return; }
    return r.json().then(function (j) { user = j.user; return start(); });
  }).catch(function () { toLogin('Can’t reach the server right now.'); });
}
function start() {
  return loadData().then(function () {
    $('login').hidden = true; $('app').hidden = false; document.body.classList.remove('booting');
    render(true);
  }).catch(function () { toLogin(''); });
}
$('loginForm').addEventListener('submit', function (e) {
  e.preventDefault();
  var b = $('lgo'); b.disabled = true; $('lerr').textContent = '';
  api('/api/login', { method: 'POST', body: JSON.stringify({ username: $('lu').value, password: $('lp').value }) }).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      b.disabled = false;
      if (r.ok) { boot(); } else { $('lerr').textContent = j.error || 'Could not sign in.'; $('lp').select(); }
    });
  }).catch(function () { b.disabled = false; $('lerr').textContent = 'Can’t reach the server right now.'; });
});
$('logout').onclick = function () { api('/api/logout', { method: 'POST', body: '{}' }).then(function () { S = norm(null); toLogin(''); }); };
window.addEventListener('pagehide', function () { if (dirty && user) { try { fetch('/api/data', { method: 'PUT', keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-app': '1' }, body: JSON.stringify({ rev: rev, data: S }) }); } catch (e) {} } });
document.addEventListener('visibilitychange', function () {
  if (document.hidden || !user || dirty || saving || ed || pq) return;
  api('/api/data').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.rev > rev) { S = norm(j.data); rev = j.rev; ST = null; render(); } }).catch(function () {});
});

/* =====================================================================
   Undo
   ===================================================================== */
var UN = [];
function mark() { UN.push(JSON.stringify(S)); if (UN.length > 40) UN.shift(); }
function undo() {
  if (!UN.length) return;
  S = norm(JSON.parse(UN.pop())); persist(); render(); toast('<div><b>Undone</b></div>');
}
$('undo').onclick = undo;

/* =====================================================================
   Snow, aurora and drifts (background)
   ===================================================================== */
var snowOn = true;
try { var ui0 = JSON.parse(localStorage.getItem('yuki.ui') || '{}'); if (ui0.snow === false) snowOn = false; } catch (e) {}
(function () {
  var cv = $('snow'), g = cv.getContext('2d'), W = 0, H = 0, flakes = [], stars = [], spark = [], pile = .55, t0 = 0, dpr = 1;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var sp = document.createElement('canvas'); sp.width = sp.height = 32;
  (function () { var x = sp.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(236,245,255,.85)'); gr.addColorStop(1, 'rgba(220,235,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32); })();
  var L = [
    { b: 46, a: [10, 5], f: [.006, .017], sp: .00007, c0: 'rgba(150,176,235,.55)', c1: 'rgba(105,135,212,.55)' },
    { b: 30, a: [12, 6], f: [.0045, .013], sp: -.00005, c0: 'rgba(206,224,255,.82)', c1: 'rgba(150,178,235,.82)' },
    { b: 16, a: [9, 4], f: [.0075, .021], sp: .00009, c0: '#f4f8ff', c1: '#bfd2fb' }
  ];
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function size() {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var n = Math.min(170, Math.round(W * H / 11000)) * (reduce ? .4 : 1); flakes = [];
    for (var i = 0; i < n; i++) flakes.push(mk(true));
    stars = []; for (i = 0; i < 90; i++) stars.push({ x: Math.random(), y: Math.random() * .62, p: Math.random() * 6.28, c: Math.random() < .2 ? '255,200,230' : '215,230,255' });
    spark = []; for (i = 0; i < 34; i++) spark.push({ x: Math.random(), p: Math.random() * 6.28 });
  }
  function mk(init) { var r = .8 + Math.pow(Math.random(), 2.2) * 3; return { x: Math.random() * W, y: init ? Math.random() * H : -10, r: r, vy: 12 + r * 13, sw: rnd(6, 22), ph: Math.random() * 6.28, a: .3 + .55 * (r / 3.8) }; }
  function hAt(i, x, t, m) { var l = L[i]; return (l.b + l.a[0] * Math.sin(x * l.f[0] + t * l.sp) + l.a[1] * Math.sin(x * l.f[1] - t * l.sp * 1.7)) * m; }
  function drift(i, t, m) {
    var l = L[i], top = H - (l.b + l.a[0] + l.a[1]) * m, gr = g.createLinearGradient(0, top, 0, H);
    gr.addColorStop(0, l.c0); gr.addColorStop(1, l.c1); g.fillStyle = gr; g.beginPath(); g.moveTo(0, H);
    for (var x = 0; x <= W + 8; x += 8) g.lineTo(x, H - hAt(i, x, t, m));
    g.lineTo(W + 8, H); g.closePath(); g.fill();
  }
  function frame(ts) {
    requestAnimationFrame(frame);
    if (document.hidden) { t0 = ts; return; }
    var dt = Math.min(.05, (ts - t0) / 1000 || .016); t0 = ts;
    g.clearRect(0, 0, W, H);
    for (var i = 0; i < stars.length; i++) { var s = stars[i], a = .25 + .55 * (.5 + .5 * Math.sin(ts / 900 + s.p)); g.fillStyle = 'rgba(' + s.c + ',' + a + ')'; g.fillRect(Math.round(s.x * W), Math.round(s.y * H), 1.6, 1.6); }
    if (!snowOn) return;
    pile = Math.min(1, pile + dt / 200); var m = .55 + .45 * pile, wind = Math.sin(ts / 7000) * 16 + Math.sin(ts / 2300) * 6;
    for (i = 0; i < flakes.length; i++) {
      var f = flakes[i]; f.y += f.vy * dt; f.x += (wind * (.4 + f.r / 4) + Math.sin(ts / 1100 + f.ph) * f.sw * .35) * dt;
      if (f.y > H - hAt(0, f.x, ts, m) + 6 || f.x > W + 20 || f.x < -20) { var nf = mk(false); if (Math.random() < .35) nf.x = Math.random() * W; flakes[i] = nf; continue; }
      var d = f.r * 4; g.globalAlpha = f.a; g.drawImage(sp, f.x - d / 2, f.y - d / 2, d, d);
    }
    g.globalAlpha = 1;
    drift(0, ts, m); drift(1, ts, m); drift(2, ts, m);
    for (i = 0; i < spark.length; i++) { var k = spark[i], x = k.x * W, tw = Math.sin(ts / 500 + k.p); if (tw > .55) { g.fillStyle = 'rgba(255,255,255,' + ((tw - .55) * 2) + ')'; g.fillRect(Math.round(x), Math.round(H - hAt(2, x, ts, m) - 2), 2, 2); } }
  }
  addEventListener('resize', size); size(); requestAnimationFrame(frame);
})();
function applySnow() { $('snowBtn').textContent = snowOn ? 'Snow on' : 'Snow off'; try { localStorage.setItem('yuki.ui', JSON.stringify({ snow: snowOn })); } catch (e) {} }
$('snowBtn').onclick = function () { snowOn = !snowOn; applySnow(); };
applySnow();

/* =====================================================================
   Toasts, popover
   ===================================================================== */
function toast(html, o) {
  var d = document.createElement('div'); d.className = 'toast'; d.innerHTML = html;
  if (o && o.undo) { var b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Undo'; b.onclick = function () { undo(); d.remove(); }; d.appendChild(b); }
  $('toasts').appendChild(d);
  setTimeout(function () { d.classList.add('out'); }, (o && o.undo) ? 5200 : 2800);
  setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, (o && o.undo) ? 5800 : 3400);
}
var pq = null;
function popAt(rect, html) {
  var p = $('pop'); p.className = 'on'; p.innerHTML = html; p.style.left = '0px'; p.style.top = '0px';
  var w = p.offsetWidth, h = p.offsetHeight;
  var x = Math.min(innerWidth - w - 10, Math.max(10, rect.left)), y = rect.bottom + 8;
  if (y + h > innerHeight - 10) y = Math.max(10, rect.top - h - 8);
  p.style.left = x + 'px'; p.style.top = y + 'px';
}
function closePop(runCancel) {
  var q = pq; pq = null;
  if (q && runCancel && q.cancel) q.cancel();
  var p = $('pop'); p.className = ''; p.innerHTML = '';
}
document.addEventListener('pointerdown', function (e) { if (pq && !e.target.closest('#pop')) closePop(true); }, true);
function qLabel(t) {
  var d = t.date ? parse(t.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : 'No date';
  return d + (t.start != null ? ' · ' + fm(t.start) + '–' + fm(Math.min(1440, t.end)) : '');
}
function openQuick(task, rect, ghost) {
  closePop(true);
  var h = '<div class="qp"><input class="fld" id="q-t" placeholder="Add title" maxlength="100" value="' + esc(task.title) + '"><div class="qm">' + qLabel(task) + '</div>' +
    '<div class="dots"><span>Priority</span>' + [0, 1, 2].map(function (i) { return '<button class="dot' + (task.pri === i ? ' on' : '') + '" data-p="' + i + '" style="--c:var(--p' + i + ')" title="' + PRIN[i] + '"></button>'; }).join('') + '</div>' +
    '<div class="qf"><button class="btn ghost" data-a="more">More options</button><button class="btn primary" data-a="qs">Save</button></div></div>';
  popAt(rect, h);
  pq = { kind: 'quick', task: task, ghost: ghost, cancel: function () { if (ghost && ghost.parentNode) ghost.remove(); } };
  setTimeout(function () { var i = $('q-t'); if (i) i.focus(); }, 20);
}
function askScope(rect, fn, cancel) {
  closePop(true);
  popAt(rect, '<div class="qp"><div class="qm">This task repeats. Apply the change to…</div><div class="qf"><button class="btn" data-a="sc1">Only this day</button><button class="btn primary" data-a="sc2">All days</button></div></div>');
  pq = { kind: 'scope', fn: fn, cancel: cancel };
}
$('pop').addEventListener('click', function (e) {
  if (!pq) return;
  var d = e.target.closest('.dot');
  if (d && pq.kind === 'quick') { pq.task.pri = +d.dataset.p; Array.prototype.forEach.call(document.querySelectorAll('#pop .dot'), function (x) { x.classList.toggle('on', x === d); }); return; }
  var b = e.target.closest('[data-a]'); if (!b) return;
  var a = b.dataset.a, q = pq;
  if (q.kind === 'quick') {
    var title = $('q-t').value.trim();
    if (a === 'qs') {
      if (!title) { $('q-t').focus(); return; }
      q.task.title = title; mark(); S.tasks.push(q.task); persist(); closePop(false); render();
    } else if (a === 'more') { q.task.title = title; var t = q.task; closePop(true); openEd(t, true, t.date || cur); }
  } else if (q.kind === 'scope') { var fn = q.fn; closePop(false); fn(a === 'sc1' ? 'one' : 'all'); }
});
$('pop').addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'q-t') { e.preventDefault(); var b = document.querySelector('#pop [data-a="qs"]'); if (b) b.click(); } });

/* =====================================================================
   Views
   ===================================================================== */
var mode = 'month', cur = tk(), vm = parse(cur), qy = vm.getFullYear(), lastRender = '';
try { var sm = localStorage.getItem('yuki.mode'); if (sm === 'week' || sm === 'day' || sm === 'quest' || sm === 'month') mode = sm; } catch (e) {}
vm = new Date(vm.getFullYear(), vm.getMonth(), 1);

function toggle(t, k) {
  mark();
  var before = lvl(stats().xp).n, gave = null;
  if (t.date) { if (t.done[k]) delete t.done[k]; else { t.done[k] = { t: Date.now() }; gave = k; } }
  else if (isDone(t, k)) { t.done = {}; }
  else { var c = tk(); t.done[c] = { t: Date.now() }; gave = c; }
  persist();
  if (gave) {
    var it = dropFor(t.id, t.pri, gave), after = lvl(stats().xp).n;
    toast('<img class="ic" src="' + icon(it) + '" alt=""><div><b>' + itemName(it) + ' found!</b><small>+' + XPV[t.pri] + ' XP</small></div>');
    if (after > before) toast('<div><b>Level up!</b><small>You reached level ' + after + '</small></div>');
  }
  render();
}

function monthHTML() {
  var first = (vm.getDay() + 6) % 7, start = new Date(vm.getFullYear(), vm.getMonth(), 1 - first), td = tk(), i, h;
  h = '<div class="dow">' + DOW.map(function (d) { return '<div>' + d + '</div>'; }).join('') + '</div><div class="grid" id="grid">';
  for (i = 0; i < 42; i++) {
    var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), k = key(d);
    if (i === 35 && d.getMonth() !== vm.getMonth()) break;
    var all = occ(k).map(function (t) { return { t: t, due: 0 }; }).concat(dueOn(k).map(function (t) { return { t: t, due: 1 }; }));
    var cls = 'day' + (d.getMonth() !== vm.getMonth() ? ' out' : '') + (k === td ? ' today' : '') + (k === cur ? ' sel' : '');
    var chips = all.slice(0, 3).map(function (o) {
      var t = o.t, dn = !o.due && isDone(t, k), m = tm(t, k);
      return '<span class="chip' + (dn ? ' done' : '') + (o.due ? ' due' : '') + '" draggable="true" data-id="' + t.id + '" data-k="' + k + '" style="--pc:var(--p' + t.pri + ')">' + (o.due ? 'Due · ' : (m.s != null ? fm(m.s) + ' ' : '')) + esc(t.title) + '</span>';
    }).join('');
    var more = all.length > 3 ? '<span class="more">+' + (all.length - 3) + ' more</span>' : '';
    var pips = all.slice(0, 4).map(function (o) { return '<i style="--pc:var(--p' + o.t.pri + ')"></i>'; }).join('');
    h += '<div class="' + cls + '" data-k="' + k + '" tabindex="0"><b class="dn" data-a="open">' + d.getDate() + '</b><span class="addb" data-a="add">+</span>' + chips + more + (pips ? '<span class="pips">' + pips + '</span>' : '') + '</div>';
  }
  return h + '</div>';
}
function unHTML(k) {
  var h = '';
  occ(k).forEach(function (t) {
    if (tm(t, k).s != null) return;
    var dn = isDone(t, k);
    h += '<span class="chip' + (dn ? ' done' : '') + '" draggable="true" data-id="' + t.id + '" data-k="' + k + '" style="--pc:var(--p' + t.pri + ')"><button class="chk' + (dn ? ' on' : '') + '" data-a="c"></button>' + esc(t.title) + '</span>';
  });
  dueOn(k).forEach(function (t) { h += '<span class="chip due" data-id="' + t.id + '" data-k="' + k + '" style="--pc:var(--p' + t.pri + ')">Due · ' + esc(t.title) + '</span>'; });
  return h;
}
function colHTML(k, colW) {
  var items = [];
  occ(k).forEach(function (t) { var m = tm(t, k); if (m.s != null) items.push({ t: t, s: m.s, e: m.e }); });
  var h = '';
  layoutBlocks(items).forEach(function (b) {
    var t = b.t, dn = isDone(t, k), hg = Math.max(14, (b.e - b.s) / 60 * HP - 2), short = hg < 34;
    var l = 'calc((100% - 12px) * ' + (b.c / b.n) + ' + 2px)', w = 'calc((100% - 12px) * ' + (b.span / b.n) + ' - 3px)', z = 1;
    if (b.n > 1 && (colW - 12) / b.n < 105) {      // narrow column: cascade the blocks so each stays wide and easy to grab
      var off = Math.min(22, Math.max(14, (colW - 12 - 70) / (b.n - 1)));
      l = 'calc(' + (b.c * off) + 'px + 2px)'; w = 'calc(100% - 15px - ' + ((b.n - 1) * off) + 'px)'; z = b.c + 1;
    }
    h += '<div class="blk' + (dn ? ' done' : '') + (short ? ' short' : '') + '" data-id="' + t.id + '" data-k="' + k + '" style="--pc:var(--p' + t.pri + ');--z:' + z + ';top:' + (b.s / 60 * HP) + 'px;height:' + hg + 'px;left:' + l + ';width:' + w + '">' +
      '<button class="chk' + (dn ? ' on' : '') + '" data-a="c"></button><div class="bt"><b>' + esc(t.title) + '</b><small>' + fm(b.s) + '–' + fm(Math.min(b.e, 1440)) + (t.rep !== 'none' ? ' · ' + REPN[t.rep] : '') + '</small></div><i class="rz t"></i><i class="rz b"></i></div>';
  });
  if (k === tk()) { var n = new Date(); h += '<div class="nowl" style="top:' + ((n.getHours() * 60 + n.getMinutes()) / 60 * HP) + 'px"></div>'; }
  return h;
}
function gridHTML(days) {
  var n = days.length, td = tk(), h = '', i;
  h += '<div class="tg" id="tg" style="--hp:' + HP + 'px"><div class="tg-top"><div class="tg-row" style="--n:' + n + '"><div class="corner"></div>';
  days.forEach(function (k) { var d = parse(k); h += '<div class="ch' + (k === td ? ' today' : '') + (k === cur ? ' sel' : '') + '" data-k="' + k + '"><small>' + DOW[(d.getDay() + 6) % 7] + '</small><b>' + d.getDate() + '</b></div>'; });
  h += '</div><div class="tg-row" style="--n:' + n + '"><div class="corner">no time</div>';
  days.forEach(function (k) { h += '<div class="un" data-k="' + k + '">' + unHTML(k) + '</div>'; });
  h += '</div></div><div class="tg-body" id="tgb" style="--n:' + n + ';height:' + (HP * 24) + 'px"><div class="gut">';
  for (i = 1; i < 24; i++) h += '<span style="top:' + (i * HP) + 'px">' + fm(i * 60) + '</span>';
  h += '</div>';
  var colW = (($('vw').clientWidth || 800) - GW - 2) / n;
  days.forEach(function (k) { h += '<div class="col' + (k === td ? ' today' : '') + '" data-k="' + k + '">' + colHTML(k, colW) + '</div>'; });
  return h + '</div></div><p class="hint2">Drag on the grid to make a block. Drag a block to move it, pull its top or bottom edge to resize. Press Esc to cancel a drag.</p>';
}
function questHTML() {
  var st = stats(), L = lvl(st.xp), td = tk(), i, h = '';
  h += '<div class="qtop"><div class="lvl"><small>Level</small>' + L.n + '</div><div><div class="xpb"><i style="width:' + Math.round(L.p * 100) + '%"></i></div><div class="xpt">' + st.xp + ' XP · ' + (L.hi - st.xp) + ' to level ' + (L.n + 1) + '</div></div></div>';
  h += '<div class="stats"><div class="stat"><b>' + st.total + '</b><small>Completed</small></div><div class="stat"><b>' + st.streak + '</b><small>Day streak</small></div><div class="stat"><b>' + st.best + '</b><small>Best streak</small></div><div class="stat"><b>' + st.bestDay + '</b><small>Best day</small></div></div>';
  var jan = new Date(qy, 0, 1), off = (jan.getDay() + 6) % 7, days = Math.round((new Date(qy + 1, 0, 1) - jan) / 86400000), weeks = Math.ceil((off + days) / 7), cells = '', mons = '';
  for (var w = 0; w < weeks; w++) for (var d = 0; d < 7; d++) {
    var idx = w * 7 + d - off;
    if (idx < 0 || idx >= days) { cells += '<i class="hc x"></i>'; continue; }
    var k = key(new Date(qy, 0, 1 + idx)), n = st.c[k] || 0, lv = n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 5 ? 3 : 4;
    cells += '<i class="hc l' + lv + (k > td ? ' fu' : '') + '" title="' + n + (n === 1 ? ' task' : ' tasks') + ' · ' + sd(k) + '"></i>';
  }
  for (var m = 0; m < 12; m++) { var wk = Math.floor((off + Math.round((new Date(qy, m, 1) - jan) / 86400000)) / 7); mons += '<span style="grid-column:' + (wk + 1) + '">' + MONTHS[m].slice(0, 3) + '</span>'; }
  h += '<div class="qh">Activity</div><div class="heatw"><div class="heatin"><div class="hmon" style="grid-template-columns:repeat(' + weeks + ',1fr)">' + mons + '</div><div class="hday"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span></span></div><div class="heat" style="grid-template-columns:repeat(' + weeks + ',1fr)">' + cells + '</div></div></div>';
  h += '<div class="legend">Less <i class="hc"></i><i class="hc l1"></i><i class="hc l2"></i><i class="hc l3"></i><i class="hc l4"></i> More</div>';
  h += '<div class="qh">Collection</div><div class="chest">';
  ITEMS.forEach(function (it) { var n = st.inv[it.id] || 0; h += '<div class="slot' + (n ? '' : ' empty') + '" title="' + it.name + ' · ' + it.how + '"><img class="ic" src="' + icon(it.id) + '" alt="">' + (n ? '<b>' + n + '</b>' : '') + '</div>'; });
  h += '</div><div class="qh">Recent finds</div>';
  if (!st.log.length) h += '<p class="none">Finish a task to find your first item.</p>';
  st.log.slice(0, 8).forEach(function (l) { h += '<div class="loot"><img class="ic" src="' + icon(l.item) + '" alt=""><span>' + itemName(l.item) + ' · ' + esc(l.title) + '</span><small>' + sd(l.k) + '</small></div>'; });
  h += '<div class="qh">Backup</div><div class="bk"><textarea class="fld" id="bk" rows="3" placeholder="Your backup appears here. Paste one here to restore."></textarea><div class="qb"><button class="btn" id="bkShow">Show backup</button><button class="btn" id="bkLoad">Restore</button></div></div>';
  return h;
}
function rowHTML(t, k) {
  var dn = isDone(t, k), meta = [], m = tm(t, k);
  if (m.s != null) meta.push(fm(m.s) + '–' + fm(Math.min(1440, m.e)));
  if (t.rep !== 'none') meta.push(REPN[t.rep]);
  if (t.deadline) meta.push('due ' + sd(t.deadline));
  return '<div class="row' + (dn ? ' done' : '') + '" draggable="true" data-id="' + t.id + '" data-k="' + k + '" style="--pc:var(--p' + t.pri + ')"><button class="chk' + (dn ? ' on' : '') + '" data-a="c"></button><div class="rt"><span>' + esc(t.title) + '</span>' + (meta.length ? '<small>' + meta.join(' · ') + '</small>' : '') + '</div></div>';
}
function renderAside() {
  var d = parse(cur), td = tk(), h = '', items = occ(cur), dues = dueOn(cur), od = overdue(), ib = inbox();
  $('selTitle').textContent = DOWF[(d.getDay() + 6) % 7] + (cur === td ? ' · Today' : '');
  $('selSub').textContent = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  if (od.length) { h += '<div class="sec bad">Overdue</div>'; od.slice(0, 5).forEach(function (t) { h += rowHTML(t, t.date || cur); }); }
  h += '<div class="sec">Planned</div>';
  if (!items.length && !dues.length) h += '<p class="none">Nothing planned for this day.</p>';
  items.forEach(function (t) { h += rowHTML(t, cur); });
  dues.forEach(function (t) { h += rowHTML(t, t.date || cur); });
  h += '<div class="sec">To-do list</div>';
  if (!ib.length) h += '<p class="none">Your list is empty.</p>';
  ib.forEach(function (t) { h += rowHTML(t, cur); });
  $('todo').innerHTML = h;
}
function titleFor() {
  if (mode === 'month') return MONTHS[vm.getMonth()] + '<span>' + vm.getFullYear() + '</span>';
  if (mode === 'week') { var w = weekDays(cur), a = parse(w[0]), b = parse(w[6]); return a.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' – ' + b.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + '<span>' + b.getFullYear() + '</span>'; }
  if (mode === 'day') { var d = parse(cur); return d.toLocaleDateString('en-GB', { weekday: 'long' }) + '<span>' + d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + '</span>'; }
  return 'Quest log<span>' + qy + '</span>';
}
function render(fresh) {
  var v = $('vw'), had = $('tg') ? $('tg').scrollTop : null, sig = mode;
  Array.prototype.forEach.call($('tabs').children, function (b) { b.classList.toggle('on', b.dataset.v === mode); });
  $('title').innerHTML = titleFor();
  $('undo').disabled = !UN.length;
  if (mode === 'month') { v.innerHTML = monthHTML(); }
  else if (mode === 'week' || mode === 'day') {
    var days = mode === 'week' ? weekDays(cur) : [cur];
    v.innerHTML = gridHTML(days); bindGrid();
    var tg = $('tg');
    if (!fresh && had != null && lastRender === sig) tg.scrollTop = had;
    else {
      var first = 1440; days.forEach(function (k) { occ(k).forEach(function (t) { var m = tm(t, k); if (m.s != null && m.s < first) first = m.s; }); });
      var want = first < 1440 ? first - 60 : (days.indexOf(tk()) >= 0 ? (new Date().getHours() - 1) * 60 : 7 * 60);
      tg.scrollTop = Math.max(0, want) / 60 * HP;
    }
  } else { v.innerHTML = questHTML(); }
  lastRender = sig; renderAside();
}

/* =====================================================================
   Time grid: create, move, resize (mouse/pen) and tap (touch)
   ===================================================================== */
var dragId = null, cancelDrag = null;
function mkGhost(t, cls) {
  var gh = document.createElement('div'); gh.className = 'blk ghostb ' + (cls || ''); gh.style.setProperty('--pc', 'var(--p' + t.pri + ')');
  gh.innerHTML = '<div class="bt"><b></b><small></small></div>'; gh.querySelector('b').textContent = t.title || 'New task'; return gh;
}
function bindGrid() {
  var tg = $('tg'), body = $('tgb'), D = null, lastPT = 'mouse', raf = 0;
  function geo() { var r = body.getBoundingClientRect(), cols = body.querySelectorAll('.col'); return { r: r, n: cols.length, cw: (r.width - GW) / cols.length, cols: cols }; }
  function colAt(g, x) { return Math.max(0, Math.min(g.n - 1, Math.floor((x - g.r.left - GW) / g.cw))); }
  function mAt(g, y) { return (y - g.r.top) / HP * 60; }
  function snap(m) { return Math.round(m / 15) * 15; }
  function place(gh, nk, s, e) {
    var col = body.querySelector('.col[data-k="' + nk + '"]'); if (!col) return;
    if (gh.parentNode !== col) col.appendChild(gh);
    gh.style.top = (s / 60 * HP) + 'px'; gh.style.height = Math.max(14, (e - s) / 60 * HP - 2) + 'px'; gh.style.left = '2px'; gh.style.right = '12px';
    gh.querySelector('small').textContent = fm(s) + '–' + fm(Math.min(1440, e)); gh.classList.toggle('short', (e - s) / 60 * HP < 34);
  }
  function newTask(k, s, e) { return mkTask({ date: k, start: s, end: e }); }
  function detach() { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', abort); cancelAnimationFrame(raf); raf = 0; cancelDrag = null; }
  function clean(d) { if (d.gh && d.gh.parentNode) d.gh.remove(); if (d.el) d.el.classList.remove('dim'); }
  function upd() {
    var g = geo(), m = mAt(g, D.ly), nk = g.cols[colAt(g, D.lx)].dataset.k, s, e;
    if (D.type === 'new') { var m1 = Math.max(0, Math.min(1440, snap(m))); s = Math.min(D.m0, m1); e = Math.max(D.m0, m1); if (e - s < 15) e = s + 15; if (e > 1440) { e = 1440; s = Math.min(s, 1425); } D.ns = s; D.ne = e; D.nk = D.k; }
    else if (D.type === 'move') { var dur = D.e0 - D.s0; s = Math.max(0, Math.min(1440 - dur, snap(m - D.off))); D.ns = s; D.ne = s + dur; D.nk = D.t.rep !== 'none' ? D.k : nk; }
    else if (D.type === 'bot') { D.ns = D.s0; D.ne = Math.max(D.s0 + 15, Math.min(1440, snap(m))); D.nk = D.k; }
    else { D.ns = Math.max(0, Math.min(D.e0 - 15, snap(m))); D.ne = D.e0; D.nk = D.k; }
    place(D.gh, D.nk, D.ns, D.ne);
  }
  function auto() {
    if (!D || !D.moved) { raf = 0; return; }
    var tr = tg.getBoundingClientRect(), top = tr.top + 84, bot = tr.bottom - 30, sp = 0;
    if (D.ly < top) sp = -Math.min(20, (top - D.ly) / 3 + 2); else if (D.ly > bot) sp = Math.min(20, (D.ly - bot) / 3 + 2);
    if (sp) { tg.scrollTop += sp; upd(); }
    raf = requestAnimationFrame(auto);
  }
  function mv(e) {
    if (!D) return; D.lx = e.clientX; D.ly = e.clientY;
    if (!D.moved) {
      if (Math.hypot(e.clientX - D.x0, e.clientY - D.y0) < 4) return;
      D.moved = true;
      if (D.type === 'new') D.gh = mkGhost(D.t, 'newb'); else { D.gh = mkGhost(D.t); D.el.classList.add('dim'); }
      raf = requestAnimationFrame(auto);
    }
    upd();
  }
  function abort() { if (!D) return; var d = D; D = null; detach(); clean(d); }
  function up() {
    if (!D) return;
    var d = D; D = null; detach();
    if (d.type === 'new') {
      var s, e;
      if (!d.moved) { s = Math.max(0, Math.min(1380, d.m0)); e = s + 60; } else { s = d.ns; e = d.ne; }
      var t = newTask(d.k, s, e), gh = d.gh || mkGhost(t, 'newb'); place(gh, d.k, s, e);
      openQuick(t, gh.getBoundingClientRect(), gh); return;
    }
    if (!d.moved) { clean(d); openEd(d.t, false, d.k); return; }
    if (d.ns === d.s0 && d.ne === d.e0 && d.nk === d.k) { clean(d); return; }
    var t0 = d.t, rect = d.gh.getBoundingClientRect();
    if (t0.rep !== 'none') {
      askScope(rect, function (scope) { applyTime(t0, d.k, d.nk, d.ns, d.ne, scope); }, function () { clean(d); });
    } else { clean(d); applyTime(t0, d.k, d.nk, d.ns, d.ne, 'all'); }
  }
  body.addEventListener('pointerdown', function (e) {
    lastPT = e.pointerType;
    if (e.pointerType === 'touch' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.target.closest('.chk')) return;
    closePop(true);
    var g = geo(), b = e.target.closest('.blk');
    if (b) {
      var t = byId(b.dataset.id); if (!t) return;
      var k = b.dataset.k, m = tm(t, k), br = b.getBoundingClientRect();
      var type = (e.clientY - br.top <= 6 && br.height > 22) ? 'top' : (br.bottom - e.clientY <= 7) ? 'bot' : 'move';
      D = { type: type, t: t, k: k, el: b, s0: m.s, e0: m.e, off: mAt(g, e.clientY) - m.s, ns: m.s, ne: m.e, nk: k };
    } else {
      var k2 = g.cols[colAt(g, e.clientX)].dataset.k, m0 = Math.max(0, Math.min(1440, snap(mAt(g, e.clientY))));
      D = { type: 'new', k: k2, nk: k2, m0: m0, ns: m0, ne: m0 + 15, t: newTask(k2, m0, m0 + 15) };
    }
    D.x0 = D.lx = e.clientX; D.y0 = D.ly = e.clientY; D.moved = false;
    cancelDrag = abort;
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', abort);
    e.preventDefault();
  });
  body.addEventListener('click', function (e) {
    var c = e.target.closest('.chk');
    if (c) { var bb = c.closest('.blk'); if (bb) { var tt = byId(bb.dataset.id); if (tt) toggle(tt, bb.dataset.k); } return; }
    if (lastPT === 'mouse' || lastPT === 'pen') return;       // mouse is handled by pointer events above
    var b2 = e.target.closest('.blk');
    if (b2) { var t2 = byId(b2.dataset.id); if (t2) openEd(t2, false, b2.dataset.k); return; }
    var g = geo(), k = g.cols[colAt(g, e.clientX)].dataset.k, s = Math.max(0, Math.min(1380, snap(mAt(g, e.clientY))));
    var t3 = newTask(k, s, s + 60), gh = mkGhost(t3, 'newb'); place(gh, k, s, s + 60); openQuick(t3, gh.getBoundingClientRect(), gh);
  });
  /* drag a task from the list onto the grid */
  function dropLine(col, y) { var l = col.querySelector('.dropline'); if (!l) { l = document.createElement('div'); l.className = 'dropline'; col.appendChild(l); } l.style.top = y + 'px'; }
  function clearDrop() { Array.prototype.forEach.call(body.querySelectorAll('.dropline'), function (l) { l.remove(); }); Array.prototype.forEach.call(body.querySelectorAll('.col.dropc'), function (c) { c.classList.remove('dropc'); }); }
  body.addEventListener('dragover', function (e) {
    if (!dragId) return; e.preventDefault(); clearDrop();
    var g = geo(), col = g.cols[colAt(g, e.clientX)]; col.classList.add('dropc'); dropLine(col, Math.max(0, Math.min(1440, snap(mAt(g, e.clientY)))) / 60 * HP);
  });
  body.addEventListener('dragleave', function (e) { if (!body.contains(e.relatedTarget)) clearDrop(); });
  body.addEventListener('drop', function (e) {
    if (!dragId) return; e.preventDefault(); clearDrop();
    var t = byId(dragId); dragId = null; if (!t) return;
    var g = geo(), k = g.cols[colAt(g, e.clientX)].dataset.k, m = snap(mAt(g, e.clientY));
    var old = tm(t, k), dur = (old.s != null && old.e != null) ? old.e - old.s : 60;
    var s = Math.max(0, Math.min(1440 - dur, m));
    mark(); if (t.rep === 'none' || !t.date) t.date = k; t.start = s; t.end = s + dur; if (t.ov) t.ov = {}; persist(); cur = k; render();
  });
  Array.prototype.forEach.call(document.querySelectorAll('#tg .un'), function (u) {
    u.addEventListener('dragover', function (e) { if (dragId) e.preventDefault(); });
    u.addEventListener('drop', function (e) {
      if (!dragId) return; e.preventDefault(); var t = byId(dragId); dragId = null; if (!t) return;
      mark(); if (t.rep === 'none' || !t.date) t.date = u.dataset.k; t.start = null; t.end = null; t.ov = {}; persist(); render();
    });
  });
}
function applyTime(t, k, nk, ns, ne, scope) {
  mark();
  if (t.rep !== 'none') {
    if (scope === 'one') { t.ov = t.ov || {}; t.ov[k] = { s: ns, e: ne }; }
    else { t.start = ns; t.end = ne; if (t.ov) delete t.ov[k]; }
  } else { t.date = nk; t.start = ns; t.end = ne; t.ov = {}; }
  persist(); render();
}

/* =====================================================================
   Editor dialog
   ===================================================================== */
var ed = null;
function minOf(v) { if (!v) return null; var p = v.split(':'); return (+p[0]) * 60 + (+p[1]); }
function openEd(t, isNew, k) {
  closePop(true);
  ed = { t: JSON.parse(JSON.stringify(t)), isNew: isNew, k: k || cur, real: isNew ? null : t };
  var e = ed.t, rec = !isNew && t.rep !== 'none', m = isNew ? { s: e.start, e: e.end } : tm(t, ed.k);
  if (rec) { e.start = m.s; e.end = m.e; }
  var h = '<div class="dlg-bg" data-a="x"></div><div class="card dlg-box"><h2>' + (isNew ? 'New task' : 'Edit task') + '</h2>';
  h += '<label>Title<input class="fld" id="e-title" type="text" maxlength="100" value="' + esc(e.title) + '"></label>';
  h += '<div class="r3"><label>Date<input class="fld" type="date" id="e-date" value="' + (e.date || '') + '"></label><label>Start<input class="fld" type="time" id="e-s" step="900" value="' + (m.s != null ? fm(m.s) : '') + '"></label><label>End<input class="fld" type="time" id="e-e" step="900" value="' + (m.e != null && m.s != null ? fm(Math.min(1439, m.e)) : '') + '"></label></div>';
  if (rec) h += '<label class="cb"><input type="checkbox" id="e-one"> Change the time for this day only</label>';
  h += '<label>Repeat<select class="fld" id="e-rep">' + ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly', 'custom'].map(function (r) { return '<option value="' + r + '"' + (e.rep === r ? ' selected' : '') + '>' + (r === 'none' ? 'Does not repeat' : r === 'custom' ? 'Custom days' : r.charAt(0).toUpperCase() + r.slice(1)) + '</option>'; }).join('') + '</select></label>';
  h += '<div class="days" id="e-days">' + DOW.map(function (d, i) { return '<button type="button" class="btn' + (e.days.indexOf(i) >= 0 ? ' on' : '') + '" data-d="' + i + '">' + d + '</button>'; }).join('') + '</div>';
  h += '<label id="e-ul">Repeat until (optional)<input class="fld" type="date" id="e-until" value="' + (e.until || '') + '"></label>';
  h += '<label>Priority<div class="seg" id="e-pri">' + PRIN.map(function (n, i) { return '<button type="button" class="btn' + (e.pri === i ? ' on' : '') + '" data-p="' + i + '">' + n + '</button>'; }).join('') + '</div></label>';
  h += '<label id="e-dl">Deadline (optional)<input class="fld" type="date" id="e-dead" value="' + (e.deadline || '') + '"></label>';
  h += '<label>Notes<textarea class="fld" id="e-notes" rows="3">' + esc(e.notes) + '</textarea></label>';
  h += '<div class="dfoot">' + (isNew ? '' : (rec ? '<button class="btn danger" data-a="del1">Delete this day</button><button class="btn danger" data-a="delall">Delete all</button>' : '<button class="btn danger" data-a="delall">Delete</button>')) + '<span class="sp"></span><button class="btn ghost" data-a="x">Cancel</button><button class="btn primary" data-a="save">Save</button></div></div>';
  $('dlg').innerHTML = h; $('dlg').classList.add('on'); edSync();
  setTimeout(function () { var i = $('e-title'); if (i) i.focus(); }, 30);
}
function edSync() {
  var rep = $('e-rep').value;
  $('e-days').style.display = rep === 'custom' ? 'flex' : 'none';
  $('e-ul').style.display = rep === 'none' ? 'none' : 'grid';
  $('e-dl').style.display = rep === 'none' ? 'grid' : 'none';
}
function closeEd() { ed = null; $('dlg').classList.remove('on'); $('dlg').innerHTML = ''; }
function saveEd() {
  if (!ed) return;
  var e = ed.t, title = $('e-title').value.trim();
  if (!title) { $('e-title').focus(); return; }
  e.title = title; e.date = $('e-date').value || null;
  var s0 = minOf($('e-s').value), e0 = minOf($('e-e').value);
  e.rep = $('e-rep').value; e.until = $('e-until').value || null; e.deadline = e.rep === 'none' ? ($('e-dead').value || null) : null; e.notes = $('e-notes').value;
  e.days = []; Array.prototype.forEach.call($('e-days').children, function (b) { if (b.classList.contains('on')) e.days.push(+b.dataset.d); });
  if (e.rep === 'custom' && !e.days.length) { var bd = parse(e.date || ed.k); e.days = [(bd.getDay() + 6) % 7]; }
  if (s0 == null) { e0 = null; } else { if (e0 == null || e0 <= s0) e0 = Math.min(1440, s0 + (e0 == null ? 60 : 30)); }
  e.start = s0; e.end = e0;
  if (!e.date && (s0 != null || e.rep !== 'none')) e.date = ed.k;
  if (!e.date) { e.start = null; e.end = null; e.rep = 'none'; }
  mark();
  if (ed.isNew) { S.tasks.push(e); }
  else {
    var r = ed.real, one = $('e-one') && $('e-one').checked && r.rep !== 'none' && e.rep === r.rep && s0 != null;
    if (one) {
      ['title', 'notes', 'pri', 'days', 'until'].forEach(function (f) { r[f] = e[f]; });
      r.ov = r.ov || {}; r.ov[ed.k] = { s: s0, e: e0 };
    } else {
      var keep = r.ov; for (var f in e) r[f] = e[f]; r.ov = (r.rep !== 'none' && keep) ? keep : {};
      if (r.rep !== 'none' && keep && keep[ed.k] && !$('e-one')) delete r.ov[ed.k];
    }
  }
  var ds = e.date; persist(); closeEd();
  if (ds && mode === 'day' && e.rep === 'none') cur = ds;
  render();
}
function delTask(mode_) {
  if (!ed || ed.isNew) return;
  var r = ed.real; mark();
  if (mode_ === 'one') { r.skip = r.skip || []; if (r.skip.indexOf(ed.k) < 0) r.skip.push(ed.k); }
  else {
    Object.keys(r.done).forEach(function (k) { S.log.push({ id: r.id, pri: r.pri, title: r.title, k: k, t: r.done[k].t || 0 }); });
    var i = S.tasks.indexOf(r); if (i >= 0) S.tasks.splice(i, 1);
  }
  persist(); closeEd(); render(); toast('<div><b>Task deleted</b></div>', { undo: true });
}
$('dlg').addEventListener('click', function (e) {
  var b = e.target.closest('[data-a]');
  if (b) { var a = b.dataset.a; if (a === 'x') closeEd(); else if (a === 'save') saveEd(); else if (a === 'del1') delTask('one'); else if (a === 'delall') delTask('all'); return; }
  var d = e.target.closest('#e-days .btn'); if (d) { d.classList.toggle('on'); return; }
  var p = e.target.closest('#e-pri .btn'); if (p) { ed.t.pri = +p.dataset.p; Array.prototype.forEach.call($('e-pri').children, function (x) { x.classList.toggle('on', x === p); }); }
});
$('dlg').addEventListener('change', function (e) { if (e.target.id === 'e-rep') edSync(); });
$('dlg').addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'e-title') saveEd(); });

/* =====================================================================
   Wiring
   ===================================================================== */
function setMode(m) { mode = m; try { localStorage.setItem('yuki.mode', m); } catch (e) {} if (m === 'month') { var p = parse(cur); vm = new Date(p.getFullYear(), p.getMonth(), 1); } closePop(true); render(true); }
function goDate(k) { cur = k; var p = parse(k); vm = new Date(p.getFullYear(), p.getMonth(), 1); }
function stepNav(n) {
  if (mode === 'month') vm = new Date(vm.getFullYear(), vm.getMonth() + n, 1);
  else if (mode === 'week') goDate(addDays(cur, 7 * n));
  else if (mode === 'day') goDate(addDays(cur, n));
  else qy += n;
  closePop(true); render(true);
}
$('tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-v]'); if (b) setMode(b.dataset.v); });
$('prev').onclick = function () { stepNav(-1); }; $('next').onclick = function () { stepNav(1); };
$('today').onclick = function () { goDate(tk()); qy = new Date().getFullYear(); closePop(true); render(true); };

$('vw').addEventListener('click', function (e) {
  var c = e.target.closest('.chk');
  if (c) { var ch = c.closest('.chip'); if (ch) { var t0 = byId(ch.dataset.id); if (t0) toggle(t0, ch.dataset.k || cur); } return; }
  var chip = e.target.closest('.chip');
  if (chip && mode !== 'quest') { var t = byId(chip.dataset.id); if (t) openEd(t, false, chip.dataset.k || cur); return; }
  var hd = e.target.closest('.ch');
  if (hd) { cur = hd.dataset.k; var p = parse(cur); vm = new Date(p.getFullYear(), p.getMonth(), 1); if (mode === 'week') render(); return; }
  var d = e.target.closest('.day');
  if (d && mode === 'month') {
    var k = d.dataset.k, a = e.target.closest('[data-a]');
    if (a && a.dataset.a === 'add') { var nt = mkTask({ date: k }); openQuick(nt, d.getBoundingClientRect(), null); return; }
    if (a && a.dataset.a === 'open') { goDate(k); setMode('day'); return; }
    goDate(k); render(); return;
  }
  if (e.target.id === 'bkShow') $('bk').value = JSON.stringify(S);
  if (e.target.id === 'bkLoad') {
    try {
      var o = JSON.parse($('bk').value); o = o && o.data ? o.data : o;
      if (o && Array.isArray(o.tasks)) { mark(); S = norm(o); persist(); render(); toast('<div><b>Backup restored</b><small>' + S.tasks.length + ' tasks</small></div>'); } else throw 0;
    } catch (x) { toast('<div><b>That backup could not be read</b><small>Check the text and try again</small></div>'); }
  }
});
$('vw').addEventListener('dblclick', function (e) { var d = e.target.closest('.day'); if (d && mode === 'month' && !e.target.closest('.chip')) { goDate(d.dataset.k); setMode('day'); } });
$('vw').addEventListener('dragstart', function (e) { var c = e.target.closest('.chip[draggable]'); if (c) { dragId = c.dataset.id; e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move'; } });
$('vw').addEventListener('dragend', function () { dragId = null; });
$('vw').addEventListener('dragover', function (e) { var d = e.target.closest('.day'); if (d && dragId && mode === 'month') { e.preventDefault(); d.classList.add('drop'); } });
$('vw').addEventListener('dragleave', function (e) { var d = e.target.closest('.day'); if (d) d.classList.remove('drop'); });
$('vw').addEventListener('drop', function (e) {
  var d = e.target.closest('.day'); if (!d || !dragId || mode !== 'month') return; e.preventDefault();
  var t = byId(dragId); dragId = null; if (!t) return;
  if (t.rep !== 'none' && t.date) { toast('<div><b>Repeating tasks keep their schedule</b><small>Open the task to change it</small></div>'); render(); return; }
  mark(); t.date = d.dataset.k; persist(); goDate(d.dataset.k); render();
});
$('todo').addEventListener('click', function (e) {
  var row = e.target.closest('.row'); if (!row) return; var t = byId(row.dataset.id); if (!t) return;
  if (e.target.closest('.chk')) toggle(t, row.dataset.k); else openEd(t, false, row.dataset.k);
});
$('todo').addEventListener('dragstart', function (e) { var r = e.target.closest('.row'); if (r) { dragId = r.dataset.id; e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move'; } });
$('todo').addEventListener('dragend', function () { dragId = null; });
function quickAdd() { var v = $('inp').value.trim(); if (!v) return; mark(); S.tasks.push(mkTask({ title: v })); $('inp').value = ''; persist(); render(); }
$('add').onclick = quickAdd; $('inp').addEventListener('keydown', function (e) { if (e.key === 'Enter') quickAdd(); });
$('sched').onclick = function () { var v = $('inp').value.trim(); $('inp').value = ''; openEd(mkTask({ title: v, date: cur }), true, cur); };

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') { if (cancelDrag) { cancelDrag(); return; } if (pq) { closePop(true); return; } if (ed) { closeEd(); return; } }
  if (!user || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || ed || pq) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  var k = e.key.toLowerCase();
  if (k === 'arrowleft') stepNav(-1); else if (k === 'arrowright') stepNav(1);
  else if (k === 't') $('today').click();
  else if (k === 'm') setMode('month'); else if (k === 'w') setMode('week'); else if (k === 'd') setMode('day'); else if (k === 'q') setMode('quest');
  else if (k === 'n') { e.preventDefault(); openEd(mkTask({ date: cur }), true, cur); }
});
var rzT = 0; window.addEventListener('resize', function () { clearTimeout(rzT); rzT = setTimeout(function () { if (user && (mode === 'week' || mode === 'day') && !ed && !pq) render(); }, 180); });
setInterval(function () { var n = document.querySelector('.nowl'); if (n) { var d = new Date(); n.style.top = ((d.getHours() * 60 + d.getMinutes()) / 60 * HP) + 'px'; } }, 30000);

boot();
})();
