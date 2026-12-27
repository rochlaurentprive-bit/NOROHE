/* NOROHE routing: the calculation reads the depths. The straight line crosses the lanes askew and runs over the banks: refused.
   The route kept crosses the traffic lanes square, leaves the cardinal mark on the right side and follows the buoyed channel.
   Drawing only (invented place). x east, z away (north). */
(function () {
  'use strict';
  var D = window.NHdepth, Y = window.NHboat; if (!D || !Y) return;
  var START = [-5.2, -1], GOAL = [3.4, 20.6];
  /* smooth line through the way points of the route kept */
  var WAY = [START, [-5.0, 1], [-4.8, 3], [-4.8, 7.4], [-4.2, 9.2], [-2.0, 10.8], [0.8, 11.9], [2.4, 13.4], [1.6, 15.4], [0.4, 17], [1.2, 18.8], [2.6, 19.9], GOAL];
  var LINE = (function () {
    var out = [], i, k; function p(j) { return WAY[Math.max(0, Math.min(WAY.length - 1, j))]; }
    for (i = 0; i < WAY.length - 1; i++) for (k = 0; k < 10; k++) {
      var a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2), t = k / 10, q = [0, 1].map(function (n) {
        return .5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t); });
      out.push(q);
    }
    out.push(GOAL); return out;
  })();
  var LEN = [0]; LINE.forEach(function (p, i) { if (i) LEN.push(LEN[i - 1] + Math.hypot(p[0] - LINE[i - 1][0], p[1] - LINE[i - 1][1])); });
  var TOTAL = LEN[LEN.length - 1];
  function along(s) {
    for (var i = 1; i < LINE.length; i++) if (s <= LEN[i] || i === LINE.length - 1) {
      var a = LINE[i - 1], b = LINE[i], u = Math.max(0, Math.min(1, (s - LEN[i - 1]) / (LEN[i] - LEN[i - 1] || 1)));
      return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], hdg: Math.atan2(b[0] - a[0], b[1] - a[1]), n: i };
    }
  }
  /* buoys in pairs on each side of the channel; coming from sea: red to port, green to starboard (region A) */
  var BUOYS = []; [16.4, 19.6, 22.6, 25.4].forEach(function (s, n) {
    var a = along(s), h = a.hdg, w = 1.15;
    BUOYS.push({ p: [a.p[0] - Math.cos(h) * w, a.p[1] + Math.sin(h) * w], port: true, n: 2 * n + 2, s: s });
    BUOYS.push({ p: [a.p[0] + Math.cos(h) * w, a.p[1] - Math.sin(h) * w], port: false, n: 2 * n + 1, s: s });
  });
  function blob(cx, cz, rx, rz, rot, seed) {
    var o = []; for (var i = 0; i < 40; i++) { var a = i / 40 * Math.PI * 2, r = 1 + .13 * Math.sin(3 * a + seed) + .07 * Math.sin(5 * a + seed * 2), x = Math.cos(a) * rx * r, z = Math.sin(a) * rz * r; o.push([cx + x * Math.cos(rot) - z * Math.sin(rot), cz + x * Math.sin(rot) + z * Math.cos(rot)]); }
    return o;
  }
  var BANKS = [[-3.4, 15.2, 3.0, 2.3, .5, 1], [6.1, 11.2, 2.8, 2.6, -.3, 2.4], [5.6, 16.2, 2.3, 1.6, .2, .4], [-1.0, 8.5, 1.35, .7, .3, 3]];
  function inside(poly, x, y) { var c = false; for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) { var a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  function ramp(t, a, b) { var p = Math.max(0, Math.min(1, (t - a) / (b - a))); return p * p * (3 - 2 * p); }

  (window.NH3d = window.NH3d || {}).channel = function (el) {
    var cv = D.canvas(el.querySelector('canvas'), 1.5), stage = el.querySelector('.stage3d'), bar = el.querySelector('.v-pct'), sprite = {}, sA = {}, sB = {}, drawn = -9;
    var hits = []; BANKS.forEach(function (b) { hits.push(blob(b[0], b[1], b[2] * .66, b[3] * .66, b[4], b[5])); });
    function word(c) { var e = el.querySelector(c); return e ? e.textContent : ''; }

    function paint(t, T) {
      if (!cv.fit()) return;
      var g = cv.ctx, W = cv.w, H = cv.h, narrow = W < 460, i;
      var cam = D.camera({ tx: 0, tz: 9.6, el: 0.86, az: 0, dist: 56, f: 56 * Math.min(W / 19, H / 21.4), cx: W / 2, cy: H * 0.53 });
      var P = function (p, y) { return cam(p[0], y || 0, p[1]); };
      var sea = g.createLinearGradient(0, 0, 0, H); sea.addColorStop(0, '#2f7ba6'); sea.addColorStop(.45, '#1a5580'); sea.addColorStop(1, '#072440'); g.fillStyle = sea; g.fillRect(0, 0, W, H);
      /* wavelets */
      g.strokeStyle = 'rgba(190,226,248,.13)'; g.lineWidth = 1;
      for (i = 0; i < 90; i++) { var wx = ((i * 7.31 + t * .12) % 26) - 13, wz = (i * 3.77) % 27 - 4, q0 = P([wx, wz]), q1 = P([wx + .5, wz]); g.beginPath(); g.moveTo(q0[0], q0[1]); g.quadraticCurveTo((q0[0] + q1[0]) / 2, q0[1] - 2.5, q1[0], q1[1]); g.stroke(); }

      /* traffic lanes, the separation zone between them, their arrows; ships keep to the right */
      function band(z0, z1, col) { D.path(g, [P([-16, z0]), P([16, z0]), P([16, z1]), P([-16, z1])], true); g.fillStyle = col; g.fill(); }
      band(2.2, 4.0, 'rgba(196,92,206,.17)'); band(4.0, 4.7, 'rgba(196,92,206,.42)'); band(4.7, 6.5, 'rgba(196,92,206,.17)');
      g.strokeStyle = 'rgba(232,150,240,.75)'; g.lineWidth = 1.3; g.setLineDash([7, 6]);
      [2.2, 6.5].forEach(function (z) { D.path(g, [P([-16, z]), P([16, z])]); g.stroke(); }); g.setLineDash([]);
      [[3.1, 1, -8], [3.1, 1, 6.4], [5.6, -1, -8.4], [5.6, -1, 7]].forEach(function (a) {
        var x = a[2], d = a[1], z = a[0], o = [[x - d * .9, z - .16], [x + d * .3, z - .16], [x + d * .3, z - .42], [x + d * 1, z], [x + d * .3, z + .42], [x + d * .3, z + .16], [x - d * .9, z + .16]];
        D.path(g, o.map(function (p) { return P(p); }), true); g.fillStyle = 'rgba(236,150,244,.8)'; g.fill();
      });

      /* the banks: depth steps, then sand */
      BANKS.forEach(function (b) {
        [[1.34, 'rgba(98,176,214,.55)'], [1.0, 'rgba(142,208,232,.75)'], [.66, 'rgba(124,190,150,.95)']].forEach(function (s, n) {
          D.path(g, blob(b[0], b[1], b[2] * s[0], b[3] * s[0], b[4], b[5]).map(function (p) { return P(p); }), true); g.fillStyle = s[1]; g.fill(); g.strokeStyle = n < 2 ? 'rgba(8,50,84,.45)' : 'rgba(40,84,50,.6)'; g.lineWidth = 1; g.stroke();
        });
        var o = blob(b[0], b[1], b[2] * .3, b[3] * .3, b[4], b[5]), s = 0; for (i = 0; i < o.length; i++) { var a = o[i], c = o[(i + 1) % o.length]; s += a[0] * c[1] - c[0] * a[1]; } if (s > 0) o.reverse();
        D.prism(g, cam, o, 0, .14, [150, 128, 84], [224, 200, 140]);
        g.font = '700 ' + (narrow ? 9 : 12) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.fillStyle = '#0b3450';
        var m = P([b[0] + b[2] * .78 * Math.cos(b[4]), b[1] + b[2] * .78 * Math.sin(b[4])]); g.fillText('1,2'.replace(',', document.documentElement.lang === 'en' ? '.' : ','), m[0], m[1] + 3);
      });
      /* the harbour */
      var land = [[-16, 21.2], [-16, 30], [16, 30], [16, 20.4], [7, 20.9], [4.7, 21.6], [2.4, 21.6], [.6, 21.1], [-6, 21.8]];
      D.path(g, land.map(function (p) { return P([p[0], p[1] - .5]); }), true); g.fillStyle = 'rgba(142,208,232,.55)'; g.fill();
      D.prism(g, cam, land, 0, .35, [150, 130, 92], [116, 146, 100]);
      [[-3.4, 22.6], [-2.2, 22.9], [-1.1, 22.5], [5.6, 22.5], [6.8, 22.9]].forEach(function (p, n) { D.prism(g, cam, [[p[0] - .35, p[1] - .3], [p[0] - .35, p[1] + .3], [p[0] + .35, p[1] + .3], [p[0] + .35, p[1] - .3]], .35, .95 + (n % 2) * .25, [224, 214, 200], [196, 96, 66]); });

      /* 1. the straight line, refused where it goes over a bank */
      var direct = ramp(T, .4, 1.8), fade = 1 - .72 * ramp(T, 3.4, 4.4);
      if (direct > 0) {
        var e = [START[0] + (GOAL[0] - START[0]) * direct, START[1] + (GOAL[1] - START[1]) * direct];
        g.globalAlpha = fade; g.strokeStyle = '#ff6a55'; g.lineWidth = narrow ? 2.4 : 3; g.setLineDash([9, 8]); D.path(g, [P(START), P(e)]); g.stroke(); g.setLineDash([]);
        var on = false; for (i = 0; i <= 80; i++) {
          var x = START[0] + (GOAL[0] - START[0]) * i / 80, z = START[1] + (GOAL[1] - START[1]) * i / 80, h = hits.some(function (b) { return inside(b, x, z); });
          if (h && !on && i / 80 < direct) { var c0 = P([x, z]), r0 = (narrow ? 8 : 11) * (1 + .12 * Math.sin(t * 6)); g.fillStyle = '#d8321f'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(c0[0], c0[1], r0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(c0[0] - r0 * .4, c0[1] - r0 * .4); g.lineTo(c0[0] + r0 * .4, c0[1] + r0 * .4); g.moveTo(c0[0] + r0 * .4, c0[1] - r0 * .4); g.lineTo(c0[0] - r0 * .4, c0[1] + r0 * .4); g.stroke(); }
          on = h;
        }
        g.globalAlpha = 1;
      }

      /* 2. the search: a ring of light that looks for water deep enough */
      var look = T > 1.9 && T < 4.2 ? (T - 1.9) / 2.3 : 0;
      if (look) for (i = 0; i < 3; i++) { var rr = ((look * 2 + i / 3) % 1) * 22, pts = []; for (var a2 = 0; a2 <= 40; a2++) { var an = a2 / 40 * Math.PI; pts.push(P([START[0] + Math.cos(an) * rr, START[1] + Math.sin(an) * rr])); } g.strokeStyle = 'rgba(108,196,242,' + (.55 * (1 - rr / 22)).toFixed(2) + ')'; g.lineWidth = 2.5; D.path(g, pts); g.stroke(); }
      var pct = Math.round(100 * ramp(T, 1.8, 4.2)), txt = pct + ' %'; if (bar && bar.textContent !== txt) bar.textContent = txt;

      /* 3. the route kept */
      var made = ramp(T, 4.2, 6.6), sail = Math.max(0, Math.min(1, (T - 7) / 12));
      if (made > 0) {
        var end = along(TOTAL * made), line = LINE.slice(0, end.n).map(function (p) { return P(p); }); line.push(P(end.p));
        g.lineJoin = 'round'; g.lineCap = 'round';
        g.strokeStyle = 'rgba(0,8,16,.4)'; g.lineWidth = narrow ? 6 : 8; D.path(g, line.map(function (q) { return [q[0] + 2, q[1] + 4]; })); g.stroke();
        g.strokeStyle = '#f2b134'; g.lineWidth = narrow ? 3.4 : 4.6; D.path(g, line); g.stroke();
        /* square crossing: the small right angle */
        if (made > .35) { var s0 = P([-4.8, 2.2]), s1 = P([-4.35, 2.2]), s2 = P([-4.35, 2.68]), s3 = P([-4.8, 2.68]); g.strokeStyle = '#fff'; g.lineWidth = 1.8; D.path(g, [s1, s2, s3]); g.stroke(); void s0; }
      }
      /* marks standing on the water, ships and the boat: farthest first */
      var here = along(TOTAL * sail), items = [];
      BUOYS.forEach(function (b) {
        items.push({ z: b.p[1], f: function () {
          var bob = Math.sin(t * 1.7 + b.n) * .04, r = .19, o = []; for (var k = 0; k < 10; k++) { var a = -k / 10 * Math.PI * 2; o.push([b.p[0] + Math.cos(a) * r, b.p[1] + Math.sin(a) * r]); }
          var near = made > 0 && Math.abs(TOTAL * made - b.s) < 1.4 && made < 1 || sail > 0 && Math.abs(TOTAL * sail - b.s) < 1;
          var c = P(b.p); g.fillStyle = 'rgba(3,18,32,.35)'; g.beginPath(); g.ellipse(c[0] + 4, c[1] + 2, r * c[2] * 1.5, r * c[2] * .8, 0, 0, 7); g.fill();
          if (near) { var gl = g.createRadialGradient(c[0], c[1] - 8, 1, c[0], c[1] - 8, c[2] * 1.1); gl.addColorStop(0, b.port ? 'rgba(255,110,90,.75)' : 'rgba(90,255,160,.7)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.beginPath(); g.arc(c[0], c[1] - 8, c[2] * 1.1, 0, 7); g.fill(); }
          var col = b.port ? [214, 44, 38] : [22, 150, 84];
          if (b.port) D.prism(g, cam, o, bob, .72 + bob, col, [col[0] * 1.2, col[1] * 1.3, col[2] * 1.3]);
          else { D.prism(g, cam, o, bob, .34 + bob, col, col); var tip = cam(b.p[0], .95 + bob, b.p[1]), l = cam(b.p[0] - r, .34 + bob, b.p[1]), rt = cam(b.p[0] + r, .34 + bob, b.p[1]), gr = g.createLinearGradient(l[0], 0, rt[0], 0); gr.addColorStop(0, '#46d68c'); gr.addColorStop(1, '#0d6b3b'); D.path(g, [l, tip, rt], true); g.fillStyle = gr; g.fill(); }
        } });
      });
      /* a west cardinal: yellow, black, yellow, two cones point to point; pass west of it */
      items.push({ z: 8.5, f: function () {
        var q = [-3.0, 8.5], r = .16, o = [], k; for (k = 0; k < 10; k++) { var a = -k / 10 * Math.PI * 2; o.push([q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r]); }
        D.prism(g, cam, o, 0, .35, [236, 190, 40], [236, 190, 40]); D.prism(g, cam, o, .35, .7, [30, 34, 40], [30, 34, 40]); D.prism(g, cam, o, .7, 1.05, [236, 190, 40], [246, 206, 70]);
        var c = function (y0, y1) { D.path(g, [cam(q[0] - .17, y0, q[1]), cam(q[0] + .17, y0, q[1]), cam(q[0], y1, q[1])], true); g.fillStyle = '#10161c'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = .8; g.stroke(); };
        c(1.2, 1.47); c(1.74, 1.47);
      } });
      var xa = ((t * .55 + 3) % 34) - 17, xb = 17 - ((t * .5 + 20) % 34);
      items.push({ z: 3.1, f: function () { Y.cached(g, sA, { cam: cam, pos: [xa, 0, 3.1], hdg: Math.PI / 2, scale: .2 }, cv.k, true); } });
      items.push({ z: 5.6, f: function () { Y.cached(g, sB, { cam: cam, pos: [xb, 0, 5.6], hdg: -Math.PI / 2, scale: .2 }, cv.k, true); } });
      items.push({ z: here.p[1], f: function () {
        if (sail > 0 && sail < 1) { var w = []; for (var k = 0; k < 9; k++) { var b = along(Math.max(0, TOTAL * sail - k * .28)); w.push(P(b.p)); } g.strokeStyle = 'rgba(235,248,255,.5)'; g.lineWidth = 2; D.path(g, w); g.stroke(); }
        Y.cached(g, sprite, { cam: cam, pos: [here.p[0], 0, here.p[1]], hdg: here.hdg, scale: narrow ? .19 : .165, lod: 1, sails: 'up', tack: 1, ease: .45, heel: .1 }, cv.k);
      } });
      items.sort(function (a, b) { return b.z - a.z; }).forEach(function (x) { x.f(); });

      function pin(p, text, col, dy) {
        var q = P(p); g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(q[0], q[1], 6, 0, 7); g.fill(); g.stroke();
        g.font = '700 ' + (narrow ? 11 : 13) + 'px system-ui,sans-serif'; var w = g.measureText(text).width + 14, x = Math.max(w / 2 + 6, q[0]), y = q[1] + dy;
        g.fillStyle = 'rgba(6,22,38,.92)'; g.fillRect(x - w / 2, y - 11, w, 22); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + 1); g.textBaseline = 'alphabetic';
      }
      if (sail > .08 || sail === 0) pin(START, word('.n-start'), '#e8742a', 22);
      pin(GOAL, word('.n-goal'), '#46dd9a', -26); g.textAlign = 'left';
      stage.classList.toggle('found', T > 1.8);
    }
    var api = {
      still: 13,
      draw: function (t) { this.t = t; if (!D.REDUCE && t > drawn && t - drawn < 0.03) return; drawn = t; paint(t, D.REDUCE ? 13 : t % 21); }
    };
    window.addEventListener('resize', function () { drawn = -9; if (api.t != null) api.draw(api.t); });
    return api;
  };
})();
