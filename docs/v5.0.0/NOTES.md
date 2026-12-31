# NOROHE 5.0

NOROHE 5.0 change d'interface : la carte d'abord, des écrans rangés autrement, un plan du bateau complet et un routage qui dit ce qu'il a vérifié. Le texte des messages VHF, les alarmes et leurs seuils et les commandes du pilote ne changent pas. L'ancienne interface reste disponible.

**Sur Android, lisez « Passer de la 4 à la 5 » avant d'installer** : l'APK du site 5.0 s'installe à côté de l'ancienne application.

## Sécurité du routage : à lire
Dans la 4.1, **une route calculée pouvait passer du mauvais côté d'une bouée cardinale dans un chenal**. Ne suivez pas une route calculée avec la 4.1 sans la contrôler : recalculez-la avec la 5.0, puis vérifiez-la sur la carte officielle.

- Après chaque calcul, les marques connues à moins de 1 NM de la route sont contrôlées une par une, et le résultat le dit en tête. Sur la carte, un **cercle rouge** signale une marque non respectée, un **cercle orange** une marque à vérifier.
- Sans données de balisage, l'application écrit que le balisage n'est pas vérifié.
- Les dispositifs de séparation du trafic sont pris en compte dès la recherche du chemin : l'application cherche une traversée à angle droit et évite de longer la zone de séparation. Quand elle n'y parvient pas, le résultat le dit et indique où.
- Une profondeur inconnue n'est plus considérée comme sûre.
- Quand la carte ne donne aucun passage à la profondeur demandée, **aucune route n'est proposée**, avec la raison.
- Un passage avec moins de 2 m de marge au-dessus du seuil est annoncé : longueur, fond le plus faible et lieu.
- « Comparer les départs » utilise le même moteur que « Calculer le routage ».

Le routage reste une aide à la décision. Il n'a pas été essayé en mer, ses données sont incomplètes et la marée n'est pas prise en compte.

## Nouveautés
- **Nouvelle interface** : titre de l'écran en haut, thème jour, nuit et veille rouge en un appui, MOB sur tous les écrans, une seule action orange par écran. Sur téléphone tenu droit, cinq onglets dont « Plus ».
- **Carte** : bande d'instruments en haut, outils et couches réunis dans « Calques et outils », réglages dans un volet qui laisse voir la carte.
- **Direct** : le profil se choisit dans une liste en haut de l'écran.
- **Routage** : onglets « Préparer » et « Résultat » à côté de la carte ; temps perdu à chaque virement ou empannage ; zones interdites ou réglementées, mouillages de navires et, au choix, zones d'exercice militaire évités.
- **Logbook** : liste compacte ; « Ligne de journal » est l'action principale.
- **Climat** : tout le plan et les capteurs tiennent sur un écran.
- **Mémento marin** : un écran à part, ouvert depuis « Plus ».
- **Plan du bateau** : monocoque à cockpit arrière, monocoque à cockpit central ou catamaran, en mode simple (zone par zone) ou avancé (élément par élément).
- **Réglages** : une liste de groupes avec recherche ; chaque valeur se saisit à un seul endroit.
- **Canaux VHF sur la carte** : secteurs de trafic, ports, ponts et écluses, affichés avec les balises ou une carte NOROHE.
- **Sauvegarde** : un fichier fait avec la 5.0 contient aussi les réglages, les alarmes, la route et la polaire.
- **Courant dans le routage** : limites de courant de face, de courant contre vent et de vitesse sur le fond ; départ optimisé par rapport au courant.
- **Météo du parcours** : onglet Courant, marée au point lu, période des vagues et confort en mer (estimation).
- **Marée** dans le bandeau et **note de fiabilité** A, B, C ou non comparé, avec une carte qui contient des ports de marée. Les cartes publiées à ce jour n'en contiennent pas encore.
- **Compte rendu** : cartes dans le PDF (option), points d'attention numérotés, page VHF avec frise des heures.
- **Chenal** : une route ne longe plus un chenal balisé à l'extérieur des bouées, sinon une alerte le dit.
- **Mac** : il faut macOS 13 ou plus récent.

## Passer de la 4 à la 5 sur Android
L'APK 5.0 du site norohe.com est une nouvelle application : il **s'installe à côté de l'ancienne**, sans rien effacer. Les données ne passent de l'une à l'autre que par une sauvegarde.

1. Dans l'ancienne application : « Réglages » › « Identité du bateau et équipage », cochez « **Inclure** identité, équipage et documents dans la sauvegarde ».
2. Toujours dans l'ancienne : « Réglages » › « Sauvegarde » › « **Exporter tout (JSON)** ». Gardez le fichier sur l'appareil, et une copie ailleurs.
3. Installez la 5.0, ouvrez-la et, à la question « Tu viens de la version 4 ? Restaure ta sauvegarde », touchez « Choisir ma sauvegarde ».
4. Lisez l'écran de fin, redémarrez, puis vérifiez vos navigations, la source des données, le tirant d'eau, les alarmes et leurs seuils.
5. Quand tout est là, désinstallez l'ancienne. N'utilisez pas les deux en même temps : deux veilles au mouillage sonneraient chacune de leur côté.

**Une sauvegarde faite avec la 4.1 ne contient ni réglages, ni alarmes, ni route, ni polaire, ni cartes, ni fichiers GRIB.** L'identité, l'équipage et les documents n'y sont que si la case « Inclure » était cochée. La 5.0 ne peut pas retrouver ce que le fichier n'a pas : réglez de nouveau vos alarmes et vos réglages, et retéléchargez vos cartes NOROHE.

Une sauvegarde faite avec la 5.0 contient tout ce que vous avez saisi, sauf les cartes, les profondeurs et les fichiers GRIB. La commande du pilote est toujours à réactiver, avec le test à quai.

## Ce qui a été essayé, ce qui ne l'a pas été
**La 5.0 n'a pas encore été essayée en mer.** La nouvelle interface, le nouveau plan du bateau, le routage et le passage de la version 4 à la 5 ont été vérifiés par des essais automatiques et en mode démo. Avant de partir, vérifiez au port que vous trouvez le bouton MOB, les alarmes et le pilote.

Essayé à bord par l'auteur avec les versions 4 et fonctionnel : la lecture des données du bateau par la passerelle Yacht Devices YDWG-02 (Wi-Fi) ; l'AIS (réception et affichage des cibles) ; le matériel Victron Energy (Cerbo GX, régulateur solaire SmartSolar MPPT 75/15, deux moniteurs de batterie SmartShunt 500A), via le Cerbo GX ; les capteurs Ruuvi, via le Cerbo GX et en Bluetooth direct ; le niveau de gasoil d'un capteur Simarine STR2 sur le réseau NMEA 2000 ; l'application Mac (puce Apple).

Pas encore essayé à bord : le radar (démonstration seulement), le pilote automatique, les appareils Victron Energy en Bluetooth direct, le Raspberry Pi avec Signal K et l'écriture vers le réseau. La profondeur selon la marée reste un prototype.

Les textes en danois, suédois, norvégien, finnois, italien, grec et portugais sont des traductions automatiques pas encore relues.

NOROHE est une aide à la navigation : elle ne remplace ni les cartes officielles à jour, ni les instruments certifiés, ni la veille, ni le jugement du chef de bord. Non affiliée aux marques citées (Raymarine, Yacht Devices, Victron Energy, Ruuvi, Simarine, Open-Meteo, Windy).

Follow the elements.
