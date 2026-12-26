"""python rws1m.py <profondeurs.mbtiles> <eaux.geojsonseq>
Remplit les canaux néerlandais restés sans fond avec les relevés à 1 m de Rijkswaterstaat (CC0, réf. NAP).
Profondeur = niveau le plus bas du canal - fond. Seuls les canaux dont le niveau est vérifié (au-dessus
du NAP) sont traités. Prudence : bords écartés, et dans chaque maille la valeur dépassée par 80 % des sondes."""
import json, os, sqlite3, subprocess, sys, zlib
import numpy as np, shapely, tifffile
from shapely.geometry import shape, box

VIDE = -2147483648
CREDIT = "Rijkswaterstaat 1 m (CC0)"
# noms OpenStreetMap, niveau minimal (m NAP), demi-largeur de recherche autour de l'axe (m)
CANAUX = [(("Kanaal door Walcheren",), 0.80, 120),
          (("Kanaal Gent-Terneuzen", "Kanaal Gent - Terneuzen", "Kanaal van Gent naar Terneuzen", "Kanaal van Terneuzen"), 1.88, 220)]
SOURCES = ["https://downloads.rijkswaterstaatdata.nl/bodemhoogte_1mtr/%s.tif" % n for n in ("ZD_zuid_NAP", "ZD_noord_NAP")]
F = 16   # sous-mailles par maille

def lire(chemin):
    lignes, surfaces = [], []
    for l in open(chemin, encoding="utf-8"):
        l = l.strip("\x1e \r\n")
        if not l:
            continue
        o = json.loads(l)
        g, t = shape(o["geometry"]), o.get("properties") or {}
        if g.geom_type.endswith("Polygon") and (t.get("natural") == "water" or t.get("waterway") == "riverbank"):
            surfaces.append(shapely.make_valid(g))
        elif g.geom_type == "LineString" and t.get("waterway") == "canal":
            lignes.append((t.get("name", ""), g))
    return lignes, surfaces

def fond(o, s, e, n, dx, dy):
    """Fond (m NAP) sur la sous-maille demandée ; NaN hors des relevés."""
    res = None
    for url in SOURCES:
        local = os.path.basename(url)
        if not os.path.exists(local):   # fichier entier : la lecture à distance coupe parfois
            subprocess.run(["curl", "-sSfL", "--retry", "5", "--retry-all-errors", "--retry-delay", "20",
                            "-o", local + ".part", url], check=True, timeout=3600)
            os.rename(local + ".part", local)
        subprocess.run(["gdalwarp", "-q", "-overwrite", "-t_srs", "EPSG:4326", "-te", str(o), str(s), str(e), str(n),
                        "-tr", str(dx), str(dy), "-r", "near", "-ot", "Float32", "-dstnodata", "-9999",
                        local, "f.tif"], check=True, timeout=1800)
        a = tifffile.imread("f.tif").astype("float32")
        a[(a < -100) | (a > 100)] = np.nan
        res = a if res is None else np.where(np.isfinite(res), res, a)
    return res

def main(carte, eaux):
    lignes, surfaces = lire(eaux)
    db = sqlite3.connect(carte)
    G = json.loads(dict(db.execute("SELECT name, value FROM metadata"))["grille"])
    B, px, py = G["bloc"], G["px"], G["py"]
    blocs = {(c, l): np.frombuffer(zlib.decompress(d), "<i4").reshape(B, B).copy()
             for c, l, d in db.execute("SELECT col, lig, data FROM grille")}
    total, touches = 0, set()
    for noms, niveau, demi in CANAUX:
        axes = [g for nom, g in lignes if nom in noms]
        if not axes:
            print("ATTENTION : axe introuvable", noms[0]); continue
        zone = shapely.union_all(axes).buffer(demi / 90000)
        eau = shapely.union_all([p for p in surfaces if p.intersects(zone)]).intersection(zone)
        if eau.is_empty:
            print("ATTENTION : surface introuvable", noms[0]); continue
        interieur = eau.buffer(-8 / 90000)           # sans les berges
        larges = eau.buffer(px / 2)                  # mailles qui montrent le canal
        o, s, e, n = eau.bounds
        i0, i1 = int((o - G["o"]) / px) - 1, int((e - G["o"]) / px) + 2
        j0, j1 = int((G["n"] - n) / py) - 1, int((G["n"] - s) / py) + 2
        ox, ny = G["o"] + i0 * px, G["n"] - j0 * py
        h = fond(ox, G["n"] - j1 * py, G["o"] + i1 * px, ny, px / F, py / F)[: (j1 - j0) * F, : (i1 - i0) * F]
        x = ox + (np.arange(h.shape[1]) + .5) * px / F
        y = ny - (np.arange(h.shape[0]) + .5) * py / F
        X, Y = np.meshgrid(x, y)
        h[~shapely.contains_xy(interieur, X, Y)] = np.nan
        vals = []
        axe = shapely.union_all(axes)
        print("diag", noms[0], "emprise", np.round(eau.bounds, 3), "eau km2 %.2f" % (eau.area * 111 * 69),
              "sous-mailles sondées", int(np.isfinite(h).sum()), "longueur axe km %.1f" % (axe.length * 90), flush=True)
        stat = {"sondees": 0, "hors": 0, "deja": 0, "faible": 0}
        for j in range(j0, j1):
            for i in range(i0, i1):
                m = h[(j - j0) * F:(j - j0 + 1) * F, (i - i0) * F:(i - i0 + 1) * F]
                m = m[np.isfinite(m)]
                if m.size < 6:
                    continue
                stat["sondees"] += 1
                if not shapely.contains_xy(larges, G["o"] + (i + .5) * px, G["n"] - (j + .5) * py):
                    stat["hors"] += 1
                    continue
                prof = niveau - float(np.percentile(m, 80))
                g = blocs.get((i // B, j // B))
                if g is None or g[j % B, i % B] != VIDE:
                    stat["deja"] += 1
                    continue
                if prof < 1.0:
                    stat["faible"] += 1
                    continue
                g[j % B, i % B] = int(np.floor(prof * 10))
                touches.add((i // B, j // B)); vals.append(prof)
        print("diag mailles", stat, "maille", px, py, flush=True)
        total += len(vals)
        print("%s : %d mailles" % (noms[0], len(vals)),
              "profondeurs 10/50/90 %% : %s m" % np.round(np.percentile(vals, [10, 50, 90]), 1) if vals else "", flush=True)
    for c, l in touches:
        db.execute("UPDATE grille SET data=? WHERE col=? AND lig=?", (zlib.compress(blocs[(c, l)].tobytes(), 9), c, l))
    a = db.execute("SELECT value FROM metadata WHERE name='attribution'").fetchone()
    if total and a and CREDIT not in a[0]:
        db.execute("UPDATE metadata SET value=? WHERE name='attribution'", (a[0] + " · " + CREDIT,))
    db.commit()
    db.close()
    return total

if __name__ == "__main__":
    assert main(sys.argv[1], sys.argv[2]), "aucune maille remplie"
