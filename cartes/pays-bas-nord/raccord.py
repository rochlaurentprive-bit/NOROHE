"""python raccord.py <carte_publiee_dir> <bande_dir> : raccorde la bande nord à la carte publiée (sur place, dans le dossier courant)."""
import io, json, math, shutil, sqlite3, sys, zlib, os
from PIL import Image, ImageDraw
pub, bande = map(os.path.abspath, sys.argv[1:3])
N_AV, N_AP, S = 53.7, 54.5, 51.9
NOMS = [f"4-pays-bas_{c}_standard.mbtiles" for c in ("profondeurs", "zones", "dangers", "balises")]
def ligne_pixel(z, y_xyz, lat):            # ligne (en pixels) de la latitude dans la tuile
    r = math.radians(lat); yy = (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2 ** z
    return (yy - y_xyz) * 256
def png(im):
    b = io.BytesIO(); im.save(b, "PNG", optimize=True); return b.getvalue()
for nom in NOMS:
    shutil.copy(os.path.join(pub, nom), nom)
    db = sqlite3.connect(nom)
    shutil.copy(os.path.join(bande, nom), "bande.tmp")      # la bande est modifiée pendant le raccord : sur une copie
    db.execute("ATTACH ? AS b", (os.path.abspath("bande.tmp"),))
    M = dict(db.execute("SELECT name, value FROM main.metadata")); m = dict(db.execute("SELECT name, value FROM b.metadata"))
    ajout = compo = 0
    for z, x, y, d in db.execute("SELECT zoom_level, tile_column, tile_row, tile_data FROM b.tiles").fetchall():
        r = db.execute("SELECT tile_data FROM main.tiles WHERE zoom_level=? AND tile_column=? AND tile_row=?", (z, x, y)).fetchone()
        if not r:
            db.execute("INSERT INTO main.tiles VALUES(?,?,?,?)", (z, x, y, d)); ajout += 1; continue
        vieux, neuf = (Image.open(io.BytesIO(t)).convert("RGBA") for t in (r[0], d))
        if "_profondeurs" in nom:           # au sud de 53,7 : l'ancienne image, au nord : la nouvelle
            cut = max(0, min(256, round(ligne_pixel(z, 2 ** z - 1 - y, N_AV))))
            res = vieux.copy(); res.paste(neuf.crop((0, 0, 256, cut)), (0, 0))
        else:                               # calques transparents : les deux, l'ancien au-dessus
            res = Image.alpha_composite(neuf, vieux)
        db.execute("UPDATE main.tiles SET tile_data=? WHERE zoom_level=? AND tile_column=? AND tile_row=?", (png(res), z, x, y)); compo += 1
    if "_profondeurs" in nom:
        G, g = json.loads(M["grille"]), json.loads(m["grille"])
        if g["bloc"] == 128:                # pas de relevé fin au nord : même mise à la maille (x4) que la carte
            import numpy as np; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")); import lacs
            V = -2147483648; a = np.full((g["h"], g["w"]), np.nan, "float32")
            for c, l, d in db.execute("SELECT col, lig, data FROM b.grille"):
                t = np.frombuffer(zlib.decompress(d), "<i4").reshape(128, 128)
                a[l*128:(l+1)*128, c*128:(c+1)*128] = np.where(t == V, np.nan, t / 10)
            a = lacs.double(lacs.double(a)); db.execute("DELETE FROM b.grille")
            g.update(px=g["px"]/4, py=g["py"]/4, bloc=512, w=g["w"]*4, h=g["h"]*4)
            for l in range(g["h"]//512):
                for c in range(g["w"]//512):
                    p = a[l*512:(l+1)*512, c*512:(c+1)*512]
                    q = np.where(np.isfinite(p), np.floor(np.nan_to_num(p)*10), V).astype("<i4")
                    if (q != V).any(): db.execute("INSERT INTO b.grille VALUES(?,?,?)", (c, l, zlib.compress(q.tobytes(), 9)))
        assert abs(G["px"] - g["px"]) < 1e-12 and abs(G["py"] - g["py"]) < 1e-12 and G["o"] == g["o"] and G["bloc"] == g["bloc"], (G, g)
        dl = round((N_AP - N_AV) / G["py"] / G["bloc"])
        assert abs(dl * G["bloc"] * G["py"] - (N_AP - N_AV)) < 1e-9 and g["h"] == dl * G["bloc"], (dl, g)
        for t in ("grille", "cote"):        # même géométrie de blocs : les anciens descendent de dl lignes
            db.execute(f"UPDATE main.{t} SET lig = -(lig + {dl}) - 1"); db.execute(f"UPDATE main.{t} SET lig = -lig - 1")
            db.execute(f"INSERT INTO main.{t} SELECT col, lig, data FROM b.{t}")
        db.execute("UPDATE main.metadata SET value=? WHERE name='grille'", (json.dumps(dict(G, n=N_AP, h=G["h"] + g["h"])),))
    else:
        db.execute("INSERT OR IGNORE INTO main.objets SELECT * FROM b.objets")
    db.execute("UPDATE main.metadata SET value=? WHERE name='bounds'", (f"3.3,{S},7.3,{N_AP}",))
    a = M["attribution"]
    for x in m["attribution"].split(" · "):
        if x not in a: a += " · " + x
    db.execute("UPDATE main.metadata SET value=? WHERE name='attribution'", (a,))
    db.commit(); db.execute("DETACH b"); db.close(); os.remove("bande.tmp")
    print(nom, "tuiles ajoutées", ajout, "raccordées", compo)
