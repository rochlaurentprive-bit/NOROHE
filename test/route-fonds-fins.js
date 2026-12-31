'use strict';
/* Relecture des fonds à maille fine : elle doit trouver le même banc à l'est et à l'ouest de Greenwich, au nord et au sud (défaut trouvé par la relecture du 28/12/2026). */
const fs = require('fs'), path = require('path'), assert = require('assert');
const s = fs.readFileSync(path.join(__dirname, '..', 'www', 'index.html'), 'utf8');
const a = s.indexOf('const RTF={'), b = s.indexOf('/* Sortie ou entrée de port', a); assert(a > 0 && b > a);
const hav = (p, q) => { const R = Math.PI / 180, x = Math.sin((q.lat - p.lat) * R / 2) ** 2 + Math.cos(p.lat * R) * Math.cos(q.lat * R) * Math.sin((q.lon - p.lon) * R / 2) ** 2; return 2 * 3440.065 * Math.asin(Math.sqrt(x)); };
(async () => {
  let n = 0;
  for (const [la, lo] of [[51.5, 3.4], [48.4, -4.6], [43.4, -8.3], [-33.9, 18.3], [-34.8, -56.2], [0.02, -0.02]]) {
    /* 10 m partout, banc de 1 m de 300 m autour du milieu */
    const MBT = { sign: () => la + ',' + lo, sondesIn: async T => { for (let i = 0; i < T.rows; i++) for (let j = 0; j < T.cols; j++) { const p = { lat: T.bb.s + i * T.dLa, lon: T.bb.w + j * T.dLo }; T.land[i * T.cols + j] = 0; T.v[i * T.cols + j] = hav(p, { lat: la, lon: lo }) < .16 ? -1 : -10; } } };
    const { rtFondsFins, rtPeuFins } = new Function('MBT', 'hav', 'D2R', s.slice(a, b) + ';return{rtFondsFins,rtPeuFins}')(MBT, hav, Math.PI / 180);
    const P = [{ lat: la - .06, lon: lo - .06 }, { lat: la + .06, lon: lo + .06 }], f = await rtFondsFins([P]);
    assert(Math.abs(f(la, lo) - 1) < 1e-6, `banc non lu en ${la}, ${lo} : ${f(la, lo)}`); assert(Math.abs(f(P[0].lat, P[0].lon) - 10) < 1e-6);
    assert(rtPeuFins(f, P, 2.8, P).length > 5, `fond insuffisant non signalé en ${la}, ${lo}`); n++; console.log(`  ✓ ${la}, ${lo} : banc lu et signalé`);
  }
  console.log(n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC : ' + e.message); process.exit(1); });
