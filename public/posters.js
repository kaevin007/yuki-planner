/* Cinematic key-art for the Worlds page. Each poster draws a lit, layered scene (480 x 720) on a canvas:
   baked parallax layers, drifting fog, glows and particles. games.js calls  poster.frame(ctx, t, dt, m)
   where m = { x, y: mouse position in -1..1, h: hover amount 0..1 }. */
(function () {
'use strict';
var W = 480, H = 720, TAU = Math.PI * 2;
function R(a, b) { return a + Math.random() * (b - a); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function hex(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function mixc(a, b, t) { return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)]; }
function rgbs(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
function gradAt(st, u) { if (u <= st[0][0]) return hex(st[0][1]); for (var i = 1; i < st.length; i++) if (u <= st[i][0]) return mixc(hex(st[i - 1][1]), hex(st[i][1]), (u - st[i - 1][0]) / (st[i][0] - st[i - 1][0] || 1)); return hex(st[st.length - 1][1]); }
function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return { c: c, g: c.getContext('2d') }; }
function bake(fn) { var o = mk(W + 120, H); o.g.translate(60, 0); fn(o.g); return o.c; }
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function glow(g, x, y, r, rgb, a) { var gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + rgb + ',0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
function sky(g, stops) { var gr = g.createLinearGradient(0, 0, 0, H); stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); }); g.fillStyle = gr; g.fillRect(-60, 0, W + 120, H); }
function layer(g, c, depth, m) { g.drawImage(c, -60 + m.x * depth, m.y * depth * .4); }
function poly(g, p, f) { g.beginPath(); g.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fillStyle = f; g.fill(); }

