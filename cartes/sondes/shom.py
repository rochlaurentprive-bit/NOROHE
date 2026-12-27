"""Télécharge des fonds ouverts du Shom (Licence ouverte 2.0), par les liens que publient son catalogue et son index, et range les petits lots dans la branche donnees-shom."""
import os, re, subprocess, sys, urllib.request as u
UA = {"User-Agent": "NOROHE-cartes/1.0 (github.com/rochlaurentprive-bit/Sailing-Live-Logbook)"}
D = sys.argv[1]; R = "https://services.data.shom.fr/INSPIRE/telechargement/prepackageGroup/"
def get(x): return u.urlopen(u.Request(x, headers=UA), timeout=180)
L = [R + "MNT_COTIER_DETROIT_PDC_20m_TANDEM_PACK_DL/prepackage/MNT_COTIER_DETROIT_PAS-DE-CALAIS_TANDEM_PBMA/file/MNT_COTIER_DETROIT_PAS-DE-CALAIS_TANDEM_PBMA.7z",
     R + "MNT_COTIER_PORT_BSM_TANDEM_10m_PBMA_4326_PACK_DL/prepackage/MNT_COTIER_PORT_BSM_TANDEM_PBMA/file/MNT_COTIER_PORT_BSM_TANDEM_PBMA.7z"]
t = get(R + "L3D_MAR_NHDF_2016_2018_PACK_DL").read().decode("utf-8", "replace"); open(D + "/index_nhdf.txt", "w").write(t)
print("INDEX", t[:1500].replace("\n", " "), flush=True)
liens = [x if x.startswith("http") else "https://services.data.shom.fr" + x for x in re.findall(r"""["'>\s]((?:https?:/)?/[^"'<>\s]+\.7z)""", t)]
print("INDEX liens", len(liens), liens[:3], flush=True)
for x in L + [y for y in liens if "0340_6970" in y][:1]:
    f = x.rsplit("/", 1)[1]; n = os.path.join(D, f)
    try:
        with get(x) as r, open(n, "wb") as w:
            while b := r.read(1 << 20): w.write(b)
        s = os.path.getsize(n); print("RECU", f, s, open(n, "rb").read(6), flush=True)
        print("CONTENU", subprocess.run(["7z", "l", n], capture_output=True, text=True).stdout[-1800:].replace("\n", " ~ "), flush=True)
        if s > 95e6: os.remove(n); print("trop gros pour la branche", f)
    except Exception as e: print("REFUS", f, e, flush=True)
