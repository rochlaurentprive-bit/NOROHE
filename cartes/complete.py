"""Compléments d'une carte publiée : zones militaires, canal de Kiel, relevés fins de la mer.
Usage : python3 complete.py <zone> [essai]   (répertoire vide ; « essai » publie sous un autre nom)"""
import json, os, sqlite3, subprocess, sys, time
import amers_zone, eaux_closes, estran, fins_mer, france, ienc, militaire
from paquets_outil import ouvre, paquet

ici = os.path.dirname(os.path.abspath(__file__))

def main(zone, essai):
    depot, nom = os.environ["GITHUB_REPOSITORY"], f"{zone}_standard.norohe.mbtiles"
    cfg = {}
    for f in ("regions.json", "zones-monde.json"):
        cfg.update(json.load(open(os.path.join(ici, f))))
    subprocess.run(["curl", "-sSfL", "--retry", "5", "-o", "avant.pkg", f"https://github.com/{depot}/releases/download/cartes-monde/{nom}"], check=True)
    a = amers_zone.etat("avant.pkg")
    noms = ouvre("avant.pkg")
    z = next(n for n in noms if "_zones_" in n)
    plus = 0 if zone in ("med-golfe-du-lion", "med-cote-d-azur", "med-corse") else militaire.main(z, cfg[zone]["bbox"])      # 30/12/2026 : zones militaires laissées telles que contrôlées
    fins = fins_mer.main(next(n for n in noms if "_profondeurs_" in n), zone) if zone in fins_mer.ZONES else 0
    if not zone.startswith("7-") and ienc.concerne(cfg[zone]["bbox"]):
        fins += ienc.main(next(n for n in noms if "_profondeurs_" in n))
    if zone[:2] in ("4-", "7-"):
        fins += eaux_closes.main(next(n for n in noms if "_profondeurs" in n))
    if (zone[:2] in ("1-", "2-", "3-") or zone.startswith("atlantique-") or zone in ("med-golfe-du-lion", "med-cote-d-azur", "med-corse")) and france.concerne(cfg[zone]["bbox"]):
        nf = france.main(next(n for n in noms if "_profondeurs_" in n)); fins += nf
    else:
        nf = 0
    if not zone.startswith("7-"):
        alt = estran.main(next(n for n in noms if "_profondeurs_" in n)); fins += alt
    else:
        alt = 0
    if not plus and not fins:
        print("rien à ajouter, carte laissée telle quelle"); return
    paquet(noms, nom)
    for n in noms:
        os.remove(n)
    b = amers_zone.etat(nom)
    assert a.keys() == b.keys()
    for k in a:
        if "_profondeurs" in k and fins:
            assert (b[k][2] >= a[k][2] or alt or nf or zone[:2] in ("4-", "7-")) and b[k][3:] == a[k][3:] and b[k][:2] == a[k][:2], (k, a[k], b[k])
        else:
            assert b[k] == (a[k][0] + (plus if "_zones_" in k else 0),) + a[k][1:], (k, a[k], b[k], plus)
    print("taille", os.path.getsize("avant.pkg") // 1000000, "->", os.path.getsize(nom) // 1000000, "Mo", flush=True)
    if essai:
        os.rename(nom, f"{zone}-essai_standard.norohe.mbtiles"); nom = f"{zone}-essai_standard.norohe.mbtiles"
    for rel in ["cartes-monde"] + (["cartes-marines-v2"] if zone[0].isdigit() and not essai else []):
        for i in range(6):
            if subprocess.run(["gh", "release", "upload", rel, nom, "-R", depot, "--clobber"]).returncode == 0:
                break
            time.sleep(20 * (i + 1))
        else:
            raise SystemExit("envoi impossible : " + rel)
    print("publié", nom, flush=True)

if __name__ == "__main__":
    main(sys.argv[1], len(sys.argv) > 2)
