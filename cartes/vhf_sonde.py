"""Canaux VHF : données brutes. Rijkswaterstaat FIS (CC0) et OpenStreetMap (ODbL, extraits Geofabrik par pays)."""
import collections, gzip, json, os, re, sys, urllib.request as u
def ecrit(f, x): gzip.open(f, "wt").write(json.dumps(x, ensure_ascii=False)); print(f, len(x) if isinstance(x, list) else x.get("n"), flush=True)
def fis(D):
    UA = {"User-Agent": "NOROHE-cartes/1.0 (github.com/rochlaurentprive-bit/Sailing-Live-Logbook)", "Accept": "application/json"}
    A = "https://www.vaarweginformatie.nl/wfswms/dataservice/1.4"
    g = lambda p: json.load(u.urlopen(u.Request(A + p, headers=UA), timeout=120))
    gen = g("/geogeneration"); G = gen.get("GeoGeneration") or gen.get("geoGeneration")
    for t in ("vtssector", "vtssubsector", "radiocallinpoint", "lock"):
        out = []
        while True:
            j = g(f"/{G}/{t}?offset={len(out)}&count=100"); out += j["Result"]
            if not j["Result"] or len(out) >= j["TotalCount"]: break
        ecrit(os.path.join(D, "fis_" + t + ".json.gz"), out)
def osm(F, S):
    n = collections.Counter(); out = []
    for l in open(F, encoding="utf-8"):
        o = json.loads(l); p = o["properties"]; t = p.get("seamark:type", "")
        port = p.get("leisure") == "marina" or t == "harbour" or p.get("harbour") not in (None, "no")
        v = any(re.search("vhf", k, re.I) or re.search(r"^seamark:.*:channel$", k) for k in p) or re.search(r"\bVHF\b", " ".join(map(str, p.values())))
        aire = t in ("vessel_traffic_service_area", "communication_area", "calling-in_point", "coastguard_station", "radio_station")
        if port: n["ports"] += 1; n["ports_vhf"] += bool(v)
        if v or aire:
            n[t or "sans_type"] += 1; g = o["geometry"]
            if g["type"] != "Point" and not aire:
                q = []; f = lambda c: q.append(c) if isinstance(c[0], (int, float)) else [f(x) for x in c]; f(g["coordinates"])
                g = {"type": "Point", "coordinates": [sum(x[i] for x in q) / len(q) for i in (0, 1)]}
            out.append({"id": o.get("id"), "g": g, "p": p})
    print(dict(n)); ecrit(S, {"n": n, "o": out})
{"fis": fis, "osm": osm}[sys.argv[1]](*sys.argv[2:])
