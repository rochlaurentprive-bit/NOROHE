'use strict';
/* compte rendu de route. Entrée unique dans le résultat du routage, données du routage et de sa météo (Open-Meteo simulé, aucun réseau),
   donnée absente dite absente, quatre formats, jour, nuit, rouge, PDF A4 sans rien de coupé. IMG=/tmp/prefixe : captures. F=tel : un seul format. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms)), IMG = process.env.IMG;
let ok = 0, ko = 0; const T = (n, c, d) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
const F = [['tel', 390, 844, 'day'], ['paysage', 844, 390, 'night'], ['tab', 800, 1280, 'red'], ['large', 1440, 900, 'day']].filter(f => !process.env.F || process.env.F === f[0]);
/* réponse Open-Meteo de même forme que la vraie, pour les points demandés */
const reponse = url => {
  const u = new URL(url), la = u.searchParams.get('latitude').split(','), lo = u.searchParams.get('longitude').split(','), vars = u.searchParams.get('hourly').split(','), nd = +u.searchParams.get('forecast_days') || 7,
    t0 = Math.floor(Date.now() / 864e5) * 86400, ts = Array.from({ length: nd * 24 }, (_, i) => t0 + i * 3600);
  const val = (v, i) => /speed_10m$/.test(v) ? 13 + 6 * Math.sin(i / 7) : /gusts/.test(v) ? 19 + 9 * Math.sin(i / 7) : /wind_direction/.test(v) ? 235 + i % 40 : /direction/.test(v) ? (v.startsWith('swell') ? 262 : v.startsWith('ocean') ? 30 : 242)
    : /height/.test(v) ? (v.startsWith('swell') ? .6 : 1.4) : /period/.test(v) ? 8 : v === 'cloud_cover' ? (i * 11) % 100 : v === 'precipitation' ? (i % 9 === 5 ? .6 : 0) : v === 'pressure_msl' ? 1012 : v === 'ocean_current_velocity' ? 1.4 : 10;
  const un = (a, o) => ({ latitude: +a, longitude: +o, utc_offset_seconds: 0, hourly_units: { wind_speed_10m: 'kn', ocean_current_velocity: 'km/h' }, hourly: Object.assign({ time: ts }, Object.fromEntries(vars.map(v => [v, ts.map((_, i) => val(v, i))]))) });
  const L = la.map((a, i) => un(a, lo[i])); return JSON.stringify(L.length > 1 ? L : L[0]);
};
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/?ui=2';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [f, w, h, th] of F) {
    console.log(f + ' ' + w + '×' + h + ' ' + th); let reseau = true; const errs = [], demandes = [], c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await c.route(u => u.hostname !== '127.0.0.1', r => { const u = r.request().url(); if (!reseau || !/(api|marine-api)\.open-meteo\.com/.test(u)) return r.abort(); demandes.push(u); r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: reponse(u) }); });
    await c.addInitScript(t => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr', boat: 'Albatros', look: 'relief', rMode: 'adv' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('theme', t); }, th);
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U); await pause(2500);
    const vue = async n => { if (IMG) { await pause(600); await p.screenshot({ path: IMG + '-' + f + '-' + n + '.png' }); } };
    const R = (fn, a) => p.evaluate(fn, a), S = fn => p.evaluate('(()=>{const H=document.querySelector("#u2cr"),S=H&&H.shadowRoot;return (' + fn + ')(S,H)})()');
    await R(() => { window.loadDepthGrid = async bb => { const d = .01, rows = Math.ceil((bb.n - bb.s) / d) + 1, cols = Math.ceil((bb.e - bb.w) / d) + 1; return { bb, rows, cols, dLa: (bb.n - bb.s) / (rows - 1), dLo: (bb.e - bb.w) / (cols - 1), v: new Float32Array(rows * cols).fill(-20), cellNM: .6, fail: 0 }; };
      WP = [{ lat: 51.62, lon: 3.67 }, { lat: 51.8, lon: 3.65 }, { lat: 52.45, lon: 4.45 }, { lat: 53, lon: 4.7 }]; wpChanged(); U2.go('route'); });
    await pause(1200);
    T('sans routage : pas d’entrée', await R(() => { const b = document.querySelector('#u2crGo'); return !b || !b.checkVisibility(); }));
    await R(() => { const s = document.querySelector('#rWx'); s.value = [...s.options].find(o => o.value !== 'demo').value; const d = new Date(Date.now() + 864e5); d.setHours(7, 30, 0, 0); document.querySelector('#rT').value = toLocalInput(+d); });
    await R(() => computePlan(true)); await pause(1500);
    T('le calcul garde la direction des vagues et de la houle', await R(() => plan.routes[plan.sel].route.slice(1).every(n => n.hd != null && n.sd != null)));
    T('périodes : gardées sur la route et dans le résultat du routage', await R(() => plan.routes[plan.sel].route.slice(1).every(n => n.hp === 8 && n.sp === 8) && /1,4 · 8 s/.test(document.querySelector("#rRes").textContent)));
    T('période absente : « — », jamais de valeur inventée', await R(() => perS(null) === '—' && perS(undefined) === '—' && perS(7.6) === '8 s'));
    /* confort : cas types [cap, H, T, direction d'où viennent les vagues] ; 0 Confortable … 3 Dur, null sans donnée */
    const cas = await R(() => [[0,.3,4,0],[0,1,4,0],[0,2,5,0],[0,2,12,180],[0,2,12,0],[0,1.5,6,90],[0,1.5,5,0],[0,3,8,180],[0,4,10,0],[350,2,5,10]].map(a => confortMer(...a)));
    T('confort : cas types', JSON.stringify(cas) === '[0,1,3,0,1,1,2,2,3,3]', cas);
    T('confort : sans hauteur, période, direction ou cap, rien ; la pire des deux mers', await R(() => [[null,1,5,0],[0,null,5,0],[0,1,null,0],[0,1,0,0],[0,1,5,null]].every(a => confortMer(...a) === null) && confortDe(0, {}) === null && confortDe(0, { hs: 2, hp: 5, hd: 0, sh: .3, sp: 12, sd: 180 }) === 3 && confortDe(0, { sh: .3, sp: 12, sd: 180 }) === 0 && confortHtml(null) === ''));
    T('confort : colonne du résultat de routage et mention', await R(() => { const t = document.querySelector('#rRes').innerHTML; return /Confort/.test(t) && /class="cf cf[0-3]"/.test(t) && /pas encore éprouvée en mer/.test(t); }));
    const anc = await R(() => { const h = document.documentElement, avait = h.classList.contains('u2'); h.classList.remove('u2'); const t = [...document.querySelectorAll('#rRes .scroll')].find(e => e.querySelector('.u2o')).innerText, m = [...document.querySelectorAll('#rRes .u2o')].every(e => getComputedStyle(e).display === 'none'); if (avait) h.classList.add('u2'); return m && !/ 8 s|Confort/.test(t) || { m, t: t.slice(0, 300), n: document.querySelectorAll('#rRes .u2o').length }; });
    T('ancienne interface : ni période ni confort dans le résultat du routage', anc === true, anc);
    T('résultat : une entrée, visible', await R(() => document.querySelectorAll('#u2crGo').length === 1 && document.querySelector('#u2crGo').checkVisibility())); await vue('0resultat');
    await R(() => document.querySelector('#u2crGo').click()); await p.waitForFunction(() => window.CRENDU.vue, null, { timeout: 60000 }); await pause(1500); await vue('1compte-rendu');
    let r = await R(() => { const Q = CRENDU.vue.Q, cr = plan.routes[plan.sel || 0], n = cr.route; return { t0: Q.t0 === n[0].t, t1: Q.t1 === n[n.length - 1].t, d: Math.abs(Q.H.at(-1).d - cr.stats.dist) < .2, h: Q.H.length, w: Q.H.filter(h => h.w).length, cl: Q.H.every(h => h.cl != null), gu: Q.H.slice(1).every(h => h.gu > 0), hs: Q.H.every(h => h.hs > 0) }; });
    T('données du routage choisi : départ, arrivée, distance', r.t0 && r.t1 && r.d, r); T('ciel, rafales et vagues de la source météo', r.w === r.h && r.cl && r.gu && r.hs, r);
    r = await S('(S)=>({h:CRENDU.vue.Q.H.every(h=>h.hp===8&&h.sp===8),l:[...S.querySelectorAll("#hrs button.hr")].every(b=>(b.textContent.match(/8 s/g)||[]).length===2),d:(S.querySelector("#hrs .dt").textContent.match(/Période 8 s/g)||[]).length,g:/8 s/.test(S.querySelector("#lg").textContent)})');
    T('compte rendu : période des vagues et de la houle (liste, détail, légende)', r.h && r.l && r.d === 2 && r.g, r);
    r = await S('(S)=>({lignes:S.querySelectorAll("#hrs button.hr").length,att:S.querySelectorAll("#att li").length,vhf:S.querySelectorAll("#vh>div").length,repet:S.querySelectorAll("#att button:not(:disabled)").length,ev:S.querySelectorAll("#hrs .ev.x,#hrs .ev.w").length})');
    T('heure par heure complet, VHF, points à surveiller répétés dedans', r.lignes === await R(() => CRENDU.vue.Q.H.length) && r.vhf >= 1 && r.att >= 1 && r.ev === r.repet, r);
    { const s = await S('(S)=>{const s=S.querySelector("#crc");return s&&[s.value,s.getBoundingClientRect().height]}'); T('seuil du courant contraire réglable, 0,5 nd par défaut', s && s[0] === '0.5' && s[1] >= 43, s);
      await S('(S)=>{const s=S.querySelector("#crc");s.value="2";s.dispatchEvent(new Event("change"))}'); await pause(2500);
      T('seuil changé : gardé et appliqué', await R(() => cfg.crCourant === 2 && !CRENDU.vue.Q.AT.some(a => /contraire/.test(a[2])))); await vue('1b-seuil'); }
    const dims = () => S('(S,H)=>{const o=[],B=H.getBoundingClientRect();if(H.scrollWidth>H.clientWidth+1)o.push("déborde "+H.scrollWidth+">"+H.clientWidth);S.querySelectorAll("button,summary").forEach(e=>{if(!e.checkVisibility())return;const b=e.getBoundingClientRect();if(b.height<43.5||b.width<43.5)o.push("petit "+(e.id||e.className)+" "+Math.round(b.width)+"×"+Math.round(b.height));if(e.tagName==="BUTTON"&&!e.textContent.trim()&&!e.getAttribute("aria-label"))o.push("sans nom "+e.id)});S.querySelectorAll(".hr:not(.hh) b,.hr:not(.hh) small,.kf b,.top h1").forEach(e=>{if(e.checkVisibility()&&e.clientWidth&&e.scrollWidth>e.clientWidth+1)o.push("coupé "+e.textContent)});const w=document.createTreeWalker(S,4);while(w.nextNode()){const e=w.currentNode.parentElement;if(e&&!e.closest("style,svg")&&w.currentNode.data.trim()&&e.checkVisibility()&&parseFloat(getComputedStyle(e).fontSize)<12)o.push("texte "+w.currentNode.data)}return[...new Set(o)].slice(0,8)}');
    r = await dims(); T('rien de coupé ni de trop petit (position comprise)', !r.length, r);
    r = await R(() => { const b = [...document.querySelectorAll('button')].find(e => e.textContent.trim() === 'MOB' && e.checkVisibility()); if (!b) return null; const q = b.getBoundingClientRect(), e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !!e && b.contains(e); });
    T('MOB reste atteignable', r === true, r);
    await S('(S,H)=>{S.querySelector("#hrs button.hr[data-i=\\"2\\"]").click();H.scrollTop=S.querySelector("#ins").offsetTop}'); await vue('2heure');
    T('une heure touchée : sa situation', await S('(S)=>S.querySelector("#ih").textContent.startsWith(S.querySelector("#hrs [aria-expanded=true] b").textContent)'));
    await S('(S,H)=>{H.scrollTop=S.querySelector("#hrs").closest("section").offsetTop}'); await vue('3table');
    await S('(S,H)=>{H.scrollTop=H.scrollHeight}'); await vue('4soleil');
    r = await S('(S)=>({l:S.querySelectorAll("#hrs .cf").length,n:S.querySelectorAll("#hrs button.hr").length,d:S.querySelectorAll("#ih .cf, #hrs [aria-expanded=true] ~ * .cf").length,m:/pas encore éprouvée en mer/.test(S.textContent),w:[...S.querySelectorAll("#hrs .cf")].every(e=>/Confortable|Agité|Inconfortable|Dur/.test(e.textContent))})');
    T('compte rendu : confort heure par heure (mot et couleur) et mention', r.l >= r.n && r.n > 0 && r.m && r.w, r);
    /* PDF */
    await S('(S,H)=>{H.scrollTop=0;S.querySelector("#vP").click()}'); await p.waitForFunction(() => document.querySelector('#u2cr').shadowRoot.querySelectorAll('#pages canvas').length, null, { timeout: 60000 }); await vue('5pdf');
    const marges = () => R(async () => (await CRENDU.vue.feuilles()).map(cv => { const g = cv.getContext('2d'), blanc = (x, y, w, h) => { const d = g.getImageData(x, y, w, h).data; for (let i = 0; i < d.length; i += 4) if (d[i] < 250 || d[i + 1] < 250 || d[i + 2] < 250) return false; return true; }; const u = cv.width / 100; return cv.height === 1754 && blanc(0, Math.round(cv.height - 4.5 * u), cv.width, Math.round(1.2 * u)) && blanc(Math.round(cv.width - 4 * u), Math.round(30 * u), Math.round(4 * u), cv.height - Math.round(30 * u)); }));
    r = await marges(); T('PDF A4 : ' + r.length + ' pages, rien dans les marges', r.length >= 2 && r.every(x => x), r);
    r = await R(async () => { const u = await CRENDU.octets(), s = new TextDecoder('latin1').decode(u); return [s.slice(0, 5), (s.match(/\/Type \/Page[^s]/g) || []).length, /595\.\d+ 842\.00/.test(s), u.length]; });
    T('fichier PDF produit par la fonction de l’appli', r[0] === '%PDF-' && r[1] >= 2 && r[2], r);
    if (IMG && f === 'tel') { const d = await R(async () => (await CRENDU.vue.feuilles()).map(c => c.toDataURL())); d.forEach((s, i) => fs.writeFileSync(IMG + '-pdf-page' + (i + 1) + '.png', Buffer.from(s.split(',')[1], 'base64'))); fs.writeFileSync(IMG + '.pdf', Buffer.from(await R(async () => Array.from(await CRENDU.octets())))); }
    /* cartes dans le PDF : au choix, désactivé par défaut ; CARTE=fichier.mbtiles pour les essayer avec une carte installée */
    { const n1 = await R(async () => (await CRENDU.vue.feuilles()).length);
      T('cartes dans le PDF : case présente, décochée par défaut', await S('(S)=>{const c=S.querySelector("#crm");return !!c&&!c.checked&&c.closest("label").getBoundingClientRect().height>=43}') && await R(() => !cfg.crCartes));
      if (process.env.CARTE && f === 'tel') { await p.setInputFiles('#mbtFile', process.env.CARTE); await p.waitForFunction(() => MBT.list.length >= 4, null, { timeout: 120000 }); await pause(3000); }
      await R(() => { const Q = CRENDU.vue.Q; Q.AT.push(['o', Q.t0 + 36e5, 'Essai : zone réglementée', '', [[51.66, 3.66]]], ['o', Q.t0 + 4e6, 'Essai : câble sous-marin', '', [[51.663, 3.662]]], ['r', Q.t0 + 2e7, 'Essai : rail de navigation', '', [[52.0, 3.93]]]); });
      const t = Date.now(); await S('(S)=>{S.querySelector("#crm").click()}'); await p.waitForFunction(() => { const S = document.querySelector('#u2cr').shadowRoot; return S.querySelectorAll('#pages canvas').length && !S.querySelector('#crm').disabled; }, null, { timeout: 180000 });
      const x = await R(async () => ({ p: (await CRENDU.vue.feuilles()).length, o: (await CRENDU.octets()).length, g: cfg.crCartes, a: CRENDU.vue.Q.AT.filter(a => a[4]).length })), m = await marges();
      T('cartes cochées : ' + x.p + ' pages au lieu de ' + n1 + ', ' + Math.round(x.o / 1024) + ' Ko, ' + Math.round((Date.now() - t) / 1000) + ' s, rien dans les marges', x.g === true && x.p > n1 && m.every(v => v), [x, m]);
      if (IMG && f === 'tel') { const d = await R(async () => (await CRENDU.vue.feuilles()).map(c => c.toDataURL())); d.forEach((s, i) => fs.writeFileSync(IMG + '-cartes-page' + (i + 1) + '.png', Buffer.from(s.split(',')[1], 'base64'))); await vue('5b-cartes'); }
      await S('(S)=>{S.querySelector("#crm").click()}'); await p.waitForFunction(n => document.querySelector('#u2cr').shadowRoot.querySelectorAll('#pages canvas').length === n, n1, { timeout: 60000 }); T('décochée : le PDF revient à ' + n1 + ' pages', true); }
    await R(() => U2.go('map')); T('changer d’écran ferme le compte rendu', await R(() => !document.querySelector('#u2cr'))); await R(() => U2.go('route')); await pause(600);
    /* trois jours et demi : le tableau continue sur d'autres pages */
    const n0 = (await R(() => { window.__P = JSON.stringify(plan); const n = plan.routes[plan.sel || 0].route, t0 = n[0].t; n.forEach(x => x.t = t0 + (x.t - t0) * 5); plan.at++; return n.length; }), await R(() => CRENDU.ouvrir()), await R(async () => ({ p: (await CRENDU.vue.feuilles()).length, h: CRENDU.vue.Q.H.length })));
    r = await marges(); T('longue route : ' + n0.h + ' heures sur ' + n0.p + ' pages, rien de coupé', n0.p >= 3 && r.every(x => x), [n0, r]);
    /* sans réseau, routage enregistré avant cette version, vagues non demandées : rien d'inventé */
    reseau = false;
    await R(() => { CRENDU.fermer(); localStorage.removeItem('crMeteo'); plan = JSON.parse(window.__P); plan.at += 7; plan.form.wave = 'none'; plan.form.cur = false; plan.routes.forEach(x => (x.route || []).forEach(n => { delete n.hd; delete n.sd; delete n.hp; delete n.sp; delete n.xc; delete n.gu; n.hs = n.sh = n.cu = n.cv = 0; })); });
    await R(() => CRENDU.ouvrir()); await pause(800);
    r = await R(() => { const H = CRENDU.vue.Q.H; return H.every(h => confortDe(h.h, h) === null) && H.every(h => h.w === null && h.hp === null && h.sp === null && h.hs === null && h.sh === null && h.c === null && h.gu === null && h.hd === null); });
    T('donnée absente : absente (ciel, vagues, houle, courant, rafales)', r);
    r = await S('(S)=>({t:S.querySelector("#hrs button.hr").innerText.replace(/\\s+/g," "),n:[...S.querySelectorAll(".notes p")].map(e=>e.textContent).join(" | ")})');
    T('confort sans donnée de vagues : rien, pas même la mention', await S('(S)=>!S.querySelector(".cf")&&!/éprouvée/.test(S.textContent)'));
    T('… et dite absente, sans zéro', /–/.test(r.t) && !/0,0/.test(r.t) && /Ciel et pluie non fournis/.test(r.n) && /Vagues non fournies/.test(r.n), r); await vue('6sans-donnees');
    await p.keyboard.press('Escape'); T('Échap ferme', await R(() => !document.querySelector('#u2cr')));
    T('aucun nom de bateau privé, aucune erreur', !errs.length, errs);
    await c.close();
  }
  await b.close(); srv.close(); console.log(ok + ' réussis, ' + ko + ' échecs'); process.exit(ko ? 1 : 0);
})();
