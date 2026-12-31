'use strict';
/* Chemin et dispositifs de séparation (COLREG, règle 10), hors réseau et sans carte réelle : une zone de séparation n'est jamais longée, une voie n'est coupée qu'à angle droit,
   la zone côtière est préférée, et une zone d'exercice militaire à éviter ne pousse pas la route dans le dispositif ni sur un haut-fond (cas Zélande → Brême du 29/12/2026, au large de Texel). */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'www', 'index.html'), 'utf8');
const pre = eval(fs.readFileSync(path.join(__dirname, 'route-mask.js'), 'utf8').match(/const pre = ('.*?');\n/s)[1]);
const opt = n => 'typeof ' + n + '==="function"?' + n + ':null', dc = /\nfunction rtDansCadre\([\s\S]*?\n}\n/.exec(src);
const F = new Function(pre + src.slice(src.indexOf('/*ROUTER-START*/'), src.indexOf('/*ROUTER-END*/')) + (dc ? dc[0] : '') + ';return{rtAStar,rtEcart,rtMaskBuild,rtSectionsRails,rtTssBuild,rtRailsGrille,rtTssControle,rtDiff,rtCheminMil:' + opt('rtCheminMil') + ',rtDansCadre:' + opt('rtDansCadre') + '}')();
let n = 0, ko = 0; const ok = (c, m) => { if (c) { n++; console.log('  ✓ ' + m); } else { ko++; console.log('  ✗ ' + m); } };
/* mer de 60 × 48 NM, côte à l'est. Dispositif coudé comme celui de Texel : voie vers le NE à l'est, zone de séparation, voie vers le SO à l'ouest */
const k = Math.cos(53 * Math.PI / 180), dLa = .0025, dLo = dLa / k, rows = 401, cols = 321, G = { bb: { s: 52.5, n: 53.5, w: 3.6, e: 3.6 + 320 * dLo }, rows, cols, dLa, dLo, cellNM: .15, v: new Float32Array(rows * cols).fill(-25), land: null };
const cote = la => 4.62 + (la - 52.5) * .25; for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) if (3.6 + j * dLo > cote(52.5 + i * dLa)) G.v[i * cols + j] = 5;
const axe = [[52.72, 4.02], [52.9, 4.17], [53.12, 4.30], [53.3, 4.52]], dec = d => axe.map(([la, lo]) => ({ lat: la - d * .35 / 60, lon: lo + d / 60 / k }));
const zone = [...dec(1), ...dec(-1).reverse()]; zone.push(zone[0]);
const T = F.rtTssBuild([{ type: 'lane', pts: dec(2.5) }, { type: 'lane', pts: dec(-2.5).reverse() }, { type: 'zone', closed: true, pts: zone }, { type: 'boundary', pts: dec(4) }, { type: 'boundary', pts: dec(-4) }]);
const M = F.rtMaskBuild(G, { avoidLand: true, minDepth: 2.8 }), E = F.rtEcart(M), N = rows * cols, RA = F.rtRailsGrille(M, T), maille = (la, lo) => Math.round((la - G.bb.s) / dLa) * cols + Math.round((lo - G.bb.w) / dLo);
const long = p => p.reduce((s, q, i) => i ? s + Math.hypot(q.lat - p[i - 1].lat, (q.lon - p[i - 1].lon) * k) * 60 : 0, 0);
const W0 = () => ({ ch: new Uint8Array(N), pen: new Uint8Array(N), rail: RA });
const trace = (c, A, B, W) => { const p = F.rtSectionsRails(M, E, c, A, B, W).flatMap(s => s.pts).map((q, i) => ({ ...q, t: i })), r = F.rtTssControle(T, p); return { p, r, nm: long(p), mal: r.filter(x => x.k === 'biais' || x.k === 'zone' || x.k === 'sens'), suit: r.filter(x => x.k === 'suit').reduce((a, x) => a + x.nm, 0) }; };
const va = (A, B, W = W0()) => trace(F.rtAStar(G, M, E, 2.8, A, B, W), A, B, W), dit = o => o.nm.toFixed(1) + ' NM ; ' + (o.r.map(x => x.k + ' ' + x.nm.toFixed(1) + ' NM ' + x.an + '°').join(', ') || 'hors du dispositif');
const P = (lat, lon) => ({ lat, lon });
let o = va(P(52.55, 4.2), P(53.45, 4.72)); ok(!o.r.length, 'le long de la côte : zone côtière, ' + dit(o));
for (const [nom, A, B] of [['d’est en ouest', P(52.95, 4.55), P(53.05, 3.8)], ['d’ouest en est', P(52.95, 3.75), P(53.1, 4.6)], ['en diagonale vers le nord-est', P(52.75, 3.75), P(53.28, 4.72)], ['en diagonale vers le sud-ouest', P(53.3, 4.72), P(52.75, 3.75)], ['presque dans l’axe', P(52.62, 3.8), P(53.4, 4.72)]]) {
  o = va(A, B); ok(!o.mal.length && o.r.every(x => x.k !== 'coupe' || x.an <= 15), 'traversée ' + nom + ' : ' + dit(o)); }
{ const A = P(52.62, 3.8), B = P(53.4, 4.72); for (const [x, y, m] of [[A, P(53.01, 4.24), 'arrivée dans la zone'], [P(52.8, 4.164), P(53.2, 4.72), 'départ dans une voie']]) { const q = va(x, y); ok(!q.mal.length, m + ' : ' + dit(q)); } }
/* la zone militaire borde le dispositif des deux côtés : il faut la traverser, ou suivre la voie */
{ const mil = [], W = W0(); for (let i = 0; i < rows; i++) { const la = 52.5 + i * dLa; if (la < 52.75 || la > 53.15) continue; for (let j = 0; j < cols; j++) { const q = i * cols + j; if (RA.r[q] !== 1 && RA.r[q] !== 2) mil.push(q); } }
  const A = P(52.55, 4.2), B = P(53.45, 4.72), regle = x => { for (const q of mil) W.pen[q] = [40, 1.5, 0][x]; }, cherche = () => F.rtAStar(G, M, E, 2.8, A, B, W); let c;
  if (F.rtCheminMil) c = F.rtCheminMil(M, W, cherche, regle).c; else { regle(0); c = cherche(); }
  o = trace(c, A, B, W); const s = new Set(mil); ok(!o.mal.length && o.suit < 1 && c.some(q => s.has(q)), 'zone militaire à éviter : traversée plutôt que le dispositif, ' + dit(o));
  /* une petite zone militaire au large de tout reste contournée */
  const m2 = mil.filter(q => { const la = 52.5 + Math.floor(q / cols) * dLa, lo = 3.6 + (q % cols) * dLo; return la > 52.9 && la < 52.96 && lo > 4.4 && lo < 4.5; }), W2 = W0(), t = new Set(m2);
  if (F.rtCheminMil) { const z = F.rtCheminMil(M, W2, () => F.rtAStar(G, M, E, 2.8, A, B, W2), x => { for (const q of m2) W2.pen[q] = [40, 1.5, 0][x]; }); ok(m2.length > 50 && z.niv === 0 && !z.c.some(q => t.has(q)), 'zone militaire contournable : évitée comme avant'); } }
