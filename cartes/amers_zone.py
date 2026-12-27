"""Ajoute les amers au paquet publié d'une zone, contrôle le résultat, puis remplace le fichier publié.
Usage : python3 amers_zone.py zone   (dans un répertoire de travail vide)"""
import os, sqlite3, subprocess, sys, time
import amers
from paquets_outil import ouvre

def etat(paquet):
    """{carte: (objets, tuiles ou blocs)} et contrôle d'intégrité."""
    r = {}
    for n in ouvre(paquet):
        c = sqlite3.connect(n)
        assert c.execute("pragma quick_check").fetchone()[0] == "ok", n
        t = {x for (x,) in c.execute("select name from sqlite_master where type in ('table','view')")}
        r[n] = tuple(c.execute(f"select count(*) from {k}").fetchone()[0] if k in t else 0
                     for k in ("objets", "tiles", "grille", "cote", "fond2"))
        c.close()
        os.remove(n)
    return r

def main(zone):
    depot, nom = os.environ["GITHUB_REPOSITORY"], f"{zone}_standard.norohe.mbtiles"
    subprocess.run(["curl", "-sSfL", "--retry", "5", "-o", "avant.pkg",
                    f"https://github.com/{depot}/releases/download/cartes-monde/{nom}"], check=True)
    n = amers.main("avant.pkg", nom)
    if n is None:
        return
    a, b = etat("avant.pkg"), etat(nom)
    assert a.keys() == b.keys(), (a, b)
    for k in a:
        plus = n if "_balises_" in k else 0
        assert b[k] == (a[k][0] + plus,) + a[k][1:], (k, a[k], b[k], n)
    releases = ["cartes-monde"] + (["cartes-marines-v2"] if zone[0].isdigit() else [])
    for rel in releases:
        for essai in range(6):
            if subprocess.run(["gh", "release", "upload", rel, nom, "-R", depot, "--clobber"]).returncode == 0:
                break
            time.sleep(20 * (essai + 1))
        else:
            raise SystemExit("envoi impossible : " + rel)
    print("publié", nom, os.path.getsize(nom), flush=True)

if __name__ == "__main__":
    main(sys.argv[1])
