'use strict';
/* Carte « sens de la marche » avec une carte NOROHE : sondes, chiffres des courbes et noms restent droits (ils ne sont plus peints dans les tuiles).
   La carte d'essai est fabriquée ici (Node 22 : node:sqlite), rien n'est téléchargé. */
const { chromium } = require('playwright'), { DatabaseSync } = require('node:sqlite'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, ko = 0; const T = (n, c, d) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
function carte(f, lat, lon, balises) {   // balises : second fichier, objets seuls (comme les parties « Balises » des cartes NOROHE)
  const G = { o: lon - .16, n: lat + .112, px: .001, py: .0007, w: 320, h: 320, bloc: 64 }, db = new DatabaseSync(f);
  db.exec('CREATE TABLE metadata (name text, value text); CREATE TABLE tiles (zoom_level integer, tile_column integer, tile_row integer, tile_data blob); CREATE TABLE grille (col integer, lig integer, data blob); CREATE UNIQUE INDEX gi ON grille (col, lig); CREATE TABLE cote (col integer, lig integer, data blob); CREATE UNIQUE INDEX ci ON cote (col, lig); CREATE TABLE fond2 (niv integer, col integer, lig integer, data blob); CREATE UNIQUE INDEX fi ON fond2 (niv, col, lig); CREATE TABLE objets (id text, lat real, lon real, type text, nom text, tags text, geometrie text)');
  const m = db.prepare('INSERT INTO metadata VALUES (?,?)');
  for (const [k, v] of Object.entries({ name: balises ? 'Balises essai NOROHE' : 'Essai NOROHE', format: 'png', bounds: [G.o, G.n - G.h * G.py, G.o + G.w * G.px, G.n].join(','), minzoom: '9', maxzoom: '12', norohe_vecteur: '1', ...(balises ? { type: 'overlay' } : { grille: JSON.stringify(G), fond2: '1' }) })) m.run(k, v);
  db.exec('BEGIN');
  /* une tuile large au zoom 9, unie : le lecteur refuse un fichier sans image */
  const crc = d => { let c = ~0; for (const x of d) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (0xEDB88320 & -(c & 1)); } return (~c) >>> 0; }, bloc = (t, d) => { const l = Buffer.alloc(4), c = Buffer.alloc(4), x = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(x)); return Buffer.concat([l, x, c]); };
  const h = Buffer.alloc(13); h.writeUInt32BE(256, 0); h.writeUInt32BE(256, 4); h[8] = 8; h[9] = 2;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc('IHDR', h), bloc('IDAT', zlib.deflateSync(Buffer.concat(Array(256).fill(Buffer.concat([Buffer.from([0]), Buffer.from(Array(256).fill([178, 217, 238]).flat())]))))), bloc('IEND', Buffer.alloc(0))]);
  const x9 = Math.floor((lon + 180) / 360 * 512), rl = lat * Math.PI / 180, y9 = Math.floor((1 - Math.log(Math.tan(rl) + 1 / Math.cos(rl)) / Math.PI) / 2 * 512);
  db.prepare('INSERT INTO tiles VALUES (?,?,?,?)').run(9, x9, 511 - y9, png);
  const g = db.prepare('INSERT INTO grille VALUES (?,?,?)');
  for (let c = 0; c < 5; c++) for (let l = 0; l < 5; l++) { const a = new Int32Array(64 * 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) a[y * 64 + x] = Math.round(70 + 90 * Math.sin((c * 64 + x) / 17) * Math.cos((l * 64 + y) / 23)); g.run(c, l, zlib.deflateSync(Buffer.from(a.buffer))); }
  const noms = db.prepare('INSERT INTO fond2 VALUES (?,?,?,?)');
  for (const n of [11, 13]) { const k = 2 ** n, tx = Math.floor((lon + 180) / 360 * k), r = lat * Math.PI / 180, ty = Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * k), d = n === 11 ? 1 : 3;
    for (let c = tx - d; c <= tx + d; c++) for (let l = ty - d; l <= ty + d; l++) { const lo = (c + .5) / k * 360 - 180, la = Math.atan(Math.sinh(Math.PI * (1 - 2 * (l + .5) / k))) * 180 / Math.PI;
      noms.run(n, c, l, zlib.deflateSync(JSON.stringify({ n: [[Math.round(lo * 1e5), Math.round(la * 1e5), 'Banc ' + (c % 90) + '-' + (l % 90), 3]] }))); } }
  if (balises) db.prepare('INSERT INTO objets VALUES (?,?,?,?,?,?,?)').run('node/1', lat + .002, lon + .002, 'buoy_lateral', 'E1', JSON.stringify({ 'seamark:type': 'buoy_lateral', 'seamark:name': 'E1', 'seamark:buoy_lateral:category': 'port', 'seamark:buoy_lateral:colour': 'red' }), null);
  db.exec('COMMIT'); db.close();
}
(async () => {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(WWW, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'textes-')), b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [f, w, h] of [['tel', 390, 844], ['large', 1440, 900]]) {
    console.log(f + ' ' + w + '×' + h);
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: w < 1000 }), errs = [];
    await c.route(u => !/^127\./.test(u.hostname), r => r.abort());
    await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr', look: 'relief' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1');
      /* textes écrits sur la carte visible : contenu, police et angle du repère */
      const F = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (t, x, y, m) { if (window.__T && this.canvas.id === 'map') { const M = this.getTransform(); window.__T.push([String(t), this.font, Math.atan2(M.b, M.a)]); } return F.apply(this, arguments); }; });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://127.0.0.1:' + srv.address().port + '/?ui=2', { waitUntil: 'domcontentloaded', timeout: 120000 }); await pause(3500);
    const [lat, lon] = await p.evaluate(() => [D.lat, D.lon]), nf = path.join(dir, f + '.norohe.mbtiles'), nb = path.join(dir, f + '-balises.norohe.mbtiles'); carte(nf, lat, lon); carte(nb, lat, lon, true);
    await p.evaluate(() => { document.getElementById('mbtMsg').textContent = ''; }); await p.setInputFiles('#mbtFile', [nf, nb]); await pause(2500);
    await p.evaluate(() => go('map')); await pause(2000);
    await p.click('#u2cmd [data-c=centrer]'); await p.evaluate(() => { MV.z = 14; scheduleDraw(); }); await pause(4000);
    const releve = async () => { await p.evaluate(() => { window.__T = []; scheduleDraw(); }); await pause(700); return p.evaluate(() => { const t = window.__T; window.__T = null;
      const s = t.filter(q => /italic/.test(q[1]) && /^\d+$/.test(q[0])), n = t.filter(q => /^Banc /.test(q[0]));
      return { sondes: s.length, noms: n.length, bouee: t.some(q => q[0] === 'E1'), penche: Math.max(0, ...s.concat(n, t.filter(q => q[0] === 'E1')).map(q => Math.abs(q[2]))), rot: VT.rot }; }); };
    let e = await releve(); T('nord en haut : sondes et noms peints dans les tuiles, comme avant', e.sondes === 0 && e.noms === 0 && e.bouee && e.rot === 0, e);
    await p.screenshot({ path: '/tmp/textes-' + f + '-nord.png' });
    await p.click('#u2cmd [data-c=orient]'); await pause(5000);
    e = await releve(); T('sens de la marche : sondes et noms écrits par l’appli, tous droits', Math.abs(e.rot) > .1 && e.sondes > 20 && e.noms >= 1 && e.bouee && e.penche < .01, e);
    await p.screenshot({ path: '/tmp/textes-' + f + '-route.png' });
    await p.evaluate(() => { MV.z = 12; scheduleDraw(); }); await pause(4000);
    e = await releve(); T('vue plus large : chiffres des courbes et noms droits', e.noms >= 1 && e.penche < .01, e);
    await p.evaluate(() => { MV.z = 14; scheduleDraw(); }); await pause(2000);
    await p.click('#u2cmd [data-c=orient]'); await pause(5000);
    e = await releve(); T('retour au nord : de nouveau dans les tuiles, aucun doublon', e.sondes === 0 && e.noms === 0 && e.rot === 0, e);
    T('aucune erreur dans la page', !errs.length, errs); await c.close();
  }
  await b.close(); srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(ok + ' réussis, ' + ko + ' ratés'); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
