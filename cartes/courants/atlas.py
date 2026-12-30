#!/usr/bin/env python3
"""Atlas de courants de marée de toutes les cartes à marée (zones.json), en un seul lancement : pour chaque carte,
télécharge les courants de surface (Copernicus Marine) par tranches, ajuste les constantes de marée, mesure l'erreur sur
une période tenue à l'écart, écrit un atlas par carte, puis efface les fichiers téléchargés.

Deux produits : « nws » (plateau nord-ouest européen, 1,5 km, valeurs instantanées horaires) et « ibi » (Ibérie - golfe
de Gascogne - Canaries, 1/36°, valeurs instantanées au quart d'heure dont seules les heures rondes sont gardées : les
moyennes horaires décaleraient la phase).
Identifiants : variables d'environnement COPERNICUSMARINE_SERVICE_USERNAME et _PASSWORD, lues par l'outil
Copernicus lui-même ; ce programme ne les lit pas et ne les affiche jamais.
Rien n'est publié et aucune carte n'est modifiée."""
import argparse
import datetime as dt
import json
import math
import os
import sqlite3
import struct
import time
import zlib

import numpy as np

import harmonique as H

ICI = os.path.dirname(os.path.abspath(__file__))
_MENTION = "Generated using E.U. Copernicus Marine Service Information (%s)"
PRODUITS = {   # emprise : ouest, sud, est, nord (pages des produits) ; tranche : degrés carrés téléchargés à la fois
    "nws": {"jeux": ["cmems_mod_nws_phy-cur_anfc_1.5km-2D_PT1H-i", "cmems_mod_nws_phycur_anfc_1.5km-2D_PT1H-i"],
            "mention": _MENTION % "NWSHELF_ANALYSISFORECAST_PHY_004_013", "emprise": (-16.0, 46.0, 13.0, 62.74), "tranche": 3.0},
    "ibi": {"jeux": ["cmems_mod_ibi_phy_anfc_0.027deg-2D_PT15M-i"],
            "mention": _MENTION % "IBI_ANALYSISFORECAST_PHY_005_001", "emprise": (-19.08, 26.17, 5.08, 56.08), "tranche": 2.0}}
ND = 1.943844
PAUSE = 20               # secondes avant de redemander un téléchargement raté
ECHELLE = 0.001          # m/s par unité entière
BLOC = 16                # mailles par côté et par ligne de la table
POINTS = {"Nieuwpoort": (2.70, 51.17), "Zeebrugge": (3.18, 51.36), "Vlissingen": (3.58, 51.42),
          "Oostgat": (3.45, 51.55), "Large (Wandelaar)": (3.05, 51.40), "Sud Bligh": (2.60, 51.50)}


def charger_zones(chemin=None):
    with open(chemin or os.path.join(ICI, "zones.json"), encoding="utf-8") as f:
        return json.load(f)


def tranches(bbox, surface_max):
    """Bandes de latitude d'au plus « surface_max » degrés carrés : mémoire et disque bornés quelle que soit la carte."""
    w, s, e, n = bbox
    k = max(1, math.ceil((e - w) * (n - s) / surface_max - 1e-9))
    bords = [s + (n - s) * i / k for i in range(k)] + [n]
    return [(w, bords[i], e, bords[i + 1]) for i in range(k)]


def telecharger(jeux, bbox, debut, fin, dossier, essais=3):
    import copernicusmarine
    w, s, e, n = bbox
    erreur = None
    for tentative in range(essais):
        for jeu in jeux:
            try:
                chemin = os.path.join(dossier, "courants.nc")
                if os.path.exists(chemin):
                    os.remove(chemin)
                copernicusmarine.subset(dataset_id=jeu, variables=["uo", "vo"], minimum_longitude=w,
                                        maximum_longitude=e, minimum_latitude=s, maximum_latitude=n,
                                        start_datetime=debut.isoformat(), end_datetime=fin.isoformat(),
                                        output_directory=dossier, output_filename="courants.nc")
                return jeu, chemin
            except Exception as ex:      # identifiant inconnu ou coupure : autre écriture, puis nouvel essai
                erreur = ex
                print("jeu", jeu, ":", type(ex).__name__, flush=True)
        if tentative + 1 < essais:
            time.sleep(PAUSE * (tentative + 1))
    raise erreur


