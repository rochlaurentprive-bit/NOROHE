"""Marée en un port : h(t) = z0 + somme f [ A cos(V+u) + B sin(V+u) ], t en heures UT.
Chaque constituante est une combinaison entière d'ondes de base (mêmes arguments que courants/harmonique.py) : V et u
s'additionnent, f se multiplie. La même table est écrite dans la carte : l'appli la relit, sans liste en dur."""
import numpy as np

EPOQUE = np.datetime64("2000-01-01T12:00:00")
# onde de base : coefficients de (T, s, h, p, p1, constante en degrés), famille de correction nodale
BASES = {"M2": (2, -2, 2, 0, 0, 0, "M2"), "S2": (2, 0, 0, 0, 0, 0, ""), "N2": (2, -3, 2, 1, 0, 0, "M2"),
         "K2": (2, 0, 2, 0, 0, 0, "K2"), "2N2": (2, -4, 2, 2, 0, 0, "M2"), "MU2": (2, -4, 4, 0, 0, 0, "M2"),
         "NU2": (2, -3, 4, -1, 0, 0, "M2"), "L2": (2, -1, 2, -1, 0, 180, "M2"), "T2": (2, 0, -1, 0, 1, 0, ""),
         "R2": (2, 0, 1, 0, -1, 180, ""), "LDA2": (2, -1, 0, 1, 0, 180, "M2"), "EPS2": (2, -5, 4, 1, 0, 0, "M2"),
         "K1": (1, 0, 1, 0, 0, -90, "K1"), "O1": (1, -2, 1, 0, 0, 90, "O1"), "P1": (1, 0, -1, 0, 0, 90, ""),
         "Q1": (1, -3, 1, 1, 0, 90, "O1"), "J1": (1, 1, 1, -1, 0, -90, "K1"), "OO1": (1, 2, 1, 0, 0, -90, "K1"),
         "SA": (0, 0, 1, 0, 0, 0, ""), "SSA": (0, 0, 2, 0, 0, 0, ""), "MM": (0, 1, 0, -1, 0, 0, ""),
         "MF": (0, 2, 0, 0, 0, 0, ""), "M3": (3, -3, 3, 0, 0, 0, "M3")}
_COMPOSEES = """M4=M2+M2 MS4=M2+S2 MN4=M2+N2 MK4=M2+K2 S4=S2+S2 SN4=S2+N2 M6=M2+M2+M2 2MS6=M2+M2+S2 2MN6=M2+M2+N2 2MK6=M2+M2+K2
2SM6=S2+S2+M2 MSN6=M2+S2+N2 M8=M2+M2+M2+M2 3MS8=M2+M2+M2+S2 3MN8=M2+M2+M2+N2 2MS8=M2+M2+S2+S2 M10=M2+M2+M2+M2+M2 4MS10=M2+M2+M2+M2+S2
MK3=M2+K1 MO3=M2+O1 SO3=S2+O1 SK3=S2+K1 2MK3=M2+M2-K1 SK4=S2+K2 2MK5=M2+M2+K1 2MO5=M2+M2+O1 MSF=S2-M2 2SM2=S2+S2-M2
MSN2=M2+S2-N2 MNS2=M2+N2-S2 MKS2=M2+K2-S2"""
# ondes d'eaux peu profondes de l'Escaut, repérées dans les résidus 2025-2026 des ports (nommées par leur combinaison)
_ESCAUT = """M2-SA M2-S2+MU2 S2+K1-O1 M2-S2+NU2 M2+NU2 O1+Q1 M2+L2 -K1+O1+MU2 M2+MU2 M2+S2+L2 O1+P1 M2+M2+S2+N2 M2+M2+NU2 S2+L2 M2+M2+MU2 M2+M2+M2+K2 N2+O1 M2+N2+N2 M2+S2+K2 M2+M2+S2+K2 M2+N2+MU2 M2+SA K1-SA N2+MU2 M2+M2+M2+S2+N2 M2+M2+M2+S2+S2 M2+N2+O1 M2+M2+N2+N2 S2+O1+O1 M2+M2+M2+M2+M2+S2 M2+M2+M2+M2+N2 M2+S2+O1 M2+S2+O1+O1 M2+M2+M2+M2+S2+N2 M2+S2+K1 M2+M2+N2+K2 N2-O1 M2+M2+S2+O1"""
COMBIS = {n: {n: 1} for n in BASES}
for _mot in _COMPOSEES.split() + ["%s=%s" % (x, x) for x in _ESCAUT.split()]:
    nom, expr = _mot.split("=")
    c = {}
    for terme in expr.replace("+", " +").replace("-", " -").split():
        base = terme.lstrip("+-")
        c[base] = c.get(base, 0) + (-1 if terme[0] == "-" else 1)
    COMBIS[nom] = c


