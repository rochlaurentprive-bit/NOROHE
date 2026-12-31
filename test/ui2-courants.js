'use strict';
/* Nouvelle interface : choix de la source des courants (Auto, Atlas, Open-Meteo) sur la carte, au toucher, dans Météo › Courant et au routage ;
   réglage unique, aide, mention Copernicus, hors ligne ; l'ancienne interface n'en montre rien. Aucun réseau : les services sont simulés ou coupés.
   Il faut la carte d'essai avec atlas (tools/courants/carte_essai.py) ; sinon le test le dit et s'arrête. La carte « peu fiable » en est tirée ici.
   Usage : NODE_PATH=$(npm root -g) node test/ui2-courants.js CARTE_essai-courants.norohe.mbtiles   ·   IMG=/tmp/prefixe */
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright'), assert = require('assert');
const CARTE = process.argv[2], IMG = process.env.IMG, pause = ms => new Promise(r => setTimeout(r, ms));
if (!CARTE || !fs.existsSync(CARTE)) { console.log('courants : carte d’essai absente, test non fait'); process.exit(0); }
const PAGE = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };

function carteFaible() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'courants-')), sortie = path.join(d, 'faible.norohe.mbtiles');
  execFileSync('python3', ['-I', '-c', `
import json,sqlite3,struct,sys,os
src,dst=sys.argv[1],sys.argv[2]
f=open(src,'rb');assert f.read(8)==b'NOROHEPK';n=struct.unpack('<I',f.read(4))[0];P=json.loads(f.read(n));B=[]
for q in P:
    f.seek(12+n+q['o']);b=f.read(q['s'])
    if '_profondeurs' in q['n']:
        t=dst+'.db';open(t,'wb').write(b);db=sqlite3.connect(t);db.execute("delete from courants_meta where name='fiabilite'");db.execute("insert into courants_meta(name,value) values('fiabilite','faible')");db.commit();db.close();b=open(t,'rb').read();os.remove(t)
    B.append(b)
o=0;M=[]
for q,b in zip(P,B):M.append({'n':q['n'],'o':o,'s':len(b)});o+=len(b)
h=json.dumps(M,separators=(',',':')).encode();open(dst,'wb').write(b'NOROHEPK'+struct.pack('<I',len(h))+h+b''.join(B))`, CARTE, sortie]);
  return { d, sortie };
}
/* Open-Meteo simulé : courant de 2 nds vers l'est partout, vent d'ouest de 12 nds */
function simule(u) {
  const q = new URL(u).searchParams, la = q.get('latitude').split(','), lo = q.get('longitude').split(','), v = (q.get('hourly') || '').split(',');
  const t0 = Math.floor(Date.now() / 3600e3) * 3600 - 24 * 3600, time = Array.from({ length: 24 * 9 }, (_, i) => t0 + i * 3600);
  const val = k => k === 'ocean_current_velocity' ? 3.704 : /direction/.test(k) ? (k === 'ocean_current_direction' ? 90 : 270) : /gust/.test(k) ? 28 : /wind_speed/.test(k) ? 22 : /pressure/.test(k) ? 1015 : /period/.test(k) ? 5 : /height/.test(k) ? .5 : 10;
  const un = la.map((x, i) => ({ latitude: +x, longitude: +lo[i], hourly: Object.assign({ time }, ...v.map(k => ({ [k]: time.map(() => val(k)) }))), hourly_units: { ocean_current_velocity: 'km/h', wind_speed_10m: 'km/h', wind_gusts_10m: 'km/h' } }));
  return JSON.stringify(un.length > 1 ? un : un[0]);
}
async function ouvrir(b, { ui = '2', reseau = false, carte = CARTE, src, lang = 'fr', vp = { width: 390, height: 844 } } = {}) {
  const c = await b.newContext({ viewport: vp, serviceWorkers: 'block', hasTouch: true, timezoneId: 'Europe/Brussels' }), demandes = [];
  await c.addInitScript(([ui, src, lang]) => { if (!localStorage.getItem('__init')) { localStorage.setItem('__init', '1'); localStorage.setItem('cfg', JSON.stringify({ src: 'signalk', lang, boat: 'Albatros', ui, look: 'relief', ...(src ? { curSrc: src } : {}) })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); } }, [ui, src, lang]);
  const etat = { reseau };
  await c.route('**/*', r => { const u = r.request().url(); if (/^(file|data|blob):/.test(u)) return r.continue(); demandes.push(u);
    if (etat.reseau && /^https:\/\/(marine-)?api\.open-meteo\.com\/v1\/(marine|forecast)\?/.test(u)) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: simule(u) });
    return r.abort(); });
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.dismiss().catch(() => {}));
  await p.goto(PAGE); await pause(2000);
  if (carte) { await p.setInputFiles('#mbtFile', carte); await p.waitForFunction(() => MBT.list.length >= 4, null, { timeout: 120000 }); }
  Object.assign(p, { ctx: c, demandes, etat }); return p;
}
const carteCur = async (p, la = 51.40, lo = 3.05, z = 11) => {
  await p.evaluate(([la, lo, z]) => { go('map'); MV.auto = false; MV.lat = la; MV.lon = lo; MV.z = z; $('#fxCard').classList.remove('hide'); const s = $('#fxLayer'); s.value = 'cur'; s.onchange({ target: s }); scheduleDraw(); }, [la, lo, z]);
  await p.waitForFunction(() => CURF.stat.compte && CURF.stat.masque !== 'attente' && CURF.stat.compte.lu, null, { timeout: 60000 }); await pause(2500);
  await p.evaluate(() => scheduleDraw()); await pause(700);
  return p.evaluate(() => ({ d: CURF.stat.dessin.map(x => x.src), c: CURF.stat.compte, t: $('#fxCurW').textContent, note: CURF.note(), bref: $('#fxBarT').textContent }));
};
const combien = (d, s) => d.filter(x => x === s).length, om = p => p.demandes.filter(u => /ocean_current/.test(u));

