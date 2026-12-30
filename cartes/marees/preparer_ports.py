"""Marées des ports des cartes (hors 3-belgique-zelande, préparée par preparer.py).
Usage : python3 preparer_ports.py <dossier des séries RWS (*.npz, à côté de ../cat_rws.json)> <ticon.json (export_ticon.mjs)>
        <annuaires officiels (telecharger_annuaires.py)> [zone ...]
Écrit marees_<zone>.sqlite et rapport_<zone>.json dans ce dossier.

Ports listés un à un. Pays-Bas : constantes ajustées sur les prévisions officielles de Rijkswaterstaat (CC0), 2025-2026,
contrôlées sur 2027. Norvège et Irlande : calées sur les pleines et basses mers officielles (annuaires.py). Ailleurs : TICON-4 (CC BY 4.0 seulement ; les stations CC BY-NC ne sont pas exportées) ; relevés de
moins de 3 ans écartés. Zéro des hauteurs : « ZH » (officiel, références du Shom, RAM 2025) pour les ports français
qui y figurent, « lat_calc » (plus basse mer calculée par NOROHE sur 2026-2044) pour les autres."""
import csv, json, math, os, sys
import numpy as np
import annuaires as N
import harmoniques as H
import preparer as P

ICI = os.path.dirname(os.path.abspath(__file__))
NOMS = P.NOMS

# identifiant TICON (sans « ticon/ ») : nom affiché. Les noms de la base sont faux pour certaines stations anglaises.
BRETAGNE = {
    "audierne_port-6305-fra-refmar": "Audierne", "brest-822-fra-uhslc_fd": "Brest", "le_conquet-152-fra-refmar": "Le Conquet",
    "concarneau-160-fra-refmar": "Concarneau", "port_tudy-71-fra-refmar": "Port-Tudy (Groix)",
    "le_crouesty-185-fra-refmar": "Le Crouesty", "herbaudiere-198-fra-refmar": "L’Herbaudière",
    "saint_gildas-36-fra-refmar": "Pointe de Saint-Gildas", "saint_nazaire-37-fra-refmar": "Saint-Nazaire",
    "montoir_de_bretagne-6106-fra-refmar": "Montoir-de-Bretagne", "donges-396-fra-refmar": "Donges",
    "paimboeuf-6095-fra-refmar": "Paimbœuf", "cordemais-397-fra-refmar": "Cordemais", "le_pellerin-398-fra-refmar": "Le Pellerin",
    "nantes_salorges-6143-fra-refmar": "Nantes (Salorges)", "roscoff-54-fra-refmar": "Roscoff",
    "saint_quay_portrieux-506-fra-refmar": "Saint-Quay-Portrieux", "saint_malo-410-fra-refmar": "Saint-Malo",
    "st_helier_jersey-jer-gbr-bodc": "Saint-Hélier (Jersey)"}
MANCHE = {
    "saint_malo-410-fra-refmar": "Saint-Malo", "st_helier_jersey-jer-gbr-bodc": "Saint-Hélier (Jersey)",
    "dielette-628-fra-refmar": "Diélette", "cherbourg-13-fra-refmar": "Cherbourg", "ouistreham-311-fra-refmar": "Ouistreham",
    "le_havre-4-fra-refmar": "Le Havre", "dieppe-24-fra-refmar": "Dieppe", "boulogne_sur_mer-111-fra-refmar": "Boulogne-sur-Mer",
    "calais-55-fra-refmar": "Calais", "weymouth-wey-gbr-bodc": "Weymouth", "swanage_pier-swp-gbr-cco": "Swanage",
    "bournemouth-bou-gbr-bodc": "Bournemouth", "lymington-lym-gbr-cco": "Lymington",
    "southampton-sou-gbr-da_idh": "Southampton", "portsmouth-ptm-gbr-bodc": "Portsmouth",
    "sandown_pier-sdp-gbr-cco": "Sandown (île de Wight)", "arun_platform-arn-gbr-cco": "Arun Platform",
    "brighton-btn-gbr-cco": "Brighton", "newhaven-nha-gbr-bodc": "Newhaven", "hastings_pier-hgp-gbr-cco": "Hastings",
    "dover-dov-gbr-bodc": "Douvres"}
