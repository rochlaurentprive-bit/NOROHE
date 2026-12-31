'use strict';
require('./_ui1');   // ancienne interface
/* Balisage : la route laisse chaque marque du bon côté et à distance, dans les chenaux comme au large ; ce qui n'est pas respecté ou pas vérifiable est dit.
   Partie 1 : fonctions pures. Partie 2 : cas des captures d’un essai (28/12/2026) sur une grille d'essai. Partie 3 : application entière, cartes simulées, sans réseau.
   MOTEUR=<fichier html> joue les parties 1 et 2 sur une autre version. */
const fs = require('fs'), path = require('path'), assert = require('assert'), http = require('http');
const WWW = path.join(__dirname, '..', 'www'), src = fs.readFileSync(process.env.MOTEUR || path.join(WWW, 'index.html'), 'utf8');
const pre = eval(fs.readFileSync(path.join(__dirname, 'route-mask.js'), 'utf8').match(/const pre = ('.*?');\n/s)[1]);
const F = new Function(pre + src.slice(src.indexOf('/*ROUTER-START*/'), src.indexOf('/*ROUTER-END*/')) + ';return{hav,bearing,rtChenaux,rtAttrait,rtAStar,rtEcart,rtMaskBuild,rtMaskBlocker,rtSections,rtMarkZones,rtMarkBlocker,rtRedresse:typeof rtRedresse==="undefined"?null:rtRedresse,rtBalisage:typeof rtBalisage==="undefined"?null:rtBalisage,routeGuideG,routeAll,rtDrain,rtCheckRoute}')();
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const LA = 51.05, KX = Math.cos(LA * Math.PI / 180), geo = (e, no, o) => ({ lat: (o ? o.lat : LA) + no / 60, lon: (o ? o.lon : 2.2) + e / 60 / KX }), mq = (type, nom, e, no, o) => ({ ...geo(e, no, o), type, nom });
/* comme rtTerrain et computePlan : grille de 110 m, chemin, sections, route datée */
function route(A, B, marks, prof, vent) {
  const bb = { s: Math.min(A.lat, B.lat) - .1, n: Math.max(A.lat, B.lat) + .1, w: Math.min(A.lon, B.lon) - .16, e: Math.max(A.lon, B.lon) + .16 }, dLa = .001, dLo = dLa / KX, rows = Math.floor((bb.n - bb.s) / dLa) + 1, cols = Math.floor((bb.e - bb.w) / dLo) + 1;
  const G = { bb, rows, cols, dLa, dLo, cellNM: .06, v: new Float32Array(rows * cols), land: null }; for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) G.v[i * cols + j] = prof ? prof(bb.s + i * dLa, bb.w + j * dLo) : -15;
  const M = F.rtMaskBuild(G, { avoidLand: true, minDepth: 2.8 }), E = F.rtEcart(M), pts = [A, B], Z = F.rtMarkZones(marks); M.D = E;
  const W = F.rtAttrait(M, F.rtChenaux(marks.filter(m => m.type === 'port' || m.type === 'stbd')), Z, pts), c = F.rtAStar(G, M, E, 2.8, A, B, W); assert(c, 'chemin trouvé');
  const S = F.rtSections(M, E, c, A, B, W), M2 = { ...M, bad: Uint8Array.from(E, d => d * .06 < .8 ? 1 : 0), off: .8 / .06 + 1, D: E }, base = F.rtMaskBlocker(M, pts, .2), mb = F.rtMarkBlocker(Z, pts, true);
  const r = F.rtDrain(F.routeGuideG(pts, 0, 6, () => vent || { tws: 12, wdir: 250 }, { motorBelow: 3, motorUp: true, blocked: (a, b) => base(a, b) || mb(a, b) }, [S], M2));
  return { p: r.path, Z, G, S, A: F.rtBalisage ? F.rtBalisage(Z, r.path) : null };
}
/* mesure indépendante du code testé : distance et relèvement du passage, tous les 2 m environ */
function passe(p, m) { let b = { d: 99 }; for (let i = 1; i < p.length; i++) { const k = Math.max(1, Math.ceil(F.hav(p[i - 1], p[i]) / .002)); if (F.hav(p[i - 1], m) > 3 + k * .002) continue; for (let j = 0; j <= k; j++) { const q = { lat: p[i - 1].lat + (p[i].lat - p[i - 1].lat) * j / k, lon: p[i - 1].lon + (p[i].lon - p[i - 1].lon) * j / k }, d = F.hav(q, m); if (d < b.d) b = { d, b: F.bearing(m, q), e: (q.lon - m.lon) * 60 * KX, n: (q.lat - m.lat) * 60 }; } } return b; }

