"""python refonte.py <zone> : reprend le paquet publié d'une zone, lui ajoute le fond OpenStreetMap
(habille.py) et le republie sous le même nom."""
import json, os, sqlite3, struct, subprocess, sys, time
import requests
from shapely.geometry import box, shape
import habille, lacs, paquets_outil

ici = os.path.dirname(os.path.abspath(__file__))
AGREGATS = {"alps", "britain-and-ireland", "dach", "south-africa-and-lesotho", "great-britain", "united-kingdom"}
TAGS = ["wr/natural=water,wood,wetland,heath,scrub,grassland", "wr/waterway=riverbank,dock", "w/waterway=river,canal",
        "wr/landuse=reservoir,basin,forest,meadow,grass,orchard,residential,industrial,commercial,retail",
        "wr/leisure=park", "w/highway=motorway,trunk,primary,secondary,tertiary,unclassified,residential,living_street",
        "w/railway=rail", "w/man_made=dyke,breakwater,groyne,pier", "n/place=city,town,village,hamlet"]
UA = {"User-Agent": "NOROHE-cartes/1.0 (github.com/rochlaurentprive-bit/Sailing-Live-Logbook)"}

def sh(*a):
    subprocess.run(a, check=True)

def extraits(bbox):
    """Extraits Geofabrik les plus petits qui touchent l'emprise."""
    for essai in range(8):
        try:
            r = requests.get("https://download.geofabrik.de/index-v1.json", headers=UA, timeout=300)
            r.raise_for_status()
            index = r.json()
            break
        except (requests.RequestException, ValueError) as e:
            if essai == 7:
                raise
            print("index Geofabrik :", e, flush=True)
            time.sleep(60 * (essai + 1))
    tous = [f for f in index["features"] if f["properties"]["id"] not in AGREGATS and f.get("geometry")]
    parents = {f["properties"].get("parent") for f in tous}
    zone = box(*bbox)
    return [f["properties"]["urls"]["pbf"] for f in tous
            if f["properties"]["id"] not in parents and shape(f["geometry"]).buffer(0).intersects(zone)]

def osm(bbox):
    urls = extraits(bbox)
    print("extraits :", [u.rsplit("/", 1)[1] for u in urls], flush=True)
    b = ",".join(map(str, bbox))
    open("zone.geojsonseq", "w").close()
    for url in urls:
        sh("curl", "-sSfL", "--retry", "4", "--retry-all-errors", "--retry-delay", "60", "--connect-timeout", "30",
           "--speed-limit", "100000", "--speed-time", "90", "-o", "p.pbf", url)
        sh("osmium", "extract", "-b", b, "-s", "smart", "p.pbf", "-o", "z.pbf", "--overwrite")
        os.remove("p.pbf")
        sh("osmium", "tags-filter", "z.pbf", "-o", "u.pbf", "--overwrite", *TAGS)
        sh("sh", "-c", "osmium export u.pbf -f geojsonseq -o - >> zone.geojsonseq")
        time.sleep(5)
    return "zone.geojsonseq"

def zone3(zone, bbox, depot, nom):
    """Zone 3 : repart des calques d'origine (l'incrustation du relevé fin ne se rejoue pas sur
    une carte déjà incrustée), puis relevés belges et tirants d'eau autorisés."""
    parts = [f"{zone}_{c}_standard.mbtiles" for c in ("profondeurs", "zones", "dangers", "balises")]
    for n in parts:
        sh("curl", "-sSfL", "--retry", "4", "-o", n,
           f"https://github.com/{depot}/releases/download/cartes-marines-v2/{n}")

    def fonds(b):
        return lacs.rijkswaterstaat(b)
    fonds.paresseux = True
    habille.habille(parts[0], osm(bbox), bbox, fonds, grille=True)
    sh(sys.executable, "-m", "pip", "install", "-q", "netCDF4")
    sh("curl", "-sSfL", "--retry", "4", "-o", "mb.zip",
       "https://downloads.emodnet-bathymetry.eu/high_resolution/2243_BELGIUM_MULTIBEAM_COASTAL_DTM010218.emo.zip")
    sh("unzip", "-o", "-q", "-j", "mb.zip", "*.nc", "-d", "mb")
    import glob, fin, fis
    fin.incruste(parts[0], glob.glob("mb/*.nc")[0], "Vlaamse Hydrografie (CC BY 4.0) via EMODnet")
    fis.main(parts[1], bbox)
    sh("sudo", "apt-get", "install", "-y", "-q", "gdal-bin")
    import rws1m
    rws1m.main(parts[0], osm(bbox))
    paquets_outil.paquet(parts, nom)
    for release in ("cartes-monde", "cartes-marines-v2"):
        sh("gh", "release", "upload", release, nom, "-R", depot, "--clobber")

def main(zone):
    cfg = {}
    for f in ("regions.json", "zones-monde.json"):
        cfg.update(json.load(open(os.path.join(ici, f))))
    bbox = cfg[zone]["bbox"]
    depot = os.environ["GITHUB_REPOSITORY"]
    nom = f"{zone}_standard.norohe.mbtiles"
    if zone.startswith("7"):
        # eaux intérieures : superposée aux zones 3 et 4, sans terre propre ; surtout pas de fond ajouté
        parts = [f"{zone}_{c}_standard.mbtiles" for c in ("profondeurs-NAP", "zones", "dangers", "balises")]
        presentes = []
        for n in parts:
            r = subprocess.run(["curl", "-sSfL", "--retry", "4", "-o", n,
                                f"https://github.com/{depot}/releases/download/cartes-marines-v2/{n}"])
            if r.returncode == 0:
                presentes.append(n)
        assert any("profondeurs" in n for n in presentes)
        sys.path.insert(0, os.path.join(ici, "..", ".github", "scripts"))
        import paquets
        paquets.paquet(presentes, nom)
        for release in ("cartes-monde", "cartes-marines-v2"):
            sh("gh", "release", "upload", release, nom, "-R", depot, "--clobber")
        return
    if zone == "3-belgique-zelande":
        zone3(zone, bbox, depot, nom)
        return
    sh("curl", "-sSfL", "--retry", "4", "-o", "avant.pkg",
       f"https://github.com/{depot}/releases/download/cartes-monde/{nom}")
    fichiers = paquets_outil.ouvre("avant.pkg")
    os.remove("avant.pkg")

    def grille(f):
        c = sqlite3.connect(f)
        try:
            return c.execute("SELECT 1 FROM metadata WHERE name='grille'").fetchone() is not None
        finally:
            c.close()

    cartes = sorted((f for f in fichiers if grille(f)), key=lambda f: "NAP" in f)
    assert cartes, "pas de carte de profondeurs dans " + nom

    def fonds(b):
        return lacs.rijkswaterstaat(b)
    fonds.paresseux = True
    habille.habille(cartes[0], osm(bbox), bbox, fonds, grille="NAP" not in cartes[0])
    paquets_outil.paquet(fichiers, nom)
    print(nom, os.path.getsize(nom) // 1000000, "Mo", flush=True)
    sh("gh", "release", "upload", "cartes-monde", nom, "-R", depot, "--clobber")
    if zone[0].isdigit():
        sh("gh", "release", "upload", "cartes-marines-v2", nom, "-R", depot, "--clobber")

if __name__ == "__main__":
    main(sys.argv[1])
