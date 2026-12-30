"""Essai, sans rien publier : reprend chaque carte publiée, ajoute courants et marées par la chaîne, vérifie chacune,
et garde les cartes à courants, rangées en lots
(les cartes avec marées seules sont vérifiées comme les autres, mais pas gardées : artefacts plus petits). Ce programme ne fait que LIRE la release publique : aucune commande d'envoi.

  python3 cartes/essai_courants.py SORTIE                  cartes de la release « cartes-monde » (gh avec accès en lecture)
  python3 cartes/essai_courants.py SORTIE --local DOSSIER  cartes déjà sur le disque (sans réseau)"""
import argparse
import hashlib
import json
import math
import os
import re
import sqlite3
import subprocess
import sys
import tempfile

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import courants_carte as C
import paquets_outil

DEPOT = os.environ.get("CARTES_DEPOT", "rochlaurentprive-bit/NOROHE")
LOTS = (("lot-1-france-benelux-allemagne", ("1-", "2-", "3-", "4-", "5-", "atlantique-")),
        ("lot-2-iles-britanniques", ("gb-", "irlande-")),
        ("lot-3-nord", ("norvege-", "danemark-", "feroe", "kiel-")),
        ("lot-4-sud", ("espagne-", "portugal-", "cadix-", "maroc-", "canaries-", "madere", "med-")))


def lot_de(zone):
    """Lot d'une carte à marée ; None pour les autres cartes, vérifiées mais non gardées."""
    z = C.zones().get(zone)
    if not z or z["classe"] != "maree":
        return None
    return next((nom for nom, debuts in LOTS if zone.startswith(debuts)), "lot-5-autres")
NOM = re.compile(r"([a-z0-9-]+?)(?<!-essai)(?<!-amers)_standard\.norohe\.mbtiles")
AJOUTS = ("courants", "courants_meta", "marees", "marees_meta")


def publiees():
    """{zone: (nom, url, taille, empreinte)} des cartes en ligne."""
    gh = lambda chemin: json.loads(subprocess.run(["gh", "api", "repos/%s/%s" % (DEPOT, chemin)],
                                                  capture_output=True, text=True, check=True).stdout)
    release, out, page = gh("releases/tags/cartes-monde")["id"], {}, 1
    while True:
        lot = gh("releases/%d/assets?per_page=100&page=%d" % (release, page))
        for x in lot:
            m = NOM.fullmatch(x["name"])
            if m:
                out[m.group(1)] = (x["name"], x["browser_download_url"], x["size"], x.get("digest") or "")
        if len(lot) < 100:
            return out
        page += 1


def sha256(f):
    h = hashlib.sha256()
    with open(f, "rb") as r:
        for bloc in iter(lambda: r.read(1 << 20), b""):
            h.update(bloc)
    return "sha256:" + h.hexdigest()


def contenu(base):
    """{table: (lignes, empreinte)} de tout ce que l'étape ne doit PAS changer."""
    db = sqlite3.connect(base)
    try:
        assert db.execute("PRAGMA quick_check").fetchone()[0] == "ok", "base abîmée : " + os.path.basename(base)
        out = {}
        for (t,) in db.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").fetchall():
            if t in AJOUTS:
                continue
            filtre = " WHERE name NOT IN ('carte_version','carte_date','donnees')" if t == "metadata" else ""
            h, n = hashlib.sha256(), 0
            lignes = db.execute('SELECT * FROM "%s"%s%s' % (t, filtre, " ORDER BY name, value" if t == "metadata" else ""))
            for ligne in lignes:
                h.update(repr(ligne).encode())
                n += 1
            out[t] = (n, h.hexdigest())
        return out
    finally:
        db.close()


def lignes_de(base, table):
    db = sqlite3.connect(base)
    try:
        if not db.execute("SELECT 1 FROM sqlite_master WHERE name=?", (table,)).fetchone():
            return None
        return sorted(db.execute("SELECT * FROM " + table).fetchall(), key=repr)
    finally:
        db.close()


