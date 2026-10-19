from pathlib import Path

import matplotlib.pyplot as plt
from sklearn.metrics import confusion_matrix
import seaborn as sns

def plot_confusion_matrix(
    y_true, 
    y_pred, 
    y_labels, 
    acc,
    fname="models/confusion_matrix.png"):
    cm = confusion_matrix(y_true, y_pred, labels=y_labels)
    plt.figure(figsize=(8, 6))
    sns.heatmap(
        cm,
        annot=True,
        fmt="d",
        cmap="Blues",
        xticklabels=["Reconnu comme trafic normal", "Reconnu comme attaque"],
        yticklabels=["Trafic normal", "Attaque"],
    )
    plt.xlabel("Reconnaissance du modèle")
    plt.ylabel("Réalité")
    plt.title(f"Matrice de confusion binaire (préc.={acc:.2%})")
    plt.tight_layout()
    path = Path(fname)
    path.parent.mkdir(parents=True, exist_ok=True)
    plt.savefig(path)
    print(f"Saved confusion matrix to {path}")
    plt.show(block=False)


