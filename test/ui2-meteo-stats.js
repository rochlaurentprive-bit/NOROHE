'use strict';
/* Nouvelle interface : Météo et Statistiques.
   Usage : flock /tmp/testslot1 env NODE_PATH=/opt/npm-tools/node_modules node test/ui2-meteo-stats.js [--captures dossier] [--theme red] [--lang de]
   Quatre formats ; statistiques vides, un trajet, beaucoup de trajets ; totaux comparés aux données d'essai ;
   météo simulée, périmée, hors ligne avec et sans prévision gardée ; marées ; ancienne interface inchangée. Aucune requête hors de la machine. */
process.env.TZ = 'Europe/Brussels';
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), URL_ = 'http://norohe.test/index.html';
const arg = n => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
const CAP = arg('captures'), THEME = arg('theme') || 'day', LANG = arg('lang') || 'fr';
const FORMATS = [['tel', 390, 844], ['paysage', 844, 390], ['tab', 800, 1280], ['mac', 1440, 900]];
let ok = 0, ko = 0;
const t = (c, m) => { if (c) ok++; else { ko++; console.log('ECHEC : ' + m); } };

/* ---- données d'essai : trajets le long d'un méridien, valeurs connues ---- */
const R = 3440.065, hav = (a, b) => { const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
function trajet(id, date, heures, milles, o = {}) {
  const start = new Date(date).getTime(), n = 20, points = [];
  for (let i = 0; i <= n; i++) points.push({ t: start + i * heures * 3600e3 / n, lat: 47 + i * milles / 60 / n, lon: -3, sog: i === 10 ? (o.smax || 7) : 5, tws: o.sansVent ? null : (i === 12 ? (o.wmax || 18) : 9 + (i % 3) * 4), rpm: i <= (o.moteur || 0) && i ? 1500 : 0 });
  return { id, name: o.name || 'Sortie ' + id, start, end: start + heures * 3600e3, points, log: [], crew: o.crew || '' };
}
const UN = [trajet('u1', '2026-07-11T09:00', 4, 20, { name: 'Glénan – Belle-Île', moteur: 5, smax: 7.4, wmax: 23 })];
const BEAUCOUP = [...UN];
['2025-05-03', '2025-07-19', '2025-09-06', '2026-04-18', '2026-05-09', '2026-05-30', '2026-06-20', '2026-07-25', '2026-08-15', '2026-09-05', '2026-10-03', '2026-05-16', '2026-06-27', '2026-08-01']
  .forEach((d, i) => BEAUCOUP.push(trajet('m' + i, d + 'T10:00', 3 + i % 4, 8 + i, { moteur: i % 3 * 3, smax: 6 + i / 10, wmax: 14 + i, name: i % 2 ? 'La Trinité – Groix' : 'Lorient – Port-Louis' })));
function attendu(L) {
  let dist = 0, dur = 0, eng = 0, smax = 0, wmax = 0;
  L.forEach(x => x.points.forEach((p, i) => { if (i) dist += hav(x.points[i - 1], p); if (i && p.rpm > 300) eng += (p.t - x.points[i - 1].t) / 1000; smax = Math.max(smax, p.sog); if (p.tws > wmax) wmax = p.tws; }));
  L.forEach(x => dur += (x.end - x.start) / 1000);
  return { n: L.length, dist, dur, eng, smax, wmax };
}
const fr = (v, d = 1) => v.toFixed(d).replace('.', ',');
const hm = s => { s = Math.round(s); return Math.floor(s / 3600) + ' h ' + String(Math.floor(s % 3600 / 60)).padStart(2, '0'); };

async function ouvrir(b, f, { ui = 2, src = 'ydwg', theme = THEME, lang = LANG } = {}) {
  const [, width, height] = FORMATS[f];
  const c = await b.newContext({ viewport: { width, height }, hasTouch: f < 3, serviceWorkers: 'block', timezoneId: 'Europe/Brussels', locale: 'fr-BE' });
  await c.route('**/*', r => { const u = new URL(r.request().url()), file = path.join(WWW, decodeURIComponent(u.pathname)); return u.hostname === 'norohe.test' && file.startsWith(WWW) && fs.existsSync(file) ? r.fulfill({ path: file }) : r.abort(); });
  await c.addInitScript(([src, theme, lang]) => { if (localStorage.cfg) return; localStorage.cfg = JSON.stringify({ src, ydHost: '127.0.0.1', ydPort: 9, lang, boat: 'Albatros', look: 'relief' }); localStorage.ackResp = '1'; localStorage.piInit = '1'; localStorage.theme = theme; }, [src, theme, lang]);
  const p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(URL_ + '?ui=' + ui); await p.waitForTimeout(1800);
  return { c, p, errs };
}
const aller = async (p, v) => { await p.evaluate(v => window.U2 && U2.on ? U2.go(v) : go(v), v); await p.waitForTimeout(700); };
const photo = async (p, nom, f) => { if (!CAP) return; fs.mkdirSync(CAP, { recursive: true }); await p.screenshot({ path: path.join(CAP, nom + '-' + FORMATS[f][0] + '.png'), fullPage: true }); };
/* débordement, textes sous 12 px (SVG à l'échelle compris), commandes sous 44 px, valeurs coupées */
const controle = p => p.evaluate(() => {
  const s = document.querySelector('section.on'), out = [], zones = [s, document.getElementById('u2bar')].filter(Boolean);
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('débordement horizontal ' + document.documentElement.scrollWidth);
  for (const z of zones) for (const e of z.querySelectorAll('*')) {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('[hidden]') || getComputedStyle(e).visibility === 'hidden') continue;
    const svg = e.closest('svg'), texte = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (texte && e.tagName !== 'OPTION' && e.tagName !== 'STYLE') { let px = parseFloat(getComputedStyle(e).fontSize);
      if (svg && svg.viewBox.baseVal && svg.viewBox.baseVal.width) px *= svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      if (px < 11.9) out.push('texte ' + px.toFixed(1) + ' px : ' + e.textContent.trim().slice(0, 40)); }
    if (!svg && e.matches('button,select,input:not([type=checkbox]):not([type=range]):not([type=hidden]),[role=button]') && (r.height < 43.5 || r.width < 43.5)) out.push('cible ' + Math.round(r.width) + '×' + Math.round(r.height) + ' : ' + (e.id || e.className || e.textContent.slice(0, 20)));
    if (!svg && e.matches('.st-tiles b,.st-hb b,.uw-row>*,.uw-tiles b,.st-ax span,.st-bars em') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth) out.push('valeur coupée : ' + e.textContent);
    if (!svg && !e.closest('#u2bar') && (r.right > innerWidth + 1 || r.left < -1)) out.push('hors écran : ' + (e.id || e.className || e.tagName));
  }
  return [...new Set(out)].slice(0, 8);
});
const verifie = async (p, quoi) => { const o = await controle(p); t(!o.length, quoi + ' : ' + o.join(' | ')); };
const semer = (p, L) => p.evaluate(async L => { for (const x of await db.all('trips')) await db.del('trips', x.id); for (const x of L) await db.put('trips', x); await renderStats(); }, L);
const tuiles = p => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#statsBox .st-tiles>div')].map(d => [d.dataset.k, d.querySelector('b').textContent])));