def ouvrir(paquet, dossier):
    os.makedirs(dossier)
    os.chdir(dossier)
    return paquets_outil.ouvre(paquet)


def controler_marees(base, zone):
    """Refuse des marées incohérentes : autre carte, mention absente, port hors de la carte, en eau fermée ou illisible.
    Renvoie le nombre de ports. Bibliothèque standard seulement."""
    m = dict(lignes_de(base, "marees_meta") or [])
    ports = lignes_de(base, "marees")
    assert ports, "marées : aucun port"
    assert m.get("format") == "1" and m.get("zone") == zone, "marées : format ou carte inattendus"
    mention = m.get("mention", "")
    assert mention.startswith("Marée : ") and "NC" not in mention, "marées : mention absente ou non commerciale"
    combinaisons, fermes = json.loads(m["combinaisons"]), json.loads(m["sans_maree"])
    o, s, e, n = C.fiche(zone)["emprise"]
    for nom, lat, lon, z0, zero, source, constantes, fiabilite, _, _, _, dt_med, _, dh_med, _, _ in ports:
        assert fiabilite in ("A", "B", "C", "N") and (fiabilite == "N") == (dt_med is None) == (dh_med is None), \
            "marées : fiabilité incohérente : " + nom
        assert o <= lon <= e and s <= lat <= n, "marées : port hors de la carte : " + nom
        assert not any(dedans(c, lon, lat) for c in fermes), "marées : port dans une eau fermée : " + nom
        assert zero in ("ZH", "lat_calc") and 0 < z0 < 9, "marées : zéro des hauteurs invalide : " + nom
        assert "CC BY 4.0" in source or "CC0" in source or "Vlaamse Hydrografie" in source, "marées : licence non reconnue : " + nom
        assert all(k in combinaisons and math.isfinite(a) and math.isfinite(b) for k, a, b in json.loads(constantes)), \
            "marées : constantes illisibles : " + nom
        assert ("TICON" not in source or "TICON-4" in mention) and ("Rijkswaterstaat" not in source or "Rijkswaterstaat" in mention) \
            and ("Shom" not in source or "Shom" in mention) \
            and all(x not in source or x in mention for x in ("Kartverket", "Marine Institute", "Vlaamse Hydrografie")), "marées : source sans mention : " + nom
    return len(ports)


def dedans(contour, lon, lat):
    d, j = False, contour[-1]
    for i in contour:
        if (i[1] > lat) != (j[1] > lat) and lon < (j[0] - i[0]) * (lat - i[1]) / (j[1] - i[1]) + i[0]:
            d = not d
        j = i
    return d


