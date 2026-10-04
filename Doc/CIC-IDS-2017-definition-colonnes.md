# Définitions des colonnes CSV de CIC-IDS-2017

## 1. Ce qu'est une ligne

Selon la page du jeu de données [1], CICIDS2017 contient du trafic bénin et les attaques courantes les plus récentes, et ressemble aux données réelles (fichiers PCAP).

Selon la même page [1], la capture a commencé à 9 h le lundi 3 juillet 2017 et s'est terminée à 17 h le vendredi 7 juillet 2017, soit 5 jours au total. Le lundi est le jour normal et ne contient que du trafic bénin. Les attaques mises en œuvre sont la force brute FTP, la force brute SSH, le déni de service, Heartbleed, les attaques web, l'infiltration, le botnet et le DDoS.

Les huit fichiers de ce projet ont la disposition suivante : 79 colonnes, de Destination Port à Label.

## 2. Définitions des colonnes

La cellule Définition est la traduction française de la description copiée du fichier ReadMe de CICFlowMeter [2]. Une cellule vide n'a pas de description dans cette liste. `Destination Port` et `Label` sont vides pour cette raison.

Trois définitions s'écartent du ReadMe, parce que celui-ci contient des erreurs. Il inverse les descriptions de `Flow Bytes/s` et de `Flow Packets/s`, et il donne à `Avg Bwd Segment Size` la description d'une colonne de débit en masse. Le tableau donne la définition qui correspond au nom de la colonne.

