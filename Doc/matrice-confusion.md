# Matrice de confusion binaire

`train_threat_detection.py` regroupe les prédictions de `HistGradientBoostingClassifier` en deux classes, puis `confusion_matrix.py` affiche une carte de chaleur 2 × 2.

`BENIGN` reste `BENIGN`. Toute autre valeur de `Label` devient `ATTACK`.

Chaque carré est le nombre de logs de l'ensemble de test. La ligne est la classe réelle. La colonne est la classe prédite par le modèle. Un bleu plus foncé signifie plus de logs. L'échelle de couleurs suit ces nombres.

|  | Prédit Traffic normal | Prédit Attaque |
| --- | --- | --- |
| **Réalité Traffic normal** | Trafic normal que le modèle a reconnu comme normal | Trafic normal que le modèle a reconnu comme attaque |
| **Réel Attaque** | Attaques que le modèle a reconnues comme normal | Attaques que le modèle a reconnues comme attaque |

Le carré en haut à gauche et le carré en bas à droite sont les prédictions correctes. Le carré en haut à droite est une fausse alerte. Le carré en bas à gauche est une attaque manquée.
