"""Un fond ne peut pas découvrir plus haut que la plus grande marée du lieu : au-delà, le modèle marin a donné l'altitude du terrain.
 - près d'une valeur plausible (roche, pied de falaise) : la maille reste un danger, plafonnée à la plus grande marée ;
 - loin de toute valeur plausible (fleuve, lac dans les terres) : profondeur inconnue.
Une maille vide est franchissable pour le routage : on n'efface donc jamais une maille haute au milieu de la mer.
Usage : python3 estran.py <profondeurs.mbtiles>"""
import json, sqlite3, sys, zlib
import numpy as np
from scipy.ndimage import binary_dilation

VIDE = -2147483648
# amplitude totale approchée de la marée (plus hautes - plus basses mers astronomiques, m), arrondie par excès : lon, lat, m
MAREE = [(-1.5, 48.65, 15.5), (-2.0, 48.65, 14), (-1.6, 48.84, 15), (-2.7, 48.55, 13.5), (-3.1, 48.85, 11.5), (-4.0, 48.73, 10), (-4.6, 48.35, 8.5), (-4.6, 48.03, 6.8),
 (-3.9, 47.85, 6), (-3.35, 47.7, 6), (-2.9, 47.5, 6.3), (-2.2, 47.2, 7), (-1.2, 46.15, 7.2), (-1.1, 45.55, 6.5), (-0.75, 45.2, 6.5), (-1.2, 44.65, 5.3), (-1.6, 43.45, 5.2),
 (-2.1, 49.2, 13), (-2.55, 49.45, 10.7), (-2.2, 49.72, 8.5), (-1.8, 49.35, 12.5), (-1.6, 49.67, 7.8), (-1.2, 49.6, 7.8), (-0.3, 49.32, 8.8), (0.15, 49.47, 9.2), (0.4, 49.77, 10), (1.1, 49.95, 11),
 (1.5, 50.2, 11.8), (1.58, 50.55, 10.7), (1.6, 50.75, 10), (1.85, 50.98, 8.6), (2.35, 51.06, 7), (2.75, 51.16, 6.3), (3.2, 51.36, 5.8), (3.6, 51.43, 6), (4.2, 51.35, 7), (4.35, 51.22, 7.5),
 (3.7, 51.65, 4.5), (4.2, 51.55, 5.2), (4.1, 51.98, 3.4), (4.55, 52.46, 3.1), (4.75, 52.96, 3), (5.4, 53.18, 3.6), (5.2, 53.4, 3.6), (6.2, 53.42, 4), (6.9, 53.4, 4.8), (7.2, 53.33, 5.3),
 (7.4, 53.25, 5), (7.2, 53.7, 4.2), (8.15, 53.53, 5.6), (8.55, 53.55, 5.6), (8.5, 53.2, 6), (8.75, 53.1, 6), (8.7, 53.87, 4.7), (9.5, 53.65, 4.7), (9.95, 53.54, 5.3), (7.9, 54.18, 3.8),
 (8.85, 54.12, 5), (9.0, 54.47, 5.3), (8.65, 54.75, 4.6), (8.3, 54.9, 3.2), (8.4, 55.47, 2.9), (8.1, 56.1, 1.8), (8.2, 56.7, 1.2), (8.6, 57.1, 1), (9.96, 57.6, 1), (10.6, 57.7, 1),
 (1.35, 51.12, 8.2), (0.95, 51.05, 9.5), (0.6, 50.85, 9.5), (0.0, 50.77, 8.3), (-0.8, 50.75, 6.5), (-1.3, 50.75, 5.5), (-1.95, 50.68, 3.2), (-2.45, 50.58, 3.6), (-3.4, 50.6, 5.7), (-4.15, 50.33, 6.6),
 (-5.55, 50.1, 6.8), (-6.3, 49.9, 6.8), (-5.0, 50.5, 8.8), (-4.2, 51.1, 9.5), (-3.2, 51.4, 14), (-2.7, 51.5, 15.5), (-2.4, 51.75, 14), (-4.0, 51.55, 11), (-4.7, 51.65, 9.7), (-5.1, 51.7, 8.6),
 (-4.9, 52.0, 5.8), (-4.1, 52.4, 6), (-4.3, 52.85, 5.7), (-4.6, 53.3, 6.7), (-4.1, 53.25, 8.8), (-3.2, 53.4, 11), (-3.0, 53.45, 11), (-3.0, 53.9, 11.5), (-3.5, 54.6, 10), (-3.3, 54.95, 10.5),
 (-4.5, 54.2, 8), (-4.4, 54.85, 8.5), (-5.1, 54.9, 4), (-4.8, 55.9, 4.5), (-5.5, 55.4, 3.5), (-5.6, 55.4, 2.5), (-6.2, 55.65, 2.6), (-5.5, 56.4, 5), (-6.0, 57.0, 6), (-6.4, 57.7, 6), (-7.2, 57.5, 6),
 (-5.2, 58.0, 6), (-5.0, 58.5, 6), (-3.1, 58.45, 4.8), (-3.0, 59.0, 4.3), (-1.2, 60.2, 2.9), (-4.0, 57.6, 5.5), (-2.1, 57.15, 5.6), (-2.7, 56.4, 6.5), (-3.2, 56.0, 7), (-2.0, 55.8, 5.8),
 (-1.4, 55.0, 6.2), (-1.15, 54.65, 6.5), (-0.6, 54.5, 6.8), (-0.15, 54.1, 7.2), (0.1, 53.58, 8.2), (-0.3, 53.7, 9.3), (-0.7, 53.7, 9), (0.35, 53.1, 8.8), (0.2, 52.85, 9.2), (0.9, 52.98, 7.2), (1.4, 52.9, 6),
 (1.75, 52.5, 3.4), (1.6, 52.0, 4.5), (1.3, 51.95, 5.2), (0.75, 51.45, 7.2), (0.35, 51.45, 8.5), (0.0, 51.5, 9), (1.4, 51.4, 6.2),
 (-6.0, 53.3, 5), (-6.2, 54.0, 6.3), (-5.6, 54.6, 4.8), (-6.4, 52.35, 2.6), (-7.0, 52.2, 5), (-8.3, 51.8, 5), (-9.7, 51.5, 4.3), (-10.3, 52.0, 5), (-9.7, 52.6, 6.3), (-8.7, 52.65, 7.2), (-9.1, 53.2, 6.2),
 (-10.1, 53.9, 5), (-8.6, 54.35, 5.2), (-8.4, 55.0, 5), (-7.3, 55.1, 3.5), (-6.4, 55.2, 2.6), (-5.9, 55.0, 3.2),
 (-3.8, 43.45, 5.5), (-6.0, 43.6, 5.2), (-8.4, 43.4, 5), (-8.8, 42.2, 4.6), (-8.8, 41.1, 4.3), (-9.3, 38.7, 4.4), (-8.9, 38.5, 4.4), (-8.6, 37.1, 4.4), (-7.0, 37.1, 4.2), (-6.3, 36.5, 4.3), (-5.6, 36.0, 2), (-5.3, 36.1, 1.4),
 (-6.8, 34.0, 4.3), (-9.8, 31.5, 4.4), (-10.0, 29.5, 4.2), (-13.5, 28.5, 3.5), (-15.4, 28.1, 3.2), (-17.8, 28.7, 3), (-16.9, 32.6, 3), (-25.7, 37.7, 2.2), (-28.0, 38.6, 2), (-31.2, 39.4, 1.8), (-24.0, 16.0, 2), (-17.0, 26.0, 2.8),
 (10.5, 59.0, 1), (11.5, 58.0, .8), (11.0, 56.5, .9), (12.6, 55.8, .8), (10.2, 54.5, .8), (8.0, 58.0, .8), (5.6, 58.9, 1.2), (5.2, 60.4, 2.1), (5.0, 61.6, 2.6), (6.2, 62.5, 2.9), (7.8, 63.1, 3.1), (10.4, 63.45, 3.8),
 (11.2, 64.9, 3.4), (13.0, 66.2, 3.4), (14.4, 67.3, 3.7), (14.5, 68.2, 4), (17.4, 68.4, 4.2), (19.0, 69.6, 3.6), (23.5, 70.6, 3.5), (28.0, 70.9, 3.9), (31.0, 70.3, 4.3), (31.0, 69.8, 4.3),
 (-22.0, 64.2, 5.2), (-22.8, 65.2, 5.6), (-23.2, 66.1, 3.4), (-20.0, 66.0, 2), (-18.0, 66.0, 1.9), (-14.0, 65.0, 2.4), (-19.0, 63.4, 3.4), (-6.8, 62.0, 2.9),
 (14, 54, .6), (18, 57, .6), (21, 60, .6), (28, 60, .8), (20, 63, .6), (23, 65.5, .7),
 (-3, 36.3, 1), (0, 39, .6), (3, 40, .6), (4, 43, .6), (9, 43.5, .6), (9, 40, .6), (13, 41, .7), (14, 36.5, .7), (18, 39.5, .6), (12.5, 45.3, 1.6), (13.6, 45.7, 1.5), (14.5, 43.5, .9), (19, 41.5, .7), (21, 38, .6), (25, 36, .6),
 (24, 40, .8), (28, 36, .7), (33, 35, .8), (35, 33, .8), (30, 31.3, .8), (20, 32, .8), (13, 33, 1), (10.4, 34, 2.4), (11, 36.5, .8), (5, 37, .6)]