ALLEMAGNE_EMS = {
    "borkumsdstrand-9340030-deu-wsv": "Borkum Südstrand", "borkumfischerbalje-9340020-deu-wsv": "Borkum Fischerbalje",
    "emshrn-9340010-deu-wsv": "Emshörn", "dukegat-3990020-deu-wsv": "Dukegat", "knock-3990010-deu-wsv": "Knock",
    "emdenneueseeschleuse-3970010-deu-wsv": "Emden", "norderneyriffgat-9360010-deu-wsv": "Norderney Riffgat"}
PAYS_BAS = {
    "hoekvanholland": "Hoek van Holland", "maassluis": "Maassluis", "scheveningen": "Scheveningen",
    "ijmuiden.buitenhaven": "IJmuiden", "denhelder.marsdiep": "Den Helder", "texel.oudeschild": "Texel Oudeschild",
    "denoever.waddenzee.voorhaven": "Den Oever (mer des Wadden)", "kornwerderzand.waddenzee.buitenhaven": "Kornwerderzand (mer des Wadden)",
    "harlingen.waddenzee": "Harlingen", "vlieland.haven": "Vlieland", "terschelling.west": "West-Terschelling",
    "terschelling.noordzee": "Terschelling mer du Nord", "ameland.nes": "Ameland Nes", "holwerd.veersteiger": "Holwerd",
    "wierumergronden": "Wierumergronden", "lauwersoog.waddenzee": "Lauwersoog", "schiermonnikoog.waddenzee": "Schiermonnikoog",
    "huibertgat": "Huibertgat", "eemshaven.haven": "Eemshaven", "delfzijl": "Delfzijl"}

# Eaux fermées à la marée (ou réglées par un barrage) : contours [lon, lat] APPROXIMATIFS, tracés à la main (à vérifier).
SANS_MAREE = {
    "1-bretagne": {
        "Vilaine en amont du barrage d’Arzal": [(-2.38, 47.490), (-2.38, 47.525), (-2.15, 47.62), (-2.05, 47.62), (-2.05, 47.55), (-2.25, 47.49)],
        "Rance en amont de l’usine marémotrice": [(-2.040, 48.617), (-2.005, 48.618), (-1.93, 48.52), (-1.99, 48.48), (-2.06, 48.55)]},
    "2-manche": {
        "Rance en amont de l’usine marémotrice": [(-2.040, 48.617), (-2.005, 48.618), (-1.93, 48.52), (-1.99, 48.48), (-2.06, 48.55)],
        "Canal de Caen à la mer": [(-0.262, 49.272), (-0.245, 49.274), (-0.33, 49.18), (-0.36, 49.19)]},
    "4-pays-bas": {
        "IJsselmeer et Markermeer": [(5.02, 52.915), (5.06, 52.928), (5.335, 53.066), (5.40, 53.085), (5.45, 53.0), (5.42, 52.88),
                                    (5.72, 52.86), (5.90, 52.60), (5.75, 52.50), (5.45, 52.25), (5.00, 52.30), (4.99, 52.39),
                                    (5.07, 52.51), (5.06, 52.63), (5.30, 52.70), (5.11, 52.77), (5.10, 52.89)],
        "Lauwersmeer": [(6.08, 53.33), (6.08, 53.385), (6.19, 53.406), (6.23, 53.40), (6.23, 53.33)],
        "Noordzeekanaal et IJ": [(4.612, 52.455), (4.612, 52.475), (4.75, 52.45), (5.00, 52.39), (5.00, 52.36), (4.75, 52.40)],
        "Haringvliet": P.SANS_MAREE["Haringvliet"]},
}
# Cartes suivantes. Règles du choix : stations CC BY, au moins 3 ans de relevés, une seule à moins d'un mille (la série récente
# et longue). Écartées : Baltique, bouées ou canaux sans marée (M2 quasi nul), lacs derrière un barrage, jauges de petits
# affluents, station mal placée (« castletownbere-835 », à 24 M de Castletownbere), séries incohérentes avec leurs voisines (Mimizan : basses mers à 1 m de celles du Shom ; Kinvara : marnage quatre
# fois plus faible qu'à Galway) et, aux Pays-Bas, TICON remplacé par Rijkswaterstaat.
def noms_ports(texte):
    """« identifiant=Nom » par ligne."""
    return dict(l.strip().split("=", 1) for l in texte.strip().splitlines())


