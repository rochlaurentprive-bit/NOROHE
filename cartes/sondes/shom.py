"""Fonds ouverts du Shom (Licence ouverte 2.0) réduits à la maille des cartes. Les archives ne sont pas gardées.
python3 shom.py lots <groupe> <sortie> <i> <n>  : relevé laser Litto3D, i-ième part sur n ; altitude IGN69 la plus haute par maille de 1/7680°, en dm
python3 shom.py mnt <sortie>                    : modèles côtiers comptés sous les plus basses mers ; fond le moins profond par maille de 1/3840°, en dm"""
import glob, hashlib, json, os, re, subprocess, sys, time, urllib.request as u
import numpy as np
UA = {"User-Agent": "NOROHE-cartes/1.0 (github.com/rochlaurentprive-bit/Sailing-Live-Logbook)"}
R = "https://services.data.shom.fr/INSPIRE/telechargement/prepackageGroup/"
def ouvre(x): return u.urlopen(u.Request(x, headers=UA), timeout=180)
def js(x): return json.loads(ouvre(R + x).read())
def prend(g, p):
    for f in js(f"{g}/prepackage/{p}")["downloadFiles"]:
        for essai in range(5):
            try:
                m = hashlib.md5()
                with ouvre(f"{R}{g}/prepackage/{p}/file/{f['fileName']}") as r, open("a.7z", "wb") as w:
                    while b := r.read(1 << 20): w.write(b); m.update(b)
                assert m.hexdigest() == f["fileMd5"], "somme de contrôle"
                yield f["fileName"]; break
            except Exception as e:
                print("essai", essai, p, e, flush=True); time.sleep(20 * (essai + 1))
        else: raise SystemExit("lot impossible : " + p)

