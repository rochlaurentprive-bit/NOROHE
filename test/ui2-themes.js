'use strict';
/* thèmes jour, nuit, rouge et usage au doigt, sur toutes les vues de la nouvelle interface.
   1. thème rouge : aucun pixel d'une autre couleur que rouge (ou noir) ;
   2. contraste mesuré sur pixels : texte 4,5:1, grands caractères et pictogrammes 3:1 ;
   3. commandes de 44 px, nom accessible, pas d'ordre forcé, repère de focus, mouvement réduit.
   Passes : FORMAT=0..3 (390×844, 844×390, 800×1280, 1440×900), THEME=day,night,red, SCENES=live,map…, DETAIL=fichier.json */
const fs = require('fs'), { FORMATS, serveur, lancer, contexte } = require('./ui2.js');
const env = process.env, pause = ms => new Promise(r => setTimeout(r, ms));
const THEMES = (env.THEME || 'day,night,red').split(','), FMT = env.FORMAT != null ? env.FORMAT.split(',').map(Number) : [0, 1, 2, 3];
const VUES = ['live', 'boards', 'map', 'route', 'radar', 'pilot', 'wx', 'energy', 'climat', 'trips', 'notes', 'stats', 'mnv', 'help', 'docs', 'formal', 'vhf', 'sugg', 'set', 'plus'];
const route = P => P.evaluate(() => { WP = [{ lat: 47.5, lon: -3.6 }, { lat: 47.4, lon: -3.2 }, { lat: 47.45, lon: -2.9 }]; wpChanged(); });
const SCENES = VUES.map(v => ({ n: v, f: async P => { if (v === 'route') await route(P); await P.evaluate(v => U2.go(v), v); } }));
SCENES.push({ n: 'memo', f: P => P.evaluate(() => U2.go('memo')) },
  { n: 'calques', f: P => P.evaluate(() => { U2.go('map'); U2CARTE.calques(); }) },
  ...['laylines', 'isobathes', 'ais', 'mesure'].map(k => ({ n: 'carte-' + k, f: P => P.evaluate(k => { U2.go('map'); U2CARTE.volet(k); }, k) })),
  { n: 'carte-maroute', f: async P => { await P.evaluate(() => U2.go('map')); await route(P); await P.evaluate(() => { if (!WPE.on) document.querySelector('#wpToggle').click(); }); } },
  { n: 'plan-simple', f: P => P.evaluate(() => PLAN2.editer('simple')) },
  { n: 'plan-avance', f: P => P.evaluate(() => PLAN2.editer('avance')) });

