"""Bouches du Rhin et de la Meuse : relevé 1 m de Rijkswaterstaat (CC0, réf. NAP) ramené à peu près aux plus basses eaux, valeurs prudentes.
Usage : python3 rws1m_prepare.py <extrait EPSG:4326 à 1/7680°, valeur la moins profonde> <ouest> <nord> <sortie.npz>"""
import sys, numpy as np, tifffile
N = 3840
def main(f, o, n, sortie):
    h = tifffile.imread(f).astype("f4"); h[(h < -80) | (h > 3)] = np.nan
    h = h[:h.shape[0] // 2 * 2, :h.shape[1] // 2 * 2]; a, b = h.shape
    p = np.where(np.isfinite(h), h, -np.inf).reshape(a // 2, 2, b // 2, 2).max((1, 3)); p[~np.isfinite(p)] = np.nan
    la = (n - (np.arange(a // 2) + .5) / N)[:, None]; lo = (o + (np.arange(b // 2) + .5) / N)[None]
    maree = np.interp(lo, [4.0, 4.2, 4.5, 4.75], [1.1, 1.0, .85, .7])          # bras ouverts à la marée : m sous NAP
    k = np.clip((la - (51.80 - (lo - 4.3) * .05)) / .04, 0, 1)                 # Haringvliet et Hollandsch Diep, derrière le barrage : 0,3 m
    z = -p - (k * maree + (1 - k) * .3)
    q = np.where(np.isfinite(z), np.floor(np.nan_to_num(z) * 10), -32768).astype("<i2")
    np.savez_compressed(sortie, q=q, i=round((90 - n) * N), j=round(o * N), date="202605"); print((q > -32768).sum(), "mailles")
if __name__ == "__main__":
    main(sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4])
