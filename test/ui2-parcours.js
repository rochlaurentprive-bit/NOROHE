'use strict';
/* Nouvelle interface, « Météo du parcours » : onglet Courant, source étiquetée, marée au point lu (le bandeau ne suit plus le routage), période dans la bulle
   de la carte, mise en page aux trois formats ; l'ancienne interface n'en montre rien. Aucun réseau : Open-Meteo est simulé.
   Il faut une carte d'essai avec atlas et marées. Usage : NODE_PATH=$(npm root -g) node test/ui2-parcours.js CARTE_essai-marees.norohe.mbtiles   ·   IMG=/tmp/prefixe */
const fs = require('fs'), path = require('path'), assert = require('assert'), { chromium } = require('playwright');
const CARTE = process.argv[2], IMG = process.env.IMG, pause = ms => new Promise(r => setTimeout(r, ms));
if (!CARTE || !fs.existsSync(CARTE)) { console.log('parcours : carte d’essai absente, test non fait'); process.exit(0); }
const PAGE = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
function simule(u) {
  const q = new URL(u).searchParams, la = q.get('latitude').split(','), lo = q.get('longitude').split(','), v = (q.get('hourly') || '').split(',');
  const t0 = Math.floor(Date.now() / 3600e3) * 3600 - 24 * 3600, time = Array.from({ length: 24 * 9 }, (_, i) => t0 + i * 3600);
  const val = k => k === 'ocean_current_velocity' ? 3.704 : k === 'ocean_current_direction' ? 90 : /direction/.test(k) ? 250 : /gust/.test(k) ? 38 : /wind_speed/.test(k) ? 26 : /pressure/.test(k) ? 1015 : /period/.test(k) ? 4.2 : /height/.test(k) ? 1 : 10;
  const un = la.map((x, i) => ({ latitude: +x, longitude: +lo[i], hourly: Object.assign({ time }, ...v.map(k => ({ [k]: time.map(() => val(k)) }))), hourly_units: { ocean_current_velocity: 'km/h', wind_speed_10m: 'km/h', wind_gusts_10m: 'km/h' } }));
  return JSON.stringify(un.length > 1 ? un : un[0]);
}
async function ouvrir(b, { ui = '2', vp = { width: 390, height: 844 }, carte = CARTE, lang = 'fr' } = {}) {
  const c = await b.newContext({ viewport: vp, serviceWorkers: 'block', hasTouch: vp.width < 1000, timezoneId: 'Europe/Brussels' });
  await c.addInitScript(([ui, lang]) => { if (!localStorage.getItem('__init')) { localStorage.setItem('__init', '1'); localStorage.setItem('cfg', JSON.stringify({ src: 'signalk', lang, ui, look: 'relief', bande: { t: ['sog', 'marj'], b: ['sog', 'marj'], o: ['sog', 'marj'] } })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); } }, [ui, lang]);
  const etat = { reseau: true };
  await c.route('**/*', r => { const u = r.request().url(); if (/^(file|data|blob):/.test(u)) return r.continue();
    if (etat.reseau && /^https:\/\/(marine-)?api\.open-meteo\.com\/v1\/(marine|forecast)\?/.test(u)) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: simule(u) });
    return r.abort(); });
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.dismiss().catch(() => {}));
  await p.goto(PAGE); await pause(2000);
  if (carte) { await p.setInputFiles('#mbtFile', carte); await p.waitForFunction(() => MBT.list.length >= 4, null, { timeout: 120000 }); await pause(3000); }
  Object.assign(p, { ctx: c, etat }); return p;
}
const route = async p => {
  await p.evaluate(() => { go('route'); $('#rA').value = '51.45, 3.55'; $('#rB').value = '51.42, 2.95'; $('#rT').value = new Date(Date.now() + 3600e3 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16); $('#rGo').click(); });
  await p.waitForFunction(() => plan && plan.routes && plan.routes.some(r => r.route), null, { timeout: 180000 }); await pause(1000);
  await p.evaluate(() => rwOpen('route')); await p.waitForFunction(() => RW.samples && !RW.busy, null, { timeout: 60000 }); await pause(1500);
};
const lis = p => p.evaluate(() => ({ t: $('#rwRead').textContent, m: ($('#rwMar') || {}).textContent || '', couches: [...document.querySelectorAll('#rwLayers button')].map(x => x.textContent), band: document.querySelector('#u2band [data-k=marj]')?.textContent, x: $('#rwCard').scrollWidth - $('#rwCard').clientWidth }));
const bulle = p => p.evaluate(async () => { const l = [], f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { l.push(String(t)); return f.call(this, t, ...a); }; scheduleDraw(); await new Promise(r => setTimeout(r, 700)); CanvasRenderingContext2D.prototype.fillText = f; return l; });

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
  try {
    let p = await ouvrir(b); await route(p);
    let r = await lis(p);
    assert(r.couches.join() === 'Vent,Vagues,Houle,Courant', r.couches.join()); ok('quatre onglets, Courant compris');
    await p.evaluate(() => { RW.layer = 'cur'; RW.cur = Math.floor(RW.samples.length / 2); rwUI(); }); r = await lis(p);
    assert(/Courant\d+\.\d nds/.test(r.t) && /(bâbord|tribord)/.test(r.t) && /Auto → Atlas : marée seule/.test(r.t) && /Copernicus/.test(r.t), r.t); ok('détail : force, direction, angle, source de l’atlas et mention');
    assert(/(Vlissingen|Cadzand|Zeebrugge|Westkapelle|Breskens)/.test(r.m) && /\d,\d m/.test(r.m) && /La mer (monte|descend)\./.test(r.m) && /PM \d\d:\d\d/.test(r.m) && /BM \d\d:\d\d/.test(r.m), r.m); ok('marée au point lu : port, hauteur, sens, pleine et basse mer');
    assert(/Pas deposition/.test(r.band.replace(/(Pas de)(position)/, '$1$2')) || /Pas de ?position/.test(r.band), r.band); ok('bandeau : ne suit pas le routage, dit « pas de position »');
    const avant = r.m; await p.evaluate(() => { const c = $('#rwCv'), q = c.getBoundingClientRect(); c.dispatchEvent(new PointerEvent('pointerdown', { clientX: q.right - 6, clientY: q.top + 40, pointerId: 1, bubbles: true })); c.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, bubbles: true })); }).catch(() => {});
    await p.evaluate(() => { RW.cur = RW.samples.length - 1; rwUI(); }); r = await lis(p); assert(r.m !== avant, r.m); ok('la marée suit le point lu');
    await p.evaluate(() => { const s = $('#fxT'); s.max = 48; s.value = 3; s.oninput({ target: s }); });
    assert(await p.evaluate(() => Math.abs(RW.samples[RW.cur].t - (LAST.t0 + 3 * 36e5)) < 36e5), 'curseur'); ok('le curseur de temps de la carte déplace le point lu');
    assert(await p.evaluate(() => MAREE.contexte() === null)); ok('MAREE.contexte() : ni routage ni curseur de temps');
    await p.click('#rwMar'); await pause(600); const d = await p.evaluate(() => document.querySelector('.u2-sheet').textContent); assert(/Port :/.test(d) && /Rijkswaterstaat|Source|SHOM|Vlaamse/.test(d), d); ok('au toucher : port et source'); 
    await p.evaluate(() => U2.sheetOpen && U2.sheetOpen.close()); await pause(500); await p.evaluate(() => { if ($('#rwCard').classList.contains('hide')) rwOpen('route'); }); await pause(1500);
    for (const [L, nom] of [['waves', 'Vagues'], ['swell', 'Houle']]) {
      await p.evaluate(L => { RW.layer = L; RW.cur = Math.floor(RW.samples.length / 2); rwUI(); }, L); const t = await bulle(p);
      assert(t.includes(nom) && t.includes('Période 4 s'), JSON.stringify(t.slice(-12))); }
    ok('bulle sur la carte : période pour Vagues et Houle');
    await p.evaluate(() => { RW.samples.forEach(s => { delete s.hp; delete s.sp; }); scheduleDraw(); }); assert(!(await bulle(p)).some(x => /Période/.test(x))); ok('sans période dans la donnée : rien d’inventé');
    /* mon tracé, puis Atlas et Open-Meteo */
    await p.evaluate(() => { RW.mode = 'mine'; rwBuild(); }); await p.waitForFunction(() => !RW.busy && RW.samples, null, { timeout: 60000 }); r = await lis(p); assert(r.m && /Courant/.test(r.t), JSON.stringify(r)); ok('Mon tracé : courant et marée');
    await p.evaluate(() => { cfg.curSrc = 'om'; U2COUR.change(); }); await p.waitForFunction(() => !RW.busy && RW.samples && RW.samples[0].cs === 'om', null, { timeout: 60000 }); await p.evaluate(() => { RW.layer = 'cur'; rwUI(); }); r = await lis(p);
    assert(/SourceOpen-Meteo/.test(r.t) && /Courant2\.0 ndsE/.test(r.t) && !/Copernicus/.test(r.t), r.t); ok('source Open-Meteo : valeurs et étiquette suivent');
    assert(!p.errs.length, p.errs.join('\n')); await p.ctx.close();

    /* hors ligne, routage gardé : atlas et marée restent */
    for (const [nom, vp] of [['tel', { width: 390, height: 844 }], ['petit', { width: 360, height: 740 }], ['tab', { width: 800, height: 1280 }], ['pc', { width: 1440, height: 900 }]]) {
      p = await ouvrir(b, { vp }); await route(p);
      await p.evaluate(() => { try { U2.sheetOpen.set('plein'); } catch (e) {} RW.layer = 'cur'; rwUI(); }); await pause(900); r = await lis(p);
      const coupe = await p.evaluate(() => [...document.querySelectorAll('#rwCard .u2-seg>button,#rwRead>div>*,#rwMar span')].filter(e => e.checkVisibility() && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent.slice(0, 40)));
      assert(r.x <= 1 && !coupe.length && r.m && !p.errs.length, nom + ' ' + JSON.stringify([r.x, coupe, p.errs])); if (IMG) await p.screenshot({ path: IMG + '-' + nom + '.png' });
      const k = await p.evaluate(() => { const c = document.querySelector('#rwRead [data-confort]'); if (!c) return null; const v = c.querySelector('b'), i = c.querySelector('i'); return [v.scrollWidth <= v.clientWidth + 1, v.getBoundingClientRect().right <= i.getBoundingClientRect().left + 1, !!document.querySelector('#rwRetour')?.checkVisibility()]; });
      assert.deepStrictEqual(k, [true, true, true], nom + ' : confort lisible et bouton de retour');
      if (nom === 'tab') { await p.evaluate(() => document.querySelector('#rwRetour').click()); await pause(900);
        assert(await p.evaluate(() => !RW.open && !!document.querySelector('#u2rtRes')?.checkVisibility()), 'retour au résultat'); ok('« Résultat » : on revient au résultat du routage'); }
      if (nom === 'tel') { p.etat.reseau = false; await p.evaluate(() => rwBuild()); await p.waitForFunction(() => !RW.busy, null, { timeout: 60000 }); r = await lis(p); assert(/Atlas : marée seule/.test(r.t) && r.m, r.t); ok('hors ligne : le routage gardé montre l’atlas et la marée'); }
      await p.ctx.close();
    }
    ok('quatre formats : rien de coupé ni de débordement horizontal');
    p = await ouvrir(b); const a = await p.evaluate(() => Object.assign(document.createElement('div'), { innerHTML: helpFeatures() }).textContent);
    assert(/Météo du parcours : courant et marée/.test(a) && /ne suit pas le routage/.test(a)); ok('aide : la fiche « Météo du parcours »'); await p.ctx.close();
    p = await ouvrir(b, { ui: '1' }); await route(p);
    assert(await p.evaluate(() => !$('#rwMar') && !document.querySelector('[data-cursrc-ligne]') && !/Météo du parcours : courant et marée/.test(helpFeatures()))); ok('ancienne interface : rien de neuf');
    assert(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
  } finally { await b.close(); }
  console.log(n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC : ' + e.message); process.exit(1); });
