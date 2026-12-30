"""Courants dans les cartes, sur données fictives (sans réseau ; numpy requis) : python3 cartes/test_courants.py"""
import json, os, shutil, sqlite3, subprocess, sys, tempfile

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, "courants"), os.path.join(ICI, "..", ".github", "scripts")]
import numpy as np
import atlas, courants_carte as C, harmonique as H, paquets, paquets_outil

n = 0
def ok(c, t):
    global n
    assert c, t
    n += 1
    print("  ok", t)

def refus(f, motif, t):
    try:
        f()
    except C.Refus as e:
        ok(motif in str(e), t + " : " + str(e)[:90])
    else:
        ok(False, t)

Z = C.zones()
for nom in ("regions.json", "zones-monde.json"):
    for k, c in json.load(open(os.path.join(ICI, nom))).items():
        assert k in Z and [float(x) for x in c["bbox"]] == [float(x) for x in Z[k]["emprise"]], k
ok(True, "toute carte configurée est classée, avec la même emprise")
maree = {k for k, z in Z.items() if z["classe"] == "maree"}
joints = {f[:-len("_courants.sqlite")] for f in os.listdir(os.path.join(ICI, "courants", "atlas"))}
ok(len(maree) == 36 and joints == maree, "36 cartes à marée, 36 atlas joints : aucune carte refusée faute d'atlas")
ok(sorted(Z[k]["fiabilite"] for k in maree) == ["bonne"] * 22 + ["faible"] * 14, "fiabilité : 22 bonnes, 14 faibles")
for k in sorted(maree):
    f = os.path.join(ICI, "courants", "atlas", k + "_courants.sqlite")
    C.controler([shutil.copy(f, os.path.join(tempfile.gettempdir(), k + "_profondeurs_controle.mbtiles"))], k)
    os.remove(os.path.join(tempfile.gettempdir(), k + "_profondeurs_controle.mbtiles"))
ok(True, "les 36 atlas joints passent le contrôle (zone, emprise, mention, contenu, fiabilité)")

def carte(f, version=None):
    db = sqlite3.connect(f)
    db.executescript("CREATE TABLE metadata(name TEXT PRIMARY KEY, value TEXT); CREATE TABLE tiles(zoom_level INTEGER);"
                     "INSERT INTO tiles VALUES(1)")
    if version:
        db.execute("INSERT INTO metadata VALUES('carte_version', ?)", (str(version),))
    db.commit(); db.close()

def ecrit_atlas(f, zone, valeur=0.5, emprise=None):
    coef = np.zeros((1 + 2 * len(H.NOMS), 1, 2)); coef[1, 0, 0] = valeur
    atlas.ecrire(f, np.array([51.0, 51.1]), np.array([2.0, 2.1]), np.array([[0, 0]]), coef,
                 {"zone": zone, "mention": atlas.PRODUITS["nws"]["mention"],
                  "emprise": ",".join(str(float(x)) for x in (emprise or Z[zone]["emprise"]))})

def meta(f, table="metadata"):
    db = sqlite3.connect(f); r = dict(db.execute("SELECT name, value FROM " + table)); db.close(); return r

def valeur(f):
    return float(atlas.relire(f)[(0, 0)][1, 0])

B = "3-belgique-zelande"
os.environ.pop("GITHUB_REPOSITORY", None)
with tempfile.TemporaryDirectory() as d:
    os.chdir(d)
    os.environ["COURANTS_ATLAS"] = os.path.join(d, "atlas"); os.mkdir("atlas")
    prof = f"{B}_profondeurs_standard.mbtiles"; sortie = f"{B}_standard.norohe.mbtiles"
    carte(prof, 4)
    for nom, f in (("paquets_outil", paquets_outil.paquet), ("paquets (.github)", paquets.paquet)):
        refus(lambda: f([prof], sortie), "sans courants", nom + " refuse une carte à marée sans courants")
        ok(not os.path.exists(sortie) and meta(prof)["carte_version"] == "4", "rien d'écrit, version inchangée")
    ecrit_atlas(f"atlas/{B}_courants.sqlite", B)
    paquets_outil.paquet([prof], sortie)
    ok(meta(prof)["carte_version"] == "5" and abs(valeur(prof) - .5) < 1e-3 and os.path.exists(sortie), "atlas ajouté, version 4 -> 5")
    ok(meta(prof, "courants_meta")["fiabilite"] == "bonne", "fiabilité écrite dans la carte")
    os.rename(f"atlas/{B}_courants.sqlite", "garde.sqlite")
    paquets.paquet([prof], sortie)
    ok(meta(prof)["carte_version"] == "6" and abs(valeur(prof) - .5) < 1e-3, "reconstruction sans dossier d'atlas : tables gardées, version 6")
    ecrit_atlas(f"atlas/{B}_courants.sqlite", B, .8)
    paquets_outil.paquet([prof], sortie)
    ok(abs(valeur(prof) - .8) < 1e-3, "atlas recalculé : il remplace l'ancien")
    ok(subprocess.run([sys.executable, os.path.join(ICI, "courants_carte.py"), "--controle", sortie], capture_output=True).returncode == 0,
       "contrôle en ligne de commande : accepté")

    # reconstruction à partir des calques d'origine : reprise de la carte publiée (fictive, lue par curl en file://)
    os.remove(f"atlas/{B}_courants.sqlite")
    os.rename(sortie, "publiee")
    C.url_publiee = lambda zone: "file://" + os.path.join(d, "publiee")
    C.existe = lambda url: os.path.exists(url[7:])
    os.remove(prof); carte(prof)
    paquets_outil.paquet([prof], sortie)
    ok(abs(valeur(prof) - .8) < 1e-3 and meta(prof)["carte_version"] == "8", "calques neufs : atlas repris de la carte publiée (7), version 8")
    C.url_publiee = lambda zone: None

    # atlas inadaptés
    for args, motif, t in ((("2-manche",), "autre carte", "atlas d'une autre carte"),
                           ((B, .5, [0, 0, 1, 1]), "autre emprise", "atlas d'une autre emprise")):
        ecrit_atlas(f"atlas/{B}_courants.sqlite", *args)
        refus(lambda: paquets_outil.paquet([prof], sortie), motif, t + " refusé")
    os.remove(f"atlas/{B}_courants.sqlite")
    ecrit_atlas("vide.sqlite", B)
    db = sqlite3.connect("vide.sqlite"); db.execute("DELETE FROM courants"); db.commit(); db.close()
    C.copier("vide.sqlite", prof)
    refus(lambda: C.controler([prof], B), "vide", "atlas vide refusé")
    ecrit_atlas("sans.sqlite", B)
    C.copier("sans.sqlite", prof)
    refus(lambda: C.controler([prof], B), "fiabilité", "atlas sans fiabilité refusé")
    refus(lambda: C.controler([prof], "carte-nouvelle"), "non classée", "carte inconnue refusée")

    # carte sans marée : rien n'est exigé
    p2 = "med-corse_profondeurs_standard.mbtiles"; carte(p2)
    paquets.paquet([p2], "med-corse_standard.norohe.mbtiles")
    ok(meta(p2)["carte_version"] == "1" and not C.presentes(p2), "carte sans marée : acceptée sans courants")
    os.chdir(ICI)
print(n, "vérifications réussies")
