'use strict';
/* Affichage : « 4 h 60 » impossible, décimales à la française dans le routage, onglets de la veille au mouillage. WWW= : autre dossier. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWW || path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, ko = 0; const T = (n, c, d) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/javascript'); fs.createReadStream(f).pipe(r); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ouvre = async (lang, w, h) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); await c.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    await c.addInitScript(l => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: l, rMode: 'adv' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, lang);
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto('http://127.0.0.1:' + srv.address().port + '/?ui=2'); await pause(2500); return p;
  };
  for (const lang of ['fr', 'en']) {
    console.log(lang);
    const p = await ouvre(lang, 1440, 900), bon = lang === 'fr' ? /\d,\d/ : /\d\.\d/, mauvais = lang === 'fr' ? /\d\.\d+\s?(m|NM|nds|nd)\b/ : /\d,\d+\s?(m|NM|kn)\b/;
    const d = await p.evaluate(() => [299.6, 59.7, 239.5, 61].map(layMin));
    T('durées : jamais « 60 min » après l’heure', d.join('|') === '5 h 00|1 h 00|4 h 00|1 h 01', d);
    const t = await p.evaluate(() => {
      const cr = { thr: 2.8, shoals: [{ t0: Date.now(), t1: Date.now() + 6e5, pts: [[51.5, 3.5], [51.6, 3.6]], minD: 1.1 }], inconnus: [{ t0: Date.now(), t1: Date.now() + 6e5, nm: 0.1, pts: [[51.5, 3.5], [51.6, 3.6]] }] };
      const e = document.createElement('div'); e.innerHTML = rtShoalHtml(cr) + rtIncHtml(cr); return e.textContent.replace(/\d+\.\d{3}, -?\d+\.\d{3}/g, '');
    });
    T('tronçons trop peu profonds et inconnus', bon.test(t) && !mauvais.test(t), t);
    await p.evaluate(() => { window.loadDepthGrid = async bb => { const d = .01, rows = Math.ceil((bb.n - bb.s) / d) + 1, cols = Math.ceil((bb.e - bb.w) / d) + 1; return { bb, rows, cols, dLa: (bb.n - bb.s) / (rows - 1), dLo: (bb.e - bb.w) / (cols - 1), v: new Float32Array(rows * cols).fill(-11.5), cellNM: .6, landSt: 'wms' }; };
      demoSampler = () => ({ tws: 14, wdir: 250, gust: 19, hs: 1.1, hd: 250, sh: 0.4, sd: 280, cu: 0, cv: 0 }); });
    const r = await p.evaluate(async () => { U2.go('route'); const s = document.querySelector('#rWx'); if (![...s.options].some(o => o.value === 'demo')) s.add(new Option('Démo', 'demo')); s.value = 'demo';
      WP = [{ lat: 51.62, lon: 3.3 }, { lat: 51.9, lon: 3.2 }]; wpChanged(); document.querySelector('#rT').value = toLocalInput(Date.now() + 36e5); await computePlan(true);
      return { w: (plan.warns || []).join(' | '), res: document.querySelector('#rRes').innerText }; });
    await pause(800);
    T('remarques du calcul', bon.test(r.w) && !mauvais.test(r.w), r.w);
    const res = r.res.replace(/\d+° \d+\.\d{3}' [NSEW]/g, '').replace(/\b\d+\.\d{2}, -?\d+\.\d{2}\b/g, '');
    T('résultat du routage', bon.test(res) && !mauvais.test(res), (res.match(new RegExp('.{40}' + mauvais.source + '.{20}', 'g')) || res.slice(0, 300)));
    T('aucune erreur', !p.errs.length, p.errs); await p.context().close();
  }
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    console.log('veille au mouillage ' + w + '×' + h);
    const p = await ouvre('fr', w, h);
    const ouvrir = async () => { await p.evaluate(() => { U2.go('set'); document.querySelector('details[data-g="anchor"]').open = true; }); await pause(800); };
    const etat = () => p.evaluate(() => { const d = document.querySelector('details[data-g="anchor"]'); return { onglet: d.querySelector('.u14-seg [aria-selected="true"]').textContent, veille: ['ancAhead', 'ancWindOn', 'ancDepthOn'].filter(i => document.getElementById(i).closest('label').checkVisibility()).length, ass: document.getElementById('asOpen').checkVisibility() }; });
    await ouvrir(); let e = await etat(); T('onglet Veille : ses trois bascules', e.onglet === 'Veille' && e.veille === 3 && !e.ass, e);
    await p.locator('details[data-g="anchor"] .u14-seg button', { hasText: 'Assistant' }).click(); await pause(600);
    e = await etat(); T('onglet Assistant : aucune bascule de la Veille', e.onglet === 'Assistant' && e.veille === 0 && e.ass, e);
    await p.evaluate(() => U2.go('map')); await pause(500); await ouvrir();
    e = await etat(); T('retour sur la section : l’onglet allumé correspond au contenu', e.onglet === 'Veille' ? e.veille === 3 && !e.ass : e.veille === 0 && e.ass, e);
    T('aucune erreur', !p.errs.length, p.errs); await p.context().close();
  }
  await b.close(); srv.close(); console.log(ok + ' réussis, ' + ko + ' échecs'); process.exit(ko ? 1 : 0);
})();
