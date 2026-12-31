'use strict';
/* Nouvelle interface : contrôle des dix règles (docs/ui2/CONTRAT.md), 19 écrans × 4 formats.
   Usage : flock /tmp/testslot1 node test/ui2.js [--vues live,map] [--formats 0,3] [--theme day|night|red]
           [--json fichier] [--captures dossier] [--ui 2|1] [--lang fr|en] [--dpr 1|2] [--fond none]
   Captures « avant » du film : --ui 1 --lang en --dpr 2 --fond none --captures film/avant
   Règle 9 : mesurée (part de carte libre), jamais jugée. Code de sortie 1 au moindre échec. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www');
const VUES = ['live', 'boards', 'map', 'route', 'radar', 'pilot', 'wx', 'energy', 'climat', 'trips', 'notes', 'stats', 'mnv', 'help', 'docs', 'formal', 'vhf', 'sugg', 'set'];
const A_VENIR = [{ i: 19, nom: 'plan du bateau' }];
const FORMATS = [[390, 844], [844, 390], [800, 1280], [1440, 900]];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const pause = ms => new Promise(r => setTimeout(r, ms));

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  return o;
}
function choix(o) {
  const vues = o.vues ? String(o.vues).split(',') : VUES, formats = o.formats ? String(o.formats).split(',').map(Number) : [0, 1, 2, 3];
  for (const v of vues) if (!VUES.includes(v)) throw new Error('vue inconnue : ' + v);
  for (const f of formats) if (!FORMATS[f]) throw new Error('format inconnu : ' + f);
  return { vues, formats };
}
/* Petit serveur local ; index permet de servir une autre version de index.html. */
async function serveur(index) {
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    const f = u === '/' || u === '/index.html' ? (index || path.join(WWW, 'index.html')) : path.join(WWW, u);
    if ((u !== '/' && !path.join(WWW, u).startsWith(WWW)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return { url: 'http://127.0.0.1:' + srv.address().port + '/', close: () => srv.close() };
}
const lancer = () => chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'] });
/* Contexte en mode démo ; tout ce qui sort de localhost est coupé. */
async function contexte(b, f, { lang = 'fr', theme = 'day', dpr = 1, fond = '' } = {}) {
  const [width, height] = FORMATS[f];
  const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: f < 3, serviceWorkers: 'block', locale: lang === 'en' ? 'en-GB' : 'fr-BE', timezoneId: 'Europe/Brussels' });
  await c.route('**/*', r => ['127.0.0.1', 'localhost'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort());
  await c.addInitScript(([lang, theme, fond]) => {
    if (fond) { localStorage.mapBase = fond; if (fond === 'none') localStorage.mapSea = localStorage.mapDepth = localStorage.mapIso = '0'; }
    localStorage.cfg = JSON.stringify({ src: 'demo', demoSpeed: 20, lang, boat: 'Albatros', look: 'relief' });
    localStorage.ackResp = '1'; localStorage.piInit = '1'; localStorage.theme = theme;
  }, [lang, theme, fond]);
  return c;
}

/* ---------- Outils exécutés dans la page ---------- */
function outils() {
  const CMD = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=switch],[onclick],[tabindex]:not([tabindex="-1"])';
  const INTERNE = '.leaflet-container *,[role=slider] *';
  const vw = () => document.documentElement.clientWidth, vh = () => document.documentElement.clientHeight;
  const court = e => {
    const un = x => x.id ? '#' + x.id : x.tagName.toLowerCase() + [...x.classList].slice(0, 2).map(c => '.' + c).join('');
    if (e.id) return un(e);
    const p = e.parentElement && e.parentElement.closest('[id]');
    const attr = [...e.attributes].find(a => a.name.startsWith('data-'));
    return (p ? '#' + p.id + ' ' : '') + un(e) + (attr ? `[${attr.name}${attr.value ? '=' + attr.value.slice(0, 12) : ''}]` : '');
  };
  const defile = v => v === 'auto' || v === 'scroll';
  /* réellement affiché : ni masqué, ni entièrement coupé, ni dans un tiroir fixe rangé hors écran */
  const visible = e => {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const r = e.getBoundingClientRect(); if (r.width <= 1 || r.height <= 1) return false;
    for (let p = e; p && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p), q = p.getBoundingClientRect();
      if (s.position === 'fixed') { if (q.right <= 0 || q.bottom <= 0 || q.left >= vw() || q.top >= vh()) return false; break; }
      if (p !== e && p !== document.body) {
        if ((s.overflowX === 'hidden' || s.overflowX === 'clip') && (r.right <= q.left + 1 || r.left >= q.right - 1)) return false;
        if ((s.overflowY === 'hidden' || s.overflowY === 'clip') && (r.bottom <= q.top + 1 || r.top >= q.bottom - 1)) return false;
      }
    }
    return true;
  };
  const commandes = () => [...document.querySelectorAll(CMD)].filter(e => !e.matches(INTERNE) && !e.closest('#mapAttr') /* mention des sources : petite, demandé le 28/12 */ && visible(e) && getComputedStyle(e).pointerEvents !== 'none'
    && !(e.matches('[tabindex]:not(button,a,input,select,textarea,summary,[role],[onclick])') && e.querySelector(CMD)));
  const enDefilX = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (defile(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return true; return false; };

  function regle4() {
    const orange = s => (s.match(/rgba?\([^)]*\)/g) || []).some(c => { const [r, g, b, a = 1] = c.match(/[\d.]+/g).map(Number); return a > .5 && Math.hypot(r - 232, g - 116, b - 42) < 30; });
    const l = [...document.querySelectorAll(CMD + ',.b,.u2-main')].filter(e => { if (!visible(e)) return false; const s = getComputedStyle(e); return orange(s.backgroundColor) || orange(s.backgroundImage); });
    return l.length > 1 ? l.map(e => `${court(e)} orange (${l.length} en tout)`) : [];
  }
  function regle6() {
    const d = [];
    const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
    if (sw > vw() + 1) d.push(`page plus large que l'écran : ${sw} > ${vw()}`);
    for (const e of document.querySelectorAll('body *')) {
      if (e.closest('svg,.leaflet-container') && e.tagName !== 'svg') continue;
      const texte = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      if (!(texte || e.matches(CMD + ',.u2-card,canvas,svg,img')) || !visible(e)) continue;
      const r = e.getBoundingClientRect(), s = getComputedStyle(e);
      if ((r.left < -1 || r.right > vw() + 1) && !enDefilX(e)) d.push(`${court(e)} sort de l'écran : x ${Math.round(r.left)} à ${Math.round(r.right)}`);
      else if (e.matches('button,.b,.u2-card,[role=button],[role=tab]') && s.overflowX === 'visible' && e.clientWidth && e.scrollWidth > e.clientWidth + 1) d.push(`${court(e)} contenu qui déborde : ${e.scrollWidth} > ${e.clientWidth}`);
    }
    /* une carte garde la même marge à gauche et à droite (défaut vu sur la VHF, 28/12) */
    for (const e of document.querySelectorAll('[id^=v-] div,[id^=v-] section,.u2-sheet div')) {
      const s = getComputedStyle(e), g = parseFloat(s.paddingLeft), t = parseFloat(s.paddingRight), r = e.getBoundingClientRect();
      if (g >= 8 && t < 4 && parseFloat(s.borderTopRightRadius) >= 14 && s.overflowY !== 'auto' && r.width > 200 && (s.boxShadow !== 'none' || !/, 0\)$|transparent/.test(s.backgroundColor)) && visible(e)
        && [...e.querySelectorAll('*')].some(k => visible(k) && r.right - k.getBoundingClientRect().right < 4 && k.getBoundingClientRect().right <= r.right + 1)) d.push(`${court(e)} sans marge à droite (${g} à gauche, ${t} à droite)`);
    }
    return d;
  }
  function regle7() {
    const d = [];
    for (const e of commandes()) {
      if (e.matches('a') && getComputedStyle(e).display === 'inline' && [...e.parentElement.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue; // lien dans une phrase
      let r = e.getBoundingClientRect(), w = r.width, h = r.height;
      if (e.matches('input[type=checkbox],input[type=radio]')) for (const l of e.labels || []) { const q = l.getBoundingClientRect(); w = Math.max(w, q.width); h = Math.max(h, q.height); }
      if (w < 43.5 || h < 43.5) d.push(`${court(e)} ${Math.round(w)}×${Math.round(h)}`);
    }
    return d;
  }
  function regle8() {
    const d = [], vus = new Set(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), rg = document.createRange();
    const juge = (e, t) => { const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < 11.95) d.push(`${court(e)} ${Math.round(fs * 10) / 10} px « ${t.slice(0, 20)} »`); };
    for (let n; (n = w.nextNode());) {
      const e = n.parentElement, t = n.textContent.trim();
      if (!t || vus.has(e) || e.closest('svg,canvas,script,style,noscript,option,#mapAttr') || !visible(e)) continue;
      rg.selectNodeContents(n); const r = rg.getBoundingClientRect(); if (r.width <= 1 || r.height <= 1) continue;
      vus.add(e); juge(e, t);
    }
    for (const e of document.querySelectorAll('input:not([type=checkbox],[type=radio],[type=range],[type=hidden],[type=color],[type=file]),select,textarea')) {
      const t = e.tagName === 'SELECT' ? (e.selectedOptions[0] || {}).text : e.value || e.placeholder;
      if (t && visible(e)) juge(e, t.trim());
    }
    return d;
  }
  /* 5 : après défilement (zones défilantes et page seulement), le milieu de la commande doit être la commande */
  function regle5() {
    const d = [], hors = [], zones = [...document.querySelectorAll('*')].map(e => [e, e.scrollLeft, e.scrollTop]), X = scrollX, Y = scrollY;
    for (const e of commandes()) {
      for (let p = e.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
        const s = getComputedStyle(p), r = e.getBoundingClientRect(), q = p.getBoundingClientRect();
        if (defile(s.overflowY) && p.scrollHeight > p.clientHeight) p.scrollTop += r.top + r.height / 2 - (q.top + q.height / 2);
        if (defile(s.overflowX) && p.scrollWidth > p.clientWidth) p.scrollLeft += r.left + r.width / 2 - (q.left + q.width / 2);
      }
      let r = e.getBoundingClientRect();
      window.scrollBy({ top: r.top + r.height / 2 - vh() / 2, behavior: 'instant' }); r = e.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x >= vw() || y >= vh()) { hors.push(`${court(e)} hors écran : milieu ${Math.round(x)},${Math.round(y)}`); continue; }
      const h = document.elementFromPoint(x, y);
      if (h && (e === h || e.contains(h) || [...(e.labels || [])].some(l => l.contains(h)))) continue;
      d.push(`${court(e)} caché par ${h ? court(h) : 'rien'}`);
    }
    for (const [e, l, t] of zones) { if (e.scrollLeft !== l) e.scrollLeft = l; if (e.scrollTop !== t) e.scrollTop = t; }
    window.scrollTo(X, Y);
    return { d, hors };
  }
  /* Disposition (docs REGLES-DISPOSITION, 28/12), rejouée sur chaque sous-onglet.
     D1 : part de la hauteur utile prise par les commandes au premier écran (25 % au plus sur un écran à lire, téléphone debout) ;
     D3 : un choix exclusif tient sur une rangée, jamais un élément seul sur la dernière ; D4 : règle 4 ; Dr : plus aucun ancien relief. */
  const DONNEE = '.trip,.cl-tile,.u2nt-row,.tile,.dkc,.statTrip,.st-li,.engg,.lv,tr,td,svg *,svg,.leaflet-container *,#v-live #dialStage *,#u2alert *';
  /* D5 : aucun texte de bouton ou d'onglet ne déborde de sa boîte (sauf coupure voulue) ni n'en recouvre un autre (défaut des onglets de Formalités, 28/12) */
  function textes() {
    const d = [], T = [];
    for (const e of document.querySelectorAll('button,[role=button],[role=tab],label.b,.chip>span,.hc,.spb')) {
      if (e.matches('.u2-x') || !visible(e)) continue;
      const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), rg = document.createRange(), b = e.getBoundingClientRect(); let u = null;
      for (let n; (n = w.nextNode());) {
        const q = n.parentElement; if (!n.textContent.trim() || q.closest('svg') || !visible(q)) continue;
        let coupe = false; for (let c = q; c && c !== e.parentElement; c = c.parentElement) if (getComputedStyle(c).overflowX !== 'visible') coupe = true;
        if (coupe) continue;
        rg.selectNodeContents(n); for (const r of rg.getClientRects()) if (r.width > 1) u = u ? { l: Math.min(u.l, r.left), r: Math.max(u.r, r.right), t: Math.min(u.t, r.top), b: Math.max(u.b, r.bottom) } : { l: r.left, r: r.right, t: r.top, b: r.bottom };
      }
      if (!u) continue;
      if (u.l < b.left - 1.5 || u.r > b.right + 1.5 || u.t < b.top - 4 || u.b > b.bottom + 4) d.push(`D5 ${court(e)} texte hors de sa boîte : ${Math.round(u.r - u.l)}×${Math.round(u.b - u.t)} dans ${Math.round(b.width)}×${Math.round(b.height)}`);
      T.push([e, u]);
    }
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const [a, x] = T[i], [c, y] = T[j]; if (a.parentElement !== c.parentElement) continue;
      if (Math.min(x.r, y.r) - Math.max(x.l, y.l) > 2 && Math.min(x.b, y.b) - Math.max(x.t, y.t) > 4) d.push(`D5 ${court(a)} et ${court(c)} : textes superposés`); }
    return d;
  }
  function disposition(v) {
    const d = [], S = document.querySelector('#v-' + v); if (!S) return { d, part: 0 };
    const act = document.querySelector('#u2act'), haut = Math.max(0, ...['#u2bar', '#u2alert'].map(q => { const e = document.querySelector(q); return e && visible(e) ? e.getBoundingClientRect().bottom : 0; }));
    const nav = document.querySelector('#u2nav'), nr = nav && visible(nav) ? nav.getBoundingClientRect() : null, bas = nr && nr.width > nr.height ? nr.top : vh();
    const H = Math.max(1, Math.round(bas - haut)), L = new Array(H).fill(0);
    const cmd = commandes().filter(e => (S.contains(e) || (act && act.contains(e))) && !e.matches(DONNEE)
      && !e.matches('input:not([type=button]),select,textarea')   /* un champ à remplir n'est pas une commande */
      && !((e.textContent.match(/\d+/g) || []).length > 1 && !e.closest('.l5-per,.st-nav')));   /* une ligne de chiffres qu'on peut toucher est une donnée */
    for (const e of cmd) { const r = e.getBoundingClientRect(); for (let y = Math.max(0, Math.round(r.top - haut)); y < Math.min(H, Math.round(r.bottom - haut)); y++) L[y] += r.width; }
    const large = S.getBoundingClientRect().width || 1, part = L.filter(x => x > large * .4).length / H;
    for (const g of document.querySelectorAll('.u2-seg,.seg,.chips,.spbs,[role=group],[role=radiogroup],[role=tablist]')) {
      if (!(S.contains(g) || g.closest('.u2-sheet,#u2bar')) || !visible(g)) continue;
      const k = [...g.children].filter(visible); if (k.length < 3 || getComputedStyle(g).flexDirection === 'column' && /flex/.test(getComputedStyle(g).display)) continue;   /* une liste verticale voulue (catégories en colonne) n'est pas une rangée coupée */
      const r = []; for (const e of k) { const t = e.getBoundingClientRect(), m = t.top + t.height / 2, x = r.find(q => Math.abs(q.m - m) < 12); if (x) x.n++; else r.push({ m, n: 1 }); }
      if (g.matches('.u2-seg,.seg') && r.length > 1) d.push(`D3 ${court(g)} choix sur ${r.length} rangées`);
      else if (r.length > 1 && r[r.length - 1].n === 1) d.push(`D3 ${court(g)} : un élément seul sur sa rangée`);
    }
    for (const x of regle4()) d.push('D4 ' + x);
    d.push(...textes());
    for (const e of cmd) { const s = getComputedStyle(e), dur = (s.boxShadow.match(/rgba?\([^)]*\)[^,]*/g) || []).filter(o => { const a = o.match(/[\d.]+/g).map(Number), al = /^rgba/.test(o) ? a[3] : 1, p = o.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) || []; return al > .05 && /inset/.test(o) && Math.abs(parseFloat(p[1] || 0)) >= 1; });
      if (dur.length || (s.textShadow !== 'none' && e.textContent.trim())) d.push(`Dr ${court(e)} garde l'ancien relief`); }
    return { d: [...new Set(d)], part };
  }
  /* 9 : part (0 à 1) de la carte nue que rien ne recouvre, sur une grille de 10 px ; null sans carte visible */
  function carteLibre() {
    const m = document.querySelector('#map');
    if (!m || !visible(m)) return null;
    const c = m.closest('.leaflet-container') || m, r = c.getBoundingClientRect(); let n = 0, libre = 0;
    for (let y = Math.max(0, r.top) + 5; y < Math.min(vh(), r.bottom); y += 10)
      for (let x = Math.max(0, r.left) + 5; x < Math.min(vw(), r.right); x += 10) { n++; const h = document.elementFromPoint(x, y); if (h && (h === c || (c !== m && c.contains(h) && !h.closest('.leaflet-control-container')))) libre++; }
    return n ? libre / n : null;
  }
  function presence(sel) { return [...document.querySelectorAll(sel)].some(e => { if (!visible(e)) return false; const r = e.getBoundingClientRect(); return r.right > 0 && r.bottom > 0 && r.left < vw() && r.top < vh(); }); }
  window.__ui2 = { regle4, regle5, regle6, regle7, regle8, carteLibre, presence, disposition };
}
const equipe = async P => { if (!await P.evaluate(() => !!window.__ui2)) await P.evaluate(outils); };
/* Fonction de mesure de la règle 9, utilisable par d'autres tests. */
async function carteLibre(P) { await equipe(P); return P.evaluate(() => window.__ui2.carteLibre()); }

