"""Relevés français du Shom (Licence ouverte) dans une carte : modèles côtiers, puis levé laser Litto3D par-dessus.
Usage : python3 france.py <profondeurs.mbtiles>. Données : cartes/france/*.npz (voir france_prepare.py). Carte affinée à 1/3840°."""
import json, os, sqlite3, sys, zlib
import numpy as np
from estran import maree
from fins_mer import terre, VIDE
from ienc import affine

ICI = os.path.dirname(os.path.abspath(__file__)); N, T, SURFACE = 3840, 256, -32767
FRONTIERE = 2.53      # au-delà, les relevés belges déjà en place sont plus fins que le modèle français
CREDIT = "Shom - ROLNHDF 2022, doi 10.17183/L3D_MAR_NHDF_2016_2018"

CREDIT_BZH = "Shom - IGN 2024, doi 10.17183/LITTO3D_BZH_2018_2021"

CREDIT_NAQ = "Shom - IGN 2025, doi 10.17183/LITTO3D_NAQ_2020_2022"

CREDIT_LR = "Shom - IGN, Litto3D Languedoc-Roussillon 2009 et 2014-2015"

CREDIT_PACA = "Shom - IGN, Litto3D PACA 2015"

CREDIT_CORSE = "Shom-Collectivité de Corse-Dreal Corse, 2019"

def lots():
    r = []
    for n in ("modele", "laser", "laser-bretagne", "laser-aquitaine", "laser-languedoc", "laser-provence", "laser-corse"):
        if not os.path.exists(os.path.join(ICI, "france", n + ".npz")): continue
        d = np.load(os.path.join(ICI, "france", n + ".npz")); q = d["q"]
        r.append((n, {(int(l), int(c)): q[i] for i, (l, c) in enumerate(zip(d["li"], d["co"]))}, len(d["parties"])))
    return r

def concerne(bbox):
    o, s, e, n = bbox
    return any(o < (c + 1) * T / N and e > c * T / N and s < 90 - l * T / N and n > 90 - (l + 1) * T / N for _, S, _ in lots() for l, c in S)

