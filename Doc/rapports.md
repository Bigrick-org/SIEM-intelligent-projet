<a id="english"></a>
[English](#english) · [Français](#français)

# Management reports

The Reports page writes a report for readers who do not read alerts: what happened, what triage spared the analysts, the incidents, and what the team concluded. The code is in `backend/management_report.py`.

## Who writes what

- **The code counts every figure and picks every incident**: alerts received, closed by the rules and by the classifier, escalated to the team, incidents by type and those still open, the analysts' verdicts, their delays, closed alerts awaiting review, the ten main incidents (recognised attacks first, then open ones, the most severe, the largest), the alerts of each day of traffic and the language models' activity.
- **The tier 3 model only writes the prose**: a three- to five-sentence summary and three highlights, each about an incident from the list, from these figures. It receives the figures and the incidents, with the title and summary tier 2 wrote for each.

## Checking the text

What the model writes is checked before being kept (`check`):

- every number in the summary and the highlights is a figure from the report, written as is (0 to 12 are allowed, for "three incidents");
- every address is that of one of the listed incidents;
- every incident number (`#12`) is that of a listed incident;
- exactly three highlights, neither empty nor too long, and no text where the model talks about itself.

A rejected text is requested a second time, with the reason for the rejection. The report says which of the three cases occurred:

| Check | When | The summary is |
| --- | --- | --- |
| Verified (`pass`) | the model's text passed every check | the model's |
| No model (`warn`) | no model was available | the one the code writes from the figures |
| Text rejected (`fail`) | the model wrote a rejected text twice | the one the code writes |

A wrong figure in a management report costs more than a plain sentence: when the model fails the checks, the report keeps correct figures, written by the code. The small 0.8-billion-parameter model tried here often fails (it rounds, adds up, or copies the example from the instructions); a 9- to 26-billion-parameter model (see `Doc/assistant.md`) passes much more often.

## Writing a report

The "Generate a report" button on the Reports page writes a report in the interface language. It is a long job (`backend/jobs.py`): the page shows its step and its messages, and the new report appears in the list when it is ready. Only one report is written at a time; the models' background jobs (titles, incident names) wait while it is being written.

A report is stored as it was written (`reports` table): its figures do not change with the alerts that arrive afterwards. It is displayed in its own language, whatever the interface language, and the "Print" button prints it (or saves it as PDF) in the light theme, without the menu.

The endpoints are `POST /api/jobs` (`{"kind": "report", "lang": "fr"}`), `GET /api/reports` and `GET /api/reports/{id}` (see `Doc/api.md`).

## Limits

- **The period** runs from the first packet of the capture (July 2017) to the last alert received (today): the traffic is replayed. The figures count every pass of the replay.
- **The check verifies the numbers, not the meaning**: a sentence can quote correct figures and draw a clumsy conclusion from them. The report always says who wrote its summary, and its figures and incidents, written by the code, sit beside it for verification.

---

<a id="français"></a>
[English](#english) · [Français](#français)

# Rapports pour la direction

La page Rapports écrit un rapport pour des lecteurs qui ne lisent pas d'alertes : ce qui est arrivé, ce que le triage a épargné aux analystes, les incidents, et ce que l'équipe en a conclu. Le code est dans `backend/management_report.py`.

## Qui écrit quoi

- **Le code compte chaque chiffre et choisit chaque incident** : les alertes reçues, fermées par les règles et par le classifieur, transmises à l'équipe, les incidents par type et ceux encore ouverts, les verdicts des analystes, leurs délais, les alertes fermées en attente de contrôle, les dix incidents principaux (les attaques reconnues d'abord, puis les ouverts, les plus graves, les plus gros), les alertes de chaque jour du trafic et l'activité des modèles de langue.
- **Le modèle de l'étage 3 n'écrit que la prose** : une synthèse de trois à cinq phrases et trois points saillants, chacun sur un incident de la liste, à partir de ces chiffres. Il reçoit les chiffres et les incidents, avec le titre et le résumé que l'étage 2 a écrits pour chacun.

## Le contrôle du texte

Ce que le modèle écrit est vérifié avant d'être gardé (`check`) :

- chaque nombre de la synthèse et des points saillants est un chiffre du rapport, écrit tel quel (de 0 à 12 sont permis, pour « trois incidents ») ;
- chaque adresse est celle d'un des incidents listés ;
- chaque numéro d'incident (`#12`) est celui d'un incident listé ;
- trois points saillants exactement, ni vides ni trop longs, et aucun texte où le modèle parle de lui-même.

Un texte refusé est demandé une deuxième fois, avec la raison du refus. Le rapport dit lequel des trois cas s'est produit :

| Contrôle | Quand | La synthèse est |
| --- | --- | --- |
| Vérifiée (`pass`) | le texte du modèle a passé chaque contrôle | celle du modèle |
| Sans modèle (`warn`) | aucun modèle n'était disponible | celle que le code écrit à partir des chiffres |
| Texte refusé (`fail`) | le modèle a écrit deux fois un texte refusé | celle que le code écrit |

Un chiffre faux dans un rapport pour la direction coûte plus cher qu'une phrase sobre : quand le modèle ne passe pas les contrôles, le rapport garde des chiffres justes, écrits par le code. Le petit modèle de 0,8 milliard de paramètres essayé ici échoue souvent (il arrondit, additionne, ou recopie l'exemple de la consigne) ; un modèle de 9 à 26 milliards de paramètres (voir `Doc/assistant.md`) passe beaucoup plus souvent.

## Écrire un rapport

Le bouton « Générer un rapport » de la page Rapports écrit un rapport dans la langue de l'interface. C'est un travail long (`backend/jobs.py`) : la page affiche son étape et ses messages, et le nouveau rapport apparaît dans la liste quand il est prêt. Un seul rapport s'écrit à la fois ; les travaux d'arrière-plan des modèles (titres, noms d'incidents) attendent pendant qu'il s'écrit.

Un rapport est enregistré tel qu'il a été écrit (table `reports`) : ses chiffres ne changent pas avec les alertes qui arrivent ensuite. Il s'affiche dans sa propre langue, quelle que soit celle de l'interface, et le bouton « Imprimer » l'imprime (ou l'enregistre en PDF) dans le thème clair, sans le menu.

Les points d'accès sont `POST /api/jobs` (`{"kind": "report", "lang": "fr"}`), `GET /api/reports` et `GET /api/reports/{id}` (voir `Doc/api.md`).

## Limites

- **La période** va du premier paquet de la capture (juillet 2017) à la dernière alerte reçue (aujourd'hui) : le trafic est rejoué. Les chiffres comptent toutes les passes du rejeu.
- **Le contrôle vérifie les nombres, pas le sens** : une phrase peut citer des chiffres justes et en tirer une conclusion maladroite. Le rapport dit toujours qui a écrit sa synthèse, et ses chiffres et ses incidents, écrits par le code, sont à côté pour la vérifier.
