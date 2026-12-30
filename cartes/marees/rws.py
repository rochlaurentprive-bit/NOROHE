#!/usr/bin/env python3
"""Prévisions astronomiques officielles de Rijkswaterstaat (CC0) : python3 -I rws.py <code> <début AAAA-MM-JJ> <fin> <sortie.npz>"""
import datetime as dt, gzip, json, sys, time, urllib.request
import numpy as np

URL = "https://ddapi20-waterwebservices.rijkswaterstaat.nl/ONLINEWAARNEMINGENSERVICES/OphalenWaarnemingen"

def demander(code, a, b):
    corps = {"Locatie": {"Code": code},
             "AquoPlusWaarnemingMetadata": {"AquoMetadata": {"Compartiment": {"Code": "OW"}, "Grootheid": {"Code": "WATHTE"}, "ProcesType": "astronomisch"}},
             "Periode": {"Begindatumtijd": a.strftime("%Y-%m-%dT%H:%M:%S.000+00:00"), "Einddatumtijd": b.strftime("%Y-%m-%dT%H:%M:%S.000+00:00")}}
    r = urllib.request.Request(URL, json.dumps(corps).encode(), {"Content-Type": "application/json", "Accept-Encoding": "gzip"})
    for essai in range(4):
        try:
            with urllib.request.urlopen(r, timeout=240) as f:
                d = f.read()
                if f.status == 204:
                    return None
                return json.loads(gzip.decompress(d) if f.headers.get("Content-Encoding") == "gzip" else d)
        except OSError:
            if essai == 3:
                raise
            time.sleep(10 * (essai + 1))

def serie(code, debut, fin):
    t, v, refs = [], [], set()
    a = debut
    while a < fin:
        b = min(fin, a + dt.timedelta(days=92))
        j = demander(code, a, b)
        for bloc in (j or {}).get("WaarnemingenLijst", []):
            refs.add((bloc["AquoMetadata"].get("Hoedanigheid", {}).get("Code"), bloc["AquoMetadata"].get("Groepering", {}).get("Code")))
            if bloc["AquoMetadata"].get("Groepering", {}).get("Code") not in (None, "", "NVT"):
                continue
            for m in bloc["MetingenLijst"]:
                x = m["Meetwaarde"].get("Waarde_Numeriek")
                if x is not None and abs(x) < 2000:
                    q = dt.datetime.fromisoformat(m["Tijdstip"]).astimezone(dt.timezone.utc).replace(tzinfo=None)
                    t.append(np.datetime64(q, "s")); v.append(x / 100)
        a = b
    t, i = np.unique(np.array(t, "datetime64[s]"), return_index=True)
    return t, np.array(v)[i], refs

if __name__ == "__main__":
    code, a, b, sortie = sys.argv[1:]
    t, v, refs = serie(code, dt.datetime.fromisoformat(a), dt.datetime.fromisoformat(b))
    np.savez_compressed(sortie, t=t, v=v.astype(np.float32))
    print(code, len(t), "valeurs", str(t[0]) if len(t) else "", str(t[-1]) if len(t) else "", refs)
