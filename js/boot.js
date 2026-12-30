// Runs before first paint so the saved theme never flashes. The CSP forbids inline scripts, hence a file.
(function () {
  var p = {};
  try { p = JSON.parse(localStorage.getItem('et.prefs')) || {}; } catch (e) { /* first run */ }
  var d = document.documentElement;
  d.dataset.palette = p.palette || 'monsoon';
  if (p.theme && p.theme !== 'system') d.dataset.theme = p.theme;
})();
