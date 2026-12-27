"""Relevés fins de la mer et des estuaires, ramenés au zéro des cartes (plus basses mers) :
 - Pays-Bas : Rijkswaterstaat 20 m (CC0, réf. NAP), corrigé par la grille officielle NSGI (LAT - NAP, CC BY 4.0) ;
 - Allemagne : modèles DGM-W de la WSV (réf. NHN), corrigés par le Seekartennull 2026 des marégraphes.
La maille est affinée ; chaque maille prend la valeur la MOINS profonde du relevé (prudence).
Usage : python3 fins_mer.py <profondeurs.mbtiles> <zone>"""
import glob, json, math, os, sqlite3, subprocess, sys, zipfile, zlib
import numpy as np, tifffile
from PIL import Image, ImageDraw
import lacs

VIDE = -2147483648
KD = "https://www.kuestendaten.de/media/zdm/"
E = KD + "portaltideelbe/Allgemeine_Informationen/Archiv/GIS/"
W = KD + "portaltideweser/Allgemeine_Informationen/Archiv/GIS/"
V = "https://via.bund.de/wsv/inspire/download/el/"
SOURCES = {
    "rws": ["https://downloads.rijkswaterstaatdata.nl/bodemhoogte_20mtr/bodemhoogte_20mtr.tif"],
    "ems": [V + k + ".zip" for k in ("1191_km0_20", "1191_km20_40", "1191_km40_60", "1191_km60_68", "7080_km67_80", "7080_km80_100")],
    "jade": [W + "DGM-W_Jade_2018/DGM-W_2018_Jade_5x5m.zip"],
    "weser": [W + "DGM-W_2021/DGM-W_2021_Weser_Nordsee_2x2m_GeoTiff.zip"],
    "aelbe": [E + "DGM-W_Aussenelbe_2024_1x1m/Geotiff/DGM-W_2024_Aussenelbe_1x1m_Teil%d.tif" % i for i in (1, 2, 3)],
    "elbe": [E + "DGM-W_Unterelbe_2022_1x1m/DGM-W_Unterelbe_2022_geotiff_2x2m.zip"]}
# zone : (affinage de la maille, relevés du moins au plus prioritaire)
ZONES = {"3-belgique-zelande": (1, ["rws"]), "4-pays-bas": (4, ["rws", "ems"]),
         "5-allemagne-nord": (4, ["rws", "ems", "jade", "weser", "aelbe", "elbe"]),
         "6-allemagne-baltique": (2, ["elbe"]), "kiel-canal": (4, ["aelbe", "elbe"])}
# Seekartennull 2026 en m sous NHN (GDWS, décembre 2025) ; positions approchées des marégraphes
SKN = [(6.661, 53.577, 1.79), (6.748, 53.557, 1.82), (6.842, 53.494, 2.00), (6.927, 53.434, 2.06), (7.032, 53.328, 2.26),
       (7.186, 53.337, 2.39), (7.260, 53.321, 2.43), (7.400, 53.295, 2.35), (7.436, 53.216, 2.27), (7.361, 53.163, 2.30),
       (7.158, 53.696, 1.84), (7.502, 53.723, 1.87), (7.682, 53.750, 1.94), (7.868, 53.776, 2.08), (7.984, 53.767, 2.13),
       (8.093, 53.772, 2.25), (8.047, 53.699, 2.36), (8.149, 53.669, 2.49), (8.155, 53.590, 2.46), (8.150, 53.530, 2.64),
       (8.145, 53.514, 2.64), (8.128, 53.863, 2.11), (8.445, 53.639, 2.51), (8.309, 53.719, 2.42), (8.568, 53.545, 2.64),
       (8.486, 53.464, 2.62), (8.502, 53.380, 2.45), (8.488, 53.324, 2.33), (8.476, 53.265, 2.24), (8.521, 53.203, 2.11),
       (8.622, 53.170, 2.11), (8.315, 53.984, 2.13), (8.315, 54.014, 2.13), (8.468, 53.970, 2.17), (8.658, 53.956, 2.04),
       (8.636, 53.942, 2.04), (8.717, 53.868, 2.01), (8.871, 53.834, 1.97), (9.029, 53.856, 1.92), (9.126, 53.888, 1.90),
       (9.318, 53.863, 1.92), (9.410, 53.785, 1.93), (9.460, 53.730, 1.93), (9.494, 53.678, 1.92), (9.527, 53.630, 1.92),
       (9.702, 53.568, 1.92), (9.970, 53.545, 1.90), (8.859, 54.120, 2.22)]
