<a id="english"></a>
[English](#english) · [Français](#français)

# Binary confusion matrix

`train_threat_detection.py` groups the predictions of the flow detector (XGBoost) into two classes, then `confusion_matrix.py` displays a 2 × 2 heat map.

`BENIGN` stays `BENIGN`. Any other value of `Label` becomes `ATTACK`.

Each square is the number of logs in the test set. The row is the actual class. The column is the class predicted by the model. A darker blue means more logs. The colour scale follows these numbers.

|  | Predicted Normal traffic | Predicted Attack |
| --- | --- | --- |
| **Actual Normal traffic** | Normal traffic that the model recognized as normal | Normal traffic that the model recognized as an attack |
| **Actual Attack** | Attacks that the model recognized as normal | Attacks that the model recognized as attacks |

The top-left square and the bottom-right square are the correct predictions. The top-right square is a false alarm. The bottom-left square is a missed attack.

---

<a id="français"></a>
[English](#english) · [Français](#français)

# Matrice de confusion binaire

`train_threat_detection.py` regroupe les prédictions du détecteur de flux (XGBoost) en deux classes, puis `confusion_matrix.py` affiche une carte de chaleur 2 × 2.

`BENIGN` reste `BENIGN`. Toute autre valeur de `Label` devient `ATTACK`.

Chaque carré est le nombre de logs de l'ensemble de test. La ligne est la classe réelle. La colonne est la classe prédite par le modèle. Un bleu plus foncé signifie plus de logs. L'échelle de couleurs suit ces nombres.

|  | Prédit Traffic normal | Prédit Attaque |
| --- | --- | --- |
| **Réalité Traffic normal** | Trafic normal que le modèle a reconnu comme normal | Trafic normal que le modèle a reconnu comme attaque |
| **Réel Attaque** | Attaques que le modèle a reconnues comme normal | Attaques que le modèle a reconnues comme attaque |

Le carré en haut à gauche et le carré en bas à droite sont les prédictions correctes. Le carré en haut à droite est une fausse alerte. Le carré en bas à gauche est une attaque manquée.
