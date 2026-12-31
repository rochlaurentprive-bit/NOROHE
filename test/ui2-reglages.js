'use strict';
/* Réglages en liste et détail (tout champ de l'ancienne interface reste visible et modifiable, même valeur enregistrée), liens des autres écrans,
   retour à l'ancienne interface, et tirant d'eau repris après une vraie sauvegarde puis restauration (les deux interfaces). */
const { start, ok, pause, count } = require('./_dh');
const fs = require('fs'), path = require('path'), os = require('os');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'u14-'));
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' : ' + JSON.stringify(a) + ' au lieu de ' + JSON.stringify(b)));
const FORMATS = { tel: [390, 844], paysage: [844, 390], tab: [800, 1280], large: [1440, 900] };
/* champs dont changer la valeur coupe l'essai (langue, apparence, source de données) : visibilité vérifiée, valeur laissée */
const FIXE = /^(sLang|sLangBtn|sLook|sSrc|u2Sw|sDemoSpd)$/;
const champs = P => P.evaluate(() => [...document.querySelectorAll('#v-set input,#v-set select,#v-set textarea,#v-set button')]
  .filter(e => (e.id || e.dataset.ak) && !e.closest('#u14nav,#u14back,#setNav,.u14-seg') && !/^u14/.test(e.id)).map(e => e.id || 'ak:' + e.dataset.ak));
const trouve = k => k.startsWith('ak:') ? `#v-set [data-ak="${k.slice(3)}"]` : '#' + CSS_ID(k);
const CSS_ID = k => k.replace(/([^\w-])/g, '\\$1');
/* visible : une taille, ou celle de l'étiquette qui l'habille (interrupteurs, puces, fichiers) */
const vu = (P, sel) => P.evaluate(sel => { const e = document.querySelector(sel); if (!e) return false; const t = e => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== 'hidden' };
  return t(e) || !!(e.closest('label') && t(e.closest('label'))) }, sel);
/* ouvre tout ce qui mène au champ : le groupe (par la liste dans la nouvelle interface), la section repliée, la partie */
async function atteindre(P, sel) {
  if (await vu(P, sel)) return;
  const g = await P.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; let d = e.closest('details.sg'); while (d && d.parentElement.id !== 'v-set') d = d.parentElement.closest('details'); return d && d.dataset.g }, sel);
  if (!g) return;
  await P.evaluate(g => { const u = document.documentElement.classList.contains('u2'); if (u) { const d = document.querySelector(`#v-set>details[data-g="${g}"]`); if (!d.open) { document.querySelector(`.u14-row[data-g="${g}"]`).click(); return true } } else { const d = document.querySelector(`#v-set>details[data-g="${g}"]`); d.open = true; return true } return false }, g).then(x => x && pause(150));
  if (await vu(P, sel)) return;
  await P.evaluate(sel => { const e = document.querySelector(sel); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; const f = e.closest('.fs.fold'); if (f) f.querySelector(':scope>.fst').click() }, sel);
  await pause(60);
  if (await vu(P, sel)) return;
  const n = await P.evaluate(g => document.querySelectorAll(`#v-set>details[data-g="${g}"] .u14-seg button`).length, g);
  for (let i = 0; i < n; i++) { await P.evaluate(([g, i]) => document.querySelectorAll(`#v-set>details[data-g="${g}"] .u14-seg button`)[i].click(), [g, i]); await pause(40); if (await vu(P, sel)) return }
}
/* nouvelle valeur plausible, posée par les mêmes événements qu'une saisie */
const changer = (P, sel) => P.evaluate(sel => { const e = document.querySelector(sel);
  if (!e || e.tagName === 'BUTTON' || /^(file|hidden|password)$/.test(e.type) || e.disabled) return false;
  if (e.type === 'checkbox') { e.click(); return true }
  if (e.tagName === 'SELECT') { const o = [...e.options].filter(o => o.value !== e.value && !o.disabled); if (!o.length) return false; e.value = o[0].value }
  else if (e.type === 'date') e.value = '2026-06-15';
  else if (e.type === 'number' || e.type === 'range' || e.inputMode === 'decimal' || e.inputMode === 'numeric') {
    if (e.id === 'id_mmsi') e.value = '205999999'; else { const lo = e.min !== '' && e.min != null ? +e.min : 0, v = parseFloat(e.value); let n = isFinite(v) ? v + (+e.step || 1) : lo + (+e.step || 1) * 3; if (e.max !== '' && e.max != null && n > +e.max) n = +e.max - (+e.step || 1); e.value = String(+n.toFixed(2)) } }
  else e.value = e.id === 'isoLv' ? '2,5,10' : 'Essai';
  e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return true }, sel);
