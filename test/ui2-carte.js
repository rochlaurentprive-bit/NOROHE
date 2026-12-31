'use strict';
/* Nouvelle interface, carte au repos : boutons au pouce, volet unique, place laissée à la carte, clavier, retour à l'interface actuelle. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, ko = 0; const T = (n, c, d) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
const F = [['tel', 390, 844, .78], ['paysage', 844, 390, .75], ['tab', 800, 1280, .85], ['large', 1440, 900, .85]];
const libre = p => p.evaluate(() => { const c = document.getElementById('map'), r = c.getBoundingClientRect(); let n = 0, l = 0; for (let y = r.top + 5; y < r.bottom; y += 10) for (let x = r.left + 5; x < r.right; x += 10) { n++; if (document.elementFromPoint(x, y) === c) l++; } return l / n; });
/* deux éléments visibles ne doivent pas se recouvrir */
const recouvre = p => p.evaluate(() => {
  const S = ['#u2band', '#u2tools .u2-state', '#u2tools .u2-grp', '#u2tools .u2-mob', '#u2cmd .zoom', ...['mouillage', 'mesurer', 'route', 'calques', 'centrer'].map(k => '#u2cmd [data-c=' + k + ']'), '#mapAttr', '#u2dit.on', '#rpBar', '#ancScr', '.u2-sheet', '#u2nav', '#u2alert', ...['u2mode', 'mapName', 'fxMini', 'rpBan', 'rpOpen', 'ancStMap', 'phPill'].map(i => '#mapTL>#' + i), ...['mobBar', 'aisInfo', 'aisFavs', 'mapInfo'].map(i => '#mapOv>#' + i)];
  const l = S.map(s => [s, document.querySelector(s)]).filter(([, e]) => e && e.checkVisibility()).map(([s, e]) => [s, e.getBoundingClientRect()]).filter(([, r]) => r.width > 1 && r.height > 1), d = [];
  l.forEach(([a, r], i) => l.slice(i + 1).forEach(([b, q]) => { if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1 && !((a === '.u2-sheet' && b === '#u2nav'))) d.push(a + ' / ' + b); }));
  l.forEach(([a, r]) => { if (a === '.u2-sheet') return; /* un volet réduit dépasse exprès */ if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) d.push(a + ' hors écran'); }); return d; });
