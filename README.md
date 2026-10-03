# SIEM-intelligent-projet

## Cloner le projet

```
git clone https://github.com/Bigrick-org/SIEM-intelligent-projet.git

cd SIEM-intelligent-projet
```

## Configurer l'interpréteur Python

Créer `.venv` avec Python 3.12. Les étapes sont dans `doc/python-environnement.md`.

Une fois la configuration terminée, la vérifier en ouvrant dans VSCode un nouveau terminal : le curseur doit contenir au début `(.venv)`.

## Lancer la vérification des caractéristiques

Depuis un terminal dans VS Code, exécuter :

```
python analyze_feature_relevance.py
```

Le script lit chaque CSV de `data/CIC-IDS-2017`. Il affiche le nombre de valeurs distinctes des colonnes à faible variation, et le nombre de lignes qui diffèrent dans les paires de colonnes qui semblent redondantes. Ces comptes sont exposés dans `doc/CIC-IDS-2017-pertinence-colonnes.md`.

## Construire la table de logs SQLite

Depuis un terminal dans VS Code, exécuter :

```
python read_csv.py
```

Le script lit chaque CSV de `data/CIC-IDS-2017`. Il retire les lignes qui ont des valeurs invalides (-inf, inf,nan). Ensuite il retire les colonnes listées dans `doc/CIC-IDS-2017-pertinence-colonnes.md` et écrit chaque ligne dans la table `logs` de `data/cic_ids_2017.sqlite` et dans `data/cic_ids_2017.csv`.