/* ---------- dans la page ---------- */
function outils() {
  const CMD = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=switch],[onclick],[tabindex]:not([tabindex="-1"])';
  const vw = () => document.documentElement.clientWidth, vh = () => document.documentElement.clientHeight;
  const nom = e => {
    if (!e) return '?';
    const un = x => x.id ? '#' + x.id : x.tagName.toLowerCase() + [...x.classList].slice(0, 2).map(c => '.' + c).join('');
    if (e.id) return un(e);
    const p = e.parentElement && e.parentElement.closest('[id]');
    return (p ? '#' + p.id + ' ' : '') + (e.parentElement && e.parentElement.id !== (p && p.id) ? un(e.parentElement) + '>' : '') + un(e);
  };
  const visible = e => {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.right > 0 && r.bottom > 0 && r.left < vw() && r.top < vh();
  };
  const devant = (e, r) => {
    const x = Math.min(vw() - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(vh() - 1, Math.max(0, r.top + r.height / 2));
    const s = e.closest('svg'), h = document.elementFromPoint(x, y);
    if (!h) return false;
    const ok = h => !!h && (h === e || h.contains(e) && h !== document.body && h !== document.documentElement || e.contains(h) || (s && (h.closest('svg') === s || h === s.parentElement)));
    /* rien par-dessus le haut ni le bas (bouton collé en pied de volet) */
    return ok(h) && (s || [r.top + 2, r.bottom - 2].every(v => ok(document.elementFromPoint(x, Math.min(vh() - 1, Math.max(0, v))))));
  };
  const rgba = c => { const m = String(c).match(/[\d.]+/g); if (!m) return null; if (c.startsWith('color(')) return [m[0] * 255, m[1] * 255, m[2] * 255, m[3] != null ? +m[3] : 1].map(Number); return [+m[0], +m[1], +m[2], m[3] != null ? +m[3] : 1]; };
  const opacite = e => { let o = 1; for (let p = e; p; p = p.parentElement) o *= +getComputedStyle(p).opacity; return o; };
  const inactif = e => !!e.closest(':disabled,[aria-disabled=true],.leaflet-control-attribution,#mapAttr');
  function sujets() {
    const l = [], rg = document.createRange(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const ajoute = (e, r, c, seuil, t, type) => {
      const x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(vw(), r.right), y1 = Math.min(vh(), r.bottom);
      if (x1 - x0 < 2 || y1 - y0 < 4 || !c || !devant(e, r)) return;
      const a = c[3] * opacite(e); if (a < .05) return;
      l.push({ s: nom(e), t, type, seuil, c: [c[0], c[1], c[2], a], r: [x0, y0, x1, y1] });
    };
    for (let n; (n = w.nextNode());) {
      const e = n.parentElement, t = n.textContent.trim();
      if (!t || e.closest('script,style,noscript,option,canvas') || !visible(e) || inactif(e)) continue;
      if (!/[\p{L}\p{N}]/u.test(t)) continue;
      rg.selectNodeContents(n);
      const r = rg.getClientRects()[0]; if (!r) continue;
      const s = getComputedStyle(e), svg = !!e.closest('svg'), fs = parseFloat(s.fontSize), gras = +s.fontWeight >= 700;
      const h = svg ? r.height / 1.3 : fs;
      if (e.matches('.eg,.eg2')) continue;   // ombre de gravure du compas : décor doublé par le vrai texte
      /* texte cerné (halo) : son fond est le halo */
      const halo = svg && s.stroke !== 'none' && s.paintOrder.startsWith('stroke') && parseFloat(s.strokeWidth) >= 2 ? rgba(s.stroke) : null;
      const n0 = l.length;
      ajoute(e, r, rgba(svg ? s.fill : s.color), h >= 23.9 || (h >= 18.6 && gras) ? 3 : 4.5, t.slice(0, 18), 'texte');
      if (halo && l.length > n0 && halo[3] > .9) l[n0].halo = halo;
    }
    /* pictogrammes utiles : ceux d'une commande sans texte, et les pictogrammes du gabarit */
    for (const g of document.querySelectorAll('svg')) {
      if (g.closest('.leaflet-pane') || g.matches('.pl2') /* dessin du bateau, pas un pictogramme */ || !visible(g) || inactif(g)) continue;
      const r = g.getBoundingClientRect(); if (r.width > 48 || r.height > 48 || r.width < 12) continue;
      if (!(g.matches('.u2-i') || g.closest('button,a,[role=button]'))) continue;
      let c = null;
      for (const p of g.querySelectorAll('path,circle,rect,line,polyline,polygon,use')) {
        const s = getComputedStyle(p);
        if (s.stroke !== 'none') c = rgba(s.stroke); else if (s.fill !== 'none' && !s.fill.startsWith('url')) c = rgba(s.fill);
        if (c && c[3] > .5) break;
      }
      ajoute(g, r, c, 3, 'picto', 'picto');
    }
    return l;
  }
  function cibles() {
    const d = [];
    for (const e of document.querySelectorAll(CMD)) {
      if (e.matches('.leaflet-container *,[role=slider] *,#mapAttr .mc' /* touché par la zone de 44 px de #mapAttr */) || !visible(e) || getComputedStyle(e).pointerEvents === 'none') continue;
      if (e.matches('[tabindex]:not(button,a,input,select,textarea,summary,[role],[onclick])') && e.querySelector(CMD)) continue;
      const r = e.getBoundingClientRect(); let w = r.width, h = r.height;
      if (e.matches('input[type=checkbox],input[type=radio]')) for (const l of e.labels || []) { const q = l.getBoundingClientRect(); w = Math.max(w, q.width); h = Math.max(h, q.height); }
      const lien = e.matches('a') && getComputedStyle(e).display === 'inline' && [...e.parentElement.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      const svg = e.closest('svg') && e.tagName !== 'svg';
      if (!lien && !svg && (w < 43.5 || h < 43.5)) d.push(`${nom(e)} ${Math.round(w)}×${Math.round(h)}`);
      const lu = [e.getAttribute('aria-label'), e.getAttribute('aria-labelledby'), e.getAttribute('title'), e.innerText || e.textContent, ...[...(e.labels || [])].map(l => l.textContent), e.placeholder,
        /^(button|submit)$/.test(e.type) && e.matches('input') ? e.value : '', ...[...e.querySelectorAll('img[alt],svg title,[aria-label]')].map(x => x.getAttribute('alt') || x.getAttribute('aria-label') || x.textContent)];
      if (!lu.some(t => t && /[\p{L}\p{N}]/u.test(t))) d.push(`${nom(e)} sans nom accessible`);
      if (+e.getAttribute('tabindex') > 0) d.push(`${nom(e)} ordre forcé (tabindex ${e.getAttribute('tabindex')})`);
    }
    return d;
  }
  window.__th = { sujets, cibles, nom };
}

/* ---------- analyse des images, dans une page à part ---------- */
async function analyse(Q, png, sujets, rouge) {
  return Q.evaluate(async ([a, b, sujets, rouge]) => {
    const lire = async u => { const i = new Image(); i.src = 'data:image/png;base64,' + u; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); };
    const res = { rouge: [], contraste: [] };
    if (rouge) {
      const A = await lire(a), d = A.data, cases = new Map();
      for (let y = 0; y < A.height; y++) for (let x = 0; x < A.width; x++) {
        const i = (y * A.width + x) * 4, r = d[i], g = d[i + 1], bl = d[i + 2], M = Math.max(r, g, bl);
        if (M <= 40) continue;
        /* rouge : R domine, teinte entre 340° et 19°, pas un rose presque blanc */
        if (r === M && g <= r * .83 && bl <= r * .83 && (g - bl) <= (r - Math.min(g, bl)) * .32 && (bl - g) <= (r - g) * .34) continue;
        const k = (x >> 5) + ',' + (y >> 5); let q = cases.get(k); if (!q) cases.set(k, q = { n: 0, x, y, c: [r, g, bl] }); q.n++;
      }
      res.rouge = [...cases.values()].filter(q => q.n >= 8);
    }
    if (b) {
      const B = await lire(b), d = B.data;
      const lin = v => (v /= 255) <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
      const L = (r, g, bl) => .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(bl);
      for (const s of sujets) {
        const [x0, y0, x1, y1] = s.r.map(Math.round), l = [], [r, g, bl, al] = s.c;
        const px = Math.max(1, Math.floor((x1 - x0) / 24)), py = Math.max(1, Math.floor((y1 - y0) / 12));
        for (let y = y0; y < y1; y += py) for (let x = x0; x < x1; x += px) {
          const i = (y * B.width + x) * 4, [R, G, Bl] = s.halo || [d[i], d[i + 1], d[i + 2]];
          const f = L(r * al + R * (1 - al), g * al + G * (1 - al), bl * al + Bl * (1 - al)), h = L(R, G, Bl);
          l.push([(Math.max(f, h) + .05) / (Math.min(f, h) + .05), R, G, Bl]);
        }
        if (!l.length) continue;
        l.sort((p, q) => p[0] - q[0]);
        const v = l[Math.floor(l.length * (s.type === 'picto' ? .5 : .2))];
        if (v[0] < s.seuil - .05) res.contraste.push({ s: s.s, t: s.t, v: Math.round(v[0] * 100) / 100, seuil: s.seuil, fg: [r, g, bl].map(Math.round).join(' '), bg: v.slice(1).join(' ') });
      }
    }
    return res;
  }, [png[0], png[1], sujets, rouge]);
}

const CACHE = '*{-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important;transition:none!important}svg text,svg tspan{fill:transparent!important;stroke:transparent!important}button svg *,a svg *,[role=button] svg *,.u2-i *{stroke:transparent!important;fill:transparent!important;filter:none!important}::placeholder{color:transparent!important}';

async function main() {
  const srv = await serveur(), b = await lancer(), echecs = new Map(), t0 = Date.now(); let n = 0;
  const noter = (genre, cle, ou, info) => { const k = genre + ' | ' + cle; let q = echecs.get(k); if (!q) echecs.set(k, q = { info, ou: new Set() }); q.ou.add(ou); };
  const scenes = env.SCENES ? SCENES.filter(s => env.SCENES.split(',').includes(s.n)) : SCENES;
  try {
    const Q = await (await b.newContext()).newPage();
    for (const f of FMT) {
      const [w, h] = FORMATS[f], ctx = await contexte(b, f, { theme: THEMES[0] }), P = await ctx.newPage();
      P.on('pageerror', e => noter('erreur', e.message.slice(0, 120), w + 'x' + h, ''));
      P.on('dialog', x => x.dismiss().catch(() => {}));
      await P.goto(srv.url + '?ui=2', { timeout: 90000 }); await pause(3500);
      await P.evaluate(outils);
      for (const sc of scenes) {
        const ou = sc.n + ' ' + w + 'x' + h;
        try { await P.evaluate(() => { if (document.querySelector('#pl2Ed') || (window.PLAN2 && PLAN2.avanceEtat && PLAN2.avanceEtat.plein())) return true; }); await sc.f(P); await pause(900); }
        catch (e) { noter('scène', sc.n + ' : ' + e.message.split('\n')[0].slice(0, 100), ou, ''); continue; }
        for (const th of THEMES) {
          await P.evaluate(t => setTheme(t), th); await pause(450); n++;
          for (let pas = 0; pas < 3; pas++) {
            const sujets = await P.evaluate(() => window.__th.sujets());
            const a = (await P.screenshot({ animations: 'disabled' })).toString('base64');
            const st = await P.addStyleTag({ content: CACHE });
            const c = (await P.screenshot({ animations: 'disabled' })).toString('base64');
            await st.evaluate(x => x.remove());
            /* un élément qui a bougé entre les deux images (alerte AIS de la démonstration) n'est pas jugé ici */
            const apres = new Set((await P.evaluate(() => window.__th.sujets())).map(x => x.s + x.r.map(Math.round)));
            const res = await analyse(Q, [a, c], sujets.filter(x => apres.has(x.s + x.r.map(Math.round))), th === 'red');
            for (const x of res.contraste) noter('contraste ' + th, x.s, ou, `${x.v}:1 < ${x.seuil} « ${x.t} » ${x.fg} sur ${x.bg}`);
            if (res.rouge.length) {
              const qui = await P.evaluate(l => l.map(q => { const e = document.elementFromPoint(q.x, q.y); return { s: window.__th.nom(e), n: q.n, c: q.c.join(' '), x: q.x, y: q.y }; }), res.rouge);
              for (const q of qui) noter('rouge', q.s, ou, `couleur ${q.c} en ${q.x},${q.y}`);
              if (env.CAPTURES) fs.writeFileSync(`${env.CAPTURES}/${sc.n}-${w}-${pas}.png`, Buffer.from(a, 'base64'));
            }
            if (th === THEMES[0]) for (const x of await P.evaluate(() => window.__th.cibles())) noter('cible', x, ou, '');
            const suite = await P.evaluate(() => { const y = scrollY; scrollBy({ top: innerHeight * .7, behavior: 'instant' }); return scrollY - y > 40; });
            if (!suite) break;
            await pause(150);
          }
          await P.evaluate(() => scrollTo(0, 0));
        }
        await P.evaluate(() => { const x = document.querySelector('#pl2Ed [data-a="fermer"],.pa [data-a="fermer"],.pa-fente [data-a="fermer"]'); if (x) x.click(); if (window.WPE && WPE.on && U2.view === 'map') document.querySelector('#wpToggle').click(); if (U2.sheetOpen && U2.sheetOpen.close) U2.sheetOpen.close(); });
        await pause(200);
      }
      /* 3 : repère de focus au clavier, et mouvement réduit */
      if (!env.SCENES) {
        await P.evaluate(() => { setTheme('day'); U2.go('set'); }); await pause(500);
        for (const th of THEMES) {
          await P.evaluate(t => setTheme(t), th);
          for (let i = 0; i < 14; i++) {
            await P.keyboard.press('Tab'); await pause(30);
            const x = await P.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const vu = k => { const s = getComputedStyle(k); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2) || s.boxShadow !== 'none'; }; return vu(e) || [...(e.labels || [])].some(vu) || (e.nextElementSibling && e.matches('input') && vu(e.nextElementSibling)) ? null : window.__th.nom(e); });
            if (x) noter('focus ' + th, x, w + 'x' + h, 'sans repère au clavier');
          }
        }
        await P.emulateMedia({ reducedMotion: 'reduce' });
        for (const v of ['live', 'map', 'energy', 'radar', 'pilot', 'vhf', 'wx']) {
          await P.evaluate(v => U2.go(v), v); await pause(600);
          const l = await P.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.checkVisibility() && a.effect.getComputedTiming().activeDuration > 100 && !a.effect.target.closest('.u2-mob')).map(a => window.__th.nom(a.effect.target) + ' ' + (a.animationName || a.transitionProperty)));
          for (const x of l) noter('mouvement', x, v + ' ' + w + 'x' + h, 'animation malgré « réduire les animations »');
        }
      }
      await ctx.close();
    }
  } finally { await b.close(); srv.close(); }
  const l = [...echecs].map(([k, q]) => ({ k, info: q.info, ou: [...q.ou] })).sort((a, b) => a.k.localeCompare(b.k));
  if (env.DETAIL) fs.writeFileSync(env.DETAIL, JSON.stringify(l, null, 1));
  for (const x of l.slice(0, +env.MAX || 400)) console.log(`✗ ${x.k} ${x.info} [${x.ou.slice(0, 2).join(', ')}${x.ou.length > 2 ? ' +' + (x.ou.length - 2) : ''}]`);
  console.log(`${n} écrans×thèmes mesurés (formats ${FMT.join(',')}), ${l.length} ✗, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (l.length) process.exitCode = 1;
}
main().catch(e => { console.error('ECHEC', e); process.exit(1); });
