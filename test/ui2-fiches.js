'use strict';
/* fiches d'aide de la 5.0. Chaque nom cité « … » dans une fiche de « Fonctions » doit exister dans la nouvelle interface
   (texte, libellé d'accessibilité ou option présents dans la page après un tour des écrans), sinon figurer dans HORS avec sa raison.
   flock /tmp/testslot1 env NODE_PATH=/opt/npm-tools/node_modules node test/ui2-fiches.js */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
const etape = m => console.log('… ' + m);
let n = 0, ko = 0; const T_ = (m, c, d) => { n++; if (c) console.log('  ✓ ' + m); else { ko++; console.log('  ✗ ÉCHEC ' + m + (d === undefined ? '' : ' ' + JSON.stringify(d))); } };
/* noms qui n'apparaissent pas pendant le tour : états, messages et boutons de situations particulières (non vérifiés à l'écran), ou noms hors de l'application */
const HORS = [];
const norm = s => s.toLowerCase().replace(/[\u00a0\u202f\s]+/g, ' ').replace(/[’']/g, "'").replace(/[…:.]+$/, '').trim();
(async () => {
  const srv = await new Promise(res => { const s = http.createServer((q, r) => { fs.readFile(path.join(WWW, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': q.url.includes('.js') ? 'text/javascript' : 'text/html' }); r.end(d); } }); }); s.listen(0, '127.0.0.1', () => res(s)); });
  const base = 'http://127.0.0.1:' + srv.address().port, b = await chromium.launch(), vus = new Set(), errs = [];
  let fiches = [];
  for (const vp of [[390, 844], [1440, 900]]) {
    const c = await b.newContext({ viewport: { width: vp[0], height: vp[1] }, serviceWorkers: 'block' });
    await c.route(u => !u.href.startsWith(base), r => r.abort());
    await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr', look: 'relief' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e)));
    await p.goto(base + '/index.html?ui=2'); await pause(1500); etape('écrans ' + vp.join('x'));
    const releve = async () => (await p.evaluate(() => {
      const o = [], hors = e => e.closest('#v-help,script,style,template,[id^=i18n-]');
      document.querySelectorAll('button,a,label,summary,option,h1,h2,h3,h4,b,legend,th,[role=tab]').forEach(e => { if (hors(e)) return; const t = e.textContent.trim(); if (t && t.length < 70) o.push(t); });
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: x => !x.parentElement || hors(x.parentElement) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
      let x; while ((x = w.nextNode())) { const t = x.data.trim(); if (t && t.length < 70) o.push(t); }
      document.querySelectorAll('[aria-label],[title],[placeholder]').forEach(e => { if (!hors(e)) ['aria-label', 'title', 'placeholder'].forEach(a => e.getAttribute(a) && o.push(e.getAttribute(a))); });
      return o; })).forEach(t => t && vus.add(norm(t)));
    const clic = async s => { await p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); }, s); await pause(300); };
    for (const v of ['live', 'boards', 'map', 'route', 'radar', 'pilot', 'wx', 'energy', 'trips', 'notes', 'stats', 'climat', 'mnv', 'docs', 'formal', 'vhf', 'sugg', 'set', 'plus']) {
      await p.evaluate(v => U2.go(v), v); await pause(350); await releve();
      if (v === 'map') for (const s of ['#u2cmd [data-c=calques]', '.u2-sheet [data-t=sansgps]', '#u2cmd [data-c=mouillage]']) { await clic(s); await releve(); }
      if (v === 'climat') { await clic('[aria-label="Menu du climat"]'); await releve(); await p.keyboard.press('Escape'); }
      if (v === 'pilot') { await clic('#v-pilot [aria-label="Plus"]'); await releve(); await p.keyboard.press('Escape'); }
      if (v === 'trips') { await clic('#tripList > *'); await releve(); }
    }
    if (!fiches.length) fiches = await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = helpFeatures(); d.querySelectorAll('.hlead,svg').forEach(e => e.remove());
      return [...d.querySelectorAll('details[data-fk]')].map(e => ({ k: e.querySelector('summary').textContent.trim(), t: [...e.querySelectorAll('p,li')].map(x => x.textContent).join('\n') })); });
    await c.close();
  }
  await b.close(); srv.close();
  console.log('Lot L21 : ' + fiches.length + ' fiches');
  const titres = new Set(fiches.map(f => norm(f.k))), manquants = [], nonVus = [];
  /* états et fenêtres que le tour n'ouvre pas : le nom doit au moins être un libellé écrit dans le code (hors traductions et fiches) */
  const code = norm(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').split('\n').filter((l, i) => i < 3600 || i > 54960).join('\n').replace(/\\'/g, "'"));
  const dansCode = x => { const v = norm(x); return ["'", '"', '`', '>'].some(q => code.includes(q + v)) || code.includes('« ' + v + ' »'); };
  /* l'histoire des versions 3.0 et 4.0 n'est pas une consigne */
  fiches.filter(f => !/version [34]\.0/.test(f.k)).forEach(f => [...f.t.matchAll(/«\s*([^«»]+?)\s*»/g)].forEach(m => m[1].split('›').forEach(x => {
    const v = norm(x); if (v && !vus.has(v) && !titres.has(v) && !HORS.some(h => norm(h) === v)) (dansCode(x.trim()) ? nonVus : manquants).push(f.k + ' | ' + x.trim()); })));
  console.log('  noms présents dans le code mais non vus à l’écran (non vérifiés) : ' + new Set(nonVus).size);
  if (process.argv.includes('--liste')) console.log([...new Set(nonVus)].join('\n'));
  T_('chaque nom cité existe dans la nouvelle interface', !manquants.length, [...new Set(manquants)]);
  const vieux = fiches.filter(f => !/version [34]\.0/.test(f.k)).flatMap(f => (f.t.match(/Bateau et connexion|Plus ▾|🕘|🌦|💾|⋯|onglet « Suggestions »/g) || []).map(x => f.k + ' | ' + x));
  T_('aucune consigne de l’ancienne interface', !vieux.length, vieux);
  T_('la façon de revenir à l’ancienne est dite', fiches.filter(f => /coupe « Nouvelle interface »/.test(f.t)).length >= 2);
  T_('aucune erreur JavaScript', !errs.length, errs);
  console.log(ko ? ko + ' ÉCHEC(S) sur ' + n : 'OK ' + n + '/' + n); process.exit(ko ? 1 : 0);
})();
