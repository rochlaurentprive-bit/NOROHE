'use strict';
/* Coupe Internet dans le navigateur des tests : seules les adresses locales répondent. Un test ne doit dépendre ni du réseau,
   ni de ce que répondent aujourd'hui les vrais services (profondeurs EMODnet, balisage OpenStreetMap, météo) ; ce dont il a besoin, il le simule (page.route, serveur local).
   Usage : require('./_hors-ligne') en tête d'un test, ou node -r ./test/_hors-ligne.js test/<nom>.js (scripts/suite.sh le fait pour tous). */
const COUPE = ['--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=127.0.0.1;localhost;[::1]'];
let pw = null; try { pw = require('playwright'); } catch (e) {}
if (pw && !pw.chromium._horsLigne) {
  pw.chromium._horsLigne = true;
  const avec = o => { o = o || {}; const a = o.args || []; return o.proxy || a.some(x => /^--proxy-server/.test(x)) ? o : { ...o, args: [...a, ...COUPE] }; };
  const l = pw.chromium.launch.bind(pw.chromium), lp = pw.chromium.launchPersistentContext.bind(pw.chromium);
  pw.chromium.launch = o => l(avec(o)); pw.chromium.launchPersistentContext = (d, o) => lp(d, avec(o));
}

/* Depuis la 5.0, la nouvelle interface est celle par défaut. Les tests écrits pour l'interface d'origine (tous ceux dont le nom ne commence pas par « ui2 »)
   continuent de la vérifier : chez eux, un réglage « ui » absent vaut l'interface d'origine, sauf avec la variable UI=2. */
const NOM = require('path').basename(process.argv[1] || '');
if (pw && !/^(ui2|sauvegarde-complete|import-erreurs)/.test(NOM) && process.env.UI !== '2' && !pw.chromium._uiOrigine) {
  pw.chromium._uiOrigine = true;
  /* réglage absent = interface d'origine ; l'adresse n'est pas touchée (plusieurs petits serveurs de test n'acceptent pas « ? ») */
  const DEFAUT = () => { const g = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { const v = g.call(this, k); if (k !== 'cfg' || this !== localStorage) return v; if (v === null) return document.scripts.length ? '{"ui":"1"}' : null; /* avant la page : les préparations des tests doivent voir un stockage vide */ try { const c = JSON.parse(v); if (c && typeof c === 'object' && !Array.isArray(c) && c.ui == null) { c.ui = '1'; return JSON.stringify(c); } } catch (e) {} return v; }; };
  const contexte = async c => { if (c._uiO) return c; c._uiO = true; await c.addInitScript(DEFAUT); return c; };
  const nav = b => { const n = b.newContext.bind(b), q = b.newPage.bind(b); b.newContext = async o => contexte(await n(o)); b.newPage = async o => { const p = await q(o); await p.addInitScript(DEFAUT); return p; }; return b; };
  const l2 = pw.chromium.launch, lp2 = pw.chromium.launchPersistentContext;
  pw.chromium.launch = async o => nav(await l2(o)); pw.chromium.launchPersistentContext = async (d, o) => contexte(await lp2(d, o));
}