/* zone militaire qui ferme aussi la voie proche de la côte : le contournement couperait le dispositif deux fois, même à angle droit ; la zone d'exercice est traversée */
{ const W = W0(), mil = []; for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const q = i * cols + j, la = 52.5 + i * dLa, lo = 3.6 + j * dLo; if (la > 52.95 && la < 53.05 && lo > 4.1 && !M.bad[q]) mil.push(q); }
  const A = P(52.92, 4.42), B = P(53.08, 4.5), s = new Set(mil), cherche = () => F.rtAStar(G, M, E, 2.8, A, B, W), regle = x => { for (const q of mil) W.pen[q] = [40, 1.5, 0][x]; }; regle(0);
  const c = F.rtCheminMil ? F.rtCheminMil(M, W, cherche, regle).c : cherche(); o = trace(c, A, B, W); ok(!o.r.length && c.some(q => s.has(q)), 'zone militaire jusque dans le dispositif : traversée sans y entrer, ' + dit(o)); }
/* une longue voie dont le point de rangement est hors du cadre reste connue ; la même, lue dans deux cartes, ne compte qu'une fois */
{ const l = { y: 'lane', p: [[51.9, 2.9], [53.4, 4.4]], c: 0 }, K = [l, { ...l, p: l.p.slice() }, { y: 'lane', p: [[55, 7], [56, 7]], c: 0 }, { y: 'm', m: 'port', p: [[54.5, 3]] }], q = F.rtDansCadre && F.rtDansCadre(K, { s: 52.9, n: 53.5, w: 3.6, e: 4.6 }); ok(!!q && q.length === 1 && q[0] === l, 'rail lu par son tracé, une seule fois'); }
console.log(ko ? 'ÉCHEC : ' + ko + ' sur ' + (n + ko) : n + ' vérifications réussies'); process.exit(ko ? 1 : 0);