ALLEMAGNE = dict(ALLEMAGNE_EMS, **noms_ports("""
farge-4950020-deu-wsv=Farge (Weser)
leerort-3910010-deu-wsv=Leerort (Ems)
elsflethohrt-4960080-deu-wsv=Elsfleth Ohrt
elsfleth-4970010-deu-wsv=Elsfleth
terborg-3910020-deu-wsv=Terborg (Ems)
pogum-3950020-deu-wsv=Pogum
brake-4970020-deu-wsv=Brake
rechtenfleth-4970030-deu-wsv=Rechtenfleth
nordenham-4970040-deu-wsv=Nordenham
whvaltervorhafen-9440020-deu-wsv=Wilhelmshaven Alter Vorhafen
whvneuervorhafen-9440030-deu-wsv=Wilhelmshaven Neuer Vorhafen
bhvalterleuchtturm-4990010-deu-wsv=Bremerhaven
jadeweserport-9430050-deu-wsv=JadeWeserPort
robbensdsteert-9460010-deu-wsv=Robbensüdsteert
hooksielplate-9430020-deu-wsv=Hooksielplate
grauerortreede-5970026-deu-wsv=Grauerort
schillig-9430030-deu-wsv=Schillig
dwarsgat-9460020-deu-wsv=Dwarsgat
langeoog-9390010-deu-wsv=Langeoog
kollmar-5970025-deu-wsv=Kollmar
spiekeroog-9410010-deu-wsv=Spiekeroog
krautsandreede-5970031-deu-wsv=Krautsand
mellumplate-9420010-deu-wsv=Mellumplate
wangeroogewest-9420040-deu-wsv=Wangerooge Ouest
glckstadt-5970035-deu-wsv=Glückstadt
wangeroogenord-9420030-deu-wsv=Wangerooge Nord
belum-5980060-deu-wsv=Belum (Oste)
otterndorfmpm-5990011-deu-wsv=Otterndorf
osteriffmpm-5970096-deu-wsv=Osteriff
brokdorf-5970050-deu-wsv=Brokdorf
leuchtturmalteweser-9460040-deu-wsv=Phare Alte Weser
cuxhavensteubenhft-5990020-deu-wsv=Cuxhaven
mittelgrund-9510132-deu-wsv=Mittelgrund
zehnerloch-9510010-deu-wsv=Zehnerloch
scharhrn-9510060-deu-wsv=Scharhörn
bakea-9510063-deu-wsv=Balise A (baie allemande)
bsum-9510095-deu-wsv=Büsum
helgolandbinnenhafen-9510070-deu-wsv=Helgoland
eidersperrwerkap-9530010-deu-wsv=Barrage de l’Eider (côté mer)
tnning-9520070-deu-wsv=Tönning
husum-9530020-deu-wsv=Husum
pellwormanleger-9550021-deu-wsv=Pellworm
wittdn-9570010-deu-wsv=Wittdün (Amrum)
dagebll-9570040-deu-wsv=Dagebüll
hrnum-9570050-deu-wsv=Hörnum (Sylt)
listaufsylt-9570070-deu-wsv=List (Sylt)
"""))
KIEL = dict({k: ALLEMAGNE[k] for k in (
    "belum-5980060-deu-wsv", "otterndorfmpm-5990011-deu-wsv", "osteriffmpm-5970096-deu-wsv", "brokdorf-5970050-deu-wsv",
    "bsum-9510095-deu-wsv", "eidersperrwerkap-9530010-deu-wsv", "tnning-9520070-deu-wsv", "husum-9530020-deu-wsv")},
    **{"itzehoehafen-5970042-deu-wsv": "Itzehoe (Stör)"})
