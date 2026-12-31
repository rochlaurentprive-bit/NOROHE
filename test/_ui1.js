'use strict';
/* la nouvelle interface est le défaut depuis la 5.0. Les tests écrits pour l'ancienne la demandent ici, sans changer un seul de leurs contrôles :
   chaque page ouverte lit « ui: '1' » dans ses réglages tant que rien n'y est choisi. Un essai qui ouvre ?ui=2, ou qui pose cfg.ui, garde son choix.
   À charger avant d'ouvrir le navigateur : require('./_ui1'). Les tests de la nouvelle interface (ui2-*.js) ne s'en servent pas, sauf par _dh.js. */
let pw = null; try { pw = require('playwright') } catch (e) { }
const init = () => { const g = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { const v = g.call(this, k); if (k !== 'cfg' || this !== window.localStorage || (v == null && !document.head)) return v;   // sans réglage, un test qui prépare la page voit bien « rien »
  try { const c = v ? JSON.parse(v) : {}; if (c && typeof c === 'object' && !Array.isArray(c) && !c.ui) return JSON.stringify({ ...c, ui: '1' }) } catch (e) { } return v } };
if (pw && !pw.chromium._ui1) {
  const lance = pw.chromium.launch.bind(pw.chromium); pw.chromium._ui1 = true;
  pw.chromium.launch = async (...a) => { const b = await lance(...a), nc = b.newContext.bind(b); b.newContext = async (...o) => { const c = await nc(...o); await c.addInitScript(init); return c };
    b.newPage = async (...o) => { const c = await b.newContext(...o), p = await c.newPage(); p.once('close', () => c.close().catch(() => { })); return p }; return b };
}
