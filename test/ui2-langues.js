'use strict';
/* Nouvelle interface, format téléphone : aucun texte français restant et rien de coupé en allemand, finnois, grec et néerlandais.
   NODE_PATH=$(npm root -g) node test/ui2-langues.js            (LANGUES=de,it …  VUES=map,wx …)
   VUS=/tmp/vus.json : écrit les textes français restés à l'écran, à donner à « manquants.js liste --vus ».
   Chaque écran est parcouru puis chaque commande visible est actionnée (volets, menus, onglets), dans le même ordre en français et dans la langue. */
const fs = require('fs'), path = require('path');
const { serve, launch, ouvrir, RELEVE } = require('../tools/i18n/parcours'), L = require('../tools/i18n/lib');
const VUES = process.env.VUES ? process.env.VUES.split(',') : ['live', 'boards', 'map', 'route', 'radar', 'pilot', 'wx', 'energy', 'climat', 'trips', 'notes', 'stats', 'mnv', 'help', 'docs', 'formal', 'vhf', 'sugg', 'set', 'plus'];
const LANGS = (process.env.LANGUES || 'de,fi,el,nl').split(',');
const [LARG, HAUT] = (process.env.TAILLE || '390x844').split('x').map(Number);   // TAILLE=800x1280 : tablette
/* Noms propres et données de démonstration : identiques dans toutes les langues. */
const PROPRES = /NOROHE|SÉCURITÉ|MAYDAY|PAN PAN|Albatros|Victron|Raymarine|OpenStreetMap|OpenSeaMap|EMODnet|Open-Meteo|Windy|Signal K|Français/g;
const FRANCAIS = /[àâçéèêëîïôùûœ]|(^|[\s’'(])(de|du|des|le|la|les|un|une|et|ou|sur|avec|pour|dans|ta|ton|tes|au|aux|pas|voir|tout|aucun[e]?)([\s’').,:]|$)/i;

/* Textes affichés (pas seulement présents dans la page) et textes coupés. */
const ETAT = () => {
  try { I18N.sync(); } catch (e) {}
  const vis = e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && (() => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.right > 0 && r.left < innerWidth; })();
  const textes = new Set(), coupes = new Set(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { const e = n.parentElement, t = n.data.replace(/\s+/g, ' ').trim(); if (t && !e.closest('script,style,[data-notr-test],.leaflet-marker-pane') && vis(e)) textes.add(t); }
  for (const e of document.querySelectorAll('[placeholder],[aria-label],[title]')) if (vis(e)) for (const a of ['placeholder', 'aria-label', 'title']) { const t = (e.getAttribute(a) || '').replace(/\s+/g, ' ').trim(); if (t) textes.add(t); }
  for (const e of document.querySelectorAll('button,[role=tab],[role=button],summary,label,h1,h2,h3,h4,b,span,small,a')) {
    const t = e.textContent.replace(/\s+/g, ' ').trim(); if (!t || t.length > 60 || !vis(e) || e.closest('.leaflet-container')) continue;
    const s = getComputedStyle(e), r = e.getBoundingClientRect(), nom = (e.id || e.className || e.tagName) + '';
    if (e.clientWidth && e.scrollWidth > e.clientWidth + 1 && (s.overflowX !== 'visible' || /^(BUTTON)$/.test(e.tagName) || e.getAttribute('role') === 'tab')) coupes.add(nom + ' « ' + t + ' »');
    let p = e.parentElement; while (p && p !== document.body && !/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) p = p.parentElement;
    if (r.right > innerWidth + 1 && !(p && p !== document.body && /auto|scroll/.test(getComputedStyle(p).overflowX))) coupes.add('hors écran ' + nom + ' « ' + t + ' »');
  }
  return { textes: [...textes], coupes: [...coupes] };
};
/* Commandes à actionner : tout sauf l'homme à la mer, le changement de langue ou d'interface, les fichiers et les liens externes. */
const CMDS = 'button,summary,[role=button],[role=tab],[role=switch]';
const marquer = P => P.evaluate(sel => {
  let i = 0;
  for (const e of document.querySelectorAll('[data-t-i]')) e.removeAttribute('data-t-i');
  for (const e of document.querySelectorAll(sel)) {
    if (!e.checkVisibility() || e.disabled || e.closest('.u2-mob,#mobBtn,#mobModal,nav,#u2nav,#lgModal,#sLangBtn,.leaflet-container,[data-u2v="set"]')) continue;
    if (/mob|sLang|reset|import|export|share|print|scan|upload|theme/i.test(e.id + ' ' + e.className)) continue;
    e.setAttribute('data-t-i', i++);
  }
  return i;
}, CMDS);