CREDIT = {"rws": "Rijkswaterstaat 20 m (CC0) · NSGI NLLAT2018 (CC BY 4.0)", "de": "WSV, kuestendaten.de (dl-de/zero-2-0)"}

def sh(*a):
    subprocess.run(a, check=True)

def prend(url):
    f = "src_" + os.path.basename(url)
    if not os.path.exists(f):
        sh("curl", "-sSfL", "--retry", "5", "--retry-all-errors", "--retry-delay", "20", "--connect-timeout", "40",
           "--speed-limit", "20000", "--speed-time", "120", "-A", "Mozilla/5.0", "-o", f + ".part", url)
        os.rename(f + ".part", f)
    if not f.endswith(".zip"):
        return [f]
    d = f[:-4]
    if not os.path.isdir(d):
        with zipfile.ZipFile(f) as z:
            z.extractall(d)
        os.remove(f)
    return sorted(g for g in glob.glob(d + "/**/*", recursive=True) if g.lower().endswith((".tif", ".tiff", ".asc")) or g.endswith("w001001.adf"))

def projection(f):
    j = json.loads(subprocess.run(["gdalinfo", "-json", f], check=True, capture_output=True, text=True).stdout)
    x = j["cornerCoordinates"]["center"][0]
    print("  ", f, j["size"], [round(v) for v in j["cornerCoordinates"]["upperLeft"]], j["geoTransform"][1], "nodata", j["bands"][0].get("noDataValue"), flush=True)
    if "rws" in f or "20mtr" in f:
        return "EPSG:28992"
    return "EPSG:4647" if x > 3e7 else "EPSG:31467" if 3e6 < x < 4e6 else "EPSG:31466" if 2e6 < x < 3e6 else "EPSG:25832"