def lire(chemin):
    import xarray as xr
    d = xr.open_dataset(chemin)
    u, v = d["uo"], d["vo"]
    if "depth" in u.dims:
        u, v = u.isel(depth=0), v.isel(depth=0)
    u, v = u.transpose("time", "latitude", "longitude"), v.transpose("time", "latitude", "longitude")
    t = d["time"].values.astype("datetime64[s]")
    rondes = np.flatnonzero(t.astype("int64") % 3600 == 0)
    if len(rondes) < len(t):
        u, v = u.isel(time=rondes), v.isel(time=rondes)
    r = (t[rondes], d["latitude"].values.astype(float), d["longitude"].values.astype(float),
         u.values.astype(np.float32), v.values.astype(np.float32))
    d.close()
    return r


def mailles_en_eau(u, v):
    """Points sans aucun trou. Les points qui découvrent ou manquent sont écartés : rien plutôt qu'une valeur inventée."""
    return np.argwhere(np.isfinite(u).all(axis=0) & np.isfinite(v).all(axis=0))


def ajuster(t, u, v, pts, paquet=2000):
    coefs = []
    for k in range(0, len(pts), paquet):
        p = pts[k:k + paquet]
        serie = np.concatenate([u[:, p[:, 0], p[:, 1]], v[:, p[:, 0], p[:, 1]]], axis=1)
        c = H.ajuster(t, serie)
        coefs.append(np.stack([c[:, :len(p)], c[:, len(p):]], axis=2))   # (1+2K, points, u|v)
    return np.concatenate(coefs, axis=1)


def valider(t, u, v, pts, jours_essai):
    """Par point : (erreur vectorielle quadratique, vitesse maximale du modèle), en nœuds, sur la période tenue à l'écart."""
    coupe = t[-1] - np.timedelta64(jours_essai, "D")
    a, b = t <= coupe, t > coupe
    coef = ajuster(t[a], u[a], v[a], pts)
    tb = t[b]
    pu, pv = H.predire(tb, coef[:, :, 0]), H.predire(tb, coef[:, :, 1])
    mu, mv = u[b][:, pts[:, 0], pts[:, 1]], v[b][:, pts[:, 0], pts[:, 1]]
    return (np.sqrt(((pu - mu) ** 2 + (pv - mv) ** 2).mean(axis=0)) * ND, np.hypot(mu, mv).max(axis=0) * ND)


def resume(err, vmax, jours_essai):
    return {"periode_essai_jours": jours_essai, "points": int(len(err)),
            "erreur_vectorielle_quadratique_nd": {"mediane": float(np.median(err)), "p90": float(np.percentile(err, 90)),
                                                  "max": float(err.max())},
            "vitesse_max_modele_nd": {"mediane": float(np.median(vmax)), "max": float(vmax.max())},
            "rappel": "écart entre l'atlas et le MODÈLE, pas entre l'atlas et la mer"}


def assembler(morceaux):
    """Morceaux (lat, lon, pts, coef, err, vmax) -> une seule grille régulière ; les rangées communes ne comptent qu'une fois."""
    axes = []
    for k in (0, 1):
        tout = np.concatenate([m[k] for m in morceaux])
        pas = float(np.median(np.concatenate([np.diff(m[k]) for m in morceaux if len(m[k]) > 1])))
        n = int(round((tout.max() - tout.min()) / pas))
        axes.append((float(tout.min()), float((tout.max() - tout.min()) / n), n + 1))
    vus = {}
    for lat, lon, pts, coef, err, vmax in morceaux:
        jj = np.rint((lat[pts[:, 0]] - axes[0][0]) / axes[0][1]).astype(int)
        ii = np.rint((lon[pts[:, 1]] - axes[1][0]) / axes[1][1]).astype(int)
        for n, cle in enumerate(zip(jj.tolist(), ii.tolist())):
            vus[cle] = (coef[:, n, :], err[n], vmax[n])
    cles = sorted(vus)
    lat, lon = (a0 + d * np.arange(n) for a0, d, n in axes)
    return (lat, lon, np.array(cles), np.stack([vus[c][0] for c in cles], axis=1),
            np.array([vus[c][1] for c in cles]), np.array([vus[c][2] for c in cles]))