(async () => {
  const F = carteFaible(), b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
  try {
    /* Auto, atlas fiable, hors ligne */
    let p = await ouvrir(b), r = await carteCur(p);
    assert(combien(r.d, 'atlas') > 5 && !combien(r.d, 'om'), JSON.stringify(r.c)); assert(!om(p).length, om(p)[0]); ok('Auto, atlas fiable : flèches de l’atlas, aucune demande de courant');
    assert(/Source : atlas de marée de la carte/.test(r.t) && /ni vent ni surcote/.test(r.t) && !/8 km/.test(r.t) && /Copernicus Marine Service/.test(r.t) && /Copernicus/.test(r.note) && /Atlas : marée seule/.test(r.bref) && !/peu fiable|8 km/.test(r.t), JSON.stringify(r)); ok('source, « marée seule » et mention Copernicus : panneau, note sur la carte et panneau réduit');
    if (IMG) await p.screenshot({ path: IMG + '-carte-auto.png' });
    await p.evaluate(() => fxFold(true)); await pause(900); if (IMG) await p.screenshot({ path: IMG + '-reduit.png' });
    assert(/Atlas : marée seule/.test(await p.textContent('#fxBarT'))); ok('panneau réduit : la source reste écrite'); await p.evaluate(() => fxFold(false));
    let q = await p.evaluate(() => fxCurLigne(CURF.at(51.40, 3.05, CURF.heure()))); assert(/atlas de marée/.test(q) && /Copernicus/.test(q), q); ok('toucher : valeur de l’atlas, source et mention');
    /* Météo > Courant, hors ligne */
    await p.evaluate(() => { WXV.mode = 'else'; WXV.place = { name: 'Essai', lat: 51.40, lon: 3.05 }; go('wx'); wxLoad(); }); await pause(1500);
    await p.evaluate(() => document.querySelector('#u2wxSeg [data-v=cur]').click()); await pause(1500);
    let t = await p.evaluate(() => { const c = $('#curCard'); return c && c.checkVisibility() ? c.textContent : ''; });
    assert(/Source : atlas de marée de la carte/.test(t) && /Marée seule/.test(t) && /Copernicus/.test(t) && /23h|0h/.test(t), t.slice(0, 300)); ok('Météo › Courant hors ligne : 24 h de l’atlas, source et mention');
    if (IMG) await p.screenshot({ path: IMG + '-meteo.png' });
    /* réglage unique */
    await p.evaluate(() => document.querySelector('#curCard [data-cursrc]').click()); await pause(1200);
    const reg = await p.evaluate(() => { const B = document.querySelector('#curSrcBox'); return { v: B.checkVisibility(), n: document.querySelectorAll('#curSrcBox').length, l: [...B.querySelectorAll('button')].map(x => x.textContent), s: B.querySelector('[aria-selected=true]').textContent, y: new Set([...B.querySelectorAll('button')].map(x => Math.round(x.getBoundingClientRect().top))).size, w: document.documentElement.scrollWidth <= innerWidth + 1 }; });
    assert(reg.v && reg.n === 1 && reg.l.join() === 'Auto,Atlas,Open-Meteo' && reg.s === 'Auto' && reg.y === 1 && reg.w, JSON.stringify(reg)); ok('réglage : un seul sélecteur, sur une rangée, « Auto » par défaut');
    if (IMG) await p.screenshot({ path: IMG + '-reglage.png' });
    assert(await p.evaluate(() => !document.querySelector('.u2-cour-off').checkVisibility())); ok('réglage : l’ancien texte (Open-Meteo seul) est masqué');
    await p.click('#curSrcBox button[data-v=atlas]'); assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.cfg).curSrc), 'atlas'); ok('choix enregistré');
    /* aide */
    q = await p.evaluate(() => helpFeatures()); assert(/Courants : choisir la source/.test(q) && /maille de 1,5 à 3 km/.test(q) && /environ 8 km/.test(q)); ok('aide : la fiche explique les trois sources');
    assert(!p.errs.length, p.errs.join('\n')); await p.ctx.close();

    /* douze langues : sélecteur sur une rangée, rien de coupé, texte traduit */
    for (const l of ['nl', 'en', 'de', 'es', 'da', 'sv', 'nb', 'fi', 'it', 'el', 'pt']) {
      p = await ouvrir(b, { lang: l, carte: null, vp: { width: 360, height: 740 } });
      await p.evaluate(() => U2COUR.reglage()); await pause(900);
      const g = await p.evaluate(() => { const B = document.querySelector('#curSrcBox'), bt = [...B.querySelectorAll('button')]; return { y: new Set(bt.map(x => Math.round(x.getBoundingClientRect().top))).size, coupe: bt.filter(x => x.scrollWidth > x.clientWidth + 1).length, w: document.documentElement.scrollWidth <= innerWidth + 1, t: B.textContent, a: Object.assign(document.createElement('div'), { innerHTML: helpFeatures() }).textContent }; });
      assert(g.y === 1 && !g.coupe && g.w && !/Source des courants|là où il est fiable/.test(g.t) && !/choisir la source|passes comprises/.test(g.a) && !p.errs.length, l + ' ' + JSON.stringify([g.y, g.coupe, g.w, g.t, p.errs])); await p.ctx.close();
    }
    ok('réglage et fiche d’aide traduits dans les 11 autres langues, sur une rangée à 360 px');

    /* Atlas avec réseau : aucune demande ; Open-Meteo : aucune flèche d'atlas */
    p = await ouvrir(b, { src: 'atlas', reseau: true }); r = await carteCur(p, 50.3, 0.2, 10);
    assert(!r.d.length && !om(p).length && /Aucun atlas de courants ici/.test(r.t), JSON.stringify([r, om(p)])); ok('Atlas, hors emprise : rien de dessiné, aucune demande, et c’est dit');
    r = await carteCur(p); assert(combien(r.d, 'atlas') > 5 && !om(p).length); ok('Atlas avec réseau : toujours l’atlas');
    await p.evaluate(() => { cfg.curSrc = 'om'; U2COUR.change(); }); r = await carteCur(p, 51.40, 3.05, 10);
    assert(combien(r.d, 'om') > 0 && !combien(r.d, 'atlas') && om(p).length && /Source : Open-Meteo\./.test(r.t) && !/Copernicus/.test(r.t) && /8 km/.test(r.t) && /Open-Meteo/.test(r.bref), JSON.stringify(r)); ok('Open-Meteo : flèches en ligne seulement, source dite');
    await p.ctx.close();

    /* Auto, carte peu fiable */
    p = await ouvrir(b, { carte: F.sortie }); r = await carteCur(p);
    assert(combien(r.d, 'atlas') > 5 && /Atlas peu fiable ici/.test(r.t) && /peu fiable ici/.test(r.bref) && !/8 km|Ailleurs/.test(r.t) && !/Open-Meteo/.test(r.bref), JSON.stringify(r)); ok('Auto, fiabilité faible, hors ligne : atlas marqué « peu fiable ici »');
    q = await p.evaluate(() => fxCurLigne(CURF.at(51.40, 3.05, CURF.heure()))); assert(/peu fiable ici/.test(q), q); ok('toucher : « peu fiable ici »');
    if (IMG) await p.screenshot({ path: IMG + '-faible.png' });
    p.etat.reseau = true; await p.evaluate(() => CURF.reset()); r = await carteCur(p);
    assert(combien(r.d, 'om') > 0 && !combien(r.d, 'atlas') && /Source : Open-Meteo/.test(r.t), JSON.stringify([r.d, r.t])); ok('Auto, fiabilité faible, réseau : Open-Meteo');
    await p.ctx.close();

    /* routage : mêmes règles, sampler puis calcul complet */
    const essai = async (carte, src, reseau) => {
      const p = await ouvrir(b, { carte, src, reseau });
      const x = await p.evaluate(async () => { const bb = { s: 51.3, n: 51.5, w: 2.9, e: 3.2 }, base = () => ({ tws: 10, cu: 2, cv: 0 }), f = await smpCourants(base, bb, { meta: { prov: 'openmeteo' } }), t = Date.now();
        const sans = await smpCourants(() => ({ tws: 10 }), bb, { meta: { prov: 'openmeteo' } });
        return { a: f(51.40, 3.05, t), s: f.src(51.40, 3.05, t), loin: f.src(50.3, 0.2, t), h: sans(51.40, 3.05, t), grib: (await smpCourants(base, bb, { meta: { prov: 'grib' } })) === base }; });
      await p.ctx.close(); return x;
    };
    let x = await essai(CARTE, 'auto', false); assert(x.s === 'atlas' && x.a.cu !== 2 && x.loin === 'om' && x.h.cu != null && x.grib, JSON.stringify(x)); ok('routage Auto : atlas là où il couvre (même sans Open-Meteo), Open-Meteo ailleurs, GRIB prioritaire');
    x = await essai(CARTE, 'atlas', false); assert(x.s === 'atlas' && x.loin === null, JSON.stringify(x)); ok('routage Atlas : atlas seul, rien ailleurs');
    x = await essai(CARTE, 'om', false); assert(x.s === 'om' && x.a.cu === 2 && x.h.cu == null, JSON.stringify(x)); ok('routage Open-Meteo : atlas ignoré');
    x = await essai(F.sortie, 'auto', false); assert(x.s === 'om' && x.h.cu != null, JSON.stringify(x)); ok('routage Auto peu fiable : Open-Meteo s’il a répondu, sinon atlas');

    for (const [src, attendu] of [['auto', /Courants du routage : atlas de marée de la carte/], ['atlas', /Courants du routage : atlas de marée de la carte/]]) {
      p = await ouvrir(b, { src, reseau: true });
      await p.evaluate(() => { go('route'); $('#rA').value = '51.45, 3.20'; $('#rB').value = '51.42, 2.90'; $('#rT').value = new Date(Date.now() + 3600e3 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16); $('#rGo').click(); });
      await p.waitForFunction(() => plan && plan.routes && plan.routes.some(r => r.route), null, { timeout: 180000 });
      const R = await p.evaluate(() => ({ w: plan.warns, cs: [...new Set(plan.routes.find(r => r.route).route.map(n => n.cs))] }));
      assert(R.w.some(w => attendu.test(w)) && R.w.some(w => /Copernicus/.test(w)) && R.w.includes('Marée seule : ni vent ni surcote.') && R.cs.join() === 'atlas', JSON.stringify(R));
      assert(src !== 'atlas' || !om(p).length, om(p)[0]); assert(!p.errs.length, p.errs.join('\n'));
      ok('calcul de route complet (' + src + ') : courants de l’atlas, source et mention dans le résultat' + (src === 'atlas' ? ', aucune demande de courant' : ''));
      await p.ctx.close();
    }

    /* ancienne interface : rien de neuf */
    p = await ouvrir(b, { ui: '1', src: 'atlas' }); r = await carteCur(p);
    const a = await p.evaluate(() => ({ u2: document.documentElement.classList.contains('u2'), b: !!document.querySelector('#curSrcBox'), aide: /Courants : choisir la source/.test(helpFeatures()), c: CURSRC.choix() }));
    assert(!a.u2 && !a.b && !a.aide && a.c === '' && combien(r.d, 'atlas') > 5 && !/peu fiable/.test(r.t), JSON.stringify([a, r.t])); ok('ancienne interface : ni réglage ni fiche, comportement d’avant');
    assert(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
  } finally { await b.close(); fs.rmSync(F.d, { recursive: true, force: true }); }
  console.log(n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC : ' + e.message); process.exit(1); });
