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
function pad2(n) { return String(n).padStart(2, '0'); }
function fm24(m) { return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60); }
function fm(m) {
  if (S && S.settings && S.settings.clock === '12') { var h = Math.floor(m / 60) % 24, mm = m % 60, ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + (mm ? ':' + pad2(mm) : '') + ap; }
  return fm24(m);
}
function wsun() { return !!(S && S.settings && S.settings.ws === 'sun'); }
function dIdx(d) { return wsun() ? d.getDay() : (d.getDay() + 6) % 7; }
function dOrder() { return wsun() ? [6, 0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6]; }
function sd(k) { return parse(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); }
function uid() { return Math.random().toString(36).slice(2, 9); }
function weekDays(k) { var o = dIdx(parse(k)), s = addDays(k, -o), r = []; for (var i = 0; i < 7; i++) r.push(addDays(s, i)); return r; }

function mkTask(o) {
  var t = { id: uid(), title: '', notes: '', pri: 1, date: null, start: null, end: null, rep: 'none', days: [], until: null, deadline: null, cat: null, done: {}, ov: {}, skip: [], made: Date.now() };
  for (var k in o) t[k] = o[k];
  return t;
}
var DEFCATS = [{ id: 'study', name: 'Study', color: '#6fb1ff' }, { id: 'work', name: 'Work', color: '#ffd166' }, { id: 'health', name: 'Health', color: '#5bd17a' }, { id: 'personal', name: 'Personal', color: '#c58bff' }, { id: 'creative', name: 'Creative', color: '#ff7eb6' }];
function norm(d) {
  d = d && Array.isArray(d.tasks) ? d : { v: 2, tasks: [], log: [] };
  d.v = 2; d.log = d.log || [];
  d.cats = Array.isArray(d.cats) ? d.cats : DEFCATS.map(function (c) { return { id: c.id, name: c.name, color: c.color }; });
  var st = d.settings || {};
  d.settings = { clock: st.clock === '12' ? '12' : '24', ws: st.ws === 'sun' ? 'sun' : 'mon', view: st.view || 'last', zoom: st.zoom || 'normal' };
  d.tasks = d.tasks.map(function (t) { var n = mkTask({}); for (var k in t) n[k] = t[k]; n.done = n.done || {}; n.ov = n.ov || {}; n.skip = n.skip || []; n.days = n.days || []; n.cat = n.cat || null; return n; });
  return d;
}

var ITEMS = [
  { id: 'coal', name: 'Coal', how: 'Drops from low priority tasks' },
  { id: 'redstone', name: 'Redstone', how: 'Drops from low and normal tasks' },
  { id: 'iron', name: 'Iron', how: 'Drops from normal tasks' },
  { id: 'lapis', name: 'Lapis', how: 'Drops from normal and high tasks' },
  { id: 'gold', name: 'Gold', how: 'Drops from high priority tasks' },
  { id: 'diamond', name: 'Diamond', how: 'Rare drop from high priority tasks' },
  { id: 'emerald', name: 'Emerald', how: 'Very rare drop from high priority tasks' }
];
var TABLE = [
  [['coal', .7], ['redstone', .2], ['iron', .1]],
  [['coal', .2], ['iron', .45], ['redstone', .2], ['lapis', .15]],
  [['iron', .2], ['gold', .35], ['lapis', .15], ['diamond', .22], ['emerald', .08]]
];
function hsh(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function dropFor(id, pri, k) { var r = hsh(id + '|' + k), tb = TABLE[pri] || TABLE[1], a = 0; for (var i = 0; i < tb.length; i++) { a += tb[i][1]; if (r < a) return tb[i][0]; } return tb[tb.length - 1][0]; }
function itemName(id) { for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === id) return ITEMS[i].name; return id; }

