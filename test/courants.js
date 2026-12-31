'use strict';
/* Couche « Courant » (Open-Meteo) : une flèche par maille du modèle (1/12°) de la zone visible, rien sur la terre ni sans donnée, avertissement,
   cache et quota ; courant du routage sur sa propre grille fine, vent et vagues inchangés.
   TOUT EST SIMULÉ (Open-Meteo Marine, masque EMODnet, fond de carte) : côtes grossières du pas de Calais, champ de courant inventé.
   Usage : NODE_PATH=$(npm root -g) node test/courants.js   ·   CAPTURES=dossier [PAGE=autre index.html AVANT=1] pour les seules captures */
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), zlib = require('zlib');
const M = require('./fixtures/om-mock.js');
const PAGE = 'file://' + (process.env.PAGE || path.join(__dirname, '..', 'www', 'index.html'));
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const pause = ms => new Promise(r => setTimeout(r, ms));

/* côtes [lat, lon] très simplifiées */
const COTES = [
  [[50.6, -0.2], [50.77, 0.3], [50.91, 0.97], [51.07, 1.17], [51.12, 1.33], [51.17, 1.4], [51.33, 1.43], [51.39, 1.44], [51.38, 0.9], [51.9, 0.6], [51.9, -0.2]],
  [[49.9, 1.3], [50.4, 1.56], [50.72, 1.59], [50.87, 1.58], [50.93, 1.75], [50.98, 1.95], [51.04, 2.3], [51.09, 2.55], [51.23, 2.9], [51.36, 3.3], [49.9, 3.6]]];
const terre = (la, lo) => COTES.some(P => { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][0] > la) !== (P[j][0] > la) && lo < (P[j][1] - P[i][1]) * (la - P[i][0]) / (P[j][0] - P[i][0]) + P[i][1]) d = !d; return d; });
const maille = x => Math.round(x * 12) / 12;
function voisineMer(la, lo) { for (let r = 1; r < 8; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const a = maille(la) + i / 12, b = maille(lo) + j / 12; if (!terre(a, b)) return [a, b]; } return null; }
const vitesse = (la, lo) => .6 + 2.8 * Math.exp(-(((la - 51.02) / .14) ** 2 + ((lo - 1.5) / .22) ** 2));   // nœuds, fort dans le détroit
const CUR = { urls: [], points: 0 };
function marine(u) {
  const q = new URL(u).searchParams, las = q.get('latitude').split(',').map(Number), los = q.get('longitude').split(',').map(Number), vars = q.get('hourly').split(','), nd = +q.get('forecast_days') || 7;
  const t0 = Math.floor(Date.now() / 86400e3) * 86400, time = Array.from({ length: nd * 24 }, (_, i) => t0 + i * 3600);
  CUR.urls.push(u); if (vars.includes('ocean_current_velocity')) CUR.points += las.length;
  const R = las.map((la, k) => { let a = maille(la), b = maille(los[k]), vide = false;
    if (terre(a, b)) { if (q.get('cell_selection') === 'nearest') vide = true; else [a, b] = voisineMer(la, los[k]) || (vide = true, [a, b]); }
    const h = {}, U = {}; for (const v of vars) { const f = v === 'ocean_current_velocity' ? vitesse(a, b) * 1.852 : v === 'ocean_current_direction' ? 45 : v === 'sea_level_height_msl' ? 1 : /direction/.test(v) ? 250 : /period/.test(v) ? 6 : .8;
      h[v] = time.map(() => vide ? null : +f.toFixed(3)); U[v] = v === 'ocean_current_velocity' ? 'km/h' : ''; }
    return { latitude: a, longitude: b, utc_offset_seconds: 0, hourly_units: U, hourly: { time, ...h } }; });
  return R.length === 1 ? R[0] : R;
}
/* PNG RGBA minimal */
const crcT = (() => { const t = []; for (let k = 0; k < 256; k++) { let c = k; for (let j = 0; j < 8; j++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[k] = c >>> 0 } return t })();
const crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0 };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]) };
function png(W, H, px) { const raw = Buffer.alloc((W * 4 + 1) * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) raw.set(px(x, y), y * (W * 4 + 1) + 1 + x * 4);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); }
const TUILES = new Map();
function tuile(z, x, y) { const k = z + '/' + x + '/' + y; if (!TUILES.has(k)) { const N = 2 ** z * 256; TUILES.set(k, png(256, 256, (i, j) => { const lo = (x * 256 + i) / N * 360 - 180, la = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y * 256 + j) / N))) * 180 / Math.PI; return terre(la, lo) ? [222, 214, 186, 255] : [170, 205, 230, 255]; })); } return TUILES.get(k); }

