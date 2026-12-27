"""Télécharge des fonds ouverts du Shom (Licence ouverte 2.0) et range les petits lots dans la branche de travail donnees-shom."""
import os, re, subprocess, sys, urllib.request as u
UA = {"User-Agent": "NOROHE-cartes/1.0 (github.com/rochlaurentprive-bit/Sailing-Live-Logbook)"}
D = sys.argv[1]; R = "https://services.data.shom.fr/INSPIRE/telechargement/prepackageGroup/"
L = [("MNT_COTIER_GNB_PAPI_SM_20m_PACK_DL", "MNT_COTIER_GNB_PAPI_SM_20m_PACK_DL", "MNT_COTIER_GOLFE_NORMAND_BRETON_PAPI_PBMA"),
     ("MNT_COTIER_PORT_SM_PAPI_SM_5m_PACK_DL", "MNT_COTIER_PORT_SM_PAPI_SM_5m_PACK_DL", "MNT_COTIER_PORT_SAINT_MALO_PAPI_PBMA"),
     ("MNT_ATL100m_HOMONIM_PACK_DL", "MNT_FACADE_ATLANTIQUE_HOMONIM_PBMA", "MNT_FACADE_ATLANTIQUE_HOMONIM_PBMA"),
     ("MNT_COTIER_DETROIT_PDC_TANDEM_20m_PACK_DL", "MNT_COTIER_DETROIT_PAS_DE_CALAIS_TANDEM_PBMA", "MNT_COTIER_DETROIT_PAS_DE_CALAIS_TANDEM_PBMA"),
     ("MNT_COTIER_PORT_BSM_TANDEM_10m_PACK_DL", "MNT_COTIER_PORT_BOULOGNE_TANDEM_PBMA", "MNT_COTIER_PORT_BOULOGNE_TANDEM_PBMA")]
L += [("L3D_MAR_NHDF_2016_2018_PACK_DL", p, p) for p in ["L3D_MAR_NHDF_2016_2018_PREPAQUET_0340_6970"]]
def get(x): return u.urlopen(u.Request(x, headers=UA), timeout=180)
for g in ("", "MNT_COTIER_DETROIT_PDC_TANDEM_20m_PACK_DL", "L3D_MAR_NHDF_2016_2018_PACK_DL"):
    try: t = get("https://services.data.shom.fr/INSPIRE/telechargement/prepackageGroup" + ("/" + g if g else "")).read(4000000).decode("utf-8", "replace"); print("GROUPE", g, len(t), sorted(set(re.findall(r"[\w.-]*(?:NHDF|PDC|BSM|HOMONIM|_SM_|GNB|PAPI|TANDEM)[\w.-]*", t)))[:60], t[:300].replace("\n", " "), flush=True)
    except Exception as e: print("GROUPE", g, "refus", e, flush=True)
for g, p, f in L:
    x = R + g + "/prepackage/" + p + "/file/" + f + ".7z"
    try:
        n = os.path.join(D, f + ".7z")
        with get(x) as r, open(n, "wb") as w:
            while b := r.read(1 << 20): w.write(b)
        s = os.path.getsize(n); print("RECU", f, s, open(n, "rb").read(6), flush=True)
        print("CONTENU", subprocess.run(["7z", "l", n], capture_output=True, text=True).stdout[-1500:], flush=True)
        if s > 95e6: os.remove(n); print("trop gros pour la branche", f)
    except Exception as e: print("REFUS", f, e, flush=True)