async function controle(P, vue) {
  const d = [], nv = [];
  const absent = await P.evaluate(v => { if (typeof go !== 'function') return 'go() absente'; go(v); const s = document.getElementById('v-' + v); return s && s.classList.contains('on') ? null : `écran #v-${v} absent`; }, vue);
  return { absent, d, nv };
}
async function regles(P, r) {
  const { d, nv } = r;
  const essai = async (n, f) => { try { for (const x of await f()) d.push(`R${n} ${x}`); } catch (e) { nv.push(n); d.push(`R${n} non vérifiée : ${e.message.split('\n')[0].slice(0, 80)}`); } };
  const la = s => P.evaluate(s => window.__ui2.presence(s), s);
  await essai(1, async () => await la('.u2-id') ? [] : ['.u2-id absente ou invisible']);
  await essai(2, async () => await la('.u2-mob') ? [] : ['.u2-mob absent ou invisible']);
  await essai(3, async () => {
    if (!await la('.u2-theme')) return ['.u2-theme absent ou invisible'];
    return P.evaluate(() => {
      const h = document.documentElement, avant = h.dataset.theme, b = [...document.querySelectorAll('.u2-theme')].find(e => e.checkVisibility());
      b.click(); const apres = h.dataset.theme; setTheme(avant);
      return apres !== avant ? [] : ['.u2-theme : un appui ne change pas le thème'];
    });
  });
  if (r.absent) { d.unshift(r.absent); nv.push(4, 5, 6, 7, 8); return; }
  for (const n of [4, 6, 7, 8]) await essai(n, () => P.evaluate(n => window.__ui2['regle' + n](), n));
  await essai(5, async () => { const x = await P.evaluate(() => window.__ui2.regle5()); for (const h of x.hors) d.push('R6 ' + h); return x.d; });
}

