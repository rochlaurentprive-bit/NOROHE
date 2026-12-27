'use strict';
/* Zones militaires listées avec la route, canaux VHF lus dans les fiches (fonctions pures). */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'www', 'index.html'), 'utf8');
const pre = eval(fs.readFileSync(path.join(__dirname, 'route-mask.js'), 'utf8').match(/const pre = ('.*?');\n/s)[1]);
const F = new Function(pre + src.slice(src.indexOf('/*ROUTER-START*/'), src.indexOf('/*ROUTER-END*/')) + ';return{zoneVhf,rtZonesTraversees}')();
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const V = F.zoneVhf;
assert.deepStrictEqual([V({ vhf: '20' }), V({ 'contact:vhf': '18;84' }), V({ 'seamark:calling-in_point:channel': '9' }), V({ 'seamark:notice:information': 'VHF 18 TO OPEN BRIDGE' }), V({ 'seamark:information': 'contact "X" on VHF Ch. 74 before' }), V({ vhf: 'none' }), V({ 'disused:vhf': '18' }), V({ description: 'VHF 18; Mo-Fr 07:00-19:00' }), V({ 'seamark:information': 'open 7:00 - 19:00' })], ['20', '18, 84', '9', '18', '74', '', '', '18', '']); ok('canaux VHF lus dans les étiquettes et les textes');
const Z = [{ n: 'B', l: [[[3, 51.3], [3.2, 51.3], [3.2, 51.4], [3, 51.4], [3, 51.3]]] }, { n: 'A', l: [[[3, 51.1], [3.2, 51.1], [3.2, 51.2], [3, 51.2], [3, 51.1]]] }, { n: 'C', l: [[[4, 51.1], [4.2, 51.1], [4.2, 51.2], [4, 51.1]]] }];
const r = F.rtZonesTraversees([{ lat: 51, lon: 3.1, t: 0 }, { lat: 51.5, lon: 3.1, t: 5 * 36e5 }], Z);
assert.deepStrictEqual(r.map(x => x.z.n), ['A', 'B']); ok('zones traversées dans l’ordre du trajet');
assert(Math.abs(r[0].t0 - 36e5) < 2e5 && Math.abs(r[0].t1 - 2 * 36e5) < 2e5 && Math.abs(r[0].nm - 6) < .3); ok('heures d’entrée et de sortie, milles parcourus');
console.log(n + ' vérifications réussies');
