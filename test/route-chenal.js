'use strict';
/* Chenaux balisés et distance à la côte (fonctions pures du routage). */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'www', 'index.html'), 'utf8');
const pre = eval(fs.readFileSync(path.join(__dirname, 'route-mask.js'), 'utf8').match(/const pre = ('.*?');\n/s)[1]);
const F = new Function(pre + src.slice(src.indexOf('/*ROUTER-START*/'), src.indexOf('/*ROUTER-END*/')) + ';return{rtChenaux,rtAttrait,rtAStar,rtEcart,rtMaskBuild,rtSections}')();
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const chenal = (la, lo) => { const L = []; for (let i = 0; i < 5; i++) L.push({ lat: la + i * .01, lon: lo + .004, type: 'stbd', nom: 'S ' + (2 * i + 1) }, { lat: la + i * .01, lon: lo - .004, type: 'port', nom: 'S ' + (2 * i + 2) }); return L; };
const T = F.rtChenaux([...chenal(51.4, 3.2), ...chenal(52.9, 4.6)]);
assert(T.length >= 8 && T.every(t => Math.abs(t.a.lat - t.b.lat) < .05)); ok('deux chenaux de même nom restent séparés');
const rows = 401, cols = 401, G = { bb: { s: 51, n: 51.4, w: 3, e: 3.64 }, rows, cols, dLa: .001, dLo: .0016, cellNM: .06, v: new Float32Array(rows * cols).fill(-15), land: null };
for (let i = 0; i < rows; i++) for (let j = 330; j < cols; j++) G.v[i * cols + j] = 5;   // côte à l'est
const M = F.rtMaskBuild(G, { avoidLand: true, minDepth: 2.8 }), E = F.rtEcart(M), A = { lat: 51.02, lon: 3.45 }, B = { lat: 51.38, lon: 3.45 };
let c = F.rtAStar(G, M, E, 2.8, A, B, null), mil = c[c.length >> 1];
assert(E[mil] * G.cellNM > 1.5); ok('au large, la route garde plus de 1,5 NM avec la côte (' + (E[mil] * G.cellNM).toFixed(1) + ')');
/* 28/12/2026 : l'attrait a été réduit (détours inutiles à Den Helder). Par 15 m d'eau, un chenal à 0,4 NM est rejoint, un chenal à 0,75 NM ne l'est plus. */
const W0 = F.rtAttrait(M, F.rtChenaux(chenal(51.15, 3.43)), [], [A, B]); c = F.rtAStar(G, M, E, 2.8, A, B, W0);
assert(c.filter(k => W0.ch[k]).length === 0); ok('eau profonde partout : pas de détour vers un chenal à 0,75 NM');
const W = F.rtAttrait(M, F.rtChenaux(chenal(51.15, 3.44)), [], [A, B]); c = F.rtAStar(G, M, E, 2.8, A, B, W);
assert(c.filter(k => W.ch[k]).length > 30); ok('la route emprunte le chenal balisé voisin');
assert(F.rtSections(M, E, c, A, B, W).some(s => s.chenal)); ok('le chenal est suivi comme tel');
console.log(n + ' vérifications réussies');
