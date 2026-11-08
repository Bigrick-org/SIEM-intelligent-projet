<a id="english"></a>
[English](#english) · [Français](#français)

# Python environment and dependencies

This project uses a virtual environment in `.venv`, created with Python 3.12. The installed packages are listed in `requirements.txt`.

The steps below are given for Windows, macOS and Linux. To run the application without installing Python or Node.js, see `Doc/docker.md`.

## Install Python 3.12

### Windows

Open the page of version 3.12.10:

https://www.python.org/downloads/release/python-31210/

Under **Files**, download **Windows installer (64-bit)**. The file is `python-3.12.10-amd64.exe`. Run it, leave **Add python.exe to PATH** checked, then choose **Install Now**. This also installs the `py` launcher, so `py -3.12` works afterwards.

### macOS

On the same page, under **Files**, download **macOS 64-bit universal2 installer** and run it. With Homebrew, the following command installs the same version:

```bash
brew install python@3.12
```

The `python3.12` command is then available in the terminal.

### Linux

On Ubuntu 24.04 and the distributions that provide Python 3.12:

```bash
sudo apt install python3.12 python3.12-venv
```

On Fedora:

```bash
sudo dnf install python3.12
```

If the distribution does not provide Python 3.12, use Docker (see `Doc/docker.md`).

## Create `.venv`

From the project folder:

| System | Command |
| --- | --- |
| Windows (PowerShell) | `py -3.12 -m venv .venv` |
| macOS, Linux | `python3.12 -m venv .venv` |

`venv` creates the `.venv` folder. This folder holds its own Python and its own `pip`, distinct from those installed before.

Check the environment's interpreter:

| System | Command |
| --- | --- |
| Windows | `.\.venv\Scripts\python.exe --version` |
| macOS, Linux | `.venv/bin/python --version` |

This prints `Python 3.12.x`.

## Activate it

From the project folder:

| System | Command |
| --- | --- |
| Windows, PowerShell | `.\.venv\Scripts\Activate.ps1` |
| Windows, command prompt | `.\.venv\Scripts\activate.bat` |
| macOS, Linux | `source .venv/bin/activate` |

The terminal prompt then starts with `(.venv)`. `python` and `pip` are those found in `.venv`. The `deactivate` command leaves it.

## Contents of `requirements.txt`

Each line is a package and the version that was installed:

```text
fastapi==0.142.2
numpy==2.5.3
pandas==3.0.6
scikit-learn==1.9.1
xgboost-cpu==3.4.1
anthropic==1.15.0
uvicorn==0.54.0
matplotlib==3.11.2
seaborn==0.13.2
```

`numpy` spots infinite and missing values. `pandas` reads the CSV files. `scikit-learn` trains and loads the triage classifier, and `xgboost` the flow detector (`xgboost-cpu` is the version without the CUDA libraries, much lighter). `anthropic` talks to the Claude API when a tier is entrusted to it (see `Doc/assistant.md`). `fastapi` and `uvicorn` serve the web application's API. `matplotlib` and `seaborn` draw the confusion matrix.

## Install what the file lists

With the environment activated, on all systems:

```
python -m pip install -r requirements.txt
```

Without activating it, call the environment's Python directly:

| System | Command |
| --- | --- |
| Windows | `.\.venv\Scripts\python.exe -m pip install -r requirements.txt` |
| macOS, Linux | `.venv/bin/python -m pip install -r requirements.txt` |

Use this command on a new machine after creating `.venv`, to install the same versions.

## Add a package

With the environment activated, first install it in `.venv`:

```
python -m pip install the-package-name
```

Then add a line to `requirements.txt` with the version that was installed, for example `the-package-name==1.2.3`. Find this version with:

```
python -m pip show the-package-name
```

The next `pip install -r requirements.txt` will also install this package.

## Use `.venv` in VS Code

VS Code does not detect `.venv` on its own. As long as it is not selected, running a file and the debugger may use another Python that has neither `pandas` nor `scikit-learn`.

Install the **Python** extension published by Microsoft if it is not already there. Open the extensions with `Ctrl+Shift+X` (`Cmd+Shift+X` on macOS), search for `Python`, and install that one.

Open the project folder in VS Code (**File → Open Folder**). It must be the folder that contains `.venv`, not a parent folder.

Open the command palette with `Ctrl+Shift+P` (`Cmd+Shift+P` on macOS), run **Python: Select Interpreter**, and choose the entry that points to `.venv`. If it is not in the list, choose **Enter interpreter path...** and use:

| System | Path |
| --- | --- |
| Windows | `${workspaceFolder}\.venv\Scripts\python.exe` |
| macOS, Linux | `${workspaceFolder}/.venv/bin/python` |

The status bar at the bottom right then shows `Python 3.12.x ('.venv': venv)`. Running a file and the debugger use this interpreter.

A new terminal in VS Code (**Terminal → New Terminal**) starts with `(.venv)` already active, so `python` and `pip` are those of `.venv`. A terminal opened before the interpreter was selected stays on the old Python. Close it and open a new one.

## The same folder on Windows and on WSL

A `.venv` created on Windows does not work on Linux, and vice versa: each system has its own format. The same goes for `frontend/node_modules`. To work on Linux in the project folder cloned on Windows, use Docker (see `Doc/docker.md`): the containers have their own packages and do not touch those of Windows.

---

<a id="français"></a>
[English](#english) · [Français](#français)

# Environnement Python et dépendances

Ce projet utilise un environnement virtuel dans `.venv`, créé avec Python 3.12. Les paquets installés sont listés dans `requirements.txt`.

Les étapes ci-dessous sont données pour Windows, macOS et Linux. Pour lancer l'application sans installer Python ni Node.js, voir `Doc/docker.md`.

## Installer Python 3.12

### Windows

Ouvrir la page de la version 3.12.10 :

https://www.python.org/downloads/release/python-31210/

Sous **Files**, télécharger **Windows installer (64-bit)**. Le fichier est `python-3.12.10-amd64.exe`. L'exécuter, laisser **Add python.exe to PATH** coché, puis choisir **Install Now**. Cela installe aussi le lanceur `py`, donc `py -3.12` fonctionne ensuite.

### macOS

Sur la même page, sous **Files**, télécharger **macOS 64-bit universal2 installer** et l'exécuter. Avec Homebrew, la commande suivante installe la même version :

```bash
brew install python@3.12
```

La commande `python3.12` est ensuite disponible dans le terminal.

### Linux

Sur Ubuntu 24.04 et les distributions qui fournissent Python 3.12 :

```bash
sudo apt install python3.12 python3.12-venv
```

Sur Fedora :

```bash
sudo dnf install python3.12
```

Si la distribution ne fournit pas Python 3.12, utiliser Docker (voir `Doc/docker.md`).

## Créer `.venv`

Depuis le dossier du projet :

| Système | Commande |
| --- | --- |
| Windows (PowerShell) | `py -3.12 -m venv .venv` |
| macOS, Linux | `python3.12 -m venv .venv` |

`venv` crée le dossier `.venv`. Ce dossier contient son propre Python et son propre `pip`, distincts de ceux installés auparavant.

Vérifier l'interpréteur de l'environnement :

| Système | Commande |
| --- | --- |
| Windows | `.\.venv\Scripts\python.exe --version` |
| macOS, Linux | `.venv/bin/python --version` |

Cela affiche `Python 3.12.x`.

## L'activer

Depuis le dossier du projet :

| Système | Commande |
| --- | --- |
| Windows, PowerShell | `.\.venv\Scripts\Activate.ps1` |
| Windows, invite de commandes | `.\.venv\Scripts\activate.bat` |
| macOS, Linux | `source .venv/bin/activate` |

Le curseur du terminal commence alors par `(.venv)`. `python` et `pip` sont ceux qui se trouvent dans `.venv`. La commande `deactivate` en sort.

## Contenu de `requirements.txt`

Chaque ligne est un paquet et la version qui a été installée :

```text
fastapi==0.142.2
numpy==2.5.3
pandas==3.0.6
scikit-learn==1.9.1
xgboost-cpu==3.4.1
anthropic==1.15.0
uvicorn==0.54.0
matplotlib==3.11.2
seaborn==0.13.2
```

`numpy` repère les valeurs infinies et manquantes. `pandas` lit les fichiers CSV. `scikit-learn` entraîne et charge le classifieur du triage, et `xgboost` le détecteur de flux (`xgboost-cpu` est la version sans les bibliothèques CUDA, bien plus légère). `anthropic` parle à l'API Claude quand un étage lui est confié (voir `Doc/assistant.md`). `fastapi` et `uvicorn` servent l'API de l'application web. `matplotlib` et `seaborn` dessinent la matrice de confusion.

## Installer ce que le fichier liste

Avec l'environnement activé, sur tous les systèmes :

```
python -m pip install -r requirements.txt
```

Sans l'activer, appeler directement le Python de l'environnement :

| Système | Commande |
| --- | --- |
| Windows | `.\.venv\Scripts\python.exe -m pip install -r requirements.txt` |
| macOS, Linux | `.venv/bin/python -m pip install -r requirements.txt` |

Utiliser cette commande sur une nouvelle machine après avoir créé `.venv`, afin d'installer les mêmes versions.

## Ajouter un paquet

Avec l'environnement activé, l'installer d'abord dans `.venv` :

```
python -m pip install the-package-name
```

Ajouter ensuite une ligne à `requirements.txt` avec la version qui a été installée, par exemple `the-package-name==1.2.3`. Trouver cette version avec :

```
python -m pip show the-package-name
```

Le prochain `pip install -r requirements.txt` installera aussi ce paquet.

## Utiliser `.venv` dans VS Code

VS Code ne détecte pas `.venv` de lui-même. Tant qu'il n'est pas sélectionné, l'exécution et le débogueur peuvent utiliser un autre Python qui n'a ni `pandas` ni `scikit-learn`.

Installer l'extension **Python** publiée par Microsoft si elle n'est pas déjà là. Ouvrir les extensions avec `Ctrl+Shift+X` (`Cmd+Shift+X` sur macOS), chercher `Python`, et installer celle-là.

Ouvrir le dossier du projet dans VS Code (**Fichier → Ouvrir le dossier**). Ce doit être le dossier qui contient `.venv`, pas un dossier parent.

Ouvrir la palette de commandes avec `Ctrl+Shift+P` (`Cmd+Shift+P` sur macOS), lancer **Python : Sélectionner l'interpréteur** (`Python: Select Interpreter`), et choisir l'entrée qui pointe vers `.venv`. Si elle n'est pas dans la liste, choisir **Entrer le chemin de l'interpréteur...** et utiliser :

| Système | Chemin |
| --- | --- |
| Windows | `${workspaceFolder}\.venv\Scripts\python.exe` |
| macOS, Linux | `${workspaceFolder}/.venv/bin/python` |

La barre d'état en bas à droite affiche alors `Python 3.12.x ('.venv': venv)`. L'exécution d'un fichier et le débogueur utilisent cet interpréteur.

Un nouveau terminal dans VS Code (**Terminal → Nouveau terminal**) démarre avec `(.venv)` déjà actif, donc `python` et `pip` sont ceux de `.venv`. Un terminal ouvert avant la sélection de l'interpréteur reste sur l'ancien Python. Le fermer et en ouvrir un nouveau.

## Un même dossier sous Windows et sous WSL

Un `.venv` créé sous Windows ne fonctionne pas sous Linux, et inversement : chaque système a son propre format. Il en va de même pour `frontend/node_modules`. Pour travailler sous Linux dans le dossier du projet cloné sous Windows, utiliser Docker (voir `Doc/docker.md`) : les conteneurs ont leurs propres paquets et ne touchent pas à ceux de Windows.
