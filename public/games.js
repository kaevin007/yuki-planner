/* The "Worlds" page: five tall panels side by side, one per game.
   Hover grows and lights a panel, click expands it to fill the screen and fades into that world.
   window.YukiGames = { open, close, set } */
(function () {
'use strict';
function $(id) { return document.getElementById(id); }
function lcg(seed) { return function () { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
function stars(n, seed, ymax, col, sz) { var r = lcg(seed), o = ''; for (var i = 0; i < n; i++) o += '<rect x="' + Math.round(r() * 300) + '" y="' + Math.round(r() * ymax) + '" width="' + sz + '" height="' + sz + '" fill="' + col + '" opacity="' + (.35 + r() * .65).toFixed(2) + '"/>'; return o; }
function cloud(x, y, s, f) { return '<g class="fl" style="animation-delay:' + (x % 7) * -.7 + 's" fill="' + f + '"><circle cx="' + x + '" cy="' + y + '" r="' + 18 * s + '"/><circle cx="' + (x + 22 * s) + '" cy="' + (y - 10 * s) + '" r="' + 24 * s + '"/><circle cx="' + (x + 48 * s) + '" cy="' + y + '" r="' + 18 * s + '"/><rect x="' + (x - 16 * s) + '" y="' + y + '" width="' + 84 * s + '" height="' + 18 * s + '" rx="' + 9 * s + '"/></g>'; }
function grad(id, stops) { return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>'; }).join('') + '</linearGradient>'; }
function pineSvg(x, y, s, c, sn) { var o = '<rect x="' + (x - s) + '" y="' + (y - 2 * s) + '" width="' + 2 * s + '" height="' + 2 * s + '" fill="#2a1c12"/>'; for (var i = 0; i < 4; i++) { var w = (9 - 2 * i) * s; o += '<rect x="' + (x - w / 2) + '" y="' + (y - 2 * s - (i + 1) * 3 * s) + '" width="' + w + '" height="' + 3 * s + '" fill="' + c + '"/><rect x="' + (x - w / 2) + '" y="' + (y - 2 * s - (i + 1) * 3 * s) + '" width="' + w + '" height="' + s + '" fill="' + sn + '" opacity=".85"/>'; } return o; }
function sparks(n, seed, x0, x1, y0, col, r) { var rd = lcg(seed), o = ''; for (var i = 0; i < n; i++) o += '<circle class="sp" cx="' + Math.round(x0 + rd() * (x1 - x0)) + '" cy="' + Math.round(y0 - rd() * 40) + '" r="' + r + '" fill="' + col + '" style="animation-delay:' + (rd() * 3.4).toFixed(2) + 's;animation-duration:' + (2.6 + rd() * 2).toFixed(1) + 's"/>'; return o; }

/* ---------- artwork (viewBox 300 x 640), each panel is a little poster ---------- */
function artMc() {
  var o = '<defs>' + grad('g-mc', [[0, '#090a22'], [.55, '#2b1840'], [1, '#ff9a3c']]) + '</defs><rect width="300" height="640" fill="url(#g-mc)"/>' + stars(70, 5, 330, '#ffe9c8', 2);
  o += '<g class="fl"><rect x="206" y="62" width="40" height="40" fill="#ffe9c9"/><rect x="232" y="84" width="10" height="8" fill="#e6bf93"/><rect x="214" y="72" width="8" height="8" fill="#e6bf93"/></g>';
  o += '<path d="M0 480H40V452H76V420H128V442H170V396H230V430H300V540H0Z" fill="#3a2231"/><path d="M0 520H60V498H110V516H200V490H260V512H300V560H0Z" fill="#26141e"/>';
  o += pineSvg(36, 540, 4, '#18241a', '#d1b497') + pineSvg(262, 546, 5, '#101b13', '#d1b497') + pineSvg(214, 536, 3, '#18241a', '#d1b497');
  o += '<rect y="536" width="300" height="104" fill="#4a2f1c"/><rect y="536" width="300" height="16" fill="#e8d5bd"/><rect y="552" width="300" height="8" fill="#b79d84"/>';
  for (var i = 0; i < 25; i++) o += '<rect x="' + i * 12 + '" y="560" width="1" height="80" fill="#000" opacity=".16"/>';
  o += '<g class="hero"><polygon points="150,296 226,340 150,384 74,340" fill="#62b53b"/><polygon points="74,340 150,384 150,468 74,424" fill="#7d5230"/><polygon points="150,384 226,340 226,424 150,468" fill="#5f3d22"/>' +
    '<polygon points="74,340 150,384 150,402 74,358" fill="#4f8f2c"/><polygon points="150,384 226,340 226,358 150,402" fill="#3d7222"/>' +
    '<polygon points="150,296 226,340 150,384 74,340" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="3"/><polyline points="74,340 74,424 150,468 226,424 226,340" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="3"/><line x1="150" y1="384" x2="150" y2="468" stroke="#000" stroke-opacity=".3" stroke-width="3"/>' +
    '<rect x="92" y="400" width="12" height="12" fill="#5a3a1c"/><rect x="118" y="428" width="12" height="12" fill="#6a4426"/><rect x="170" y="420" width="12" height="12" fill="#4a2e16"/><rect x="196" y="392" width="12" height="12" fill="#4a2e16"/><rect x="176" y="444" width="12" height="12" fill="#563519"/></g>';
  return o + sparks(14, 11, 40, 260, 520, '#ffb04a', 3);
}
function artPvz() {
  var o = '<defs>' + grad('g-pvz', [[0, '#6fc6ff'], [1, '#e0f6ff']]) + '</defs><rect width="300" height="640" fill="url(#g-pvz)"/>' + cloud(40, 110, .9, '#fff') + cloud(180, 190, .7, '#fff');
  for (var x = -10; x < 320; x += 24) o += '<circle cx="' + x + '" cy="420" r="30" fill="#3f8a2a"/>';
  for (x = 0; x < 300; x += 18) o += '<rect x="' + (x + 1) + '" y="388" width="14" height="52" rx="3" fill="#c28a58"/><polygon points="' + (x + 1) + ',388 ' + (x + 8) + ',376 ' + (x + 15) + ',388" fill="#c28a58"/>';
  for (var k = 0; k < 6; k++) o += '<rect y="' + (440 + k * 34) + '" width="300" height="34" fill="' + (k % 2 ? '#62b836' : '#74c844') + '"/>';
  o += '<g class="fl"><g transform="translate(232 120)"><g class="rot"><circle r="46" fill="#ffe14a" opacity=".25"/>';
  for (var r = 0; r < 8; r++) o += '<polygon points="-5,-30 5,-30 0,-48" fill="#ffd21f" transform="rotate(' + r * 45 + ')"/>';
  o += '<circle r="26" fill="#ffe14a" stroke="#e59a00" stroke-width="4"/></g></g></g>';
  o += '<g transform="translate(58 560) scale(.85)"><path d="M0 0 Q-6 -34 4 -62" stroke="#3f9a22" stroke-width="12" fill="none" stroke-linecap="round"/><ellipse cx="-20" cy="-8" rx="22" ry="10" fill="#4fb02c" stroke="#2e7d1a" stroke-width="3" transform="rotate(-25 -20 -8)"/><ellipse cx="22" cy="-8" rx="22" ry="10" fill="#4fb02c" stroke="#2e7d1a" stroke-width="3" transform="rotate(25 22 -8)"/><rect x="20" y="-90" width="44" height="30" rx="15" fill="#6fcf3a" stroke="#2e7d1a" stroke-width="4"/><ellipse cx="62" cy="-75" rx="6" ry="12" fill="#1e5a10"/><circle cx="2" cy="-76" r="34" fill="#6fcf3a" stroke="#2e7d1a" stroke-width="4"/><circle cx="12" cy="-84" r="11" fill="#fff" stroke="#222" stroke-width="2"/><circle cx="16" cy="-84" r="5" fill="#111"/></g>';
  o += '<g class="hero"><path d="M150 360 C150 440 140 500 150 590" stroke="#3f9a22" stroke-width="16" fill="none" stroke-linecap="round"/><ellipse cx="116" cy="500" rx="34" ry="14" fill="#4fb02c" stroke="#2e7d1a" stroke-width="4" transform="rotate(-30 116 500)"/><ellipse cx="186" cy="470" rx="34" ry="14" fill="#4fb02c" stroke="#2e7d1a" stroke-width="4" transform="rotate(30 186 470)"/><g class="rot" style="animation-duration:30s">';
  for (var p = 0; p < 14; p++) o += '<ellipse cx="150" cy="262" rx="16" ry="32" fill="#ffd21f" stroke="#e59a00" stroke-width="3" transform="rotate(' + p * 360 / 14 + ' 150 312)"/>';
  o += '</g><circle cx="150" cy="312" r="46" fill="#8a5a1e" stroke="#4a2a0c" stroke-width="5"/><circle cx="132" cy="302" r="9" fill="#fff"/><circle cx="168" cy="302" r="9" fill="#fff"/><circle cx="134" cy="304" r="4" fill="#111"/><circle cx="170" cy="304" r="4" fill="#111"/><path d="M128 326 Q150 348 172 326" stroke="#2a1608" stroke-width="5" fill="none" stroke-linecap="round"/></g>';
  o += '<g transform="translate(246 600) scale(.8)"><rect x="-14" y="-70" width="28" height="70" rx="6" fill="#4a4a5a"/><rect x="-22" y="-128" width="44" height="64" rx="10" fill="#6b5a3e" stroke="#3a2f1e" stroke-width="3"/><polygon points="-4,-122 4,-122 6,-92 0,-84 -6,-92" fill="#b03030"/><circle cx="-2" cy="-152" r="28" fill="#9fb88a" stroke="#4a5c3c" stroke-width="3"/><circle cx="-12" cy="-156" r="8" fill="#fff"/><circle cx="8" cy="-154" r="10" fill="#fff"/><circle cx="-13" cy="-156" r="3" fill="#111"/><circle cx="6" cy="-154" r="4" fill="#111"/><polygon points="-26,-170 22,-170 -2,-228" fill="#e0752a" stroke="#8a3a0c" stroke-width="3"/><rect x="-54" y="-112" width="34" height="12" rx="6" fill="#8fa87c" transform="rotate(8 -54 -112)"/></g>';
  return o;
}
function artMario() {
  var o = '<defs><pattern id="p-mb" width="44" height="44" patternUnits="userSpaceOnUse"><rect width="44" height="44" fill="#c84c0c"/><path d="M0 0H44M0 22H44M22 0V22M0 22V44M44 22V44" stroke="#2a0c00" stroke-width="3" opacity=".7"/></pattern></defs><rect width="300" height="640" fill="#5c94fc"/>';
  o += cloud(30, 120, .95, '#fff') + cloud(170, 220, .75, '#fff');
  o += '<ellipse cx="60" cy="580" rx="150" ry="140" fill="#00a800" stroke="#005800" stroke-width="6"/><ellipse cx="250" cy="590" rx="110" ry="90" fill="#12c812" stroke="#005800" stroke-width="6"/><circle cx="52" cy="470" r="6" fill="#003800"/><circle cx="80" cy="470" r="6" fill="#003800"/>';
  o += '<rect x="214" y="482" width="64" height="100" fill="#00a800" stroke="#003800" stroke-width="5"/><rect x="224" y="482" width="12" height="100" fill="#5af05a"/><rect x="204" y="462" width="84" height="32" fill="#00a800" stroke="#003800" stroke-width="5"/><rect x="214" y="462" width="12" height="32" fill="#5af05a"/>';
  o += '<rect y="560" width="300" height="80" fill="url(#p-mb)"/><rect y="556" width="300" height="8" fill="#f08a4a" opacity=".6"/>';
  o += '<g class="fl"><g class="spin"><ellipse cx="56" cy="320" rx="20" ry="28" fill="#ffd23a" stroke="#a07a00" stroke-width="5"/><rect x="52" y="308" width="8" height="24" fill="#a07a00"/></g></g><g class="fl" style="animation-delay:-2s"><g class="spin" style="animation-delay:-.8s"><ellipse cx="248" cy="360" rx="16" ry="23" fill="#ffd23a" stroke="#a07a00" stroke-width="5"/><rect x="245" y="350" width="7" height="20" fill="#a07a00"/></g></g>';
  o += '<g class="hero"><g><path d="M92 236 A58 52 0 0 1 208 236 Z" fill="#e52521" stroke="#6a0a08" stroke-width="5"/><circle cx="128" cy="204" r="15" fill="#fff"/><circle cx="178" cy="196" r="12" fill="#fff"/><circle cx="152" cy="222" r="10" fill="#fff"/><rect x="112" y="236" width="76" height="46" rx="8" fill="#fde6c3" stroke="#6a4a2a" stroke-width="5"/><rect x="132" y="248" width="9" height="20" rx="3" fill="#111"/><rect x="160" y="248" width="9" height="20" rx="3" fill="#111"/></g>';
  o += '<rect x="102" y="300" width="96" height="96" rx="8" fill="#fbb800" stroke="#6a3000" stroke-width="6"/><rect x="110" y="308" width="80" height="6" fill="#ffe070"/>';
  [[112, 310], [188, 310], [112, 386], [188, 386]].forEach(function (c) { o += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="4" fill="#7a4400"/>'; });
  o += '<text x="150" y="376" text-anchor="middle" font-family="\'Titan One\',sans-serif" font-size="78" fill="#7a3a00" stroke="#ffe070" stroke-width="2">?</text></g>';
  return o + sparks(8, 4, 90, 210, 300, '#ffd23a', 4);
}
function artCoc() {
  var o = '<defs>' + grad('g-coc', [[0, '#4fb0f2'], [1, '#d4f0ff']]) + '</defs><rect width="300" height="640" fill="url(#g-coc)"/>' + cloud(20, 100, .9, '#fff') + cloud(190, 180, .7, '#fff');
  o += '<path d="M0 470 L60 380 L110 440 L170 340 L240 450 L300 400 V540 H0Z" fill="#7aa0c8"/><path d="M0 520 Q80 470 150 510 T300 500 V640 H0Z" fill="#7cc440"/>';
  for (var i = 0; i < 6; i++) for (var j = 0; j < 8; j++) if ((i + j) % 2) o += '<rect x="' + j * 40 + '" y="' + (540 + i * 34) + '" width="40" height="34" fill="#6ab034"/>';
  o += '<ellipse cx="60" cy="560" rx="40" ry="34" fill="#4f9a2c"/><rect x="54" y="580" width="12" height="30" fill="#5a3a1a"/>';
  o += '<g class="hero"><path d="M150 262 L236 286 V384 C236 456 202 508 150 540 C98 508 64 456 64 384 V286 Z" fill="#2f66d0" stroke="#ffcf3a" stroke-width="12" stroke-linejoin="round"/><path d="M150 284 L216 303 V384 C216 444 190 488 150 514 C110 488 84 444 84 384 V303 Z" fill="#1f4aa0"/>';
  o += '<g transform="rotate(40 150 400)"><rect x="143" y="296" width="14" height="170" rx="5" fill="#dde4ee" stroke="#555" stroke-width="3"/><rect x="124" y="448" width="52" height="12" rx="5" fill="#ffcf3a" stroke="#8a6a00" stroke-width="3"/><rect x="144" y="460" width="12" height="28" fill="#8a5a2a"/></g><g transform="rotate(-40 150 400)"><rect x="143" y="296" width="14" height="170" rx="5" fill="#dde4ee" stroke="#555" stroke-width="3"/><rect x="124" y="448" width="52" height="12" rx="5" fill="#ffcf3a" stroke="#8a6a00" stroke-width="3"/><rect x="144" y="460" width="12" height="28" fill="#8a5a2a"/></g>';
  o += '<polygon points="150,240 160,266 188,268 166,284 174,310 150,294 126,310 134,284 112,268 140,266" fill="#ffcf3a" stroke="#8a6a00" stroke-width="4" stroke-linejoin="round"/></g>';
  o += '<g class="fl"><path d="M44 330 Q60 300 76 330 A18 18 0 1 1 44 330Z" fill="#ff4fd8" stroke="#8a1a7a" stroke-width="4"/></g><g class="fl" style="animation-delay:-2.4s"><path d="M236 400 Q250 374 264 400 A16 16 0 1 1 236 400Z" fill="#ff4fd8" stroke="#8a1a7a" stroke-width="4"/></g>';
  return o + sparks(10, 9, 40, 260, 520, '#ffd23a', 4);
}
function artBirds() {
  var o = '<defs>' + grad('g-ab', [[0, '#7fd8ff'], [1, '#f2fcff']]) + '</defs><rect width="300" height="640" fill="url(#g-ab)"/>' + cloud(30, 120, .95, '#fff') + cloud(180, 210, .8, '#fff');
  o += '<path d="M0 470 Q90 400 190 450 T300 440 V640 H0Z" fill="#7ccc3c"/><path d="M0 540 Q110 490 220 540 T300 530 V640 H0Z" fill="#62b82c"/><rect y="590" width="300" height="50" fill="#56a424"/>';
  o += '<g><rect x="36" y="500" width="14" height="96" rx="5" fill="#6a3e14" stroke="#3a2008" stroke-width="3"/><path d="M43 520 L22 466 M43 520 L66 460" stroke="#6a3e14" stroke-width="12" stroke-linecap="round"/></g>';
  o += '<g class="hero"><g class="fl" style="animation-duration:6s"><path d="M120 270 Q108 236 124 218 M150 264 Q146 226 160 208 M180 272 Q188 236 206 226" stroke="#7a140c" stroke-width="12" fill="none" stroke-linecap="round"/></g>';
  o += '<circle cx="150" cy="350" r="74" fill="#e23b2e" stroke="#7a140c" stroke-width="6"/><ellipse cx="150" cy="406" rx="52" ry="34" fill="#f6e2b8"/>';
  o += '<circle cx="124" cy="334" r="19" fill="#fff" stroke="#111" stroke-width="3"/><circle cx="172" cy="334" r="19" fill="#fff" stroke="#111" stroke-width="3"/><circle cx="131" cy="338" r="7" fill="#111"/><circle cx="178" cy="338" r="7" fill="#111"/>';
  o += '<polygon points="94,300 142,324 140,338 92,316" fill="#111"/><polygon points="208,298 160,322 162,336 210,314" fill="#111"/>';
  o += '<polygon points="148,352 212,362 148,392" fill="#ffb81c" stroke="#8a5a00" stroke-width="5" stroke-linejoin="round"/></g>';
  o += '<g transform="translate(244 590)"><circle r="32" fill="#7bd64a" stroke="#2f7a14" stroke-width="5"/><circle cx="-24" cy="-26" r="10" fill="#7bd64a" stroke="#2f7a14" stroke-width="4"/><circle cx="24" cy="-26" r="10" fill="#7bd64a" stroke="#2f7a14" stroke-width="4"/><circle cx="-11" cy="-6" r="9" fill="#fff" stroke="#111" stroke-width="2"/><circle cx="11" cy="-6" r="9" fill="#fff" stroke="#111" stroke-width="2"/><circle cx="-9" cy="-5" r="3" fill="#111"/><circle cx="9" cy="-5" r="3" fill="#111"/><ellipse cy="12" rx="15" ry="11" fill="#a2e870" stroke="#2f7a14" stroke-width="4"/><circle cx="-5" cy="12" r="3" fill="#2f7a14"/><circle cx="5" cy="12" r="3" fill="#2f7a14"/></g>';
  return o;
}

var GAMES = [
  { id: 'mc', name: 'Minecraft', tag: 'Cozy night camp', art: artMc, font: "'Pixelify Sans',monospace" },
  { id: 'pvz', name: 'Plants vs. Zombies', tag: 'Defend the lawn', art: artPvz, font: "'Chewy',cursive" },
  { id: 'mario', name: 'Super Mario', tag: 'Run, jump, coins', art: artMario, font: "'Titan One',sans-serif" },
  { id: 'coc', name: 'Clash of Clans', tag: 'Hold the village', art: artCoc, font: "'Luckiest Guy',sans-serif" },
  { id: 'birds', name: 'Angry Birds', tag: 'Sling and smash', art: artBirds, font: "'Lilita One',sans-serif" }
];

var page = $('games'), gw = $('gw'), isOpen = false, picking = false;
GAMES.forEach(function (g, i) {
  var b = document.createElement('button');
  b.className = 'gp'; b.type = 'button'; b.dataset.g = g.id; b.setAttribute('aria-label', g.name + ': ' + g.tag); b.style.setProperty('--tf', g.font);
  b.innerHTML = '<svg class="art" viewBox="0 0 300 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + g.art() + '</svg><span class="shine"></span>' +
    '<span class="cur">Current</span><span class="gl"><b>' + g.name + '</b><small>' + g.tag + '</small></span>';
  b.addEventListener('mousemove', function (e) { var r = b.getBoundingClientRect(); b.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(2)); b.style.setProperty('--my', ((e.clientY - r.top) / r.height * 2 - 1).toFixed(2)); });
  b.addEventListener('mouseleave', function () { b.style.setProperty('--mx', 0); b.style.setProperty('--my', 0); });
  b.addEventListener('click', function () { pick(g.id); });
  gw.appendChild(b);
});
['Pixelify Sans', 'Chewy', 'Titan One', 'Luckiest Guy', 'Lilita One', 'Fredoka'].forEach(function (f) { if (document.fonts && document.fonts.load) document.fonts.load('22px "' + f + '"'); });
if (location.hash === '#worlds') history.replaceState(null, '', location.pathname + location.search);

function panels() { return Array.prototype.slice.call(gw.querySelectorAll('.gp')); }
function set(id) { try { localStorage.setItem('yuki.game', id); } catch (e) {} YukiFX.setGame(id); }
function show() {
  page.hidden = false; gw.classList.remove('picking');
  panels().forEach(function (p) { p.classList.remove('picked'); p.classList.toggle('is-cur', p.dataset.g === YukiFX.game); });
  void page.offsetWidth; page.classList.add('on');
  var cur = gw.querySelector('.is-cur'); if (cur) cur.focus({ preventScroll: true });
}
function hide() { page.classList.remove('on'); setTimeout(function () { if (!page.classList.contains('on')) page.hidden = true; }, 520); }
function open() { if (isOpen) return; isOpen = true; history.pushState({ w: 1 }, '', '#worlds'); show(); }
function close() { if (!isOpen) return; isOpen = false; hide(); if (location.hash === '#worlds') history.back(); }
function pick(id) {
  if (picking) return; picking = true;
  var p = gw.querySelector('[data-g="' + id + '"]'); gw.classList.add('picking'); p.classList.add('picked');
  setTimeout(function () { set(id); close(); picking = false; }, 800);   // expand first, then swap the world behind the fade
}
addEventListener('popstate', function () { if (isOpen && location.hash !== '#worlds') { isOpen = false; hide(); } });
$('gamesClose').addEventListener('click', close);
addEventListener('keydown', function (e) {
  if (!isOpen) return;
  if (e.key === 'Escape') { e.preventDefault(); close(); }
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    var ps = panels(), i = ps.indexOf(document.activeElement); i = i < 0 ? 0 : (i + (e.key === 'ArrowRight' ? 1 : ps.length - 1)) % ps.length; ps[i].focus(); e.preventDefault();
  } else if (/^[1-5]$/.test(e.key)) pick(GAMES[+e.key - 1].id);
}, true);

window.YukiGames = { open: open, close: close, set: set, get isOpen() { return isOpen; } };
})();
