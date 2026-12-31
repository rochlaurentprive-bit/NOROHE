'use strict';
/* Documents et Manœuvres sous la nouvelle interface. Quatre formats ; chaque commande est actionnée.
   Usage : NODE_PATH=/opt/npm-tools/node_modules node test/ui2-docs-mnv.js  (PLANCHE=1 : planche des pictogrammes, SHOTS=dossier : captures) */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const WWW = path.join(__dirname, '..', 'www'), SHOTS = process.env.SHOTS;
const serve = r => { const u = new URL(r.request().url()), f = path.join(WWW, decodeURIComponent(u.pathname)); return u.hostname === 'norohe.test' && f.startsWith(WWW) && fs.existsSync(f) ? r.fulfill({ path: f }) : r.abort(); };
let nok = 0, ko = 0;
const t = (c, m) => { if (c) nok++; else { ko++; console.log('ECHEC : ' + m); } };
const FMT = [['tel', 390, 844], ['paysage', 844, 390], ['tab', 800, 1280], ['large', 1440, 900]];
async function mk(b, w, h, ui) {
  const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', acceptDownloads: true });
  await c.addInitScript(() => { if (!localStorage.getItem('cfg')) { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); } });
  await c.route(/^https?:/, serve);
  const p = await c.newPage(), errs = [], dl = [], dlg = { n: 0, yes: true, msg: [] };
  p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => { dlg.n++; dlg.msg.push(d.message()); dlg.yes ? d.accept() : d.dismiss(); });
  p.on('download', d => dl.push(d.suggestedFilename()));
  await p.goto('http://norohe.test/index.html' + (ui ? '?ui=2' : '?ui=1')); await p.waitForTimeout(1500);
  return { c, p, errs, dl, dlg };
}
const wait = (p, n) => p.waitForTimeout(n || 400);
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: SHOTS + '/' + n + '.png' }); };
const seed = p => p.evaluate(async () => {
  const cv = document.createElement('canvas'); cv.width = 600; cv.height = 840; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 840); g.fillStyle = '#0A1D2E'; g.fillRect(0, 0, 600, 90); for (let y = 160; y < 700; y += 40) g.fillRect(40, y, 480, 8);
  const f = new File([await new Promise(r => cv.toBlob(r, 'image/png'))], 'a.png', { type: 'image/png' });
  const img = () => DOCS.pageFromFile(f), pdf = () => DOCS.pageFromFile(new File([new Blob(['%PDF-1.4\n%%EOF'])], 'n.pdf', { type: 'application/pdf' }));
  const d = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), put = (id, title, cat, exp, pages) => DOCS.put({ id, title, cat, kind: '', who: '', num: 'EX-' + id, issued: '2024-03-01', expires: exp, notes: '', created: Date.now(), pages });
  await put('a', 'Assurance du bateau', 'boat', d(63), [await img(), await img()]);
  await put('r', 'Révision du radeau de survie', 'safety', d(-12), [await pdf()]);
  await put('l', 'Licence radio de la station', 'boat', d(500), []);
  await DOCS.refreshList(); DOCS.paint();
});
/* rien qui sorte de l'écran, rien sous 44 px ni sous 12 px */
const audit = (p, sel) => p.evaluate(sel => {
  const vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden', out = [], small = [], font = [], cut = [];
  for (const root of document.querySelectorAll(sel)) for (const e of [root, ...root.querySelectorAll('*')]) {
    if (!vis(e) || e.getBoundingClientRect().width <= 2 || e.closest('svg') && e.tagName !== 'svg') continue; const r = e.getBoundingClientRect(), id = (e.id || e.className.baseVal === undefined && e.className || e.tagName) + '';
    if ((r.right > innerWidth + 1 || r.left < -1) && !e.closest('.dcats')) out.push(id);
    if (e.matches('button,select,input:not([type=checkbox]),summary') && (r.height < 43.5 || r.width < 43.5)) small.push(id + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
    const txt = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (txt && parseFloat(getComputedStyle(e).fontSize) < 11.9) font.push(id + ' ' + e.textContent.trim().slice(0, 20));
    if (txt && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'hidden' && e.clientWidth) cut.push(id + ' ' + e.textContent.trim().slice(0, 20));
  }
  return { out: out.slice(0, 4), small: small.slice(0, 5), font: font.slice(0, 4), cut: cut.slice(0, 4) };
}, sel);
const net = a => !a.out.length && !a.small.length && !a.font.length && !a.cut.length;

async function docs(b, fmt, w, h) {
  const { c, p, errs, dl, dlg } = await mk(b, w, h, true), F = fmt + ' docs : ', panneau = fmt === 'tab' || fmt === 'large';
  const act = () => p.locator('#u2act button');
  const det = panneau ? '#dcDet' : '.mbm.u2dm';
  await p.evaluate(() => go('docs')); await wait(p, 900);
  t(await act().count() === 2 && await p.locator('#u2act .u2-main').innerText() === 'Ajouter un document', F + 'numériser et ajouter dans la zone d’action');
  t(await p.locator('#dcGrid [data-tp]').count() > 2, F + 'état vide avec suggestions'); await shot(p, fmt + '-doc-vide');
  /* ajout par le bouton, puis modification */
  await p.locator('#u2act .u2-main').click(); await wait(p);
  await p.fill('#de_title', 'Contrat de port'); await p.locator('.mbm button', { hasText: /^Enregistrer/ }).last().click(); await wait(p, 900);
  t(await p.evaluate(() => DOCS.all().map(d => d.title).join()) === 'Contrat de port', F + 'ajout d’un document');
  const ouvrir = async titre => { if (!panneau && await p.locator('.mbm.u2dm').count()) await p.click('.mbm.u2dm [data-x]'); await p.locator('#dcGrid .dcard', { hasText: titre }).click(); await wait(p); };
  await ouvrir('Contrat de port'); await p.click(det + ' [data-a=edit]'); await wait(p);
  await p.fill('#de_title', 'Contrat de port 2027'); await p.fill('#de_exp', '2027-09-30').catch(() => {}); await p.locator('.mbm button', { hasText: /^Enregistrer/ }).last().click(); await wait(p, 900);
  t(await p.evaluate(() => DOCS.all()[0].title) === 'Contrat de port 2027', F + 'renommer un document');
  await seed(p); await wait(p, 900);
  t(await p.locator('#dcGrid .dcard').count() === 4, F + 'quatre documents');
  t(await p.locator('#dcGrid .dcard[data-d=r] .mbpill.bad').count() === 1 && /Expiré depuis 12 j/.test(await p.locator('#dcGrid .dcard[data-d=r]').innerText()), F + 'document périmé visible');
  t(await p.locator('#dcGrid .dcard[data-d=a] .mbpill.warn').count() === 1, F + 'échéance proche visible');
  t(await p.locator('#dcGrid .dcard[data-d=a] img').count() === 1 && await p.locator('#dcGrid .dcard[data-d=r] .u2-vig').count() === 1 && await p.locator('#dcGrid .dcard[data-d=l] .u2-vig').count() === 1, F + 'vignette réelle pour l’image, dessinée pour le PDF et le document sans page');
  t(await p.locator('#dcFormal').isVisible() && await p.locator('#dcSet').isVisible() && await p.locator('#dcManage').isVisible(), F + 'Formalités, verrouillage et catégories accessibles');
  await shot(p, fmt + '-doc-liste'); let a = await audit(p, '#v-docs,#u2act'); t(net(a), F + 'liste ' + JSON.stringify(a));
  /* aperçu */
  await ouvrir('Assurance du bateau');
  t(await p.locator(det + ' .u2-prev img').isVisible(), F + 'aperçu en grand');
  t(await p.locator('.u2-mob').first().isVisible(), F + 'MOB visible');
  if (panneau) t(await p.evaluate(() => { const g = document.querySelector('#dcGrid').getBoundingClientRect(), d = document.querySelector('#dcDet').getBoundingClientRect(); return d.width > 340 && (d.left >= g.right || d.top >= g.bottom); }), F + 'aperçu à côté ou sous la liste');
  else t(await p.evaluate(() => { const r = document.querySelector('.mbm.u2dm').getBoundingClientRect(); return r.width >= innerWidth - 80 && r.height > innerHeight * .6; }), F + 'aperçu plein écran');
  await p.click(det + ' .u2-prev .nx'); t(/2 \/ 2/.test(await p.locator(det + ' .u2-prev .nav').innerText()), F + 'page suivante');
  await shot(p, fmt + '-doc-apercu'); a = await audit(p, det); t(net(a), F + 'détail ' + JSON.stringify(a));
  await p.click(det + ' .u2-prev .fs'); await wait(p);
  t(await p.locator('#dcView').isVisible() && await p.locator('#dcView .u2-mob').isVisible(), F + 'plein écran avec MOB'); await shot(p, fmt + '-doc-plein');
  await p.click('#dcView [data-x]');
  /* partage et PDF : un fichier sort réellement */
  await p.evaluate(() => { navigator.canShare = undefined; });
  let n = dl.length; await p.click(det + ' [data-a=share]'); await wait(p, 900); t(dl.length === n + 2 && /Assurance/.test(dl[n]), F + 'partage déclenché : ' + dl.slice(n));
  n = dl.length; await p.click(det + ' [data-a=pdf]'); await wait(p, 900); t(dl.length === n + 1 && /\.pdf$/.test(dl[n]), F + 'export PDF déclenché');
  await p.click(det + ' [data-a=addp]'); await wait(p); t(await p.locator('#de_title').isVisible(), F + 'ajouter des pages ouvre la saisie'); await p.locator('.mbm [data-x]').last().click(); await wait(p);
  /* suppression : annuler ne supprime rien */
  await ouvrir('Assurance du bateau'); dlg.yes = false; let k = dlg.n; await p.click(det + ' [data-a=del]'); await wait(p, 700);
  t(dlg.n === k + 1 && await p.evaluate(() => DOCS.all().length) === 4, F + 'suppression annulée : rien ne disparaît');
  dlg.yes = true; await ouvrir('Assurance du bateau'); k = dlg.n; await p.click(det + ' [data-a=del]'); await wait(p, 900);
  t(dlg.n === k + 1 && await p.evaluate(() => DOCS.all().map(d => d.id).indexOf('a')) < 0 && await p.locator('#dcGrid .dcard').count() === 3, F + 'suppression confirmée');
  await p.click('#dcFormal'); await wait(p); t(await p.locator('#v-formal.on').count() === 1, F + 'accès aux Formalités');
  t(!errs.length, F + 'erreurs JS ' + errs.join('|'));
  await c.close();
}

/* textes des conseils, statuts et avertissements de chaque manœuvre et de la bibliothèque */
const textes = p => p.evaluate(async () => {
  const x = () => document.querySelector('#v-mnv .mnvW').textContent.replace(/\s+/g, ' ').trim(), o = {};
  MNV.show('cat'); o.cat = x(); MNV.show('boat'); o.boat = x();
  for (const m of MNV.M) { MNV.open(m.id); o[m.id] = x(); }
  return o;
});
async function parcours(p, ui) {
  const out = [], Q = '#v-mnv ';
  await p.evaluate(() => { go('mnv'); MNV.setBoat('mid', true); MNV.setBoat('loa', 11); MNV.state().step = 1; }); await wait(p, 500);
  await p.click(Q + '[data-a=type][data-v=catway]'); await wait(p, 200);
  const etape = async n => { if (await p.locator(Q + `.mnvProg [data-v="${n}"]`).first().isVisible()) await p.locator(Q + `.mnvProg [data-v="${n}"]`).first().click(); };
  await p.click(Q + '[data-a=act][data-v=in]'); await p.click(Q + '[data-a=bord][data-v=tribord]');
  await etape(2); await p.click(Q + '[data-a=vcl][data-v="2"]'); await p.click(Q + '[data-a=vdir][data-v=ecarte]'); await p.click(Q + '[data-a=ccl][data-v="0"]');
  await etape(3); await p.click(Q + '[data-a=crew][data-v="2"]'); await wait(p, 200);
  if (ui) await p.locator('#u2act .u2-main').click(); else await p.click(Q + '[data-a=analyse]');
  await wait(p, 500);
  return p.evaluate(() => [...document.querySelectorAll('#v-mnv .mnvCard,#v-mnv [data-code],#v-mnv .mnvWarn,#v-mnv .mnvBan')].filter(e => e.offsetParent).map(e => e.textContent.replace(/\s+/g, ' ').trim()));
}
async function mnv(b, fmt, w, h, ref) {
  const { c, p, errs } = await mk(b, w, h, true), F = fmt + ' manœuvres : ', multi = fmt === 'tab' || fmt === 'large';
  await p.evaluate(() => go('mnv')); await wait(p, 700);
  t(await p.locator('#v-mnv .u2-pic').count() === 12, F + 'douze pictogrammes neufs');
  t(await p.locator('#v-mnv .mnvStepC').count() === (multi ? 3 : 1), F + 'questions');
  t(await p.evaluate(() => { const s = getComputedStyle(document.querySelector('#v-mnv .u2mv')); return s.backgroundColor === 'rgba(0, 0, 0, 0)' && !document.querySelector('#v-mnv .u2m'); }), F + 'pas de voile gris de fenêtre derrière les questions');
  t(await p.locator('#v-mnv .mnvWarn').last().isVisible(), F + 'avertissement visible');
  t(await p.locator('#u2act .u2-main').count() === 1, F + 'une action principale');
  await shot(p, fmt + '-mnv-q'); let a = await audit(p, '#v-mnv,#u2act'); t(net(a), F + 'questions ' + JSON.stringify(a));
  const res = await parcours(p, true);
  t(res.length > 1 && JSON.stringify([...new Set(res)]) === JSON.stringify([...new Set(ref.res)]), F + 'propositions identiques à l’ancienne interface ' + res.length + '/' + ref.res.length);
  await shot(p, fmt + '-mnv-res'); a = await audit(p, '#v-mnv,#u2act'); t(net(a), F + 'propositions ' + JSON.stringify(a));
  await p.locator('#v-mnv .mnvCard').first().click(); await wait(p, 700);
  t(await p.locator('#v-mnv .mnvStage svg').first().isVisible(), F + 'schéma affiché'); await shot(p, fmt + '-mnv-man');
  if (fmt === 'tel' || fmt === 'large') {
    const n = await textes(p), diff = Object.keys(ref.tx[fmt]).filter(k => n[k] !== ref.tx[fmt][k]);
    t(Object.keys(n).length === 47 && !diff.length, F + 'textes identiques (45 fiches, bibliothèque, bateau) : ' + diff.slice(0, 4));
  }
  await p.evaluate(() => { MNV.show('q'); }); await wait(p);
  await p.locator('#v-mnv .u2m-links>.mnvCat').click(); await wait(p); t(await p.evaluate(() => MNV.state().view) === 'cat', F + 'toutes les manœuvres');
  t(!errs.length, F + 'erreurs JS ' + errs.join('|'));
  await c.close();
}

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  /* référence : l'interface actuelle, inchangée */
  const ref = { tx: {} };
  for (const [fmt, w, h] of [FMT[0], FMT[3]]) {
    const { c, p, errs } = await mk(b, w, h, false);
    const res = await parcours(p, false); if (!ref.res) ref.res = res;
    ref.tx[fmt] = await textes(p);
    await p.evaluate(() => { MNV.show('q'); MNV.state().step = 1; MNV.render(); });
    t(await p.locator('#v-mnv .mnvIc').count() === 12 && !await p.locator('#v-mnv .u2-pic,#v-mnv .u2mv,#u2act').count(), fmt + ' ancienne interface : manœuvres inchangées');
    await p.evaluate(() => go('docs')); await wait(p, 600); await seed(p); await wait(p);
    t(await p.locator('#dcScan').isVisible() && await p.locator('#dcAdd').isVisible() && !await p.locator('.u2-vig,.u2dd,#u2act').count(), fmt + ' ancienne interface : documents inchangés');
    t(!errs.length, 'ancienne : erreurs JS ' + errs.join('|')); await c.close();
  }
  for (const [fmt, w, h] of FMT) { await docs(b, fmt, w, h).catch(e => t(false, fmt + ' docs : ' + e.message.split('\n').slice(0, 3).join(' '))); await mnv(b, fmt, w, h, ref).catch(e => t(false, fmt + ' mnv : ' + e.message.split('\n').slice(0, 3).join(' '))); }
  if (process.env.PLANCHE) {
    const { c, p } = await mk(b, 1500, 990, true);
    fs.mkdirSync('/tmp/L13', { recursive: true });
    let y = 0; const parts = [];
    for (const th of ['day', 'night', 'red']) {
      await p.evaluate(th => { document.documentElement.setAttribute('data-theme', th); let d = document.getElementById('pl'); if (!d) { d = document.createElement('div'); d.id = 'pl'; document.body.appendChild(d); }
        d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:var(--u2-card);color:var(--u2-tx);padding:10px;font:13px Manrope';
        d.innerHTML = [44, 88, 176].map(s => `<div style="display:flex;flex-wrap:wrap;gap:${s > 100 ? 14 : 36}px;margin-bottom:14px;max-width:${s > 100 ? 1140 : 1480}px">` + U2MNV.places.map(k => `<div style="width:${s}px;text-align:center">` + U2MNV.picto(k).replace('class="u2-pic"', `class="u2-pic" style="width:${s}px;height:${s}px"`) + (s > 44 ? k : '') + '</div>').join('') + '</div>').join(''); }, th);
      await p.screenshot({ path: `/tmp/L13/pictos${th === 'day' ? '' : '-' + th}.png`, clip: { x: 0, y: 0, width: 1160, height: 660 } });
    }
    await c.close();
  }
  await b.close(); console.log(nok + ' vérifications réussies, ' + ko + ' échec(s)'); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
