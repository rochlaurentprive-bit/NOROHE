'use strict';
/* Nouvelle interface : la zone d'alerte unique relaie toutes les alarmes de #alBar, sans en cacher, retarder ni perdre aucune.
   Alarmes injectées par AL.extra (même chemin que les modules mouillage, quart, climat…). Usage : flock /tmp/testslot1 node test/ui2-alertes.js */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, ko = 0; const T = (n, c, d) => { c ? ok++ : ko++; console.log((c ? '✓ ' : '✗ ') + n + (!c && d !== undefined ? ' ' + JSON.stringify(d) : '')); };
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  for (const [w, h] of [[390, 844], [844, 390], [800, 1280], [1440, 900]]) {
    console.log('— ' + w + '×' + h);
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    /* aisOn:false : pas d'alarme AIS de la démo, seules les alarmes du test existent */
    await c.addInitScript(() => { localStorage.cfg = JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr', look: 'relief', aisOn: false, alOn: false }); localStorage.ackResp = '1'; localStorage.piInit = '1'; });
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://127.0.0.1:' + srv.address().port + '/?ui=2'); await pause(2500);
    await p.evaluate(() => {
      window.__on = {}; window.__bips = 0; const beep = alBeep; alBeep = function () { __bips++; return beep.apply(this, arguments); };
      AL.extra.push(chk => Object.entries(__on).forEach(([id, m]) => chk(id, m, true, false)));
      window.__al = o => { window.__on = o; Object.keys(AL.act).forEach(k => { if (!(k in o)) delete AL.act[k]; }); alCheck(); };
    });
    /* état de la zone, et vérification qu'elle est réellement au premier plan */
    const etat = () => p.evaluate(() => {
      const z = document.getElementById('u2alert'), n = document.querySelectorAll('#u2alert').length;
      if (!z) return { n };
      const r = z.getBoundingClientRect(), t = z.querySelector('.tx'), q = t.getBoundingClientRect(), a = z.querySelector('.ac'), s = a && a.getBoundingClientRect();
      const dessus = x => { const e = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2); return !!e && z.contains(e); };
      return { n, id: z.dataset.id, texte: t.textContent, nx: (z.querySelector('.nx') || {}).textContent || '', action: a && a.textContent, visible: dessus(q) && (!a || (dessus(s) && s.height >= 43.5)) && r.top >= 0 && r.bottom <= innerHeight,
        ancien: document.getElementById('alBar').offsetHeight };
    });
    let e = await etat(); T('au repos : aucune alarme (au plus un avis)', !e.id || /^al:(demo|fiche)$/.test(e.id), e);

    await p.evaluate(() => __al({ 'soc:t': 'Batterie test : 10 % (seuil 25 %)' })); await pause(50); e = await etat();
    T('déclenchement : zone visible, sans délai', e.id === 'al:soc:t' && e.visible && /Batterie test/.test(e.texte) && e.nx === '', e);
    T('ancien bandeau masqué, bouton « Silence 30 min » repris', e.ancien === 0 && /30/.test(e.action), e);
    T('son déclenché une fois', await p.evaluate(() => __bips === 1));

    await p.evaluate(() => __al({ 'soc:t': 'Batterie test : 10 % (seuil 25 %)', 'ais:1': 'AIS TEST : passage à 0.10 NM dans 5 min' })); await pause(50); e = await etat();
    T('ordre : la collision AIS passe devant la batterie, « 1/2 »', e.id === 'al:ais:1' && e.nx === '1/2' && e.visible && e.n === 1, e);
    await p.evaluate(() => __al(Object.assign({}, __on, { 'sos:9': 'DÉTRESSE AIS : TEST (1.0 NM)' }))); await pause(50); e = await etat();
    T('ordre : la détresse passe devant tout, « 1/3 »', e.id === 'al:sos:9' && e.nx === '1/3', e);
    const vus = [e.id];
    for (let i = 0; i < 2; i++) { await p.click('#u2alert .nx'); vus.push((await etat()).id); }
    T('les trois alarmes sont consultables, dans l’ordre', vus.join() === 'al:sos:9,al:ais:1,al:soc:t', vus);
    await p.click('#u2alert .nx');

    for (const v of ['boards', 'map', 'energy', 'set', 'trips', 'live']) {
      await p.evaluate(v => U2.go(v), v); await pause(500); e = await etat();
      T('changement d’écran (' + v + ') : alarme toujours devant', e.id === 'al:sos:9' && e.visible && e.n === 1, e);
    }

    await p.click('#u2alert .ac'); await pause(150); e = await etat();
    T('silence : seule l’alarme affichée se tait', e.id === 'al:ais:1' && e.nx === '1/2', e);
    T('durée du silence AIS inchangée (10 min)', await p.evaluate(() => Math.abs(AL.snz['sos:9'] - Date.now() - 600000) < 5000 && !AL.snz['ais:1']));
    await pause(600); await p.click('#u2alert .ac'); await pause(600); await p.click('#u2alert .ac'); await pause(150); e = await etat();
    T('silence des trois : plus d’alarme affichée', !e.id || /^al:(demo|fiche)$/.test(e.id), e);
    T('durée du silence hors AIS inchangée (30 min)', await p.evaluate(() => Math.abs(AL.snz['soc:t'] - Date.now() - 1800000) < 8000));
    await p.evaluate(() => { AL.snz['sos:9'] = Date.now() - 1; alCheck(); }); await pause(50); e = await etat();
    T('retour après la fin du silence, avec le son', e.id === 'al:sos:9' && e.visible && await p.evaluate(() => __bips >= 4), e);
    await p.evaluate(() => __al({})); await pause(50); e = await etat();
    T('condition disparue : l’alarme est retirée', !e.id || /^al:(demo|fiche)$/.test(e.id), e);

    await p.evaluate(() => { AL.snz = {}; U2.go('live'); window.__s = U2.sheet({ id: 't', title: 'Volet', body: '<p style="height:900px">x</p>', stop: 'plein' }); }); await pause(600);
    await p.evaluate(() => __al({ 'anc:out': 'Mouillage : hors du cercle' })); await pause(600); e = await etat();
    T('alarme arrivée pendant qu’un volet est ouvert : devant et utilisable', e.id === 'al:anc:out' && e.visible, e);
    T('le titre du volet reste sous l’alarme ou à côté', await p.evaluate(() => { const a = document.getElementById('u2alert').getBoundingClientRect(), x = document.querySelector('.u2-sheet h2').getBoundingClientRect(); return x.top >= a.bottom - 1 || x.left >= a.right - 1 || x.right <= a.left + 1; }));
    await p.evaluate(() => __s.close()); await pause(400);

    /* fenêtre existante par-dessus la page */
    await p.evaluate(() => { const m = document.createElement('div'); m.id = 'tmod'; m.style.cssText = 'position:fixed;inset:0;z-index:80;background:#000a'; document.body.appendChild(m); }); await pause(100); e = await etat();
    T('fenêtre ouverte par-dessus : l’alarme reste devant', e.visible, e);
    await p.evaluate(() => document.getElementById('tmod').remove());

    /* avis : après les alarmes, sur le Direct seulement */
    await p.evaluate(() => { startTrip(true); }); await pause(900); e = await etat();
    T('fiche de départ : jamais devant une alarme', e.id === 'al:anc:out' && e.nx === '', e);
    await p.evaluate(() => __al({})); await pause(100); e = await etat();
    T('sans alarme : « Fiche de départ à compléter » dans la zone', e.id === 'al:fiche' && e.visible, e);
    T('une seule fois : anciens bandeaux masqués', await p.evaluate(() => ['depBar', 'depBarLb', 'demoBar'].every(i => document.getElementById(i).offsetHeight === 0)));
    await p.evaluate(() => U2.go('trips')); await pause(400); e = await etat();
    T('pas répétée sur un autre écran', !e.id, e);
    await p.evaluate(() => U2.go('live')); await pause(400); await p.click('#u2alert .fx'); await pause(300);
    T('fermée : la fiche reste masquée (comme la croix actuelle)', await p.evaluate(() => cur.depHide === true && !(document.getElementById('u2alert') || { dataset: {} }).dataset.id?.includes('fiche')));

    /* « Silence » : un appui destiné à l'alarme précédente ne fait pas taire une alarme arrivée à l'instant */
    await p.evaluate(() => __al({ 'soc:t': 'Batterie test' })); await pause(100);
    await p.evaluate(async () => { __al({ 'soc:t': 'Batterie test', 'ais:2': 'AIS NOUVEAU : passage à 0.05 NM dans 2 min' }); await null; await null; document.querySelector('#u2alert .ac').click(); }); await pause(100); e = await etat();
    T('alarme arrivée sous le doigt : pas mise en silence', e.id === 'al:ais:2' && await p.evaluate(() => !AL.snz['ais:2']), e);

    /* retour à l'interface actuelle puis nouvelle : le bandeau d'origine revient, avec les mêmes alarmes */
    const bascule = v => p.evaluate(v => { const s = document.getElementById('u2Sw'); s.checked = v; s.dispatchEvent(new Event('change')); }, v);
    await p.evaluate(() => U2.go('set')); await pause(500); await bascule(false); await p.evaluate(() => go('live')); await pause(600);
    T('interface actuelle : bandeau d’origine visible, zone retirée, cadran et boutons remis', await p.evaluate(() => !document.getElementById('u2alert') && !document.getElementById('u2LiveRow') && !document.getElementById('u2Pager') && document.getElementById('alBar').offsetHeight > 0 && document.querySelectorAll('#alBar [data-al]').length === 2 && document.getElementById('dialDots').previousElementSibling.id === 'dialStage'));
    await p.evaluate(() => go('set')); await bascule(true); await p.evaluate(() => U2.go('live')); await pause(600); e = await etat();
    T('nouvelle interface de nouveau : alarmes toujours là', e.id === 'al:ais:2' && e.nx === '1/2' && e.visible, e);
    /* Direct : aucune valeur ni unité tronquée ; le bouton du trajet ne recouvre aucune tuile qu'on ne puisse amener au-dessus */
    for (const langue of ['fr', 'de']) {
      await p.evaluate(l => { if (l !== I18N.lang) I18N.setLang ? I18N.setLang(l) : 0; U2.go('live'); }, langue); await pause(900);
      const coupes = () => p.evaluate(() => [...document.querySelectorAll('#v-live .tile, #v-live .tile b, #v-live .tile b i, #v-live .tile small, #v-live .tile .sub, #v-live .dkc, #v-live .dkc b')].filter(x => x.offsetWidth)
        .filter(x => { const t = x.closest('.tile, .dkc').getBoundingClientRect(), r = x.getBoundingClientRect(); return (x.clientWidth && x.scrollWidth > x.clientWidth + 1) || r.right > t.right + 1 || r.left < t.left - 1; })
        .map(x => (x.closest('.tile, .dkc').id || '') + ' ' + x.tagName + ' ' + x.textContent.slice(0, 20) + ' ' + x.scrollWidth + '>' + x.clientWidth));
      let l = await coupes(); T(langue + ' : aucune valeur ni unité tronquée', !l.length, l);
      l = await p.evaluate(() => { document.querySelectorAll('#v-live .tile:not(#t-bat):not(#t-pos) b').forEach(b => { const i = b.querySelector('i'); b.textContent = '12345'; if (i) b.appendChild(i); }); return 1; }) && await coupes();
      T(langue + ' : valeurs à cinq chiffres entières', !l.length, l);
      const bas = await p.evaluate(() => {
        const s = document.getElementById('v-live'), z = document.getElementById('u2act').getBoundingClientRect(); s.scrollTop = s.scrollHeight;
        const d = [...s.querySelectorAll('#tiles .tile, #liveMore > .card')].filter(x => x.offsetHeight).pop().getBoundingClientRect();
        const r = { bouton: document.getElementById('u2Rec').getBoundingClientRect().height, zone: Math.round(z.top), section: Math.round(s.getBoundingClientRect().bottom), dernier: Math.round(d.bottom), defile: getComputedStyle(s).overflowY };
        s.scrollTop = 0; return r;
      });
      T(langue + ' : la dernière tuile défile au-dessus de « Terminer le trajet »', bas.bouton >= 43.5 && bas.section <= bas.zone + 1 && bas.dernier <= bas.zone + 1, bas);
    }
    T('aucune erreur JavaScript', !errs.length, errs);
    await c.close();
  }
  await b.close(); srv.close();
  console.log(ko ? 'ECHEC ' + ko + ' (sur ' + (ok + ko) + ')' : ok + ' vérifications réussies'); process.exit(ko ? 1 : 0);
})();
