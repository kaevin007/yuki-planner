/* Extra worlds for the animated background. fx.js picks one by game id and calls:
     init(W, H, variant, ctx)   build the scene for a canvas of W x H (variant = ember | midnight | carbon)
     frame(ctx, t, dt, animate) draw one frame
   px:true means pixel art (drawn small, scaled up without smoothing). */
(function () {
'use strict';
var TAU = Math.PI * 2;
function R(a, b) { return a + Math.random() * (b - a); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function hex(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function mixc(a, b, t) { return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)]; }
function rgbs(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return { c: c, g: c.getContext('2d') }; }
function gradAt(st, u) {
  if (u <= st[0][0]) return hex(st[0][1]);
  for (var i = 1; i < st.length; i++) if (u <= st[i][0]) return mixc(hex(st[i - 1][1]), hex(st[i][1]), (u - st[i - 1][0]) / (st[i][0] - st[i - 1][0] || 1));
  return hex(st[st.length - 1][1]);
}
function sky(g, W, H, st, px) {
  if (px) { for (var y = 0; y < H; y += 2) { g.fillStyle = rgbs(gradAt(st, y / H)); g.fillRect(0, y, W, 2); } return; }
  var gr = g.createLinearGradient(0, 0, 0, H); st.forEach(function (s) { gr.addColorStop(s[0], s[1]); }); g.fillStyle = gr; g.fillRect(0, 0, W, H);
}
function circ(g, x, y, r, f, s, lw) { g.beginPath(); g.arc(x, y, r, 0, TAU); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.lineWidth = lw || 2; g.strokeStyle = s; g.stroke(); } }
function ell(g, x, y, rx, ry, rot, f, s, lw) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.lineWidth = lw || 2; g.strokeStyle = s; g.stroke(); } }
function rr(g, x, y, w, h, r, f, s, lw) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.lineWidth = lw || 2; g.strokeStyle = s; g.stroke(); } }
function poly(g, pts, f, s, lw) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.lineWidth = lw || 2; g.lineJoin = 'round'; g.strokeStyle = s; g.stroke(); } }
function cloud(g, x, y, s, c1, c2) {
  circ(g, x, y, 16 * s, c1); circ(g, x + 18 * s, y - 8 * s, 20 * s, c1); circ(g, x + 40 * s, y, 16 * s, c1); rr(g, x - 14 * s, y, 70 * s, 16 * s, 8 * s, c1);
  rr(g, x - 12 * s, y + 10 * s, 66 * s, 8 * s, 4 * s, c2);
}
function stars(g, W, H, n, col) { for (var i = 0; i < n; i++) { g.fillStyle = col; g.globalAlpha = .3 + Math.random() * .7; var z = Math.random() < .12 ? 2 : 1; g.fillRect(Math.floor(Math.random() * W), Math.floor(Math.random() * H), z, z); } g.globalAlpha = 1; }
function star5(g, x, y, r, rot, f) {
  g.beginPath(); for (var i = 0; i < 10; i++) { var a = rot + i * Math.PI / 5 - Math.PI / 2, rad = i % 2 ? r * .45 : r; g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); } g.closePath(); g.fillStyle = f; g.fill();
}

/* =====================================================================
   SUPER MARIO: an endless run (pixel art)
   ===================================================================== */