GASCOGNE = noms_ports("""
saint_jean_de_luz_socoa-95-fra-refmar=Saint-Jean-de-Luz (Socoa)
bayonne_boucau-94-fra-refmar=Bayonne (Boucau)
arcachon_eyrac-190-fra-refmar=Arcachon (Eyrac)
ambes-6118-fra-refmar=Ambès
fort_medoc-6117-fra-refmar=Fort-Médoc
pauillac-192-fra-refmar=Pauillac
pauillac_trompeloup-779-fra-refmar=Pauillac (Trompeloup)
lamena-191-fra-refmar=Lamena
richard-150-fra-refmar=Richard
port_bloc-15-fra-refmar=Port-Bloc (Le Verdon)
""")
VENDEE = dict({k: BRETAGNE[k] for k in ("herbaudiere-198-fra-refmar", "saint_gildas-36-fra-refmar")}, **noms_ports("""
port_bloc-15-fra-refmar=Port-Bloc (Le Verdon)
royan-308-fra-refmar=Royan
bourcefranc_le_chapus-155-fra-refmar=Le Chapus
la_cotiniere-736-fra-refmar=La Cotinière
rochefort-118-fra-refmar=Rochefort
ile_d_aix-189-fra-refmar=Île d’Aix
la_rochelle_la_pallice-34-fra-refmar=La Rochelle (La Pallice)
les_sables_d_olonne-62-fra-refmar=Les Sables-d’Olonne
"""))
ROYAUME_UNI = noms_ports("""
immingham-imm-gbr-bodc=Immingham
scarborough-sca-gbr-cco=Scarborough
whitby_harbour-wtb-gbr-cco=Whitby
north_shields-nsh-gbr-bodc=North Shields
st_marys-stm-gbr-da_idh=St Mary’s (Scilly)
newlyn-new-gbr-bodc=Newlyn
devonport-dev-gbr-bodc=Devonport (Plymouth)
teignmouth_pier-tnp-gbr-cco=Teignmouth
port_isaac-pti-gbr-cco=Port Isaac
weymouth-wey-gbr-bodc=Weymouth
exmouth-exm-gbr-cco=Exmouth
west_bay_harbour-wbh-gbr-cco=West Bay
ilfracombe-ilf-gbr-bodc=Ilfracombe
hinkley_point-hin-gbr-bodc=Hinkley Point
portpatrick-por-gbr-bodc=Portpatrick
portrush-pru-gbr-bodc=Portrush
port_ellen_islay-isl-gbr-bodc=Port Ellen (Islay)
millport-mil-gbr-bodc=Millport
tobermory-tob-gbr-bodc=Tobermory
moray_firth-mor-gbr-bodc=Moray Firth
ullapool-ull-gbr-bodc=Ullapool
stornoway-sto-gbr-bodc=Stornoway
kinlochbervie-kin-gbr-bodc=Kinlochbervie
leith-lei-gbr-bodc=Leith
aberdeen-abe-gbr-bodc=Aberdeen
wick-wic-gbr-bodc=Wick
penarth-pen-gbr-cco=Penarth
avonmouth-avo-gbr-bodc=Avonmouth
newport-npo-gbr-bodc=Newport
mumbles-mum-gbr-bodc=Mumbles
severn_bridge-ssc-gbr-cco=Pont de la Severn
milford_haven-mha-gbr-bodc=Milford Haven
fishguard-fis-gbr-bodc=Fishguard
holyhead-hol-gbr-bodc=Holyhead
llandudno-lla-gbr-bodc=Llandudno
liverpool_gladstone_dock-liv-gbr-bodc=Liverpool
heysham-hey-gbr-bodc=Heysham
port_eri_isle_of_man-iom-gbr-bodc=Port Erin (île de Man)
workington-wor-gbr-bodc=Workington
lerwick-ler-gbr-bodc=Lerwick
dover-dov-gbr-bodc=Douvres
deal_pier-dlp-gbr-cco=Deal
herne_bay-hby-gbr-cco=Herne Bay
harwich-har-gbr-bodc=Harwich
felixstowe-fel-gbr-bodc=Felixstowe
lowestoft-low-gbr-bodc=Lowestoft
cromer-cro-gbr-bodc=Cromer
""")
IRLANDE = noms_ports("""
dunmore_east_harbour-dun-irl-mi_c=Dunmore East
rosslare-ros-irl-mi_c=Rosslare
wexford_harbour-wex-irl-mi_c=Wexford
dublin_port-dub-irl-mi_c=Dublin
howth_water_level_1-how-irl-mi_c=Howth
skerries_harbour-ske-irl-mi_c=Skerries
ballyglass_harbour-bal-irl-mi_c=Ballyglass
sligo-sli-irl-mi_c=Sligo
killybegs_port-kil-irl-mi_c=Killybegs
aranmore_island_leabgarrow-ara-irl-mi_c=Aranmore (Leabgarrow)
malin_head_portmore_pier-mal-irl-mi_c=Malin Head
kilrush_lough-kil-irl-mi_c=Kilrush
inishmore-ini-irl-mi_c=Inishmore
galway_port-gal-irl-mi_c=Galway
roonagh_pier-roo-irl-mi_c=Roonagh
union_hall_harbor_2-uni-irl-mi_c=Union Hall
castletownbere_port-cas-irl-mi_c=Castletownbere
ballycotton_harbour-bal-irl-mi_c=Ballycotton
dingle_harbour-din-irl-mi_c=Dingle
""")
SUD = noms_ports("""
ceuta-207-esp-uhslc_fd=Ceuta
tarifa-tari-esp-ieo=Tarifa
algeciras-alge-esp-ieo=Algésiras
gibraltar-289a-gbr-uhslc_rq=Gibraltar
cadiz-cadi-esp-ieo=Cadix
malaga-mala-esp-ieo=Malaga
las_palmas-217-esp-uhslc_fd=Las Palmas
arrecife-arre-esp-ieo=Arrecife
tenerife-228a-esp-uhslc_rq=Santa Cruz de Tenerife
scruz_d_palma-206b-esp-uhslc_rq=Santa Cruz de La Palma
santander-sant-esp-ieo=Santander
vigo-vigo-esp-ieo=Vigo
la_coruna-830-esp-uhslc_fd=La Corogne
funchal-218-prt-uhslc_fd=Funchal
lagos_algarve-723a-prt-uhslc_rq=Lagos
cascais-209-prt-uhslc_fd=Cascais
""")
NORD = noms_ports("""
esbjerg-esb-dnk-dmi=Esbjerg
maloy-may-nor-nhs=Måløy
alesund-aes-nor-nhs=Ålesund
kristiansund-ksu-nor-nhs=Kristiansund
bergen-bgo-nor-nhs=Bergen
""")


