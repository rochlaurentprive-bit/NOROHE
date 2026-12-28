"""Nord des Pays-Bas : relevé 1 m de Rijkswaterstaat (CC0, mai 2026, altitudes NAP) ramené au zéro des cartes.
Eaux à marée : plus basses mers astronomiques (grille NLLAT2018). Canal de la mer du Nord et Amsterdam-Rhin : niveau le plus bas tenu, NAP - 0,55 m.
Fleuves et autres eaux fermées : niveau inconnu ici, laissés de côté.
Usage : python3 nl1m_prepare.py <dossier des extraits> <dossier nllat2018/nlgeo2018> <sortie.npz>"""
import glob, os, sys, numpy as np, tifffile
from PIL import Image, ImageDraw
from eaux_closes import CLOS
N = 3840; O, E, S, H = 4.5, 7.25, 52.0, 53.5
CANAL = [(4.60, 52.33), (4.60, 52.48), (4.90, 52.45), (4.965, 52.39), (4.965, 52.375), (5.12, 52.20), (5.14, 52.02), (4.98, 52.02), (4.93, 52.33)]

def grille(f):
    with tifffile.TiffFile(f) as t:
        p = t.pages[0]; s = p.tags["ModelPixelScaleTag"].value; c = p.tags["ModelTiepointTag"].value
        a = p.asarray().astype("f8"); a = a[..., 0] if a.ndim == 3 and a.shape[-1] < 5 else (a[0] if a.ndim == 3 else a)
        return a, c[3], c[4], s[0], s[1]

def lat_nap(d, lo, la):
    """Hauteur du NAP au-dessus des plus basses mers, m (NaN hors grille)."""
    r = []
    for n in ("nlgeo2018.tif", "nllat2018.tif"):
        a, x, y, u, v = grille(os.path.join(d, n)); a = np.where(np.abs(a) > 200, np.nan, a)
        i = np.clip(np.round((y - la) / v).astype(int), 0, a.shape[0] - 1); j = np.clip(np.round((lo - x) / u).astype(int), 0, a.shape[1] - 1); r.append(a[i, j])
    return r[0] - r[1]

def masque(poly, w, h):
    im = Image.new("1", (w, h)); ImageDraw.Draw(im).polygon([((x - O) * N, (H - y) * N) for x, y in poly], fill=1); return np.array(im)

def main(d, g, sortie):
    w, h = round((E - O) * N), round((H - S) * N); Q = np.full((h, w), np.nan, "f4")
    for f in glob.glob(d + "/nl_*_average.tif"):
        o, s, e, n = map(float, os.path.basename(f)[3:-12].split("_"))
        if n <= S: continue
        a = tifffile.imread(f); a = np.where(a < -90, np.nan, a); a, b = a[:a.shape[0] // 2 * 2, :a.shape[1] // 2 * 2], 0
        with np.errstate(all="ignore"):
            m = a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2); k = np.isfinite(m).sum((1, 3)); m = np.where(k > 0, np.nansum(m, (1, 3)) / np.maximum(k, 1), np.nan)
        i, j = round((H - n) * N), round((o - O) * N); l = min(m.shape[0], h - i); Q[i:i + l, j:j + m.shape[1]] = m[:l]
    la = H - (np.arange(h) + .5) / N; lo = O + (np.arange(w) + .5) / N; clos, canal = masque(CLOS, w, h), masque(CANAL, w, h); z = np.full((h, w), np.nan, "f4")
    for i in range(0, h, 256):
        X, Y = np.meshgrid(lo, la[i:i + 256]); z[i:i + 256] = -Q[i:i + 256] - lat_nap(g, X, Y)
    z[clos] = np.nan; z[la < 52.35] = np.nan; z = np.where(canal, -Q - .55, z); z[z < -3.5] = np.nan
    np.savez_compressed(sortie, q=np.where(np.isfinite(z), np.floor(np.nan_to_num(z) * 10 + 1e-3), -32768).astype("<i2"), i=round((90 - H) * N), j=round(O * N), date="202605n", prime=1)
    print("%d mailles" % np.isfinite(z).sum())

if __name__ == "__main__":
    for n, x, y, v in (("IJmuiden", 4.555, 52.463, 1.03), ("Terschelling Noordzee", 5.33, 53.44, 1.60), ("Texel Noordzee", 4.73, 53.12, 1.43), ("Oudeschild", 4.85, 53.04, 1.17), ("Den Oever", 5.045, 52.935, 1.15), ("Nes", 5.77, 53.43, 1.72), ("Eemshaven", 6.83, 53.45, 1.92), ("Delfzijl", 6.93, 53.33, 2.23)):
        c = float(lat_nap(sys.argv[2], np.array([[x]]), np.array([[y]]))[0, 0]); print("%-22s calculé %.2f officiel %.2f" % (n, c, v))
    main(*sys.argv[1:4])