var S = norm(null), ST = null;
var HIDE = {}; try { HIDE = JSON.parse(localStorage.getItem('yuki.hide') || '{}'); } catch (e) {}
function vis(t) { return !(t.cat && HIDE[t.cat]); }
function catOf(t) { if (!t.cat) return null; for (var i = 0; i < S.cats.length; i++) if (S.cats[i].id === t.cat) return S.cats[i]; return null; }
function catColor(t) { var c = catOf(t); return c ? c.color : 'var(--glow)'; }
function pcs(t) { return '--pc:' + catColor(t) + ';--pp:var(--p' + t.pri + ')'; }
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
  var r = S.tasks.filter(function (t) { return occurs(t, k) && vis(t); });
  r.sort(function (a, b) { var as = tm(a, k).s, bs = tm(b, k).s; as = as == null ? 1e4 : as; bs = bs == null ? 1e4 : bs; return as - bs || b.pri - a.pri; });
  return r;
}
function isDone(t, k) { return t.date ? !!t.done[k] : Object.keys(t.done).length > 0; }
function doneBase(t) { return t.date ? !!t.done[t.date] : Object.keys(t.done).length > 0; }
function dueOn(k) { return S.tasks.filter(function (t) { return t.rep === 'none' && t.deadline === k && !doneBase(t) && t.date !== k && vis(t); }); }
function overdue() { var td = tk(); return S.tasks.filter(function (t) { return t.rep === 'none' && t.deadline && t.deadline < td && !doneBase(t) && vis(t); }); }
function inbox() { var td = tk(); return S.tasks.filter(function (t) { if (t.date || !vis(t)) return false; var ks = Object.keys(t.done); return ks.length === 0 || ks.indexOf(td) >= 0; }); }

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
  ingot: ['............','............','..hhhhhhhh..','.hbbbbbbbbd.','.hbbbbbbbbd.','.hbbbbbbbbd.','.hbbbbbbbbd.','..dddddddd..','............','............','............','............'],
  gem: ['............','....hhhh....','..hhbbbbdd..','.hbbbbbbbbd.','.hbbbbbbbbd.','..bbbbbbbd..','...bbbbbd...','....bbbd....','.....bd.....','............','............','............'],
  lump: ['............','............','...dddd.....','..dbbbbd....','.dbbhbbbbd..','.dbbbbbbbbd.','.dbbbbbbbbd.','..dbbbbbbd..','...dddddd...','............','............','............'],
  dust: ['............','............','....h.......','...hbb..h...','..hbbbb.bb..','.hbbbbbbbbd.','.bbbbbbbbbd.','..dddddddd..','............','............','............','............']
};
var KIND = { iron: 'ingot', gold: 'ingot', coal: 'lump', lapis: 'lump', redstone: 'dust', diamond: 'gem', emerald: 'gem' };
var PAL = {
  iron: { h: '#f4f4f6', b: '#d1d1d6', d: '#85858c' }, gold: { h: '#fff3a6', b: '#ffd23f', d: '#b8860b' },
  coal: { h: '#5a5a60', b: '#2c2c30', d: '#131315' }, redstone: { h: '#ff9090', b: '#e02424', d: '#8a1010' },
  lapis: { h: '#86abff', b: '#2f5de0', d: '#1a2f8a' }, diamond: { h: '#dcffff', b: '#4fe5e5', d: '#1a9a9a' },
  emerald: { h: '#bcffcb', b: '#2fd466', d: '#12823a' }
};
var ICO = {};
function icon(id) {
  if (ICO[id]) return ICO[id];
  var c = document.createElement('canvas'); c.width = 12; c.height = 12;
  var x = c.getContext('2d'), sh = SHAPE[KIND[id] || 'gem'], pl = PAL[id] || PAL.iron;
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
    applySettings(); if (S.settings.view !== 'last') mode = S.settings.view; applyPanel();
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
var weather = 'snow';
try { var w0 = localStorage.getItem('yuki.weather'); if (w0 === 'none' || w0 === 'snow' || w0 === 'rain') weather = w0; } catch (e) {}
var fxc = $('fx'), fxg = fxc.getContext('2d'), fxW = 0, fxH = 0, fxT = 0;
var FX = { snow: { a: 0, t: 0, P: [], n: 110 }, rain: { a: 0, t: 0, P: [], n: 170 } };
function fxR(a, b) { return a + Math.random() * (b - a); }
function fxSize() { var d = Math.min(2, window.devicePixelRatio || 1); fxW = innerWidth; fxH = innerHeight; fxc.width = fxW * d; fxc.height = fxH * d; fxg.setTransform(d, 0, 0, d, 0, 0); }
function fxSpawn(k, init) {
  if (k === 'snow') return { x: Math.random() * fxW, y: init ? Math.random() * fxH : -10, s: 3 + Math.floor(Math.random() * 3) * 2, v: .5 + Math.random() * 1.2, d: Math.random() * 6.28, a: .5 + Math.random() * .5 };
  return { x: Math.random() * fxW, y: init ? Math.random() * fxH : -20, s: 2, l: 10 + Math.random() * 10, v: 9 + Math.random() * 7, a: .3 + Math.random() * .4 };
}
function setWeather(w) {
  weather = w; try { localStorage.setItem('yuki.weather', w); } catch (e) {}
  ['snow', 'rain'].forEach(function (k) { var l = FX[k]; l.t = (k === w) ? 1 : 0; if (l.t && !l.P.length) for (var i = 0; i < l.n; i++) l.P.push(fxSpawn(k, true)); });
  Array.prototype.forEach.call(document.querySelectorAll('#wx [data-w]'), function (b) { b.classList.toggle('on', b.dataset.w === w); });
}
function fxTick(ts) {
  requestAnimationFrame(fxTick);
  if (document.hidden) { fxT = ts; return; }
  var dts = Math.min(.1, (ts - fxT) / 1000 || .016); fxT = ts; var f = dts * 60;
  fxg.clearRect(0, 0, fxW, fxH);
  ['snow', 'rain'].forEach(function (k) {
    var l = FX[k]; l.a += (l.t - l.a) * Math.min(1, dts * 1.6);
    if (l.a < .01 && !l.t) { l.P = []; l.a = 0; return; }
    fxg.globalAlpha = l.a;
    for (var i = 0; i < l.P.length; i++) {
      var p = l.P[i];
      if (k === 'snow') {
        p.d += .02 * f; p.x += Math.sin(p.d) * .5 * f; p.y += p.v * f;
        fxg.shadowColor = 'rgba(255,238,218,.9)'; fxg.shadowBlur = 8; fxg.fillStyle = 'rgba(255,238,218,' + p.a + ')'; fxg.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
      } else {
        p.y += p.v * f; p.x -= 1.2 * f;
        fxg.shadowColor = 'rgba(150,190,230,.8)'; fxg.shadowBlur = 6; fxg.fillStyle = 'rgba(150,190,230,' + p.a + ')'; fxg.fillRect(Math.round(p.x), Math.round(p.y), p.s, Math.round(p.l));
      }
      if ((p.y > fxH + 20 || p.x < -10) && l.t) l.P[i] = fxSpawn(k, false);
    }
  });
  fxg.globalAlpha = 1; fxg.shadowBlur = 0;
}
$('wx').addEventListener('click', function (e) { var b = e.target.closest('[data-w]'); if (b) setWeather(b.dataset.w); });
addEventListener('resize', fxSize); fxSize(); setWeather(weather); requestAnimationFrame(fxTick);

/* =====================================================================
   Toasts, popover
   ===================================================================== */
function toast(html, o) {
  var d = document.createElement('div'); d.className = 'toast'; d.innerHTML = html;
  if (o && o.undo) { var b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Undo'; b.onclick = function () { undo(); d.remove(); }; d.appendChild(b); }
  var tc = $('toasts'); tc.appendChild(d); while (tc.children.length > 3) tc.removeChild(tc.firstChild);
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
function catDots(task) {
  var h = '<button class="cdot' + (!task.cat ? ' on' : '') + '" data-c="" style="--c:var(--glow)" title="No category"></button>';
  S.cats.forEach(function (c) { h += '<button class="cdot' + (task.cat === c.id ? ' on' : '') + '" data-c="' + esc(c.id) + '" style="--c:' + esc(c.color) + '" title="' + esc(c.name) + '"></button>'; });
  return h;
}
function openQuick(task, rect, ghost) {
  closePop(true);
  var h = '<div class="qp"><input class="fld" id="q-t" placeholder="Add title" maxlength="100" value="' + esc(task.title) + '"><div class="qm">' + qLabel(task) + '</div>' +
    '<div class="dots"><span>Priority</span>' + [0, 1, 2].map(function (i) { return '<button class="dot' + (task.pri === i ? ' on' : '') + '" data-p="' + i + '" style="--c:var(--p' + i + ')" title="' + PRIN[i] + '"></button>'; }).join('') + '</div>' +
    '<div class="dots"><span>Category</span>' + catDots(task) + '</div>' +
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
  var cd = e.target.closest('.cdot');
  if (cd && pq.kind === 'quick') { pq.task.cat = cd.dataset.c || null; Array.prototype.forEach.call(document.querySelectorAll('#pop .cdot'), function (x) { x.classList.toggle('on', x === cd); }); if (pq.ghost) pq.ghost.style.setProperty('--pc', catColor(pq.task)); return; }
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
  var first = dIdx(vm), start = new Date(vm.getFullYear(), vm.getMonth(), 1 - first), td = tk(), i, h;
  h = '<div class="dow">' + dOrder().map(function (i) { return '<div>' + DOW[i] + '</div>'; }).join('') + '</div><div class="grid" id="grid">';
  for (i = 0; i < 42; i++) {
    var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), k = key(d);
    if (i === 35 && d.getMonth() !== vm.getMonth()) break;
    var all = occ(k).map(function (t) { return { t: t, due: 0 }; }).concat(dueOn(k).map(function (t) { return { t: t, due: 1 }; }));
    var cls = 'day' + (d.getMonth() !== vm.getMonth() ? ' out' : '') + (k === td ? ' today' : '') + (k === cur ? ' sel' : '');
    var chips = all.slice(0, 3).map(function (o) {
      var t = o.t, dn = !o.due && isDone(t, k), m = tm(t, k);
      return '<span class="chip' + (dn ? ' done' : '') + (o.due ? ' due' : '') + '" draggable="true" data-id="' + t.id + '" data-k="' + k + '" style="' + pcs(t) + '">' + (o.due ? 'Due · ' : (m.s != null ? fm(m.s) + ' ' : '')) + esc(t.title) + '</span>';
    }).join('');
    var more = all.length > 3 ? '<span class="more">+' + (all.length - 3) + ' more</span>' : '';
    var pips = all.slice(0, 4).map(function (o) { return '<i style="' + pcs(o.t) + '"></i>'; }).join('');
    h += '<div class="' + cls + '" data-k="' + k + '" tabindex="0"><b class="dn" data-a="open">' + d.getDate() + '</b><span class="addb" data-a="add">+</span>' + chips + more + (pips ? '<span class="pips">' + pips + '</span>' : '') + '</div>';
  }
  return h + '</div>';
}
function unHTML(k) {
  var h = '';
  occ(k).forEach(function (t) {
    if (tm(t, k).s != null) return;
    var dn = isDone(t, k);
    h += '<span class="chip' + (dn ? ' done' : '') + '" draggable="true" data-id="' + t.id + '" data-k="' + k + '" style="' + pcs(t) + '"><button class="chk' + (dn ? ' on' : '') + '" data-a="c"></button>' + esc(t.title) + '</span>';
  });
  dueOn(k).forEach(function (t) { h += '<span class="chip due" data-id="' + t.id + '" data-k="' + k + '" style="' + pcs(t) + '">Due · ' + esc(t.title) + '</span>'; });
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
    h += '<div class="blk' + (dn ? ' done' : '') + (short ? ' short' : '') + '" data-id="' + t.id + '" data-k="' + k + '" style="' + pcs(t) + ';--z:' + z + ';top:' + (b.s / 60 * HP) + 'px;height:' + hg + 'px;left:' + l + ';width:' + w + '">' +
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
  return h + '</div></div><p class="hint2">Drag on the grid to make a block. Drag a block to move it, pull its top or bottom edge to resize. Hold Ctrl or Alt while dragging to copy a block. Press Esc to cancel a drag.</p>';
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
  h += '<div class="qh">Chest</div><div class="chest">';
  ITEMS.forEach(function (it) { var n = st.inv[it.id] || 0; h += '<div class="slot' + (n ? '' : ' empty') + '" title="' + it.name + ' · ' + it.how + '"><img class="ic" src="' + icon(it.id) + '" alt="">' + (n ? '<b>' + n + '</b>' : '') + '</div>'; });
  h += '</div><div class="qh">Recent loot</div>';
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
  return '<div class="row' + (dn ? ' done' : '') + '" draggable="true" data-id="' + t.id + '" data-k="' + k + '" style="' + pcs(t) + '"><button class="chk' + (dn ? ' on' : '') + '" data-a="c"></button><div class="rt"><span>' + esc(t.title) + '</span>' + (meta.length ? '<small>' + meta.join(' · ') + '</small>' : '') + '</div><i class="pd"></i></div>';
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
  renderCF();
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
  var gh = document.createElement('div'); gh.className = 'blk ghostb ' + (cls || ''); gh.style.setProperty('--pc', catColor(t)); gh.style.setProperty('--pp', 'var(--p' + t.pri + ')');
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
      if (D.type === 'new') D.gh = mkGhost(D.t, 'newb'); else { D.gh = mkGhost(D.t); if (!D.copy) D.el.classList.add('dim'); }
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
    if (d.copy) {
      clean(d); mark(); var cp = JSON.parse(JSON.stringify(d.t)); cp.id = uid(); cp.done = {}; cp.ov = {}; cp.skip = []; cp.rep = 'none'; cp.days = []; cp.until = null; cp.deadline = null; cp.date = d.nk; cp.start = d.ns; cp.end = d.ne; cp.made = Date.now();
      S.tasks.push(cp); persist(); render(); toast('<div><b>Block copied</b></div>', { undo: true }); return;
    }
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
      D = { type: type, t: t, k: k, el: b, s0: m.s, e0: m.e, off: mAt(g, e.clientY) - m.s, ns: m.s, ne: m.e, nk: k, copy: (e.ctrlKey || e.altKey) && type === 'move' };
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
  h += '<div class="r3"><label>Date<input class="fld" type="date" id="e-date" value="' + (e.date || '') + '"></label><label>Start<input class="fld" type="time" id="e-s" step="900" value="' + (m.s != null ? fm24(m.s) : '') + '"></label><label>End<input class="fld" type="time" id="e-e" step="900" value="' + (m.e != null && m.s != null ? fm24(Math.min(1439, m.e)) : '') + '"></label></div>';
  if (rec) h += '<label class="cb"><input type="checkbox" id="e-one"> Change the time for this day only</label>';
  h += '<label>Repeat<select class="fld" id="e-rep">' + ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly', 'custom'].map(function (r) { return '<option value="' + r + '"' + (e.rep === r ? ' selected' : '') + '>' + (r === 'none' ? 'Does not repeat' : r === 'custom' ? 'Custom days' : r.charAt(0).toUpperCase() + r.slice(1)) + '</option>'; }).join('') + '</select></label>';
  h += '<div class="days" id="e-days">' + dOrder().map(function (i) { return '<button type="button" class="btn' + (e.days.indexOf(i) >= 0 ? ' on' : '') + '" data-d="' + i + '">' + DOW[i] + '</button>'; }).join('') + '</div>';
  h += '<label id="e-ul">Repeat until (optional)<input class="fld" type="date" id="e-until" value="' + (e.until || '') + '"></label>';
  h += '<label>Category<select class="fld" id="e-cat"><option value="">No category</option>' + S.cats.map(function (c) { return '<option value="' + esc(c.id) + '"' + (e.cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>';
  h += '<label>Priority<div class="seg" id="e-pri">' + PRIN.map(function (n, i) { return '<button type="button" class="btn' + (e.pri === i ? ' on' : '') + '" data-p="' + i + '">' + n + '</button>'; }).join('') + '</div></label>';
  h += '<label id="e-dl">Deadline (optional)<input class="fld" type="date" id="e-dead" value="' + (e.deadline || '') + '"></label>';
  h += '<label>Notes<textarea class="fld" id="e-notes" rows="3">' + esc(e.notes) + '</textarea></label>';
  h += '<div class="dfoot">' + (isNew ? '' : (rec ? '<button class="btn danger" data-a="del1">Delete this day</button><button class="btn danger" data-a="delall">Delete all</button>' : '<button class="btn danger" data-a="delall">Delete</button>')) + (isNew ? '' : '<button class="btn" data-a="dup">Duplicate</button>') + '<span class="sp"></span><button class="btn ghost" data-a="x">Cancel</button><button class="btn primary" data-a="save">Save</button></div></div>';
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
  e.title = title; e.cat = $('e-cat').value || null; e.date = $('e-date').value || null;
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
      ['title', 'notes', 'pri', 'cat', 'days', 'until'].forEach(function (f) { r[f] = e[f]; });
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
  if (b) { var a = b.dataset.a; if (a === 'x') closeEd(); else if (a === 'save') saveEd(); else if (a === 'del1') delTask('one'); else if (a === 'delall') delTask('all'); else if (a === 'dup') dupTask(); else settingsAction(b); return; }
  var sb = e.target.closest('button[data-s]'); if (sb) { setSetting(sb.dataset.s, sb.dataset.v); return; }
  var d = e.target.closest('#e-days .btn'); if (d) { d.classList.toggle('on'); return; }
  var p = e.target.closest('#e-pri .btn'); if (p) { ed.t.pri = +p.dataset.p; Array.prototype.forEach.call($('e-pri').children, function (x) { x.classList.toggle('on', x === p); }); }
});
$('dlg').addEventListener('change', function (e) { if (e.target.id === 'e-rep') edSync(); else if (e.target.tagName === 'SELECT' && e.target.dataset.s) setSetting(e.target.dataset.s, e.target.value); else if (e.target.classList.contains('cc')) catEdit(e.target, 'color'); });
$('dlg').addEventListener('input', function (e) { if (e.target.classList.contains('cn')) catEdit(e.target, 'name'); else if (e.target.classList.contains('cc')) catEdit(e.target, 'color'); });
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
/* ---------- smart quick add ("gym tomorrow 18-19 #health !high every monday") ---------- */
var DAYIDX = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
var MONIDX = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
var MONRE = '(?:january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)';
var WDRE = '(?:monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat|sunday|sun)';
var DTRE = '(?:today|tomorrow|tmrw|tmr|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?|' + WDRE + '|\\d{1,2}(?:st|nd|rd|th)?\\s+' + MONRE + '|' + MONRE + '\\s+\\d{1,2}(?:st|nd|rd|th)?|in\\s+\\d+\\s+days?|next\\s+week)';
function fixDate(y, mo, d) { var now = new Date(), yy = y || now.getFullYear(), dt = new Date(yy, mo, d); if (!y && key(dt) < tk()) dt = new Date(yy + 1, mo, d); return key(dt); }
function toKey(tok) {
  tok = tok.toLowerCase().trim().replace(/\s+/g, ' '); var td = tk(), m;
  if (tok === 'today') return td;
  if (/^(tomorrow|tmrw|tmr)$/.test(tok)) return addDays(td, 1);
  if ((m = /^in (\d+) days?$/.exec(tok))) return addDays(td, +m[1]);
  if (tok === 'next week') return addDays(td, 7);
  if (/^\d{4}-\d{2}-\d{2}$/.test(tok)) return tok;
  if ((m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(tok))) return fixDate(m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : null, +m[2] - 1, +m[1]);
  if ((m = new RegExp('^(\\d{1,2})(?:st|nd|rd|th)? (' + MONRE + ')$').exec(tok))) return fixDate(null, MONIDX[m[2].slice(0, 3)], +m[1]);
  if ((m = new RegExp('^(' + MONRE + ') (\\d{1,2})(?:st|nd|rd|th)?$').exec(tok))) return fixDate(null, MONIDX[m[1].slice(0, 3)], +m[2]);
  if (new RegExp('^' + WDRE + '$').test(tok)) return addDays(td, (DAYIDX[tok.slice(0, 3)] - new Date().getDay() + 7) % 7);
  return null;
}
function t24(h, mi, ap) { h = +h; mi = mi ? +mi : 0; if (ap) { ap = ap.toLowerCase(); if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; } if (h > 24 || mi > 59) return null; return h * 60 + mi; }
function findCat(w) { w = w.toLowerCase(); for (var i = 0; i < S.cats.length; i++) { var c = S.cats[i]; if (c.name.toLowerCase().indexOf(w) === 0 || c.id.indexOf(w) === 0) return c; } return null; }
function parseQuick(text) {
  var s = ' ' + text + ' ', r = { title: '', date: null, start: null, end: null, pri: 1, cat: null, rep: 'none', days: [], deadline: null }, m, dur = null, anchor = null;
  function cut(re) { var x = re.exec(s); if (x) s = s.slice(0, x.index) + ' ' + s.slice(x.index + x[0].length); return x; }
  while ((m = cut(/\s#([a-z0-9_-]+)(?=\s)/i))) { var c = findCat(m[1]); if (c) r.cat = c.id; }
  if ((m = cut(/\s(!high|!!|!low|!normal)(?=\s)/i))) r.pri = /low/i.test(m[1]) ? 0 : /normal/i.test(m[1]) ? 1 : 2;
  if ((m = cut(new RegExp('\\severy\\s+(day|weekdays?|week|month|year|' + WDRE + ')(?=\\s)', 'i')))) {
    var w = m[1].toLowerCase();
    if (w === 'day') r.rep = 'daily'; else if (/^weekday/.test(w)) r.rep = 'weekdays'; else if (w === 'week') r.rep = 'weekly'; else if (w === 'month') r.rep = 'monthly'; else if (w === 'year') r.rep = 'yearly';
    else { r.rep = 'weekly'; anchor = toKey(w); }
  } else if ((m = cut(/\s(daily|weekdays|weekly|monthly|yearly)(?=\s)/i))) r.rep = ({ daily: 'daily', weekdays: 'weekdays', weekly: 'weekly', monthly: 'monthly', yearly: 'yearly' })[m[1].toLowerCase()];
  if ((m = cut(new RegExp('\\s(?:due|by)\\s+(' + DTRE + ')(?=\\s)', 'i')))) r.deadline = toKey(m[1]);
  if ((m = cut(new RegExp('\\s(?:on\\s+)?(' + DTRE + ')(?=\\s)', 'i')))) r.date = toKey(m[1]);
  if ((m = cut(/\sfor\s+(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)(?=\s)/i))) dur = Math.round(parseFloat(m[1]) * (/^h/i.test(m[2]) ? 60 : 1));
  if ((m = cut(/\s(?:at\s+|from\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|—|to|until)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?=\s)/i))) {
    var ap2 = m[6], ap1 = m[3] || ap2, a = t24(m[1], m[2], ap1), b = t24(m[4], m[5], m[6] || ap1);
    if (a != null && b != null && b <= a && !m[3] && ap2) a = t24(m[1], m[2], ap2.toLowerCase() === 'pm' ? 'am' : 'pm');
    if (a != null && b != null) { r.start = a; r.end = b > a ? b : a + 60; }
  } else if ((m = cut(/\s(?:at\s+|@)?(\d{1,2}):(\d{2})\s*(am|pm)?(?=\s)/i)) || (m = cut(/\s(?:at\s+|@)?(\d{1,2})()\s*(am|pm)(?=\s)/i))) {
    r.start = t24(m[1], m[2], m[3]);
  } else if ((m = cut(/\sat\s+(\d{1,2})(?=\s)/i))) r.start = t24(m[1], 0, null);
  if (r.start != null && r.end == null) r.end = Math.min(1440, r.start + (dur || 60));
  if (anchor && !r.date) r.date = anchor;
  if ((r.start != null || r.rep !== 'none') && !r.date) r.date = cur;
  if (r.rep !== 'none') r.deadline = null;
  var t = s.replace(/\s+/g, ' ').trim().replace(/^(?:(?:at|on|from|for|by)\s+)+/i, '').replace(/(?:\s+(?:at|on|from|for|by|due|every|@))+$/i, '').trim();
  r.title = t || text.trim();
  return r;
}
function describeQ(p) {
  var a = [];
  if (p.date) a.push(parse(p.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }));
  if (p.start != null) a.push(fm(p.start) + (p.end != null ? '–' + fm(Math.min(1440, p.end)) : ''));
  if (p.rep !== 'none') a.push('repeats ' + REPN[p.rep]);
  if (p.pri !== 1) a.push(PRIN[p.pri].toLowerCase() + ' priority');
  var c = p.cat && S.cats.filter(function (x) { return x.id === p.cat; })[0]; if (c) a.push('#' + c.name);
  if (p.deadline) a.push('due ' + sd(p.deadline));
  return a.length ? '→ ' + a.join(' · ') : '→ goes to your to-do list';
}
function qhint() { var v = $('inp').value.trim(); $('qhint').textContent = v ? describeQ(parseQuick(v)) : ''; }
function fromParsed(p) { return mkTask({ title: p.title, date: p.date, start: p.start, end: p.end, pri: p.pri, cat: p.cat, rep: p.rep, days: p.days, deadline: p.deadline }); }
function quickAdd() {
  var v = $('inp').value.trim(); if (!v) return;
  var p = parseQuick(v), t = fromParsed(p); mark(); S.tasks.push(t); $('inp').value = ''; qhint(); persist(); render();
  toast('<div><b>Added</b><small>' + esc(describeQ(p).replace('→ ', '')) + '</small></div>', { undo: true });
}
$('add').onclick = quickAdd; $('inp').addEventListener('input', qhint); $('inp').addEventListener('keydown', function (e) { if (e.key === 'Enter') quickAdd(); });
$('sched').onclick = function () { var v = $('inp').value.trim(), t = v ? fromParsed(parseQuick(v)) : mkTask({}); if (!t.date) t.date = cur; $('inp').value = ''; qhint(); openEd(t, true, t.date); };

/* ---------- search ---------- */
function nextOcc(t) { if (!t.date) return null; if (t.rep === 'none') return t.date; var td = tk(); for (var i = 0; i < 400; i++) { var k = addDays(td, i); if (occurs(t, k)) return k; } return t.date; }
function searchTasks(q) {
  q = q.trim().toLowerCase(); if (!q) return []; var td = tk();
  var res = S.tasks.filter(function (t) { var c = catOf(t); return (t.title + ' ' + t.notes + ' ' + (c ? c.name : '')).toLowerCase().indexOf(q) >= 0; });
  res.sort(function (a, b) { var ka = nextOcc(a) || '9999', kb = nextOcc(b) || '9999', pa = ka >= td ? 0 : 1, pb = kb >= td ? 0 : 1; return pa - pb || (pa ? kb.localeCompare(ka) : ka.localeCompare(kb)); });
  return res.slice(0, 12);
}
var srList = [];
function renderSearch() {
  var q = $('q').value, box = $('sr'); srList = searchTasks(q);
  if (!q.trim()) { box.hidden = true; return; }
  var h = '';
  srList.forEach(function (t, i) {
    var k = nextOcc(t), m = k ? tm(t, k) : { s: null }, c = catOf(t), meta = [];
    meta.push(k ? sd(k) : 'To-do list'); if (m.s != null) meta.push(fm(m.s)); if (t.rep !== 'none') meta.push(REPN[t.rep]); if (c) meta.push(c.name);
    h += '<button class="srr" data-i="' + i + '" style="' + pcs(t) + '"><i></i><span><b>' + esc(t.title) + '</b><small>' + esc(meta.join(' · ')) + '</small></span></button>';
  });
  box.innerHTML = h || '<p class="none" style="padding:10px 12px;margin:0">No matches.</p>'; box.hidden = false;
}
function openResult(i) {
  var t = srList[i]; if (!t) return; var k = nextOcc(t);
  $('sr').hidden = true; $('q').value = ''; $('q').blur();
  if (k) { goDate(k); if (mode === 'quest') mode = 'month'; render(true); }
  openEd(t, false, k || cur);
}
$('q').addEventListener('input', renderSearch);
$('q').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); openResult(0); } else if (e.key === 'Escape') { $('q').value = ''; $('sr').hidden = true; $('q').blur(); } });
$('sr').addEventListener('click', function (e) { var b = e.target.closest('.srr'); if (b) openResult(+b.dataset.i); });
document.addEventListener('pointerdown', function (e) { if (!e.target.closest('.search')) $('sr').hidden = true; });

/* ---------- side panel, category filter ---------- */
var panelOpen = true; try { panelOpen = localStorage.getItem('yuki.panel') !== '0'; } catch (e) {}
function applyPanel() { document.querySelector('main').classList.toggle('solo', !panelOpen); $('panelBtn').textContent = panelOpen ? 'Hide panel' : 'Show panel'; }
$('panelBtn').onclick = function () { panelOpen = !panelOpen; try { localStorage.setItem('yuki.panel', panelOpen ? '1' : '0'); } catch (e) {} applyPanel(); render(); };
function renderCF() {
  var h = ''; S.cats.forEach(function (c) { h += '<button class="cfb' + (HIDE[c.id] ? '' : ' on') + '" data-c="' + esc(c.id) + '" style="--c:' + esc(c.color) + '"><i></i>' + esc(c.name) + '</button>'; });
  $('cf').innerHTML = h;
}
$('cf').addEventListener('click', function (e) { var b = e.target.closest('.cfb'); if (!b) return; var id = b.dataset.c; if (HIDE[id]) delete HIDE[id]; else HIDE[id] = 1; try { localStorage.setItem('yuki.hide', JSON.stringify(HIDE)); } catch (x) {} render(); });

/* ---------- settings + categories ---------- */
var ZOOM = { compact: 36, normal: 48, large: 64 };
function applySettings() { HP = ZOOM[S.settings.zoom] || 48; }
function dupTask() {
  if (!ed || ed.isNew) return; var c = JSON.parse(JSON.stringify(ed.real)); c.id = uid(); c.done = {}; c.ov = {}; c.skip = []; c.made = Date.now(); c.title = c.title + ' (copy)';
  mark(); S.tasks.push(c); persist(); closeEd(); render(); toast('<div><b>Task duplicated</b></div>', { undo: true });
}
function openSettings() {
  closePop(true); ed = null; var st = S.settings;
  function seg(k, opts) { return '<div class="seg">' + opts.map(function (o) { return '<button type="button" class="btn' + (st[k] === o[0] ? ' on' : '') + '" data-s="' + k + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
  var h = '<div class="dlg-bg" data-a="sx"></div><div class="card dlg-box"><h2>Settings</h2>';
  h += '<label>Time format' + seg('clock', [['24', '24-hour'], ['12', '12-hour']]) + '</label>';
  h += '<label>Week starts on' + seg('ws', [['mon', 'Monday'], ['sun', 'Sunday']]) + '</label>';
  h += '<label>Calendar size' + seg('zoom', [['compact', 'Compact'], ['normal', 'Normal'], ['large', 'Large']]) + '</label>';
  h += '<label>Opening view<select class="fld" data-s="view">' + [['last', 'Last used'], ['month', 'Month'], ['week', 'Week'], ['day', 'Day'], ['quest', 'Quest']].map(function (o) { return '<option value="' + o[0] + '"' + (st.view === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>';
  h += '<label>Categories</label><div id="s-cats">';
  S.cats.forEach(function (c) { h += '<div class="crow"><input type="color" class="cc" data-id="' + esc(c.id) + '" value="' + esc(c.color) + '"><input class="fld cn" data-id="' + esc(c.id) + '" value="' + esc(c.name) + '" maxlength="20"><button class="btn danger" data-a="catdel" data-id="' + esc(c.id) + '">Delete</button></div>'; });
  h += '</div><div class="dfoot"><button class="btn" data-a="catadd">Add category</button><span class="sp"></span><button class="btn primary" data-a="sx">Done</button></div></div>';
  $('dlg').innerHTML = h; $('dlg').classList.add('on');
}
function setSetting(k, v) { S.settings[k] = v; applySettings(); persist(); var sc = $('dlg').querySelector('.dlg-box'), top = sc ? sc.scrollTop : 0; openSettings(); var sc2 = $('dlg').querySelector('.dlg-box'); if (sc2) sc2.scrollTop = top; render(true); }
function catEdit(el, field) { var c = S.cats.filter(function (x) { return x.id === el.dataset.id; })[0]; if (!c) return; if (field === 'name') c.name = el.value.slice(0, 20) || ' '; else c.color = el.value; persist(); render(); }
function settingsAction(b) {
  var a = b.dataset.a;
  if (a === 'sx') { closeEd(); }
  else if (a === 'catadd') { var pal = ['#6fb1ff', '#ffd166', '#5bd17a', '#c58bff', '#ff7eb6', '#4fe5e5', '#ff9a3c']; S.cats.push({ id: 'c' + uid(), name: 'New category', color: pal[S.cats.length % pal.length] }); persist(); openSettings(); render(); }
  else if (a === 'catdel') { var id = b.dataset.id; mark(); S.cats = S.cats.filter(function (c) { return c.id !== id; }); S.tasks.forEach(function (t) { if (t.cat === id) t.cat = null; }); persist(); openSettings(); render(); }
}
$('settingsBtn').onclick = openSettings;

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') { if (cancelDrag) { cancelDrag(); return; } if (pq) { closePop(true); return; } if (ed || $('dlg').classList.contains('on')) { closeEd(); return; } }
  if (!user || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || ed || pq || $('dlg').classList.contains('on')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  var k = e.key.toLowerCase();
  if (k === 'arrowleft') stepNav(-1); else if (k === 'arrowright') stepNav(1);
  else if (k === 't') $('today').click();
  else if (k === 'm') setMode('month'); else if (k === 'w') setMode('week'); else if (k === 'd') setMode('day'); else if (k === 'q') setMode('quest');
  else if (k === 'n') { e.preventDefault(); openEd(mkTask({ date: cur }), true, cur); }
  else if (k === '/') { e.preventDefault(); $('q').focus(); }
  else if (k === 'p') { $('panelBtn').click(); }
});
var rzT = 0; window.addEventListener('resize', function () { clearTimeout(rzT); rzT = setTimeout(function () { if (user && (mode === 'week' || mode === 'day') && !ed && !pq) render(); }, 180); });
setInterval(function () { var n = document.querySelector('.nowl'); if (n) { var d = new Date(); n.style.top = ((d.getHours() * 60 + d.getMinutes()) / 60 * HP) + 'px'; } }, 30000);

boot();
})();
