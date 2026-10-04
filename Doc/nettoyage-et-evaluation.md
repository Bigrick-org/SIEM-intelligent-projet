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
from split_dataset import load_train_test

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

## Limites connues du jeu de données

Engelen, Rimmer et Joosen [1] ont montré que les CSV publiés de CIC-IDS-2017 contiennent des erreurs d'étiquetage et des erreurs de construction des flux. Ce projet utilise les CSV publiés tels quels. À mentionner dans le rapport comme limite.

Un découpage aléatoire place des flux de la même attaque, au même moment, dans l'entraînement et dans le test. Les scores obtenus sont donc optimistes par rapport à une attaque jamais vue.

## Référence

[1] G. Engelen, V. Rimmer et W. Joosen. « Troubleshooting an Intrusion Detection Dataset: the CICIDS2017 Case Study. » IEEE Security and Privacy Workshops (SPW), 2021.
