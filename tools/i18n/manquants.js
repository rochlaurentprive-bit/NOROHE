#!/usr/bin/env node
'use strict';
/* Textes de la nouvelle interface : ce qui manque, et injection d'un fichier de traductions. Mode d'emploi : docs/ui2/TRADUIRE.md
   NODE_PATH=$(npm root -g) node tools/i18n/manquants.js liste [--sortie manquants.jsonl] [--vus vus.json]
   NODE_PATH=$(npm root -g) node tools/i18n/manquants.js injecter traductions.jsonl */
const fs = require('fs'), path = require('path'), ts = require('typescript'), L = require('./lib'), O = require('./i18n');
const DOCS = path.join(L.RACINE, 'docs', 'ui2'), LANGS = ['nl', 'en', 'de', 'es', ...L.AJOUT], FIN_SEC = '@@REFONTE-RAW-END';
const [, , cmd, ...args] = process.argv, val = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const lettres = s => /\p{L}{2}/u.test(s);

/* Candidats : docs/ui2/textes-*.txt, les textes passés à tr() dans les blocs @@U2-…, et (option --vus) les textes relevés à l'écran. */
function candidats(html) {
  const c = new Map(), add = (s, d) => { s = s.trim(); if (s && lettres(s) && !c.has(s)) c.set(s, d); };
  for (const f of fs.readdirSync(DOCS).filter(f => /^textes-.*\.txt$/.test(f)).sort()) for (const l of fs.readFileSync(path.join(DOCS, f), 'utf8').split('\n')) if (!l.startsWith('#')) add(l, f);
  const debut = html.indexOf('<!-- @@U2-');
  for (const sc of L.scripts(html)) {
    if (sc.debut < debut) continue;
    const sf = ts.createSourceFile('x.js', sc.code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const chaines = n => { if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) add(n.text, 'tr()'); else if (ts.isConditionalExpression(n)) { chaines(n.whenTrue); chaines(n.whenFalse); } else if (ts.isParenthesizedExpression(n)) chaines(n.expression); else if (ts.isBinaryExpression(n) && n.operatorToken.kind !== ts.SyntaxKind.PlusToken) { chaines(n.left); chaines(n.right); } };
    const visite = n => { if (ts.isCallExpression(n) && /^(tr|I18N\.tr)$/.test(n.expression.getText(sf)) && n.arguments[0]) chaines(n.arguments[0]); ts.forEachChild(n, visite); };
    visite(sf);
  }
  if (val('vus')) for (const s of JSON.parse(fs.readFileSync(val('vus'), 'utf8'))) add(s, 'écran');
  return c;
}

