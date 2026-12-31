#!/usr/bin/env python3
"""Carte d'ESSAI locale avec atlas de courants : copie de la carte publiée, plus les tables « courants » et « courants_meta »
dans sa base *_profondeurs. Rien n'est publié ; la carte publiée n'est que lue (téléchargée une fois si elle manque).

  python3 tools/courants/carte_essai.py ATLAS.sqlite [--sortie DOSSIER] [--base CARTE.norohe.mbtiles]"""
import argparse
import json
import os
import sqlite3
import struct
import subprocess
import tempfile

ZONE = "3-belgique-zelande"
URL = "https://github.com/rochlaurentprive-bit/NOROHE/releases/download/cartes-monde/%s_standard.norohe.mbtiles" % ZONE


def index(f):
    f.seek(0)
    if f.read(8) != b"NOROHEPK":
        raise SystemExit("ce fichier n'est pas un paquet de cartes NOROHE")
    n = struct.unpack("<I", f.read(4))[0]
    return 12 + n, json.loads(f.read(n))


def ajouter(base, atlas):
    """base : chemin de la base des profondeurs (modifiée sur place) ; atlas : sortie de l'essai d'atlas."""
    db = sqlite3.connect(base)
    db.execute("ATTACH ? AS a", (atlas,))
    for table in ("courants_meta", "courants"):
        sql = db.execute("SELECT sql FROM a.sqlite_master WHERE name = ?", (table,)).fetchone()[0]
        db.execute(sql)
        db.execute("INSERT INTO %s SELECT * FROM a.%s" % (table, table))
    db.commit()
    db.execute("DETACH a")
    db.close()


def main():
    p = argparse.ArgumentParser()
    p.add_argument("atlas")
    p.add_argument("--sortie", default=".")
    p.add_argument("--base", help="copie locale de la carte publiée")
    a = p.parse_args()
    if not os.path.isfile(a.atlas):
        raise SystemExit("atlas introuvable : " + a.atlas)
    with tempfile.TemporaryDirectory() as tmp:
        carte = a.base
        if not carte:
            carte = os.path.join(tmp, "publiee.norohe.mbtiles")
            subprocess.run(["curl", "-sfL", "--retry", "3", "-o", carte, URL], check=True)
        os.makedirs(a.sortie, exist_ok=True)
        sortie = os.path.join(a.sortie, ZONE + "_essai-courants.norohe.mbtiles")
        if os.path.abspath(sortie) == os.path.abspath(carte):
            raise SystemExit("la sortie écraserait la carte de départ")
        with open(carte, "rb") as f:
            debut, parts = index(f)
            fichiers = []
            for i, q in enumerate(parts):
                chemin = os.path.join(tmp, "partie%d" % i)
                f.seek(debut + q["o"])
                with open(chemin, "wb") as g:
                    g.write(f.read(q["s"]))
                fichiers.append(chemin)
        cibles = [i for i, q in enumerate(parts) if "_profondeurs" in q["n"]]
        if len(cibles) != 1:
            raise SystemExit("base des profondeurs introuvable")
        ajouter(fichiers[cibles[0]], os.path.abspath(a.atlas))
        o = 0
        neuf = []
        for q, chemin in zip(parts, fichiers):
            neuf.append({"n": q["n"], "o": o, "s": os.path.getsize(chemin)})
            o += neuf[-1]["s"]
        tete = json.dumps(neuf, separators=(",", ":")).encode()
        with open(sortie, "wb") as g:
            g.write(b"NOROHEPK" + struct.pack("<I", len(tete)) + tete)
            for chemin in fichiers:
                with open(chemin, "rb") as h:
                    g.write(h.read())
    print(sortie, os.path.getsize(sortie), "octets")


if __name__ == "__main__":
    main()