def decalage_nl():
    """Interpolateur LAT - NAP (négatif), prolongé au plus proche dans les bras de mer."""
    r = {}
    for n in ("nllat2018", "nlgeo2018"):
        f = "nl_nsgi_%s.tif" % n
        if not os.path.exists(f):
            sh("curl", "-sSfL", "--retry", "5", "-o", f, "https://cdn.proj.org/" + f)
        sh("gdalwarp", "-q", "-overwrite", "-te", "2.0", "51.0", "7.6", "54.6", "-tr", "0.01", "0.01", "-r", "bilinear",
           "-dstnodata", "-9999", "-ot", "Float32", f, n + ".tif")
        a = tifffile.imread(n + ".tif")
        r[n] = np.where((a < -500) | (a == 0), np.nan, a)
    d = r["nllat2018"] - r["nlgeo2018"]
    d[(d > -0.5) | (d < -4)] = np.nan
    for _ in range(60):      # prolongement de proche en proche
        t = np.isnan(d)
        if not t.any():
            break
        p = np.pad(d, 1, constant_values=np.nan)
        v = np.stack([p[1 + i:p.shape[0] - 1 + i, 1 + j:p.shape[1] - 1 + j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
        with np.errstate(all="ignore"):
            m = np.nansum(v, 0) / np.maximum(1, np.isfinite(v).sum(0))
        m[~np.isfinite(v).any(0)] = np.nan
        d = np.where(t, m, d)
    print("LAT - NAP : Vlissingen %.2f, Den Helder %.2f, Lauwersoog %.2f" % tuple(d[int((54.6 - la) / .01), int((lo - 2) / .01)] for lo, la in ((3.55, 51.44), (4.75, 52.97), (6.2, 53.42))), flush=True)
    return lambda lo, la: d[np.clip(((54.6 - la) / .01).astype(int), 0, d.shape[0] - 1), np.clip(((lo - 2) / .01).astype(int), 0, d.shape[1] - 1)]

def decalage_de(lo, la):
    n = np.zeros(lo.shape, "float32"); p = np.zeros(lo.shape, "float32")
    for x, y, s in SKN:
        w = 1 / (((lo - x) * .59) ** 2 + (la - y) ** 2 + 1e-5) ** 1.5
        n += w * s; p += w
    return -n / p

def terre(db, c, l, B, G):
    r = db.execute("SELECT data FROM cote WHERE col=? AND lig=?", (c, l)).fetchone()
    im = Image.new("1", (B, B))
    if r:
        d = ImageDraw.Draw(im)
        for poly in json.loads(zlib.decompress(r[0])):
            for k, an in enumerate(poly):
                pts = [((x / 1e6 - G["o"]) / G["px"] - c * B, (G["n"] - y / 1e6) / G["py"] - l * B) for x, y in an]
                if len(pts) > 2:
                    d.polygon(pts, fill=0 if k else 1)
    return np.array(im)

# chenal maritime de l'Elbe : environ 14 à 20 m sous le zéro des cartes
TEMOINS = {"elbe": [(53.63, 9.53, 12, 24), (53.565, 9.70, 12, 24)]}

def main(carte, zone):
    if zone not in ZONES:
        return 0
    db = sqlite3.connect(carte)
    M = dict(db.execute("SELECT name, value FROM metadata"))
    if "fins_mer" in M:
        print("relevés fins déjà présents"); return 0
    K, liste = ZONES[zone]
    G0 = json.loads(M["grille"]); B0 = G0["bloc"]
    G = dict(G0, px=G0["px"] / K, py=G0["py"] / K, bloc=B0 * K, w=G0["w"] * K, h=G0["h"] * K)
    B, H, L = G["bloc"], G["h"], G["w"]
    # carte existante, affinée
    ancien = np.full((math.ceil(G0["h"] / B0) * B0, math.ceil(G0["w"] / B0) * B0), np.nan, "float32")
    for c, l, d in db.execute("SELECT col, lig, data FROM grille"):
        g = np.frombuffer(zlib.decompress(d), "<i4").reshape(B0, B0)
        ancien[l * B0:(l + 1) * B0, c * B0:(c + 1) * B0] = np.where(g == VIDE, np.nan, g / 10)
    k = K
    while k > 1:
        ancien = lacs.double(ancien); k //= 2
    neuf = ancien.copy()
    HH, LL = neuf.shape
    lon = (G["o"] + (np.arange(LL) + .5) * G["px"]).astype("float64")
    lat = (G["n"] - (np.arange(HH) + .5) * G["py"]).astype("float64")
    nl = None
    te = ["-te", repr(G["o"]), repr(G["n"] - HH * G["py"]), repr(G["o"] + LL * G["px"]), repr(G["n"]), "-ts", str(LL), str(HH)]
    credits = []
    for nom in liste:
        h = np.full((HH, LL), np.nan, "float32")
        for url in SOURCES[nom]:
            for f in prend(url):
                srs = projection(f)
                sh("gdalwarp", "-q", "-overwrite", "-s_srs", srs, "-t_srs", "EPSG:4326", *te, "-r", "max", "-ot", "Float32",
                   "-dstnodata", "-9999", "-wm", "2000", "-multi", "-co", "COMPRESS=LZW", "-co", "TILED=NO", "-co", "BIGTIFF=IF_SAFER", f, "w.tif")
                a = tifffile.imread("w.tif").astype("float32")
                a[(a < -80) | (a > 50)] = np.nan
                h = np.fmax(h, a) if nom != "rws" else a
                del a
        ok = np.isfinite(h) & (h < 2.6)      # au-dessus : prés salés, digues
        if not ok.any():
            print(nom, "hors de la zone"); continue
        i, j = np.nonzero(ok)
        if nom == "rws":
            nl = nl or decalage_nl()
            s = nl(lon[j], lat[i])
        else:
            s = decalage_de(lon[j].astype("float32"), lat[i].astype("float32"))
        z = s - h[i, j]                       # profondeur sous le zéro des cartes
        a0 = ancien[i, j]
        if nom == "rws":
            # plans d'eau fermés : la carte y compte déjà ce même relevé sous le niveau géré du lac, on n'y touche pas
            P = 32
            e = a0 + h[i, j]
            cle = (i // P).astype(np.int64) * (LL // P + 1) + j // P
            v = np.isfinite(e)
            o = np.lexsort((e[v], cle[v]))
            u, deb, nb = np.unique(cle[v][o], return_index=True, return_counts=True)
            med = e[v][o][deb + nb // 2]
            niveau = np.full(cle.max() + 1, np.nan, "float32"); niveau[u] = med
            lac = ~(niveau[cle] < s * 0.55)   # NaN (rien d'existant alentour) : prudence, on laisse
            lac |= (lon[j] < 3.37) & (lat[i] < 51.45)   # relevé belge, plus fin
            print("rws : %d mailles gardées telles quelles (lacs, Belgique), %d à prendre" % (lac.sum(), (~lac).sum()))
            i, j, z, a0 = i[~lac], j[~lac], z[~lac], a0[~lac]
        t = np.isfinite(a0) & (a0 > 3)
        e = z[t] - a0[t]
        q = np.percentile(e, [5, 25, 50, 75, 95]) if t.sum() > 200 else [np.nan] * 5
        print("%s : %d mailles, écart avec la carte 5/25/50/75/95 %% : %s" % (nom, len(z), np.round(q, 2)), flush=True)
        temoins = [w for w in TEMOINS.get(nom, []) if lon[0] < w[1] - .012 and w[1] + .012 < lon[-1] and lat[-1] < w[0] - .008 and w[0] + .008 < lat[0]]
        if temoins:
            # en amont, la carte de base (EMODnet) est vide ou fausse : on contrôle la profondeur du chenal entretenu, pas l'écart
            for la, lo, mini, maxi in temoins:
                y = (abs(lat[i] - la) < .008) & (abs(lon[j] - lo) < .012)
                p = np.percentile(z[y], 97) if y.any() else np.nan
                print("%s : chenal vers %.3f %.3f : %.1f m" % (nom, la, lo, p), flush=True)
                assert mini < p < maxi, nom + " : référence douteuse, rien n'est publié"
        else:
            assert t.sum() > 200 and abs(q[2]) < 1.2, nom + " : référence douteuse, rien n'est publié"
        neuf[i, j] = z
        credits.append(CREDIT["rws" if nom == "rws" else "de"])
    assert credits
    db.execute("DELETE FROM grille")
    n = 0
    for l in range(HH // B):
        for c in range(LL // B):
            p = neuf[l * B:(l + 1) * B, c * B:(c + 1) * B]
            q = np.where(np.isfinite(p), np.floor(np.nan_to_num(p) * 10), VIDE).astype("<i4")
            sol = terre(db, c, l, B, G) & ~np.isfinite(ancien[l * B:(l + 1) * B, c * B:(c + 1) * B])
            q[sol] = VIDE
            if (q != VIDE).any():
                db.execute("INSERT INTO grille VALUES(?,?,?)", (c, l, zlib.compress(q.tobytes(), 9))); n += 1
    db.execute("UPDATE metadata SET value=? WHERE name='grille'", (json.dumps(G),))
    a = M["attribution"]
    for x in dict.fromkeys(credits):
        if x not in a:
            a += " · " + x
    db.execute("UPDATE metadata SET value=? WHERE name='attribution'", (a,))
    db.execute("INSERT INTO metadata(name, value) VALUES('fins_mer', ?)", (",".join(liste),))
    db.commit(); db.execute("VACUUM"); db.close()
    print("maille %.0f m, %d blocs, %d Mo" % (G["py"] * 111000, n, os.path.getsize(carte) // 1000000), flush=True)
    for y in glob.glob("src_*") + ["w.tif"]:
        subprocess.run(["rm", "-rf", y])
    return n

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