var Mario = (function () {
  var SPD = 28, W, H, gy, mx, P, skyC, farH, nearH, pat, clouds, blocks, pipes, gooms, coins, pops, dist, nb, np, ng, nc, m;
  var PAL = {
    midnight: { sky: [[0, '#2f6fe4'], [1, '#9ccaff']], cloud: '#ffffff', cloud2: '#c9defa', hill: '#16a032', hill2: '#2cc24a', hillD: '#0a5a1a', brick: '#c8501e', brickD: '#6a280c', brickL: '#f2905a', pipe: '#2bb84a', pipeD: '#0c6a22', pipeL: '#86f29a' },
    ember: { sky: [[0, '#2e1238'], [.5, '#d4461f'], [1, '#ffc060']], cloud: '#ffd6a4', cloud2: '#e8946a', hill: '#6e3016', hill2: '#8e3f1c', hillD: '#2e1208', brick: '#b8441a', brickD: '#5c220a', brickL: '#ee8a50', pipe: '#4a9a3a', pipeD: '#1e5a1c', pipeL: '#9ae080', sun: true },
    carbon: { sky: [[0, '#020208'], [1, '#1c1c48']], cloud: '#34345e', cloud2: '#222248', hill: '#14143c', hill2: '#1c1c4e', hillD: '#080820', brick: '#3a3a80', brickD: '#14143a', brickL: '#6e6eb0', pipe: '#4a5c80', pipeD: '#1e2a44', pipeL: '#8aa0c8', stars: true }
  };
  function strip(period, hmax, col, dark, bumps) {
    var s = mk(period, hmax + 2);
    for (var x = 0; x < period; x++) {
      var h = 0; bumps.forEach(function (b) { var d = (x - b[0]) / b[1]; if (Math.abs(d) < 1) h = Math.max(h, b[2] * (1 - d * d)); });
      h = Math.round(h / 2) * 2;
      if (h > 0) { s.g.fillStyle = dark; s.g.fillRect(x, hmax - h, 1, h + 2); s.g.fillStyle = col; s.g.fillRect(x, hmax - h + 2, 1, h); }
    }
    return s.c;
  }
  function spawnBlocks(x) { var n = Math.random() < .5 ? 1 : 3; for (var i = 0; i < n; i++) blocks.push({ x: x + i * 12, k: n === 1 || i === 1 ? 'q' : 'b', bump: 0, hit: false }); }
  function spawnCoins(x) { for (var i = 0; i < 5; i++) coins.push({ x: x + i * 11, y: gy - 20 - Math.sin(i / 4 * Math.PI) * 16, ph: R(0, 6) }); }
  function init(Wd, Hd, variant) {
    W = Wd; H = Hd; P = PAL[variant] || PAL.midnight; gy = Math.round(H * .8); mx = Math.round(W * .3);
    var s = mk(W, H); skyC = s.c; sky(s.g, W, gy + 4, P.sky, true);
    if (P.stars) stars(s.g, W, gy * .6, 70, '#ffffff');
    if (P.sun) { s.g.fillStyle = '#ffe9a0'; var sx = Math.round(W * .72), sy = gy - 8; for (var dy = -26; dy <= 0; dy++) { var w = Math.round(Math.sqrt(26 * 26 - dy * dy)); s.g.fillRect(sx - w, sy + dy, w * 2, 1); } }
    farH = strip(320, 62, P.hill2, P.hillD, [[60, 56, 56], [170, 40, 36], [262, 50, 50]]);
    nearH = strip(210, 36, P.hill, P.hillD, [[40, 34, 32], [120, 26, 20], [180, 28, 28]]);
    var b = mk(16, 16), g = b.g; g.fillStyle = P.brickD; g.fillRect(0, 0, 16, 16); g.fillStyle = P.brick;
    [[0, 0, 7, 7], [9, 0, 7, 7], [0, 9, 3, 7], [5, 9, 7, 7], [13, 9, 3, 7]].forEach(function (r) { g.fillRect(r[0], r[1], r[2], r[3]); g.fillStyle = P.brickL; g.fillRect(r[0], r[1], r[2], 1); g.fillStyle = P.brick; });
    pat = g.createPattern(b.c, 'repeat');
    dist = 0; clouds = []; blocks = []; pipes = []; gooms = []; coins = []; pops = []; nb = R(40, 100); np = R(60, 140); ng = R(120, 200); nc = R(80, 160);
    m = { fr: 0, air: false, y: 0, vy: 0 };
    for (var i = 0; i < 6; i++) clouds.push({ x: R(0, W), y: R(10, gy * .5), s: R(.7, 1.3), v: R(3, 7) });
    for (var x = mx + 60; x < W; x += R(150, 230)) spawnBlocks(x);
    for (x = 80; x < W; x += R(200, 340)) pipes.push({ x: x, h: Math.round(R(22, 34)) });
    for (x = 140; x < W; x += R(160, 260)) gooms.push({ x: x, ph: R(0, 4) });
    for (x = 120; x < W; x += R(200, 320)) spawnCoins(x);
  }
  function px(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); }
  var QM = ['.###.', '#...#', '...#.', '..#..', '..#..', '.....', '..#..'];
  function block(g, b) {
    var y = gy - 48 - (b.bump > 0 ? Math.sin(b.bump / .25 * Math.PI) * 5 : 0), x = Math.round(b.x), used = b.hit && b.k === 'q';
    if (b.k === 'b') { px(g, x, y, 12, 12, P.brickD); px(g, x + 1, y + 1, 10, 10, P.brick); px(g, x + 1, y + 1, 10, 1, P.brickL); px(g, x, y + 5, 12, 1, P.brickD); px(g, x + 5, y, 1, 5, P.brickD); px(g, x + 3, y + 6, 1, 6, P.brickD); px(g, x + 9, y + 6, 1, 6, P.brickD); return; }
    px(g, x, y, 12, 12, used ? '#5a4020' : '#a86800'); px(g, x + 1, y + 1, 10, 10, used ? '#8a6a3a' : '#f5b800'); px(g, x + 1, y + 1, 10, 1, used ? '#a88a56' : '#ffe070');
    [[1, 1], [10, 1], [1, 10], [10, 10]].forEach(function (p) { px(g, x + p[0], y + p[1], 1, 1, '#7a4400'); });
    if (!used) for (var r = 0; r < 7; r++) for (var c = 0; c < 5; c++) if (QM[r][c] === '#') px(g, x + 3 + c, y + 2 + r, 1, 1, '#7a3a00');
  }
  function pipe(g, p) {
    var x = Math.round(p.x), y = gy - p.h;
    px(g, x + 2, y + 8, 20, p.h - 8, P.pipe); px(g, x + 4, y + 8, 3, p.h - 8, P.pipeL); px(g, x + 18, y + 8, 4, p.h - 8, P.pipeD);
    px(g, x, y, 24, 9, P.pipe); px(g, x + 2, y, 3, 9, P.pipeL); px(g, x + 19, y, 5, 9, P.pipeD); px(g, x, y, 24, 1, P.pipeL); px(g, x, y + 8, 24, 1, P.pipeD);
  }
  function goomba(g, o, t) {
    var x = Math.round(o.x), y = gy + 2, st = Math.floor(t * 6 + o.ph) % 2;
    px(g, x - 5, y - 11, 10, 2, '#8b4a1c'); px(g, x - 7, y - 9, 14, 6, '#8b4a1c'); px(g, x - 4, y - 6, 8, 5, '#e8b078');
    px(g, x - 5, y - 8, 4, 3, '#fff'); px(g, x + 1, y - 8, 4, 3, '#fff'); px(g, x - 3, y - 7, 2, 2, '#111'); px(g, x + 1, y - 7, 2, 2, '#111');
    px(g, x - 5, y - 9, 4, 1, '#2a1608'); px(g, x + 1, y - 9, 4, 1, '#2a1608');
    px(g, x - 7 + (st ? 1 : 0), y - 3, 6, 3, '#2a1608'); px(g, x + 1 - (st ? 1 : 0), y - 3, 6, 3, '#2a1608');
  }
  function mario(g) {
    var x = mx, y = gy + 2 + Math.round(m.y), step = m.air ? 2 : Math.floor(m.fr) % 2;
    function r(dx, dy, w, h, c) { g.fillStyle = c; g.fillRect(x + dx, y + dy, w, h); }
    if (m.air) { r(1, -3, 5, 3, '#5a2f0a'); r(-6, -4, 5, 3, '#5a2f0a'); }
    else if (step) { r(-4, -3, 4, 3, '#5a2f0a'); r(1, -3, 4, 3, '#5a2f0a'); } else { r(-2, -3, 5, 3, '#5a2f0a'); }
    r(-4, -8, 8, 5, '#2c4cc4'); r(-5, -11, 10, 4, '#e52521'); r(-4, -11, 2, 5, '#2c4cc4'); r(2, -11, 2, 5, '#2c4cc4'); r(-3, -9, 1, 1, '#ffd23a'); r(2, -9, 1, 1, '#ffd23a');
    r(5, m.air ? -13 : -9, 3, 3, '#ffb88a'); r(-8, m.air ? -13 : -8, 3, 3, '#ffb88a');
    r(-4, -16, 8, 5, '#ffb88a'); r(-3, -13, 7, 2, '#5a2f0a'); r(2, -15, 1, 2, '#111');
    r(-5, -19, 9, 3, '#e52521'); r(-4, -20, 6, 1, '#e52521'); r(1, -17, 6, 2, '#e52521'); r(-5, -16, 2, 3, '#5a2f0a');
  }
  function coinDraw(g, x, y, t, ph) { var w = Math.max(1, Math.round(Math.abs(Math.cos(t * 6 + ph)) * 5)); px(g, x - w / 2, y - 4, w, 8, '#b88a00'); px(g, x - w / 2 + 1, y - 3, Math.max(1, w - 2), 6, '#ffd23a'); }
  function jump(v) { m.air = true; m.vy = -(v || 130); }
  function frame(g, t, dt, an) {
    var i, o;
    if (an) {
      dist += SPD * dt; m.fr += dt * 10;
      nb -= SPD * dt; if (nb <= 0) { spawnBlocks(W + 10); nb = R(140, 260); }
      np -= SPD * dt; if (np <= 0) { pipes.push({ x: W + 10, h: Math.round(R(22, 34)) }); np = R(220, 400); }
      ng -= SPD * dt; if (ng <= 0) { gooms.push({ x: W + 10, ph: R(0, 4) }); ng = R(170, 300); }
      nc -= SPD * dt; if (nc <= 0) { spawnCoins(W + 10); nc = R(200, 340); }
      blocks.forEach(function (b) { b.x -= SPD * dt; if (b.bump > 0) b.bump -= dt; });
      pipes.forEach(function (p) { p.x -= SPD * dt; }); coins.forEach(function (c) { c.x -= SPD * dt; });
      gooms.forEach(function (o) { o.x -= (SPD + 9) * dt; });
      blocks = blocks.filter(function (b) { return b.x > -20; }); pipes = pipes.filter(function (p) { return p.x > -30; }); coins = coins.filter(function (c) { return c.x > -10; }); gooms = gooms.filter(function (o) { return o.x > -20; });
      clouds.forEach(function (c) { c.x -= c.v * dt; if (c.x < -80) { c.x = W + 20; c.y = R(10, gy * .5); } });
      if (!m.air) {
        blocks.forEach(function (b) { var d = b.x + 6 - mx; if (b.k === 'q' && !b.hit && d > 8 && d < 12) jump(130); });
        gooms.forEach(function (o) { var d = o.x - mx; if (d > 10 && d < 17) jump(130); });
      } else {
        m.vy += 380 * dt; m.y += m.vy * dt;
        if (m.y > 0) { m.y = 0; m.air = false; m.vy = 0; }
        if (m.y < -18) blocks.forEach(function (b) { if (!b.hit && Math.abs(b.x + 6 - mx) < 7) { b.hit = true; b.bump = .25; if (b.k === 'q') pops.push({ x: b.x + 6, y: gy - 52, vy: -110, age: 0 }); } });
      }
      pops.forEach(function (p) { p.age += dt; p.vy += 320 * dt; p.y += p.vy * dt; }); pops = pops.filter(function (p) { return p.age < .75; });
      coins = coins.filter(function (c) { return !(Math.abs(c.x - mx) < 6 && c.y > gy + 2 + m.y - 18 && c.y < gy + 4 + m.y); });
    }
    g.drawImage(skyC, 0, 0);
    clouds.forEach(function (c) {
      var x = Math.round(c.x), y = Math.round(c.y), s = c.s;
      px(g, x + 3 * s, y + 8 * s, 28 * s, 6 * s, P.cloud); px(g, x + 8 * s, y + 4 * s, 10 * s, 6 * s, P.cloud); px(g, x + 15 * s, y + 2 * s, 11 * s, 8 * s, P.cloud); px(g, x + 3 * s, y + 13 * s, 28 * s, 2 * s, P.cloud2);
    });
    var off = -((dist * .12) % 320); for (i = 0; i < 3; i++) g.drawImage(farH, Math.round(off + i * 320), gy - 62);
    off = -((dist * .3) % 210); for (i = 0; i < 4; i++) g.drawImage(nearH, Math.round(off + i * 210), gy - 36);
    pipes.forEach(function (p) { pipe(g, p); });
    coins.forEach(function (c) { coinDraw(g, Math.round(c.x), Math.round(c.y), t, c.ph); });
    blocks.forEach(function (b) { block(g, b); });
    g.save(); g.translate(-(dist % 16), 0); g.fillStyle = pat; g.fillRect(0, gy, W + 16, H - gy); g.restore();
    g.fillStyle = P.brickL; g.fillRect(0, gy, W, 1);
    gooms.forEach(function (o) { goomba(g, o, t); });
    mario(g);
    pops.forEach(function (p) { coinDraw(g, Math.round(p.x), Math.round(p.y), t * 2, 0); });
  }
  return { px: true, H: 200, init: init, frame: frame };
})();

