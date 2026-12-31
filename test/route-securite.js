'use strict';
/* Sécurité du routage, dans la page, sans réseau et avec des cartes simulées : zones interdites (avec ou sans grille fine, passage impossible, cartes illisibles ou partielles),
   reprise en ligne annoncée, routes identiques expliquées, polaire « étendue » (cases vides écrites 0). WWW=<dossier> pour jouer le test sur une autre version. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWW || path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0, ko = 0; const T = (nom, ok, detail) => { if (ok) { n++; console.log('  ✓ ' + nom); } else { ko++; console.log('  ✗ ' + nom + ' : ' + JSON.stringify(detail).slice(0, 600)); } };
/* polaire étendue inventée : lignes d'angle optimal (VMG) avec une seule vitesse, les autres cases à 0 */
const CSV = ['twa/tws;6;10;14;20', '45;0;3.6;0;0', '42;0;0;4.4;0', '41;0;0;0;4.6', '52;4.1;5.6;6.4;6.8', '60;4.5;6.0;6.7;7.1', '90;4.8;6.5;7.2;7.6', '120;4.6;6.4;7.3;8.3', '150;3.6;5.3;6.6;7.9', '150.5;3.4;0;0;0', '165;0;4.5;0;0', '175;0;0;5.9;0', '178;0;0;0;7.0'].join('\n');
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const c = await browser.newContext({ viewport: { width: 1200, height: 800 }, serviceWorkers: 'block', locale: 'fr-FR' });
  await c.route(u => u.hostname !== '127.0.0.1', r => r.abort());
  await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr', rMode: 'adv', rtCalc: 'all' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/?ui=2'); await pause(2500);
  await p.evaluate(() => {
    const boite = (o, s, e, n) => [[[o, s], [e, s], [e, n], [o, n], [o, s]]];
    window.S = { zone: null, fonds: () => true, bornes: [[0, 50, 6, 55]], casse: false };
    window.loadDepthGrid = async bb => { const d = .01, rows = Math.ceil((bb.n - bb.s) / d) + 1, cols = Math.ceil((bb.e - bb.w) / d) + 1; return { bb, rows, cols, dLa: (bb.n - bb.s) / (rows - 1), dLo: (bb.e - bb.w) / (cols - 1), v: new Float32Array(rows * cols).fill(-20), cellNM: d * 60, land: null, landSt: 'wms' }; };
    MBT.hasObjects = () => true; MBT.sign = () => 'essai' + S.n;
    MBT.objectsIn = async () => { if (S.casse) throw new Error('carte illisible'); if (!S.zone) return []; const [o, s, e, n] = S.zone; return [{ lat: (s + n) / 2, lon: (o + e) / 2, geo: JSON.stringify(boite(o, s, e, n)), tags: JSON.stringify({ 'seamark:type': 'restricted_area', 'seamark:restricted_area:restriction': 'restricted_entry', name: 'Réserve d’essai', 'access:conditional': 'no @ (Nov 01-Apr 30)' }) }]; };
    MBT.bornesIn = async () => S.bornes;
    MBT.sondesIn = async G => { let lu = 0; for (let i = 0; i < G.rows; i++) for (let j = 0; j < G.cols; j++) if (S.fonds(G.bb.s + i * G.dLa, G.bb.w + j * G.dLo)) { const q = i * G.cols + j; G.v[q] = -20; G.land[q] = 0; lu++; } return lu ? 1 : 0; };
    demoSampler = () => ({ tws: 14, wdir: 270, gust: 17, hs: .8, hd: 270, sh: 0, sd: 0, cu: 0, cv: 0 });
    window.calcule = async (reglages) => {
      Object.assign(S, { zone: null, fonds: () => true, bornes: [[0, 50, 6, 55]], casse: false, n: (S.n || 0) + 1 }, reglages);
      const w = document.querySelector('#rWx'); if (![...w.options].some(o => o.value === 'demo')) w.add(new Option('Démo', 'demo')); w.value = 'demo'; document.querySelector('#rWave').value = 'none';
      WP = [{ lat: 52.0, lon: 3.0 }, { lat: 52.4, lon: 3.0 }]; wpChanged(); document.querySelector('#rT').value = toLocalInput(Date.parse('2026-12-29T12:00')); plan = null;
      await computePlan(true); const R = plan && plan.routes || [], r = R[0];
      if (!r || !r.route) return { st: document.querySelector('#rStat').textContent };
      let dedans = 0; if (S.zone) { const [o, s, e, n] = S.zone; for (let i = 1; i < r.route.length; i++) for (let k = 0; k <= 400; k++) { const a = r.route[i - 1], b = r.route[i], la = a.la + (b.la - a.la) * k / 400, lo = a.lo + (b.lo - a.lo) * k / 400; if (la > s && la < n && lo > o && lo < e) dedans++; } }
      return { dedans, al: rtAlertes(r).map(a => a.t), w: plan.warns, nb: R.length };
    };
  });
  const run = a => p.evaluate(a => calcule({ ...a, fonds: a.fonds ? eval(a.fonds) : () => true }), a);
  const zone = [2.93, 52.17, 3.07, 52.23], mur = [1.5, 52.18, 4.5, 52.22];
  console.log('Zones interdites');
  let r = await run({ zone, fonds: '() => false' });
  T('sans grille fine (cartes hors du calcul des fonds) : la route contourne la zone', r.dedans === 0, r);
  T('… sans alerte de traversée, et sans dire qu’aucune carte ne couvre le trajet', r.al && !r.al.some(t => /zone interdite/.test(t)) && !r.w.some(t => /aucune ne couvre/.test(t)), r);
  r = await run({ zone });
  T('avec grille fine : la route contourne la zone', r.dedans === 0 && !r.al.some(t => /zone interdite/.test(t)), r);
  for (const [nom, f] of [['grille fine', '() => true'], ['sans grille fine', '() => false']]) {
    r = await run({ zone: mur, fonds: f });
    T('passage impossible, ' + nom + ' : route donnée mais annoncée en tête, avec la zone et sa fermeture', r.dedans > 0 && /traverse la zone interdite ou réglementée « Réserve d’essai »/.test(r.al[0]) && /Fermeture/.test(r.al[0]) && /toute l’année/.test(r.al[0]), r);
  }
  r = await run({ zone, casse: true });
  T('cartes illisibles : annoncé', r.al && r.al.some(t => /la lecture des cartes a échoué/.test(t)), r);
  r = await run({ bornes: [[0, 50, 6, 52.2]] });
  T('cartes chargées sur une partie du trajet seulement : annoncé avec la distance', r.al && r.al.some(t => /non vérifiées sur \d+([,.]\d)? NM/.test(t)), r);
  console.log('Cartes installées et services en ligne');
  r = await run({ fonds: '(la, lo) => lo < 3.001' });
  T('reprise avec les services en ligne : dite, avec sa raison', r.w && r.w.some(t => /calcul repris avec les services en ligne/.test(t)), r);
  r = await run({});
  T('cartes couvrant tout : aucune reprise annoncée', r.w && !r.w.some(t => /repris avec les services/.test(t)), r);
  r = await p.evaluate(async () => { S.n++; S.fonds = (la, lo) => Math.abs(lo - 3) < .05 && (Math.abs(la - 52) < .05 || Math.abs(la - 53.9) < .05 || Math.abs(lo - 7.9) < .05); S.fonds = (la, lo) => Math.hypot(la - 52, lo - 3) < .1 || Math.hypot(la - 54.1, lo - 7.9) < .1; return !!(await rtGrilleFine([{ lat: 52, lon: 3 }, { lat: 54.1, lon: 7.9 }], null)); });
  T('route coudée : les cartes du départ et de l’arrivée servent, même si elles remplissent peu du rectangle', r, r);
  console.log('Routes identiques');
  r = await run({});
  T('trois routes identiques : l’appli dit pourquoi (Confort et Voilier)', r.nb === 3 && r.w.some(t => /^Confort donne la même route/.test(t)) && r.w.some(t => /^Voilier donne la même route/.test(t)), r);
  console.log('Polaire étendue');
  r = await p.evaluate(csv => { setPolar(parsePolar(csv, 'essai')); const a = [polarSpeed(USER_POLAR, 6, 52), polarSpeed(USER_POLAR, 10, 45), polarSpeed(USER_POLAR, 10, 180), polarSpeed(USER_POLAR, 20, 90)];
    /* polaire telle qu'une ancienne version l'enregistrait : les 0 du fichier comme vitesses */
    const l = csv.split('\n').slice(1).map(x => x.split(';').map(Number)); l.sort((x, y) => x[0] - y[0]);
    setPolar({ name: 'ancienne', tws: [6, 10, 14, 20], twa: [0, 24.6, ...l.map(x => x[0]), 180], bs: [[0, 0, 0, 0], [0, 0, 0, 0], ...l.map(x => x.slice(1)), l[l.length - 1].slice(1).map(v => v * .93)] });
    return { a, b: [polarSpeed(USER_POLAR, 6, 52), polarSpeed(USER_POLAR, 10, 45), polarSpeed(USER_POLAR, 10, 180), polarSpeed(USER_POLAR, 20, 90)], enr: JSON.parse(localStorage.getItem('polar')).optB }; }, CSV);
  T('cases à 0 lues comme absentes, à l’import', r.a[0] > 3.5 && r.a[1] > 4.5 && r.a[2] > 3.5 && r.a[3] > 7, r);
  T('polaire enregistrée avec ces zéros : corrigée à la lecture', r.b[0] > 3.5 && r.b[1] > 4.5 && r.b[2] > 3.5 && r.b[3] > 7 && !!r.enr, r);
  r = await run({});
  T('routage avec la polaire importée : trois routes', r.nb === 3 && r.w.some(t => /Polaire « ancienne »/.test(t)), r);
  T('aucune erreur JavaScript', !errs.length, errs);
  await browser.close(); srv.close(); console.log('\n' + n + ' vérifications réussies, ' + ko + ' échecs'); process.exit(ko ? 1 : 0);
})().catch(e => { console.error('ÉCHEC :', e.message); process.exit(1); });