/* minDepth : champ caché d'un ancien réglage, réécrit par « Enregistrer » et remis à 0 à chaque démarrage */
const enregistre = P => P.evaluate(() => { const c = JSON.parse(localStorage.getItem('cfg')), o = {}; for (const k of Object.keys(c).sort()) if (!/^(ui|reprise|d4|minDepth)$/.test(k)) o[k] = c[k];
  const i = JSON.parse(localStorage.getItem('myboatIdent') || '{}'); return { cfg: o, ident: i } });

async function parcours(ui, vp, liste) {
  const T = await start({ vp: { width: vp[0], height: vp[1] } }), P = T.P;
  P.on('dialog', d => d.dismiss().catch(() => { }));
  if (ui === 2) { await P.goto(T.U + 'index.html?ui=2'); await pause(2500) }
  await P.evaluate(() => go('set')); await pause(600);
  const tous = await champs(P), visibles = [];
  for (const k of liste || tous) {
    const sel = trouve(k); await atteindre(P, sel);
    if (await vu(P, sel)) visibles.push(k);
  }
  return { T, P, tous, visibles };
}

(async () => {
  /* ---------- 1. liste des champs : ancienne interface ---------- */
  const A = await parcours(1, FORMATS.large);
  ok(await A.P.evaluate(() => !document.documentElement.classList.contains('u2') && !document.getElementById('u14nav') && !document.getElementById('u14back')), 'interface actuelle : ni liste ni barre ajoutée');
  ok(A.visibles.length > 120, `interface actuelle : ${A.visibles.length} champs visibles sur ${A.tous.length}`);
  /* « Enregistrer » (sSave) disparaît par décision de L04 : l'enregistrement est immédiat */
  const tousA = A.visibles.filter(k => k !== 'sSave');
  const modifies = [];
  for (const k of tousA) { if (FIXE.test(k)) continue; await atteindre(A.P, trouve(k)); if (await changer(A.P, trouve(k))) modifies.push(k); await pause(2) }
  await A.P.evaluate(() => document.getElementById('sSave').click()); await pause(800);
  const vA = await enregistre(A.P); await A.T.stop();

  /* ---------- 2. nouvelle interface, quatre formats : rien ne manque ---------- */
  for (const [f, vp] of Object.entries(FORMATS)) {
    const B = await parcours(2, vp, tousA);
    eq(tousA.filter(k => !B.visibles.includes(k)), [], `${f} : les ${tousA.length} champs de l'interface actuelle sont visibles`);
    if (f === 'large') {
      const faits = [];
      for (const k of modifies) { await atteindre(B.P, trouve(k)); if (await changer(B.P, trouve(k))) faits.push(k); await pause(2) }
      eq(modifies.filter(k => !faits.includes(k)), [], `les ${modifies.length} champs modifiables le restent`);
      await B.P.evaluate(() => document.querySelector('details[data-g="conn"] .saveb').click()); await pause(900);
      const vB = await enregistre(B.P), diff = [];
      for (const s of ['cfg', 'ident']) for (const k of new Set([...Object.keys(vA[s]), ...Object.keys(vB[s])])) if (JSON.stringify(vA[s][k]) !== JSON.stringify(vB[s][k])) diff.push(`${s}.${k} ${JSON.stringify(vA[s][k])} / ${JSON.stringify(vB[s][k])}`);
      eq(diff, [], 'mêmes valeurs enregistrées, au même endroit, que dans l’interface actuelle');
    }
    ok(!B.T.errs.length, f + ' : aucune erreur JavaScript' + B.T.errs.join(' | '));
    await B.T.stop();
  }

  /* ---------- 3. liste, détail, recherche, liens et retour ---------- */
  for (const [f, vp] of Object.entries(FORMATS)) {
    const T = await start({ vp: { width: vp[0], height: vp[1] } }), P = T.P; P.on('dialog', d => d.dismiss().catch(() => { }));
    await P.goto(T.U + 'index.html?ui=2'); await pause(2500);
    const etat = () => P.evaluate(() => { const v = e => !!e && e.getBoundingClientRect().height > 0; return { liste: v(document.getElementById('u14nav')), groupes: [...document.querySelectorAll('#v-set>details.sg')].filter(v).map(d => d.dataset.g), retour: [...document.querySelectorAll('#u14back button')].filter(v).map(b => b.textContent) } });
    const nav = f === 'tel' ? async () => { await P.evaluate(() => go('set')) } : async () => { await P.click('#u2nav [data-v="set"],#u2nav [data-go="set"]').catch(() => P.evaluate(() => go('set'))) };
    await nav(); await pause(500);
    let e = await etat();
    if (f === 'tel') { eq([e.liste, e.groupes], [true, []], 'téléphone : la liste seule'); await P.click('.u14-row[data-g="boat"]'); await pause(300); e = await etat(); eq([e.liste, e.groupes, e.retour], [false, ['boat'], ['Réglages']], 'téléphone : le groupe en plein écran, avec retour'); await P.click('#u14back button'); await pause(300); e = await etat(); eq([e.liste, e.groupes], [true, []], 'téléphone : retour à la liste') }
    else { eq([e.liste, e.groupes.length], [true, 1], f + ' : liste et un groupe côte à côte'); await P.click('.u14-row[data-g="ais"]'); await pause(300); eq((await etat()).groupes, ['ais'], f + ' : un appui change le groupe') }
    await P.fill('#u14q', 'gîte'); await pause(150);
    eq(await P.evaluate(() => [...document.querySelectorAll('.u14-row')].filter(b => !b.hidden).map(b => b.dataset.g).includes('boat') && [...document.querySelectorAll('.u14-row')].filter(b => !b.hidden).length < 8), true, f + ' : la recherche « gîte » trouve Mon bateau');
    await P.fill('#u14q', '');
    const petits = await P.evaluate(() => [...document.querySelectorAll('#u14nav button,#u14nav input,#u14back button')].filter(b => { const r = b.getBoundingClientRect(); return r.height > 0 && r.height < 43.5 }).map(b => b.textContent));
    eq(petits, [], f + ' : cibles de 44 px dans la liste');
    ok(await P.evaluate(() => [...document.querySelectorAll('.u14-row')].every(b => b.querySelector('.sgi svg'))), f + ' : un pictogramme par groupe');
    /* liens des autres écrans : le bon groupe, puis retour à l'écran d'origine */
    for (const [vue, g, prep] of [['energy', 'equip'], ['radar', 'radar'], ['wx', 'conn|route'], ['route', 'route|boat'], ['map', 'ais|anchor']]) {
      await P.evaluate(v => U2.go(v), vue); await pause(700);
      const cible = await P.evaluate(([v]) => {
        const txt = b => b.textContent.trim(), vis = b => b.getBoundingClientRect().height > 0;
        const sel = { energy: () => [...document.querySelectorAll('#v-energy button')].find(b => /go\('set'\)/.test(String(b.onclick))), radar: () => document.getElementById('rdCfgGo'),
          wx: () => [...document.querySelectorAll('#v-wx button')].find(b => /go\('set'\)/.test(String(b.onclick))), route: () => document.querySelector('#u2rtRap button'), map: () => [...document.querySelectorAll('button,a')].find(b => /^Tous les réglages/.test(txt(b))) }[v];
        const b = sel(); if (!b) return null; b.setAttribute('data-u14t', v); return vis(b) ? 'visible' : 'caché' }, [vue]);
      if (!cible) { console.log('  · ' + f + ' ' + vue + ' : pas de lien présent'); continue }
      if (cible === 'visible') await P.click(`[data-u14t="${vue}"]`); else await P.evaluate(v => { const b = document.querySelector(`[data-u14t="${v}"]`); b.dispatchEvent(new MouseEvent('click', { bubbles: true })) }, vue);
      await pause(700); e = await etat();
      ok(e.groupes.length === 1 && new RegExp('^(' + g + ')$').test(e.groupes[0]), `${f} : lien depuis ${vue} → groupe ${e.groupes}`);
      if (cible === 'visible') { const r = e.retour.find(t => t.startsWith('Retour')); ok(!!r, `${f} : « ${r} » proposé`); await P.click('#u14back button:last-child'); await pause(400); eq(await P.evaluate(() => U2.view), vue, `${f} : retour à l'écran d'origine (${vue})`) }
    }
    /* radar : les champs de la zone de garde partent au radar et reviennent */
    await P.evaluate(() => U2.go('radar')); await pause(500);
    const ou = () => P.evaluate(() => ['rsGz', 'rsGzA', 'rsGzB', 'rsGzD1', 'rsGzD2', 'rsGzN'].map(i => (document.getElementById(i).closest('section') || { id: '?' }).id));
    ok((await ou()).every(x => x !== 'v-set'), f + ' : zone de garde sur l’écran Radar');
    await P.evaluate(() => U2.go('set')); await pause(500);
    eq(await ou(), Array(6).fill('v-set'), f + ' : zone de garde revenue dans Réglages');
    /* interrupteur et retour à l'ancienne interface */
    ok(await P.evaluate(() => /Nouvelle interface/.test(document.querySelector('.u14-row[data-g="lang"]').textContent)), f + ' : la liste nomme « Nouvelle interface » dans Langue et apparence');
    if (f === 'tel') {
      await P.evaluate(() => { cfg.ui = '1'; saveCfg() });
      await P.goto(T.U); await pause(2500); await P.evaluate(() => go('set')); await pause(300);
      eq(await P.evaluate(() => [!!document.getElementById('u14nav'), document.querySelectorAll('.u14-off,.u14-aide,.u14-seg,.u14-voir').length, document.getElementById('appVer').parentElement.id]), [false, 0, 'v-set'], 'retour à l’interface actuelle : rien ne reste');
    }
    ok(!T.errs.length, f + ' : aucune erreur JavaScript' + T.errs.join(' | '));
    await T.stop();
  }

  /* ---------- 4. sauvegarde puis restauration réelles : tirant d'eau (les deux interfaces) ---------- */
  async function sauver(prep, nom) {
    const T = await start(), P = T.P; P.on('dialog', d => d.accept().catch(() => { }));
    await P.evaluate(prep); await P.evaluate(() => { IDENT.setBk(true); CRYUI.protectAsk = async () => '' }); await pause(400);
    const [dl] = await Promise.all([P.waitForEvent('download'), P.evaluate(() => document.getElementById('bExport').click())]);
    const f = path.join(tmp, nom + '.json'); await dl.saveAs(f); await T.stop(); return f;
  }
  const saisie = "(()=>{const e=document.getElementById('id_draft');e.value='2,1';e.dispatchEvent(new Event('change',{bubbles:true}))})()";
  const neuf = await sauver(saisie, 'actuelle'), j = JSON.parse(fs.readFileSync(neuf));
  eq([j.tirant, j.ident.boat.draft], [2.1, '2,1'], 'la sauvegarde porte le tirant d’eau');
  const variante = (nom, fn) => { const o = JSON.parse(fs.readFileSync(neuf)); fn(o); const f = path.join(tmp, nom + '.json'); fs.writeFileSync(f, JSON.stringify(o)); return f };
  const ancienne = variante('ancienne', o => { delete o.tirant; delete o.mnv }), mnvSeul = variante('mnv', o => { delete o.tirant; delete o.ident });
  /* réglage d'avant le drapeau « saisi » : seul le champ « tirant » le porte */
  const legs = await sauver("cfg.draft=2.1;delete cfg.draftUser;saveCfg()", 'legs');
  async function restaurer(ui, f, avant) {
    const T = await start(), P = T.P; P.on('dialog', d => d.accept().catch(() => { }));
    if (ui === 2) { await P.goto(T.U + 'index.html?ui=2'); await pause(2500) }
    if (avant) { await P.evaluate(v => { const e = document.getElementById('rtDraft'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })) }, avant); await pause(500) }
    await P.evaluate(() => go('set')); await P.setInputFiles('#bImport', f); await pause(1800);
    const r = await P.evaluate(() => ({ d: cfg.draft, seuil: +rtThr().toFixed(2), champs: ['rtDraft', 'id_draft', 'sTdDraft'].map(i => parseFloat(document.getElementById(i).value.replace(',', '.'))), somme: document.getElementById('safeSum').textContent, msg: (document.getElementById('tirMsg') || { firstChild: { textContent: '' } }).firstChild.textContent }));
    r.errs = T.errs; return { T, P, r };
  }
  for (const ui of [1, 2]) for (const [nom, f] of [['actuelle', neuf], ['ancienne (identité seule)', ancienne], ['manœuvres seules', mnvSeul], ['réglage ancien sans drapeau', legs]]) {
    const { T, P, r } = await restaurer(ui, f);
    eq([r.d, r.seuil, r.champs, r.somme.includes('3,1 m'), r.errs], [2.1, 3.1, [2.1, 2.1, 2.1], true, []], `interface ${ui}, sauvegarde ${nom} : 2,1 m partout, sécurité 3,1 m`);
    eq(r.msg, 'Tirant d’eau repris de la sauvegarde : 2,10 m. La profondeur de sécurité en tient compte.', `interface ${ui}, ${nom} : message`);
    ok((await P.evaluate(() => document.getElementById('svFinM').innerText)).includes(r.msg), `interface ${ui}, ${nom} : le tirant d’eau est dit aussi dans l’écran de fin`);   /* L28 */
    await P.evaluate(() => document.querySelector('#tirMsg button').click()); ok(await P.evaluate(() => !document.getElementById('tirMsg')), 'le message se ferme');
    await P.click('#svFin'); await pause(2500); await P.reload(); await pause(2000); eq(await P.evaluate(() => +rtThr().toFixed(2)), 3.1, 'toujours 3,1 m au redémarrage');
    await T.stop();
  }
  for (const [ui, f] of [[1, neuf], [2, ancienne]]) {
    let { T, r } = await restaurer(ui, f, '2.4');
    eq([r.d, r.seuil], [2.4, 3.4], `interface ${ui} : appareil à 2,4 m, sauvegarde à 2,1 m : 2,4 m gardé`);
    ok(/gardé : 2,40 m \(sauvegarde : 2,10 m\)/.test(r.msg), 'et c’est dit : ' + r.msg); await T.stop();
    ({ T, r } = await restaurer(ui, f, '1.5'));
    eq([r.d, r.seuil], [2.1, 3.1], `interface ${ui} : appareil à 1,5 m, sauvegarde à 2,1 m : la plus grande`);
    ok(/repris de la sauvegarde : 2,10 m \(cet appareil indiquait 1,50 m\)/.test(r.msg), 'et c’est dit : ' + r.msg); await T.stop();
    ({ T, r } = await restaurer(ui, f, '2.1'));
    eq([r.d, r.msg], [2.1, ''], `interface ${ui} : même valeur, aucun message`); await T.stop();
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('ui2-reglages : ' + count() + ' vérifications réussies');
})().catch(e => { console.error('✗ ' + e.message); process.exit(1) });
