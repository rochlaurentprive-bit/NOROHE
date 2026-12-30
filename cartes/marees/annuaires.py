"""Pleines et basses mers officielles : lecture, ajustement des constantes, contrôle sur une autre période, note de fiabilité.
Les fichiers téléchargés ne sont pas dans le dépôt (voir telecharger_annuaires.py) ; dossier attendu :
  norvege/<port>_<année>.xml      Kartverket, API tideapi (CC BY 4.0), heures UT, cm
  irlande/<station>.csv           Marine Institute, ERDDAP IMI_TidePrediction_HighLow (CC BY 4.0), heures UT, m
  belgique/getijtafels_kust_<2026, 2027>.pdf   MDK - afdeling Kust - Vlaamse Hydrografie, heure locale, m TAW (pdftotext requis)

Ajustement : moindres carrés sur la hauteur ET la pente nulle à chaque pleine ou basse mer officielle, rappel vers des
constantes de départ (TICON-4 du même port ; en Belgique, Cadzand ajusté sur Rijkswaterstaat). La force du rappel est
choisie à l'intérieur de la période d'ajustement ; la période de contrôle ne sert qu'à mesurer."""
import csv, datetime as dt, functools, html, os, re, subprocess
import numpy as np
import harmoniques as H

NOMS = list(H.COMBIS)
FORCES = (0.3, 1.0, 3.0, 10.0, 30.0, 100.0)
MN = np.timedelta64(1, "m")


def norvege(dossier, port):
    t, v, pm = [], [], []
    base = re.sub(r"\W", "_", port)
    for an in (2025, 2026, 2027):
        with open(os.path.join(dossier, "norvege", "%s_%d.xml" % (base, an)), encoding="utf-8") as f:
            x = f.read()
        assert "<reflevelcode>CD</reflevelcode>" in x, ("référence inattendue", port)
        for h, quand, genre in re.findall(r'<waterlevel value="([-\d.]+)" time="([^"]+)\+00:00" flag="(high|low)"/>', x):
            t.append(np.datetime64(quand, "m")); v.append(float(h) / 100); pm.append(genre == "high")
    return trie(t, v, pm)


def irlande(dossier, station):
    t, v, pm = [], [], []
    with open(os.path.join(dossier, "irlande", station + ".csv"), encoding="utf-8") as f:
        for l in csv.DictReader(f):
            if l["tide_time_category"] in ("HIGH", "LOW"):
                t.append(np.datetime64(l["time"].rstrip("Z"), "m")); v.append(float(l["Water_Level_ODMalin"]))
                pm.append(l["tide_time_category"] == "HIGH")
    # la série officielle n'a pas de 29 février 2028 et y répète des étales : ces quelques jours sont écartés
    t, v, pm = np.array(t), np.array(v), np.array(pm)
    sain = (t < np.datetime64("2028-02-27")) | (t >= np.datetime64("2028-03-02"))
    return trie(t[sain], v[sain], pm[sain])


def heure_ut(local):
    """Heure légale belge -> UT (été : du dernier dimanche de mars à 1 h UT au dernier dimanche d'octobre à 1 h UT)."""
    def dernier_dimanche(an, mois):
        j = dt.datetime(an, mois, 31, 1)
        return j - dt.timedelta(days=(j.weekday() + 1) % 7)
    ete = local - dt.timedelta(hours=2)
    if dernier_dimanche(local.year, 3) <= ete < dernier_dimanche(local.year, 10):
        return ete
    return local - dt.timedelta(hours=1)


