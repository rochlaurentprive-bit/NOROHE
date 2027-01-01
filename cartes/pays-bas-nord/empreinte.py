"""Empreinte du contenu d'une carte (tuiles en pixels, tables triées), hors date : python empreinte.py <paquet>"""
import hashlib, io, json, os, sqlite3, sys, tempfile, zlib
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import paquets_outil
p = os.path.abspath(sys.argv[1]); out = {}
with tempfile.TemporaryDirectory() as d:
    os.chdir(d)
    for f in paquets_outil.ouvre(p):
        db = sqlite3.connect(f)
        for (t,) in db.execute("select name from sqlite_master where type='table' order by name").fetchall():
            cols = [r[1] for r in db.execute(f"pragma table_info({t})")]
            lignes = []
            for r in db.execute(f"select * from {t}"):
                r = dict(zip(cols, r))
                if t == "metadata" and r["name"] == "carte_date": continue
                for k, v in r.items():
                    if isinstance(v, bytes):
                        if k == "tile_data": v = Image.open(io.BytesIO(v)).convert("RGBA").tobytes()
                        elif v[:1] == b"x": v = zlib.decompress(v)
                        r[k] = hashlib.sha256(v).hexdigest()
                lignes.append(json.dumps(r, sort_keys=True))
            out[f"{f}:{t}"] = [len(lignes), hashlib.sha256("\n".join(sorted(lignes)).encode()).hexdigest()[:16]]
        db.close()
    os.chdir("/")
print(json.dumps(out, indent=1, sort_keys=True))