_L = np.array(MAREE)

def maree(lon, lat):
    """Plus grande marée du lieu : la plus forte des stations à moins de 35 km, sinon moyenne des trois plus proches."""
    d = np.hypot((_L[:, 0] - lon) * np.cos(np.radians(lat)), _L[:, 1] - lat) * 111.32
    i = np.argsort(d)[:3]; p = 1 / (d[i] + 3) ** 2; m = (p * _L[i, 2]).sum() / p.sum(); pres = d < 35
    return max(m, _L[pres, 2].max()) if pres.any() else m

def main(carte):
    db = sqlite3.connect(carte); M = dict(db.execute("SELECT name, value FROM metadata"))
    if "estran" in M or "grille" not in M or "NAP" in M.get("name", ""): print("altitudes déjà revues"); return 0
    G = json.loads(M["grille"]); B = G["bloc"]; K = max(4, round(500 / (G["py"] * 111320)))        # 500 m autour
    lit = lambda c, l: (lambda r: np.frombuffer(zlib.decompress(r[0]), "<i4").reshape(B, B) if r else None)(db.execute("SELECT data FROM grille WHERE col=? AND lig=?", (c, l)).fetchone())
    neuf, plaf, vide, S = [], 0, 0, 4
    for c, l in db.execute("SELECT col, lig FROM grille").fetchall():
        a = lit(c, l)
        if not ((a != VIDE) & (a < -5)).any(): continue
        x = G["o"] + (c + (np.arange(S) + .5) / S) * B * G["px"]; y = G["n"] - (l + (np.arange(S) + .5) / S) * B * G["py"]
        h = np.array([[maree(u, v) for u in x] for v in y]); h = np.round(np.maximum(h, .4) * 10).astype(int)
        h = np.repeat(np.repeat(h, B // S, 0), B // S, 1); tol = np.maximum(3, h // 10)                          # un dixième de marge
        haut = (a != VIDE) & (a < -(h + tol))
        if not haut.any(): continue
        g = np.full((B + 2 * K, B + 2 * K), VIDE, "<i4"); g[K:-K, K:-K] = a
        for u in (-1, 0, 1):
            for v in (-1, 0, 1):
                if (u or v) and (t := lit(c + u, l + v)) is not None:
                    sx = {-1: (slice(0, K), slice(B - K, B)), 0: (slice(K, K + B), slice(0, B)), 1: (slice(K + B, None), slice(0, K))}
                    g[sx[v][0], sx[u][0]] = t[sx[v][1], sx[u][1]]
        # plausible : de l'eau (plus de 1 m) ou un estran dans la marée, à moins de 500 m
        H = np.pad(h + tol, K, mode="edge"); ok = (g != VIDE) & (g > 10); pres = binary_dilation(ok, np.ones((3, 3), bool), iterations=K)[K:-K, K:-K]
        a = a.copy(); q = haut & pres; a[q] = -h[q]; r = haut & ~pres; a[r] = VIDE; plaf += q.sum(); vide += r.sum(); neuf.append((c, l, a))
    for c, l, a in neuf:
        if (a != VIDE).any(): db.execute("UPDATE grille SET data=? WHERE col=? AND lig=?", (zlib.compress(a.tobytes(), 9), c, l))
        else: db.execute("DELETE FROM grille WHERE col=? AND lig=?", (c, l))
    km = G["px"] * G["py"] * 111.32 ** 2 * np.cos(np.radians(G["n"] - G["h"] * G["py"] / 2))
    print("altitudes : %.1f km² plafonnés à la marée, %.1f km² rendus inconnus (surtout sous la terre, invisibles)" % (plaf * km, vide * km), flush=True)
    db.execute("INSERT INTO metadata(name, value) VALUES('estran', '1')"); db.commit(); db.execute("VACUUM"); db.close(); return int(plaf + vide)

if __name__ == "__main__":
    main(sys.argv[1])