@functools.lru_cache(maxsize=None)
def _getijtafels(fichier):
    """{PORT: [(heure UT, hauteur TAW, pleine mer)]} lu par la position des mots dans le PDF."""
    x = subprocess.run(["pdftotext", "-bbox", fichier, "-"], capture_output=True, text=True, check=True).stdout
    MOIS = "januari februari maart april mei juni juli augustus september oktober november december".split()
    out = {}
    for page in re.findall(r"<page [^>]*>.*?</page>", x, re.S):
        mots = [(float(a), float(b), html.unescape(m)) for a, b, m in
                re.findall(r'<word xMin="([\d.]+)" yMin="([\d.]+)"[^>]*>([^<]*)</word>', page)]
        textes = [m for _, _, m in mots]
        port = next((p for p in ("Nieuwpoort", "Oostende", "Blankenberge", "Zeebrugge") if p in textes), None)
        mois = next((i + 1 for i, m in enumerate(MOIS) if m in textes), None)
        if not port or not mois or "Hoogwater" not in textes:
            continue
        an = int(next(m for m in textes if re.fullmatch(r"20\d\d", m)))
        hauts = sorted(a for a, _, m in mots if m == "Hoogwater")
        bas = sorted(a for a, _, m in mots if m == "Laagwater")
        entetes = sorted(a for a, _, m in mots if m == "Datum")
        assert len(hauts) == len(bas) == len(entetes) == 2, ("mise en page inattendue", port, mois)
        sous = max(b for _, b, m in mots if m == "TAW") + 3
        for k in (0, 1):
            gauche = entetes[k] - 15
            droite = entetes[1] - 15 if k == 0 else 1e9
            zone = [(a, b, m) for a, b, m in mots if gauche <= a < droite and b > sous]
            jours = sorted((b, int(m)) for a, b, m in zone if re.fullmatch(r"\d\d", m) and a < entetes[k] + 15)
            frontiere = (hauts[k] + bas[k]) / 2 + 2
            for a, b, m in zone:
                if not re.fullmatch(r"\d\d:\d\d", m):
                    continue
                h = [mm for aa, bb, mm in zone if abs(bb - b) < 3 and a < aa < a + 60 and re.fullmatch(r"-?\d+,\d\d", mm)]
                assert h, ("hauteur manquante", port, mois, m)
                jour = [j for bb, j in jours if bb <= b + 3][-1]
                quand = heure_ut(dt.datetime(an, mois, jour, int(m[:2]), int(m[3:])))
                out.setdefault(port, []).append((np.datetime64(quand, "m"), float(h[0].replace(",", ".")), a < frontiere))
    return out


def belgique(dossier, port):
    l = []
    for an in (2026, 2027):
        edition = _getijtafels(os.path.join(dossier, "belgique", "getijtafels_kust_%d.pdf" % an))[port]
        assert len(edition) > 1350, ("édition incomplète", an, port, len(edition))
        l += edition
    return trie(*zip(*l))


def trie(t, v, pm):
    t, v, pm = np.array(t, "datetime64[m]"), np.array(v, float), np.array(pm, bool)
    t, i = np.unique(t, return_index=True)
    v, pm = v[i], pm[i]
    ecart = np.diff(t) / MN
    # une pleine et une basse mer alternent, environ toutes les 6 h (étales doubles admises)
    assert len(t) > 1000 and (pm[1:] != pm[:-1]).mean() > 0.99 and np.median(ecart) > 300 and (ecart > 1200).sum() <= 1, \
        ("série de pleines et basses mers incohérente", len(t))
    return t, v, pm


def ajuster(serie, depart, force):
    """Constantes (z0, A, B) ; « depart » : (noms, A, B) de départ."""
    t, v, _ = serie
    t = t.astype("datetime64[s]")
    d = np.timedelta64(1200, "s")
    C, S = H.arguments(t, NOMS)
    Cp, Sp = H.arguments(t + d, NOMS)
    Cm, Sm = H.arguments(t - d, NOMS)
    X = np.concatenate([np.ones((len(t), 1)), C, S], axis=1)
    pente = np.concatenate([np.zeros((len(t), 1)), Cp - Cm, Sp - Sm], axis=1) * 1.5    # m par heure
    K = len(NOMS)
    x0 = np.zeros(1 + 2 * K)
    for n, a, b in zip(*depart):
        x0[1 + NOMS.index(n)], x0[1 + K + NOMS.index(n)] = a, b
    rappel = np.full(1 + 2 * K, force)
    rappel[0] = 0
    x = np.linalg.solve(X.T @ X + pente.T @ pente + np.diag(rappel), X.T @ v + rappel * x0)
    return x[0], x[1:1 + K], x[1 + K:]


def mesurer(serie, z0, A, B):
    """Écarts aux pleines et basses mers officielles : minutes et cm, le plus mauvais des deux."""
    t, v, pm = serie
    grille = np.arange(t[0] - np.timedelta64(1, "D"), t[-1] + np.timedelta64(1, "D"), np.timedelta64(10, "m"))
    h = H.predire(grille, NOMS, z0, A, B)
    haut, bas = H.etales(grille, h)
    r = {}
    for nom, genre, i in (("pm", True, haut), ("bm", False, bas)):
        quand = grille[i] + (H.sommet(h, i) * 600).astype("timedelta64[s]")
        valeur = h[i]
        a = t[pm == genre].astype("datetime64[s]")
        j = np.clip(np.searchsorted(quand, a), 1, len(quand) - 1)
        j = np.where(np.abs(quand[j] - a) < np.abs(quand[j - 1] - a), j, j - 1)
        minutes = np.abs((quand[j] - a) / np.timedelta64(1, "m"))
        cm = np.abs(valeur[j] - v[pm == genre]) * 100
        r[nom] = {"nombre": int(len(a)), "heure_mediane_min": round(float(np.median(minutes)), 1),
                  "heure_p95_min": round(float(np.percentile(minutes, 95))),
                  "hauteur_mediane_cm": round(float(np.median(cm)), 1), "hauteur_p95_cm": round(float(np.percentile(cm, 95)), 1)}
    return r


