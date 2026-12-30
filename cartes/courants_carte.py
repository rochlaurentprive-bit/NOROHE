"""Courants de marée DANS les cartes : étape de la chaîne de fabrication et contrôle avant publication.

Appelé par les deux fonctions qui fabriquent un paquet (paquets_outil.paquet et .github/scripts/paquets.paquet) :
toute reconstruction d'une carte à marée reprend son atlas, ou le paquet est refusé. Sources, dans cet ordre :
  1. cartes/courants/atlas/<zone>_courants.sqlite (ou le dossier COURANTS_ATLAS) : un atlas recalculé remplace l'ancien ;
  2. les tables déjà présentes dans la carte ;
  3. la carte publiée précédente (cas des reconstructions à partir des calques d'origine).
Cartes à marée et fiabilité de chaque atlas (« faible » ou « bonne ») : courants/zones.json. Bibliothèque standard seulement.

  python3 cartes/courants_carte.py --controle CARTE.norohe.mbtiles ...
  python3 cartes/courants_carte.py --ajouter CARTE.norohe.mbtiles --sortie DOSSIER     (refait le paquet, ne publie rien)"""
import json
import os
import re
import sqlite3
import struct
import subprocess
import sys
import tempfile
import zlib

ICI = os.path.dirname(os.path.abspath(__file__))
TABLES = ("courants_meta", "courants")


class Refus(SystemExit):
    pass


def zones():
    with open(os.path.join(ICI, "courants", "zones.json"), encoding="utf-8") as f:
        return json.load(f)


def zone_de(paquet):
    """« x_standard.norohe.mbtiles », « x-essai_standard... » -> « x »."""
    m = re.fullmatch(r"(.+?)(?:-essai|-amers)?_standard\.norohe\.mbtiles", os.path.basename(paquet))
    if not m:
        raise Refus("courants : nom de paquet inattendu : " + os.path.basename(paquet))
    return m.group(1)


def fiche(zone):
    Z = zones()
    if zone not in Z:
        raise Refus("courants : carte « %s » non classée dans cartes/courants/zones.json" % zone)
    for nom in ("regions.json", "zones-monde.json"):
        with open(os.path.join(ICI, nom), encoding="utf-8") as f:
            c = json.load(f).get(zone)
        if c and [float(x) for x in c["bbox"]] != [float(x) for x in Z[zone]["emprise"]]:
            raise Refus("courants : l'emprise de « %s » a changé : la reclasser et recalculer son atlas" % zone)
    return Z[zone]


def profondeurs(fichiers):
    p = [f for f in fichiers if "_profondeurs" in os.path.basename(f)]
    if len(p) != 1:
        raise Refus("courants : il faut une base des profondeurs et une seule, trouvé %d" % len(p))
    return p[0]


def presentes(base):
    db = sqlite3.connect(base)
    try:
        return all(db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (t,)).fetchone() for t in TABLES)
    finally:
        db.close()


def copier(source, base, tables=TABLES):
    """Remplace les tables (courants par défaut) de « base » par celles de « source »."""
    db = sqlite3.connect(base)
    try:
        db.execute("ATTACH ? AS a", (os.path.abspath(source),))
        for t in tables:
            sql = db.execute("SELECT sql FROM a.sqlite_master WHERE name=?", (t,)).fetchone()
            if not sql:
                raise Refus("courants : table %s absente de %s" % (t, os.path.basename(source)))
            db.execute("DROP TABLE IF EXISTS main." + t)
            db.execute(sql[0])
            db.execute("INSERT INTO main.%s SELECT * FROM a.%s" % (t, t))
        db.commit()
        db.execute("DETACH a")
    finally:
        db.close()


def url_publiee(zone):
    depot = os.environ.get("CARTES_DEPOT") or os.environ.get("GITHUB_REPOSITORY")   # CARTES_DEPOT : essai depuis un autre dépôt
    if not depot:
        return None
    return "https://github.com/%s/releases/download/cartes-monde/%s_standard.norohe.mbtiles" % (depot, zone)


def existe(url):
    """True / False (404) ; toute autre réponse arrête tout : on ne devine pas."""
    r = subprocess.run(["curl", "-sL", "--retry", "5", "-r", "0-0", "-o", os.devnull, "-w", "%{http_code}", url],
                       capture_output=True, text=True)
    code = r.stdout.strip()
    if code in ("200", "206"):
        return True
    if code == "404":
        return False
    raise Refus("courants : carte publiée illisible (HTTP %s), rien n'est fait" % code)


def version_publiee(zone):
    """carte_version de la carte en ligne (0 si aucune) : une reconstruction depuis zéro ne doit jamais redescendre."""
    url = url_publiee(zone)
    if not url or not existe(url):
        return 0
    sys.path.insert(0, os.path.join(ICI, "listes"))
    import versions
    return versions.version(url)[0]