async function ouvrir(b, { vp = { width: 1280, height: 800 }, wms = true, meteo = true, mer = () => null } = {}) {
  const c = await b.newContext({ viewport: vp, serviceWorkers: 'block' });
  await c.addInitScript(() => { if (!localStorage.getItem('__init')) { localStorage.setItem('__init', '1'); localStorage.setItem('cfg', JSON.stringify({ src: 'signalk', lang: 'fr', boat: 'Albatros' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); } });
  await c.route('**/*', async r => {
    const u = r.request().url(), h = { 'access-control-allow-origin': '*' }; if (u.startsWith('file:') || u.startsWith('data:') || u.startsWith('blob:')) return r.continue();
    if (u.includes('marine-api.open-meteo.com')) { const m = mer(); if (m === 'coupe') return r.abort(); const R = marine(u); if (m === 'vide') for (const x of [].concat(R)) for (const k in x.hourly) if (k !== 'time') x.hourly[k] = x.hourly[k].map(() => null); return r.fulfill({ contentType: 'application/json', headers: h, body: JSON.stringify(R) }); }
    if (!meteo && u.includes('api.open-meteo.com/v1/forecast')) return r.abort();
    if (u.includes('ows.emodnet-bathymetry.eu/wms') && wms) { const q = new URL(u).searchParams, W = +q.get('width'), H = +q.get('height'), [w, s, e, nn] = q.get('bbox').split(',').map(Number); return r.fulfill({ contentType: 'image/png', headers: h, body: png(W, H, (x, y) => terre(nn - (y + .5) / H * (nn - s), w + (x + .5) / W * (e - w)) ? [0, 0, 0, 0] : [60, 130, 200, 255]) }); }
    const t = u.match(/tile\.openstreetmap\.org\/(\d+)\/(\d+)\/(\d+)\.png/); if (t) return r.fulfill({ contentType: 'image/png', headers: h, body: tuile(+t[1], +t[2], +t[3]) });
    const x = M.respond(u, M.dayShift()); if (x) return r.fulfill({ status: x.status, contentType: 'application/json', headers: h, body: JSON.stringify(x.body) });
    return r.abort();
  });
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(PAGE); await pause(2200); p.ctx = c; return p;
}
async function couche(p, z = 10) {
  await p.evaluate(z => { go('map'); MV.auto = false; MV.lat = 51.02; MV.lon = 1.55; MV.z = z; scheduleDraw(); }, z); await pause(600);
  await p.evaluate(() => { $('#fxCard').classList.remove('hide'); const s = $('#fxLayer'); s.value = 'cur'; s.onchange({ target: s }); });
}
const attendre = async (p, f, ms = 15000) => { for (let t = 0; t < ms; t += 200) { if (await p.evaluate(f)) return true; await pause(200); } return false; };
const prete = p => attendre(p, () => CURF.stat.dessin.length > 0 && !CURF.stat.attente && !CURF.etat());

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  if (process.env.CAPTURES) {
    for (const [nom, vp] of [['ordinateur', { width: 1280, height: 800 }], ['telephone', { width: 390, height: 844 }]]) {
      const p = await ouvrir(b, { vp }); await couche(p); if (process.env.AVANT) await pause(6000); else { await prete(p); await pause(1200); }
      await p.screenshot({ path: path.join(process.env.CAPTURES, `courants-${process.env.AVANT ? 'avant' : 'apres'}-${nom}.png`) }); await p.ctx.close();
    }
    await b.close(); return;
  }
  let p = await ouvrir(b); await couche(p); assert(await prete(p), JSON.stringify(await p.evaluate(() => [CURF.stat, CURF.etat()])));
  const D = await p.evaluate(() => CURF.stat.dessin), S = await p.evaluate(() => ({ ...CURF.stat, dessin: 0 }));
  assert(D.length > 30 && D.every(f => Math.abs(f.lat * 12 - Math.round(f.lat * 12)) < 1e-6 && Math.abs(f.lon * 12 - Math.round(f.lon * 12)) < 1e-6)); ok(D.length + ' flèches, toutes sur un point du modèle du modèle (1/12°)');
  assert(D.every(f => !terre(f.lat, f.lon))); ok('aucune flèche sur la terre');
  assert(D.every(f => Math.abs(f.ang - 45) < .1 && Math.abs(f.m - vitesse(f.lat, f.lon)) < .01)); ok('valeur de la maille telle quelle : km/h → nœuds (max ' + Math.max(...D.map(f => f.m)).toFixed(1) + ' nd), direction « vers » 045° (nord-est)');
  const cur = CUR.urls.filter(u => /hourly=ocean_current_velocity,ocean_current_direction&/.test(u) && /cell_selection=nearest/.test(u)); assert(cur.length === S.demandes && S.points <= 300); ok(S.demandes + ' requête(s), ' + S.points + ' mailles demandées, cell_selection=nearest');
  const c0 = CUR.urls.length; await p.evaluate(() => { FX.t = 5; FX.key = ''; scheduleDraw(); }); await pause(900); await p.evaluate(() => { MV.lon += .02; scheduleDraw(); }); await pause(1500);
  assert.strictEqual(await p.evaluate(() => CURF.stat.demandes), S.demandes); ok('autre heure, petit déplacement : aucun nouvel appel (cache)');
  const T = await p.evaluate(() => { const t = LAST.t0; const f = CURF.stat.dessin[CURF.stat.dessin.length >> 1]; return { mer: CURF.at(f.lat, f.lon, t), terre: CURF.at(50.8, 1.75, t), note: $('#fxSrc').textContent, lbl: $('#fxLbl').textContent, pause: fxPauseWhy() }; });
  assert(T.mer && !T.terre && T.pause === 'static'); ok('toucher : valeur en mer, rien à terre ; pas de particules');
  assert(/modèle à 8 km/.test(T.note) && /atlas officiel/.test(T.note) && !/coche « Courants »/.test(T.lbl)); ok('avertissement sur la couche');
  for (const [vp, q] of [['ordinateur', p], ['téléphone', await ouvrir(b, { vp: { width: 390, height: 844 } })]]) { if (q !== p) { await couche(q); await prete(q); }
    assert(await q.evaluate(() => { const e = $('#fxCurW'), r = e.getBoundingClientRect(); return r.height > 0 && r.bottom <= innerHeight && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && /sous-estimé/.test(e.textContent); }), vp); if (q !== p) await q.ctx.close(); }
  ok('mise en garde visible à l\'écran, ordinateur et téléphone');
  await p.evaluate(() => { const s = $('#fxLayer'); s.value = 'wind'; s.onchange({ target: s }); }); await pause(300); assert(!/8 km/.test(await p.evaluate(() => $('#fxSrc').textContent))); ok('autres couches : pas d\'avertissement');

  /* routage : courant à part, au pas du modèle ; vent et vagues inchangés */
  const R = await p.evaluate(async () => { const bb = bboxOf([{ lat: 50.9, lon: 1.25 }, { lat: 51.15, lon: 1.85 }]);
    const A = await loadAll(bb, 'auto', 'om', true, () => {}), B = await loadAll(bb, 'auto', 'om', true, () => {}, true), t = Date.now(), a = makeSampler(A)(51.02, 1.5, t), c = makeSampler(B)(51.02, 1.5, t);
    return { wx: JSON.stringify(A.wx) === JSON.stringify(B.wx), wave: JSON.stringify(A.wave) === JSON.stringify(B.wave), pas: [B.cur.lats[1] - B.cur.lats[0], B.cur.lons[1] - B.cur.lons[0]], avant: Math.hypot(a.cu, a.cv), apres: Math.hypot(c.cu, c.cv), n: B.cur.lats.length * B.cur.lons.length, cout: WXSRC.cost(bb, 'om', true, true).calls, calls: B.meta.calls }; });
  assert(R.wx && R.wave); ok('routage : grilles de vent et de vagues identiques à avant');
  const vrai = vitesse(maille(51.02), maille(1.5));
  assert(R.n <= 240 && R.pas.every(x => x < .17 + 1e-9) && R.cout === R.calls && Math.abs(R.apres - vrai) < Math.abs(R.avant - vrai)); ok('courant du routage : ' + R.n + ' points, pas ' + (R.pas[0] * 12).toFixed(0) + '/12° ; au milieu du détroit ' + R.apres.toFixed(2) + ' nd (grille d\'avant ' + R.avant.toFixed(2) + ', modèle ' + vrai.toFixed(2) + ')');
  await p.evaluate(() => { cfg.rtAvoid = false; cfg.avoidLand = false; go('route'); $('#rA').value = '50.9000, 1.2500'; $('#rB').value = '51.1500, 1.8500'; $('#rV').value = ''; $('#rT').value = toLocalInput(Date.now() + 3600e3); for (const i of ['rtAvoid', 'avoidLand']) if ($('#' + i)) $('#' + i).checked = false; $('#rCur').checked = true; $('#rGo').click(); });
  assert(await attendre(p, () => plan && plan.warns && plan.warns.includes(FX_CUR_WARN), 60000), await p.evaluate(() => $('#rSt') ? $('#rSt').textContent : JSON.stringify(plan && plan.warns))); ok('routage calculé : avertissement dans les remarques (repris par le compte rendu)');
  /* requête détaillée en échec, le routage garde un courant (grille large), annoncé */
  const F = await p.evaluate(async () => { WXSRC.reset(); const bb = bboxOf([{ lat: 50.6, lon: 0.4 }, { lat: 51.4, lon: 2.4 }]), f = window.fetch;
    window.fetch = (u, o) => /ocean_current.*cell_selection=nearest/.test(u) ? Promise.reject(new Error('coupé')) : f(u, o);
    const L = await loadAll(bb, 'auto', 'om', true, () => {}, true); window.fetch = f; return { cur: !!L.cur, w: L.warns.join(' | ') }; });
  assert(F.cur && /grille large/.test(F.w), JSON.stringify(F)); ok('détail refusé : courant de la grille large, annoncé');
  const Q = await p.evaluate(async () => { WXSRC.reset(); const bb = bboxOf([{ lat: 50.6, lon: 0.4 }, { lat: 51.4, lon: 2.4 }]), o = JSON.parse(localStorage.getItem('wxsrcQ') || 'null');
    for (let i = 0; i < 2; i++) await loadAll(bboxOf([{ lat: 45 + i, lon: -5 }, { lat: 49 + i, lon: 1 }]), 'auto', 'om', false, () => {});   // entame la minute
    const L = await loadAll(bb, 'auto', 'om', true, () => {}, true); return { cur: !!L.cur, n: L.cur && L.cur.lats.length * L.cur.lons.length, w: L.warns.join(' | ') }; });
  assert(Q.cur, JSON.stringify(Q)); ok('minute déjà entamée : courant gardé (' + Q.n + ' points)');
  const L = await p.evaluate(() => ['nl', 'en', 'de', 'es', 'da', 'sv', 'nb', 'fi', 'it', 'el', 'pt'].map(l => { I18N.setLang(l); return [l, tr(FX_CUR_WARN)]; }));
  assert(L.every(([, t]) => t && !/modèle à 8 km/.test(t)) && new Set(L.map(x => x[1])).size === 11); ok('avertissement traduit dans les 11 autres langues');
  assert(!p.errs.length, p.errs.join(' | ')); ok('aucune erreur JavaScript'); await p.ctx.close();


  /* retours d'essai sur tablette : zoom serré, +36 h, sans météo de zone, raison dite panneau réduit */
  const tab = { width: 1280, height: 800 };
  p = await ouvrir(b, { vp: tab }); await couche(p, 14); assert(await prete(p), JSON.stringify(await p.evaluate(() => [CURF.stat, CURF.etat()])));
  ok('zoom serré (z14) : ' + await p.evaluate(() => CURF.stat.dessin.length) + ' flèche(s) de la maille vue');
  await p.evaluate(() => { MV.z = 10; FX.t = 36; $('#fxT').value = 36; FX.key = ''; updFxLbl(); scheduleDraw(); }); await pause(1500);
  assert(await prete(p)); ok('échéance +36 h : flèches affichées'); await p.ctx.close();
  p = await ouvrir(b, { meteo: false }); await couche(p); assert(await prete(p), JSON.stringify(await p.evaluate(() => [!!LAST, CURF.stat, CURF.etat()])));
  assert(!(await p.evaluate(() => !!LAST))); ok('météo de la zone en échec : les courants s’affichent quand même'); await p.ctx.close();
  const reduit = async (p, motif) => { await p.evaluate(() => fxFold(true)); assert(await attendre(p, () => $('#fxBarT').textContent.length > 0), 'barre vide'); const t = await p.evaluate(() => $('#fxBarT').textContent); assert(motif.test(t), t); return t; };
  let etatMer = 'coupe'; p = await ouvrir(b, { mer: () => etatMer }); await couche(p); await pause(2500); ok('réseau coupé, panneau réduit : ' + await reduit(p, /HORS LIGNE|Courants indisponibles/)); await p.ctx.close();
  p = await ouvrir(b, { mer: () => 'vide' }); await couche(p); await pause(2500); ok('réponse vide, panneau réduit : ' + await reduit(p, /Pas de données de courant/)); await p.ctx.close();
  p = await ouvrir(b); await p.evaluate(() => localStorage.setItem('curfQ', JSON.stringify({ d: new Date().toISOString().slice(0, 10), n: 3000 }))); await couche(p); await pause(2500); ok('quota atteint, panneau réduit : ' + await reduit(p, /Quota/)); await p.ctx.close();
  /* trajet affiché : « en cours » par défaut, croix pour y revenir ; bouton « Météo » */
  p = await ouvrir(b);
  await p.evaluate(async () => { const t = Date.now() - 864e5; await db.put('trips', { id: 't1', name: 'Navigation démo', start: t, end: t + 36e5, points: [{ t, lat: 51.3, lon: 2.9 }, { t: t + 36e5, lat: 51.35, lon: 3 }] }); go('map'); await fillMapSel(); await drawMapSel(); });
  assert.strictEqual(await p.evaluate(() => $('#mapSel').value), 'live'); assert(!(await p.evaluate(() => !!document.querySelector('.u2-qx')))); ok('sans trajet en cours : « Trajet en cours » choisi, pas le dernier trajet');
  await p.evaluate(() => { const s = $('#mapSel'); s.value = 't1'; s.dispatchEvent(new Event('change')); }); await pause(900); await p.evaluate(() => fillMapSel()); assert.strictEqual(await p.evaluate(() => $('#mapSel').value), 't1');
  assert(await p.locator('#rpOpen').isVisible()); await p.locator('#mapName .u2-qx').click(); await pause(600);
  assert.strictEqual(await p.evaluate(() => $('#mapSel').value), 'live'); assert(!(await p.locator('#rpOpen').isVisible())); ok('trajet choisi à la main gardé ; la croix revient au trajet en cours et retire « Relire »');
  await p.evaluate(() => U2CARTE.calques()); await pause(500); const tu = await p.evaluate(() => { const b = document.querySelector('.u2-tuile[data-t=vent]'); return [b.textContent.trim(), b.title]; }); assert.deepStrictEqual(tu, ['Météo', 'Météo animée']); ok('« Calques et outils » : bouton « Météo »');
  assert(!p.errs.length, p.errs.join(' | ')); await p.ctx.close();

  p = await ouvrir(b, { wms: false }); await couche(p); await attendre(p, () => CURF.stat.dessin.length > 0 && !CURF.stat.attente);
  const H = await p.evaluate(() => ({ e: CURF.etat(), d: CURF.stat.dessin })); assert(/Côte non vérifiée/.test(H.e) && H.d.every(f => !terre(f.lat, f.lon))); ok('masque EMODnet injoignable : signalé, les mailles de terre restent vides');
  assert(!p.errs.length, p.errs.join(' | ')); await b.close(); console.log(n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
