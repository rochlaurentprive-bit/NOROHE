"""Prépare les fonds des cartes intérieures « met diepte » de Rijkswaterstaat (S-57, Zélande et Waddenzee) pour ienc.py.
Usage : python3 ienc_prepare.py <dossier ENC_ROOT> <sortie.npz> <ouest> <est> <sud> <nord> [mailles par degré, 3840]
Sondes et courbes tous les 50 cm, comptées sous le zéro des cartes. Chaque maille garde la profondeur moyenne de ses quatre quarts, comme la carte officielle,
sans jamais dépasser une sonde qui s'y trouve (le minimum de la maille décalait les lignes de fond de 5 à 10 m vers le large)."""
import glob, os, sys
os.environ["OGR_S57_OPTIONS"] = "SPLIT_MULTIPOINT=ON,ADD_SOUNDG_DEPTH=ON,UPDATES=APPLY"
import fiona, numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import distance_transform_edt
from shapely.geometry import Polygon, shape, box

N = int(sys.argv[7]) if len(sys.argv) > 7 else 3840; K = 2; F = N * K; T = 600
PLUS = {"DEPARE", "LNDARE", "UNSARE", "SOUNDG", "DEPCNT", "M_COVR"}

def polys(g):
    return [g] if g.geom_type == "Polygon" else [q for q in getattr(g, "geoms", []) if q.geom_type == "Polygon"]

