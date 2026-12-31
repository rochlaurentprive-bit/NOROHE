'use strict';
/* Restauration : un fichier illisible est dit « invalide » ; un arrêt en cours de route (stockage plein) ne met jamais le bon fichier en cause. */
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const WWW = path.join(__dirname, '..', 'www');
(async () => {
  const S = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); }); await new Promise(r => S.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), p = await b.newPage(); let dit = '', ko = 0;
  await p.addInitScript(() => { if (!localStorage.getItem("cfg")) localStorage.setItem("cfg", JSON.stringify({ src: 'demo', lang: 'fr' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
  p.on('dialog', d => { dit = d.message(); d.accept(); }); await p.goto('http://127.0.0.1:' + S.address().port + '/'); await p.waitForFunction(() => typeof db === 'object' && window.SAUV); await p.waitForTimeout(800);
  const imp = async (txt, casse) => { dit = ''; await p.evaluate(c => { if (c) { window.__put = db.put; db.put = async () => { throw new DOMException('plein', 'QuotaExceededError'); }; } }, casse); await p.setInputFiles('#bImport', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(txt) });
    for (let i = 0; i < 40 && !dit; i++) await p.waitForTimeout(100); await p.evaluate(c => { if (c) db.put = window.__put; }, casse); return dit; };
  const t = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) ko++; };
  t(await imp('pas du json') === 'Fichier invalide.', 'fichier illisible : dit invalide'); t(await imp('[1]') === 'Fichier invalide.', 'autre contenu : dit invalide');
  const m = await imp(JSON.stringify({ trips: [{ id: 'a', start: 1, points: [], log: [] }] }), true); t(/^Restauration incomplète\. Ton fichier est bon/.test(m), 'stockage plein : le fichier est gardé (' + m.slice(0, 50) + '…)');
  t(await imp('{"a":1}') === 'Fichier invalide.' && await imp('{"v":2,"trips":"x"}') === 'Fichier invalide.', 'fichier JSON étranger : dit invalide');
  /* enregistrements fautifs : sautés, comptés, le reste revient */
  const finir = async o => { dit = ''; await p.setInputFiles('#bImport', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(o)) }); await p.waitForSelector('#svFinM', { timeout: 20000 }).catch(() => {}); const x = await p.evaluate(() => (document.getElementById('svFinM') || { innerText: '' }).innerText); return x; };
  const T1 = { id: 'bon', start: 1, end: 2, points: [], log: [] };
  let f = await finir({ v: 2, trips: [{ name: 'sans id' }, { id: 'sp', start: 5 }, null, T1], notes: 7, photos: [{ id: 'p', blob: null }], fills: [3, { id: 'f9', t: 1, L: 4 }], maintPlan: { x: 1 }, climat: { cfg: 5 }, navc: 'x' });
  const e = await p.evaluate(async () => ({ t: (await db.all('trips')).map(x => x.id), p: (await db.all('photos')).length, f: FILLS.some(x => x.id === 'f9') }));
  t(!dit && e.t.includes('bon') && !e.t.includes('sp') && !e.p && e.f, 'enregistrements fautifs sautés, le bon trajet et le plein reviennent ' + JSON.stringify([dit, e])); t(/Éléments illisibles/.test(f) && /\d laissés de côté/.test(f), 'le nombre d’éléments sautés est dit : ' + (/(\d+) laissés/.exec(f) || [])[0]);
  await p.click('#svFin'); await p.waitForTimeout(600);
  /* réglages du mauvais type */
  await p.evaluate(() => { cfg.alSoc = 33; cfg.ancR = 44; saveCfg(); });
  const mauvais = { src: 'demo', lang: 'fr', dialOrder: 'x', dialOff: 3, wDepth: 'abc', alSoc: {}, ancR: -5, alTemp: '7', dashProfiles: {}, boat: { a: 1 }, cruise: 6.5, eq: [] };
  f = await finir({ v: 2, trips: [], reglages: { cfg: JSON.stringify(mauvais) } }); t(/Alarmes et seuils non repris/.test(f) && /Batterie/.test(f) && /Profondeur/.test(f) && /Mouillage/.test(f) && !/Frigo/.test(f), 'l’écran de fin nomme les alarmes et seuils non repris : ' + (/fichier : [^\n]*/.exec(f) || [])[0]);
  await Promise.all([p.waitForNavigation({ timeout: 60000 }), p.click('#svFin')]); const boot = () => p.waitForFunction(() => window.APP_BOOTED, null, { timeout: 60000 }).then(() => 1, () => 0); t(await boot(), 'l’application redémarre après cette restauration');
  const c = await p.evaluate(() => ({ s: cfg.alSoc, a: cfg.ancR, w: cfg.wDepth, t: cfg.alTemp, v: cfg.cruise, o: cfg.dialOrder, b: typeof cfg.boat })); t(c.s === 33 && c.a === 44 && c.w == null && +c.t === 7 && c.v === 6.5 && !c.o && c.b === 'string', 'valeurs de l’appareil gardées, bonnes valeurs reprises ' + JSON.stringify(c));
  /* les mêmes, déjà enregistrées sur l'appareil par une version précédente */
  const q = await (await b.newContext()).newPage(); await q.addInitScript(m => { if (!localStorage.getItem('cfg')) localStorage.setItem('cfg', m); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, JSON.stringify(mauvais)); await q.goto('http://127.0.0.1:' + S.address().port + '/');
  t(await q.waitForFunction(() => window.APP_BOOTED && !Array.isArray(cfg.eq), null, { timeout: 60000 }).then(() => 1, () => 0) && await q.evaluate(() => cfg.boat === 'Mon voilier' && cfg.wDepth == null), 'réglages abîmés déjà enregistrés : l’application démarre');
  await b.close(); S.close(); if (ko) process.exit(1); console.log('10 vérifications réussies');
})().catch(e => { console.error('ÉCHEC : ' + e.message); process.exit(1); });