const A_LIRE = ['live', 'wx', 'energy', 'climat', 'trips', 'stats'];
/* Règles de disposition sur l'écran et sur chacun de ses sous-onglets (premier sélecteur d'onglets de l'écran ou de la barre). */
async function dispositions(P, vue, f) {
  const d = [], parts = [], sel = `#u2bar .u2-seg button,#v-${vue} .u2-seg button`;
  const noms = await P.evaluate(([s, v]) => { const g = [...document.querySelectorAll(s)].filter(b => b.checkVisibility() && !b.closest('.u2-sheet')), t = g[0] && g[0].parentNode; return g.filter(b => b.parentNode === t).map(b => b.dataset.v || b.textContent.trim()); }, [sel, vue]);
  for (const n of noms.length && vue !== 'set' ? noms : ['']) {
    if (n) { await P.evaluate(([s, n]) => { const b = [...document.querySelectorAll(s)].find(b => b.checkVisibility() && (b.dataset.v || b.textContent.trim()) === n); if (b) b.click(); window.scrollTo(0, 0); }, [sel, n]); await pause(900); await equipe(P); }
    const r = await P.evaluate(v => window.__ui2.disposition(v), vue), ou = n ? ` [${n}]` : '';
    parts.push((n || vue) + ' ' + Math.round(r.part * 100) + ' %');
    if (f === 0 && A_LIRE.includes(vue) && r.part > .255) d.push(`D1${ou} commandes : ${Math.round(r.part * 100)} % de la hauteur (25 % au plus)`);
    for (const x of r.d) d.push(x.replace(/^(D\w)/, '$1' + ou));
  }
  if (noms.length > 1) { await P.evaluate(([s, n]) => { const b = [...document.querySelectorAll(s)].find(b => (b.dataset.v || b.textContent.trim()) === n); if (b) b.click(); }, [sel, noms[0]]); await pause(500); }
  return { d, parts };
}

