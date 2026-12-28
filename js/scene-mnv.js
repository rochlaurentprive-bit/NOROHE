/* NOROHE features page: leaving a quay on the bow spring, in relief. Metres; the quay edge is z = 0, the water is beyond it
   and the bow points to the right. The boat (js/boat.js) pivots on its foremost fender: at every angle its distance to the
   quay comes from the fenders, and its place along the quay from the length of the taut spring. */
(function () {
  'use strict';
  var D = window.NHdepth, Y = window.NHboat; if (!D || !Y) return;
  var START = [0, 2.8, 10, 12.4], CYCLE = 21.4, OUT = 0.64, QH = 0.62, R = 0.17, PI = Math.PI;
  var FENDERS = [4.72, 2.7, 0.1, -3.1];                         /* the first one hangs right at the bow */
  var CLEAT = [3.72, 1.34, 0.5], LEAD = [3.5, 1.34, 0.83], BOL = [-1.2, -0.6], ROPE = 4.95;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ramp(t, a, b) { var p = clamp((t - a) / (b - a)); return p * p * (3 - 2 * p); }
  function rnd(i, s) { var v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); }
  function half(x) { var u = (x + 5.1) / 10.2; return u < 0.4 ? 1.5 + 0.25 * Math.sin(u / 0.4 * PI / 2) : 1.75 * Math.max(0, 1 - Math.pow((u - 0.4) / 0.6, 2.3)); }
  /* the boat at second T: angle to the quay, place, way astern */
  function pose(T) {
    var a = OUT * ramp(T, 3.6, 9.8), s = Math.sin(a), c = Math.cos(a), z = 0, i;
    for (i = 0; i < FENDERS.length; i++) z = Math.max(z, FENDERS[i] * s + (half(FENDERS[i]) + R) * c + R);
    var fz = z - LEAD[0] * s - LEAD[2] * c - BOL[1], dy = LEAD[1] - QH - 0.4;
    var x = BOL[0] + Math.sqrt(Math.max(1, ROPE * ROPE - fz * fz - dy * dy)) - LEAD[0] * c + LEAD[2] * s;
    x -= 0.4 * (1 - ramp(T, 2.8, 3.8));                         /* the spring is slack until the engine takes it up */
    var u = Math.max(0, T - 12.6), way = u < 3 ? 0.25 * u * u : 2.25 + 1.5 * (u - 3);
    return { a: a, x: x - c * way, z: z + s * way, way: way };
  }
  function at(p, x, z) { var c = Math.cos(p.a), s = Math.sin(p.a); return [p.x + c * x - s * z, p.z - s * x - c * z]; }

  (window.NH3d = window.NH3d || {}).mnv = function (el) {
    var cv = D.canvas(el.querySelector('canvas'), 1.75), hud = el.querySelector('.hud'), label = el.querySelector('.v-step'), nb = el.querySelector('.v-n');
    var wheel = el.querySelector('.mw'), rudder = el.querySelector('.mr'), btns = [].slice.call(el.querySelectorAll('[data-step]'));
    var back = document.createElement('canvas'), front = document.createElement('canvas'), key = '', sprite = {}, off = 0, drawn = -9, shown = -1, api;

    function layer(c, W, H, k) { c.width = Math.round(W * k); c.height = Math.round(H * k); var g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.lineJoin = g.lineCap = 'round'; return g; }
    function poly(g, pts, col) { D.path(g, pts, true); g.fillStyle = col; g.fill(); }

    /* water, far bank and far pontoon: painted once */
    function paintBack(g, cam, W, H) {
      var q = function (x, y, z) { return cam(x, y, z); }, hz = cam(0, 0, 900)[1], i, k;
      var sky = g.createLinearGradient(0, 0, 0, Math.max(1, hz)); sky.addColorStop(0, '#0b2a48'); sky.addColorStop(1, '#4f86a6'); g.fillStyle = sky; g.fillRect(0, 0, W, Math.max(0, hz) + 1);
      var sea = g.createLinearGradient(0, Math.max(0, hz), 0, cam(0, 0, 0)[1]); sea.addColorStop(0, '#3a7698'); sea.addColorStop(0.35, '#17527a'); sea.addColorStop(1, '#07304e'); g.fillStyle = sea; g.fillRect(0, Math.max(0, hz), W, H);
      /* houses on the far bank */
      poly(g, [q(-160, 0, 74), q(160, 0, 74), q(160, 1.6, 74), q(-160, 1.6, 74)], '#24485e'); poly(g, [q(-160, 1.6, 74), q(160, 1.6, 74), q(260, 1.6, 170), q(-260, 1.6, 170)], '#2c5a55');
      var cols = ['#a65f49', '#c4b48f', '#b07f58', '#cfcabb', '#8f4c3b', '#b4a07c'], x = -62;
      for (i = 0; x < 62; i++) {
        var w = 5 + 3.5 * rnd(i, 1), h = 1.6 + 4.2 + 2.6 * rnd(i, 2), m = x + w / 2, zf = 80;
        poly(g, [q(x, 1.6, zf), q(x + w, 1.6, zf), q(x + w, h, zf), q(m, h + w * 0.36, zf), q(x, h, zf)], cols[Math.floor(rnd(i, 3) * 6)]);
        poly(g, [q(x + w * 0.02, h - 0.1, zf), q(m, h + w * 0.36, zf), q(m + 0.5, h + w * 0.42, zf + 1), q(x - 0.3, h, zf + 1)], '#5d3a34'); poly(g, [q(x + w + 0.3, h - 0.1, zf), q(m, h + w * 0.36, zf), q(m + 0.4, h + w * 0.42, zf + 1), q(x + w + 0.6, h, zf + 1)], '#6f463c');
        for (k = 0; k < 4; k++) { var wx = x + w * (k % 2 ? 0.62 : 0.2), wy = 2.5 + (k > 1 ? 2 : 0); if (wy + 1.2 < h) poly(g, [q(wx, wy, zf), q(wx + 1, wy, zf), q(wx + 1, wy + 1.1, zf), q(wx, wy + 1.1, zf)], rnd(i * 5 + k, 4) > 0.45 ? '#ffd98a' : '#2f4a5c'); }
        x += w + (rnd(i, 5) > 0.75 ? 3 : 0.2);
      }
      g.fillStyle = 'rgba(20,56,84,.34)'; g.fillRect(0, cam(0, 12, 80)[1], W, cam(0, 0, 74)[1] - cam(0, 12, 80)[1]);
      /* far pontoon and its boats */
      for (i = 0; i < 6; i++) { var bx = -27.5 + i * 10.6 + rnd(i, 6), o = { cam: cam, pos: [bx, 0, 38.5], hdg: i % 2 ? PI : 0, sails: 'down', lod: 0, scale: 0.92 + 0.16 * rnd(i, 7), tint: [0.55, 0.68, 0.8] }; poly(g, Y.outline(o).map(function (p) { return q(p[0] + 0.6, 0, p[1] - 0.7); }), 'rgba(0,16,30,.4)'); Y.draw(g, o); }
      poly(g, [q(-60, 0.5, 31), q(60, 0.5, 31), q(60, 0.5, 32.8), q(-60, 0.5, 32.8)], '#8c9794'); poly(g, [q(-60, 0, 31), q(60, 0, 31), q(60, 0.5, 31), q(-60, 0.5, 31)], '#42565f');
    }
    function bollard(g, cam, x, z) {
      var p = cam(x, QH, z), s = p[2];
      g.fillStyle = 'rgba(8,16,24,.35)'; g.beginPath(); g.ellipse(p[0] + 0.22 * s, p[1] + 0.03 * s, 0.42 * s, 0.16 * s, 0, 0, 7); g.fill();
      var b = g.createLinearGradient(p[0] - 0.2 * s, 0, p[0] + 0.2 * s, 0); b.addColorStop(0, '#6f8391'); b.addColorStop(0.35, '#3a4c58'); b.addColorStop(1, '#16222b');
      g.fillStyle = b; g.beginPath(); g.moveTo(p[0] - 0.17 * s, p[1]); g.lineTo(p[0] - 0.13 * s, p[1] - 0.42 * s); g.lineTo(p[0] + 0.13 * s, p[1] - 0.42 * s); g.lineTo(p[0] + 0.17 * s, p[1]); g.ellipse(p[0], p[1], 0.17 * s, 0.07 * s, 0, 0, PI); g.fill();
      g.fillStyle = b; g.beginPath(); g.ellipse(p[0], p[1] - 0.44 * s, 0.27 * s, 0.12 * s, 0, 0, 7); g.fill(); g.fillStyle = '#7f95a3'; g.beginPath(); g.ellipse(p[0] - 0.03 * s, p[1] - 0.47 * s, 0.22 * s, 0.08 * s, 0, 0, 7); g.fill();
    }
    function rope(g, pts, s, w) { D.path(g, pts); g.strokeStyle = 'rgba(8,18,28,.6)'; g.lineWidth = Math.max(2.4, (w || 0.1) * 1.6 * s); g.stroke(); D.path(g, pts); g.strokeStyle = '#f4e6c2'; g.lineWidth = Math.max(1.5, (w || 0.1) * s); g.stroke(); }
    function curve(cam, a, b, sag) { var P = [], i; for (i = 0; i <= 14; i++) { var u = i / 14; P.push(cam(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u)); } return P; }
    /* a fender: a soft cylinder with dark ends, hanging from the guard rail */
    function fender(g, cam, p, x, i, sway) {
      var w = at(p, x, half(x) + R), t = at(p, x, half(x) * 0.97), c = cam(w[0] + sway, 0.78, w[1]), top = cam(t[0], 1.72 + 0.1 * clamp((x - 3) / 2), t[1]), s = c[2], r = 0.19 * s, h = 0.42 * s;
      g.strokeStyle = '#eef3f6'; g.lineWidth = Math.max(1, 0.035 * s); D.path(g, [top, [c[0], c[1] - h - 0.08 * s]]); g.stroke();
      var k = g.createLinearGradient(c[0] - r, 0, c[0] + r, 0); k.addColorStop(0, '#ffb27a'); k.addColorStop(0.35, '#f2863a'); k.addColorStop(1, '#a9470f');
      g.fillStyle = 'rgba(4,16,28,.35)'; g.beginPath(); g.ellipse(c[0] + 0.1 * s, c[1] + 0.03 * s, r, h, 0, 0, 7); g.fill();
      g.fillStyle = k; g.beginPath(); g.moveTo(c[0] - r, c[1] - h * 0.62); g.quadraticCurveTo(c[0] - r, c[1] - h, c[0], c[1] - h); g.quadraticCurveTo(c[0] + r, c[1] - h, c[0] + r, c[1] - h * 0.62); g.lineTo(c[0] + r, c[1] + h * 0.62); g.quadraticCurveTo(c[0] + r, c[1] + h, c[0], c[1] + h); g.quadraticCurveTo(c[0] - r, c[1] + h, c[0] - r, c[1] + h * 0.62); g.closePath(); g.fill();
      g.fillStyle = '#1f3d5c'; [-1, 1].forEach(function (d) { g.beginPath(); g.ellipse(c[0], c[1] + d * h * 0.9, r * 0.52, h * 0.14, 0, 0, 7); g.fill(); });
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, 0.04 * s); D.path(g, [[c[0] - r * 0.45, c[1] - h * 0.55], [c[0] - r * 0.45, c[1] + h * 0.5]]); g.stroke();
    }
    /* neighbours, quay and its fittings: in front of the boat, painted once */
    function paintFront(g, cam) {
      var q = function (x, z, y) { return cam(x, y == null ? QH : y, z); }, X = 34, i, x;
      [-12.9, 12.9].forEach(function (nx, n) {
        var o = { cam: cam, pos: [nx, 0, 2.1], hdg: PI / 2, sails: 'down', lod: D.lite ? 1 : 2, scale: 1, tint: [0.84, 0.9, 0.96] }, p = { a: 0, x: nx, z: 2.1 };
        poly(g, Y.outline(o).map(function (v) { return cam(v[0] + 0.7, 0, v[1] + 0.6); }), 'rgba(0,14,26,.42)'); Y.draw(g, o); [3.4, 0.2, -3.2].forEach(function (f, k) { fender(g, cam, p, f, k, 0); });
      });
      poly(g, [q(-X, 0, 0), q(X, 0, 0), q(X, 0.75, 0), q(-X, 0.75, 0)], 'rgba(0,14,26,.4)');
      var top = g.createLinearGradient(0, q(0, 0)[1], 0, q(0, -15)[1]); top.addColorStop(0, '#9aa6a6'); top.addColorStop(0.5, '#73828a'); top.addColorStop(1, '#46555f');
      poly(g, [q(-X, 0), q(X, 0), q(X, -26), q(-X, -26)], top);
      /* slabs, their joints, wear */
      for (i = 0; i < 90; i++) { x = -X + Math.floor(rnd(i, 11) * 34) * 2; var r = -1 - Math.floor(rnd(i, 12) * 7) * 2; poly(g, [q(x, r), q(x + 2, r), q(x + 2, r - 2), q(x, r - 2)], rnd(i, 13) > 0.5 ? 'rgba(255,255,255,.045)' : 'rgba(0,20,34,.06)'); }
      g.strokeStyle = 'rgba(20,38,50,.3)'; g.lineWidth = 1; for (x = -X; x <= X; x += 2) { D.path(g, [q(x, -1), q(x, -26)]); g.stroke(); } for (i = -3; i > -20; i -= 2) { D.path(g, [q(-X, i), q(X, i)]); g.stroke(); }
      /* coping stone and its light edge */
      poly(g, [q(-X, 0), q(X, 0), q(X, -1), q(-X, -1)], '#c3cbc6'); g.strokeStyle = 'rgba(40,60,70,.35)'; for (x = -X; x <= X; x += 3) { D.path(g, [q(x, 0), q(x, -1)]); g.stroke(); } D.path(g, [q(-X, -1), q(X, -1)]); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; D.path(g, [q(-X, 0), q(X, 0)]); g.stroke();
      [-18.6, -7.5, BOL[0], 7.4, 18.4].forEach(function (b) { bollard(g, cam, b, BOL[1]); });
      [[-12.9, 3.5, -7.5], [-12.9, -4.4, -18.6], [12.9, 3.5, 18.4], [12.9, -4.4, 7.4]].forEach(function (m) { var a = [m[0] + m[1], 1.3, 2.1 - half(m[1])], b = [m[2], QH + 0.36, BOL[1]]; rope(g, curve(cam, a, b, 0.18), cam(b[0], b[1], b[2])[2], 0.075); });
      /* a coil of rope and a power post */
      var c = q(2.6, -2.2), s = c[2]; g.strokeStyle = '#e3d3a8'; g.lineWidth = Math.max(1.4, 0.09 * s); for (i = 3; i > 0; i--) { g.beginPath(); g.ellipse(c[0], c[1] - (3 - i) * 0.03 * s, 0.17 * i * s, 0.075 * i * s, 0, 0, 7); g.stroke(); }
D.prism(g, cam, [[-5.8, -2.5], [-5.8, -2.1], [-5.4, -2.1], [-5.4, -2.5]].reverse(), QH, QH + 1.1, [206, 218, 226], [240, 246, 250]);
      var l = cam(-5.6, QH + 0.95, -2.5), gl = g.createRadialGradient(l[0], l[1], 0, l[0], l[1], 0.9 * l[2]); gl.addColorStop(0, 'rgba(255,232,170,.8)'); gl.addColorStop(1, 'rgba(255,214,120,0)'); g.fillStyle = gl; g.beginPath(); g.arc(l[0], l[1], 0.9 * l[2], 0, 7); g.fill();
    }

    function paint(T, t) {
      if (!cv.fit()) return;
      var g = cv.ctx, W = cv.w, H = cv.h, narrow = W < 480, i, p = pose(T);
      var cam = D.camera({ tx: narrow ? -1.2 : -1.5, ty: 0.6, tz: 2.6, el: 0.44, az: 0.12, dist: 58, f: 58 * W / (narrow ? 17.5 : 20.5), cx: W / 2, cy: H * (narrow ? 0.8 : 0.82) });
      var k = [W, H, cv.k, D.lite].join();
      if (key !== k) { key = k; sprite = {}; paintBack(layer(back, W, H, cv.k), cam, W, H); paintFront(layer(front, W, H, cv.k), cam); }
      g.drawImage(back, 0, 0, W, H); g.lineCap = g.lineJoin = 'round';
      /* small harbour ripples, drifting with the wind towards the quay */
      for (i = 0; i < (D.lite ? 60 : 150); i++) {
        var z = 29 - ((i * 1.37 + t * 0.55) % 28), x = rnd(i, 21) * 46 - 25, b = 0.5 + 0.5 * Math.sin(t * 1.5 + i * 2.3), a0 = cam(x - 0.7, 0, z), a1 = cam(x, 0.16 * b, z), a2 = cam(x + 0.7, 0, z);
        g.strokeStyle = 'rgba(178,224,250,' + (0.05 + 0.2 * b).toFixed(3) + ')'; g.lineWidth = Math.max(0.6, a1[2] * 0.045); g.beginPath(); g.moveTo(a0[0], a0[1]); g.quadraticCurveTo(a1[0], a1[1], a2[0], a2[1]); g.stroke();
      }
      /* gusts over the water, blowing the boat on to the quay */
      for (i = 0; i < 13; i++) { var u = (rnd(i, 31) + t * (0.16 + 0.07 * rnd(i, 32))) % 1, wx = -14 + 25 * rnd(i, 33), wz = 25 - 23 * u, al = Math.min(1, u * 5, (1 - u) * 5) * 0.5, A = cam(wx, 1.6, wz + 3.2), B = cam(wx, 1.6, wz), wg = g.createLinearGradient(A[0], A[1], B[0], B[1]); wg.addColorStop(0, 'rgba(255,255,255,0)'); wg.addColorStop(1, 'rgba(255,255,255,' + al.toFixed(2) + ')'); g.strokeStyle = wg; g.lineWidth = 2; D.path(g, [A, B]); g.stroke(); }
      /* propeller wash: each puff keeps the place and the direction it had when it left */
      for (i = 0; i < (D.lite ? 40 : 96); i++) {
        var age = ((i * 0.6180339) % 1 + t * 0.42) % 1 * 2.4, te = T - age; if (te < 0) continue;
        var ahead = te > 3 && te < 10, astern = te > 12.7; if (!ahead && !astern) continue;
        var pe = pose(te), side = rnd(i, 41) - 0.5, o0 = at(pe, astern ? -4.3 : -4.7, side * (astern ? 4.4 : 0.9)), th = pe.a + (ahead ? 0.55 : 0), v = ahead ? -1.7 : 1.5;
        var ps = [o0[0] + Math.cos(th) * v * age, o0[1] - Math.sin(th) * v * age + side * age * 0.8], c0 = cam(ps[0], 0.02, ps[1]), rr = (0.16 + age * 0.3) * c0[2];
        if (ps[1] < 0.2) continue;
        g.fillStyle = 'rgba(226,244,252,' + (0.34 * (1 - age / 2.4)).toFixed(3) + ')'; g.beginPath(); g.ellipse(c0[0], c0[1], rr, rr * 0.45, 0, 0, 7); g.fill();
      }
      /* wind arrow, lying on the water and pointing at the quay */
      var wa = narrow ? 6.6 : 8.3, z1 = 15.2, z0 = 10.4, q = function (x, z) { return cam(x, 0.05, z); };
      poly(g, [q(wa - 0.32, z1), q(wa + 0.32, z1), q(wa + 0.32, z0 + 1.7), q(wa + 1, z0 + 1.7), q(wa, z0), q(wa - 1, z0 + 1.7), q(wa - 0.32, z0 + 1.7)], 'rgba(79,179,232,.95)');
      var wt = q(wa + (narrow ? 1 : 1.5), z1 + 0.5); g.font = '800 ' + (narrow ? 14 : 17) + 'px Manrope,system-ui,sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(5,28,46,.75)'; g.strokeText(el.getAttribute('data-wind'), wt[0], wt[1]); g.fillStyle = '#e9f7ff'; g.fillText(el.getAttribute('data-wind'), wt[0], wt[1]); g.textAlign = 'left';
      /* the boat, its shadow, its fenders */
      var boat = { cam: cam, pos: [p.x, 0.02 * Math.sin(t * 1.3), p.z], hdg: PI / 2 + p.a, sails: 'down', lod: D.lite ? 1 : 2, scale: 1, heel: 0, key: Math.round(p.a * 260) };
      poly(g, Y.outline(boat).map(function (v) { return cam(v[0] + 0.7, 0, v[1] + 0.7); }), 'rgba(0,14,26,.42)');
      Y.cached(g, sprite, boat, cv.k);
      FENDERS.forEach(function (f, n) { fender(g, cam, p, f, n, n ? 0.03 * Math.sin(t * 1.6 + n) : 0); });
      g.drawImage(front, 0, 0, W, H);
      /* the spring: made fast to a cleat on the foredeck, led over the rail, down to a bollard further aft on the quay */
      var c2 = at(p, CLEAT[0], CLEAT[2]), l2 = at(p, LEAD[0], LEAD[2]), C = cam(c2[0], CLEAT[1], c2[1]), s = C[2], gone = ramp(T, 10.3, 12.2);
      var h1 = at(p, CLEAT[0] + 0.24, CLEAT[2]), h2 = at(p, CLEAT[0] - 0.24, CLEAT[2]), H1 = cam(h1[0], CLEAT[1] + 0.13, h1[1]), H2 = cam(h2[0], CLEAT[1] + 0.13, h2[1]);
      g.strokeStyle = 'rgba(8,20,32,.55)'; g.lineWidth = Math.max(3, 0.17 * s); D.path(g, [H1, H2]); g.stroke();
      g.strokeStyle = '#dfe8ee'; g.lineWidth = Math.max(1.8, 0.1 * s); D.path(g, [[C[0], C[1] + 0.03 * s], [(H1[0] + H2[0]) / 2, (H1[1] + H2[1]) / 2]]); g.stroke(); D.path(g, [H1, H2]); g.stroke();
      if (gone < 1) {
        var foot = [BOL[0] + (l2[0] - BOL[0]) * gone, QH + 0.34 + (0.75 - QH - 0.34) * Math.sin(gone * PI / 2), BOL[1] + (l2[1] - 0.3 - BOL[1]) * gone], tight = ramp(T, 2.8, 3.8) * (1 - ramp(T, 9.8, 10.3));
        var line = [[C[0], C[1] - 0.05 * s]].concat(curve(cam, [l2[0], LEAD[1], l2[1]], foot, 0.05 + 0.32 * (1 - tight) * (1 - gone)));
        rope(g, line, s, 0.1);
        g.strokeStyle = '#f4e6c2'; g.lineWidth = Math.max(1.4, 0.085 * s); D.path(g, [H1, [C[0], C[1] - 0.02 * s], H2]); g.stroke();
        if (gone < 0.04) { var bb = cam(BOL[0], QH + 0.2, BOL[1]); g.beginPath(); g.ellipse(bb[0], bb[1], 0.19 * bb[2], 0.09 * bb[2], 0, 0, 7); g.stroke(); }
      }
      /* the picture fades between two turns */
      var f = D.REDUCE ? 0 : Math.max(ramp(T, CYCLE - 0.7, CYCLE - 0.05), 1 - ramp(T, 0, 0.6)); if (f > 0) { g.fillStyle = 'rgba(7,28,46,' + f.toFixed(3) + ')'; g.fillRect(0, 0, W, H); }
    }
    function step(T) {
      var n = 0, i; for (i = 0; i < 4; i++) if (T >= START[i]) n = i;
      if (n !== shown) { shown = n; label.textContent = hud.getAttribute('data-s' + (n + 1)); nb.textContent = n + 1; btns.forEach(function (b, j) { b.setAttribute('aria-pressed', String(j === n)); }); }
      var h = ramp(T, 2.8, 3.6) * (1 - ramp(T, 10, 10.8));
      wheel.setAttribute('transform', 'rotate(' + (h * 200).toFixed(1) + ')'); rudder.setAttribute('transform', 'rotate(' + (-h * 34).toFixed(1) + ')');
    }
    btns.forEach(function (b, i) { b.addEventListener('click', function () { off = START[i] + (i ? 0 : 0.6) - (api.t || 0); drawn = -9; if (D.REDUCE) { off = [1, 8.6, 10.2, 17][i] - api.still; } api.draw(D.REDUCE ? api.still : api.t || 0); }); });
    api = {
      still: 8.6,
      draw: function (t) {
        this.t = t; if (t >= drawn && t - drawn < 0.03) return;
        drawn = t; var T = ((t + off) % CYCLE + CYCLE) % CYCLE; paint(T, t); step(T);
      }
    };
    window.addEventListener('resize', function () { drawn = -9; if (api.t != null) api.draw(api.t); });
    return api;
  };
})();
