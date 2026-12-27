"""Canaux VHF : données brutes. Rijkswaterstaat FIS (CC0) et OpenStreetMap (ODbL), Europe et approches."""
import gzip, json, os, sys, time, urllib.parse, urllib.request as u
D = sys.argv[1]
UA = {"User-Agent": "NOROHE-cartes/1.0 (github.com/rochlaurentprive-bit/Sailing-Live-Logbook)", "Accept": "application/json"}
def ecrit(n, x):
    gzip.open(os.path.join(D, n + ".json.gz"), "wt").write(json.dumps(x, ensure_ascii=False)); print(n, len(x), flush=True)
A = "https://www.vaarweginformatie.nl/wfswms/dataservice/1.4"
g = lambda p: json.load(u.urlopen(u.Request(A + p, headers=UA), timeout=120))
gen = g("/geogeneration"); G = gen.get("GeoGeneration") or gen.get("geoGeneration")
for t in ("vtssector", "vtssubsector", "radiocallinpoint", "vtscenter", "lock", "harbour"):
    out = []
    try:
        while True:
            j = g(f"/{G}/{t}?offset={len(out)}&count=100"); out += j["Result"]
            if not j["Result"] or len(out) >= j["TotalCount"]: break
    except Exception as e: print(t, "erreur", e)
    ecrit("fis_" + t, out)
S = ["https://overpass-api.de/api/interpreter", "https://lz4.overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
def osm(q):
    for k in range(10):
        try:
            j = json.load(u.urlopen(u.Request(S[k % 4], data=urllib.parse.urlencode({"data": "[out:json][timeout:300];" + q}).encode(), headers=UA), timeout=330))
            if "remark" in j: raise ValueError(j["remark"][:120])
            return j["elements"]
        except Exception as e: print("overpass", k, str(e)[:150], flush=True); time.sleep(15 + 10 * k)
    return []
B = [(27, -32, 45, 10), (27, 10, 47, 42), (45, -12, 53, 3), (45, 3, 53, 16), (53, -12, 62, 3), (53, 3, 62, 31), (62, -26, 72, 32)]
K = ["vhf", "contact:vhf", "communication:vhf"] + ["seamark:%s:channel" % t for t in ("calling-in_point", "radio_station", "signal_station_traffic", "signal_station_warning", "pilot_boarding", "harbour", "communication_area", "vessel_traffic_service_area", "gate", "bridge", "coastguard_station", "rescue_station", "small_craft_facility")]
vu = {}
for b in B:
    for l in (K[:3], K[3:]):
        for e in osm("(" + "".join('nwr["%s"](%s);' % (k, ",".join(map(str, b))) for k in l) + ");out tags center;"): vu[(e["type"], e["id"])] = e
    for e in osm('(' + "".join('nwr["seamark:type"="%s"](%s);' % (t, ",".join(map(str, b))) for t in ("vessel_traffic_service_area", "communication_area", "calling-in_point", "coastguard_station")) + ');out tags center;'): vu.setdefault((e["type"], e["id"]), e)
ecrit("osm", list(vu.values()))
aires = []
for b in B:
    aires += osm('(' + "".join('wr["seamark:type"="%s"](%s);' % (t, ",".join(map(str, b))) for t in ("vessel_traffic_service_area", "communication_area")) + ');out tags geom;')
ecrit("osm_aires", aires)
