"""Relevés français du Shom ramenés au zéro des cartes marines (zéro hydrographique).
Usage : python3 france_prepare.py <dossier des .npz de sondes/shom.py>  -> cartes/france/{laser,laser-bretagne,laser-aquitaine,laser-languedoc,laser-provence,laser-corse,modele}.npz (seulement les groupes présents dans le dossier)
 - Litto3D : altitudes IGN69 ; le zéro hydrographique vient du tableau officiel du Shom (RAM 2025), port par port ;
 - modèles côtiers : hauteurs sous les plus basses mers (PBMA) ; même tableau pour repasser au zéro des cartes.
Blocs de 256 mailles à 1/3840° (ligne depuis 90° N, colonne depuis Greenwich), profondeurs en décimètres."""
import csv, glob, os, re, sys
import numpy as np
from estran import maree
from scipy.ndimage import binary_dilation, find_objects, label

ICI = os.path.dirname(os.path.abspath(__file__)); N, B, V, SURFACE = 3840, 256, -32768, -32767

def stations(champ, med=False, corse=False):
    r = []
    for x in csv.DictReader(open(os.path.join(ICI, "france", "ram2025.csv"), encoding="utf-8-sig"), delimiter="\t"):
        f = lambda c: float(x[c].replace(",", "."))
        try:
            la, lo, v = f("LATITUDE"), f("LONGITUDE"), f(champ)
        except ValueError: continue
        if champ == "ZH_Ref" and x["REFERENCE"] != ("IGN78" if corse else "IGN69"): continue      # la Corse est rattachée à IGN78
        if (8 < lo < 10 and 41 < la < 43.5) if corse else (2.9 < lo < 8 and la < 44.2) if med else (-6 < lo < 3 and 43 < la < 51.6): r.append((lo, la, v))
    return np.array(r)

def interpole(S, lon, lat):
    d2 = ((S[:, 0] - lon[..., None]) * np.cos(np.radians(lat[..., None]))) ** 2 + (S[:, 1] - lat[..., None]) ** 2
    p = 1 / (d2 + 1e-5) ** 1.5; return (p * S[:, 2]).sum(-1) / p.sum(-1)

def coord(l, c):
    x = (np.arange(4) + .5) / 4 * B
    return np.meshgrid((c * B + x) / N, 90 - (l * B + x) / N)

def miroirs(S, med=False):
    """Plans d'eau fermés (bassins à flot, étangs) : le laser y a mesuré la surface, pas le fond. Marqués SURFACE, sans profondeur connue."""
    l0, c0 = min(k[0] for k in S), min(k[1] for k in S); H, W = max(k[0] for k in S) - l0 + 1, max(k[1] for k in S) - c0 + 1
    A = np.full((H * B, W * B), V, "<i2"); M = np.zeros((H, W), "f4")
    for (l, c), q in S.items():
        A[(l - l0) * B:(l - l0 + 1) * B, (c - c0) * B:(c - c0 + 1) * B] = q; M[l - l0, c - c0] = maree(*(x.mean() for x in coord(l, c)))
    haut = np.zeros(A.shape, bool)
    for (l, c) in S:
        s = np.s_[(l - l0) * B:(l - l0 + 1) * B, (c - c0) * B:(c - c0 + 1) * B]; haut[s] = A[s] < (-10 if med else -(M[l - l0, c - c0] - .5) * 10)
    haut |= A == V
    # Méditerranée : pas d'estran ; un plan de niveau constant, de 1 m au-dessus à 0,4 m au-dessous du zéro, est la surface de l'eau (port, étang), pas un fond
    ci = (A <= (4 if med else -5)) & ~haut; a = np.where(ci, A, 0); k = np.ones((2, 2), bool)
    plat = ci & (np.abs(a - np.roll(a, 1, 0)) <= 1) & np.roll(ci, 1, 0) & (np.abs(a - np.roll(a, 1, 1)) <= 1) & np.roll(ci, 1, 1)
    L, n = label(plat); trouve = np.zeros(A.shape, bool); nb = 0
    for i, w in enumerate(find_objects(L), 1):
        w = tuple(slice(max(0, x.start - 4), x.stop + 4) for x in w); m = L[w] == i
        if m.sum() < 25: continue
        x = A[w][m]; p = np.percentile(x, [3, 97])
        if p[1] - p[0] > (1 if med else 3): continue
        niveau = np.median(x); eau = binary_dilation(m, iterations=3) & ~haut[w] & (np.abs(A[w] - niveau) <= (2 if med else 4)); an = binary_dilation(eau, iterations=2) & ~eau
        dur = haut[w] | (A[w] < niveau - 10)      # quai, digue, terre : au moins 1 m plus haut que l'eau
        if not med and (dur & an).sum() < .6 * an.sum(): continue
        trouve[w] |= eau; nb += 1
    # vide du laser entouré de quais : de l'eau, où le modèle côtier a interpolé le niveau des quais
    abs_ = np.ones((H, W), bool)
    for (l, c) in S: abs_[l - l0, c - c0] = False
    L, n = label(np.pad(A == V, 1, constant_values=True)); mer = set(np.unique(np.concatenate([L[0], L[-1], L[:, 0], L[:, -1]]))); L = L[1:-1, 1:-1]
    for h, w in zip(*np.nonzero(abs_)): mer.add(L[h * B, w * B])
    terre_ = haut & (A != V)
    for i, w in enumerate(find_objects(L), 1):
        if i in mer or w is None: continue
        w = tuple(slice(max(0, x.start - 4), x.stop + 4) for x in w); m = L[w] == i
        if not 60 <= m.sum() <= 2700: continue      # au-delà de 1,5 km² : rivière à marée ou intérieur des terres, pas un bassin
        an = binary_dilation(m, iterations=3) & ~m
        if (terre_[w] & an).sum() < .5 * an.sum(): continue
        trouve[w] |= binary_dilation(m) & ~terre_[w]; nb += 1
    print("plans d'eau fermés : %d, %d mailles" % (nb, trouve.sum()))
    for (l, c), q in S.items(): q[trouve[(l - l0) * B:(l - l0 + 1) * B, (c - c0) * B:(c - c0 + 1) * B]] = SURFACE

