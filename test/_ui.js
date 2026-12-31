'use strict';
/* Tests d'origine joués dans les deux interfaces. UI=2 node test/<nom>.js impose la nouvelle (paramètre d'adresse ?ui=2), UI=1 l'ancienne ; sans rien, l'interface par défaut de l'application.
   montre(P, sel) fait le geste de l'utilisateur qui amène une commande à l'écran quand la nouvelle interface l'a rangée dans un menu ou un volet ; range(P) referme le volet.
   mouillage(P) touche le bouton d'ancre de la carte, là où il se trouve. Dans l'ancienne interface, montre et range ne font rien. */
const UI = process.env.UI || '', pause = ms => new Promise(r => setTimeout(r, ms));
if (UI) {
  const { chromium } = require('playwright'), lance = chromium.launch.bind(chromium);
  const avec = u => { if (!/^(http|file)/.test(u) || /[?&]ui=/.test(u)) return u; const x = new URL(u); if (x.pathname === '/') x.pathname = '/index.html'; x.searchParams.set('ui', UI); return x.href; };
  const page = p => { const g = p.goto.bind(p); p.goto = async (u, o) => { const r = await g(avec(u), o); if (/^(http|file)/.test(u) && !dit) { dit = true; console.log('  · interface jouée : ' + (await neuve(p) ? 'nouvelle' : 'ancienne')); } return r; }; return p; };
  let dit = false;
  chromium.launch = async o => { const b = await lance(o), nc = b.newContext.bind(b); b.newContext = async a => { const c = await nc(a), np = c.newPage.bind(c); c.newPage = async () => page(await np()); return c; }; return b; };
}
const neuve = P => P.evaluate(() => !!(window.U2 && U2.on));
const montre = async (P, sel) => {
  if (!await neuve(P)) return;
  if (/^#apB(Test|Log|As)$/.test(sel)) { if (!await P.evaluate(() => document.querySelector('#v-pilot .aphd').classList.contains('u2open'))) { await P.click('#v-pilot .u2ap-more'); await pause(200); } }
  else if (/^#rdCtl/.test(sel) && await P.evaluate(() => document.documentElement.classList.contains('u2-tel')) && !await P.locator('.u2-sheet #rdCtl').count()) { await P.click('.u2rd-row'); await pause(600); }
};
const range = async P => { const x = P.locator('.u2-sheet .u2-sh-x'); if (await neuve(P) && await x.count() && await x.first().isVisible()) { await x.first().click(); await pause(500); } };
const mouillage = async P => P.click(await neuve(P) ? '#u2cmd [data-c=mouillage]' : '#mAnc');
module.exports = { UI, neuve, montre, range, mouillage };
