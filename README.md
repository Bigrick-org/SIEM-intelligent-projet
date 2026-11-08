<a id="english"></a>
[English](#english) · [Français](#français)

# SIEM-intelligent-projet

## Quick start

A script installs what is needed and starts everything: Docker, the dataset, the sensor, the SIEM and its alert flow, a local language model, the classifier, then the dashboard. From the project folder:

| System | Command |
| --- | --- |
| Windows | Double-click `setup.cmd`, or in PowerShell: `powershell -ExecutionPolicy Bypass -File setup.ps1` |
| macOS, Linux | `./setup.sh` |

Allow about an hour, most of it to download the 52 GB of captures (`--without-pcaps` to skip them). Run again, the script does not redo what is already done. The options and the detail of each step are in `SETUP.md`. The dashboard opens at http://localhost:5173; its Settings page (the gear at the bottom of the menu) then checks each part and configures the models.

## Clone the project

```
git clone https://github.com/Bigrick-org/SIEM-intelligent-projet.git

cd SIEM-intelligent-projet
```

## Project layout

| Folder | Contents |
| --- | --- |
| `backend/` | The harness: the API (`main.py`, and `routes/` for incidents, long jobs and reports), the connector that reads the SIEM, the triage, the incidents, the analysts' actions, the language models. |
| `frontend/` | The dashboard (React). |
| `ml/flows/` | The classifier of the CIC-IDS-2017 network flows: cleaning, splitting, training, predictions, results (`model_scores.csv`). |
| `ml/triage/` | The triage classifier: labelling the sensor's alerts, training the model the alert flow uses, and retraining it with the analysts' verdicts. |
| `ml/evaluation/` | Measuring the incidents against the CIC-IDS-2017 labels, and evaluating the language models. |
| `ml/` | What serves all of them (`confusion_matrix.py`). |
| `siem/` | The simulated company: the Suricata sensor, the Wazuh SIEM, the traffic replay. |
| `data/`, `models/` | The data and the trained models, created on each machine (ignored by Git). |
| `Doc/` | The documentation. |

The `ml/` scripts are run from the project folder, as modules: `python -m ml.flows.build_dataset`, not `python ml/flows/build_dataset.py`.

## Set up the Python interpreter

Create `.venv` with Python 3.12, then install the packages from `requirements.txt`. The steps for Windows, macOS and Linux are in `Doc/python-environnement.md`.

To run the project without installing Python or Node.js, or on Linux from a folder cloned on Windows, use Docker: see `Doc/docker.md`.

Once the setup is done, check it by opening a new terminal in VSCode: the prompt must start with `(.venv)`.

## Download the dataset

The data is not in the repository. The `data/` folder is ignored by Git: each member downloads the raw CSV files and generates the cleaned files on their own machine.

1. Open the CIC-IDS-2017 dataset page: https://www.unb.ca/cic/datasets/ids-2017.html
2. Download the `MachineLearningCSV.zip` archive.
3. Extract the eight CSV files into `data/CIC-IDS-2017/`.

The folder must contain:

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

## Run the feature check

From a terminal in VS Code, run:

```
python -m ml.flows.analyze_feature_relevance
```

The script reads each CSV in `data/CIC-IDS-2017`. It prints the number of distinct values of the low-variation columns, and the number of rows that differ in the pairs of columns that look redundant. These counts are laid out in `Doc/CIC-IDS-2017-pertinence-colonnes.md`.

## Build the SQLite logs table

From a terminal in VS Code, run:

```
python -m ml.flows.build_dataset
```

The script reads each CSV in `data/CIC-IDS-2017`. It removes the rows with invalid values (-inf, inf, nan), normalises the labels, removes the columns listed in `Doc/CIC-IDS-2017-pertinence-colonnes.md`, then removes the duplicate rows. It writes the result to the `logs` table of `data/cic_ids_2017.sqlite` and to `data/cic_ids_2017_nettoye.csv`.

The steps and their reasons are in `Doc/nettoyage-et-evaluation.md`.

## Split the data for training

Once the `logs` table is built, run:

```
python -m ml.flows.split_dataset
```

The script prints the number of rows of each class in the training set and in the test set. It writes no file.

A script that trains or evaluates a model gets this same split with `load_train_test()`:

```python
from ml.flows.split_dataset import load_train_test

X_train, X_test, y_train, y_test = load_train_test()
```

## Run the web application

The application has two parts: an API in Python (`backend/`) and an interface in React (`frontend/`). The interface needs [Node.js](https://nodejs.org) 20.19 or newer.

The alerts come from a real SIEM (Wazuh) that receives the replayed CIC-IDS-2017 traffic, and each one goes through triage. Preparing the data and starting this flow is done with Docker: see `Doc/flux-alertes.md`. Without the SIEM, the application shows the alerts already received.

Start the API in a first terminal:

```
uvicorn backend.main:app --reload
```

Start the interface in a second terminal:

```
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The API endpoints are described in `Doc/api.md`.

With Docker, `docker compose up --build` starts the API and the interface together (see `Doc/docker.md`), and `docker compose --profile siem up --build` adds the SIEM and the alert flow (see `Doc/flux-alertes.md`).

The dashboard has six pages:

| Page | Contents |
| --- | --- |
| Dashboard | The management view: six key figures (threat level, open incidents, time to acknowledgement, alerts received, share closed without an analyst, escalated alerts), then the activity hour by hour, the outcome of the alerts, the open incidents by severity, by type and by MITRE ATT&CK tactic, the attacks to handle first, the escalated alerts per hour, the share closed without an analyst per day, the recognised attacks, the team's response, the machines and addresses involved, the state of the system. |
| Incidents | The escalated alerts grouped into incidents, the analysts' work (`Doc/incidents.md`). |
| Alerts | All the alerts, with their filters; an alert's page and its assistant. |
| Detection | What there is to do (recommendations computed from the figures), the detection rules and what they are worth, the filtered noise, the classifier and its evaluation, the incidents, the language models, the analysts' feedback and the retraining (`Doc/flux-alertes.md`). |
| Reports | The reports for management (`Doc/rapports.md`). |
| Activity | The analysts' actions. |
| Settings | At the bottom of the menu. The step-by-step setup (dataset, sensor, SIEM, labelled alerts, classifier, language model, evaluation), of which the API itself does the steps it can do; the model of each tier, local server or Claude API, and the API key, never shown again; the preferences (see `Doc/assistant.md`). |

Clicking an alert opens its page, with an assistant that answers questions about this alert. It uses a language model that runs on the machine, served by LM Studio or Ollama: see `Doc/assistant.md`.

---

<a id="français"></a>
[English](#english) · [Français](#français)

# SIEM-intelligent-projet

## Démarrage rapide

Un script installe ce qu'il faut et démarre tout : Docker, le jeu de données, le capteur, le SIEM et son flux d'alertes, un modèle de langue local, le classifieur, puis le tableau de bord. Depuis le dossier du projet :

| Système | Commande |
| --- | --- |
| Windows | Double-cliquer `setup.cmd`, ou dans PowerShell : `powershell -ExecutionPolicy Bypass -File setup.ps1` |
| macOS, Linux | `./setup.sh` |

Compter une heure, dont la plus grande part pour télécharger les 52 Go de captures (`--without-pcaps` pour s'en passer). Relancé, le script ne refait pas ce qui est fait. Les options et le détail de chaque étape sont dans `SETUP.md`. Le tableau de bord s'ouvre sur http://localhost:5173 ; sa page Réglages (l'engrenage en bas du menu) vérifie ensuite chaque pièce et règle les modèles.

## Cloner le projet

```
git clone https://github.com/Bigrick-org/SIEM-intelligent-projet.git

cd SIEM-intelligent-projet
```

## Organisation du projet

| Dossier | Contenu |
| --- | --- |
| `backend/` | Le harnais : l'API (`main.py`, et `routes/` pour les incidents, les travaux longs et les rapports), le connecteur qui lit le SIEM, le triage, les incidents, les actions des analystes, les modèles de langue. |
| `frontend/` | Le tableau de bord (React). |
| `ml/flows/` | Le classifieur des flux réseau de CIC-IDS-2017 : nettoyage, découpage, entraînement, prédictions, résultats (`model_scores.csv`). |
| `ml/triage/` | Le classifieur du triage : l'étiquetage des alertes du capteur, l'entraînement du modèle qu'utilise le flux, et son réentraînement avec les verdicts des analystes. |
| `ml/evaluation/` | La mesure des incidents sur les étiquettes de CIC-IDS-2017, et l'évaluation des modèles de langue. |
| `ml/` | Ce qui sert à tous (`confusion_matrix.py`). |
| `siem/` | L'entreprise simulée : le capteur Suricata, le SIEM Wazuh, le rejeu du trafic. |
| `data/`, `models/` | Les données et les modèles entraînés, créés sur chaque machine (ignorés par Git). |
| `Doc/` | La documentation. |

Les scripts de `ml/` se lancent depuis le dossier du projet, comme des modules : `python -m ml.flows.build_dataset`, et non `python ml/flows/build_dataset.py`.

## Configurer l'interpréteur Python

Créer `.venv` avec Python 3.12, puis installer les paquets de `requirements.txt`. Les étapes pour Windows, macOS et Linux sont dans `Doc/python-environnement.md`.

Pour lancer le projet sans installer Python ni Node.js, ou sous Linux depuis un dossier cloné sous Windows, utiliser Docker : voir `Doc/docker.md`.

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
python -m ml.flows.analyze_feature_relevance
```

Le script lit chaque CSV de `data/CIC-IDS-2017`. Il affiche le nombre de valeurs distinctes des colonnes à faible variation, et le nombre de lignes qui diffèrent dans les paires de colonnes qui semblent redondantes. Ces comptes sont exposés dans `Doc/CIC-IDS-2017-pertinence-colonnes.md`.

## Construire la table de logs SQLite

Depuis un terminal dans VS Code, exécuter :

```
python -m ml.flows.build_dataset
```

Le script lit chaque CSV de `data/CIC-IDS-2017`. Il retire les lignes qui ont des valeurs invalides (-inf, inf, nan), normalise les étiquettes, retire les colonnes listées dans `Doc/CIC-IDS-2017-pertinence-colonnes.md`, puis retire les lignes en double. Il écrit le résultat dans la table `logs` de `data/cic_ids_2017.sqlite` et dans `data/cic_ids_2017_nettoye.csv`.

Les étapes et leurs raisons sont dans `Doc/nettoyage-et-evaluation.md`.

## Découper les données pour l'entraînement

Une fois la table `logs` construite, exécuter :

```
python -m ml.flows.split_dataset
```

Le script affiche le nombre de lignes de chaque classe dans l'ensemble d'entraînement et dans l'ensemble de test. Il n'écrit aucun fichier.

Un script qui entraîne ou évalue un modèle obtient ce même découpage avec `load_train_test()` :

```python
from ml.flows.split_dataset import load_train_test

X_train, X_test, y_train, y_test = load_train_test()
```

## Lancer l'application web

L'application a deux parties : une API en Python (`backend/`) et une interface en React (`frontend/`). L'interface a besoin de [Node.js](https://nodejs.org) 20.19 ou plus récent.

Les alertes viennent d'un vrai SIEM (Wazuh) qui reçoit le trafic rejoué de CIC-IDS-2017, et chacune passe par le triage. Préparer les données et lancer ce flux se fait avec Docker : voir `Doc/flux-alertes.md`. Sans le SIEM, l'application affiche les alertes déjà reçues.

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

Avec Docker, `docker compose up --build` lance l'API et l'interface ensemble (voir `Doc/docker.md`), et `docker compose --profile siem up --build` y ajoute le SIEM et le flux d'alertes (voir `Doc/flux-alertes.md`).

Le tableau de bord a six pages :

| Page | Contenu |
| --- | --- |
| Tableau de bord | La vue de la direction : six chiffres clés (niveau de menace, incidents ouverts, délai de prise en charge, alertes reçues, part fermée sans analyste, alertes transmises), puis l'activité heure par heure, l'issue des alertes, les incidents ouverts par gravité, par type et par tactique MITRE ATT&CK, les attaques à traiter en premier, les alertes transmises par heure, la part fermée sans analyste par jour, les attaques reconnues, la réponse de l'équipe, les machines et adresses en cause, l'état du système. |
| Incidents | Les alertes transmises regroupées en incidents, le travail des analystes (`Doc/incidents.md`). |
| Alertes | Toutes les alertes, avec leurs filtres ; la page d'une alerte et son assistant. |
| Détection | Ce qu'il y a à faire (recommandations calculées sur les chiffres), les règles de détection et ce qu'elles valent, le bruit filtré, le classifieur et son évaluation, les incidents, les modèles de langue, le retour des analystes et le réentraînement (`Doc/flux-alertes.md`). |
| Rapports | Les rapports pour la direction (`Doc/rapports.md`). |
| Journal | Les actions des analystes. |
| Réglages | En bas du menu. La mise en place pas à pas (jeu de données, capteur, SIEM, alertes étiquetées, classifieur, modèle de langue, évaluation), dont l'API fait elle-même les étapes qu'elle peut faire ; le modèle de chaque étage, serveur local ou API Claude, et la clé de l'API, jamais réaffichée ; les préférences (voir `Doc/assistant.md`). |

Un clic sur une alerte ouvre sa page, avec un assistant qui répond sur cette alerte. Il utilise un modèle de langue qui tourne sur la machine, servi par LM Studio ou Ollama : voir `Doc/assistant.md`.