async function main() {
  const o = args(process.argv.slice(2)), { vues, formats } = choix(o);
  const lang = o.lang || 'fr', theme = o.theme || 'day', dpr = +o.dpr || 1, ui = String(o.ui || '2');
  if (!['day', 'night', 'red'].includes(theme)) throw new Error('thème inconnu : ' + theme);
  const srv = await serveur(), b = await lancer(), c = {}, d = {}, t0 = Date.now(); let ko = 0, n = 0;
  console.log(`ui=${ui} thème=${theme} langue=${lang} ; règle 9 non vérifiée (part de carte libre rapportée, non bloquante)`);
  try {
    for (const f of formats) {
      const [w, h] = FORMATS[f], nom = w + 'x' + h;
      const ctx = await contexte(b, f, { lang, theme, dpr, fond: o.fond }), P = await ctx.newPage();
      let errs = [];
      P.on('pageerror', e => errs.push(e.message));
      P.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR_|Blocked call to navigator\.vibrate/.test(m.text())) errs.push(m.text()); });
      P.on('dialog', x => x.dismiss().catch(() => {}));
      await P.goto(srv.url + '?ui=' + ui, { timeout: 90000 }); await pause(3000);
      for (const vue of vues) {
        const cle = VUES.indexOf(vue) + '-' + f; let r = { d: [], nv: [] }, libre = null;
        try {
          await equipe(P);
          r = await controle(P, vue); await pause(o.captures ? 1800 : 700);
          if (o.captures && !r.absent) { const dos = path.join(o.captures, nom); fs.mkdirSync(dos, { recursive: true }); await P.screenshot({ path: path.join(dos, vue + '.png') }); }
          if (!r.absent) libre = await carteLibre(P);
          await regles(P, r);
          if (ui === '2' && !r.absent) { const x = await dispositions(P, vue, f); r.d.push(...x.d); if (o.parts) console.log('   commandes : ' + x.parts.join(' · ')); }
        } catch (e) { r.nv.push(1, 2, 3, 4, 5, 6, 7, 8); r.d.push('écran non vérifié : ' + e.message.split('\n')[0].slice(0, 120)); }
        for (const e of errs) r.d.unshift('R10 ' + e.split('\n')[0].slice(0, 140));
        errs = []; n++;
        const ok = !r.d.length && !r.nv.length;
        c[cle] = ok ? 'ok' : 'ko'; if (!ok) { ko++; d[cle] = r.d; }
        const regl = [...new Set(r.d.map(x => (x.match(/^R(\d+)/) || [])[1]).filter(Boolean))].sort((a, b) => a - b);
        console.log(`${ok ? '✓' : '✗'} ${cle.padEnd(5)} ${vue.padEnd(7)} ${nom.padEnd(8)}${libre == null ? '' : ` carte libre ${Math.round(libre * 100)} %`}${ok ? '' : ` [règles ${regl.join(',') || '-'}${r.nv.length ? ' ; non vérifiées ' + [...new Set(r.nv)].sort().join(',') : ''}] ${r.d.slice(0, 3).join(' | ')}${r.d.length > 3 ? ` (+${r.d.length - 3})` : ''}`}`);
      }
      await ctx.close();
    }
  } finally { await b.close(); srv.close(); }
  if (!o.vues) for (const v of A_VENIR) console.log(`— ${v.i}     ${v.nom} : à venir (non contrôlé)`);
  if (o.json) fs.writeFileSync(o.json, JSON.stringify({ c, d }, null, 1));
  console.log(`${n - ko}/${n} écrans conformes, ${ko} ✗, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (ko) process.exitCode = 1;
}

module.exports = { VUES, FORMATS, args, choix, serveur, lancer, contexte, carteLibre, dispositions, equipe };
if (require.main === module) main().catch(e => { console.error('ECHEC', e); process.exit(1); });