/* =====================================================================
   PLANTS VS. ZOMBIES: a lawn defending itself
   ===================================================================== */
var PvZ = (function () {
  var W, H, P, hz, lh, s, bk, plants, zs, peas, suns, puffs, zT, sT, fog;
  var PAL = {
    ember: { sky: [[0, '#3b1c4a'], [.5, '#e8683a'], [1, '#ffc36b']], g1: '#5e8c33', g2: '#527f2b', hedge: '#33602a', fence: '#b07a4c', sun: true },
    midnight: { sky: [[0, '#040920'], [1, '#17406e']], g1: '#2a6a4e', g2: '#235c44', hedge: '#143f30', fence: '#58708a', moon: '#e8f0ff', stars: true },
    carbon: { sky: [[0, '#090c09'], [1, '#2a382d']], g1: '#2a3d2e', g2: '#233427', hedge: '#16241a', fence: '#46504a', moon: '#c8d0c8', fog: true, tomb: true }
  };
  var LAY = [['sun', 'pea', 'pea'], ['pea', 'pea', 'nut'], ['sun', 'pea'], ['pea', 'nut', 'pea'], ['sun', 'pea', 'pea']];
  function laneY(i) { return hz + 4 + lh * (i + .72); }
  function init(Wd, Hd, variant) {
    W = Wd; H = Hd; P = PAL[variant] || PAL.ember; hz = Math.round(H * .4); lh = (H - hz - 4) / 5; s = lh / 50;
    bk = mk(W, H); var g = bk.g; sky(g, W, hz + 12, P.sky, false);
    if (P.sun) { var gr = g.createRadialGradient(W * .72, hz, 0, W * .72, hz, 150); gr.addColorStop(0, 'rgba(255,240,170,.95)'); gr.addColorStop(.3, 'rgba(255,200,110,.45)'); gr.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, hz + 12); }
    if (P.moon) { circ(g, W * .8, H * .13, 44, 'rgba(232,240,255,.08)'); circ(g, W * .8, H * .13, 24, P.moon); circ(g, W * .8 + 8, H * .13 - 4, 22, P.sky[0][1]); }
    if (P.stars) stars(g, W, hz * .9, 90, '#e8f0ff');
    for (var x = -10, k = 0; x < W + 20; x += 22, k++) circ(g, x, hz - 4, 26 + (k % 3) * 4, P.hedge);
    for (x = 0; x < W; x += 16) { rr(g, x + 1, hz - 34, 12, 42, 3, P.fence); poly(g, [x + 1, hz - 34, x + 7, hz - 44, x + 13, hz - 34], P.fence); }
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, hz - 22, W, 5); g.fillRect(0, hz - 4, W, 4);
    var cw = lh * 1.15;
    for (var i = 0; i < 5; i++) for (var j = 0; j * cw < W + cw; j++) { g.fillStyle = (i + j) % 2 ? P.g1 : P.g2; g.fillRect(j * cw, hz + 4 + i * lh, cw + 1, lh + 1); }
    if (P.tomb) for (i = 0; i < 4; i++) { var tx = W * (.5 + i * .12) + R(-10, 10), ty = laneY(i % 5) - 4; rr(g, tx, ty - 34 * s, 26 * s, 36 * s, 10 * s, '#4a554c', '#2a322c', 2); g.fillStyle = '#2a322c'; g.fillRect(tx + 11 * s, ty - 26 * s, 4 * s, 16 * s); g.fillRect(tx + 6 * s, ty - 20 * s, 14 * s, 4 * s); }
    plants = []; var cwp = cw;
    LAY.forEach(function (row, lane) { row.forEach(function (ty, c) { plants.push({ t: ty, lane: lane, x: W * .05 + c * cwp * .92 + cwp * .4, y: laneY(lane), ph: R(0, 6), cd: R(0, 1.5), shoot: 0 }); }); });
    zs = []; peas = []; suns = []; puffs = []; zT = .6; sT = 1.2; fog = [];
    for (i = 0; i < 5; i++) fog.push({ x: R(0, W), y: hz + R(0, H - hz) * .9, w: R(240, 420), v: R(4, 9) });
    for (i = 0; i < 3; i++) zs.push({ lane: i * 2 % 5, x: W * (.6 + i * .15), sp: R(8, 12) * s, hp: 6, cone: i === 1, ph: R(0, 6), flash: 0, die: 0 });
  }
  function pea(g, p, t) {
    var x = p.x, y = p.y, sw = Math.sin(t * 2 + p.ph) * 2 * s, rc = p.shoot > 0 ? -3 * s : 0;
    g.lineCap = 'round'; g.strokeStyle = '#3f9a22'; g.lineWidth = 6 * s; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - 4 * s, y - 14 * s, x + sw * .5, y - 24 * s); g.stroke();
    ell(g, x - 9 * s, y - 4 * s, 10 * s, 5 * s, -.5, '#4fb02c', '#2e7d1a', 1.5); ell(g, x + 9 * s, y - 4 * s, 10 * s, 5 * s, .5, '#4fb02c', '#2e7d1a', 1.5);
    var hx = x + sw, hy = y - 28 * s; rr(g, hx + 6 * s + rc, hy - 5 * s, 18 * s, 12 * s, 6 * s, '#6fcf3a', '#2e7d1a', 2); ell(g, hx + 24 * s + rc, hy + s, 2.6 * s, 5 * s, 0, '#1e5a10');
    circ(g, hx, hy, 14 * s, '#6fcf3a', '#2e7d1a', 2); poly(g, [hx - 4 * s, hy - 12 * s, hx - 9 * s, hy - 22 * s, hx + 1 * s, hy - 13 * s], '#4fb02c', '#2e7d1a', 1.5);
    circ(g, hx + 3 * s, hy - 4 * s, 5 * s, '#fff', '#222', 1); circ(g, hx + 4.5 * s, hy - 4 * s, 2.2 * s, '#111');
  }
  function sun(g, p, t) {
    var x = p.x, y = p.y, sw = Math.sin(t * 1.4 + p.ph) * 3 * s;
    g.lineCap = 'round'; g.strokeStyle = '#3f9a22'; g.lineWidth = 6 * s; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 3 * s, y - 18 * s, x + sw, y - 30 * s); g.stroke();
    ell(g, x - 9 * s, y - 6 * s, 10 * s, 5 * s, -.5, '#4fb02c', '#2e7d1a', 1.5); ell(g, x + 9 * s, y - 6 * s, 10 * s, 5 * s, .5, '#4fb02c', '#2e7d1a', 1.5);
    var hx = x + sw, hy = y - 36 * s, rot = t * .3 + p.ph;
    for (var k = 0; k < 11; k++) { var a = rot + k * TAU / 11; ell(g, hx + Math.cos(a) * 17 * s, hy + Math.sin(a) * 17 * s, 9 * s, 5.5 * s, a, '#ffd21f', '#e59a00', 1.5); }
    circ(g, hx, hy, 12 * s, '#8a5a1e', '#4a2a0c', 2); circ(g, hx - 4.5 * s, hy - 2 * s, 2.6 * s, '#fff'); circ(g, hx + 4.5 * s, hy - 2 * s, 2.6 * s, '#fff'); circ(g, hx - 4 * s, hy - 2 * s, 1.2 * s, '#111'); circ(g, hx + 5 * s, hy - 2 * s, 1.2 * s, '#111');
    g.strokeStyle = '#2a1608'; g.lineWidth = 1.6 * s; g.beginPath(); g.arc(hx, hy + 1 * s, 5 * s, .2, Math.PI - .2); g.stroke();
  }
  function nut(g, p, t) {
    var x = p.x, y = p.y - 2 * s, wob = Math.sin(t * 1.2 + p.ph) * .05;
    g.save(); g.translate(x, y); g.rotate(wob); ell(g, 0, -18 * s, 15 * s, 19 * s, 0, '#c9913f', '#7a4e14', 2);
    ell(g, -3 * s, -24 * s, 7 * s, 9 * s, 0, 'rgba(255,230,160,.35)'); circ(g, -5 * s, -20 * s, 3.6 * s, '#fff'); circ(g, 5 * s, -20 * s, 3.6 * s, '#fff'); circ(g, -4.5 * s, -20 * s, 1.5 * s, '#111'); circ(g, 5.5 * s, -20 * s, 1.5 * s, '#111');
    g.strokeStyle = '#5a3a0c'; g.lineWidth = 1.6 * s; g.beginPath(); g.moveTo(-4 * s, -12 * s); g.lineTo(4 * s, -12 * s); g.stroke(); g.restore();
  }
  function zombie(g, z, t) {
    var x = z.x, y = laneY(z.lane), sw = Math.sin(z.ph) * 3 * s, a = z.die > 0 ? 1 - z.die / .9 : 1;
    g.save(); g.globalAlpha = a; if (z.die > 0) { g.translate(x, y); g.rotate(z.die * .9); g.translate(-x, -y); }
    rr(g, x - 6 * s + sw, y - 18 * s, 6 * s, 18 * s, 2 * s, '#4a4a5a'); rr(g, x + 1 * s - sw, y - 18 * s, 6 * s, 18 * s, 2 * s, '#3a3a4a');
    rr(g, x - 6 * s + sw, y - 3 * s, 9 * s, 4 * s, 2 * s, '#2a2a2a'); rr(g, x + 1 * s - sw, y - 3 * s, 9 * s, 4 * s, 2 * s, '#222');
    rr(g, x - 9 * s, y - 40 * s, 18 * s, 24 * s, 4 * s, '#6b5a3e', '#3a2f1e', 1.5); poly(g, [x - 2 * s, y - 38 * s, x + 2 * s, y - 38 * s, x + 3 * s, y - 24 * s, x, y - 20 * s, x - 3 * s, y - 24 * s], '#b03030');
    g.lineCap = 'round'; g.strokeStyle = '#8fa87c'; g.lineWidth = 5 * s; g.beginPath(); g.moveTo(x - 4 * s, y - 34 * s); g.lineTo(x - 22 * s, y - 32 * s + sw * .4); g.stroke(); g.beginPath(); g.moveTo(x - 2 * s, y - 30 * s); g.lineTo(x - 19 * s, y - 27 * s - sw * .4); g.stroke();
    var hy = y - 50 * s; circ(g, x - 1 * s, hy, 12 * s, z.flash > 0 ? '#e8f4d8' : '#9fb88a', '#4a5c3c', 1.5);
    circ(g, x - 5 * s, hy - 2 * s, 3.6 * s, '#fff', '#222', 1); circ(g, x + 3 * s, hy - 1 * s, 4.4 * s, '#fff', '#222', 1); circ(g, x - 5.5 * s, hy - 2 * s, 1.4 * s, '#111'); circ(g, x + 2.5 * s, hy - 1 * s, 1.6 * s, '#111');
    g.strokeStyle = '#2a1608'; g.lineWidth = 1.6 * s; g.beginPath(); g.moveTo(x - 6 * s, hy + 6 * s); g.lineTo(x + 3 * s, hy + 7 * s); g.stroke();
    if (z.cone) { poly(g, [x - 10 * s, hy - 8 * s, x + 8 * s, hy - 8 * s, x - 1 * s, hy - 34 * s], '#e0752a', '#8a3a0c', 1.5); g.fillStyle = '#f5a050'; g.fillRect(x - 7 * s, hy - 16 * s, 12 * s, 3 * s); g.fillRect(x - 4 * s, hy - 24 * s, 7 * s, 3 * s); }
    else { g.strokeStyle = '#3a2a1a'; g.lineWidth = 1.6 * s; g.beginPath(); g.moveTo(x - 3 * s, hy - 11 * s); g.lineTo(x - 6 * s, hy - 17 * s); g.moveTo(x, hy - 12 * s); g.lineTo(x + 1 * s, hy - 19 * s); g.stroke(); }
    g.restore();
  }
  function frame(g, t, dt, an) {
    var i;
    if (an) {
      zT -= dt; if (zT <= 0 && zs.filter(function (z) { return z.hp > 0; }).length < 5) { var cone = Math.random() < .35; zs.push({ lane: Math.floor(R(0, 5)), x: W + 30, sp: R(8, 12) * s, hp: cone ? 10 : 6, cone: cone, ph: R(0, 6), flash: 0, die: 0 }); zT = R(2.5, 4.5); }
      sT -= dt; if (sT <= 0) { suns.push({ x: R(W * .12, W * .9), y: -20, ty: R(hz + 40, H - 50), life: 0 }); sT = R(3, 5); }
      zs.forEach(function (z) {
        z.ph += dt * 4; z.flash -= dt;
        if (z.hp > 0) { z.x -= z.sp * dt; if (z.x < W * .2) z.hp = 0; if (z.hp <= 0) { for (var k = 0; k < 7; k++) puffs.push({ x: z.x, y: laneY(z.lane) - 24 * s, vx: R(-30, 30), vy: R(-50, -10), age: 0, life: R(.5, .9) }); } }
        else z.die += dt;
      });
      zs = zs.filter(function (z) { return z.die < .9; });
      plants.forEach(function (p) {
        p.shoot -= dt; if (p.t !== 'pea') return; p.cd -= dt;
        if (p.cd <= 0 && zs.some(function (z) { return z.lane === p.lane && z.hp > 0 && z.x > p.x + 10 && z.x < W; })) { p.cd = 1.6; p.shoot = .15; peas.push({ x: p.x + 28 * s, y: p.y - 28 * s, lane: p.lane }); }
      });
      peas.forEach(function (q) { q.x += 190 * s * dt; zs.forEach(function (z) { if (!q.dead && z.lane === q.lane && z.hp > 0 && Math.abs(z.x - q.x) < 12 * s) { q.dead = true; z.hp--; z.flash = .12; z.x += 1.5 * s; } }); });
      peas = peas.filter(function (q) { return !q.dead && q.x < W + 10; });
      suns.forEach(function (u) { if (u.y < u.ty) u.y += 45 * dt; else u.life += dt; }); suns = suns.filter(function (u) { return u.life < 3; });
      puffs.forEach(function (p) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; }); puffs = puffs.filter(function (p) { return p.age < p.life; });
      fog.forEach(function (f) { f.x += f.v * dt; if (f.x > W + 40) f.x = -f.w; });
    }
    g.drawImage(bk.c, 0, 0);
    for (var lane = 0; lane < 5; lane++) {
      plants.forEach(function (p) { if (p.lane === lane) (p.t === 'pea' ? pea : p.t === 'sun' ? sun : nut)(g, p, t); });
      zs.forEach(function (z) { if (z.lane === lane) zombie(g, z, t); });
    }
    peas.forEach(function (q) { circ(g, q.x - 8 * s, q.y, 4 * s, 'rgba(120,220,80,.35)'); circ(g, q.x, q.y, 6 * s, '#7fe04a', '#2e7d1a', 1.5); circ(g, q.x - 2 * s, q.y - 2 * s, 2 * s, 'rgba(255,255,255,.6)'); });
    suns.forEach(function (u) {
      var a = u.life > 2 ? 3 - u.life : 1, bob = Math.sin(t * 3 + u.x) * 2; g.save(); g.globalAlpha = clamp(a, 0, 1);
      var gr = g.createRadialGradient(u.x, u.y + bob, 0, u.x, u.y + bob, 36 * s); gr.addColorStop(0, 'rgba(255,230,90,.7)'); gr.addColorStop(1, 'rgba(255,200,40,0)'); g.fillStyle = gr; g.fillRect(u.x - 40 * s, u.y + bob - 40 * s, 80 * s, 80 * s);
      g.translate(u.x, u.y + bob); g.rotate(t * .8); g.fillStyle = '#ffd21f'; for (var k = 0; k < 8; k++) { g.rotate(TAU / 8); poly(g, [-3 * s, -13 * s, 3 * s, -13 * s, 0, -22 * s], '#ffd21f'); }
      circ(g, 0, 0, 12 * s, '#ffe14a', '#e59a00', 2); g.restore();
    });
    puffs.forEach(function (p) { var u = p.age / p.life; circ(g, p.x, p.y, 4 * s + u * 8 * s, 'rgba(180,190,170,' + (1 - u) * .5 + ')'); });
    if (P.fog) fog.forEach(function (f) { var gr = g.createLinearGradient(f.x, 0, f.x + f.w, 0); gr.addColorStop(0, 'rgba(200,215,205,0)'); gr.addColorStop(.5, 'rgba(200,215,205,.13)'); gr.addColorStop(1, 'rgba(200,215,205,0)'); g.fillStyle = gr; g.fillRect(f.x, f.y - 22, f.w, 44); });
  }
  return { px: false, H: 420, init: init, frame: frame };
})();

