'use strict';
/* plan du bateau en mode simple : les trois types du début à la fin aux quatre formats, chaque réponse touchée et relue dans le modèle
   (puis après rechargement), passer, revenir, annuler, fermer, capteurs gardés, plan existant ouvert sans perte, travail à la main annoncé.
   CAPTURES=dossier : une image par étape. FORMATS=tel,tab : sous-ensemble. */
const fs = require('fs'), path = require('path'), http = require('http'), assert = require('assert');
const { chromium } = require('playwright');
const WWW = path.join(__dirname, '..', 'www');
const FORMATS = { tel: [390, 844], paysage: [844, 390], tab: [800, 1280], large: [1440, 900] };
const CHOIX = (process.env.FORMATS || Object.keys(FORMATS).join()).split(',');
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m) };

/* ce que dit le modèle pour chaque question, écrit à part de l'écran */
function lu(zone, q) {
  const p = PLAN2.lire(), els = p.els, mil = e => e.y + e.h / 2, av = e => mil(e) < 590, cx = e => e.x + e.w / 2;
  const de = (k, c) => els.filter(e => e.k === k && (!c || e.c === c)), v = (k, c) => { const L = de(k, c); return L.length ? L.sort((a, b) => b.w * b.h - a.w * a.h)[0].v : 'non' };
  const c = zone === 'nac' ? 'nac' : zone === 'bb' || zone === 'tb' ? zone : null;
  if (q === 'banq') return v('sal', c);
  if (q === 'table') return (de('sal', c)[0] || {}).t;
  if (q === 'gal') return v('gal', c);
  if (q === 'nav') return v('nav', c);
  if (q === 'eau') return v('eau', c);
  if (q === 'cock') return v('cock');
  if (q === 'avant') { const k = de('cab').filter(av).sort((a, b) => a.y - b.y)[0]; return k ? k.v : 'non' }
  if (q === 'arriere') { let L = de('cab').filter(e => !av(e)); if (p.type === 'cen') L = L.sort((a, b) => b.y - a.y).slice(0, 1); return !L.length ? 'non' : L.every(e => e.v === L[0].v) ? L[0].v : '?' }
  if (q === 'cote') { const g = de('gal')[0]; if (g && g.v === 'coursive') return cx(g) < 0 ? 'bb' : 'tb'; const k = de('cour').find(e => g && e.y >= g.y - 30); return k ? (cx(k) < 0 ? 'bb' : 'tb') : 'non' }
  if (q === 'laz') { const L = de('laz'), b = L.some(e => e.x < -10), t = L.some(e => e.x + e.w > 10); return b && t ? 'deux' : b ? 'bb' : t ? 'tb' : 'non' }
  if (q === 'soute' && p.type !== 'cat') return de('soute').some(av) ? 'oui' : 'non';
  if (q === 'soute') { const b = de('soute', 'bb').some(av), t = de('soute', 'tb').some(av); return b && t ? 'deux' : b ? 'bb' : t ? 'tb' : 'non' }
  if (q === 'coque') { const k = de('cab', c).length, a = x => de(x, c).length; return a('atel') ? 'atelier' : k >= 3 ? 'trois' : k === 2 ? (a('eau') ? 'deux' : 'deux0') : k === 1 ? 'proprio' : '?' }
}