def parmi(table, *debuts):
    """Sous-ensemble d'une table, par début d'identifiant."""
    out = {}
    for d in debuts:
        k = [i for i in table if i.startswith(d + "-")]
        assert len(k) == 1, ("port inconnu ou ambigu", d)
        out[k[0]] = table[k[0]]
    return out


# Eaux fermées (contours approximatifs, à vérifier)
CANAL_DE_KIEL = [(9.125, 53.905), (9.165, 53.890), (9.30, 53.985), (9.39, 54.11), (9.56, 54.18), (9.70, 54.29), (9.84, 54.355),
                 (10.14, 54.355), (10.14, 54.385), (9.83, 54.385), (9.66, 54.32), (9.52, 54.21), (9.35, 54.14), (9.25, 54.00)]
BAIE_DE_CARDIFF = [(-3.19, 51.447), (-3.165, 51.447), (-3.148, 51.466), (-3.17, 51.472), (-3.19, 51.462)]

ZONES = {
    "1-bretagne": {"ticon": BRETAGNE, "rws": {}},
    "2-manche": {"ticon": MANCHE, "rws": {}},
    "4-pays-bas": {"ticon": ALLEMAGNE_EMS, "rws": PAYS_BAS},
}
ZONES.update({
    "5-allemagne-nord": {"ticon": ALLEMAGNE, "rws": {k: PAYS_BAS[k] for k in ("delfzijl", "eemshaven.haven", "huibertgat")}},
    "kiel-canal": {"ticon": KIEL, "rws": {}},
    "atlantique-gascogne": {"ticon": GASCOGNE, "rws": {}},
    "atlantique-vendee-charentes": {"ticon": VENDEE, "rws": {}},
    **{z: {"ticon": parmi(dict(ROYAUME_UNI, **IRLANDE), *l.split()), "rws": {}} for z, l in {
        "gb-angleterre-est": "immingham-imm scarborough-sca whitby_harbour-wtb north_shields-nsh",
        "gb-cornouailles": "st_marys-stm newlyn-new devonport-dev teignmouth_pier-tnp port_isaac-pti weymouth-wey exmouth-exm west_bay_harbour-wbh ilfracombe-ilf hinkley_point-hin",
        "gb-ecosse-clyde": "portpatrick-por portrush-pru malin_head_portmore_pier-mal port_ellen_islay-isl millport-mil",
        "gb-ecosse-hebrides": "tobermory-tob moray_firth-mor ullapool-ull stornoway-sto kinlochbervie-kin",
        "gb-ecosse-est": "leith-lei aberdeen-abe moray_firth-mor wick-wic",
        "gb-mer-celtique-galles": "ilfracombe-ilf hinkley_point-hin penarth-pen avonmouth-avo newport-npo mumbles-mum severn_bridge-ssc milford_haven-mha fishguard-fis holyhead-hol llandudno-lla liverpool_gladstone_dock-liv",
        "gb-mer-irlande": "holyhead-hol llandudno-lla liverpool_gladstone_dock-liv heysham-hey port_eri_isle_of_man-iom workington-wor portpatrick-por",
        "gb-orcades-shetland": "lerwick-ler",
        "gb-tamise-est-anglie": "dover-dov deal_pier-dlp herne_bay-hby harwich-har felixstowe-fel lowestoft-low cromer-cro",
        "irlande-est": "dunmore_east_harbour-dun rosslare-ros wexford_harbour-wex dublin_port-dub howth_water_level_1-how skerries_harbour-ske portrush-pru",
        "irlande-nord": "ballyglass_harbour-bal sligo-sli killybegs_port-kil aranmore_island_leabgarrow-ara portrush-pru malin_head_portmore_pier-mal port_ellen_islay-isl",
        "irlande-ouest": "kilrush_lough-kil inishmore-ini galway_port-gal roonagh_pier-roo ballyglass_harbour-bal sligo-sli",
        "irlande-sud": "union_hall_harbor_2-uni castletownbere_port-cas ballycotton_harbour-bal dingle_harbour-din dunmore_east_harbour-dun",
    }.items()},
    **{z: {"ticon": parmi(SUD, *l.split()), "rws": {}} for z, l in {
        "cadix-gibraltar": "ceuta-207 tarifa-tari algeciras-alge gibraltar-289a cadiz-cadi",
        "canaries-est": "las_palmas-217 arrecife-arre",
        "canaries-ouest": "tenerife-228a scruz_d_palma-206b",
        "espagne-cantabrie": "santander-sant",
        "espagne-galice": "vigo-vigo la_coruna-830",
        "madere": "funchal-218",
        "med-alboran": "ceuta-207 algeciras-alge gibraltar-289a malaga-mala",
        "portugal-sud": "lagos_algarve-723a cascais-209",
    }.items()},
    "danemark-jutland-ouest": {"ticon": {"listaufsylt-9570070-deu-wsv": "List (Sylt)", "esbjerg-esb-dnk-dmi": "Esbjerg"}, "rws": {}},
    "norvege-alesund": {"ticon": parmi(NORD, "maloy-may", "alesund-aes", "kristiansund-ksu"), "rws": {}},
    "norvege-bergen": {"ticon": parmi(NORD, "bergen-bgo"), "rws": {}},
})
SANS_MAREE.update({"5-allemagne-nord": {"Canal de Kiel": CANAL_DE_KIEL}, "kiel-canal": {"Canal de Kiel": CANAL_DE_KIEL},
                   "gb-mer-celtique-galles": {"Baie de Cardiff": BAIE_DE_CARDIFF}})
