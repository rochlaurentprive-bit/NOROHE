/* NOROHE charts: an area is downloaded in the app, piece by piece, then stays on board when the network is gone.
   Drawing only (invented coast). The chart lies on a tablet seen in perspective; its tiles come down one by one. */
(function () {
  'use strict';
  var D = window.NHdepth, Y = window.NHboat; if (!D || !Y) return;
  var NX = 6, NZ = 4, SX = 12, SZ = 8, CYCLE = 17;
  function ramp(t, a, b) { var p = Math.max(0, Math.min(1, (t - a) / (b - a))); return p * p * (3 - 2 * p); }
  /* the chart itself, painted once flat: depth steps, land, soundings, marks */
  function chart() {
    var c = document.createElement('canvas'); c.width = 1200; c.height = 800; var g = c.getContext('2d'), i;
    g.fillStyle = '#f4f9fc'; g.fillRect(0, 0, 1200, 800);
    function coast(off) { g.beginPath(); g.moveTo(-60, -60); g.lineTo(-60, 560 + off); for (var x = -60; x <= 1260; x += 12) { var y = 430 - x * .26 + 58 * Math.sin(x / 92) + 30 * Math.sin(x / 37 + 1) + off * (1 + .25 * Math.sin(x / 130)); g.lineTo(x, y); } g.lineTo(1260, -60); g.closePath(); }
    function isle(off) { g.beginPath(); for (var a = 0; a <= 6.3; a += .1) { var r = 1 + .16 * Math.sin(3 * a) + .08 * Math.sin(5 * a + 1); g.lineTo(820 + Math.cos(a) * (92 * r + off), 505 + Math.sin(a) * (58 * r + off)); } g.closePath(); }
    [[190, '#d5ebf7'], [120, '#aed8ee'], [64, '#84c2e2']].forEach(function (s) { g.fillStyle = s[1]; g.strokeStyle = 'rgba(30,90,130,.55)'; g.lineWidth = 2; coast(s[0]); g.fill(); g.stroke(); isle(s[0] * .55); g.fill(); g.stroke(); });
    g.fillStyle = '#a9c9a0'; coast(18); g.fill(); isle(12); g.fill();
    g.fillStyle = '#eddcab'; g.strokeStyle = '#6d5a33'; g.lineWidth = 3; coast(0); g.fill(); g.stroke(); isle(0); g.fill(); g.stroke();
    g.fillStyle = '#23577a'; g.font = '600 21px system-ui,sans-serif'; g.textAlign = 'center';
    [[90, 640, 12], [210, 700, 18], [330, 620, 14], [450, 690, 21], [560, 590, 16], [640, 720, 24], [780, 690, 17], [930, 660, 19], [1080, 700, 27], [1120, 540, 22], [1010, 430, 13], [690, 440, 8], [560, 460, 6], [900, 370, 7], [1130, 330, 9], [420, 530, 7]].forEach(function (s) { g.fillText(s[2], s[0], s[1]); });
    function mark(x, y, col, cone) { g.fillStyle = col; g.strokeStyle = '#16202a'; g.lineWidth = 2; g.beginPath(); if (cone) { g.moveTo(x - 9, y); g.lineTo(x, y - 24); g.lineTo(x + 9, y); } else g.rect(x - 8, y - 22, 16, 22); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.arc(x, y + 2, 4, 0, 7); g.fillStyle = '#fff'; g.fill(); g.stroke(); }
    [[520, 540], [600, 500], [680, 390]].forEach(function (p) { mark(p[0], p[1], '#d62c26'); }); [[580, 590], [665, 545], [745, 425]].forEach(function (p) { mark(p[0], p[1], '#16965a', true); });
    /* a lighthouse and its sectors */
    [[.2, 1.0, 'rgba(22,150,90,.35)'], [1.0, 1.5, 'rgba(245,210,60,.45)'], [1.5, 2.4, 'rgba(214,44,38,.33)']].forEach(function (s) { g.beginPath(); g.moveTo(815, 470); g.arc(815, 470, 250, s[0], s[1]); g.closePath(); g.fillStyle = s[2]; g.fill(); });
    g.fillStyle = '#b0209a'; g.beginPath(); g.arc(815, 470, 9, 0, 7); g.fill();
    g.strokeStyle = 'rgba(40,90,130,.22)'; g.lineWidth = 1.5; for (i = 1; i < 6; i++) { g.beginPath(); g.moveTo(i * 200, 0); g.lineTo(i * 200, 800); g.stroke(); } for (i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, i * 200); g.lineTo(1200, i * 200); g.stroke(); }
    return c;
  }
  /* one triangle of the flat picture laid in perspective */
  function tri(g, img, s, d) {
    var x0 = s[0][0], y0 = s[0][1], x1 = s[1][0], y1 = s[1][1], x2 = s[2][0], y2 = s[2][1], den = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    var a = ((d[1][0] - d[0][0]) * (y2 - y0) - (d[2][0] - d[0][0]) * (y1 - y0)) / den, c = ((d[2][0] - d[0][0]) * (x1 - x0) - (d[1][0] - d[0][0]) * (x2 - x0)) / den;
    var b = ((d[1][1] - d[0][1]) * (y2 - y0) - (d[2][1] - d[0][1]) * (y1 - y0)) / den, e = ((d[2][1] - d[0][1]) * (x1 - x0) - (d[1][1] - d[0][1]) * (x2 - x0)) / den;
    var mx = (d[0][0] + d[1][0] + d[2][0]) / 3, my = (d[0][1] + d[1][1] + d[2][1]) / 3;
    g.save(); g.beginPath(); d.forEach(function (p, i) { var l = Math.hypot(p[0] - mx, p[1] - my) || 1, x = p[0] + (p[0] - mx) / l * .8, y = p[1] + (p[1] - my) / l * .8; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.clip();
    g.transform(a, b, c, e, d[0][0] - a * x0 - c * y0, d[0][1] - b * x0 - e * y0); g.drawImage(img, 0, 0); g.restore();
  }
  (window.NH3d = window.NH3d || {}).chartdl = function (el) {
    var cv = D.canvas(el.querySelector('canvas'), 1.5), stage = el.querySelector('.stage3d'), pctEl = el.querySelector('.v-pct'), img = null, sprite = {}, drawn = -9, order = [];
    for (var j = 0; j < NZ; j++) for (var i = 0; i < NX; i++) order.push([i, j, Math.hypot(i - 2.5, j - 1.5) + ((i * 7 + j * 3) % 5) * .12]);
    order.sort(function (a, b) { return a[2] - b[2]; });
    function paint(t, T) {
      if (!cv.fit()) return; if (!img) img = chart();
      var g = cv.ctx, W = cv.w, H = cv.h, narrow = W < 460, k;
      var bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#123f63'); bg.addColorStop(1, '#061d33'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
      var cam = D.camera({ tx: 0, tz: 0, ty: 1, el: .82, az: -.16 + .05 * Math.sin(t * .25), dist: 34, f: 34 * Math.min(W / 15, H / 12), cx: W / 2, cy: H * .5 });
      function rect(x, z, r) { var o = []; [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]].forEach(function (c) { for (var n = 0; n <= 5; n++) { var a = Math.PI / 2 - (c[2] + n / 5) * Math.PI / 2; o.push([c[0] * (x - r) + Math.cos(a) * r, c[1] * (z - r) + Math.sin(a) * r]); } }); return o; }
      var body = rect(SX / 2 + .55, SZ / 2 + .55, .8), s = 0; for (k = 0; k < body.length; k++) { var a = body[k], b = body[(k + 1) % body.length]; s += a[0] * b[1] - b[0] * a[1]; } if (s > 0) body.reverse();
      D.path(g, body.map(function (p) { return cam(p[0] + .5, -.7, p[1] - .5); }), true); g.fillStyle = 'rgba(0,6,14,.45)'; g.fill();
      D.prism(g, cam, body, -.45, 0, [62, 78, 94], [22, 32, 44]);
      D.path(g, [[-SX / 2, -SZ / 2], [SX / 2, -SZ / 2], [SX / 2, SZ / 2], [-SX / 2, SZ / 2]].map(function (p) { return cam(p[0], .02, p[1]); }), true); g.fillStyle = '#0d2c47'; g.fill();
      /* the frame of the area to come */
      g.strokeStyle = 'rgba(108,196,242,.35)'; g.lineWidth = 1; for (k = 0; k <= NX; k++) { D.path(g, [cam(-SX / 2 + k * SX / NX, .03, -SZ / 2), cam(-SX / 2 + k * SX / NX, .03, SZ / 2)]); g.stroke(); } for (k = 0; k <= NZ; k++) { D.path(g, [cam(-SX / 2, .03, -SZ / 2 + k * SZ / NZ), cam(SX / 2, .03, -SZ / 2 + k * SZ / NZ)]); g.stroke(); }
      var out = 1 - ramp(T, CYCLE - .9, CYCLE), done = 0, tw = 1200 / NX, th = 800 / NZ;
      var show = order.map(function (o, n) { return { o: o, p: ramp(T, .6 + n * .2, 1.8 + n * .2) }; }); show.forEach(function (x) { if (x.p > .98) done++; });
      show.sort(function (a, b) { return b.p - a.p || b.o[1] - a.o[1]; }).forEach(function (x) {
        if (!x.p) return; var i = x.o[0], j = x.o[1], y = .04 + (1 - x.p) * 5.5, x0 = -SX / 2 + i * SX / NX, x1 = x0 + SX / NX, z1 = SZ / 2 - j * SZ / NZ, z0 = z1 - SZ / NZ;
        var q = [cam(x0, y, z1), cam(x1, y, z1), cam(x1, y, z0), cam(x0, y, z0)], u = i * tw, v = j * th, S = [[u, v], [u + tw, v], [u + tw, v + th], [u, v + th]];
        if (x.p < 1) { D.path(g, [cam(x0, .03, z1), cam(x1, .03, z1), cam(x1, .03, z0), cam(x0, .03, z0)], true); g.fillStyle = 'rgba(0,8,18,' + (.35 * x.p).toFixed(2) + ')'; g.fill(); }
        g.globalAlpha = Math.min(1, x.p * 5) * out; tri(g, img, [S[0], S[1], S[2]], [q[0], q[1], q[2]]); tri(g, img, [S[0], S[2], S[3]], [q[0], q[2], q[3]]);
        if (x.p < 1) { D.path(g, q, true); g.strokeStyle = 'rgba(255,217,138,.9)'; g.lineWidth = 1.4; g.stroke(); }
        g.globalAlpha = 1;
      });
      var pct = Math.round(done / order.length * 100), full = pct === 100;
      if (pctEl && pctEl.textContent !== pct + ' %') pctEl.textContent = pct + ' %';
      stage.classList.toggle('found', T > .5 && out > .5); stage.classList.toggle('done', full);
      /* the network: waves while it loads, crossed out afterwards */
      var c0 = [W - (narrow ? 34 : 52), narrow ? 42 : 58], R = narrow ? 8 : 11, lost = ramp(T, 7.2, 7.8);
      for (k = 1; k <= 3; k++) { var on = lost < .5 && (full || (t * 3 | 0) % 4 >= k); g.strokeStyle = lost >= .5 ? 'rgba(170,190,205,.6)' : on ? '#46dd9a' : 'rgba(70,221,154,.3)'; g.lineWidth = narrow ? 3 : 4; g.lineCap = 'round'; g.beginPath(); g.arc(c0[0], c0[1], R * k, -Math.PI * .75, -Math.PI * .25); g.stroke(); }
      g.fillStyle = lost >= .5 ? 'rgba(170,190,205,.8)' : '#46dd9a'; g.beginPath(); g.arc(c0[0], c0[1], narrow ? 2.6 : 3.6, 0, 7); g.fill();
      if (lost > 0) { g.strokeStyle = '#ff6a55'; g.lineWidth = narrow ? 3 : 4; g.beginPath(); g.moveTo(c0[0] - R * 2.4, c0[1] - R * 3.1); g.lineTo(c0[0] - R * 2.4 + R * 4.8 * lost, c0[1] - R * 3.1 + R * 3.9 * lost); g.stroke(); }
      /* and the boat sails on the chart kept on board */
      var sail = Math.max(0, Math.min(1, (T - 8) / 7.6)), way = [[-5.2, -2.6], [-3, -2.2], [-1, -1.6], [.1, -.9], [.9, .1], [2.2, .8], [4, 1.1], [5.2, .7]];
      if (T > 7.4 && out > .1) {
        var at = function (u) { var f = u * (way.length - 1), n = Math.min(way.length - 2, f | 0), r = f - n, A = way[n], B = way[n + 1], M = way[Math.max(0, n - 1)], N = way[Math.min(way.length - 1, n + 2)]; return [0, 1].map(function (d) { return .5 * (2 * A[d] + (B[d] - M[d]) * r + (2 * M[d] - 5 * A[d] + 4 * B[d] - N[d]) * r * r + (3 * A[d] - M[d] - 3 * B[d] + N[d]) * r * r * r); }); };
        g.globalAlpha = ramp(T, 7.4, 8) * out; var line = []; for (k = 0; k <= 30; k++) { var pt = at(sail * k / 30); line.push(cam(pt[0], .06, pt[1])); } g.strokeStyle = '#e8742a'; g.lineWidth = 3.5; g.lineJoin = 'round'; D.path(g, line); g.stroke();
        var h = at(sail), h2 = at(Math.min(1, sail + .02)), h1 = at(Math.max(0, sail - .02));
        Y.cached(g, sprite, { cam: cam, pos: [h[0], .05, h[1]], hdg: Math.atan2(h2[0] - h1[0], h2[1] - h1[1]), scale: narrow ? .17 : .15, lod: 1, sails: 'up', tack: 1, ease: .5, heel: .08 }, cv.k); g.globalAlpha = 1;
      }
    }
    var api = { still: 12, draw: function (t) { this.t = t; if (!D.REDUCE && t > drawn && t - drawn < 0.03) return; drawn = t; paint(t, D.REDUCE ? 12 : t % CYCLE); } };
    window.addEventListener('resize', function () { drawn = -9; if (api.t != null) api.draw(api.t); });
    return api;
  };
})();
