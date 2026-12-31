'use strict';
/* Énergie, onglets Analyse, Passage et Carburant. Chaque commande visible est réellement déclenchée, aux quatre formats. */
const { start, ok, pause, count } = require('./_dh'), fs = require('fs');
const FORMATS = [[390, 844], [844, 390], [800, 1280], [1440, 900]];
(async () => {
  for (const [w, h] of FORMATS) {
    console.log('\n--- ' + w + '×' + h);
    const T = await start({ vp: { width: w, height: h } }), P = T.P; let oui = true; P.on('dialog', d => oui ? d.accept() : d.dismiss());
    await P.goto(T.U + 'index.html?ui=2'); await pause(2500);
    const E = (f, a) => P.evaluate(f, a), sub = async s => { await E(s => { EN.sub = s; U2.go('energy') }, s); await pause(900) };
    const titre = () => E(() => document.querySelector('#v-energy .l5-per .ti b').textContent);
    const appui = async s => { await P.locator(s).first().click(); await pause(700) };
    const menu = async t => { await appui('#v-energy .l5-plus'); await P.locator('.l5-mn button', { hasText: t }).first().click(); await pause(900) };
    const fichier = async t => { const [d] = await Promise.all([P.waitForEvent('download', { timeout: 9000 }), menu(t)]); return { nom: d.suggestedFilename(), octets: fs.readFileSync(await d.path()) } };
    /* ---- Analyse ---- */
    await sub('ana');
    ok(await E(() => document.querySelectorAll('#v-energy .l5-top .u2-seg button').length) === 6, 'Analyse : six périodes');
    ok(await E(() => { const r = [...document.querySelectorAll('#v-energy .l5-top .u2-seg button')].map(b => Math.round(b.getBoundingClientRect().top)); return new Set(r).size }) === 1, 'sur une seule rangée');
    for (const [v, m] of [['day', 'Jour'], ['month', 'Mois'], ['quarter', 'Trimestre'], ['year', 'Année'], ['season', 'Saison'], ['week', 'Semaine']]) { await appui(`#v-energy .l5-top [data-v=${v}]`); ok(await E(v => EN.mode === v && document.querySelector(`#v-energy .l5-top [data-v=${v}]`).getAttribute('aria-selected') === 'true', v), 'période ' + m) }
    const t0 = await titre();
    await appui('#v-energy .l5-per .l5-ib'); const t1 = await titre(); ok(t1 !== t0, 'période précédente : ' + t1);
    await appui('#v-energy .l5-per .ti'); ok(await titre() === t0, 'toucher le titre : retour à la période en cours');
    await appui('#v-energy .l5-per .l5-ib:not(:first-child)'); ok(await titre() !== t0, 'période suivante'); await menu('Revenir à la période en cours'); ok(await titre() === t0, 'retour aussi par le menu');
    for (const [t, k] of [['À la période précédente', 'prev'], ['À la même période, un an avant', 'year']]) { await menu(t); ok(await E(k => EN.cmp === k && !!document.querySelector('.l5-x'), k), 'comparer : ' + t.toLowerCase()) }
    await appui('.l5-x'); ok(await E(() => EN.cmp === 'off' && !document.querySelector('.l5-x')), 'la croix retire la comparaison');
    let f = await fichier('Tableau (CSV)'); ok(/\.csv$/.test(f.nom) && /^.?periode;production_wh/.test(f.octets.toString()) && f.octets.toString().split('\n').length === 8, 'CSV : en-tête et sept jours');
    f = await fichier('Document (PDF)'); ok(/\.pdf$/.test(f.nom) && f.octets.slice(0, 5).toString() === '%PDF-' && f.octets.length > 1500, 'PDF : ' + f.octets.length + ' octets');
    const y = await E(() => { const k = document.querySelector('.enc-kpi').getBoundingClientRect(); return (k.top - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u2-al')) || 0)) / innerHeight });   /* hors alerte de sécurité, qui passe toujours devant */
    ok(h < 500 || y < .36, 'première donnée dans le tiers haut (' + Math.round(y * 100) + ' %)');
    ok(!/\d\.\d/.test(await E(() => document.querySelector('.enc-kpi').innerText)), 'virgule décimale');
    /* ---- Passage ---- */
    await sub('pas'); await E(() => { const b = document.querySelector('[data-mou-mode=trav]'); b && b.click() }); await pause(700);
    const lire = () => E(() => document.querySelector('.enp-out').innerText), r0 = await lire();
    for (const [id, v] of [['h', 40], ['start', 6], ['soc', 60], ['cons', 150], ['cl', 90], ['mot', 2]]) { await P.fill('#pa_' + id, String(v)); await P.locator('#pa_' + id).press('Tab'); await pause(500); ok(await E(([id, v]) => cfg.enP[id] === v && +document.querySelector('#pa_' + id).value === v, [id, v]), 'champ ' + id + ' enregistré') }
    ok(await lire() !== r0, 'le résultat suit les champs');
    if (h > 500) ok(await E(() => { const a = document.querySelector('.enp-in').getBoundingClientRect(), b = document.querySelector('.enp-out b').getBoundingClientRect(); return a.top >= 0 && b.bottom < innerHeight - 64 }), 'champs et verdict visibles ensemble');
    await appui('.enp-in .l5-ib'); ok(await E(() => document.querySelector('.enp-in .l5-aide').getClientRects().length > 0), 'l’explication s’ouvre au toucher');
    if (await E(() => !!document.querySelector('#pa_watch'))) { await appui('#pa_watch'); ok(await E(() => !!cfg.enWatch && !!document.querySelector('#pa_unw')), 'surveiller ce passage'); await appui('#pa_unw'); ok(await E(() => !cfg.enWatch), 'arrêter la surveillance') }
    await appui('[data-mou-mode=mou]'); await P.fill('#enBox [data-mou=cons]', '77'); await P.locator('#enBox [data-mou=cons]').press('Tab'); await pause(700); ok(await E(() => cfg.mou.cons === 77), 'mouillage : consommation saisie');
    await appui('[data-mou-reset]'); ok(await E(() => cfg.mou.cons == null), 'revenir aux valeurs de l’appli'); await appui('[data-mou-mode=trav]');
    /* ---- Carburant ---- */
    await sub('fuel'); const an = await titre();
    await appui('#v-energy .l5-per .l5-ib'); ok(await E(() => FUS.y) === new Date().getFullYear() - 1 || await titre() === an, 'année précédente');
    await appui('#v-energy .l5-per .ti'); ok(await titre() === an, 'toucher le titre : année en cours');
    await menu('Voir toutes les saisons'); ok(await E(() => FUS.y === 'all'), 'toutes les saisons'); await menu('Voir l’année en cours seulement'); ok(await titre() === an, 'retour à l’année');
    f = await fichier('Exporter un tableau (CSV)'); ok(/\.csv$/.test(f.nom) && /^.?date;trajet;heures_moteur/.test(f.octets.toString()), 'CSV du carburant');
    const n = await E(() => FILLS.length); await appui(w < 700 ? '#l5Plein' : '#v-energy .l5-main'); ok(await P.locator('#fiL').isVisible(), '« Noter un plein » ouvre la saisie');
    await P.fill('#fiL', '40'); await P.click('#fiX'); await pause(500); ok(await E(() => FILLS.length) === n, 'fermer n’enregistre rien');
    const av = await E(() => FILLS.map(f => f.id));
    await appui(w < 700 ? '#l5Plein' : '#v-energy .l5-main'); await P.fill('#fiL', '41.5'); await P.click('#fiS'); await pause(900);
    const id = await E(av => (FILLS.find(f => !av.includes(f.id)) || {}).id, av); ok(!!id && await E(id => FILLS.find(f => f.id === id).L, id) === 41.5, 'plein enregistré');
    oui = false; await P.locator(`#enBox [data-fied="${id}"]`).click(); await P.click('#fiD'); await pause(500); ok(await E(() => FILLS.length) === n + 1, 'refuser la suppression ne supprime rien');
    oui = true; await P.click('#fiD'); await pause(900); ok(JSON.stringify(await E(() => FILLS.map(f => f.id))) === JSON.stringify(av), 'confirmer ne supprime que ce plein');
    ok(await E(() => [...document.querySelectorAll('#u2act .u2-main,#v-energy .l5-main,#enBox .b:not(.sec):not(.red)')].filter(b => b.getClientRects().length).length) === 1, 'une seule action orange');
    await menu('Réglages carburant'); ok(await E(() => U2.view === 'set'), 'réglages du carburant');
    await sub('ana'); ok(await E(() => !document.querySelector('#l5Plein')), 'l’action du carburant ne reste pas sur les autres onglets');
    /* ---- Panneaux, installation : le glisser suit le doigt, même quand la vue est cadrée sur l'arrière ---- */
    await sub('pan'); await P.locator('.pnx button', { hasText: /^Installation/ }).first().click(); await pause(900); await P.locator('.pnx .seg button', { hasText: 'Dessus' }).first().click(); await pause(1000);
    const pn = () => E(() => { const c = (document.querySelector('#pnxSvg g[data-pan] circle') || document.querySelector('#pnxSvg g[data-pan] > rect')).getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 2, vb: document.querySelector('#pnxSvg').getAttribute('viewBox') } });
    await E(() => (document.querySelector('#pnxSvg g[data-pan] circle') || document.querySelector('#pnxSvg')).scrollIntoView({ block: 'center' })); await pause(400);
    const g0 = await pn(); if (w < 700) ok(+g0.vb.split(' ')[1] > 0, 'téléphone : dessin cadré sur l’arrière (' + g0.vb + ')');
    const attendu = await E(() => { const B = PNX.boat(); return 24 / ($pn => $pn.getScreenCTM().a * Math.min(300 / (B.loa + .7), 300 / (B.beam + 2.4)))(document.querySelector('#pnxSvg')) });
    const z0 = await E(() => PNX.data().panels.map(p => p.z).join()); console.log('  sous le doigt :', await E(g => { const h = document.elementFromPoint(g.x, g.y); return h ? h.tagName + ' ' + (h.closest('[data-pan]') ? 'panneau' : h.closest('[id]').id) : 'rien' }, g0));
    await P.mouse.move(g0.x, g0.y); await P.mouse.down(); await P.mouse.move(g0.x, g0.y - 24, { steps: 6 }); await P.mouse.up(); await pause(700); const g1 = await pn();
    const zz = await E(() => PNX.data().panels.map(p => p.z).join());
    const zi = z0.split(','), zf = zz.split(','), dep = Math.max(...zi.map((z, i) => Math.abs(z - zf[i])));
    ok(Math.abs(dep - attendu) < .16, 'panneau tiré de 24 px : il suit le doigt (' + dep.toFixed(2) + ' m pour ' + attendu.toFixed(2) + ' m attendus)');
    await P.locator('.pnx button', { hasText: /^Terminé/ }).first().click(); await pause(500);
    /* ---- Climat : tout l'écran sans défiler ---- */
    await E(() => U2.go('climat')); await pause(900);
    ok(await E(() => { const v = document.querySelector('#v-climat'), c = document.querySelector('#clCh svg').getBoundingClientRect(), d = document.querySelector('#clDet').getBoundingClientRect(); return v.scrollHeight <= v.clientHeight + 1 && document.documentElement.scrollHeight <= innerHeight + 1 && c.height > 70 && c.bottom <= d.bottom + 1 && d.bottom <= innerHeight }), 'Climat : plan, cartes, détail et courbe entière sans défiler');
    for (const [s, f] of [['[data-rng="7d"]', '7 j'], ['[data-rng="30d"]', '30 j'], ['[data-rng="24h"]', '24 h']]) { await appui('#v-climat ' + s); ok(await E(s => document.querySelector('#v-climat ' + s).getAttribute('aria-pressed') === 'true', s), 'Climat : période ' + f) }
    for (const s of ['h', 'p']) { const l = () => E(s => document.querySelector(`#v-climat [data-ser=${s}]`).getAttribute('aria-pressed'), s), a = await l(); await appui(`#v-climat [data-ser=${s}]`); ok(await l() !== a, 'Climat : bascule ' + (s === 'h' ? '%' : 'hPa')); await appui(`#v-climat [data-ser=${s}]`) }
    await appui('#v-climat .cl-dh .l5-ib'); ok(await E(() => document.querySelector('#v-climat .cl-ex').getClientRects().length > 0 && /Source/.test(document.querySelector('#v-climat .cl-ex').textContent)), 'Climat : source, pile et signal au toucher');
    await P.locator('#clTiles .cl-tile').nth(1).click(); await pause(500); ok(await E(() => document.querySelectorAll('#clTiles .cl-tile')[1].getAttribute('aria-pressed') === 'true'), 'Climat : choisir un capteur');
    ok(!T.errs.length, 'aucune erreur JavaScript' + (T.errs[0] ? ' : ' + T.errs[0] : ''));
    /* ---- interface actuelle ---- */
    await P.goto(T.U + 'index.html?ui=1'); await pause(2500); await E(() => { EN.sub = 'ana'; go('energy') }); await pause(900);
    ok(await E(() => !document.querySelector('.l5-top,.l5-per') && document.querySelector('#enBox [data-ex=csv]').getClientRects().length > 0), 'interface actuelle inchangée');
    await T.stop();
  }
  console.log('\nOK : ' + count() + ' contrôles');
})().catch(e => { console.error('ECHEC', e.message); process.exit(1) });
