'use strict';
/* Énergie et Climat de la nouvelle interface (quatre formats, couleurs, tailles, valeurs non coupées,
   états, trois thèmes, ancienne interface inchangée). Captures facultatives : CAPTURES=/dossier. */
const { start, ok, pause, count } = require('./_dh');
const FORMATS = [[390, 844], [844, 390], [800, 1280], [1440, 900]];
const CAP = process.env.CAPTURES || '';

/* textes visibles de moins de 12 px (SVG à l'échelle compris) et textes coupés */
const controle = (P, sel) => P.evaluate(sel => {
  /* l'entrée animée des nœuds (échelle 0,9 à 1) est menée à son terme : on mesure l'écran posé */
  document.getAnimations().forEach(a => { try { if (isFinite(a.effect.getComputedTiming().endTime)) a.finish(); } catch (e) {} });
  const petits = [], coupes = [], W = document.documentElement.clientWidth;
  const racines = [...document.querySelectorAll(sel)];
  for (const r of racines) for (const e of r.querySelectorAll('*')) {
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    if (['STYLE', 'OPTION', 'TITLE'].includes(e.tagName) || !e.getClientRects().length) continue;
    const cs = getComputedStyle(e); if (cs.visibility === 'hidden') continue;
    let k = 1; if (e.ownerSVGElement) { const m = e.getScreenCTM(); k = Math.hypot(m.a, m.b) }
    const t = e.textContent.trim().slice(0, 30);
    if (parseFloat(cs.fontSize) * k < 11.9) petits.push(t + ' (' + (parseFloat(cs.fontSize) * k).toFixed(1) + ')');
    if (e.closest('.u2enSeg')) continue;
    const b = e.getBoundingClientRect();
    if (b.right > W + 1 || b.left < -1) coupes.push(t + ' hors écran');
    if (!e.ownerSVGElement && cs.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1) coupes.push(t + ' tronqué');
    /* dépasse de sa carte ou de sa tuile */
    const c = e.closest('.engg,.cl-tile,.cl-det');
    if (c) { const cb = c.getBoundingClientRect(); if (b.right > cb.right + 1 || b.left < cb.left - 1 || b.bottom > cb.bottom + 1) coupes.push(t + ' dépasse de sa carte') }
  }
  return { petits, coupes };
}, sel);
const petitesCibles = (P, sel) => P.evaluate(sel => [...document.querySelectorAll(sel)].filter(b => b.getClientRects().length).map(b => [b.getBoundingClientRect(), (b.getAttribute('aria-label') || b.textContent).trim()])
  .filter(([r, t]) => r.width < 43.5 || r.height < 43.5 || !t).map(([r, t]) => t + ' ' + Math.round(r.width) + '×' + Math.round(r.height)), sel);
let ko = 0;
const vide = (a, m) => (a.length ? (ko++, console.log("  ✗ " + m + " : " + a.slice(0, 6).join(" | "))) : ok(true, m)); 