| N° | Colonne | Définition |
| ---: | --- | --- |
| 1 | Destination Port | |
| 2 | Flow Duration | Durée du flux en microseconde [2]. |
| 3 | Total Fwd Packets | Nombre total de paquets dans le sens aller [2]. |
| 4 | Total Backward Packets | Nombre total de paquets dans le sens retour [2]. |
| 5 | Total Length of Fwd Packets | Taille totale des paquets dans le sens aller [2]. |
| 6 | Total Length of Bwd Packets | Taille totale des paquets dans le sens retour [2]. |
| 7 | Fwd Packet Length Max | Taille maximale d'un paquet dans le sens aller [2]. |
| 8 | Fwd Packet Length Min | Taille minimale d'un paquet dans le sens aller [2]. |
| 9 | Fwd Packet Length Mean | Taille moyenne d'un paquet dans le sens aller [2]. |
| 10 | Fwd Packet Length Std | Écart-type de la taille des paquets dans le sens aller [2]. |
| 11 | Bwd Packet Length Max | Taille maximale d'un paquet dans le sens retour [2]. |
| 12 | Bwd Packet Length Min | Taille minimale d'un paquet dans le sens retour [2]. |
| 13 | Bwd Packet Length Mean | Taille moyenne d'un paquet dans le sens retour [2]. |
| 14 | Bwd Packet Length Std | Écart-type de la taille des paquets dans le sens retour [2]. |
| 15 | Flow Bytes/s | Nombre d'octets du flux par seconde [2]. |
| 16 | Flow Packets/s | Nombre de paquets du flux par seconde [2]. |
| 17 | Flow IAT Mean | Temps moyen entre deux paquets envoyés dans le flux [2]. |
| 18 | Flow IAT Std | Écart-type du temps entre deux paquets envoyés dans le flux [2]. |
| 19 | Flow IAT Max | Temps maximal entre deux paquets envoyés dans le flux [2]. |
| 20 | Flow IAT Min | Temps minimal entre deux paquets envoyés dans le flux [2]. |
| 21 | Fwd IAT Total | Temps total entre deux paquets envoyés dans le sens aller [2]. |
| 22 | Fwd IAT Mean | Temps moyen entre deux paquets envoyés dans le sens aller [2]. |
| 23 | Fwd IAT Std | Écart-type du temps entre deux paquets envoyés dans le sens aller [2]. |
| 24 | Fwd IAT Max | Temps maximal entre deux paquets envoyés dans le sens aller [2]. |
| 25 | Fwd IAT Min | Temps minimal entre deux paquets envoyés dans le sens aller [2]. |
| 26 | Bwd IAT Total | Temps total entre deux paquets envoyés dans le sens retour [2]. |
| 27 | Bwd IAT Mean | Temps moyen entre deux paquets envoyés dans le sens retour [2]. |
| 28 | Bwd IAT Std | Écart-type du temps entre deux paquets envoyés dans le sens retour [2]. |
| 29 | Bwd IAT Max | Temps maximal entre deux paquets envoyés dans le sens retour [2]. |
| 30 | Bwd IAT Min | Temps minimal entre deux paquets envoyés dans le sens retour [2]. |
| 31 | Fwd PSH Flags | Nombre de fois où l'indicateur PSH a été positionné dans les paquets circulant dans le sens aller (0 pour UDP) [2]. |
| 32 | Bwd PSH Flags | Nombre de fois où l'indicateur PSH a été positionné dans les paquets circulant dans le sens retour (0 pour UDP) [2]. |
| 33 | Fwd URG Flags | Nombre de fois où l'indicateur URG a été positionné dans les paquets circulant dans le sens aller (0 pour UDP) [2]. |
| 34 | Bwd URG Flags | Nombre de fois où l'indicateur URG a été positionné dans les paquets circulant dans le sens retour (0 pour UDP) [2]. |
| 35 | Fwd Header Length | Nombre total d'octets utilisés pour les en-têtes dans le sens aller [2]. |
| 36 | Bwd Header Length | Nombre total d'octets utilisés pour les en-têtes dans le sens retour [2]. |
| 37 | Fwd Packets/s | Nombre de paquets aller par seconde [2]. |
| 38 | Bwd Packets/s | Nombre de paquets retour par seconde [2]. |
| 39 | Min Packet Length | Longueur minimale d'un paquet [2]. |
| 40 | Max Packet Length | Longueur maximale d'un paquet [2]. |
| 41 | Packet Length Mean | Longueur moyenne d'un paquet [2]. |
| 42 | Packet Length Std | Écart-type de la longueur d'un paquet [2]. |
| 43 | Packet Length Variance | Variance de la longueur d'un paquet [2]. |
| 44 | FIN Flag Count | Nombre de paquets avec FIN [2]. |
| 45 | SYN Flag Count | Nombre de paquets avec SYN [2]. |
| 46 | RST Flag Count | Nombre de paquets avec RST [2]. |
| 47 | PSH Flag Count | Nombre de paquets avec PUSH [2]. |
| 48 | ACK Flag Count | Nombre de paquets avec ACK [2]. |
| 49 | URG Flag Count | Nombre de paquets avec URG [2]. |
| 50 | CWE Flag Count | Nombre de paquets avec CWE [2]. |
| 51 | ECE Flag Count | Nombre de paquets avec ECE [2]. |
| 52 | Down/Up Ratio | Ratio téléchargement et envoi [2]. |
| 53 | Average Packet Size | Taille moyenne d'un paquet [2]. |
| 54 | Avg Fwd Segment Size | Taille moyenne observée dans le sens aller [2]. |
| 55 | Avg Bwd Segment Size | Taille moyenne observée dans le sens retour [2]. |
| 56 | Fwd Header Length.1 | Longueur de l'en-tête des paquets aller [2]. |
| 57 | Fwd Avg Bytes/Bulk | Nombre moyen d'octets du débit en masse dans le sens aller [2]. |
| 58 | Fwd Avg Packets/Bulk | Nombre moyen de paquets du débit en masse dans le sens aller [2]. |
| 59 | Fwd Avg Bulk Rate | Nombre moyen du débit en masse dans le sens aller [2]. |
| 60 | Bwd Avg Bytes/Bulk | Nombre moyen d'octets du débit en masse dans le sens retour [2]. |
| 61 | Bwd Avg Packets/Bulk | Nombre moyen de paquets du débit en masse dans le sens retour [2]. |
| 62 | Bwd Avg Bulk Rate | Nombre moyen du débit en masse dans le sens retour [2]. |
| 63 | Subflow Fwd Packets | Nombre moyen de paquets dans un sous-flux dans le sens aller [2]. |
| 64 | Subflow Fwd Bytes | Nombre moyen d'octets dans un sous-flux dans le sens aller [2]. |
| 65 | Subflow Bwd Packets | Nombre moyen de paquets dans un sous-flux dans le sens retour [2]. |
| 66 | Subflow Bwd Bytes | Nombre moyen d'octets dans un sous-flux dans le sens retour [2]. |
| 67 | Init_Win_bytes_forward | Nombre total d'octets envoyés dans la fenêtre initiale dans le sens aller [2]. |
| 68 | Init_Win_bytes_backward | Nombre total d'octets envoyés dans la fenêtre initiale dans le sens retour [2]. |
| 69 | act_data_pkt_fwd | Nombre de paquets ayant au moins 1 octet de données utiles TCP dans le sens aller [2]. |
| 70 | min_seg_size_forward | Taille minimale de segment observée dans le sens aller [2]. |
| 71 | Active Mean | Temps moyen pendant lequel un flux a été actif avant de devenir inactif [2]. |
| 72 | Active Std | Écart-type du temps pendant lequel un flux a été actif avant de devenir inactif [2]. |
| 73 | Active Max | Temps maximal pendant lequel un flux a été actif avant de devenir inactif [2]. |
| 74 | Active Min | Temps minimal pendant lequel un flux a été actif avant de devenir inactif [2]. |
| 75 | Idle Mean | Temps moyen pendant lequel un flux a été inactif avant de devenir actif [2]. |
| 76 | Idle Std | Écart-type du temps pendant lequel un flux a été inactif avant de devenir actif [2]. |
| 77 | Idle Max | Temps maximal pendant lequel un flux a été inactif avant de devenir actif [2]. |
| 78 | Idle Min | Temps minimal pendant lequel un flux a été inactif avant de devenir actif [2]. |
| 79 | Label | |

