'use strict';
/* seconde passe : corrections de la nouvelle interface, chacune déclenchée pour de vrai. */
require('./_hors-ligne');
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0, ko = 0; const T = (m, c, d) => { n++; if (c) console.log('  ✓ ' + m); else { ko++; console.log('  ✗ ÉCHEC ' + m + (d === undefined ? '' : ' ' + JSON.stringify(d).slice(0, 500))); } };
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } if (f.endsWith('.html')) r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/?ui=2';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ouvre = async (w, h, cfg) => { const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await c.addInitScript(x => { if (!localStorage.getItem('cfg')) localStorage.setItem('cfg', x); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, JSON.stringify({ src: 'demo', demoSpeed: 20, lang: 'fr', ...cfg }));
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.accept()); await p.goto(U); await pause(2000); return p; };
  const va = async (p, v) => { await p.evaluate(v => U2.go(v), v); await pause(1200); };
  const alarme = p => p.evaluate(() => { cfg.tideAl = true; cfg.tideMin = 99; D.depth = 2; T.depth = NOW(); alCheck(); });
  const fin = async p => { T('aucune erreur JavaScript', !p.errs.length, p.errs); await p.context().close(); };
  const seul = p => p.evaluate(() => { const c = [...document.querySelectorAll('#u2Curves canvas')]; return { n: c.length, traits: c.map(k => { const d = k.getContext('2d').getImageData(0, 0, k.width, k.height).data; let s = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) s++; return s; }), bas: document.querySelector('#u2Curves').getBoundingClientRect().bottom, fin: document.querySelector('#v-live').getBoundingClientRect().bottom }; });

  console.log('Direct');
  let p = await ouvre(1440, 900); await va(p, 'live'); await pause(2500); let r = await seul(p);
  T('Mac : deux courbes dessinées, jusqu’au bas de l’écran', r.n === 2 && r.traits.every(x => x > 500) && r.fin - r.bas < 40 && r.bas <= r.fin, r);
  await p.setViewportSize({ width: 390, height: 844 }); await pause(700); T('téléphone : pas de courbes, rien ne tourne', await p.evaluate(() => !document.querySelector('#u2Curves')));
  await p.setViewportSize({ width: 1440, height: 900 }); await pause(900); T('retour au grand écran : une seule paire de courbes', (await seul(p)).n === 2);
  await p.evaluate(() => { cfg.ui = '1'; history.replaceState(null, '', '/'); });
  console.log('Réglages : boutons « Voir »');
  for (const [g, v, nom] of [['map', 'map', 'Voir sur la carte'], ['dials', 'live', 'Voir dans Direct']]) {
    await va(p, 'set'); await p.evaluate(g => { const d = document.querySelector('#v-set>details[data-g=' + g + ']'); if (window.L2 && L2.select) L2.select(g); d.open = true; }, g); await pause(700);
    const x = p.locator('#v-set>details[data-g=' + g + '] .u14-voir'); await x.click(); await pause(900);
    T('« ' + nom + ' » mène à l’écran', await p.evaluate(v => U2.view === v && document.getElementById('v-' + v).classList.contains('on'), v));
  }
  await fin(p);
  p = await ouvre(844, 390); await va(p, 'live'); await alarme(p); await pause(1300);
  r = await p.evaluate(() => { const R = s => { const x = document.querySelector(s).getBoundingClientRect(); return [x.left, x.top, x.right, x.bottom]; }; const st = document.querySelector('#dialStage svg').getBoundingClientRect(); return { al: R('#u2alert'), d: R('#dialStage'), h: R('#dialTop'), c: Math.min(st.width, st.height) }; });
  T('téléphone couché, alarme : cadran ≥ 190 px', r.c >= 190, r); T('l’alarme ne couvre ni le cadran ni le ruban de cap', r.al[0] >= r.d[2] - 1 && r.al[3] <= r.h[1] + 1, r);

  console.log('Téléphone couché');
  await va(p, 'vhf'); await p.click('#vCards .vcard[data-t=mayday]'); await pause(500);
  r = await p.evaluate(() => { const l = [...document.querySelectorAll('#vSteps .vln .vt')].find(e => e.textContent.startsWith('MAYDAY MAYDAY')), a = document.querySelector('#vSteps .vasn'), x = l.getBoundingClientRect(), y = a.getBoundingClientRect(); return { x: [x.left, x.top, x.bottom], a: [y.right, y.top], h: innerHeight }; });
  T('VHF : « MAYDAY MAYDAY » visible à côté de la consigne ASN, sans défiler', r.x[2] < r.h && r.x[1] > 0 && r.x[0] >= r.a[0] && r.a[1] < r.h, r);
  await p.click('.u2v-back'); await pause(300); T('VHF : retour aux choix', await p.evaluate(() => document.querySelector('#vCards .vcard').checkVisibility()));
  await va(p, 'notes'); await p.click('#u2act .u2-main'); await pause(900); await p.fill('#nText', 'Un\nDeux\nTrois'); await pause(300);
  r = await p.evaluate(() => { const e = document.querySelector('#nText'), t = e.getBoundingClientRect(), m = document.elementFromPoint(t.left + 20, t.top + 12), k = document.elementFromPoint(t.left + 20, Math.min(t.bottom, innerHeight) - 8); return { t: [t.top, t.bottom], h: t.height, haut: m === e, bas: k === e, st: e.scrollTop, m: m && m.outerHTML.slice(0, 80) }; });
  T('Notes : le texte saisi se voit du haut au bas', r.haut && r.bas && r.st === 0, r);
  await p.click('.u2-sheet #nAdd'); await pause(900); r = await p.evaluate(async () => (await db.all('notes')).find(x => x.text === 'Un\nDeux\nTrois')); T('Notes couché : position, vent et cap enregistrés avec la note', !!r && r.lat != null && r.lon != null && r.ctx && r.ctx.hdg != null && (r.ctx.tws != null || r.ctx.aws != null), r);
  await fin(p);

  console.log('Carte');
  for (const [w, h] of [[390, 844], [844, 390], [800, 1280], [1440, 900]]) {
    p = await ouvre(w, h, { demoSpeed: 1 }); /* à ×20 sur une machine chargée, le vent de la démo se périme entre deux mesures */ await va(p, 'map'); await alarme(p); await p.evaluate(() => U2CARTE.volet('laylines')); await p.waitForFunction(() => !document.querySelector('.u2-sheet button[aria-label*="lus"]').disabled, null, { timeout: 15000 }); await pause(600);
    const avant = await p.evaluate(() => JSON.stringify(cfg)), vol = () => p.evaluate(() => document.querySelector('.u2-sheet-b, .u2-sheet').innerText), txt = await vol();
    await p.locator('.u2-sheet button[aria-label*="lus"],.u2-sheet button:text-is("+")').first().click(); await pause(500);
    r = await p.evaluate(() => { const e = document.getElementById('u4msg'), k = e && e.querySelector('button'); if (!k) return { e: e && e.textContent }; const x = k.getBoundingClientRect(), t = document.elementFromPoint(x.x + x.width / 2, x.y + x.height / 2); return { vu: e.checkVisibility(), touche: k.contains(t), par: t && t.outerHTML.slice(0, 90) }; });
    T(w + '×' + h + ' : volet ouvert, message avec « Annuler » visible et touchable', r.vu && r.touche, r);
    if (r.touche) { await p.click('#u4msg button'); await pause(900); T('« Annuler » rend la valeur d’avant, le volet la montre', await p.evaluate(() => JSON.stringify(cfg)) === avant && await vol() === txt, [txt, await vol()]); }
    if (w === 800) { r = await p.evaluate(() => { const s = document.querySelector('.u2-sheet').getBoundingClientRect(), c = document.querySelector('.u2-sheet .u2-sh-x').getBoundingClientRect(), t = document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2); return { carte: (s.left - 72) / (innerWidth - 72), croix: !!t.closest('.u2-sh-x') }; }); T('tablette debout : la carte garde plus de 55 % de la largeur, la croix du volet reste touchable sous une alarme', r.carte > .55 && r.croix, r); }
    await fin(p);
  }

  console.log('Proposition de recalcul');
  for (const [w, h] of [[390, 844], [844, 390], [1024, 768], [1440, 900]]) {
    p = await ouvre(w, h); const mal = [];
    for (const v of ['energy', 'wx', 'map', 'live', 'trips']) { await va(p, v); await alarme(p); await pause(300); await p.evaluate(() => { RTW.pending = true; /* sans route en démo, la veille le retirerait à la seconde suivante */ rtBan('Tu es à 3,5 NM de la route prévue.', '<button class="b" data-rtb="go" style="min-height:44px">Recalculer depuis ma position</button><button class="b sec" data-rtb="later" style="min-height:44px">Plus tard</button>'); }); await pause(300);
      mal.push(...await p.evaluate(v => { const b = document.querySelector('#rtBan').getBoundingClientRect(), k = document.querySelector('#rtBan [data-rtb=later]').getBoundingClientRect(), t = document.elementFromPoint(k.x + k.width / 2, k.y + k.height / 2); const o = [...document.querySelectorAll('#u2nav,#u2act,#u2bar,#u2band,#u2alert,.u2-seg,#u2cmd button')].filter(e => e.checkVisibility()).filter(e => { const r = e.getBoundingClientRect(); return r.width && r.left < b.right - 1 && r.right > b.left + 1 && r.top < b.bottom - 1 && r.bottom > b.top + 1; }).map(e => v + ' couvre ' + (e.id || e.className || e.dataset.c)); if (!t || !t.closest('[data-rtb=later]')) o.push(v + ' « Plus tard » inaccessible'); return o; }, v)); await p.click('#rtBan [data-rtb=later]'); T(w + '×' + h + ' ' + v + ' : « Plus tard » le retire', await p.evaluate(() => { RTW.pending = false; return !document.querySelector('#rtBan').checkVisibility(); })); }
    T(w + '×' + h + ' : ne couvre ni titre, ni onglets, ni alarme, ni boutons', !mal.length, mal); await fin(p);
  }

  console.log('Météo et Formalités');
  p = await ouvre(390, 844); await va(p, 'wx');
  const bt = p.locator('.uw-dw [data-depwx=tab]'); T('Météo, « Maintenant » : « Consigner dans le journal » visible', await bt.isVisible());
  if (await bt.isVisible()) { await bt.click(); await pause(700); T('la météo est consignée', await p.evaluate(() => /consignée/.test(document.querySelector('.depWxMsg:not(:empty)').textContent))); }
  await va(p, 'formal'); await p.evaluate(() => [...document.querySelectorAll('#fmTabs [data-t]')][1].click()); await pause(500);
  T('Formalités, équipage : rien ne sort de l’écran', await p.evaluate(() => [...document.querySelectorAll('#fmBody>*,#fmBody .mut,#fmBody button')].filter(e => !e.closest('table')).every(e => e.getBoundingClientRect().right <= innerWidth)));
  await fin(p);
  await b.close(); srv.close(); console.log(ko ? '✗ ' + ko + ' ÉCHEC(S) sur ' + n : 'OK : ' + n + ' contrôles'); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('✗ ÉCHEC ' + e.stack); process.exit(1); });
