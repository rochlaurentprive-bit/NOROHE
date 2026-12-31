'use strict';
/* sauvegarde complète. Remplir, exporter, vider (autre navigateur neuf), restaurer, comparer clé par clé : en clair, protégée par une phrase secrète,
   et avec une sauvegarde faite par la version publique (origin/main). Puis l'écran de transition depuis la version 4, sur Android simulé. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const WWW = path.join(__dirname, '..', 'www'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sauv-')), pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0, ko = 0; const ok = (c, m, d) => { n++; if (!c) ko++; console.log((c ? '  ✓ ' : '  ✗ ECHEC ') + m + (c || d == null ? '' : ' : ' + String(d).slice(0, 900))) };
const PHRASE = 'galet marin tranquille huit';
/* page publique : celle d'origin/main, ou un fichier donné (NOROHE_41) quand la branche n'est pas là */
let vieille = null; try { vieille = process.env.NOROHE_41 ? fs.readFileSync(process.env.NOROHE_41) : execFileSync('git', ['show', 'origin/main:www/index.html'], { cwd: path.join(__dirname, '..'), maxBuffer: 64e6 }) } catch (e) { }
const serveur = vieux => new Promise(res => { const s = http.createServer((q, r) => { const u = q.url.split('?')[0]; if (u === '/' && vieux) return r.end(vieille); const f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end() } r.end(fs.readFileSync(f)) }); s.listen(0, '127.0.0.1', () => res({ s, U: `http://127.0.0.1:${s.address().port}/` })) });

/* ---------- jeu de données : au moins une valeur par rubrique ---------- */
const T0 = Date.UTC(2026, 5, 14, 8);
const CFG = { src: 'signalk', gpsSrc: 'phone', host: '10.0.0.7:3000', ydHost: '192.168.4.9', ydPort: 1470, cerbo: '10.0.0.8', lang: 'fr', boat: 'Essai', boatTyped: true, look: 'relief', draft: 1.95, draftUser: 1, loa: 10.2,
  alOn: true, alSoc: 41, alFuel: 22, alWater: 17, alTemp: 97, heelAlert: 27, wOn: true, wDepth: 3.4, wDepthSafe: 4.6, wWind: 29, wBaro: true, ancR: 47, ancMargin: 13, ancChain: 40, ancAhead: 5, ancVol: 80, aisOn: true, aisMin: 7, aisMe: '205123456',
  tideAl: true, tideMin: 25, cfW: 21, cfH: 1.3, cruise: 6.4, noGo: 43, batAh: 210, reserve: 24, isoLv: '2,5,10', rtMargin: 2, rtMarks: true, seaD1: 3, seaM1: 5, fuelL: 130, polarPerf: 0.93, dialOrder: ['wind', 'speed'], kPoint: 'cle-point-essai', kMap: 'cle-map-essai', apEnable: true, apAck: true, apTestOk: true };
