<a id="english"></a>
[English](#english) · [Français](#français)

# Running the project with Docker

Docker runs the application in Linux containers, on Windows, macOS or Linux. There is no need to install Python, Node.js or the project's packages on the machine, and no need to clone the project a second time in WSL: the containers use the project folder as it is.

Two files describe the containers:

- `Dockerfile`: the Python 3.12 image with the packages from `requirements.txt`. It serves for the API and for the data and model scripts.
- `compose.yaml`: the application's two containers, `api` (FastAPI, port 8000) and `web` (the React interface, port 5173). It also describes the simulated company (Suricata, Wazuh, the replay), which only starts with the `siem` profile (see `Doc/flux-alertes.md`).

## Install Docker

| System | Install |
| --- | --- |
| Windows | [Docker Desktop](https://www.docker.com/products/docker-desktop/), with the WSL 2 engine (default choice) |
| macOS | [Docker Desktop](https://www.docker.com/products/docker-desktop/) |
| Linux | Docker Engine and the Compose plugin: https://docs.docker.com/engine/install/ |

On Windows and macOS, Docker Desktop must be open for the `docker` commands to work.

## Run the application

From the project folder:

```
docker compose up --build
```

The first run downloads the images and installs the packages: it takes a few minutes. The next ones start in a few seconds.

Open http://localhost:5173.

The first time, the alerts table is empty. The alerts come from the simulated SIEM, started with the `siem` profile:

```
docker compose --profile siem up --build
```

This profile adds Suricata, Wazuh and the replay of the CIC-IDS-2017 traffic. The data is prepared first, once: see `Doc/flux-alertes.md`.

A change to a file in `backend/` or `frontend/` is picked up without restarting the containers, as with `uvicorn --reload` and `npm run dev`.

`Ctrl+C` stops the application. To run it in the background, add `-d` (`docker compose up --build -d`), then stop it with:

```
docker compose down
```

## Run the Python scripts

The `api` container also holds the scripts' packages. A command run with `docker compose run --rm api` executes on Linux, in the project folder:

```
docker compose run --rm api python -m ml.flows.build_dataset
docker compose run --rm api python -m ml.flows.split_dataset
docker compose run --rm api python -m ml.flows.train_threat_detection
```

The files read and written are those of the project folder on the machine: `data/` and `models/`. The confusion matrix is saved to `models/confusion_matrix.png`; it does not open in a window, because a container has no screen.

The scripts that read the alerts database are run in the running `api` container, with `exec` rather than `run`: the database is in its volume, and the language models are those the API uses.

```
docker compose exec api python -m ml.evaluation.evaluate_incidents
docker compose exec api python -m ml.evaluation.evaluate_llm
docker compose exec api python -m ml.triage.retrain
```

In Git Bash on Windows, a Linux path passed to a command (`ALERTS_DB=/var/lib/harness/…`) is rewritten as a Windows path (`C:/Program Files/Git/var/lib/harness/…`) before it reaches Docker. The container then receives a relative path, and creates a new database in the project folder. The `MSYS_NO_PATHCONV=1` prefix prevents this rewriting; PowerShell rewrites nothing.

Building the logs table needs a lot of memory. If the script stops without a message, give the containers more memory: on Windows in `.wslconfig` (see "Memory on Windows"), on macOS in Docker Desktop (**Settings → Resources**).

## After a change to `requirements.txt`

The image holds the packages installed when it was built. After a change to `requirements.txt`, rebuild it:

```
docker compose build api
```

For the interface, `npm install` runs at each start of the `web` container, so a change to `frontend/package.json` is picked up at the next `docker compose up`.

## Memory on Windows

On Windows, the containers run in the WSL 2 virtual machine. Without a limit, it takes up to half of the RAM and keeps it: Windows can then run out of memory for LM Studio, which can no longer load a model (see `Doc/assistant.md`). The limit is set in the `.wslconfig` file of the user's folder (`C:\Users\<nom>\.wslconfig`):

```
[wsl2]
memory=10GB
```

Then stop the virtual machine and restart the containers:

```
wsl --shutdown
docker compose --profile siem up -d
```

The SIEM, the harness and the dashboard use about 6 GB of it. To build the logs table, raise the limit for the duration of the script, with LM Studio closed.

## What to know

- **The alerts database is in a Docker volume** (`harness-data`, mounted at `/var/lib/harness` in the `api` container), not in the project folder. It holds the alerts received from the SIEM and what the analysts did with them. A Windows or macOS folder mounted in a container is slow for a database, and the machine's programs do not see its locks: a program on the machine that opened it while the API was writing could make it unreadable ("database disk image is malformed"). To read it, go through the container: `docker compose exec api python …`. To try something on a copy, `ALERTS_DB` gives the API another file.

- The `web` container keeps its Node.js packages in a Docker volume (`web-node-modules`), separate from `frontend/node_modules`. Those of Windows or macOS do not work on Linux, and those of the container do not replace those of the machine.
- A Windows or macOS folder mounted in a container does not report its changes. The two containers therefore check the files at a regular interval (`WATCHFILES_FORCE_POLLING` and `USE_POLLING` in `compose.yaml`).
- To start from scratch (Node.js packages reinstalled, image rebuilt, alerts database emptied): careful, `--volumes` also erases what the analysts did with the alerts, which is not in the SIEM.

```
docker compose down --volumes
docker compose up --build
```

---

<a id="français"></a>
[English](#english) · [Français](#français)

# Lancer le projet avec Docker

Docker lance l'application dans des conteneurs Linux, sur Windows, macOS ou Linux. Il n'y a pas besoin d'installer Python, Node.js ni les paquets du projet sur la machine, et pas besoin de cloner le projet une deuxième fois dans WSL : les conteneurs utilisent le dossier du projet tel qu'il est.

Deux fichiers décrivent les conteneurs :

- `Dockerfile` : l'image Python 3.12 avec les paquets de `requirements.txt`. Elle sert pour l'API et pour les scripts de données et de modèles.
- `compose.yaml` : les deux conteneurs de l'application, `api` (FastAPI, port 8000) et `web` (l'interface React, port 5173). Il décrit aussi l'entreprise simulée (Suricata, Wazuh, le rejeu), qui ne démarre qu'avec le profil `siem` (voir `Doc/flux-alertes.md`).

## Installer Docker

| Système | Installer |
| --- | --- |
| Windows | [Docker Desktop](https://www.docker.com/products/docker-desktop/), avec le moteur WSL 2 (choix par défaut) |
| macOS | [Docker Desktop](https://www.docker.com/products/docker-desktop/) |
| Linux | Docker Engine et le module Compose : https://docs.docker.com/engine/install/ |

Sous Windows et macOS, Docker Desktop doit être ouvert pour que les commandes `docker` fonctionnent.

## Lancer l'application

Depuis le dossier du projet :

```
docker compose up --build
```

Le premier lancement télécharge les images et installe les paquets : il prend quelques minutes. Les suivants démarrent en quelques secondes.

Ouvrir http://localhost:5173.

La première fois, la table des alertes est vide. Les alertes viennent du SIEM simulé, lancé avec le profil `siem` :

```
docker compose --profile siem up --build
```

Ce profil ajoute Suricata, Wazuh et le rejeu du trafic de CIC-IDS-2017. Les données se préparent d'abord, une seule fois : voir `Doc/flux-alertes.md`.

Une modification d'un fichier de `backend/` ou de `frontend/` est prise en compte sans relancer les conteneurs, comme avec `uvicorn --reload` et `npm run dev`.

`Ctrl+C` arrête l'application. Pour la lancer en arrière-plan, ajouter `-d` (`docker compose up --build -d`), puis l'arrêter avec :

```
docker compose down
```

## Lancer les scripts Python

Le conteneur `api` contient aussi les paquets des scripts. Une commande lancée avec `docker compose run --rm api` s'exécute sous Linux, dans le dossier du projet :

```
docker compose run --rm api python -m ml.flows.build_dataset
docker compose run --rm api python -m ml.flows.split_dataset
docker compose run --rm api python -m ml.flows.train_threat_detection
```

Les fichiers lus et écrits sont ceux du dossier du projet sur la machine : `data/` et `models/`. La matrice de confusion est enregistrée dans `models/confusion_matrix.png` ; elle ne s'ouvre pas dans une fenêtre, car un conteneur n'a pas d'écran.

Les scripts qui lisent la base des alertes se lancent dans le conteneur `api` en marche, avec `exec` plutôt que `run` : la base est dans son volume, et les modèles de langue sont ceux qu'utilise l'API.

```
docker compose exec api python -m ml.evaluation.evaluate_incidents
docker compose exec api python -m ml.evaluation.evaluate_llm
docker compose exec api python -m ml.triage.retrain
```

Dans Git Bash sous Windows, un chemin Linux passé à une commande (`ALERTS_DB=/var/lib/harness/…`) est réécrit en chemin Windows (`C:/Program Files/Git/var/lib/harness/…`) avant d'atteindre Docker. Le conteneur reçoit alors un chemin relatif, et crée une nouvelle base dans le dossier du projet. Le préfixe `MSYS_NO_PATHCONV=1` empêche cette réécriture ; PowerShell ne réécrit rien.

Construire la table de logs demande beaucoup de mémoire. Si le script s'arrête sans message, donner plus de mémoire aux conteneurs : sous Windows dans `.wslconfig` (voir « La mémoire sous Windows »), sous macOS dans Docker Desktop (**Settings → Resources**).

## Après un changement de `requirements.txt`

L'image contient les paquets installés au moment où elle a été construite. Après un changement de `requirements.txt`, la reconstruire :

```
docker compose build api
```

Pour l'interface, `npm install` est lancé à chaque démarrage du conteneur `web`, donc un changement de `frontend/package.json` est pris en compte au prochain `docker compose up`.

## La mémoire sous Windows

Sous Windows, les conteneurs tournent dans la machine virtuelle de WSL 2. Sans limite, elle prend jusqu'à la moitié de la mémoire vive et la garde : Windows peut alors manquer de mémoire pour LM Studio, qui n'arrive plus à charger de modèle (voir `Doc/assistant.md`). La limite se règle dans le fichier `.wslconfig` du dossier de l'utilisateur (`C:\Users\<nom>\.wslconfig`) :

```
[wsl2]
memory=10GB
```

Puis arrêter la machine virtuelle et relancer les conteneurs :

```
wsl --shutdown
docker compose --profile siem up -d
```

Le SIEM, le harnais et le tableau de bord en utilisent environ 6 Go. Pour construire la table de logs, monter la limite le temps du script, LM Studio fermé.

## Ce qu'il faut savoir

- **La base des alertes est dans un volume de Docker** (`harness-data`, monté sur `/var/lib/harness` dans le conteneur `api`), pas dans le dossier du projet. Elle contient les alertes reçues du SIEM et ce que les analystes en ont fait. Un dossier de Windows ou de macOS monté dans un conteneur est lent pour une base de données, et les programmes de la machine ne voient pas ses verrous : un programme de la machine qui l'ouvrait pendant que l'API écrivait pouvait la rendre illisible (« database disk image is malformed »). Pour la lire, passer par le conteneur : `docker compose exec api python …`. Pour essayer quelque chose sur une copie, `ALERTS_DB` donne à l'API un autre fichier.

- Le conteneur `web` garde ses paquets Node.js dans un volume Docker (`web-node-modules`), séparé de `frontend/node_modules`. Ceux de Windows ou de macOS ne fonctionnent pas sous Linux, et ceux du conteneur ne remplacent pas ceux de la machine.
- Un dossier de Windows ou de macOS monté dans un conteneur ne signale pas ses modifications. Les deux conteneurs vérifient donc les fichiers à intervalle régulier (`WATCHFILES_FORCE_POLLING` et `USE_POLLING` dans `compose.yaml`).
- Pour repartir de zéro (paquets Node.js réinstallés, image reconstruite, base des alertes vidée) : attention, `--volumes` efface aussi ce que les analystes ont fait des alertes, qui n'est pas dans le SIEM.

```
docker compose down --volumes
docker compose up --build
```