class Grille:
    """Assemblage par pavés de 512 mailles : garde la plus grande valeur."""
    def __init__(s, n): s.n = n; s.p = {}
    def ajoute(s, lon, lat, v):
        j = np.floor(lon * s.n).astype(np.int64); i = np.floor((90 - lat) * s.n).astype(np.int64); c = (i // 512) * 1000000 + (j // 512 + 500000)
        for k in np.unique(c):
            m = c == k; a = s.p.setdefault(int(k), np.full((512, 512), -32768, "<i2")); np.maximum.at(a, (i[m] % 512, j[m] % 512), v[m])
    def ecrit(s, f):
        k = sorted(s.p); np.savez_compressed(f, n=s.n, li=[q // 1000000 for q in k], co=[q % 1000000 - 500000 for q in k], q=np.array([s.p[q] for q in k], "<i2").reshape(-1, 512, 512))
        print(f, len(k), "pavés", os.path.getsize(f) // 1000, "ko", flush=True)

def asc(f):
    with open(f) as h:
        e = {}
        while len(e) < 6 and (l := h.readline().split()): e[l[0].lower()] = float(l[1])
        z = np.array(h.read().split(), "f4")
        if z.size != int(e["nrows"]) * int(e["ncols"]):
            print("DALLE ÉCARTÉE (valeurs manquantes)", os.path.basename(f), z.size, flush=True); e["nrows"] = e["ncols"] = 0; z = z[:0]
        z = z.reshape(int(e["nrows"]), int(e["ncols"]))
    d = e["cellsize"]; x0 = e.get("xllcorner", e.get("xllcenter", 0) - d / 2); y0 = e.get("yllcorner", e.get("yllcenter", 0) - d / 2)
    return z, x0 + (np.arange(z.shape[1]) + .5) * d, y0 + (z.shape[0] - np.arange(z.shape[0]) - .5) * d

def lots(g, sortie, i, n):
    from pyproj import Transformer
    T = Transformer.from_crs(2154, 4326, always_xy=True); L = sorted(q["prepackageName"] for q in js(g)["prepackageResources"])[i::n]; G = Grille(7680); tot = 0
    for p in L:
        for nom in prend(g, p):
            t = os.path.getsize("a.7z"); tot += t; l = [x.split(" = ", 1)[1] for x in subprocess.run(["7z", "l", "-slt", "a.7z"], capture_output=True, text=True).stdout.splitlines() if x.startswith("Path = ")]
            v = [x for x in l if re.search(r"5M", os.path.basename(x), re.I) and x.lower().endswith(".asc")] or [x for x in l if re.search(r"MNT.?5|5m", x, re.I) and x.lower().endswith(".asc")]
            if p == L[0]: print("contenu", nom, t, len(l), l[:3], [x for x in l if x.lower().endswith(".asc")][:4], flush=True)
            assert v or not any(x.lower().endswith(".asc") for x in l), l[:20]
            if not v: print("sans maille de 5 m :", p, l[-3:]); continue
            open("l.txt", "w").write("\n".join(v)); subprocess.run(["rm", "-rf", "x"]); subprocess.run(["7z", "x", "-y", "-ox", "a.7z", "@l.txt"], check=True, stdout=subprocess.DEVNULL); os.remove("a.7z"); k = 0
            for f in glob.glob("x/**/*.asc", recursive=True) + glob.glob("x/**/*.ASC", recursive=True):
                z, x, y = asc(f); m = (z > -200) & (z < 25)
                if not m.any(): continue
                X, Y = np.meshgrid(x, y); lo, la = T.transform(X[m], Y[m]); G.ajoute(lo, la, np.ceil(z[m] * 10 - 1e-3).astype("<i2")); k += int(m.sum())
            print(p, t // 1000000, "Mo", len(v), "dalles", k, "points", flush=True)
    G.ecrit(f"{sortie}/{g}_{i:02d}.npz"); print("total", tot // 1000000, "Mo")

def mnt(sortie):
    from netCDF4 import Dataset
    for g, p in (("MNT_COTIER_DETROIT_PDC_20m_TANDEM_PACK_DL", "MNT_COTIER_DETROIT_PAS-DE-CALAIS_TANDEM_PBMA"), ("MNT_COTIER_PORT_BSM_TANDEM_10m_PBMA_4326_PACK_DL", "MNT_COTIER_PORT_BSM_TANDEM_PBMA"),
                 ("MNT_COTIER_GNB_PAPI_SM_20m_PACK_DL", "MNT_COTIER_GOLFE_NORMAND_BRETON_PAPI_PBMA"), ("MNT_COTIER_PORT_SM_PAPI_SM_5m_PACK_DL", "MNT_COTIER_PORT_SAINT-MALO_PAPI_PBMA")):
        G = Grille(3840)
        for nom in prend(g, p):
            subprocess.run(["rm", "-rf", "x"]); subprocess.run(["7z", "x", "-y", "-ox", "a.7z"], check=True, stdout=subprocess.DEVNULL); f = glob.glob("x/**/*.grd", recursive=True)[0]
            d = Dataset(f); print(p, {k: v.shape for k, v in d.variables.items()}, flush=True)
            V = d.variables; x = next((V[k][:] for k in ("lon", "x", "longitude") if k in V), None); y = next((V[k][:] for k in ("lat", "y", "latitude") if k in V), None); z = np.ma.filled(next(V[k] for k in V if V[k].ndim == 2)[:].astype("f4"), np.nan)
            print("lon", x[0], x[-1], "lat", y[0], y[-1], "z", np.nanmin(z), np.nanmax(z), flush=True)
            for a in range(0, z.shape[0], 200):
                w = z[a:a + 200]; m = np.isfinite(w) & (w > -200) & (w < 25)
                if m.any(): X, Y = np.meshgrid(x, y[a:a + 200]); G.ajoute(X[m], Y[m], np.ceil(w[m] * 10 - 1e-3).astype("<i2"))
        G.ecrit(f"{sortie}/{p}.npz")

if __name__ == "__main__":
    a = sys.argv; lots(a[2], a[3], int(a[4]), int(a[5])) if a[1] == "lots" else mnt(a[2])
