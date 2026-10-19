<a id="english"></a>
[English](#english) · [Français](#français)

# Are all 78 CIC-IDS-2017 columns useful for training?

No. Constant features, and those that repeat other features, are irrelevant. A model cannot learn anything from a constant column, and a duplicate brings no new information.

The counts below are the result of `analyze_feature_relevance.py` run on each CSV file in `data/CIC-IDS-2017`. The script strips the spaces from the column names, then removes the rows that contain an infinite value or a missing value, as `build_dataset.py` does. The table counts the rows that remain in each file. The raw files contain 2 830 743 rows in total. `Label` is the target, so it is not part of the 78 features.

| File | Rows |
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

A distinct value count is the number of different non-missing values in a file. The number shown is the largest of these counts among the eight files. The script prints every column whose count is 3 or less, except `Label`.

A "rows that differ" count is the number of rows where the two named columns are not equal, summed over the eight files. The script compares only the pairs in `EQUAL_PAIRS`. These pairs were chosen in the script because the two names describe the same kind of measurement [1], or because the file header repeats a name.

## Single-value columns

These eight columns have a single distinct value in each file. Reading these columns shows that the value is 0 in each file. Remove them before training.

| Column | Distinct values | Value |
| --- | ---: | ---: |
| Bwd PSH Flags | 1 | 0 |
| Bwd URG Flags | 1 | 0 |
| Fwd Avg Bytes/Bulk | 1 | 0 |
| Fwd Avg Packets/Bulk | 1 | 0 |
| Fwd Avg Bulk Rate | 1 | 0 |
| Bwd Avg Bytes/Bulk | 1 | 0 |
| Bwd Avg Packets/Bulk | 1 | 0 |
| Bwd Avg Bulk Rate | 1 | 0 |

## Columns that repeat another column

Remove the copy and keep the column whose name is the clearest.

| To remove | It repeats | Rows that differ |
| --- | --- | ---: |
| Fwd Header Length.1 | Fwd Header Length | 0 |
| Subflow Fwd Packets | Total Fwd Packets | 0 |
| Subflow Bwd Packets | Total Backward Packets | 0 |
| Subflow Fwd Bytes | Total Length of Fwd Packets | 1 |
| Avg Fwd Segment Size | Fwd Packet Length Mean | 1 |

Two other columns match another column on almost all of the 2 827 876 rows:

| Optional removal | It almost repeats | Rows that differ |
| --- | --- | ---: |
| Subflow Bwd Bytes | Total Length of Bwd Packets | 146 |
| Avg Bwd Segment Size | Bwd Packet Length Mean | 62 |

`Fwd Header Length` appears twice in the raw header. Pandas names the second copy `Fwd Header Length.1`. The script found 0 rows where these two columns differ.

## Two-value columns

These columns have two distinct values in at least one file, and no more than two in any file. Two values mean that the column changes from one flow to another. Keep them.

| Column | Distinct values |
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

No other column has 3 distinct values or fewer.

## Column computed from another

`Packet Length Variance` should be the square of `Packet Length Std`. The script now counts the rows where this is not the case ("Square mismatches" section of its output). This count has not yet been recorded on the real files, so the column is not in the list of columns to remove. If the count is close to 0, add it to `IRRELEVANT_COLUMNS` in `build_dataset.py` and to the list at the end of this note.

## What to use for a first model

Remove the 13 columns listed at the end of this note. The same list marks two others as optional. Train on the remaining features.

## Related notes

The attack descriptions and the daily schedule are in `CIC-IDS-2017-attaques.md`. The column definitions are in `CIC-IDS-2017-definition-colonnes.md`.

## Columns to remove

The reasons below use the counts from `analyze_feature_relevance.py` on the 2 827 876 rows.

Remove these 13 columns before training.

| Column | Reason |
| --- | --- |
| Bwd PSH Flags | A single distinct value in each file. This value is 0. |
| Bwd URG Flags | A single distinct value in each file. This value is 0. |
| Fwd Avg Bytes/Bulk | A single distinct value in each file. This value is 0. |
| Fwd Avg Packets/Bulk | A single distinct value in each file. This value is 0. |
| Fwd Avg Bulk Rate | A single distinct value in each file. This value is 0. |
| Bwd Avg Bytes/Bulk | A single distinct value in each file. This value is 0. |
| Bwd Avg Packets/Bulk | A single distinct value in each file. This value is 0. |
| Bwd Avg Bulk Rate | A single distinct value in each file. This value is 0. |
| Fwd Header Length.1 | Same value as `Fwd Header Length` on every row (0 rows differ). |
| Subflow Fwd Packets | Same value as `Total Fwd Packets` on every row (0 rows differ). |
| Subflow Bwd Packets | Same value as `Total Backward Packets` on every row (0 rows differ). |
| Subflow Fwd Bytes | Same value as `Total Length of Fwd Packets`, except on 1 row. |
| Avg Fwd Segment Size | Same value as `Fwd Packet Length Mean`, except on 1 row. |

These two are optional. Each matches another column on almost all of the 2 827 876 rows.

| Column | Reason |
| --- | --- |
| Subflow Bwd Bytes | Same value as `Total Length of Bwd Packets`, except on 146 rows. |
| Avg Bwd Segment Size | Same value as `Bwd Packet Length Mean`, except on 62 rows. |

## Reference

[1] Canadian Institute for Cybersecurity. CICFlowMeter ReadMe, section "List of extracted features and descriptions." https://github.com/CanadianInstituteForCybersecurity/CICFlowMeter/blob/master/ReadMe.txt

---

<a id="français"></a>
[English](#english) · [Français](#français)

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
