"""Eaux néerlandaises fermées à la marée (lacs, canaux, fleuves derrière les digues).
Le modèle marin EMODnet n'y contient pas de sondages mais souvent l'altitude du terrain voisin : on n'y garde que les fonds
relevés par Rijkswaterstaat, comptés sous le niveau bas du plan d'eau. Sans relevé : pas de valeur (hachures dans l'appli).
Usage : python3 eaux_closes.py <profondeurs.mbtiles>   (carte 4, ou carte 7 déjà comptée sous NAP)
        python3 eaux_closes.py prepare <profondeurs-NAP de la carte 7>   -> cartes/ienc/closes/closes.npz"""
import json, os, sqlite3, sys, zlib
import numpy as np
from PIL import Image, ImageDraw

VIDE = -2147483648
ICI = os.path.dirname(os.path.abspath(__file__))
# derrière la ligne des digues de mer et l'Afsluitdijk ; l'Ems, les Wadden, Den Helder et le Nieuwe Waterweg restent dehors
CLOS = [(4.36, 52.10), (4.42, 52.18), (4.57, 52.36), (4.625, 52.455), (4.66, 52.60), (4.71, 52.76), (4.775, 52.90), (4.90, 52.90), (5.045, 52.925),
        (5.10, 52.955), (5.33, 53.065), (5.42, 53.075), (5.45, 53.17), (5.56, 53.245), (5.76, 53.31), (5.95, 53.375), (6.17, 53.395), (6.205, 53.403),
        (6.32, 53.395), (6.50, 53.40), (6.74, 53.44), (6.85, 53.40), (6.90, 53.33), (7.03, 53.27), (7.18, 53.22), (7.16, 53.10), (7.03, 52.85), (7.03, 52.30),
        (6.70, 51.80), (6.0, 51.70), (4.76, 51.80), (4.76, 52.02), (4.6, 52.05)]
GREVE = [(3.86, 51.755), (3.88, 51.73), (3.93, 51.70), (4.05, 51.665), (4.13, 51.67), (4.15, 51.70), (4.07, 51.75), (3.93, 51.78), (3.87, 51.77)]
NIVEAU = 4      # niveau bas d'hiver des lacs, en dm sous NAP

def masque(poly, G, c, l):
    B = G["bloc"]; im = Image.new("1", (B, B))
    ImageDraw.Draw(im).polygon([((x - G["o"]) / G["px"] - c * B, (G["n"] - y) / G["py"] - l * B) for x, y in poly], fill=1)
    return np.array(im)

def lit(db):
    return json.loads(db.execute("SELECT value FROM metadata WHERE name='grille'").fetchone()[0])

def prepare(f):
    db = sqlite3.connect(f); G = lit(db); B = G["bloc"]; g = np.full((G["h"] + B, G["w"] + B), -32768, "<i2")
    for c, l, d in db.execute("SELECT col, lig, data FROM grille"):
        a = np.frombuffer(zlib.decompress(d), "<i4").reshape(B, B); k = (a != VIDE) & masque(CLOS, G, c, l)
        g[l * B:l * B + B, c * B:c * B + B][k] = a[k]
    np.savez_compressed(os.path.join(ICI, "ienc", "closes", "closes.npz"), q=g[:G["h"], :G["w"]], o=G["o"], n=G["n"], pas=2400); print((g > -32768).sum(), "mailles relevées")

def main(carte):
    db = sqlite3.connect(carte); G = lit(db); B = G["bloc"]; M = dict(db.execute("SELECT name, value FROM metadata"))
    if "closes" in M: print("eaux fermées déjà revues"); return 0
    nap = "NAP" in M["name"]; R = np.load(os.path.join(ICI, "ienc", "closes", "closes.npz")); q = R["q"]; o, n, p = float(R["o"]), float(R["n"]), int(R["pas"])
    retire = refait = 0
    for c, l, d in db.execute("SELECT col, lig, data FROM grille").fetchall():
        a = np.frombuffer(zlib.decompress(d), "<i4").reshape(B, B).copy(); m = masque(CLOS, G, c, l); k = a != VIDE
        if nap:      # carte 7 : du zéro NAP au niveau bas de chaque lac
            g = masque(GREVE, G, c, l) & k; a[k & m] -= NIVEAU; a[g] -= 2; mer = k & ~m & ~g; k = (g | m) & k; refait += k.sum()
            a[mer] = VIDE; retire += mer.sum()                              # à marée, le zéro NAP donnerait 1 à 2 m de trop : les cartes 3 et 4 y suffisent
        else:
            if not m.any(): continue
            lo = G["o"] + (np.arange(B) + c * B + .5) * G["px"]; la = G["n"] - (np.arange(B) + l * B + .5) * G["py"]
            i, j = ((n - la) * p).astype(int), ((lo - o) * p).astype(int); s = np.full((B, B), -32768)
            y, x = (i >= 0) & (i < q.shape[0]), (j >= 0) & (j < q.shape[1]); s[np.ix_(y, x)] = q[np.ix_(i[y], j[x])]
            r = s > -32768; s = s - NIVEAU
            mauvais = m & k & ~r; retire += mauvais.sum(); a[mauvais] = VIDE
            faux = m & r & (~k | (abs(a - s) > 5)); refait += faux.sum(); a[faux] = s[faux]
        db.execute("DELETE FROM grille WHERE col=? AND lig=?", (c, l))
        if (a != VIDE).any(): db.execute("INSERT INTO grille(col, lig, data) VALUES(?,?,?)", (c, l, zlib.compress(a.tobytes(), 9)))
    km = G["px"] * G["py"] * 111.32 ** 2 * .61
    print("eaux fermées : %.1f km² de fausses valeurs retirées, %.1f km² recalés sur le relevé et le niveau du lac" % (retire * km, refait * km), flush=True)
    db.execute("INSERT INTO metadata(name, value) VALUES('closes', '1')"); db.commit(); db.execute("VACUUM"); db.close(); return int(retire + refait)

if __name__ == "__main__":
    prepare(sys.argv[2]) if sys.argv[1] == "prepare" else main(sys.argv[1])
