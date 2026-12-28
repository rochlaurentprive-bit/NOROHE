"""Endroits où les cartes Inland ENC officielles n'indiquent aucun fond (bassins non relevés) : couverture moins zones de fond et terre.
Usage : python3 ienc_sansfond.py <sortie.json> <dossier ENC> [...]"""
import glob, json, os, sys
os.environ["OGR_S57_OPTIONS"] = "UPDATES=APPLY"
import fiona, shapely
from shapely.geometry import shape
R = []
for d in sys.argv[2:]:
    for f in sorted(glob.glob(d + "/**/*.000", recursive=True)):
        L = {}
        for l in fiona.listlayers(f):
            u = l.upper()
            if u in ("M_COVR", "DEPARE", "DRGARE", "LNDARE"):
                with fiona.open(f, layer=l) as c:
                    for x in c:
                        if x["geometry"] and "Polygon" in x["geometry"]["type"] and (u != "M_COVR" or x["properties"].get("CATCOV") == 1): L.setdefault(u, []).append(shapely.make_valid(shape(x["geometry"])))
        if "DEPARE" not in L or "M_COVR" not in L: continue
        r = shapely.union_all(L["M_COVR"]).difference(shapely.union_all([g for k in L if k != "M_COVR" for g in L[k]])).buffer(-.00002).buffer(.00002)
        for g in getattr(r, "geoms", [r]):
            if g.geom_type == "Polygon" and g.area > 1e-8: R.append([[[round(x, 5), round(y, 5)] for x, y in a.coords] for a in (g.exterior, *g.interiors)])
json.dump(R, open(sys.argv[1], "w"), separators=(",", ":")); print(len(R), "endroits sans fond officiel", os.path.getsize(sys.argv[1]) // 1000, "ko")