def main(dossier):
    ZH, PB = stations("ZH_Ref"), stations("PBMA"); print(len(ZH), "ports rattachés,", len(PB), "ports avec PBMA")
    for nom, motif in (("laser", "L3D_MAR_NHDF*.npz"), ("laser-bretagne", "LITTO3D_[BF]*.npz"), ("laser-aquitaine", "LITTO3D_N*.npz"), ("laser-languedoc", "L*3D*_LR_*.npz"), ("laser-provence", "LITTO3D_P*.npz"), ("laser-corse", "L3D_MAR_CORSE*.npz"), ("modele", "MNT_*.npz")):
        S = {}; G = {}      # G : une grille par année de relevé, la plus récente l'emportera
        F = sorted(glob.glob(os.path.join(dossier, motif)), key=lambda f: "PORT" in f)
        if not F: continue
        med = nom in ("laser-languedoc", "laser-provence", "laser-corse"); ZH = stations("ZH_Ref", med, nom == "laser-corse")
        laser = nom != "modele"       # le modèle du port, plus fin, passe après
        lr = nom == "laser-languedoc"
        for f in sorted(F, key=lambda f: (re.findall(r"_((?:19|20)\d\d)", os.path.basename(f)) or ["0"])[0]) if lr else F:
            if lr: S = G.setdefault(re.findall(r"_((?:19|20)\d\d)", os.path.basename(f))[0], {})
            d = np.load(f); n = int(d["n"]); k = n // N
            for l, c, q in zip(d["li"], d["co"], d["q"]):
                if not (q != V).any(): continue
                a = np.where(q == V, np.nan, q / 10).astype("f4"); h = 512 // k // B
                for u in range(h):
                    for v in range(h):
                        t = a[u * B * k:(u + 1) * B * k, v * B * k:(v + 1) * B * k]; L, C = int(l) * h + u, int(c) * h + v
                        if not np.isfinite(t).any(): continue
                        lo, la = coord(L, C)
                        z0 = np.repeat(np.repeat(interpole(ZH if laser else PB, lo, la) * (1 if laser else -1), B // 4, 0), B // 4, 1)
                        if k > 1:      # valeur au centre : moyenne des sous-mailles que la mer peut couvrir, jamais la plus haute seule
                            s = t.reshape(B, k, B, k).transpose(0, 2, 1, 3).reshape(B, B, k * k); haut = z0[..., None] + maree(lo.mean(), la.mean()) + .5
                            bas = np.where(s < haut, s, np.nan); m = np.isfinite(bas).sum(-1); s0 = np.isfinite(s).sum(-1)
                            with np.errstate(all="ignore"):
                                t = np.where(m * 2 >= s0, np.nansum(bas, -1) / np.maximum(m, 1), np.nanmax(np.where(np.isfinite(s), s, -999), -1)); t[s0 == 0] = np.nan
                        p = z0 - t
                        p = np.where(np.isfinite(p), np.floor(np.clip(np.nan_to_num(p), -100, 300) * 10), V).astype("<i2")
                        if laser:       # la terre haute ne sert à rien : niveau constant, blocs sans mer écartés
                            pl = -int((maree(lo.mean(), la.mean()) + 3) * 10); p = np.where((p != V) & (p < pl), pl, p).astype("<i2")
                            if ((p == V) | (p == pl)).all() and "LITTO3D" in f and not lr: continue
                        o = S.get((L, C))
                        if o is not None: p = np.where(p == V, o, p if nom == "modele" else np.where(o == V, p, np.minimum(o, p)))
                        S[L, C] = p
            print(os.path.basename(f), len(S), flush=True)
        if G:
            S = {}
            for an in sorted(G):
                for k, q in G[an].items():
                    o = S.get(k); S[k] = q if o is None else np.where(q == V, o, q)
                print("relevé", an, len(G[an]), "blocs", flush=True)
            S = {k: q for k, q in S.items() if not ((q == V) | (q == -int((maree(*(x.mean() for x in coord(*k))) + 3) * 10))).all()}
        if laser: miroirs(S, med)
        K = sorted(S); np.savez_compressed(os.path.join(ICI, "france", nom + ".npz"), n=N, li=[k[0] for k in K], co=[k[1] for k in K], q=np.stack([S[k] for k in K]), parties=[re.sub(r"\.npz$", "", os.path.basename(f)) for f in F])
        km = sum(((S[k] != V).sum() * np.cos(np.radians(90 - k[0] * B / N)) for k in K)) * (111.32 / N) ** 2
        print(nom, len(K), "blocs", round(km), "km²", os.path.getsize(os.path.join(ICI, "france", nom + ".npz")) // 10 ** 6, "Mo")

if __name__ == "__main__":
    main(sys.argv[1])
