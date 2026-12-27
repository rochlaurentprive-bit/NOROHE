'use strict';
/* Zones interdites, mouillages et zones militaires évités par le routage (fonctions pures). */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'www', 'index.html'), 'utf8');
const pre = eval(fs.readFileSync(path.join(__dirname, 'route-mask.js'), 'utf8').match(/const pre = ('.*?');\n/s)[1]);
const F = new Function(pre + src.slice(src.indexOf('/*ROUTER-START*/'), src.indexOf('/*ROUTER-END*/')) + ';return{rtZoneType,rtZonesGrille,rtZonesVues,rtAStar,rtEcart,rtMaskBuild}')();
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const T = (y, r, c) => F.rtZoneType({ 'seamark:type': y, ['seamark:' + y + ':restriction']: r || '', ['seamark:' + y + ':category']: c || '' });
assert.deepStrictEqual([T('anchorage'), T('anchor_berth', '', 'small_craft'), T('restricted_area', 'no_entry', 'safety'), T('restricted_area', 'no_anchoring;no_fishing'), T('military_area', '', 'firing'), T('military_area', 'restricted_entry', 'firing'), T('military_area', 'no_entry', 'firing'), T('restricted_area', 'restricted_entry', 'seal_sanctuary'), T('restricted_area', '', 'kite_surfing')], [1, 0, 2, 0, 4, 4, 2, 2, 0]); ok('nature des zones');
const rows = 201, cols = 201, G = { bb: { s: 51, n: 51.4, w: 3, e: 3.64 }, rows, cols, dLa: .002, dLo: .0032, cellNM: .12, v: new Float32Array(rows * cols).fill(-20), land: null };
const M = F.rtMaskBuild(G, { avoidLand: true, minDepth: 2.8 }), E = F.rtEcart(M), A = { lat: 51.02, lon: 3.3 }, B = { lat: 51.38, lon: 3.3 };
const carre = (la, lo, d) => [[[lo - d, la - d], [lo + d, la - d], [lo + d, la + d], [lo - d, la + d], [lo - d, la - d]]];
const route = Z => { const g = F.rtZonesGrille(M, Z, [A, B]), W = g && { ch: new Uint8Array(rows * cols), pen: Uint8Array.from(g, z => z ? (z & 6 ? 40 : 10) : 0) }; const c = F.rtAStar(G, M, E, 2.8, A, B, W); return [g, c]; };
let [g, c] = route([{ t: 2, l: carre(51.2, 3.3, .06) }]); assert(g && !c.some(q => g[q])); ok('la route contourne une zone interdite');
[g, c] = route([{ t: 1, l: carre(51.2, 3.3, .06) }]); assert(!c.some(q => g[q])); ok('la route contourne un mouillage');
[g] = route([{ t: 1, l: carre(51.02, 3.3, .03) }]); assert(g === null); ok('un mouillage qui contient le départ n’est pas évité');
[g, c] = route([{ t: 2, l: [[[2.9, 51.15], [3.8, 51.15], [3.8, 51.2], [2.9, 51.2], [2.9, 51.15]]] }]); assert(c && c.some(q => g[q])); ok('sans autre passage, la route existe quand même');
assert(F.rtZonesVues(M, g, [A, B]) === 2); ok('et la traversée est signalée');
console.log(n + ' vérifications réussies');
