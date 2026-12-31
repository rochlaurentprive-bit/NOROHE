'use strict';
/* fond simple embarqué : présent hors ligne, sous les cartes, absent aux zooms très rapprochés, lu par aucun calcul */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, ko = 0; const T = (n, c, d) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), errs = [];
  await c.route(u => !/^127\./.test(u.hostname), r => r.abort());
  await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('mapBase', 'none'); });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/?ui=2'); await pause(2500); await p.evaluate(() => go('map')); await pause(1200);
  const px = (la, lo, z, t) => p.evaluate(([la, lo, z, t]) => { document.documentElement.dataset.theme = t || 'day'; document.getElementById('mapGrid').checked = false; MV.auto = false; MV.lat = la; MV.lon = lo; MV.z = z; renderMap(); const c = document.getElementById('map'), g = c.getContext('2d'); return Array.from(g.getImageData(c.width * .5 | 0, c.height * .42 | 0, 1, 1).data.slice(0, 3)).join(); }, [la, lo, z, t]);
  for (const [n, t] of [['jour', 'day'], ['nuit', 'night'], ['rouge', 'red']]) {
    for (const z of [5, 9]) { const terre = await px(48.02, 2.3, z, t), mer = await px(46.0, -8.4, z, t); T(n + ', zoom ' + z + ' : la terre se distingue de la mer', terre !== mer, [terre, mer]); }
  }
  for (const [n, la, lo] of [['Grèce', 39.6, 21.6], ['Amérique', 40, -90]]) { const a = await px(la, lo, 7), m = await px(46.0, -8.4, 7); T(n + ' : terre dessinée', a !== m, [a, m]); }
  const a = await px(48.02, 2.3, 12), m = await px(46.0, -8.4, 12); T('zoom très rapproché : pas de fond grossier', a === m, [a, m]);
  T('aucune erreur', !errs.length, errs);
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' échecs'); process.exit(ko ? 1 : 0);
})().catch(e => { console.log(e.stack); process.exit(1); });
