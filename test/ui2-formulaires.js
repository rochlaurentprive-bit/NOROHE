'use strict';
/* Lot L05c : les écrans à encoder.
   1. Chaque formulaire est réellement rempli et enregistré dans l'ancienne puis dans la nouvelle interface : la donnée gardée est identique.
   2. Croix : rien n'est enregistré ni perdu en base. Suppression : annuler ne supprime rien, confirmer ne supprime que l'élément visé.
   3. Gabarit : croix de 44 px (pastille 34 px) à la même place, action visible en bas, champ principal visible, aussi clavier ouvert (390×420).
   4. Mémento : écran à part, sa recherche, ses favoris.
   joue.sh ui2-formulaires */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0, ko = 0; const T = (m, c, d) => { n++; if (c) console.log('  ✓ ' + m); else { ko++; console.log('  ✗ ÉCHEC ' + m + (d === undefined ? '' : ' ' + JSON.stringify(d).slice(0, 700))); } };
/* préparation commune : un trajet en cours, un trajet fini, une note, un plein, une intervention, une liste */
const PREP = async () => {
  if (!cur) startTrip(false); const now = NOW();
  window._T = { id: 'tt1', start: 1798400000000, end: 1798403600000, dist: 12, points: [], log: [{ id: 'e1', t: 1798401000000, kind: 'manual', note: 'Ris pris', sail: 'GV 1 ris + Foc', d: { sog: 5.2, cog: 120, tws: 18 } }, { id: 'e2', t: 1798402000000, kind: 'manual', note: 'Autre', d: {} }], fuel: { v: 1 } };
  await db.put('trips', _T); for (const [i, x] of [['n1', 'Bouée déplacée'], ['n2', 'Reste']]) await db.put('notes', { id: i, t: 1798401000000, type: NOTE_TYPES[2], text: x, lat: 47.5, lon: -3 });
  MNT.push({ id: 'm1', t: 1797400000000, cat: 'engine', title: 'Vidange moteur', note: 'Filtre', h: 410, cost: 80, next: { n: 12, u: 'm' } }, { id: 'm2', t: 1797400000000, cat: 'rig', title: 'Drisse', note: '', h: null, cost: null, next: null });
  FILLS.push({ id: 'f1', t: 1797400000000, L: 40, h: 400, full: true, price: 1.8 }, { id: 'f2', t: 1797300000000, L: 20, h: 390, full: true });
  CHKS.lists.push({ id: 'l1', name: 'Ma liste', items: [{ id: 'i1', t: 'Vannes', done: false, every: { n: 30, u: 'd' }, last: null }, { id: 'i2', t: 'Gaz', done: false, every: null, last: null }] });
};
const M = '.modal:not(.hide),.mbm', C = s => ['c', s], F = (s, v) => ['f', s, v], O = (s, v) => ['o', s, v], K = s => ['k', s];   // toucher, remplir, choisir, cocher
const voile = s => C(`label.chip:has([data-sl="${s}"])`), trip = 'db.all("trips").then(l=>l.find(x=>x.id==="tt1"))', lire = x => `(async()=>JSON.parse(JSON.stringify(await ${x}??null)))()`;
const FORMS = [
  ['ligne de journal', () => wlManual(), [voile('GV haute'), voile('GV 1 ris'), voile('Foc'), voile('Moteur'), F('#wlN', 'Ris pris, houle « de » nord')], '[data-ok]', 'cur.log.filter(e=>e.kind==="manual").slice(-1).map(e=>({s:e.sail,n:e.note,k:e.kind}))'],
  ['ligne sans voile', () => wlManual(), [F('#wlN', 'Rien')], '[data-ok]', 'cur.log.filter(e=>e.kind==="manual").slice(-1).map(e=>({s:e.sail||"",n:e.note}))'],
  ['relève de quart', () => wlRelief(), [F('#wlCh', 'Zoé')], '[data-ok]', '({c:cfg.wChief,l:cur.log.slice(-1).map(e=>e.note)})'],
  ['modifier la ligne', () => wlEdit(_T, 'e1'), [voile('GV 2 ris'), voile('Génois'), voile('Foc'), F('#wlN', 'Corrigé')], '[data-ok]', trip],
  ['modifier l’entrée', () => openLogEdit(_T, 'e1'), [F('#leT', '2026-12-20T10:30'), F('#leN', 'Dauphins'), F('[data-k=sog]', '6,4')], '#leS', trip],
  ['modifier la note', () => openNoteEdit('n1'), [F('#nnT', '2026-12-20T10:30'), C('#nnTy button:nth-child(4)'), F('#nnN', 'Texte neuf'), F('#nnP', '47.1, -3.2')], '#nnS', 'db.all("notes").then(l=>l.find(x=>x.id==="n1"))'],
  ['moteur de la sortie', () => fuManDlg(_T), [F('#fmH', '2,5'), F('#fmL', '4')], '#fmS', trip],
  ['noter un plein', () => fuFillDlg(null), [F('#fiT', '2026-12-20T10:30'), F('#fiL', '55,5'), F('#fiH', '421'), F('#fiP', '1,85'), O('#fiF', '0'), F('#fiN', 'Quai sud')], '#fiS', 'FILLS'],
  ['modifier le plein', () => fuFillDlg(FILLS.find(f => f.id === 'f1')), [F('#fiL', '41')], '#fiS', 'FILLS'],
  ['nouveau point', () => ckEditItem(null, 'l1'), [F('#ckT', 'Feux'), K('#ckPer'), F('#ckN', '3'), O('#ckU', 'm')], '#ckS', 'CHKS.lists.filter(l=>l.id==="l1")'],
  ['modifier le point', () => ckEditItem('i1'), [F('#ckT', 'Vannes et passe-coques')], '#ckS', 'CHKS.lists.filter(l=>l.id==="l1")'],
  ['nouvelle liste', () => ckEditList(null), [F('#ckN', 'Hivernage')], '#ckS', 'CHKS.lists.map(l=>l.name)'],
  ['nouvelle intervention', () => mnEdit(null), [F('#mnD', '2026-12-01'), O('#mnC', 'rig'), F('#mnT', 'Ridoirs'), F('#mnN', 'Graisse'), F('#mnH', '400,5'), F('#mnK', '12,5'), F('#mnNn', '6'), O('#mnU', 'm'), F('#mnNh', '100')], '#mnS', 'MNT'],
  ['modifier l’intervention', () => mnEdit('m1'), [F('#mnK', '99')], '#mnS', 'MNT'],
  ['nouvelle opération', () => mpAddCustom(), [F('#paT', 'Rouet'), F('#paH', '250'), F('#paM', '24')], '#paS', 'MP.custom'],
  ['fréquence', () => { MP.brand = MPLANS[0].brand; MP.model = MPLANS[0].models[0]; mpEditValue(mpRows()[0].key); }, [F('#pvM', '9')], '#pvS', 'MP.ov'],
  ['capteur de climat', () => CLIMAT.editor(CLIMAT.sensors()[0].id), [F('#cdN', 'Carré arrière'), F('#cdC', '24'), F('#cdB', 'aa:bb:cc:dd:ee:ff'), O('#cdS', 'cerbo')], '#cdOk', 'CLIMAT.sensors()[0]'],
  ['appareil Victron', () => VBLE.editor(), [F('#vbN', 'Quille'), F('#vbA', 'aa:bb:cc:dd:ee:01'), F('#vbK', '00112233445566778899aabbccddeeff')], '#vbOk', 'cfg.vble||cfg.vb||VBLE.devs()'],
  ['équipier', () => IDENT.crewOpen(), [C('#cwAdd'), ['tous', '[id^=cw_]']], '#cwSave', 'IDENT.crew()'],
  ['balise', () => IDENT.bcForm('plb'), [F('#bc_lab', 'Gilet rouge'), F('#bc_mk', 'ACR'), F('#bc_uid', '1D0E9A8B7C6D5E4'), F('#bc_bat', '2029-05-01'), F('#bc_note', 'Poche')], '#bc_ok', 'IDENT.bcList("plb")'],
  ['escale', () => ESCALES.edit(), [F('#esc_name', 'Port-Haliguen'), ['o1', '#esc_type'], F('#esc_vhf', '9'), F('#esc_price', '32'), F('#esc_notes', 'Calme')], '[data-a=ok]', 'ESCALES.list()'],
];
const SUPPR = [
  ['entrée', () => openLogEdit(_T, 'e1'), '#leD', 'db.all("trips").then(l=>l.find(x=>x.id==="tt1")).then(t=>t.log.map(e=>e.id))', ['e2']], ['note', () => openNoteEdit('n1'), '#nnD', 'db.all("notes").then(l=>l.map(e=>e.id).sort())', ['n2']],
  ['plein', () => fuFillDlg(FILLS.find(f => f.id === 'f1')), '#fiD', 'FILLS.map(f=>f.id)', ['f2']], ['point', () => ckEditItem('i1'), '#ckD', 'CHKS.lists.find(l=>l.id==="l1").items.map(i=>i.id)', ['i2']],
  ['intervention', () => mnEdit('m1'), '#mnDel', 'MNT.map(m=>m.id)', ['m2']],
];
/* identifiants tirés au hasard et heures d'enregistrement : remplacés avant comparaison */
const net = o => JSON.stringify(o, (k, v) => /^(id|at|createdAt|upd|added|u|c)$/.test(k) && (typeof v === 'number' && v > 1e12 || typeof v === 'string' && v.length > 5) ? '#' : typeof v === 'number' && v > 1.7e12 && v % 1000 ? '#T' : v);
(async () => {
  const srv = await new Promise(res => { const s = http.createServer((q, r) => fs.readFile(path.join(WWW, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': q.url.includes('.js') ? 'text/javascript' : 'text/html' }); r.end(e ? '' : d); })); s.listen(0, '127.0.0.1', () => res(s)); });
  const base = 'http://127.0.0.1:' + srv.address().port, b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [];
  const neuf = async (ui, vp = { width: 390, height: 844 }) => {
    const c = await b.newContext({ viewport: vp, serviceWorkers: 'block' }); await c.route(u => !u.href.startsWith(base), r => r.abort());
    await c.addInitScript(() => { if (localStorage.getItem('cfg')) return; localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr', look: 'relief', boat: 'Albatros' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
    const p = await c.newPage(); p.setDefaultTimeout(12000); p.setDefaultNavigationTimeout(90000); p.on('pageerror', e => errs.push('ui' + ui + ' ' + e.message)); p.rep = true; p.dit = 0; p.on('dialog', d => { p.dit++; p.rep ? d.accept() : d.dismiss(); });
    await p.goto(base + '/index.html?ui=' + ui); await pause(1800); await p.evaluate(PREP); return p;
  };
  const vide = p => p.evaluate(() => document.querySelectorAll('.modal:not(.hide),.mbm,#plcDlg').forEach(m => m.remove()));
  const agir = async (p, g) => { const L = s => p.locator(`:is(${M}) ${s}`).last(), [a, s, v] = g;
    if (a === 'c') await L(s).click(); else if (a === 'k') await L(s).evaluate(e => e.click()); else if (a === 'f') await L(s).fill(v); else if (a === 'o') await L(s).selectOption(v); else if (a === 'o1') await L(s).selectOption({ index: 2 });
    else await p.evaluate(s => document.querySelectorAll(s).forEach((e, i) => { if (e.tagName === 'SELECT') e.selectedIndex = e.options.length - 1; else e.value = e.type === 'date' ? '2030-0' + (1 + i % 9) + '-11' : 'val ' + e.id; }), s); };
  /* 1. même donnée */
  const R = { 1: {}, 2: {} };
  for (const ui of [1, 2]) { const p = await neuf(ui); T('interface ' + (ui === 2 ? 'nouvelle' : 'ancienne') + ' jouée', await p.evaluate(() => document.documentElement.classList.contains('u2')) === (ui === 2));
    for (const [nom, ouvre, gestes, ok, lit] of FORMS) { try { await vide(p); await p.evaluate(ouvre); await pause(120); for (const g of gestes) await agir(p, g); await p.locator(`:is(${M}) ${ok}`).last().click(); await pause(250); R[ui][nom] = net(await p.evaluate(lire(`(${lit})`))); } catch (e) { R[ui][nom] = 'ERREUR ' + ui + ' ' + e.message.split('\n')[0]; } }
    await p.context().close(); }
  console.log('Enregistrements identiques');
  for (const [nom] of FORMS) T(nom, R[1][nom] === R[2][nom] && !/^ERREUR|^null$|^\[\]$|^undefined$/.test(R[2][nom] || 'null'), [R[1][nom], R[2][nom]]);
  T('la ligne garde la voilure au caractère près', R[2]['ligne de journal'] === '[{"s":"GV 1 ris + Foc + Moteur","n":"Ris pris, houle « de » nord","k":"manual"}]', R[2]['ligne de journal']);
  /* 2. fermer, supprimer */
  console.log('Fermer et supprimer');
  const p = await neuf(2);
  for (const [nom, ouvre, gestes, , lit] of FORMS.filter(f => /^modifier|^ligne de|^noter/.test(f[0]))) { await vide(p); const av = net(await p.evaluate(lire(`(${lit})`))); await p.evaluate(ouvre); await pause(100); for (const g of gestes) await agir(p, g); await p.locator(`:is(${M}) .u2m-x`).last().click(); await pause(120);
    T('croix, rien d’enregistré : ' + nom, net(await p.evaluate(lire(`(${lit})`))) === av && !await p.locator('.modal.u2fen,.mbm').count()); }
  for (const [nom, ouvre, bt, lit, reste] of SUPPR) { const av = await p.evaluate(lire(`(${lit})`)); await vide(p); p.dit = 0; p.rep = false; await p.evaluate(ouvre); await pause(120); await p.click(bt); await pause(200); const m = await p.evaluate(lire(`(${lit})`));
    T(nom + ' : annuler ne supprime rien', p.dit === 1 && JSON.stringify(m) === JSON.stringify(av), m); await vide(p); p.rep = true; await p.evaluate(ouvre); await pause(120); await p.click(bt); await pause(300); const r = await p.evaluate(lire(`(${lit})`)); T(nom + ' : confirmer ne supprime que lui', JSON.stringify(r) === JSON.stringify(reste), r); }
  /* 3. gabarit */
  console.log('Gabarit');
  const mes = () => p.evaluate(() => { const m = [...document.querySelectorAll('.modal:not(.hide),.mbm')].pop(); if (!m) return null; const d = m.querySelector('.u2m-d'); if (!d) return { sans: m.id || m.className }; const R = e => e.getBoundingClientRect(), x = R(m.querySelector('.u2m-x')), D = R(d), f = m.querySelector('.u2m-f'), F = f && R(f), P = getComputedStyle(m.querySelector('.u2m-x'), '::before'), haut = R(m.querySelector('.u2m-h')).bottom, bas = F ? F.top : D.bottom;
    const ch = [...d.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]),select,textarea')].filter(e => e.checkVisibility()), v = [...d.querySelectorAll('button,select,input,textarea')].filter(e => e.checkVisibility() && !/checkbox|radio|file/.test(e.type));
    return { croix: [Math.round(D.right - x.right), Math.round(x.top - D.top), Math.round(x.width), Math.round(x.height), P.width].join(), action: !f || F.bottom <= innerHeight + 1 && F.top >= 0, champ: !ch.length || ch.some(e => R(e).top >= haut - 1 && R(e).bottom <= bas + 1), petits: v.filter(e => R(e).height < 43.5).map(e => e.id || e.textContent), deborde: v.filter(e => R(e).right > innerWidth + 1 || R(e).left < -1).map(e => e.id) }; });
  const fen = FORMS.map(f => [f[0], f[1]]).concat([['quarts', () => QUARTS.open()], ['historique', () => mnHistory('m2')], ['document', () => { U2.go('docs'); DOCS.edit(null); }]]);
  await p.evaluate(PREP);
  for (const [w, h] of [[390, 844], [390, 420], [360, 740], [844, 390], [800, 1280], [1440, 900]]) { await vide(p); await p.setViewportSize({ width: w, height: h }); await pause(300); const mal = [], places = new Set();
    for (const [nom, ouvre] of fen) { await vide(p); try { await p.evaluate(ouvre); } catch (e) { mal.push(nom + ' ' + e.message.split('\n')[0]); continue; } await pause(90); const r = await mes(); if (!r || r.sans) { mal.push([nom, r]); continue; } places.add(r.croix); if (!r.action || !r.champ || r.petits.length || r.deborde.length) mal.push([nom, r]); }
    T(`${w}×${h} : ${fen.length} fenêtres, action et champ principal visibles, commandes d’au moins 44 px`, !mal.length, mal); T(`${w}×${h} : croix à la même place, même taille`, places.size === 1 && [...places][0] === '7,7,44,44,34px', [...places]); }
  /* croix ailleurs que dans les fenêtres */
  await vide(p); await p.setViewportSize({ width: 390, height: 844 }); await pause(300);
  const croix = sel => p.evaluate(sel => { const x = [...document.querySelectorAll(sel + ' .u2-x')].find(e => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width); if (!x) return null; const r = x.getBoundingClientRect(), q = x.closest(sel).getBoundingClientRect(); return [Math.round(q.right - r.right), Math.round(r.top - q.top), r.width, r.height, getComputedStyle(x, '::before').width].join(); }, sel);
  const ail = {};
  await p.evaluate(() => U2.go('map')); await pause(400); await p.click('#u2cmd [data-c=calques]'); await pause(600); ail.calques = await croix('.u2-sheet');
  await p.evaluate(() => U2.go('notes')); await pause(300); await p.click('#u2ntNew'); await pause(600); ail.note = await croix('.u2-sheet');
  await p.evaluate(() => { openHelp('ref', 'meteo'); }); await pause(400); await p.evaluate(() => pbShow(document.querySelectorAll('#helpBody .pbf')[2], true)); await pause(300); ail.fiche = await croix('.pbf');
  await p.evaluate(() => document.getElementById('auditView').classList.remove('hide')); await pause(200); ail.audit = await croix('#auditView'); await p.evaluate(() => document.getElementById('auditView').classList.add('hide'));
  await p.evaluate(() => { U2.go('pilot'); document.querySelector('#apBLog').click(); }); await pause(400); ail.ordres = await croix('.apcard'); await p.click('#apLX');
  T('volets, fiches, journaux : même croix, même place', Object.values(ail).every(v => v === '7,7,44,44,34px'), ail);
  T('plus aucun bouton « Fermer » en toutes lettres', !(await p.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.checkVisibility() && e.innerText.trim() === tr('Fermer') && !e.classList.contains('u2-x')).map(e => e.id))).length);
  /* 4. mémento */
  console.log('Mémento');
  await p.evaluate(() => U2.go('help')); await pause(300); T('Aide : trois onglets, sans Mémento', (await p.locator('#helpTabs [data-ht]:visible').evaluateAll(l => l.map(e => e.dataset.ht).sort().join())) === 'fav,help,resp');
  await p.evaluate(() => U2.go('memo')); await pause(300);
  T('Mémento : son titre, aucun onglet', (await p.locator('.u2-title:visible').first().innerText()) === 'Mémento' && !await p.locator('#helpTabs [data-ht]:visible').count());
  T('toutes les vignettes dessinées, aucun emoji', await p.evaluate(() => { const l = [...document.querySelectorAll('#helpSubs .memo-t')]; return l.length >= 12 && l.every(e => e.querySelector('svg') && !e.querySelector('i')); }));
  await p.fill('#helpQ', 'pavillon'); await pause(500); const k = await p.locator('#helpBody [data-hk]').evaluateAll(l => l.map(e => e.dataset.hk));
  T('sa recherche ne rend que des fiches du mémento', k.length > 0 && await p.evaluate(k => k.every(x => hsIndex().find(u => u.k === x).tab === 'ref'), k), k.length);
  await p.locator('#helpBody [data-hk]').first().click(); await pause(400); T('un résultat ouvre sa fiche', await p.evaluate(k => [...document.querySelectorAll('#helpBody [data-fk]')].some(e => e.dataset.fk === k), k[0]));
  await p.evaluate(() => openHelp('ref', 'mob')); await pause(400); T('lien d’un autre écran : Homme à la mer', await p.evaluate(() => HTAB === 'ref' && RTAB === 'mob' && !!document.querySelector('#helpBody [data-fk]')));
  await p.locator('#helpBody .hfav').first().evaluate(e => e.click()); const fv = await p.evaluate(() => hsFavs().slice(-1)[0]);
  await p.evaluate(() => U2.go('help')); await pause(300); await p.click('#helpTabs [data-ht=fav]'); await pause(300); await p.locator(`#helpBody [data-hk="${fv}"]`).click(); await pause(400);
  T('favori du mémento, ouvert depuis Aide › Favoris', await p.evaluate(k => RTAB === 'mob' && [...document.querySelectorAll('#helpBody [data-fk]')].some(e => e.dataset.fk === k), fv), fv);
  T('aucune erreur JavaScript', !errs.length, errs);
  await b.close(); srv.close(); console.log(ko ? ko + ' ÉCHEC(S) sur ' + n : n + ' vérifications réussies'); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('ÉCHEC ' + e.stack); process.exit(1); });
