'use strict';
/* Cartes MBTiles de l'utilisateur (Mac et Windows) : lecture par morceaux, seulement pour les fichiers qu'il a choisis. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
module.exports = function (userData, showOpenDialog) {
  const listFile = path.join(userData, 'mbtiles-fichiers.json'), open = new Map();
  let files = {};
  try { files = JSON.parse(fs.readFileSync(listFile, 'utf8')) || {}; } catch (e) {}
  const save = () => fs.writeFileSync(listFile, JSON.stringify(files));
  const handle = async id => {
    if (!Object.prototype.hasOwnProperty.call(files, id)) throw new Error('fichier inconnu');
    if (!open.has(id)) open.set(id, fs.promises.open(files[id], 'r').catch(e => { open.delete(id); throw e; }));
    return open.get(id);
  };
  const SRC = 'https://github.com/rochlaurentprive-bit/Sailing-Live-Logbook/releases/download/cartes-monde/', stops = new Map();
  /* contrôle : taille et empreinte SHA-256 attendues, lues sur norohe.com (un autre serveur que celui des cartes) */
  const LISTE = 'https://norohe.com/cartes-empreintes.json', INDISPONIBLE = 'contrôle de la carte indisponible, réessaie plus tard', REFUSEE = "carte refusée : elle ne correspond pas à l'original, réessaie plus tard";
  const attendue = async (name, signal) => {
    try {
      const r = await fetch(LISTE, { signal, cache: 'no-store' }); if (!r.ok) return null; const e = (await r.json()).cartes[name];
      return Array.isArray(e) && Number.isSafeInteger(e[0]) && e[0] > 0 && /^[0-9a-f]{64}$/.test(e[1]) ? { taille: e[0], sha256: e[1] } : null;
    } catch (e) { if (e.name === 'AbortError') throw e; return null; }
  };
  const conforme = async (f, a) => { if (fs.statSync(f).size !== a.taille) return false; const h = crypto.createHash('sha256'); for await (const b of fs.createReadStream(f)) h.update(b); return h.digest('hex') === a.sha256; };
  const inscrire = f => { const id = crypto.createHash('sha256').update(f).digest('hex').slice(0, 16); files[id] = f; save(); return { id, name: path.basename(f) }; };
  return {
    async pick() {
      const r = await showOpenDialog({ properties: ['openFile', 'multiSelections'], filters: [{ name: 'MBTiles', extensions: ['mbtiles'] }] });
      if (r.canceled || !r.filePaths[0]) return null;
      return { files: r.filePaths.map(inscrire) };
    },
    /* cartes NOROHE : téléchargées dans le dossier de l'appli, reprises là où elles s'étaient arrêtées */
    async download(name, progress) {
      name = String(name); if (!/^[a-z0-9_-]+\.norohe\.mbtiles$/.test(name)) throw new Error('nom refusé');
      const dir = path.join(userData, 'cartes'), fin = path.join(dir, name); fs.mkdirSync(dir, { recursive: true });
      const ac = new AbortController(); stops.set(name, ac);
      try {
        const a = await attendue(name, ac.signal); if (!a) throw new Error(INDISPONIBLE);
        /* le début déjà reçu porte l'empreinte dans son nom : on ne recolle jamais deux versions d'une carte */
        const part = fin + '.' + a.sha256.slice(0, 12) + '.part'; for (const f of fs.readdirSync(dir)) if (f.startsWith(name + '.') && f.endsWith('.part') && f !== path.basename(part)) fs.rmSync(path.join(dir, f), { force: true });
        if (fs.existsSync(part) && fs.statSync(part).size >= a.taille && !await conforme(part, a)) fs.unlinkSync(part);
        const deja = fs.existsSync(part) ? fs.statSync(part).size : 0;
        if (deja < a.taille) {
          const r = await fetch(SRC + name, { signal: ac.signal, headers: deja ? { Range: 'bytes=' + deja + '-' } : {} });
          if (r.status === 416) { fs.unlinkSync(part); throw new Error('reprise impossible, relance le téléchargement'); }
          if (r.status !== 200 && r.status !== 206) throw new Error('HTTP ' + r.status);
          let fait = r.status === 206 ? deja : 0, vu = 0; const total = fait + (+r.headers.get('content-length') || 0), out = await fs.promises.open(part, fait ? 'a' : 'w');
          try { for await (const b of r.body) { await out.write(b); fait += b.length; if (Date.now() - vu > 400) { vu = Date.now(); progress({ name, done: fait, total }); } } } finally { await out.close(); }
          if (total && fait !== total) throw new Error('téléchargement interrompu');
        }
        if (!await conforme(part, a)) { fs.unlinkSync(part); throw new Error(REFUSEE); }
        const vieux = Object.keys(files).filter(k => files[k] === fin); for (const k of vieux) { const p = open.get(k); open.delete(k); if (p) try { await (await p).close(); } catch (e) {} }
        fs.rmSync(fin, { force: true }); fs.renameSync(part, fin); return inscrire(fin);
      } catch (e) { throw new Error(e.name === 'AbortError' ? 'annulé' : e.message); } finally { stops.delete(name); }
    },
    stop(name) { const a = stops.get(String(name)); if (a) a.abort(); },
    async stat(id) { const h = await handle(String(id)); return { size: (await h.stat()).size }; },
    async read(id, offset, length) {
      if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isInteger(length) || length < 0 || length > 1048576) throw new Error('lecture refusée');
      const h = await handle(String(id)), b = Buffer.alloc(length);
      let n = 0;
      while (n < length) { const { bytesRead } = await h.read(b, n, length - n, offset + n); if (!bytesRead) break; n += bytesRead; }
      return b.subarray(0, n);
    },
    async release(id) {
      const p = open.get(String(id)); open.delete(String(id));
      if (p) try { await (await p).close(); } catch (e) {}
      const f = files[String(id)]; if (f && path.dirname(f) === path.join(userData, 'cartes')) fs.rmSync(f, { force: true });   // carte téléchargée par l'appli
      delete files[String(id)]; save();
    }
  };
};
