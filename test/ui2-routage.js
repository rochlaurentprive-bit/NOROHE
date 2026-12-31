'use strict';
/* écran Routage de la nouvelle interface, aux quatre formats, sans réseau (météo de démonstration, profondeurs simulées).
   Captures dans /tmp/L09 si CAPT=1. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); }, pause = ms => new Promise(r => setTimeout(r, ms));
const WWW = path.join(__dirname, '..', 'www'), LG = process.env.LG || 'fr', TH = process.env.TH || 'day', CAPT = process.env.CAPT;
const FMT = [['tel', 390, 844], ['paysage', 844, 390], ['tab', 800, 1280], ['large', 1440, 900]].filter(f => !process.env.F || process.env.F === f[0]);
(async () => {
  if (CAPT) fs.mkdirSync('/tmp/L09', { recursive: true });
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ouvre = async (w, h, ui) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await c.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    await c.addInitScript(([l, t]) => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: l, look: 'relief', rMode: 'adv' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('theme', t); }, [LG, TH]);
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(U + '?ui=' + ui); await pause(2500);
    await p.evaluate(() => { window.loadDepthGrid = async bb => { const d = .01, rows = Math.ceil((bb.n - bb.s) / d) + 1, cols = Math.ceil((bb.e - bb.w) / d) + 1; return { bb, rows, cols, dLa: (bb.n - bb.s) / (rows - 1), dLo: (bb.e - bb.w) / (cols - 1), v: new Float32Array(rows * cols).fill(-20), cellNM: .6, fail: 0 }; }; });
    return p;
  };
  for (const [f, w, h] of FMT) {
    console.log(f + ' ' + w + '×' + h);
    const P = await ouvre(w, h, 2), cap = async k => { if (CAPT) { await pause(500); await P.screenshot({ path: `/tmp/L09/${LG}-${TH}-${f}-${k}.png` }); } };
    /* points partagés avec « Ma route » */
    await P.evaluate(() => { WP = [{ lat: 47.5, lon: -3.6 }, { lat: 47.4, lon: -3.2 }, { lat: 47.45, lon: -2.9 }, { lat: 47.5, lon: -2.6 }]; wpChanged(); U2.go('route'); }); await pause(1500);
    const visu = () => P.evaluate(() => {
      const c = document.querySelector('#map').getBoundingClientRect(), pan = document.querySelector('#u2rtP').closest('.u2-sheet') || document.querySelector('#u2rtP'), b = pan.getBoundingClientRect(), pts = WP.map(toXY).map(([x, y]) => [x + c.left, y + c.top]);
      const vus = pts.every(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest('#mapTilt'); });
      const or = [...document.querySelectorAll('.u2-main,.b')].filter(e => e.checkVisibility() && e.getBoundingClientRect().width && /232, 116, 42|240, 138|244, 138|gradient/.test(getComputedStyle(e).backgroundImage + getComputedStyle(e).backgroundColor));
      const go = document.querySelector('#u2rtGo'), g = go && go.getBoundingClientRect(), ge = g && document.elementFromPoint(g.left + g.width / 2, g.top + g.height / 2);
      return { carte: [c.width, c.height], chevauche: c.right > b.left + 1 && c.left < b.right - 1 && c.bottom > b.top + 19 && c.top < b.bottom - 1, vus, or: or.length, go: !!ge && !!ge.closest('#u2rtGo'), pan: [b.top, b.left, b.width, b.height] };
    });
    let v = await visu(); await cap('1prep');
    assert(v.carte[0] > 300 && v.carte[1] > 200, JSON.stringify(v)); assert(!v.chevauche && v.vus, JSON.stringify(v)); ok('carte ' + v.carte.map(Math.round).join('×') + ' et formulaire ensemble, tous les points visibles');
    assert(v.go && v.or === 1, JSON.stringify(v)); ok('une seule action orange, atteignable sans défiler');
    /* déplacer une étape sur la carte pendant la saisie */
    const q = await P.evaluate(() => { const c = document.querySelector('#map').getBoundingClientRect(), [x, y] = toXY(WP[1]); return [x + c.left, y + c.top, document.querySelector('#rV').value, document.querySelector('#u2rtPts .pt .tx').textContent]; });
    await P.mouse.move(q[0], q[1]); await P.mouse.down(); await P.mouse.move(q[0] + 14, q[1] + 10, { steps: 4 }); await P.mouse.move(q[0] + 30, q[1] + 18, { steps: 4 }); await P.mouse.up(); await pause(400);
    const d = await P.evaluate(() => [document.querySelector('#rV').value, document.querySelector('#u2rtPts .pt .tx').textContent, WP.length]);
    assert(d[0] !== q[2] && d[1] !== q[3] && d[2] === 4, JSON.stringify([q, d])); ok('étape glissée sur la carte : le formulaire suit');
    /* ordre, suppression, annulation, puis « Ma route » */
    let r = await P.evaluate(() => { const a = WP.map(p => p.lon); document.querySelector('[data-k=desc][data-i="1"]').click(); const b = WP.map(p => p.lon); return { ok: a[1] === b[2] && a[2] === b[1] && a[0] === b[0] && a[3] === b[3], champ: document.querySelector('#rV').value.split('\n')[1] === fmtLL(WP[2]) }; });
    assert(r.ok && r.champ, JSON.stringify(r)); ok('étapes réordonnées, départ et arrivée inchangés');
    await P.evaluate(() => { U2.go('map'); if (!WPE.on) document.querySelector('#wpToggle').click(); }); await pause(900);
    r = await P.evaluate(() => { const st = document.querySelector('#v-map #mapStage'), l = document.querySelectorAll('#wpList .wpr').length; document.querySelector('[data-wpd="1"]').click(); return { st: !!st, l, n: WP.length }; });
    assert(r.st && r.l === 4 && r.n === 3, JSON.stringify(r)); await P.evaluate(() => U2.go('route')); await pause(1000);
    assert.strictEqual(await P.evaluate(() => document.querySelectorAll('#u2rtPts .pt').length), 1); ok('« Ma route » et Routage : mêmes points, dans les deux sens');
    r = await P.evaluate(() => { const e = document.querySelector('#rB'); e.value = '47.52, -2.7'; e.dispatchEvent(new Event('input', { bubbles: true })); return WP[2].lon; }); assert.strictEqual(r, -2.7); ok('saisie au clavier : la carte suit');
    /* départ, moteur, rappels */
    r = await P.evaluate(() => { const T = document.querySelector('#rT'), s = [...document.querySelectorAll('#u2rtPrep .r .u2-seg button')], o = {}; o.cache = T.closest('.f').hidden; s[1].click(); o.vu = !T.closest('.f').hidden; T.value = '2026-12-20T00:00'; T.dispatchEvent(new Event('change', { bubbles: true })); const m = document.querySelector('#rMotor'), a = +m.value; document.querySelectorAll('#u2rtPrep .pas button')[1].click(); o.m = +m.value - a; document.querySelectorAll('#u2rtPrep .pas button')[0].click(); return o; });
    assert(r.cache && r.vu && r.m === 1, JSON.stringify(r)); ok('départ Maintenant ou Choisir, moteur sous X nds');
    r = await P.evaluate(() => { cfg.draft = 2.3; U2RT.maj(); return { t: [...document.querySelectorAll('#u2rtRap .lien')].map(b => b.textContent), avoid: document.querySelector('#rtAvoid').checkVisibility(), wx: document.querySelector('#rWx').checkVisibility() }; });
    assert(r.t.length === 5 && /2[,.]3/.test(r.t[0]) && !r.avoid && !r.wx, JSON.stringify(r)); ok('réglages uniques rappelés avec un lien : ' + r.t.join(' | '));
    /* tailles : panneau entier, options avancées ouvertes */
    const tailles = () => P.evaluate(() => { const o = [], z = [document.querySelector('#u2rtP'), document.querySelector('#u2rtCarte')];
      z.forEach(k => k.querySelectorAll('button,select,input:not([type=checkbox]),summary').forEach(e => { if (!e.checkVisibility() || e.closest('#rtWindy')) return; const b = e.getBoundingClientRect(); if (b.width && (b.height < 43.5 || b.width < 43.5)) o.push('petit ' + (e.id || e.textContent.slice(0, 20)) + ' ' + Math.round(b.width) + '×' + Math.round(b.height)); if (e.tagName === 'BUTTON' && !e.textContent.trim() && !e.getAttribute('aria-label')) o.push('sans nom ' + e.outerHTML.slice(0, 80)); if (e.tagName !== 'INPUT' && e.tagName !== 'SELECT' && e.scrollWidth > e.clientWidth + 1) o.push('coupé ' + e.textContent.slice(0, 40)); }));
      z.forEach(k => { const t = document.createTreeWalker(k, 4); while (t.nextNode()) { const e = t.currentNode.parentElement; if (t.currentNode.data.trim() && e.checkVisibility() && parseFloat(getComputedStyle(e).fontSize) < 12 && !e.classList.contains('ico')) o.push('texte ' + getComputedStyle(e).fontSize + ' ' + t.currentNode.data.slice(0, 30)); } });
      const b = document.querySelector('#u2rtP').closest('.u2-sheet-b') || document.querySelector('#u2rtB'); if (b.scrollWidth > b.clientWidth + 1) o.push('déborde ' + b.scrollWidth + '>' + b.clientWidth); return [...new Set(o)]; });
    r = await tailles(); assert.deepStrictEqual(r, []); ok('préparation : cibles ≥ 44 px, noms lus, textes ≥ 12 px, rien de coupé');
    /* calcul : avancement et arrêt */
    await P.evaluate(() => { const s = document.querySelector('#rWx'); if (![...s.options].some(o => o.value === 'demo')) s.add(new Option('Démo', 'demo')); s.value = 'demo'; document.querySelector('#rWave').value = 'none'; window.__g = window.loadDepthGrid; window.loadDepthGrid = () => new Promise(() => {}); });
    await P.click('#u2rtGo'); await pause(700); await cap('2calcul');
    r = await P.evaluate(() => { const b = document.querySelector('#rtBusy .u2rt-stop'), x = b && b.getBoundingClientRect(), e = x && document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2); return { b: !!e && !!e.closest('.u2rt-stop'), carte: !!document.querySelector('#u2rtCarte #rtBusy') }; }); assert(r.b && r.carte, JSON.stringify(r));
    await P.click('.u2rt-stop'); await pause(300);
    r = await P.evaluate(() => ({ occ: !!document.querySelector('#rtBusy'), dis: document.querySelector('#rGo').disabled, plan: typeof plan !== 'undefined' && !!plan && !!plan.routes, st: document.querySelector('#rStat').textContent, go: document.querySelector('#u2rtGo').disabled, n: WP.length }));
    assert(!r.occ && !r.dis && !r.go && !r.plan && r.st && r.n === 3, JSON.stringify(r)); ok('avancement visible, calcul arrêté : « ' + r.st + ' »');
    /* sans réseau */
    r = await P.evaluate(async () => { window.loadDepthGrid = window.__g; const s = document.querySelector('#rWx'), a = s.value; s.value = [...s.options].find(o => o.value !== 'demo').value; for (const k in gridCache) delete gridCache[k]; const t = performance.now(); await Promise.race([computePlan(true), new Promise(r => setTimeout(r, 40000))]); const m = document.querySelector('#u2rtMsg'), o = { m: m.textContent, v: m.checkVisibility(), modal: !!document.querySelector('#mbModal:not(.hide),.mbModal'), dis: document.querySelector('#u2rtGo').disabled, ms: Math.round(performance.now() - t) }; s.value = a; return o; });
    await cap('3horsligne'); assert(r.m && r.v && !r.modal && !r.dis, JSON.stringify(r)); ok('sans réseau (' + r.ms + ' ms) : « ' + r.m.slice(0, 60) + '… », rien de bloqué');
    /* résultat */
    await P.evaluate(() => { window.__pc = computePlan(true); }); await P.evaluate(() => window.__pc); await pause(900); await cap('4resultat');
    r = await P.evaluate(() => { const vis = s => { const e = document.querySelector(s); if (!e || !e.checkVisibility()) return false; const b = e.getBoundingClientRect(), x = document.elementFromPoint(b.left + b.width / 2, b.top + Math.min(20, b.height / 2)); return !!x && !!x.closest(s); }; return { al: vis('#u2rtAl'), txt: document.querySelector('#u2rtAl').textContent, k: [...document.querySelectorAll('#u2rtK>div')].map(e => e.innerText.replace(/\n/g, ' ')), w: document.querySelectorAll('#u2rtW li').length, att: plan.warns.length + (plan.routes[plan.sel].warns || []).length, go: document.querySelector('#u2rtGo').textContent, sel: document.querySelector('#mapSel').value, var: document.querySelectorAll('#u2rtC [data-sel]').length, haut: vis('#u2rtC'), et: document.querySelectorAll('#rRes .etp tr').length }; });
    assert(r.al && r.k.length === 0 && r.haut && r.w >= r.att && r.sel === 'plan' && r.var === 3 && r.et > 1, JSON.stringify(r)); ok('résultat : les trois routes se comparent sans défiler'); ok('avertissements visibles sans défiler : « ' + r.txt.trim() + ' », ' + r.w + ' en tout');
    v = await visu(); assert(!v.chevauche && v.vus && v.or === 1 && v.go, JSON.stringify(v)); ok('résultat : carte et route entières, une action orange : ' + r.go);
    await P.evaluate(() => { const e = document.querySelector('#u2rtEt'); e.open = true; }); r = await tailles(); assert.deepStrictEqual(r, []); ok('résultat : tailles et textes conformes');
    r = await P.evaluate(() => { document.querySelectorAll('#u2rtC [data-sel]')[1].click(); return plan.sel; }); assert.strictEqual(r, 1); ok('variante choisie');
    r = await P.evaluate(() => { const c = document.querySelector('#u2rtC'), w = document.querySelector('#u2rtW'); return [c.querySelectorAll('[data-sel]').length, !!(c.compareDocumentPosition(w) & 4), c.querySelectorAll('[aria-pressed=true]').length]; }); assert.deepStrictEqual(r, [3, true, 1]); ok('trois routes en tête du résultat, avant les avertissements');
    r = await P.evaluate(() => { const g = plan.routes, s = plan.sel; plan.routes = [g[0]]; plan.sel = 0; renderPlan(); const o = [document.querySelectorAll('#u2rtK>div').length, document.querySelector('#u2rtC').childElementCount === 0 || !document.querySelector('#u2rtC').checkVisibility()]; plan.routes = g; plan.sel = s; renderPlan(); return o; }); assert(r[0] === 5, JSON.stringify(r)); ok('une seule route : les cinq tuiles');
    if (CAPT) { await P.evaluate(() => { if (U2.sheetOpen) U2.sheetOpen.set('plein'); document.querySelector('#rRes').scrollIntoView(); }); await cap('5detail'); }
    /* un point bouge : on repropose le calcul ; tronçon trop peu profond : en tête */
    r = await P.evaluate(() => { plan.routes[1].shoals = [{ t0: 0, t1: 1, pts: [[47.5, -3.3], [47.5, -3.1]], minD: 1.5, land: false }]; renderPlan(); const g = document.querySelector('#u2rtAl').className; const a = document.querySelector('#u2rtGo').textContent; WP[1].lat += .02; wpChanged(); return { g, a, b: document.querySelector('#u2rtGo').textContent }; });
    assert(r.g === 'danger' && r.a !== r.b, JSON.stringify(r)); ok('danger en tête ; point déplacé : « ' + r.b + ' » remplace « ' + r.a + ' »');
    await P.evaluate(() => { document.querySelector('#wpUndo').disabled = false; WP[1].lat -= .02; wpChanged(); }); await P.evaluate(() => U2RT.volet('res')); await pause(300);
    await P.click('#u2rtGo'); await pause(1200);
    r = await P.evaluate(() => ({ v: U2.view, st: !!document.querySelector('#v-map #mapStage'), sel: document.querySelector('#mapSel').value, on: WPE.on })); assert(r.v === 'map' && r.st && r.sel === 'plan', JSON.stringify(r)); ok('« Voir sur la carte » : la route calculée est sur la carte');
    /* retour à l'interface actuelle depuis l'écran Routage */
    await P.evaluate(() => U2.go('route')); await pause(600); await P.evaluate(() => U2.restore()); await pause(300);
    r = await P.evaluate(() => ({ st: !!document.querySelector('#v-map>#mapStage'), a: !!document.querySelector('#v-route .rtForm .fgrid #rA'), res: !!document.querySelector('#v-route .rtR>#rRes'), reste: document.querySelectorAll('#u2rtP,#u2rtCarte,label>.bub,#rAs svg').length })); assert(r.st && r.a && r.res && !r.reste, JSON.stringify(r)); ok('retour à l’interface actuelle : tout est remis en place');
    assert.deepStrictEqual(P.errs, []); ok('aucune erreur JavaScript'); await P.context().close();
  }
  if (!process.env.F) {
    const P = await ouvre(390, 844, 1); const r = await P.evaluate(async () => { go('route'); const h = document.querySelector('#v-route').innerHTML.includes('u2rt'); rtBusy(true); const s = !!document.querySelector('.u2rt-stop'); rtBusy(false); return { h, s, st: !!document.querySelector('#v-map>#mapStage'), go: document.querySelector('#rGo').checkVisibility() }; });
    assert(!r.h && !r.s && r.st && r.go, JSON.stringify(r)); assert.deepStrictEqual(P.errs, []); ok('ancienne interface inchangée');
  }
  await browser.close(); srv.close(); console.log('\n' + n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC :', e.message); process.exit(1); });
