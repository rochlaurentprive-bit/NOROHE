'use strict';
/* Réglages à onglets (nouvelle interface) : les mêmes réglages dans les mêmes onglets dans les 12 langues, au chargement et après
   changement de langue sans recharger. Le découpage suit les éléments de la page, jamais les titres. Sans réseau.
   NODE_PATH=$(npm root -g) node test/ui2-reglages-langues.js */
const assert = require('assert'), path = require('path');
const { serve, launch, ouvrir } = require('../tools/i18n/parcours');
const GROUPES = ['map', 'ais', 'anchor', 'watch'], LANGUES = ['fr', 'nl', 'en', 'de', 'es', 'da', 'sv', 'nb', 'fi', 'it', 'el', 'pt'];

/* pour chaque onglet d'un groupe ouvert : les identifiants des champs montrés */
async function onglets(P, g) {
  await P.evaluate(g => { const b = document.querySelector('#u14list [data-g="' + g + '"]'); b.click(); }, g); await P.attendre(500);
  const n = await P.evaluate(g => document.querySelectorAll('#v-set details[data-g="' + g + '"] .u14-seg button').length, g), r = [];
  for (let i = 0; i < n; i++) {
    await P.evaluate(([g, i]) => document.querySelectorAll('#v-set details[data-g="' + g + '"] .u14-seg button')[i].click(), [g, i]); await P.attendre(300);
    r.push(await P.evaluate(g => [...document.querySelectorAll('#v-set details[data-g="' + g + '"] .sgb > :not(.u14-seg,.u14-voir,.u2-voir,.u14-off)')].flatMap(e => [e, ...e.querySelectorAll('[id]')]).filter(e => e.matches('input,select,textarea') && e.id).map(e => e.id).join(' '), g));
  }
  await P.evaluate(g => { const b = document.querySelector('#v-set details[data-g="' + g + '"] .u14-seg button'); b && b.click(); }, g);
  return r;
}
(async () => {
  const b = await launch(), { srv, url } = await serve(path.join(__dirname, '..', 'www')); let n = 0;
  for (const [width, height] of [[390, 844], [800, 1280], [1440, 900]]) {
    let ref = null;
    for (const lang of LANGUES) {
      const P = await ouvrir(b, url + 'index.html?ui=2', lang, { cfg: { boat: 'Albatros' }, width, height });
      const lire = async () => { const r = {}; for (const g of GROUPES) { if (width === 390) await P.evaluate(() => { document.querySelectorAll('#v-set>details.sg').forEach(d => d.open = false); }); await P.attendre(200); r[g] = await onglets(P, g); } return r; };
      await P.evaluate(() => U2.go('set')); await P.attendre(900);
      const vu = await lire();
      if (!ref) { ref = vu; assert(ref.watch.length === 2 && /sDepAsk/.test(ref.watch[1]) && !/sDepAsk/.test(ref.watch[0]), JSON.stringify(ref.watch)); }
      assert.deepStrictEqual(vu, ref, lang + ' ' + width);
      if (lang === 'fr') for (const autre of ['de', 'es', 'nl']) { await P.evaluate(l => I18N.setLang(l), autre); await P.attendre(900); assert.deepStrictEqual(await lire(), ref, 'fr puis ' + autre + ' ' + width); }
      assert.deepStrictEqual(P.errs, []); await P.context().close();
    }
    n++; console.log('  ✓ ' + width + '×' + height + ' : mêmes onglets dans les 12 langues et après changement de langue (' + GROUPES.map(g => g + ' ' + ref[g].length).join(', ') + ')');
  }
  await b.close(); srv.close(); console.log(n + ' formats vérifiés');
})().catch(e => { console.error('ÉCHEC : ' + e.message.slice(0, 1500)); process.exit(1); });