def ecrire(chemin, lat, lon, pts, coef, meta):
    """Table ignorée par les anciennes versions de l'appli, à copier telle quelle dans *_profondeurs.mbtiles.
    Ligne (bi, bj) : bloc de 16 x 16 mailles, zlib de : n (uint16), n indices locaux (uint8), puis pour chaque
    point, en int16 petit-boutiste : u0, v0, A_u[K], B_u[K], A_v[K], B_v[K] (unité : 1 mm/s)."""
    K = len(H.NOMS)
    blocs = {}
    for n, (j, i) in enumerate(pts):
        c = coef[:, n, :]                                   # (1+2K, 2)
        vals = np.concatenate([c[0], c[1:1 + K, 0], c[1 + K:, 0], c[1:1 + K, 1], c[1 + K:, 1]])
        q = np.clip(np.rint(vals / ECHELLE), -32767, 32767).astype("<i2")
        blocs.setdefault((int(i) // BLOC, int(j) // BLOC), []).append((int(j % BLOC) * BLOC + int(i % BLOC), q))
    if os.path.exists(chemin):
        os.remove(chemin)
    db = sqlite3.connect(chemin)
    db.execute("CREATE TABLE courants_meta (name TEXT, value TEXT)")
    db.execute("CREATE TABLE courants (bi INTEGER, bj INTEGER, d BLOB, PRIMARY KEY (bi, bj))")
    assert meta.get("mention"), "mention de la source obligatoire"
    m = dict(meta, format="1", constituants=",".join(H.NOMS), echelle=str(ECHELLE), bloc=str(BLOC),
             lat0=repr(float(lat[0])), lon0=repr(float(lon[0])), dlat=repr(float(np.diff(lat).mean())),
             dlon=repr(float(np.diff(lon).mean())))
    db.executemany("INSERT INTO courants_meta VALUES (?, ?)", sorted(m.items()))
    for (bi, bj), l in sorted(blocs.items()):
        corps = struct.pack("<H", len(l)) + bytes(x for x, _ in l) + b"".join(q.tobytes() for _, q in l)
        db.execute("INSERT INTO courants VALUES (?, ?, ?)", (bi, bj, zlib.compress(corps, 9)))
    db.commit()
    db.execute("VACUUM")
    db.close()
    return os.path.getsize(chemin)


def relire(chemin):
    """Lecture de contrôle : {(j, i): coefficients (1+2K, 2) en m/s}."""
    db = sqlite3.connect(chemin)
    K = len(H.NOMS)
    out = {}
    for bi, bj, d in db.execute("SELECT bi, bj, d FROM courants"):
        b = zlib.decompress(d)
        n = struct.unpack_from("<H", b)[0]
        q = np.frombuffer(b, "<i2", offset=2 + n).reshape(n, 2 + 4 * K).astype(float) * ECHELLE
        for k, loc in enumerate(b[2:2 + n]):
            c = np.zeros((1 + 2 * K, 2))
            c[0] = q[k, :2]
            r = q[k, 2:]
            c[1:1 + K, 0], c[1 + K:, 0], c[1:1 + K, 1], c[1 + K:, 1] = r[:K], r[K:2 * K], r[2 * K:3 * K], r[3 * K:]
            out[(bj * BLOC + loc // BLOC, bi * BLOC + loc % BLOC)] = c
    db.close()
    return out


def calculer(nom, zone, debut, fin, essai, sortie, brut):
    """Une carte : rend le rapport et écrit <sortie>/<nom>_courants.sqlite (et les lignes de comparaison)."""
    produit = PRODUITS[zone["produit"]]
    w, s, e, n = zone["emprise"]
    pw, ps, pe, pn = produit["emprise"]
    bbox = (max(w, pw), max(s, ps), min(e, pe), min(n, pn))   # part de la carte que le produit couvre
    morceaux, telecharges, heures_lues = [], 0, None
    liste = tranches(bbox, produit["tranche"])
    for k, tuile in enumerate(liste):
        jeu, fichier = telecharger(produit["jeux"], tuile, debut, fin, brut)
        telecharges += os.path.getsize(fichier)
        t, lat, lon, u, v = lire(fichier)
        os.remove(fichier)
        pts = mailles_en_eau(u, v)
        print(nom, "tranche", k + 1, "/", len(liste), ":", len(t), "heures,", len(pts), "points en eau", flush=True)
        if not len(pts):
            continue
        err, vmax = valider(t, u, v, pts, essai)
        morceaux.append((lat, lon, pts, ajuster(t, u, v, pts), err, vmax))   # atlas final : toute la série
        heures_lues = t
        del u, v
    if not morceaux:
        raise ValueError("aucun point en eau")
    lat, lon, pts, coef, err, vmax = assembler(morceaux)
    t = heures_lues
    meta = {"zone": nom, "jeu": jeu, "debut": str(t[0]), "fin": str(t[-1]), "mention": produit["mention"],
            "emprise": ",".join(str(float(x)) for x in zone["emprise"])}
    if zone.get("fiabilite"):
        meta["fiabilite"] = zone["fiabilite"]
    octets = ecrire(os.path.join(sortie, nom + "_courants.sqlite"), lat, lon, pts, coef, meta)
    comparer(nom, lat, lon, pts, coef, t, os.path.join(sortie, "comparer.csv"))
    r = resume(err, vmax, essai)
    r.update(meta, produit=zone["produit"], taille_atlas_octets=octets, octets_telecharges=telecharges,
             couverture="partielle" if bbox != (w, s, e, n) else "totale")
    return r


def comparer(nom, lat, lon, pts, coef, t, chemin):
    """24 h de vive-eau aux lieux connus de la carte, à comparer aux atlas officiels."""
    lieux = []
    for lieu, (x, y) in POINTS.items():
        dist = np.hypot((lon[pts[:, 1]] - x) * np.cos(np.radians(y)), lat[pts[:, 0]] - y)
        k = int(dist.argmin())
        if dist[k] <= 0.05:
            lieux.append((lieu, k))
    if not lieux:
        return
    choix = [k for _, k in lieux]
    moy = H.predire(t, coef[:, choix, 0]) ** 2 + H.predire(t, coef[:, choix, 1]) ** 2
    jour = int(np.argmax(moy.mean(axis=1)[: len(t) - 24]))
    heures = t[jour:jour + 24]
    neuf = not os.path.exists(chemin)
    with open(chemin, "a", encoding="utf-8") as f:
        if neuf:
            f.write("carte;lieu;heure_UT;noeuds;vers_degres\n")
        for lieu, k in lieux:
            pu, pv = H.predire(heures, coef[:, k, 0]), H.predire(heures, coef[:, k, 1])
            for h, x_, y_ in zip(heures, pu, pv):
                f.write(f"{nom};{lieu};{h};{np.hypot(x_, y_) * ND:.2f};{np.degrees(np.arctan2(x_, y_)) % 360:.0f}\n")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zones", default="", help="cartes à calculer, séparées par des virgules (vide : toutes les cartes à marée)")
    p.add_argument("--fichier-zones", help="autre zones.json (essais)")
    p.add_argument("--jours", type=int, default=365, help="jours ajustés")
    p.add_argument("--essai", type=int, default=30, help="jours tenus à l'écart pour mesurer l'erreur")
    p.add_argument("--limite-minutes", type=float, default=0, help="au-delà, plus de nouvelle carte : ce qui est fait est gardé")
    p.add_argument("--sortie", default="sortie")
    p.add_argument("--brut", default="brut")
    a = p.parse_args()
    if a.jours < 210 or a.essai < 15:
        p.error("au moins 210 jours ajustés et 15 jours d'essai")
    zones = charger_zones(a.fichier_zones)
    a_maree = [k for k, z in zones.items() if z["classe"] == "maree"]
    noms = [x.strip() for x in a.zones.split(",") if x.strip()] or a_maree
    inconnues = [x for x in noms if x not in a_maree]
    if inconnues:
        p.error("pas des cartes à marée : " + ", ".join(inconnues))
    os.makedirs(a.sortie, exist_ok=True)
    os.makedirs(a.brut, exist_ok=True)
    if os.path.exists(os.path.join(a.sortie, "comparer.csv")):
        os.remove(os.path.join(a.sortie, "comparer.csv"))
    fin = dt.datetime.now(dt.timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=None) - dt.timedelta(days=10)
    debut = fin - dt.timedelta(days=a.jours + a.essai)
    depart = time.monotonic()
    rapport, rates = {}, []
    for nom in noms:
        if a.limite_minutes and time.monotonic() - depart > a.limite_minutes * 60:
            rapport[nom] = {"echec": "non calculée : limite de temps atteinte"}
            rates.append(nom)
        else:
            t0 = time.monotonic()
            try:
                rapport[nom] = calculer(nom, zones[nom], debut, fin, a.essai, a.sortie, a.brut)
                rapport[nom]["secondes"] = round(time.monotonic() - t0)
                print(nom, "fait en", rapport[nom]["secondes"], "s,", rapport[nom]["points"], "points", flush=True)
            except Exception as ex:      # une carte ratée ne perd pas les autres ; le message peut citer l'identifiant
                rapport[nom] = {"echec": type(ex).__name__}
                rates.append(nom)
                print(nom, "ÉCHEC :", type(ex).__name__, flush=True)
        with open(os.path.join(a.sortie, "rapport.json"), "w", encoding="utf-8") as f:
            json.dump(rapport, f, ensure_ascii=False, indent=2)
    print(len(noms) - len(rates), "atlas sur", len(noms))
    if rates:
        raise SystemExit("à relancer : " + ",".join(rates))


if __name__ == "__main__":
    main()
