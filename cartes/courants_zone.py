"""Ajoute les courants et les marées à une carte publiée, sans rien changer d'autre, puis la publie.
Usage : python3 courants_zone.py <zone> [essai]   (répertoire vide ; « essai » publie sous un autre nom)"""
import os, subprocess, sys, time
import courants_carte
from amers_zone import etat
from paquets_outil import ouvre, paquet

def main(zone, essai):
    courants = courants_carte.fiche(zone)["classe"] == "maree"
    marees = os.path.isfile(os.path.join(courants_carte.ICI, "marees", "marees_%s.sqlite" % zone))
    if not courants and not marees:
        print(zone, ": carte sans marée utile, laissée telle quelle"); return
    depot, nom = os.environ["GITHUB_REPOSITORY"], f"{zone}_standard.norohe.mbtiles"
    atlas = os.path.join(os.environ.get("COURANTS_ATLAS") or os.path.join(courants_carte.ICI, "courants", "atlas"), zone + "_courants.sqlite")
    if courants and not os.path.isfile(atlas):
        raise SystemExit("atlas absent : " + atlas)
    subprocess.run(["curl", "-sSfL", "--retry", "5", "-o", "avant.pkg", f"https://github.com/{depot}/releases/download/cartes-monde/{nom}"], check=True)
    a = etat("avant.pkg")
    noms = ouvre("avant.pkg")
    sortie = f"{zone}-essai_standard.norohe.mbtiles" if essai else nom
    paquet(noms, sortie)
    for n in noms:
        os.remove(n)
    b = etat(sortie)
    assert a == b, (a, b)          # mêmes objets, tuiles et grilles : seuls les courants, les marées et la version changent
    for rel in ["cartes-monde"] + (["cartes-marines-v2"] if zone[0].isdigit() and not essai else []):
        for i in range(6):
            if subprocess.run(["gh", "release", "upload", rel, sortie, "-R", depot, "--clobber"]).returncode == 0:
                break
            time.sleep(20 * (i + 1))
        else:
            raise SystemExit("envoi impossible : " + rel)
    print("publié", sortie, flush=True)

if __name__ == "__main__":
    main(sys.argv[1], len(sys.argv) > 2)