def note(pm, bm, annee_reservee):
    """(A, B ou C ; remarque). Seuils : médiane et 95 % de l'heure (min) et de la hauteur (cm) ; A exige une année non utilisée."""
    pire = {k: max(pm[k], bm[k]) for k in ("heure_mediane_min", "heure_p95_min", "hauteur_mediane_cm", "hauteur_p95_cm")}
    plate = pire["heure_p95_min"] > 60     # étales plates ou doubles : le 95 % des heures ne dit rien de la marée
    for lettre, tm, tp, hm, hp in (("A", 10, 20, 10, 20), ("B", 20, 40, 15, 30)):
        if (pire["heure_mediane_min"] <= tm and (plate or pire["heure_p95_min"] <= tp)
                and pire["hauteur_mediane_cm"] <= hm and pire["hauteur_p95_cm"] <= hp):
            break
    else:
        lettre = "C"
    remarques = ["étale imprécise"] if plate else []
    if lettre == "A" and not annee_reservee:
        lettre = "B"
        remarques.append("contrôle sur quatre mois, pas sur une année")
    return lettre, " ; ".join(remarques)


def champs(mesure, source, periode, annee_reservee=True):
    """Champs de fiabilité de la table « marees », à partir d'une mesure pm / bm."""
    pm, bm = mesure["pm"], mesure["bm"]
    lettre, remarque = note(pm, bm, annee_reservee)
    pire = lambda k: float(max(pm[k], bm[k]))
    return {"fiabilite": lettre, "ctrl_source": source, "ctrl_periode": periode, "ctrl_nombre": pm["nombre"] + bm["nombre"],
            "ctrl_dt_med": pire("heure_mediane_min"), "ctrl_dt_p95": pire("heure_p95_min"),
            "ctrl_dh_med": pire("hauteur_mediane_cm"), "ctrl_dh_p95": pire("hauteur_p95_cm"), "ctrl_note": remarque}


def entre(serie, a, b):
    m = (serie[0] >= np.datetime64(a)) & (serie[0] < np.datetime64(b))
    return tuple(x[m] for x in serie)


def caler(serie, depart, coupures):
    """« coupures » : (début, fin du réglage de la force, fin de l'ajustement, fin du contrôle).
    Renvoie les constantes sur toute la série (celles qui vont dans la carte) et la mesure sur la période de contrôle
    des constantes ajustées sans elle."""
    a, b, c, d = coupures
    essai, verif = entre(serie, a, b), entre(serie, b, c)

    def cout(f):
        r = mesurer(verif, *ajuster(essai, depart, f))
        return sum(r[k]["heure_mediane_min"] / 10 + r[k]["hauteur_p95_cm"] / 20 for k in ("pm", "bm"))

    force = min(FORCES, key=cout)
    mesure = mesurer(entre(serie, c, d), *ajuster(entre(serie, a, c), depart, force))
    mesure["force_du_rappel"] = force
    return ajuster(entre(serie, a, d), depart, force), mesure


