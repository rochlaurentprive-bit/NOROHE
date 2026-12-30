#!/usr/bin/env python3
"""Essai sur données SYNTHÉTIQUES (aucun identifiant, aucun réseau) : python tools/courants/test_harmonique.py"""
import json
import os
import sqlite3
import sys
import tempfile
import types

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atlas as A  # noqa: E402
import harmonique as H  # noqa: E402

n_ok = 0


def ok(cond, texte):
    global n_ok
    assert cond, texte
    n_ok += 1
    print("  ok", texte)


# vitesses angulaires connues (degrés par heure)
d0 = 9000.0
ang, _ = H.arguments(np.array([d0, d0 + 1 / 24]))
vit = np.degrees(ang[1] - ang[0]) % 360
attendu = {"M2": 28.984104, "S2": 30.0, "N2": 28.439730, "K2": 30.082137, "K1": 15.041069, "O1": 13.943036,
           "P1": 14.958931, "Q1": 13.398661, "M4": 57.968208, "MS4": 58.984104, "M6": 86.952313}
ok(all(abs(vit[H.NOMS.index(k)] - v) < 0.002 for k, v in attendu.items()), "vitesses des constituants")

# M2 est à son maximum vers l'équilibre : deux pleines lunes de février, phase cohérente à 1 mois d'écart
rng = np.random.default_rng(1)
t = np.arange(np.datetime64("2025-10-01T00:00:00"), np.datetime64("2027-01-01T00:00:00"), np.timedelta64(1, "h"))
lat, lon = 51.0 + np.arange(20) / 74, 2.5 + np.arange(24) / 33
K = len(H.NOMS)
vrai = np.zeros((1 + 2 * K, 20 * 24, 2))
amp = {"M2": .8, "S2": .22, "N2": .15, "K2": .06, "K1": .03, "O1": .04, "M4": .09, "MS4": .06, "M6": .03}
for nom, a_ in amp.items():
    k = H.NOMS.index(nom)
    for c in (0, 1):
        ph = rng.uniform(0, 2 * np.pi) + np.linspace(0, .5, 480)
        g = a_ * (1 if c == 0 else .5) * (1 + .3 * np.sin(np.linspace(0, 3, 480)))
        vrai[1 + k, :, c], vrai[1 + K + k, :, c] = g * np.cos(ph), g * np.sin(ph)
vrai[0, :, 0] = .05
u = (H.predire(t, vrai[:, :, 0]) + rng.normal(0, .06, (len(t), 480))).reshape(len(t), 20, 24).astype(np.float32)
v = (H.predire(t, vrai[:, :, 1]) + rng.normal(0, .06, (len(t), 480))).reshape(len(t), 20, 24).astype(np.float32)
u[:, :3, :5] = np.nan          # terre
u[100, 10, 10] = np.nan        # trou : le point est écarté
pts = A.mailles_en_eau(u, v)
ok(len(pts) == 480 - 15 - 1, "terre et points à trous écartés")

coef = A.ajuster(t, u, v, pts)
idx = pts[:, 0] * 24 + pts[:, 1]
ok(np.abs(coef[:, :, 0] - vrai[:, idx, 0]).max() < .012 and np.abs(coef[:, :, 1] - vrai[:, idx, 1]).max() < .012,
   "constantes retrouvées à 1,2 cm/s près malgré un bruit de 6 cm/s")

r = A.resume(*A.valider(t, u, v, pts, 30), 30)
ok(r["erreur_vectorielle_quadratique_nd"]["max"] < .2, "période tenue à l'écart : erreur = le bruit (%.2f nd)" % r["erreur_vectorielle_quadratique_nd"]["mediane"])

# deux ans plus tard (corrections nodales comprises)
t2 = np.arange(np.datetime64("2029-03-01T00:00:00"), np.datetime64("2029-03-16T00:00:00"), np.timedelta64(1, "h"))
e = H.predire(t2, coef[:, :, 0]) - H.predire(t2, vrai[:, idx, 0])
ok(np.sqrt((e ** 2).mean()) < .01, "prédiction trois ans après l'ajustement : %.1f cm/s d'écart" % (np.sqrt((e ** 2).mean()) * 100))

