"""Constantes de marée des ports d'une carte, et écart mesuré aux prévisions officielles.
Usage : python3 preparer.py <dossier des séries RWS> <tide-database : constantes TICON en JSON> <sortie.sqlite> <rapport.json> <annuaires>

Sources : Rijkswaterstaat, prévisions astronomiques (CC0, rws.py) ; ports français : TICON-4 (CC BY 4.0, données REFMAR),
zéro des cartes d'après les références altimétriques maritimes du Shom (RAM 2025, Licence Ouverte 2.0).
Toute station sous licence CC BY-NC est écartée.
Ports belges : pleines et basses mers officielles (annuaires.py). Ajustement : 2025-2026 ; contrôle : 2027, que l'ajustement n'a pas vue."""
import json, os, sqlite3, sys
import numpy as np
import annuaires as N
import harmoniques as H

NOMS = list(H.COMBIS)
PORTS = {"cadzand.2": "Cadzand", "breskens.veerhaven": "Breskens", "vlissingen": "Vlissingen", "terneuzen": "Terneuzen",
         "hansweert": "Hansweert", "walsoorden": "Walsoorden", "rilland.bath": "Bath", "westkapelle": "Westkapelle",
         "vlaktevanderaan": "Vlakte van de Raan", "oosterschelde.roompotsluis.buiten": "Roompot buiten",
         "oosterschelde.roompotsluis.binnen": "Roompot binnen", "stavenisse": "Stavenisse", "yerseke": "Yerseke",
         "kats.zandkreeksluis": "Kats", "sintannaland.havensteiger": "Sint Annaland", "krammersluizen.west": "Krammersluizen",
         "brouwersdam.brouwershavensegat.2": "Brouwershavense Gat", "oosterschelde.11": "Oosterschelde 11",
         "europlatform": "Europlatform", "stellendam.buitenhaven": "Stellendam buiten", "hoekvanholland": "Hoek van Holland",
         "tholen.bergsediepsluis.buiten": "Bergse Diepsluis"}
FRANCE = {"ticon/dunkerque-2-fra-refmar": "Dunkerque", "ticon/calais-55-fra-refmar": "Calais"}


def positions(catalogue):
    with open(catalogue, encoding="utf-8") as f:
        return {l["Code"]: (l["Lat"], l["Lon"]) for l in json.load(f)["LocatieLijst"]}


def plus_basse(noms, z0, A, B):
    """Plus basse mer astronomique sur 19 ans (2026-2044), pas de 10 min."""
    bas = np.inf
    for an in range(2026, 2045):
        t = np.arange(np.datetime64(f"{an}-01-01T00:00"), np.datetime64(f"{an + 1}-01-01T00:00"), np.timedelta64(10, "m"))
        bas = min(bas, H.predire(t, noms, z0, A, B).min())
    return float(bas)


def ecarts(t, vu, officiel):
    """Écarts entre deux séries à 10 min : hauteur, puis heure et hauteur des pleines et basses mers."""
    r = {"hauteur_rms_cm": round(float(np.sqrt(((vu - officiel) ** 2).mean())) * 100, 1),
         "hauteur_max_cm": round(float(np.abs(vu - officiel).max()) * 100)}
    for nom, k in (("pm", 0), ("bm", 1)):
        a, b = H.etales(t, officiel)[k], H.etales(t, vu)[k]
        j = np.clip(np.searchsorted(b, a), 1, len(b) - 1)
        j = np.where(np.abs(b[j] - a) < np.abs(b[j - 1] - a), j, j - 1)
        dt_ = np.abs(b[j] + H.sommet(vu, b[j]) - a - H.sommet(officiel, a)) * 10
        dh = np.abs(vu[b[j]] - officiel[a]) * 100
        r[nom] = {"nombre": int(len(a)), "heure_mediane_min": round(float(np.median(dt_)), 1), "heure_p95_min": round(float(np.percentile(dt_, 95))),
                  "hauteur_mediane_cm": round(float(np.median(dh)), 1), "hauteur_p95_cm": round(float(np.percentile(dh, 95)), 1)}
    return r