def reprendre_publiee(zone, base):
    url = url_publiee(zone)
    if not url or not existe(url):
        return False
    with tempfile.TemporaryDirectory() as d:
        pkg = os.path.join(d, "publiee")
        subprocess.run(["curl", "-sSfL", "--retry", "5", "-o", pkg, url], check=True)
        with open(pkg, "rb") as f:
            if f.read(8) != b"NOROHEPK":
                raise Refus("courants : la carte publiée n'est pas un paquet")
            n = struct.unpack("<I", f.read(4))[0]
            for e in json.loads(f.read(n)):
                if "_profondeurs" not in e["n"]:
                    continue
                ancienne = os.path.join(d, "ancienne.mbtiles")
                f.seek(12 + n + e["o"])
                with open(ancienne, "wb") as w:
                    reste = e["s"]
                    while reste:
                        b = f.read(min(1 << 20, reste))
                        if not b:
                            raise Refus("courants : carte publiée tronquée")
                        w.write(b)
                        reste -= len(b)
                if presentes(ancienne):
                    copier(ancienne, base)
                    return True
    return False


def marees(fichiers, zone):
    """Constantes de marée des ports (cartes/marees/) : jointes à la carte quand elles existent, gardées sinon."""
    source = os.path.join(ICI, "marees", "marees_%s.sqlite" % zone)
    if os.path.isfile(source):
        copier(source, profondeurs(fichiers), ("marees_meta", "marees"))
        print("marées :", zone, flush=True)


def noter_fiabilite(base, valeur):
    """courants_meta « fiabilite » : reprise de zones.json à chaque paquet, quelle que soit la source de l'atlas."""
    db = sqlite3.connect(base)
    try:
        db.execute("DELETE FROM courants_meta WHERE name='fiabilite'")
        db.execute("INSERT INTO courants_meta (name, value) VALUES ('fiabilite', ?)", (valeur,))
        db.commit()
    finally:
        db.close()


def integrer(fichiers, zone):
    marees(fichiers, zone)
    if fiche(zone)["classe"] != "maree":
        return
    base = profondeurs(fichiers)
    atlas = os.path.join(os.environ.get("COURANTS_ATLAS") or os.path.join(ICI, "courants", "atlas"), zone + "_courants.sqlite")
    if os.path.isfile(atlas):
        copier(atlas, base)
        print("courants :", zone, ": atlas", os.path.basename(atlas), flush=True)
    elif presentes(base):
        print("courants :", zone, ": atlas déjà dans la carte, gardé", flush=True)
    elif reprendre_publiee(zone, base):
        print("courants :", zone, ": atlas repris de la carte publiée", flush=True)
    if presentes(base) and fiche(zone).get("fiabilite"):
        noter_fiabilite(base, fiche(zone)["fiabilite"])


def controler(fichiers, zone):
    """Refuse (Refus) une carte à marée sans courants valables."""
    z = fiche(zone)
    if z["classe"] != "maree":
        return
    base = profondeurs(fichiers)
    aide = " : calculer l'atlas (dépôt du chantier, tâche atlas-courants) et le placer dans cartes/courants/atlas/"
    if not presentes(base):
        raise Refus("REFUS : « %s » est une carte à marée sans courants" % zone + aide)
    db = sqlite3.connect(base)
    try:
        m = dict(db.execute("SELECT name, value FROM courants_meta"))
        blocs = [d for (d,) in db.execute("SELECT d FROM courants")]
    finally:
        db.close()
    emprise = ",".join(str(float(x)) for x in z["emprise"])
    requis = ("constituants", "echelle", "bloc", "lat0", "lon0", "dlat", "dlon")
    try:
        points = sum(struct.unpack_from("<H", zlib.decompress(b))[0] for b in blocs)
    except (zlib.error, struct.error):
        points = 0
    faute = ("format inconnu" if m.get("format") != "1" or any(k not in m for k in requis) else
             "atlas d'une autre carte (%s)" % m.get("zone") if m.get("zone") != zone else
             "atlas calculé pour une autre emprise" if m.get("emprise") != emprise else
             "mention Copernicus absente" if "Copernicus" not in m.get("mention", "") else
             "atlas vide ou abîmé" if not points else
             "fiabilité non classée dans zones.json" if z.get("fiabilite") not in ("faible", "bonne") else
             "fiabilité absente ou différente de zones.json" if m.get("fiabilite") != z["fiabilite"] else None)
    if faute:
        raise Refus("REFUS : courants de « %s » : %s" % (zone, faute) + aide)


def main(args):
    sys.path.insert(0, ICI)
    import paquets_outil
    if args[:1] == ["--controle"] and len(args) > 1:
        mauvaises = []
        for p in args[1:]:
            ici = os.getcwd()
            chemin = os.path.abspath(p)
            with tempfile.TemporaryDirectory() as d:
                os.chdir(d)
                try:
                    controler(paquets_outil.ouvre(chemin), zone_de(p))
                    print("accepté", os.path.basename(p))
                except Refus as e:
                    print(e)
                    mauvaises.append(p)
                finally:
                    os.chdir(ici)
        raise SystemExit(1 if mauvaises else 0)
    if len(args) == 4 and args[0] == "--ajouter" and args[2] == "--sortie":
        source, sortie = os.path.abspath(args[1]), os.path.abspath(os.path.join(args[3], os.path.basename(args[1])))
        if source == sortie:
            raise SystemExit("la sortie écraserait la carte de départ")
        os.makedirs(os.path.dirname(sortie), exist_ok=True)
        ici = os.getcwd()
        with tempfile.TemporaryDirectory() as d:
            os.chdir(d)
            try:
                paquets_outil.paquet(paquets_outil.ouvre(source), sortie)
            finally:
                os.chdir(ici)
        print(sortie)
        return
    raise SystemExit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
