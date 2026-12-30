"""Ouvrir et refaire un paquet NOROHEPK (voir .github/scripts/paquets.py)."""
import datetime, zoneinfo, json, os, shutil, sqlite3, struct

def ouvre(paquet_):
    with open(paquet_, "rb") as f:
        assert f.read(8) == b"NOROHEPK"
        n = struct.unpack("<I", f.read(4))[0]
        noms = []
        for e in json.loads(f.read(n)):
            f.seek(12 + n + e["o"])
            nom = os.path.basename(e["n"])
            with open(nom, "wb") as w:
                reste = e["s"]
                while reste:
                    b = f.read(min(1 << 20, reste))
                    assert b, "paquet tronqué"
                    w.write(b)
                    reste -= len(b)
            noms.append(nom)
    return noms

# date des relevés, quand la source la donne (clé cherchée dans les crédits du fichier)
DONNEES = [("Rijkswaterstaat Inland ENC", "Fonds Zélande et Wadden : Rijkswaterstaat, éditions de décembre 2026"),
           ("Rijkswaterstaat 1 m", "relevé 1 m (bouches du Rhin, IJmuiden, ports, canal de la mer du Nord) : mai 2026")]

def numerote(fichiers, jour=None, plancher=0):
    """Version de la carte : un de plus que celle inscrite dans les fichiers, avec la date du jour. Les deux suivent la carte partout."""
    n = plancher
    for f in fichiers:
        db = sqlite3.connect(f); r = db.execute("SELECT value FROM metadata WHERE name='carte_version'").fetchone(); db.close(); n = max(n, int(r[0]) if r else 0)
    n += 1; jour = jour or datetime.datetime.now(zoneinfo.ZoneInfo("Europe/Brussels")).date().isoformat()
    for f in fichiers:
        db = sqlite3.connect(f); a = (db.execute("SELECT value FROM metadata WHERE name='attribution'").fetchone() or [""])[0]
        d = " · ".join(t for k, t in DONNEES if k in a)
        db.execute("DELETE FROM metadata WHERE name IN ('carte_version', 'carte_date', 'donnees')")
        db.executemany("INSERT INTO metadata(name, value) VALUES(?, ?)", [("carte_version", str(n)), ("carte_date", jour)] + ([("donnees", d)] if d else []))
        db.commit(); db.close()
    print("version", n, "du", jour, flush=True); return n

def preparer(fichiers, sortie):
    """Avant d'écrire un paquet : courants de marée repris, version au-dessus de la carte en ligne, contrôle."""
    import courants_carte
    zone = courants_carte.zone_de(sortie)
    courants_carte.integrer(fichiers, zone)
    courants_carte.controler(fichiers, zone)
    numerote(fichiers, plancher=courants_carte.version_publiee(zone))

def paquet(fichiers, sortie):
    preparer(fichiers, sortie)
    index, o = [], 0
    for f in fichiers:
        s = os.path.getsize(f)
        index.append({"n": f, "o": o, "s": s})
        o += s
    tete = json.dumps(index).encode()
    with open(sortie, "wb") as w:
        w.write(b"NOROHEPK" + struct.pack("<I", len(tete)) + tete)
        for f in fichiers:
            with open(f, "rb") as r:
                shutil.copyfileobj(r, w, 1 << 20)
