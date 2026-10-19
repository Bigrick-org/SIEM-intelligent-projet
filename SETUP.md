<a id="english"></a>
[English](#english) · [Français](#français)

# Setup

A script installs what is needed and starts the harness on a fresh machine. It can be run again safely: a step already done is skipped, an interrupted download resumes where it stopped.

| System | From the project folder |
| --- | --- |
| Windows 10 or 11 | Double-click `setup.cmd`, or in PowerShell: `powershell -ExecutionPolicy Bypass -File setup.ps1` |
| macOS, Linux | `./setup.sh` |

## What is needed

- **Disk**: about 60 GB (52 GB of captures, 8 GB of Docker images and SIEM). `--without-pcaps` skips them: the dashboard works, without the alert flow.
- **Memory**: 16 GB at least; 32 GB with a local language model. On Windows, the script limits the WSL 2 virtual machine to 10 GB (`.wslconfig`) so that Windows keeps enough to load a model.
- **Graphics card**: recommended for the local language model (NVIDIA, or Apple Silicon on macOS). Without one, Ollama answers on the processor, more slowly.
- **Rights**: on Windows, winget asks to authorise the installation; on Linux, the script asks for the password (`sudo`) to install Docker and Ollama; on macOS, Homebrew (https://brew.sh) must be installed.

## What the script does, in order

1. **Docker.** Installs Docker Desktop (Windows, macOS) or Docker Engine (Linux) if it is missing, and starts it. On Windows, a first installation requires logging out, then running the script again.
2. **The CIC-IDS-2017 dataset**, in the folder next to the project (`../CIC-IDS-2017`, or `--dataset-dir`): the labelled flows (`GeneratedLabelledFlows.zip`, to label the alerts), the cleaned flows (`MachineLearningCSV.zip`, in `data/CIC-IDS-2017`, for the flow detector) and the five captures (`PCAPs`, 52 GB).
3. **`.env`**, if it does not exist: the dataset folder, Ollama as the local server and `qwen3.5:4b` for both tiers. An existing `.env` is left untouched.
4. **Ollama and the model.** Installs Ollama on the machine (winget, Homebrew, or the ollama.com script), starts it and downloads the model (`--model` for another one). `--ollama-in-docker` runs it in a project container instead (NVIDIA card and NVIDIA Container Toolkit required). LM Studio remains possible: see "Mettre en place LM Studio" (setting up LM Studio) in `Doc/assistant.md`, then the Settings page.
5. **The containers**: `docker compose --profile siem up -d --build`, the Wazuh SIEM, the replay, the API and the dashboard. The first build takes a few minutes.
6. **The sensor's alerts**: Suricata reads the captures, about five minutes per day of traffic (`data/suricata`).
7. **The classifier**: the alerts are matched with the labelled flows (`data/alerts_training.sqlite`), then the triage classifier is trained (`models/`).
8. Opens the dashboard: http://localhost:5173.

Allow about an hour, most of it for the captures.

## Options

| `setup.sh` | `setup.ps1` | Effect |
| --- | --- | --- |
| `--dataset-dir=DIR` | `-DatasetDir DIR` | Where the dataset is, or will go. |
| `--without-pcaps` | `-WithoutPcaps` | No captures: the sensor and the alert flow are skipped. |
| `--without-model` | `-WithoutModel` | Neither Ollama nor a model: the dashboard works without an assistant, and the Settings page can add one later. |
| `--model=NOM` | `-Model NOM` | The Ollama model to download (default `qwen3.5:4b`). |
| `--ollama-in-docker` | `-OllamaInDocker` | Ollama in a project container rather than on the machine. |
| `--no-start` | `-NoStart` | Prepare everything without starting the containers. |

## Afterwards

- **The Settings page** of the dashboard (the gear at the bottom of the menu) checks each part, itself runs what the API can run (labelling, training, evaluating the models, a download on Ollama), and sets the model of each tier: LM Studio, Ollama or the Claude API with a key (see "L'API Claude" (the Claude API) in `Doc/assistant.md`).
- **Stop**: `docker compose --profile siem down`. **Restart**: `docker compose --profile siem up -d`, or the script.
- **Redo everything**: delete `data/suricata`, `data/alerts_training.sqlite` and `models/`, then run the script again.

## If a step fails

Each step has its command, to run from the project folder: Docker in `Doc/docker.md`, the dataset and the sensor in `Doc/flux-alertes.md` ("Préparer les données", preparing the data), the language models in `Doc/assistant.md`. The script shows the step where it stopped; once it is fixed, it resumes at the next one.

---

<a id="français"></a>
[English](#english) · [Français](#français)

# Mise en place

Un script installe ce qu'il faut et démarre le harnais sur une machine neuve. Il se relance sans risque : une étape déjà faite est sautée, un téléchargement interrompu reprend où il s'est arrêté.

| Système | Depuis le dossier du projet |
| --- | --- |
| Windows 10 ou 11 | Double-cliquer `setup.cmd`, ou dans PowerShell : `powershell -ExecutionPolicy Bypass -File setup.ps1` |
| macOS, Linux | `./setup.sh` |

## Ce qu'il faut

- **Disque** : environ 60 Go (52 Go de captures, 8 Go d'images Docker et de SIEM). `--without-pcaps` s'en passe : le tableau de bord marche, sans flux d'alertes.
- **Mémoire** : 16 Go au moins ; 32 Go avec un modèle de langue local. Sous Windows, le script limite la machine virtuelle de WSL 2 à 10 Go (`.wslconfig`) pour que Windows garde de quoi charger un modèle.
- **Carte graphique** : conseillée pour le modèle de langue local (NVIDIA, ou Apple Silicon sous macOS). Sans elle, Ollama répond sur le processeur, plus lentement.
- **Droits** : sous Windows, winget demande d'autoriser l'installation ; sous Linux, le script demande le mot de passe (`sudo`) pour installer Docker et Ollama ; sous macOS, Homebrew (https://brew.sh) doit être installé.

## Ce que fait le script, dans l'ordre

1. **Docker.** Installe Docker Desktop (Windows, macOS) ou Docker Engine (Linux) s'il manque, et le démarre. Sous Windows, une première installation demande de se déconnecter puis de relancer le script.
2. **Le jeu de données CIC-IDS-2017**, dans le dossier à côté du projet (`../CIC-IDS-2017`, ou `--dataset-dir`) : les flux étiquetés (`GeneratedLabelledFlows.zip`, pour étiqueter les alertes), les flux nettoyés (`MachineLearningCSV.zip`, dans `data/CIC-IDS-2017`, pour le détecteur de flux) et les cinq captures (`PCAPs`, 52 Go).
3. **`.env`**, s'il n'existe pas : le dossier du jeu de données, Ollama comme serveur local et `qwen3.5:4b` pour les deux étages. Un `.env` existant n'est pas touché.
4. **Ollama et le modèle.** Installe Ollama sur la machine (winget, Homebrew, ou le script d'ollama.com), le démarre et télécharge le modèle (`--model` pour un autre). `--ollama-in-docker` le fait tourner dans un conteneur du projet à la place (carte NVIDIA et NVIDIA Container Toolkit nécessaires). LM Studio reste possible : voir « Mettre en place LM Studio » dans `Doc/assistant.md`, puis la page Réglages.
5. **Les conteneurs** : `docker compose --profile siem up -d --build`, le SIEM Wazuh, le rejeu, l'API et le tableau de bord. La première construction prend quelques minutes.
6. **Les alertes du capteur** : Suricata lit les captures, environ cinq minutes par jour de trafic (`data/suricata`).
7. **Le classifieur** : les alertes sont rapprochées des flux étiquetés (`data/alerts_training.sqlite`), puis le classifieur du triage est entraîné (`models/`).
8. Ouvre le tableau de bord : http://localhost:5173.

Compter environ une heure, dont la plus grande part pour les captures.

## Options

| `setup.sh` | `setup.ps1` | Effet |
| --- | --- | --- |
| `--dataset-dir=DIR` | `-DatasetDir DIR` | Où est, ou va, le jeu de données. |
| `--without-pcaps` | `-WithoutPcaps` | Pas de captures : le capteur et le flux d'alertes sont sautés. |
| `--without-model` | `-WithoutModel` | Ni Ollama ni modèle : le tableau de bord marche sans assistant, et la page Réglages peut en ajouter un plus tard. |
| `--model=NOM` | `-Model NOM` | Le modèle Ollama à télécharger (défaut `qwen3.5:4b`). |
| `--ollama-in-docker` | `-OllamaInDocker` | Ollama dans un conteneur du projet plutôt que sur la machine. |
| `--no-start` | `-NoStart` | Tout préparer sans démarrer les conteneurs. |

## Ensuite

- **La page Réglages** du tableau de bord (l'engrenage en bas du menu) vérifie chaque pièce, lance elle-même ce que l'API peut lancer (l'étiquetage, l'entraînement, l'évaluation des modèles, un téléchargement sur Ollama), et règle le modèle de chaque étage : LM Studio, Ollama ou l'API Claude avec une clé (voir « L'API Claude » dans `Doc/assistant.md`).
- **Arrêter** : `docker compose --profile siem down`. **Relancer** : `docker compose --profile siem up -d`, ou le script.
- **Tout refaire** : supprimer `data/suricata`, `data/alerts_training.sqlite` et `models/`, puis relancer le script.

## Si une étape échoue

Chaque étape a sa commande, à lancer depuis le dossier du projet : Docker dans `Doc/docker.md`, le jeu de données et le capteur dans `Doc/flux-alertes.md` (« Préparer les données »), les modèles de langue dans `Doc/assistant.md`. Le script affiche l'étape où il s'est arrêté ; corrigée, il reprend à la suivante.