async function remplir(P) {
  await P.evaluate(async ({ T0, CFG }) => {
    Object.assign(cfg, CFG);
    cfg.vble = { v: 1, src: 'ble', stale: 180, bkKeys: false, devs: [{ id: 'v1', name: 'Moniteur', addr: 'AA:BB:CC:00:11:22', key: '00112233445566778899aabbccddeeff', role: 'batt', el: {}, src: '' }] };
    saveCfg();
    const pose = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    pose('wp', [{ lat: 51.61, lon: 3.92, name: 'A' }, { lat: 51.7, lon: 3.6, name: 'B' }]);
    pose('fuelFills', [{ id: 'f1', t: T0, L: 42, h: 312, full: true, price: 1.9, note: 'quai' }]);
    pose('maint', [{ id: 'm1', t: T0, h: 300, txt: 'Vidange', cat: 'engine' }]);
    pose('ancH', [{ id: 'h1', t: T0, lat: 51.6, lon: 4, max: 21 }]);
    pose('polar', { tws: [6, 12, 20], twa: [40, 90, 150], bs: [[4, 5.5, 6], [5, 7, 7.6], [4, 6.2, 7.4]] });
    pose('escales', [{ id: 'e1', name: 'Bruinisse', type: 'port', lat: 51.66, lon: 4.1, notes: 'ponton C', visits: [{ id: 'v1', a: T0, d: T0 + 36e5, trip: 't1' }], _m: T0 }]);
    pose('navc', { fixes: [{ id: 'x1', t: T0, lat: 51.6, lon: 3.9, k: 'gps' }], lops: [], dr: null, prm: {} });
    pose('theme', 'night'); pose('mapGrid', '1'); pose('mbtMode', 'replace'); pose('plcRecent', [{ name: 'Zierikzee', lat: 51.65, lon: 3.92 }]); pose('depMem', { chef: 'Lea' });
    pose('u2NoteBrouillon', 'Brouillon en cours'); pose('apLog', [{ t: T0, m: 'essai' }]);
    pose('offAreas', [{ id: 'o1', t: T0, lat: 51.6, lon: 3.9, n: 320, bytes: 4e6 }]); pose('ancS', { on: false });
    pose('cleFuture', 'une clé que ce code ne connaît pas');
    await db.put('trips', { id: 't1', start: T0, end: T0 + 36e5, name: 'Essai de sauvegarde', points: [{ t: T0, lat: 51.6, lon: 3.9, sog: 5 }, { t: T0 + 6e5, lat: 51.62, lon: 3.95, sog: 6 }], dist: 2.2 });
    await db.put('notes', { id: 'n1', trip: 't1', t: T0, kind: 'note', text: 'Une note' });
    await db.put('photos', { id: 'p1', trip: 't1', t: T0, lat: 51.6, lon: 3.9, blob: new Blob([new Uint8Array([255, 216, 255, 1, 2, 3])], { type: 'image/jpeg' }) });
    await db.put('audit', { id: 'a1', t: T0, act: 'entry_edit', trip: 't1' });
    await db.put('energy', { id: '2026-06-14', pts: [[T0, 81, 12.8]] });
  }, { T0, CFG });
}
/* parties qui n'existent que dans la nouvelle version, ou qui passent par les modules */
async function remplir2(P, neuf) {
  await P.evaluate(async neuf => {
    cfg.apEnable = true; await db.put('grib', { id: 'g1', name: 'zelande.grb2', buf: new ArrayBuffer(8), at: Date.now() });
    IDENT.set('call', 'OR1234'); IDENT.set('mmsi', '205123456'); IDENT.S().crew.push({ id: 'c1', first: 'Lea', last: 'Essai', role: 'skipper', aboard: true, nat: 'BE' }); IDENT.save();
    await DOCS.putMany([{ id: 'd1', title: 'Assurance', kind: 'insurance', cat: 'boat', num: 'POL-77', expires: '2027-04-01', notes: '', created: 1, pages: [] }]);
    if (neuf) { const L = window.PLAN2 && PLAN2.lire ? PLAN2.lire() : null; if (L) PLAN2.enregistrer(L); cfg.plan2s = ['sig-main-1', 'sig-main-2']; saveCfg() }
  }, neuf); await pause(500);
}
const photo = P => P.evaluate(async () => {
  const o = {}, L = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); L[k] = localStorage.getItem(k) } o.ls = L;
  const net = a => a.map(x => { const y = { ...x }; delete y._m; return y }).sort((a, b) => a.id < b.id ? -1 : 1);
  for (const s of ['trips', 'notes', 'audit', 'energy', 'photos', 'grib']) o[s] = net(await db.all(s)); o.photos = await Promise.all(o.photos.map(async p => ({ ...p, blob: [...new Uint8Array(await p.blob.arrayBuffer())] }))); o.grib = o.grib.map(g => g.name);
  o.docs = net((await DOCS.raw())).map(d => ({ ...d, mt: undefined })); o.ident = JSON.parse(JSON.stringify(IDENT.S())); return o });
/* même contenu, sans tenir compte de l'ordre des champs */
const canon = v => { if (typeof v === 'string') { try { const o = JSON.parse(v); if (o && typeof o === 'object') return canon(o) } catch (e) { } return v } if (Array.isArray(v)) return v.map(canon); if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== undefined && k !== '_m' && k !== 'notified' && k !== 'pin').map(k => [k, canon(v[k])])); return v };
const eg = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
/* ne reviennent pas, et c'est voulu : la liste est écrite ici en clair pour qu'un oubli ajouté dans l'application soit vu */
const VOULU = /^(ackResp|piInit|syncState|syncM|syncLast|mob|ancS|ancW|lastPos|logrec|tideCache|anchCache|wxsrcCache|wxsrcQ|wxsrcZone|offAreas|offDepth|mbtiles|tilesPurge40s|rtTss4|noroheAvant|myboatCrypt|myboatCryptF|myboatIdent|docsDue|escProp|sauvCartes|sauvV4|sauvReg|apTest)$/;
const VOULU_CFG = ['apEnable', 'apAck', 'apTestOk', 'apAuAck'];
/* vivent toutes seules : l'heure ou la position les réécrit à chaque lancement */
const VIVANT = /^(bdHist|setOpen|ckDay|wlBaro|escIn|pnxMet)$/;

