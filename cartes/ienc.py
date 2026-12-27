"""Remplace les fonds néerlandais par ceux des cartes intérieures « met diepte » de Rijkswaterstaat (Zélande, Waddenzee).
Usage : python3 ienc.py <profondeurs.mbtiles>. Données : cartes/ienc/*.npz (voir ienc_prepare.py).
cartes/ienc/vides/*.npz (rws1m_prepare.py) ne sert qu'aux eaux encore sans aucun fond."""
import glob, json, os, sqlite3, sys, zlib
import numpy as np
from fins_mer import terre, VIDE

ICI = os.path.dirname(os.path.abspath(__file__)); N = 3840
CREDIT = "Rijkswaterstaat Inland ENC (CC0)"; CREDIT1 = "Rijkswaterstaat 1 m (CC0)"

def concerne(bbox):
    o, s, e, n = bbox
    for f in glob.glob(os.path.join(ICI, "ienc", "**", "*.npz"), recursive=True):
        d = np.load(f); h, w = d["q"].shape; i, j = int(d["i"]), int(d["j"])
        if o < (j + w) / N and e > j / N and s < 90 - i / N and n > 90 - (i + h) / N: return True
    return False

def main(carte):
    db = sqlite3.connect(carte); M = dict(db.execute("SELECT name, value FROM metadata"))
    G = json.loads(M["grille"]); B = G["bloc"]
    lots = [np.load(f) for f in sorted(glob.glob(os.path.join(ICI, "ienc", "*.npz")))]
    nb = len(lots); lots += [np.load(f) for f in sorted(glob.glob(os.path.join(ICI, "ienc", "vides", "*.npz")))]
    marque = ",".join(sorted({str(d["date"]) for d in lots}))
    if M.get("ienc") == marque: print("fonds Inland ENC déjà présents"); return 0
    if abs(G["px"] * N - 1) > 1e-6: print("maille trop large pour les fonds Inland ENC"); return 0      # cartes de traversée
    J, I = round(G["o"] * N), round((90 - G["n"]) * N); assert abs(G["o"] * N - J) < 1e-3 and abs((90 - G["n"]) * N - I) < 1e-3
    ecarts, plus, pris, perdu, vides = [], 0, 0, 0, 0
    for l in range(-(-G["h"] // B)):
        for c in range(-(-G["w"] // B)):
            neuf = np.full((B, B), np.nan, "f4"); bouche = np.zeros((B, B), bool); gi, gj = I + l * B, J + c * B
            for n_, d in enumerate(lots):
                h, w = cache(d).shape
                a, b = gi - int(d["i"]), gj - int(d["j"])
                i0, i1, j0, j1 = max(0, a), min(h, a + B), max(0, b), min(w, b + B)
                if i0 >= i1 or j0 >= j1: continue
                q = cache(d)[i0:i1, j0:j1]; v = neuf[i0 - a:i1 - a, j0 - b:j1 - b]; k = q > -32768
                if n_ >= nb: k &= ~np.isfinite(v); bouche[i0 - a:i1 - a, j0 - b:j1 - b] |= k
                v[k] = q[k] / 10
            k = np.isfinite(neuf)
            if not k.any(): continue
            r = db.execute("SELECT data FROM grille WHERE col=? AND lig=?", (c, l)).fetchone()
            anc = np.frombuffer(zlib.decompress(r[0]), "<i4").reshape(B, B).copy() if r else np.full((B, B), VIDE, "<i4")
            sol = terre(db, c, l, B, G); vide = anc == VIDE; k &= ~(bouche & ~vide); vides += (k & bouche & vide & ~sol).sum()
            perdu += (k & sol & vide & (neuf > 0)).sum(); k &= ~(sol & vide)
            t = k & ~vide & ~bouche & (neuf > 2); ecarts.append((anc[t] / 10 - neuf[t])[::7])
            plus += (k & vide & (neuf >= 0)).sum(); pris += k.sum(); anc[k] = np.floor(neuf[k] * 10 + 1e-3).astype("<i4")
            db.execute("DELETE FROM grille WHERE col=? AND lig=?", (c, l)); db.execute("INSERT INTO grille VALUES(?,?,?)", (c, l, zlib.compress(anc.tobytes(), 9)))
    if not pris: print("hors de la zone des cartes Inland ENC"); return 0
    e = np.concatenate(ecarts); q = np.percentile(e, [5, 25, 50, 75, 95]); km = G["px"] * 111.32 * G["py"] * 111.32 * np.cos(np.radians(G["n"] - G["h"] * G["py"] / 2))
    print("Inland ENC : %d mailles, dont %.1f km² d'eau jusque-là sans fond ; %.1f km² restent sous le trait de côte ; ancien - nouveau 5/25/50/75/95 %% : %s" % (pris, plus * km, perdu * km, np.round(q, 2)), flush=True)
    assert abs(q[2]) < .6, "référence douteuse, rien n'est publié"
    print("dont relevé 1 m dans des eaux sans fond : %.1f km²" % (vides * km)); a = M["attribution"]
    for x in [CREDIT] + ([CREDIT1] if vides else []):
        if x not in a: a += " · " + x
    db.execute("UPDATE metadata SET value=? WHERE name='attribution'", (a,))
    db.execute("DELETE FROM metadata WHERE name='ienc'"); db.execute("INSERT INTO metadata(name, value) VALUES('ienc', ?)", (marque,))
    db.commit(); db.execute("VACUUM"); db.close(); return int(pris)

_C = {}
def cache(d):
    k = id(d)
    if k not in _C: _C[k] = d["q"]
    return _C[k]

if __name__ == "__main__":
    main(sys.argv[1])
