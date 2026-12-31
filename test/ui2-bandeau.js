'use strict';
/* bandeau de la carte réglable. Appui long, ajout, remplacement, retrait, glisser, modèles, annuler, place, enregistrement par appareil, clavier, thèmes, douze langues. IMG=/tmp/prefixe : captures. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms)), IMG = process.env.IMG;
let ok = 0, ko = 0; const T = (n, c, d) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
const F = [['petit', 360, 740], ['tel', 390, 844], ['paysage', 844, 390], ['tab', 800, 1280], ['large', 1440, 900]];
const L = p => p.evaluate(() => [...document.querySelectorAll('#u2band .u2-bv')].map(e => e.dataset.k));
/* textes coupés ou débordant de leur case, dessins sortant du bandeau */
const coupe = p => p.evaluate(() => { const B = document.getElementById('u2band').getBoundingClientRect(), o = []; document.querySelectorAll('#u2band .u2-bv').forEach(e => { const r = e.getBoundingClientRect(); if (r.right > B.right + 1) o.push(e.dataset.k + ' hors bandeau'); e.querySelectorAll('.l,.v,svg').forEach(x => { let q; if (x.tagName === 'svg') q = x.getBoundingClientRect(); else { const g = document.createRange(); g.selectNodeContents(x); q = g.getBoundingClientRect(); } if (!q.width) return; if (q.left < r.left - 1 || q.right > r.right + 1 || q.top < B.top - .5 || q.bottom > B.bottom + .5) o.push(e.dataset.k + ' ' + (x.tagName === 'svg' ? 'dessin' : x.textContent) + ' ' + [q.left - r.left, r.right - q.right, q.top - B.top, B.bottom - q.bottom].map(v => v.toFixed(0))); }); }); return o; });
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/?ui=2';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [f, w, h] of F) {
    console.log(f + ' ' + w + '×' + h); const errs = [], c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: w < 1000, deviceScaleFactor: IMG ? 2 : 1 });
    await c.route(u => !/^127\./.test(u.hostname), r => r.abort());
    await c.addInitScript(() => { if (!localStorage.getItem('cfg')) localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr', boat: 'Albatros', look: 'relief' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && /U2/.test(m.text())) errs.push(m.text()); });
    const vue = async n => { if (IMG) await p.screenshot({ path: IMG + '-' + f + '-' + n + '.png' }); };
    await p.goto(U); await pause(2500); await p.evaluate(() => go('map')); await pause(2500);
    const l0 = await L(p); T('bandeau d’origine : ' + l0, l0.includes('cad') && l0.length >= (f === 'petit' ? 4 : 5), l0); T('rien de coupé', !(await coupe(p)).length, await coupe(p)); await vue('repos');
    // appui long
    const bb = await p.locator('#u2band .u2-bv').nth(1).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + 25); await p.mouse.down(); await pause(650); await p.mouse.up(); await pause(700);
    T('appui long : réglage ouvert', await p.evaluate(() => BANDEAU.regle && U2.sheetOpen && U2.sheetOpen.id === 'bandeau')); T('bandeau visible pendant le réglage', await p.evaluate(() => { const r = document.querySelector('#u2band .u2-bv').getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + 20); return !!e && !!e.closest('#u2band'); }));
    if (await p.evaluate(() => U2.sheetOpen.stop) !== 'plein') await vue('reglage');
    const tu = k => p.evaluate(k => document.querySelector('.u2bdt[data-t="' + k + '"]').click(), k), bt = k => p.evaluate(k => document.querySelector('#u2bdE [data-f="' + k + '"]').click(), k);
    // retirer, ajouter, plus de place, remplacer, annuler
    await tu('sog'); await pause(80); T('toucher une information du bandeau l’enlève', !(await L(p)).includes('sog') && (await L(p)).length === l0.length - 1);
    await tu('stw'); await pause(80); T('toucher une autre l’ajoute', (await L(p)).includes('stw'));
    for (const k of ['hdg', 'twd', 'heel', 'vmg', 'gust', 'dtw', 'clock', 'eau']) await tu(k); await pause(80); const plein = await L(p), dit = await p.evaluate(() => document.querySelector('#u2bdE p').className); T('bandeau plein : dit, et rien ne déborde', dit === 'al' && !(await coupe(p)).length, [plein, dit, await coupe(p)]); await vue('plein');
    const c0 = p.locator('#u2band .u2-bv').first(), k0 = (await L(p))[0]; await c0.click(); await pause(100); T('toucher une case la choisit', await p.evaluate(() => !!document.querySelector('#u2band .u2-bv.s')));
    await tu('clock'); await pause(80); const r1 = await L(p); T('puis une information la remplace, à la même place', r1[0] === 'clock' && !r1.includes(k0), r1); await bt('an'); await pause(80); T('annuler', (await L(p))[0] === k0);
    // glisser
    const av = await L(p), g = await p.locator('#u2band .u2-bv').first().boundingBox(), z = await p.locator('#u2band .u2-bv').nth(2).boundingBox(); await p.mouse.move(g.x + 12, g.y + 25); await p.mouse.down(); await p.mouse.move(g.x + 12 + (z.x + z.width / 2) - (g.x + g.width / 2) + 5, g.y + 25, { steps: 12 }); await p.mouse.up(); await pause(150); const ap = await L(p); T('glisser déplace la case', ap[2] === av[0] && ap[0] === av[1] && ap[1] === av[2] && ap.slice().sort().join() === av.slice().sort().join(), [av, ap]);
    await bt('an'); await pause(60); T('annuler le déplacement', (await L(p)).join() === av.join(), await L(p));
    await p.locator('#u2band .u2-bv').first().focus(); await p.keyboard.press('ArrowRight'); await pause(80); T('flèche : déplace au clavier', (await L(p))[1] === av[0], await L(p));
    // modèles
    for (const m of ['Régate', 'Au moteur', 'Mouillage', 'Navigation']) { await p.evaluate(m => document.querySelector('#u2bdE [data-m="' + m + '"]').click(), m); await pause(100); T('modèle ' + m + ' : tient, rien de coupé', (await L(p)).length >= 4 && !(await coupe(p)).length, [await L(p), await coupe(p)]); if (m !== 'Navigation') await vue(m.replace(/\W/g, '')); }
    const petits = await p.evaluate(() => [...document.querySelectorAll('#u2bdE button')].filter(e => e.checkVisibility()).map(e => [e.dataset.t || e.dataset.f || e.dataset.m, e.offsetWidth, e.offsetHeight]).filter(x => x[1] < 44 || x[2] < 44)); T('commandes de 44 px', !petits.length, petits);
    // enregistrement
    await tu('sog'); await tu('hdg'); await pause(80); const der = await L(p); await p.evaluate(() => U2.sheetOpen.close()); await pause(400); T('fermé : réglage terminé', await p.evaluate(() => !BANDEAU.regle && !document.querySelector('#u2band.ed')));
    await p.reload(); await pause(2500); await p.evaluate(() => go('map')); await pause(1200); T('gardé après redémarrage', (await L(p)).join() === der.join(), [der, await L(p)]);
    // langues, thèmes
    if (f !== 'petit') for (const l of ['nl', 'en', 'de', 'es', 'da', 'sv', 'nb', 'fi', 'it', 'el', 'pt', 'fr']) { await p.evaluate(l => { delete cfg.bande; I18N.setLang(l); BANDEAU.bati(); }, l); await pause(350); const x = await coupe(p); T('langue ' + l + ' : rien de coupé', !x.length && await p.evaluate(() => I18N.lang) === l, x); }
    for (const t of ['night', 'red', 'day']) { await p.evaluate(t => { document.documentElement.dataset.theme = t; }, t); await pause(300); await vue(t); }
    T('aucune erreur', !errs.length, errs); await c.close();
  }
  await b.close(); srv.close(); console.log(ok + ' OK, ' + ko + ' échecs'); process.exit(ko ? 1 : 0);
})().catch(e => { console.log(e.stack); process.exit(1); });