/* Ce que tr() sait traduire : ligne exacte de la table RAW, motif RAW à trous {1}, ou morceaux séparés par « · » tous connus. */
function couverture(html) {
  const ex = new Map(), pat = [];
  for (const e of L.raw(html).lignes) { if (ex.has(e.fr)) continue; ex.set(e.fr, e); if (/\{\d\}/.test(e.fr)) pat.push([new RegExp('^' + e.fr.split(/\{\d\}/).map(x => x.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&')).join('(.+?)') + '$'), e, e.fr.length]); }
  pat.sort((a, b) => b[2] - a[2]);
  /* motifs = false : texte écrit dans le code ou dans textes-*.txt ; seul un motif exact compte, sinon « À bâbord » passerait pour « {1} bâbord ». */
  const trouve = (s, d = 0, motifs = true) => { if (ex.has(s)) return [ex.get(s)]; if (d < 2 && s.includes(' · ')) { const r = s.split(' · ').map(x => trouve(x.trim(), d + 1, motifs)); if (r.every(x => x || true) && r.some(Boolean)) { const reste = s.split(' · ').filter((x, i) => !r[i] && /\p{L}{4}/u.test(x)); if (!reste.length) return r.filter(Boolean).flat(); } }
    if (motifs) for (const [re, e] of pat) if (re.test(s)) return [e]; return null; };
  return trouve;
}

function manquants() {
  const html = L.lire(), cat = L.catalogue(html), trouve = couverture(html), parFr = new Map(), trad = Object.fromEntries(L.AJOUT.map(l => [l, L.lireTrad(l)])), out = [];
  for (const e of cat) { if (!parFr.has(e.fr)) parFr.set(e.fr, []); parFr.get(e.fr).push(e); }
  for (const [s, d] of candidats(html)) {
    if (/^(SÉCURITÉ|MAYDAY|PAN PAN)$/.test(s)) continue;   // mots de procédure radio : jamais traduits
    const t = trouve(s, 0, d === 'écran'), tup = parFr.get(s) || [], o = { fr: s, origine: d };
    if (!t) { // tr() ne le connaît pas. Un tuple du code peut l'afficher : on propose ses traductions, à reprendre telles quelles.
      if (tup.length) { o.tuple = tup.map(e => ({ nl: e.nl, en: e.en, de: e.de, es: e.es })); }
      o.manque = LANGS.filter(l => !(tup.length && L.AJOUT.includes(l) && tup.every(e => trad[l].has(e.id))));
    } else {
      const ids = t.flatMap(e => (parFr.get(e.fr) || []).filter(x => x.en === e.en));
      o.manque = L.AJOUT.filter(l => ids.some(e => O.regle(e) !== 'radio' && !trad[l].has(e.id))); o.en = t[0].en;
    }
    if (o.manque.length) out.push(o);
  }
  // et tout texte du catalogue (tuples des modules compris) sans traduction dans l'une des sept langues
  const vus = new Set(out.map(o => o.fr));
  for (const e of cat) { if (O.regle(e) === 'radio' || vus.has(e.fr)) continue; const m = L.AJOUT.filter(l => !trad[l].has(e.id)); if (m.length) out.push({ fr: e.fr, origine: 'catalogue', en: e.en, nl: e.nl, de: e.de, es: e.es, manque: m }); }
  return out;
}

/* Fichier : une ligne JSON par texte, {"fr":"…","nl":"…","en":"…","de":"…","es":"…","da":"…",…}. N'écrase jamais une traduction existante. */
function injecter(fichier) {
  const lignes = fs.readFileSync(fichier, 'utf8').split('\n').filter(x => x.trim()).map(x => JSON.parse(x));
  let html = L.lire(); const trouve = couverture(html), neuves = [], refus = [], vu = new Set();
  const cat0 = L.catalogue(html), avant = Object.fromEntries(L.AJOUT.map(l => { const t = L.lireTrad(l); return [l, new Map(cat0.filter(e => t.has(e.id)).map(e => [e.fr + '\u0001' + e.en, t.get(e.id)]))]; }));
  for (const o of lignes) {
    if (vu.has(o.fr)) continue; vu.add(o.fr);
    if (L.raw(html).lignes.some(e => e.fr === o.fr)) continue;
    if (!o.nl && !o.en) continue;
    const q = [o.fr, o.nl, o.en, o.de, o.es];
    if (q.some(x => typeof x !== 'string' || !x.trim() || /[|`\n]|\$\{|<\/script/.test(x))) { refus.push(o.fr + ' : colonne vide ou caractère interdit'); continue; }
    const j = L.jetons(o.fr).join(' '); if (q.some(x => L.jetons(x).join(' ') !== j)) { refus.push(o.fr + ' : variables ou balises différentes'); continue; }
    const tup = cat0.filter(e => e.fr === o.fr);
    if (tup.length && !tup.some(e => e.en === o.en) && !o.autre_sens) { refus.push(o.fr + ' : déjà dans un tuple avec un autre anglais (« ' + tup[0].en + ' ») ; reprendre ses traductions, ou ajouter "autre_sens":true si le sens diffère'); continue; }
    neuves.push(q.join('|').replace(/\\/g, '\\\\'));
  }
  if (neuves.length) {
    if (!html.includes(FIN_SEC)) { const f = L.raw(html).fin; html = html.slice(0, f) + '@@REFONTE-RAW-START\n' + FIN_SEC + '\n' + html.slice(f); }
    html = html.replace(FIN_SEC, () => neuves.join('\n') + '\n' + FIN_SEC); fs.writeFileSync(L.HTML, html);
  }
  const cat = L.catalogue(html), parFr = new Map();
  for (const e of cat) { if (!parFr.has(e.fr)) parFr.set(e.fr, []); parFr.get(e.fr).push(e); }
  const compte = { 'nl, en, de, es': neuves.length };
  for (const l of L.AJOUT) {
    const trad = L.lireTrad(l); let n = 0;
    // un texte devenu « à double sens » change de clé : sa traduction existante est reprise à l'identique sous la nouvelle
    for (const e of cat) if (!trad.has(e.id) && avant[l].has(e.fr + '\u0001' + e.en)) { trad.set(e.id, avant[l].get(e.fr + '\u0001' + e.en)); n++; }
    for (const o of lignes) {
      if (!o[l]) continue;
      const es = parFr.get(o.fr) || [], e = es.find(x => x.en === o.en) || (es.length === 1 ? es[0] : null);
      if (!e) { refus.push(l + ' ' + o.fr + ' : texte absent du catalogue'); continue; }
      if (trad.has(e.id)) continue;
      const c = O.controle(e, o[l], l);
      if (c.err.length) { refus.push(l + ' ' + o.fr + ' : ' + c.err.join(' ; ')); continue; }
      if (c.avert.length) console.log('avert. ' + l + ' « ' + o.fr + ' » -> « ' + o[l] + ' » : ' + c.avert.join(' ; '));
      trad.set(e.id, o[l]); n++;
    }
    if (n) L.ecrireTrad(l, trad, cat); compte[l] = n;
  }
  const neuf = O.blocs(L.lire(), L.catalogue()); fs.writeFileSync(L.HTML, neuf);
  console.log('ajoutées : ' + JSON.stringify(compte)); refus.forEach(r => console.log('REFUS ' + r)); if (refus.length) process.exitCode = 1;
}

module.exports = { candidats, couverture, manquants };
if (require.main === module) {
  if (cmd === 'liste') { const m = manquants(), f = val('sortie'); if (f) fs.writeFileSync(f, m.map(x => JSON.stringify(x)).join('\n') + '\n'); else m.forEach(x => console.log(JSON.stringify(x)));
    console.log(m.length + ' texte(s) incomplet(s) sur ' + candidats(L.lire()).size + ' candidats ; par langue : ' + LANGS.map(l => l + ' ' + m.filter(x => x.manque.includes(l)).length).join(', ')); }
  else if (cmd === 'injecter' && args[0]) injecter(args[0]);
  else { console.log('usage : manquants.js liste [--sortie f] [--vus v.json] | injecter f.jsonl'); process.exit(2); }
}