/* =====================================================================
   CLASH OF CLANS: a village under attack
   ===================================================================== */
var CoC = (function () {
  var W, H, P, gy, s, bk, barb, balls, arrows, puffs, coins, cT, aT, bT, recoil, wx, canX, towX, wave;
  var PAL = {
    ember: { sky: [[0, '#3a1a2a'], [.5, '#e87b3a'], [1, '#ffcf7a']], mount: '#6a3a40', ground: '#8f8c2e', ground2: '#82802a', tree: '#5f7f24', path: '#c8a060', stone: '#a8988a', stoneD: '#5a4a3a', roof: '#b8402a', wood: '#8a5a2a', gold: true },
    midnight: { sky: [[0, '#06122c'], [1, '#7ab8f0']], mount: '#2a4a7a', ground: '#d8ecf8', ground2: '#c4e0f2', tree: '#a8c8e8', path: '#9ab8d0', stone: '#8aa0b8', stoneD: '#42566e', roof: '#3a6ab0', wood: '#6a5a4a', gold: true },
    carbon: { sky: [[0, '#070210'], [1, '#34184f']], mount: '#1e1030', ground: '#34224a', ground2: '#2c1c40', tree: '#4a2a6a', path: '#4a3050', stone: '#6a5a7a', stoneD: '#2a1e38', roof: '#7a2aa0', wood: '#3a2a3a', gold: false }
  };
  function newBarb() { barb = { x: -20, hp: 3, ph: 0, flash: 0, dead: 0, sw: 0 }; }
  function init(Wd, Hd, variant) {
    W = Wd; H = Hd; P = PAL[variant] || PAL.ember; s = H / 420; gy = Math.round(H * .66);
    bk = mk(W, H); var g = bk.g; sky(g, W, gy + 6, P.sky, false);
    g.fillStyle = P.mount; g.beginPath(); g.moveTo(0, gy); for (var x = 0; x <= W; x += 8) g.lineTo(x, gy - 60 * s - Math.sin(x * .012) * 38 * s - Math.sin(x * .031 + 1) * 20 * s); g.lineTo(W, gy); g.fill();
    g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.moveTo(0, gy); for (x = 0; x <= W; x += 8) g.lineTo(x, gy - 30 * s - Math.sin(x * .02 + 2) * 18 * s); g.lineTo(W, gy); g.fill();
    g.fillStyle = P.ground; g.fillRect(0, gy, W, H - gy);
    var T = 38 * s; for (var r = 0; r * T < H - gy; r++) for (var c = 0; c * T < W + T; c++) if ((r + c) % 2) { g.fillStyle = P.ground2; g.fillRect(c * T, gy + r * T, T, T); }
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, gy, W, 5 * s);
    g.fillStyle = P.path; g.beginPath(); g.moveTo(0, gy + 40 * s); g.quadraticCurveTo(W * .3, gy + 20 * s, W * .6, gy + 44 * s); g.lineTo(W * .6, gy + 70 * s); g.quadraticCurveTo(W * .3, gy + 56 * s, 0, gy + 78 * s); g.fill();
    wx = W * .5; canX = W * .74; towX = W * .88;
    for (var ti = 0; ti < 8; ti++) { var tx = W * (.05 + ti * .13) + (ti * 37 % 18), ty = gy + 12 * s + (ti % 2) * 12 * s; if (tx > wx - 30 && tx < towX + 50) continue; g.fillStyle = '#5a3a1a'; g.fillRect(tx - 3 * s, ty, 6 * s, 18 * s); circ(g, tx, ty - 6 * s, 20 * s, P.tree, 'rgba(0,0,0,.25)', 2); circ(g, tx - 6 * s, ty - 12 * s, 8 * s, 'rgba(255,255,255,.14)'); }
    barb = null; newBarb(); balls = []; arrows = []; puffs = []; coins = []; cT = 1; aT = .8; bT = 0; recoil = 0; wave = 0;
  }
  function wall(g) {
    var bw = 26 * s, bh = 17 * s, rows = 3, cols = 6, x0 = wx, y0 = gy + 56 * s - rows * bh;
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) { var x = x0 + c * bw + (r % 2 ? -bw / 2 : 0); if (x < x0 - 1) continue; rr(g, x, y0 + r * bh, bw - 1, bh - 1, 4 * s, P.stone, P.stoneD, 1.5); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + 3 * s, y0 + r * bh + 2 * s, bw - 8 * s, 2 * s); }
    for (c = 0; c < cols; c += 2) rr(g, x0 + c * bw, y0 - 8 * s, bw - 1, 9 * s, 3 * s, P.stone, P.stoneD, 1.5);
  }
  function tower(g, t) {
    var x = towX, y = gy + 56 * s;
    rr(g, x - 20 * s, y - 70 * s, 40 * s, 70 * s, 4 * s, P.stone, P.stoneD, 2); for (var i = 0; i < 4; i++) { g.fillStyle = P.stoneD; g.fillRect(x - 20 * s, y - 60 * s + i * 16 * s, 40 * s, 1.5 * s); }
    rr(g, x - 26 * s, y - 84 * s, 52 * s, 16 * s, 3 * s, P.wood, '#3a2410', 2); poly(g, [x - 30 * s, y - 84 * s, x + 30 * s, y - 84 * s, x, y - 118 * s], P.roof, '#3a1408', 2);
    circ(g, x + Math.sin(t) * 1.5, y - 94 * s, 7 * s, '#f0c090', '#7a4a20', 1.5); rr(g, x - 7 * s, y - 102 * s, 14 * s, 6 * s, 3 * s, '#c43a2a');
  }
  function cannon(g, t) {
    var x = canX, y = gy + 56 * s, tx = barb && barb.dead === 0 ? barb.x : wx - 60 * s, ang = Math.atan2((gy + 40 * s) - (y - 26 * s), tx - x);
    circ(g, x - 12 * s, y - 8 * s, 11 * s, P.wood, '#2a1608', 2); circ(g, x + 12 * s, y - 8 * s, 11 * s, P.wood, '#2a1608', 2);
    rr(g, x - 24 * s, y - 24 * s, 48 * s, 14 * s, 5 * s, '#c8a040', '#6a4a10', 2);
    g.save(); g.translate(x, y - 28 * s); g.rotate(ang); g.translate(-recoil * 8 * s, 0);
    rr(g, -6 * s, -8 * s, 40 * s, 16 * s, 5 * s, '#22252e', '#000', 2); rr(g, 30 * s, -10 * s, 8 * s, 20 * s, 3 * s, '#3a3f4c', '#000', 2); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, -5 * s, 28 * s, 3 * s);
    if (recoil > .6) { circ(g, 44 * s, 0, 12 * s * recoil, 'rgba(255,220,120,' + recoil + ')'); }
    g.restore();
  }
  function barbarian(g, b, t) {
    var x = b.x, y = gy + 52 * s + 14 * s, sw = Math.sin(b.ph) * 5 * s, a = b.dead > 0 ? 1 - b.dead / .6 : 1;
    g.save(); g.globalAlpha = a; g.lineCap = 'round';
    g.strokeStyle = '#6a3a1a'; g.lineWidth = 5 * s; g.beginPath(); g.moveTo(x - 3 * s, y - 16 * s); g.lineTo(x - 3 * s + sw, y); g.moveTo(x + 3 * s, y - 16 * s); g.lineTo(x + 3 * s - sw, y); g.stroke();
    rr(g, x - 9 * s, y - 34 * s, 18 * s, 20 * s, 6 * s, '#c8452c', '#6a1a10', 1.5); rr(g, x - 9 * s, y - 20 * s, 18 * s, 4 * s, 1, '#6a3a1a');
    g.strokeStyle = '#f0c090'; g.lineWidth = 5 * s; g.beginPath(); g.moveTo(x + 6 * s, y - 28 * s); g.lineTo(x + 18 * s, y - 24 * s - Math.sin(b.ph) * 6 * s); g.stroke();
    g.save(); g.translate(x + 18 * s, y - 24 * s - Math.sin(b.ph) * 6 * s); g.rotate(-.6 + Math.sin(b.ph) * .3); rr(g, 0, -2 * s, 22 * s, 4 * s, 1, '#cfd6e0', '#555', 1); g.fillStyle = '#8a5a2a'; g.fillRect(-3 * s, -3 * s, 5 * s, 6 * s); g.restore();
    circ(g, x, y - 44 * s, 11 * s, b.flash > 0 ? '#fff' : '#f0c090', '#7a4a20', 1.5);
    poly(g, [x - 10 * s, y - 50 * s, x - 6 * s, y - 62 * s, x - 1 * s, y - 52 * s, x + 4 * s, y - 64 * s, x + 9 * s, y - 50 * s], '#ffd23a', '#a07a00', 1.5);
    ell(g, x + 3 * s, y - 40 * s, 7 * s, 3 * s, 0, '#ffd23a', '#a07a00', 1); circ(g, x + 3 * s, y - 46 * s, 1.6 * s, '#111'); circ(g, x + 8 * s, y - 46 * s, 1.6 * s, '#111');
    g.strokeStyle = '#2a1608'; g.lineWidth = 1.6 * s; g.beginPath(); g.moveTo(x + 1 * s, y - 50 * s); g.lineTo(x + 6 * s, y - 48 * s); g.moveTo(x + 9 * s, y - 51 * s); g.lineTo(x + 5 * s, y - 48 * s); g.stroke();
    g.restore();
  }
  function frame(g, t, dt, an) {
    var i;
    if (an) {
      barb.ph += dt * 9; barb.flash -= dt;
      if (barb.dead > 0) { barb.dead += dt; if (barb.dead > .6) newBarb(); }
      else { barb.x += 42 * s * dt; if (barb.x > wx - 30 * s) { barb.hp = 0; } if (barb.hp <= 0) { barb.dead = .001; for (i = 0; i < 6; i++) puffs.push({ x: barb.x, y: gy + 74 * s, vx: R(-60, 60), vy: R(-110, -30), age: 0, life: R(.5, .9), star: true, r: R(5, 9) * s }); } }
      cT -= dt; if (cT <= 0 && barb.dead === 0) { cT = 1.4; var fl = .85, tx = barb.x + 42 * s * fl; balls.push({ x0: canX - 30 * s, y0: gy + 28 * s, x1: tx, y1: gy + 62 * s, u: 0, d: fl }); recoil = 1; }
      aT -= dt; if (aT <= 0 && barb.dead === 0) { aT = 1.1; arrows.push({ x0: towX - 4 * s, y0: gy - 38 * s, x1: barb.x + 42 * s * .7, y1: gy + 62 * s, u: 0, d: .7 }); }
      recoil = Math.max(0, recoil - dt * 4);
      balls.forEach(function (b) { b.u += dt / b.d; if (b.u >= 1 && !b.done) { b.done = true; puffs.push({ x: b.x1, y: b.y1, vx: 0, vy: 0, age: 0, life: .4, ring: true, r: 22 * s }); if (barb.dead === 0 && Math.abs(barb.x - b.x1) < 26 * s) { barb.hp--; barb.flash = .15; } } });
      arrows.forEach(function (b) { b.u += dt / b.d; if (b.u >= 1 && !b.done) { b.done = true; if (barb.dead === 0 && Math.abs(barb.x - b.x1) < 22 * s) { barb.hp -= .5; barb.flash = .1; } } });
      balls = balls.filter(function (b) { return b.u < 1.05; }); arrows = arrows.filter(function (b) { return b.u < 1.05; });
      puffs.forEach(function (p) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 200 * dt; }); puffs = puffs.filter(function (p) { return p.age < p.life; });
      bT -= dt; if (bT <= 0) { bT = R(.9, 1.6); coins.push({ x: W * .94 + R(-10, 10), y: gy + 40 * s, age: 0 }); }
      coins.forEach(function (c) { c.age += dt; c.y -= 38 * dt; }); coins = coins.filter(function (c) { return c.age < 1.8; });
    }
    g.drawImage(bk.c, 0, 0);
    for (i = 0; i < 4; i++) cloud(g, ((t * (5 + i * 2) + i * 260) % (W + 200)) - 100, 50 * s + i * 38 * s, .8 + i * .1, P.gold ? 'rgba(255,255,255,.55)' : 'rgba(200,170,255,.25)', 'rgba(0,0,0,.05)');
    wall(g); tower(g, t); cannon(g, t); if (barb) barbarian(g, barb, t);
    balls.forEach(function (b) { var u = Math.min(1, b.u), x = b.x0 + (b.x1 - b.x0) * u, y = b.y0 + (b.y1 - b.y0) * u - Math.sin(u * Math.PI) * 70 * s; circ(g, x - 8 * s, y + 2 * s, 5 * s, 'rgba(60,60,70,.3)'); circ(g, x, y, 7 * s, '#1c1e26', '#000', 1.5); circ(g, x - 2 * s, y - 2 * s, 2 * s, 'rgba(255,255,255,.5)'); });
    arrows.forEach(function (b) { var u = Math.min(1, b.u), x = b.x0 + (b.x1 - b.x0) * u, y = b.y0 + (b.y1 - b.y0) * u - Math.sin(u * Math.PI) * 40 * s, a = Math.atan2((b.y1 - b.y0) - Math.cos(u * Math.PI) * 40 * s * Math.PI, b.x1 - b.x0); g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#d8d0b8'; g.fillRect(-12 * s, -1, 14 * s, 2); poly(g, [2 * s, -3 * s, 8 * s, 0, 2 * s, 3 * s], '#9aa0a8'); g.restore(); });
    puffs.forEach(function (p) { var u = p.age / p.life; if (p.ring) { g.strokeStyle = 'rgba(255,200,100,' + (1 - u) + ')'; g.lineWidth = 3 * s; g.beginPath(); g.arc(p.x, p.y, p.r * (.3 + u), 0, TAU); g.stroke(); } else if (p.star) star5(g, p.x, p.y, p.r, p.age * 6, 'rgba(255,220,80,' + (1 - u) + ')'); });
    coins.forEach(function (c) {
      var a = 1 - c.age / 1.8; g.globalAlpha = clamp(a * 1.5, 0, 1);
      if (P.gold) { var w = Math.abs(Math.cos(t * 6 + c.x)) * 7 * s + 1; ell(g, c.x, c.y, w, 8 * s, 0, '#ffd23a', '#a07a00', 1.5); }
      else { poly(g, [c.x, c.y - 9 * s, c.x + 6 * s, c.y + 1 * s, c.x, c.y + 8 * s, c.x - 6 * s, c.y + 1 * s], '#ff4fd8', '#8a1a7a', 1.5); }
      g.globalAlpha = 1;
    });
  }
  return { px: false, H: 420, init: init, frame: frame };
})();