var FOGS = {};
function fogSprite(rgb) {
  if (FOGS[rgb]) return FOGS[rgb];
  var o = mk(512, 128), g = o.g; g.translate(256, 64); g.scale(1, .25);
  var gr = g.createRadialGradient(0, 0, 0, 0, 0, 256); gr.addColorStop(0, 'rgba(' + rgb + ',.6)'); gr.addColorStop(.55, 'rgba(' + rgb + ',.22)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
  g.fillStyle = gr; g.fillRect(-256, -256, 512, 512); return (FOGS[rgb] = o.c);
}
function mkFogs(n, y0, y1, w0, w1, a0, a1, v0, v1) { var o = []; for (var i = 0; i < n; i++) o.push({ x: R(0, W), y: R(y0, y1), w: R(w0, w1), a: R(a0, a1), v: R(v0, v1) }); return o; }
function drawFogs(g, list, rgb, dt, m, depth) {
  var sp = fogSprite(rgb);
  list.forEach(function (f) { f.x += f.v * dt; if (f.x > W + f.w / 2) f.x = -f.w / 2; g.globalAlpha = f.a; g.drawImage(sp, f.x - f.w / 2 + m.x * depth, f.y + m.y * depth * .4, f.w, f.w * .25); });
  g.globalAlpha = 1;
}
function pine(g, x, by, s, col, tiers) {
  var th = 3 * s, tr = 2 * s, n = tiers || 4, i, w;
  g.fillStyle = col; g.fillRect(x - s / 2, by - tr, s, tr);
  for (i = 0; i < n; i++) { w = (2 * (n - i) + 1) * s; g.fillRect(x - w / 2, by - tr - (i + 1) * th, w, th); }
  g.fillRect(x - s / 2, by - tr - (n + 1) * th, s, s * 1.5);
}

/* =====================================================================
   MINECRAFT: a voxel night camp, embers drifting up
   ===================================================================== */
function mc() {
  var r = rng(21), i, x;
  function hAt(x, amp, f1, f2, ph, blk) { var n = .5 + .5 * (Math.sin(x * f1 + ph) * .6 + Math.sin(x * f2 + ph * 2.3) * .4); return Math.round(n * amp / blk) * blk; }
  function ridge(g, base, amp, f1, f2, ph, blk, col, rim) { for (var xx = -60; xx < W + 60; xx += blk) { var h = hAt(xx, amp, f1, f2, ph, blk); g.fillStyle = col; g.fillRect(xx, base - h, blk, h + H - base); g.fillStyle = rim; g.fillRect(xx, base - h, blk, 3); } }
  var skyL = bake(function (g) {
    sky(g, [[0, '#04051a'], [.42, '#140f33'], [.68, '#5a2540'], [.84, '#ff9a3c'], [1, '#ffbe70']]);
    for (i = 0; i < 160; i++) { var a = .25 + r() * .75, z = r() < .1 ? 3 : 2; g.fillStyle = 'rgba(255,233,200,' + a + ')'; g.fillRect(Math.floor(r() * (W + 120)) - 60, Math.floor(r() * 430), z, z); }
    var mx = 322, my = 92; for (i = 4; i >= 1; i--) { g.fillStyle = 'rgba(255,233,201,' + .03 * (5 - i) + ')'; g.fillRect(mx - i * 8, my - i * 8, 36 + i * 16, 36 + i * 16); }
    g.fillStyle = '#ffe9c9'; g.fillRect(mx, my, 36, 36); g.fillStyle = '#e6bf93'; g.fillRect(mx + 20, my + 18, 10, 8); g.fillRect(mx + 7, my + 8, 8, 8); g.fillRect(mx + 22, my + 5, 5, 5);
  });
  var far = bake(function (g) { ridge(g, 500, 130, .009, .027, 1.1, 12, '#241633', '#6a4a66'); });
  var mid = bake(function (g) { ridge(g, 585, 86, .014, .041, 3.2, 12, '#150d22', '#4a3050'); for (var xx = -40; xx < W + 60; xx += r() * 30 + 18) { var h = hAt(xx, 86, .014, .041, 3.2, 12); pine(g, Math.round(xx), 585 - h + 4, 3 + Math.round(r() * 2), '#0c0716', 3 + Math.round(r() * 2)); } });
  var near = bake(function (g) {
    g.fillStyle = '#0b0713'; g.fillRect(-60, 640, W + 120, H - 640); g.fillStyle = '#2a1d2c'; g.fillRect(-60, 640, W + 120, 8); g.fillStyle = '#3a2a3a'; g.fillRect(-60, 640, W + 120, 2);
    g.fillStyle = 'rgba(0,0,0,.35)'; for (var xx = -60; xx < W + 60; xx += 24) g.fillRect(xx, 648, 2, H); for (var yy = 672; yy < H; yy += 24) g.fillRect(-60, yy, W + 120, 2);
    var cx = 150; g.fillStyle = '#0a0710'; g.fillRect(cx - 44, 596, 88, 46); for (i = 0; i < 9; i++) { var w = 112 - i * 12; g.fillRect(cx - w / 2, 596 - 6 * (i + 1), w, 6); }
    g.fillStyle = '#16101c'; g.fillRect(cx + 22, 520, 14, 60); g.fillStyle = '#050309'; g.fillRect(cx - 7, 612, 14, 30);
  });
  var fgL = bake(function (g) { pine(g, 4, 770, 10, '#04020a', 6); pine(g, 484, 790, 12, '#04020a', 6); pine(g, 440, 760, 7, '#050309', 5); });
  var wins = [[126, 608], [166, 608]], emb = [], ash = [], tw = [], fogA = mkFogs(4, 500, 640, 380, 560, .05, .11, 5, 12);
  for (i = 0; i < 16; i++) tw.push({ x: r() * W, y: r() * 380, p: r() * 6, f: 1 + r() * 2.5 });
  for (i = 0; i < 46; i++) ash.push({ x: R(0, W), y: R(0, H), v: R(8, 22), s: R(2, 3.4), a: R(.15, .4), ph: R(0, 6) });
  return { frame: function (g, t, dt, m) {
    var h = m.h, ox, oy, k;
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    layer(g, skyL, 5, m);
    tw.forEach(function (p) { g.fillStyle = 'rgba(255,233,200,' + (.2 + .8 * Math.abs(Math.sin(t * p.f + p.p))) + ')'; g.fillRect(p.x + m.x * 5, p.y + m.y * 2, 2, 2); });
    g.globalCompositeOperation = 'lighter'; glow(g, 340 + m.x * 5, 110 + m.y * 2, 140, '255,230,200', .14); g.globalCompositeOperation = 'source-over';
    layer(g, far, 10, m); drawFogs(g, fogA, '255,150,90', dt, m, 14);
    layer(g, mid, 18, m); layer(g, near, 30, m);
    ox = m.x * 30; oy = m.y * 12;
    var fl = .85 + .15 * Math.sin(t * 7) + Math.random() * .05;
    wins.forEach(function (w) { g.fillStyle = 'rgba(255,196,110,' + .95 * fl + ')'; g.fillRect(w[0] + ox, w[1] + oy, 14, 14); g.fillStyle = 'rgba(90,40,10,.9)'; g.fillRect(w[0] + ox + 6, w[1] + oy, 2, 14); g.fillRect(w[0] + ox, w[1] + oy + 6, 14, 2); });
    var fx = 286 + ox, fy = 642 + oy;
    g.fillStyle = '#5d5d66'; for (k = -26; k <= 26; k += 13) g.fillRect(fx + k - 6, fy - 6, 13, 9); g.fillStyle = '#2b1a0e'; g.fillRect(fx - 22, fy - 12, 44, 9); g.fillStyle = '#4a2f18'; g.fillRect(fx - 16, fy - 19, 32, 9);
    for (k = -5; k <= 4; k++) {
      var base = 16 + 38 * (1 - Math.abs(k + .5) / 6), nz = .7 + .3 * Math.sin(t * 9 + k * 1.7) * Math.sin(t * 5.3 + k) + (Math.random() - .5) * .2, hh = Math.max(8, Math.round(base * nz * (1 + .45 * h)));
      g.fillStyle = '#d8341a'; g.fillRect(fx + k * 6, fy - 19 - hh, 6, hh); g.fillStyle = '#ff8a1f'; g.fillRect(fx + k * 6, fy - 19 - hh * .72, 6, hh * .72); g.fillStyle = '#ffd75a'; g.fillRect(fx + k * 6, fy - 19 - hh * .4, 6, hh * .4);
    }
    g.globalCompositeOperation = 'lighter';
    var ff = .8 + .2 * Math.sin(t * 11) * Math.sin(t * 6.1) + (Math.random() - .5) * .08;
    glow(g, fx, fy - 40, 330 * (1 + .22 * h), '255,140,50', (.3 + .14 * h) * ff);
    glow(g, fx, fy - 30, 110, '255,190,90', (.34 + .12 * h) * ff);
    g.save(); g.translate(fx, fy + 6); g.scale(1, .16); glow(g, 0, 0, 300, '255,150,60', .4 * ff); g.restore();
    wins.forEach(function (w) { glow(g, w[0] + ox + 7, w[1] + oy + 7, 56, '255,170,70', .22 * fl); });
    if (Math.random() < (26 + 70 * h) * dt) emb.push({ x: fx + R(-12, 12), y: fy - 40, vx: R(-14, 14), vy: -R(30, 90 + 60 * h), age: 0, life: R(1.2, 3), s: Math.random() < .3 ? 4 : 3 });
    for (k = emb.length - 1; k >= 0; k--) { var e = emb[k]; e.age += dt; e.x += (e.vx + Math.sin(e.age * 3 + e.x) * 10) * dt; e.y += e.vy * dt; if (e.age > e.life) { emb.splice(k, 1); continue; } var q = e.age / e.life; g.fillStyle = q < .4 ? 'rgba(255,220,120,' + (1 - q) + ')' : 'rgba(255,120,40,' + (1 - q) + ')'; g.fillRect(Math.round(e.x), Math.round(e.y), e.s, e.s); }
    g.globalCompositeOperation = 'source-over';
    ash.forEach(function (p) { p.y += p.v * dt; p.x += Math.sin(t + p.ph) * 6 * dt; if (p.y > H) { p.y = -4; p.x = R(0, W); } g.fillStyle = 'rgba(255,235,220,' + p.a + ')'; g.fillRect(Math.round(p.x + m.x * 36), Math.round(p.y), Math.round(p.s), Math.round(p.s)); });
    layer(g, fgL, 46, m);
  } };
}

/* =====================================================================
   PLANTS VS. ZOMBIES: dusk on the lawn, the horde in the mist
   ===================================================================== */
function pvz() {
  var r = rng(33), i, vx = 240, vy = 506, SIL = '#050e09', RIM = 'rgba(255,176,80,.5)';
  var skyL = bake(function (g) {
    sky(g, [[0, '#07161f'], [.42, '#143a42'], [.62, '#b0743a'], [.7, '#f0a050'], [1, '#f0a050']]);
    var gr = g.createRadialGradient(250, 470, 0, 250, 470, 390); gr.addColorStop(0, 'rgba(255,200,110,.7)'); gr.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = gr; g.fillRect(-60, 80, W + 120, 500);
    var o = g.createRadialGradient(250, 454, 0, 250, 454, 46); o.addColorStop(0, '#fff6cc'); o.addColorStop(1, '#ffc060'); g.fillStyle = o; g.beginPath(); g.arc(250, 454, 46, 0, TAU); g.fill();
    for (i = 0; i < 60; i++) { g.fillStyle = 'rgba(220,240,255,' + r() * .6 + ')'; g.fillRect(Math.floor(r() * (W + 120)) - 60, Math.floor(r() * 250), 2, 2); }
  });
  var far = bake(function (g) {
    g.fillStyle = '#0c2328'; g.beginPath(); g.moveTo(-60, 520); for (var x = -60; x <= W + 60; x += 6) g.lineTo(x, 484 - Math.sin(x * .02) * 14 - Math.sin(x * .05 + 1) * 8); g.lineTo(W + 60, 520); g.fill();
    var hx = 380; g.fillStyle = '#0a1a1e'; g.fillRect(hx, 440, 70, 56); poly(g, [hx - 8, 442, hx + 78, 442, hx + 35, 408], '#0a1a1e'); g.fillRect(hx + 52, 396, 10, 24);
    g.fillStyle = '#ffd68a'; g.fillRect(hx + 10, 458, 12, 14); g.fillRect(hx + 44, 458, 12, 14);
    g.fillStyle = '#0a1d1a'; for (i = 0; i < 9; i++) { g.beginPath(); g.arc(-40 + i * 66 + r() * 20, 500, 26 + r() * 10, 0, TAU); g.fill(); }
  });
  var mid = bake(function (g) {
    g.fillStyle = '#0b2219'; for (var x = -60; x < W + 60; x += 20) { g.beginPath(); g.arc(x, 512, 22 + (x % 3) * 3, 0, TAU); g.fill(); }
    g.fillStyle = '#081511'; for (x = -60; x < W + 60; x += 17) { g.fillRect(x, 470, 12, 50); poly(g, [x, 470, x + 6, 458, x + 12, 470], '#081511'); }
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(-60, 486, W + 120, 5);
  });
  var lawn = bake(function (g) {
    var gr = g.createLinearGradient(0, vy, 0, H); gr.addColorStop(0, '#2b4a26'); gr.addColorStop(1, '#0a160d'); g.fillStyle = gr; g.fillRect(-60, vy, W + 120, H - vy);
    for (i = -9; i <= 9; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.14)'; poly(g, [vx, vy, vx + (i - .5) * 130, H + 20, vx + (i + .5) * 130, H + 20], g.fillStyle); }
    g.fillStyle = 'rgba(0,0,0,.18)'; for (var j = 1; j < 9; j++) g.fillRect(-60, vy + (H - vy) * Math.pow(j / 9, 1.8), W + 120, 2);
    var lg = g.createRadialGradient(vx, vy, 0, vx, vy, 280); lg.addColorStop(0, 'rgba(255,170,80,.34)'); lg.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = lg; g.fillRect(-60, vy - 60, W + 120, 340);
  });
  function sunflower(g, x, base, ht) {
    var hx = x + ht * .07, hy = base - ht, rd = ht * .13, k;
    g.lineCap = 'round'; g.strokeStyle = SIL; g.lineWidth = ht * .035; g.beginPath(); g.moveTo(x, base); g.quadraticCurveTo(x - ht * .06, base - ht * .5, hx, hy + rd); g.stroke();
    [[-.13, .34, -.5], [.13, .5, .5]].forEach(function (l) { g.beginPath(); g.ellipse(x + l[0] * ht, base - l[1] * ht, ht * .12, ht * .032, l[2], 0, TAU); g.fillStyle = SIL; g.fill(); });
    g.save(); g.translate(hx, hy); g.rotate(-.22);
    for (k = 0; k < 20; k++) { g.save(); g.rotate(k * TAU / 20); poly(g, [0, -rd * .8, -rd * .3, -rd * 1.8, 0, -rd * 2.2, rd * .3, -rd * 1.8], SIL); g.restore(); }
    g.beginPath(); g.arc(0, 0, rd, 0, TAU); g.fillStyle = SIL; g.fill(); g.strokeStyle = RIM; g.lineWidth = 2.4; g.beginPath(); g.arc(0, 0, rd, -1.3, .5); g.stroke(); g.restore();
  }
  function peashooter(g, x, base, ht) {   // faces right, toward the horde
    var hx = x, hy = base - ht, rd = ht * .17;
    g.lineCap = 'round'; g.strokeStyle = SIL; g.lineWidth = ht * .05; g.beginPath(); g.moveTo(x, base); g.quadraticCurveTo(x + ht * .06, base - ht * .5, hx, hy + rd * .6); g.stroke();
    [[-1, 0], [1, 0]].forEach(function (l) { g.beginPath(); g.ellipse(x + l[0] * ht * .15, base - ht * .12, ht * .15, ht * .04, l[0] * -.5, 0, TAU); g.fillStyle = SIL; g.fill(); });
    g.beginPath(); g.arc(hx, hy, rd, 0, TAU); g.fillStyle = SIL; g.fill();
    g.beginPath(); if (g.roundRect) g.roundRect(hx + rd * .4, hy - rd * .4, rd * 1.8, rd * .9, rd * .4); else g.rect(hx + rd * .4, hy - rd * .4, rd * 1.8, rd * .9); g.fill();
    poly(g, [hx - rd * .3, hy - rd * .9, hx - rd * .9, hy - rd * 1.8, hx + rd * .1, hy - rd * 1.0], SIL);
    g.strokeStyle = RIM; g.lineWidth = 2.2; g.beginPath(); g.arc(hx, hy, rd, -1.4, .3); g.stroke();
  }
  var fgL = bake(function (g) { sunflower(g, 352, 760, 380); peashooter(g, 132, 770, 190); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(-60, 700, W + 120, 40); });
  function zombie(g, x, y, sc, ph, a) {
    var hh = 190 * sc, sw = Math.sin(ph) * hh * .05; if (a <= .01) return;
    g.save(); g.globalAlpha = a; g.fillStyle = '#08130f'; g.strokeStyle = '#08130f';
    g.fillRect(x - hh * .1 + sw, y - hh * .4, hh * .075, hh * .4); g.fillRect(x + hh * .02 - sw, y - hh * .4, hh * .075, hh * .4);
    poly(g, [x - hh * .14, y - hh * .4, x + hh * .14, y - hh * .4, x + hh * .12, y - hh * .72, x - hh * .12, y - hh * .72], '#08130f');
    poly(g, [x - hh * .14, y - hh * .4, x - hh * .1, y - hh * .33, x - hh * .05, y - hh * .4, x, y - hh * .32, x + hh * .06, y - hh * .4, x + hh * .11, y - hh * .34, x + hh * .14, y - hh * .4], '#08130f');
    g.lineCap = 'round'; g.lineWidth = hh * .05; g.beginPath(); g.moveTo(x - hh * .12, y - hh * .7); g.lineTo(x - hh * .22 - sw * .5, y - hh * .5); g.moveTo(x + hh * .12, y - hh * .7); g.lineTo(x + hh * .22 + sw * .5, y - hh * .53); g.stroke();
    g.beginPath(); g.arc(x + hh * .01, y - hh * .8, hh * .085, 0, TAU); g.fill();
    g.fillStyle = 'rgba(216,255,176,.85)'; var er = Math.max(.9, hh * .012); g.beginPath(); g.arc(x - hh * .025, y - hh * .81, er, 0, TAU); g.arc(x + hh * .04, y - hh * .81, er, 0, TAU); g.fill();
    g.restore();
  }
  var fogA = mkFogs(4, 480, 600, 360, 540, .08, .16, 6, 14), fogB = mkFogs(3, 560, 700, 400, 600, .06, .12, 8, 16), orbs = [];
  for (i = 0; i < 10; i++) orbs.push({ x: R(20, W - 20), y: R(-100, 560), v: R(10, 24), s: R(.6, 1.1), ph: R(0, 6) });
  var peas = [], pt = 1.4;
  return { frame: function (g, t, dt, m) {
    var h = m.h, k;
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    layer(g, skyL, 5, m);
    g.globalCompositeOperation = 'lighter';
    var pul = .75 + .25 * Math.sin(t * .8) + .2 * h;
    for (k = 0; k < 9; k++) { var a0 = -1.15 + k * .29 + Math.sin(t * .2 + k) * .03, cx = 250 + m.x * 5, cy = 460 + m.y * 2; g.fillStyle = 'rgba(255,200,120,' + .05 * pul + ')'; poly(g, [cx, cy, cx + Math.sin(a0 - .06) * 900, cy - Math.cos(a0 - .06) * 900, cx + Math.sin(a0 + .06) * 900, cy - Math.cos(a0 + .06) * 900], 'rgba(255,200,120,' + .05 * pul + ')'); }
    glow(g, 250 + m.x * 5, 454 + m.y * 2, 300, '255,190,100', .22 * pul); g.globalCompositeOperation = 'source-over';
    layer(g, far, 10, m); layer(g, mid, 16, m); layer(g, lawn, 22, m);
    for (k = 0; k < 3; k++) {
      var s = (t * .07 + k / 3) % 1, sc = .1 + .9 * Math.pow(s, 1.5), yy = vy + 8 + (H + 50 - vy) * Math.pow(s, 1.7), lane = [-.9, .05, .95][k], xx = vx + lane * sc * 230 + m.x * 22;
      var al = clamp(s / .12, 0, 1) * clamp((1 - s) / .12, 0, 1); zombie(g, xx, yy + m.y * 8, sc, t * 3 + k * 2, al * .95);
    }
    drawFogs(g, fogA, '150,190,175', dt, m, 20);
    pt -= dt; if (pt <= 0) { pt = 2.2; peas.push({ u: 0 }); }
    g.globalCompositeOperation = 'lighter';
    for (k = peas.length - 1; k >= 0; k--) {
      var p = peas[k]; p.u += dt / 1.5; if (p.u > 1) { peas.splice(k, 1); continue; }
      for (var tr = 0; tr < 6; tr++) { var u = Math.max(0, p.u - tr * .018), px = 206 + (250 - 206) * u + m.x * 44, py = 580 + (508 - 580) * u - Math.sin(u * Math.PI) * 30 + m.y * 16, rr = 10 * (1 - .8 * u) * (1 - tr * .1); g.fillStyle = 'rgba(140,255,90,' + (.5 - tr * .07) + ')'; g.beginPath(); g.arc(px, py, rr, 0, TAU); g.fill(); }
      glow(g, 206 + (250 - 206) * p.u + m.x * 44, 580 + (508 - 580) * p.u + m.y * 16, 40 * (1 - .7 * p.u), '150,255,100', .5);
    }
    orbs.forEach(function (o) { o.y += o.v * dt; if (o.y > 600) { o.y = -30; o.x = R(20, W - 20); } var ax = o.x + Math.sin(t * .6 + o.ph) * 14 + m.x * 28; glow(g, ax, o.y, 34 * o.s, '255,214,80', .55 * clamp((600 - o.y) / 160, 0, 1)); g.fillStyle = 'rgba(255,240,170,.9)'; g.beginPath(); g.arc(ax, o.y, 4 * o.s, 0, TAU); g.fill(); });
    g.globalCompositeOperation = 'source-over';
    drawFogs(g, fogB, '120,160,150', dt, m, 30);
    g.save(); g.translate(m.x * 44 - 60, m.y * 18); g.translate(240 + 60, H); g.rotate(Math.sin(t * .7) * .004); g.drawImage(fgL, -300, -H); g.restore();
  } };
}

/* =====================================================================
   SUPER MARIO: pixel-art night run to the castle (low-res, scaled up)
   ===================================================================== */
function mario() {
  var lo = mk(120, 180), g = lo.g, r = rng(5), i;
  function px(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); }
  function bakeLo(fn) { var o = mk(150, 180); o.g.translate(15, 0); fn(o.g); return o.c; }
  var skyB = bakeLo(function (c) {
    var st = [[0, '#03041a'], [.5, '#0c1a5c'], [.74, '#2a48c8'], [1, '#7aa8ff']]; for (var y = 0; y < 150; y += 2) px(c, -15, y, 150, 2, rgbs(gradAt(st, y / 136)));
    for (i = 0; i < 70; i++) px(c, Math.floor(r() * 150) - 15, Math.floor(r() * 90), 1, 1, 'rgba(255,255,255,' + (.3 + r() * .7) + ')');
    c.fillStyle = '#f4f8ff'; for (var dy = -9; dy <= 9; dy++) { var w = Math.round(Math.sqrt(81 - dy * dy)); c.fillRect(82 - w, 30 + dy, w * 2, 1); } px(c, 85, 28, 3, 3, '#cdd8f0'); px(c, 78, 34, 2, 2, '#cdd8f0');
  });
  var hills = bakeLo(function (c) { for (var x = -15; x < 135; x++) { var h = 0; [[24, 34, 30], [70, 40, 36], [120, 30, 24]].forEach(function (b) { var d = (x - b[0]) / b[1]; if (Math.abs(d) < 1) h = Math.max(h, b[2] * (1 - d * d)); }); h = Math.round(h / 2) * 2; if (h > 0) { px(c, x, 136 - h, 1, h + 30, '#0a2e36'); px(c, x, 136 - h, 1, 2, '#1f7a5a'); } } });
  var castle = bakeLo(function (c) {
    c.translate(-22, 0); var B = '#06092a', E = '#10185a';
    px(c, 70, 108, 30, 28, B); px(c, 62, 98, 10, 38, B); px(c, 98, 98, 10, 38, B); px(c, 78, 90, 14, 20, B);
    [[62, 95], [66, 95], [70, 95], [98, 95], [102, 95], [106, 95]].forEach(function (p) { px(c, p[0], p[1], 3, 3, B); }); [[78, 87], [82, 87], [86, 87], [90, 87]].forEach(function (p) { px(c, p[0], p[1], 3, 3, B); });
    for (var x = 70; x < 98; x += 4) px(c, x, 105, 2, 3, B);
    px(c, 107, 98, 1, 38, E); px(c, 99, 108, 1, 28, E); px(c, 91, 90, 1, 20, E); px(c, 82, 122, 6, 14, '#02030f'); px(c, 83, 120, 4, 2, '#02030f'); px(c, 84, 78, 1, 12, '#303a8a');
  });
  var pipeL = bakeLo(function (c) { c.translate(14, 0); px(c, 14, 120, 14, 44, '#06461c'); px(c, 14, 120, 3, 44, '#043012'); px(c, 24, 120, 3, 44, '#2fd266'); px(c, 12, 112, 18, 8, '#0a6a2a'); px(c, 12, 112, 3, 8, '#06461c'); px(c, 26, 112, 3, 8, '#3adc6a'); px(c, 12, 112, 18, 1, '#5af08a'); });
  var brick = mk(8, 8); brick.g.fillStyle = '#2a0c04'; brick.g.fillRect(0, 0, 8, 8); brick.g.fillStyle = '#6a2410'; [[0, 0, 7, 3], [0, 4, 3, 3], [4, 4, 4, 3]].forEach(function (b) { brick.g.fillRect(b[0], b[1], b[2], b[3]); }); brick.g.fillStyle = '#8a3418'; brick.g.fillRect(0, 0, 7, 1);
  var pat = g.createPattern(brick.c, 'repeat');
  var clouds = [{ x: 10, y: 38, s: 1, v: 1.4 }, { x: 70, y: 56, s: .8, v: 2.1 }, { x: 118, y: 22, s: 1.2, v: 1 }], sparks = [];
  function mario(c, x, y, fr, air) {
    function q(dx, dy, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x + dx), Math.round(y + dy), w, h); }
    if (air) { q(1, -3, 5, 3, '#5a2f0a'); q(-6, -4, 5, 3, '#5a2f0a'); } else if (fr) { q(-4, -3, 4, 3, '#5a2f0a'); q(1, -3, 4, 3, '#5a2f0a'); } else q(-2, -3, 5, 3, '#5a2f0a');
    q(-4, -8, 8, 5, '#2c4cc4'); q(-5, -11, 10, 4, '#e52521'); q(-4, -11, 2, 5, '#2c4cc4'); q(2, -11, 2, 5, '#2c4cc4'); q(-3, -9, 1, 1, '#ffd23a'); q(2, -9, 1, 1, '#ffd23a');
    q(5, air ? -13 : -9, 3, 3, '#ffb88a'); q(-8, air ? -13 : -8, 3, 3, '#ffb88a'); q(-4, -16, 8, 5, '#ffb88a'); q(-3, -13, 7, 2, '#5a2f0a'); q(2, -15, 1, 2, '#111');
    q(-5, -19, 9, 3, '#e52521'); q(-4, -20, 6, 1, '#e52521'); q(1, -17, 6, 2, '#e52521'); q(-5, -16, 2, 3, '#5a2f0a');
  }
  function coin(c, x, y, t) { var w = Math.max(1, Math.round(Math.abs(Math.cos(t * 7)) * 5)); px(c, x - w / 2, y - 4, w, 8, '#b88a00'); px(c, x - w / 2 + 1, y - 3, Math.max(1, w - 2), 6, '#ffd23a'); }
  var QM = ['.###.', '#...#', '...#.', '..#..', '..#..', '.....', '..#..'], T = 7, last = 0, hitDone = false, GND = 164;
  return { frame: function (G, t, dt, m) {
    var tt = t % T, h = m.h; if (tt < last) hitDone = false; last = tt;
    var o1 = Math.round(m.x * 2), o2 = Math.round(m.x * 5), o3 = Math.round(m.x * 8), oy = Math.round(m.y * 2);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.drawImage(skyB, -15 + Math.round(m.x * 1), 0);
    clouds.forEach(function (c) { c.x -= c.v * dt; if (c.x < -34) c.x = 150; var cx = Math.round(c.x + m.x * 2), cy = c.y, s = c.s; px(g, cx + 3 * s, cy + 8 * s, 28 * s, 6 * s, '#16276e'); px(g, cx + 8 * s, cy + 4 * s, 10 * s, 6 * s, '#16276e'); px(g, cx + 15 * s, cy + 2 * s, 11 * s, 8 * s, '#16276e'); px(g, cx + 8 * s, cy + 4 * s, 10 * s, 1, '#4a6af0'); px(g, cx + 15 * s, cy + 2 * s, 11 * s, 1, '#4a6af0'); });
    g.drawImage(hills, -15 + o1, oy);
    g.drawImage(castle, -15 + o2, oy);
    var fl = .6 + .4 * Math.abs(Math.sin(t * 3)); [[52, 114], [73, 114], [61, 100]].forEach(function (w, k) { px(g, w[0] + o2, w[1] + oy, 2, 4, 'rgba(255,190,80,' + (k === 2 ? fl : .95) + ')'); });
    var fw = Math.round(Math.sin(t * 5) * 1); px(g, 63 + o2, 78 + oy, 9 + fw, 5, '#e52521'); px(g, 63 + o2, 78 + oy, 9 + fw, 1, '#ff6a5a');
    g.drawImage(pipeL, -15 + o3, oy);
    g.fillStyle = pat; g.save(); g.translate(0, GND + oy); g.fillRect(0, 0, 120, 16 - oy + 2); g.restore(); px(g, 0, GND + oy, 120, 1, '#a04a24');
    // the ? block
    var bump = tt > 3.53 && tt < 3.78 ? Math.sin((tt - 3.53) / .25 * Math.PI) * 4 : 0, bx = 53 + o3 / 2, by = 104 - bump + oy;
    var used = tt > 3.53 && tt < 5.5;
    px(g, bx, by, 14, 14, used ? '#5a4020' : '#a86800'); px(g, bx + 1, by + 1, 12, 12, used ? '#8a6a3a' : '#f5b800'); px(g, bx + 1, by + 1, 12, 1, used ? '#a88a56' : '#ffe070');
    [[1, 1], [12, 1], [1, 12], [12, 12]].forEach(function (p) { px(g, bx + p[0], by + p[1], 1, 1, '#7a4400'); });
    if (!used) for (var rr = 0; rr < 7; rr++) for (var cc = 0; cc < 5; cc++) if (QM[rr][cc] === '#') px(g, bx + 4 + cc, by + 3 + rr, 1, 1, '#7a3a00');
    // runner
    var mx = -16 + tt * 21.5, ts = 3.07, tau = tt - ts, air = tau > 0 && tau < .92, jy = air ? -(174 * tau - .5 * 380 * tau * tau) : 0;
    mario(g, mx + o3 / 2, GND + 2 + jy + oy, Math.floor(tt * 10) % 2, air);
    if (tt >= 3.53 && !hitDone) { hitDone = true; for (i = 0; i < 12; i++) sparks.push({ x: 60, y: 104, vx: R(-30, 30), vy: -R(20, 70), age: 0, life: R(.4, .9) }); }
    if (tt > 3.53 && tt < 4.4) coin(g, 60 + o3 / 2, 100 - (tt - 3.53) * 40 + oy, t);
    g.globalCompositeOperation = 'lighter';
    var gl = (used ? .1 : .34) + .1 * h + .05 * Math.sin(t * 4);
    var gr = g.createRadialGradient(60, 111, 0, 60, 111, 62); gr.addColorStop(0, 'rgba(255,200,60,' + gl + ')'); gr.addColorStop(1, 'rgba(255,200,60,0)'); g.fillStyle = gr; g.fillRect(0, 50, 120, 120);
    g.fillStyle = 'rgba(255,214,90,' + (.06 + .03 * h) + ')'; g.beginPath(); g.moveTo(54, 118); g.lineTo(66, 118); g.lineTo(84, 166); g.lineTo(36, 166); g.closePath(); g.fill();
    for (i = sparks.length - 1; i >= 0; i--) { var s = sparks[i]; s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 120 * dt; if (s.age > s.life) { sparks.splice(i, 1); continue; } px(g, s.x, s.y, 1, 1, 'rgba(255,230,120,' + (1 - s.age / s.life) + ')'); }
    for (i = 0; i < 5; i++) { var a = t * (1 + i * .15) + i * 1.3; px(g, 60 + Math.cos(a) * (11 + i * 2), 111 + Math.sin(a) * (9 + i * 1.5), 1, 1, 'rgba(255,240,170,' + (.4 + .4 * Math.sin(t * 3 + i)) + ')'); }
    g.globalCompositeOperation = 'source-over';
    var G2 = G; G2.imageSmoothingEnabled = false; G2.globalCompositeOperation = 'source-over'; G2.globalAlpha = 1; G2.drawImage(lo.c, 0, 0, W, H);
  } };
}