# début d'identifiant TICON : (pays, nom du fichier, latitude et longitude de la station officielle)
OFFICIELS = {
    "bergen-bgo": ("norvege", "Bergen", 60.398, 5.32),
    "maloy-may": ("norvege", "Måløy", 61.934, 5.113),
    "alesund-aes": ("norvege", "Ålesund", 62.469, 6.152),
    "kristiansund-ksu": ("norvege", "Kristiansund", 63.114, 7.734),
    "vardo-vaw": ("norvege", "Vardø", 70.375, 31.104),
    "hammerfest-hft": ("norvege", "Hammerfest", 70.665, 23.683),
    "honningsvag-hvg": ("norvege", "Honningsvåg", 70.98, 25.973),
    "rorvik-rvk": ("norvege", "Rørvik", 64.859, 11.23),
    "bodo-boo": ("norvege", "Bodø", 67.292, 14.4),
    "kabelvag-kab": ("norvege", "Kabelvåg", 68.213, 14.482),
    "narvik-nvk": ("norvege", "Narvik", 68.428, 17.426),
    "harstad-har": ("norvege", "Harstad", 68.801, 16.548),
    "andenes-anx": ("norvege", "Andenes", 69.326, 16.135),
    "tromso-tos": ("norvege", "Tromsø", 69.646, 18.955),
    "heimsjo-hei": ("norvege", "Heimsjø", 63.425, 9.102),
    "trondheim-trd": ("norvege", "Trondheim", 63.436, 10.392),
    "mausund-msu": ("norvege", "Mausund", 63.869, 8.665),
    "dunmore_east_harbour-dun": ("irlande", "Dunmore", 52.14754, -6.99166),
    "rosslare-ros": ("irlande", "Rosslare", 52.2546, -6.334861),
    "wexford_harbour-wex": ("irlande", "Wexford", 52.33852, -6.4589),
    "dublin_port-dub": ("irlande", "Dublin_Port", 53.34574, -6.22166),
    "howth_water_level_1-how": ("irlande", "Howth", 53.39148, -6.0683),
    "skerries_harbour-ske": ("irlande", "Skerries", 53.585, -6.108117),
    "ballyglass_harbour-bal": ("irlande", "Ballyglass", 54.253, -9.89),
    "sligo-sli": ("irlande", "Sligo", 54.3046, -8.5689),
    "killybegs_port-kil": ("irlande", "Killybegs", 54.6364, -8.3949),
    "aranmore_island_leabgarrow-ara": ("irlande", "Aranmore", 54.9896, -8.49562),
    "malin_head_portmore_pier-mal": ("irlande", "Malin_Head", 55.37168, -7.33432),
    "kilrush_lough-kil": ("irlande", "Kilrush", 52.63191, -9.50208),
    "inishmore-ini": ("irlande", "Inishmore", 53.126, -9.66),
    "galway_port-gal": ("irlande", "Galway", 53.26895, -9.04796),
    "roonagh_pier-roo": ("irlande", "Roonagh", 53.76235, -9.90442),
    "union_hall_harbor_2-uni": ("irlande", "Union_Hall", 51.559, -9.1335),
    "castletownbere_port-cas": ("irlande", "Castletownbere", 51.6496, -9.9034),
    "ballycotton_harbour-bal": ("irlande", "Ballycotton", 51.82776, -8.0007),
    "dingle_harbour-din": ("irlande", "Dingle", 52.13924, -10.27732),
}
PAYS = {
    "norvege": {"lire": norvege, "source": "Kartverket", "periode": "2027", "zero": "ZH",
                "coupures": ("2025-01-01", "2026-01-01", "2027-01-01", "2028-01-01"), "annee": True},
    "irlande": {"lire": irlande, "source": "Marine Institute", "periode": "2028", "zero": "lat_calc",
                "coupures": ("2026-01-01", "2027-01-01", "2028-01-01", "2029-01-01"), "annee": True},
    "belgique": {"lire": belgique, "source": "MDK - afdeling Kust - Vlaamse Hydrografie", "periode": "2027",
                 "zero": "lat_calc", "coupures": ("2026-01-01", "2026-09-01", "2027-01-01", "2028-01-01"), "annee": True},
}
# Ports belges des Getijtafels : (latitude, longitude)
BELGIQUE = {"Nieuwpoort": (51.152, 2.722), "Oostende": (51.233, 2.925), "Blankenberge": (51.316, 3.109), "Zeebrugge": (51.347, 3.198)}


def officiel(ident):
    """(pays, clé, latitude, longitude) pour un identifiant TICON, ou None."""
    return next((v for k, v in OFFICIELS.items() if ident.split("/")[-1].startswith(k + "-")), None)


@functools.lru_cache(maxsize=None)
def _caler(dossier, pays, cle, depart):
    P = PAYS[pays]
    noms, A, B = zip(*depart)
    (z0, A, B), mesure = caler(P["lire"](dossier, cle), (noms, A, B), P["coupures"])
    return z0, A, B, mesure


def port(dossier, pays, cle, noms, A, B):
    """(z0 au-dessus de la référence de la source, A, B, champs de fiabilité, mesure)."""
    z0, A, B, mesure = _caler(dossier, pays, cle, tuple((n, float(a), float(b)) for n, a, b in zip(noms, A, B)))
    P = PAYS[pays]
    return z0, A, B, champs(mesure, P["source"], P["periode"], P["annee"]), mesure
