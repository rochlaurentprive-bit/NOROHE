'use strict';
/* Nouvelle interface, volets de la carte : régler en voyant. Chaque volet aux quatre formats : objet réglé visible, valeur changée sur la carte, place libre, MOB, Échap, une seule source, retour à l'interface actuelle. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, ko = 0; const T = (n, c, d) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
const F = [['tel', 390, 844], ['paysage', 844, 390], ['tab', 800, 1280], ['large', 1440, 900]];
/* le message « Enregistré · Annuler » reste 6 s sur la carte, volet ouvert : la place libre se mesure une fois qu'il est parti */
const libre = async p => { await p.waitForFunction(() => { const m = document.getElementById('u4msg'); return !m || !m.checkVisibility(); }, null, { timeout: 9000 }); return libre_(p); };
const libre_ = p => p.evaluate(() => { const c = document.getElementById('map'), r = c.getBoundingClientRect(); let n = 0, l = 0; for (let y = r.top + 5; y < r.bottom; y += 10) for (let x = r.left + 5; x < r.right; x += 10) { n++; if (document.elementFromPoint(x, y) === c) l++; } return l / n; });
const etat = p => p.evaluate(() => { const s = U2.sheetOpen, h = s && s.el.querySelector('.u2-sheet-h').innerText; return { v: s && s.id, s: s && s.stop, h: h && h.replace(/\n/g, ' / '), n: document.querySelectorAll('.u2-sheet').length }; });
const cran = async (p, s) => { await p.evaluate(s => U2.sheetOpen.set(s), s); await pause(450); };
/* MOB, zone d'alerte et boutons : visibles et touchables, aucun recouvert par le volet */
const acces = p => p.evaluate(() => { const d = [], sous = e => { const r = e.getBoundingClientRect(), q = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return q && (q.id || q.className) + ' ' + Math.round(r.left) + ',' + Math.round(r.top); }; const v = e => { const r = e.getBoundingClientRect(), q = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!q && (q === e || e.contains(q)); };
  const m = [...document.querySelectorAll('.u2-mob')].find(e => e.checkVisibility()); if (!m || !v(m)) d.push('MOB');
  ['mouillage', 'centrer'].forEach(k => { const e = document.querySelector('#u2cmd [data-c=' + k + ']'); if (!e || !e.checkVisibility() || !v(e)) d.push(k + (e ? ' sous ' + sous(e) : '')); });
  if (U2.fmt !== 'tel') { const e = document.querySelector('#u2cmd [data-c=calques]'); if (!v(e)) d.push('calques sous ' + sous(e)); }
  const s = document.querySelector('.u2-sheet').getBoundingClientRect(), a = document.getElementById('mapAttr').getBoundingClientRect(); if (a.bottom > s.top + 1 && a.right > s.left + 1) d.push('échelle et attribution'); return d; });
