'use strict';
/* Contrôle des cartes téléchargées : bonne carte, carte modifiée, taille fausse, liste absente, reprise, changement de version pendant une reprise.
   Appli de bureau (mac/mbtiles.js) avec un faux réseau ; Android : la classe CartesEmpreintes.java est compilée et essayée si javac est présent. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { spawnSync } = require('child_process');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ✓ ' + m); };
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'emp-')), NOM = '1-bretagne_standard.norohe.mbtiles', sha = b => crypto.createHash('sha256').update(b).digest('hex');
const V1 = crypto.randomBytes(700000), V2 = crypto.randomBytes(650000), CARTES = path.join(DIR, 'cartes'), FIN = path.join(CARTES, NOM);
let liste, servi, coupe = 0, demandes = [];
global.fetch = async (u, o = {}) => {
  if (/norohe\.com\/cartes-empreintes\.json$/.test(u)) { if (liste === 'panne') throw new Error('réseau'); return liste ? new Response(JSON.stringify(liste)) : new Response('', { status: 404 }); }
  const d = +(/bytes=(\d+)-/.exec((o.headers || {}).Range || '') || [])[1] || 0; demandes.push(d);
  if (d >= servi.length) return new Response('', { status: 416 });
  const b = servi.subarray(d), h = { 'content-length': String(b.length) };
  if (coupe) { const c = coupe; coupe = 0; let i = 0; return new Response(new ReadableStream({ pull(k) { if (i++) k.error(new Error('coupure')); else k.enqueue(b.subarray(0, c)); } }), { status: d ? 206 : 200, headers: h }); }
  return new Response(b, { status: d ? 206 : 200, headers: h });
};
const L = b => ({ maj: 'x', cartes: { [NOM]: [b.length, sha(b)] } }), M = require('../mac/mbtiles')(DIR, async () => ({ canceled: true })), tel = () => M.download(NOM, () => { });
const refus = async (re, m) => { let e; try { await tel(); } catch (x) { e = x; } ok(e && re.test(e.message), m + ' : « ' + (e && e.message) + ' »'); };
(async () => {
  liste = L(V1); servi = V1; await tel(); ok(fs.readFileSync(FIN).equals(V1), 'bonne carte installée');
  const faux = Buffer.from(V1); faux[300000] ^= 1; servi = faux; await refus(/ne correspond pas/, 'un seul bit changé'); ok(fs.readFileSync(FIN).equals(V1), 'la bonne carte déjà installée reste en place'); ok(fs.readdirSync(CARTES).length === 1, 'le fichier refusé est effacé');
  servi = Buffer.concat([V1, Buffer.from('x')]); await refus(/ne correspond pas/, 'taille différente');
  demandes = []; for (const [l, m] of [[null, 'liste absente'], ['panne', 'norohe.com ne répond pas'], [{ cartes: {} }, 'carte inconnue de la liste'], [{ cartes: { [NOM]: [5, 'abc'] } }, 'liste mal formée']]) { liste = l; await refus(/indisponible/, m); } ok(!demandes.length, 'rien n’est téléchargé sans contrôle possible');
  liste = L(V1); servi = V1; coupe = 200000; await refus(/coupure|interrompu/, 'réseau coupé'); demandes = []; await tel(); ok(demandes[0] > 0 && fs.readFileSync(FIN).equals(V1), 'reprise au même endroit, puis carte contrôlée');
  coupe = 200000; await refus(/coupure|interrompu/, 'réseau coupé de nouveau'); liste = L(V2); servi = V2; demandes = []; await tel(); ok(demandes[0] === 0 && fs.readFileSync(FIN).equals(V2), 'nouvelle version publiée entre-temps : on repart de zéro, sans mélange');
  if (spawnSync('javac', ['-version']).status === 0) {
    const j = path.join(DIR, 'j'), src = path.join(__dirname, '..', 'native', 'java', 'CartesEmpreintes.java'); fs.mkdirSync(j); fs.writeFileSync(path.join(j, 'E.java'), `package com.carnetdebord.app; import java.io.*; import java.nio.file.*; public class E { public static void main(String[] a) throws Exception { CartesEmpreintes e = CartesEmpreintes.lire(new String(Files.readAllBytes(Paths.get(a[0]))), a[1]); System.out.println(e == null ? "null" : "" + e.conforme(new File(a[2]))); } }`);
    const c = spawnSync('javac', ['-d', j, src, path.join(j, 'E.java')]); ok(c.status === 0, 'classe Android compilée');
    const w = (f, d) => { const p = path.join(DIR, f); fs.writeFileSync(p, d); return p; }, J = (l, nom, f) => spawnSync('java', ['-cp', j, 'com.carnetdebord.app.E', l, nom, f]).stdout.toString().trim();
    const l = w('l.json', JSON.stringify(L(V1))), a = w('a', V1), b = w('b', faux); ok(J(l, NOM, a) === 'true', 'Android : bonne carte'); ok(J(l, NOM, b) === 'false', 'Android : carte modifiée'); ok(J(l, 'autre_standard.norohe.mbtiles', a) === 'null', 'Android : carte inconnue');
    ok(J(w('m.json', JSON.stringify(L(V1), null, 1)), NOM, a) === 'true', 'Android : liste mise en page autrement');
  }
  const P = fs.readFileSync(path.join(__dirname, '..', 'www', 'index.html'), 'utf8'), K = fs.readFileSync(path.join(__dirname, '..', 'native', 'java', 'CartesEmpreintes.java'), 'utf8'), D = fs.readFileSync(path.join(__dirname, '..', 'mac', 'mbtiles.js'), 'utf8');
  for (const m of ['contrôle de la carte indisponible, réessaie plus tard', "carte refusée : elle ne correspond pas à l'original, réessaie plus tard"]) ok(P.includes('\n' + m + '|') && K.includes(m) && D.includes(m), 'message traduit et identique partout : ' + m.slice(0, 28));
  fs.rmSync(DIR, { recursive: true, force: true }); console.log(n + ' vérifications réussies');
})().catch(e => { console.error('ECHEC', e); process.exit(1); });