# Hors de la couverture des atlas de courants, mais marée sensible : marées seules
ATLANTIQUE_NORD = noms_ports("""
angra_heroismo-215b-prt-uhslc_rq=Angra do Heroísmo
ponta_delgada-211-prt-uhslc_fd=Ponta Delgada
flores_lajes-213a-prt-uhslc_rq=Lajes das Flores
flores_santa_cruz-210-prt-uhslc_fd=Santa Cruz das Flores
palmeira-235-cpv-uhslc_fd=Palmeira (Sal)
porto_grande-216a-prt-uhslc_rq=Mindelo (Porto Grande)
vardo-vaw-nor-nhs=Vardø
hammerfest-hft-nor-nhs=Hammerfest
honningsvag-hvg-nor-nhs=Honningsvåg
rorvik-rvk-nor-nhs=Rørvik
bodo-boo-nor-nhs=Bodø
kabelvag-kab-nor-nhs=Kabelvåg
narvik-nvk-nor-nhs=Narvik
harstad-har-nor-nhs=Harstad
andenes-anx-nor-nhs=Andenes
tromso-tos-nor-nhs=Tromsø
kristiansund-ksu-nor-nhs=Kristiansund
heimsjo-hei-nor-nhs=Heimsjø
trondheim-trd-nor-nhs=Trondheim
mausund-msu-nor-nhs=Mausund
reykjavik-reyk-isl-icg=Reykjavík
""")
HORS_COURANTS = {
    "acores-centre": "angra_heroismo-215b",
    "acores-est": "ponta_delgada-211",
    "acores-ouest": "flores_lajes-213a flores_santa_cruz-210",
    "cap-vert": "palmeira-235 porto_grande-216a",
    "norvege-finnmark": "vardo-vaw hammerfest-hft honningsvag-hvg",
    "norvege-helgeland": "rorvik-rvk",
    "norvege-lofoten": "bodo-boo kabelvag-kab narvik-nvk harstad-har",
    "norvege-tromso": "harstad-har andenes-anx tromso-tos",
    "norvege-trondheim": "kristiansund-ksu heimsjo-hei trondheim-trd mausund-msu rorvik-rvk",
    "islande-ouest": "reykjavik-reyk",
}
ZONES.update({z: {"ticon": parmi(ATLANTIQUE_NORD, *l.split()), "rws": {}} for z, l in HORS_COURANTS.items()})