/* =====================================================================
   CLASH OF CLANS: the fortress at sunset
   ===================================================================== */
function coc() {
  var r = rng(77), i, SIL = '#0e0613';
  function cloudSprite(w, h) {
    var o = mk(w, h), c = o.g; c.fillStyle = '#2a1030'; for (var k = 0; k < 7; k++) { c.beginPath(); c.ellipse(w * (.12 + k * .13), h * (.55 - Math.sin(k * 1.3) * .12), w * .14, h * .3, 0, 0, TAU); c.fill(); }
    c.globalCompositeOperation = 'source-atop'; var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(.35, 'rgba(255,140,70,0)'); gr.addColorStop(1, 'rgba(255,170,90,.85)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); return o.c;
  }
  var skyL = bake(function (g) {
    sky(g, [[0, '#12081f'], [.34, '#4a1a3a'], [.58, '#b8403a'], [.72, '#ff8a3a'], [.8, '#ffd070'], [1, '#ffc060']]);
    var gr = g.createRadialGradient(250, 548, 0, 250, 548, 400); gr.addColorStop(0, 'rgba(255,220,130,.8)'); gr.addColorStop(1, 'rgba(255,150,70,0)'); g.fillStyle = gr; g.fillRect(-60, 100, W + 120, 560);
    var o = g.createRadialGradient(250, 548, 0, 250, 548, 78); o.addColorStop(0, '#fffbe0'); o.addColorStop(1, '#ffd070'); g.fillStyle = o; g.beginPath(); g.arc(250, 548, 78, 0, TAU); g.fill();
    for (i = 0; i < 50; i++) { g.fillStyle = 'rgba(255,230,230,' + r() * .5 + ')'; g.fillRect(Math.floor(r() * (W + 120)) - 60, Math.floor(r() * 200), 2, 2); }
  });
  var far = bake(function (g) { g.fillStyle = '#2a0f2c'; g.beginPath(); g.moveTo(-60, 600); for (var x = -60; x <= W + 60; x += 4) g.lineTo(x, 560 - (.5 + .5 * Math.sin(x * .012 + 1)) * 90 - (.5 + .5 * Math.sin(x * .035)) * 30); g.lineTo(W + 60, 600); g.fill(); });
  var wins = [[170, 540, 6, 14], [310, 540, 6, 14], [236, 492, 8, 16], [98, 560, 5, 11], [392, 560, 5, 11], [208, 520, 5, 12], [268, 520, 5, 12]];
  function shapes(g) {
    g.fillStyle = SIL; g.fillRect(-60, 570, W + 120, 44); for (var x = -60; x < W + 60; x += 20) g.fillRect(x, 562, 11, 9);
    g.fillRect(200, 470, 80, 144); for (x = 200; x < 280; x += 16) g.fillRect(x, 460, 10, 11);
    [[150, 40, 500], [290, 40, 500]].forEach(function (t) { g.fillRect(t[0], t[2], t[1], 114); for (var xx = t[0]; xx < t[0] + t[1]; xx += 14) g.fillRect(xx, t[2] - 9, 8, 10); });
    poly(g, [144, 500, 196, 500, 170, 450], SIL); poly(g, [284, 500, 336, 500, 310, 450], SIL); poly(g, [210, 470, 270, 470, 240, 398], SIL);
    [[90, 28, 530], [390, 28, 530]].forEach(function (t) { g.fillRect(t[0], t[2], t[1], 84); poly(g, [t[0] - 5, t[2], t[0] + t[1] + 5, t[2], t[0] + t[1] / 2, t[2] - 40], SIL); });
    g.fillRect(222, 556, 36, 58);
  }
  var castle = bake(function (g) {
    g.shadowColor = 'rgba(255,140,60,.95)'; g.shadowBlur = 26; shapes(g); g.shadowBlur = 0; shapes(g);
    g.fillStyle = '#05020a'; g.fillRect(224, 566, 32, 48); g.beginPath(); g.arc(240, 566, 16, Math.PI, 0); g.fill();
    g.strokeStyle = '#1e1228'; g.lineWidth = 1; for (var y = 580; y < 610; y += 8) { g.beginPath(); g.moveTo(-60, y); g.lineTo(W + 60, y); g.stroke(); }
  });
  var fgL = bake(function (g) {
    g.fillStyle = '#08040c'; g.beginPath(); g.moveTo(-60, 720); g.lineTo(-60, 650); for (var x = -60; x <= W + 60; x += 12) g.lineTo(x, 640 + Math.sin(x * .03) * 8 + Math.sin(x * .09) * 4 + (x > 0 && x < 220 ? 10 : 0)); g.lineTo(W + 60, 720); g.fill();
    g.beginPath(); g.moveTo(400, 720); g.lineTo(430, 660); g.lineTo(470, 690); g.lineTo(520, 640); g.lineTo(540, 720); g.fill();
  });
  var cl = [cloudSprite(300, 80), cloudSprite(240, 64), cloudSprite(340, 90)], cx = [{ x: 40, y: 180, v: 5, i: 0 }, { x: 300, y: 270, v: 8, i: 1 }, { x: 120, y: 360, v: 3, i: 2 }];
  var emb = [], smoke = [], flags = [[170, 450, 0], [310, 450, 1.5], [240, 398, 3]], fogA = mkFogs(3, 560, 680, 420, 600, .07, .14, 6, 12), balls = [], flash = 0, T = 5.5, last = 0, fired = false, hit = false, hitT = 0;
  function cannon(g, x, y, rec) { g.fillStyle = '#08040c'; g.beginPath(); g.arc(x - 8, y, 20, 0, TAU); g.fill(); g.save(); g.translate(x + 4 - rec, y - 20); g.rotate(-.42); g.fillRect(-18, -11, 76, 22); g.fillRect(52, -14, 12, 28); g.restore(); g.fillRect(x - 40, y - 6, 60, 12); g.strokeStyle = 'rgba(255,150,90,.45)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x - 8, y, 20, -2.4, -.5); g.stroke(); }
  return { frame: function (g, t, dt, m) {
    var h = m.h, tt = t % T, k; if (tt < last) { fired = false; hit = false; } last = tt;
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    layer(g, skyL, 5, m);
    g.globalCompositeOperation = 'lighter'; var pul = .8 + .2 * Math.sin(t * .7) + .25 * h;
    for (k = 0; k < 8; k++) { var a0 = -1.1 + k * .31 + Math.sin(t * .25 + k) * .03, sx = 250 + m.x * 5, sy = 548 + m.y * 2; poly(g, [sx, sy, sx + Math.sin(a0 - .05) * 1000, sy - Math.cos(a0 - .05) * 1000, sx + Math.sin(a0 + .05) * 1000, sy - Math.cos(a0 + .05) * 1000], 'rgba(255,190,110,' + .055 * pul + ')'); }
    g.globalCompositeOperation = 'source-over';
    cx.forEach(function (c) { c.x += c.v * dt; var sp = cl[c.i]; if (c.x > W + 20) c.x = -sp.width; g.drawImage(sp, c.x + m.x * (8 + c.i * 3), c.y + m.y * 4); });
    layer(g, far, 12, m); layer(g, castle, 20, m);
    var ox = m.x * 20, oy = m.y * 8, fl = .8 + .2 * Math.sin(t * 6) + Math.random() * .06;
    g.globalCompositeOperation = 'lighter';
    wins.forEach(function (w) { g.fillStyle = 'rgba(255,190,90,' + .9 * fl + ')'; g.fillRect(w[0] + ox, w[1] + oy, w[2], w[3]); glow(g, w[0] + ox + w[2] / 2, w[1] + oy + w[3] / 2, 26, '255,160,60', .22 * fl); });
    [[216, 566], [264, 566]].forEach(function (p) { glow(g, p[0] + ox, p[1] + oy, 50 * (1 + .3 * h), '255,150,50', .5 * fl); g.fillStyle = 'rgba(255,200,100,.95)'; g.beginPath(); g.ellipse(p[0] + ox, p[1] + oy - 3 + Math.sin(t * 9 + p[0]) * 1, 3.5, 7 + Math.random() * 2, 0, 0, TAU); g.fill(); });
    g.globalCompositeOperation = 'source-over';
    flags.forEach(function (f) { var x = f[0] + ox, y = f[1] + oy; g.strokeStyle = '#1e1228'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 30); g.stroke(); g.fillStyle = '#c0302a'; g.beginPath(); g.moveTo(x, y - 30); for (var q = 0; q <= 24; q += 4) g.lineTo(x + q, y - 30 + Math.sin(t * 4 + q * .3 + f[2]) * 2.5 + q * .08); for (q = 24; q >= 0; q -= 4) g.lineTo(x + q, y - 16 + Math.sin(t * 4 + q * .3 + f[2]) * 2.5 + q * .08); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,200,90,.9)'; g.fillRect(x, y - 30, 24, 2); });
    if (Math.random() < 3 * dt) smoke.push({ x: R(150, 330), y: 470, age: 0, life: R(4, 7), r: R(10, 18), vx: R(-6, 6) });
    for (k = smoke.length - 1; k >= 0; k--) { var s = smoke[k]; s.age += dt; s.y -= 22 * dt; s.x += s.vx * dt; if (s.age > s.life) { smoke.splice(k, 1); continue; } var q = s.age / s.life; g.fillStyle = 'rgba(40,20,45,' + (.35 * (1 - q)) + ')'; g.beginPath(); g.arc(s.x + ox, s.y + oy, s.r * (1 + q * 2.2), 0, TAU); g.fill(); }
    layer(g, fgL, 36, m);
    // cannon and its shot
    var cxn = 96 + m.x * 36, cyn = 664 + m.y * 14, rec = fired && tt - 3.5 < .25 ? Math.sin((tt - 3.5) / .25 * Math.PI) * 10 : 0;
    cannon(g, cxn, cyn, rec);
    if (tt >= 3.5 && !fired) { fired = true; flash = 1; balls.push({ u: 0 }); for (k = 0; k < 10; k++) smoke.push({ x: 150, y: 640, age: 0, life: R(1.5, 3), r: R(8, 14), vx: R(-10, 30) }); }
    g.globalCompositeOperation = 'lighter';
    if (flash > 0) { flash -= dt * 3; glow(g, cxn + 62, cyn - 46, 110, '255,190,90', clamp(flash, 0, 1) * .8); }
    for (k = balls.length - 1; k >= 0; k--) {
      var b = balls[k]; b.u += dt / .9; if (b.u >= 1) { if (!hit) { hit = true; hitT = 0; } balls.splice(k, 1); continue; }
      var mxp = cxn + 62, myp = cyn - 46, txp = 200 + m.x * 20, typ = 586 + m.y * 8;
      for (var tr = 0; tr < 5; tr++) { var u = Math.max(0, b.u - tr * .03); g.fillStyle = 'rgba(255,170,90,' + (.7 - tr * .12) + ')'; g.beginPath(); g.arc(mxp + (txp - mxp) * u, myp + (typ - myp) * u - Math.sin(u * Math.PI) * 120, 6 - tr, 0, TAU); g.fill(); }
    }
    if (hit) { hitT += dt; if (hitT < .6) { var hu = hitT / .6; glow(g, 200 + ox, 586 + oy, 90 * (.5 + hu), '255,200,110', (1 - hu) * .9); for (k = 0; k < 6; k++) { g.fillStyle = 'rgba(255,200,120,' + (1 - hu) + ')'; g.fillRect(200 + ox + Math.cos(k * 1.05) * 50 * hu, 586 + oy + Math.sin(k * 1.05) * 40 * hu - 20 * hu, 3, 3); } } }
    if (Math.random() < (14 + 40 * h) * dt) emb.push({ x: R(0, W), y: R(560, 700), vx: R(-8, 8), vy: -R(20, 70), age: 0, life: R(2, 4) });
    for (k = emb.length - 1; k >= 0; k--) { var e = emb[k]; e.age += dt; e.x += (e.vx + Math.sin(e.age * 2 + e.x) * 8) * dt; e.y += e.vy * dt; if (e.age > e.life) { emb.splice(k, 1); continue; } g.fillStyle = 'rgba(255,150,60,' + (1 - e.age / e.life) * .9 + ')'; g.fillRect(e.x + m.x * 30, e.y, 2.5, 2.5); }
    g.globalCompositeOperation = 'source-over';
    drawFogs(g, fogA, '255,150,100', dt, m, 28);
  } };
}

/* =====================================================================
   ANGRY BIRDS: dusk at the slingshot
   ===================================================================== */
function birds() {
  var r = rng(41), i, SIL = '#120818', RIM = 'rgba(255,170,110,.6)', T = 7.5;
  function cloudSp(w, h) { var o = mk(w, h), c = o.g; c.fillStyle = 'rgba(255,170,150,.55)'; for (var k = 0; k < 6; k++) { c.beginPath(); c.ellipse(w * (.14 + k * .14), h * (.55 - Math.sin(k * 1.7) * .12), w * .15, h * .3, 0, 0, TAU); c.fill(); } c.globalCompositeOperation = 'source-atop'; var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(120,50,120,.5)'); gr.addColorStop(1, 'rgba(255,220,150,.7)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); return o.c; }
  var skyL = bake(function (g) {
    sky(g, [[0, '#21124a'], [.35, '#8a3a7a'], [.6, '#ff7a5a'], [.78, '#ffc27a'], [1, '#ffe0a0']]);
    var gr = g.createRadialGradient(330, 520, 0, 330, 520, 330); gr.addColorStop(0, 'rgba(255,230,150,.8)'); gr.addColorStop(1, 'rgba(255,160,90,0)'); g.fillStyle = gr; g.fillRect(-60, 150, W + 120, 520);
    var o = g.createRadialGradient(330, 520, 0, 330, 520, 58); o.addColorStop(0, '#fffbe6'); o.addColorStop(1, '#ffd890'); g.fillStyle = o; g.beginPath(); g.arc(330, 520, 58, 0, TAU); g.fill();
    for (i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,240,255,' + r() * .5 + ')'; g.fillRect(Math.floor(r() * (W + 120)) - 60, Math.floor(r() * 160), 2, 2); }
  });
  function hills(g, base, amp, f1, f2, ph, col, rim) { g.fillStyle = col; g.beginPath(); g.moveTo(-60, H); for (var x = -60; x <= W + 60; x += 6) g.lineTo(x, base - (.5 + .5 * Math.sin(x * f1 + ph)) * amp - Math.sin(x * f2 + ph) * amp * .2); g.lineTo(W + 60, H); g.fill(); if (rim) { g.strokeStyle = rim; g.lineWidth = 2; g.beginPath(); for (x = -60; x <= W + 60; x += 6) { var y = base - (.5 + .5 * Math.sin(x * f1 + ph)) * amp - Math.sin(x * f2 + ph) * amp * .2; if (x === -60) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); } }
  var farH = bake(function (g) { hills(g, 620, 80, .012, .03, 1, 'rgba(130,56,120,.7)'); });
  var midH = bake(function (g) { hills(g, 650, 70, .017, .05, 3, '#4a2058', 'rgba(255,150,120,.3)'); });
  var nearH = bake(function (g) { hills(g, 672, 36, .014, .04, 5.2, '#170b24', 'rgba(255,160,110,.55)'); g.fillStyle = '#170b24'; g.fillRect(-60, 672, W + 120, 60); });
  var sling = bake(function (g) { g.translate(24, 0); g.fillStyle = SIL; g.fillRect(122, 600, 16, 90); g.lineCap = 'round'; g.strokeStyle = SIL; g.lineWidth = 14; g.beginPath(); g.moveTo(130, 606); g.lineTo(110, 556); g.moveTo(130, 606); g.lineTo(152, 552); g.stroke(); g.strokeStyle = RIM; g.lineWidth = 1.5; g.beginPath(); g.moveTo(138, 610); g.lineTo(138, 690); g.stroke(); });
  var cl = [cloudSp(280, 70), cloudSp(220, 56), cloudSp(320, 80)], cx = [{ x: 30, y: 170, v: 6, i: 0 }, { x: 260, y: 250, v: 9, i: 1 }, { x: 140, y: 330, v: 4, i: 2 }];
  var flock = []; for (i = 0; i < 6; i++) flock.push({ x: R(-100, 0) - i * 40, y: R(120, 240), v: R(14, 22), ph: R(0, 6), s: R(.7, 1.2) });
  var BL = [[302, 584, 12, 56, 'w'], [346, 584, 12, 56, 'w'], [292, 572, 76, 12, 'w'], [302, 528, 10, 44, 'i'], [348, 528, 10, 44, 'i'], [296, 518, 68, 10, 's']];
  var blocks = BL.map(function (b) { return { ox: b[0], oy: b[1], w: b[2], h: b[3], t: b[4], x: b[0], y: b[1], vx: 0, vy: 0, rot: 0, vr: 0, fly: false, a: 1 }; });
  var pigs = [[330, 626, 14], [330, 556, 12]].map(function (p) { return { ox: p[0], oy: p[1], x: p[0], y: p[1], r: p[2], a: 1, alive: true }; });
  var puffs = [], last = 0, hit = false, rebuilt = false, trail = [];
  function bird(g, x, y, rr, rot, eyes) {
    g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = SIL;
    g.beginPath(); g.arc(0, 0, rr, 0, TAU); g.fill(); for (var k = -1; k <= 1; k++) { g.beginPath(); g.ellipse(k * rr * .22 - rr * .1, -rr * .98, rr * .09, rr * .3, k * .4, 0, TAU); g.fill(); }
    poly(g, [rr * .5, -rr * .08, rr * 1.2, rr * .15, rr * .5, rr * .38], SIL); g.strokeStyle = RIM; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, rr, -1.9, -.3); g.stroke();
    if (eyes) { g.strokeStyle = 'rgba(255,230,190,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(rr * .05, -rr * .28); g.lineTo(rr * .38, -rr * .18); g.moveTo(rr * .78, -rr * .3); g.lineTo(rr * .48, -rr * .18); g.stroke(); }
    g.restore();
  }
  return { frame: function (g, t, dt, m) {
    var h = m.h, tt = t % T, k; if (tt < last) { hit = false; rebuilt = false; } last = tt;
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    layer(g, skyL, 5, m);
    g.globalCompositeOperation = 'lighter'; var pul = .8 + .2 * Math.sin(t * .8) + .25 * h;
    for (k = 0; k < 8; k++) { var a0 = -1.1 + k * .3 + Math.sin(t * .22 + k) * .03, sx = 330 + m.x * 5, sy = 520 + m.y * 2; poly(g, [sx, sy, sx + Math.sin(a0 - .05) * 1000, sy - Math.cos(a0 - .05) * 1000, sx + Math.sin(a0 + .05) * 1000, sy - Math.cos(a0 + .05) * 1000], 'rgba(255,210,140,' + .055 * pul + ')'); }
    g.globalCompositeOperation = 'source-over';
    cx.forEach(function (c) { c.x += c.v * dt; var sp = cl[c.i]; if (c.x > W + 20) c.x = -sp.width; g.drawImage(sp, c.x + m.x * (8 + c.i * 3), c.y + m.y * 4); });
    flock.forEach(function (f) { f.x += f.v * dt; if (f.x > W + 40) { f.x = -40; f.y = R(120, 240); } var fx = f.x + m.x * 10, fy = f.y + Math.sin(t * .8 + f.ph) * 5, w = Math.sin(t * 6 + f.ph) * 5 * f.s; g.strokeStyle = 'rgba(40,16,50,.8)'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(fx - 9 * f.s, fy - w); g.quadraticCurveTo(fx - 4 * f.s, fy - 2, fx, fy); g.quadraticCurveTo(fx + 4 * f.s, fy - 2, fx + 9 * f.s, fy - w); g.stroke(); });
    layer(g, farH, 10, m); layer(g, midH, 18, m); layer(g, nearH, 30, m);
    var ox = m.x * 30, oy = m.y * 12;
    // phases
    var pull = clamp((tt - 1.2) / .8, 0, 1) * (tt < 2 ? 1 : 0), fly = tt >= 2 && tt < 3.4, u = clamp((tt - 2) / 1.4, 0, 1);
    var rx = 154 + ox, ry = 566 + oy, bx = rx - 30 * pull, by = ry + 14 * pull;
    var P1x = 324 + ox, P1y = 528 + oy;
    if (tt > .6 && tt < 2) { g.fillStyle = 'rgba(255,240,200,.65)'; for (k = 0; k < 14; k++) { var uu = ((k + (t * 1.8) % 1) / 14); var ax = (rx - 30) + (P1x - (rx - 30)) * uu, ay = (ry + 14) + (P1y - (ry + 14)) * uu - Math.sin(uu * Math.PI) * 170; g.globalAlpha = (1 - uu) * .7; g.beginPath(); g.arc(ax, ay, 2.6, 0, TAU); g.fill(); } g.globalAlpha = 1; }
    g.save(); g.translate(m.x * 30, m.y * 12); g.drawImage(sling, -60, 0); g.restore();
    g.strokeStyle = SIL; g.lineWidth = 5; g.lineCap = 'round'; if (!fly && tt < 3.4) { g.beginPath(); g.moveTo(136 + ox, 556 + oy); g.lineTo(bx - 4, by); g.lineTo(176 + ox, 552 + oy); g.stroke(); }
    if (tt < 2) bird(g, bx, by + Math.sin(t * 2) * 1.2 * (1 - pull), 22, -.15 * pull, true);
    else if (fly) {
      var px = (rx - 30) + (P1x - (rx - 30)) * u, py = (ry + 14) + (P1y - (ry + 14)) * u - Math.sin(u * Math.PI) * 170;
      trail.push({ x: px, y: py, a: 1 }); bird(g, px, py, 22, u * 9, true);
    }
    for (k = trail.length - 1; k >= 0; k--) { trail[k].a -= dt * 2.2; if (trail[k].a <= 0) { trail.splice(k, 1); continue; } g.fillStyle = 'rgba(255,230,200,' + trail[k].a * .6 + ')'; g.beginPath(); g.arc(trail[k].x, trail[k].y, 3 * trail[k].a, 0, TAU); g.fill(); }
    if (tt >= 3.4 && !hit) {
      hit = true;
      blocks.forEach(function (b) { b.fly = true; b.vx = R(60, 260); b.vy = -R(120, 360); b.vr = R(-5, 5); });
      pigs.forEach(function (p) { p.alive = false; for (var q = 0; q < 6; q++) puffs.push({ x: p.x, y: p.y, vx: R(-100, 100), vy: -R(20, 160), age: 0, life: R(.6, 1.2), r: R(8, 16) }); });
      for (k = 0; k < 10; k++) puffs.push({ x: 330, y: 560, vx: R(-120, 120), vy: -R(0, 120), age: 0, life: R(.5, 1), r: R(14, 24) });
    }
    if (tt >= 6 && !rebuilt) { rebuilt = true; blocks.forEach(function (b) { b.fly = false; b.x = b.ox; b.y = b.oy; b.rot = 0; }); pigs.forEach(function (p) { p.alive = true; p.x = p.ox; p.y = p.oy; }); }
    var al = tt >= 6 ? clamp((tt - 6) / 1.2, 0, 1) : 1;
    blocks.forEach(function (b) {
      if (b.fly) { b.vy += 800 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt; if (b.y > 640 - b.h) { b.y = 640 - b.h; b.vy *= -.25; b.vx *= .55; b.vr *= .5; } }
      g.save(); g.globalAlpha = (b.fly ? clamp(1 - (tt - 5) / 1, 0, 1) : al); g.translate(b.x + b.w / 2 + ox * (b.fly ? 0 : 1), b.y + b.h / 2 + oy * (b.fly ? 0 : 1)); g.rotate(b.rot); g.fillStyle = SIL; g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); g.strokeStyle = RIM; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-b.w / 2, -b.h / 2); g.lineTo(b.w / 2, -b.h / 2); g.stroke(); g.restore();
    });
    pigs.forEach(function (p) { if (!p.alive) return; g.save(); g.globalAlpha = al; var x = p.x + ox, y = p.y + oy; g.fillStyle = SIL; g.beginPath(); g.arc(x, y, p.r, 0, TAU); g.arc(x - p.r * .75, y - p.r * .8, p.r * .3, 0, TAU); g.arc(x + p.r * .75, y - p.r * .8, p.r * .3, 0, TAU); g.fill(); g.strokeStyle = RIM; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, p.r, -2, -.4); g.stroke(); g.fillStyle = 'rgba(200,255,140,.85)'; g.beginPath(); g.arc(x - p.r * .35, y - p.r * .15, 1.8, 0, TAU); g.arc(x + p.r * .35, y - p.r * .15, 1.8, 0, TAU); g.fill(); g.restore(); });
    for (k = puffs.length - 1; k >= 0; k--) { var s = puffs[k]; s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 260 * dt; if (s.age > s.life) { puffs.splice(k, 1); continue; } var q = s.age / s.life; g.fillStyle = 'rgba(60,30,70,' + (1 - q) * .55 + ')'; g.beginPath(); g.arc(s.x + ox, s.y + oy, s.r * (.6 + q), 0, TAU); g.fill(); }
    g.globalCompositeOperation = 'lighter'; if (tt > 3.4 && tt < 3.9) glow(g, 324 + ox, 540 + oy, 150, '255,200,120', (1 - (tt - 3.4) / .5) * .7);
    for (k = 0; k < 14; k++) { var dx = (k * 97 + t * (10 + k)) % W, dy = 300 + ((k * 61 + t * (6 + k % 5 * 3)) % 360); g.fillStyle = 'rgba(255,220,170,.35)'; g.fillRect(dx + m.x * 24, dy, 2, 2); }
    g.globalCompositeOperation = 'source-over';
  } };
}

window.YukiPosters = { W: W, H: H, mc: mc, pvz: pvz, mario: mario, coc: coc, birds: birds };
})();
