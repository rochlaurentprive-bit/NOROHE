"""Zones militaires (EMODnet Human Activities, CC BY 4.0) et profondeur officielle du canal de Kiel.
Ajoute aux objets du calque des zones. Usage : python3 militaire.py <zones.mbtiles> <o> <s> <e> <n>"""
import json, os, sqlite3, subprocess, sys
import shapely, shapely.ops
from shapely.geometry import box, shape
from seamarks import overpass_q

WFS = "https://ows.emodnet-humanactivities.eu/wfs?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&outputFormat=application/json&srsName=EPSG:4326&TYPENAMES=emodnet:"
GENRE = {"Firing Area": ("firing_danger", "Zone de tir"), "Air Force Exercise": ("air_exercise", "Exercices aériens"),
         "Surface Exercise": ("practice", "Exercices de surface"), "Underwater Exercise": ("submarine_exercise", "Exercices sous-marins"),
         "Mine Hunting Exercise": ("mine_exercise", "Chasse aux mines"), "National Defence Area": ("defence_area", "Zone de défense nationale")}
CREDIT = "EMODnet Human Activities (CC BY 4.0)"

def couche(nom):
    f = nom + ".json"
    if not os.path.exists(f):
        subprocess.run(["curl", "-sSfL", "--retry", "6", "--retry-all-errors", "--retry-delay", "20", "--max-time", "300", "-o", f + ".part", WFS + nom], check=True)
        json.load(open(f + ".part")); os.rename(f + ".part", f)
    return json.load(open(f))["features"]

def anneaux(g):
    r = []
    for p in getattr(g, "geoms", [g]):
        if p.geom_type == "Polygon" and not p.is_empty:
            r += [[[round(x, 5), round(y, 5)] for x, y in a.coords] for a in [p.exterior, *p.interiors]]
    return r

def ajoute(db, i, g, tags, rings):
    p = g.representative_point()
    return db.execute("INSERT OR IGNORE INTO objets VALUES(?,?,?,?,?,?,?)",
                      (i, p.y, p.x, tags["seamark:type"], tags.get("seamark:name", ""), json.dumps(tags, ensure_ascii=False),
                       json.dumps(rings) if rings else None)).rowcount

def surface(g):
    """Surface d'un objet [[anneau], …] ; None si illisible ou sans surface."""
    try:
        r = None
        for a in json.loads(g):
            if len(a) > 3:
                p = shapely.make_valid(shapely.Polygon(a)); r = p if r is None else r.symmetric_difference(p)
        return r if r is not None and r.area else None
    except Exception:
        return None

def nettoie(db):
    """Retire ce qui montre trop large : simples emprises « défense nationale » du plan maritime (elles couvrent îles et ports, sans
    tir ni exercice décrit) et zones déjà dessinées d'après une autre source. Rend le nombre d'objets retirés."""
    L = [(i, json.loads(t), surface(g)) for i, t, g in db.execute("SELECT id, tags, geometrie FROM objets WHERE geometrie IS NOT NULL AND (type='military_area' OR tags LIKE '%militar%')")]
    autres = [g for i, t, g in L if g is not None and not i.startswith("emodnet-mil/")]; vus, n = list(autres), 0
    for i, t, g in sorted((x for x in L if x[0].startswith("emodnet-mil/") and x[2] is not None), key=lambda x: -x[2].area):
        plan = t.get("seamark:military_area:category") in ("defence_area", "") and "plan maritime" in t.get("seamark:information", "")
        double = any(g.intersects(d) and g.intersection(d).area > .6 * max(g.area, d.area) for d in vus)
        if plan or double:
            db.execute("DELETE FROM objets WHERE id=?", (i,)); n += 1
        else:
            vus.append(g)
    return n

