// Runs before the page paints, so the saved color mood and world show with no flash.
(function () {
  var t = 'ember', g = 'mc';
  try {
    var s = localStorage.getItem('yuki.theme'); if (s === 'ember' || s === 'midnight' || s === 'carbon') t = s;
    var w = localStorage.getItem('yuki.game'); if (/^(mc|pvz|mario|coc|birds)$/.test(w)) g = w;
  } catch (e) {}
  document.documentElement.setAttribute('data-theme', t);
  document.documentElement.setAttribute('data-game', g);
})();
