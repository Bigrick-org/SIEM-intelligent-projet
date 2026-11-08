<a id="english"></a>
[English](#english) · [Français](#français)

# Data cleaning and model evaluation

This note describes what `build_dataset.py` does, what `split_dataset.py` does, and how to compare the models. Choices marked "to be confirmed" are proposals: the team must validate them.

## Cleaning steps

`build_dataset.py` applies these steps in this order.

| Step | What is done | Reason |
| --- | --- | --- |
| 1 | Read the eight CSV files in `data/CIC-IDS-2017` and strip the spaces around the column names. | The raw headers start with a space. |
| 2 | Remove the rows that contain `inf`, `-inf` or a missing value. | SQLite does not store infinity, and scikit-learn rejects these values. |
| 3 | Normalize `Label`: strip the spaces, and replace the unreadable character in the Web Attack labels with a hyphen. | The raw files contain `Web Attack � Brute Force`. The label becomes `Web Attack - Brute Force`. |
| 4 | Remove the 13 columns listed in `CIC-IDS-2017-pertinence-colonnes.md`. | They are constant or repeat another column. |
| 5 | Remove duplicate rows. | Two identical rows can end up one in the training set and the other in the test set. The model is then evaluated on rows it has already seen, and the score is too high. |

The script prints the number of rows removed at steps 2 and 5, then the number of rows per label.

## Training and test split

`split_dataset.py` provides `load_train_test()`. Any script that trains or evaluates a model must go through this function, so that all members compare their models on the same rows.

```python
from ml.flows.split_dataset import load_train_test

X_train, X_test, y_train, y_test = load_train_test()
```

- **Proportion**: 80 % training, 20 % test.
- **Stratified split**: each class keeps the same share in both sets. Without this, a class of 11 rows such as Heartbleed can be absent from the test set.
- **Fixed seed** (`RANDOM_STATE = 42`): the split is the same on every run and on every machine.

## `Destination Port` is not a feature

`Destination Port` stays in the `logs` table, because an analyst needs it to read an alert. `load_train_test()` removes it from the features given to the model.

With this column, a model can learn "port 21 = FTP-Patator" instead of learning the behaviour of the flow. It gets a good score on this dataset, then fails on another network or if the attack targets another port.

The list of columns hidden from the model is `NON_FEATURE_COLUMNS` in `split_dataset.py`.

## Classes and metrics (to be confirmed)

The dataset is very imbalanced: BENIGN represents about 80 % of the rows, and three classes have fewer than 40 rows (Heartbleed, Web Attack - Sql Injection, Infiltration). The counts are in `CIC-IDS-2017-attaques.md`.

Proposal:

- **Keep the 15 classes** in the `logs` table. Any grouping is done at training time, not in the data.
- **Do not use accuracy alone.** A model that always answers BENIGN gets about 80 %.
- **Report the recall, precision and F1 of each class**, plus the macro F1 (mean of the F1 scores, all classes having the same weight). `sklearn.metrics.classification_report` gives these values.
- **Flag the classes with fewer than 40 rows** in the results: their score rests on fewer than 10 test rows and varies a lot.

## Results of the flow detector

`train_threat_detection.py` on the table without duplicates (2 520 798 flows, 504 160 in the test set), with the split from `split_logs()`, balanced weights and 200 rounds for each boosting. The scores are in `ml/flows/model_scores.csv`; the original version, measured before the duplicates were removed (macro F1 0,90, too high), is kept in `ml/flows/backup/`.

| Model | Macro F1 | Attacks flagged | BENIGN flows flagged | Bot (precision / recall) | Web brute force (F1) | XSS (F1) |
| --- | --- | --- | --- | --- | --- | --- |
| XGBoost (selected) | 0,92 | 99,99 % | 0,11 % | 0,68 / 0,98 | 0,79 | 0,47 |
| HistGradientBoosting, `l2_regularization=1` | 0,89 | 99,99 % | 0,17 % | 0,66 / 0,98 | 0,76 | 0,45 |
| HistGradientBoosting as is (early stopping at 51 rounds) | 0,88 | 99,98 % | 0,20 % | 0,62 / 0,97 | 0,72 | 0,47 |
| Random Forest (100 trees, depth 20) | 0,84 | – | – | 0,20 / 0,98 | 0,75 | 0,46 |
| CatBoost, 300 rounds | 0,67 | 99,95 % | 1,40 % | 0,11 / 1,00 | 0,65 | 0,25 |
| LightGBM | 0,20 | 98,92 % | 82,81 % | 0,02 / 0,25 | 0,05 | 0,15 |

- **Why XGBoost**: with balanced weights, a rare attack weighs up to 15 000 times a BENIGN flow, and a boosting without l2 regularization diverges after about fifty rounds. `HistGradientBoostingClassifier` as is goes from 0,86 at 50 rounds to 0,16 at 200 (early stopping, on by default above 10 000 rows, hid this by stopping at 51); LightGBM diverges the same way. XGBoost regularizes by default (`reg_lambda=1`) and does better than regularized HistGradientBoosting on every weak class. Labels reach it through `LabelledXGBClassifier`, which converts them to numbers for training and returns them as names at prediction.
- **XSS and web brute force** (F1 0,47 and 0,79): the model confuses them with each other, in both directions, whatever the library. No flow has exactly the same values under both labels, but the flow statistics do not separate them. Counted as a single "web attack" class, F1 0,985.
- **SQL injection**: 21 flows, 4 of them in the test set. One flow more or less moves the F1 by about 0,25: this score cannot be measured with this split.
- **Bot** (precision 0,68, recall 0,98): most BENIGN flows taken for Bot go to port 8080, the port of the bot's command server. They may be bot flows that the labelling missed; the CSV files used do not have the addresses to check this.
- **`Destination Port`**: `train_threat_detection.py` does not go through `load_train_test()` and keeps this column among the features. Without it, with HistGradientBoosting, the macro F1 drops from 0,88 to 0,79 (Bot precision 0,39, XSS F1 0,28). To be decided by the team.
- **Memory**: `main()` rises to about 7 GB, the whole table in memory (chunked reading included). See "La mémoire sous Windows" in `Doc/docker.md`.

## Known limits of the dataset

Engelen, Rimmer and Joosen [1] showed that the published CIC-IDS-2017 CSV files contain labelling errors and flow construction errors. This project uses the published CSV files as they are. To be mentioned in the report as a limit.

A random split places flows from the same attack, at the same time, in the training set and in the test set. The scores obtained are therefore optimistic compared with an attack never seen before.

## Reference

[1] G. Engelen, V. Rimmer and W. Joosen. "Troubleshooting an Intrusion Detection Dataset: the CICIDS2017 Case Study." IEEE Security and Privacy Workshops (SPW), 2021.

---

<a id="français"></a>
[English](#english) · [Français](#français)

# Nettoyage des données et évaluation des modèles

Cette note décrit ce que fait `build_dataset.py`, ce que fait `split_dataset.py`, et comment comparer les modèles. Les choix marqués « à confirmer » sont des propositions : l'équipe doit les valider.

## Étapes du nettoyage

`build_dataset.py` applique ces étapes dans cet ordre.

| Étape | Ce qui est fait | Raison |
| --- | --- | --- |
| 1 | Lire les huit CSV de `data/CIC-IDS-2017` et retirer les espaces autour des noms de colonnes. | Les en-têtes bruts commencent par un espace. |
| 2 | Retirer les lignes qui contiennent `inf`, `-inf` ou une valeur manquante. | SQLite ne stocke pas l'infini, et scikit-learn refuse ces valeurs. |
| 3 | Normaliser `Label` : retirer les espaces, et remplacer le caractère illisible des étiquettes Web Attack par un trait d'union. | Les fichiers bruts contiennent `Web Attack � Brute Force`. L'étiquette devient `Web Attack - Brute Force`. |
| 4 | Retirer les 13 colonnes listées dans `CIC-IDS-2017-pertinence-colonnes.md`. | Elles sont constantes ou répètent une autre colonne. |
| 5 | Retirer les lignes en double. | Deux lignes identiques peuvent se retrouver l'une dans l'entraînement et l'autre dans le test. Le modèle est alors évalué sur des lignes qu'il a déjà vues, et le score est trop élevé. |

Le script affiche le nombre de lignes retirées aux étapes 2 et 5, puis le nombre de lignes par étiquette.

## Découpage entraînement et test

`split_dataset.py` fournit `load_train_test()`. Tout script qui entraîne ou évalue un modèle doit passer par cette fonction, pour que tous les membres comparent leurs modèles sur les mêmes lignes.

```python
from ml.flows.split_dataset import load_train_test

X_train, X_test, y_train, y_test = load_train_test()
```

- **Proportion** : 80 % entraînement, 20 % test.
- **Découpage stratifié** : chaque classe garde la même part dans les deux ensembles. Sans cela, une classe de 11 lignes comme Heartbleed peut être absente du test.
- **Graine fixe** (`RANDOM_STATE = 42`) : le découpage est le même à chaque exécution et sur chaque machine.

## `Destination Port` n'est pas une caractéristique

`Destination Port` reste dans la table `logs`, parce qu'un analyste en a besoin pour lire une alerte. `load_train_test()` la retire des caractéristiques données au modèle.

Avec cette colonne, un modèle peut apprendre « port 21 = FTP-Patator » au lieu d'apprendre le comportement du flux. Il obtient un bon score sur ce jeu de données, puis échoue sur un autre réseau ou si l'attaque vise un autre port.

La liste des colonnes cachées au modèle est `NON_FEATURE_COLUMNS` dans `split_dataset.py`.

## Classes et mesures (à confirmer)

Le jeu de données est très déséquilibré : BENIGN représente environ 80 % des lignes, et trois classes ont moins de 40 lignes (Heartbleed, Web Attack - Sql Injection, Infiltration). Les comptes sont dans `CIC-IDS-2017-attaques.md`.

Proposition :

- **Garder les 15 classes** dans la table `logs`. Un regroupement se fait au moment de l'entraînement, pas dans les données.
- **Ne pas utiliser l'exactitude (accuracy) seule.** Un modèle qui répond toujours BENIGN obtient environ 80 %.
- **Rapporter le rappel, la précision et le F1 de chaque classe**, plus le F1 macro (moyenne des F1, toutes les classes ayant le même poids). `sklearn.metrics.classification_report` donne ces valeurs.
- **Signaler les classes de moins de 40 lignes** dans les résultats : leur score repose sur moins de 10 lignes de test et varie beaucoup.

## Résultats du détecteur de flux

`train_threat_detection.py` sur la table sans doublons (2 520 798 flux, 504 160 de test), avec le découpage de `split_logs()`, les poids équilibrés et 200 tours pour chaque boosting. Les scores sont dans `ml/flows/model_scores.csv` ; la version d'origine, mesurée avant le retrait des doublons (F1 macro 0,90, trop élevé), est gardée dans `ml/flows/backup/`.

| Modèle | F1 macro | Attaques signalées | Flux BENIGN signalés | Bot (précision / rappel) | Force brute web (F1) | XSS (F1) |
| --- | --- | --- | --- | --- | --- | --- |
| XGBoost (retenu) | 0,92 | 99,99 % | 0,11 % | 0,68 / 0,98 | 0,79 | 0,47 |
| HistGradientBoosting, `l2_regularization=1` | 0,89 | 99,99 % | 0,17 % | 0,66 / 0,98 | 0,76 | 0,45 |
| HistGradientBoosting tel quel (arrêt anticipé à 51 tours) | 0,88 | 99,98 % | 0,20 % | 0,62 / 0,97 | 0,72 | 0,47 |
| Random Forest (100 arbres, profondeur 20) | 0,84 | – | – | 0,20 / 0,98 | 0,75 | 0,46 |
| CatBoost, 300 tours | 0,67 | 99,95 % | 1,40 % | 0,11 / 1,00 | 0,65 | 0,25 |
| LightGBM | 0,20 | 98,92 % | 82,81 % | 0,02 / 0,25 | 0,05 | 0,15 |

- **Pourquoi XGBoost** : avec les poids équilibrés, une attaque rare pèse jusqu'à 15 000 fois un flux BENIGN, et un boosting sans régularisation l2 diverge après une cinquantaine de tours. `HistGradientBoostingClassifier` tel quel passe de 0,86 à 50 tours à 0,16 à 200 (l'arrêt anticipé, actif par défaut au-delà de 10 000 lignes, le cachait en s'arrêtant à 51) ; LightGBM diverge de même. XGBoost régularise par défaut (`reg_lambda=1`) et fait mieux que HistGradientBoosting régularisé sur chaque classe faible. Les étiquettes lui passent par `LabelledXGBClassifier`, qui les traduit en nombres à l'entraînement et les rend en noms à la prédiction.
- **XSS et force brute web** (F1 0,47 et 0,79) : le modèle les confond entre eux, dans les deux sens, quelle que soit la bibliothèque. Aucun flux n'a exactement les mêmes valeurs sous les deux étiquettes, mais les statistiques de flux ne les séparent pas. Comptées comme une seule classe « attaque web », F1 0,985.
- **Injection SQL** : 21 flux, dont 4 de test. Un flux de plus ou de moins déplace le F1 d'environ 0,25 : ce score ne se mesure pas avec ce découpage.
- **Bot** (précision 0,68, rappel 0,98) : la plupart des flux BENIGN pris pour Bot vont au port 8080, celui du serveur de commande du bot. Ce sont peut-être des flux du bot que l'étiquetage a manqués ; les CSV utilisés n'ont pas les adresses pour le vérifier.
- **`Destination Port`** : `train_threat_detection.py` ne passe pas par `load_train_test()` et garde cette colonne parmi les caractéristiques. Sans elle, avec HistGradientBoosting, le F1 macro tombe de 0,88 à 0,79 (précision de Bot 0,39, F1 de XSS 0,28). À trancher par l'équipe.
- **Mémoire** : `main()` monte à environ 7 Go, la table entière en mémoire (lecture par morceaux comprise). Voir « La mémoire sous Windows » dans `Doc/docker.md`.

## Limites connues du jeu de données

Engelen, Rimmer et Joosen [1] ont montré que les CSV publiés de CIC-IDS-2017 contiennent des erreurs d'étiquetage et des erreurs de construction des flux. Ce projet utilise les CSV publiés tels quels. À mentionner dans le rapport comme limite.

Un découpage aléatoire place des flux de la même attaque, au même moment, dans l'entraînement et dans le test. Les scores obtenus sont donc optimistes par rapport à une attaque jamais vue.

## Référence

[1] G. Engelen, V. Rimmer et W. Joosen. « Troubleshooting an Intrusion Detection Dataset: the CICIDS2017 Case Study. » IEEE Security and Privacy Workshops (SPW), 2021.
