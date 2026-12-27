'use strict';
/* Appels VHF le long d'une route et à un endroit (fonctions pures, jeu embarqué réel). */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'www', 'index.html'), 'utf8');
const pre = eval(fs.readFileSync(path.join(__dirname, 'route-mask.js'), 'utf8').match(/const pre = ('.*?');\n/s)[1]);
const F = new Function(pre + src.slice(src.indexOf('/*ROUTER-START*/'), src.indexOf('/*ROUTER-END*/')) + ';return{vhfPret,vhfRoute,vhfIci,vhfPerime}')();
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); }, V = F.vhfPret(), H = 36e5;
assert(V.Z.length > 50 && V.P.length > 1700 && V.P.every(q => q.ch && q.lat === q.lat && q.lon === q.lon)); ok(V.Z.length + ' secteurs ou lignes, ' + V.P.length + ' fiches, toutes avec canal et position');
assert(V.P.every(q => q.ch.split(', ').every(c => +c >= 1 && +c <= 28 || +c >= 60 && +c <= 88 || +c === 31 || +c >= 1001 && +c <= 1088))); ok('uniquement des canaux VHF marine');
const r = F.vhfRoute([{ lat: 51.90, lon: 3.90, t: 0 }, { lat: 52.15, lon: 4.02, t: 3 * H }], V), m = r.find(x => x.n === 'Sector Maasmond');
assert(m && m.ch === '3' && m.t > 0 && m.t1 > m.t && m.t1 < 3 * H); ok('devant Rotterdam : secteur Maasmond, canal 3, heures d’entrée et de sortie');
const passe = (A, B, n, ch) => { const x = F.vhfRoute([{ lat: A[0], lon: A[1], t: 0 }, { lat: B[0], lon: B[1], t: 40 * H }], V).find(q => q.y === 'z' && n.test(q.n)); assert(x && x.ch === ch, n + ' ' + (x && x.ch)); };
passe([50.2, .5], [51.6, 1.9], /Gris-Nez/, '11, 13'); passe([49.2, -3.5], [50.0, -1.5], /Jobourg/, '13'); passe([47.5, -5.5], [49.5, -5.5], /Ouessant/, '13'); passe([44.2, -9.6], [42.3, -9.6], /Finisterre/, '11'); passe([40.2, -9.8], [36.6, -8.9], /Roca/, '22, 79');
passe([36.0, -6.3], [36.0, -5.0], /Tarifa/, '10, 69'); passe([41.3, 8.5], [41.3, 9.8], /Bonifacio/, '10'); passe([55.75, 10.6], [55.75, 11.0], /Belt/, '74'); passe([55.5, 10.95], [55.2, 11.0], /Belt/, '11'); passe([56.4, 12.2], [55.9, 12.7], /Sound/, '73'); passe([55.7, 12.7], [55.1, 12.7], /Sound/, '71'); passe([59.74, 24.0], [59.8, 24.4], /Helsinki/, '60'); passe([59.5, 24.0], [59.6, 24.5], /Tallinn/, '61');
assert.strictEqual(F.vhfIci(50.1, -.5, 500, V).z.length, 0); ok('grands passages officiels : Pas-de-Calais, Casquets, Ouessant, Finisterre, Portugal, Gibraltar, Bonifacio, Belt, Sund, golfe de Finlande');
assert.deepStrictEqual(F.vhfIci(52.0, 4.0, 500, V).z.map(z => z.n), ['Sector Maasmond']); assert.strictEqual(F.vhfIci(47, -8, 500, V).z.length, 0); ok('au toucher : le bon secteur, rien au large');
assert.deepStrictEqual(r.map(x => x.t), r.map(x => x.t).slice().sort((a, b) => a - b)); assert(F.vhfPerime('18, 84') && !F.vhfPerime('18, 74')); ok('ordre du trajet ; canaux 24 à 26 et 84 à 86 signalés');
console.log(n + ' vérifications réussies');
