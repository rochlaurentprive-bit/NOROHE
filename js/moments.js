/* Accueil : « Choisissez votre moment », six onglets, un seul panneau affiché. */
(function () {
  var t = document.querySelectorAll('.mtabs [role="tab"]');
  function choisir(i) {
    Array.prototype.forEach.call(t, function (b, k) { b.setAttribute('aria-selected', String(k === i)); b.tabIndex = k === i ? 0 : -1; document.getElementById(b.getAttribute('aria-controls')).hidden = k !== i; });
  }
  Array.prototype.forEach.call(t, function (b, i) {
    b.addEventListener('click', function () { choisir(i); });
    b.addEventListener('keydown', function (ev) { var d = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0; if (!d) return; var k = (i + d + t.length) % t.length; choisir(k); t[k].focus(); });
  });
  if (t.length) choisir(0);
})();
