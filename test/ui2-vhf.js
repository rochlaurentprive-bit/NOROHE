'use strict';
/* VHF et Formalités. Les messages doivent être identiques au caractère près entre
   la version d'avant le lot (référence git), l'ancienne interface et la nouvelle, avec les mêmes données.
   Usage : flock /tmp/testslot1 env NODE_PATH=/opt/npm-tools/node_modules node test/ui2-vhf.js
   VHF_REF=<index.html de référence> (défaut : git show 513e1ab9:www/index.html) */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0, ko = 0; const T_ = (m, c, d) => { n++; if (c) console.log('  ✓ ' + m); else { ko++; console.log('  ✗ ÉCHEC ' + m + (d === undefined ? '' : ' ' + JSON.stringify(d).slice(0, 600))); } };
let REF = null; try { REF = process.env.VHF_REF ? fs.readFileSync(process.env.VHF_REF) : cp.execFileSync('git', ['show', '513e1ab9:www/index.html'], { cwd: path.join(__dirname, '..'), maxBuffer: 64e6 }); } catch (e) {}
const TYPES = ['mayday', 'panpan', 'securite', 'relay', 'cancel', 'routine', 'check'], LANGS = ['fr', 'en', 'nl', 'de', 'es'];
const JEUX = ['complet', 'sans position', 'sans indicatif ni MMSI', 'homme à la mer', 'rien'];
const FORMATS = [[390, 844], [844, 390], [800, 1280], [1440, 900]];

