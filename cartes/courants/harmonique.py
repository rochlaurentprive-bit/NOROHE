"""Atlas harmonique des courants : ajustement par moindres carrés des constantes de marée de u et v, et prédiction.

u(t) = u0 + somme_k f_k(t) [ A_k cos(V_k(t) + u_k(t)) + B_k sin(V_k(t) + u_k(t)) ]
V : argument astronomique (Doodson), f et u : corrections nodales (formules de Schureman, forme abrégée).
Le même calcul, porté en JavaScript, donne le courant hors ligne pour n'importe quelle date.
Le courant de marée seul est reproduit : ni vent, ni surcote, ni débit des fleuves hors moyenne."""
import numpy as np

# ordre figé : il est écrit dans l'atlas
NOMS = ["M2", "S2", "N2", "K2", "2N2", "MU2", "NU2", "L2", "T2", "K1", "O1", "P1", "Q1",
        "M4", "MS4", "MN4", "M6", "2MS6", "MK3", "MO3"]
EPOQUE = np.datetime64("2000-01-01T12:00:00")


def jours(t):
    """t : tableau datetime64 (UT) -> jours depuis le 1er janvier 2000 à 12 h."""
    return (np.asarray(t, dtype="datetime64[s]") - EPOQUE) / np.timedelta64(1, "D")


def arguments(d):
    """d : jours depuis l'époque -> (V + u) en radians et f, de forme (len(d), len(NOMS))."""
    d = np.asarray(d, float)
    s = 218.3165 + 13.17639648 * d          # longitude moyenne de la Lune
    h = 280.4661 + 0.98564736 * d           # du Soleil
    p = 83.3532 + 0.11140353 * d            # du périgée lunaire
    n = np.radians(125.0445 - 0.05295377 * d)  # du nœud lunaire
    p1 = 282.9373 + 0.00004708 * d          # du périhélie
    heures = ((d + 0.5) % 1.0) * 24.0       # heures UT depuis minuit
    T = 15.0 * heures + 180.0               # angle horaire du Soleil moyen
    z = np.zeros_like(d)
    un = np.ones_like(d)
    V = {"M2": 2*T - 2*s + 2*h, "S2": 2*T, "N2": 2*T - 3*s + 2*h + p, "K2": 2*T + 2*h,
         "2N2": 2*T - 4*s + 2*h + 2*p, "MU2": 2*T - 4*s + 4*h, "NU2": 2*T - 3*s + 4*h - p,
         "L2": 2*T - s + 2*h - p + 180, "T2": 2*T - h + p1, "K1": T + h - 90,
         "O1": T - 2*s + h + 90, "P1": T - h + 90, "Q1": T - 3*s + h + p + 90}
    c, c2, c3 = np.cos(n), np.cos(2*n), np.cos(3*n)
    q, q2, q3 = np.sin(n), np.sin(2*n), np.sin(3*n)
    fm2, um2 = 1.0004 - 0.0373*c + 0.0002*c2, -2.14*q
    fk2, uk2 = 1.0241 + 0.2863*c + 0.0083*c2 - 0.0015*c3, -17.74*q + 0.68*q2 - 0.04*q3
    fk1, uk1 = 1.0060 + 0.1150*c - 0.0088*c2 + 0.0006*c3, -8.86*q + 0.68*q2 - 0.07*q3
    fo1, uo1 = 1.0089 + 0.1871*c - 0.0147*c2 + 0.0014*c3, 10.80*q - 1.34*q2 + 0.19*q3
    F = {k: (fm2, um2) for k in ("M2", "N2", "2N2", "MU2", "NU2", "L2")}
    F.update({"S2": (un, z), "T2": (un, z), "P1": (un, z), "K2": (fk2, uk2), "K1": (fk1, uk1),
              "O1": (fo1, uo1), "Q1": (fo1, uo1)})
    comp = {"M4": {"M2": 2}, "MS4": {"M2": 1, "S2": 1}, "MN4": {"M2": 1, "N2": 1}, "M6": {"M2": 3},
            "2MS6": {"M2": 2, "S2": 1}, "MK3": {"M2": 1, "K1": 1}, "MO3": {"M2": 1, "O1": 1}}
    for nom, parts in comp.items():
        V[nom] = sum(m * V[k] for k, m in parts.items())
        f, u = un, z
        for k, m in parts.items():
            f = f * F[k][0] ** m
            u = u + m * F[k][1]
        F[nom] = (f, u)
    ang = np.stack([np.radians(V[k] + F[k][1]) for k in NOMS], axis=1)
    return ang, np.stack([F[k][0] for k in NOMS], axis=1)


def matrice(t):
    ang, f = arguments(jours(t))
    return np.concatenate([np.ones((len(ang), 1)), f * np.cos(ang), f * np.sin(ang)], axis=1)


def ajuster(t, series):
    """series : (len(t), m), une colonne par point et composante, sans trou.
    Rend les coefficients (1 + 2K, m). Il faut au moins 200 jours pour séparer K2 de S2 et P1 de K1."""
    j = jours(t)
    if j[-1] - j[0] < 200:
        raise ValueError("moins de 200 jours : constituants non séparables")
    coef, *_ = np.linalg.lstsq(matrice(t), series, rcond=None)
    return coef


def predire(t, coef, moyenne=True):
    X = matrice(t)
    if not moyenne:
        X[:, 0] = 0
    return X @ coef
