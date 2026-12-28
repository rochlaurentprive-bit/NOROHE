"""Zones draguées des cartes Inland ENC : profondeur officielle entretenue, pour les bassins sans zone de fond détaillée.
Usage : python3 ienc_dragues.py <sortie.npz> <mailles par degré> <ouest> <est> <sud> <nord> <dossier ENC>"""
import glob, os, sys
os.environ["OGR_S57_OPTIONS"] = "UPDATES=APPLY"
import fiona, numpy as np, shapely
from PIL import Image, ImageDraw
from shapely.geometry import box, shape
s, N, o, e, S, H, d = sys.argv[1], int(sys.argv[2]), *map(float, sys.argv[3:7]), sys.argv[7]
j0, i0 = round(o * N), round((90 - H) * N); w, h = round(e * N) - j0, round((90 - S) * N) - i0; Q = np.full((h, w), -32768, "<i2"); L = []
for f in glob.glob(d + "/**/*.000", recursive=True):
    for l in fiona.listlayers(f):
        if l.upper() != "DRGARE": continue
        with fiona.open(f, layer=l) as c:
            for x in c:
                v = x["properties"].get("DRVAL1")
                if v is not None and .5 <= v < 40 and x["geometry"] and "Polygon" in x["geometry"]["type"]: L.append((v, shapely.make_valid(shape(x["geometry"])), os.path.basename(f)))
for v, g, f in sorted(L, key=lambda t: -t[0]):                         # la moins profonde l'emporte
    for p in getattr(g, "geoms", [g]):
        if p.geom_type != "Polygon" or not p.intersects(box(o, S, e, H)): continue
        x0, y0, x1, y1 = p.bounds; a, b, c, k = int(x0 * N) - j0 - 1, int((90 - y1) * N) - i0 - 1, int(x1 * N) - j0 + 2, int((90 - y0) * N) - i0 + 2
        im = Image.new("1", (c - a, k - b)); q = ImageDraw.Draw(im)
        for n, r in enumerate((p.exterior, *p.interiors)): q.polygon([(X * N - j0 - a - .5, (90 - Y) * N - i0 - b - .5) for X, Y in r.coords], fill=int(n == 0))
        m = np.array(im); u, t, U, T = max(b, 0), max(a, 0), min(k, h), min(c, w)
        if u < U and t < T: Q[u:U, t:T][m[u - b:U - b, t - a:T - a]] = int(v * 10)
np.savez_compressed(s, q=Q, i=i0, j=j0, n=N, date="drg"); print(len(L), "zones draguées,", (Q > -32768).sum(), "mailles ; profondeurs", np.unique([v for v, *_ in L])[:40])