def arguments(t, noms):
    """(f cos(V+u), f sin(V+u)) de forme (len(t), len(noms))."""
    d = (np.asarray(t, "datetime64[s]") - EPOQUE) / np.timedelta64(1, "D")
    s, h = 218.3165 + 13.17639648 * d, 280.4661 + 0.98564736 * d
    p, n, p1 = 83.3532 + 0.11140353 * d, np.radians(125.0445 - 0.05295377 * d), 282.9373 + 0.00004708 * d
    T = 15.0 * (((d + 0.5) % 1.0) * 24.0) + 180.0
    c, c2, c3, q, q2, q3 = np.cos(n), np.cos(2 * n), np.cos(3 * n), np.sin(n), np.sin(2 * n), np.sin(3 * n)
    un, z = np.ones_like(d), np.zeros_like(d)
    F = {"": (un, z), "M2": (1.0004 - 0.0373 * c + 0.0002 * c2, -2.14 * q),
         "K2": (1.0241 + 0.2863 * c + 0.0083 * c2 - 0.0015 * c3, -17.74 * q + 0.68 * q2 - 0.04 * q3),
         "K1": (1.0060 + 0.1150 * c - 0.0088 * c2 + 0.0006 * c3, -8.86 * q + 0.68 * q2 - 0.07 * q3),
         "O1": (1.0089 + 0.1871 * c - 0.0147 * c2 + 0.0014 * c3, 10.80 * q - 1.34 * q2 + 0.19 * q3)}
    F["M3"] = (F["M2"][0] ** 1.5, 1.5 * F["M2"][1])
    B = {}
    for nom, (kt, ks, kh, kp, kp1, k0, fam) in BASES.items():
        B[nom] = (kt * T + ks * s + kh * h + kp * p + kp1 * p1 + k0, F[fam])
    C, S = np.empty((len(d), len(noms))), np.empty((len(d), len(noms)))
    for k, nom in enumerate(noms):
        a, f = z, un
        for base, m in COMBIS[nom].items():
            V, (fb, ub) = B[base]
            a, f = a + m * (V + ub), f * fb ** abs(m)
        a = np.radians(a)
        C[:, k], S[:, k] = f * np.cos(a), f * np.sin(a)
    return C, S


def predire(t, noms, z0, A, B):
    out = np.empty(len(t))
    for i in range(0, len(t), 20000):
        C, S = arguments(t[i:i + 20000], noms)
        out[i:i + 20000] = z0 + C @ A + S @ B
    return out


def ajuster(t, v, noms):
    C, S = arguments(t, noms)
    X = np.concatenate([np.ones((len(t), 1)), C, S], axis=1)
    x = np.linalg.solve(X.T @ X, X.T @ v)
    K = len(noms)
    return x[0], x[1:1 + K], x[1 + K:]


def etales(t, v, fenetre=18):
    """Pleines et basses mers d'une série à pas régulier : extrêmes sur +/- « fenetre » pas (3 h à 10 min)."""
    from numpy.lib.stride_tricks import sliding_window_view as sw
    w = sw(v, 2 * fenetre + 1)
    haut = np.flatnonzero(w.argmax(axis=1) == fenetre) + fenetre
    bas = np.flatnonzero(w.argmin(axis=1) == fenetre) + fenetre
    return haut, bas


def sommet(v, i):
    """Correction (en pas) de la position d'un extrême, par la parabole des trois points."""
    a, b, c = v[i - 1], v[i], v[i + 1]
    d = a - 2 * b + c
    return np.where(d != 0, 0.5 * (a - c) / np.where(d == 0, 1, d), 0.0)