async function navigateur() { return chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }) }
async function page(b, U, init) {
  const c = await b.newContext({ viewport: { width: 1000, height: 900 }, locale: 'fr-FR', serviceWorkers: 'block', acceptDownloads: true });
  await c.addInitScript(() => { localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1') }); if (init) await c.addInitScript(init);
  const P = await c.newPage(); P.errs = []; P.dits = []; P.on('pageerror', e => P.errs.push(e.message)); P.on('dialog', d => { P.dits.push(d.message()); (/activer maintenant/i.test(d.message()) ? d.dismiss() : d.accept()).catch(() => { }) });
  await P.goto(U); await P.waitForFunction(() => window.APP_BOOTED, null, { timeout: 60000 }); await pause(1500); return P }
async function exporter(P, nom) {
  const f = path.join(tmp, nom + '.json');
  const [dl] = await Promise.all([P.waitForEvent('download', { timeout: 60000 }), (async () => { await P.evaluate(() => { document.getElementById('bExport').click() }); await pause(400); if (await P.$('#svTout')) await P.click('#svTout') })()]);
  await dl.saveAs(f); return JSON.parse(fs.readFileSync(f)) }
async function restaurer(P, nom, phrase) {
  await P.setInputFiles('#bImport', path.join(tmp, nom + '.json'));
  if (phrase) { await P.waitForSelector('.mbm input[type=password]', { timeout: 30000 }); await P.fill('.mbm input[type=password]', phrase); await P.click('.mbm button:has-text("Ouvrir la sauvegarde")') }
  await P.waitForSelector('#svFinM', { timeout: 90000 }); const t = await P.evaluate(() => document.getElementById('svFinM').innerText);
  const redemarre = await P.evaluate(() => !!localStorage.getItem('sauvReg'));
  if (redemarre) { await Promise.all([P.waitForNavigation({ timeout: 60000 }), P.click('#svFin')]); await P.waitForFunction(() => window.APP_BOOTED, null, { timeout: 60000 }) } else await P.click('#svFin');
  await pause(1800); return t }
function comparer(A, B, titre, cles) {
  const perdus = [], differents = [];
  for (const k of Object.keys(A.ls)) { if (k === 'cfg' || VOULU.test(k) || VIVANT.test(k)) continue; if (B.ls[k] == null) perdus.push(k); else if (!eg(A.ls[k], B.ls[k])) { let i = 0; const u = JSON.stringify(canon(A.ls[k])), w = JSON.stringify(canon(B.ls[k])); while (u[i] === w[i]) i++; differents.push(k + ' …' + u.slice(Math.max(0, i - 40), i + 120) + ' => …' + w.slice(Math.max(0, i - 40), i + 120)) } }
  ok(!perdus.length, `${titre} : aucune clé perdue (${Object.keys(A.ls).length} clés)`, perdus.join(', ')); ok(!differents.length, `${titre} : mêmes valeurs`, differents.join(' | '));
  const a = JSON.parse(A.ls.cfg), c = JSON.parse(B.ls.cfg), sans = cles ? VOULU_CFG : [...VOULU_CFG, 'kPoint', 'kMap'], v = Object.keys(a).filter(k => !sans.includes(k) && k !== 'vble' && !eg(a[k], c[k]));
  ok(!v.length, `${titre} : ${Object.keys(a).length} réglages identiques un par un`, v.map(k => `${k} ${JSON.stringify(a[k])} => ${JSON.stringify(c[k])}`).join(' | '));
  const d = o => (o.vble.devs || []).map(x => [x.addr.toUpperCase(), x.name, x.role, cles ? x.key : '']); ok(eg(d(a), d(c)) && c.vble.src === 'ble' && c.vble.stale === 180, `${titre} : appareils Victron`, JSON.stringify([d(a), d(c)]));
  for (const s of ['trips', 'notes', 'photos', 'audit', 'energy']) ok(A[s].length && eg(A[s], B[s]), `${titre} : ${s} (${A[s].length})`, JSON.stringify([A[s], B[s]]));
  ok(eg(A.docs, B.docs) && A.docs.length === 1, `${titre} : documents`, JSON.stringify([A.docs, B.docs])); ok(Object.keys(A.ident).every(k => eg(A.ident[k], B.ident[k])), `${titre} : identité et équipage`, JSON.stringify([A.ident, B.ident]));
}

(async () => {
  const N = await serveur(), b = await navigateur();

  /* ---------- 1. en clair ---------- */
  console.log('Sauvegarde sans phrase');
  let P = await page(b, N.U); await remplir(P); await P.reload(); await pause(3500); await remplir2(P, true);
  let A = await photo(P); const c0 = JSON.parse(A.ls.cfg);
  ok(c0.ui === '2', 'nouvelle interface par défaut'); ok(['wp', 'fuelFills', 'maint', 'ancH', 'polar', 'escales', 'navc', 'cleFuture'].every(k => (A.ls[k] || '').length > 8), 'le jeu de données est en place');
  await P.evaluate(() => { CRYUI.protectAsk = async () => '' });
  let j = await exporter(P, 'clair'); const brut = JSON.stringify(j);
  ok(!!j.ident && j.docs, 'identité et documents non cochés : la question est posée, « Tout inclure » les met dans le fichier');
  ok(!/cle-point-essai|cle-map-essai|00112233445566778899aabbccddeeff/.test(brut), 'aucune clé Windy ou Victron en clair dans le fichier');
  ok(j.tirant === 1.95 && eg(j.cartes.grib, ['zelande.grb2']) && j.cartes.zones.length === 1, 'cartes et GRIB : seulement leur liste', JSON.stringify(j.cartes));
  let Q = await page(b, N.U), dit = await restaurer(Q, 'clair'), B = await photo(Q);
  A.ls = (await photo(P)).ls; comparer(A, B, 'En clair', false);
  ok(/Clés à ressaisir\s*Windy, Victron/.test(dit), 'l’écran dit quelles clés ressaisir', dit); ok(!/illisibles|non repris/.test(dit), 'fichier sain : rien n’est dit illisible', dit); ok(/GRIB/.test(dit) && /à retélécharger/.test(dit), 'l’écran dit que cartes et GRIB n’y sont pas'); ok(/Pilote automatique/.test(dit), 'l’écran dit que le pilote est à réactiver');
  ok(await Q.evaluate(() => cfg.draft) === 1.95, 'tirant d’eau repris');
  const li = await Q.evaluate(async () => { go('set'); document.querySelector('#v-set details[data-g="storage"]').open = true; await stoRender(); return document.getElementById('sauvCart').innerText }); ok(/51,60° N 3,90° E/.test(li) && /zelande\.grb2/.test(li), 'liste des cartes à retélécharger', li);
  const zone = await Q.evaluate(async () => { document.querySelector('#sauvCart [data-z]').click(); await new Promise(r => setTimeout(r, 900)); return [MV.lat, MV.lon, document.getElementById('v-map').classList.contains('on'), !document.getElementById('offCard').classList.contains('hide')] }); ok(Math.abs(zone[0] - 51.6) < .03 && Math.abs(zone[1] - 3.9) < .08 && zone[2] && zone[3], '« Aller à cette zone » : la carte y est, le téléchargement est ouvert', JSON.stringify(zone));
  await Q.evaluate(async () => { go('set'); await stoRender(); document.querySelector('#sauvCart [data-ok]').click() }); ok(await Q.evaluate(() => !document.getElementById('sauvCart') && !localStorage.getItem('sauvCartes')), '« C’est fait » retire la liste');
  ok(!P.errs.length && !Q.errs.length, 'aucune erreur', [...P.errs, ...Q.errs].join(' | '));
  /* ---------- 2. tirant d'eau : la plus grande valeur ---------- */
  console.log('Tirant d’eau');
  for (const [ici, attendu] of [['2,4', 2.4], ['1,5', 1.95]]) { await Q.context().close(); Q = await page(b, N.U); await Q.evaluate(v => { const e = document.getElementById('id_draft'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })) }, ici);
    await Q.setInputFiles('#bImport', path.join(tmp, 'clair.json')); await Q.waitForSelector('#svFinM', { timeout: 60000 }); const m = await Q.evaluate(() => (document.getElementById('tirMsg') || {}).innerText || ''), dansFin = /plus grande valeur/.test(await Q.evaluate(() => document.getElementById('svFinM').innerText)); await Promise.all([Q.waitForNavigation(), Q.click('#svFin')]); await Q.waitForFunction(() => window.APP_BOOTED); await pause(1500);
    ok(await Q.evaluate(() => cfg.draft) === attendu && /plus grande valeur/.test(m) && dansFin, `appareil à ${ici} m, fichier à 1,95 m : ${attendu} m après le redémarrage, et c’est dit`, m) }
  await Q.context().close();
  /* ---------- 3. protégée par une phrase ---------- */
  console.log('Sauvegarde protégée par une phrase secrète');
  await P.evaluate(p => { CRYUI.protectAsk = async () => p }, PHRASE); j = await exporter(P, 'phrase');
  ok(j.secure && !j.ident && !j.docs && !/POL-77|cle-point-essai|00112233445566778899aabbccddeeff/.test(JSON.stringify(j)), 'identité, documents et clés illisibles dans le fichier');
  Q = await page(b, N.U); dit = await restaurer(Q, 'phrase', PHRASE); B = await photo(Q); A.ls = (await photo(P)).ls; comparer(A, B, 'Avec phrase', true);
  ok(!/ressaisir/.test(dit), 'aucune clé à ressaisir'); await Q.context().close();
  Q = await page(b, N.U); dit = await restaurer(Q, 'phrase', 'mauvaise phrase du tout'); B = await photo(Q);
  ok(/recommence avec la bonne phrase/.test(dit) && !B.docs.length && B.trips.length === 1, 'mauvaise phrase : c’est dit, le reste revient', dit); await Q.context().close(); await P.context().close();
  /* ---------- 4. fichier de la version publique ---------- */
  console.log('Sauvegarde de la version publique');
  if (!vieille) ok(false, 'version publique introuvable (origin/main, ou NOROHE_41=fichier)');
  else { const V = await serveur(true); P = await page(b, V.U); const ver = await P.evaluate(() => APP_VERSION); await remplir(P); await P.reload(); await pause(3500); await remplir2(P, false); await P.evaluate(() => { IDENT.setBk(true); CRYUI.protectAsk = async () => '' });
    A = await photo(P); j = await exporter(P, 'v4'); ok(/^4\./.test(ver) && !j.reglages, `fichier écrit par la version ${ver}`);
    Q = await page(b, N.U); dit = await restaurer(Q, 'v4'); B = await photo(Q);
    for (const s of ['trips', 'notes', 'photos', 'audit']) ok(A[s].length && eg(A[s], B[s]), `version 4 : ${s}`, JSON.stringify([A[s], B[s]]));
    for (const k of ['fuelFills', 'maint', 'escales']) ok(eg(A.ls[k], B.ls[k]), `version 4 : ${k}`, A.ls[k] + ' => ' + B.ls[k]);
    ok(eg(A.docs, B.docs) && B.ident.crew.length === 1, 'version 4 : documents et équipage'); ok(await Q.evaluate(() => cfg.draft) === 1.95, 'version 4 : tirant d’eau', await Q.evaluate(() => cfg.draft));
    ok(/pas dans ce fichier/.test(dit) && /source des données/.test(dit), 'version 4 : l’écran dit que les réglages n’y étaient pas', dit); await Q.context().close();
    /* mise à jour sur place : la version 4 a tourné ici, la 5 s'ouvre sur les mêmes données */
    const ls = A.ls; Q = await page(b, N.U, `if(!localStorage.getItem('cfg')){const o=${JSON.stringify(ls)};for(const k in o)localStorage.setItem(k,o[k])}`);
    ok(await Q.evaluate(() => document.documentElement.classList.contains('u2') && cfg.src === 'signalk'), 'mise à jour depuis la 4 : nouvelle interface, réglages gardés');
    await Q.evaluate(() => { const s = document.getElementById('u2Sw'); s.click() }); await Q.reload(); await pause(3000); ok(await Q.evaluate(() => !document.documentElement.classList.contains('u2') && cfg.ui === '1'), '« Nouvelle interface » décochée : l’ancienne revient et reste'); await Q.context().close(); await P.context().close(); V.s.close() }
  /* ---------- 5. écran de transition ---------- */
  console.log('Premier lancement sur Android');
  const andro = `Object.defineProperty(navigator,'userAgent',{get:()=>'Mozilla/5.0 (Linux; Android 15; essai) Chrome/140'});(()=>{const N=new Proxy({},{get:(_,k)=>k==='then'?undefined:k==='addListener'?async()=>({remove(){}}):async()=>({})}),n=['BluetoothLe','BoatLink','Haptics','Geolocation','LocalNotifications','Share','Filesystem'];window.Capacitor={isNativePlatform:()=>true,isPluginAvailable:()=>false,Plugins:Object.fromEntries(n.map(x=>[x,N]))}})()`;
  Q = await page(b, N.U, andro); await Q.waitForSelector('#sv4', { timeout: 15000 }); ok(await Q.evaluate(() => document.querySelectorAll('#sv4 li').length) === 3, 'trois étapes');
  ok(await Q.evaluate(() => { const r = [...document.querySelectorAll('#sv4 button')].map(e => e.getBoundingClientRect()); return r.every(x => x.height >= 44 && x.top >= 0 && x.bottom <= innerHeight) }), 'boutons entiers à l’écran');
  for (const [w, h] of [[390, 844], [844, 390], [800, 1280]]) { await Q.setViewportSize({ width: w, height: h }); await pause(600); ok(await Q.evaluate(() => { const m = [...document.querySelectorAll('.u2-mob')].find(e => e.getClientRects().length).getBoundingClientRect(), e = document.elementFromPoint(m.left + m.width / 2, m.top + m.height / 2), g = document.getElementById('sv4Go').getBoundingClientRect(); return !!e.closest('.u2-mob') && g.top >= 0 && g.bottom <= innerHeight }), `${w} × ${h} : MOB se touche, le bouton est à l’écran`) }
  await Q.evaluate(() => { window._al = true; AL.extra.push(chk => chk('essai', 'Alarme', window._al, !window._al)) }); await pause(3200);   // vraie alarme : le contrôle périodique ne l'efface pas
  const cache = await Q.evaluate(() => getComputedStyle(document.getElementById('sv4')).display); ok(cache === 'none', 'alarme en cours : l’écran s’efface', cache);
  await Q.evaluate(() => { const o = document.getElementById('mobOv'); window._al = false; alCheck(); o.classList.remove('hide') }); await pause(700); ok(await Q.evaluate(() => document.getElementById('sv4').hidden), 'MOB : l’écran reste effacé'); await Q.evaluate(() => { document.getElementById('mobOv').classList.add('hide'); document.getElementById('alBar').classList.add('hide') });
  await pause(900); ok(await Q.evaluate(() => !document.getElementById('sv4').hidden), 'alarme finie : il revient');
  const [fc] = await Promise.all([Q.waitForEvent('filechooser', { timeout: 8000 }), Q.click('#sv4Go')]); ok(!!fc, '« Choisir ma sauvegarde » ouvre le choix du fichier');
  await Q.reload(); await pause(5000); ok(!!(await Q.$('#sv4')), 'pas encore répondu : proposé de nouveau');
  await Q.click('#sv4Non'); await Q.reload(); await pause(5000); ok(!(await Q.$('#sv4')), '« Non » : plus jamais proposé'); await Q.context().close();
  Q = await page(b, N.U, andro); await Q.waitForSelector('#sv4', { timeout: 15000 }); await restaurer(Q, 'clair'); await pause(3500); ok(!(await Q.$('#sv4')) && await Q.evaluate(async () => (await db.all('trips')).length) === 1, 'sauvegarde restaurée : l’écran ne revient pas');
  await Q.context().close(); Q = await page(b, N.U); await pause(3000); ok(!(await Q.$('#sv4')), 'ordinateur : pas d’écran de transition');
  await b.close(); N.s.close(); console.log(ko ? `ECHEC : ${ko} sur ${n}` : `OK : ${n} contrôles`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error('ECHEC', e); process.exit(1) });
