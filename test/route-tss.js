/* Rails : la route ne remonte jamais une voie à contresens et ne coupe le dispositif qu'à peu près à angle droit (dispositif fictif). */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'www', 'index.html'), 'utf8');
const a = src.indexOf('/*ROUTER-START*/'), b = src.indexOf('/*ROUTER-END*/'); assert(a > 0 && b > a);
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const hav = (p, q) => { const s = Math.sin((q.lat - p.lat) * D2R / 2) ** 2 + Math.cos(p.lat * D2R) * Math.cos(q.lat * D2R) * Math.sin((q.lon - p.lon) * D2R / 2) ** 2; return 3440.065 * 2 * Math.asin(Math.sqrt(s)); };
const bearing = (p, q) => (Math.atan2(Math.sin((q.lon - p.lon) * D2R) * Math.cos(q.lat * D2R), Math.cos(p.lat * D2R) * Math.sin(q.lat * D2R) - Math.sin(p.lat * D2R) * Math.cos(q.lat * D2R) * Math.cos((q.lon - p.lon) * D2R)) * R2D + 360) % 360;
const boat = (V, h) => ({ stw: V, tws: 12, twa: 90, motor: false });
// vrai modèle du bateau, pour le moteur face au vent
const bloc = (deb, fin) => src.slice(src.indexOf(deb), src.indexOf(fin, src.indexOf(deb)));
const real = new Function('D2R', 'R2D', 'angDiff', 'sailSpeed', bloc('function boat(V,hdg,s,o){', '/* Masque terre') + ';return boat')(D2R, R2D, (a, b) => ((a - b + 540) % 360) - 180, (V, w, twa) => Math.abs(twa) < 40 ? 0 : V * 0.8);
const api = new Function('D2R', 'R2D', 'hav', 'bearing', 'boat', src.slice(a, b) + ';return{rtMarkZones,rtMarkHit,rtMarkBlocker,rtTssBuild,rtTssBlocker,rtTssTouches,routeLeg,rtDiff,rtTssAt}')(D2R, R2D, hav, bearing, boat);
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
// dispositif ouest-est autour de 51° N : voie vers l'est au sud (51.00), zone au milieu (51.02-51.04), voie vers l'ouest au nord (51.06)
const L = (lat, x0, x1) => [{ lat, lon: x0 }, { lat, lon: x1 }];
const T = api.rtTssBuild([{ type: 'lane', pts: L(51.00, 1, 3) }, { type: 'lane', pts: L(51.06, 3, 1) },
  { type: 'zone', closed: true, pts: [{ lat: 51.02, lon: 1 }, { lat: 51.02, lon: 3 }, { lat: 51.04, lon: 3 }, { lat: 51.04, lon: 1 }, { lat: 51.02, lon: 1 }] }]);
assert.strictEqual(api.rtTssAt(T, { lat: 51.00, lon: 2 }, 90), ''); assert.strictEqual(api.rtTssAt(T, { lat: 51.00, lon: 2 }, 270), 'sens'); assert.strictEqual(api.rtTssAt(T, { lat: 51.00, lon: 2 }, 45), 'sens');
assert.strictEqual(api.rtTssAt(T, { lat: 51.00, lon: 2 }, 0), ''); assert.strictEqual(api.rtTssAt(T, { lat: 51.03, lon: 2 }, 90), 'zone'); assert.strictEqual(api.rtTssAt(T, { lat: 51.03, lon: 2 }, 5), ''); ok('voie, contresens, biais, traversée et zone reconnus');
const smp = () => ({ tws: 12, wdir: 200 });
const check = (A, B, name) => {
  const free = api.routeLeg(A, B, 0, 6, smp, {}), p = api.routeLeg(A, B, 0, 6, smp, { tss: api.rtTssBlocker(T, [A, B]) });
  assert(p, name + ' : pas de route');
  for (let i = 1; i < p.length; i++) { const s = p[i - 1], e = p[i], h = e.hdg;
    for (let k = 1; k <= 10; k++) { const q = { lat: s.lat + (e.lat - s.lat) * k / 10, lon: s.lon + (e.lon - s.lon) * k / 10 }; if (hav(q, A) < 0.5 || hav(q, B) < 0.5) continue; assert.strictEqual(api.rtTssAt(T, q, h), '', name + ' cap ' + h.toFixed(0) + ' à ' + q.lat.toFixed(3) + ',' + q.lon.toFixed(3)); } }
  ok(name + ' : ' + ((p[p.length - 1].t) / 3600000).toFixed(2) + ' h contre ' + (free[free.length - 1].t / 3600000).toFixed(2) + ' h sans la règle');
};
check({ lat: 50.90, lon: 1.4 }, { lat: 51.16, lon: 2.6 }, 'traversée en biais du sud au nord');
check({ lat: 50.93, lon: 2.7 }, { lat: 50.93, lon: 1.3 }, 'retour vers l\'ouest au sud du dispositif');
// traversée d'une traite : un seul cap entre l'entrée et la sortie, à angle droit (8° près), y compris avec du courant
for (const cu of [0, 1.5]) { const sc = () => ({ tws: 12, wdir: 200, cu, cv: 0 }), A = { lat: 50.90, lon: 1.4 }, B = { lat: 51.16, lon: 2.6 }, p = api.routeLeg(A, B, 0, 6, sc, { tss: api.rtTssBlocker(T, [A, B]) }), caps = new Set(); assert(p, 'route avec courant');
  for (let i = 1; i < p.length; i++) for (let k = 1; k < 20; k++) { const s = p[i - 1], e = p[i], q = { lat: s.lat + (e.lat - s.lat) * k / 20, lon: s.lon + (e.lon - s.lon) * k / 20 }; if (q.lat < 50.985 || q.lat > 51.075 || q.lon > 2.95 || q.lon < 1.05) continue; if (Math.abs(Math.min(api.rtDiff(e.hdg, 0), api.rtDiff(e.hdg, 180))) < 60) caps.add(Math.round(e.hdg)); }
  assert(caps.size === 1 && Math.min(...[...caps].map(h => Math.min(api.rtDiff(h, 0), api.rtDiff(h, 180)))) <= 8, 'caps dans le rail : ' + [...caps]); ok('rail coupé d\'une traite au cap ' + [...caps] + '° (courant ' + cu + ' nd)'); }
