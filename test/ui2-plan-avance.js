'use strict';
/* plan du bateau, mode avancé. Vrais gestes, doigt (téléphone debout et couché) et souris (tablette, ordinateur) :
   poser, glisser, caler, redimensionner, tourner, dupliquer, symétrique, coque, capteur, nom, supprimer, annuler, rétablir, recharger ;
   volet qui ne cache jamais l'élément, fluidité, textes, cibles, thèmes, allemand. Captures facultatives : CAPTURES=/dossier. */
const { start, ok, pause, count } = require('./_dh');
const FORMATS = [['tel', 390, 844], ['paysage', 844, 390], ['tab', 800, 1280], ['large', 1440, 900]].filter(f => !process.env.FORMAT || process.env.FORMAT.split(',').includes(f[0]));
const CAP = process.env.CAPTURES || '';
let ko = 0; const dit = (c, m) => { try { ok(c, m) } catch (e) { ko++; console.log('  ✗ ' + m) } };

const controle = P => P.evaluate(() => {
  const r = { petits: [], coupes: [], cibles: [], orange: 0 }, R = document.querySelector('.pa'), W = innerWidth, zones = [R, document.querySelector('.pa-fente')].filter(Boolean);
  for (const z of zones) for (const e of z.querySelectorAll('*')) {
    if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
    if (e.tagName === 'BUTTON') { const b = e.getBoundingClientRect(); if (b.width < 43.5 || b.height < 43.5 || !(e.getAttribute('aria-label') || e.textContent).trim()) r.cibles.push((e.getAttribute('aria-label') || e.textContent).trim() + ' ' + Math.round(b.width) + '×' + Math.round(b.height)) }
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || e.closest('style')) continue;
    const cs = getComputedStyle(e), t = e.textContent.trim().slice(0, 30); let k = 1; if (e.ownerSVGElement) { const m = e.getScreenCTM(); k = Math.hypot(m.a, m.b) }
    if (parseFloat(cs.fontSize) * k < 11.9) r.petits.push(t); if (e.ownerSVGElement) continue;
    const b = e.getBoundingClientRect(), p = e.closest('.pa-p,.pa-a,.pa-h,.pa-s,.pa-fente');
    if (b.right > W + 1 || b.left < -1 || (p && (b.right > p.getBoundingClientRect().right + 1 || b.left < p.getBoundingClientRect().left - 1))) r.coupes.push(t + ' déborde');
    if (cs.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1 && !e.matches('.pa-nm')) r.coupes.push(t + ' tronqué');
    if (e.matches('button') && e.scrollWidth > e.clientWidth + 1) r.coupes.push(t + ' tronqué');
    /* mot coupé en deux : le texte d'un seul mot ne doit tenir que sur une ligne */
    for (const n of e.childNodes) if (n.nodeType === 3) { const g = document.createRange(); for (const m of n.textContent.matchAll(/[\p{L}\d’'-]+/gu)) { g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length); const q = [...g.getClientRects()]; if (q.length > 1 && q[q.length - 1].top > q[0].top + 4 && !/-/.test(m[0])) r.coupes.push(m[0] + ' coupé en deux') } }
  }
  r.orange = document.querySelectorAll('.u2-main').length; return r });
/* l'élément choisi, ses poignées et le volet : rien ne se cache, rien ne se recouvre */
const visible = P => P.evaluate(() => { const q = s => document.querySelector('.pa ' + s), b = e => e.getBoundingClientRect(), S = b(q('.pa-s')), c = b(q('.pa-cad')), G = [...document.querySelectorAll('.pa-g')].filter(g => g.getClientRects().length).map(b), t = 1;
  const x = (a, d) => Math.min(a.right, d.right) - Math.max(a.left, d.left) > 1 && Math.min(a.bottom, d.bottom) - Math.max(a.top, d.top) > 1;
  return { cadre: c.left >= S.left - t && c.right <= S.right + t && c.top >= S.top - t && c.bottom <= S.bottom + t, poignees: G.length === 3 && G.every(g => g.left >= S.left - 6 && g.right <= S.right + 6 && g.bottom <= S.bottom + 6 && g.top >= S.top - 6), sep: !x(G[0], G[1]) && !x(G[1], G[2]) && !x(G[0], G[2]),
    libres: G.every(g => { const n = document.elementFromPoint(g.left + g.width / 2, g.top + g.height / 2); return n && n.closest('.pa-g') }), taille: G.every(g => g.width > 43.5 && g.height > 43.5) } });

(async () => {
  for (const [fmt, w, h] of FORMATS) {
    const doigt = fmt === 'tel' || fmt === 'paysage';
    console.log(`\n--- ${fmt} ${w}×${h}, ${doigt ? 'au doigt' : 'à la souris'}`);
    const T = await start({ vp: { width: w, height: h } }), P = T.P, C = await T.c.newCDPSession(P);
    if (doigt) await C.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const tt = (type, pts) => C.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
    const toucher = async (x, y) => { if (doigt) { await tt('touchStart', [[x, y]]); await pause(40); await tt('touchEnd', []) } else await P.mouse.click(x, y); await pause(380) };
    const glisser = async (a, b, o = {}) => { const n = o.n || 14, at = i => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n];
      if (doigt) await tt('touchStart', [a]); else { await P.mouse.move(...a); await P.mouse.down() } for (let i = 1; i <= n; i++) { if (doigt) await tt('touchMove', [at(i)]); else await P.mouse.move(...at(i)); await pause(16) } await pause(60); const r = o.pendant ? await o.pendant() : null; if (doigt) await tt('touchEnd', []); else await P.mouse.up(); await pause(420); return r };
    const bouton = async s => { const b = P.locator(s).first(); await b.evaluate(n => n.closest('.pa-p,.pa-a') && n.scrollIntoView({ block: 'center' })); await pause(60); const r = await b.boundingBox(); await toucher(r.x + r.width / 2, r.y + r.height / 2) };
    const plan = () => P.evaluate(() => JSON.parse(JSON.stringify(PLAN2.lire()))), sel = () => P.evaluate(() => PLAN2.avanceEtat.sel), E = async id => (await plan()).els.find(e => e.id === id), S = async () => E(await sel());
    const pt = id => P.evaluate(id => { const p = PLAN2.lire(), b = PLAN2.boite(p, PLAN2.el(p, id)), c = PLAN2.avanceEtat.cam, r = document.querySelector('.pa-s').getBoundingClientRect(); return [r.left + (b.x + b.w / 2 - c.x) * c.k, r.top + (b.y + b.h / 2 - c.y) * c.k] }, id);
    const poignee = k => P.evaluate(k => { const r = document.querySelector(`.pa-g[data-p=${k}]`).getBoundingClientRect(); return [r.left + 22, r.top + 22] }, k);
    const choisir = async (id, t = 380) => { if (await sel() === id) return; await P.evaluate(id => PLAN2.avanceEtat.choisir(id), id); await pause(t) };
    const act = async a => { if (fmt === 'large' && ['annuler', 'retablir', 'fermer'].includes(a)) return bouton(`.pa-fente [data-a=${a}]`); return bouton(`.pa [data-a="${a}"]`) };
    const net = p => JSON.stringify(p.els.map(({ id, k, v, c, x, y, w, h, r, m, t, n, s }) => [id, k, v, c, x, y, w, h, r, m || 0, t, n, s]));
    const cap = async n => { if (CAP) await P.screenshot({ path: `${CAP}/${n}-${fmt}.png` }) };
    /* l'alerte AIS de la démonstration, qui va et vient, décalerait l'écran entre la mesure d'un bouton et l'appui */
    await P.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#u2alert{display:none!important}html.u2{--u2-al:0px!important}'; document.head.appendChild(s) }));
    await P.evaluate(() => { localStorage.setItem('theme', 'day') });
    await P.goto(T.U + 'index.html?ui=2'); await pause(2500);
    await P.evaluate(() => { const L = CLIMAT.sensors(); if (!L.length) throw new Error('pas de capteur de démonstration') });

    /* accès par le crayon du Climat, retour au Climat */
    await P.evaluate(() => U2.go('climat')); await pause(700); await P.locator('#clLayout').click(); await pause(700);
    dit(await P.evaluate(() => PLAN2.avanceEtat ? PLAN2.avanceEtat.plein() : (PLAN2.monter('avance'), PLAN2.avanceEtat.plein())), 'le crayon du Climat ouvre l’éditeur');
    await act('fermer'); dit(await P.evaluate(() => U2.view === 'climat'), 'Retour ramène au Climat');
    await P.evaluate(() => PLAN2.editer('avance')); await pause(800);
    const depart = await plan(); let n0 = depart.els.length;

    /* toucher un élément sur le plan */
    const gal = depart.els.find(e => e.k === 'gal').id; { const q = await pt(gal); await toucher(...q) }
    dit(await sel() === gal, 'toucher la cuisine la choisit');
    for (const e of depart.els) { await choisir(e.id, 260); const v = await visible(P); if (!(v.cadre && v.poignees && v.sep && v.libres && v.taille)) dit(false, 'élément ' + e.k + ' ' + e.id + ' visible avec ses poignées ' + JSON.stringify(v)) }
    dit(true, 'chaque élément choisi : cadre et trois poignées de 44 px visibles, jamais couvertes');

    /* un élément de chaque famille */
    const poses = {};
    for (const k of ['cab', 'table', 'coffre']) { if (fmt !== 'large') await act('ajouter'); await bouton(`.pa-a [data-k=${k}]`); const e = await S(); poses[k] = e && e.id; dit(e && e.k === k && (await plan()).els.length === ++n0, 'ajouter « ' + k + ' » : posé et choisi'); const v = await visible(P); dit(v.cadre && v.poignees, k + ' : visible avec ses poignées') }
    if (fmt === 'large') { const b = await P.locator('.pa-a [data-k=arm]').boundingBox(), s = await P.locator('.pa-s').boundingBox(); await glisser([b.x + 40, b.y + 25], [s.x + s.width / 2, s.y + s.height / 2]); const e = await S(); dit(e.k === 'arm' && (await plan()).els.length === n0 + 1, 'glisser une armoire de la palette au plan'); await act('annuler') }

    /* déplacer, avec et sans calage ; fluidité */
    const id = poses.table; await choisir(id); let a = await S(), q = await pt(id);
    await P.evaluate(() => { window.__e = 0; window.__l = []; const f = PLAN2.enregistrer; window.__f = f; PLAN2.enregistrer = (...x) => { __e++; return f(...x) }; const r = CLIMAT_REBUILD; window.__c = 0; window.CLIMAT_REBUILD = () => { __c++; return r() }; let t = performance.now(); window.__run = 1; const g = u => { __l.push(u - t); t = u; if (__run) requestAnimationFrame(g) }; requestAnimationFrame(g); PLAN2.avanceEtat.mesures.d = 0; PLAN2.avanceEtat.mesures.n = 0 });
    const m = await glisser(q, [q[0] + 26, q[1] + 34], { n: 45, pendant: () => P.evaluate(() => { __run = 0; const M = PLAN2.avanceEtat.mesures, l = __l.slice(2).sort((a, b) => a - b); return { e: __e, c: __c, d: M.d, n: M.n, med: l[l.length >> 1], p95: l[Math.floor(l.length * .95)], im: l.length } }) });
    let b = await S(); dit(b.x !== a.x || b.y !== a.y, 'glisser déplace l’élément'); dit(b.w === a.w && b.h === a.h, 'sa taille ne change pas');
    dit(m.e === 0 && m.c === 0 && m.d === 0, 'pendant le glissement : aucun enregistrement, aucun plan entier redessiné (' + m.n + ' calculs)'); dit(m.n <= m.im + 3, 'au plus un calcul par image'); dit(m.med < 40, `image médiane ${m.med.toFixed(1)} ms, 95 % sous ${m.p95.toFixed(1)} ms`);
    dit(await P.evaluate(() => __e === 1 && __c === 1), 'au lâcher : un seul enregistrement'); await P.evaluate(() => { PLAN2.enregistrer = __f });
    /* calage : on approche le bord de la coque, le repère paraît */
    { const e = await S(), k = await P.evaluate(() => PLAN2.avanceEtat.cam.k), but = -200, dx = (but + 7 - e.x) / 2.5 * k; q = await pt(id); const rep = await glisser(q, [q[0] + dx, q[1]], { n: 24, pendant: () => P.evaluate(() => [...document.querySelectorAll('.pa-l')].filter(l => !l.hidden).length) }); b = await S(); const pl = await plan(); const bords = pl.els.filter(z => z.id !== id).flatMap(z => [z.x, z.x + z.w, z.x - 10, z.x + z.w + 10]).concat([-200, 200, -5, 5]);
      dit(rep > 0 && bords.some(v => Math.abs(v - b.x) < .2 || Math.abs(v - b.x - b.w) < .2), 'calage : repère visible et bord aligné (x ' + b.x + ')') }
    await act('cale'); q = await pt(id); a = await S(); const rep = await glisser(q, [q[0] + 13, q[1] + 9], { pendant: () => P.evaluate(() => [...document.querySelectorAll('.pa-l')].filter(l => !l.hidden).length) }); b = await S();
    { const k = await P.evaluate(() => PLAN2.avanceEtat.cam.k); dit(rep === 0 && Math.abs(b.x - a.x - 13 / k * 2.5) < 2.5, 'sans calage : l’élément suit le geste exactement') } await act('cale');

    /* poignées */
    a = await S(); let g = await poignee('w'); const sg = (a.x + a.w / 2 > 5) ? -1 : 1; await glisser(g, [g[0] + sg * 30, g[1]]); b = await S(); dit(b.w > a.w && b.h === a.h, `largeur à la poignée (${a.w} à ${b.w})`);
    a = b; g = await poignee('h'); await glisser(g, [g[0], g[1] - 24]); b = await S(); dit(b.h < a.h && b.w === a.w && Math.abs(b.y - a.y) < .2, `longueur à la poignée (${a.h} à ${b.h})`);
    a = b; g = await poignee('r'); await toucher(...g); b = await S(); dit(b.r === (a.r + 1) % 4 && Math.abs(b.w - a.h) < 1, 'quart de tour à la poignée');
    /* volet : pas de 10 cm, forme */
    a = await S(); await act('h+'); b = await S(); dit(b.h % 10 === 0 && b.h > a.h && b.h - a.h <= 10, 'longueur au pas de 10 cm'); await act('w-'); dit((await S()).w % 10 === 0 && (await S()).w < b.w, 'largeur au pas de 10 cm');
    await act('tourner'); dit((await S()).r === (b.r + 1) % 4, 'quart de tour au volet'); await bouton('.pa-p [data-v=ronde]'); dit((await S()).v === 'ronde', 'forme par vignette');
    { const v = await visible(P); dit(v.cadre && v.poignees, 'le volet ne cache pas l’élément réglé') }

    /* renommer, dupliquer */
    await act('renommer'); await P.keyboard.press('ControlOrMeta+a'); await P.keyboard.type('Table du bord'); await act('nomok'); dit((await S()).n === 'Table du bord', 'renommer'); await pause(300); dit(await P.evaluate(() => ![...document.querySelectorAll('body *')].some(e => !e.children.length && e.textContent.trim() === 'Enregistré' && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e.parentElement).opacity > .5)), 'renommer : pas de second « Annuler » des Réglages');
    await act('dupliquer'); { const e = await S(); dit(e.id !== id && e.k === 'table' && (await plan()).els.length === ++n0, 'dupliquer : la copie est choisie') } await act('supprimer'); n0--;

    /* capteur : lier, supprimer l'élément le dit, capteur à placer */
    await choisir(poses.coffre); await act('lies'); const capt = await P.evaluate(() => { const b = document.querySelector('.pa-p [data-c]'); return b && b.dataset.c }); await bouton('.pa-p [data-c]');
    dit(((await S()).s || []).includes(capt), 'lier un capteur'); const nomCap = await P.evaluate(c => CLIMAT.sensors().find(s => s.id === c).name, capt);
    await act('supprimer'); let p = await plan(); dit(!p.els.some(e => e.id === poses.coffre) && p.els.length === n0 - 1, 'supprimer n’enlève que l’élément choisi'); const nb = await P.evaluate(() => CLIMAT.sensors().length);
    dit(await P.evaluate(n => document.querySelector('.pa-t').textContent.includes(n) && CLIMAT.sensors().some(s => s.name === n), nomCap) && !p.els.some(e => (e.s || []).includes(capt)), 'suppression : le capteur « ' + nomCap + ' » est annoncé et gardé, à placer');
    await cap('supprime'); await bouton(`.pa-p [data-o="${capt}"]`); { const i = p.els.find(e => e.k === 'gal').id; await toucher(...(await pt(i))); dit((((await S()) || {}).s || []).includes(capt), 'capteur à placer : toucher l’élément le lie') }
    await act('annuler'); await act('annuler'); p = await plan(); dit(p.els.length === n0 && (p.els.find(e => e.id === poses.coffre).s || []).includes(capt), 'annuler rend l’élément et son capteur');
    await act('retablir'); dit((await plan()).els.length === n0 - 1, 'rétablir'); await act('annuler'); dit(await P.evaluate(n => CLIMAT.sensors().length === n, nb), 'aucun capteur perdu');

    /* zoom et déplacement sans conflit */
    await P.evaluate(() => PLAN2.avanceEtat.choisir(null)); await pause(300); await act('tout'); const c0 = await P.evaluate(() => PLAN2.avanceEtat.cam), av = net(await plan()), s = await P.locator('.pa-s').boundingBox(), cx = s.x + s.width / 2, cy = s.y + s.height / 2;
    if (doigt) { await tt('touchStart', [[cx - 25, cy], [cx + 25, cy]]); for (let i = 1; i < 12; i++) { await tt('touchMove', [[cx - 25 - i * 5, cy], [cx + 25 + i * 5, cy]]); await pause(16) } await tt('touchEnd', []); await pause(300) } else { await P.mouse.move(cx, cy); for (let i = 0; i < 6; i++) { await P.mouse.wheel(0, -100); await pause(30) } await pause(300) }
    let c1 = await P.evaluate(() => PLAN2.avanceEtat.cam); dit(c1.k > c0.k * 1.5, doigt ? 'pincer agrandit le plan' : 'la molette agrandit le plan');
    if (doigt) { await glisser([cx, cy], [cx + 30, cy + 40]); const c2 = await P.evaluate(() => PLAN2.avanceEtat.cam); dit(Math.abs(c2.y - c1.y) > 5 && await sel() === null, 'un doigt sur un élément non choisi déplace le plan') }
    await act('zp'); await act('zm'); await act('tout'); dit(net(await plan()) === av, 'zoom et déplacement ne changent aucun élément'); c1 = await P.evaluate(() => PLAN2.avanceEtat.cam); dit(await P.evaluate(() => { const c = PLAN2.avanceEtat.cam, h = document.querySelector('.pa-svg .q-hull').getBoundingClientRect(), s = document.querySelector('.pa-s').getBoundingClientRect(); return h.top >= s.top - 1 && h.bottom <= s.bottom + 1 && h.height > s.height * .7 }), 'tout le bateau revient');
    /* deux doigts pendant un glissement : l'élément reprend sa place */
    if (doigt) { await choisir(gal); q = await pt(gal); await tt('touchStart', [q]); for (let i = 1; i < 6; i++) { await tt('touchMove', [[q[0] + i * 5, q[1]]]); await pause(16) } await tt('touchStart', [[q[0] + 25, q[1]], [q[0] + 25, q[1] - 90]]); await pause(30); await tt('touchEnd', []); await pause(300); dit(net(await plan()) === av, 'un second doigt annule le glissement en cours') }

    /* symétrique, côté */
    await choisir(gal); await P.evaluate(() => { const p = PLAN2.lire(); PLAN2.enregistrer({ ...p, els: p.els.filter(e => !['nav', 'eau'].includes(e.k)) }) }); await pause(300);
    await act('sym'); p = await plan(); { const j = p.els.filter(e => e.k === 'gal'); dit(j.length === 2 && Math.abs(j[0].x + j[0].w + j[1].x) < .2, 'symétrique à tribord') } await act('sym'); dit((await plan()).els.filter(e => e.k === 'gal').length === 1, 'symétrique retiré');
    await bouton('.pa-p [data-seg=b] [data-v=tb]'); dit((await S()).x > 0, 'côté tribord'); await bouton('.pa-p [data-seg=b] [data-v=bb]'); dit((await S()).x < 0, 'côté bâbord');
    await choisir((await plan()).els.find(e => e.k === 'sal').id); await bouton('.pa-p [data-t="0"]'); dit((await S()).t === '0', 'carré sans table');

    /* clavier */
    if (!doigt) { await choisir(gal); a = await S(); await P.locator('.pa-s').focus(); await P.keyboard.press('ArrowDown'); b = await S(); dit(Math.abs(b.y - a.y - 10) < .2 && b.x === a.x, 'flèche : 10 cm'); await P.keyboard.press('ArrowRight'); dit(Math.abs((await S()).x - a.x - 10) < .2, 'flèche droite : 10 cm');
      await P.keyboard.press('Control+z'); dit((await S()).y === a.y && (await S()).x === a.x, 'Ctrl Z annule la suite de flèches'); await P.keyboard.press('Control+Shift+z'); dit(Math.abs((await S()).y - a.y - 10) < .2, 'Ctrl Maj Z rétablit'); const n = (await plan()).els.length; await P.keyboard.press('d'); await pause(200); dit((await plan()).els.length === n + 1, 'D duplique'); await P.keyboard.press('Delete'); await pause(200); dit((await plan()).els.length === n, 'Suppr supprime'); await P.keyboard.press('Meta+z'); await pause(200); dit((await plan()).els.length === n + 1, 'Cmd Z annule'); await P.keyboard.press('Escape') }

    /* textes et cibles, volet ouvert puis palette */
    const verifier = async nom => { const r = await controle(P); dit(!r.petits.length, nom + ' : textes de 12 px au moins ' + r.petits.slice(0, 4)); dit(!r.coupes.length, nom + ' : rien de coupé ' + r.coupes.slice(0, 5)); dit(!r.cibles.length, nom + ' : cibles de 44 px, nommées ' + r.cibles.slice(0, 5)); dit(r.orange <= 1, nom + ' : une action orange au plus') };
    await choisir(gal); await verifier('volet'); if (fmt !== 'large') { await act('ajouter'); await verifier('palette'); await act('finaj') }

    /* catamaran : coque, même élément, glisser d'une coque à l'autre */
    await P.evaluate(() => { PLAN2.enregistrer(PLAN2.changerType(PLAN2.lire(), 'cat', 3)); PLAN2.monter('avance') }); await pause(700); await act('tout'); p = await plan();
    for (const e of p.els) { await choisir(e.id, 260); const v = await visible(P); if (!(v.cadre && v.poignees && v.sep && v.libres)) dit(false, 'catamaran, ' + e.k + ' ' + e.c + ' visible ' + JSON.stringify(v)) }
    const nav = p.els.find(e => e.k === 'nav' && e.c === 'nac').id; await choisir(nav); await bouton('.pa-p [data-seg=c] [data-v=tb]'); b = await S(); dit(b.c === 'tb' && b.w <= 190, 'emplacement tribord'); await bouton('.pa-p [data-seg=c] [data-v=nac]'); dit((await S()).c === 'nac', 'emplacement nacelle');
    const eau = p.els.find(e => e.k === 'eau' && e.c === 'tb').id; await choisir(eau); if (await P.locator('.pa-p [data-a=sym]').getAttribute('aria-checked') === 'true') await act('sym'); await act('sym'); { const pl = await plan(), e = pl.els.find(z => z.id === eau); dit(pl.els.some(z => z.k === 'eau' && z.c === 'bb' && Math.abs(z.y - e.y) < .2 && z.w === e.w), 'même élément à bâbord') }
    { await P.evaluate(() => PLAN2.avanceEtat.choisir(null)); await pause(300); await act('tout'); const i = (await plan()).els.find(e => e.k === 'gal').id; await choisir(i); const c = await P.evaluate(() => PLAN2.avanceEtat.cam), sb = await P.locator('.pa-s').boundingBox(); q = await pt(i); const but = Math.max(sb.x + 40, sb.x + (41 - c.x) * c.k); await glisser(q, [but, q[1]], { n: 30 }); dit((await S()).c === 'bb', 'glisser de la nacelle à la coque bâbord') } await cap('cata');

    /* cockpit central : coursive et cabine arrière */
    await P.evaluate(() => { PLAN2.enregistrer(PLAN2.changerType(PLAN2.lire(), 'cen', 2)); PLAN2.monter('avance') }); await pause(600); if (fmt !== 'large') await act('ajouter'); await bouton('.pa-a [data-k=cour]'); a = await S(); dit(a.k === 'cour', 'cockpit central : coursive ajoutée');
    { const i = (await plan()).els.find(e => e.k === 'cab' && e.y > 700).id; await choisir(i); a = await S(); q = await pt(i); await glisser(q, [q[0], q[1] - 30]); dit((await S()).y < a.y, 'cabine arrière déplacée') }

    /* recharger : état exact */
    const fin = await plan(), pos = await P.evaluate(() => JSON.stringify(CLIMAT.sensors().map(s => [s.id, s.x, s.y]))); await P.goto(T.U + 'index.html?ui=2'); await pause(2500); dit(net(await plan()) === net(fin) && await P.evaluate(() => JSON.stringify(CLIMAT.sensors().map(s => [s.id, s.x, s.y]))) === pos, 'recharger : état exact, capteurs compris');

    /* aperçu dans les Réglages : l'ancien éditeur n'y paraît pas */
    await P.evaluate(() => { PLAN2.editer('avance') }); await pause(500); await P.evaluate(() => PLAN2.avanceEtat.fermer(false)); await pause(400); dit(await P.evaluate(() => !document.querySelector('#blBox').getClientRects().length && !!document.querySelector('.pa-ap svg').getClientRects().length), 'aperçu dans les Réglages, sans l’ancien éditeur');

    /* bascule vers le mode simple et retour, sans rien perdre */
    dit(await P.evaluate(async () => { const v = PLAN2.simple; if (v.vide) PLAN2.simple = el => { el.innerHTML = '<div class="essai">simple</div>' }; PLAN2.editer('avance'); await new Promise(r => setTimeout(r, 500)); const a = JSON.stringify(PLAN2.lire().els); document.querySelector('.pa-fente [data-v=simple],.pa-h [data-v=simple]').click(); await new Promise(r => setTimeout(r, 400)); const parti = !document.querySelector('.pa') && !document.querySelector('.pa-fente'); PLAN2.monter('avance'); await new Promise(r => setTimeout(r, 400)); const x = parti && !!document.querySelector('.pa.plein') && a === JSON.stringify(PLAN2.lire().els); PLAN2.simple = v; return x }), 'mode simple et retour : rien de perdu');
    /* un autre écran ferme l'éditeur ; autres thèmes, allemand */
    await P.evaluate(() => U2.go('live')); await pause(400); dit(await P.evaluate(() => !document.querySelector('.pa.plein') && !document.querySelector('.pa-fente')), 'changer d’écran ferme l’éditeur');
    for (const [th, lg] of [['night', 'de'], ['red', 'nl']]) { await P.evaluate(([t, l]) => { localStorage.setItem('theme', t); const c = JSON.parse(localStorage.getItem('cfg')); c.lang = l; localStorage.setItem('cfg', JSON.stringify(c)) }, [th, lg]); await P.goto(T.U + 'index.html?ui=2'); await pause(2500); await P.evaluate(() => { PLAN2.editer('avance'); PLAN2.avanceEtat.choisir(PLAN2.lire().els.find(e => e.k === 'gal').id) }); await pause(500); await verifier(th + ', ' + lg); await cap(th + '-' + lg) }
    /* interface actuelle : rien de l'éditeur */
    await P.goto(T.U + 'index.html?ui=1'); await pause(1800); dit(await P.evaluate(() => !document.querySelector('.pa,.pa-fente') && !PLAN2.editer('avance')), 'interface actuelle inchangée');
    dit(!T.errs.length, 'aucune erreur JavaScript ' + T.errs.slice(0, 3).join(' | ')); await T.stop();
  }
  console.log(ko ? `\nECHEC : ${ko} contrôle(s), ${count()} réussis` : `\nTOUT EST BON : ${count()} contrôles`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error('ECHEC', e); process.exit(1) });
