'use strict';
/* Chenal balisé longé à l'extérieur (30/12/2026, sortie de l'Oosterschelde par l'Oude Roompot puis le Geul van de Banjaard) : la route coupait le coude du chenal
   et remontait à 1 NM à l'est des bouées, sans franchir aucune ligne, donc sans pénalité ni alerte. Positions réelles des bouées (© OpenStreetMap), fonds de 20 m partout sauf les bancs qui bordent l'Oude Roompot :
   seul le balisage retient ensuite la route. Dans la page, sans réseau, cartes simulées. WWW=<dossier> pour jouer le test sur une autre version. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWW || path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0, ko = 0; const T = (nom, ok, detail) => { if (ok) { n++; console.log('  ✓ ' + nom); } else { ko++; console.log('  ✗ ' + nom + ' : ' + JSON.stringify(detail).slice(0, 600)); } };
const BOUEES = [["GB 1","s",51.7462,3.5514],["GB 10","p",51.7337,3.9323],["GB 10A","p",51.7333,3.9269],["GB 11-RB 2","p",51.7358,3.9378],["GB 12","p",51.7331,3.9216],["GB 12A","p",51.7329,3.9167],["GB 13","s",51.7345,3.9304],["GB 14","p",51.7327,3.9138],["GB 15","s",51.7342,3.9246],["GB 16","p",51.7328,3.9114],["GB 17","s",51.7341,3.9174],["GB 18-HK 1","p",51.7333,3.9095],["GB 18A","p",51.734,3.9077],["GB 19","s",51.7336,3.9123],["GB 19A","s",51.735,3.9095],["GB 2","p",51.7332,3.9757],["GB 2","p",51.7431,3.5619],["GB 20","p",51.7356,3.9058],["GB 21","s",51.7364,3.9066],["GB 22","p",51.738,3.9036],["GB 23","s",51.7394,3.9039],["GB 24","p",51.7404,3.899],["GB 25-RB 14","p",51.7445,3.899],["GB 26","p",51.7426,3.8963],["GB 3","s",51.7293,3.5414],["GB 3","s",51.7397,3.9679],["GB 4","p",51.7278,3.5469],["GB 4","p",51.7358,3.9671],["GB 4A","p",51.7357,3.9617],["GB 5","s",51.7138,3.538],["GB 5","s",51.7389,3.9608],["GB 5A","s",51.7019,3.5478],["GB 6","p",51.7142,3.5419],["GB 6","p",51.7356,3.9562],["GB 6A","p",51.7353,3.9499],["GB 6B","p",51.7352,3.9427],["GB 7","s",51.6926,3.5577],["GB 7","s",51.7378,3.9546],["GB 8","p",51.6991,3.5612],["GB 8","p",51.7347,3.9372],["GB 9","s",51.6751,3.559],["GB 9","s",51.7393,3.9483],["OR 1","s",51.6538,3.5603],["OR 10","p",51.6199,3.6558],["OR 2","p",51.6599,3.5632],["OR 3","s",51.6486,3.5903],["OR 4","p",51.6535,3.5918],["OR 5","s",51.6384,3.6056],["OR 6","p",51.643,3.6126],["OR 7","s",51.6269,3.6245],["OR 8","p",51.6321,3.6339]];   // [nom, p(ort) ou s(tarboard), latitude, longitude]
/* portes du Geul van de Banjaard que la route doit passer : latitude, bord ouest, bord est */
const PORTES = [[51.7140, 3.5380, 3.5419], [51.7285, 3.5414, 3.5469], [51.7445, 3.5514, 3.5619]];
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const c = await browser.newContext({ viewport: { width: 1200, height: 800 }, serviceWorkers: 'block', locale: 'fr-FR' });
  await c.route(u => u.hostname !== '127.0.0.1', r => r.abort());
  await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr', rMode: 'adv', rtCalc: 'fast', draft: 1.8, rtMargin: 0.3 })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/?ui=2'); await pause(2500);
  await p.evaluate(B => {
    window.loadDepthGrid = async () => null;
    MBT.hasObjects = () => true; MBT.sign = () => 'essai-flanc';
    MBT.objectsIn = async () => B.map(([nom, c, lat, lon]) => ({ lat, lon, geo: null, tags: JSON.stringify({ 'seamark:type': 'buoy_lateral', 'seamark:buoy_lateral:category': c === 'p' ? 'port' : 'starboard', 'seamark:name': nom }) }));
    MBT.bornesIn = async () => [[0, 50, 6, 55]];
    /* 20 m partout, sauf des bancs à 0,5 m de part et d'autre de l'Oude Roompot, qui obligent à sortir par ce chenal comme sur la carte */
    MBT.sondesIn = async G => { for (let i = 0; i < G.rows; i++) for (let j = 0; j < G.cols; j++) { const q = i * G.cols + j, la = G.bb.s + i * G.dLa, lo = G.bb.w + j * G.dLo, axe = 51.641 + Math.max(0, 3.6126 - lo) * 0.45, banc = lo > 3.575 && la < 51.700 && la > axe + 0.007 || lo > 3.570 && lo < 3.625 && la < axe - 0.007; G.v[q] = banc ? -0.5 : -20; G.land[q] = 0; } return 1; };
    window.calcule = async (a, z, vent) => {
      demoSampler = () => ({ tws: vent[1], wdir: vent[0], gust: vent[1] * 1.3, hs: .8, hd: vent[0], sh: 0, sd: 0, cu: 0, cv: 0 });
      const w = document.querySelector('#rWx'); if (![...w.options].some(o => o.value === 'demo')) w.add(new Option('Démo', 'demo')); w.value = 'demo'; document.querySelector('#rWave').value = 'none';
      WP = [{ lat: a[0], lon: a[1] }, { lat: z[0], lon: z[1] }]; wpChanged(); document.querySelector('#rT').value = toLocalInput(Date.parse('2026-12-30T11:18')); plan = null; RTG.cle = '';
      await computePlan(true); const r = plan && plan.routes[0];
      if (!r || !r.route) return { st: document.querySelector('#rStat').textContent };
      return { route: r.route.map(q => [q.la, q.lo]), al: rtAlertes(r).map(x => x.t) };
    };
  }, BOUEES);
  /* longitude(s) de la route à une latitude donnée */
  const a_la = (R, la) => R.slice(1).flatMap((b, i) => { const a = R[i]; return (a[0] - la) * (b[0] - la) <= 0 && a[0] !== b[0] ? [a[1] + (b[1] - a[1]) * (la - a[0]) / (b[0] - a[0])] : []; });
  const dedans = R => PORTES.map(([la, o, e]) => { const l = a_la(R, la); return { la, lon: l, ok: l.length > 0 && l.every(x => x >= o - 0.0015 && x <= e + 0.0015) }; });
  const A = [51.6198, 3.6687], Z = [51.83, 3.66];
  console.log('Chenal suivi jusqu’au bout');
  for (const [nom, v] of [['vent de SO 15 nds', [225, 15]], ['vent d’O 10 nds', [270, 10]], ['vent d’E 14 nds', [90, 14]]]) {
    const r = await p.evaluate(([a, z, v]) => calcule(a, z, v), [A, Z, v]), d = r.route ? dedans(r.route) : [];
    T('sortie, ' + nom + ' : entre les bouées du Geul van de Banjaard', d.length && d.every(x => x.ok), r.route ? d : r);
    T('… sans alerte de chenal longé à l’extérieur', r.al && !r.al.some(t => /longe le chenal/.test(t)), r.al);
  }
  let r = await p.evaluate(([a, z]) => calcule(a, z, [225, 15]), [Z, A]), d = r.route ? dedans(r.route) : [];
  T('retour (entrée par le même chenal)', d.length && d.every(x => x.ok), r.route ? d : r);
  console.log('Contrôle final et alerte');
  const c2 = await p.evaluate(B => {
    if (typeof rtLongeChenal !== 'function') return null;
    const M = B.map(([nom, c, lat, lon]) => ({ nom, lat, lon, type: c === 'p' ? 'port' : 'stbd' })), tr = l => l.map(([lat, lon], i) => ({ lat, lon, t: i }));
    /* la route fautive de la photo, puis la même sortie dans le chenal, puis une simple traversée */
    const f = rtLongeChenal(M, tr([[51.6198, 3.6687], [51.6188, 3.6523], [51.6538, 3.5891], [51.683, 3.5699], [51.7349, 3.5626], [51.7737, 3.6065]])),
      b = rtLongeChenal(M, tr([[51.6298, 3.6345], [51.6518, 3.5924], [51.6598, 3.56], [51.6968, 3.5616], [51.7148, 3.5406], [51.7288, 3.5454], [51.7468, 3.56]])),
      t = rtLongeChenal(M, tr([[51.714, 3.50], [51.714, 3.60]]));
    return { f, b, t, a: f.length ? rtAlertes({ longe: f }).map(x => x.t) : [] };
  }, BOUEES);
  T('route qui longe à l’extérieur : signalée, avec longueur et lieu', !!c2 && c2.f.length > 0 && c2.f.reduce((s, x) => s + x.nm, 0) > 2 && /longe le chenal balisé à l’extérieur des bouées sur \d/.test(c2.a[0]), c2);
  T('route dans le chenal, ou qui le coupe en travers : rien', !!c2 && !c2.b.length && !c2.t.length, c2);
  T('aucune erreur JavaScript', !errs.length, errs);
  await browser.close(); srv.close(); console.log('\n' + n + ' vérifications réussies, ' + ko + ' échecs'); process.exit(ko ? 1 : 0);
})().catch(e => { console.error('ÉCHEC :', e.message); process.exit(1); });
