"""Ajoute à un paquet NOROHE les amers utiles à l'estime (OpenStreetMap) : phares, clochers d'église,
châteaux d'eau, moulins, grandes cheminées et tours, visibles depuis une eau navigable.
Usage : python3 amers.py paquet_entree paquet_sortie"""
import json, math, os, sqlite3, sys, zlib
from shapely.geometry import Point, Polygon
from shapely import STRtree
from paquets_outil import ouvre, paquet
from seamarks import overpass_q

def requete(b):
    """Interroge OpenStreetMap par carrés de 2,5° au plus : une grande zone d'un coup est refusée."""
    o, s, e, n = b
    nx, ny = math.ceil((e - o) / 2.5), math.ceil((n - s) / 2.5)
    vus = {}
    for i in range(nx):
        for j in range(ny):
            c = (o + (e - o) * i / nx, s + (n - s) * j / ny, o + (e - o) * (i + 1) / nx, s + (n - s) * (j + 1) / ny)
            for el in carre(c):
                vus[el["type"], el["id"]] = el
    return list(vus.values())

def carre(b):
    o, s, e, n = b
    z = f"({s},{o},{n},{e})"
    return overpass_q(
        f'(nwr["man_made"~"^(lighthouse|water_tower|windmill|chimney)$"]{z};'
        f'nwr["man_made"="tower"]["tower:type"~"^(observation|communication|bell_tower|cooling|minaret)$"]{z};'
        f'nwr["building"~"^(church|cathedral|mosque)$"]{z};'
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
        if t.get("tower:type") == "minaret":
            return "tower", "mosque"
        return ("tower", "") if haut(t) >= 30 else None
    return ("tower", "mosque") if t.get("building") == "mosque" else ("spire", "church")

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
    base = sqlite3.connect(next(n for n in noms if "_balises_" in n))
    if base.execute("select 1 from metadata where name='amers'").fetchone():
        print("amers déjà présents", flush=True)
        return None
    prof = sqlite3.connect(next(n for n in noms if "_profondeurs_" in n))
    bbox = [float(v) for v in prof.execute("select value from metadata where name='bounds'").fetchone()[0].split(",")]
    sols = terres(prof)
    assert sols, "pas de terre dans cette carte : impossible de situer la côte"
    arbre = STRtree(sols)
    a_terre = lambda p: any(sols[i].contains(p) for i in arbre.query(p))

    def pres_de_l_eau(lat, lon):
        k = math.cos(math.radians(lat))
        # au moins 15 % d'eau dans un rayon de 3 km : un étang ou un fossé ne suffit pas
        eau = sum(not a_terre(Point(lon + r * math.sin(math.radians(a)) / (111320 * k), lat + r * math.cos(math.radians(a)) / 111320))
                  for r in (500, 1200, 2000, 2700, 3000) for a in range(0, 360, 15))
        return eau >= 18

    pris = [(a, o, "lighthouse" if "lighthouse" in g else "") for a, o, t, g in
            base.execute("select lat, lon, type, tags from objets") if t == "landmark" or t.startswith("light")]
    proche = lambda a, o, f: any(abs(a - x) < .0013 and abs(o - y) < .0021 and (f == g or f == "lighthouse" or not f)
                                 for x, y, g in pris)
    elements = requete(bbox)
    assert elements is not None, "Overpass injoignable"
    bilan = {}
    # en ville, un seul clocher (ou minaret) à moins de 300 m : le plus remarquable d'abord
    elements.sort(key=lambda el: (-haut(el.get("tags", {})), el.get("tags", {}).get("building") != "cathedral", el["type"], el["id"]))
    cultes, ajoutes = {}, 0
    for el in elements:
        t = el.get("tags", {})
        c = el.get("center", el)
        g = genre(t)
        if not g or "lat" not in c or any(k.startswith("seamark:type") for k in t):
            continue
        lat, lon, (cat, fonction) = c["lat"], c["lon"], g
        case = int(lat // .01), int(lon // .02)
        if fonction in ("church", "mosque") and any(
                math.hypot(lat - a, (lon - b) * math.cos(math.radians(lat))) * 111320 < 300
                for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b in cultes.get((case[0] + i, case[1] + j), ())):
            continue
        if proche(lat, lon, fonction) or not pres_de_l_eau(lat, lon):
            continue
        if fonction in ("church", "mosque"):
            cultes.setdefault(case, []).append((lat, lon))
        tags = {"seamark:type": "landmark", "seamark:landmark:category": cat}
        if fonction:
            tags["seamark:landmark:function"] = fonction
        for k in ("name", "height"):
            if k in t:
                tags[k] = t[k]
        ajoutes += base.execute("insert or ignore into objets values (?,?,?,?,?,?,?)",
                     (f'{el["type"]}/{el["id"]}', lat, lon, "landmark", t.get("name", ""),
                      json.dumps(tags, ensure_ascii=False), None)).rowcount
        pris.append((lat, lon, fonction))
        bilan[fonction or cat] = bilan.get(fonction or cat, 0) + 1
    base.execute("insert into metadata(name, value) values ('amers', ?)", (str(ajoutes),))
    base.commit()
    base.close()
    prof.close()
    paquet(noms, sortie)
    print("amers ajoutés :", ajoutes, bilan, flush=True)
    return ajoutes

if __name__ == "__main__":
    main(*sys.argv[1:3])
