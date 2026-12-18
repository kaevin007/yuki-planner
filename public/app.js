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
var LIM = { title: 80, notes: 500 };   // character limits for a task name and its notes
var REPN = { none: '', daily: 'daily', weekdays: 'weekdays', weekly: 'weekly', monthly: 'monthly', yearly: 'yearly', custom: 'custom days' };

function key(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function parse(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function tk() { return key(new Date()); }
function addDays(k, n) { var d = parse(k); d.setDate(d.getDate() + n); return key(d); }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function fm(m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function sd(k) { return parse(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); }
function uid() { return Math.random().toString(36).slice(2, 9); }
// Caps a field and shows a live counter once it is 70% full (red at the limit).
function limitField(el, max) {
  if (!el) return;
  el.maxLength = max;
  var c = document.createElement('span'); c.className = 'cnt'; el.parentNode.appendChild(c);
  function u() { var n = el.value.length; c.textContent = n + '/' + max; c.classList.toggle('show', n >= max * 0.7); c.classList.toggle('full', n >= max); }
  el.addEventListener('input', u); u();
}
function weekDays(k) { var o = (parse(k).getDay() + 6) % 7, s = addDays(k, -o), r = []; for (var i = 0; i < 7; i++) r.push(addDays(s, i)); return r; }

function mkTask(o) {
  var t = { id: uid(), title: '', notes: '', pri: 1, date: null, start: null, end: null, rep: 'none', days: [], until: null, deadline: null, done: {}, ov: {}, skip: [], made: Date.now() };
  for (var k in o) t[k] = o[k];
  return t;
}
function norm(d) {
  d = d && Array.isArray(d.tasks) ? d : { v: 2, tasks: [], log: [], ach: {} };
  d.v = 2; d.log = d.log || []; d.ach = d.ach && typeof d.ach === 'object' && !Array.isArray(d.ach) ? d.ach : {};
  d.tasks = d.tasks.map(function (t) { var n = mkTask({}); for (var k in t) n[k] = t[k]; n.done = n.done || {}; n.ov = n.ov || {}; n.skip = n.skip || []; n.days = n.days || []; return n; });
  return d;
}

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
// A task finished after its deadline still earns XP, but it does not count as activity for that day.
function isLateDone(t, d) { return !!(t.deadline && d && d.t && key(new Date(d.t)) > t.deadline); }
function stats() {
  if (ST) return ST;
  var c = {}, xp = 0, total = 0, late = 0, early = 0, night = 0, byPri = [0, 0, 0];
  function add(pri, k, ts, isLate) {
    total++; xp += XPV[pri] || 10; byPri[pri] = (byPri[pri] || 0) + 1;
    if (isLate) late++; else c[k] = (c[k] || 0) + 1;           // late: XP only, no activity
    if (ts) { var h = new Date(ts).getHours(); if (h < 8) early++; if (h >= 23) night++; }
  }
  S.tasks.forEach(function (t) { Object.keys(t.done).forEach(function (k) { var d = t.done[k]; add(t.pri, k, d && d.t, isLateDone(t, d)); }); });
  S.log.forEach(function (l) { add(l.pri, l.k, l.t, !!l.late); });
  var keys = Object.keys(c).sort(), best = 0, run = 0, prev = null, bd = 0;
  keys.forEach(function (k) { run = (prev && addDays(prev, 1) === k) ? run + 1 : 1; if (run > best) best = run; prev = k; if (c[k] > bd) bd = c[k]; });
  var cs = 0, d = tk(); if (!c[d]) d = addDays(d, -1); while (c[d]) { cs++; d = addDays(d, -1); }
  ST = { c: c, xp: xp, total: total, late: late, early: early, night: night, byPri: byPri, streak: cs, best: best, bestDay: bd };
  return ST;
}

/* =====================================================================
   Achievements (like Minecraft advancements) and their pixel icons
   ===================================================================== */
var PALS = {
  wood: ['#c58a4a', '#8a5a26'], stone: ['#a8a8ac', '#6a6a70'], iron: ['#f0f0f4', '#b4b4bc'], gold: ['#ffe05a', '#d49a00'],
  diamond: ['#7af5ff', '#1ab5c4'], netherite: ['#6a5c64', '#3a3036'], red: ['#ff6a5a', '#b02a20'], green: ['#9aff5a', '#3aa818'],
  cyan: ['#7af5ff', '#1ab5c4'], purple: ['#c77dff', '#6a2aa8'], blue: ['#6aa8ff', '#2a58c8'], orange: ['#ffa63a', '#c4560c'], white: ['#ffffff', '#b8b8c0']
};
var ICONS = {
  pick: function (o) { o.ln(7, 3, 7, 14, '#7a4a1c', 2); o.rc(7, 3, 1, 11, '#a9763a'); var pts = [[2, 7], [3, 4], [6, 2], [10, 2], [13, 4], [14, 7]]; for (var i = 1; i < pts.length; i++) o.ln(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], o.lo, 2); for (i = 1; i < pts.length; i++) o.ln(pts[i - 1][0], pts[i - 1][1] - 0, pts[i][0], pts[i][1] - 0, o.hi, 1); },
  torch: function (o) { o.rc(7, 8, 2, 7, '#7a4a1c'); o.rc(7, 8, 1, 7, '#a9763a'); o.rc(6, 3, 4, 5, '#ff9a1f'); o.rc(7, 2, 2, 3, '#ffd23a'); o.rc(7, 5, 2, 2, '#fff4b0'); },
  lantern: function (o) { o.rc(7, 2, 2, 2, '#666'); o.rc(4, 4, 8, 2, '#8a8a90'); o.rc(5, 6, 6, 7, '#ffd23a'); o.rc(6, 7, 4, 5, '#fff4b0'); o.rc(5, 6, 1, 7, '#555'); o.rc(10, 6, 1, 7, '#555'); o.rc(4, 13, 8, 2, '#8a8a90'); },
  flame: function (o) { o.rc(7, 1, 2, 3, '#ffd23a'); o.rc(6, 4, 4, 3, '#ffa11f'); o.rc(5, 7, 6, 4, '#ff7a1a'); o.rc(5, 11, 6, 3, '#e0401a'); o.rc(6, 8, 4, 4, '#ffd23a'); o.rc(7, 10, 2, 3, '#fff4b0'); },
  star: function (o) { o.rc(7, 1, 2, 14, o.hi); o.rc(1, 7, 14, 2, o.hi); o.rc(5, 5, 6, 6, o.hi); o.rc(3, 3, 2, 2, o.lo); o.rc(11, 3, 2, 2, o.lo); o.rc(3, 11, 2, 2, o.lo); o.rc(11, 11, 2, 2, o.lo); o.rc(6, 6, 4, 4, '#ffffff'); },
  moon: function (o) { for (var y = 1; y < 15; y++) for (var x = 1; x < 15; x++) { var a = (x - 8) * (x - 8) + (y - 8) * (y - 8) <= 38, b = (x - 11) * (x - 11) + (y - 6) * (y - 6) <= 28; if (a && !b) o.px(x, y, x + y < 12 ? o.hi : o.lo); } },
  sun: function (o) { o.disc(8, 8, 4, '#ffd23a'); o.disc(8, 8, 2, '#fff4b0'); [[7, 0], [7, 14], [0, 7], [14, 7]].forEach(function (p) { o.rc(p[0], p[1], 2, 2, '#ffa11f'); }); [[3, 3], [12, 3], [3, 12], [12, 12]].forEach(function (p) { o.rc(p[0], p[1], 1, 1, '#ffa11f'); }); },
  book: function (o) { o.rc(3, 2, 10, 12, o.lo); o.rc(5, 3, 7, 10, '#f4ecd8'); o.rc(3, 2, 2, 12, o.hi); o.rc(6, 5, 5, 1, '#b8a888'); o.rc(6, 7, 5, 1, '#b8a888'); o.rc(6, 9, 3, 1, '#b8a888'); },
  clock: function (o) { o.disc(8, 8, 6, '#8a5a26'); o.disc(8, 8, 5, '#f4ecd8'); o.rc(8, 4, 1, 5, '#222'); o.rc(8, 8, 4, 1, '#222'); o.px(8, 3, '#b02a20'); o.px(8, 13, '#222'); o.px(3, 8, '#222'); o.px(13, 8, '#222'); },
  hourglass: function (o) { o.rc(4, 1, 8, 2, '#8a5a26'); o.rc(4, 13, 8, 2, '#8a5a26'); o.rc(5, 3, 6, 1, '#ffd23a'); o.rc(6, 4, 4, 1, '#ffd23a'); o.rc(7, 5, 2, 3, '#ffd23a'); o.rc(7, 8, 2, 1, '#ffd23a'); o.rc(6, 10, 4, 1, '#ffd23a'); o.rc(5, 11, 6, 2, '#ffd23a'); o.rc(5, 3, 1, 3, '#cfe8ff'); o.rc(10, 3, 1, 3, '#cfe8ff'); o.rc(5, 9, 1, 3, '#cfe8ff'); o.rc(10, 9, 1, 3, '#cfe8ff'); },
  log: function (o) { o.rc(2, 4, 12, 9, '#8a5a26'); o.rc(2, 4, 12, 2, '#a9763a'); o.rc(4, 7, 1, 5, '#6a4018'); o.rc(7, 7, 1, 5, '#6a4018'); o.disc(11, 8, 3, '#d9a868'); o.disc(11, 8, 2, '#b88848'); o.disc(11, 8, 1, '#d9a868'); },
  skull: function (o) { o.rc(4, 2, 8, 8, '#f0f0f4'); o.rc(3, 4, 10, 4, '#f0f0f4'); o.rc(5, 5, 2, 3, '#222'); o.rc(9, 5, 2, 3, '#222'); o.rc(7, 8, 2, 1, '#777'); o.rc(5, 10, 6, 3, '#d8d8de'); o.px(7, 11, '#555'); o.px(9, 11, '#555'); },
  egg: function (o) { o.rc(6, 1, 4, 2, '#2a1a3a'); o.rc(5, 3, 6, 2, '#2a1a3a'); o.rc(4, 5, 8, 5, '#2a1a3a'); o.rc(5, 10, 6, 3, '#2a1a3a'); o.rc(6, 13, 4, 1, '#2a1a3a'); o.rc(4, 5, 1, 5, '#4a2a6a'); [[6, 4], [9, 6], [7, 8], [10, 9], [5, 7], [8, 11]].forEach(function (p) { o.px(p[0], p[1], '#b06aff'); }); },
  dust: function (o) { o.rc(2, 10, 12, 3, '#d82a2a'); o.rc(4, 8, 8, 3, '#e03030'); o.rc(6, 6, 4, 3, '#ec4a4a'); o.rc(7, 4, 2, 3, '#ff7a7a'); o.px(5, 9, '#ff9a9a'); o.px(10, 11, '#ff9a9a'); o.rc(2, 12, 12, 1, '#a01818'); },
  map: function (o) { o.rc(2, 3, 12, 10, '#e8d8a8'); o.rc(6, 3, 1, 10, '#c8b888'); o.rc(10, 3, 1, 10, '#c8b888'); o.px(4, 5, '#d03030'); o.px(5, 6, '#d03030'); o.px(7, 8, '#d03030'); o.px(9, 8, '#d03030'); o.px(10, 9, '#d03030'); o.rc(11, 10, 1, 1, '#d03030'); o.rc(12, 9, 1, 1, '#d03030'); o.rc(12, 11, 1, 1, '#d03030'); o.rc(10, 11, 1, 1, '#d03030'); },
  bolt: function (o) { o.ln(10, 1, 5, 8, o.hi, 3); o.ln(5, 8, 11, 8, o.hi, 3); o.ln(11, 8, 6, 14, o.hi, 3); o.px(5, 8, o.lo); o.px(11, 10, o.lo); },
  gem: function (o) { [[2, 5, 10], [3, 4, 11], [4, 3, 12], [5, 3, 12], [6, 4, 11], [7, 5, 10], [8, 6, 9], [9, 7, 8]].forEach(function (r) { o.rc(r[1], r[0], r[2] - r[1] + 1, 1, o.hi); }); o.rc(3, 4, 12 - 4, 1, o.hi); o.rc(5, 5, 6, 1, o.lo); o.rc(6, 6, 4, 1, o.lo); o.rc(7, 7, 2, 1, o.lo); o.rc(5, 3, 2, 1, '#ffffff'); o.px(4, 4, '#ffffff'); },
  orb: function (o) { o.disc(8, 8, 5, o.lo); o.disc(8, 8, 4, o.hi); o.disc(7, 7, 2, '#f4ffd0'); o.px(6, 6, '#ffffff'); }
};
var ICO_CACHE = {};
function icon(spec) {   // "pick:diamond" -> data URL of a 16x16 pixel icon with a dark outline
  if (ICO_CACHE[spec]) return ICO_CACHE[spec];
  var p = spec.split(':'), pal = PALS[p[1]] || PALS.iron, c = document.createElement('canvas'); c.width = c.height = 16;
  var g = c.getContext('2d');
  function px(x, y, col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
  function rc(x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); }
  function ln(x0, y0, x1, y1, col, th) { var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx - dy; for (;;) { rc(x0, y0, th || 1, th || 1, col); if (x0 === x1 && y0 === y1) break; var e2 = 2 * e; if (e2 > -dy) { e -= dy; x0 += sx; } if (e2 < dx) { e += dx; y0 += sy; } } }
  function disc(cx, cy, r, col) { for (var y = -r; y <= r; y++) for (var x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * .6) px(cx + x, cy + y, col); }
  (ICONS[p[0]] || ICONS.star)({ px: px, rc: rc, ln: ln, disc: disc, hi: pal[0], lo: pal[1] });
  var d = g.getImageData(0, 0, 16, 16).data, edge = [], x, y;
  function on(xx, yy) { return xx >= 0 && yy >= 0 && xx < 16 && yy < 16 && d[(yy * 16 + xx) * 4 + 3] > 0; }
  for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) edge.push([x, y]);
  edge.forEach(function (e) { px(e[0], e[1], '#17110d'); });
  return (ICO_CACHE[spec] = c.toDataURL());
}

var ACH_SERIES = [];
function A(id, name, desc, ic, cur, to, kind, secret) { return { id: id, name: name, desc: desc, ic: ic, cur: cur, to: to, kind: kind || 'task', secret: !!secret }; }
function series(name, items) { ACH_SERIES.push({ name: name, items: items }); }
series('Getting started', [
  A('taking_inventory', 'Taking Inventory', 'Create your first task', 'book:iron', function (c) { return c.created; }, 1),
  A('crafting_table', 'Crafting Table', 'Create 5 tasks', 'book:wood', function (c) { return c.created; }, 5),
  A('benchmarking', 'Benchmarking', 'Put a task on the calendar at a specific time', 'clock', function (c) { return c.timed; }, 1)
]);
series('Tools (tasks completed)', [
  A('getting_wood', 'Getting Wood', 'Complete 1 task', 'log', function (c) { return c.done; }, 1),
  A('stone_age', 'Getting an Upgrade', 'Complete 10 tasks', 'pick:stone', function (c) { return c.done; }, 10),
  A('acquire_hardware', 'Acquire Hardware', 'Complete 50 tasks', 'pick:iron', function (c) { return c.done; }, 50),
  A('diamonds', 'Diamonds!', 'Complete 150 tasks', 'pick:diamond', function (c) { return c.done; }, 150, 'goal'),
  A('serious_dedication', 'Serious Dedication', 'Complete 500 tasks', 'pick:netherite', function (c) { return c.done; }, 500, 'challenge')
]);
series('Consistency (day streak)', [
  A('torch_bearer', 'Torch Bearer', 'Be active 3 days in a row', 'torch', function (c) { return c.best; }, 3),
  A('lantern_keeper', 'Lantern Keeper', 'Be active 7 days in a row', 'lantern', function (c) { return c.best; }, 7),
  A('beacon', 'Beacon of Habit', 'Be active 14 days in a row', 'star:cyan', function (c) { return c.best; }, 14, 'goal'),
  A('full_moon', 'Full Moon', 'Be active 30 days in a row', 'moon:white', function (c) { return c.best; }, 30, 'goal'),
  A('eternal_flame', 'Eternal Flame', 'Be active 100 days in a row', 'flame', function (c) { return c.best; }, 100, 'challenge')
]);
series('Mastery (high priority)', [
  A('monster_hunter', 'Monster Hunter', 'Complete 10 high priority tasks', 'skull', function (c) { return c.high; }, 10),
  A('hero_village', 'Hero of the Village', 'Complete 25 high priority tasks', 'gem:green', function (c) { return c.high; }, 25, 'goal'),
  A('free_the_end', 'Free the End', 'Complete 100 high priority tasks', 'egg', function (c) { return c.high; }, 100, 'challenge')
]);
series('Planning', [
  A('cartographer', 'Cartographer', 'Schedule 10 tasks at a specific time', 'map', function (c) { return c.timed; }, 10),
  A('redstone', 'Redstone Engineer', 'Create 3 repeating tasks', 'dust', function (c) { return c.repeating; }, 3),
  A('librarian', 'Librarian', 'Add notes to 5 tasks', 'book:purple', function (c) { return c.notes; }, 5),
  A('beat_clock', 'Beat the Clock', 'Finish 5 tasks before their deadline', 'clock', function (c) { return c.deadlineMet; }, 5, 'goal'),
  A('clean_slate', 'Clean Slate', 'Finish every task of a day that had 3 or more', 'star:white', function (c) { return c.cleanDays; }, 1, 'goal')
]);
series('Speed (tasks in one day)', [
  A('speedrunner', 'Speedrunner', 'Complete 5 tasks in one day', 'bolt', function (c) { return c.bestDay; }, 5),
  A('mob_farm', 'Mob Farm', 'Complete 10 tasks in one day', 'bolt:orange', function (c) { return c.bestDay; }, 10, 'goal'),
  A('overpowered', 'Overpowered', 'Complete 20 tasks in one day', 'bolt:red', function (c) { return c.bestDay; }, 20, 'challenge')
]);
series('Experience (level)', [
  A('xp_5', 'Experienced', 'Reach level 5', 'orb:green', function (c) { return c.level; }, 5),
  A('xp_10', 'Veteran', 'Reach level 10', 'orb:cyan', function (c) { return c.level; }, 10),
  A('xp_20', 'Master', 'Reach level 20', 'orb:purple', function (c) { return c.level; }, 20, 'goal'),
  A('xp_30', 'Legend', 'Reach level 30', 'orb:gold', function (c) { return c.level; }, 30, 'challenge')
]);
series('Habits', [
  A('early_bird', 'Early Bird', 'Complete 5 tasks before 8:00', 'sun', function (c) { return c.early; }, 5),
  A('night_owl', 'Night Owl', 'Complete 5 tasks after 23:00', 'moon:blue', function (c) { return c.night; }, 5),
  A('regular', 'Regular', 'Be active on 14 different days', 'star:gold', function (c) { return c.activeDays; }, 14),
  A('long_haul', 'The Long Haul', 'Be active on 100 different days', 'star:gold', function (c) { return c.activeDays; }, 100, 'challenge'),
  A('better_late', 'Better Late Than Never', 'Complete a task after its deadline', 'hourglass', function (c) { return c.late; }, 1, 'task', true)
]);
var ACH = [], ACHM = {};
ACH_SERIES.forEach(function (s) { s.items.forEach(function (a) { ACH.push(a); ACHM[a.id] = a; }); });

function achCtx() {
  var st = stats(), tasks = S.tasks, cleanDays = 0, deadlineMet = 0;
  tasks.forEach(function (t) { if (t.deadline) { var ks = Object.keys(t.done); if (ks.some(function (k) { return !isLateDone(t, t.done[k]); })) deadlineMet++; } });
  Object.keys(st.c).forEach(function (k) { var o = occ(k); if (o.length >= 3 && o.every(function (t) { return isDone(t, k); })) cleanDays++; });
  return {
    created: tasks.length + S.log.length, done: st.total, late: st.late, high: st.byPri[2], best: st.best, bestDay: st.bestDay, level: lvl(st.xp).n,
    early: st.early, night: st.night, activeDays: Object.keys(st.c).length, cleanDays: cleanDays, deadlineMet: deadlineMet,
    timed: tasks.filter(function (t) { return t.start != null; }).length, repeating: tasks.filter(function (t) { return t.rep !== 'none'; }).length,
    notes: tasks.filter(function (t) { return t.notes && t.notes.trim(); }).length
  };
}
function evalAch() {   // unlocks anything newly earned and returns it
  var c = achCtx(), nw = [];
  ACH.forEach(function (a) { if (!S.ach[a.id] && a.cur(c) >= a.to) { S.ach[a.id] = Date.now(); nw.push(a); } });
  return nw;
}

var sndOn = true; try { sndOn = localStorage.getItem('yuki.sound') !== '0'; } catch (e) {}
var actx = null;
function chime() {
  if (!sndOn) return;
  try {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; actx = actx || new AC(); var t0 = actx.currentTime;
    [[659.25, 0], [880, .11], [1318.5, .22]].forEach(function (n) { var o = actx.createOscillator(), g = actx.createGain(); o.type = 'triangle'; o.frequency.value = n[0]; g.gain.setValueAtTime(0, t0 + n[1]); g.gain.linearRampToValueAtTime(.07, t0 + n[1] + .02); g.gain.exponentialRampToValueAtTime(.001, t0 + n[1] + .4); o.connect(g); g.connect(actx.destination); o.start(t0 + n[1]); o.stop(t0 + n[1] + .45); });
  } catch (e) {}
}
var KIND_T = { task: 'Advancement Made!', goal: 'Goal Reached!', challenge: 'Challenge Complete!' };
function advToast(a, extra) {
  var el = document.createElement('div'); el.className = 'advt k-' + a.kind;
  el.innerHTML = '<span class="advi"><img class="ic" src="' + icon(a.ic) + '" alt=""></span><div><small>' + (extra || KIND_T[a.kind]) + '</small><b>' + esc(a.name) + '</b></div>';
  $('advs').appendChild(el); chime();
  setTimeout(function () { el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 600); }, 5200);
}
function announce(list) {
  if (!list.length) return;
  if (list.length > 3) { var top = list[list.length - 1]; advToast({ name: list.length + ' advancements', ic: top.ic, kind: 'goal' }, 'Welcome back!'); return; }
  list.forEach(function (a, i) { setTimeout(function () { advToast(a); }, i * 900); });
}