## 3. Valeurs de Label dans les fichiers CSV locaux

Les classes ci-dessous ont été lues dans la colonne Label de chaque fichier de `data/CIC-IDS-2017`, après retrait des espaces. Dans les fichiers bruts, les trois étiquettes Web Attack contiennent un caractère illisible (U+FFFD) à la place du tiret. `build_dataset.py` le remplace par un trait d'union, et le tableau montre les étiquettes après ce remplacement. Elles correspondent au calendrier quotidien des attaques publié avec le jeu de données [2].

| Fichier | Valeurs de Label |
| --- | --- |
| Monday-WorkingHours.pcap_ISCX.csv | BENIGN |
| Tuesday-WorkingHours.pcap_ISCX.csv | BENIGN, FTP-Patator, SSH-Patator |
| Wednesday-workingHours.pcap_ISCX.csv | BENIGN, DoS GoldenEye, DoS Hulk, DoS Slowhttptest, DoS slowloris, Heartbleed |
| Thursday-WorkingHours-Morning-WebAttacks.pcap_ISCX.csv | BENIGN, Web Attack \<U+FFFD\> Brute Force, Web Attack \<U+FFFD\> XSS, Web Attack \<U+FFFD\> Sql Injection |
| Thursday-WorkingHours-Afternoon-Infilteration.pcap_ISCX.csv | BENIGN, Infiltration |
| Friday-WorkingHours-Morning.pcap_ISCX.csv | BENIGN, Bot |
| Friday-WorkingHours-Afternoon-PortScan.pcap_ISCX.csv | BENIGN, PortScan |
| Friday-WorkingHours-Afternoon-DDos.pcap_ISCX.csv | BENIGN, DDoS |

## 6. Références

[1] Canadian Institute for Cybersecurity, University of New Brunswick. Intrusion detection evaluation dataset (CIC-IDS2017). https://www.unb.ca/cic/datasets/ids-2017.html

[2] Canadian Institute for Cybersecurity. CICFlowMeter ReadMe, section « List of extracted features and descriptions. » https://github.com/CanadianInstituteForCybersecurity/CICFlowMeter/blob/master/ReadMe.txt