# mêmes ondes, noms de TICON-4
ALIAS = {"LAMBDA2": "LDA2", "EP2": "EPS2", "MA2": "M2-SA", "MB2": "M2+SA"}


def ticon(station):
    assert station["license"]["type"] == "cc-by-4.0", ("licence refusée", station["id"], station["license"]["type"])
    A, B, noms, omis = [], [], [], []
    connus = {n.upper(): n for n in H.COMBIS}
    connus.update(ALIAS)
    for c in station["harmonic_constituents"]:
        n = connus.get(c["name"].upper())
        if not n:
            omis.append(c["name"])
            continue
        g = np.radians(c["phase"])
        noms.append(n); A.append(c["amplitude"] * np.cos(g)); B.append(c["amplitude"] * np.sin(g))
    return noms, np.array(A), np.array(B), omis


# Eaux fermées à la marée : contours [lon, lat] APPROXIMATIFS, tracés à la main (à vérifier). L'application n'y affiche rien,
# même à portée d'un port de la mer voisine.
SANS_MAREE = {
    "Grevelingenmeer": [(3.843, 51.732), (3.847, 51.76), (3.867, 51.785), (3.912, 51.806), (3.977, 51.807), (4.015, 51.794), (4.039, 51.758), (4.084, 51.736), (4.177, 51.694), (4.165, 51.671), (4.146, 51.666), (4.092, 51.666), (4.015, 51.7), (3.929, 51.721)],
    "Veerse Meer": [(3.62, 51.545), (3.68, 51.566), (3.75, 51.575), (3.852, 51.56), (3.852, 51.54), (3.761, 51.539), (3.72, 51.515), (3.682, 51.515), (3.675, 51.534)],
    "Volkerak et Zoommeer": [(4.18, 51.69), (4.40, 51.70), (4.42, 51.68), (4.30, 51.62), (4.28, 51.46), (4.22, 51.46), (4.20, 51.60), (4.15, 51.66)],
    "Haringvliet": [(4.045, 51.836), (4.101, 51.844), (4.194, 51.819), (4.283, 51.789), (4.393, 51.741), (4.5, 51.722), (4.5, 51.694), (4.398, 51.695), (4.29, 51.734), (4.221, 51.771), (4.108, 51.793), (4.048, 51.813)],
    "Canal Gand-Terneuzen": [(3.70, 51.05), (3.84, 51.05), (3.84, 51.31), (3.70, 51.31)],
}


CONTROLE = ("fiabilite", "ctrl_source", "ctrl_periode", "ctrl_nombre", "ctrl_dt_med", "ctrl_dt_p95", "ctrl_dh_med",
            "ctrl_dh_p95", "ctrl_note")


def ecrire(chemin, ports, meta):
    if os.path.exists(chemin):
        os.remove(chemin)
    db = sqlite3.connect(chemin)
    db.execute("CREATE TABLE marees_meta (name TEXT, value TEXT)")
    db.execute("CREATE TABLE marees (nom TEXT, lat REAL, lon REAL, z0 REAL, zero TEXT, source TEXT, constantes TEXT, "
               "fiabilite TEXT, ctrl_source TEXT, ctrl_periode TEXT, ctrl_nombre INTEGER, ctrl_dt_med REAL, ctrl_dt_p95 REAL, "
               "ctrl_dh_med REAL, ctrl_dh_p95 REAL, ctrl_note TEXT)")
    db.executemany("INSERT INTO marees_meta VALUES (?, ?)", sorted(meta.items()))
    for p in ports:
        k = json.dumps([[n, round(float(a), 4), round(float(b), 4)] for n, a, b in zip(p["noms"], p["A"], p["B"])
                        if np.hypot(a, b) >= .002], separators=(",", ":"))
        ctrl = dict({"fiabilite": "N", "ctrl_note": "non comparé"}, **p.get("ctrl", {}))
        db.execute("INSERT INTO marees VALUES (%s)" % ",".join("?" * 16),
                   [p["nom"], p["lat"], p["lon"], round(float(p["z0"]), 3), p["zero"], p["source"], k] + [ctrl.get(c) for c in CONTROLE])
    db.commit(); db.execute("VACUUM"); db.close()