def main(chemin, bbox):
    db = sqlite3.connect(chemin)
    M = dict(db.execute("SELECT name, value FROM metadata"))
    if "militaire" in M:
        if M["militaire"].endswith("/2"):
            print("zones militaires déjà revues"); return 0
        n = nettoie(db); db.execute("UPDATE metadata SET value=? WHERE name='militaire'", (M["militaire"] + "/2",)); db.commit(); db.close()
        print("zones militaires trop larges ou en double retirées :", n, flush=True); return -n
    zone = box(*bbox)
    deja = []
    for (g,) in db.execute("SELECT geometrie FROM objets WHERE type='military_area' AND geometrie IS NOT NULL"):
        try:
            deja.append(shapely.make_valid(shapely.union_all([shapely.Polygon(a) for a in json.loads(g) if len(a) > 3])))
        except Exception:
            pass
    n = 0
    for nom in ("militaryareaspoly", "militaryareas"):
        for f in couche(nom):
            p = {k: str(v).strip() for k, v in f["properties"].items() if v is not None}
            if p.get("status") == "Deactivated" or not f.get("geometry"):
                continue
            g = shapely.make_valid(shape(f["geometry"]))
            if not g.intersects(zone):
                continue
            genres = [GENRE[p[k]] for k in ("type_1", "type_2", "type_3") if p.get(k) in GENRE]
            if any(g.area and d.area and g.intersection(d).area > .6 * max(g.area, d.area) for d in deja):
                continue
            tags = {"seamark:type": "military_area", "seamark:military_area:category": ";".join(dict.fromkeys(a for a, _ in genres)),
                    "seamark:information": "Consultez les avis aux navigateurs avant de traverser."
                    + (" Zone inscrite au plan maritime national." if p.get("status") == "Planned" else "")}
            s = shapely.make_valid(g.simplify(.0004)) if g.area else g
            rings = anneaux(s if g.area else shapely.Polygon())
            if g.area and not rings:
                continue
            n += ajoute(db, "emodnet-mil/%s" % (f.get("id") or "%s.%s" % (nom, p.get("gid", n))), s, tags, rings)
            if g.area:
                deja.append(g)
    credits = [CREDIT] if n else []
    # canal de Kiel : profil officiel, jamais un sondage
    kiel = box(9.1, 53.85, 10.2, 54.4)
    k = 0
    if zone.intersects(kiel) and bbox[3] > 53.9:
        o, s, e, h = kiel.bounds
        r = overpass_q(f'way["waterway"="canal"]["name"~"^Nord-Ostsee-Kanal"]({s},{o},{h},{e});out geom;')
        lignes = [shapely.LineString([(q["lon"], q["lat"]) for q in w["geometry"]]) for w in r if len(w.get("geometry", [])) > 1]
        # entre les écluses de Brunsbüttel et de Kiel-Holtenau seulement : l'axe OpenStreetMap déborde dans l'Elbe et le fjord
        axe = shapely.line_merge(shapely.union_all(lignes)).intersection(box(9.148, 53.898, 10.140, 55))
        if axe.geom_type == "MultiLineString":
            axe = shapely.line_merge(axe)
        for ouest, morceau in ((True, axe.intersection(box(9, 53, 9.87, 55))), (False, axe.intersection(box(9.87, 53, 10.3, 55)))):
            for g in getattr(morceau, "geoms", [morceau]):
                g = g.intersection(zone)
                for q in getattr(g, "geoms", [g]):
                    if q.geom_type != "LineString" or q.length < .01:
                        continue
                    m = max(1, round(q.length / .12))      # une étiquette tous les 10 km environ
                    for u in range(m):
                        t = shapely.ops.substring(q, u / m, (u + 1) / m, normalized=True)
                        c = t.interpolate(.5, normalized=True)
                        tags = {"seamark:type": "voie_navigable", "seamark:name": "Prof. théorique 11 m",
                                "seamark:information": "Profil officiel : 11 m, fond plat de %d m. Pas un sondage : moins d'eau près des berges. Vérifiez les avis en cours." % (90 if ouest else 44)}
                        k += db.execute("INSERT OR REPLACE INTO objets VALUES(?,?,?,?,?,?,?)",
                                        ("nok/%.4f" % c.x, c.y, c.x, "voie_navigable", tags["seamark:name"], json.dumps(tags, ensure_ascii=False),
                                         json.dumps([[[round(x, 6), round(y, 6)] for x, y in t.simplify(.00005).coords]]))).rowcount
    a = M.get("attribution", "")
    for x in credits:
        if x not in a:
            db.execute("UPDATE metadata SET value=? WHERE name='attribution'", (a + " · " + x,))
    n -= nettoie(db); db.execute("INSERT INTO metadata(name, value) VALUES('militaire', ?)", (str(n) + "/2",))
    db.commit(); db.close()
    print("zones militaires ajoutées :", n, "; canal de Kiel :", k, flush=True)
    return n + k

if __name__ == "__main__":
    import shapely.ops
    main(sys.argv[1], [float(v) for v in sys.argv[2:6]])