console.log('1. Règles');
const COTE = { north: [0, 1], south: [0, -1], east: [1, 0], west: [-1, 0] }, NOM = { north: 'Nord', south: 'Sud', east: 'Est', west: 'Ouest' };
for (const t of ['north', 'south', 'east', 'west']) {
  const [e, no] = COTE[t], c = mq(t, 'C', 0, 0), lat = (d, s) => geo(e * d + (no ? s : 0), no * d + (e ? s : 0));   // d : vers le bon côté ; s : le long
  const b = F.rtMarkBlocker(F.rtMarkZones([c]), [], true);
  assert(b(lat(-.02, -1), lat(-.02, 1)) && b(lat(-.3, -1), lat(-.3, 1)) && b(lat(.02, -1), lat(.02, 1)) && !b(lat(.08, -1), lat(.08, 1)) && !b(lat(-.6, -1), lat(-.6, 1)));
  for (const [s, dec] of [[1, -.02], [-1, -.02], [1, -.15], [-1, .01]]) {
    const r = route(lat(dec, -3 * s), lat(dec, 3 * s), [c]), q = passe(r.p, c), bon = q.e * e + q.n * no;
    assert(bon > 0 ? q.d >= .05 - 1e-3 : q.d >= .35 - 1e-3, t + ' ' + JSON.stringify(q)); assert(!r.A.L.length, JSON.stringify(r.A.L));
  }
  const A = F.rtBalisage(F.rtMarkZones([c]), [{ ...lat(-.02, -1), t: 0 }, { ...lat(-.02, 1), t: 1 }]).L[0]; assert(A.k === 'cote' && Math.abs(A.d - .02) < .003 && A.y === t);
  ok('cardinale ' + NOM[t] + ' : contournée dans les deux sens, du bon côté à plus de 0,05 NM ou au large du danger ; un passage forcé est signalé');
}
{ const c = mq('danger', 'D', 0, 0), r = route(geo(-3, .01), geo(3, 0), [c]); assert(passe(r.p, c).d >= .149, passe(r.p, c).d); ok('danger isolé : écarté de ' + (passe(r.p, c).d * 1852).toFixed(0) + ' m'); }
/* chenal droit de 0,4 NM : rouge à l'ouest, vert à l'est (on entre vers le nord) ; hauts-fonds hors du chenal d'un côté seulement, sinon rien ne dit où passer */
const chenal = (l, pas, k, o) => { const L = []; for (let i = -k; i <= k; i++) L.push(mq('stbd', 'K ' + (2 * (i + k) + 1), l / 2, i * pas, o), mq('port', 'K ' + (2 * (i + k) + 2), -l / 2, i * pas + (pas > .5 ? .2 : 0), o)); return L; };
for (const l of [.12, .4, .9]) for (const s of [1, -1]) {
  const L = chenal(l, .8, 3), r = route(geo(-.01, -2 * s), geo(.01, 2.1 * s), L); for (const m of L) { const q = passe(r.p, m); if (q.d > .3) continue; assert(m.type === 'port' ? q.e > 0 : q.e < 0, l + ' ' + s + ' ' + m.nom + JSON.stringify(q)); assert(q.d >= .0119, m.nom + ' ' + q.d); }
  assert(!r.A.L.length && r.A.vu > 6, JSON.stringify(r.A)); ok('chenal de ' + Math.round(l * 1852) + ' m, sens ' + (s > 0 ? 'conventionnel' : 'inverse') + ' : rouges et vertes du bon côté, ' + r.A.vu + ' marques vérifiées');
}
{ const L = chenal(.4, .8, 3).map(m => ({ ...m, type: m.type === 'port' ? 'stbd' : 'port' })), Z = F.rtMarkZones(L); assert(Z.every(z => z.u && z.u[0] * (z.lon - 2.2) > 0)); ok('chenal numéroté à l’envers ou en région B : le côté vient de la géométrie, pas de la couleur ni du sens'); }
{ const L = [mq('port', 'P 2', 0, -.8), mq('port', 'P 4', 0, 0), mq('port', 'P 6', 0, .8)], r = route(geo(.03, -2), geo(.03, 2), L), q = passe(r.p, L[1]); assert(q.d >= .029 && r.A.L.some(x => x.k === 'doute' && x.n === 'P 4'), JSON.stringify([q, r.A])); ok('une seule rangée : côté inconnu, distance gardée (' + Math.round(q.d * 1852) + ' m) et signalé « à vérifier »'); }
{ const L = [mq('latx', 'X', 0, 0), mq('cardx', 'Y', 0, 1)], r = route(geo(0, -2), geo(0.01, 3), L); assert(passe(r.p, L[0]).d >= .029 && passe(r.p, L[1]).d >= .049 && L.every(m => passe(r.p, m).d >= .25 || r.A.L.some(x => x.k === 'doute' && x.n === m.nom)) && r.A.L.length > 0, JSON.stringify(r.A)); ok('catégorie absente : jamais oubliée, distance gardée, signalée'); }
{ /* deux chenaux nommés côte à côte : le rouge de l'un n'est pas la porte du vert de l'autre */
  const L = [...chenal(.3, .8, 2), ...chenal(.3, .8, 2, geo(.55, 0)).map(m => ({ ...m, nom: m.nom.replace('K', 'Q') }))], Z = F.rtMarkZones(L); assert(Z.every(z => z.u && Math.sign(z.u[0]) === (z.type === 'port' ? -1 : 1))); ok('deux chenaux voisins ne se mélangent pas'); }
{ const c = mq('west', 'S', 0, 0), pr = (la, lo) => Math.abs((lo - 2.2) * 60 * KX - .15) > .1 ? -1 : -15, r = route(geo(.15, -2), geo(.15, 2), [c], pr); assert(r.A.L.length === 1 && r.A.L[0].k === 'cote' && r.A.L[0].b > 29 && r.A.L[0].b < 151, JSON.stringify(r.A)); assert.strictEqual(F.rtCheckRoute(r.G, r.p, 2.8).length, 0); assert(r.A.L[0].d > .1, r.A.L[0].d); ok('aucun autre passage : la route reste possible, sans hauts-fonds, et la marque est nommée comme non respectée'); }
{ const v = F.rtBalisage([], [{ ...geo(0, 0), t: 0 }, { ...geo(0, 1), t: 1 }]); assert(v.vu === 0 && !v.L.length); const s = F.rtMarkBlocker(F.rtMarkZones([mq('west', 'S', 0, 0)]), [geo(.1, 0)], true); assert(!s(geo(.1, -.1), geo(.1, .1))); ok('aucune marque : rien n’est compté comme vérifié ; un départ déjà du mauvais côté n’est pas bloqué (mais sera signalé)'); }

