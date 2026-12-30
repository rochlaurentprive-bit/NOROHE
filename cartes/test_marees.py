"""Marées des ports jointes aux cartes (sans réseau ; bibliothèque standard et numpy) : python3 cartes/test_marees.py"""
import glob, json, os, shutil, sqlite3, sys, tempfile

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, "marees")]
import numpy as np
import annuaires as N, courants_carte as C, essai_courants as E, harmoniques as H, preparer_ports as Q

ATTENDUES = sorted(set(Q.ZONES) | {"3-belgique-zelande"})
n = 0
def ok(c, t):
    global n
    assert c, t
    n += 1
    print("  ok", t)

jointes = sorted(os.path.basename(f)[len("marees_"):-len(".sqlite")] for f in glob.glob(os.path.join(ICI, "marees", "marees_*.sqlite")))
ok(jointes == ATTENDUES, "marées jointes : %d cartes" % len(jointes))
classe = {k: z["classe"] for k, z in C.zones().items()}
sensibles = {k for k, c in classe.items() if c in ("maree", "hors-couverture")}
ok(set(jointes) | set(Q.SANS_PORT) == sensibles and not set(jointes) & set(Q.SANS_PORT),
   "%d cartes à marée sensible : %d avec marées, %d sans port réutilisable" % (len(sensibles), len(jointes), len(Q.SANS_PORT)))
t = np.arange(np.datetime64("2027-01-01"), np.datetime64("2027-03-01"), np.timedelta64(10, "m"))
for z in jointes:
    source = os.path.join(ICI, "marees", "marees_%s.sqlite" % z)
    with tempfile.TemporaryDirectory() as d:
        carte = os.path.join(d, z + "_profondeurs_standard.mbtiles")
        sqlite3.connect(carte).execute("CREATE TABLE metadata(name TEXT, value TEXT)").connection.close()
        C.marees([carte], z)
        ports = E.controler_marees(carte, z)
        ok(E.lignes_de(carte, "marees") == E.lignes_de(source, "marees"), "%s : %d ports joints et contrôlés" % (z, ports))
    combinaisons = json.loads(dict(E.lignes_de(source, "marees_meta"))["combinaisons"])
    ok(all(H.COMBIS[k] == v for k, v in combinaisons.items()), z + " : mêmes ondes que le calcul")
    for nom, _, _, z0, _, _, constantes, *_ in E.lignes_de(source, "marees"):
        k = json.loads(constantes)
        h = H.predire(t, [x[0] for x in k], z0, np.array([x[1] for x in k]), np.array([x[2] for x in k]))
        assert -1 < h.min() < z0 < h.max() < 15, (z, nom, h.min(), h.max())
    ok(True, z + " : hauteurs plausibles sur deux mois")
    with open(os.path.join(ICI, "marees", "rapport_%s.json" % z), encoding="utf-8") as f:
        R = json.load(f)
    mesures = {k: r for k, r in R.items() if "pm" in r and not k.startswith("TICON")}
    ok(all(max(r["pm"]["hauteur_mediane_cm"], r["bm"]["hauteur_mediane_cm"]) < 10
           and max(r["pm"]["heure_mediane_min"], r["bm"]["heure_mediane_min"]) < 15 for r in mesures.values()),
       "%s : %d ports comparés à l'officiel, médianes < 10 cm et < 15 min" % (z, len(mesures)))
    for nom, _, _, _, _, _, _, lettre, src, periode, nombre, dtm, dtp, dhm, dhp, note in E.lignes_de(source, "marees"):
        if lettre == "A":
            assert dtm <= 10 and dhm <= 10 and dhp <= 20 and (dtp <= 20 or "étale" in note) and src and nombre > 100, (z, nom)
        elif lettre == "B":
            assert dtm <= 20 and dhm <= 15 and dhp <= 30 and src and periode and nombre > 100, (z, nom)
    ok(True, z + " : notes A et B conformes aux seuils")
    ecarts = [abs(r[c]) for r in R.values() for c in ("ecart_plus_basse_mer_cm", "ecart_plus_haute_mer_cm") if c in r]
    ok(all(x <= 30 for x in ecarts), "%s : %d hauteurs extrêmes à 30 cm au plus de celles du Shom" % (z, len(ecarts)))

ok([N.note(*(dict(heure_mediane_min=a, heure_p95_min=b, hauteur_mediane_cm=c, hauteur_p95_cm=d),) * 2, annee)[0]
    for a, b, c, d, annee in ((5, 10, 5, 10, True), (5, 10, 5, 10, False), (15, 30, 5, 10, True), (5, 10, 5, 40, True),
                              (5, 120, 5, 10, True))] == ["A", "B", "B", "C", "A"], "seuils de la note de fiabilité")
assert N.heure_ut(__import__("datetime").datetime(2026, 1, 1, 10)).hour == 9
assert N.heure_ut(__import__("datetime").datetime(2026, 7, 1, 10)).hour == 8
ok(True, "heure belge (hiver, été) ramenée en temps universel")

# le contrôle refuse bien des marées incohérentes
for quoi, sql, motif in (("port hors carte", "UPDATE marees SET lat = 10", "hors de la carte"),
                         ("zéro inconnu", "UPDATE marees SET zero = 'x'", "zéro"),
                         ("licence non commerciale", "UPDATE marees SET source = 'CC BY-NC'", "licence"),
                         ("autre carte", "UPDATE marees_meta SET value = 'autre' WHERE name = 'zone'", "carte inattendus")):
    with tempfile.TemporaryDirectory() as d:
        f = shutil.copy(os.path.join(ICI, "marees", "marees_1-bretagne.sqlite"), os.path.join(d, "m.sqlite"))
        db = sqlite3.connect(f); db.execute(sql); db.commit(); db.close()
        try:
            E.controler_marees(f, "1-bretagne")
        except AssertionError as e:
            ok(motif in str(e), "refusé : " + quoi)
        else:
            ok(False, quoi)
print("%d vérifications réussies" % n)