# Cartes à marée sans aucun port réutilisable dans leur emprise
SANS_PORT = {
    "feroe": "aucune station dans TICON-4",
    "islande-est": "aucune station dans TICON-4",
    "maroc-nord": "aucune station dans TICON-4",
    "maroc-sud": "aucune station dans TICON-4",
    "portugal-nord": "seulement des stations CC BY-NC, licence non commerciale exclue",
}
MENTIONS = {
    "rws": "Rijkswaterstaat (CC0)",
    "ticon": "TICON-4, SEANOE https://doi.org/10.17882/109129 (CC BY 4.0, modifié)",
    "shom": "Shom RAM 2025 (Licence Ouverte 2.0)",
}


def milles(a, b):
    return math.hypot(a[0] - b[0], (a[1] - b[1]) * math.cos(math.radians(a[0]))) * 60


def dedans(contour, lon, lat):
    d, j = False, contour[-1]
    for i in contour:
        if (i[1] > lat) != (j[1] > lat) and lon < (j[0] - i[0]) * (lat - i[1]) / (j[1] - i[1]) + i[0]:
            d = not d
        j = i
    return d


def extremes(noms, A, B):
    """(plus basse, plus haute) mer sur 19 ans, autour du niveau moyen 0."""
    bas, haut = np.inf, -np.inf
    for an in range(2026, 2045):
        t = np.arange(np.datetime64(f"{an}-01-01T00:00"), np.datetime64(f"{an + 1}-01-01T00:00"), np.timedelta64(10, "m"))
        h = H.predire(t, noms, 0, A, B)
        bas, haut = min(bas, h.min()), max(haut, h.max())
    return float(bas), float(haut)


def references_shom():
    with open(os.path.join(ICI, "..", "france", "ram2025.csv"), encoding="utf-8") as f:
        return [l for l in csv.DictReader(f, delimiter="\t") if l["LATITUDE"] and l["NM"] and l["ZH_Ref"]]


def nombre(x):
    return float(x.replace(",", ".")) if x else None


def port_ticon(s, nom, ram, annuaires):
    assert s["license"]["type"] == "cc-by-4.0", ("licence refusée", s["id"])
    annees = (np.datetime64(s["epoch"]["end"]) - np.datetime64(s["epoch"]["start"])) / np.timedelta64(365, "D")
    assert annees >= 3, ("relevé trop court", s["id"])
    noms, A, B, omis = P.ticon(s)
    if N.officiel(s["id"]):
        return port_officiel(s, nom, noms, A, B, annuaires)
    ici = (s["latitude"], s["longitude"])
    bas, haut = extremes(noms, A, B)
    R = {"source": "TICON-4", "annees_de_mesures": round(float(annees), 1), "constituantes_non_reprises": omis}
    r = None
    if "-fra-" in s["id"]:
        proches = [l for l in ram if milles(ici, (float(l["LATITUDE"]), float(l["LONGITUDE"]))) < 1.0]
        r = min(proches, key=lambda l: milles(ici, (float(l["LATITUDE"]), float(l["LONGITUDE"])))) if proches else None
    if r:
        z0, zero, source = nombre(r["NM"]), "ZH", "TICON-4 (CC BY 4.0), Shom RAM 2025"
        R["reference_shom"] = r["SITE"]
        # hauteurs extrêmes calculées, à comparer à celles que publie le Shom pour ce port
        for cle, officiel, x in (("ecart_plus_basse_mer_cm", nombre(r["PBMA"]), z0 + bas),
                                 ("ecart_plus_haute_mer_cm", nombre(r["PHMA"]), z0 + haut)):
            if officiel is not None:
                R[cle] = round(float(x - officiel) * 100)
    else:
        z0, zero, source = -bas, "lat_calc", "TICON-4 (CC BY 4.0)"
        R["non_compare"] = "aucune prévision ni hauteur officielle librement réutilisable obtenue"
    ctrl = {"fiabilite": "N", "ctrl_note": "non comparé"}
    ecarts = [abs(R[c]) for c in ("ecart_plus_basse_mer_cm", "ecart_plus_haute_mer_cm") if c in R]
    if ecarts:    # hauteurs extrêmes seules : ce n'est pas une comparaison de prédictions, la note reste N
        ctrl = {"fiabilite": "N", "ctrl_source": "Shom RAM 2025", "ctrl_note": "hauteurs extrêmes seules : %d cm au plus" % max(ecarts)}
    return {"nom": nom, "lat": ici[0], "lon": ici[1], "noms": noms, "A": A, "B": B, "z0": z0, "zero": zero, "source": source,
            "ctrl": ctrl}, R


