'use strict';
/* Sans la nouvelle interface, rien ne change : DOM visible de chaque écran (place, taille, couleurs, police, texte)
   de www/index.html avec ?ui=1 comparé à celui de la référence git (origin/next).
   Usage : flock /tmp/testslot1 node test/ui2-inchange.js [--vues live,map] [--formats 0,3] [--theme day]
           [--ref origin/next] [--fichier autre-index.html] [--temoin (référence contre elle-même)] [--json fichier]
   Horloge et hasard figés ; les chiffres sont remplacés par « # » ; dessin des <svg> et <canvas> non comparé. */
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const U = require('./ui2.js');
const TOL = 2;

function releve() {
  const out = [], norm = t => t.replace(/\b(?:(?:ZÉRO|UN|UNITÉ|DEUX|TROIS|QUATRE|CINQ|SIX|SEPT|HUIT|NEUF|VIRGULE)(?![A-ZÉ])\s*)+/g, '# ').replace(/\d+([.,:’'′]\d+)*/g, '#').replace(/\s+/g, ' ').trim();
  const sig = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + [...e.classList].sort().map(c => '.' + c).join('');
  for (const e of [document.documentElement, ...document.querySelectorAll('body, body *')]) {
    if (e !== document.documentElement && (e.parentElement.closest('svg') || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) continue;
    const r = e.getBoundingClientRect(); if (r.width <= 1 || r.height <= 1) continue;
    const s = getComputedStyle(e);
    let t = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ');
    if (e.matches('input:not([type=file]),textarea')) t = e.type === 'checkbox' || e.type === 'radio' ? String(e.checked) : e.value;
    if (e.tagName === 'SELECT') t = (e.selectedOptions[0] || {}).text || '';
    if (e.tagName === 'OPTION') continue;
    out.push({ k: [sig(e), norm(t), s.color, s.backgroundColor, s.fontSize, s.fontWeight].join(' | '), r: [r.x, r.y, r.width, r.height].map(Math.round) });
  }
  return out;
}
/* Appariement : même signature, puis le rectangle le plus proche. */
function ecarts(a, b) {
  const m = new Map(); for (const x of b) (m.get(x.k) || m.set(x.k, []).get(x.k)).push(x);
  const seuls = [];
  for (const x of a) {
    const l = m.get(x.k) || []; let i = -1, best = Infinity;
    l.forEach((y, j) => { const e = Math.max(...x.r.map((v, n) => Math.abs(v - y.r[n]))); if (e < best) { best = e; i = j; } });
    if (best <= TOL) l.splice(i, 1); else seuls.push(x);
  }
  const restes = [...m.values()].flat(), dit = (p, x) => `${p} ${x.k.split(' | ').slice(0, 2).join(' « ')} » [${x.r}]`;
  return [...seuls.map(x => dit('ici', x)), ...restes.map(x => dit('réf', x))];
}

async function cote(b, url, f, vues, theme) {
  const ctx = await U.contexte(b, f, { theme });
  await ctx.addInitScript(() => { let s = 42; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; });
  const P = await ctx.newPage(), errs = [], res = {};
  P.on('pageerror', e => errs.push(e.message)); P.on('dialog', x => x.dismiss().catch(() => {}));
  const T = new Date('2026-06-15T10:00:00Z');
  await P.clock.install({ time: T }); await P.clock.pauseAt(new Date(+T + 1000));
  await P.goto(url, { timeout: 90000 }); await P.clock.runFor(4000);
  for (const v of vues) {
    await P.evaluate(v => go(v), v); await P.clock.runFor(1500);
    await new Promise(r => setTimeout(r, 250)); // polices, images et promesses réelles
    await P.clock.runFor(500);
    res[v] = { dom: await P.evaluate(releve), u2: await P.evaluate(() => document.documentElement.classList.contains('u2')) };
  }
  await ctx.close(); return { res, errs };
}

(async () => {
  const o = U.args(process.argv.slice(2)), { vues, formats } = U.choix(o), ref = o.ref || '2e498e68' /* essai 34, dernier essai compilé ; à avancer à chaque essai validé */, theme = o.theme || 'day';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ui2-ref-')), fref = path.join(tmp, 'index.html');
  fs.writeFileSync(fref, execFileSync('git', ['show', ref + ':www/index.html'], { cwd: path.join(__dirname, '..'), maxBuffer: 1 << 28 }));
  const A = await U.serveur(o.temoin ? fref : o.fichier && path.resolve(o.fichier)), B = await U.serveur(fref), b = await U.lancer();
  const d = {}; let ko = 0, n = 0; const t0 = Date.now();
  console.log(`référence ${ref}${o.temoin ? ' (témoin : référence contre elle-même)' : ''} ; thème ${theme} ; tolérance ${TOL} px`);
  try {
    for (const f of formats) {
      const a = await cote(b, A.url + '?ui=1', f, vues, theme), r = await cote(b, B.url + '?ui=1', f, vues, theme), nom = U.FORMATS[f].join('x');
      for (const e of a.errs.filter(e => !r.errs.includes(e))) { console.log(`✗ ${nom} erreur JavaScript nouvelle : ${e.slice(0, 160)}`); ko++; }
      for (const v of vues) {
        const l = ecarts(a.res[v].dom, r.res[v].dom); if (a.res[v].u2) l.unshift('la classe u2 est posée malgré ?ui=1');
        n++; if (l.length) { ko++; d[U.VUES.indexOf(v) + '-' + f] = l.slice(0, 40); }
        console.log(`${l.length ? '✗' : '✓'} ${v.padEnd(7)} ${nom.padEnd(8)} ${a.res[v].dom.length} éléments${l.length ? `, ${l.length} écarts : ${l.slice(0, 3).join(' | ').slice(0, 400)}` : ''}`);
      }
    }
  } finally { await b.close(); A.close(); B.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  if (o.json) fs.writeFileSync(o.json, JSON.stringify(d, null, 1));
  console.log(`${n} comparaisons, ${ko} ✗, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (ko) process.exitCode = 1;
})().catch(e => { console.error('ECHEC', e); process.exit(1); });
