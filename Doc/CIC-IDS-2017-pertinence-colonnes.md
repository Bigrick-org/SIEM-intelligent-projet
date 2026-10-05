# Les 78 colonnes de CIC-IDS-2017 sont-elles toutes utiles pour l'entraînement ?

Non. Les caractéristiques constantes, et celles qui répètent d'autres caractéristiques, sont non pertinentes. Un modèle ne peut rien apprendre d'une colonne constante, et un doublon n'apporte aucune information nouvelle.

Les comptes ci-dessous sont le résultat de `analyze_feature_relevance.py` exécuté sur chaque CSV de `data/CIC-IDS-2017`. Le script retire les espaces des noms de colonnes, puis retire les lignes qui contiennent une valeur infinie ou une valeur manquante, comme le fait `build_dataset.py`. Le tableau compte les lignes qui restent dans chaque fichier. Les fichiers bruts contiennent 2 830 743 lignes au total. `Label` est la cible, donc elle ne fait pas partie des 78 caractéristiques.

| Fichier | Lignes |
| --- | ---: |
| Friday-WorkingHours-Afternoon-DDos.pcap_ISCX.csv | 225 711 |
| Friday-WorkingHours-Afternoon-PortScan.pcap_ISCX.csv | 286 096 |
| Friday-WorkingHours-Morning.pcap_ISCX.csv | 190 911 |
| Monday-WorkingHours.pcap_ISCX.csv | 529 481 |
| Thursday-WorkingHours-Afternoon-Infilteration.pcap_ISCX.csv | 288 395 |
| Thursday-WorkingHours-Morning-WebAttacks.pcap_ISCX.csv | 170 231 |
| Tuesday-WorkingHours.pcap_ISCX.csv | 445 645 |
| Wednesday-workingHours.pcap_ISCX.csv | 691 406 |
| Total | 2 827 876 |

Un nombre de valeurs distinctes est le nombre de valeurs différentes non manquantes dans un fichier. Le nombre indiqué est le plus grand de ces comptes parmi les huit fichiers. Le script affiche chaque colonne dont le compte est de 3 ou moins, sauf `Label`.

Un compte de « lignes qui diffèrent » est le nombre de lignes où les deux colonnes nommées ne sont pas égales, additionné sur les huit fichiers. Le script ne compare que les paires de `EQUAL_PAIRS`. Ces paires ont été choisies dans le script parce que les deux noms décrivent le même type de mesure [1], ou parce que l'en-tête du fichier répète un nom.

## Colonnes à une seule valeur

Ces huit colonnes ont une seule valeur distincte dans chaque fichier. La lecture de ces colonnes montre que la valeur est 0 dans chaque fichier. Les retirer avant l'entraînement.

| Colonne | Valeurs distinctes | Valeur |
| --- | ---: | ---: |
| Bwd PSH Flags | 1 | 0 |
| Bwd URG Flags | 1 | 0 |
| Fwd Avg Bytes/Bulk | 1 | 0 |
| Fwd Avg Packets/Bulk | 1 | 0 |
| Fwd Avg Bulk Rate | 1 | 0 |
| Bwd Avg Bytes/Bulk | 1 | 0 |
| Bwd Avg Packets/Bulk | 1 | 0 |
| Bwd Avg Bulk Rate | 1 | 0 |

## Colonnes qui répètent une autre colonne

Retirer la copie et garder la colonne dont le nom est le plus clair.

| À retirer | Elle répète | Lignes qui diffèrent |
| --- | --- | ---: |
| Fwd Header Length.1 | Fwd Header Length | 0 |
| Subflow Fwd Packets | Total Fwd Packets | 0 |
| Subflow Bwd Packets | Total Backward Packets | 0 |
| Subflow Fwd Bytes | Total Length of Fwd Packets | 1 |
| Avg Fwd Segment Size | Fwd Packet Length Mean | 1 |

Deux autres colonnes correspondent à une autre colonne sur presque toutes les 2 827 876 lignes :

| Retrait facultatif | Elle répète presque | Lignes qui diffèrent |
| --- | --- | ---: |
| Subflow Bwd Bytes | Total Length of Bwd Packets | 146 |
| Avg Bwd Segment Size | Bwd Packet Length Mean | 62 |