const etat = p => p.evaluate(() => ({ v: U2.sheetOpen && U2.sheetOpen.id, s: U2.sheetOpen && U2.sheetOpen.stop, n: document.querySelectorAll('.u2-sheet').length }));
/* la bulle d'objet marin ouverte par un toucher précédent (elle arrive quand ses données sont lues) est d'abord retirée */
const bateau = p => p.evaluate(() => { const bulle = document.getElementById('seaPop'); if (bulle) bulle.remove(); const c = document.getElementById('map'), r = c.getBoundingClientRect(), x = r.left + wx(D.lon, MV.z) - wx(MV.lon, MV.z) + c.clientWidth / 2, y = r.top + wy(D.lat, MV.z) - wy(MV.lat, MV.z) + c.clientHeight / 2; return { ok: document.elementFromPoint(x, y) === c, x: Math.round(x), y: Math.round(y) }; });
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/?ui=2';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [f, w, h, seuil] of F) {
    console.log(f + ' ' + w + '×' + h);
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: w < 1000 }), errs = [];
    await c.route(u => !/^127\./.test(u.hostname), r => r.abort());
    await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr', boat: 'Albatros', look: 'relief' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && /U2/.test(m.text())) errs.push(m.text()); });
    const touche = k => p.keyboard.press(k), tuile = async k => { if ((await etat(p)).v !== 'calques') await p.evaluate(() => U2CARTE.calques()); await pause(450); await p.evaluate(k => document.querySelector('.u2-tuile[data-t="' + k + '"]').click(), k); await pause(700); };
    await p.goto(U); await pause(2500); await p.evaluate(() => go('map')); await pause(1200);
    T('au repos : rien ne se recouvre', !(await recouvre(p)).length, await recouvre(p));
    await pause(6500); const L = await libre(p); T('carte libre ' + Math.round(L * 100) + ' % (au moins ' + seuil * 100 + ')', L >= seuil);
    const cmd = await p.evaluate(() => [...document.querySelectorAll('#u2cmd button')].filter(e => e.checkVisibility()).map(e => { const r = e.getBoundingClientRect(); return [e.dataset.c, Math.round(r.width), Math.round(r.height), !!e.getAttribute('aria-label')]; }));
    T('boutons : ' + cmd.map(x => x[0]), cmd.length === { tel: 4, paysage: 4, tab: 5, large: 8 }[f] && cmd.every(x => x[1] >= 48 && x[2] >= 48 && x[3]), cmd);
    const nb = await p.evaluate(() => document.querySelectorAll('#u2band .u2-bv').length); T('bande : ' + nb + ' valeurs', nb === { tel: 5, paysage: 5, tab: 6, large: 6 }[f]);
    T('bande : rien de coupé', await p.evaluate(() => [...document.querySelectorAll('#u2band .u2-bv')].every(e => { const r = e.getBoundingClientRect(); return [...e.querySelectorAll('.l,.v')].every(x => { const g = document.createRange(); g.selectNodeContents(x); return g.getBoundingClientRect().right <= r.right + 1; }); })));
    // centrer, appui long
    const cen = p.locator('#u2cmd .centre'); await p.evaluate(() => { MV.auto = false; MV.lat += .05; scheduleDraw(); }); await cen.click(); await pause(300);
    /* suivi du bateau : il est au milieu de la partie de la carte que rien ne couvre */
    let m = await p.evaluate(() => { const c = document.getElementById('map'), a = SUIVI.ancre(c.clientWidth, c.clientHeight), [x, y] = toXY(D); return [MV.auto, Math.hypot(x - a.x, y - a.y) < 4, document.getElementById('u2dit').classList.contains('on')]; }); T('centrer, et aide au premier usage', !m[0] && m[1] && m[2], m);
    T('aide au premier usage : rien ne se recouvre', !(await recouvre(p)).length, await recouvre(p));
    await cen.click({ delay: 750 }); await pause(300); m = await p.evaluate(() => MV.auto); T('appui long : tout le trajet', m === true);
    await cen.click(); await pause(200); await touche('Shift+C'); await pause(200); T('Maj + C : tout le trajet', await p.evaluate(() => MV.auto) === true);
    // volet
    await touche('l'); await pause(600); let e = await etat(p); T('L ouvre le volet', e.v === 'calques' && e.n === 1, e);
    if (f === 'tel') { const q = await libre(p); T('volet ouvert, carte libre ' + Math.round(q * 100) + ' %', q >= .5); }
    T('volet ouvert : rien ne se recouvre', !(await recouvre(p)).length, await recouvre(p)); let q = await bateau(p); T('volet ouvert : bateau visible', q.ok, q);
    const k = await p.evaluate(() => [...document.querySelectorAll('.u2-tuile')].map(x => x.dataset.t)); T('toutes les fonctions : ' + k.length, ['mesurer', 'route', 'aller', 'sansgps', 'cartes', 'trajets', 'ais', 'vent', 'maree', 'radar', '3d', 'parcours', 'fond', 'balises', 'profondeurs', 'isobathes', 'grille', 'relire', 'tout', 'plus', 'moins'].every(x => k.includes(x)), k);
    T('tuiles : aucun libellé coupé', await p.evaluate(() => [...document.querySelectorAll('.u2-tuile>b')].every(x => x.scrollWidth <= x.clientWidth + 1)));
    const a0 = await p.evaluate(() => document.getElementById('mAis').getAttribute('aria-pressed')); await tuile('ais'); const a1 = await p.evaluate(() => [document.getElementById('mAis').getAttribute('aria-pressed'), document.querySelector('.u2-tuile[data-t=ais]').getAttribute('aria-pressed')]); T('AIS bascule, état lu sur la tuile', a1[0] !== a0 && a1[1] === a1[0], [a0, a1]); await tuile('ais');
    await p.mouse.click(f === 'tel' ? 60 : 300, f === 'paysage' ? 180 : 300); await pause(500); e = await etat(p); T('toucher la carte réduit le volet', e.s === 'reduit', e); T('volet réduit : rien ne se recouvre', !(await recouvre(p)).length, await recouvre(p));
    await touche('l'); await pause(400); T('L le déplie', (await etat(p)).s === 'ouvert'); await touche('Escape'); await pause(500); T('Échap le ferme', (await etat(p)).v === null);
    // panneaux logés dans le volet
    await cen.click(); await pause(200);
    for (const [t, id, btn] of [['vent', 'fxCard', 'mWx'], ['cartes', 'offCard'], ['trajets', 'selCard'], ['maree', 'mptBar', 'mTide'], ['sansgps', 'ncPan', 'mDr'], ['route', 'wpPanel'], ['parcours', 'rwCard', 'mRw']]) {
      await tuile(t); const s = await p.evaluate(i => { const x = document.getElementById(i); return [U2.sheetOpen && U2.sheetOpen.id === i, !!x && x.checkVisibility(), !!x && !!x.closest('.u2-sheet'), document.querySelectorAll('.u2-sheet').length]; }, id);
      q = await bateau(p); const r = await recouvre(p); T(t + ' : dans le volet, bateau visible, rien de recouvert', s[0] && s[1] && s[2] && s[3] === 1 && q.ok && !r.length, [s, q, r]);
      await p.click('.u2-sh-x'); await pause(450); const z = await p.evaluate(([i, b]) => { const x = document.getElementById(i); return [U2.sheetOpen, !!x && !x.classList.contains('hide'), b ? document.getElementById(b).getAttribute('aria-pressed') : 'false', !!x && x.closest('.u2-sheet') !== null]; }, [id, btn]); T(t + ' : fermé partout', !z[0] && !z[1] && z[2] !== 'true' && !z[3], z);
    }
    await touche('a'); await pause(600); T('A ouvre le mouillage dans le volet', (await etat(p)).v === 'ancCard'); await touche('a'); await pause(500); T('A le referme', (await etat(p)).v === null);
    await touche('r'); await pause(600); T('R ouvre la route', (await etat(p)).v === 'wpPanel');
    await p.mouse.click(f === 'tel' ? 150 : 330, f === 'paysage' ? 160 : 260); await pause(700); T('un point de route se pose, volet ouvert', await p.evaluate(() => WP.length === 1 && WPE.on), await p.evaluate(() => [WP.length, WPE.on]));
    await p.evaluate(() => { wpSheet(''); document.getElementById('wpClear').click(); go('live'); }); await pause(500); T('quitter la carte garde la route en cours', await p.evaluate(() => WPE.on && !U2.sheetOpen)); await p.evaluate(() => go('map')); await pause(700); T('au retour, elle est là', (await etat(p)).v === 'wpPanel'); await touche('r'); await pause(500); T('R la referme', (await etat(p)).v === null);
    // saisie, mesure
    await touche('m'); await pause(300); const me = await p.evaluate(() => [MES.on, document.getElementById('u2mode').checkVisibility()]); T('M mesure, l’outil en cours est visible', me[0] && (f === 'large' || me[1]), me); T('mesure : rien ne se recouvre', !(await recouvre(p)).length, await recouvre(p)); await touche('Escape'); await pause(200); T('Échap arrête la mesure', !(await p.evaluate(() => MES.on)));
    await tuile('aller'); await p.evaluate(() => { const i = document.querySelector('#plcDlg input'); i.focus(); }); await p.keyboard.type('marcl'); await pause(300); T('aucun raccourci pendant une saisie', await p.evaluate(() => !MES.on && !WPE.on && !U2.sheetOpen)); await touche('Escape'); await pause(400); await p.evaluate(() => { const d = document.getElementById('plcDlg'); if (d) d.remove(); });
    // relecture
    await p.evaluate(async () => { const t0 = Date.now() - 7200000, pts = []; for (let i = 0; i <= 60; i++) pts.push({ t: t0 + i * 60000, lat: 47.45 + i * .0015, lon: -3 + i * .0022, sog: 5, stw: 4, cog: 55, tws: 14, twa: 60, depth: 12, soc: 90, bi: -5 }); await db.put('trips', { id: 'synth1', name: 'Trajet synthétique', auto: false, open: false, start: t0, end: t0 + 3600000, crew: '', points: pts, log: [], demo: true }); go('trips'); });
    await pause(400); await p.evaluate(() => showTrip('synth1')); await pause(400); await p.evaluate(() => { go('map'); return fillMapSel().then(() => { document.getElementById('mapSel').value = 'synth1'; return drawMapSel(true); }); }); await pause(900); T('trajet passé : rien ne se recouvre', !(await recouvre(p)).length, await recouvre(p));
    await tuile('relire'); await pause(900); const rp = await p.evaluate(() => [document.body.classList.contains('rpOn'), document.getElementById('rpBar').checkVisibility()]); T('relecture ouverte', rp[0] && rp[1], rp); T('« pas la position actuelle » entier', await p.evaluate(() => { const r = document.getElementById('rpBan').getBoundingClientRect(), o = document.getElementById('mapOv').getBoundingClientRect(); return r.height > 10 && r.bottom <= o.bottom + 1; })); T('relecture : rien ne se recouvre', !(await recouvre(p)).length, await recouvre(p)); await p.screenshot({ path: '/tmp/ui2-carte-rp-' + f + '.png' });
    await p.evaluate(() => { const x = document.getElementById('rpX') || document.querySelector('#rpBar [data-rp=x]'); if (x) x.click(); }); await pause(500);
    // retour à l'interface actuelle, puis de nouveau la nouvelle
    await p.evaluate(() => U2CARTE.calques()); await pause(300); await p.evaluate(() => { document.getElementById('u2Sw').checked = false; document.getElementById('u2Sw').onchange(); }); await pause(700);
    const an = await p.evaluate(() => [document.documentElement.classList.contains('u2'), !!document.querySelector('#u2cmd,#u2dit,#u2mode,.u2-sheet'), document.getElementById('fxCard').parentNode.id, document.getElementById('wpPanel').parentNode.id, U2CARTE.bas, document.getElementById('mapBtns').checkVisibility()]); T('interface actuelle rendue telle quelle', !an[0] && !an[1] && an[2] === 'mapOv' && an[3] === 'mapSide' && an[4] === 0, an);
    await p.evaluate(() => { document.getElementById('u2Sw').checked = true; document.getElementById('u2Sw').onchange(); go('map'); }); await pause(900); T('et retour à la nouvelle', await p.evaluate(() => document.querySelectorAll('#u2cmd').length === 1 && document.querySelector('#u2cmd').checkVisibility()));
    T('aucune erreur JavaScript', !errs.length, errs); await c.close();
  }
  await b.close(); srv.close(); console.log(ko ? 'ECHEC ' + ko + ' sur ' + (ok + ko) : ok + ' vérifications réussies'); if (ko) process.exitCode = 1;
})().catch(e => { console.error('ECHEC', e); process.exit(1); });
