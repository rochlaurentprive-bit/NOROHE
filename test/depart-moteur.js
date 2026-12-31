'use strict';
/* « Comparer les départs » doit lire le même terrain et suivre les mêmes chenaux que « Calculer ». */
const fs = require('fs'), path = require('path'), assert = require('assert');
const s = fs.readFileSync(path.join(__dirname, '..', 'www', 'index.html'), 'utf8');
const corps = n => { const i = s.indexOf('async function ' + n + '('); assert(i > 0, n); return s.slice(i, s.indexOf('\nfunction ', i + 10)); };
const plan = corps('computePlan'), dep = corps('computeWindow'); let k = 0; const ok = m => { k++; console.log('  ✓ ' + m); };
for (const [n, c] of [['Calculer', plan], ['Comparer les départs', dep]]) { assert(/await (u2A\()?rtTerrain\(pts,MK,seul/.test(c) && c.includes('routeGuideG(pts,t0,V,smp,o,FIN.guide,FIN.M2)') && c.includes('rtHorsCarte(MF,res.path)')); ok(n + ' : fonds des cartes et chenaux partagés'); }
assert(!/\brouteAll\(/.test(dep)); ok('la comparaison ne bloque plus l’écran pendant le calcul');
assert(/rtTssBlocker/.test(dep) && /rtMarkBlocker\(Z,pts\)/.test(dep)); ok('rails, cardinales, dangers isolés et éoliennes pris en compte');
console.log(k + ' vérifications réussies');