async function visite(b, url, lang) {
  const ecrans = {}, file = [...VUES];
  const une = async v => {
    const P = await ouvrir(b, url + 'index.html?ui=2', lang, { cfg: { boat: 'Albatros', look: 'relief' }, width: LARG, height: HAUT });
    P.on('dialog', d => d.dismiss().catch(() => {})); await P.evaluate(() => { window.open = () => null; });
    const aller = async () => { await P.evaluate(v => { try { window.U2 && U2.go ? U2.go(v) : go(v); } catch (e) { go(v); } }, v); await P.attendre(900); };
    const releve = async nom => { ecrans[nom] = await P.evaluate(ETAT); };
    await aller(); await releve(v);
    await P.evaluate(() => document.querySelectorAll('section.on details').forEach(d => d.open = true)); await P.attendre(300); await releve(v + ' (déplié)');
    await aller();
    const n = await marquer(P);
    for (let i = 0; i < Math.min(n, 30); i++) {
      try {
        const e = await P.$(`[data-t-i="${i}"]`); if (!e) continue;
        await e.evaluate(x => x.click()); await P.attendre(450); await releve(v + ' › ' + i);
        await P.keyboard.press('Escape'); await aller(); await marquer(P);
      } catch (x) { if (/closed|destroyed/i.test(x.message)) break; }
    }
    if (P.errs.length) ecrans[v + ' erreurs'] = { textes: [], coupes: [], errs: P.errs.slice(0, 3) };
    await P.context().close();
  };
  await Promise.all(Array.from({ length: +(process.env.PARALLELE || 4) }, async () => { for (let v; (v = file.shift());) await une(v); }));
  return ecrans;
}

(async () => {
  const b = await launch(), { srv, url } = await serve(path.join(__dirname, '..', 'www')), cat = L.catalogue(), vus = new Set(); let ko = 0;
  const fr = await visite(b, url, 'fr'), frT = new Set(Object.values(fr).flatMap(x => x.textes)), frC = new Set(Object.values(fr).flatMap(x => x.coupes.map(c => c.split(' « ')[0])));
  console.log(`français : ${Object.keys(fr).length} états, ${frT.size} textes`);
  for (const l of LANGS) {
    const trad = L.AJOUT.includes(l) ? L.lireTrad(l) : null, pareil = new Set(cat.filter(e => (trad ? trad.get(e.id) : e[l]) === e.fr).map(e => e.fr));
    const R = await visite(b, url, l), reste = new Map(), coupes = new Map(), errs = [];
    for (const [nom, x] of Object.entries(R)) {
      for (const t of x.textes) { const u = t.replace(PROPRES, '').trim(); if (!pareil.has(t) && frT.has(t) && /\p{L}{3}/u.test(u) && FRANCAIS.test(u) && !reste.has(t)) reste.set(t, nom); }
      for (const c of x.coupes) if (!frC.has(c.split(' « ')[0]) && !coupes.has(c)) coupes.set(c, nom);
      if (x.errs) errs.push(nom + ' ' + x.errs[0]);
    }
    console.log(`${l} : ${Object.keys(R).length} états, ${reste.size} texte(s) français, ${coupes.size} coupé(s), ${errs.length} erreur(s)`);
    for (const [t, n] of reste) { console.log(`   français [${n}] ${t}`); vus.add(t); }
    for (const [c, n] of coupes) console.log(`   coupé [${n}] ${c}`);
    errs.forEach(e => console.log('   erreur ' + e));
    ko += reste.size + coupes.size + errs.length;
  }
  if (process.env.VUS) fs.writeFileSync(process.env.VUS, JSON.stringify([...vus]));
  await b.close(); srv.close(); console.log(ko ? `ÉCHEC : ${ko} défaut(s)` : 'OK : aucun texte français, rien de coupé'); process.exit(ko ? 1 : 0);
})();
