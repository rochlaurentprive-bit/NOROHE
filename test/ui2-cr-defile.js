'use strict';
/* Compte rendu : sur grand écran chaque colonne défile seule (molette, pavé tactile), le jour est dit quand il change, deux écarts voisins ne font
   qu'une alerte, le PDF ne crée pas une page pour la fin d'une phrase. WWW= : autre dossier (version d'avant). */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWW || path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms)), IMG = process.env.IMG;
let ok = 0, ko = 0; const T = (n, c, d) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
/* réponse Open-Meteo de même forme que la vraie, pour les points demandés */
const reponse = url => {
  const u = new URL(url), la = u.searchParams.get('latitude').split(','), lo = u.searchParams.get('longitude').split(','), vars = u.searchParams.get('hourly').split(','), nd = +u.searchParams.get('forecast_days') || 7,
    t0 = Math.floor(Date.now() / 864e5) * 86400, ts = Array.from({ length: nd * 24 }, (_, i) => t0 + i * 3600);
  const val = (v, i) => /speed_10m$/.test(v) ? 13 + 6 * Math.sin(i / 7) : /gusts/.test(v) ? 19 + 9 * Math.sin(i / 7) : /wind_direction/.test(v) ? 235 + i % 40 : /direction/.test(v) ? (v.startsWith('swell') ? 262 : v.startsWith('ocean') ? 30 : 242)
    : /height/.test(v) ? (v.startsWith('swell') ? .6 : 1.4) : /period/.test(v) ? 8 : v === 'cloud_cover' ? (i * 11) % 100 : v === 'precipitation' ? (i % 9 === 5 ? .6 : 0) : v === 'pressure_msl' ? 1012 : v === 'ocean_current_velocity' ? 1.4 : 10;
  const un = (a, o) => ({ latitude: +a, longitude: +o, utc_offset_seconds: 0, hourly_units: { wind_speed_10m: 'kn', ocean_current_velocity: 'km/h' }, hourly: Object.assign({ time: ts }, Object.fromEntries(vars.map(v => [v, ts.map((_, i) => val(v, i))]))) });
  const L = la.map((a, i) => un(a, lo[i])); return JSON.stringify(L.length > 1 ? L : L[0]);
};
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/?ui=2';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  let reseau = true; const errs = [], demandes = [], c = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', locale: 'fr-FR' });
  await c.route(u => u.hostname !== '127.0.0.1', r => { const u = r.request().url(); if (!reseau || !/(api|marine-api)\.open-meteo\.com/.test(u)) return r.abort(); demandes.push(u); r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: reponse(u) }); });
  await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr', boat: 'Albatros', look: 'relief', rMode: 'adv' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U); await pause(2500);
  const R = (fn, a) => p.evaluate(fn, a), S = fn => p.evaluate('(()=>{const H=document.querySelector("#u2cr"),S=H&&H.shadowRoot;return (' + fn + ')(S,H)})()');
    await R(() => { window.loadDepthGrid = async bb => { const d = .01, rows = Math.ceil((bb.n - bb.s) / d) + 1, cols = Math.ceil((bb.e - bb.w) / d) + 1; return { bb, rows, cols, dLa: (bb.n - bb.s) / (rows - 1), dLo: (bb.e - bb.w) / (cols - 1), v: new Float32Array(rows * cols).fill(-20), cellNM: .6, fail: 0 }; };
      WP = [{ lat: 51.62, lon: 3.67 }, { lat: 51.8, lon: 3.65 }, { lat: 52.45, lon: 4.45 }, { lat: 53, lon: 4.7 }]; wpChanged(); U2.go('route'); });
    await pause(1200);
  await R(() => { const s = document.querySelector('#rWx'); s.value = [...s.options].find(o => o.value !== 'demo').value; const d = new Date(Date.now() + 864e5); d.setHours(18, 30, 0, 0); document.querySelector('#rT').value = toLocalInput(+d); });
  await R(() => computePlan(true)); await pause(1500);
  /* deux écarts de haut-fond à 0,1 NM l'un de l'autre, en fin de route (lendemain) */
  await R(() => { const cr = plan.routes[plan.sel || 0], n = cr.route.at(-1); cr.peu = null; cr.ecarts = [{ c: 'peu', la: n.la, lo: n.lo }, { c: 'peu', la: n.la + .0013, lo: n.lo + .0014 }]; plan.at++; });
  await R(() => CRENDU.ouvrir()); await p.waitForFunction(() => window.CRENDU.vue, null, { timeout: 60000 }); await pause(1500);
  let r = await R(() => { const Q = CRENDU.vue.Q; return { jours: new Date(Q.t0).getDate() !== new Date(Q.t1).getDate(), fond: Q.AT.filter(a => /haut-fond/.test(a[2])).length }; });
  T('route sur deux jours', r.jours, r); T('deux haut-fonds voisins : une seule alerte', r.fond === 1, r);
  r = await S('(S)=>{const Q=CRENDU.vue.Q,d0=new Date(Q.t0).getDate();return[...S.querySelectorAll("#att button")].map(b=>{const t=Q.AT[b.dataset.i][1];return t==null?null:{autre:new Date(t).getDate()!==d0,jour:!!b.querySelector("time small")}}).filter(Boolean)}');
  T('« À surveiller » : le jour est dit quand ce n’est plus celui du départ, et seulement alors', r.some(x => x.autre) && r.every(x => x.autre === x.jour), r);
  /* colonnes : la roue sur l'une ne demande rien à l'autre */
  await R(() => { plan.warns = [...(plan.warns || [])]; });
  await S('(S)=>{const d=S.querySelector("details.notes");if(d)d.open=true}');
  const etat = () => S('(S,H)=>{const c=[...S.querySelectorAll("#E>.col")].map(e=>{const b=e.getBoundingClientRect();return{y:e.scrollTop,max:e.scrollHeight-e.clientHeight,x:b.left+b.width/2,my:b.top+b.height/2,haut:b.top,bas:b.bottom}});return{c,page:H.scrollTop,hb:H.getBoundingClientRect().bottom,tete:S.querySelector(".top").offsetHeight}}');
  let e0 = await etat();
  T('les deux colonnes dépassent et tiennent dans l’écran', e0.c.every(c => c.max > 100 && c.bas <= e0.hb + 1), e0);
  T('l’en-tête ne mange pas l’écran (moins de 190 px)', e0.tete < 190, e0.tete);
  const roue = async (i, dy, n) => { const e = await etat(); await p.mouse.move(e.c[i].x, e.c[i].my); for (let k = 0; k < n; k++) { await p.mouse.wheel(0, dy); await pause(30); } await pause(500); return etat(); };
  let e = await roue(0, 120, 3);
  T('molette à gauche : la colonne de gauche défile dès le début, la droite ne bouge pas', e.c[0].y > 100 && e.c[1].y === 0 && !e.page, e);
  const g = e.c[0].y; e = await roue(1, 120, 3);
  T('molette à droite : la droite seule', e.c[1].y > 100 && e.c[0].y === g, e);
  e = await roue(0, -4, 20); T('pavé tactile (petits pas) à gauche : remonte seule', e.c[0].y < g && e.c[1].y > 100, e);
  e = await roue(0, 400, 30); e = await roue(1, 400, 60);
  T('chaque colonne atteint son bas', e.c.every(c => Math.abs(c.y - c.max) < 2), e);
  await S('(S)=>{const s=S.querySelector("#crc");s.value="2";s.dispatchEvent(new Event("change"))}'); await pause(2500);
  e = await etat(); T('changer le seuil garde la place dans les colonnes', e.c[1].y > 100, e);
  /* PDF : une page de plus ne doit pas ne contenir que quelques lignes */
  await S('(S)=>S.querySelector("#vP").click()'); await p.waitForFunction(() => document.querySelector('#u2cr').shadowRoot.querySelectorAll('#pages canvas').length, null, { timeout: 60000 });
  T('vue PDF : la page entière défile', await S('(S,H)=>H.scrollHeight>H.clientHeight+100'));
  const maigres = [];
  for (let nb = 1; nb <= 14; nb++) {
    const q = await R(async nb => { CRENDU.fermer(); plan.warns = Array.from({ length: nb }, (_, i) => 'Remarque ' + i + ' : contrôle le tracé avec les bouées et la carte officielle, la marée n’est pas prise en compte dans ce calcul, écluses et ponts non gérés.'); plan.at++; await CRENDU.ouvrir(); const l = await CRENDU.vue.feuilles();
      const cv = l.at(-1), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height - 110).data; let haut = 0, bas = 0;
      for (let y = 300; y < cv.height - 110; y++) for (let x = 0; x < cv.width; x += 2) { const i = (y * cv.width + x) * 4; if (d[i] < 200) { if (!haut) haut = y; bas = y; break; } }
      return { pages: l.length, h: bas - haut }; }, nb);
    if (q.h < 90) maigres.push([nb, q]);
  }
  T('PDF : aucune dernière page de quelques lignes (1 à 14 remarques)', !maigres.length, maigres);
  T('aucune erreur', !errs.length, errs);
  await b.close(); srv.close(); console.log(ok + ' réussis, ' + ko + ' échecs'); process.exit(ko ? 1 : 0);
})();
