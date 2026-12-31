'use strict';
/* Carte plus récente : liste des versions lue seulement si une carte NOROHE est installée, ligne dans « Mes cartes », repère sur les calques, mise à jour en un appui. */
const { start, ok, count, pause } = require('./_dh');
(async () => { const T = await start(), P = T.P; let lus = 0;
  await P.route('https://norohe.com/cartes-versions.json*', r => { lus++; r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"v":1,"zones":{"3-belgique-zelande":[5,"2027-01-12",112.1]}}' }); });
  await P.evaluate(() => { cfg.aisOn = false; go('set'); document.querySelector('#v-set details[data-g="map"]').open = true }); await pause(400);
  ok(lus === 0 && await P.evaluate(() => !document.documentElement.classList.contains('cartemaj')), 'sans carte NOROHE : rien n’est demandé');
  const poser = v => P.evaluate(v => { localStorage.removeItem('mbtVers'); localStorage.setItem('mbtiles', JSON.stringify([{ key: 'p1-0', src: 'p1', pack: 'p1', pname: '3-belgique-zelande_standard', id: 'x', kind: 'session', file: '3-belgique-zelande_standard.norohe.mbtiles', name: 'Belgique', size: 1, bounds: [2, 51, 4, 52], minz: 5, maxz: 14, version: v, vdate: '2026-12-29', visible: false }])) }, v);
  for (const [v, attendu] of [[4, true], [5, false]]) {
    await poser(v); await P.reload(); await pause(3500); await P.evaluate(() => { go('set'); document.querySelector('#v-set details[data-g="map"]').open = true }); await pause(500);
    const r = await P.evaluate(() => ({ t: (document.querySelector('.mbtMaj') || {}).innerText || '', c: document.documentElement.classList.contains('cartemaj') }));
    if (attendu) ok(/Version 5 disponible \(12\/01\/2027\) · 112 Mo/.test(r.t) && r.c, 'version 4 installée : « ' + r.t.replace(/\n/g, ' ') + ' » ' + JSON.stringify(r));
    else ok(!r.t && !r.c, 'version 5 installée : rien');
  }
  // appli de bureau simulée : « Mettre à jour » lance le téléchargement de la zone
  await poser(4); await P.addInitScript(() => { window.__l = []; window.carnetMac = { mbt: { download: n => { __l.push(n); return Promise.reject(new Error('annulé')) }, stop() {}, release: async () => {}, progress() {}, pick: async () => null, stat: async () => ({ size: 1 }), read: async () => new Uint8Array(0) } } });
  await P.reload(); await pause(3500); await P.evaluate(() => { go('set'); document.querySelector('#v-set details[data-g="map"]').open = true }); await pause(500);
  await P.click('.mbtMajGo'); await pause(400); ok(await P.evaluate(() => __l.join() === '3-belgique-zelande_standard.norohe.mbtiles'), 'un appui : la zone est téléchargée');
  await P.evaluate(() => document.querySelector('.mbtMaj').scrollIntoView({ block: 'center' })); await P.setViewportSize({ width: 390, height: 844 }); await pause(600); await P.evaluate(() => document.querySelector('.mbtMaj').scrollIntoView({ block: 'center' })); await P.screenshot({ path: '/tmp/maj.png' });
  await T.stop(); console.log(count() + ' vérifications réussies'); })().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