console.log('2. Cas des captures');
/* Positions lues sur les captures (latitudes par l'échelle de la carte, écart E 9 à E 10 mesuré) ; longitudes et bouées voisines supposées, la carte ne les montre pas. */
const E9 = { lat: 51 + 5.612 / 60, lon: 2.4947, type: 'stbd', nom: 'E 9' }, E10 = { lat: 51 + 6.267 / 60, lon: 2.508, type: 'port', nom: 'E 10' }, DKB = { lat: 51.05, lon: 1.93, type: 'west', nom: 'KB' };
{ const L = [E9, E10, { lat: 51.07965, lon: 2.45227, type: 'stbd', nom: 'E 7' }, { lat: 51.0905, lon: 2.4653, type: 'port', nom: 'E 8' }, { lat: 51.10631, lon: 2.53326, type: 'port', nom: 'E 12' }, { lat: 51.0955, lon: 2.5260, type: 'stbd', nom: 'E 11' }];
  for (const [A, B] of [[{ lat: 51.07, lon: 2.44 }, { lat: 51.13, lon: 2.6 }], [{ lat: 51.13, lon: 2.6 }, { lat: 51.07, lon: 2.44 }]]) { const r = route(A, B, L), q = passe(r.p, E10), v = passe(r.p, E9); assert(q.d >= .0119 && !(q.d < .3 && q.b > 190 && q.b < 360), JSON.stringify(q)); assert(!r.A.L.some(x => x.k !== 'doute'), JSON.stringify(r.A.L)); ok('E 10 et E 9 : passage à ' + Math.round(q.d * 1852) + ' m de E 10 (relèvement ' + Math.round(q.b) + '°) et ' + Math.round(v.d * 1852) + ' m de E 9'); }
  /* balisage incomplet : E 8 et E 11 absents des données. L'ancien moteur passait à 7 m de E 10, du mauvais côté, sans rien dire. */
  const r = route({ lat: 51.07, lon: 2.44 }, { lat: 51.13 + .0076, lon: 2.6 }, L.filter(m => !/ (8|11)$/.test(m.nom))), q = passe(r.p, E10); assert(q.d >= .0119, q.d); assert(q.d > .25 || !(q.b > 190) || r.A.L.some(x => x.n === 'E 10'), JSON.stringify([q, r.A])); ok('E 10 avec un balisage incomplet : ' + Math.round(q.d * 1852) + ' m, ' + (r.A.L.map(x => x.n + ' ' + x.k).join(', ') || 'rien à signaler')); }
{ /* sortie du Roompot, bouées réelles de la carte 3 (essai, 28/12/2026) : la rouge R 16, au-delà du barrage, faisait croire que R 11, R 11A et R 11B ont le chenal à l'est ; la vraie rouge d'en face est la cardinale « OR 9-R 14A » */
  const P = (nom, type, lat, lon) => ({ nom, type, lat, lon }), L = [P('R 7', 'stbd', 51.59969, 3.61405), P('R 12', 'port', 51.60379, 3.61386), P('R 9', 'stbd', 51.60031, 3.64237), P('R 14', 'port', 51.60363, 3.63774), P('R 11', 'stbd', 51.60693, 3.64904), P('R 11B', 'stbd', 51.61675, 3.66371), P('R 11A', 'stbd', 51.61237, 3.65490), P('OR 9-R 14A', 'east', 51.61346, 3.64667), P('R 16', 'port', 51.6215, 3.70), P('OR 7', 'stbd', 51.62691, 3.62450), P('OR 8', 'port', 51.6335, 3.632), P('OR 10', 'port', 51.61987, 3.65577)];
  const Z = F.rtMarkZones(L), u = n => Z.find(z => z.nom === n).u; for (const n of ['R 11', 'R 11A', 'R 11B']) { const v = u(n); assert(v && v[0] * .8 - v[1] * .6 > .4, n + ' ' + v); } assert(u('R 14')[1] > .5 && u('R 12')[1] > .9 && u('R 9')[1] < -.5);
  for (const [A, B] of [[{ lat: 51.6196, lon: 3.669 }, { lat: 51.6015, lon: 3.60 }], [{ lat: 51.6015, lon: 3.60 }, { lat: 51.6196, lon: 3.669 }]]) { const r = route(A, B, L); for (const n of ['R 11', 'R 11A', 'R 11B']) { const m = L.find(x => x.nom === n), q = passe(r.p, m); assert(q.d >= .0119 && (q.d > .3 || q.n - q.e * .5 > 0), n + JSON.stringify(q)); } assert(!r.A.L.some(x => x.k !== 'doute'), JSON.stringify(r.A.L)); }
  ok('Roompot, bouées réelles, sortie et retour : R 11, R 11A et R 11B laissées au sud-est, OR 9-R 14A à l’ouest'); }
{ /* cardinale Ouest dans la bande d'un chenal balisé : 150 tirages (largeur, décalage, cap, espacement). Ancien moteur : 83 routes sur 150 à l'est de la marque. */
  let s = 5, mal = 0, min = 9; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, N = process.env.MOTEUR ? 150 : 150;
  for (let i = 0; i < N; i++) { const L = [DKB], l = .4 + R() * .5, off = -R() * l, a = (R() * 60 - 30) * Math.PI / 180, pas = .5 + R() * .8;
    for (let j = -3; j <= 3; j++) for (const [t, w, k] of [['port', off, 20], ['stbd', off + l, 21]]) L.push(mq(t, 'DW ' + (j * 2 + k), j * pas * Math.sin(a) + w * Math.cos(a), j * pas * Math.cos(a) - w * Math.sin(a), DKB));
    const r = route({ lat: 51.005, lon: 1.925 + R() * .03 }, { lat: 51.095 + R() * .03, lon: 1.93 + R() * .08 }, L), q = passe(r.p, DKB); if (q.d < .34 && q.b > 32 && q.b < 148) { mal++; if (F.rtBalisage) assert(r.A.L.some(x => x.n === 'KB' && x.k === 'cote'), 'non signalé'); } min = Math.min(min, q.d); }
  console.log('    150 passages : ' + mal + ' à l’est de la cardinale Ouest ; au plus près ' + Math.round(min * 1852) + ' m'); if (!process.env.MOTEUR) { assert.strictEqual(mal, 0); assert(min >= .0199); } ok('cardinale Ouest dans un chenal : jamais laissée du mauvais côté ni touchée'); }
{ /* rebroussement « Voilier » : un bord de 1 NM en arrière puis retour */
  const a = geo(0, 0), P = [{ ...a, t: 0 }, { ...geo(-.3, -1), t: 6e5 }, { ...geo(3, 4), t: 4e6 }, { ...geo(5, 6), t: 6e6 }], smp = () => ({ tws: 12, wdir: 300 }), o = { motorBelow: 0 };
  assert.strictEqual(F.rtRedresse(P.map(x => ({ ...x })), 6, smp, o, null, null).length, 3); assert.strictEqual(F.rtRedresse(P.map(x => ({ ...x })), 6, smp, o, () => true, null).length, 4); ok('aller-retour inutile coupé, seulement si le trajet direct est libre'); }