var achSel = null;
function achStatus(a, c) { var cur = Math.min(a.cur(c), a.to); return { cur: cur, p: cur / a.to, got: S.ach[a.id] || 0 }; }
function detHTML(id, c) {
  var a = ACHM[id], s = achStatus(a, c), hid = a.secret && !s.got;
  return '<div class="adi">' + (hid ? '<span class="q big">?</span>' : '<img class="ic big" src="' + icon(a.ic) + '" alt="">') + '</div><div class="adx"><b>' + (hid ? '???' : esc(a.name)) + '</b><p>' + (hid ? 'A secret advancement. Keep playing to find it.' : esc(a.desc)) + '</p>' +
    (hid ? '' : '<div class="xpb sm"><i style="width:' + Math.round(s.p * 100) + '%"></i></div><small>' + (s.got ? 'Unlocked ' + new Date(s.got).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : s.cur + ' / ' + a.to)) + '</small></div>';
}
function achHTML() {
  var c = achCtx(), got = ACH.filter(function (a) { return S.ach[a.id]; }).length, h = '', nxt = null, best = -1;
  ACH.forEach(function (a) { var s = achStatus(a, c); if (!s.got && !a.secret && s.p > best) { best = s.p; nxt = a; } });
  if (!achSel || !ACHM[achSel]) achSel = nxt ? nxt.id : ACH[0].id;
  h += '<div class="ah"><div><div class="ah-t">Advancements</div><div class="xpt">' + got + ' of ' + ACH.length + ' unlocked</div></div><div class="xpb ah-b"><i style="width:' + Math.round(got / ACH.length * 100) + '%"></i></div><button class="btn ghost" id="sndBtn">Sound ' + (sndOn ? 'on' : 'off') + '</button></div>';
  h += '<div class="ad" id="adet">' + detHTML(achSel, c) + '</div>';
  if (nxt) h += '<p class="hint2">Next up: <button class="lnk" data-a="' + nxt.id + '">' + esc(nxt.name) + '</button> · ' + achStatus(nxt, c).cur + ' / ' + nxt.to + '</p>';
  ACH_SERIES.forEach(function (sr) {
    var n = sr.items.filter(function (a) { return S.ach[a.id]; }).length;
    h += '<section class="as"><h4>' + sr.name + '<small>' + n + '/' + sr.items.length + '</small></h4><div class="ar">';
    sr.items.forEach(function (a, i) {
      var s = achStatus(a, c), hid = a.secret && !s.got;
      if (i) h += '<span class="ac' + (S.ach[sr.items[i - 1].id] ? ' on' : '') + '"></span>';
      h += '<button class="an k-' + a.kind + (s.got ? ' ok' : ' lk') + (a.id === achSel ? ' sel' : '') + '" data-a="' + a.id + '" title="' + (hid ? 'Secret' : esc(a.name)) + '">' + (hid ? '<span class="q">?</span>' : '<img class="ic" src="' + icon(a.ic) + '" alt="">') + (s.got || hid ? '' : '<i class="ap"><b style="width:' + Math.round(s.p * 100) + '%"></b></i>') + '</button>';
    });
    h += '</div></section>';
  });
  return h;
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
function ck() { return 'yuki.cache.' + (user && user.id); }   // each account keeps its own offline copy
function setSync(t, err) { var s = $('sync'); s.textContent = t; s.classList.toggle('err', !!err); }
function cacheSave(unsynced) { try { localStorage.setItem(ck(), JSON.stringify({ rev: rev, data: S, dirty: !!unsynced })); } catch (e) {} }
function persist() {
  ST = null; ver++; dirty = true;
  var newly = evalAch();
  cacheSave(true);
  setSync('Saving…'); clearTimeout(pushTimer); pushTimer = setTimeout(push, 600);
  announce(newly);
}
function push() {
  if (saving) { pushTimer = setTimeout(push, 300); return; }
  saving = true; var v = ver;
  api('/api/data', { method: 'PUT', body: JSON.stringify({ rev: rev, data: S }) }).then(function (r) {
    if (r.status === 401) { saving = false; toLogin('Your session ended. Please sign in again.'); return; }
    if (r.status === 409) return r.json().then(function (j) { var keepA = S.ach; S = norm(j.data); S.ach = Object.assign({}, S.ach, keepA); rev = j.rev; dirty = false; saving = false; ST = null; render(); setSync('Saved'); toast('<div><b>Updated from another device</b></div>'); });
    if (r.ok) return r.json().then(function (j) { rev = j.rev; saving = false; if (ver === v) { dirty = false; cacheSave(false); setSync('Saved'); } else push(); });
    saving = false;
    if (r.status === 503) setSync('Cloud storage not connected. Saved on this device only', true);
    else if (r.status === 413) setSync('Too much data to save to the cloud', true);
    else if (r.status === 400) setSync('Could not save: the server rejected the data', true);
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
      if (c && c.dirty && c.rev === j.rev && c.data.tasks) { S = norm(c.data); persist(); }   // edits made on this device that never reached the cloud
      else if (j.rev === 0 && !S.tasks.length && c && c.data.tasks && c.data.tasks.length) { S = norm(c.data); persist(); }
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
  clearTimeout(pushTimer); dirty = false; saving = false; UN = [];
  user = null; document.body.classList.remove('booting'); closeEd(); closePop(true);
  $('app').hidden = true; $('login').hidden = false; YukiAuth.show(msg);
}
function boot() {
  api('/api/auth/me').then(function (r) {
    if (!r.ok) { toLogin(r.status === 500 ? 'Server is not set up yet. Check the environment variables.' : ''); return; }
    return r.json().then(function (j) { user = j.user; $('acct').textContent = '@' + user.username; $('acct').title = user.email; return start(); });
  }).catch(function () { toLogin('Can’t reach the server right now.'); });
}
function start() {
  return loadData().then(function () {
    $('login').hidden = true; $('app').hidden = false; document.body.classList.remove('booting');
    var back = evalAch(); if (back.length) { persist(); announce(back); }   // earned before achievements existed
    render(true);
  }).catch(function () { toLogin(''); });
}
$('logout').onclick = function () {
  var b = this; b.disabled = true;
  // send unsaved changes first; only wipe this device's copy once they are safely in the cloud
  function finish(clear) {
    api('/api/auth/logout', { method: 'POST', body: '{}' }).catch(function () {}).then(function () {
      if (clear) { try { localStorage.removeItem(ck()); } catch (e) {} }
      S = norm(null); toLogin(''); b.disabled = false;
    });
  }
  if (dirty) { clearTimeout(pushTimer); api('/api/data', { method: 'PUT', body: JSON.stringify({ rev: rev, data: S }) }).then(function (r) { finish(r.ok); }, function () { finish(false); }); }
  else finish(true);
};
$('acct').onclick = function () {
  YukiAuth.account(user, { changed: function (nu) { user = nu; $('acct').textContent = '@' + nu.username; $('acct').title = nu.email || ''; }, signedOut: function (msg, wipe) { if (wipe) { try { localStorage.removeItem(ck()); } catch (e) {} } clearTimeout(pushTimer); dirty = false; S = norm(null); toLogin(msg); } });
};
window.YukiApp = { boot: function () { boot(); } };
if ('serviceWorker' in navigator) window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });   // lets the app install and open offline
window.addEventListener('pagehide', function () { if (dirty && user) { try { fetch('/api/data', { method: 'PUT', keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-app': '1' }, body: JSON.stringify({ rev: rev, data: S }) }); } catch (e) {} } });
document.addEventListener('visibilitychange', function () {
  if (document.hidden || !user || dirty || saving || ed || pq) return;
  api('/api/data').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.rev > rev) { var kA = S.ach; S = norm(j.data); S.ach = Object.assign({}, S.ach, kA); rev = j.rev; ST = null; render(); } }).catch(function () {});
});

/* =====================================================================
   Undo
   ===================================================================== */
var UN = [];
function mark() { UN.push(JSON.stringify(S)); if (UN.length > 40) UN.shift(); }
function undo() {
  if (!UN.length) return;
  var keepAch = S.ach; S = norm(JSON.parse(UN.pop())); S.ach = Object.assign({}, S.ach, keepAch); persist(); render(); toast('<div><b>Undone</b></div>');
}
$('undo').onclick = undo;

/* Weather and the animated background live in fx.js */
function setWeather(w) { YukiFX.setWeather(w); }
$('wx').addEventListener('click', function (e) { var b = e.target.closest('[data-w]'); if (b) setWeather(b.dataset.w); });
$('sceneBtn').addEventListener('click', function () { YukiFX.toggleScene(); });
function peek(on) { document.body.classList.toggle('peek', on === undefined ? !document.body.classList.contains('peek') : on); }
$('peekBtn').addEventListener('click', function () { peek(); });
addEventListener('keydown', function (e) { if (e.key === 'Escape') peek(false); });

/* =====================================================================
   Themes (colors live in style.css; this switches them and remembers the choice)
   ===================================================================== */
var THEMES = {
  ember: { name: 'Ember', meta: '#110b07' },
  midnight: { name: 'Midnight', meta: '#03060f' },
  carbon: { name: 'Carbon', meta: '#0a0a0b' },
  daylight: { name: 'Daylight', meta: '#e8edf3' }
};
function hasTheme(t) { return Object.prototype.hasOwnProperty.call(THEMES, t); }
var theme = 'ember';
try { var th0 = localStorage.getItem('yuki.theme'); if (hasTheme(th0)) theme = th0; } catch (e) {}
function setTheme(t, save) {
  if (!hasTheme(t)) return;
  theme = t; var T = THEMES[t];
  document.documentElement.setAttribute('data-theme', t);
  YukiFX.setTheme(t);
  var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', T.meta);
  Array.prototype.forEach.call(document.querySelectorAll('#themes [data-t]'), function (b) { b.setAttribute('aria-pressed', b.dataset.t === t ? 'true' : 'false'); });
  if (save) { try { localStorage.setItem('yuki.theme', t); } catch (e) {} }
}
function cycleTheme() { var ids = Object.keys(THEMES); setTheme(ids[(ids.indexOf(theme) + 1) % ids.length], true); }
$('themes').addEventListener('click', function (e) { var b = e.target.closest('[data-t]'); if (b) setTheme(b.dataset.t, true); });
setTheme(theme, false);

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
  var h = '<div class="qp"><div class="fw"><input class="fld" id="q-t" placeholder="Add title" value="' + esc(task.title) + '"></div><div class="qm">' + qLabel(task) + '</div>' +
    '<div class="dots"><span>Priority</span>' + [0, 1, 2].map(function (i) { return '<button class="dot' + (task.pri === i ? ' on' : '') + '" data-p="' + i + '" style="--c:var(--p' + i + ')" title="' + PRIN[i] + '"></button>'; }).join('') + '</div>' +
    '<div class="qf"><button class="btn ghost" data-a="more">More options</button><button class="btn primary" data-a="qs">Save</button></div></div>';
  popAt(rect, h);
  limitField($('q-t'), LIM.title);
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
try { var sm = localStorage.getItem('yuki.mode'); if (sm === 'week' || sm === 'day' || sm === 'quest' || sm === 'month' || sm === 'ach') mode = sm; } catch (e) {}
vm = new Date(vm.getFullYear(), vm.getMonth(), 1);

function toggle(t, k) {
  mark();
  var before = lvl(stats().xp).n, gave = null;
  if (t.date) { if (t.done[k]) delete t.done[k]; else { t.done[k] = { t: Date.now() }; gave = k; } }
  else if (isDone(t, k)) { t.done = {}; }
  else { var c = tk(); t.done[c] = { t: Date.now() }; gave = c; }
  persist();
  if (gave) {
    var after = lvl(stats().xp).n, late = isLateDone(t, t.done[gave]);
    toast('<div><b>+' + XPV[t.pri] + ' XP</b><small>' + (late ? 'Late: XP only, not counted as activity' : 'Task completed') + '</small></div>');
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
      return '<span class="chip' + (dn ? ' done' : '') + (o.due ? ' due' : '') + '" draggable="true" data-id="' + t.id + '" data-k="' + k + '" title="' + esc(t.title) + '" style="--pc:var(--p' + t.pri + ')">' + (o.due ? 'Due · ' : (m.s != null ? fm(m.s) + ' ' : '')) + esc(t.title) + '</span>';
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
      '<button class="chk' + (dn ? ' on' : '') + '" data-a="c"></button><div class="bt"><b title="' + esc(t.title) + '">' + esc(t.title) + '</b><small>' + fm(b.s) + '–' + fm(Math.min(b.e, 1440)) + (t.rep !== 'none' ? ' · ' + REPN[t.rep] : '') + '</small></div><i class="rz t"></i><i class="rz b"></i></div>';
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
  h += '<div class="stats"><div class="stat"><b>' + st.total + '</b><small>Completed' + (st.late ? ' (' + st.late + ' late)' : '') + '</small></div><div class="stat"><b>' + st.streak + '</b><small>Day streak</small></div><div class="stat"><b>' + st.best + '</b><small>Best streak</small></div><div class="stat"><b>' + st.bestDay + '</b><small>Best day</small></div></div>';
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
  h += '<p class="hint2">Tasks finished after their deadline still give XP, but they do not count as activity.</p>';
  h += '<div class="qh">Backup</div><div class="bk"><textarea class="fld" id="bk" rows="3" placeholder="Your backup appears here. Paste one here to restore."></textarea><div class="qb"><button class="btn" id="bkShow">Show backup</button><button class="btn" id="bkLoad">Restore</button></div></div>';
  return h;
}
function rowHTML(t, k) {
  var dn = isDone(t, k), meta = [], m = tm(t, k);
  if (m.s != null) meta.push(fm(m.s) + '–' + fm(Math.min(1440, m.e)));
  if (t.rep !== 'none') meta.push(REPN[t.rep]);
  if (t.deadline) meta.push('due ' + sd(t.deadline));
  if (t.notes) meta.push('notes');
  return '<div class="row' + (dn ? ' done' : '') + '" draggable="true" data-id="' + t.id + '" data-k="' + k + '" style="--pc:var(--p' + t.pri + ')"><button class="chk' + (dn ? ' on' : '') + '" data-a="c"></button><div class="rt"><span title="' + esc(t.title) + '">' + esc(t.title) + '</span>' + (meta.length ? '<small>' + meta.join(' · ') + '</small>' : '') + '</div></div>';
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
  if (mode === 'ach') return 'Achievements<span>' + ACH.filter(function (a) { return S.ach[a.id]; }).length + '/' + ACH.length + '</span>';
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
  } else if (mode === 'ach') { v.innerHTML = achHTML(); }
  else { v.innerHTML = questHTML(); }
  document.querySelector('.nav').style.visibility = mode === 'ach' ? 'hidden' : '';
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
  h += '<label>Title<span class="fw"><input class="fld" id="e-title" type="text" value="' + esc(e.title) + '"></span></label>';
  h += '<div class="r3"><label>Date<input class="fld" type="date" id="e-date" value="' + (e.date || '') + '"></label><label>Start<input class="fld" type="time" id="e-s" step="900" value="' + (m.s != null ? fm(m.s) : '') + '"></label><label>End<input class="fld" type="time" id="e-e" step="900" value="' + (m.e != null && m.s != null ? fm(Math.min(1439, m.e)) : '') + '"></label></div>';
  if (rec) h += '<label class="cb"><input type="checkbox" id="e-one"> Change the time for this day only</label>';
  h += '<label>Repeat<select class="fld" id="e-rep">' + ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly', 'custom'].map(function (r) { return '<option value="' + r + '"' + (e.rep === r ? ' selected' : '') + '>' + (r === 'none' ? 'Does not repeat' : r === 'custom' ? 'Custom days' : r.charAt(0).toUpperCase() + r.slice(1)) + '</option>'; }).join('') + '</select></label>';
  h += '<div class="days" id="e-days">' + DOW.map(function (d, i) { return '<button type="button" class="btn' + (e.days.indexOf(i) >= 0 ? ' on' : '') + '" data-d="' + i + '">' + d + '</button>'; }).join('') + '</div>';
  h += '<label id="e-ul">Repeat until (optional)<input class="fld" type="date" id="e-until" value="' + (e.until || '') + '"></label>';
  h += '<label>Priority<div class="seg" id="e-pri">' + PRIN.map(function (n, i) { return '<button type="button" class="btn' + (e.pri === i ? ' on' : '') + '" data-p="' + i + '">' + n + '</button>'; }).join('') + '</div></label>';
  h += '<label id="e-dl">Deadline (optional)<input class="fld" type="date" id="e-dead" value="' + (e.deadline || '') + '"></label>';
  h += '<label>Notes<span class="fw ta"><textarea class="fld" id="e-notes" rows="3">' + esc(e.notes) + '</textarea></span></label>';
  h += '<div class="dfoot">' + (isNew ? '' : (rec ? '<button class="btn danger" data-a="del1">Delete this day</button><button class="btn danger" data-a="delall">Delete all</button>' : '<button class="btn danger" data-a="delall">Delete</button>')) + '<span class="sp"></span><button class="btn ghost" data-a="x">Cancel</button><button class="btn primary" data-a="save">Save</button></div></div>';
  $('dlg').innerHTML = h; $('dlg').classList.add('on'); edSync();
  limitField($('e-title'), LIM.title); limitField($('e-notes'), LIM.notes);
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
    Object.keys(r.done).forEach(function (k) { S.log.push({ id: r.id, pri: r.pri, title: r.title, k: k, t: r.done[k].t || 0, late: isLateDone(r, r.done[k]) }); });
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
  if (mode === 'ach') {
    var an = e.target.closest('[data-a]');
    if (an) { achSel = an.dataset.a; $('adet').innerHTML = detHTML(achSel, achCtx()); Array.prototype.forEach.call($('vw').querySelectorAll('.an'), function (b) { b.classList.toggle('sel', b.dataset.a === achSel); }); return; }
    if (e.target.closest('#sndBtn')) { sndOn = !sndOn; try { localStorage.setItem('yuki.sound', sndOn ? '1' : '0'); } catch (x) {} if (sndOn) chime(); render(); return; }
    return;
  }
  var c = e.target.closest('.chk');
  if (c) { var ch = c.closest('.chip'); if (ch) { var t0 = byId(ch.dataset.id); if (t0) toggle(t0, ch.dataset.k || cur); } return; }
  var chip = e.target.closest('.chip');
  if (chip && mode !== 'quest' && mode !== 'ach') { var t = byId(chip.dataset.id); if (t) openEd(t, false, chip.dataset.k || cur); return; }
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
$('vw').addEventListener('keydown', function (e) {
  var d = e.target.classList && e.target.classList.contains('day') ? e.target : null;
  if (!d || mode !== 'month' || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault(); goDate(d.dataset.k); render();
  var sel = document.querySelector('#vw .day.sel'); if (sel) sel.focus();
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
function clearInp() { $('inp').value = ''; $('inp').dispatchEvent(new Event('input')); }
function quickAdd() { var v = $('inp').value.trim().slice(0, LIM.title); if (!v) return; mark(); S.tasks.push(mkTask({ title: v })); clearInp(); persist(); render(); }
$('add').onclick = quickAdd; $('inp').addEventListener('keydown', function (e) { if (e.key === 'Enter') quickAdd(); });
$('sched').onclick = function () { var v = $('inp').value.trim().slice(0, LIM.title); clearInp(); openEd(mkTask({ title: v, date: cur }), true, cur); };

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') { if (cancelDrag) { cancelDrag(); return; } if (pq) { closePop(true); return; } if (ed) { closeEd(); return; } }
  if (!user || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || ed || pq) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  var k = e.key.toLowerCase();
  if (k === 'arrowleft') stepNav(-1); else if (k === 'arrowright') stepNav(1);
  else if (k === 't') $('today').click();
  else if (k === 'c') cycleTheme();
  else if (k === 'b') YukiFX.toggleScene();
  else if (k === 'v' && document.body.classList.contains('scene-on')) peek();
  else if (k === 'm') setMode('month'); else if (k === 'w') setMode('week'); else if (k === 'd') setMode('day'); else if (k === 'q') setMode('quest'); else if (k === 'a') setMode('ach');
  else if (k === 'n') { e.preventDefault(); openEd(mkTask({ date: cur }), true, cur); }
});
var rzT = 0; window.addEventListener('resize', function () { clearTimeout(rzT); rzT = setTimeout(function () { if (user && (mode === 'week' || mode === 'day') && !ed && !pq) render(); }, 180); });
setInterval(function () { var n = document.querySelector('.nowl'); if (n) { var d = new Date(); n.style.top = ((d.getHours() * 60 + d.getMinutes()) / 60 * HP) + 'px'; } }, 30000);

limitField($('inp'), LIM.title);
boot();
})();
