"""Ajoute les relevés fins de Corse à la carte en ligne, vérifie que le résultat est identique à l'essai montré, puis publie."""
import hashlib, os, subprocess, sys, time
ici = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(ici, ".."))
import estran, france, paquets_outil
depot, nom = os.environ["GITHUB_REPOSITORY"], "med-corse_standard.norohe.mbtiles"
os.makedirs("t", exist_ok=True); os.chdir("t")
subprocess.run(["curl", "-sSfL", "--retry", "5", "-o", "avant.pkg", f"https://github.com/{depot}/releases/download/cartes-monde/{nom}"], check=True)
assert hashlib.sha256(open("avant.pkg", "rb").read()).hexdigest().startswith("b6ffe5788d55e50a"), "la carte en ligne a changé"
noms = paquets_outil.ouvre("avant.pkg"); p = next(n for n in noms if "_profondeurs_" in n)
print("france", france.main(p)); print("estran", estran.main(p))
paquets_outil.paquet(noms, nom)
obtenu = subprocess.run([sys.executable, os.path.join(ici, "..", "pays-bas-nord", "empreinte.py"), nom], check=True, capture_output=True, text=True).stdout
assert obtenu == open(os.path.join(ici, "attendu.json")).read(), "contenu différent de l'essai :\n" + obtenu
print("identique à l'essai montré", flush=True)
for i in range(6):
    if subprocess.run(["gh", "release", "upload", "cartes-monde", nom, "-R", depot, "--clobber"]).returncode == 0:
        break
    time.sleep(20 * (i + 1))
else:
    raise SystemExit("envoi impossible")
print("publié", nom, hashlib.sha256(open(nom, "rb").read()).hexdigest(), os.path.getsize(nom))
