"""Recense les fonds ouverts du Shom (Licence ouverte) : catalogue public, titres, emprises, liens de téléchargement."""
import html, json, re, sys, urllib.parse, urllib.request as u
UA = {"User-Agent": "NOROHE-cartes/1.0 (github.com/rochlaurentprive-bit/Sailing-Live-Logbook)"}
def g(x): return u.urlopen(u.Request(x, headers=UA), timeout=90).read().decode("utf-8", "replace")
D = sys.argv[1]; out = {}
B = "https://services.data.shom.fr/geonetwork/srv/fre/csw?service=CSW&version=2.0.2&request=GetRecords&resultType=results&typeNames=csw:Record&elementSetName=full&outputSchema=http://www.isotc211.org/2005/gmd&constraintLanguage=CQL_TEXT&constraint_language_version=1.1.0&maxRecords=50"
for mot in ("MNT", "Litto3D", "L3D", "topo-bathym"):
    p = 1
    while p < 2000:
        try: t = g(B + "&startPosition=%d&constraint=" % p + urllib.parse.quote("AnyText like '%" + mot + "%'"))
        except Exception as e: print(mot, p, "erreur", e, flush=True); break
        r = re.findall(r"<gmd:MD_Metadata.*?</gmd:MD_Metadata>", t, re.S); n = re.search(r'numberOfRecordsMatched="(\d+)"', t)
        print(mot, p, len(r), n and n[1], "" if r else t[:200], flush=True)
        for x in r:
            i = re.search(r"<gmd:fileIdentifier[^>]*>\s*(?:<[^>]*>)?\s*([^<\s][^<]*)<", x)
            if not i: print("fiche sans identifiant", repr(x[:300])); continue
            i = i[1].strip(); ti = re.search(r"<gmd:title>.*?>([^<\s][^<]*)<", x, re.S)
            out[i] = {"t": html.unescape(ti[1]) if ti else "", "b": re.findall(r"<gco:Decimal>([^<]+)<", x)[:4], "l": "uverte" in x,
                      "u": sorted({html.unescape(q) for q in re.findall(r"<gmd:URL>([^<]+)<", x) if re.search(r"telechargement|\.7z|\.zip", q)})}
        if not r or not n or p + 50 > int(n[1]): break
        p += 50
json.dump(out, open(D + "/catalogue.json", "w"), ensure_ascii=False, indent=0); print(len(out), "fiches")
