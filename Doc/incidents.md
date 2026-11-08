<a id="english"></a>
[English](#english) · [Français](#français)

# Incidents

An attack raises thousands of nearly identical alerts: the CIC-IDS-2017 infiltration alone escalates about 24,000 in a week of traffic. Analysts therefore work on incidents: the escalated alerts that tell the same story, grouped by the harness. Over the replayed week, the roughly 36,000 escalated alerts become 291 incidents.

Grouping is simple code (`backend/incidents.py`), measured against the CIC-IDS-2017 labels. A language model only writes an incident's title and summary, from the facts the code gathered, and what it writes is checked before being kept.

## Grouping

The API places each escalated alert in an incident, in the background, as they arrive (`start_incident_builder`), in batches of 5,000, in order of arrival.

1. **Its cluster**, from the reason triage escalated it:

   | Reason | Incident type | Goes with |
   | --- | --- | --- |
   | The model recognised it as an attack (`looks like …`) | `attack` | the other recognised alerts between the same two machines |
   | Burst from the source (`burst: …`) | `burst` | the other alerts from the same source |
   | Signature new to the model (`signature new …`) | `new_signature` | the other alerts of the same signature |
   | Other | `other` | the other alerts between the same two machines |

   A cluster continues as long as its alerts follow one another, in traffic time, less than 30 minutes apart (8 hours for a burst). Beyond that, the next alert opens a new incident.

2. **The same attack on a shared machine.** Two clusters the model recognised as the same attack, with a machine in common less than 30 minutes apart, are a single incident: a machine taken, then the scans it launches on the network. The oldest incident keeps the alerts, and the other points to it (`merged_into`): its address still leads somewhere. A gateway is not a shared machine: every attack from outside goes through it and it would link them all. For CIC-IDS-2017, it is the `172.16.0.1` firewall; `HARNESS_GATEWAYS` replaces the list (comma-separated addresses).

3. **Passes.** The replay restarts the capture when it reaches its end. When traffic time goes back by more than an hour, a new pass begins, and its incidents are new.

An incident is `new` as long as one of its alerts is new, `acknowledged` as long as one is acknowledged, and `closed` when all are closed. Its figures (alerts, machines, signatures, chains, what the model recognised) are recounted at each batch and after each analyst action.

## What the grouping is worth

`ml/evaluation/evaluate_incidents.py` matches each escalated alert to its labelled alert (the same packet: time, signature, addresses and ports), then measures the incidents pass by pass. It runs in the API container, where the database is:

```
docker compose exec api python -m ml.evaluation.evaluate_incidents
```

The result is written to `models/incident_evaluation.json` and shown on the Detection page. Over six passes of the week (214,670 escalated alerts, all labelled):

| Measure | Value |
| --- | --- |
| Incidents per pass | 290.7: 17.3 recognised attacks, 38 new signatures, 235.3 bursts |
| Purity (share of alerts that carry the most frequent label of their incident) | 95.7% |
| Incidents mixing two attacks, per pass | 1.8 |

Each attack fits in 1 to 2.5 incidents per pass; the largest one contains from 70% (DoS Hulk) to 100% of its alerts.

Bursts from the same machine are grouped over 8 hours rather than 30 minutes: the same workstation bursts all day long, and it is one thing to look at. The number of incidents per pass thus falls from 556 to 291, attacks unchanged.

## Names

The tier 2 model (see `Doc/assistant.md`) writes each incident's title and summary, in English and in French, in the background: recognised attacks first, then the other incidents of at least 20 alerts. It receives the facts gathered by the code: the type, the recognised attack, the number of alerts, the first and last packets, the chains, the machines.

What it writes is checked before being kept (`check_name`): every address and every number in the title and summary must be in the facts (a date written in words, "July 6, 2017", counts as 6 and 2017; the facts give the duration in minutes and the number of machines and signatures, so that it does not have to compute them), the texts must not be empty or too long, nor talk about the model itself. A rejected text is requested a second time, with the reason for the rejection; rejected again, the incident keeps the title the interface composes ("Infiltration: 192.168.10.8 → 205.174.165.73"). A name is rewritten when the incident changes: a new attack, a new main chain, or twice as many alerts.

An incident's data comes from the traffic and may contain text written by an attacker: it is given to the model as data, in a block from which no traffic text can escape.

## The second opinion

The tier 3 model rereads the facts of each escalated incident (recognised attacks and incidents of at least 20 alerts) and says what they look like to it: an attack, ordinary network activity (a busy server, a scan by the company, protocol noise), or that they do not allow a decision, with one to three reasons each resting on a given fact (`backend/second_opinion.py`). It is an opinion, never a decision: it changes the state of no alert, and the analyst's verdict remains what retraining learns from.

The opinion is written and shown only for a measured model. The `second_opinion` test of the evaluation (see "Evaluating the models" in `Doc/assistant.md`) asks it about replay incidents, up to 30 attacks and 30 ordinary activities according to the CIC-IDS-2017 labels, and counts its correct answers. Below 90%, no opinion is written, and the Detection page says why; the share of correct answers is shown under each opinion. The test requires a full replay pass (at least five incidents of each kind). As for names, every address and every number in an opinion must be in the facts, and the incident's data is given as data, never as instructions. An opinion is rewritten when the incident changes, like its name.

## In the interface

- **The Incidents page** lists them, open ones first by default, with their type, their severity, their number of alerts and their last alert. It filters by type and state, and sorts by date, severity or size.
- **An incident's page** (`#/incidents/<id>`) gives its title and summary, the model's second opinion when it is measured, its facts, its timeline, its chains, its machines, its signatures, what the model recognised in it, its history and its latest alerts, with a link to all its alerts (`#/alertes?incident=<id>`).
- **The actions** on its page apply to all its alerts: acknowledgement to the new ones, closure (with a verdict) to the open ones, reopening to the closed ones. A note is written once. Closing an incident of 24,000 alerts takes less than a second.
- **An alert's page** names its incident, with a link to it.
- **The Dashboard** counts open incidents by type and lists the open attacks to handle first.

## Limits

- **Grouping follows the triage reason.** An attack the model does not recognise (escalated for a burst or a new signature) goes into burst or signature incidents, not into an attack incident.
- **Bursts remain numerous**: 235 per pass, mostly network machines raising many ordinary alerts. They are also the false alarms the burst rule escalates (see "Limits" in `Doc/flux-alertes.md`).
- **A 0.8-billion-parameter model** writes often clumsy names (typos, random capitals). One in three is rejected on the first request; asked again with the reason for the rejection, the names of the twelve largest incidents all pass the check, which judges only the facts, not the style. A 9- to 26-billion-parameter model (see "Recommended models" in `Doc/assistant.md`) writes better; the model evaluation measures it.

---

<a id="français"></a>
[English](#english) · [Français](#français)

# Incidents

Une attaque lève des milliers d'alertes presque identiques : l'infiltration de CIC-IDS-2017 en transmet à elle seule environ 24 000 en une semaine de trafic. Les analystes travaillent donc sur des incidents : les alertes transmises qui racontent une même histoire, regroupées par le harnais. Sur la semaine rejouée, les 36 000 alertes transmises environ deviennent 291 incidents.

Le regroupement est du code simple (`backend/incidents.py`), mesuré sur les étiquettes de CIC-IDS-2017. Un modèle de langue n'écrit que le titre et le résumé d'un incident, à partir des faits que le code a rassemblés, et ce qu'il écrit est vérifié avant d'être gardé.

## Le regroupement

L'API range chaque alerte transmise dans un incident, en arrière-plan, à mesure qu'elles arrivent (`start_incident_builder`), par lots de 5 000, dans l'ordre d'arrivée.

1. **Sa grappe**, d'après la raison pour laquelle le triage l'a transmise :

   | Raison | Type d'incident | Va avec |
   | --- | --- | --- |
   | Le modèle l'a reconnue comme une attaque (`looks like …`) | `attack` | les autres alertes reconnues entre les deux mêmes machines |
   | Rafale de la source (`burst: …`) | `burst` | les autres alertes de la même source |
   | Signature nouvelle pour le modèle (`signature new …`) | `new_signature` | les autres alertes de la même signature |
   | Autre | `other` | les autres alertes entre les deux mêmes machines |

   Une grappe continue tant que ses alertes se suivent, dans le temps du trafic, à moins de 30 minutes d'écart (8 heures pour une rafale). Au-delà, l'alerte suivante ouvre un nouvel incident.

2. **La même attaque sur une machine commune.** Deux grappes que le modèle a reconnues comme la même attaque, et qui ont une machine en commun à moins de 30 minutes d'écart, sont un seul incident : une machine prise, puis les balayages qu'elle lance sur le réseau. L'incident le plus ancien garde les alertes, et l'autre pointe vers lui (`merged_into`) : son adresse mène toujours quelque part. Une passerelle n'est pas une machine commune : toute attaque venue de l'extérieur passe par elle et les relierait toutes. Pour CIC-IDS-2017, c'est le pare-feu `172.16.0.1` ; `HARNESS_GATEWAYS` remplace la liste (adresses séparées par des virgules).

3. **Les passes.** Le rejeu recommence la capture quand il arrive à sa fin. Quand le temps du trafic recule de plus d'une heure, une nouvelle passe commence, et ses incidents sont nouveaux.

Un incident est `new` tant qu'une de ses alertes est nouvelle, `acknowledged` tant qu'une est prise en charge, et `closed` quand toutes sont fermées. Ses chiffres (alertes, machines, signatures, chaînes, ce que le modèle a reconnu) sont recomptés à chaque lot et après chaque action d'un analyste.

## Ce que le regroupement vaut

`ml/evaluation/evaluate_incidents.py` rattache chaque alerte transmise à son alerte étiquetée (le même paquet : moment, signature, adresses et ports), puis mesure les incidents passe par passe. Il se lance dans le conteneur de l'API, où est la base :

```
docker compose exec api python -m ml.evaluation.evaluate_incidents
```

Le résultat est écrit dans `models/incident_evaluation.json` et affiché sur la page Détection. Sur six passes de la semaine (214 670 alertes transmises, toutes étiquetées) :

| Mesure | Valeur |
| --- | --- |
| Incidents par passe | 290,7 : 17,3 attaques reconnues, 38 signatures nouvelles, 235,3 rafales |
| Pureté (part des alertes qui portent l'étiquette la plus fréquente de leur incident) | 95,7 % |
| Incidents qui mêlent deux attaques, par passe | 1,8 |

Chaque attaque tient dans 1 à 2,5 incidents par passe ; le plus grand en contient de 70 % (DoS Hulk) à 100 % des alertes.

Les rafales d'une même machine sont regroupées sur 8 heures plutôt que 30 minutes : un même poste de travail fait des rafales toute la journée, et c'est une seule chose à regarder. Le nombre d'incidents par passe tombe ainsi de 556 à 291, les attaques inchangées.

## Les noms

Le modèle de l'étage 2 (voir `Doc/assistant.md`) écrit le titre et le résumé de chaque incident, en anglais et en français, en arrière-plan : les attaques reconnues d'abord, puis les autres incidents d'au moins 20 alertes. Il reçoit les faits rassemblés par le code : le type, l'attaque reconnue, le nombre d'alertes, les premier et dernier paquets, les chaînes, les machines.

Ce qu'il écrit est vérifié avant d'être gardé (`check_name`) : chaque adresse et chaque nombre du titre et du résumé doivent être dans les faits (une date écrite en mots, « July 6, 2017 », compte pour 6 et 2017 ; les faits donnent la durée en minutes et le nombre de machines et de signatures, pour qu'il n'ait pas à les calculer), les textes ne doivent pas être vides ni trop longs, ni parler du modèle lui-même. Un texte refusé est demandé une deuxième fois, avec la raison du refus ; refusé encore, l'incident garde le titre que l'interface compose (« Infiltration : 192.168.10.8 → 205.174.165.73 »). Un nom est réécrit quand l'incident change : une nouvelle attaque, une nouvelle chaîne principale, ou deux fois plus d'alertes.

Les données d'un incident viennent du trafic et peuvent contenir du texte écrit par un attaquant : elles sont données au modèle comme des données, dans un bloc dont aucun texte du trafic ne peut sortir.

## Le second avis

Le modèle de l'étage 3 relit les faits de chaque incident transmis (les attaques reconnues et les incidents d'au moins 20 alertes) et dit ce qu'ils lui semblent : une attaque, une activité ordinaire du réseau (un serveur occupé, un balayage de l'entreprise, le bruit d'un protocole), ou qu'ils ne permettent pas de trancher, avec une à trois raisons qui s'appuient chacune sur un fait donné (`backend/second_opinion.py`). C'est un avis, jamais une décision : il ne change l'état d'aucune alerte, et le verdict de l'analyste reste ce que le réentraînement apprend.

L'avis n'est écrit et affiché que pour un modèle mesuré. L'épreuve `second_opinion` de l'évaluation (voir « Évaluer les modèles » dans `Doc/assistant.md`) l'interroge sur des incidents du rejeu, jusqu'à 30 attaques et 30 activités ordinaires d'après les étiquettes de CIC-IDS-2017, et compte ses bonnes réponses. En dessous de 90 %, aucun avis n'est écrit, et la page Détection dit pourquoi ; la part de bonnes réponses est affichée sous chaque avis. L'épreuve demande une passe complète du rejeu (au moins cinq incidents de chaque sorte). Comme pour les noms, chaque adresse et chaque nombre d'un avis doivent être dans les faits, et les données de l'incident sont données comme des données, jamais comme des consignes. Un avis est réécrit quand l'incident change, comme son nom.

## Dans l'interface

- **La page Incidents** les liste, les ouverts d'abord par défaut, avec leur type, leur sévérité, leur nombre d'alertes et leur dernière alerte. Elle se filtre par type et par état, et se trie par date, gravité ou taille.
- **La page d'un incident** (`#/incidents/<id>`) donne son titre et son résumé, le second avis du modèle quand il est mesuré, ses faits, sa chronologie, ses chaînes, ses machines, ses signatures, ce que le modèle y a reconnu, son historique et ses dernières alertes, avec un lien vers toutes ses alertes (`#/alertes?incident=<id>`).
- **Les actions** de sa page s'appliquent à toutes ses alertes : la prise en charge aux nouvelles, la fermeture (avec un verdict) aux ouvertes, la réouverture aux fermées. Une note est écrite une seule fois. Fermer un incident de 24 000 alertes prend moins d'une seconde.
- **La page d'une alerte** nomme son incident, avec un lien vers lui.
- **Le tableau de bord** compte les incidents ouverts par type et liste les attaques ouvertes à traiter en premier.

## Limites

- **Le regroupement suit la raison du triage.** Une attaque que le modèle ne reconnaît pas (transmise pour une rafale ou une signature nouvelle) va dans des incidents de rafale ou de signature, pas dans un incident d'attaque.
- **Les rafales restent nombreuses** : 235 par passe, surtout des machines du réseau qui lèvent beaucoup d'alertes ordinaires. Ce sont aussi les fausses alertes que la règle des rafales transmet (voir « Limites » dans `Doc/flux-alertes.md`).
- **Un modèle de 0,8 milliard de paramètres** écrit des noms souvent maladroits (fautes, majuscules au hasard). Un sur trois est refusé à la première demande ; redemandés avec la raison du refus, les noms des douze plus grands incidents passent tous la vérification, qui ne juge que les faits, pas le style. Un modèle de 9 à 26 milliards de paramètres (voir « Modèles recommandés » dans `Doc/assistant.md`) écrit mieux ; l'évaluation des modèles le mesure.