/* un cercle dessiné est entier dans la partie libre */
const entier = (p, k) => p.evaluate(k => { const c = U2CARTE.dessin[k], m = document.getElementById('map'), r = m.getBoundingClientRect(); if (!c) return ['non dessiné']; const d = []; for (let a = 0; a < 6.28; a += .4) { const x = r.left + c.x + c.r * .98 * Math.cos(a), y = r.top + c.y + c.r * .98 * Math.sin(a), e = document.elementFromPoint(x, y); if (e !== m) d.push((e && (e.id || e.className)) + '@' + Math.round(x) + ',' + Math.round(y)); } return d; }, k);
const bateau = p => p.evaluate(() => { const c = document.getElementById('map'), r = c.getBoundingClientRect(), x = r.left + wx(D.lon, MV.z) - wx(MV.lon, MV.z) + c.clientWidth / 2, y = r.top + wy(D.lat, MV.z) - wy(MV.lat, MV.z) + c.clientHeight / 2; return document.elementFromPoint(x, y) === c; });
/* empreinte du dessin : la carte change vraiment quand le réglage change */
const image = p => p.evaluate(() => { renderMap(); const c = document.getElementById('map'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 16) h = (h * 31 + d[i] * 3 + d[i + 1] * 5 + d[i + 2]) | 0; return h; });
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/?ui=2';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [f, w, h] of F.filter(x => !process.argv[2] || process.argv[2].split(',').includes(x[0]))) {
    console.log(f + ' ' + w + '×' + h); const tel = f === 'tel';
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: w < 1000 }), errs = [];
    await c.route(u => !/^127\./.test(u.hostname), r => r.abort());
    await c.addInitScript(() => { if (!localStorage.getItem('cfg')) localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr', boat: 'Albatros', look: 'relief', loa: 10.7, bowGps: 9, davit: 1, chainMax: 60, ancBoatOk: true })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('u2Lay', '1'); });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && /U2/.test(m.text())) errs.push(m.text()); });
    const pas = (k, i) => p.click('.u2-sheet [data-k=' + k + '] .u2-pas button:nth-of-type(' + (i > 0 ? 2 : 1) + ')');
    await p.goto(U); await pause(2500);
    /* bateau figé : le dessin ne dépend plus que du réglage */
    await p.evaluate(() => { clearInterval(simT); simT = null; const L = { lat: 47.478, lon: -3.075, hdg: 160, cog: 160, sog: 5, stw: 5, tws: 14, twa: 90, twd: 250, aws: 14, awa: 80, depth: 6 }; const pose = () => { for (const k in L) set(k, L[k]); }; pose(); window.__L = L; window.__pose = setInterval(pose, 400); go('map'); }); await pause(1500);
    if (await p.evaluate(() => Object.keys(AIS.t).length)) await p.evaluate(() => { for (const k in AIS.t) delete AIS.t[k]; });

    // laylines
    await p.evaluate(() => U2CARTE.calques()); await pause(400); await p.click('.u2-tuile[data-t=laylines]'); await pause(800);
    let e = await etat(p); T('laylines : la tuile ouvre le volet', e.v === 'u2pLay' && e.n === 1, e); T('laylines : bateau visible', await bateau(p)); T('laylines : rien d’essentiel recouvert', !(await acces(p)).length, await acces(p));
    if (tel) { await cran(p, 'reduit'); const L = await libre(p); T('laylines réduit : carte libre ' + Math.round(L * 100) + ' %', L >= .65); }
    let i0 = await image(p); const a0 = await p.evaluate(() => layNow().up); await pas('up', -1); await pause(300);
    let x = await p.evaluate(() => [cfg.layMode, cfg.layUp, layNow().up, document.getElementById('layUp').value, document.querySelector('[data-k=up] b').textContent]);
    T('laylines : l’angle change sur la carte et dans Réglages', x[0] === 'manual' && x[1] === Math.round(a0) - 1 && x[2] === x[1] && +x[3] === x[1] && x[4] === x[1] + '°' && (await image(p)) !== i0, [a0, x]);
    await p.evaluate(() => { const u = document.getElementById('layUp'); u.value = 41; u.dispatchEvent(new Event('change', { bubbles: true })); }); await pause(150); T('laylines : changé dans Réglages, lu dans le volet', await p.evaluate(() => document.querySelector('[data-k=up] b').textContent) === '41°');
    await cran(p, 'ouvert'); await p.click('.u2-sheet [data-k=cur] .u2-sw'); T('laylines : courant', await p.evaluate(() => cfg.layCur === false && !document.getElementById('layCur').checked)); await p.click('.u2-sheet [data-k=cur] .u2-sw');
    await p.keyboard.press('Escape'); await pause(500); T('laylines : Échap ferme', (await etat(p)).v === null);

    // isobathes (grille d'essai, sans Internet)
    await p.evaluate(() => U2CARTE.volet('isobathes')); await pause(500); if (!await p.evaluate(() => document.getElementById('mapIso').checked)) await p.evaluate(() => document.querySelector('.u2-sheet [data-k=iso] .u2-sw').click());
    const grille = () => p.evaluate(() => { const v = viewBBox(), bb = { s: v.s - .02, n: v.n + .02, w: v.w - .02, e: v.e + .02 }, rows = 40, cols = 40, a = new Float32Array(1600); for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) a[i * 40 + j] = -(1 + j * .8); clearTimeout(ISO.tm); ISO.busy = false; ISO.G = { rows, cols, v: a, bb, dLa: (bb.n - bb.s) / 39, dLo: (bb.e - bb.w) / 39 }; ISO.segs = isoBuild(ISO.G); ISO.gz = MV.z; ISO.vk = MV.lat.toFixed(4) + '|' + MV.lon.toFixed(4) + '|' + MV.z; setIsoMsg(''); });
    if (tel) { await cran(p, 'reduit'); const L = await libre(p); T('isobathes réduit : carte libre ' + Math.round(L * 100) + ' %', L >= .65); } await grille(); i0 = await image(p);
    await p.click('.u2-sheet .u2-puces [data-n="10"]'); await pause(300); x = await p.evaluate(() => [cfg.isoLv, !!ISO.segs[10], document.getElementById('isoLv').value, document.querySelector('.u2-puces [data-n="10"]').getAttribute('aria-pressed')]);
    T('isobathes : la courbe de 10 m quitte la carte', !/(^|,)10(,|$)/.test(x[0]) && !x[1] && x[2] === x[0] && x[3] === 'false' && (await image(p)) !== i0, x); T('isobathes : rien d’essentiel recouvert', !(await acces(p)).length, await acces(p));
    await p.click('.u2-sheet .u2-puces [data-n="10"]'); await cran(p, 'ouvert'); await p.click('.u2-sheet [data-k=iso] .u2-sw'); T('isobathes : masquées', await p.evaluate(() => !document.getElementById('mapIso').checked)); await p.keyboard.press('Escape'); await pause(500); T('isobathes : Échap ferme', (await etat(p)).v === null);

    // alarmes AIS : une cible passe à 0,3 NM dans 6 min
    await p.evaluate(() => { window.__ais = setInterval(() => aisUpd(123000001, { cls: 'A', lat: 47.478 + .3 / 60, lon: -3.075 + .9 / 60 / Math.cos(47.478 * D2R), cog: 250, sog: 8, name: 'ESSAI', type: 70 }), 300); const s = document.querySelector('[data-ak=aisCpa]'); s.value = '0.1'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await pause(500);
    const v0 = await p.evaluate(() => [MV.lat, MV.lon, MV.z]); await p.evaluate(() => U2CARTE.volet('ais')); await pause(900);
    if (tel) { await cran(p, 'reduit'); const L = await libre(p); T('AIS réduit : carte libre ' + Math.round(L * 100) + ' %', L >= .6); }
    let z = await entier(p, 'cpa'); T('AIS : cercle de sécurité entier et visible', !z.length, z); T('AIS : bateau visible', await bateau(p)); T('AIS : rien d’essentiel recouvert', !(await acces(p)).length, await acces(p));
    const r0 = await p.evaluate(() => [U2CARTE.dessin.cpa.r / Math.pow(2, MV.z), cfg.aisCpa, aisList().map(aisCalc).map(c => [c.cpa, c.tcpa, c.alarm])]);
    for (let i = 0; i < 3; i++) await pas('aisCpa', 1); await pause(700); await p.evaluate(() => renderMap());
    x = await p.evaluate(() => [U2CARTE.dessin.cpa.r / Math.pow(2, MV.z), cfg.aisCpa, document.querySelector('[data-ak=aisCpa]').value, U2CARTE.dessin.alarmes, aisList().map(aisCalc).filter(c => c.alarm).length, U2.sheetOpen.el.querySelector('.u2-res span').textContent]);
    T('AIS : 0,1 à 1 NM, le cercle suit', r0[1] === .1 && x[1] === 1 && +x[2] === 1 && Math.abs(x[0] / r0[0] - 10) < .1, [r0, x]); T('AIS : la cible passe en alarme en direct', x[3].length === 1 && x[4] === 1 && /ESSAI/.test(x[5]) && r0[2].every(q => !q[2]), [r0, x]);
    z = await entier(p, 'cpa'); T('AIS : cercle agrandi encore entier', !z.length, z);
    await p.screenshot({ path: '/tmp/ui2-volets-ais-' + f + '.png' });
    await p.evaluate(() => { const s = document.querySelector('[data-ak=aisTcpa]'); s.value = '3'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await pause(200); T('AIS : temps changé dans Réglages, lu dans le volet', await p.evaluate(() => document.querySelector('[data-k=aisTcpa] b').textContent) === '3 min');
    await cran(p, 'ouvert'); await p.click('.u2-sheet [data-k=aisRing] .u2-sw'); T('AIS : cercle permanent, même réglage', await p.evaluate(() => cfg.aisRing === true && document.querySelector('[data-ak=aisRing]').checked)); await p.click('.u2-sheet [data-k=aisRing] .u2-sw');
    await p.keyboard.press('Escape'); await pause(1300); T('AIS : Échap ferme et rend la vue', (await etat(p)).v === null && await p.evaluate(v => Math.abs(MV.z - v[2]) < 1e-9 && Math.abs(MV.lat - v[0]) < 1e-3, v0), [v0, await p.evaluate(() => [MV.lat, MV.lon, MV.z])]);
    await p.evaluate(() => { clearInterval(__ais); for (const k in AIS.t) delete AIS.t[k]; });

    // mesure : dans le volet, points déplaçables
    await p.evaluate(() => { document.querySelector('#u2cmd .centre').click(); document.getElementById('mMes').click(); }); await pause(700); e = await etat(p); T('mesure : dans le volet', e.v === 'u2pMes', e);
    const A = tel ? [90, 260] : f === 'paysage' ? [180, 200] : [200, 420], B = tel ? [230, 380] : f === 'paysage' ? [400, 235] : [330, 560]; await p.mouse.click(...A); await pause(500); await p.mouse.click(...B); await pause(600); const h1 = (await etat(p)).h;
    T('mesure : deux points, distance et cap dans l’en-tête', /(NM|m) · \d{3}°/.test(h1), h1); T('mesure : rien d’essentiel recouvert', !(await acces(p)).length, await acces(p));
    await p.mouse.move(...B); await p.mouse.down(); await p.mouse.move(B[0] - 25, B[1] - 60, { steps: 6 }); await p.mouse.up(); await pause(400); const h2 = (await etat(p)).h; T('mesure : un point glissé change la valeur', h2 !== h1 && await p.evaluate(() => MES.pts.length === 2), [h1, h2]);
    await p.keyboard.press('Escape'); await pause(500); T('mesure : Échap arrête', await p.evaluate(() => !MES.on && !U2.sheetOpen));

    // route en cours
    await p.evaluate(() => { WP = [{ lat: 47.474, lon: -3.079 }, { lat: 47.484, lon: -3.068 }, { lat: 47.492, lon: -3.066 }]; wpChanged(); document.getElementById('wpToggle').click(); }); await pause(700);
    e = await etat(p); T('route : prochain point, distance, cap, arrivée, avancement', e.v === 'wpPanel' && /Étape 1 · \d,\d+ NM · \d{3}°/.test(e.h) && /Arrivée .+ · \d+ %/.test(e.h), e);
    if (tel) { await cran(p, 'reduit'); const L = await libre(p); T('route réduite : carte libre ' + Math.round(L * 100) + ' % (au moins 65)', L >= .65); T('route réduite : commande principale', await p.evaluate(() => { const r = document.getElementById('wpGo').getBoundingClientRect(); return r.height >= 44 && r.bottom <= document.getElementById('u2nav').getBoundingClientRect().top + 1; })); }
    T('route : rien d’essentiel recouvert', !(await acces(p)).length, await acces(p));
    await p.evaluate(() => { const f = U2CARTE.cadre(), z = 14; MV.auto = false; MV.z = z; MV.lon = unx(wx(WP[1].lon, z) - ((f.x0 + f.x1) / 2 - f.W / 2), z); MV.lat = uny(wy(WP[1].lat, z) - ((f.y0 + f.y1) / 2 - f.H / 2), z); renderMap(); });
    const q = await p.evaluate(() => { const r = document.getElementById('map').getBoundingClientRect(), a = toXY(WP[1]); return [r.left + a[0], r.top + a[1]]; }), l0 = await p.evaluate(() => [WP[1].lat, U2.sheetOpen.el.querySelector('.u2-res b').textContent]);
    const deplace = await p.evaluate(q => document.elementFromPoint(q[0], q[1]) === document.getElementById('map'), q); T('route : étape visible', deplace, q);
    if (deplace) { await p.mouse.move(...q); await p.mouse.down(); await p.mouse.move(q[0] - 30, q[1] + 40, { steps: 6 }); await p.mouse.up(); await pause(400); const l1 = await p.evaluate(() => [WP[1].lat, U2.sheetOpen.el.querySelector('.u2-res b').textContent]); T('route : étape glissée sur la carte, état mis à jour', l1[0] !== l0[0] && l1[1] !== l0[1], [l0, l1]); }
    await cran(p, 'ouvert'); T('route ouverte : étapes et commandes', await p.evaluate(() => document.querySelectorAll('#wpList .wpr').length === 3 && ['wpUndo', 'wpClear', 'wpOpts', 'wpRw', 'wpGo'].every(i => document.getElementById(i).checkVisibility())));
    await p.screenshot({ path: '/tmp/ui2-volets-route-' + f + '.png' }); await p.keyboard.press('Escape'); await pause(500); T('route : Échap ferme', (await etat(p)).v === null && await p.evaluate(() => !WPE.on)); await p.evaluate(() => { WP = []; wpChanged(); });

    // mouillage, rayon simple
    await p.click('#u2cmd [data-c=mouillage]'); await pause(900); if (tel) { await cran(p, 'reduit'); const L = await libre(p); T('mouillage réduit : carte libre ' + Math.round(L * 100) + ' % (au moins 55)', L >= .55); }
    z = await entier(p, 'ancre'); T('mouillage : cercle prévu entier autour du bateau', !z.length && await bateau(p), z); T('mouillage : rien d’essentiel recouvert', !(await acces(p)).length, await acces(p));
    const c0 = await p.evaluate(() => [U2CARTE.dessin.ancre.r / Math.pow(2, MV.z), ANCHOR.on]); for (let i = 0; i < 4; i++) await p.click('#ancRp'); await pause(500); await p.evaluate(() => renderMap()); x = await p.evaluate(() => [U2CARTE.dessin.ancre.r / Math.pow(2, MV.z), document.getElementById('ancCR').textContent, cfg.ancR, document.getElementById('ancR').value]);
    T('mouillage : 40 à 60 m, le cercle suit avant la pose', !c0[1] && Math.abs(x[0] / c0[0] - 1.5) < .02 && x[1] === '60 m' && x[2] === 60 && +x[3] === 60, [c0, x]); z = await entier(p, 'ancre'); T('mouillage : cercle agrandi encore entier', !z.length, z);
    await p.click('#ancDrop'); await pause(1300); e = await etat(p); x = await p.evaluate(() => [ANCHOR.on, ANCHOR.m, ANCHOR.radius, JSON.stringify(cfg).includes('"ancR":60')]); T('mouillage : ancre posée, état clair dans le volet', x[0] && x[1] === 's' && x[2] === 60 && e.v === 'ancCard' && /Veille active · \d+ \/ 60 m/.test(e.h), [x, e]);
    T('mouillage : pas de seconde fiche sur la carte', await p.evaluate(() => !document.getElementById('ancStMap').checkVisibility()));
    await p.click('#ancLift'); await pause(500); T('mouillage : ancre levée', await p.evaluate(() => !ANCHOR.on)); await p.keyboard.press('Escape'); await pause(500); T('mouillage : Échap ferme', (await etat(p)).v === null);

    // assistant
    await p.evaluate(() => ANCHOR.openUI()); await pause(800); e = await etat(p); T('assistant : dans le volet unique', e.v === 'ancScr' && e.n === 1, e); await p.click('#asMark'); await pause(800); e = await etat(p); T('assistant : chaîne réglée au cran ' + (tel ? 'réduit' : 'ouvert'), e.s === (tel ? 'reduit' : 'ouvert') && /Chaîne filée/.test(e.h), e);
    if (tel) { const L = await libre(p); T('assistant réduit : carte libre ' + Math.round(L * 100) + ' % (au moins 55)', L >= .55, L); }
    const cercleA = () => p.evaluate(() => { const f = ANCMAP._.freeRect(), t = ANCMAP._.scene(), m = document.getElementById('map'), r = m.getBoundingClientRect(); const X = r.left + wx(t.a.lon, MV.z) - wx(MV.lon, MV.z) + m.clientWidth / 2, Y = r.top + wy(t.a.lat, MV.z) - wy(MV.lat, MV.z) + m.clientHeight / 2, R = t.lim / (156543.03 * Math.cos(t.a.lat * D2R) / Math.pow(2, MV.z)), d = []; for (let a = 0; a < 6.28; a += .4) { const e = document.elementFromPoint(X + R * Math.cos(a), Y + R * Math.sin(a)); if (e !== m) d.push(e && (e.id || e.className)); } return { d, lim: t.lim, R: Math.round(R), f: [f.w, f.h] }; });
    await pause(1200); z = await cercleA(); T('assistant : cercle entier au-dessus ou à côté du volet', !z.d.length, z); await p.click('#asBody [data-ch="5"]'); await pause(1500); const z2 = await cercleA(); T('assistant : +5 m de chaîne, le cercle grandit et reste entier', z2.lim > z.lim && !z2.d.length, [z, z2]);
    await p.click('#asNext'); await pause(400); await p.click('#asHook'); await pause(1500); e = await etat(p); T('assistant : veille active, état clair', await p.evaluate(() => ANCHOR.on && ANCHOR.m === 'a') && /Veille active · \d+ \/ \d+ m/.test(e.h), e); if (tel) { const L = await libre(p); T('veille réduite : carte libre ' + Math.round(L * 100) + ' %', L >= .55); } T('veille : rien d’essentiel recouvert', !(await acces(p)).length, await acces(p));
    await p.screenshot({ path: '/tmp/ui2-volets-veille-' + f + '.png' });
    // MOB pendant la veille, volet ouvert
    await p.evaluate(() => { document.getElementById('asLift').click(); }); await pause(400); T('lever l’ancre demande confirmation', await p.evaluate(() => ANCHOR.on && document.getElementById('asEndOk').checkVisibility())); await p.click('#asEndNo'); await pause(500); T('annuler garde la veille', await p.evaluate(() => ANCHOR.on && ANCHOR.view() === 'watch'));
    await p.keyboard.press('Escape'); await pause(500); T('veille : Échap ferme le volet, la veille continue', await p.evaluate(() => ANCHOR.on && !U2.sheetOpen));
    await p.evaluate(() => go('live')); await pause(300); await p.evaluate(() => go('map')); await pause(500); await p.click('#u2cmd [data-c=mouillage]'); await pause(900); T('le bouton ancre rouvre la veille', (await etat(p)).v === 'ancScr'); await p.evaluate(() => { ANCHOR.showUI('end'); }); await pause(400); await p.click('#asEndOk'); await pause(500); T('ancre levée après confirmation', await p.evaluate(() => !ANCHOR.on)); await p.evaluate(() => { const b = document.getElementById('asEndX'); if (b) b.click(); }); await pause(500); T('assistant refermé', (await etat(p)).v === null && await p.evaluate(() => !document.getElementById('mapStage').classList.contains('anc')));

    // homme à la mer actif, volet ouvert
    await p.evaluate(() => { U2CARTE.volet('ais'); }); await pause(600); await p.evaluate(() => { const l = document.querySelector('.u2-sheet'); window.__mob = typeof mobStart === 'function' ? (mobStart(), 1) : 0; if (!window.__mob) { const b = document.getElementById('mobBtn'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, button: 0 })); } return !!l; }); await pause(2200); await p.evaluate(() => { if (!window.__mob) document.getElementById('mobBtn').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })); }); await pause(500);
    const mob = await p.evaluate(() => { const o = document.getElementById('mobOv'), b = document.getElementById('mobBar'); return { fen: !!o && !o.classList.contains('hide'), barre: !!b && !b.classList.contains('hide') }; }); T('MOB déclenché, volet ouvert', mob.fen || mob.barre, mob);
    await p.evaluate(() => { const o = document.getElementById('mobOv'); if (!o.classList.contains('hide')) { const b = o.querySelector('#mobMin,[data-mob=min],#mobHide'); b ? b.click() : o.classList.add('hide'); } }); await pause(700);
    if (!(await etat(p)).v) { await p.evaluate(() => { go('map'); U2CARTE.volet('ais'); }); await pause(700); } if (tel) await cran(p, 'reduit');
    x = await p.evaluate(() => { const b = document.getElementById('mobBar'), s = document.querySelector('.u2-sheet').getBoundingClientRect(), r = b && b.getBoundingClientRect(); return { vis: !!b && b.checkVisibility(), r: r && [r.left, r.top, r.right, r.bottom].map(Math.round), s: [s.left, s.top, s.right, s.bottom].map(Math.round) }; }); T('bannière MOB et volet : aucun recouvrement', !x.vis || x.r[3] <= x.s[1] + 1 || x.r[2] <= x.s[0] + 1, x); await p.screenshot({ path: '/tmp/ui2-volets-mob-' + f + '.png' });
    await p.evaluate(() => { if (typeof mobEnd === 'function') mobEnd(); }); await pause(300);

    // retour à l'interface actuelle, volet ouvert
    await p.evaluate(() => { document.getElementById('u2Sw').checked = false; document.getElementById('u2Sw').onchange(); }); await pause(700);
    x = await p.evaluate(() => [document.documentElement.classList.contains('u2'), !!document.querySelector('#u2par,.u2-voir,.u2-lien,.u2-avoid,#u2wpPlus,.u2-sheet'), document.getElementById('ancCard').parentNode.id, document.getElementById('wpPanel').parentNode.id, document.getElementById('ancScr').parentNode.id, document.getElementById('ancAssist').textContent.trim()[0]]); T('interface actuelle rendue telle quelle', !x[0] && !x[1] && x[2] === 'mapOv' && x[3] === 'mapSide' && x[4] === 'mapStage' && x[5] === '⚓', x);
    await p.evaluate(() => { document.getElementById('u2Sw').checked = true; document.getElementById('u2Sw').onchange(); go('map'); }); await pause(700); await p.evaluate(() => U2CARTE.volet('laylines')); await pause(600); T('et retour à la nouvelle : un volet s’ouvre', (await etat(p)).v === 'u2pLay' && await p.evaluate(() => document.querySelectorAll('#u2par').length === 1));
    T('aucune erreur JavaScript', !errs.length, errs); await c.close();
  }
  await b.close(); srv.close(); console.log(ko ? 'ECHEC ' + ko + ' sur ' + (ok + ko) : ok + ' vérifications réussies'); if (ko) process.exitCode = 1;
})().catch(e => { console.error('ECHEC', e); process.exit(1); });
