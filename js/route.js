/* Overview: "the route". A track runs from one moment of the sail to the next; a small boat follows it as the page scrolls.
   Between two buoys, red to port, green to starboard. Nothing moves with reduced motion. No library. */
(function () {
  'use strict';
  var m = document.querySelector('.route'); if (!m) return;
  var NS = 'http://www.w3.org/2000/svg', svg = m.querySelector('svg'), CALM = matchMedia('(prefers-reduced-motion:reduce)').matches, S = [], B = null, q = 0;
  function e(t, a, p) { var x = document.createElementNS(NS, t); for (var k in a) x.setAttribute(k, a[k]); (p || svg).appendChild(x); return x; }
  function all(s) { return Array.prototype.map.call(m.querySelectorAll(s), function (i) { return i.getBoundingClientRect(); }); }
  function draw() {
    var b = m.getBoundingClientRect(), V = all('.ov'), X = all('.ot'), ph = innerWidth <= 760; if (!b.width) return;
    svg.replaceChildren(); svg.setAttribute('viewBox', '0 0 ' + b.width + ' ' + b.height); S = [];
    for (var i = 0; i < V.length - 1; i++) {
      var x1 = ph ? b.width * (i % 2 ? .72 : .28) : V[i].left - b.left + V[i].width * .5, y1 = (ph ? X[i].bottom : Math.max(V[i].bottom, 0) ) - b.top + (ph ? 6 : 14), x2 = ph ? b.width - x1 : V[i + 1].left - b.left + V[i + 1].width * .5, y2 = V[i + 1].top - b.top - (ph ? 6 : 14), h = y2 - y1;
      var D = 'M' + x1 + ' ' + y1 + 'C' + x1 + ' ' + (y1 + h * .8) + ' ' + x2 + ' ' + (y2 - h * .8) + ' ' + x2 + ' ' + y2;
      e('path', { d: D, fill: 'none', stroke: '#4FB3E8', 'stroke-opacity': .55, 'stroke-width': 2.2, 'stroke-dasharray': '2 10', 'stroke-linecap': 'round' });
      var p = e('path', { d: D, fill: 'none', stroke: '#EAF6FF', 'stroke-opacity': .8, 'stroke-width': 3, 'stroke-linecap': 'round' }), L = p.getTotalLength(); p.setAttribute('stroke-dasharray', L); S.push({ p: p, L: L, y1: y1, y2: y2, ph: ph });
      if (ph) continue;
      var c = p.getPointAtLength(L / 2), r = p.getPointAtLength(L / 2 + 2), a = Math.atan2(r.y - c.y, r.x - c.x);
      [[1, '#1F9D55', 'M-7.5 8 0-10 7.5 8Z'], [-1, '#D6322B', 'M-6 8V-7H6V8Z']].forEach(function (k) { var g = e('g', { transform: 'translate(' + (c.x - Math.sin(a) * k[0] * 34) + ' ' + (c.y + Math.cos(a) * k[0] * 34) + ')' }); e('ellipse', { cy: 9, rx: 12, ry: 3.4, fill: '#4FB3E8', 'fill-opacity': .25 }, g); e('path', { d: k[2], fill: k[1], stroke: '#fff', 'stroke-opacity': .55 }, g); });
    }
    B = e('g', {}); e('path', { d: 'M19 0C10-8.5-6-8.5-15-6.4V6.4C-6 8.5 10 8.5 19 0Z', fill: '#F4F8FA', stroke: '#0A1D2E', 'stroke-width': 1.4 }, B); e('path', { d: 'M-13-4H-4V4H-13Z', fill: '#8E6A4A' }, B); e('path', { d: 'M6 0C1-9-6-13-12-13-8-7-2-3 6 0Z', fill: '#E8742A' }, B); e('path', { d: 'M18-.5C12-8 6-10 1-10 5-6 10-2 18-.5Z', fill: '#fff' }, B);
    move();
  }
  function move() {
    q = 0; if (!B || !S.length) return;
    var y = CALM ? 1e9 : innerHeight * .56 - m.getBoundingClientRect().top, k = 0, P = 0; while (k < S.length - 1 && y >= S[k].y2) k++;
    S.forEach(function (s, i) { var f = i < k ? 1 : i > k ? 0 : Math.max(0, Math.min(1, (y - s.y1) / (s.y2 - s.y1))); if (i === k) P = f; s.p.setAttribute('stroke-dashoffset', s.L * (1 - f)); });
    var s = S[k], l = s.L * P, c = s.p.getPointAtLength(l), a = s.p.getPointAtLength(Math.max(0, l - 2)), z = s.p.getPointAtLength(Math.min(s.L, l + 2));
    B.setAttribute('transform', 'translate(' + c.x + ' ' + c.y + ') rotate(' + Math.atan2(z.y - a.y, z.x - a.x) * 57.2958 + ') scale(' + (s.ph ? .8 : 1.15) + ')');
  }
  /* on a phone the lists are folded; on a wider screen they are open */
  var mq = matchMedia('(max-width:760px)'); function fold() { Array.prototype.forEach.call(m.querySelectorAll('.ofold'), function (d) { d.open = !mq.matches; }); }
  if (mq.addEventListener) mq.addEventListener('change', fold); fold();
  addEventListener('scroll', function () { if (!q) q = requestAnimationFrame(move); }, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(draw).observe(m); addEventListener('load', draw); draw();
})();