async function ouvre(b, url, vp) {
  const c = await b.newContext({ viewport: { width: vp[0], height: vp[1] }, serviceWorkers: 'block' });
  await c.addInitScript(() => { if (!localStorage.getItem('cfg')) localStorage.setItem('cfg', JSON.stringify({ src: 'signalk', lang: 'fr', boat: 'Albatros', look: 'relief' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(url); await pause(2500);
  await p.evaluate(() => {
    const figer = (o, k, v) => Object.defineProperty(o, k, { configurable: true, enumerable: true, get: () => v, set: () => {} });
    window.closeSrc = () => {}; /* la reconnexion de la source ne vide plus les heures figées */
    /* horloge arrêtée pour de bon */
    figer(CLK, 'v', Date.UTC(2026, 11, 28, 12, 0, 0)); figer(CLK, 'base', 0); figer(CLK, 'k', 0);
    window.perdre = () => { const h = NOW() - 60000; figer(T, 'lat', h); figer(T, 'lon', h); };
    window.jeu = j => {
      const vide = j === 'rien', ids = j === 'sans indicatif ni MMSI' || vide;
      IDENT.set('name', vide ? '' : 'Albatros'); IDENT.set('call', ids ? '' : 'ON4ABC'); IDENT.set('mmsi', ids ? '' : '205123456'); IDENT.set('type', 'sail'); IDENT.set('loa', '10.6');
      const s = IDENT.S(); s.crew.length = 0; if (!vide) ['a', 'b', 'c'].forEach(i => s.crew.push({ id: i, first: i, last: 'X', aboard: true }));
      /* position figée : aucune source de données ne peut la retoucher pendant le relevé */
      figer(D, 'lat', 51.3807); figer(D, 'lon', 3.8535); const h = (j === 'sans position' || vide) ? NOW() - 60000 : NOW(); figer(T, 'lat', h); figer(T, 'lon', h);
      MOB = j === 'homme à la mer' ? { active: true, t: NOW() - 120000, lat: 51.39, lon: 3.86 } : null;
      const f = vide ? '' : 1;
      VHF.set({ nature: f && 'flood', assist: f && 'imm', hz: f && 'haz1', hzx: '', wch: f && '67', stn: f && 'Vlissingen', chan: f && '9', eta: f && '18:00', nights: f && '2', intent: '', aT: f && '11:40', rT: f && '11:45', rName: f && 'Cormoran', rPos: f && '51° 14′ N 002° 55′ E', rNat: f && 'incendie', rAs: f && 'assistance immédiate', rf: '', rb: '', rd: '', req: 'berth' });
    };
  });
  return p;
}
/* tout ce qui se lit : écran principal puis mode lecture, étape par étape */
const releve = p => p.evaluate(async ([types, langs, jeux]) => {
  const tick = () => new Promise(r => setTimeout(r, 0)), R = {}; let caches = [];
  /* seule différence voulue depuis l'essai 18 : la consigne du relais ne dit plus « ci-dessous », et les champs sont sous elle en mode lecture (retirés ici, vérifiés plus bas) */
  const net = t => t.replace('complète les champs ci-dessous.', 'complète les champs.');
  go('vhf'); await tick();
  for (const j of jeux) for (const t of types) for (const l of langs) {
    jeu(j); VHF.set({ type: t, lang: l }); await tick();
    const k = j + ' | ' + t + ' | ' + l;
    const els = [...document.querySelectorAll('#vSteps :is(.vh,.vln .vt,.vln .vs,.vasn li)')];
    const s = document.getElementById('v-vhf'); const u2 = document.documentElement.classList.contains('u2');
    if (u2) { s.dataset.u2view = 'msg'; els.forEach(e => { if (e.textContent && !e.checkVisibility()) caches.push(k + ' : ' + e.textContent); }); }
    R[k] = { texte: VHF.text(t), ecran: els.map(e => net(e.textContent)), lecture: [] };
    VHF.readOpen(); await tick();
    for (let i = 0; i < 9; i++) { const r = document.getElementById('vhfRead'); if (!r) break; { const q = document.getElementById('vrB').cloneNode(true); q.querySelectorAll('.u2v-rel').forEach(e => e.remove()); R[k].lecture.push(net(q.textContent)); } document.getElementById('vrN').click(); await tick(); }
  }
  return { R, caches };
}, [TYPES, LANGS, JEUX]);
const compare = (a, b) => Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
const ecart = (a, b, k) => k && ['texte', 'ecran', 'lecture'].filter(c => JSON.stringify(a[k][c]) !== JSON.stringify(b[k][c])).map(c => { const x = JSON.stringify(a[k][c]), y = JSON.stringify(b[k][c]); let i = 0; while (x[i] === y[i]) i++; return [c, x.slice(i - 60, i + 80), y.slice(i - 60, i + 80)]; });
const lus = R => Object.values(R).reduce((s, x) => s + x.texte.length + x.ecran.join('').length + x.lecture.join('').length, 0);

(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; if (u === '/ref' && REF) { r.setHeader('content-type', 'text/html; charset=utf-8'); return r.end(REF); } const f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } if (f.endsWith('.html')) r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

  console.log('Messages : égalité stricte');
  const v1 = await ouvre(b, U + '?ui=1', [1440, 900]), v2 = await ouvre(b, U + '?ui=2', [1440, 900]);
  T_('ancienne et nouvelle interfaces bien actives', await v1.evaluate(() => !U2.on) && await v2.evaluate(() => U2.on));
  const A = await releve(v1), B = await releve(v2), combis = JEUX.length * TYPES.length * LANGS.length;
  T_(combis + ' combinaisons (jeux × messages × langues) relevées, ' + lus(A.R) + ' caractères', Object.keys(A.R).length === combis && Object.keys(B.R).length === combis && Object.values(A.R).every(x => x.texte.length > 40 && x.ecran.length && x.lecture.length > 1));
  T_('texte, écran et mode lecture identiques : ancienne = nouvelle', !compare(A.R, B.R).length, [compare(A.R, B.R).slice(0, 5), ecart(A.R, B.R, compare(A.R, B.R)[0])]);
  { const r = await v2.evaluate(async () => { const at = ms => new Promise(r => setTimeout(r, ms)); jeu('complet'); VHF.set({ type: 'relay', lang: 'fr', rName: '' }); VHF.readOpen(); await at(50); const n = document.querySelectorAll('#vhfRead .u2v-rel input').length, i = document.getElementById('vr_rName'); i.value = 'Goéland'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('vrN').click(); await at(50); const t = document.getElementById('vrB').textContent; document.getElementById('vrX').click(); await at(50); return { n, dit: /GOÉLAND/.test(t), ecran: (document.getElementById('vf_rName') || {}).value }; });
    T_('relais : cinq champs dans le mode lecture, repris dans le message et sur l’écran', r.n === 5 && r.dit && r.ecran === 'Goéland', r); }
  T_('aucune ligne du message masquée dans la nouvelle interface', !B.caches.length, B.caches.slice(0, 5));
  if (REF) {
    const v0 = await ouvre(b, U + 'ref?ui=1', [1440, 900]), Z = await releve(v0);
    T_('identiques à la version d’avant le lot (référence)', !compare(Z.R, A.R).length && !compare(Z.R, B.R).length, compare(Z.R, B.R).slice(0, 5));
  } else console.log('  (référence git absente : comparaison avec la version d’avant non faite)');
  const m = A.R['complet | mayday | fr'].texte, s = A.R['sans position | mayday | fr'].texte, i = A.R['sans indicatif ni MMSI | mayday | fr'].texte;
  T_('les jeux sont bien distincts (position, POSITION INCONNUE, blancs)', /51° 22\.84′ N/.test(m) && /POSITION INCONNUE/.test(s) && !/51°/.test(s) && /\[indicatif\]/.test(i) && /\[MMSI\]/.test(i), [m, s]);

  console.log('Ancienne interface inchangée');
  const dom = p => p.evaluate(() => { jeu('complet'); VHF.set({ type: 'mayday', lang: 'fr' }); go('vhf'); const a = document.getElementById('v-vhf').outerHTML; go('formal'); return [a, document.getElementById('v-formal').outerHTML]; });
  if (REF) { const x = await ouvre(b, U + 'ref?ui=1', [390, 844]), y = await ouvre(b, U + '?ui=1', [390, 844]); const dx = await dom(x), dy = await dom(y); T_('VHF : même page qu’avant le lot', dx[0] === dy[0]); T_('Formalités : même page qu’avant le lot', dx[1] === dy[1]); }
  
  console.log('Perte du GPS, les deux interfaces');
  for (const ui of ['1', '2']) {
    const p = await ouvre(b, U + '?ui=' + ui, [390, 844]), nom = ui === '1' ? 'ancienne interface' : 'nouvelle interface';
    const lit = id => p.evaluate(i => document.getElementById(i).textContent, id), sans = t => t.includes('POSITION INCONNUE') && !t.includes('51° 22');
    await p.evaluate(() => { jeu('complet'); VHF.set({ type: 'mayday', lang: 'fr' }); go('vhf'); document.getElementById('v-vhf').dataset.u2view = 'msg'; }); await pause(500);
    /* écran principal, un champ gardant le focus */
    const foc = await p.evaluate(() => { document.getElementById('vf_nature').focus(); return document.activeElement.id; }), e0 = await lit('vSteps');
    await p.evaluate(() => perdre()); await pause(2400); const e1 = await lit('vSteps');
    T_(nom + ' : écran, champ actif, position effacée en 2 s', foc === 'vf_nature' && e0.includes('51° 22') && sans(e1) && await p.evaluate(() => document.activeElement.id === 'vf_nature'), [foc, e0.slice(0, 200), e1.slice(0, 200)]);
    /* mode lecture, à l'étape du message : même étape, même défilement */
    await p.evaluate(() => { jeu('complet'); VHF.set({ type: 'mayday' }); document.activeElement.blur(); VHF.readOpen(); }); await pause(300); await p.click('#vrN'); await p.click('#vrN'); await pause(300);
    const pt = () => p.evaluate(() => [...document.querySelectorAll('#vrD i')].findIndex(x => x.classList.contains('on'))), y = () => p.evaluate(() => document.getElementById('vrB').scrollTop);
    const l0 = await lit('vrB'), k0 = await pt(); await p.evaluate(() => { document.getElementById('vrB').scrollTop = 40; }); const y0 = await y();
    await p.evaluate(() => perdre()); await pause(2400); const l1 = await lit('vrB');
    T_(nom + ' : mode lecture, position effacée en 2 s, même étape, même endroit', l0.includes('51° 22') && sans(l1) && await pt() === k0 && Math.abs(await y() - y0) < 2, [l0, l1, k0, y0, await y()]);
    await p.evaluate(() => jeu('complet')); await pause(2400); T_(nom + ' : la position revient dès que le GPS revient', (await lit('vrB')).includes('51° 22'));
    /* sans changement, rien n'est repeint sous les yeux de celui qui lit */
    const rep = await p.evaluate(async () => { let n = 0; const o = new MutationObserver(() => n++); o.observe(document.getElementById('vrB'), { childList: true }); await new Promise(r => setTimeout(r, 2500)); o.disconnect(); return n; });
    T_(nom + ' : texte stable tant que rien ne change', rep === 0, rep); T_(nom + ' : aucune erreur JavaScript', !p.errs.length, p.errs); await p.context().close();
  }
  const r2 = await ouvre(b, U, [390, 844]); await r2.evaluate(() => { cfg.ui = '1'; U2.sync(); }); await pause(500);
  const aller = await r2.evaluate(async () => { const t = () => new Promise(r => setTimeout(r, 300)); const forme = () => ['v-vhf', 'v-formal'].map(i => [...document.getElementById(i).querySelectorAll('[id]')].map(e => e.id + '<' + e.parentNode.className).join()); jeu('complet'); go('vhf'); go('formal'); const a = forme(); cfg.ui = '2'; U2.sync(); go('formal'); await t(); go('vhf'); await t(); const pendant = !!document.querySelector('.u2v-rows'); cfg.ui = '1'; U2.sync(); await t(); go('vhf'); go('formal'); const z = forme(); return { pendant, pareil: JSON.stringify(a) === JSON.stringify(z), reste: document.querySelectorAll('[class*=u2v-],[class*=u2f-]').length }; });
  T_('aller puis retour : tout est remis à sa place', aller.pendant && aller.pareil && !aller.reste, aller);

  for (const [w, h] of FORMATS) {
    const f = w + '×' + h; console.log('Format ' + f);
    const p = await ouvre(b, U + '?ui=2', [w, h]);
    await p.evaluate(() => { jeu('complet'); VHF.set({ type: 'panpan', lang: 'fr' }); U2.go('vhf'); }); await pause(500);
    const c = await p.evaluate(() => { const e = document.querySelector('#vCards .vcard'), r = e.getBoundingClientRect(), x = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); const mots = [...document.querySelectorAll('#vCards .vcard b')].slice(0, 3).map(b => b.checkVisibility() && b.textContent); return { t: e.dataset.t, mots, h: r.height, haut: r.top, bas: r.bottom, vh: innerHeight, dessus: e.contains(x), sy: scrollY }; });
    T_('MAYDAY en premier, puis PAN PAN et SÉCURITÉ, avec leur mot', c.t === 'mayday' && c.mots.join() === 'MAYDAY,PAN PAN,SÉCURITÉ', c);
    T_('MAYDAY à l’écran dès l’ouverture, sans défiler, ≥ 56 px', c.sy === 0 && c.dessus && c.h >= 56 && c.haut >= 0 && c.bas <= c.vh, c);
    await p.click('#vCards .vcard[data-t=mayday]'); await pause(400);
    const msg = await p.evaluate(() => { const l = [...document.querySelectorAll('#vSteps .vln .vt')], e = l.find(x => x.textContent.startsWith('MAYDAY MAYDAY')); return { type: VHF.get().type, vu: !!e && e.checkVisibility(), taille: e && parseFloat(getComputedStyle(e).fontSize), pos: l.some(x => x.textContent.includes('51° 22.84′ N') && x.checkVisibility()), utc: l.some(x => x.textContent === 'UTC 12:00') }; });
    T_('un appui : message MAYDAY affiché en grand, position et heure', msg.type === 'mayday' && msg.vu && msg.taille >= 22 && msg.pos && msg.utc, msg);
    const mes = await p.evaluate(() => { const s = document.getElementById('v-vhf'), petits = [], courts = [], coupes = []; s.querySelectorAll('*').forEach(e => { if (!e.checkVisibility()) return; if ([...e.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12) petits.push(e.textContent.slice(0, 30)); if (e.matches('button,a,select,input:not([type=checkbox])') && e.getBoundingClientRect().height < 43.5) courts.push(e.outerHTML.slice(0, 80)); if (e.matches('.vln .vt,.vln .vs,b,small') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth) coupes.push(e.textContent.slice(0, 40)); }); return { petits, courts, coupes, large: document.documentElement.scrollWidth - innerWidth }; });
    T_('textes ≥ 12 px, cibles ≥ 44 px, rien de coupé ni qui déborde', !mes.petits.length && !mes.courts.length && !mes.coupes.length && mes.large <= 0, mes);
    if (h < 500) { /* couché : le message prend toute la largeur, la consigne ASN à côté ; retour aux choix par la flèche */ T_('couché : message sur toute la largeur', await p.evaluate(() => !document.querySelector('#vCards .vcard').checkVisibility() && document.querySelector('#vSteps').checkVisibility())); await p.click('.u2v-back'); await pause(300); T_('retour aux choix', await p.evaluate(() => document.querySelector('#vCards .vcard').checkVisibility())); await p.click('#vCards .vcard[data-t=mayday]'); await pause(300); }
    else if (w >= 700) T_('choix et message ensemble à l’écran', await p.evaluate(() => document.querySelector('#vCards .vcard').checkVisibility() && document.querySelector('#vSteps').checkVisibility()));
    else { await p.click('.u2v-back'); await pause(300); T_('retour aux choix', await p.evaluate(() => document.querySelector('#vCards .vcard').checkVisibility() && !document.querySelector('#vSteps').checkVisibility())); await p.click('#vCards .vcard[data-t=mayday]'); await pause(300); }
    await p.screenshot({ path: '/tmp/L12/vhf-msg-' + w + '.png' });
    /* la position se perd écran ouvert, un champ ayant le focus */
    await p.evaluate(() => { const s = document.getElementById('vf_nature'); s.focus(); perdre(); }); await pause(2400);
    const np = await p.evaluate(() => { const t = document.getElementById('vSteps').textContent, m = document.querySelector('.u2v-manque'); return { inc: t.includes('POSITION INCONNUE'), vieux: t.includes('51° 22'), bandeau: m.checkVisibility() && m.textContent }; });
    T_('position perdue : POSITION INCONNUE et bandeau, aucune ancienne position', np.inc && !np.vieux && /Position : inconnue/.test(np.bandeau), np);
    await p.evaluate(() => { jeu('complet'); VHF.set({ type: 'mayday' }); document.activeElement.blur(); }); await pause(300); await p.evaluate(() => VHF.readOpen()); await pause(300); await p.click('#vrN'); await p.click('#vrN'); await pause(300);
    const av = await p.evaluate(() => document.getElementById('vrB').textContent); await p.evaluate(() => { perdre(); }); await pause(2400); const ap = await p.evaluate(() => document.getElementById('vrB').textContent);
    T_('mode lecture : la position perdue ne reste pas affichée', av.includes('51° 22') && ap.includes('POSITION INCONNUE') && !ap.includes('51° 22'), [av, ap]);
    await p.evaluate(() => { document.getElementById('vrX').click(); jeu('sans indicatif ni MMSI'); VHF.set({ type: 'mayday' }); }); await pause(400);
    const ni = await p.evaluate(() => { const m = document.querySelector('.u2v-manque'); return { bandeau: m.checkVisibility() && m.textContent, blancs: [...document.querySelectorAll('#vSteps .mbhole')].filter(e => e.checkVisibility()).map(e => e.textContent) }; });
    T_('sans indicatif ni MMSI : blancs et bandeau bien visibles', /Indicatif : à compléter/.test(ni.bandeau) && /MMSI : à compléter/.test(ni.bandeau) && ni.blancs.includes('[indicatif]') && ni.blancs.includes('[MMSI]'), ni);
    await p.evaluate(() => { jeu('homme à la mer'); VHF.set({ type: 'panpan', nature: '' }); U2.go('live'); }); await pause(300); await p.evaluate(() => U2.go('vhf')); await pause(500);
    T_('MOB actif, entrée par le menu : MAYDAY « homme à la mer » présélectionné', await p.evaluate(() => VHF.get().type === 'mayday' && VHF.get().nature === 'mob' && document.querySelector('#vSteps').checkVisibility()));
    await p.evaluate(() => { MOB = null; });
    /* Formalités */
    await p.evaluate(() => { jeu('complet'); U2.go('formal'); }); await pause(500);
    const fo = await p.evaluate(() => { const v = i => !!document.getElementById(i) && document.getElementById(i).checkVisibility(); const g = s => document.querySelector(s); return { tabs: document.querySelectorAll('#fmTabs [data-t]').length, body: v('fmBody'), ver: v('fmVer'), warn: g('#v-formal .mbwarn').checkVisibility(), champs: ['fmFrom', 'fmTo', 'fmDate'].map(v), large: document.documentElement.scrollWidth - innerWidth }; });
    const large = w >= 1000 || h < 500;
    T_('Formalités : onglets, contenu, date de vérification et avertissement visibles', fo.tabs === 4 && fo.body && fo.ver && fo.warn && fo.large <= 0 && fo.champs.every(x => x === large), fo);
    if (!large) { await p.click('.u2f-sum .u2f-row'); await pause(200); T_('« Modifier » ouvre pays et date', await p.evaluate(() => ['fmFrom', 'fmTo', 'fmDate'].every(i => document.getElementById(i).checkVisibility()))); }
    await p.click('.u2f-src .u2f-row'); await pause(200); T_('sources officielles : liens ouverts', await p.evaluate(() => [...document.querySelectorAll('#fmLinks a')].length > 0 && [...document.querySelectorAll('#fmLinks a')].every(a => a.checkVisibility())));
    await p.screenshot({ path: '/tmp/L12/formal-' + w + '.png' });
    await p.click('.u2f-bord .u2f-row'); await pause(400); T_('bateau et équipage : lien vers les Réglages, pas de second champ', await p.evaluate(() => document.getElementById('v-set').classList.contains('on') && !document.querySelector('#v-formal input[id^=id_]')));
    await p.evaluate(() => U2.go('plus')); await pause(300); T_('Formalités dans « Plus »', await p.evaluate(() => { const t = document.querySelector('.u2-tile[data-u2v=formal]'); return !!t && t.checkVisibility() && !t.textContent.includes('undefined'); }));
    T_('aucune erreur JavaScript', !p.errs.length, p.errs); await p.context().close();
  }
  await b.close(); srv.close(); console.log(ko ? '✗ ' + ko + ' ÉCHEC(S) sur ' + n : 'OK : ' + n + ' contrôles'); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('✗ ÉCHEC ' + e.stack); process.exit(1); });