async function stats(b, f) {
  const nom = FORMATS[f][0], { c, p, errs } = await ouvrir(b, f);
  await aller(p, 'stats');
  t(await p.locator('#statsBox .st-hello').count() === 1 && await p.locator('#statsBox .st-hello li').count() === 6 && await p.locator('#statsBox .u2-main').count() === 1, nom + ' vide : état d’accueil');
  await verifie(p, nom + ' stats vide'); await photo(p, 'stats-vide', f);

  for (const [L, lib] of [[UN, 'un trajet'], [BEAUCOUP, 'beaucoup']]) {
    await semer(p, L); await p.waitForTimeout(500);
    const S = L.filter(x => x.id[0] !== 'm' || new Date(x.start).getFullYear() === 2026), a = attendu(S), v = await tuiles(p), pct = Math.round(a.eng / a.dur * 100);
    t(v.Trajets === String(a.n), nom + ' ' + lib + ' trajets ' + v.Trajets + ' / ' + a.n);
    t(Math.abs(parseFloat((v.Distance || '').replace(/\s/g, '').replace(',', '.')) - a.dist) <= (a.dist < 100 ? 0.11 : 0.6), nom + ' ' + lib + ' distance ' + v.Distance + ' / ' + a.dist);
    if (LANG === 'fr') {
      t(v['En mer'] === hm(a.dur), nom + ' ' + lib + ' durée ' + v['En mer'] + ' / ' + hm(a.dur));
      t(v['Vitesse max'] === fr(a.smax) + ' nds' && v['Vent max'] === fr(a.wmax) + ' nds', nom + ' ' + lib + ' maxima ' + v['Vitesse max'] + ' ' + v['Vent max']);
      t(v.Moteur === fr(a.eng / 3600) + ' h', nom + ' ' + lib + ' moteur ' + v.Moteur);
      const voile = await p.locator('#statsBox .st-keys').first().textContent();
      t(voile.includes('À la voile ' + (100 - pct) + ' %') && voile.includes('Moteur ' + pct + ' % · ' + hm(a.eng)), nom + ' ' + lib + ' voile et moteur ' + voile);
    }
    for (const k of ['milles', 'saisons', 'vent', 'vitesses', 'escales']) t(await p.locator('#statsBox [data-k=' + k + ']').count() === 1, nom + ' ' + lib + ' graphique ' + k);
    t(await p.locator('#statsBox .statTrip').count() === a.n, nom + ' ' + lib + ' liste des trajets');
    /* une valeur au toucher */
    const barres = p.locator('#statsBox [data-k=milles] .st-bars'); await barres.evaluate(e => e.scrollIntoView({ block: 'center' }));   /* jamais sous la barre du bas */
    const bx = await barres.boundingBox(); await p.mouse.click(bx.x + bx.width * 0.5, bx.y + bx.height - 10);
    t(/NM/.test(await p.locator('#statsBox [data-k=milles] .st-val').textContent()), nom + ' ' + lib + ' valeur au toucher');
    const large = await p.evaluate(() => document.querySelector('#statsBox .u2st').getBoundingClientRect().width / document.getElementById('v-stats').clientWidth);
    t(large > 0.9, nom + ' ' + lib + ' largeur utilisée ' + large.toFixed(2));
    await p.evaluate(() => scrollTo(0, 0)); await verifie(p, nom + ' stats ' + lib); await photo(p, 'stats-' + (L.length > 1 ? 'n' : '1'), f);
  }
  /* les gestes existants marchent toujours */
  const modes = nom === 'mac' ? '#u2bar .u2st-modes' : '#statsBox .u2st-modes';
  for (const m of ['total', 'month', 'week', 'day', 'season']) { await p.click(modes + ' [data-sm=' + m + ']'); await p.waitForTimeout(350); await verifie(p, nom + ' mode ' + m); t(await p.locator(modes + ' [data-sm].on').count() === 1, nom + ' un seul mode ' + m); }
  await p.click('#statsBox [data-sn="-1"]'); await p.waitForTimeout(400);
  t((await tuiles(p)).Trajets === '3', nom + ' saison précédente : 3 trajets');
  await p.click('#u2stFil'); await p.click('#statsBox [data-st=motor]'); await p.waitForTimeout(400);
  t(await p.locator('#statsBox .st-fil:not([hidden])').count() === 1 && /Aucune navigation/.test(await p.locator('#statsBox').textContent()) || LANG !== 'fr', nom + ' filtre sans résultat');
  await verifie(p, nom + ' filtres');
  await p.evaluate(() => { STAT.f.type = 'all'; STAT.sy = null; return renderStats(); });
  /* retour à l'interface actuelle puis nouvelle */
  await p.evaluate(() => { cfg.ui = '1'; });
  t(!errs.length, nom + ' stats erreurs ' + errs.join(' | '));
  await c.close();
}