const ETATS = {
  'aucune donnée': { solW: null, shore: null, alt: null, cons: null, ac: null, b: null },
  'batterie faible': { solW: 0, shore: 0, alt: 0, cons: 210, ac: 0, b: { soc: 14, v: 11.72, i: -17.5, tr: 1.2 } },
  'à quai': { solW: 0, shore: 1450, alt: 0, cons: 90, ac: 300, b: { soc: 91, v: 14.2, i: 62, tr: null } },
  'charge solaire': { solW: 380, shore: 0, alt: 0, cons: 60, ac: 0, b: { soc: 66, v: 13.4, i: 23.8, tr: null } },
  'au moteur': { solW: 40, shore: 0, alt: 720, cons: 150, ac: 0, b: { soc: 48, v: 14.1, i: 44, tr: null } },
};
const rgb = h => 'rgb(' + [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(', ') + ')';
const couleurs = P => P.evaluate(() => { const s = (q, p) => { const e = document.querySelector(q); return e ? getComputedStyle(e)[p] : null };
  return { quai: s('#n_shore .pb', 'fill'), quaiTx: s('#n_shore .val', 'fill'), conso: s('#n_l12 .pb', 'fill'), consoTx: s('#n_l12 .val', 'fill'), barre: s('#bs_con', 'backgroundImage'), brun: getComputedStyle(document.documentElement).getPropertyValue('--u2-brun').trim(),
    toutes: [...document.querySelectorAll('#enSvg .enN.on .pb,#enSvg .enN.on .val,#enGrid circle')].map(e => { const c = getComputedStyle(e); return e.tagName === 'circle' ? c.stroke : c.fill }) } });

(async () => {
  for (const [w, h] of FORMATS) {
    console.log('\n--- ' + w + '×' + h);
    const T = await start({ vp: { width: w, height: h } }), P = T.P;
    await P.goto(T.U + 'index.html?ui=2'); await pause(2500);
    const aller = async v => { await P.evaluate(v => U2.go(v), v); await pause(900) };
    const cap = async n => { if (CAP) await P.screenshot({ path: `${CAP}/${n}-${w}.png`, fullPage: true }) };
    await aller('energy');
    ok(await P.evaluate(() => { const s = document.getElementById('enSvg').getBoundingClientRect(), g = document.getElementById('enGrid').getBoundingClientRect(); return s.width >= 320 && (s.top < g.top + 1 || s.left < g.left) }), 'le schéma des flux vient en premier, en grand');
    let c = await couleurs(P);
    ok(c.brun.toUpperCase() === '#8A5A3C' && c.quai === rgb('#8A5A3C'), 'quai en brun bois');
    ok(c.conso === rgb('#4FB3E8') && c.consoTx === rgb('#155A87') /* bleu plus foncé, texte lisible de jour (contraste ≥ 4,5) */ && c.barre.includes('79, 179, 232'), 'consommation : Bleu vent en aplat, bleu foncé en texte');
    ok(await P.evaluate(() => [...document.querySelectorAll('#enSvg .enN')].every(g => g.querySelector('.lab') && g.querySelector('.lab').textContent.trim())), 'chaque nœud a son libellé');
    for (const [nom, e] of Object.entries(ETATS)) {
      await P.evaluate(e => { window._enNow = window._enNow || window.enNow; window.enNow = () => ({ ..._enNow(), ...e }); enLive() }, e); await pause(1700);
      const r = await controle(P, '#v-energy,.u2enSeg'); vide(r.petits, nom + ' : rien sous 12 px'); vide(r.coupes, nom + ' : rien de coupé'); await cap('energie-' + nom.replace(/ /g, '_'));
    }
    await P.evaluate(() => { window.enNow = window._enNow });
    vide(await petitesCibles(P, '#v-energy button,.u2enSeg button'), 'cibles de 44 px, toutes nommées');
    for (const s of ['ana', 'pas', 'pan', 'fuel', 'live']) {
      await P.evaluate(() => scrollTo(0, 0)); await P.locator('.u2enSeg button').nth(['live', 'ana', 'pas', 'pan', 'fuel'].indexOf(s)).click(); await pause(1500);
      const r = await controle(P, '#v-energy'); vide(r.petits, 'onglet ' + s + ' : rien sous 12 px'); vide(r.coupes, 'onglet ' + s + ' : rien de coupé'); await cap('energie-onglet-' + s);
      if (s === 'pas') { await P.evaluate(() => { const b = document.querySelector('#enBox [data-mou-mode=mou]'); if (b) b.click() }); await pause(1500);
        ok(await P.evaluate(() => { const i = document.querySelector('#enBox input[data-mou=ah]'), l = document.querySelector('#enBox .u2lien'); return !!i && !!l && !i.getClientRects().length }), 'capacité des batteries : un lien vers les Réglages, pas un second champ');
        await P.evaluate(() => { const b = document.querySelector('#enBox [data-mou-mode=trav]'); if (b) b.click() }); await pause(800) }
    }
    await aller('climat');
    let r = await controle(P, '#v-climat'); vide(r.petits, 'climat : rien sous 12 px'); vide(r.coupes, 'climat : rien de coupé');
    vide(await petitesCibles(P, '#v-climat button'), 'climat : cibles de 44 px, toutes nommées');
    ok(await P.evaluate(() => document.querySelectorAll('#clTiles .cl-tile').length === 5 && !!document.querySelector('.cl-top #clLayout svg')), 'climat : cinq tuiles, plan modifiable par un picto');
    await cap('climat');
    for (const th of ['night', 'red']) {
      await P.evaluate(t => { localStorage.setItem('theme', t) }, th); await P.reload(); await pause(2500);
      await aller('climat'); r = await controle(P, '#v-climat'); vide(r.petits.concat(r.coupes), th + ' : climat lisible'); await cap('climat-' + th);
      await aller('energy'); r = await controle(P, '#v-energy'); vide(r.petits.concat(r.coupes), th + ' : énergie lisible'); await cap('energie-' + th);
      if (th === 'red') { c = await couleurs(P); vide(c.toutes.filter(x => { const m = x.match(/\d+/g); return m && m.length >= 3 && (+m[1] > +m[0] || +m[2] > +m[0]) }), 'thème rouge : uniquement des nuances de rouge') }
    }
    await P.evaluate(() => { localStorage.setItem('theme', 'day') });
    /* retour à l'interface actuelle */
    await P.goto(T.U + 'index.html?ui=1'); await pause(2500);
    await P.evaluate(() => go('energy')); await pause(900);
    ok(await P.evaluate(() => !document.querySelector('.u2vb,.u2enSeg,.u2sub,.u2lien') && !!document.querySelector('#enBox .enTabs').getClientRects().length && getComputedStyle(document.querySelector('#n_l12')).getPropertyValue('--c').trim().toUpperCase() !== '#4FB3E8' && !document.querySelector('#enSvg').style.getPropertyValue('--enk')), 'interface actuelle : Énergie inchangée');
    await P.evaluate(() => go('climat')); await pause(900);
    ok(await P.evaluate(() => !document.querySelector('.u2cln') && document.querySelector('#clMenu').textContent === '⋯' && /✎/.test(document.querySelector('#clLayout').textContent) && !!document.querySelector('#v-climat h2').getClientRects().length), 'interface actuelle : Climat inchangé');
    vide(T.errs, 'aucune erreur JavaScript');
    await T.stop();
  }
  console.log('\n' + count() + ' contrôles réussis.');
  if (ko) { console.log(ko + " ✗"); process.exit(1) }
})().catch(e => { console.error(e.message); process.exit(1) });
