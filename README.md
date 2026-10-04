# SIEM-intelligent-projet

## Cloner le projet

```
git clone https://github.com/Bigrick-org/SIEM-intelligent-projet.git

cd SIEM-intelligent-projet
```

## Configurer l'interpréteur Python

Créer `.venv` avec Python 3.12, puis installer les paquets de `requirements.txt`. Les étapes sont dans `Doc/python-environnement.md`.

Une fois la configuration terminée, la vérifier en ouvrant dans VSCode un nouveau terminal : le curseur doit contenir au début `(.venv)`.

## Télécharger le jeu de données

Les données ne sont pas dans le dépôt. Le dossier `data/` est ignoré par Git : chaque membre télécharge les CSV bruts et génère les fichiers nettoyés sur sa machine.

1. Ouvrir la page du jeu de données CIC-IDS-2017 : https://www.unb.ca/cic/datasets/ids-2017.html
2. Télécharger l'archive `MachineLearningCSV.zip`.
3. Extraire les huit fichiers CSV dans `data/CIC-IDS-2017/`.

Le dossier doit contenir :

```
data/CIC-IDS-2017/
    Monday-WorkingHours.pcap_ISCX.csv
    Tuesday-WorkingHours.pcap_ISCX.csv
    Wednesday-workingHours.pcap_ISCX.csv
    Thursday-WorkingHours-Morning-WebAttacks.pcap_ISCX.csv
    Thursday-WorkingHours-Afternoon-Infilteration.pcap_ISCX.csv
    Friday-WorkingHours-Morning.pcap_ISCX.csv
    Friday-WorkingHours-Afternoon-PortScan.pcap_ISCX.csv
    Friday-WorkingHours-Afternoon-DDos.pcap_ISCX.csv
```

## Lancer la vérification des caractéristiques

Depuis un terminal dans VS Code, exécuter :

```
python analyze_feature_relevance.py
```

Le script lit chaque CSV de `data/CIC-IDS-2017`. Il affiche le nombre de valeurs distinctes des colonnes à faible variation, et le nombre de lignes qui diffèrent dans les paires de colonnes qui semblent redondantes. Ces comptes sont exposés dans `Doc/CIC-IDS-2017-pertinence-colonnes.md`.

## Construire la table de logs SQLite

Depuis un terminal dans VS Code, exécuter :

```
python build_dataset.py
```

Le script lit chaque CSV de `data/CIC-IDS-2017`. Il retire les lignes qui ont des valeurs invalides (-inf, inf, nan). Ensuite il retire les colonnes listées dans `Doc/CIC-IDS-2017-pertinence-colonnes.md` et écrit chaque ligne dans la table `logs` de `data/cic_ids_2017.sqlite` et dans `data/cic_ids_2017_nettoye.csv`.

## Lancer l'application web

L'application a deux parties : une API en Python (`backend/`) et une interface en React (`frontend/`). L'interface a besoin de [Node.js](https://nodejs.org) 20.19 ou plus récent.

Le détecteur n'existe pas encore. Pour avoir des alertes à afficher, remplir la table avec des alertes d'exemple (une seule fois) :

```
python -m backend.seed_alerts
```

Lancer l'API dans un premier terminal :

```
uvicorn backend.main:app --reload
```

Lancer l'interface dans un second terminal :

```
cd frontend
npm install
npm run dev
```

Ouvrir http://localhost:5173. Les points d'accès de l'API sont décrits dans `Doc/api.md`.
Le script lit chaque CSV de `data/CIC-IDS-2017`. Il retire les lignes qui ont des valeurs invalides (-inf, inf, nan), normalise les étiquettes, retire les colonnes listées dans `Doc/CIC-IDS-2017-pertinence-colonnes.md`, puis retire les lignes en double. Il écrit le résultat dans la table `logs` de `data/cic_ids_2017.sqlite` et dans `data/cic_ids_2017_nettoye.csv`.

Les étapes et leurs raisons sont dans `Doc/nettoyage-et-evaluation.md`.

## Découper les données pour l'entraînement

Une fois la table `logs` construite, exécuter :

```
python split_dataset.py
```

Le script affiche le nombre de lignes de chaque classe dans l'ensemble d'entraînement et dans l'ensemble de test. Il n'écrit aucun fichier.

Un script qui entraîne ou évalue un modèle obtient ce même découpage avec `load_train_test()` :

```python
from split_dataset import load_train_test

X_train, X_test, y_train, y_test = load_train_test()
```
