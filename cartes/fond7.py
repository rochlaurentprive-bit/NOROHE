"""Donne à la carte des eaux intérieures néerlandaises un fond terrestre là où aucune autre carte n'en a (à l'est de 4,6° et au sud de 51,9°).
Usage : python3 fond7.py <land_polygons.shp>   -> 7-eaux-interieures-nl-essai_standard.norohe.mbtiles"""
import json, os, sqlite3, subprocess, sys, zlib
from shapely.geometry import box
from shapely import STRtree
import habille, refonte, vecteur
from paquets_outil import ouvre, paquet

ICI = os.path.dirname(os.path.abspath(__file__)); Z = "7-eaux-interieures-nl"
cfg = json.load(open(os.path.join(ICI, "regions.json")))
AILLEURS = box(*cfg["3-belgique-zelande"]["bbox"]).union(box(*cfg["4-pays-bas"]["bbox"]))
SUD = [4.55, 50.75, 7.3, 51.95]

def main(shp):
    depot = os.environ["GITHUB_REPOSITORY"]
    subprocess.run(["curl", "-sSfL", "--retry", "5", "-o", "avant.pkg", f"https://github.com/{depot}/releases/download/cartes-monde/{Z}_standard.norohe.mbtiles"], check=True)
    noms = ouvre("avant.pkg"); f = next(n for n in noms if "_profondeurs" in n)
    db = sqlite3.connect(f); G = json.loads(db.execute("SELECT value FROM metadata WHERE name='grille'").fetchone()[0]); B = G["bloc"]
    o, s, e, n = cfg[Z]["bbox"]; pol = vecteur.terre([o, s, e, 51.95], shp); arbre = STRtree(pol); db.execute("DELETE FROM cote"); k = 0
    for l in range(-(-G["h"] // B)):
        for c in range(-(-G["w"] // B)):
            x0, y1 = G["o"] + c * B * G["px"], G["n"] - l * B * G["py"]
            cadre = box(x0, max(s, y1 - B * G["py"]), min(e, x0 + B * G["px"]), y1)
            if cadre.difference(AILLEURS).is_empty: continue
            t = [[[[round(x * 1e6), round(y * 1e6)] for x, y in r.coords] for r in (q.exterior, *q.interiors)]
                 for i in arbre.query(cadre) for g in [pol[i].intersection(cadre)] for q in getattr(g, "geoms", [g]) if q.geom_type == "Polygon" and not q.is_empty]
            if t: db.execute("INSERT INTO cote VALUES(?,?,?)", (c, l, zlib.compress(json.dumps(t, separators=(",", ":")).encode(), 9))); k += 1
    print(k, "blocs de terre", flush=True)
    dalles, eaux, nm = habille.lire(refonte.osm(SUD), SUD)
    dalles = {q: v for q, v in dalles.items() if not box(*habille.cadre(q[1], q[2], q[0])).difference(AILLEURS).is_empty}
    print(len(dalles), "dalles,", len(eaux), "eaux", flush=True)
    habille.retire_eau(db, eaux, nm, None, False); habille.ecrit_fond(db, dalles)
    a = db.execute("SELECT value FROM metadata WHERE name='attribution'").fetchone()[0]
    if "OpenStreetMap" not in a: db.execute("UPDATE metadata SET value=? WHERE name='attribution'", (a + " · © OpenStreetMap contributors",))
    db.commit(); db.execute("VACUUM"); db.close()
    s_ = f"{Z}-essai_standard.norohe.mbtiles"; paquet(noms, s_); print(s_, os.path.getsize(s_) // 1000000, "Mo", flush=True)
    subprocess.run(["gh", "release", "upload", "cartes-monde", s_, "-R", depot, "--clobber"], check=True)

if __name__ == "__main__":
    main(sys.argv[1])