/* =====================================================================
   ANGRY BIRDS: sling, flight, crash, rebuild
   ===================================================================== */
var Birds = (function () {
  var W, H, P, gy, s, bk, sx, sy, x0, blocks, pigs, puffs, ts, T = 0, type, ti = 0, hitDone, queue;
  var TYPES = ['red', 'yellow', 'blue', 'black'];
  var PAL = {
    ember: { sky: [[0, '#4a2a5a'], [.5, '#f07a4a'], [1, '#ffd890']], hill: '#6a8a2a', hill2: '#7a9a30', ground: '#56741f', cl: 'rgba(255,230,200,.7)' },
    midnight: { sky: [[0, '#4fb4ff'], [1, '#e6f9ff']], hill: '#62b82c', hill2: '#7ccc3c', ground: '#58a824', cl: 'rgba(255,255,255,.95)' },
    carbon: { sky: [[0, '#05050c'], [1, '#262a4c']], hill: '#1c3a2a', hill2: '#245038', ground: '#183226', cl: 'rgba(170,180,220,.18)', night: true }
  };
  var WAIT = 1.7, FLY = 1.3, WRECK = 2.8, REB = 1.1, CYC = WAIT + FLY + WRECK + REB;
  function mkBlocks() {
    var d = [[0, 50, 12, 50, 'wood'], [64, 50, 12, 50, 'wood'], [-8, 62, 92, 12, 'wood'], [4, 106, 12, 44, 'ice'], [60, 106, 12, 44, 'ice'], [-4, 118, 84, 12, 'stone']];
    blocks = d.map(function (b) { var o = { ox: x0 + b[0] * s, oy: gy - b[1] * s, w: b[2] * s, h: b[3] * s, t: b[4] }; return reset(o); });
    pigs = [[38, 14, 14], [40, 78, 14]].map(function (p) { return { ox: x0 + p[0] * s, oy: gy - p[1] * s, r: p[2] * s, alive: true, alpha: 1, x: 0, y: 0 }; });
    pigs.forEach(function (p) { p.x = p.ox; p.y = p.oy; });
  }
  function reset(o) { o.x = o.ox; o.y = o.oy; o.vx = o.vy = o.rot = o.vr = 0; o.fly = false; o.alpha = 1; return o; }
  function init(Wd, Hd, variant) {
    W = Wd; H = Hd; P = PAL[variant] || PAL.midnight; s = H / 420; gy = Math.round(H * .8);
    bk = mk(W, H); var g = bk.g; sky(g, W, H, P.sky, false);
    if (P.night) { stars(g, W, gy * .7, 90, '#dfe6ff'); circ(g, W * .8, H * .13, 40, 'rgba(232,240,255,.08)'); circ(g, W * .8, H * .13, 22, '#e8f0ff'); circ(g, W * .8 + 8, H * .13 - 4, 20, '#0a0a1c'); }
    g.fillStyle = P.hill2; g.beginPath(); g.moveTo(0, gy); for (var x = 0; x <= W; x += 8) g.lineTo(x, gy - 50 * s - Math.sin(x * .008 + 1) * 40 * s - Math.sin(x * .02) * 12 * s); g.lineTo(W, gy); g.fill();
    g.fillStyle = P.hill; g.beginPath(); g.moveTo(0, gy); for (x = 0; x <= W; x += 8) g.lineTo(x, gy - 18 * s - Math.sin(x * .013 + 3) * 22 * s); g.lineTo(W, gy); g.fill();
    g.fillStyle = P.ground; g.fillRect(0, gy, W, H - gy); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, gy, W, 3 * s); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, gy + 3 * s, W, 6 * s);
    for (x = 0; x < W; x += 30 * s) { g.fillStyle = 'rgba(0,0,0,.08)'; g.beginPath(); g.ellipse(x + 10 * s, gy + 22 * s + (x % 3) * 14 * s, 14 * s, 3 * s, 0, 0, TAU); g.fill(); }
    sx = W * .17; sy = gy; x0 = W * .68; puffs = []; T = 0; ti = 0; hitDone = false; mkBlocks();
  }
  function bird(g, x, y, r, ty, rot, blink) {
    g.save(); g.translate(x, y); g.rotate(rot || 0);
    var body = { red: '#e23b2e', yellow: '#ffd21f', blue: '#3ba0f0', black: '#2b2b2f' }[ty], dark = { red: '#7a140c', yellow: '#b88a00', blue: '#1a5a9a', black: '#000' }[ty];
    if (ty === 'yellow') { poly(g, [-r * .9, r * .75, 0, -r * 1.1, r * .95, r * .75], body, dark, 3); }
    else { circ(g, 0, 0, r, body, dark, 3); ell(g, 0, r * .4, r * .6, r * .5, 0, ty === 'black' ? '#4a4a50' : '#f6e2b8'); }
    if (ty === 'red') { for (var k = -1; k <= 1; k++) ell(g, k * r * .22 - r * .1, -r * .95, r * .09, r * .28, k * .4, '#7a140c'); }
    if (ty === 'blue') { poly(g, [-r * .2, -r * .95, 0, -r * 1.3, r * .2, -r * .95], '#1a5a9a'); }
    if (ty === 'black') { g.strokeStyle = '#8a7a5a'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * .2, -r * 1.3, r * .4, -r * 1.25); g.stroke(); circ(g, r * .42, -r * 1.27, r * .14 + Math.random() * 2, Math.random() < .5 ? '#ffb030' : '#ff7a1a'); }
    var ey = ty === 'yellow' ? -r * .15 : -r * .2;
    if (blink) { g.strokeStyle = '#111'; g.lineWidth = 2; g.beginPath(); g.moveTo(r * .05, ey); g.lineTo(r * .35, ey); g.moveTo(r * .45, ey); g.lineTo(r * .75, ey); g.stroke(); }
    else { circ(g, r * .2, ey, r * .26, '#fff', '#111', 1.5); circ(g, r * .6, ey, r * .26, '#fff', '#111', 1.5); circ(g, r * .27, ey, r * .1, '#111'); circ(g, r * .67, ey, r * .1, '#111'); }
    poly(g, [r * .0, ey - r * .42, r * .42, ey - r * .22, r * .4, ey - r * .1, r * -.02, ey - r * .26], '#111');
    poly(g, [r * .85, ey - r * .12, r * .4, ey - r * .26, r * .4, ey - r * .22, r * .8, ey - r * .02], '#111');
    poly(g, [r * .45, ey + r * .12, r * 1.15, ey + r * .3, r * .45, ey + r * .55], '#ffb81c', '#8a5a00', 1.5);
    g.restore();
  }
  function pig(g, p, t) {
    if (p.alpha <= 0) return; g.save(); g.globalAlpha = p.alpha; var r = p.r, x = p.x, y = p.y + Math.sin(t * 3 + p.ox) * 1;
    circ(g, x, y, r, '#7bd64a', '#2f7a14', 2.5); circ(g, x - r * .8, y - r * .75, r * .28, '#7bd64a', '#2f7a14', 2); circ(g, x + r * .8, y - r * .75, r * .28, '#7bd64a', '#2f7a14', 2);
    circ(g, x - r * .35, y - r * .2, r * .24, '#fff', '#111', 1.5); circ(g, x + r * .35, y - r * .2, r * .24, '#fff', '#111', 1.5); circ(g, x - r * .3, y - r * .18, r * .09, '#111'); circ(g, x + r * .3, y - r * .18, r * .09, '#111');
    ell(g, x, y + r * .28, r * .42, r * .3, 0, '#a2e870', '#2f7a14', 2); circ(g, x - r * .15, y + r * .28, r * .07, '#2f7a14'); circ(g, x + r * .15, y + r * .28, r * .07, '#2f7a14'); g.restore();
  }
  function blockDraw(g, b) {
    if (b.alpha <= 0) return; g.save(); g.globalAlpha = b.alpha; g.translate(b.x + b.w / 2, b.y + b.h / 2); g.rotate(b.rot);
    var f = { wood: '#c68642', ice: 'rgba(160,230,255,.85)', stone: '#9a9aa2' }[b.t], d = { wood: '#6a3e14', ice: '#4a9ac0', stone: '#4a4a52' }[b.t];
    rr(g, -b.w / 2, -b.h / 2, b.w, b.h, 2 * s, f, d, 2); g.strokeStyle = d; g.globalAlpha *= .5; g.lineWidth = 1;
    if (b.t === 'wood') { g.beginPath(); if (b.w > b.h) { g.moveTo(-b.w / 2 + 4, 0); g.lineTo(b.w / 2 - 4, 0); } else { g.moveTo(0, -b.h / 2 + 4); g.lineTo(0, b.h / 2 - 4); } g.stroke(); }
    else if (b.t === 'ice') { g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(-b.w / 2 + 3, -b.h / 2 + 4); g.lineTo(-b.w / 2 + 3 + Math.min(b.w, 8), -b.h / 2 + 4 + Math.min(b.h, 8)); g.stroke(); }
    g.restore();
  }
  function frame(g, t, dt, an) {
    var i, cyc = T % CYC, ph = cyc < WAIT ? 0 : cyc < WAIT + FLY ? 1 : cyc < WAIT + FLY + WRECK ? 2 : 3;
    if (an) {
      var prev = T; T += dt; var c2 = T % CYC; if (c2 < prev % CYC) { ti = (ti + 1) % 4; hitDone = false; }
      type = TYPES[ti];
      if (ph === 1 && !hitDone && (cyc - WAIT) / FLY > .97) {
        hitDone = true;
        blocks.forEach(function (b) { b.fly = true; b.vx = R(60, 260) * s * (b.oy < gy - 100 * s ? 1.2 : .8); b.vy = -R(80, 280) * s; b.vr = R(-5, 5); });
        pigs.forEach(function (p) { p.alive = false; for (var k = 0; k < 6; k++) puffs.push({ x: p.x, y: p.y, vx: R(-90, 90), vy: R(-140, -20), age: 0, life: R(.6, 1), r: R(6, 12) * s, star: k > 2 }); });
        for (var k2 = 0; k2 < 8; k2++) puffs.push({ x: x0 + 20 * s, y: gy - 90 * s, vx: R(-120, 120), vy: R(-120, 20), age: 0, life: R(.4, .8), r: R(10, 18) * s });
      }
      if (ph === 3) { var u = (cyc - WAIT - FLY - WRECK) / REB; if (u < .1 || blocks[0].fly) { blocks.forEach(function (b) { reset(b); b.alpha = 0; }); pigs.forEach(function (p) { p.x = p.ox; p.y = p.oy; p.alive = true; p.alpha = 0; }); } blocks.forEach(function (b) { b.alpha = clamp(u * 1.4, 0, 1); }); pigs.forEach(function (p) { p.alpha = clamp(u * 1.4, 0, 1); }); }
      blocks.forEach(function (b) { if (b.fly) { b.vy += 700 * s * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt; var fl = gy - b.h * .5 - (b.rot ? 0 : 0); if (b.y > gy - b.h) { b.y = gy - b.h; b.vy *= -.25; b.vx *= .6; b.vr *= .5; } } });
      puffs.forEach(function (p) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; }); puffs = puffs.filter(function (p) { return p.age < p.life; });
    }
    type = type || TYPES[ti];
    g.drawImage(bk.c, 0, 0);
    for (i = 0; i < 4; i++) cloud(g, ((t * (4 + i * 2) + i * 300) % (W + 220)) - 110, 48 * s + i * 40 * s, .9 + i * .12, P.cl, 'rgba(0,0,0,.05)');
    // sling (back band, post, front band)
    var pull = ph === 0 ? clamp((cyc - (WAIT - .8)) / .8, 0, 1) : 0, bx = sx - 26 * s * pull, by = sy - 62 * s + 14 * s * pull;
    rr(g, sx - 5 * s, sy - 58 * s, 10 * s, 58 * s, 3 * s, '#6a3e14', '#3a2008', 2);
    g.strokeStyle = '#6a3e14'; g.lineWidth = 8 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(sx, sy - 40 * s); g.lineTo(sx - 12 * s, sy - 70 * s); g.stroke(); g.beginPath(); g.moveTo(sx, sy - 40 * s); g.lineTo(sx + 12 * s, sy - 74 * s); g.stroke();
    g.strokeStyle = '#2a1608'; g.lineWidth = 4 * s; if (ph === 0) { g.beginPath(); g.moveTo(sx + 12 * s, sy - 72 * s); g.lineTo(bx, by); g.stroke(); }
    // queue
    for (i = 0; i < 2; i++) { var qt = TYPES[(ti + 1 + i) % 4], hop = Math.max(0, Math.sin(t * 3 + i * 2)) * 6 * s; bird(g, sx - 70 * s - i * 34 * s, gy - 10 * s - hop, 11 * s, qt, 0, Math.sin(t * .9 + i) > .96); }
    // flying / waiting bird
    if (ph === 0) bird(g, bx, by, 15 * s, type, -.2 * pull, false);
    else if (ph === 1) {
      var u2 = clamp((cyc - WAIT) / FLY, 0, 1), px = (sx - 26 * s) + ((x0 + 6 * s) - (sx - 26 * s)) * u2, py = (sy - 48 * s) + ((gy - 90 * s) - (sy - 48 * s)) * u2 - Math.sin(u2 * Math.PI) * 150 * s;
      for (i = 1; i < 6; i++) { var uu = u2 - i * .035; if (uu > 0) { var tx = (sx - 26 * s) + ((x0 + 6 * s) - (sx - 26 * s)) * uu, ty2 = (sy - 48 * s) + ((gy - 90 * s) - (sy - 48 * s)) * uu - Math.sin(uu * Math.PI) * 150 * s; circ(g, tx, ty2, 2.4 * s, 'rgba(255,255,255,' + (.7 - i * .1) + ')'); } }
      bird(g, px, py, 15 * s, type, u2 * 9, false);
    }
    if (ph === 0) { g.strokeStyle = '#2a1608'; g.lineWidth = 4 * s; g.beginPath(); g.moveTo(sx - 12 * s, sy - 68 * s); g.lineTo(bx, by + 2); g.stroke(); }
    blocks.forEach(function (b) { blockDraw(g, b); });
    pigs.forEach(function (p) { if (p.alive || p.alpha > 0 && ph === 3) pig(g, p, t); });
    puffs.forEach(function (p) { var u = p.age / p.life; if (p.star) star5(g, p.x, p.y, p.r * .9, p.age * 8, 'rgba(255,224,80,' + (1 - u) + ')'); else circ(g, p.x, p.y, p.r * (.6 + u), 'rgba(235,235,235,' + (1 - u) * .8 + ')'); });
  }
  return { px: false, H: 420, init: init, frame: frame };
})();

window.YukiScenes = { mario: Mario, pvz: PvZ, coc: CoC, birds: Birds };
})();
