"""Refait la carte Pays-Bas prolongée à partir de la carte en ligne et de la bande nord, vérifie qu'elle est identique
à l'essai montré, puis la publie. Rien n'est publié si la moindre vérification échoue."""
import os, subprocess, sys, time
ici = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(ici, ".."))
import paquets_outil
depot, nom = os.environ["GITHUB_REPOSITORY"], "4-pays-bas_standard.norohe.mbtiles"
os.makedirs("t/pub", exist_ok=True); os.makedirs("t/fusion", exist_ok=True); os.chdir("t")
subprocess.run(["curl", "-sSfL", "--retry", "5", "-o", "avant.pkg", f"https://github.com/{depot}/releases/download/cartes-monde/{nom}"], check=True)
import hashlib
assert hashlib.sha256(open("avant.pkg", "rb").read()).hexdigest().startswith("50d3a758438613c8"), "la carte en ligne a changé"
os.chdir("pub"); paquets_outil.ouvre("../avant.pkg"); os.chdir("../fusion")
subprocess.run([sys.executable, os.path.join(ici, "raccord.py"), "../pub", ici], check=True)
F = [f"4-pays-bas_{c}_standard.mbtiles" for c in ("profondeurs", "zones", "dangers", "balises")]
paquets_outil.paquet(F, "../" + nom); os.chdir("..")
obtenu = subprocess.run([sys.executable, os.path.join(ici, "empreinte.py"), nom], check=True, capture_output=True, text=True).stdout
attendu = open(os.path.join(ici, "attendu.json")).read()
assert obtenu == attendu, "contenu différent de l'essai :\n" + obtenu
print("identique à l'essai montré", flush=True)
for rel in ("cartes-monde", "cartes-marines-v2"):
    for i in range(6):
        if subprocess.run(["gh", "release", "upload", rel, nom, "-R", depot, "--clobber"]).returncode == 0:
            break
        time.sleep(20 * (i + 1))
    else:
        raise SystemExit("envoi impossible : " + rel)
print("publié", nom, hashlib.sha256(open(nom, "rb").read()).hexdigest(), os.path.getsize(nom))
