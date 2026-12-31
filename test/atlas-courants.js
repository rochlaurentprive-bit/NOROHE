'use strict';
/* Atlas de courants embarqué dans une carte : calcul JavaScript comparé à comparer.csv (produit en Python), flèches et toucher hors ligne,
   source et mentions, Open-Meteo hors de l'emprise, ancienne version qui ignore les tables. Aucun réseau : tout service est coupé ou simulé.
   Il faut la carte d’essai (tools/courants/carte_essai.py) et comparer.csv ; sinon le test le dit et s'arrête.
   Usage : NODE_PATH=$(npm root -g) node test/atlas-courants.js CARTE.norohe.mbtiles comparer.csv [ancien-index.html]   ·   IMG=/tmp/prefixe */
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), fs = require('fs');
const [CARTE, CSV, ANCIEN] = process.argv.slice(2), IMG = process.env.IMG, pause = ms => new Promise(r => setTimeout(r, ms));
if (!CARTE || !CSV || !fs.existsSync(CARTE) || !fs.existsSync(CSV)) { console.log('atlas : carte d’essai ou comparer.csv absent, test non fait'); process.exit(0); }
const PTS = { Nieuwpoort: [51.17, 2.70], Zeebrugge: [51.36, 3.18], Vlissingen: [51.42, 3.58], Oostgat: [51.55, 3.45], 'Large (Wandelaar)': [51.40, 3.05], 'Sud Bligh': [51.50, 2.60] };
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
async function ouvrir(b, page, vp = { width: 1280, height: 800 }) {
  const c = await b.newContext({ viewport: vp, serviceWorkers: 'block' }), reseau = [];
  await c.addInitScript(() => { if (!localStorage.getItem('__init')) { localStorage.setItem('__init', '1'); localStorage.setItem('cfg', JSON.stringify({ src: 'signalk', lang: 'fr', boat: 'Albatros' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); } });
  await c.route('**/*', r => { const u = r.request().url(); if (/^(file|data|blob):/.test(u)) return r.continue(); reseau.push(u); return r.abort(); });
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto('file://' + page); await pause(2200);
  await p.setInputFiles('#mbtFile', CARTE);
  await p.waitForFunction(() => MBT.list.length >= 4, null, { timeout: 120000 });
  p.ctx = c; p.reseau = reseau; return p;
}
const vue = (p, la, lo, z) => p.evaluate(([la, lo, z]) => { go('map'); MV.auto = false; MV.lat = la; MV.lon = lo; MV.z = z; scheduleDraw(); }, [la, lo, z]);
const couche = p => p.evaluate(() => { $('#fxCard').classList.remove('hide'); const s = $('#fxLayer'); s.value = 'cur'; s.onchange({ target: s }); });
const dessin = async p => { await p.waitForFunction(() => CURF.stat.compte && CURF.stat.masque !== 'attente' && CURF.stat.dessin.length, null, { timeout: 60000 }); await pause(1500); return p.evaluate(() => ({ d: CURF.stat.dessin, c: CURF.stat.compte, t: $('#fxCurW').textContent })); };
(async () => {
  const b = await chromium.launch(), p = await ouvrir(b, path.join(__dirname, '..', 'www', 'index.html'));
  /* calcul */
  const lignes = fs.readFileSync(CSV, 'utf8').trim().split('\n').slice(1).map(l => l.split(';')).map(([l, h, v, d]) => ({ la: PTS[l][0], lo: PTS[l][1], l, t: Date.parse(h + 'Z'), v: +v, d: +d }));
  const res = await p.evaluate(async L => { const A = (await MBT.courantsIn({ s: 51, n: 52, w: 2, e: 4 }))[0]; if (!A) return null;
    return { taille: A.taille, mention: A.mention, v: L.map(x => { const r = A.en(x.la, x.lo, x.t); return r && [r.m, (Math.atan2(r.u, r.v) * 180 / Math.PI + 360) % 360]; }) }; }, lignes);
  assert(res && res.taille === 4656, JSON.stringify(res && res.taille)); ok('atlas lu dans la base des fonds : ' + res.taille + ' points');
  let ev = 0, ed = 0; res.v.forEach((r, i) => { const x = lignes[i]; assert(r, 'pas de valeur à ' + x.l); const dv = Math.abs(r[0] - x.v), dd = Math.abs(((r[1] - x.d + 540) % 360) - 180); ev = Math.max(ev, dv); if (x.v >= .3) ed = Math.max(ed, dd); });
  assert(ev <= .02 && ed <= 2, 'écarts ' + ev + ' nd, ' + ed + '°'); ok(lignes.length + ' valeurs de comparer.csv retrouvées (écart maximal ' + ev.toFixed(3) + ' nd, ' + ed.toFixed(1) + '°)');
  /* carte hors ligne */
  await vue(p, 51.40, 3.05, 11); await couche(p);
  let r = await dessin(p);
  assert(r.d.every(x => x.src === 'atlas') && r.d.length >= 10 && r.d.length <= 150 && !r.c.dem, JSON.stringify([r.c, r.d.length])); ok('hors ligne : ' + r.d.length + ' flèches de l’atlas, aucune maille Open-Meteo dans l’emprise');
  assert(!p.reseau.some(u => /marine-api/.test(u)), p.reseau.filter(u => /marine-api/.test(u))[0]); ok('aucune demande de courant au réseau');
  assert(/[Mm]arée seule.*ni vent ni surcote/.test(r.t) && /atlas de marée de la carte/.test(r.t) && /Generated using E\.U\. Copernicus Marine Service Information \(NWSHELF_ANALYSISFORECAST_PHY_004_013\)/.test(r.t) && !/8 km/.test(r.t), r.t); ok('panneau : source, « marée seule » et mention Copernicus avec le produit');
  if (IMG) await p.screenshot({ path: IMG + '-atlas.png' });
  const q = await p.evaluate(() => { const x = CURF.stat.dessin[Math.floor(CURF.stat.dessin.length / 2)], v = CURF.at(x.lat, x.lon, CURF.heure()); return { src: v && v.src, d: v && Math.abs(v.m - x.m), h: fxCurLigne(v) }; });
  assert(q.src === 'atlas' && q.d < .2 && /atlas de marée de la carte/.test(q.h) && /ni vent ni surcote/.test(q.h), JSON.stringify(q)); ok('toucher : valeur de l’atlas, source dite');
  const t0 = r.d.map(x => x.ang); await p.evaluate(() => { FX.t = 6; scheduleDraw(); }); await pause(1500);
  r = await dessin(p); assert(r.d.some((x, i) => t0[i] != null && Math.abs(((x.ang - t0[i] + 540) % 360) - 180) > 90)); ok('six heures plus tard : le courant a renversé');
  /* zoom serré et vue large */
  await vue(p, 51.40, 3.05, 15); await pause(800); r = await dessin(p); assert(r.d.length >= 1 && r.d.every(x => x.src === 'atlas')); ok('zoom serré : ' + r.d.length + ' flèche(s)');
  await vue(p, 51.45, 3.0, 8); await pause(800); r = await dessin(p); const nb = r.d.filter(x => x.src === 'atlas').length;
  assert(nb >= 20 && r.d.length <= 150, JSON.stringify([r.c, r.d.length])); ok('vue large : ' + nb + ' flèches de l’atlas, ' + r.c.dem + ' mailles hors emprise');
  if (IMG) await p.screenshot({ path: IMG + '-large.png' });
  /* hors de l'emprise : Open-Meteo, comme avant */
  await p.evaluate(() => CURF.reset()); p.reseau.length = 0; await vue(p, 50.3, 0.2, 10);   /* reset : le délai après échec hors ligne ne doit pas retenir la demande */ await p.waitForFunction(() => CURF.stat.compte && !CURF.stat.compte.at && CURF.stat.compte.dem > 0, null, { timeout: 30000 }); await pause(2500);
  assert(p.reseau.some(u => /marine-api/.test(u))); ok('hors de l’emprise de l’atlas : Open-Meteo est demandé');
  assert(!p.errs.length, p.errs.join('\n')); ok('aucune erreur de page'); await p.ctx.close();
  if (ANCIEN) { const a = await ouvrir(b, ANCIEN);
    await vue(a, 51.40, 3.05, 12); await pause(6000);
    const x = await a.evaluate(async () => ({ n: MBT.info().ouvertes, e: MBT.list.map(e => MBT.state(e.key) && MBT.state(e.key).err).filter(Boolean), t: MBT.info().tuiles }));
    assert(x.n === 4 && !x.e.length && x.t > 0 && !a.errs.length, JSON.stringify([x, a.errs])); ok('version précédente : les quatre cartes s’ouvrent et se dessinent, tables ignorées');
    if (IMG) await a.screenshot({ path: IMG + '-ancien.png' }); await a.ctx.close(); }
  await b.close(); console.log(n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC : ' + e.message); process.exit(1); });
