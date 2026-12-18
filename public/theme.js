// Runs before the page paints, so the saved color mood shows with no flash of the wrong colors.
(function () {
  var t = 'ember';
  try { var s = localStorage.getItem('yuki.theme'); if (s === 'ember' || s === 'midnight' || s === 'carbon' || s === 'daylight') t = s; } catch (e) {}
  document.documentElement.setAttribute('data-theme', t);
})();