def traiter(zone, source, sortie, travail):
    """Ajoute, refait le paquet, relit le résultat et le compare à la carte de départ. Lève en cas d'écart."""
    z = C.fiche(zone)
    noms = ouvrir(source, os.path.join(travail, "avant"))
    avant = {n: contenu(n) for n in noms}
    deja = {n: {t: lignes_de(n, t) for t in AJOUTS} for n in noms}
    paquets_outil.paquet(noms, sortie)      # intègre courants et marées, puis refuse une carte à marée sans courants
    for n in noms:
        os.remove(n)
    apres = ouvrir(sortie, os.path.join(travail, "apres"))
    assert sorted(apres) == sorted(noms), "fichiers du paquet changés : %s / %s" % (noms, apres)
    for n in apres:
        assert contenu(n) == avant[n], "contenu de la carte changé : " + n
    C.controler(apres, zone)
    bases = [n for n in apres if "_profondeurs" in n]
    r = {"classe": z["classe"], "courants": False, "marees": False}
    if z["classe"] == "maree":
        base = C.profondeurs(apres)
        atlas = os.path.join(ICI, "courants", "atlas", zone + "_courants.sqlite")
        assert lignes_de(base, "courants") == lignes_de(atlas, "courants"), "courants différents de l'atlas"
        m = dict(lignes_de(base, "courants_meta"))
        assert m.get("fiabilite") == z["fiabilite"], "fiabilité"
        r.update(courants=True, fiabilite=m["fiabilite"])
    else:
        for n in apres:
            assert all(lignes_de(n, t) == deja[n][t] for t in ("courants", "courants_meta")), "courants ajoutés à tort : " + n
    marees = os.path.join(ICI, "marees", "marees_%s.sqlite" % zone)
    if os.path.isfile(marees):
        for t in ("marees", "marees_meta"):
            assert bases and lignes_de(C.profondeurs(apres), t) == lignes_de(marees, t), "marées absentes ou différentes"
        r.update(marees=True, ports=controler_marees(C.profondeurs(apres), zone))
    r["octets"] = os.path.getsize(sortie)
    return r


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("sortie")
    p.add_argument("--local", help="dossier de cartes déjà téléchargées")
    a = p.parse_args()
    sortie = os.path.abspath(a.sortie)
    os.makedirs(sortie, exist_ok=True)
    if a.local:
        cartes = {m.group(1): (f, os.path.abspath(os.path.join(a.local, f)), 0, "")
                  for f in os.listdir(a.local) for m in [NOM.fullmatch(f)] if m}
    else:
        cartes = publiees()
    rapport, rates, depart = {}, {}, os.getcwd()
    for zone in sorted(cartes):
        nom, ou, taille, empreinte = cartes[zone]
        with tempfile.TemporaryDirectory() as d:
            try:
                source = ou
                if not a.local:
                    source = os.path.join(d, nom)
                    subprocess.run(["curl", "-sSfL", "--retry", "5", "-o", source, ou], check=True)
                    assert os.path.getsize(source) == taille, "téléchargement incomplet"
                    assert not empreinte or sha256(source) == empreinte, "empreinte différente de la release"
                lot = lot_de(zone)
                if lot:
                    os.makedirs(os.path.join(sortie, lot), exist_ok=True)
                fini = os.path.join(sortie, lot, zone + "-essai_standard.norohe.mbtiles") if lot else os.path.join(d, zone + "-essai_standard.norohe.mbtiles")
                try:
                    rapport[zone] = traiter(zone, source, fini, d)
                except BaseException:
                    if os.path.exists(fini):
                        os.remove(fini)      # jamais de carte non vérifiée dans l'artefact
                    raise
                print("VÉRIFIÉE", zone, json.dumps(rapport[zone], ensure_ascii=False), flush=True)
            except (Exception, C.Refus) as e:
                rates[zone] = "%s : %s" % (type(e).__name__, e)
                print("ÉCHEC", zone, rates[zone], flush=True)
            finally:
                os.chdir(depart)
    attendues = {f[len("marees_"):-len(".sqlite")] for f in os.listdir(os.path.join(ICI, "marees"))
                 if f.startswith("marees_") and f.endswith(".sqlite")}
    sans_carte = sorted(k for k, z in C.zones().items() if (z["classe"] == "maree" or k in attendues) and k not in cartes)
    bilan = {"verifiees": len(rapport), "echecs": rates, "avec_courants": sum(r["courants"] for r in rapport.values()),
             "avec_marees": sorted(k for k, r in rapport.items() if r["marees"]),
             "cartes_a_maree_pas_en_ligne": sans_carte,
             "marees_seules_verifiees_non_gardees": sorted(k for k, r in rapport.items() if r["marees"] and not r["courants"]), "cartes": rapport}
    with open(os.path.join(sortie, "rapport.json"), "w", encoding="utf-8") as f:
        json.dump(bilan, f, ensure_ascii=False, indent=2)
    resume = ("%d cartes vérifiées, %d avec courants, %d échec(s), marées : %s" %
              (len(rapport), bilan["avec_courants"], len(rates), ", ".join(bilan["avec_marees"]) or "aucune"))
    print(resume)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(resume + "\n")
    if rates:
        raise SystemExit("à corriger : " + ", ".join(sorted(rates)))


if __name__ == "__main__":
    main()