// départ et arrivée confondus, et trajet impossible : réponse immédiate
{ const A = { lat: 51.5, lon: 2 }, z = api.routeLeg(A, { ...A }, 0, 6, smp, {}); assert(z && z.length === 2); const t = Date.now(), n = api.routeLeg(A, { lat: 52.4, lon: 2 }, 0, 6, smp, { blocked: (a, b) => (a.lat < 51.9) !== (b.lat < 51.9) }); assert(n === null && Date.now() - t < 8000, 'passage fermé : ' + (Date.now() - t) + ' ms'); ok('tronçon nul accepté, passage fermé abandonné en ' + (Date.now() - t) + ' ms'); }
// balisage : une cardinale nord sur la route directe, un chenal d'une paire de latérales
const Z = api.rtMarkZones([{ type: 'north', lat: 51.5, lon: 2 }, { type: 'port', lat: 51.6, lon: 2.000 }, { type: 'stbd', lat: 51.6, lon: 2.006 }]);
assert.strictEqual(Z.length, 3); const bk = api.rtMarkBlocker(Z, []);
assert(bk({ lat: 51.498, lon: 1.98 }, { lat: 51.498, lon: 2.02 }), 'sud d\'une cardinale nord'); assert(!bk({ lat: 51.502, lon: 1.98 }, { lat: 51.502, lon: 2.02 }), 'nord d\'une cardinale nord');
assert(bk({ lat: 51.59, lon: 1.999 }, { lat: 51.61, lon: 1.999 }), 'hors chenal côté ouest'); assert(!bk({ lat: 51.59, lon: 2.003 }, { lat: 51.61, lon: 2.003 }), 'dans le chenal'); ok('cardinale : passage du bon côté ; chenal : pas juste à l\'extérieur');
const A = { lat: 51.498, lon: 1.85 }, B = { lat: 51.498, lon: 2.15 }, pm = api.routeLeg(A, B, 0, 6, () => ({ tws: 12, wdir: 0 }), { blocked: api.rtMarkBlocker(Z, [A, B]) });
assert(pm, 'route autour de la cardinale'); for (let i = 1; i < pm.length; i++) assert(!api.rtMarkBlocker(Z, [A, B])(pm[i - 1], pm[i])); ok('la route contourne la cardinale du bon côté');
// moteur quand la voile n'avance pas
assert.strictEqual(real(6, 0, { tws: 14, wdir: 0 }, {}).motor, false); const m = real(6, 0, { tws: 14, wdir: 0 }, { motorUp: true }); assert(m.motor && m.stw === 4.5);
assert.strictEqual(real(6, 90, { tws: 14, wdir: 0 }, { motorUp: true }).motor, false); ok('face au vent : au moteur ; vent de travers : à la voile');
// éoliennes : un champ au milieu de la route est contourné
const champ = []; for (let la = 51.47; la <= 51.531; la += 0.008) for (let lo = 1.98; lo <= 2.021; lo += 0.012) champ.push({ type: 'wind', lat: la, lon: lo });
const E = api.rtMarkZones(champ), eb = api.rtMarkBlocker(E, []), pe = api.routeLeg({ lat: 51.5, lon: 1.85 }, { lat: 51.5, lon: 2.15 }, 0, 6, () => ({ tws: 12, wdir: 0 }), { blocked: eb });
assert(E.length === champ.length && pe, 'route autour du parc'); for (let i = 1; i < pe.length; i++) assert(!eb(pe[i - 1], pe[i])); ok('le parc éolien est contourné');
// danger isolé : la route passe au large
const dg = api.rtMarkBlocker(api.rtMarkZones([{ type: 'danger', lat: 51.7, lon: 2 }]), []);
assert(dg({ lat: 51.7015, lon: 1.98 }, { lat: 51.7015, lon: 2.02 }), 'à moins de 0,15 NM du danger'); assert(!dg({ lat: 51.704, lon: 1.98 }, { lat: 51.704, lon: 2.02 }), 'au large du danger'); ok('danger isolé : marge de 0,15 NM');
console.log('OK route-tss : ' + n + ' vérifications');
