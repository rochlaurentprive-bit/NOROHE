/* Small films of the app itself: they play, silent and in a loop, only while they are on screen. With reduced motion: only on demand. */
(function () {
  'use strict';
  var V = Array.prototype.slice.call(document.querySelectorAll('.appv video')), CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
  V.forEach(function (v) { v.muted = true; if (CALM) v.controls = true; });
  if (CALM || !window.IntersectionObserver) { V.forEach(function (v) { v.controls = true; }); return; }
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { var v = e.target; if (e.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () { v.controls = true; }); } else v.pause(); }); }, { threshold: 0.35 });
  V.forEach(function (v) { io.observe(v); v.addEventListener('click', function () { if (v.paused) v.play(); else v.pause(); }); });
})();

/* one phone, two views: the film or the app. Leaving the film pauses it; the app plays only while it shows. */
(function () {
  'use strict';
  document.querySelectorAll('.tel').forEach(function (t) {
    var B = t.querySelectorAll('.bsc button'), app = t.querySelector('.appv video');
    if (!app) return;
    function montre(v) { t.setAttribute('data-v', v); B.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === v)); }); var f = t.querySelector('.slot video'); if (v === 'app') { if (f) f.pause(); var p = app.play(); if (p && p.catch) p.catch(function () { app.controls = true; }); } else app.pause(); }
    B.forEach(function (b) { b.addEventListener('click', function () { montre(b.getAttribute('data-v')); }); });
    app.addEventListener('play', function () { if (t.getAttribute('data-v') === 'film') app.pause(); });
  });
})();