/* prévision factice « en ligne » : même forme que la source réelle */
const factice = (p, o) => p.evaluate(o => {
  WXSRC.loadTab = async pl => { if (o.panne) throw new Error('hors ligne'); const d = wxDemo(pl); d.src = 'Open-Meteo'; d.model = 'auto'; d.warns = o.warns || []; d.at = Date.now() - o.age;
    d.meta = { prov: 'openmeteo', at: d.at, lbl: 'AROME', stale: !!o.stale, offline: !!o.offline }; if (o.fort) d.S.wind = d.S.wind.map(() => 31); return d; };
  WXV.mode = 'else'; WXV.place = { name: 'Belle-Île', lat: 47.3, lon: -3.2 }; WXV.data = null; return wxLoad(true);
}, o);
const sous = async (p, s) => { await p.click('#u2wxSeg [data-v=' + s + ']'); await p.waitForTimeout(500); };
const haut = (p, sel) => p.evaluate(sel => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); return r.height > 0 && r.bottom <= innerHeight && r.top >= 0; }, sel);

async function meteo(b, f) {
  const nom = FORMATS[f][0];
  const { c, p, errs } = await ouvrir(b, f, { src: 'demo' });
  await aller(p, 'wx'); await p.waitForTimeout(900);
  t(await p.locator('#v-wx .u2wx .uw-now .uw-dial').count() === 1 && await p.locator('#v-wx .uw-row:not(.hd)').count() === 8, nom + ' météo : maintenant et 8 échéances');
  t(await p.locator('#u2wxAge').isVisible(), nom + ' source et heure visibles');
  t(await p.locator('#v-wx #wxLW').isVisible() === false, nom + ' pas de second champ de limite');
  await verifie(p, nom + ' météo'); await photo(p, 'wx', f);
  await p.click('#u2wxMod'); await p.waitForTimeout(200);
  t(await p.locator('#wxPick').isVisible() && await p.locator('#wxMod').isVisible() && await p.locator('#wxPick').getAttribute('aria-label') !== null, nom + ' « Modifier » : lieu et modèle ' + [await p.locator('#wxPick').count(), await p.locator('#wxPick').isVisible(), await p.locator('#wxMod').isVisible(), await p.locator('#wxPick').getAttribute('aria-label')].join());
  await verifie(p, nom + ' météo modifier'); await photo(p, 'wx-modifier', f);
  await p.click('#u2wxMod');
  await p.locator('#v-wx .uw-row:not(.hd)').nth(3).click(); await p.waitForTimeout(500);
  if (nom === 'tel') t(await p.locator('#u2wxNow').count() === 1, nom + ' heure choisie, retour à maintenant');
  await p.evaluate(() => { WXV.when = 'now'; renderWx(); });
  for (const s of ['tide', 'cur', 'fc']) {
    await sous(p, s); await verifie(p, nom + ' météo ' + s); await photo(p, 'wx-' + s, f);
    t(await p.locator('#tideBox').isVisible() === (s !== 'fc'), nom + ' marée et courant ' + s);
  }
  const vus = [await p.locator('#wxCharts').isVisible(), await p.locator('#wxSrc').isVisible(), await p.locator('#v-wx .u2-reg').isVisible()];
  t(vus.every(Boolean), nom + ' prévisions : graphiques, source, limites ' + vus);
  await sous(p, 'now');
  /* périmée, hors ligne, limites dépassées */
  await factice(p, { age: 30 * 3600e3, stale: true, offline: true, fort: true, warns: ['Avis de grand frais'] }); await p.waitForTimeout(500);
  await p.evaluate(() => scrollTo(0, 0));
  t(await haut(p, '#v-wx .uw-al.bad'), nom + ' prévision périmée visible sans défiler');
  t(await p.locator('#v-wx .uw-top .uw-al').count() === 3, nom + ' périmée, hors ligne et avis');
  t(await p.locator('#v-wx .uw-lim.over svg').count() === 1 && await p.locator('#v-wx .uw-row.over .uw-spd svg').count() >= 1, nom + ' limites dépassées : texte et pictogramme');
  await verifie(p, nom + ' météo périmée'); await photo(p, 'wx-perimee', f);
  await factice(p, { age: 0, panne: true }); await c.setOffline(true); await p.evaluate(() => renderWx()); await p.waitForTimeout(400);
  t(await p.locator('#v-wx .uw-state').count() === 1 && await p.locator('#v-wx .uw-state .u2-main').count() === 1, nom + ' hors ligne sans prévision : message et un bouton');
  if (LANG === 'fr') t(/Hors ligne/.test(await p.locator('#v-wx .uw-state').textContent()), nom + ' message hors ligne');
  await verifie(p, nom + ' météo hors ligne'); await photo(p, 'wx-horsligne', f);
  await c.setOffline(false);
  t(!errs.length, nom + ' météo erreurs ' + errs.join(' | '));
  await c.close();
}