`Fwd Header Length` apparaît deux fois dans l'en-tête brut. Pandas nomme la seconde copie `Fwd Header Length.1`. Le script a trouvé 0 ligne où ces deux colonnes diffèrent.

## Colonnes à deux valeurs

Ces colonnes ont deux valeurs distinctes dans au moins un fichier, et pas plus de deux dans aucun fichier. Deux valeurs veulent dire que la colonne change d'un flux à l'autre. Les conserver.

| Colonne | Valeurs distinctes |
| --- | ---: |
| Fwd URG Flags | 2 |
| Fwd PSH Flags | 2 |
| RST Flag Count | 2 |
| SYN Flag Count | 2 |
| ACK Flag Count | 2 |
| PSH Flag Count | 2 |
| URG Flag Count | 2 |
| CWE Flag Count | 2 |
| ECE Flag Count | 2 |
| FIN Flag Count | 2 |

Aucune autre colonne n'a 3 valeurs distinctes ou moins.

## Colonne calculée à partir d'une autre

`Packet Length Variance` devrait être le carré de `Packet Length Std`. Le script compte maintenant les lignes où ce n'est pas le cas (section « Square mismatches » de sa sortie). Ce compte n'a pas encore été relevé sur les fichiers réels, donc la colonne n'est pas dans la liste des colonnes à retirer. Si le compte est proche de 0, l'ajouter à `IRRELEVANT_COLUMNS` dans `build_dataset.py` et à la liste à la fin de cette note.

## Quoi utiliser pour un premier modèle

Retirer les 13 colonnes listées à la fin de cette note. La même liste en marque deux autres comme facultatives. Entraîner sur les caractéristiques qui restent.

## Notes liées

Les descriptions des attaques et le calendrier quotidien sont dans `CIC-IDS-2017-attaques.md`. Les définitions des colonnes sont dans `CIC-IDS-2017-definition-colonnes.md`.

## Colonnes à retirer

Les raisons ci-dessous utilisent les comptes de `analyze_feature_relevance.py` sur les 2 827 876 lignes.

Retirer ces 13 colonnes avant l'entraînement.

| Colonne | Raison |
| --- | --- |
| Bwd PSH Flags | Une seule valeur distincte dans chaque fichier. Cette valeur est 0. |
| Bwd URG Flags | Une seule valeur distincte dans chaque fichier. Cette valeur est 0. |
| Fwd Avg Bytes/Bulk | Une seule valeur distincte dans chaque fichier. Cette valeur est 0. |
| Fwd Avg Packets/Bulk | Une seule valeur distincte dans chaque fichier. Cette valeur est 0. |
| Fwd Avg Bulk Rate | Une seule valeur distincte dans chaque fichier. Cette valeur est 0. |
| Bwd Avg Bytes/Bulk | Une seule valeur distincte dans chaque fichier. Cette valeur est 0. |
| Bwd Avg Packets/Bulk | Une seule valeur distincte dans chaque fichier. Cette valeur est 0. |
| Bwd Avg Bulk Rate | Une seule valeur distincte dans chaque fichier. Cette valeur est 0. |
| Fwd Header Length.1 | Même valeur que `Fwd Header Length` sur chaque ligne (0 ligne diffère). |
| Subflow Fwd Packets | Même valeur que `Total Fwd Packets` sur chaque ligne (0 ligne diffère). |
| Subflow Bwd Packets | Même valeur que `Total Backward Packets` sur chaque ligne (0 ligne diffère). |
| Subflow Fwd Bytes | Même valeur que `Total Length of Fwd Packets`, sauf sur 1 ligne. |
| Avg Fwd Segment Size | Même valeur que `Fwd Packet Length Mean`, sauf sur 1 ligne. |

Ces deux-là sont facultatives. Chacune correspond à une autre colonne sur presque toutes les 2 827 876 lignes.

| Colonne | Raison |
| --- | --- |
| Subflow Bwd Bytes | Même valeur que `Total Length of Bwd Packets`, sauf sur 146 lignes. |
| Avg Bwd Segment Size | Même valeur que `Bwd Packet Length Mean`, sauf sur 62 lignes. |

## Référence

[1] Canadian Institute for Cybersecurity. CICFlowMeter ReadMe, section « List of extracted features and descriptions. » https://github.com/CanadianInstituteForCybersecurity/CICFlowMeter/blob/master/ReadMe.txt
