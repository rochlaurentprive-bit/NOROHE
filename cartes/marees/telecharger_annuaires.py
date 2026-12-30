#!/usr/bin/env python3
"""Pleines et basses mers officielles : python3 telecharger_annuaires.py <dossier>   (lu ensuite par annuaires.py)
Sources ouvertes, sans compte : Kartverket (CC BY 4.0), Marine Institute (CC BY 4.0), MDK - Vlaamse Hydrografie."""
import os, re, sys, time, urllib.parse, urllib.request
import annuaires as N

# éditions « Kust » : mêmes conditions de reprise (mention complète de la source)
GETIJTAFELS = {2026: "https://publicaties.vlaanderen.be/view-file/78668",
               2027: "https://www.agentschapmdk.be/nl/bijlage/e452d516-7cb3-46f5-bf9c-492bb23c6bca/2027-getijtafels-kust"}

def lire(url):
    for essai in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "cartes-marees/1.0"}), timeout=180) as f:
                return f.read()
        except OSError:
            if essai == 2:
                raise
            time.sleep(10)

def ecrire(chemin, donnees):
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    with open(chemin, "wb") as f:
        f.write(donnees)

def main(dossier):
    for genre, cle, lat, lon in N.OFFICIELS.values():
        if genre == "norvege":
            for an in (2025, 2026, 2027):
                q = dict(tide_request="locationdata", lat=lat, lon=lon, datatype="tab", refcode="cd", lang="en", dst=0, tzone=0,
                         fromtime="%d-01-01T00:00" % an, totime="%d-01-01T00:00" % (an + 1))
                ecrire(os.path.join(dossier, "norvege", "%s_%d.xml" % (re.sub(r"\W", "_", cle), an)),
                       lire("https://vannstand.kartverket.no/tideapi.php?" + urllib.parse.urlencode(q)))
        else:
            ecrire(os.path.join(dossier, "irlande", cle + ".csv"),
                   lire("https://erddap.marine.ie/erddap/tabledap/IMI_TidePrediction_HighLow.csv?"
                        "time,tide_time_category,Water_Level_ODMalin&stationID=%22" + cle + "%22"))
    for an, adresse in GETIJTAFELS.items():
        ecrire(os.path.join(dossier, "belgique", "getijtafels_kust_%d.pdf" % an), lire(adresse))

if __name__ == "__main__":
    main(sys.argv[1])
