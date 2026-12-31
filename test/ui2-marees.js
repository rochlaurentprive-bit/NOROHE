'use strict';
/* Marée dans le bandeau : calcul identique à celui des outils de cartes, trois dessins (jauge, douzièmes, courbe) sur tous les formats,
   direct et relecture, sans donnée, toucher, thème nuit, douze langues, ancienne interface inchangée.
   CARTE=/chemin/carte.norohe.mbtiles : lecture des tables d'une vraie carte. IMG=/tmp/prefixe : captures. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms)), IMG = process.env.IMG, CARTE = process.env.CARTE;
const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'donnees', 'marees-essai.json'), 'utf8'));
let ok = 0, ko = 0; const T = (n, c, d) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
const F = [['petit', 360, 740], ['tel', 390, 844], ['paysage', 844, 390], ['tab', 800, 1280], ['large', 1440, 900]], K = ['marj', 'mard', 'marc'];
const injecte = p => p.evaluate(R => MAREE.charger([{ ferme: [[[3.62, 51.545], [3.68, 51.565], [3.85, 51.56], [3.85, 51.54], [3.68, 51.535]]], ports: R.ports.map(q => ({ ...q, k: q.k.map(([n, a, b]) => [Object.entries(R.combinaisons[n]), a, b]) })) }]), R);
/* textes et dessins qui sortent de leur case */
const coupe = p => p.evaluate(() => { const o = []; document.querySelectorAll('#u2band .u2-bv[data-k^=mar]').forEach(e => { const r = e.getBoundingClientRect(); e.querySelectorAll('svg,text').forEach(x => { const q = x.getBoundingClientRect(); if (q.width && (q.left < r.left - 1 || q.right > r.right + 1 || q.top < r.top - 1 || q.bottom > r.bottom + 1)) o.push([e.dataset.k, x.textContent.slice(0, 20), Math.round(q.width), Math.round(r.width)]); }); const t = [...e.querySelectorAll('text')].map(x => x.getBoundingClientRect()); for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) if (Math.min(t[i].right, t[j].right) - Math.max(t[i].left, t[j].left) > 1.5 && Math.min(t[i].bottom, t[j].bottom) - Math.max(t[i].top, t[j].top) > 3) o.push([e.dataset.k, 'textes superposés', i, j]); }); return o; });
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/?ui=2';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ouvre = async (w, h, bande, lang) => { const errs = [], c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: w < 1000, timezoneId: 'Europe/Brussels', deviceScaleFactor: IMG ? 2 : 1 });
    await c.route(u => !/^127\./.test(u.hostname), r => r.abort());
    await c.addInitScript(([bande, lang]) => { if (!localStorage.getItem('cfg')) localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang, boat: 'Albatros', look: 'relief', bande: { t: bande, b: bande, o: bande } })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, [bande, lang || 'fr']);
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U); await pause(2500); await p.evaluate(() => go('map')); await pause(1500); return { c, p, errs }; };
  /* le bateau est placé devant Flessingue, comme le fait une relecture */
  const place = (p, lat, lon) => p.evaluate(([lat, lon]) => { window.RPV = { lat, lon, t: Date.parse('2026-12-30T08:00:00Z') }; BANDEAU.maj(); }, [lat, lon]);
  {
    const { c, p, errs } = await ouvre(390, 844, ['sog', 'marj']);
    await injecte(p);
    const h = await p.evaluate(R => R.attendu.map(([n, t]) => MAREE.hauteur((() => { const q = R.ports.find(x => x.nom === n); return { ...q, k: q.k.map(([n, a, b]) => [Object.entries(R.combinaisons[n]), a, b]) }; })(), Date.parse(t))), R);
    const e = Math.max(...h.map((v, i) => Math.abs(v - R.attendu[i][2]))); T('hauteurs identiques à celles des outils de cartes (écart ' + (e * 100).toFixed(2) + ' cm)', e < .005);
    await place(p, 51.43, 3.58); const q = await p.evaluate(() => { const E = MAREE.etat(); return E && { nom: E.p.nom, mode: E.mode, h: E.h, a: E.avant, z: E.apres }; });
    T('relecture : port voisin, heure du bateau, étales qui encadrent', q && q.nom === 'Vlissingen' && q.mode === 'relecture' && q.a.pm !== q.z.pm && q.h >= Math.min(q.a.h, q.z.h) - .01 && q.h <= Math.max(q.a.h, q.z.h) + .01, q);
    await p.evaluate(() => { window.RPV = null; }); T('direct : position et heure du bateau', await p.evaluate(() => (MAREE.contexte() || {}).mode === 'direct'));
    await place(p, 48.4, -4.5); T('loin de tout port : rien', await p.evaluate(() => MAREE.etat() === null && /Aucunport/.test(document.querySelector('#u2band [data-k=marj]').textContent.replace(/\s+/g, ''))));
    await place(p, 51.55, 3.72); T('eau fermée (Veerse Meer) : rien', await p.evaluate(() => MAREE.etat() === null));
    await place(p, 51.43, 3.58); await p.locator('#u2band [data-k=marj]').click(); await pause(500);
    const d = await p.evaluate(() => U2.sheetOpen && U2.sheetOpen.id === 'maree' && document.querySelector('.u2-sheet').textContent); T('au toucher : port, zéro dit calculé, source', !!d && /Vlissingen/.test(d) && /calculée par NOROHE/.test(d) && /Rijkswaterstaat/.test(d), d);
    T('carte sans note de fiabilité : aucune note affichée', await p.evaluate(() => !document.querySelector('.u2-sheet .u2marfiab')));
    for (const [fiab, re] of [['A', /Fiabilité A\..*5 min et 4 cm.*pas à la mer/], ['N', /Non comparé à une prévision officielle/]]) {
      await p.evaluate(fiab => { const E = MAREE.etat(); Object.assign(E.p, { fiab, dt: 5.1, dh: 4.2, note: '' }); U2.sheetOpen && BANDEAU.mareeDetail(E); }, fiab); await pause(300);
      const n = await p.evaluate(() => (document.querySelector('.u2-sheet .u2marfiab') || {}).textContent || ''); T('note ' + fiab + ' affichée au toucher', re.test(n), n);
      if (IMG) await p.screenshot({ path: IMG + '-note-' + fiab + '.png' });
    }
    T('aucune erreur', !errs.length, errs); await c.close();
  }
  for (const [f, w, h] of F) {
    console.log(f + ' ' + w + '×' + h);
    for (const k of K) {
      const { c, p, errs } = await ouvre(w, h, ['sog', 'depth', k]); await injecte(p); await place(p, 51.43, 3.58); await pause(400);
      const la = await p.evaluate(k => /\d[.,]\d|\/6/.test((document.querySelector('#u2band [data-k=' + k + '] svg.u2mar') || {}).textContent || ''), k), x = await coupe(p);
      T(k + ' : affiché, rien de coupé ni superposé', la && !x.length && !errs.length, [la, x, errs]); if (IMG) await p.screenshot({ path: IMG + '-' + f + '-' + k + '.png' });
      if (k === 'marj') {
        await p.evaluate(() => BANDEAU.ouvre()); await pause(700); T('les trois sont proposés dans le réglage', await p.evaluate(K => K.every(k => document.querySelector('.u2bdt[data-t=' + k + ']')), K)); if (IMG) await p.screenshot({ path: IMG + '-' + f + '-reglage.png' });
        await p.evaluate(() => document.querySelector('.u2bdt[data-t=marj]').click()); await pause(200); T('retirée comme les autres cases', await p.evaluate(() => !document.querySelector('#u2band [data-k=marj]')));
      }
      await c.close();
    }
  }
  {
    for (const k of K) { const { c, p } = await ouvre(390, 844, ['sog', 'depth', k]); await injecte(p); await place(p, 51.43, 3.58); await p.evaluate(() => { document.documentElement.dataset.theme = 'red'; }); await pause(300); if (IMG) await p.screenshot({ path: IMG + '-nuit-' + k + '.png' }); await c.close(); }
    const mauvais = [];
    for (const lang of ['fr', 'nl', 'en', 'de', 'es', 'da', 'el', 'fi', 'it', 'nb', 'pt', 'sv']) { const { c, p, errs } = await ouvre(360, 740, ['marj', 'mard', 'marc'], lang); await pause(800); await injecte(p); await place(p, 51.43, 3.58); await pause(200); const a = await coupe(p); await place(p, 48.4, -4.5); await pause(200); const n = await coupe(p); if (a.length || n.length || errs.length) mauvais.push([lang, a, n, errs]); await c.close(); }
    T('douze langues, petit téléphone : rien de coupé, avec et sans donnée', !mauvais.length, mauvais);
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await c.newPage(); await c.route(u => !/^127\./.test(u.hostname), r => r.abort()); await p.goto(U.replace('?ui=2', '?ui=1')); await pause(2500);
    T('ancienne interface : aucune case de marée', await p.evaluate(() => !document.querySelector('svg.u2mar'))); await c.close();
  }
  if (CARTE) {
    const { c, p, errs } = await ouvre(390, 844, ['sog', 'marj']); await p.evaluate(() => go('set')); await pause(800);
    await p.locator('#mbtFile').setInputFiles(CARTE); await pause(6000); await p.evaluate(() => go('map')); await pause(1000);
    for (let i = 0; i < 4; i++) { await place(p, 51.43, 3.58); await pause(2000); }
    const q = await p.evaluate(() => { const E = MAREE.etat(); return E && [E.p.nom, E.h, E.p.mention, E.p.fiab, E.p.dt, E.p.dh]; }); console.log('    lu :', JSON.stringify(q && q.slice(3))); T('vraie carte : tables lues', !!q && q[0] === 'Vlissingen', [q, errs]); if (IMG) await p.screenshot({ path: IMG + '-carte-reelle.png' });
    /* eaux fermées écrites dans la carte : Grevelingen, lac de Veere, Haringvliet ; Zierikzee et Yerseke restent à marée */
    const z = []; for (const [n, la, lo] of [['Brouwershaven', 51.73, 3.92], ['Bruinisse, Grevelingen', 51.672, 4.093], ['Veere', 51.55, 3.67], ['Hellevoetsluis', 51.82, 4.13], ['Zierikzee', 51.63, 3.9], ['Yerseke', 51.5, 4.06]]) { for (let i = 0; i < 2; i++) { await place(p, la, lo); await pause(1500); } z.push([n, await p.evaluate(() => { const E = MAREE.etat(); return E ? E.p.nom : null; })]); }
    T('vraie carte : rien dans les eaux fermées', z.slice(0, 4).every(x => x[1] === null), z); T('vraie carte : marée à Zierikzee et Yerseke', z.slice(4).every(x => x[1]), z); await c.close();
  }
  await b.close(); srv.close(); console.log(ok + ' réussies, ' + ko + ' échouées'); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
