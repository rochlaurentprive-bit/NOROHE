/* The name NOROHE in Morse code, on the home page: once per visit, and again when the logo is touched.
   Browsers refuse sound before a gesture, so it plays at the first touch, click or key when it cannot start by itself. */
(function () {
  var logo = document.querySelector('header a.brand'), a = new Audio('/media/morse.mp3?v=1'), done = false, busy = false, KEY = 'nor-morse';
  a.preload = 'auto';
  try { done = sessionStorage.getItem(KEY) === '1'; } catch (e) { /* private mode: at worst it plays again */ }
  function other() { return [].some.call(document.querySelectorAll('video,audio'), function (v) { return !v.paused && !v.muted; }); }
  function off() { ['click', 'touchend', 'keydown'].forEach(function (n) { document.removeEventListener(n, first, true); }); }
  function play() {
    if (busy) return; busy = true;
    var p = a.play(); if (!p || !p.then) { busy = false; return; }
    p.then(function () { busy = false; done = true; off(); try { sessionStorage.setItem(KEY, '1'); } catch (e) { /* same */ } }, function () { busy = false; });
  }
  function first(e) {
    if (done || other()) return;
    var t = e.target && e.target.closest ? e.target.closest('a[href],video,.slot') : null;
    if (t) return; /* leaving the page, or starting a film: not the moment */
    play();
  }
  if (logo) logo.addEventListener('click', function (e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || new URL(logo.href).pathname !== location.pathname) return;
    e.preventDefault(); window.scrollTo(0, 0); if (!other()) { a.currentTime = 0; play(); }
  });
  if (done) return;
  ['click', 'touchend', 'keydown'].forEach(function (n) { document.addEventListener(n, first, true); });
  if (document.visibilityState === 'visible') play();
})();
