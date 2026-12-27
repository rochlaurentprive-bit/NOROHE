"""Ajoute à un paquet NOROHE les amers utiles à l'estime (OpenStreetMap) : phares, clochers d'église,
châteaux d'eau, moulins, grandes cheminées et tours, visibles depuis une eau navigable.
Usage : python3 amers.py paquet_entree paquet_sortie"""
import json, math, os, sqlite3, sys, zlib
from shapely.geometry import Point, Polygon
from shapely import STRtree
from paquets_outil import ouvre, paquet
from seamarks import overpass_q

def requete(b):
    o, s, e, n = b
    z = f"({s},{o},{n},{e})"
    return overpass_q(
        f'(nwr["man_made"~"^(lighthouse|water_tower|windmill|chimney)$"]{z};'
        f'nwr["man_made"="tower"]["tower:type"~"^(observation|communication|bell_tower|cooling)$"]{z};'
        f'nwr["building"~"^(church|cathedral)$"]{z};'
        f'nwr["amenity"="place_of_worship"]["building"~"^(basilica|chapel)$"]["tower:type"]{z};);out tags center qt;')

def haut(t):
    try:
        return float(t.get("height", "0").split()[0].replace(",", "."))
    except (ValueError, IndexError):
        return 0.0

def genre(t):
    """(catégorie, fonction) au sens OpenSeaMap, ou None."""
    m = t.get("man_made")
    if m == "lighthouse":
        return "tower", "lighthouse"
    if m == "water_tower":
        return "tower", "water_tower"
    if m == "windmill":
        return "windmill", ""
    if m == "chimney":
        return ("chimney", "") if haut(t) >= 30 else None
    if m == "tower":   # les autres tours ne sont gardées que si elles sont hautes : trop nombreuses sinon
        if t.get("tower:type") == "bell_tower":
            return "spire", "church"
        return ("tower", "") if haut(t) >= 30 else None
    return "spire", "church"

def terres(db):
    """Polygones de terre du paquet (table cote)."""
    l = []
    for (d,) in db.execute("select data from cote"):
        for poly in json.loads(zlib.decompress(d)):
            a = [[(x / 1e6, y / 1e6) for x, y in an] for an in poly]
            if len(a[0]) > 3:
                p = Polygon(a[0], [t for t in a[1:] if len(t) > 3])
                l.append(p if p.is_valid else p.buffer(0))
    return l

def main(entree, sortie):
    entree, sortie = os.path.abspath(entree), os.path.abspath(sortie)
    noms = ouvre(entree)
    prof = sqlite3.connect(next(n for n in noms if "_profondeurs_" in n))
    bbox = [float(v) for v in prof.execute("select value from metadata where name='bounds'").fetchone()[0].split(",")]
    sols = terres(prof)
    arbre = STRtree(sols)
    a_terre = lambda p: any(sols[i].contains(p) for i in arbre.query(p))

    def pres_de_l_eau(lat, lon):
        k = math.cos(math.radians(lat))
        # au moins 15 % d'eau dans un rayon de 3 km : un étang ou un fossé ne suffit pas
        eau = sum(not a_terre(Point(lon + r * math.sin(math.radians(a)) / (111320 * k), lat + r * math.cos(math.radians(a)) / 111320))
                  for r in (500, 1200, 2000, 2700, 3000) for a in range(0, 360, 15))
        return eau >= 18

    base = sqlite3.connect(next(n for n in noms if "_balises_" in n))
    pris = [(a, o, "lighthouse" if "lighthouse" in g else "") for a, o, t, g in
            base.execute("select lat, lon, type, tags from objets") if t == "landmark" or t.startswith("light")]
    proche = lambda a, o, f: any(abs(a - x) < .0013 and abs(o - y) < .0021 and (f == g or f == "lighthouse" or not f)
                                 for x, y, g in pris)
    elements = requete(bbox)
    assert elements is not None, "Overpass injoignable"
    bilan = {}
    for el in elements:
        t = el.get("tags", {})
        c = el.get("center", el)
        g = genre(t)
        if not g or "lat" not in c or any(k.startswith("seamark:type") for k in t):
            continue
        lat, lon, (cat, fonction) = c["lat"], c["lon"], g
        if proche(lat, lon, fonction) or not pres_de_l_eau(lat, lon):
            continue
        tags = {"seamark:type": "landmark", "seamark:landmark:category": cat}
        if fonction:
            tags["seamark:landmark:function"] = fonction
        for k in ("name", "height"):
            if k in t:
                tags[k] = t[k]
        base.execute("insert or ignore into objets values (?,?,?,?,?,?,?)",
                     (f'{el["type"]}/{el["id"]}', lat, lon, "landmark", t.get("name", ""),
                      json.dumps(tags, ensure_ascii=False), None))
        pris.append((lat, lon, fonction))
        bilan[fonction or cat] = bilan.get(fonction or cat, 0) + 1
    base.commit()
    base.close()
    prof.close()
    paquet(noms, sortie)
    print("amers ajoutés :", sum(bilan.values()), bilan, flush=True)

if __name__ == "__main__":
    main(*sys.argv[1:3])
