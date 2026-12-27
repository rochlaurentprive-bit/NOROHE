"""Lit les index publics du Shom (Licence ouverte 2.0) et vérifie les liens des lots, avant téléchargement."""
import json, sys, urllib.request as u
UA = {"User-Agent": "NOROHE-cartes/1.0 (github.com/rochlaurentprive-bit/Sailing-Live-Logbook)"}
D = sys.argv[1]; R = "https://services.data.shom.fr/INSPIRE/telechargement/prepackageGroup/"
def get(x): return u.urlopen(u.Request(x, headers=UA), timeout=180)
def lit(x):
    try: t = get(x).read(3000000).decode("utf-8", "replace"); print("LU", x[len(R):], len(t), t[:900].replace("\n", " "), flush=True); return t
    except Exception as e: print("REFUS", x[len(R):], e, flush=True)
t = lit(R + "L3D_MAR_NHDF_2016_2018_PACK_DL"); n = [q["prepackageName"] for q in json.loads(t)["prepackageResources"]]; print("LU lots", len(n), sorted(n)[:3])
for g in ("L3D_MAR_NHDF_2016_2018_PACK_DL/prepackage/" + n[0], "MNT_COTIER_GNB_PAPI_SM_20m_PACK_DL", "MNT_COTIER_PORT_SM_PAPI_SM_5m_PACK_DL", "MNT_ATL100m_HOMONIM_PACK_DL", "MNT_ATL100m_HOMONIM_WGS84_PACK_DL", "LITTO3D_BZH_2018_2021_PACK_DL"): lit(R + g)
json.dump(n, open(D + "/lots.json", "w"))
