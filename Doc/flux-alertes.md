<a id="english"></a>
[English](#english) · [Français](#français)

# Alert flow: from network capture to dashboard

The dashboard shows the alerts of a real SIEM, Wazuh, and the triage decision for each one. To demonstrate it without a corporate network, the project simulates the company: its network sensor (Suricata) and its SIEM (Wazuh) run in Docker and see the recorded traffic of CIC-IDS-2017, replayed as if it were passing now.

```
captures CIC-IDS-2017 ─▶ Suricata ─▶ data/suricata/<jour>/eve.json ─▶ rejeu ─▶ Wazuh (SIEM)
                                                                                     │ lecture seule
tableau de bord ◀─ base des alertes ◀─ triage (règles, modèle, point de contrôle) ◀─ connecteur
                         │
                         └─▶ incidents (les alertes transmises qui racontent une même histoire)
```

| Folder | Role |
| --- | --- |
| `siem/` | The simulated company: the sensor (`siem/suricata`), the SIEM (`siem/wazuh`) and the replay (`siem/replay_alerts.py`). |
| `backend/` | The harness: the connector (`stream.py`), the triage (`triage.py`, `alert_features.py`), the API. |
| `ml/triage/` | Data and model preparation: `label_alerts.py`, `train_alert_triage.py`, and retraining with the analysts' verdicts (`retrain.py`). |
| `ml/evaluation/` | Measuring the incidents (`evaluate_incidents.py`) and the language models (`evaluate_llm.py`). |

The harness only reads the SIEM: it queries the Wazuh index with a user that has no write permission, and changes nothing in the SIEM.

## Preparing the data (once)

Docker is required (see `Doc/docker.md`). All commands run from the project folder.

### 1. The dataset

The dataset folder sits next to the project, in `../CIC-IDS-2017`:

```
CIC-IDS-2017/
    PCAPs/                         les cinq captures, de Monday-WorkingHours.pcap à Friday-WorkingHours.pcap
    GeneratedLabelledFlows/
        TrafficLabelling_/         les huit CSV de flux étiquetés, avec adresses et horodatages
```

Both are downloaded from https://www.unb.ca/cic/datasets/ids-2017.html (folders `PCAPs` and `CSVs/GeneratedLabelledFlows.zip`). For another location, set the `CIC_DIR` variable before the `docker compose` commands (for example `$env:CIC_DIR="D:\CIC-IDS-2017"` in PowerShell, `export CIC_DIR=/data/CIC-IDS-2017` on Linux or macOS).

The captures take about 50 GB. The SIEM and the Docker images need about 8 GB more.

### 2. Have Suricata read the captures

```
docker compose run --rm suricata
```

Allow about five minutes per day. Each day's alerts are written to `data/suricata/<jour>/eve.json`. A day already processed is skipped: a capture added later only costs its own day. `FORCE=1` reprocesses them all.

### 3. Label the alerts

```
docker compose run --rm api python -m ml.triage.label_alerts
```

Each alert is matched to the labelled CIC-IDS-2017 flow it belongs to (see "Labelling" below). The result is in `data/alerts_training.sqlite`.

### 4. Train the triage model

```
docker compose run --rm api python -m ml.triage.train_alert_triage
```

The model and its results are written to `models/`. The script prints the two evaluations described below.

## Running the flow

```
docker compose --profile siem up --build
```

Open http://localhost:5173. The SIEM takes one to two minutes to start. Alerts then appear as the replay proceeds, with their decision.

Wazuh's own interface is at https://localhost:5601 (user `admin`, password `SecretPassword`; the browser warns about an unknown certificate, generated on the machine).

The replay is tuned with variables, set before the command:

| Variable | Default | Effect |
| --- | --- | --- |
| `REPLAY_SPEED` | 60 | How many times faster than the capture: one hour of traffic per minute. |
| `REPLAY_MAX_RATE` | 50 | At most this many alerts per second, so that a burst does not overwhelm the SIEM. |
| `REPLAY_FROM` | start | Start at this point of the capture, in UTC. `2017-07-06T12:00` is Thursday at 9 am, at the start of the web attacks. |

Once the last alert is sent, the replay starts over from the beginning.

`docker compose --profile siem down` stops everything. The alert database is in the `harness-data` volume (see `Doc/docker.md`). To empty the dashboard, stop the API then delete the volume (`docker volume rm` followed by the name Docker gives it, visible with `docker volume ls`): the connector then reads all the SIEM's alerts again. What the analysts had done with them is lost.

## The sensor: Suricata

`siem/suricata/process_pcaps.py` runs Suricata 8.0.7 on each capture, with the ET Open rules (about 53,000) and Suricata's own.

- **The company network is `192.168.10.0/24`**, that of the CIC-IDS-2017 victims. Suricata's default value also contains `172.16.0.0/12`, which would make the attacker (172.16.0.1, the firewall) a company machine.
- **Checksums are not verified** (`-k none`), and the seven rules that flag an invalid checksum are disabled (`siem/suricata/disable.conf`). The machines that recorded the dataset let the network card compute these checksums: most recorded packets carry a wrong one. These rules raised about ten million alerts per day, all about the recording and none about the network.
- **Only alerts are written**, with the context useful to triage: the flow counters, the application layer (HTTP, TLS, DNS...) and the rule metadata.

Result: 138,706 alerts over the five days, from 20,671 (Tuesday) to 42,523 (Thursday), and 118 distinct signatures.

## The SIEM: Wazuh

`siem/wazuh/` takes the "single-node" configuration of wazuh-docker 4.14.9. It differs on three points: the manager reads Suricata's alerts (`/var/log/suricata/eve.json`), the modules that inspect the manager's own container are stopped, and the certificates are read from the folder created by the `wazuh-certs` service (`siem/wazuh/certs`, outside Git).

The connector uses the index's `readall` user: it can read, and the index refuses it any write and any administration (HTTP 403). The passwords are the wazuh-docker demonstration ones: this installation only runs on the machine, with simulated data.

## Labelling

`label_alerts.py` matches each alert to the CIC-IDS-2017 flow it belongs to. An alert whose flow is labelled as an attack is a real alert; an alert whose flow is `BENIGN` is a false alarm.

- **Same connection**: same addresses, ports and protocol, in either direction (Suricata and CICFlowMeter do not always pick the same source).
- **At the same time**: the flow was open at the moment of the alert. The CSVs give flow start times to the minute (to the second on Monday): a one-minute margin is allowed.
- **Time**: the CSVs are in the lab's local time (UTC−3 in July), on a 12-hour clock without AM or PM ("3:30" is 3:30 pm). With this offset, 97.7% of the alerts that have an address find their flow, against less than 0.5% with UTC−2 or UTC−4.

| Alerts | Count |
| --- | --- |
| Real alerts | 32,672 |
| False alarms | 66,580 |
| Without address (non-IP frames) | 37,134 |
| With address, no flow found (mostly ICMP, which CICFlowMeter did not record) | 2,320 |

## Triage

`backend/triage.py` passes each alert through three tiers. The model only gives a number; simple code decides.

### 1. Rules

They close the obvious noise, without computation: non-IP frames, and nine signature families (informational `ET INFO` rules, `ET JA3` TLS fingerprints, `ET DNS` queries, `ET USER_AGENTS`, and the Kerberos, QUIC, SMB, ICMP and application protocol anomalies).

Each family was checked against the labelled alerts: none of its alerts belongs to an attack. The rules close 56,268 alerts (40.6%), none of them real. Families that mix both, such as TCP anomalies (`SURICATA STREAM`), which are also the trace of denials of service, are left to the model.

The severity given by the rule authors is not enough for this sorting: FTP brute-force alerts, for example, are marked "Informational".

### 2. Model

A `HistGradientBoostingClassifier`, trained by `train_alert_triage.py` with the functions of `train_threat_detection.py`. It reads 20 numbers per alert (`backend/alert_features.py`):

- what the alert says: signature, family, category, severities, protocols, destination port;
- the flow: direction (internal or external), packets and bytes in each direction, flow age;
- the context, as an analyst looks at it: alerts from the same source in the last minute, number of distinct signatures and destination ports, alerts between the same two machines, alerts of the same signature.

The context is counted in the alerts' order of arrival. When the traffic time goes back by more than an hour, the capture has started over (the replay restarts from the beginning): the context starts from zero, as the incidents do. Without this, the alerts of the previous pass were never forgotten and a source's counters added up over the whole pass: the burst rule escalated 102,965 false alarms out of a million, and the model read the same inflated counters. An alert a few minutes late (250 out of a million) is counted with the others.

Addresses are not given to it: in CIC-IDS-2017 all attacks come from the same machines, and a model that saw them would learn those machines rather than what the alerts say.

It gives the probability of each label: `BENIGN` or the attack. The probability that the alert is real is 1 − P(`BENIGN`).

The five numbers that are codes for names (signature, family, category, protocol, application protocol) are given to it as categories, behind an `OrdinalEncoder`: a tree has no use for the order of these codes, and a never-seen code becomes a missing value. Training is regularised (`l2_regularization`), without which boosting diverges under balanced weights, where a rare attack weighs thousands of alerts. The same model was compared with LightGBM, XGBoost and CatBoost, each with the same data, the same weights and the same checkpoint: on the held-out days, at the chosen threshold, they escalate 99.3% to 99.6% of real alerts and close 89.1% to 89.4% of false alarms (CatBoost: 85.5%). The chosen model leads (99.6%), CatBoost, just behind, trains twenty times slower, and none of them justifies an extra dependency.

### 3. Checkpoint

The alert is escalated to the analysts ("New" state) if any of these conditions is true; otherwise it is closed.

| Condition | Value | Why |
| --- | --- | --- |
| Probability that it is real | ≥ 0.01 | The model's decision: it closes an alert only if it gives it less than one chance in a hundred of being real. Between 0.5 and 0.01, on the held-out days, escalated real alerts go from 99.4% to 99.6% and closed false alarms from 89.4% to 89.1%; all the real alerts of the test are escalated. The real alerts still missed are below 0.01: no threshold reaches them. |
| Signature seen by the model | fewer than 20 times | The model only knows the signatures of its training: a new kind of attack looks like a false alarm to it. |
| Alerts from the same source in the last minute | ≥ 50 | A burst of ordinary alerts (TCP anomalies during a denial of service) is not ordinary. |

The reason for each decision is recorded with the alert; the dashboard shows it when hovering over its state.

## Incidents

Escalated alerts are grouped into incidents as they arrive: those the model recognised as the same attack between two machines, bursts from the same source, alerts of a new signature. Over a week of traffic, about 36,000 escalated alerts become 291 incidents, and each attack fits in one to two and a half of them. See `Doc/incidents.md`.

## Analyst feedback

Analysts act on an alert, on it and its likes (same signature, same source), or on a whole incident: acknowledge it, close it with a verdict (real attack, legitimate activity, false alarm), reopen it, add a note. Nothing is written to the SIEM: actions stay in the harness database (`backend/actions.py`), and the Activity page lists them.

### The review sample

Analysts only see what triage escalates: their verdicts say whether the escalations were right, never whether triage closed an attack. A small share of what triage closes is therefore drawn at random (`backend/review.py`): one alert in 200 closed by the model, one in 1,000 closed by the rules (their families were checked against the labels and closed no attack). These alerts stay closed, and an analyst checks them from the Detection page ("See the alerts to review", or the "closed alerts to review" recommendation):

- **"Confirm closure"** with the verdict false alarm or legitimate activity: triage was right;
- **"Reopen"**: it was an attack, triage had missed it. It returns among the new ones, and triage counts one reopened closed alert.

### A model's verdicts

Until the analysts have given the 50 verdicts a retraining requires, the tier 3 model can give them in their place (`backend/ai_analyst.py`, "Verdicts by the model" button on the Detection page): it reads each alert as the assistant reads it (the case file of `backend/assistant.py`), gives the verdict an analyst would give, and that verdict is written as an analyst's, signed with the model's name. An escalated alert is closed with its verdict; a review-sample alert is confirmed, or reopened if the model sees an attack in it. Each run judges a hundred alerts, half from the review sample, half among the open alerts, one per signature and source. The Activity page shows these verdicts, and an analyst can reopen what the model closed.

As for the second opinion, the model must first be measured: the `verdicts` test of the evaluation (see "Evaluating the models" in `Doc/assistant.md`) asks it about labelled replay alerts, escalated or closed, real or not, and counts its correct answers. Below 90%, the button stays disabled. Retraining then keeps its gate: the classifier retrained on these verdicts replaces the current one only if it does no worse. The model's instructions ask it, when in doubt, to prefer "real attack": an attack closed by mistake costs more than an escalated false alarm.

### Retraining the classifier

`ml/triage/retrain.py` retrains the classifier with the analysts' verdicts, and keeps the new model only if it does no worse than the current one. The "Retrain" button on the Detection page launches it (a long job, whose progress the page follows), once at least 50 verdicts have been gathered on alerts the model decided; on the command line:

```
docker compose exec api python -m ml.triage.retrain
```

- **The data**: the labelled CIC-IDS-2017 alerts, and the alerts that have a verdict, with the numbers the classifier read for them. A false alarm or a legitimate activity is `BENIGN`; a real attack takes the name of the attack the model found closest. An action applied at once to thousands of similar alerts would outweigh everything else: each signature contributes at most 200 alerts of each label.
- **The check**: on each CIC-IDS-2017 day, a model trained without that day (and without that day's verdicts) must escalate as many real alerts as the reference test of `train_alert_triage.py`, within 0.5 point, and close as many false alarms, within 1 point; and on a fifth of the verdicts set aside, the checkpoint must agree with the analysts at least as often as it does with the current model.
- **The result**: a candidate that passes replaces the model in `models/`; the old one is kept in `models/history/`, and the API's triage uses the new one from its next alerts on, without restarting. Each retraining is recorded, kept or not, with the reason (`retrainings` table, shown on the Detection page).
- **What travels with the repository**: the model of the triage (`models/alert_triage.joblib`), its signature counts, its reference test and its scores are committed, so a fresh clone triages with the latest retrained model without training anything. The verdicts that made it are in `models/verdicts.json`, written again after each verdict and read back before a retraining into a database that lacks them: the alerts of the replay keep the same key (time, signature, connection) on every machine, and each verdict goes to the first copy of its alert without one. By hand: `docker compose exec api python -m backend.verdicts_file import`. The flow models of `ml/flows/` are not committed: their scripts rebuild them in minutes.

First retraining, on 100 verdicts given by Opus 5.5 (97 false alarms, 3 attacks): the candidate passed. Day by day, with a model trained without that day, it escalated 97.2% of Friday's real alerts (reference 96.8%) and 97.9% of Wednesday's (97.6%), 100% on Tuesday and Thursday like the reference, and closed as many false alarms within a tenth of a point (Monday, without attacks, 96.7% against 97.1%). On the 20 verdicts held out, the candidate and the current model both agreed with the analyst 70% of the time.

## Results

On the 80,443 alerts that pass the rules and have a flow.

**Test alerts drawn at random** (20%, as in `train_threat_detection.py`): 100% of real alerts escalated, 88.8% of false alarms closed. This figure is optimistic: an attack raises bursts of nearly identical alerts, and the test alerts have near-copies among the training ones.

**Each day tested with a model trained on the other days.** Each CIC-IDS-2017 day has its own attacks: this test measures what triage does with a kind of attack it has never seen.

| Day | Attacks | Real alerts escalated | False alarms closed |
| --- | --- | --- | --- |
| Monday | none | – | 97.1% |
| Tuesday | FTP-Patator, SSH-Patator | 100% | 88.0% |
| Wednesday | DoS, Heartbleed | 97.6% | 87.6% |
| Thursday | Web attacks, Infiltration | 100% | 92.3% |
| Friday | Bot, PortScan, DDoS | 96.8% | 83.4% |

Table measured at threshold 0.1. At threshold 0.01, chosen since, the five days together give 99.6% of real alerts escalated and 89.1% of false alarms closed; `train_alert_triage.py` refreshes the table and the evaluation shown on the Detection page.

Without the last two checkpoint conditions, the model alone escalated only 0.4% to 4% of the Tuesday, Wednesday and Thursday attacks: it took them for false alarms.

**End to end, on the replay** (at threshold 0.1). The 1,013,518 replayed alerts (seven times the week, in ten passes), run again through the whole triage (rules, model, checkpoint) and compared with the labels: 100% of the 249,853 real alerts escalated, all by the model itself, 94.6% of the 763,657 false alarms closed, and 85.8% of escalated alerts are real. The escalated false alarms come from the model (21,557), from the burst rule (18,862) and from new signatures (854). These figures are optimistic: the model has seen these alerts (see the limits); on attacks it has never seen, the figures of the table above are the ones that count.

## Limits

- **The dashboard's model has seen the replayed alerts.** It is trained on 80% of the five days' alerts, then the replay presents them all to it. Its live decisions therefore look better than they would be; the honest figures are those of the day-by-day test.
- **The labels come from CICFlowMeter**, which has known labelling errors; they carry over into the alert labels.
- **The burst rule also escalates false alarms**, for example when a web server returns many responses in one minute. That is the price of denials of service unknown to the model.
- **A single connector**, for Wazuh. Another SIEM needs another `WazuhIndexer` in `backend/stream.py`; triage does not change.
- **Retraining only learns from alerts the model decided.** Those the rules close are not part of its training, and a rule error is only fixed by changing the rules.
- **Verdicts on a replayed dataset**: a replayed alert comes back on every pass, with the same numbers. Verdicts given on one pass hold for the following ones, which would not happen with real traffic.

---

<a id="français"></a>
[English](#english) · [Français](#français)

# Flux d'alertes : de la capture réseau au tableau de bord

Le tableau de bord affiche les alertes d'un vrai SIEM, Wazuh, et la décision du triage pour chacune. Pour le démontrer sans réseau d'entreprise, le projet simule l'entreprise : son capteur réseau (Suricata) et son SIEM (Wazuh) tournent dans Docker et voient le trafic enregistré de CIC-IDS-2017, rejoué comme s'il passait maintenant.

```
captures CIC-IDS-2017 ─▶ Suricata ─▶ data/suricata/<jour>/eve.json ─▶ rejeu ─▶ Wazuh (SIEM)
                                                                                     │ lecture seule
tableau de bord ◀─ base des alertes ◀─ triage (règles, modèle, point de contrôle) ◀─ connecteur
                         │
                         └─▶ incidents (les alertes transmises qui racontent une même histoire)
```

| Dossier | Rôle |
| --- | --- |
| `siem/` | L'entreprise simulée : le capteur (`siem/suricata`), le SIEM (`siem/wazuh`) et le rejeu (`siem/replay_alerts.py`). |
| `backend/` | Le harnais : le connecteur (`stream.py`), le triage (`triage.py`, `alert_features.py`), l'API. |
| `ml/triage/` | La préparation des données et du modèle : `label_alerts.py`, `train_alert_triage.py`, et le réentraînement avec les verdicts des analystes (`retrain.py`). |
| `ml/evaluation/` | La mesure des incidents (`evaluate_incidents.py`) et des modèles de langue (`evaluate_llm.py`). |

Le harnais ne fait que lire le SIEM : il interroge l'index de Wazuh avec un utilisateur qui n'a pas le droit d'écrire, et ne modifie rien dans le SIEM.

## Préparer les données (une seule fois)

Docker est nécessaire (voir `Doc/docker.md`). Toutes les commandes se lancent depuis le dossier du projet.

### 1. Le jeu de données

Le dossier du jeu de données est à côté du projet, dans `../CIC-IDS-2017` :

```
CIC-IDS-2017/
    PCAPs/                         les cinq captures, de Monday-WorkingHours.pcap à Friday-WorkingHours.pcap
    GeneratedLabelledFlows/
        TrafficLabelling_/         les huit CSV de flux étiquetés, avec adresses et horodatages
```

Les deux se téléchargent sur https://www.unb.ca/cic/datasets/ids-2017.html (dossiers `PCAPs` et `CSVs/GeneratedLabelledFlows.zip`). Pour un autre emplacement, définir la variable `CIC_DIR` avant les commandes `docker compose` (par exemple `$env:CIC_DIR="D:\CIC-IDS-2017"` dans PowerShell, `export CIC_DIR=/data/CIC-IDS-2017` sous Linux ou macOS).

Les captures font environ 50 Go. Le SIEM et les images Docker demandent environ 8 Go de plus.

### 2. Faire lire les captures à Suricata

```
docker compose run --rm suricata
```

Compter environ cinq minutes par jour. Les alertes de chaque jour sont écrites dans `data/suricata/<jour>/eve.json`. Un jour déjà traité est sauté : une capture ajoutée plus tard ne coûte que son propre jour. `FORCE=1` les retraite tous.

### 3. Étiqueter les alertes

```
docker compose run --rm api python -m ml.triage.label_alerts
```

Chaque alerte est rattachée au flux étiqueté de CIC-IDS-2017 auquel elle appartient (voir « Étiquetage » plus bas). Le résultat est dans `data/alerts_training.sqlite`.

### 4. Entraîner le modèle de triage

```
docker compose run --rm api python -m ml.triage.train_alert_triage
```

Le modèle et ses résultats sont écrits dans `models/`. Le script affiche les deux évaluations décrites plus bas.

## Lancer le flux

```
docker compose --profile siem up --build
```

Ouvrir http://localhost:5173. Le SIEM met une à deux minutes à démarrer. Les alertes apparaissent ensuite au fil du rejeu, avec leur décision.

L'interface de Wazuh lui-même est sur https://localhost:5601 (utilisateur `admin`, mot de passe `SecretPassword` ; le navigateur signale un certificat inconnu, fabriqué sur la machine).

Le rejeu se règle par des variables, définies avant la commande :

| Variable | Défaut | Effet |
| --- | --- | --- |
| `REPLAY_SPEED` | 60 | Combien de fois plus vite que la capture : une heure de trafic par minute. |
| `REPLAY_MAX_RATE` | 50 | Au plus ce nombre d'alertes par seconde, pour qu'une rafale ne submerge pas le SIEM. |
| `REPLAY_FROM` | début | Commencer à ce moment de la capture, en UTC. `2017-07-06T12:00` est le jeudi à 9 h, au début des attaques web. |

Une fois la dernière alerte envoyée, le rejeu recommence au début.

`docker compose --profile siem down` arrête tout. La base des alertes est dans le volume `harness-data` (voir `Doc/docker.md`). Pour vider le tableau de bord, arrêter l'API puis supprimer le volume (`docker volume rm` suivi du nom que lui donne Docker, visible avec `docker volume ls`) : le connecteur relit alors toutes les alertes du SIEM. Ce que les analystes en avaient fait est perdu.

## Le capteur : Suricata

`siem/suricata/process_pcaps.py` lance Suricata 8.0.7 sur chaque capture, avec les règles ET Open (environ 53 000) et celles de Suricata.

- **Le réseau de l'entreprise est `192.168.10.0/24`**, celui des victimes de CIC-IDS-2017. La valeur par défaut de Suricata contient aussi `172.16.0.0/12`, qui ferait de l'attaquant (172.16.0.1, le pare-feu) une machine de l'entreprise.
- **Les sommes de contrôle ne sont pas vérifiées** (`-k none`), et les sept règles qui signalent une somme invalide sont désactivées (`siem/suricata/disable.conf`). Les machines qui ont enregistré le jeu de données laissaient la carte réseau calculer ces sommes : la plupart des paquets enregistrés en portent une fausse. Ces règles levaient environ dix millions d'alertes par jour, toutes sur l'enregistrement et aucune sur le réseau.
- **Seules les alertes sont écrites**, avec le contexte utile au triage : les compteurs du flux, la couche applicative (HTTP, TLS, DNS…) et les métadonnées de la règle.

Résultat : 138 706 alertes sur les cinq jours, de 20 671 (mardi) à 42 523 (jeudi), et 118 signatures différentes.

## Le SIEM : Wazuh

`siem/wazuh/` reprend la configuration « single-node » de wazuh-docker 4.14.9. Elle change sur trois points : le gestionnaire lit les alertes de Suricata (`/var/log/suricata/eve.json`), les modules qui inspectent le conteneur du gestionnaire lui-même sont arrêtés, et les certificats sont lus dans le dossier créé par le service `wazuh-certs` (`siem/wazuh/certs`, hors de Git).

Le connecteur utilise l'utilisateur `readall` de l'index : il peut lire, et l'index lui refuse toute écriture et toute administration (HTTP 403). Les mots de passe sont ceux de démonstration de wazuh-docker : cette installation ne tourne que sur la machine, avec des données simulées.

## Étiquetage

`label_alerts.py` rattache chaque alerte au flux de CIC-IDS-2017 auquel elle appartient. Une alerte dont le flux est étiqueté comme une attaque est une vraie alerte ; une alerte dont le flux est `BENIGN` est une fausse alerte.

- **Même connexion** : mêmes adresses, ports et protocole, dans un sens ou dans l'autre (Suricata et CICFlowMeter ne choisissent pas toujours la même source).
- **Au même moment** : le flux était ouvert à l'instant de l'alerte. Les CSV donnent le début des flux à la minute près (à la seconde le lundi) : une marge d'une minute est laissée.
- **Heure** : les CSV sont à l'heure locale du laboratoire (UTC−3 en juillet), sur une horloge de 12 heures sans AM ni PM (« 3:30 » est 15 h 30). Avec ce décalage, 97,7 % des alertes qui ont une adresse trouvent leur flux, contre moins de 0,5 % avec UTC−2 ou UTC−4.

| Alertes | Nombre |
| --- | --- |
| Vraies alertes | 32 672 |
| Fausses alertes | 66 580 |
| Sans adresse (trames non IP) | 37 134 |
| Avec adresse, sans flux trouvé (surtout de l'ICMP, que CICFlowMeter n'a pas enregistré) | 2 320 |

## Triage

`backend/triage.py` fait passer chaque alerte par trois étages. Le modèle ne donne qu'un nombre ; du code simple décide.

### 1. Règles

Elles ferment le bruit évident, sans calcul : les trames non IP, et neuf familles de signatures (règles informatives `ET INFO`, empreintes TLS `ET JA3`, requêtes `ET DNS`, `ET USER_AGENTS`, et les anomalies des protocoles Kerberos, QUIC, SMB, ICMP et applicatifs).

Chaque famille a été vérifiée sur les alertes étiquetées : aucune de ses alertes n'appartient à une attaque. Les règles ferment 56 268 alertes (40,6 %), dont aucune vraie. Les familles qui mélangent les deux, comme les anomalies TCP (`SURICATA STREAM`), qui sont aussi la trace des dénis de service, sont laissées au modèle.

La sévérité donnée par les auteurs des règles ne suffit pas pour ce tri : les alertes de force brute FTP, par exemple, sont marquées « Informational ».

### 2. Modèle

Un `HistGradientBoostingClassifier`, entraîné par `train_alert_triage.py` avec les fonctions de `train_threat_detection.py`. Il lit 20 nombres par alerte (`backend/alert_features.py`) :

- ce que dit l'alerte : signature, famille, catégorie, sévérités, protocoles, port de destination ;
- le flux : sens (interne ou externe), paquets et octets dans chaque sens, âge du flux ;
- le contexte, comme un analyste le regarde : alertes de la même source dans la dernière minute, nombre de signatures et de ports de destination différents, alertes entre les deux mêmes machines, alertes de la même signature.

Le contexte est compté dans l'ordre d'arrivée des alertes. Quand l'heure du trafic recule de plus d'une heure, la capture a recommencé (le rejeu repart du début) : le contexte repart de zéro, comme les incidents. Sans cela, les alertes de la passe précédente n'étaient jamais oubliées et les compteurs d'une source s'additionnaient sur toute la passe : la règle des rafales transmettait 102 965 fausses alertes sur un million, et le modèle lisait les mêmes compteurs gonflés. Une alerte en retard de quelques minutes (250 sur un million) est comptée avec les autres.

Les adresses ne lui sont pas données : dans CIC-IDS-2017 toutes les attaques viennent des mêmes machines, et un modèle qui les verrait apprendrait ces machines plutôt que ce que disent les alertes.

Il donne la probabilité de chaque étiquette : `BENIGN` ou l'attaque. La probabilité que l'alerte soit vraie est 1 − P(`BENIGN`).

Les cinq nombres qui sont des codes de noms (signature, famille, catégorie, protocole, protocole applicatif) lui sont donnés comme des catégories, derrière un `OrdinalEncoder` : un arbre n'a rien à faire de l'ordre de ces codes, et un code jamais vu devient une valeur manquante. L'entraînement est régularisé (`l2_regularization`), sans quoi le boosting diverge sous les poids équilibrés, où une attaque rare pèse des milliers d'alertes. Le même modèle a été comparé à LightGBM, XGBoost et CatBoost, chacun avec les mêmes données, les mêmes poids et le même point de contrôle : sur les jours tenus à l'écart, au seuil retenu, ils transmettent de 99,3 % à 99,6 % des vraies alertes et ferment de 89,1 % à 89,4 % des fausses (CatBoost : 85,5 %). Le modèle retenu est en tête (99,6 %), CatBoost, juste derrière, s'entraîne vingt fois plus lentement, et aucun n'apporte de dépendance de plus.

### 3. Point de contrôle

L'alerte est transmise aux analystes (état « Nouvelle ») si l'une de ces conditions est vraie ; sinon elle est fermée.

| Condition | Valeur | Pourquoi |
| --- | --- | --- |
| Probabilité qu'elle soit vraie | ≥ 0,01 | La décision du modèle : il ne ferme une alerte que s'il lui donne moins d'une chance sur cent d'être vraie. Entre 0,5 et 0,01, sur les jours tenus à l'écart, les vraies alertes transmises passent de 99,4 % à 99,6 % et les fausses alertes fermées de 89,4 % à 89,1 % ; toutes les vraies alertes du test sont transmises. Les vraies alertes encore manquées sont sous 0,01 : aucun seuil ne les atteint. |
| Signature vue par le modèle | moins de 20 fois | Le modèle ne connaît que les signatures de son entraînement : une nouvelle sorte d'attaque lui ressemble à une fausse alerte. |
| Alertes de la même source dans la dernière minute | ≥ 50 | Une rafale d'alertes ordinaires (anomalies TCP pendant un déni de service) n'est pas ordinaire. |

La raison de chaque décision est enregistrée avec l'alerte ; le tableau de bord l'affiche au survol de son état.

## Incidents

Les alertes transmises sont rangées en incidents à mesure qu'elles arrivent : celles que le modèle a reconnues comme une même attaque entre deux machines, les rafales d'une même source, les alertes d'une signature nouvelle. Sur une semaine de trafic, environ 36 000 alertes transmises deviennent 291 incidents, et chaque attaque tient dans un à deux et demi d'entre eux. Voir `Doc/incidents.md`.

## Retour des analystes

Les analystes agissent sur une alerte, sur elle et ses semblables (même signature, même source), ou sur tout un incident : la prendre en charge, la fermer avec un verdict (vraie attaque, activité légitime, fausse alerte), la rouvrir, y ajouter une note. Rien n'est écrit dans le SIEM : les actions restent dans la base du harnais (`backend/actions.py`), et la page Journal les liste.

### L'échantillon de contrôle

Les analystes ne voient que ce que le triage transmet : leurs verdicts disent si les transmissions étaient justes, jamais si le triage a fermé une attaque. Une petite part de ce que le triage ferme est donc tirée au hasard (`backend/review.py`) : une alerte sur 200 fermées par le modèle, une sur 1 000 fermées par les règles (leurs familles ont été vérifiées sur les étiquettes et n'ont fermé aucune attaque). Ces alertes restent fermées, et un analyste les vérifie depuis la page Détection (« Voir les alertes à vérifier », ou la recommandation « alertes fermées à vérifier ») :

- **« Confirmer la fermeture »** avec le verdict fausse alerte ou activité légitime : le triage avait raison ;
- **« Rouvrir »** : c'était une attaque, le triage l'avait manquée. Elle revient parmi les nouvelles, et le triage compte une alerte fermée rouverte.

### Les verdicts d'un modèle

Tant que les analystes n'ont pas donné les 50 verdicts qu'un réentraînement demande, le modèle de l'étage 3 peut les donner à leur place (`backend/ai_analyst.py`, bouton « Verdicts par le modèle » de la page Détection) : il lit chaque alerte comme l'assistant la lit (le dossier de `backend/assistant.py`), donne le verdict qu'un analyste donnerait, et ce verdict est écrit comme celui d'un analyste, signé du nom du modèle. Une alerte transmise est fermée avec son verdict ; une alerte de l'échantillon de contrôle est confirmée, ou rouverte si le modèle y voit une attaque. Chaque passage juge cent alertes, pour moitié dans l'échantillon de contrôle, pour moitié parmi les alertes ouvertes, une par signature et source. Le journal montre ces verdicts, et un analyste peut rouvrir ce que le modèle a fermé.

Comme pour le second avis, le modèle doit d'abord être mesuré : l'épreuve `verdicts` de l'évaluation (voir « Évaluer les modèles » dans `Doc/assistant.md`) l'interroge sur des alertes du rejeu étiquetées, transmises ou fermées, vraies ou non, et compte ses bonnes réponses. En dessous de 90 %, le bouton reste fermé. Le réentraînement garde ensuite sa porte : le classifieur réentraîné sur ces verdicts ne remplace l'actuel que s'il ne fait pas moins bien. La consigne du modèle lui demande, dans le doute, de préférer « vraie attaque » : une attaque fermée par erreur coûte plus qu'une fausse alerte transmise.

### Réentraîner le classifieur

`ml/triage/retrain.py` réentraîne le classifieur avec les verdicts des analystes, et ne garde le nouveau modèle que s'il ne fait pas moins bien que l'actuel. Le bouton « Réentraîner » de la page Détection le lance (un travail long, dont la page suit l'avancement), une fois réunis au moins 50 verdicts sur des alertes que le modèle a décidées ; en ligne de commande :

```
docker compose exec api python -m ml.triage.retrain
```

- **Les données** : les alertes étiquetées de CIC-IDS-2017, et les alertes qui ont un verdict, avec les nombres que le classifieur a lus pour elles. Une fausse alerte ou une activité légitime est `BENIGN` ; une vraie attaque prend le nom de l'attaque que le modèle a trouvée la plus proche. Une action appliquée d'un coup à des milliers d'alertes semblables pèserait plus que tout le reste : chaque signature apporte au plus 200 alertes de chaque étiquette.
- **Le contrôle** : sur chaque jour de CIC-IDS-2017, un modèle entraîné sans ce jour (et sans les verdicts de ce jour) doit transmettre autant de vraies alertes que le test de référence de `train_alert_triage.py`, à 0,5 point près, et fermer autant de fausses alertes, à 1 point près ; et sur un cinquième des verdicts mis de côté, le point de contrôle doit être d'accord avec les analystes au moins aussi souvent qu'avec le modèle actuel.
- **Le résultat** : un candidat qui passe remplace le modèle de `models/` ; l'ancien est gardé dans `models/history/`, et le triage de l'API prend le nouveau dès ses alertes suivantes, sans redémarrer. Chaque réentraînement est enregistré, gardé ou non, avec la raison (table `retrainings`, affichée sur la page Détection).
- **Ce qui voyage avec le dépôt** : le modèle du triage (`models/alert_triage.joblib`), ses comptes de signatures, son test de référence et ses scores sont versionnés, si bien qu'un clone frais trie avec le dernier modèle réentraîné sans rien entraîner. Les verdicts qui l'ont fait sont dans `models/verdicts.json`, réécrit après chaque verdict et relu avant un réentraînement dans une base qui ne les a pas : les alertes du rejeu gardent la même clé (heure, signature, connexion) sur chaque machine, et chaque verdict va à la première copie de son alerte qui n'en a pas. À la main : `docker compose exec api python -m backend.verdicts_file import`. Les modèles des flux de `ml/flows/` ne sont pas versionnés : leurs scripts les refont en quelques minutes.

Premier réentraînement, sur 100 verdicts donnés par Opus 5.5 (97 fausses alertes, 3 attaques) : le candidat est passé. Jour par jour, avec un modèle entraîné sans ce jour, il a transmis 97,2 % des vraies alertes du vendredi (référence 96,8 %) et 97,9 % de celles du mercredi (97,6 %), 100 % le mardi et le jeudi comme la référence, et fermé autant de fausses alertes à un dixième de point près (le lundi, sans attaque, 96,7 % contre 97,1 %). Sur les 20 verdicts mis de côté, le candidat et le modèle actuel étaient d'accord avec l'analyste 70 % du temps l'un comme l'autre.

## Résultats

Sur les 80 443 alertes qui passent les règles et ont un flux.

**Alertes de test tirées au hasard** (20 %, comme dans `train_threat_detection.py`) : 100 % des vraies alertes transmises, 88,8 % des fausses alertes fermées. Ce chiffre est optimiste : une attaque lève des rafales d'alertes presque identiques, et les alertes de test ont des quasi-copies parmi celles de l'entraînement.

**Chaque jour testé avec un modèle entraîné sur les autres jours.** Chaque jour de CIC-IDS-2017 a ses propres attaques : ce test mesure ce que fait le triage d'une sorte d'attaque qu'il n'a jamais vue.

| Jour | Attaques | Vraies alertes transmises | Fausses alertes fermées |
| --- | --- | --- | --- |
| Lundi | aucune | – | 97,1 % |
| Mardi | FTP-Patator, SSH-Patator | 100 % | 88,0 % |
| Mercredi | DoS, Heartbleed | 97,6 % | 87,6 % |
| Jeudi | Attaques web, Infiltration | 100 % | 92,3 % |
| Vendredi | Bot, PortScan, DDoS | 96,8 % | 83,4 % |

Tableau mesuré au seuil 0,1. Au seuil 0,01, retenu depuis, les cinq jours donnent ensemble 99,6 % des vraies alertes transmises et 89,1 % des fausses alertes fermées ; `train_alert_triage.py` rafraîchit le tableau et l'évaluation qu'affiche la page Détection.

Sans les deux dernières conditions du point de contrôle, le modèle seul ne transmettait que 0,4 % à 4 % des attaques de mardi, mercredi et jeudi : il les prenait pour des fausses alertes.

**Bout en bout, sur le rejeu** (au seuil 0,1). Les 1 013 518 alertes rejouées (sept fois la semaine, en dix passes), repassées dans tout le triage (règles, modèle, point de contrôle) et comparées aux étiquettes : 100 % des 249 853 vraies alertes transmises, toutes par le modèle lui-même, 94,6 % des 763 657 fausses alertes fermées, et 85,8 % des alertes transmises sont vraies. Les fausses alertes transmises le sont par le modèle (21 557), par la règle des rafales (18 862) et par les signatures nouvelles (854). Ces chiffres sont optimistes : le modèle a vu ces alertes (voir les limites) ; sur des attaques qu'il n'a jamais vues, ce sont les chiffres du tableau ci-dessus qui comptent.

## Limites

- **Le modèle du tableau de bord a vu les alertes rejouées.** Il est entraîné sur 80 % des alertes des cinq jours, puis le rejeu les lui présente toutes. Ses décisions en direct paraissent donc meilleures que ce qu'elles seraient ; les chiffres honnêtes sont ceux du test jour par jour.
- **Les étiquettes viennent de CICFlowMeter**, dont des erreurs d'étiquetage sont connues ; elles se retrouvent dans celles des alertes.
- **La règle des rafales transmet aussi des fausses alertes**, par exemple quand un serveur web renvoie beaucoup de réponses en une minute. C'est le prix des dénis de service inconnus du modèle.
- **Un seul connecteur**, pour Wazuh. Un autre SIEM demande un autre `WazuhIndexer` dans `backend/stream.py` ; le triage ne change pas.
- **Le réentraînement n'apprend que des alertes que le modèle a décidées.** Celles que les règles ferment ne font pas partie de son entraînement, et une erreur des règles ne se corrige qu'en changeant les règles.
- **Les verdicts d'un jeu de données rejoué** : une alerte rejouée revient à chaque passe, avec les mêmes nombres. Les verdicts donnés sur une passe valent pour les suivantes, ce qui n'arriverait pas avec du trafic réel.