async function ancienne(b) {
  const { c, p, errs } = await ouvrir(b, 0, { ui: 1, src: 'demo', lang: 'fr' });
  await aller(p, 'wx'); await p.waitForTimeout(900);
  t(await p.locator('.u2wx,#u2wxSeg,[data-u2k],.u2-reg').count() === 0 && await p.locator('#wxLW').count() === 1 && /📍 Ici/.test(await p.locator('#wxHere').textContent()), 'ancienne météo inchangée');
  await p.evaluate(async L => { for (const x of L) await db.put('trips', x); }, UN);
  await aller(p, 'stats');
  t(await p.locator('.u2st,.u2st-modes').count() === 0 && await p.locator('#statsBox .stch .bar').count() > 0 && await p.locator('#statsBox>.card').count() === 5, 'anciennes statistiques inchangées');
  t(!errs.length, 'ancienne : erreurs ' + errs.join(' | '));
  await c.close();
}

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const F = arg('formats') ? arg('formats').split(',').map(Number) : [0, 1, 2, 3];
  for (const f of F) { for (const [n, fn] of [['stats', stats], ['météo', meteo]]) { try { await fn(b, f); } catch (e) { ko++; console.log('ECHEC : ' + FORMATS[f][0] + ' ' + n + ' interrompu : ' + e.message.split('\n')[0]); } } }
  await ancienne(b);
  await b.close();
  console.log(`ui2-meteo-stats : ${ok} ✓, ${ko} ✗`); process.exit(ko ? 1 : 0);
})();
