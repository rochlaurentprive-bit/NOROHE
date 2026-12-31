'use strict';
/* Ordinateur : un lien ou un libellé dessiné en bouton (.b) a son texte centré et à distance des bords, dans les Réglages, les Suggestions et le catalogue des cartes. WWW= : autre dossier. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWW || path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, ko = 0; const T = (n, c, d) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
/* les boutons visibles d'un conteneur dont le texte colle à un bord ou n'est pas centré en hauteur */
const mesure = sel => { const out = []; let n = 0; for (const e of document.querySelectorAll(sel)) { if (!e.checkVisibility() || !e.textContent.trim()) continue; const B = e.getBoundingClientRect(); if (!B.width) continue;
  const W = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), R = []; let x; while ((x = W.nextNode())) if (x.data.trim()) { const r = document.createRange(); r.selectNodeContents(x); R.push(...r.getClientRects()); } if (!R.length) continue; n++;
  const g = Math.min(...R.map(r => r.left)) - B.left, d = B.right - Math.max(...R.map(r => r.right)), h = Math.min(...R.map(r => r.top)) - B.top, b = B.bottom - Math.max(...R.map(r => r.bottom));
  if (g < 6 || d < 6 || h < 2 || b < 2 || Math.abs(h - b) > 6) out.push({ t: e.textContent.trim().slice(0, 40), tag: e.tagName, id: e.id, g: Math.round(g), d: Math.round(d), h: Math.round(h), b: Math.round(b) }); } return { n, out }; };
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/javascript'); fs.createReadStream(f).pipe(r); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [w, h] of [[1440, 900], [1100, 760]]) {
    console.log(w + '×' + h);
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); await c.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
    const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto('http://127.0.0.1:' + srv.address().port + '/?ui=2'); await pause(2500);
    await p.evaluate(() => U2.go('set')); await pause(800);
    const groupes = await p.evaluate(() => [...document.querySelectorAll('#v-set>details.sg')].map(d => d.dataset.g)); let n = 0; const mauvais = [];
    for (const g of groupes) {
      await p.evaluate(g => { const d = document.querySelector('details[data-g="' + g + '"]'); d.open = true; }, g); await pause(250);
      const parts = await p.evaluate(g => document.querySelectorAll('details[data-g="' + g + '"] .u14-seg button').length, g);
      for (let i = 0; i < Math.max(1, parts); i++) { if (parts) { await p.evaluate(([g, i]) => document.querySelectorAll('details[data-g="' + g + '"] .u14-seg button')[i].click(), [g, i]); await pause(150); }
        const r = await p.evaluate(mesure, '#v-set details[data-g="' + g + '"] .sgb :is(a.b,label.b,a.lnkb)'); n += r.n; mauvais.push(...r.out.map(x => ({ g, ...x })));
        if (process.env.IMG && g === 'map' && !i) { await p.locator('#mbtWeb').scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.IMG + '-' + w + '.png' }); } }
    }
    T('Réglages : ' + n + ' boutons-liens, texte centré et dégagé', n > 0 && !mauvais.length, mauvais);
    await p.evaluate(() => { U2.go('set'); document.querySelector('details[data-g="map"]').open = true; }); await pause(500);
    await p.evaluate(() => { const s = document.querySelector('details[data-g="map"] .u14-seg button'); if (s) s.click(); document.querySelector('#mbtDl').click(); }); await pause(800);
    let r = await p.evaluate(mesure, '.mbm :is(a.b,label.b,a.lnkb)'); T('catalogue des cartes : « Page des cartes »', r.n > 0 && !r.out.length, r);
    await p.keyboard.press('Escape'); await p.evaluate(() => { const m = document.querySelector('.mbm'); if (m) m.remove(); (window.go || U2.go)('sugg'); }); await pause(800);
    r = await p.evaluate(mesure, '#v-sugg :is(a.b,label.b,a.lnkb)'); T('Suggestions : ' + r.n + ' bouton(s)-lien(s)', !r.out.length, r);
    T('aucune erreur', !errs.length, errs); await c.close();
  }
  await b.close(); srv.close(); console.log(ok + ' réussis, ' + ko + ' échecs'); process.exit(ko ? 1 : 0);
})();
