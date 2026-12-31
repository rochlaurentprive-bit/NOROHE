'use strict';
/* Une source « bateau » sans adresse, ou inconnue, n'affiche aucune donnée ; la simulation ne tourne qu'en démo (défaut trouvé le 29/12/2026 : elle passait pour le bateau). */
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const WWW = path.join(__dirname, '..', 'www');
(async () => {
  const S = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); }); await new Promise(r => S.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); let ko = 0; const t = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) ko++; };
  for (const [ui, src, host, attendu] of [['1', 'signalk', '', false], ['2', 'signalk', '', false], ['2', 'sk', 'x', false], ['1', 'demo', '', true], ['2', 'demo', '', true]]) {
    const c = await b.newContext({ serviceWorkers: 'block' }), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(cf => { localStorage.getItem('cfg') || localStorage.setItem('cfg', cf); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, JSON.stringify({ src, host, ui, lang: 'fr' }));
    await p.goto('http://127.0.0.1:' + S.address().port + '/'); await p.waitForFunction(() => typeof startSource === 'function' && window.U2); await p.waitForTimeout(3500);
    const r = await p.evaluate(() => ['lat', 'sog', 'depth', 'aws', 'hdg'].filter(k => fresh(k)));
    t(attendu ? r.length === 5 : !r.length, `interface ${ui}, source « ${src} »${host ? '' : ' sans adresse'} : ${r.length ? r.join(', ') : 'aucune donnée'}`); t(!errs.length, 'aucune erreur ' + errs.join(' | ')); await c.close();
  }
  await b.close(); S.close(); if (ko) process.exit(1); console.log('10 vérifications réussies');
})().catch(e => { console.error('ÉCHEC : ' + e.message); process.exit(1); });
