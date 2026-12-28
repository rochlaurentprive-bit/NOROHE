"""Remplace les fonds néerlandais par ceux des cartes intérieures « met diepte » de Rijkswaterstaat (Zélande, Waddenzee).
Usage : python3 ienc.py <profondeurs.mbtiles>. Données : cartes/ienc/*.npz (voir ienc_prepare.py).
cartes/ienc/vides/*.npz (rws1m_prepare.py) ne sert qu'aux eaux encore sans aucun fond.
Un relevé préparé à maille plus fine que la carte (champ n) et centré dedans fait affiner toute la carte d'autant :
dans un chenal de 40 m, la valeur la moins profonde d'une maille de 18 × 29 m rabote sinon jusqu'à 1 ou 2 m de fond."""
import glob, json, os, sqlite3, sys, zlib
import numpy as np
from PIL import Image, ImageDraw
from fins_mer import terre, VIDE
from lacs import double

ICI = os.path.dirname(os.path.abspath(__file__))
CREDIT = "Rijkswaterstaat Inland ENC (CC0)"; CREDIT1 = "Rijkswaterstaat 1 m (CC0)"

def pas(d):
    return int(d["n"]) if "n" in d else 3840

def amene(d, n):
    """Relevé d ramené à n mailles par degré : (valeurs, ligne, colonne)."""
    q, i, j, m = d["q"], int(d["i"]), int(d["j"]), pas(d)
    if m < n:
        k = n // m; return np.repeat(np.repeat(q, k, 0), k, 1), i * k, j * k
    if m > n:                                                                  # la moins profonde des mailles réunies
        k = m // n; assert i % k == j % k == 0 and q.shape[0] % k == q.shape[1] % k == 0
        q = np.where(q == -32768, 32767, q).reshape(q.shape[0] // k, k, q.shape[1] // k, k).min((1, 3)); return np.where(q == 32767, -32768, q).astype("<i2"), i // k, j // k
    return q, i, j

def affine(db, G, k):
    """Maille divisée par k (puissance de 2), à blocs géographiques inchangés."""
    B = G["bloc"]; L = {}
    lit = lambda c, l: L.get((c, l)) if (c, l) in L else L.setdefault((c, l), (lambda r: None if not r else np.where((a := np.frombuffer(zlib.decompress(r[0]), "<i4").reshape(B, B)) == VIDE, np.nan, a).astype("f4"))(db.execute("SELECT data FROM grille WHERE col=? AND lig=?", (c, l)).fetchone()))
    db.execute("CREATE TEMP TABLE neuve(col, lig, data)")
    for c, l in db.execute("SELECT col, lig FROM grille ORDER BY lig, col").fetchall():
        for x in [x for x in L if x[1] < l]: del L[x]
        p = np.full((B + 1, B + 1), np.nan, "f4")
        for u, v, a, b in ((0, 0, slice(0, B), slice(0, B)), (1, 0, slice(0, B), slice(B, B + 1)), (0, 1, slice(B, B + 1), slice(0, B)), (1, 1, slice(B, B + 1), slice(B, B + 1))):
            t = lit(c + u, l + v)
            if t is not None: p[a, b] = t[:a.stop - a.start, :b.stop - b.start]
        m = k
        while m > 1: p = double(p); m //= 2
        p = p[:B * k, :B * k]; db.execute("INSERT INTO neuve VALUES(?,?,?)", (c, l, zlib.compress(np.where(np.isfinite(p), np.floor(np.nan_to_num(p) + 1e-3), VIDE).astype("<i4").tobytes(), 9)))
    db.execute("DELETE FROM grille"); db.execute("INSERT INTO grille(col, lig, data) SELECT col, lig, data FROM neuve"); db.execute("DROP TABLE neuve")
    G = dict(G, px=G["px"] / k, py=G["py"] / k, w=G["w"] * k, h=G["h"] * k, bloc=B * k)
    db.execute("UPDATE metadata SET value=? WHERE name='grille'", (json.dumps(G),)); return G

def sansfond(G, c, l, R):
    """Mailles du bloc où la carte officielle n'indique aucun fond."""
    B = G["bloc"]; x0, y0 = G["o"] + c * B * G["px"], G["n"] - l * B * G["py"]; x1, y1 = x0 + B * G["px"], y0 - B * G["py"]; im = None
    for (a, b, e, d), g in R:
        if a > x1 or e < x0 or b > y0 or d < y1: continue
        if im is None: im = np.zeros((B, B), bool)
        t = Image.new("1", (B, B)); w = ImageDraw.Draw(t)
        for k, q in enumerate(g): w.polygon([((x - x0) / G["px"] - .5, (y0 - y) / G["py"] - .5) for x, y in q], fill=int(k == 0))
        im |= np.array(t)
    return im

def concerne(bbox):
    o, s, e, n = bbox
    for f in glob.glob(os.path.join(ICI, "ienc", "*.npz")) + glob.glob(os.path.join(ICI, "ienc", "prime", "*.npz")) + glob.glob(os.path.join(ICI, "ienc", "vides", "*.npz")):
        d = np.load(f); h, w = d["q"].shape; i, j, N = int(d["i"]), int(d["j"]), pas(d)
        if o < (j + w) / N and e > j / N and s < 90 - i / N and n > 90 - (i + h) / N: return True
    return False

def main(carte):
    db = sqlite3.connect(carte); M = dict(db.execute("SELECT name, value FROM metadata"))
    G = json.loads(M["grille"]); B = G["bloc"]
    lots = [np.load(f) for f in sorted(glob.glob(os.path.join(ICI, "ienc", "*.npz")))]
    np_ = len(lots); lots += [np.load(f) for f in sorted(glob.glob(os.path.join(ICI, "ienc", "prime", "*.npz")))]      # relevé 1 m : après l'ENC, avant l'ancien fond
    trous = [((min(x for x, _ in g[0]), min(y for _, y in g[0]), max(x for x, _ in g[0]), max(y for _, y in g[0])), g) for g in json.load(open(os.path.join(ICI, "ienc", "sansfond.json")))]
    nb = len(lots); lots += [np.load(f) for f in sorted(glob.glob(os.path.join(ICI, "ienc", "vides", "*.npz")))]
    marque = ",".join(sorted({str(d["date"]) + ("/%d" % pas(d) if "n" in d else "") for d in lots})) + "/m3"      # m3 : anneaux dans le bon ordre, profondeur au centre des mailles, bassins sans fond officiel vidés
    if M.get("ienc") == marque: print("fonds Inland ENC déjà présents"); return 0
    N = round(1 / G["px"])
    if N < 3840 or abs(G["px"] * N - 1) > 1e-6: print("maille trop large pour les fonds Inland ENC"); return 0      # cartes de traversée
    for d in lots[:np_]:
        x, y = (int(d["j"]) + d["q"].shape[1] / 2) / pas(d), 90 - (int(d["i"]) + d["q"].shape[0] / 2) / pas(d)
        if pas(d) > N and G["o"] < x < G["o"] + G["w"] * G["px"] and G["n"] - G["h"] * G["py"] < y < G["n"]:
            G = affine(db, G, pas(d) // N); B = G["bloc"]; N = pas(d); print("carte affinée : 1/%d°" % N, flush=True)
    lots = [amene(d, N) for d in lots]
    purge = "quais" not in M      # une première version à grosse maille avait débordé des quais sur les bassins non relevés
    J, I = round(G["o"] * N), round((90 - G["n"]) * N); assert abs(G["o"] * N - J) < 1e-3 and abs((90 - G["n"]) * N - I) < 1e-3
    ecarts, plus, pris, perdu, vides, efface = [], 0, 0, 0, 0, 0
    for l in range(-(-G["h"] // B)):
        for c in range(-(-G["w"] // B)):
            neuf = np.full((B, B), np.nan, "f4"); bouche = np.zeros((B, B), bool); quai = bouche.copy(); gi, gj = I + l * B, J + c * B
            for n_, (Q, i, j) in enumerate(lots):
                h, w = Q.shape
                a, b = gi - i, gj - j
                i0, i1, j0, j1 = max(0, a), min(h, a + B), max(0, b), min(w, b + B)
                if i0 >= i1 or j0 >= j1: continue
                if purge and n_ < np_ and N > 3840:
                    P = Q[(i0 // 2) * 2:-(-i1 // 2) * 2, (j0 // 2) * 2:-(-j1 // 2) * 2] > -32768
                    v2 = P.reshape(P.shape[0] // 2, 2, P.shape[1] // 2, 2).any((1, 3)).repeat(2, 0).repeat(2, 1)[i0 % 2:, j0 % 2:][:i1 - i0, :j1 - j0]
                    quai[i0 - a:i1 - a, j0 - b:j1 - b] |= v2 & (Q[i0:i1, j0:j1] == -32768)
                q = Q[i0:i1, j0:j1]; v = neuf[i0 - a:i1 - a, j0 - b:j1 - b]; k = q > -32768
                if n_ >= np_: k &= ~np.isfinite(v)
                if n_ >= nb: bouche[i0 - a:i1 - a, j0 - b:j1 - b] |= k
                v[k] = q[k] / 10
            k = np.isfinite(neuf)
            trou = sansfond(G, c, l, trous)
            if not k.any() and trou is None: continue
            r = db.execute("SELECT data FROM grille WHERE col=? AND lig=?", (c, l)).fetchone()
            anc = np.frombuffer(zlib.decompress(r[0]), "<i4").reshape(B, B).copy() if r else np.full((B, B), VIDE, "<i4")
            anc[quai & ~k] = VIDE
            if trou is not None: efface += (trou & ~k & (anc != VIDE)).sum(); anc[trou & ~k] = VIDE
            sol = terre(db, c, l, B, G); vide = anc == VIDE; k &= ~(bouche & ~vide); vides += (k & bouche & vide & ~sol).sum()
            perdu += (k & sol & vide & (neuf > 0)).sum(); k &= ~(sol & vide)
            t = k & ~vide & ~bouche & (neuf > 2); ecarts.append((anc[t] / 10 - neuf[t])[::7])
            plus += (k & vide & (neuf >= 0)).sum(); pris += k.sum(); anc[k] = np.floor(neuf[k] * 10 + 1e-3).astype("<i4")
            db.execute("DELETE FROM grille WHERE col=? AND lig=?", (c, l)); db.execute("INSERT INTO grille VALUES(?,?,?)", (c, l, zlib.compress(anc.tobytes(), 9)))
    if not pris: print("hors de la zone des cartes Inland ENC"); return 0
    e = np.concatenate(ecarts); q = np.percentile(e, [5, 25, 50, 75, 95]); km = G["px"] * 111.32 * G["py"] * 111.32 * np.cos(np.radians(G["n"] - G["h"] * G["py"] / 2))
    print("Inland ENC : %d mailles, dont %.1f km² d'eau jusque-là sans fond ; %.1f km² restent sous le trait de côte ; ancien - nouveau 5/25/50/75/95 %% : %s" % (pris, plus * km, perdu * km, np.round(q, 2)), flush=True)
    assert abs(q[2]) < .6, "référence douteuse, rien n'est publié"
    print("dont relevé 1 m dans des eaux sans fond : %.1f km² ; valeurs retirées là où la carte officielle n'a pas de fond : %.1f km²" % (vides * km, efface * km)); a = M["attribution"]
    for x in [CREDIT] + ([CREDIT1] if vides or nb > np_ else []):
        if x not in a: a += " · " + x
    db.execute("UPDATE metadata SET value=? WHERE name='attribution'", (a,))
    db.execute("DELETE FROM metadata WHERE name IN ('ienc', 'quais')"); db.execute("INSERT INTO metadata(name, value) VALUES('quais', '1')")
    db.execute("DELETE FROM metadata WHERE name='ienc'"); db.execute("INSERT INTO metadata(name, value) VALUES('ienc', ?)", (marque,))
    db.commit(); db.execute("VACUUM"); db.close(); return int(pris)

if __name__ == "__main__":
    main(sys.argv[1])
