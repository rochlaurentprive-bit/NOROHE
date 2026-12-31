'use strict';
/* Aide et Pense-bête, Suggestions, Plus. Usage :
   flock /tmp/testslot1 env NODE_PATH=/opt/npm-tools/node_modules node test/ui2-aide.js */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0, ko = 0; const T_ = (m, c, d) => { n++; if (c) console.log('  ✓ ' + m); else { ko++; console.log('  ✗ ÉCHEC ' + m + (d === undefined ? '' : ' ' + JSON.stringify(d).slice(0, 400))); } };
const FORMATS = [[390, 844], [844, 390], [800, 1280], [1440, 900]];
const TUILES = ['boards','route','radar','pilot','wx','climat','notes','stats','mnv','memo','docs','formal','vhf','help','sugg','set'];

function serve() {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
      fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); r.end(d); } });
    });
    s.listen(0, '127.0.0.1', () => res(s));
  });
}
async function ouvre(b, base, vp, ui, lang) {
  const c = await b.newContext({ viewport: { width: vp[0], height: vp[1] }, serviceWorkers: 'block' });
  await c.route(u => !u.href.startsWith(base), r => r.abort());   // aucun réseau
  await c.addInitScript(l => { if (!localStorage.getItem('cfg')) localStorage.setItem('cfg', JSON.stringify({ src: 'signalk', lang: l, boat: 'Albatros', look: 'relief' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1');
    window.__copie = null; try { navigator.clipboard.writeText = t => { window.__copie = t; return Promise.resolve(); }; } catch (e) {} }, lang || 'fr');
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e)));
  await p.goto(base + '/index.html?ui=' + ui, { waitUntil: 'load' }); await pause(1000);
  return p;
}
const va = async (p, v) => { await p.evaluate(v => window.U2 && U2.on ? U2.go(v) : v === 'memo' ? openHelp('ref') : v === 'help' ? openHelp('help') : go(v), v); await pause(350); };
/* texte tronqué ou sous 12 px, parmi les éléments visibles de la zone */
const defauts = (p, sel) => p.evaluate(sel => {
  const o = [];
  document.querySelectorAll(sel).forEach(e => {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (!r.width || !r.height || cs.visibility === 'hidden' || e.closest('svg,.hfv,.u2-off,[aria-hidden=true],legend') || cs.clipPath !== 'none' || ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) return;
    if (parseFloat(cs.fontSize) < 12) o.push('petit ' + e.textContent.trim().slice(0, 30) + ' ' + cs.fontSize);
    if (cs.display !== 'inline' && e.scrollWidth > e.clientWidth + 1) o.push('tronqué ' + e.textContent.trim().slice(0, 30) + ' ' + e.scrollWidth + '>' + e.clientWidth);
  });
  if (document.documentElement.scrollWidth > innerWidth + 1) o.push('page plus large que l’écran');
  return o;
}, sel);
const ZONES = { help: '#v-help *, #u2nav span', memo: '#v-help #helpHead *, #v-help #helpTabs *, #u2hl *, #u2nav span', sugg: '#v-sugg *, #u2act button, #u2nav span', plus: '#v-plus *, #u2nav span' };
/* les seules fiches propres à la nouvelle interface (elles décrivent des écrans qui n'existent qu'elle) : retirées de la comparaison, et d'elles seules */
const PROPRES = ['Courants : choisir la source', 'Stroming: de bron kiezen', 'Currents: choosing the source', 'Strömung: die Quelle wählen', 'Corrientes: elegir la fuente',
  'Météo du parcours : courant et marée', 'Weer langs de route: stroming en getij', 'Weather along the route: current and tide', 'Wetter entlang der Route: Strömung und Gezeiten', 'Meteo del recorrido: corriente y marea'];
const sans = l => l.filter(x => !PROPRES.some(t => x.includes(t)));
const textesFiches = async p => sans(await p.evaluate(() => hsIndex().map(u => u.k + '|' + u.title + '|' + u.text)));
const cartes = async p => sans(await p.evaluate(() => [...document.querySelectorAll('#helpBody details[data-fk]')].map(e => { const c = e.cloneNode(true); c.querySelectorAll('.hfav,.hfv,svg').forEach(x => x.remove()); return e.dataset.fk + '|' + c.textContent.replace(/\s+/g, ' ').trim(); })));

