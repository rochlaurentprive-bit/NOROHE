'use strict';
/* Zoom à la molette et au pavé tactile : jamais de retour en arrière (petits pas, pauses, tremblement de signe), un cran franc = un niveau. WWW=<dossier> : autre version. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWW || path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0, ko = 0; const T = (nom, ok, d) => { if (ok) { n++; console.log('  ✓ ' + nom); } else { ko++; console.log('  ✗ ' + nom + ' : ' + JSON.stringify(d)); } };
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await c.route(u => u.hostname !== '127.0.0.1', r => r.abort());
  await c.addInitScript(() => { localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
  const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + srv.address().port + '/?ui=2'); await pause(2500);
  await p.evaluate(() => { go('map'); }); await pause(800);
  /* évènements wheel simulés ; rend le zoom relevé toutes les 20 ms, jusqu'au repos */
  const joue = (deltas, ecart, ctrl) => p.evaluate(async ([D, ecart, ctrl]) => {
    const c = document.querySelector('#map'), r = c.getBoundingClientRect(), Z = [], dort = ms => new Promise(f => setTimeout(f, ms));
    MV.auto = false; MV.lat = 51.6; MV.lon = 3.6; MV.z = 11; const t = setInterval(() => Z.push(MV.z), 15);
    for (const d of D) { c.dispatchEvent(new WheelEvent('wheel', { deltaY: d, ctrlKey: ctrl, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true })); await dort(ecart); }
    await dort(700); clearInterval(t); Z.push(MV.z);
    const recul = sens => Z.reduce((m, z) => { m.max = Math.max(m.max, z * sens); m.r = Math.max(m.r, m.max - z * sens); return m; }, { max: -1e9, r: 0 }).r;
    return { z: MV.z, avant: +recul(1).toFixed(3), arriere: +recul(-1).toFixed(3) };
  }, [deltas, ecart, !!ctrl]);
  let r = await joue([-4, -4, -4], 40); T('trois petits pas vers l’avant : on avance d’un niveau, sans revenir', r.z === 12 && r.avant < .001, r);
  r = await joue([4, 4, 4], 40); T('vers l’arrière : on recule d’un niveau, sans revenir', r.z === 10 && r.arriere < .001, r);
  r = await joue([-6, -8, 1, -7, 2, -6, -1.5], 30); T('tremblement de signe ignoré', r.z === 12 && r.avant < .001, r);
  r = await joue([-10, -10, -10], 320); T('petits pas espacés de 320 ms : toujours vers l’avant', r.z > 11 && r.avant < .001, r);
  r = await joue([-3, -3, -3, -3, -3, -3, -3, -3], 16, true); T('pincement au pavé (Ctrl) : pas de retour', r.z === 12 && r.avant < .001, r);
  r = await joue([-100], 20); T('un cran franc : un niveau', r.z === 12 && r.avant < .001, r);
  r = await joue([100, 100], 60); T('deux crans : deux niveaux', r.z === 9 && r.arriere < .001, r);
  r = await joue([-20, -20, -20, -20, 20, 20, 20, 20, 20, 20, 20, 20], 25); T('vrai demi-tour suivi', r.z <= 11, r);
  T('aucune erreur JavaScript', !errs.length, errs);
  await b.close(); srv.close(); console.log('\n' + n + ' vérifications réussies, ' + ko + ' échecs'); process.exit(ko ? 1 : 0);
})().catch(e => { console.error('ÉCHEC :', e.message); process.exit(1); });
