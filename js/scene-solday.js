/* NOROHE solar panels: one day on board, played from the pictures of the app (demo values: two 110 Wp panels, 21 June, South Brittany, theoretical clear sky). */
(function () {
  'use strict';
  var REDUCE = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var W = [[0,0],[10,2],[21,4],[26,13],[29,32],[6,49],[7,63],[7,73],[7,77],[7,76],[7,68],[7,56],[19,40],[28,21],[24,6]];
  (window.NH3d = window.NH3d || {}).solday = function (el) {
    var box = el.querySelector('.sdimgs'), base = box.getAttribute('data-base'), imgs = [], cur = -1, bars = el.querySelectorAll('.sdbar i'), hour = el.querySelector('.v-hour'), tot = el.querySelector('.v-watt');
    function load() { if (imgs.length) return; W.forEach(function (_, n) { var i = new Image(); i.alt = ''; i.decoding = 'async'; i.src = base + 'day' + (n + 6) + '.jpg?v=3d4'; box.appendChild(i); imgs.push(i); }); }
    function show(n) {
      if (n === cur || !imgs[n] || !imgs[n].complete || !imgs[n].naturalWidth) return;
      if (imgs[cur]) imgs[cur].classList.remove('on'); imgs[n].classList.add('on'); cur = n;
      hour.textContent = (n + 6) + (document.documentElement.lang === 'en' ? ':00' : ' h'); tot.textContent = (W[n][0] + W[n][1]) + ' W';
      Array.prototype.forEach.call(bars, function (b, k) { b.classList.toggle('on', k === n); });
    }
    Array.prototype.forEach.call(bars, function (b, k) { b.style.height = (6 + 94 * (W[k][0] + W[k][1]) / 84).toFixed(0) + '%'; });
    return { still: 7, draw: function (t) { if (t > 0) load(); show(REDUCE ? 7 : Math.floor(t / .9 + 4) % W.length); } };
  };
})();