with tempfile.TemporaryDirectory() as d:
    f = os.path.join(d, "z.sqlite")
    taille = A.ecrire(f, lat, lon, pts, coef, {"zone": "essai", "mention": "essai"})
    lu = A.relire(f)
    ok(len(lu) == len(pts) and max(np.abs(lu[tuple(p)] - coef[:, k, :]).max() for k, p in enumerate(pts)) <= .00051,
       "écriture puis relecture de l'atlas au mm/s près")
    print("  taille : %d points, %d octets, soit %.0f octets par point" % (len(pts), taille, taille / len(pts)))

# ----- classement des cartes -----
Z = A.charger_zones()
classes = {k: sum(z["classe"] == k for z in Z.values()) for k in ("maree", "hors-couverture", "negligeable", "apercu")}
ok(len(Z) == 93 and sum(classes.values()) == 93, "93 cartes classées : %s" % classes)


def dedans(b, p):
    return b[0] >= p[0] and b[1] >= p[1] and b[2] <= p[2] and b[3] <= p[3]


partielles = [k for k, z in Z.items() if z["classe"] == "maree" and not dedans(z["emprise"], A.PRODUITS[z["produit"]]["emprise"])]
ok(partielles == ["norvege-alesund"], "chaque carte à marée tient dans l'emprise de son produit (sauf Ålesund, partielle)")
ok(all(z["emprise"][1] < 46 for z in Z.values() if z.get("produit") == "ibi"), "IBI seulement au sud de 46° N")
ok(not any(dedans(z["emprise"], p["emprise"]) for z in Z.values() if z["classe"] == "hors-couverture" for p in A.PRODUITS.values()),
   "les cartes « hors couverture » ne tiennent dans aucun produit")
for z in Z.values():
    if z["classe"] == "maree":
        tr = A.tranches(z["emprise"], A.PRODUITS[z["produit"]]["tranche"])
        assert tr[0][1] == z["emprise"][1] and tr[-1][3] == z["emprise"][3] and all(x[3] == y[1] for x, y in zip(tr, tr[1:]))
        assert all((e - w) * (n - s_) <= A.PRODUITS[z["produit"]]["tranche"] + 1e-6 for w, s_, e, n in tr)
ok(True, "tranches jointives et bornées")

# ----- enchaînement complet, avec un faux outil Copernicus (mêmes noms d'arguments) -----
import xarray as xr  # noqa: E402

PAS = 0.05          # maille fictive commune
demandes = []


def vrai_champ(la, lo, ta, c):
    """Courant connu, variable d'un point à l'autre : M2 et S2."""
    coef = np.zeros((1 + 2 * K, len(la) * len(lo)))
    g = (la[:, None] * 3 + lo[None, :] * 2).ravel()
    for nom, a_ in (("M2", .7), ("S2", .2)):
        k = H.NOMS.index(nom)
        coef[1 + k], coef[1 + K + k] = a_ * np.cos(g + c), a_ * np.sin(g + c)
    return H.predire(ta, coef).reshape(len(ta), len(la), len(lo)).astype(np.float32)


def subset(**kw):
    demandes.append(kw)
    if kw["minimum_longitude"] > 50:
        raise RuntimeError("panne simulée")
    pas_t = np.timedelta64(15 if "PT15M" in kw["dataset_id"] else 60, "m")
    ta = np.arange(np.datetime64(kw["start_datetime"]), np.datetime64(kw["end_datetime"]) + np.timedelta64(1, "s"), pas_t)
    axe = lambda a, b: np.arange(np.ceil(a / PAS - 1e-6), np.floor(b / PAS + 1e-6) + 1) * PAS
    la = axe(kw["minimum_latitude"], kw["maximum_latitude"])
    lo = axe(kw["minimum_longitude"], kw["maximum_longitude"])
    uu, vv = vrai_champ(la, lo, ta, 0), vrai_champ(la, lo, ta, 1)
    if pas_t < np.timedelta64(60, "m"):          # hors des heures rondes : des valeurs qui fausseraient tout
        hors = (ta.astype("datetime64[s]").astype("int64") % 3600) != 0
        uu[hors], vv[hors] = 9, 9
    xr.Dataset({"uo": (("time", "latitude", "longitude"), uu), "vo": (("time", "latitude", "longitude"), vv)},
               coords={"time": ta.astype("datetime64[ns]"), "latitude": la.astype(np.float32), "longitude": lo.astype(np.float32)}
               ).to_netcdf(os.path.join(kw["output_directory"], kw["output_filename"]))


