/* The "Worlds" page: five tall panels side by side, each a live cinematic poster (see posters.js).
   Hover pushes the camera in and lights the scene, the mouse moves the layers, click expands the
   panel to fill the screen and fades into that world. window.YukiGames = { open, close, set } */
(function () {
'use strict';
function $(id) { return document.getElementById(id); }
var RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
var GAMES = [
  { id: 'mc', name: 'Minecraft', k: 'Sandbox', d: 'A night camp, embers and pines', ac: '#ff9a3c', rgb: '255,154,60' },
  { id: 'pvz', name: 'Plants vs. Zombies', k: 'Tower defense', d: 'Dusk on the lawn, the horde in the mist', ac: '#ffb020', rgb: '255,176,32' },
  { id: 'mario', name: 'Super Mario', k: 'Platformer', d: 'A night run to the castle', ac: '#5c94fc', rgb: '92,148,252' },
  { id: 'coc', name: 'Clash of Clans', k: 'Strategy', d: 'The fortress at sunset', ac: '#ffc13a', rgb: '255,193,58' },
  { id: 'birds', name: 'Angry Birds', k: 'Physics puzzle', d: 'Dusk at the slingshot', ac: '#ff6b35', rgb: '255,107,53' }
];
var page = $('games'), gw = $('gw'), isOpen = false, picking = false, raf = 0, last = 0, acc = 0, made = false, P = {};

GAMES.forEach(function (g, i) {
  var b = document.createElement('button');
  b.className = 'gp'; b.type = 'button'; b.dataset.g = g.id; b.setAttribute('aria-label', g.name + ': ' + g.k + '. ' + g.d);
  b.style.setProperty('--ac', g.ac); b.style.setProperty('--ac-rgb', g.rgb);
  b.innerHTML = '<canvas class="art" width="480" height="720" aria-hidden="true"></canvas><span class="grain"></span><span class="vig"></span>' +
    '<span class="idx">0' + (i + 1) + '</span><span class="cur"><i></i>Current</span>' +
    '<span class="gl"><span class="k">' + g.k + '</span><b>' + g.name + '</b><span class="ln"></span><span class="d">' + g.d + '</span><span class="go">Enter world <em>\u2192</em></span></span>';
  var m = { x: 0, y: 0, h: 0, tx: 0, ty: 0, th: 0 };
  P[g.id] = { m: m, cv: b.querySelector('canvas'), fr: null };
  b.addEventListener('mousemove', function (e) { var r = b.getBoundingClientRect(); m.tx = (e.clientX - r.left) / r.width * 2 - 1; m.ty = (e.clientY - r.top) / r.height * 2 - 1; });
  b.addEventListener('mouseenter', function () { m.th = 1; });
  b.addEventListener('mouseleave', function () { m.th = 0; m.tx = m.ty = 0; });
  b.addEventListener('focus', function () { m.th = 1; });
  b.addEventListener('blur', function () { m.th = 0; });
  b.addEventListener('click', function () { pick(g.id); });
  gw.appendChild(b);
});
if (location.hash === '#worlds') history.replaceState(null, '', location.pathname + location.search);

function make() {                                   // build the posters the first time the page opens
  if (made || !window.YukiPosters) return; made = true;
  GAMES.forEach(function (g) { var p = P[g.id]; p.g = p.cv.getContext('2d'); p.fr = YukiPosters[g.id](); });
}
function step(ts) {
  raf = requestAnimationFrame(step); if (document.hidden) return;
  var dt = Math.min(.05, (ts - last) / 1000 || .016); last = ts; acc += dt;
  if (acc < 1 / 30) return;
  GAMES.forEach(function (g) {
    var p = P[g.id], m = p.m; if (!p.fr) return;
    m.x += (m.tx - m.x) * .1; m.y += (m.ty - m.y) * .1; m.h += (m.th - m.h) * .07;
    p.fr.frame(p.g, ts / 1000, acc, m);
  });
  acc = 0;
}
function run() { if (raf) return; if (RM) { GAMES.forEach(function (g) { var p = P[g.id]; if (p.fr) p.fr.frame(p.g, 2, 0, p.m); }); return; } last = performance.now(); raf = requestAnimationFrame(step); }
function halt() { if (raf) cancelAnimationFrame(raf); raf = 0; }

function panels() { return Array.prototype.slice.call(gw.querySelectorAll('.gp')); }
function set(id) { try { localStorage.setItem('yuki.game', id); } catch (e) {} YukiFX.setGame(id); }
function show() {
  make(); page.hidden = false; gw.classList.remove('picking');
  panels().forEach(function (p) { p.classList.remove('picked'); p.classList.toggle('is-cur', p.dataset.g === YukiFX.game); });
  void page.offsetWidth; page.classList.add('on'); run();
  var cur = gw.querySelector('.is-cur'); if (cur) cur.focus({ preventScroll: true });
}
function hide() { page.classList.remove('on'); setTimeout(function () { if (!page.classList.contains('on')) { page.hidden = true; halt(); } }, 560); }
function open() { if (isOpen) return; isOpen = true; history.pushState({ w: 1 }, '', '#worlds'); show(); }
function close() { if (!isOpen) return; isOpen = false; hide(); if (location.hash === '#worlds') history.back(); }
function pick(id) {
  if (picking) return; picking = true;
  var p = gw.querySelector('[data-g="' + id + '"]'); P[id].m.th = 1; gw.classList.add('picking'); p.classList.add('picked');
  setTimeout(function () { set(id); close(); picking = false; }, 850);     // expand first, swap the world behind the fade
}
addEventListener('popstate', function () { if (isOpen && location.hash !== '#worlds') { isOpen = false; hide(); } });
$('gamesClose').addEventListener('click', close);
addEventListener('keydown', function (e) {
  if (!isOpen) return;
  if (e.key === 'Escape') { e.preventDefault(); close(); }
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { var ps = panels(), i = ps.indexOf(document.activeElement); i = i < 0 ? 0 : (i + (e.key === 'ArrowRight' ? 1 : ps.length - 1)) % ps.length; ps[i].focus(); e.preventDefault(); }
  else if (/^[1-5]$/.test(e.key)) pick(GAMES[+e.key - 1].id);
}, true);
window.YukiGames = { open: open, close: close, set: set, get isOpen() { return isOpen; } };
})();
