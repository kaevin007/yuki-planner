/* Yuki Craft background engine.
   - Weather (snow / rain) is drawn on #fx, above the page.
   - The scene (a cozy pixel-art night camp) is drawn on #sceneCv, behind the page, under a dark layer.
   - If a video exists at /bg/cozy.mp4 it is used instead of the drawn scene.
   app.js talks to this file through window.YukiFX. */
(function () {
'use strict';
function $(id) { return document.getElementById(id); }
var RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function R(a, b) { return a + Math.random() * (b - a); }
function hex(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function mixc(a, b, t) { return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)]; }
function rgbs(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

var theme = document.documentElement.getAttribute('data-theme') || 'ember';
var COLORS = {
  ember: { snow: '255,240,222', rain: '178,200,232' },
  midnight: { snow: '210,226,255', rain: '120,160,235' },
  carbon: { snow: '236,236,242', rain: '170,176,190' },
  daylight: { snow: '255,255,255', rain: '66,98,148', rim: '172,196,228' }   // white flakes get a cool rim so they show on a bright sky
};

/* =====================================================================
   Weather
   ===================================================================== */
var weatherPref = null;                                                              // set only when you pick one yourself
try { var w0 = localStorage.getItem('yuki.weather2'); if (w0 === 'none' || w0 === 'snow' || w0 === 'rain') weatherPref = w0; } catch (e) {}
var weather = weatherPref || (RM ? 'none' : 'snow');

var fxc = $('fx'), fg = fxc.getContext('2d'), FW = 0, FH = 0;
var WX = { snow: { a: 0, t: 0 }, rain: { a: 0, t: 0 } };

// snow: three depth layers. Far flakes are small, slow and faint; near flakes are big, soft and quick.
var SL = [
  { r: 1.7, v: [22, 42], a: [.35, .6], sw: 9, share: .5 },
  { r: 3, v: [42, 76], a: [.55, .8], sw: 15, share: .33 },
  { r: 5.2, v: [80, 125], a: [.5, .8], sw: 22, share: .17, soft: true }
];
var snow = [], spr = [];
function mkSprites() {
  spr = []; var c = COLORS[theme].snow;
  SL.forEach(function (l) {
    var s = Math.ceil(l.r * 2 + 2), cv = document.createElement('canvas'); cv.width = cv.height = s;
    var x = cv.getContext('2d'), g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    var rim = COLORS[theme].rim;
    g.addColorStop(0, 'rgba(' + c + ',' + (l.soft ? .85 : 1) + ')');
    g.addColorStop(l.soft ? .4 : .5, 'rgba(' + c + ',' + (l.soft ? .6 : .9) + ')');
    if (rim) g.addColorStop(.78, 'rgba(' + rim + ',.55)');
    g.addColorStop(1, 'rgba(' + (rim || c) + ',0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s); spr.push(cv);
  });
}
function mkFlake(L, init) {
  var l = SL[L];
  return { L: L, x: R(0, FW), y: init ? R(0, FH) : R(-20, -4), v: R(l.v[0], l.v[1]), a: R(l.a[0], l.a[1]), sw: R(l.sw * .5, l.sw), ph: R(0, 6.28), sf: R(.6, 1.6) };
}
function snowCount() { return clamp(Math.round(FW * FH / 7500), 90, 260); }
function fillSnow() {
  var n = snowCount(); snow = [];
  for (var i = 0; i < n; i++) { var u = i / n; snow.push(mkFlake(u < .5 ? 0 : u < .83 ? 1 : 2, true)); }
}

// rain: slanted streaks with a faint tail and a bright head, three depths, splashes where they land
var RL = [
  { sp: [650, 800], lt: .022, lw: .8, a: .22, share: .5, land: [.55, .85] },
  { sp: [920, 1120], lt: .027, lw: 1.1, a: .34, share: .33, land: [.72, .95] },
  { sp: [1250, 1500], lt: .032, lw: 1.7, a: .58, share: .17, land: [.88, 1] }
];
var rain = [[], [], []], splashes = [], K = -.16;
function mkDrop(L, init) {
  var l = RL[L], land = FH * R(l.land[0], l.land[1]);
  return { vy: R(l.sp[0], l.sp[1]), x: R(0, FW + Math.abs(K) * FH + 80), y: init ? R(0, land) : R(-70, -5), land: land };
}
function rainCount() { return clamp(Math.round(FW * FH / 3200), 200, 520); }
function fillRain() {
  var n = rainCount(); rain = [[], [], []];
  for (var i = 0; i < n; i++) { var u = i / n, L = u < .5 ? 0 : u < .83 ? 1 : 2; rain[L].push(mkDrop(L, true)); }
  splashes = [];
}

function fxSize() {
  var d = Math.min(2, window.devicePixelRatio || 1); FW = innerWidth; FH = innerHeight;
  fxc.width = FW * d; fxc.height = FH * d; fg.setTransform(d, 0, 0, d, 0, 0);
  if (WX.snow.t) fillSnow(); if (WX.rain.t) fillRain();
}

function setWeather(w, auto) {
  weather = w; if (!auto) { weatherPref = w; try { localStorage.setItem('yuki.weather2', w); } catch (e) {} }
  WX.snow.t = w === 'snow' ? 1 : 0; WX.rain.t = w === 'rain' ? 1 : 0;
  if (WX.snow.t && !snow.length) fillSnow();
  if (WX.rain.t && !rain[0].length) fillRain();
  Array.prototype.forEach.call(document.querySelectorAll('#wx [data-w]'), function (b) { b.classList.toggle('on', b.dataset.w === w); });
}

function snowStep(dt, t, A) {
  var wind = Math.sin(t * .23) * 20 + Math.sin(t * .071 + 1.3) * 14;           // slow gusts push everything sideways
  for (var i = 0; i < snow.length; i++) {
    var p = snow[i], s = spr[p.L], sz = s.width;
    p.x += (wind * (.4 + p.L * .35) + Math.sin(p.ph + t * p.sf) * p.sw) * dt; p.y += p.v * dt;
    if (p.y > FH + 8 && WX.snow.t) { var n = mkFlake(p.L, false); snow[i] = p = n; }
    if (p.x < -10) p.x += FW + 20; else if (p.x > FW + 10) p.x -= FW + 20;
    fg.globalAlpha = p.a * A; fg.drawImage(s, p.x - sz / 2, p.y - sz / 2);
  }
  fg.globalAlpha = 1;
}

function rainStep(dt, t, A) {
  K = -.16 + Math.sin(t * .2) * .05 + Math.sin(t * .57) * .025;                 // the slant drifts a little with the wind
  var rc = COLORS[theme].rain, L, i, d, l, arr;
  fg.lineCap = 'round';
  for (L = 0; L < 3; L++) {
    arr = rain[L]; l = RL[L];
    for (i = 0; i < arr.length; i++) {
      d = arr[i]; d.y += d.vy * dt; d.x += K * d.vy * dt;
      if (d.y >= d.land) {
        if (L > 0 && splashes.length < 140 && Math.random() < .7) splashes.push({ x: d.x, y: d.land, age: 0, life: R(.3, .45), r: L === 2 ? R(6, 9) : R(3, 5) });
        if (WX.rain.t) arr[i] = mkDrop(L, false);
      }
    }
    fg.lineWidth = l.lw;
    fg.strokeStyle = 'rgba(' + rc + ',' + (l.a * .4 * A) + ')'; fg.beginPath();
    for (i = 0; i < arr.length; i++) { d = arr[i]; fg.moveTo(d.x - K * d.vy * l.lt, d.y - d.vy * l.lt); fg.lineTo(d.x, d.y); }
    fg.stroke();
    fg.strokeStyle = 'rgba(' + rc + ',' + (l.a * A) + ')'; fg.beginPath();
    for (i = 0; i < arr.length; i++) { d = arr[i]; fg.moveTo(d.x - K * d.vy * l.lt * .4, d.y - d.vy * l.lt * .4); fg.lineTo(d.x, d.y); }
    fg.stroke();
  }
  fg.lineWidth = 1;
  for (i = splashes.length - 1; i >= 0; i--) {
    var s = splashes[i]; s.age += dt; var u = s.age / s.life;
    if (u >= 1) { splashes.splice(i, 1); continue; }
    var rx = s.r * (.3 + .7 * u), al = (1 - u) * .45 * A;
    fg.strokeStyle = 'rgba(' + rc + ',' + al + ')'; fg.beginPath(); fg.ellipse(s.x, s.y, rx, rx * .36, 0, 0, 6.2832); fg.stroke();
    fg.fillStyle = 'rgba(' + rc + ',' + al + ')';
    for (var k = -1; k <= 1; k += 2) fg.fillRect(s.x + k * rx * .7, s.y - Math.sin(u * 3.14) * s.r * 1.1, 1.4, 1.4);
  }
  var mg = fg.createLinearGradient(0, FH * .72, 0, FH);                          // a little mist near the bottom
  mg.addColorStop(0, 'rgba(' + rc + ',0)'); mg.addColorStop(1, 'rgba(' + rc + ',' + (.07 * A) + ')');
  fg.fillStyle = mg; fg.fillRect(0, FH * .72, FW, FH * .28);
}

/* =====================================================================
   Scene: a cozy pixel-art night camp (cabin, campfire, a wanderer, mountains, pines)
   ===================================================================== */
var PAL = {
  ember: {
    sky: ['#0a060d', '#251220', '#85401f'], star: '#ffe6c4', moon: '#ffe9c9', moon2: '#e6bf93',
    m1: '#3b2331', cap1: '#7a5560', m2: '#26141e', cap2: '#5a3d46', t1: '#18241a', t2: '#101b13', tsn: '#d1b497',
    snow: '#dac3a7', snow2: '#b79d84', dirt: '#3a2518', dirt2: '#2c1a10',
    log1: '#6b4423', log2: '#4f3018', roof: '#3d2b2b', roofsn: '#ead8c0', smoke: '225,205,190',
    hero: { jacket: '#c8452c', jacketD: '#9a3321', pants: '#3b2e4a', pantsD: '#2a2036', skin: '#d9a47a', hair: '#3a2616', hat: '#ead8c0', scarf: '#f0b24a' }
  },
  midnight: {
    sky: ['#02040b', '#071230', '#18376e'], star: '#d0e0ff', moon: '#e8f0ff', moon2: '#b7c9ee',
    m1: '#0f1d40', cap1: '#34508c', m2: '#091330', cap2: '#26407a', t1: '#0a1a2a', t2: '#06121d', tsn: '#a9bfe6',
    snow: '#b4c8ee', snow2: '#8ea6d4', dirt: '#14213c', dirt2: '#0d172c',
    log1: '#5a3c26', log2: '#3f2819', roof: '#1d2540', roofsn: '#dbe6ff', smoke: '190,205,235', aurora: ['70,255,190', '70,150,255'],
    hero: { jacket: '#3d6fd6', jacketD: '#2b509f', pants: '#232b52', pantsD: '#181e3c', skin: '#d9a47a', hair: '#2c2018', hat: '#dbe6ff', scarf: '#f0b24a' }
  },
  carbon: {
    sky: ['#050506', '#111113', '#27272c'], star: '#d8d8de', moon: '#ececee', moon2: '#bdbdc4',
    m1: '#1a1a1e', cap1: '#34343b', m2: '#111114', cap2: '#26262c', t1: '#121316', t2: '#0b0c0e', tsn: '#a8a8b2',
    snow: '#c4c4cc', snow2: '#9a9aa4', dirt: '#1d1d21', dirt2: '#141417',
    log1: '#4a4038', log2: '#332c26', roof: '#25252a', roofsn: '#dcdce2', smoke: '200,200,210',
    hero: { jacket: '#d8d8de', jacketD: '#a8a8b0', pants: '#2c2c33', pantsD: '#1f1f25', skin: '#d9a47a', hair: '#2a2420', hat: '#9a9aa4', scarf: '#f0b24a' }
  },
  daylight: {   // a bright, cold, snowy morning
    day: true, sky: ['#5aa5e6', '#a9d6f6', '#f4e6cf'], star: '#ffffff', moon: '#ffc93a', moon2: '#ffe98a',
    m1: '#9db8d6', cap1: '#f7fafd', m2: '#7b9abc', cap2: '#eef4fa', t1: '#3d7a5a', t2: '#2a5a42', tsn: '#ffffff',
    snow: '#f7fafd', snow2: '#d2dfec', dirt: '#9a7a58', dirt2: '#7a5e42',
    log1: '#a06e3c', log2: '#7e5128', roof: '#8a4e3c', roofsn: '#ffffff', smoke: '112,126,146',
    hero: { jacket: '#d9452c', jacketD: '#a8321f', pants: '#3a4a7a', pantsD: '#2a3560', skin: '#e0a67c', hair: '#4a3220', hat: '#f4f4f6', scarf: '#f0b24a' }
  }
};

var SH = 200, SW = 356, B = 163, gy0 = 160;
var cv = $('sceneCv'), sg = cv.getContext('2d');
var bk = document.createElement('canvas'), bgc = bk.getContext('2d');       // baked background (drawn once)
var fk = document.createElement('canvas'), fgc = fk.getContext('2d');       // baked foreground trees (drawn over the wanderer)
var Lc = { win: [] }, twinkle = [], smoke = [], sparks = [], clouds = [], smokeT = 0;
var hero = { x: 60, dir: 1, face: 1, ph: 0, pause: 0, seen: false };
var built = false;

function pine(c, x, by, s, col, snowc) {
  var th = 3 * s, trunk = 2 * s, i, w, y;
  c.fillStyle = '#2a1c12'; c.fillRect(x - Math.floor(s / 2), by - trunk, Math.max(1, s), trunk);
  for (i = 0; i < 4; i++) {
    w = (9 - 2 * i) * s; y = by - trunk - (i + 1) * th;
    c.fillStyle = col; c.fillRect(x - Math.floor(w / 2), y, w, th);
    c.fillStyle = snowc; c.globalAlpha = .85; c.fillRect(x - Math.floor(w / 2), y, w, Math.max(1, Math.floor(s * .8))); c.globalAlpha = 1;
  }
  c.fillStyle = col; c.fillRect(x - Math.floor(s / 2), by - trunk - 5 * th, Math.max(1, s), s);
}

function buildScene() {
  var vw = innerWidth || 1280, vh = innerHeight || 720, P = PAL[theme], r = rng(11), c = bgc, x, y, i;
  SW = Math.max(260, Math.round(SH * vw / vh));
  cv.width = bk.width = fk.width = SW; cv.height = bk.height = fk.height = SH;
  gy0 = Math.round(SH * .8); B = gy0 + 3;
  Lc.cabinX = Math.round(SW * .2); Lc.fireX = Math.round(SW * .6);

  // sky
  var s0 = hex(P.sky[0]), s1 = hex(P.sky[1]), s2 = hex(P.sky[2]);
  for (y = 0; y < gy0 + 8; y += 2) { var t = y / gy0; c.fillStyle = rgbs(t < .62 ? mixc(s0, s1, t / .62) : mixc(s1, s2, Math.min(1, (t - .62) / .38))); c.fillRect(0, y, SW, 2); }
  twinkle = [];
  if (P.day) {                                                         // a square sun with a warm halo
    var sx0 = Math.round(SW * .78), sy0 = 8;
    for (i = 6; i >= 1; i--) { c.fillStyle = 'rgba(255,214,110,' + (.05 * (7 - i)) + ')'; c.fillRect(sx0 - i * 5, sy0 - i * 5, 16 + i * 10, 16 + i * 10); }
    c.fillStyle = P.moon; c.fillRect(sx0, sy0, 16, 16); c.fillStyle = P.moon2; c.fillRect(sx0 + 3, sy0 + 3, 10, 10); c.fillStyle = '#ffffff'; c.fillRect(sx0 + 5, sy0 + 5, 4, 4);
    clouds = []; for (i = 0; i < 6; i++) clouds.push({ x: r() * SW, y: 26 + r() * 34, s: .8 + r() * .7, v: 2 + r() * 3.5 });
  } else {
  var sc = hex(P.star);   // stars
  for (i = 0; i < 120; i++) {
    x = Math.floor(r() * SW); y = Math.floor(r() * gy0 * .58); var b = .3 + r() * .7;
    c.fillStyle = 'rgba(' + sc + ',' + b + ')'; c.fillRect(x, y, 1, 1);
    if (r() < .1) { c.fillStyle = 'rgba(' + sc + ',' + b * .45 + ')'; c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3); }
    if (i < 18) twinkle.push({ x: x, y: y, ph: r() * 6.28, f: 1 + r() * 2.5 });
  }
  // square moon with a soft halo
  var mx = Math.round(SW * .78), my = 20, mc = hex(P.moon);
  for (i = 4; i >= 1; i--) { c.fillStyle = 'rgba(' + mc + ',' + (.014 * (5 - i)) + ')'; c.fillRect(mx - i * 4, my - i * 4, 14 + i * 8, 14 + i * 8); }
  c.fillStyle = P.moon; c.fillRect(mx, my, 14, 14);
  c.fillStyle = P.moon2; c.fillRect(mx + 8, my + 7, 4, 3); c.fillRect(mx + 3, my + 3, 3, 3); c.fillRect(mx + 9, my + 2, 2, 2);
  }

  // mountains
  function ridge(base, amp, f1, f2, ph, blk, col, cap, cut) {
    for (var xx = 0; xx < SW; xx++) {
      var n = .5 + .5 * (Math.sin(xx * f1 + ph) * .6 + Math.sin(xx * f2 + ph * 2.3) * .4), h = Math.round(n * amp / blk) * blk, yy = base - h;
      c.fillStyle = col; c.fillRect(xx, yy, 1, base + 12 - yy);
      if (n > cut) { c.fillStyle = cap; c.fillRect(xx, yy, 1, Math.max(2, Math.round((n - cut) * amp * .35))); }
    }
  }
  ridge(gy0 - 14, 72, .011, .033, 1.3, 3, P.m1, P.cap1, .62);
  ridge(gy0 - 2, 38, .02, .058, 4.1, 2, P.m2, P.cap2, .7);
  // distant pines
  for (x = 4; x < SW; x += R(5, 11)) pine(c, Math.round(x), gy0 + 1, r() < .3 ? 2 : 1, P.t1, P.tsn);

  // ground: snow on top, dirt underneath, faint block seams
  Lc.gy = [];
  for (x = 0; x < SW; x++) {
    var flat = Math.abs(x - Lc.cabinX) < 36 || Math.abs(x - Lc.fireX) < 26;
    Lc.gy[x] = gy0 + (flat ? 0 : Math.round(Math.sin(x / 41) * 1.6 + Math.sin(x / 17) * .8));
    var top = Lc.gy[x];
    c.fillStyle = P.snow; c.fillRect(x, top, 1, 3);
    c.fillStyle = P.snow2; c.fillRect(x, top + 3, 1, 2);
    c.fillStyle = P.dirt; c.fillRect(x, top + 5, 1, SH - top - 5);
  }
  for (i = 0; i < 260; i++) { c.fillStyle = r() < .5 ? P.dirt2 : P.snow2; c.globalAlpha = .55; c.fillRect(Math.floor(r() * SW), gy0 + 6 + Math.floor(r() * (SH - gy0 - 6)), 2, 1); c.globalAlpha = 1; }
  c.fillStyle = 'rgba(0,0,0,.2)';
  for (x = 0; x < SW; x += 12) c.fillRect(x, gy0 + 5, 1, SH - gy0);
  for (y = gy0 + 5; y < SH; y += 12) c.fillRect(0, y, SW, 1);

  // cabin
  var cx = Lc.cabinX, x0 = cx - 22, y0 = B - 24;
  c.fillStyle = '#5b5b64'; c.fillRect(cx + 14, y0 - 32, 6, 20); c.fillStyle = '#44444c'; c.fillRect(cx + 14, y0 - 32, 2, 20);
  c.fillStyle = P.roofsn; c.fillRect(cx + 13, y0 - 33, 8, 2);
  for (i = 0; i < 6; i++) { c.fillStyle = i % 2 ? P.log2 : P.log1; c.fillRect(x0, y0 + i * 4, 44, 4); c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(x0, y0 + i * 4 + 3, 44, 1); c.fillStyle = P.log2; c.fillRect(x0 - 1, y0 + i * 4, 2, 4); c.fillRect(x0 + 43, y0 + i * 4, 2, 4); }
  for (i = 0; i < 9; i++) { var w = 58 - i * 6, ry = y0 - 3 * (i + 1); c.fillStyle = P.roof; c.fillRect(cx - w / 2, ry, w, 3); c.fillStyle = P.roofsn; c.fillRect(cx - w / 2, ry, w, 2); }
  c.fillStyle = '#2b1a0e'; c.fillRect(cx - 4, B - 14, 9, 14); c.fillStyle = '#4a2f18'; c.fillRect(cx - 3, B - 13, 7, 12); c.fillStyle = '#d8b25a'; c.fillRect(cx + 2, B - 7, 1, 1);
  Lc.win = [];
  [cx - 18, cx + 10].forEach(function (wx) { var wy = y0 + 6; c.fillStyle = '#2b1a0e'; c.fillRect(wx - 1, wy - 1, 10, 10); c.fillStyle = '#0c0a10'; c.fillRect(wx, wy, 8, 8); c.fillStyle = '#2b1a0e'; c.fillRect(wx + 4, wy, 1, 8); c.fillRect(wx, wy + 4, 8, 1); Lc.win.push({ x: wx, y: wy }); });
  Lc.chimX = cx + 17; Lc.chimY = y0 - 34;
  // little snow drifts against the cabin
  c.fillStyle = P.snow; c.fillRect(x0 - 3, B - 3, 50, 3); c.fillStyle = P.snow2; c.fillRect(x0 - 3, B, 50, 1);

  // foreground trees (own layer, so the wanderer walks behind them)
  fgc.clearRect(0, 0, SW, SH);
  [[.035, 5], [.1, 4], [.945, 5], [.985, 4], [.9, 3]].forEach(function (p) { pine(fgc, Math.round(SW * p[0]), B + 10, p[1], P.t2, P.tsn); });

  hero.x = clamp(hero.x, SW * .07, SW * .93);
  built = true;
}

function glow(x, y, rad, col, a) {
  var g = sg.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, 'rgba(' + col + ',' + a + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
  sg.fillStyle = g; sg.fillRect(Math.floor(x - rad), Math.floor(y - rad), rad * 2 + 2, rad * 2 + 2);
}

function drawHero(t, moving) {
  var H = PAL[theme].hero, dir = hero.face, x = Math.round(hero.x), y = B + 2, sw = moving ? Math.round(Math.sin(hero.ph) * 3) : 0;
  function r(dx, dy, w, h, col) { sg.fillStyle = col; sg.fillRect(dir > 0 ? x + dx : x - dx - w, y + dy, w, h); }
  sg.fillStyle = 'rgba(0,0,0,.3)'; sg.fillRect(x - 6, y - 1, 13, 2);
  r(-2 - sw, -8, 4, 8, H.pantsD);                       // back leg
  r(-2 + sw, -16, 3, 8, H.jacketD);                     // back arm
  r(-3, -17, 6, 9, H.jacket);                           // body
  r(-3, -18, 6, 2, H.scarf);
  r(-2 + sw, -8, 4, 8, H.pants);                        // front leg
  r(-3, -25, 7, 7, H.skin);                             // head
  r(-3, -25, 7, 3, H.hair); r(-3, -25, 2, 6, H.hair);
  r(-4, -28, 9, 4, H.hat);                              // beanie
  r(2, -22, 1, 2, '#1b1b22');                           // eye
  r(0, -15, 6, 3, H.jacket); r(6, -15, 2, 3, H.skin);   // arm holding a torch
  r(6, -21, 2, 7, '#7a5230');
  var fl = Math.random();
  r(6, -24, 2, 3, fl < .5 ? '#ffb030' : '#ff8a1f'); r(6, -26, 1, 2, '#fff0a0');
  return { tx: dir > 0 ? x + 7 : x - 7, ty: y - 22 };
}

function drawScene(t, dt, animate) {
  if (!built) return;
  var P = PAL[theme], i, p, wind = Math.sin(t * .23) * 6;
  sg.globalCompositeOperation = 'source-over'; sg.globalAlpha = 1;
  sg.drawImage(bk, 0, 0);

  if (P.aurora) {                                                      // northern lights over the midnight sky
    sg.globalCompositeOperation = 'lighter';
    for (i = 0; i < SW; i += 2) {
      var ay = SH * .2 + Math.sin(i * .03 + t * .4) * 9 + Math.sin(i * .011 - t * .25) * 14, aa = .05 + .045 * Math.sin(i * .05 + t * .6);
      sg.fillStyle = 'rgba(' + P.aurora[0] + ',' + aa + ')'; sg.fillRect(i, ay, 2, 24);
      sg.fillStyle = 'rgba(' + P.aurora[1] + ',' + aa * .8 + ')'; sg.fillRect(i, ay + 16, 2, 16);
    }
    sg.globalCompositeOperation = 'source-over';
  }
  if (P.day) {                                                         // pixel clouds drifting across the sky
    clouds.forEach(function (cl) {
      if (animate) { cl.x += cl.v * dt; if (cl.x > SW + 10) cl.x = -50 * cl.s; }
      var cx = Math.round(cl.x), cy = Math.round(cl.y), s = cl.s;
      function rc(dx, dy, w, h, col) { sg.fillStyle = col; sg.fillRect(cx + Math.round(dx * s), cy + Math.round(dy * s), Math.round(w * s), Math.round(h * s)); }
      rc(4, 8, 32, 7, 'rgba(255,255,255,.96)'); rc(9, 4, 13, 6, 'rgba(255,255,255,.96)'); rc(18, 1, 15, 9, 'rgba(255,255,255,.96)'); rc(4, 14, 32, 2, 'rgba(176,200,228,.9)');
    });
  }
  var sc = hex(P.star);
  for (i = 0; i < twinkle.length; i++) { p = twinkle[i]; var a = .15 + .85 * Math.abs(Math.sin(t * p.f + p.ph)); sg.fillStyle = 'rgba(' + sc + ',' + a + ')'; sg.fillRect(p.x, p.y, 1, 1); if (a > .85) { sg.fillRect(p.x - 1, p.y, 3, 1); sg.fillRect(p.x, p.y - 1, 1, 3); } }

  if (animate) {                                                       // chimney smoke
    smokeT -= dt; if (smokeT <= 0) { smokeT = .35; smoke.push({ x: Lc.chimX + R(-1, 1), y: Lc.chimY, age: 0, life: R(3.5, 5) }); }
    for (i = smoke.length - 1; i >= 0; i--) { p = smoke[i]; p.age += dt; p.y -= 9 * dt; p.x += (wind + Math.sin(p.age * 1.7 + p.x) * 3) * dt; if (p.age > p.life) smoke.splice(i, 1); }
  }
  for (i = 0; i < smoke.length; i++) { p = smoke[i]; var su = p.age / p.life, ss = 2 + Math.floor(su * 4); sg.fillStyle = 'rgba(' + P.smoke + ',' + (1 - su) * (P.day ? .55 : .4) + ')'; sg.fillRect(Math.round(p.x), Math.round(p.y), ss, ss); }

  // lit windows
  var fl = .85 + .15 * Math.sin(t * 7) + (animate ? Math.random() * .06 : 0);
  Lc.win.forEach(function (w) {
    sg.fillStyle = 'rgba(255,196,110,' + (.9 * fl) + ')'; sg.fillRect(w.x, w.y, 8, 8);
    sg.fillStyle = 'rgba(120,60,20,.85)'; sg.fillRect(w.x + 4, w.y, 1, 8); sg.fillRect(w.x, w.y + 4, 8, 1);
  });

  // campfire
  var fx = Lc.fireX, fy = B, k;
  sg.fillStyle = '#5d5d66'; for (k = -12; k <= 12; k += 4) sg.fillRect(fx + k, fy - 1 + (Math.abs(k) > 8 ? 0 : 1), 4, 3);
  sg.fillStyle = '#44444c'; for (k = -10; k <= 10; k += 8) sg.fillRect(fx + k, fy + 1, 3, 1);
  sg.fillStyle = '#4a2f18'; sg.fillRect(fx - 8, fy - 4, 16, 3); sg.fillStyle = '#6b4423'; sg.fillRect(fx - 6, fy - 6, 12, 3); sg.fillStyle = '#2b1a0e'; sg.fillRect(fx - 8, fy - 2, 16, 1);
  for (k = -6; k <= 5; k += 2) {
    var base = 6 + 11 * (1 - Math.abs(k + .5) / 8), nz = .65 + .35 * Math.sin(t * 9 + k * 1.7) * Math.sin(t * 5.3 + k) + (animate ? (Math.random() - .5) * .25 : 0), h = Math.max(3, Math.round(base * nz));
    sg.fillStyle = '#d8341a'; sg.fillRect(fx + k, fy - 6 - h, 2, h);
    sg.fillStyle = '#ff8a1f'; sg.fillRect(fx + k, fy - 6 - Math.round(h * .72), 2, Math.round(h * .72));
    sg.fillStyle = '#ffd75a'; sg.fillRect(fx + k, fy - 6 - Math.round(h * .4), 2, Math.round(h * .4));
  }
  if (animate) {
    if (Math.random() < dt * 14) sparks.push({ x: fx + R(-4, 4), y: fy - 14, vx: R(-8, 8) + wind, vy: -R(18, 46), age: 0, life: R(.8, 2) });
    for (i = sparks.length - 1; i >= 0; i--) { p = sparks[i]; p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy *= .992; if (p.age > p.life) sparks.splice(i, 1); }
  }
  for (i = 0; i < sparks.length; i++) { p = sparks[i]; var q = p.age / p.life; sg.fillStyle = q < .35 ? 'rgba(255,225,120,' + (1 - q) + ')' : q < .7 ? 'rgba(255,140,40,' + (1 - q) + ')' : 'rgba(210,60,30,' + (1 - q) + ')'; sg.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); }

  // the wanderer
  var moving = false;
  if (animate) {
    if (hero.pause > 0) { hero.pause -= dt; }
    else {
      moving = true; hero.x += hero.dir * 15 * dt; hero.ph += dt * 8; hero.face = hero.dir;
      if (hero.x > SW * .93) hero.dir = -1; else if (hero.x < SW * .07) hero.dir = 1;
      var df = Math.abs(hero.x - Lc.fireX);
      if (df < 16 && !hero.seen) { hero.seen = true; hero.pause = 4 + R(0, 2.5); hero.face = hero.x < Lc.fireX ? 1 : -1; }
      if (df > 70) hero.seen = false;
    }
  }
  var tp = drawHero(t, moving);

  // warm light over everything near the fire, windows and torch
  sg.globalCompositeOperation = 'lighter';
  var ff = .8 + .2 * Math.sin(t * 11) * Math.sin(t * 6.1) + (animate ? (Math.random() - .5) * .08 : 0);
  var dk = P.day ? .3 : 1;                                             // in daylight the fire and windows only glow a little
  glow(fx, fy - 10, 78, '255,140,50', .26 * ff * dk); glow(fx, fy - 8, 26, '255,190,90', .3 * ff * dk);
  Lc.win.forEach(function (w) { glow(w.x + 4, w.y + 4, 24, '255,170,70', .16 * fl * dk); });
  glow(tp.tx, tp.ty, 34, '255,170,70', .2 * ff * dk);
  sg.globalCompositeOperation = 'source-over';
  sg.drawImage(fk, 0, 0);
}

/* =====================================================================
   Scene on/off, optional video, theme
   ===================================================================== */
var scenePref = null;                                                    // null = follow the theme (off for Carbon)
try { var sp0 = localStorage.getItem('yuki.scene'); if (sp0 === 'on' || sp0 === 'off') scenePref = sp0; } catch (e) {}
function sceneEffective() { return scenePref ? scenePref === 'on' : theme !== 'carbon'; }

var vid = null, vState = 0;                                              // 0 not checked, 1 checking, 2 using video, -1 none
function showCanvas() { cv.style.display = vid ? 'none' : 'block'; }
function checkVideo() {
  if (vState !== 0 || RM) { if (RM) vState = -1; return; }
  vState = 1;
  fetch('/bg/cozy.mp4', { method: 'HEAD' }).then(function (r) {
    if (!(r.ok && /^video\//.test(r.headers.get('content-type') || ''))) { vState = -1; return; }
    var v = document.createElement('video');
    v.src = '/bg/cozy.mp4'; v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto'; v.setAttribute('aria-hidden', 'true');
    v.addEventListener('error', function () { if (v.parentNode) v.parentNode.removeChild(v); vid = null; vState = -1; showCanvas(); });
    $('scene').insertBefore(v, cv); vid = v; vState = 2; showCanvas();
    var pr = v.play(); if (pr && pr.catch) pr.catch(function () {});
  }).catch(function () { vState = -1; });
}
function applyScene() {
  var on = sceneEffective(), b = $('sceneBtn');
  document.body.classList.toggle('scene-on', on);
  $('scene').hidden = !on; if (!on) document.body.classList.remove('peek');
  if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  if (on) { buildScene(); showCanvas(); drawScene(performance.now() / 1000, 0, false); checkVideo(); }
}
function toggleScene() { scenePref = sceneEffective() ? 'off' : 'on'; try { localStorage.setItem('yuki.scene', scenePref); } catch (e) {} applyScene(); }
function setTheme(t) { if (!COLORS[t]) return; theme = t; mkSprites(); applyScene(); }

/* =====================================================================
   One loop for both
   ===================================================================== */
var last = 0, acc = 0, cleared = true;
function tick(ts) {
  requestAnimationFrame(tick);
  var dt = Math.min(.05, (ts - last) / 1000 || .016), t = ts / 1000; last = ts;
  if (document.hidden) return;
  var active = false;
  ['snow', 'rain'].forEach(function (k) { var w = WX[k]; w.a += (w.t - w.a) * Math.min(1, dt * 1.8); if (w.a < .01 && !w.t) { w.a = 0; if (k === 'snow') snow = []; else { rain = [[], [], []]; splashes = []; } } else active = true; });
  if (active) {
    fg.clearRect(0, 0, FW, FH); cleared = false;
    if (WX.snow.a > 0) snowStep(dt, t, WX.snow.a);
    if (WX.rain.a > 0) rainStep(dt, t, WX.rain.a);
  } else if (!cleared) { fg.clearRect(0, 0, FW, FH); cleared = true; }
  acc += dt;
  if (acc >= 1 / 30 && !RM && !$('scene').hidden && !vid) { drawScene(t, acc, true); acc = 0; }
}
var rzT = 0;
addEventListener('resize', function () { clearTimeout(rzT); rzT = setTimeout(function () { fxSize(); if (!$('scene').hidden) { buildScene(); drawScene(performance.now() / 1000, 0, false); } }, 150); });

mkSprites(); fxSize(); setWeather(weather, true); applyScene(); requestAnimationFrame(tick);

window.YukiFX = {
  get weather() { return weather; },
  setWeather: setWeather, setTheme: setTheme, toggleScene: toggleScene
};
})();
