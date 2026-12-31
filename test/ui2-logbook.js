'use strict';
/* Logbook et Notes (quatre formats, états, aucune perte de données, ancienne interface inchangée). CAPTURES=/dossier facultatif. */
const { start, ok, pause } = require('./_dh');
const CAP = process.env.CAPTURES || '';
let ko = 0;
const vide = (a, m) => (a.length ? (ko++, console.log('  ✗ ' + m + ' : ' + a.slice(0, 6).join(' | '))) : ok(true, m));
const semer = (P, n) => P.evaluate(async n => {
  for (let i = 0; i < n; i++) {
    const t0 = Date.now() - (i + 1) * 864e5, pts = [0, 1, 2, 3].map(k => ({ t: t0 + k * 6e5, lat: 47.6 + k / 100, lon: -3.3 - k / 100, sog: 4 + k, cog: 200 }));
    await db.put('trips', { id: 'S' + i, name: i === 1 ? 'Traversée au très long nom entre Lorient, Groix, Belle-Île et retour par La Trinité-sur-Mer' : 'Trajet ' + i, start: t0, end: t0 + 18e5, points: pts, crew: i % 2 ? 'Marie, Paul' : '', log: [{ id: 'E' + i, t: t0 + 6e5, kind: 'manual', note: 'ris pris', d: { sog: 5, depth: 8 } }] });
  }
}, n);
const controle = (P, v) => P.evaluate(v => {
  const r = [], W = document.documentElement.clientWidth;
  for (const e of document.querySelectorAll('#v-' + v + ' *, #u2act *, .u2-sheet *')) {
    if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
    const b = e.getBoundingClientRect(), t = (e.getAttribute('aria-label') || e.textContent || e.id).trim().slice(0, 30);
    if (e.matches('button,summary,select,input:not([type=file]):not([type=checkbox])') && (b.width < 43.5 || b.height < 43.5)) r.push(t + ' ' + Math.round(b.width) + '×' + Math.round(b.height));
    if (e.closest('.scroll,table,#mapSel')) continue;
    if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !e.ownerSVGElement && e.tagName !== 'OPTION') {
      if (parseFloat(getComputedStyle(e).fontSize) < 11.9) r.push(t + ' petit');
      if (b.right > W + 1) r.push(t + ' hors écran');
    }
  }
  return r;
}, v);
(async () => {
  for (const [w, h] of [[390, 844], [844, 390], [800, 1280], [1440, 900]]) {
    console.log('\n--- ' + w + '×' + h);
    const T = await start({ vp: { width: w, height: h }, cfg: { startKn: 99, demoSpeed: 1 } }), P = T.P, large = w >= 700 && h > 500;
    const errs = []; P.on('pageerror', e => errs.push(e.message)); let rep = true; const demandes = []; P.on('dialog', d => { demandes.push(d.message()); rep ? d.accept() : d.dismiss() });
    const aller = async v => { await P.evaluate(v => U2.go(v), v); await pause(900) };
    const cap = async n => { if (CAP) await P.screenshot({ path: `${CAP}/${n}-${w}.png` }) };
    const vu = s => P.evaluate(s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 }, s);
    await P.goto(T.U + 'index.html?ui=2'); await pause(2500);
    await P.evaluate(async () => { cfg.boat = 'Albatros'; cfg.boatTyped = true; saveCfg(); boatShow(); for (const s of ['trips', 'notes', 'photos']) for (const x of await db.all(s)) await db.del(s, x.id); if (cur) { cur = null; updateRecUI() } });
    await aller('trips');
    ok(await vu('#tripList .u2lb-vc') && await vu('#u2lbStart'), 'aucun trajet : accueil et « Démarrer un trajet »'); await cap('vide');
    await semer(P, 200);
    const ms = await P.evaluate(async () => { const t = performance.now(); await renderTrips(); return performance.now() - t }); await pause(900);
    ok(ms < 1500 && await P.evaluate(() => document.querySelectorAll('#tripList .trip').length) === 200, '200 trajets listés (' + Math.round(ms) + ' ms)');
    ok(await vu('#tripDetail .tdTop') === large, large ? 'liste et détail ensemble' : 'la liste seule d’abord'); await cap('liste');
    if (!large) { await P.click('#tripList .trip[data-id=S1]'); await pause(900) } else { await P.click('#tripList .trip[data-id=S1]'); await pause(900) }
    ok(await vu('#tripDetail .tdTop') && await vu('#tName') && await vu('#tripList') === large, 'détail ouvert');
    ok(await P.evaluate(() => document.querySelector('.u2lb-boat b').textContent) === 'Albatros', 'bateau rappelé avec le lien Réglages');
    vide(await controle(P, 'trips'), 'logbook : cibles, textes, largeur'); await cap('detail');
    await P.click('.u2lb-plus'); await pause(700);
    ok(await P.evaluate(() => document.querySelectorAll('.u2-sheet .u2lb-menu button').length) === 7, 'menu « … » : PDF, Excel, GPX, CSV, impression, suppression');
    const [dl] = await Promise.all([P.waitForEvent('download', { timeout: 8000 }).catch(() => null), P.click('.u2lb-menu button:nth-child(3)')]);
    ok(!!dl, 'export GPX depuis le menu');
    await P.fill('#tName', 'Nom modifié'); await P.fill('#tCrew', 'Léa à la barre'); await P.evaluate(() => document.activeElement.blur()); await pause(600);
    await aller('notes'); await aller('trips');
    ok(await P.evaluate(async () => { const t = (await db.all('trips')).find(x => x.id === 'S1'); return t.name === 'Nom modifié' && t.crew === 'Léa à la barre' && t.log.length === 1 && t.points.length === 4 }), 'nom et équipage gardés, entrées et trace intactes');
    await P.evaluate(() => startTrip(false)); await pause(1200); await aller('notes'); await aller('trips');
    ok(await vu('#u2lbStop') && await vu('#u2lbLigne') && await P.evaluate(() => document.querySelectorAll('#u2act .u2-main').length) === 1, 'trajet en cours : « Terminer le trajet » à part, une seule action orange'); await cap('encours');
    await P.click('#escSeg [data-s=esc]', { force: true }).catch(() => {});
    await P.click('.u2lb-seg [data-v=esc]'); await pause(700);
    ok(await vu('#escBox') && await vu('#u2lbEsc'), 'escales : liste et « Nouvelle escale »'); vide(await controle(P, 'trips'), 'escales : cibles, textes, largeur'); await cap('escales');
    ok(!await vu('#escBox [data-new]'), 'escales : une seule action orange');
    /* Notes */
    await aller('notes'); ok(await vu('#noteList .nempty') && await vu('#u2ntNew'), 'aucune note : accueil'); await cap('notes-vide');
    await P.click('#u2ntNew'); await pause(900);
    ok(await P.evaluate(() => { const e = document.getElementById('nAdd'), r = e.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.bottom - 3); return r.bottom <= innerHeight && (x === e || e.contains(x)) }), 'bouton d’enregistrement visible sans défiler');
    ok(await P.evaluate(() => { const t = document.querySelector('#u2bar .u2-title'); return t.scrollWidth <= t.clientWidth + 1 }), 'titre non coupé');
    await P.fill('#nText', 'Brouillon à ne pas perdre');
    vide(await controle(P, 'notes'), 'saisie : cibles et textes'); await cap('saisie');
    await P.click('.u2-sheet .u2-sh-x'); await pause(600); await P.click('#u2ntNew'); await pause(600);
    ok(await P.inputValue('#nText') === 'Brouillon à ne pas perdre', 'volet fermé puis rouvert : brouillon intact');
    await P.click('#nAdd'); await pause(1200);
    ok(await P.evaluate(async () => (await db.all('notes')).length === 1) && !await vu('.u2-sheet'), 'note enregistrée, volet fermé');
    if (!large) await P.click('.u2nt-row');
    await pause(500); ok(await vu('.u2nt-pane [data-nedit]') && await vu('.u2nt-pane [data-del]'), 'détail de la note : modifier, supprimer');
    ok(await vu('.u2nt-row') === large, large ? 'liste et détail ensemble' : 'liste puis détail');
    vide(await controle(P, 'notes'), 'notes : cibles, textes, largeur'); await cap('note');
    await P.click('.u2nt-pane [data-pin]'); await pause(900);
    ok(await P.evaluate(async () => (await db.all('notes'))[0].pin === true), 'épingler depuis le détail');
    /* --- actions : exports, suppressions, modifications, photos, escale --- */
    await P.evaluate(() => { if (cur) { cur = null; updateRecUI() } window._imp = 0; window.print = () => { window._imp++ } });
    const ouvrir = async id => { await aller('trips'); if (await P.evaluate(() => document.getElementById('v-trips').classList.contains('escOn'))) { await P.click('.u2lb-seg [data-v=trips]'); await pause(700) } if (!large && await vu('#tBack')) { await P.click('#tBack'); await pause(600) } await P.click('#tripList .trip[data-id=' + id + ']'); await pause(1000) };
    const menu = async lab => { await P.click('.u2lb-plus'); await pause(500); await P.click('.u2lb-menu button:has-text("' + lab + '")') };
    await ouvrir('S3');
    for (const [lab, ext, test] of [['PDF', '.pdf', b => b.slice(0, 4).toString() === '%PDF'], ['Excel', '.xlsx', b => b.slice(0, 2).toString() === 'PK'],
      ['GPX', '.gpx', b => /<gpx[\s\S]*Trajet 3[\s\S]*47\.6/.test(b.toString())], ['CSV trace', '.csv', b => /47\.6/.test(b.toString())], ['CSV journal', '-journal.csv', b => /ris pris/.test(b.toString())]]) {
      const [dl] = await Promise.all([P.waitForEvent('download', { timeout: 15000 }).catch(() => null), menu(lab)]);
      const buf = dl ? require('fs').readFileSync(await dl.path()) : Buffer.alloc(0);
      ok(!!dl && buf.length > 50 && dl.suggestedFilename().replace(/_/g, ' ') === 'Trajet 3' + ext && test(buf), lab + ' : fichier du bon trajet (' + buf.length + ' o)');
      await pause(400);
    }
    await menu('Imprimer'); await pause(700);
    ok(await P.evaluate(() => window._imp === 1) && !await vu('.u2-sheet'), 'impression demandée, volet fermé');
    const compte = () => P.evaluate(async () => ({ t: (await db.all('trips')).map(t => t.id), n: (await db.all('notes')).length }));
    const av = await compte(); rep = false; demandes.length = 0; await menu('Supprimer'); await pause(900);
    let ap = await compte();
    ok(demandes.length === 1 && ap.t.length === av.t.length && ap.t.includes('S3'), 'suppression annulée : confirmation demandée, rien de supprimé');
    rep = true; demandes.length = 0; await menu('Supprimer'); await pause(1500); ap = await compte();
    ok(demandes.length === 1 && !ap.t.includes('S3') && ap.t.length === av.t.length - 1 && ap.n === av.n, 'suppression confirmée : ce trajet seul');
    ok(await P.evaluate(() => openTrip !== 'S3' && !document.querySelector('#tripList .trip[data-id=S3]')), 'la liste ne montre plus le trajet supprimé');
    /* ligne de journal : photo, modification, suppression */
    const png = { name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(await P.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 64; c.getContext('2d').fillRect(0, 0, 32, 64); return c.toDataURL().split(',')[1] }), 'base64') };
    const entree = () => P.evaluate(async () => (await db.all('trips')).find(t => t.id === 'S4').log);
    await ouvrir('S4'); await P.click('#tripDetail [data-edit=E4]'); await pause(500);
    await P.setInputFiles('#lePhGal', png); await pause(1500);
    await P.fill('#leN', 'ligne corrigée'); await P.click('#leS'); await pause(900);
    ok((await entree())[0].note === 'ligne corrigée', 'ligne de journal modifiée');
    /* photo et modification d’une note */
    await aller('notes'); await P.click('#u2ntNew'); await pause(600);
    await P.fill('#nText', 'note avec photo'); await P.setInputFiles('#nGal', png); await P.click('#nAdd'); await pause(1800);
    const nid = await P.evaluate(async () => (await db.all('notes')).find(n => n.text === 'note avec photo').id);
    await P.goto(T.U + 'index.html?ui=2'); await pause(2500);
    ok(await P.evaluate(async nid => { const ph = await db.all('photos'); return ph.filter(p => p.entry === nid && p.blob.size > 0).length === 1 && ph.filter(p => p.trip === 'S4' && p.entry === 'E4' && p.blob.size > 0).length === 1 }, nid), 'photos de la note et du trajet conservées après rechargement');
    await ouvrir('S4'); ok(await vu('#tripDetail img[data-ph]'), 'photo visible dans le journal');
    await P.click('#tripDetail [data-edit=E4]'); await pause(500);
    rep = false; await P.click('#leD'); await pause(600);
    ok((await entree()).length === 1, 'suppression de ligne annulée : rien de perdu');
    rep = true; await P.click('#leD'); await pause(1000);
    ok((await entree()).length === 0 && await P.evaluate(async () => !(await db.all('photos')).some(p => p.entry === 'E4') && (await db.all('trips')).some(t => t.id === 'S4')), 'ligne et sa photo supprimées, trajet gardé');
    const note = () => P.evaluate(async nid => (await db.all('notes')).find(n => n.id === nid), nid);
    const voirNote = async () => { await aller('notes'); if (!large && await vu('.u2nt-back')) await P.click('.u2nt-back'); await P.click('.nc[data-note="' + nid + '"] .u2nt-row'); await pause(600) };
    await voirNote(); ok(await vu('.u2nt-pane .nphb'), 'photo visible dans la note'); await cap('note-photo');
    await P.click('.u2nt-pane [data-nedit]'); await pause(600); await P.fill('#nnN', 'note corrigée'); await P.click('#nnS'); await pause(1200);
    ok((await note()).text === 'note corrigée' && /note corrigée/.test(await P.textContent('#v-notes')), 'note modifiée');
    const nb = (await compte()).n; await voirNote();
    rep = false; await P.click('.u2nt-pane [data-del]'); await pause(600);
    ok(!!await note(), 'suppression de note annulée');
    rep = true; await P.click('.u2nt-pane [data-del]'); await pause(1200);
    ok(!await note() && (await compte()).n === nb - 1 && await P.evaluate(async nid => !(await db.all('photos')).some(p => p.entry === nid), nid), 'note et sa photo supprimées, les autres gardées');
    /* fiche d’escale */
    await aller('trips'); await P.click('.u2lb-seg [data-v=esc]'); await pause(600); await P.click('#u2lbEsc'); await pause(700);
    await P.fill('#esc_name', 'Port-Tudy'); await P.selectOption('#esc_type', { index: 1 }); await P.fill('#esc_notes', 'ponton visiteurs'); await cap('escale-fiche');
    await P.click('#escM [data-a=ok]'); await pause(900);
    const escs = () => P.evaluate(() => JSON.parse(localStorage.getItem('escales') || '[]'));
    ok((await escs()).some(e => e.name === 'Port-Tudy') && await vu('#escBox [data-open]'), 'escale créée et affichée'); await cap('escale');
    await P.click('#escBox [data-open]'); await pause(600); await P.fill('#esc_notes', 'eau au ponton'); await P.setInputFiles('#escGal', png).catch(() => {}); await pause(1200);
    await P.click('#escM [data-a=ok]'); await pause(900);
    ok((await escs())[0].notes === 'eau au ponton', 'fiche d’escale modifiée');
    await P.click('#escBox [data-open]'); await pause(600); rep = false; await P.click('#escM [data-a=del]'); await pause(500);
    ok((await escs()).length === 1, 'suppression d’escale annulée');
    rep = true; await P.click('#escM [data-a=del]'); await pause(900);
    ok((await escs()).length === 0, 'escale supprimée');
    await P.click('.u2lb-seg [data-v=trips]'); await pause(600);
    /* saisie avec une alerte affichée : tout reste atteignable en défilant */
    await aller('notes'); await P.click('#u2ntNew'); await pause(700);
    await P.evaluate(() => U2.alert({ id: 't11', level: 'danger', text: 'AIS ARMOR FERRY : passage à 0,19 NM dans 10 min, veille le travers tribord', action: { label: 'Silence 10 min', fn() {} } })); await pause(900);
    for (const s of ['#nAdd', '.u2-sheet .u2nt-kept']) {
      ok(await P.evaluate(s => { const e = document.querySelector(s); if (getComputedStyle(e).display === 'none') return true; e.scrollIntoView({ block: 'end' }); const r = e.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.bottom - 3); return r.bottom <= innerHeight && (x === e || e.contains(x)) }, s), 'alerte affichée : ' + s + ' atteignable en entier');
    }
    await cap('saisie-alerte');
    await P.evaluate(() => U2.alert({ id: 't11', off: true })); await P.click('.u2-sheet .u2-sh-x'); await pause(600);
    /* ancienne interface */
    await P.goto(T.U + 'index.html?ui=1'); await pause(2500);
    await P.evaluate(() => go('trips')); await pause(900);
    ok(await P.evaluate(() => !document.querySelector('.u2lb-r,.u2lb-c,.u2nt-row,.u2lb-seg') && document.querySelectorAll('#tripList .tcard').length >= 199), 'ancienne interface : logbook inchangé');
    await P.evaluate(() => go('notes')); await pause(900);
    ok(await vu('#nComp') && await vu('#noteList .ncard') && !await vu('.u2nt-row'), 'ancienne interface : notes inchangées');
    vide(errs, 'aucune erreur JavaScript');
    await T.stop();
  }
  console.log(ko ? 'ECHEC ' + ko : 'fin');
  process.exit(ko ? 1 : 0);
})();