if (process.env.MOTEUR) { console.log(n + ' vérifications'); process.exit(0); }

console.log('3. Application');
(async () => {
  const { chromium } = require('playwright'), pause = ms => new Promise(r => setTimeout(r, ms));
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const ui of [1, 2]) for (const [f, w, h] of ui === 1 ? [['tel', 390, 844]] : [['tel', 390, 844], ['paysage', 844, 390], ['tab', 800, 1280], ['large', 1440, 900]]) {
    console.log('  interface ' + ui + ', ' + f);
    const c = await nav.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); await c.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr', look: 'relief', rMode: 'adv', rtCalc: 'fast' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('theme', 'day'); });
    const P = await c.newPage(), errs = []; P.on('pageerror', e => errs.push(e.message)); await P.goto(U + '?ui=' + ui); await pause(2500);
    /* cartes installées simulées : fonds de 15 m, mêmes objets que les cartes NOROHE */
    await P.evaluate(() => { const o = (y, cat, nom, lat, lon) => ({ lat, lon, type: y, tags: JSON.stringify({ 'seamark:type': y, ...(cat ? { ['seamark:' + y + ':category']: cat } : {}), 'seamark:name': nom }) });
      window.__obj = [o('buoy_cardinal', 'west', 'KB', 51.05, 1.93), o('buoy_lateral', '', 'Z', 51.0801, 1.9301)]; for (let j = -3; j <= 3; j++) window.__obj.push(o('buoy_lateral', 'port', 'DW ' + (j * 2 + 20), 51.05 + j * .012, 1.9234), o('buoy_lateral', 'starboard', 'DW ' + (j * 2 + 21), 51.05 + j * .012, 1.9393));
      window.__mur = false; MBT.sign = () => 'essai'; MBT.hasObjects = () => true; MBT.objectsIn = async b => __obj.filter(x => x.lat >= b.s && x.lat <= b.n && x.lon >= b.w && x.lon <= b.e);
      MBT.sondesIn = async T => { for (let i = 0; i < T.rows; i++) for (let j = 0; j < T.cols; j++) { const q = i * T.cols + j, lo = T.bb.w + j * T.dLo; T.v[q] = __mur && Math.abs(lo - 1.935) > .0025 ? 3 : -15; T.land[q] = T.v[q] > 0 ? 1 : 0; T.cou[q] = 1; } return 1; };
      window.loadDepthGrid = async () => null; const s = document.querySelector('#rWx'); if (![...s.options].some(o => o.value === 'demo')) s.add(new Option('Démo', 'demo')); s.value = 'demo'; document.querySelector('#rWave').value = 'none';
      window.__va = async (A, B) => { WP = [A, B]; wpChanged(); RTG.cle = ''; document.querySelector('#rT').value = toLocalInput(Date.UTC(2026, 11, 20)); await computePlan(true); return { m: plan.routes[0].marques, w: plan.warns, t: document.querySelector('#rRes').textContent, st: document.querySelector('#rStat').textContent }; }; });
    const A = { lat: 51.005, lon: 1.935 }, B = { lat: 51.1, lon: 1.934 };
    let r = await P.evaluate(([a, b]) => __va(a, b), [A, B]); assert(r.m && r.m.src === 'c' && r.m.vu >= 8 && !r.m.L.some(x => x.k !== 'doute'), JSON.stringify(r)); assert(r.m.L.some(x => x.n === 'Z' && x.k === 'doute') && /Côté à vérifier : Z \(latérale au côté inconnu\)/.test(r.t) && !/Balisage vérifié pour cette route/.test(r.t)); ok('route calculée sur les cartes : ' + r.m.vu + ' marques vérifiées, « Z » sans catégorie signalée, pas d’annonce « vérifié »');
    r = await P.evaluate(([a, b]) => { __obj.splice(1, 1); return __va(a, b); }, [A, B]); assert(!r.m.L.length && /Balisage vérifié pour cette route : \d+ marques/.test(r.t)); ok('tout est vérifié : dit, avec le nombre de marques et la source');
    r = await P.evaluate(([a, b]) => { __mur = true; return __va(a, b); }, [A, B]); const k = r.m.L[0]; assert(k && k.k === 'cote' && k.n === 'KB', JSON.stringify(r.m)); const i = r.t.indexOf('Marque passée du mauvais côté : KB (cardinale Ouest)'); assert(i > 0 && /à l’est de la marque, laissée à bâbord/.test(r.t), r.t.slice(0, 1500)); assert(i < r.t.indexOf('Polaire'), 'en tête'); ok('seul passage à l’est : « ' + r.t.slice(i, i + 110) + '… », avant les autres avertissements');
    /* marque entourée sur la carte */
    r = await P.evaluate(async () => { if (window.U2 && U2.on) { U2.go('map'); await new Promise(r => setTimeout(r, 700)); } else go('map'); await fillMapSel(); document.querySelector('#mapSel').value = 'plan'; await drawMapSel('keep'); MV.auto = false; MV.lat = 51.05; MV.lon = 1.93; MV.z = 13; const g = document.querySelector('#map').getContext('2d'), a0 = g.arc, s0 = g.stroke, vus = []; let d = null; g.arc = function (x, y, r) { d = [x, y, r, 0]; return a0.apply(this, arguments); }; g.stroke = function () { if (d) vus.push([...d.slice(0, 3), String(this.strokeStyle)]); return s0.apply(this, arguments); }; scheduleDraw(); await new Promise(r => setTimeout(r, 500)); delete g.arc; delete g.stroke; const c = document.querySelector('#map'); return { vus: vus.filter(v => v[3] === '#d2143c'), w: c.clientWidth, h: c.clientHeight }; });
    assert(r.vus.some(v => v[2] === 22 && Math.abs(v[0] - r.w / 2) < 2 && Math.abs(v[1] - r.h / 2) < 2), JSON.stringify(r)); ok('marque entourée en rouge sur la carte');
    if (ui === 2) {
      const vis = s => P.evaluate(s => { const e = document.querySelector(s); if (!e || !e.checkVisibility()) return null; const b = e.getBoundingClientRect(), t = [[.5, .5], [.15, .2], [.85, .8]].every(([x, y]) => { const q = document.elementFromPoint(b.left + b.width * x, b.top + b.height * y); return q && (q === e || e.contains(q)); }); return { t: e.textContent.trim(), vu: t, h: b.height, w: b.width, top: b.top, b: b.bottom }; }, s);
      if (!await P.evaluate(() => WPE.on)) await P.evaluate(() => document.querySelector('#wpToggle').click()); await pause(1300);
      let g = await vis('#wpGo'), et = await P.evaluate(() => document.querySelector('.u2-sheet .u2-res').textContent + ' ' + document.querySelector('.u2-sheet .u2-res').className); assert(g && g.vu && g.t === 'Voir le résultat' && /Balisage : 1 à revoir/.test(et) && /mal/.test(et), JSON.stringify([g, et])); ok('« Ma route » après le calcul : « ' + g.t + ' », état « Balisage : 1 à revoir »');
      /* menu du point : en haut, au milieu et en bas de la carte, volet ouvert puis réduit */
      for (const yy of [.35, .5, .62]) for (const stop of ['ouvert', 'reduit']) {
        await P.evaluate(([yy, stop]) => { wpSheet(''); U2.sheetOpen.set(stop); return new Promise(r => setTimeout(r, 450)); }, [yy, stop]);
        const pt = await P.evaluate(yy => { const c = document.querySelector('#map').getBoundingClientRect(); for (const xx of [.3, .22, .38, .45, .15]) for (const dy of [0, .04, -.04]) { const x = c.left + (c.width - U2CARTE.droite) * xx, y = c.top + c.height * (yy + dy), e = document.elementFromPoint(x, y), h = wpHit(x - c.left, y - c.top); if (e && e.closest('#mapTilt') && !h) return [x, y]; } return null; }, yy); if (!pt) continue;
        await P.mouse.click(...pt); await pause(700); const l = []; for (const s of ['#wsVia', '#wsEnd', '#wsStart', '#wsX']) l.push(await vis(s)); assert(l.every(x => x && x.vu && x.h >= 44 && x.w >= 44), f + ' ' + yy + ' ' + stop + ' ' + JSON.stringify(l));
        const cache = await P.evaluate(([x, y]) => { const r = document.querySelector('#wpSheet').getBoundingClientRect(); return y > r.top && y < r.bottom && x < r.right; }, pt); if (cache) console.log('    (point touché sous le menu : ' + f + ' ' + yy + ' ' + stop + ')');
        if (process.env.CAPT) await P.screenshot({ path: '/tmp/L09b-menu-' + f + '-' + yy + '-' + stop + '.png' }); }
      ok('menu du point : les quatre commandes entières et touchables, où que l’on touche');
      const n0 = await P.evaluate(() => WP.length); await P.click('#wsVia'); await pause(500); g = await vis('#wpGo'); assert(await P.evaluate(() => WP.length) === n0 + 1 && g.t === 'Recalculer le routage', JSON.stringify(g)); et = await P.evaluate(() => document.querySelector('.u2-sheet .u2-res').textContent); assert(/périmés/.test(et), et); ok('étape ajoutée : « Recalculer le routage », routages affichés dits périmés');
      if (process.env.CAPT) await P.screenshot({ path: '/tmp/L09b-perime-' + f + '.png' });
      await P.evaluate(() => { document.querySelector('#wpUndo').click(); }); await pause(400); g = await vis('#wpGo'); assert.strictEqual(g.t, 'Voir le résultat'); await P.evaluate(() => U2.sheetOpen.set('ouvert')); await pause(500); await P.click('#wpGo'); await pause(1000);
      const al = await P.evaluate(() => ({ v: U2.view, al: document.querySelector('#u2rtAl').textContent, l: document.querySelector('#u2rtW li').textContent, vu: document.querySelector('#u2rtAl').checkVisibility() })); assert(al.v === 'route' && al.vu && /^Marque passée du mauvais côté\s: KB/.test(al.l), JSON.stringify(al)); if (f !== 'paysage') assert(/KB/.test(al.al), al.al); ok('résultat ouvert, marque en tête'); if (process.env.CAPT) await P.screenshot({ path: '/tmp/L09b-resultat-' + f + '.png' });
      /* ancien routage gardé sur l'appareil, sans contrôle */
      await P.evaluate(() => { delete plan.routes[0].marques; localStorage.setItem('plan', JSON.stringify(plan)); renderPlan(); U2.go('map'); if (!WPE.on) document.querySelector('#wpToggle').click(); }); await pause(900); g = await vis('#wpGo'); assert.strictEqual(g.t, 'Recalculer le routage'); assert(await P.evaluate(() => /version précédente : relance le calcul/.test(document.querySelector('#rRes').textContent))); ok('routage d’une version précédente : dit non contrôlé, à recalculer');
    }
    r = await P.evaluate(([a, b]) => { __mur = false; window.__sv = __obj; __obj = []; return __va(a, b); }, [A, B]); assert(/Balisage non vérifié/.test(r.t) && !/Balisage vérifié|pris en compte \(card|respectées/.test(r.t) && !r.m.vu, r.t.slice(0, 900)); ok('aucune donnée de balisage : « non vérifié », jamais « pris en compte »');
    await P.evaluate(([a, b]) => { __obj = __sv; $('#rtMarks').checked = false; $('#rtMarks').onchange({ target: $('#rtMarks') }); return __va(a, b); }, [A, B]).then(r => { assert(r.m.off && /balisage désactivé/.test(r.t) && !/Balisage vérifié/.test(r.t)); }); ok('règle coupée dans Avancé : dit, rien n’est annoncé vérifié');
    await P.evaluate(async ([a, b]) => { $('#rtMarks').checked = true; $('#rtMarks').onchange({ target: $('#rtMarks') }); go('route'); $('#wRange').value = $('#wRange').options ? $('#wRange').options[0].value : 6; __mur = true; RTG.cle = ''; $('#rA').value = a.lat + ', ' + a.lon; $('#rB').value = b.lat + ', ' + b.lon; $('#rV').value = ''; await computeWindow(); }, [A, B]); r = await P.evaluate(() => document.querySelector('#wRes').textContent + ' | ' + document.querySelector('#wStat').textContent); assert(/passent une marque du mauvais côté/.test(r), r.slice(0, 600)); ok('« Comparer les départs » : même contrôle, même avertissement');
    assert.deepStrictEqual(errs, []); ok('aucune erreur JavaScript'); await c.close();
  }
  await nav.close(); srv.close(); console.log('\n' + n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC :', e); process.exit(1); });
