# Environnement Python et dépendances

Ce projet utilise un environnement virtuel dans `.venv`, créé avec Python 3.12.10. Les paquets installés sont listés dans `requirements.txt`.

## Créer `.venv`

Si Python 3.12 n'est pas installé, il peut être téléchargé sur le site de Python. Ouvrir la page de la version 3.12.10 :

https://www.python.org/downloads/release/python-31210/

Sous **Files**, télécharger **Windows installer (64-bit)**. Le fichier est `python-3.12.10-amd64.exe`. L'exécuter, laisser **Add python.exe to PATH** coché, puis choisir **Install Now**. Cela installe aussi le lanceur `py`, donc `py -3.12` fonctionne ensuite.

L'environnement a ensuite été créé dans le dossier du projet avec cet interpréteur :

```powershell
py -3.12 -m venv .venv
```

`py -3.12` sélectionne Python 3.12. `venv` crée le dossier `.venv`. Ce dossier contient son propre `python.exe` et son propre `pip`, distincts de ceux installés auparavant.

Vérifier l'interpréteur de l'environnement :

```
.\.venv\Scripts\python.exe --version
```

Cela affiche `Python 3.12.10`.

## L'activer

Depuis le dossier du projet, dans PowerShell :

```powershell
.\.venv\Scripts\Activate.ps1
```

Dans l'invite de commandes :

```cmd
.\.venv\Scripts\activate.bat
```

Le curseur du terminal commence alors par `(.venv)`. `python` et `pip` sont ceux qui se trouvent dans `.venv`.

## Contenu de `requirements.txt`

Chaque ligne est un paquet et la version qui a été installée :

```text
fastapi==0.142.2
numpy==2.5.3
pandas==3.0.6
scikit-learn==1.9.1
uvicorn==0.54.0
```

`numpy` repère les valeurs infinies et manquantes. `pandas` lit les fichiers CSV. `scikit-learn` entraîne et charge le détecteur de menaces. `fastapi` et `uvicorn` servent l'API de l'application web.

## Installer ce que le fichier liste

Avec l'environnement activé :

```
python -m pip install -r requirements.txt
```

Sans l'activer, appeler directement le Python de l'environnement :

```
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Utiliser cette commande sur une nouvelle machine après `py -3.12 -m venv .venv`, afin d'installer les mêmes versions.

## Ajouter un paquet

L'installer d'abord dans `.venv` :

```
.\.venv\Scripts\python.exe -m pip install the-package-name
```

Ajouter ensuite une ligne à `requirements.txt` avec la version qui a été installée, par exemple `the-package-name==1.2.3`. Trouver cette version avec :

```
.\.venv\Scripts\python.exe -m pip show the-package-name
```

Le prochain `pip install -r requirements.txt` installera aussi ce paquet.

## Utiliser `.venv` dans VS Code

VS Code ne détecte pas `.venv` de lui-même. Tant qu'il n'est pas sélectionné, l'exécution et le débogueur peuvent utiliser un autre Python qui n'a ni `pandas` ni `scikit-learn`.

Installer l'extension **Python** publiée par Microsoft si elle n'est pas déjà là. Ouvrir les extensions avec `Ctrl+Shift+X`, chercher `Python`, et installer celle-là.

Ouvrir le dossier du projet dans VS Code (**Fichier → Ouvrir le dossier**). Ce doit être le dossier qui contient `.venv`, pas un dossier parent.

Ouvrir la palette de commandes avec `Ctrl+Shift+P`, lancer **Python : Sélectionner l'interpréteur** (`Python: Select Interpreter`), et choisir l'entrée dont le chemin se termine par `.venv\Scripts\python.exe`. Si elle n'est pas dans la liste, choisir **Entrer le chemin de l'interpréteur...** et utiliser :

```text
${workspaceFolder}\.venv\Scripts\python.exe
```

La barre d'état en bas à droite affiche alors `Python 3.12.10 ('.venv': venv)`. L'exécution d'un fichier et le débogueur utilisent cet interpréteur.

Un nouveau terminal dans VS Code (**Terminal → Nouveau terminal**) démarre avec `(.venv)` déjà actif, donc `python` et `pip` sont ceux de `.venv`. Un terminal ouvert avant la sélection de l'interpréteur reste sur l'ancien Python. Le fermer et en ouvrir un nouveau.