def port_officiel(s, nom, noms, A, B, annuaires):
    """Port calé sur son annuaire : TICON-4 ne sert que de départ ; zéro officiel s'il est celui des cartes (Norvège)."""
    pays, cle, lat, lon = N.officiel(s["id"])
    z0, A, B, ctrl, mesure = N.port(annuaires, pays, cle, noms, A, B)
    infos = N.PAYS[pays]
    if infos["zero"] != "ZH":
        z0 -= P.plus_basse(NOMS, z0, A, B)
    return ({"nom": nom, "lat": lat, "lon": lon, "noms": NOMS, "A": A, "B": B, "z0": z0, "zero": infos["zero"],
             "source": "%s (CC BY 4.0), TICON-4 (CC BY 4.0), calé par NOROHE" % infos["source"], "ctrl": ctrl},
            dict(mesure, source="ajusté sur %s, contrôle %s" % (infos["source"], infos["periode"]), fiabilite=ctrl["fiabilite"]))


def port_rws(series, code, nom, pos):
    d = np.load(os.path.join(series, code + ".npz"))
    t, v = d["t"], d["v"].astype(float)
    a = t < np.datetime64("2027-01-01")
    assert a.sum() > 100000 and (~a).sum() > 50000, ("série incomplète", code)
    z0, A, B = H.ajuster(t[a], v[a], NOMS)
    R = dict(P.ecarts(t[~a], H.predire(t[~a], NOMS, z0, A, B), v[~a]), source="constantes ajustées sur RWS 2025-2026, contrôle 2027")
    z0, A, B = H.ajuster(t, v, NOMS)
    bas = P.plus_basse(NOMS, z0, A, B)
    R["zero_calcule_m_sous_reference_rws"] = round(-bas, 3)
    return {"nom": nom, "lat": pos[code][0], "lon": pos[code][1], "noms": NOMS, "A": A, "B": B, "z0": z0 - bas,
            "zero": "lat_calc", "source": "Rijkswaterstaat (CC0)", "ctrl": N.champs(R, "Rijkswaterstaat", "2027")}, R


def main(series, fichier_ticon, annuaires, *zones):
    with open(fichier_ticon, encoding="utf-8") as f:
        T = {s["id"]: s for s in json.load(f)}
    ram = references_shom()
    pos = P.positions(os.path.join(series, "..", "cat_rws.json"))
    for zone in zones or ZONES:
        Z, fermes, ports, R = ZONES[zone], SANS_MAREE.get(zone, {}), [], {}
        for code, nom in Z["rws"].items():
            p, R[nom] = port_rws(series, code, nom, pos)
            ports.append(p)
        for ident, nom in Z["ticon"].items():
            p, R[nom] = port_ticon(T["ticon/" + ident], nom, ram, annuaires)
            ports.append(p)
        for p in ports:
            dans = [n for n, c in fermes.items() if dedans(c, p["lon"], p["lat"])]
            assert not dans, ("port dans une eau fermée", p["nom"], dans)
        mention = [MENTIONS["rws"]] if Z["rws"] else []
        mention += [MENTIONS["ticon"]] if Z["ticon"] else []
        mention += [N.PAYS[g]["source"] + " (CC BY 4.0)" for g in ("norvege", "irlande")
                    if any(N.PAYS[g]["source"] in p["source"] for p in ports)]
        mention += [MENTIONS["shom"]] if any("Shom" in p["source"] for p in ports) else []
        P.ecrire(os.path.join(ICI, "marees_%s.sqlite" % zone), ports,
                 {"format": "1", "zone": zone, "sans_maree": json.dumps(list(fermes.values()), separators=(",", ":")),
                  "combinaisons": json.dumps({n: H.COMBIS[n] for n in NOMS}, separators=(",", ":")),
                  "mention": "Marée : " + " ; ".join(mention)})
        with open(os.path.join(ICI, "rapport_%s.json" % zone), "w", encoding="utf-8") as f:
            json.dump(R, f, ensure_ascii=False, indent=1)
        print(zone, len(ports), "ports", flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
