"""Publie l'essai de la carte des eaux intérieures néerlandaises (fond terrestre, voir fond7.py) à la place de la carte en ligne."""
import json, os, sqlite3, subprocess, time
import militaire
from amers_zone import etat
from paquets_outil import ouvre, paquet
Z = "7-eaux-interieures-nl"; NOM = Z + "_standard.norohe.mbtiles"; D = os.environ["GITHUB_REPOSITORY"]
def prend(n, s): subprocess.run(["curl", "-sSfL", "--retry", "5", "-o", s, f"https://github.com/{D}/releases/download/cartes-monde/{n}"], check=True)
prend(NOM, "avant.pkg"); prend(Z + "-essai_standard.norohe.mbtiles", "essai.pkg"); a = etat("avant.pkg"); noms = ouvre("essai.pkg")
militaire.main(next(n for n in noms if "_zones_" in n), None)
for n in noms:
    db = sqlite3.connect(n); db.execute("UPDATE metadata SET value='1' WHERE name='carte_version'"); db.commit(); db.close()      # l'essai avait déjà pris le numéro 2
paquet(noms, NOM); b = etat(NOM); assert a.keys() == b.keys()
for k in a: print(k, a[k], "->", b[k], flush=True); assert b[k][1] == a[k][1] and b[k][0] >= a[k][0] - 10
for rel in ("cartes-monde", "cartes-marines-v2"):
    for i in range(6):
        if subprocess.run(["gh", "release", "upload", rel, NOM, "-R", D, "--clobber"]).returncode == 0: break
        time.sleep(20 * (i + 1))
    else: raise SystemExit("envoi impossible : " + rel)
print("publié", os.path.getsize(NOM))