def main(dossier, sortie, o, e, s, n):
    j0, j1, i0, i1 = round(o * N) * K, round(e * N) * K, round((90 - n) * N) * K, round((90 - s) * N) * K
    W = (j1 - j0, i1 - i0); X = lambda lo: lo * F - j0; Y = lambda la: (90 - la) * F - i0
    cadre = box(o - .01, s - .01, e + .01, n + .01); Q, P, sans, dates, SO = [], [], [], [], []
    for f in sorted(glob.glob(dossier + "/**/*.000", recursive=True)):
        r = {}
        for l in fiona.listlayers(f):
            if l.upper() in PLUS:
                with fiona.open(f, layer=l) as c:
                    r.setdefault(l.upper(), []).extend((dict(x["properties"]), shape(x["geometry"])) for x in c if x["geometry"])
            elif l == "DSID":
                with fiona.open(f, layer=l) as c: dates.append(next(iter(c))["properties"]["DSID_ISDT"])
        cov = [q for a, g in r.get("M_COVR", []) for q in polys(g) if a.get("CATCOV") == 1]
        if not any(q.intersects(cadre) for q in cov): continue
        if len(r.get("DEPARE", [])) < 10 and len(r.get("SOUNDG", [])) > 1000:
            print("zones de profondeur absentes, fonds tirés des sondes :", os.path.basename(f)); sans += cov
        for u in ("DEPARE", "LNDARE", "UNSARE"):
            for a, g in r.get(u, []):
                v1, v2 = a.get("DRVAL1"), a.get("DRVAL2")
                if u != "DEPARE" or v1 is None or v2 is None or v1 <= -20: v1 = v2 = -999   # terre, non relevé, au-dessus de 4 m
                Q += [(Polygon(q.exterior).area, q, v1, v2) for q in polys(g) if q.intersects(cadre)]   # surface du contour, trous compris : un anneau se peint AVANT le creux qu'il entoure
        for a, g in r.get("SOUNDG", []):
            v = a.get("DEPTH") if a.get("DEPTH") is not None else getattr(g, "z", None)
            if g.geom_type == "Point" and v is not None: P.append(np.array([[g.x, g.y, v]])); SO.append((g.x, g.y, v))
        for a, g in r.get("DEPCNT", []):
            if a.get("VALDCO") is None: continue
            for l in ([g] if g.geom_type == "LineString" else getattr(g, "geoms", [])):
                c = np.array(l.coords)[:, :2]; P.append(np.c_[c, np.full(len(c), a["VALDCO"])])
    f = lambda r: [(X(a) - .5, Y(b) - .5) for a, b, *_ in r.coords]
    d1, d2 = Image.new("F", W, -999), Image.new("F", W, -999); D1, D2 = ImageDraw.Draw(d1), ImageDraw.Draw(d2)
    for q in sans: D1.polygon(f(q.exterior), fill=-4.0); D2.polygon(f(q.exterior), fill=99.0)
    libre = np.array(d2) > 90 if sans else None
    Q.sort(key=lambda t: -t[0])
    for _, q, a, b in Q: D1.polygon(f(q.exterior), fill=float(a)); D2.polygon(f(q.exterior), fill=float(b))
    d1, d2 = np.array(d1), np.array(d2); del Q
    S = np.concatenate(P); del P
    S = S[np.isfinite(S).all(1) & (S[:, 0] > o - .02) & (S[:, 0] < e + .02) & (S[:, 1] > s - .02) & (S[:, 1] < n + .02)]
    x, y = X(S[:, 0]), Y(S[:, 1]); c = np.floor(x * 2).astype(np.int64) * 10000000 + np.floor(y * 2).astype(np.int64)
    k = np.lexsort((S[:, 2], c)); _, u = np.unique(c[k], return_index=True); k = k[u]; x, y, v = x[k], y[k], S[k, 2].astype("f4"); del S, c
    print("points", len(v), "cellules du", min(dates), "au", max(dates), flush=True)
    if sans:   # sans zones de profondeur : seulement à moins de 200 m d'une sonde ou d'une courbe
        t = np.ones(d1.shape, bool); g = (x >= 0) & (x < W[0]) & (y >= 0) & (y < W[1]); t[y[g].astype(int), x[g].astype(int)] = False
        loin = distance_transform_edt(t, sampling=(14.5, 8.8)) > 200; d1[libre & loin & (d2 > 90)] = -999; del t, loin
    ok = d1 > -900; z = np.full(ok.shape, np.nan, "f4")
    for a in range(0, W[1], T):
        for b in range(0, W[0], T):
            m = ok[a:a + T, b:b + T]
            if not m.any(): continue
            g = (x > b - 60) & (x < b + T + 60) & (y > a - 60) & (y < a + T + 60)
            if g.sum() < 4: continue
            ii, jj = np.nonzero(m)
            try: z[a + ii, b + jj] = LinearNDInterpolator(np.c_[x[g], y[g]], v[g])(np.c_[b + jj + .5, a + ii + .5])
            except Exception as ex: print("tuile", a, b, str(ex)[:60])
    haut = (d2 > 90) & ~np.isfinite(z); ok &= ~haut
    z = np.where(np.isfinite(z), np.clip(z, d1, d2), d1)      # toujours dans la tranche officielle ; sans sonde voisine, sa limite haute
    z = np.where(ok, z, 0).astype("f4").reshape(W[1] // K, K, W[0] // K, K).sum((1, 3)); nb = ok.reshape(W[1] // K, K, W[0] // K, K).sum((1, 3))
    with np.errstate(all="ignore"): z = np.where(nb > 0, z / nb, np.inf)
    so = np.array(SO); a = (Y(so[:, 1]) // K).astype(int); b = (X(so[:, 0]) // K).astype(int); g = (a >= 0) & (a < z.shape[0]) & (b >= 0) & (b < z.shape[1])
    v0 = z.copy(); np.minimum.at(z, (a[g], b[g]), so[g, 2]); z = np.where(np.isfinite(v0), z, np.inf)
    q = np.where(np.isfinite(z), np.floor(np.where(np.isfinite(z), z, 0) * 10 + 1e-3), -32768).astype("<i2")
    print("mailles", (q > -32768).sum(), "de", q[q > -32768].min() / 10, "à", q.max() / 10, "m")
    np.savez_compressed(sortie, q=q, i=i0 // K, j=j0 // K, n=N, date=max(dates))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], *map(float, sys.argv[3:7]))