def main(series, fichier_ticon, sortie, rapport, annuaires):
    pos = positions(os.path.join(series, "..", "cat_rws.json"))
    with open(fichier_ticon, encoding="utf-8") as f:
        T = {s["id"]: s for s in json.load(f)}
    ports, R, officiels = [], {}, {}
    for code, nom in PORTS.items():
        d = np.load(os.path.join(series, code + ".npz"))
        t, v = d["t"], d["v"].astype(float)
        a = t < np.datetime64("2027-01-01")
        z0, A, B = H.ajuster(t[a], v[a], NOMS)
        tb, vb = t[~a], v[~a]
        officiels[nom] = (tb, vb)
        R[nom] = dict(ecarts(tb, H.predire(tb, NOMS, z0, A, B), vb), source="constantes ajustées sur RWS 2025-2026, contrôle 2027")
        z0, A, B = H.ajuster(t, v, NOMS)            # ce qui part dans la carte : les trois ans
        bas = plus_basse(NOMS, z0, A, B)
        ports.append({"nom": nom, "lat": pos[code][0], "lon": pos[code][1], "noms": NOMS, "A": A, "B": B, "z0": z0 - bas,
                      "zero": "lat_calc", "source": "Rijkswaterstaat (CC0)",
                      "ctrl": N.champs(R[nom], "Rijkswaterstaat", "2027")})
        if nom == "Cadzand":
            cadzand = (NOMS, A, B)
        R[nom]["zero_calcule_m_sous_reference_rws"] = round(-bas, 3)
        print(nom, R[nom]["hauteur_rms_cm"], R[nom]["pm"]["heure_mediane_min"], flush=True)
    import preparer_ports as Q          # mêmes règles que les autres cartes pour les ports français
    refs = Q.references_shom()
    for ident, nom in FRANCE.items():
        p, R[nom] = Q.port_ticon(T[ident], nom, refs, annuaires)
        assert p["zero"] == "ZH", nom
        ports.append(p)
    # ports belges : ajustés sur les Getijtafels, départ Cadzand (CC0) ; les stations TICON belges sont CC BY-NC
    for nom, (lat, lon) in N.BELGIQUE.items():
        z0, A, B, ctrl, mesure = N.port(annuaires, "belgique", nom, *cadzand)
        bas = plus_basse(NOMS, z0, A, B)
        ports.append({"nom": nom, "lat": lat, "lon": lon, "noms": NOMS, "A": A, "B": B, "z0": z0 - bas, "zero": "lat_calc",
                      "source": "MDK - afdeling Kust - Vlaamse Hydrografie (reprise avec mention), calé par NOROHE", "ctrl": ctrl})
        R[nom] = dict(mesure, source="ajusté sur les Getijtafels 2026, contrôle 2027",
                      fiabilite=ctrl["fiabilite"])
    # contrôle de la filière TICON là où l'officiel existe (même licence, même code)
    for nom, ident in (("Vlissingen", "ticon/vlissingen-vlis-nld-rws"), ("Cadzand", "ticon/cadzand-cadzd-nld-rws"),
                       ("Terneuzen", "ticon/terneuzen-ternzn-nld-rws"), ("Westkapelle", "ticon/westkapelle-westkple-nld-rws")):
        noms, A, B, _ = ticon(T[ident])
        tb, vb = officiels[nom]
        vu = H.predire(tb, noms, 0, A, B)
        R["TICON seul, " + nom] = ecarts(tb, vu + (vb.mean() - vu.mean()), vb)
    ecrire(sortie, ports, {"format": "1", "zone": "3-belgique-zelande",
                           "sans_maree": json.dumps(list(SANS_MAREE.values()), separators=(",", ":")),
                           "combinaisons": json.dumps({n: H.COMBIS[n] for n in NOMS}, separators=(",", ":")),
                           "mention": "Marée : Rijkswaterstaat (CC0) ; TICON-4, SEANOE https://doi.org/10.17882/109129 (CC BY 4.0, modifié) ; Shom RAM 2025 ; MDK - afdeling Kust - Vlaamse Hydrografie (Getijtafels 2026 et 2027)"})
    with open(rapport, "w", encoding="utf-8") as f:
        json.dump(R, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main(*sys.argv[1:])
