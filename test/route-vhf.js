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
assert(F.vhfRoute([{ lat: 55.7, lon: 10.5, t: 0 }, { lat: 55.7, lon: 10.9, t: 2 * H }], V).some(x => x.y === 'c' && /74/.test(x.ch))); ok('Grand Belt : ligne d’appel franchie, canal 74');
assert.deepStrictEqual(F.vhfIci(52.0, 4.0, 500, V).z.map(z => z.n), ['Sector Maasmond']); assert.strictEqual(F.vhfIci(47, -8, 500, V).z.length, 0); ok('au toucher : le bon secteur, rien au large');
assert.deepStrictEqual(r.map(x => x.t), r.map(x => x.t).slice().sort((a, b) => a - b)); assert(F.vhfPerime('18, 84') && !F.vhfPerime('18, 74')); ok('ordre du trajet ; canaux 24 à 26 et 84 à 86 signalés');
console.log(n + ' vérifications réussies');
