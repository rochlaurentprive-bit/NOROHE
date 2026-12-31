'use strict';
/* Carte : suivi du bateau (orientation nord / sens de la marche, place du bateau, retour automatique) et carte tournée juste (toucher, mesure, waypoint, AIS, zoom, coins). */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, ko = 0; const T = (n, c, d) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
/* tuile unie (magenta) servie à la place du réseau : un coin de carte resté vide se voit */
const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (0xEDB88320 & -(c & 1)); } return (~c) >>> 0; };
const bloc = (t, d) => { const l = Buffer.alloc(4), c = Buffer.alloc(4), x = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(x)); return Buffer.concat([l, x, c]); };
const PNG = (() => { const h = Buffer.alloc(13); h.writeUInt32BE(256, 0); h.writeUInt32BE(256, 4); h[8] = 8; h[9] = 2; const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array(256).fill([255, 0, 255]).flat())]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc('IHDR', h), bloc('IDAT', zlib.deflateSync(Buffer.concat(Array(256).fill(row)))), bloc('IEND', Buffer.alloc(0))]); })();
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/?ui=2';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ouvrir = async (w, h, cfg, url = U) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: w < 1000 }), errs = [];
    await c.route(u => !/^127\./.test(u.hostname), r => /openstreetmap\.org\/\d/.test(r.request().url()) ? r.fulfill({ body: PNG, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }) : r.abort());
    await c.addInitScript(cfg => { if (!sessionStorage.getItem('init')) { sessionStorage.setItem('init', '1'); localStorage.setItem('cfg', JSON.stringify(Object.assign({ src: 'demo', demoSpeed: 1, lang: 'fr', look: 'relief' }, cfg))); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('mapSea', '0'); } }, cfg || {});
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 }); await pause(3500); await p.evaluate(() => go('map')); await pause(2000); return { c, p, errs };
  };
  for (const [f, w, h] of [['tel', 390, 844], ['large', 1440, 900]]) {
    console.log(f + ' ' + w + '×' + h);
    const { c, p, errs } = await ouvrir(w, h);
    const et = () => p.evaluate(() => SUIVI.etat());
    /* écart (px) entre le bateau et sa place voulue */
    const ecart = () => p.evaluate(() => { const cv = document.getElementById('map'), a = SUIVI.ancre(cv.clientWidth, cv.clientHeight), [x, y] = toXY(D); return Math.round(Math.hypot(x - a.x, y - a.y)); });
    const boite = await p.evaluate(() => { const r = document.getElementById('map').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
    const clic = async (x, y) => { await p.mouse.click(boite[0] + x, boite[1] + y); await pause(400); };
    const glisser = async () => { const x = boite[0] + boite[2] * .4, y = boite[1] + boite[3] * .45; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 90, y + 70, { steps: 8 }); await pause(150); await p.mouse.up(); await pause(900); };
    const reg = (k, v) => p.evaluate(([k, v]) => { const e = document.getElementById(k); e.value = v; e.onchange(); }, [k, v]);
    let e = await et(); T('par défaut : pas de suivi, nord en haut, tout le trajet comme avant', !e.on && e.r === 0 && e.orient === 'nord' && e.place === 'centre' && e.delai === 30 && await p.evaluate(() => MV.auto === true), e);
    await p.click('#u2cmd [data-c=centrer]'); await pause(800); T('centrer : suivi, bateau au milieu de la carte visible', (await et()).on && await ecart() <= 3, await ecart());
    await p.click('#u2cmd [data-c=orient]'); await pause(1500); e = await et();
    T('boussole : sens de la marche, réglage identique', e.orient === 'route' && Math.abs(e.r) > .05 && await p.evaluate(() => document.getElementById('mapOrient').value === 'route' && JSON.parse(localStorage.getItem('cfg')).mapOrient === 'route'), e);
    T('flèche nord tournée comme la carte', await p.evaluate(() => { const m = /rotate\((-?[\d.]+)deg/.exec(document.querySelector('#u2cmd .nord').style.transform); return !!m && Math.abs(+m[1] - SUIVI.r / D2R) < 1; }));
    T('la marche est vers le haut', await p.evaluate(() => { const [x, y] = toXY(D), d = .01, [a, q] = toXY({ lat: D.lat + d * Math.cos(SUIVI.etat().cap * D2R), lon: D.lon + d * Math.sin(SUIVI.etat().cap * D2R) / Math.cos(D.lat * D2R) }); return q < y - 20 && Math.abs(a - x) < 3; }));
    await reg('mapPos', 'bas'); await pause(800);
    const pos = await p.evaluate(() => { const cv = document.getElementById('map'), W = cv.clientWidth, H = cv.clientHeight, [x, y] = toXY(D); return { x, y, W, haut: U2CARTE.haut, bas: H - Math.max(0, U2CARTE.bas - 6), droite: U2CARTE.droite }; });
    T('2/3 vers le bas, centré en largeur', Math.abs(pos.y - (pos.haut + (pos.bas - pos.haut) * 2 / 3)) <= 4 && Math.abs(pos.x - (pos.W - pos.droite) / 2) <= 4, pos);
    T('carte tournée : aller-retour écran / position juste', await p.evaluate(() => [[5, 5], [300, 100], [40, 600]].every(([x, y]) => { const [a, b] = toXY(toGeo(x, y)); return Math.hypot(a - x, b - y) < .01; })));
    await p.evaluate(() => scheduleDraw()); await pause(1500);
    /* la toile seule, sans rien par-dessus, puis ses quatre coins */
    const st = await p.addStyleTag({ content: 'body *{visibility:hidden!important}#map{visibility:visible!important}#mapStage{border-radius:0!important}#map{border-radius:0!important}' }); await pause(300);
    const img = (await p.screenshot()).toString('base64'); await st.evaluate(x => x.remove());
    const coins = await p.evaluate(async ([img, r]) => { const i = new Image(); i.src = 'data:image/png;base64,' + img; await i.decode(); const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const g = k.getContext('2d'); g.drawImage(i, 0, 0);
      return [[22, 6], [r[2] - 8, 6], [r[2] - 8, r[3] - 40], [22, r[3] - 220]].map(([x, y]) => [...g.getImageData(r[0] + x, r[1] + y, 1, 1).data].slice(0, 3)); }, [img, boite]);
    T('aucun coin vide', coins.every(q => q[0] > 180 && q[2] > 180 && q[1] < 90), coins);
    await p.screenshot({ path: '/tmp/suivi-' + f + '.png' });
    /* zoom : le bateau reste à sa place */
    const z0 = await p.evaluate(() => MV.z); await p.mouse.move(boite[0] + 80, boite[1] + 250); await p.mouse.wheel(0, -120); await pause(900);
    T('molette : zoom, le bateau ne bouge pas', await p.evaluate(() => MV.z) === z0 + 1 && await ecart() <= 3 && !(await et()).perdu, [z0, await ecart(), await et()]);
    if (f === 'tel') {
      const cdp = await c.newCDPSession(p), t = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 190 - d, y: 400, id: 1 }, { x: 190 + d, y: 400, id: 2 }] });
      const z1 = await p.evaluate(() => MV.z); await t('touchStart', 40); for (let d = 45; d <= 100; d += 5) { await t('touchMove', d); await pause(20); } await t('touchEnd', 0); await pause(900);
      T('pincement : zoom, le bateau ne bouge pas', await p.evaluate(() => MV.z) > z1 && await ecart() <= 3 && !(await et()).perdu, [z1, await p.evaluate(() => MV.z), await ecart(), await et()]);
    }
    /* déplacement puis retour */
    await reg('mapRetour', '5'); await glisser(); e = await et(); T('déplacer la carte : le suivi attend', e.perdu && await ecart() > 60, e);
    T('avertissement avec décompte et deux boutons', await p.evaluate(() => { const x = document.getElementById('u2suivi'); return !!x && x.checkVisibility() && /dans \d s/.test(x.textContent) && x.querySelectorAll('button').length === 2 && [...x.querySelectorAll('button')].every(q => q.getBoundingClientRect().height >= 44); }));
    await p.screenshot({ path: '/tmp/suivi-' + f + '-retour.png' });
    await pause(5200); e = await et(); T('après le délai : retour au bateau', !e.perdu && await ecart() <= 3 && await p.evaluate(() => !document.getElementById('u2suivi').checkVisibility()), e);
    await glisser(); await p.click('#u2suivi [data-s=rester]'); await pause(6000); e = await et(); T('« Rester ici » : pas de retour', e.perdu && e.rester && await ecart() > 60, e);
    await p.click('#u2cmd [data-c=centrer]'); await pause(600); T('centrer reprend le suivi', !(await et()).perdu && await ecart() <= 3);
    await glisser(); await p.click('#u2suivi [data-s=centrer]'); await pause(600); T('« Recentrer » : tout de suite', !(await et()).perdu && await ecart() <= 3);
    await reg('mapRetour', '0'); await glisser(); await pause(6000); e = await et(); T('« ne pas revenir » : ni décompte ni retour', e.perdu && e.reste === null && await ecart() > 60, e);
    await reg('mapRetour', '5'); await p.click('#u2cmd [data-c=centrer]'); await pause(600);
    /* mesure et route : le toucher tombe juste, rien ne bouge tout seul */
    await p.keyboard.press('m'); await pause(400); await clic(120, 300); await clic(260, 420);
    let m = await p.evaluate(() => MES.pts.map(q => toXY(q).map(Math.round))); T('mesure sur carte tournée : points sous le doigt', m.length === 2 && Math.hypot(m[0][0] - 120, m[0][1] - 300) < 3 && Math.hypot(m[1][0] - 260, m[1][1] - 420) < 3, m);
    await glisser(); await pause(5500); e = await et(); T('mesure en cours : pas de retour automatique', e.perdu && e.reste === null, e);
    await p.keyboard.press('Escape'); await pause(6000); T('mesure finie : retour', !(await et()).perdu, await et());
    await p.keyboard.press('r'); await pause(900); await p.evaluate(() => { WP.length = 0; }); await clic(150, 280);
    m = await p.evaluate(() => WP.map(q => toXY(q).map(Math.round))); T('waypoint posé sous le doigt', m.length === 1 && Math.hypot(m[0][0] - 150, m[0][1] - 280) < 3, m);
    await glisser(); await pause(5500); e = await et(); T('route en cours d’édition : pas de retour automatique', e.perdu && e.reste === null, e);
    await p.evaluate(() => { wpSheet(''); document.getElementById('wpClear').click(); }); await p.keyboard.press('r'); await pause(600); await p.click('#u2cmd [data-c=centrer]'); await pause(600);
    /* AIS : la cible dessinée se touche là où elle est */
    const cible = await p.evaluate(() => { const cv = document.getElementById('map'); if (!aisOn()) document.getElementById('mAis').click(); const a = aisList().map(q => [q.mmsi, ...toXY(q)]).find(q => q[1] > 30 && q[2] > 140 && q[1] < cv.clientWidth - 80 && q[2] < cv.clientHeight - 120); if (a) return a; const t = aisList()[0]; if (!t) return null; const g = toGeo(120, 260); t.lat = g.lat; t.lon = g.lon; return [t.mmsi, 120, 260]; });
    if (cible) { const sel = await p.evaluate(([m, x, y]) => { AIS.sel = null; aisTap(x, y); return AIS.sel === m; }, cible); T('AIS : toucher la cible la sélectionne', sel, cible); } else T('AIS : cible de démonstration présente', false);
    await p.click('#u2cmd [data-c=orient]'); await pause(800); e = await et(); T('retour au nord en haut', e.r === 0 && e.orient === 'nord' && await ecart() <= 3, e);
    await p.click('#u2cmd [data-c=orient]'); await pause(800);
    await p.evaluate(() => { U2CARTE.calques(); }); await pause(900); T('volet ouvert : bateau dans la partie visible', await ecart() <= 4, await ecart()); await p.keyboard.press('Escape'); await pause(500);
    await p.evaluate(() => drawMapSel(true)); await pause(800); e = await et(); T('« tout le trajet » : suivi arrêté, nord en haut', !e.on && e.r === 0, e);
    await p.evaluate(() => go('set')); await pause(800); await p.evaluate(() => { const d = document.querySelector('details[data-g="map"]'); d.open = true; document.getElementById('suiviBox').scrollIntoView({ block: 'center' }); }); await pause(600);
    T('Réglages > Carte : trois réglages visibles', await p.evaluate(() => ['mapOrient', 'mapPos', 'mapRetour'].every(i => document.getElementById(i).checkVisibility())));
    await p.screenshot({ path: '/tmp/suivi-' + f + '-reglages.png' });
    T('aucune erreur', !errs.length, errs); await c.close();
  }
  console.log('sens de la marche : route fond, cap à l’arrêt, sans tremblement');
  {
    const { c, p, errs } = await ouvrir(390, 844, { src: 'none', mapOrient: 'route' });
    await p.evaluate(() => { window.__v = { sog: 5, cog: 90, hdg: 40, j: 0 }; const put = () => { const v = window.__v, n = NOW(), j = (Math.random() - .5) * v.j; for (const [k, x] of Object.entries({ lat: 47.45, lon: -3, sog: v.sog, cog: (v.cog + j + 360) % 360, hdg: v.hdg })) { D[k] = x; T[k] = n; } }; put(); setInterval(put, 100); });
    await pause(9000); let e = await p.evaluate(() => SUIVI.etat()); T('au démarrage, suivi actif ; en route : route fond', e.on && Math.abs(e.cap - 90) < 4, e);
    await p.evaluate(() => { window.__v.j = 5; }); await pause(1000); const l = []; for (let i = 0; i < 12; i++) { l.push(await p.evaluate(() => SUIVI.r / D2R)); await pause(300); }
    T('bruit de ± 2,5° : la carte ne tremble pas', Math.max(...l) - Math.min(...l) < 1, [Math.min(...l), Math.max(...l)]);
    await p.evaluate(() => Object.assign(window.__v, { sog: .2, j: 300 })); await pause(9000); e = await p.evaluate(() => SUIVI.etat()); T('à l’arrêt : le cap', Math.abs(e.cap - 40) < 4, e);
    T('aucune erreur', !errs.length, errs); await c.close();
  }
  console.log('ancienne interface');
  {
    const { c, p, errs } = await ouvrir(390, 844, { mapOrient: 'route', mapPos: 'bas', ui: '1' }, U.replace('ui=2', 'ui=1'));
    T('sans u2 : ni rotation, ni suivi, ni réglage affiché', await p.evaluate(() => SUIVI.r === 0 && !document.getElementById('suiviBox').checkVisibility() && !document.querySelector('#u2cmd')));
    T('aucune erreur', !errs.length, errs); await c.close();
  }
  await b.close(); srv.close(); console.log(ok + ' réussis, ' + ko + ' échecs'); process.exit(ko ? 1 : 0);
})();