(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end() } r.end(fs.readFileSync(f)) });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port + '/?ui=2', b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), errs = [];
  const mk = async (f, cfg, theme, lang) => {
    const [width, height] = FORMATS[f], c = await b.newContext({ viewport: { width, height }, serviceWorkers: 'block' });
    await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await c.addInitScript(([cf, th]) => { localStorage.getItem('cfg') || localStorage.setItem('cfg', cf); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('theme', th) },
      [JSON.stringify({ src: 'demo', demoSpeed: 1, lang: lang || 'fr', boat: 'Albatros', look: 'relief', ...cfg }), theme || 'day']);
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(base); await p.waitForFunction(() => window.PLAN2 && window.U2 && U2.on && CLIMAT.sensors().length); await p.waitForTimeout(800); return p };
  const ouvrir = async p => { await p.evaluate(() => PLAN2.editer('simple')); await p.waitForSelector('#pl2Ed .ps'); await p.waitForTimeout(200) };
  const els = p => p.evaluate(() => JSON.stringify(PLAN2.lire().els));
  const pas = p => p.evaluate(() => +document.querySelector('#pl2Ed .ps').dataset.pas);
  const principal = p => p.click('#pl2Ed .ps-bas .u2-main');
  const fin = p => p.evaluate(() => !!document.querySelector('#pl2Ed [data-a="fini"]'));
  const lier = p => p.evaluate(() => { let q = PLAN2.lire(); CLIMAT.sensors().forEach((s, i) => { if (!PLAN2.elementDe(q, s.id)) q = PLAN2.lier(q, q.els[(i * 3 + 1) % q.els.length].id, s.id) }); PLAN2.enregistrer(q) });
  const lies = p => p.evaluate(() => CLIMAT.sensors().length && CLIMAT.sensors().every(s => PLAN2.elementDe(PLAN2.lire(), s.id)));
  const reponses = p => p.evaluate(() => [...document.querySelectorAll('#pl2Ed [data-zone]')].flatMap(z => [...z.querySelectorAll('[data-q]')].map(g => [z.dataset.zone, g.dataset.q, (g.querySelector('[aria-pressed="true"]') || { dataset: {} }).dataset.v || null])));

  /* les règles d'écran, à chaque étape */
  const regles = async (p, f, ou) => {
    const r = await p.evaluate(() => {
      const root = document.querySelector('#pl2Ed'), W = innerWidth, H = innerHeight, R = e => e.getBoundingClientRect(), vis = e => R(e).width > 0 && getComputedStyle(e).visibility !== 'hidden';
      const petits = [...root.querySelectorAll('button')].filter(vis).filter(e => R(e).width < 43.5 || R(e).height < 43.5).map(e => e.textContent + ' ' + Math.round(R(e).width) + '×' + Math.round(R(e).height));
      const textes = [...root.querySelectorAll('*')].filter(e => vis(e) && !e.closest('svg') && [...e.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())).filter(e => parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.textContent);
      const coupes = [...root.querySelectorAll('.ps-o span,.ps-t b,.ps-t>span,.ps-pas li span,.u2-main span,.ps-bas .u2-act span,.ps-card h3,.ps-meme span')].filter(vis).filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent);
      const larges = [...root.querySelectorAll('button,.ps-card')].filter(vis).filter(e => R(e).right > W + 1 || R(e).left < -1).map(e => e.textContent.slice(0, 30));
      const plan = [...root.querySelectorAll('.ps-plan[data-plan]')].map(R), q = root.querySelector('.ps-q'), bas = R(root.querySelector('.ps-bas')), nav = document.querySelector('#u2nav') && R(document.querySelector('#u2nav'));
      const cache = plan.some(a => a.width < 60 || a.height < 100 || a.bottom > bas.top + 1 || a.top < 0 || a.right > W + 1);
      return { petits, textes, coupes, larges, cache, orange: [...root.querySelectorAll('.u2-main')].filter(vis).length, basOk: bas.bottom <= H + 1 && (!nav || nav.width > nav.height ? bas.bottom <= (nav ? nav.top : H) + 1 : true), mob: !!document.querySelector('.u2-mob'), dx: document.documentElement.scrollWidth - W, svg: !!root.querySelector('svg.pl2') }
    });
    assert.deepStrictEqual([r.petits, r.textes, r.coupes, r.larges], [[], [], [], []], f + ' ' + ou + ' ' + JSON.stringify(r));
    assert(!r.cache && r.orange === 1 && r.basOk && r.mob && r.dx <= 0, f + ' ' + ou + ' ' + JSON.stringify(r));
  };
  const image = async (p, nom) => { if (process.env.CAPTURES) await p.screenshot({ path: path.join(process.env.CAPTURES, nom + '.png') }) };

  /* toucher chaque vignette d'une zone, puis revenir à la première, et relire le modèle à chaque fois */
  const toucherZone = async (p, zone, vus) => {
    const qs = await p.evaluate(z => [...document.querySelectorAll(`#pl2Ed [data-zone="${z}"] [data-q]`)].map(g => [g.dataset.q, [...g.querySelectorAll('[data-v]')].map(b => b.dataset.v)]), zone);
    for (const [q, vals] of qs) {
      for (const v of [...vals, vals[0], vals[vals.length > 2 ? 1 : 0]]) {
        const sel = `#pl2Ed [data-zone="${zone}"] [data-q="${q}"] [data-v="${v}"]`;
        await p.click(sel);
        const r = await p.evaluate(([src, z, q, s]) => ({ m: eval('(' + src + ')')(z, q), presse: (document.querySelector(s) || { getAttribute() { } }).getAttribute('aria-pressed'), conf: !!document.querySelector('#pl2Ed .ps-conf'), zone: document.querySelectorAll('#pl2Ed .ps-plan .ps-zone').length }), [lu.toString(), zone, q, sel]);
        assert(!r.conf, `avertissement à tort : ${zone} ${q} ${v}`);
        assert.strictEqual(r.m, v, `modèle : ${zone} ${q} ${v} lu ${r.m}`); assert.strictEqual(r.presse, 'true', `${zone} ${q} ${v} non cochée`);
        assert(r.zone > 0, 'zone non entourée : ' + zone + ' ' + q + ' ' + v); assert(await lies(p), `capteur perdu après ${zone} ${q} ${v}`); vus.n++;
      }
    }
  };

  try {
    for (const f of CHOIX) {
      console.log(f);
      const liste = f === 'tab' || f === 'large';
      for (const [type, cab] of [['arr', 2], ['cen', 3], ['cat', 4]]) {
        const p = await mk(f, {}), vus = { n: 0 };
        await ouvrir(p); await lier(p); await regles(p, f, 'type'); await image(p, `${f}-${type}-0`);
        /* chaque type et chaque nombre de cabines, le dernier choisi est celui du parcours */
        for (const t of ['arr', 'cen', 'cat'].filter(t => t !== type).concat(type)) {
          await p.click(`#pl2Ed [data-type="${t}"]`); if (await p.$('#pl2Ed .ps-conf')) await p.click('#pl2Ed [data-a="remplacer"]');
          for (const c of await p.evaluate(t => PLAN2.TYPES[t].cab, t)) { await p.click(`#pl2Ed [data-cab="${c}"]`); const r = await p.evaluate(() => [PLAN2.lire().type, PLAN2.lire().els.filter(e => e.k === 'cab').length]); assert.deepStrictEqual(r, [t, c]); assert(await lies(p), 'capteur perdu au changement de type') }
        }
        await p.click(`#pl2Ed [data-cab="${cab}"]`); assert.strictEqual(await p.evaluate(() => PLAN2.lire().type), type);
        await principal(p);
        const zones = liste ? await p.evaluate(() => [...document.querySelectorAll('#pl2Ed [data-zone]')].map(z => z.dataset.zone)) : [];
        if (liste) {
          for (const z of zones) { if (type === 'cat' && z === 'tb' && await p.$('#pl2Ed [data-zone="tb"] .ps-meme[aria-checked="true"]')) await p.click('#pl2Ed [data-zone="tb"] .ps-meme'); await toucherZone(p, z, vus); await regles(p, f, type + ' ' + z); await image(p, `${f}-${type}-${z}`) }
        } else {
          for (let g = 0; g < 12 && !await fin(p); g++) {
            const z = await p.evaluate(() => document.querySelector('#pl2Ed [data-zone]').dataset.zone); zones.push(z);
            await regles(p, f, type + ' ' + z); await image(p, `${f}-${type}-${z}`);
            await toucherZone(p, z, vus); await regles(p, f, type + ' ' + z + ' après');
            if (z === 'bb') { /* répondre aussi à tribord */ const m = '#pl2Ed .ps-meme'; if (await p.getAttribute(m, 'aria-checked') === 'true') await p.click(m); assert.strictEqual(await p.getAttribute(m, 'aria-checked'), 'false') }
            await principal(p);
          }
          await p.waitForSelector('#pl2Ed [data-a="fini"]');
        }
        const attendu = type === 'cat' ? ['nac', 'bb', 'tb', 'cock', 'rang'] : ['avant', 'carre', 'cuisine', 'nav', 'eau', 'arriere', 'rang'];
        assert.deepStrictEqual(zones, attendu);
        if (type === 'cat') { /* même aménagement à tribord */
          if (!liste) { for (let i = 0; i < 4; i++) await p.click('#pl2Ed [data-a="retour"]'); assert.strictEqual(await pas(p), 2) }
          const m = '#pl2Ed [data-zone="bb"] .ps-meme';
          if (await p.getAttribute(m, 'aria-checked') !== 'true') { await p.click(m); if (await p.$('#pl2Ed .ps-conf')) await p.click('#pl2Ed [data-a="remplacer"]') }
          const miroir = () => p.evaluate(() => { const L = (c, s) => PLAN2.lire().els.filter(e => e.c === c).map(e => [e.k, e.v, Math.round(s ? -e.x - e.w : e.x), Math.round(e.y), Math.round(e.h)].join()).sort().join(';'); return L('bb', true) === L('tb') });
          assert(await miroir(), 'tribord différent'); assert.strictEqual(await p.getAttribute(m, 'aria-checked'), 'true');
          await p.click('#pl2Ed [data-zone="bb"] [data-q="coque"] [data-v="proprio"]'); assert(await miroir()); await p.click('#pl2Ed [data-zone="bb"] [data-q="eau"] [data-v="wc"]'); assert(await miroir()); assert(await lies(p));
          if (!liste) { await principal(p); assert.strictEqual(await p.evaluate(() => document.querySelector('#pl2Ed [data-zone]').dataset.zone), 'cock', 'tribord redemandé') ; await p.click('#pl2Ed [data-a="retour"]'); assert.strictEqual(await pas(p), 2); await p.click('#pl2Ed .ps-meme'); await principal(p); assert.strictEqual(await p.evaluate(() => document.querySelector('#pl2Ed [data-zone]').dataset.zone), 'tb') }
        }
        /* passer, revenir, annuler */
        if (await fin(p)) await p.click('#pl2Ed [data-a="retour"]');
        while (await pas(p) > 2) await p.click('#pl2Ed [data-a="retour"]');
        let k = await pas(p), e0 = await els(p); await p.click('#pl2Ed [data-a="passer"]'); assert.strictEqual(await els(p), e0, 'passer a changé le plan'); assert(await pas(p) > k);
        k = await pas(p); await p.click('#pl2Ed [data-a="retour"]'); assert(await pas(p) < k); assert.strictEqual(await els(p), e0);
        const z = liste ? (type === 'cat' ? 'nac' : 'carre') : await p.evaluate(() => document.querySelector('#pl2Ed [data-zone]').dataset.zone);
        const autre = await p.evaluate(z => { const b = document.querySelector(`#pl2Ed [data-zone="${z}"] [data-v][aria-pressed="false"]`); return [b.closest('[data-q]').dataset.q, b.dataset.v] }, z);
        await p.click(`#pl2Ed [data-zone="${z}"] [data-q="${autre[0]}"] [data-v="${autre[1]}"]`); assert.notStrictEqual(await els(p), e0);
        await p.click('#pl2Ed [data-a="annuler"]'); assert.strictEqual(await els(p), e0, 'annuler ne revient pas'); assert(await lies(p));
        /* les réponses et le modèle survivent au rechargement */
        const lecture = async () => { while (await pas(p) > 0) await p.click('#pl2Ed [data-a="retour"]'); await principal(p); if (liste) return reponses(p); const o = []; for (let g = 0; g < 12 && !await fin(p); g++) { o.push(...await reponses(p)); await principal(p) } return o };
        const avant = await lecture(), plan = await els(p);
        await p.reload(); await p.waitForFunction(() => window.PLAN2 && U2.on && CLIMAT.sensors().length); await p.waitForTimeout(800); await ouvrir(p);
        assert.strictEqual(await els(p), plan, 'plan changé au rechargement'); assert.deepStrictEqual(await lecture(), avant); assert(avant.filter(a => a[2]).length >= 4); assert.strictEqual(await els(p), plan); assert(await lies(p));
        /* fin, mode avancé, fermeture */
        if (liste) await principal(p);
        await p.waitForSelector('#pl2Ed [data-a="fini"]'); await regles(p, f, type + ' fin'); await image(p, `${f}-${type}-fin`);
        assert(await p.$('#pl2Ed [data-a="avance"]'), 'mode avancé absent');   /* L18 fusionné. Jamais assert.strictEqual sur un élément de page : Node met des Go de mémoire à le décrire */
        await p.evaluate(() => { PLAN2.avance = e => { e.textContent = 'AVANCE' }; PLAN2.monter('simple') });
        assert.strictEqual(await p.$$eval('#pl2Ed .pl2-seg button', l => l.length), 2); await p.click('#pl2Ed [data-a="avance"]'); assert.strictEqual(await p.textContent('#pl2Ed .pl2-corps'), 'AVANCE');
        assert(!await p.isVisible('#pl2Ed .ps-haut'));
        await p.click('#pl2Ed .pl2-seg button:first-child'); await p.waitForSelector('#pl2Ed [data-a="fini"]'); await regles(p, f, type + ' fin avec onglets'); await image(p, `${f}-${type}-onglets`);
        await p.click('#pl2Ed [data-a="fini"]'); await p.waitForTimeout(400); assert.strictEqual(await p.evaluate(() => [U2.view, !!document.querySelector('#clPlan svg.pl2')].join()), 'climat,true');
        await ouvrir(p); assert.strictEqual(await pas(p), 0); await p.click('#pl2Ed [data-a="fermer"]'); assert(!await p.isVisible('#pl2Ed'));
        await ouvrir(p); await p.click('#pl2Ed [data-a="retour"]'); assert(!await p.isVisible('#pl2Ed'));
        ok(`${type} ${cab} cabines : ${vus.n} réponses touchées et relues, passer, revenir, annuler, rechargement, capteurs gardés`);
        await p.context().close();
      }
    }

    console.log('Plan existant et travail à la main');
    const TPL = [['puits', 'chain'], ['cab', 'cab'], ['sal', 'sal'], ['gal', 'gal'], ['nav', 'nav'], ['head', 'head']];
    const rooms = [{ t: 'cab', x: 41, y: 62, w: 88, h: 92 }, { t: 'sal', x: 29, y: 158, w: 112, h: 90 }, { t: 'gal', x: 21, y: 252, w: 52, h: 70 }, { t: 'nav', x: 103, y: 252, w: 46, h: 40 }, { t: 'head', x: 103, y: 296, w: 46, h: 40 }, { t: 'cab', x: 29, y: 340, w: 112, h: 88 }];
    {
      const p = await mk('tel', { layout: { v: 1, rooms } }), e0 = await els(p); await ouvrir(p);
      assert.strictEqual(await p.getAttribute('#pl2Ed [data-type="arr"]', 'aria-pressed'), 'true'); await principal(p);
      const vu = []; for (let g = 0; g < 12 && !await fin(p); g++) { vu.push(...await reponses(p)); await p.click('#pl2Ed [data-a="passer"]') }
      assert.strictEqual(await els(p), e0); assert.strictEqual(await p.evaluate(() => [cfg.plan2, JSON.stringify(cfg.layout.rooms)].join('|')), '|' + JSON.stringify(rooms));
      const de = q => (vu.find(a => a[1] === q) || [])[2]; assert.deepStrictEqual(['avant', 'banq', 'table', 'gal', 'nav', 'eau', 'soute'].map(de), ['pointe', 'U', 'c', 'ligne', 'avant', 'wcd', 'non']);
      ok('plan de l’ancienne interface : réponses cochées, parcouru sans rien écrire');
      /* retirer une pièce faite à la main : annoncé, gardable, remplaçable */
      while (await pas(p) > 3) await p.click('#pl2Ed [data-a="retour"]');
      await lier(p); const e1 = await els(p);
      await p.click('#pl2Ed [data-q="gal"] [data-v="U"]'); assert(!await p.$('#pl2Ed .ps-conf'), 'changer la forme garde la place : pas d’avertissement'); await principal(p);
      await p.click('#pl2Ed [data-q="nav"] [data-v="non"]'); await p.waitForSelector('#pl2Ed .ps-conf'); await regles(p, 'tel', 'avertissement'); await image(p, 'tel-avertissement');
      const e2 = await els(p); await p.click('#pl2Ed [data-a="garder"]'); assert.strictEqual(await els(p), e2); assert(!await p.$('#pl2Ed .ps-conf'));
      await p.click('#pl2Ed [data-q="nav"] [data-v="non"]'); await p.click('#pl2Ed [data-a="remplacer"]'); assert(!(await p.evaluate(() => PLAN2.lire().els.some(e => e.k === 'nav')))); assert(await lies(p));
      await p.click('#pl2Ed [data-q="nav"] [data-v="avant"]'); const nav = await p.evaluate(() => PLAN2.lire().els.find(e => e.k === 'nav')); assert.deepStrictEqual([nav.x, nav.y, nav.w, nav.h], JSON.parse(e1).filter(e => e.k === 'nav').map(e => [e.x, e.y, e.w, e.h])[0], 'la pièce ne reprend pas sa place');
      await p.click('#pl2Ed [data-q="nav"] [data-v="non"]'); await p.waitForSelector('#pl2Ed .ps-conf'); await p.click('#pl2Ed [data-a="garder"]');
      ok('pièce faite à la main : annoncé avant de la retirer, « Garder » ne change rien, remise à sa place ensuite, toujours protégée');
      while (await pas(p) > 0) await p.click('#pl2Ed [data-a="retour"]');
      const e3 = await els(p); await p.click('#pl2Ed [data-type="cat"]'); await p.waitForSelector('#pl2Ed .ps-conf'); assert.strictEqual(await els(p), e3);
      await p.click('#pl2Ed [data-a="remplacer"]'); assert.strictEqual(await p.evaluate(() => PLAN2.lire().type), 'cat'); assert(await lies(p)); await p.click('#pl2Ed [data-a="annuler"]'); assert.strictEqual(await els(p), e3);
      ok('changer de type sur un plan fait à la main : annoncé, capteurs gardés, annulable');
      await p.context().close();
    }

    console.log('Langues longues et thèmes');
    for (const [lang, theme] of [['de', 'red'], ['nl', 'night']]) for (const f of CHOIX) {
      const p = await mk(f, {}, theme, lang); await ouvrir(p);
      for (const t of ['cen', 'cat']) {
        while (await pas(p) > 0) await p.click('#pl2Ed [data-a="retour"]');
        await p.click(`#pl2Ed [data-type="${t}"]`); if (await p.$('#pl2Ed .ps-conf')) await p.click('#pl2Ed [data-a="remplacer"]'); await regles(p, f, lang + ' type'); await image(p, `${f}-${lang}-${t}-0`); await principal(p);
        for (let g = 0; g < 12 && !await fin(p); g++) { await regles(p, f, `${lang} ${t} ${g}`); await image(p, `${f}-${lang}-${t}-${g + 1}`); if (f === 'tab' || f === 'large') await principal(p); else await p.click('#pl2Ed [data-a="passer"]') }
        await regles(p, f, lang + ' fin'); await p.click('#pl2Ed [data-a="retour"]');
      }
      ok(`${lang} ${theme} ${f}`); await p.context().close();
    }
    assert.deepStrictEqual(errs, []); ok('aucune erreur JavaScript'); console.log(`\nTout passe (${n} contrôles)`);
  } catch (e) { console.log('  ✗ ECHEC ' + (e.stack || e)); console.log(errs); process.exitCode = 1 } finally { await b.close(); srv.close() }
})();
