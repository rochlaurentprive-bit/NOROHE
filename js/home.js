/* Home page: chapters of the film, the right download first, and on a phone the two actions under the thumb. */
(function () {
  'use strict';
  var film = document.getElementById('film'), acts = film ? film.querySelectorAll('[data-at]') : [];
  Array.prototype.forEach.call(acts, function (b) { b.addEventListener('click', function () {
    var v = film.querySelector('video'); if (!v) return;
    var at = +b.getAttribute('data-at'), go = function () { v.currentTime = at; };
    if (v.readyState > 0) go(); else { v.addEventListener('loadedmetadata', go, { once: true }); v.preload = 'metadata'; }
    var p = v.play(); if (p && p.catch) p.catch(function () { /* the visitor presses play himself */ });
    var r = v.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight) v.scrollIntoView({ block: 'center' });
    Array.prototype.forEach.call(acts, function (x) { if (x === b) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
  }); });

  /* the visitor's own system comes first; the others stay right below */
  var u = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(u) || (/Mac/.test(u) && navigator.maxTouchPoints > 1);
  var me = ios ? '' : /Android/i.test(u) ? 'android' : /Windows/i.test(u) ? 'windows' : /Mac/i.test(u) ? 'mac' : '', card = me && document.querySelector('.plat[data-os="' + me + '"]');
  if (card) {
    var plats = card.parentNode, d = document.createElement('details'), s = document.createElement('summary'), box = document.createElement('div');
    card.classList.add('me'); plats.classList.add('one'); d.className = 'fold rest'; box.className = 'in'; s.textContent = plats.getAttribute('data-others');
    Array.prototype.slice.call(plats.querySelectorAll('.plat')).forEach(function (p) { if (p !== card) box.appendChild(p); });
    d.appendChild(s); d.appendChild(box); plats.appendChild(d);
  }

  /* on a Mac or a PC the first button leads to the right file, not to the Android one */
  var first = document.querySelector('.hero .cta a[data-platform=android]'), dlt = document.querySelector('#download h2');
  if (first && dlt && (me === 'mac' || me === 'windows' || ios)) { var c = first.cloneNode(true); c.removeAttribute('data-download'); c.removeAttribute('data-platform'); c.setAttribute('href', '#download'); c.querySelector('span').textContent = dlt.textContent; first.parentNode.replaceChild(c, first); }

  /* a link to #docs or #machelp opens what is folded there */
  function unfold() { var e = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1))), d = e && (e.tagName === 'DETAILS' ? e : e.closest('details')); if (d) d.open = true; }
  addEventListener('hashchange', unfold); unfold();
  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href*="#"]'); if (a && a.pathname === location.pathname && a.hash === location.hash) unfold(); });

  var bar = document.querySelector('.pbar'), top = document.querySelector('.hero .cta'), dl = document.getElementById('download');
  if (bar && top && dl && window.IntersectionObserver) {
    var seen = { t: true, d: false }, io = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.target === top) seen.t = x.isIntersecting || x.boundingClientRect.top > 0; else seen.d = x.isIntersecting || x.boundingClientRect.top < 0; });
      bar.classList.toggle('on', !seen.t && !seen.d);
    });
    io.observe(top); io.observe(dl); document.body.classList.add('haspbar');
  }
})();
