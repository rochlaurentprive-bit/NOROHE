'use strict';
/* Manœuvres : « Dessiner la scène » puis « Voir les propositions » : les cartes gardent leur hauteur, aucun texte l'un sur l'autre. WWW= : autre dossier. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWW || path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, ko = 0; const T = (n, c, d) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/javascript'); fs.createReadStream(f).pipe(r); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [w, h] of [[390, 844], [844, 390], [800, 1280], [1440, 900]]) {
    console.log(w + '×' + h);
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); await c.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
    const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto('http://127.0.0.1:' + srv.address().port + '/?ui=2'); await pause(2500);
    await p.evaluate(() => U2.go('mnv')); await pause(800);
    await p.locator('#v-mnv [data-a=view][data-v=sc]').first().click(); await pause(600);
    const type = p.locator('#v-mnv details[data-k=sctype] [data-a]').first(); if (!await type.isVisible()) await p.locator('#v-mnv details[data-k=sctype] summary').click(); await type.click(); await pause(600);
    await p.locator('#v-mnv [data-a=edadd][data-v=vent]').first().evaluate(e => e.click()); await pause(500);
    for (const [act, i] of [['act', 0], ['vcl', 1], ['crew', 1]]) { const k = p.locator('#v-mnv [data-a=' + act + ']'); if (await k.count()) await k.nth(i).evaluate(e => e.click()); await pause(400); }
    await p.locator('button:visible', { hasText: 'Voir les propositions' }).first().click(); await pause(1000);
    const r = await p.evaluate(() => [...document.querySelectorAll('#v-mnv .mnvCard')].filter(e => e.offsetWidth).map(e => { const B = e.getBoundingClientRect(), K = [...e.children].map(x => x.getBoundingClientRect()).filter(q => q.height);
      return { h: Math.round(B.height), besoin: e.scrollHeight, deborde: K.some(q => q.bottom > B.bottom + 1), chevauche: K.some((q, i) => i && q.top < K[i - 1].bottom - 1) }; }));
    T('propositions affichées', r.length > 0, r.length);
    T('chaque carte contient son texte, sans chevauchement', r.every(x => x.besoin <= x.h + 1 && !x.deborde && !x.chevauche), r);
    /* la même liste dans une colonne à hauteur fixe (état « écran tenu sous l'en-tête ») : les cartes ne rétrécissent pas, la liste défile */
    const f = await p.evaluate(() => { const v = document.querySelector('#v-mnv'), w = v.querySelector('.mnvW'); v.classList.add('fix'); v.style.setProperty('--mnvB', '400px');
      const K = [...v.querySelectorAll('.mnvCard')].filter(e => e.offsetWidth), r = { ecrase: K.filter(e => e.scrollHeight > e.getBoundingClientRect().height + 1).length, haut: w.clientHeight, tout: w.scrollHeight, defile: getComputedStyle(w).overflowY }; v.classList.remove('fix'); return r; });
    T('colonne à hauteur fixe : aucune carte écrasée, la liste défile', !f.ecrase && (f.tout <= f.haut + 1 || f.defile === 'auto'), f);
    if (process.env.IMG) await p.screenshot({ path: process.env.IMG + '-' + w + '.png' });
    T('aucune erreur', !errs.length, errs); await c.close();
  }
  /* « Diagnostic et log » et le journal disent la version réelle */
  { const c = await b.newContext({ serviceWorkers: 'block' }); await c.route(u => u.hostname !== '127.0.0.1', r => r.abort()); await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
    const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto('http://127.0.0.1:' + srv.address().port + '/?ui=2'); await pause(2500);
    const v = await p.evaluate(() => { updDiag(); return { d: document.querySelector('#diag').textContent.split(' · ')[0], a: 'Appli v' + APP_VERSION + ' (' + APP_BUILD + ')', log: ERRLOG.join(' ') }; });
    T('version réelle dans le diagnostic', v.d === v.a && !/v35/.test(v.d + v.log), v); T('aucune erreur au démarrage', !errs.length, errs); await c.close(); }
  await b.close(); srv.close(); console.log(ok + ' réussis, ' + ko + ' échecs'); process.exit(ko ? 1 : 0);
})();