def bassins_clos(db, G, boite):
    """Salins de Beauduc et de Giraud, Rhône : à plus de 400 m de la mer, un « fond » de moins de 0,5 m est le niveau d'un plan d'eau, pas un fond (30/12/2026)."""
    from scipy import ndimage
    o, s, e, n = boite; B = G["bloc"]
    i0, i1 = max(0, int((G["n"] - n) / G["py"])), min(G["h"], int((G["n"] - s) / G["py"])); j0, j1 = max(0, int((o - G["o"]) / G["px"])), min(G["w"], int((e - G["o"]) / G["px"]))
    A = np.full((i1 - i0, j1 - j0), VIDE, "<i4"); blocs = []
    for l in range(i0 // B, (i1 - 1) // B + 1):
        for c in range(j0 // B, (j1 - 1) // B + 1):
            r = db.execute("SELECT data FROM grille WHERE col=? AND lig=?", (c, l)).fetchone()
            if not r: continue
            a = np.frombuffer(zlib.decompress(r[0]), "<i4").reshape(B, B).copy()
            y, x = l * B - i0, c * B - j0; vue = (slice(max(y, 0), min(y + B, A.shape[0])), slice(max(x, 0), min(x + B, A.shape[1])))
            part = (slice(vue[0].start - y, vue[0].stop - y), slice(vue[1].start - x, vue[1].stop - x))
            A[vue] = a[part]; blocs.append((c, l, a, vue, part))
    lab, _ = ndimage.label(A >= 20); taille = np.bincount(lab.ravel()); taille[0] = 0      # la vraie mer : 2 m et plus, d'un seul tenant
    bord = ndimage.binary_dilation(lab == taille.argmax(), np.ones((3, 3), bool), iterations=16)      # et sa frange d'environ 400 m (plages, bancs)
    clos = (A != VIDE) & (A < 5) & ~bord; A[clos] = VIDE
    for c, l, a, vue, part in blocs:
        if clos[vue].any():
            a[part] = A[vue]; db.execute("DELETE FROM grille WHERE col=? AND lig=?", (c, l)); db.execute("INSERT INTO grille VALUES(?,?,?)", (c, l, zlib.compress(a.tobytes(), 9)))
    return clos.sum() * G["px"] * G["py"] * 111.32 ** 2 * np.cos(np.radians((s + n) / 2))

def salins(db, G, boites):
    """Salins à l'intérieur des terres (boîtes tracées sur la carte) : le relevé y mesure un bassin, pas la mer (30/12/2026)."""
    B = G["bloc"]; n = 0
    for c, l, d in db.execute("SELECT col, lig, data FROM grille").fetchall():
        x = G["o"] + (c * B + np.arange(B) + .5) * G["px"]; y = G["n"] - (l * B + np.arange(B) + .5) * G["py"]; m = np.zeros((B, B), bool)
        for o, s, e, nn in boites: m |= ((x > o) & (x < e))[None, :] & ((y > s) & (y < nn))[:, None]
        if not m.any(): continue
        a = np.frombuffer(zlib.decompress(d), "<i4").reshape(B, B).copy(); q = m & (a != VIDE) & (a < 20)
        if q.any():
            a[q] = VIDE; n += q.sum(); db.execute("DELETE FROM grille WHERE col=? AND lig=?", (c, l)); db.execute("INSERT INTO grille VALUES(?,?,?)", (c, l, zlib.compress(a.tobytes(), 9)))
    return n * G["px"] * G["py"] * 111.32 ** 2 * np.cos(np.radians(boites[0][1]))

# Pesquiers (Giens), salins d'Hyères (La Londe)
SALINS_AZUR = [(6.132, 43.031, 6.149, 43.072), (6.185, 43.1195, 6.200, 43.135), (6.200, 43.1155, 6.235, 43.135)]

def main(carte):
    db = sqlite3.connect(carte); M = dict(db.execute("SELECT name, value FROM metadata")); LO = lots()
    marque = "/".join("%s%d" % (n, p) for n, _, p in LO)
    if M.get("france") == marque: print("relevés français déjà présents"); return 0
    G = json.loads(M["grille"]); r = N * G["px"]; k = round(r) or 1
    if min(abs(r - k), abs(1 / r - round(1 / r))) > 1e-6 or k > 4: print("maille trop large pour les relevés français"); return 0
    if k > 1: G = affine(db, G, k); print("carte affinée : 1/%d°" % N, flush=True)
    n = round(1 / G["px"]); f = n // N; assert f * N == n
    B = G["bloc"]; J, I = round(G["o"] * n), round((90 - G["n"]) * n); km = G["px"] * G["py"] * 111.32 ** 2
    noms_lots = [x for x, _, _ in LO]; garde = "med-golfe-du-lion" in M.get("name", "")
    ec = {n: [] for n, _, _ in LO}; pris = plus = sec = bassins = 0; vus = set()
    for l in range(-(-G["h"] // B)):
        for c in range(-(-G["w"] // B)):
            gi, gj = I + l * B, J + c * B; neuf = np.full((B, B), np.nan, "f4"); src = np.zeros((B, B), "u1"); eau = np.zeros((B, B), bool); t = T * f
            for s, (nom, S, _) in enumerate(LO, 1):
                for u in range(gi // t, (gi + B - 1) // t + 1):
                    for v in range(gj // t, (gj + B - 1) // t + 1):
                        q = S.get((u, v))
                        if q is None or (nom == "modele" and v * T / N >= FRONTIERE): continue
                        if f > 1: q = q.repeat(f, 0).repeat(f, 1)
                        a, b = u * t - gi, v * t - gj; i0, i1, j0, j1 = max(0, a), min(B, a + t), max(0, b), min(B, b + t)
                        p = q[i0 - a:i1 - a, j0 - b:j1 - b]; m = p > -32768
                        su = p == SURFACE; m &= ~su; eau[i0:i1, j0:j1] |= su
                        val = p / 10
                        if nom == "laser-provence":      # recouvrement avec le Languedoc : la profondeur la plus faible l'emporte (décision du 30/12/2026)
                            nl = neuf[i0:i1, j0:j1]; deja = (src[i0:i1, j0:j1] == 1 + [x for x, _, _ in LO].index("laser-languedoc")) & (nl > -.5) if any(x == "laser-languedoc" for x, _, _ in LO) else np.zeros(p.shape, bool)
                            val = np.where(deja, np.minimum(val, nl), val)
                        neuf[i0:i1, j0:j1][m] = val[m]; src[i0:i1, j0:j1][m] = s
                        if m.any(): vus.add(nom)
            g = np.isfinite(neuf)
            if not g.any() and not eau.any(): continue
            r = db.execute("SELECT data FROM grille WHERE col=? AND lig=?", (c, l)).fetchone()
            anc = np.frombuffer(zlib.decompress(r[0]), "<i4").reshape(B, B).copy() if r else np.full((B, B), VIDE, "<i4")
            h = maree(G["o"] + (c + .5) * B * G["px"], G["n"] - (l + .5) * B * G["py"]); sol = terre(db, c, l, B, G); vide = anc == VIDE
            haut = g & (neuf < -(h + .5)); terrain = haut & sol; sec += terrain.sum()
            g &= ~(terrain | (sol & vide))
            for s, (nom, _, _) in enumerate(LO, 1):
                w = g & ~vide & (src == s) & (neuf > 2) & (anc > 0); ec[nom].append((anc[w] / 10 - neuf[w])[::11])
            plus += (g & vide & (neuf > 0)).sum(); pris += g.sum()
            val_dm = np.floor(neuf[g] * 10 + 1e-3).astype("<i4")
            if garde and "laser-provence" in noms_lots:      # golfe du Lion, zone PACA à l'ouest de 4,6° E : entre le relevé et la carte en place, la moins profonde (décision du 30/12/2026)
                ouest = np.broadcast_to(G["o"] + (c * B + np.arange(B) + .5) * G["px"] < 4.6, (B, B))      # à l'est de 4,6° E le relevé s'accorde avec la carte
                paca = ((src == 1 + noms_lots.index("laser-provence")) & ouest)[g] & (anc[g] != VIDE)
                val_dm = np.where(paca, np.minimum(val_dm, anc[g]), val_dm)
            anc[g] = val_dm; anc[terrain] = VIDE
            miroir = eau & (anc != VIDE) & (anc < 5); bassins += miroir.sum(); anc[miroir] = VIDE      # surface d'un bassin fermé : fond inconnu
            db.execute("DELETE FROM grille WHERE col=? AND lig=?", (c, l)); db.execute("INSERT INTO grille VALUES(?,?,?)", (c, l, zlib.compress(anc.tobytes(), 9)))
    if not pris: print("hors de la zone des relevés français"); return 0
    if garde: print("salins et fleuve à l'écart de la mer : %.1f km² rendus inconnus" % bassins_clos(db, G, (4.45, 43.30, 4.85, 43.52)))
    if "med-cote-d-azur" in M.get("name", ""): print("salins de Giens et d'Hyères : %.1f km² rendus inconnus" % salins(db, G, SALINS_AZUR))
    c_ = np.cos(np.radians(G["n"] - G["h"] * G["py"] / 2)) * km
    print("relevés français : %.0f km², dont %.1f km² d'eau jusque-là sans fond ; %.1f km² de terrain retirés ; %.1f km² de bassins fermés sans fond connu" % (pris * c_, plus * c_, sec * c_, bassins * c_))
    for nom, e in ec.items():
        e = np.concatenate(e) if e else []
        if len(e) < 200: continue
        q = np.percentile(e, [5, 25, 50, 75, 95]); print(nom, "ancien - nouveau 5/25/50/75/95 % :", np.round(q, 2), flush=True)
        assert abs(q[2]) < 1, "référence douteuse, rien n'est publié"
    M["attribution"] = M["attribution"].replace(", MNT côtiers et RAM 2025 (Licence ouverte)", "")      # l'appli coupe à 200 caractères
    for texte, cle, noms in ((CREDIT, "ROLNHDF", ("modele", "laser")), (CREDIT_BZH, "LITTO3D_BZH", ("laser-bretagne",)), (CREDIT_NAQ, "LITTO3D_NAQ", ("laser-aquitaine",)),
                              (CREDIT_LR, "Languedoc", ("laser-languedoc",)), (CREDIT_PACA, "PACA", ("laser-provence",)),
                              (CREDIT_CORSE, "Dreal Corse", ("laser-corse",))):
        if cle not in M["attribution"] and vus & set(noms): M["attribution"] += " · " + texte
    db.execute("UPDATE metadata SET value=? WHERE name='attribution'", (M["attribution"],))
    db.execute("DELETE FROM metadata WHERE name IN ('france', 'estran')"); db.execute("INSERT INTO metadata(name, value) VALUES('france', ?)", (marque,))
    db.commit(); db.execute("VACUUM"); db.close(); return int(pris)

if __name__ == "__main__":
    main(sys.argv[1])