(async () => {
  const srv = await serve(), base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  console.log('Lot L15 : aide, suggestions, plus');

  console.log('Rien de tronqué, rien sous 12 px (quatre formats, fr et de)');
  for (const lang of ['fr', 'de']) for (const vp of FORMATS) {
    const p = await ouvre(b, base, vp, 2, lang), nom = lang + ' ' + vp.join('x');
    for (const v of ['help', 'memo', 'sugg', 'plus']) { await va(p, v); const d = await defauts(p, ZONES[v]); T_(nom + ' ' + v, d.length === 0, d); }
    T_(nom + ' : aucune erreur JS', p.errs.length === 0, p.errs);
    await p.close();
  }

  console.log('Textes des fiches identiques entre ancienne et nouvelle interface');
  for (const vp of [[390, 844], [1440, 900]]) {
    const a = await ouvre(b, base, vp, 1), n2 = await ouvre(b, base, vp, 2);
    await va(a, 'help'); await va(n2, 'help');
    const ta = await textesFiches(a), tn = await textesFiches(n2);
    T_(vp[0] + ' : ' + ta.length + ' fiches et rubriques mot pour mot', ta.length > 60 && JSON.stringify(ta) === JSON.stringify(tn), [ta.length, tn.length]);
    const fam = await a.evaluate(() => [...document.querySelectorAll('#helpBody [data-hg]')].map(e => e.dataset.hg));
    let diff = [], tot = 0;
    for (const g of fam) { const f = p => p.evaluate(g => { HGRP = g; renderHelp(); }, g); await f(a); await f(n2); const x = await cartes(a), y = await cartes(n2); tot += x.length; if (JSON.stringify(x) !== JSON.stringify(y)) diff.push(g); }
    T_(vp[0] + ' : ' + tot + ' fiches affichées identiques', fam.length >= 8 && tot > 40 && !diff.length, diff);
    await a.close(); await n2.close();
  }

  console.log('Téléphone : article ouvert, retour, recherche, favori');
  let p = await ouvre(b, base, [390, 844], 2); await va(p, 'help');
  T_('ni « Retour » ni titre répétés', await p.evaluate(() => !document.querySelector('#helpBack').offsetParent && !document.querySelector('#helpHead b').offsetParent));
  await p.click('#helpBody [data-hg="start"], #helpBody [data-hg]:nth-child(2)'); await pause(300);
  await p.click('#helpBody details.hfe summary', { position: { x: 80, y: 12 } }); await pause(300);
  T_('article ouvert, dessin présent', await p.evaluate(() => { const d = document.querySelector('#helpBody details.hfe[open]'); return !!d && !!d.querySelector('.hfv svg, .hfv img'); }));
  await p.click('#helpBody .hthback'); await pause(300);
  T_('retour aux familles', await p.evaluate(() => !!document.querySelector('#helpBody .hthg')));
  await p.fill('#helpQ', 'mouillage'); await pause(400);
  T_('recherche : résultats', (await p.$$('#helpBody [data-hk]')).length > 1);
  await p.click('#helpBody [data-hk]'); await pause(300);
  T_('résultat ouvert', await p.evaluate(() => !!document.querySelector('#helpBody .hhit')));
  await p.click('#helpTabs [data-hsback]'); await pause(300);
  T_('retour aux résultats', (await p.$$('#helpBody [data-hk]')).length > 1);
  await p.fill('#helpQ', ''); await pause(200);
  await va(p, 'memo'); await p.click('#helpSubs [data-rt="vhf"]'); await pause(300);
  await p.click('#helpBody .hfav'); await pause(200);
  const cle = await p.evaluate(() => (JSON.parse(localStorage.getItem('cfg')).helpFav || [])[0]);
  await p.click('#helpSubs [data-memo]'); await pause(200);
  T_('retour aux rubriques du mémento', (await p.$$('#helpSubs .memo-t')).length > 8);
  await p.reload(); await pause(1000); await va(p, 'help'); await p.click('#helpTabs [data-ht="fav"]'); await pause(300);
  T_('favori conservé après rechargement', !!cle && await p.evaluate(k => !!document.querySelector('#helpBody [data-hk="' + k + '"]'), cle), cle);
  await p.click('#helpBody [data-fav]'); await pause(300);
  T_('favori retiré', await p.evaluate(() => (JSON.parse(localStorage.getItem('cfg')).helpFav || []).length === 0));
  await p.close();

  console.log('Tablette et Mac : article à côté de la liste');
  for (const vp of [[800, 1280], [1440, 900]]) {
    p = await ouvre(b, base, vp, 2); await va(p, 'help');
    const cote = () => p.evaluate(() => { const l = document.querySelector('#u2hl').getBoundingClientRect(), c = document.querySelector('#helpBody').getBoundingClientRect(); return l.width >= 240 && c.width >= 360 && l.right <= c.left && Math.abs(l.top - c.top) < 2 && c.bottom <= innerHeight && l.bottom <= innerHeight; });
    const vus = () => p.evaluate(() => [...document.querySelectorAll('#helpBody details[data-fk]')].filter(e => e.offsetParent && e.open).map(e => e.dataset.fk));
    T_(vp[0] + ' : liste puis article', await cote());
    T_(vp[0] + ' : une fiche ouverte dès l’arrivée', (await vus()).length === 1);
    await p.click('#u2hl [data-hg]:not([aria-expanded=true])'); await pause(300);
    await p.click('#u2hl [data-u2k] >> nth=2'); await pause(300);
    const k = await p.getAttribute('#u2hl [data-u2k] >> nth=2', 'data-u2k');
    T_(vp[0] + ' : la fiche choisie s’affiche', JSON.stringify(await vus()) === JSON.stringify([k]), [k, await vus()]);
    await p.click('#helpBody details[data-fk][open] summary >> visible=true', { position: { x: 20, y: 10 } }); await pause(200);
    T_(vp[0] + ' : l’article reste ouvert', (await vus()).length === 1);
    await p.click('#helpBody details[data-fk][open] summary .hfav >> visible=true'); await pause(200);
    await p.click('#helpTabs [data-ht="fav"]'); await pause(400);
    T_(vp[0] + ' : favoris à gauche, article à droite', await cote() && JSON.stringify(await vus()) === JSON.stringify([k]), await vus());
    await p.click('#helpTabs [data-ht="help"]'); await pause(300);
    await p.fill('#helpQ', 'mouillage'); await pause(500);
    T_(vp[0] + ' : résultats à gauche, article à droite', await cote() && (await p.$$('#u2hl [data-hk]')).length > 1 && !!(await p.$('#helpBody .hhit')));
    T_(vp[0] + ' : le champ de recherche garde le curseur', await p.evaluate(() => document.activeElement.id === 'helpQ'));
    await p.fill('#helpQ', 'zzzzqq'); await pause(300);
    T_(vp[0] + ' : aucun résultat, message pleine largeur', await p.evaluate(() => !!document.querySelector('#helpBody #hsNone') && !document.querySelector('#u2hl').offsetParent));
    await p.fill('#helpQ', ''); await pause(200);
    await va(p, 'memo'); await p.click('#u2hl [data-rt="flag"]'); await pause(300);
    T_(vp[0] + ' : mémento, rubrique à gauche, contenu à droite', await cote() && (await p.$$('#helpBody .fg')).length > 10);
    T_(vp[0] + ' : aucune erreur JS', p.errs.length === 0, p.errs);
    await p.close();
  }

  console.log('Suggestions');
  for (const vp of FORMATS) {
    p = await ouvre(b, base, vp, 2); await va(p, 'sugg'); const nom = vp.join('x');
    const geo = await p.evaluate(() => { const t = document.querySelector('#sgText').getBoundingClientRect(), s = document.querySelector('#v-sugg').getBoundingClientRect(), m = document.querySelector('#u2act .u2-main').getBoundingClientRect(); return { w: t.width, s: s.width, h: t.height, bas: t.bottom, act: m.top, main: document.querySelectorAll('#u2act .u2-main').length }; });
    T_(nom + ' : zone de texte large', geo.w > geo.s * (vp[0] > vp[1] ? 0.45 : 0.9), geo);
    T_(nom + ' : zone de texte visible au-dessus de l’action', geo.bas <= geo.act && geo.h >= 90, geo);
    T_(nom + ' : une seule action principale', geo.main === 1, geo);
    await p.close();
  }
  p = await ouvre(b, base, [390, 844], 2); await va(p, 'sugg');
  let envois = []; p.context().on('request', r => { if (/norohe\.com\/feedback/.test(r.url())) envois.push(r.url()); });
  await p.fill('#sgText', 'court'); await p.click('#u2sgSend'); await pause(400);
  T_('message trop court : refusé, rien d’envoyé', !envois.length && (await p.textContent('#sgMsg')).length > 5);
  const msg = 'Brouillon de test du ';
  await p.fill('#sgText', msg); await p.click('#v-sugg .sgk label >> nth=1'); await pause(200);
  await va(p, 'live'); await va(p, 'sugg');
  T_('brouillon conservé après changement d’écran', (await p.inputValue('#sgText')) === msg);
  await p.reload(); await pause(1000); await va(p, 'sugg');
  T_('brouillon et type conservés après rechargement', (await p.inputValue('#sgText')) === msg && await p.isChecked('input[name=sgKind][value=idea]'));
  await p.click('#u2sgCopy'); await pause(200);
  T_('copier : le texte part au presse-papiers', (await p.evaluate(() => window.__copie)) === msg);
  p.once('dialog', d => d.dismiss()); await p.click('#u2sgClear'); await pause(300);
  T_('effacer annulé : brouillon intact', (await p.inputValue('#sgText')) === msg);
  await p.evaluate(() => document.querySelector('#sgSend').addEventListener('click', e => { window.__envoi = e.defaultPrevented ? '' : e.currentTarget.href; })); await p.click('#u2sgSend'); await pause(700);
  const lien = await p.evaluate(() => window.__envoi || '');
  T_('envoyer : le formulaire est demandé avec le message', envois.length >= 1 && decodeURIComponent(lien).includes(msg), [envois, lien]);
  T_('envoyer : brouillon gardé', (await p.inputValue('#sgText')) === msg);
  await p.bringToFront(); p.once('dialog', d => d.accept()); await p.click('#u2sgClear'); await pause(300);
  T_('effacer confirmé : brouillon vidé, boutons désactivés', (await p.inputValue('#sgText')) === '' && await p.isDisabled('#u2sgClear') && await p.isDisabled('#u2sgCopy'));
  T_('aucune erreur JS', p.errs.length === 0, p.errs);
  await p.close();

  console.log('Plus');
  for (const vp of FORMATS) {
    p = await ouvre(b, base, vp, 2); await va(p, 'plus');
    const g = await p.$$eval('#v-plus .u2-tile', l => { const r = l.map(e => e.getBoundingClientRect()), d = r[r.length - 1].top, x = r.filter(a => Math.abs(a.top - d) < 2); return { n: l.length, h: Math.min(...r.map(a => a.height)), plein: Math.abs(x[x.length - 1].right - Math.max(...r.map(a => a.right))) < 2, bas: r[r.length - 1].bottom, vh: innerHeight }; });
    T_(vp.join('x') + ' : 16 tuiles, dernière ligne pleine, visibles', g.n === 16 && g.h >= 44 && g.plein && g.bas <= g.vh, g);
    await p.close();
  }
  p = await ouvre(b, base, [390, 844], 2);
  for (const k of TUILES) {
    await va(p, 'plus'); await p.click('#v-plus .u2-tile[data-u2v="' + k + '"]'); await pause(250);
    const v = await p.evaluate(() => (document.querySelector('section.on') || {}).id || ''), a = k === 'memo' ? 'v-help' : 'v-' + k;
    T_('tuile ' + k + ' ouvre ' + a, v === a, v);
  }
  await p.close();

  console.log('Retour à l’interface actuelle');
  p = await ouvre(b, base, [1440, 900], 1); await va(p, 'help');
  T_('ancienne interface : ni classe u2 ni navigation ajoutée, libellés d’origine', await p.evaluate(() => !document.documentElement.classList.contains('u2') && !document.querySelector('#u2hl') && !!document.querySelector('#helpBack').offsetParent && document.querySelector('#helpTabs [data-ht=help]').textContent === 'Fonctionnalités'));
  await p.close();

  await b.close(); srv.close();
  console.log(ko ? ko + ' ÉCHEC(S) sur ' + n : n + ' vérifications réussies');
  process.exit(ko ? 1 : 0);
})().catch(e => { console.log('✗ ÉCHEC ' + e); process.exit(1); });
