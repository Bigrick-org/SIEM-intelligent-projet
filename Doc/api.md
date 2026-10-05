# API du SIEM

L'interface web lit les alertes par cette API. Le code est dans `backend/main.py`. Les types TypeScript correspondants sont dans `frontend/src/api.ts` : toute modification d'un côté doit être reportée de l'autre.

Une fois l'API lancée, FastAPI publie une documentation interactive à http://localhost:8000/docs.

## Une alerte

| Champ | Type | Description |
| --- | --- | --- |
| `id` | entier | Identifiant de l'alerte. |
| `detected_at` | texte | Moment de la détection, en ISO 8601 avec fuseau horaire (`2026-10-04T18:40:59+00:00`). |
| `attack_type` | texte | Étiquette de l'attaque, telle qu'écrite par `build_dataset.py` (`DDoS`, `Web Attack - XSS`...). |
| `severity` | texte | `low`, `medium`, `high` ou `critical`. |
| `confidence` | nombre | Confiance du modèle, de 0 à 1. |
| `destination_port` | entier | Port de destination du flux. |
| `status` | texte | `new`, `acknowledged` ou `closed`. |

Les alertes sont dans la table `alerts` de `data/alerts.sqlite`. Le schéma est dans `backend/db.py`.

## Points d'accès

### `GET /api/health`

Répond `{"status": "ok"}`. Sert à vérifier que l'API est lancée.

### `GET /api/alerts`

Liste les alertes, de la plus récente à la plus ancienne.

| Paramètre | Défaut | Description |
| --- | --- | --- |
| `limit` | 50 | Nombre d'alertes à renvoyer, de 1 à 200. |
| `offset` | 0 | Nombre d'alertes à sauter. |
| `attack_type` | aucun | Ne garder que ce type d'attaque. |
| `severity` | aucun | Ne garder que cette sévérité. |
| `status` | aucun | Ne garder que cet état. |

Réponse :

```json
{
  "total": 143,
  "items": [
    {
      "id": 480,
      "detected_at": "2026-10-04T18:40:59+00:00",
      "attack_type": "Infiltration",
      "severity": "critical",
      "confidence": 0.57,
      "destination_port": 444,
      "status": "new"
    }
  ]
}
```

`total` est le nombre d'alertes qui correspondent aux filtres, toutes pages confondues. Une valeur de filtre invalide donne une erreur 422.

### `GET /api/alerts/{id}`

Renvoie une alerte. Répond 404 si l'identifiant n'existe pas.

### `GET /api/stats`

Renvoie les comptes affichés en haut du tableau de bord.

```json
{
  "total": 500,
  "by_attack_type": [{ "name": "DDoS", "count": 37 }],
  "by_severity": [{ "name": "critical", "count": 143 }],
  "by_status": [{ "name": "new", "count": 301 }]
}
```

Chaque liste est triée du compte le plus élevé au plus bas.

## Ce qui manque

- **Le détecteur n'existe pas encore.** `backend/seed_alerts.py` remplit la table avec des alertes aléatoires pour pouvoir construire l'interface. La sévérité de chaque type d'attaque y est un choix provisoire.
- **Aucun point d'accès ne modifie une alerte.** L'état (`status`) ne peut pas encore être changé depuis l'interface.