faux = types.ModuleType("copernicusmarine")
faux.subset = subset
sys.modules["copernicusmarine"] = faux
A.PAUSE = 0
essais = {"mer-nord": {"classe": "maree", "produit": "nws", "emprise": [2.6, 51.1, 3.2, 51.7]},
          "mer-sud": {"classe": "maree", "produit": "ibi", "emprise": [-3.0, 43.2, -2.4, 43.8]},
          "en-panne": {"classe": "maree", "produit": "nws", "emprise": [60.0, 51.0, 60.2, 51.2]},
          "lac": {"classe": "negligeable", "emprise": [0, 0, 1, 1]}}
A.PRODUITS["nws"].update(tranche=0.12, emprise=(-16, 46, 70, 62.74))
A.PRODUITS["ibi"].update(tranche=0.12)

with tempfile.TemporaryDirectory() as d:
    fz = os.path.join(d, "z.json")
    with open(fz, "w") as f:
        json.dump(essais, f)
    s, b = os.path.join(d, "s"), os.path.join(d, "b")
    sys.argv = ["atlas.py", "--fichier-zones", fz, "--sortie", s, "--brut", b, "--jours", "210", "--essai", "15"]
    try:
        A.main()
        code = None
    except SystemExit as ex:
        code = str(ex)
    ok(code == "à relancer : en-panne", "une carte en panne est signalée en fin de course, les autres sont faites")
    ok(sorted(os.listdir(s)) == ["comparer.csv", "mer-nord_courants.sqlite", "mer-sud_courants.sqlite", "rapport.json"]
       and not os.listdir(b), "un seul dossier de sortie, rien de brut gardé")
    with open(os.path.join(s, "rapport.json")) as f:
        rap = json.load(f)
    ok(rap["en-panne"] == {"echec": "RuntimeError"} and sum(k["minimum_longitude"] > 50 for k in demandes) == 6,
       "téléchargement redemandé avant d'abandonner ; le rapport ne recopie pas le message d'erreur")
    ok(sum("PT15M" in k["dataset_id"] for k in demandes) == 3 and "IBI_ANALYSIS" in rap["mer-sud"]["mention"]
       and "NWSHELF" in rap["mer-nord"]["mention"], "bon produit, par tranches, et mention propre à chacun")
    for nom in ("mer-nord", "mer-sud"):
        fich = os.path.join(s, nom + "_courants.sqlite")
        db = sqlite3.connect(fich)
        m = dict(db.execute("SELECT name, value FROM courants_meta"))
        db.close()
        lu = A.relire(fich)
        w, so, e, n = essais[nom]["emprise"]
        nx, ny = round((e - w) / PAS) + 1, round((n - so) / PAS) + 1
        la = float(m["lat0"]) + float(m["dlat"]) * np.arange(ny)
        lo = float(m["lon0"]) + float(m["dlon"]) * np.arange(nx)
        tt = np.arange(np.datetime64("2027-03-01T00:00"), np.datetime64("2027-03-03T00:00"), np.timedelta64(1, "h"))
        vu = vrai_champ(la, lo, tt, 0)
        ecart = max(np.abs(H.predire(tt, c[:, 0]) - vu[:, j, i]).max() for (j, i), c in lu.items())
        ok(len(lu) == nx * ny and ecart < .02 and m["zone"] == nom and m["emprise"] == ",".join(str(float(x)) for x in essais[nom]["emprise"]),
           "%s : grille entière après assemblage (%d points), courant retrouvé à %.1f cm/s" % (nom, len(lu), ecart * 100))
    sys.argv = ["atlas.py", "--fichier-zones", fz, "--sortie", s, "--brut", b, "--limite-minutes", "1e-9", "--zones", "mer-nord"]
    try:
        A.main()
    except SystemExit as ex:
        ok("mer-nord" in str(ex), "limite de temps : la carte est laissée à relancer")

print(n_ok, "vérifications réussies")
