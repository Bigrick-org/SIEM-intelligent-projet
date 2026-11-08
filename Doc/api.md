<a id="english"></a>
[English](#english) · [Français](#français)

# SIEM API

The web interface reads alerts and incidents through this API, and analysts act through it. The code is in `backend/main.py` (alerts, dashboard, triage, activity log) and in `backend/routes/` (incidents, long jobs and reports). The response shapes are in `backend/schemas.py`, and the matching TypeScript types in `frontend/src/api.ts`: any change on one side must be carried over to the other.

Once the API is running, FastAPI publishes interactive documentation at http://localhost:8000/docs.

Alerts come from the SIEM, read by the connector (`backend/stream.py`) and decided by the triage (`backend/triage.py`). The stream is described in `Doc/flux-alertes.md`, incidents in `Doc/incidents.md`, language models in `Doc/assistant.md` and reports in `Doc/rapports.md`.

## An alert

| Field | Type | Description |
| --- | --- | --- |
| `id` | integer | Identifier of the alert in the dashboard. |
| `detected_at` | text | When the SIEM raised the alert, in ISO 8601 with time zone (`2026-10-17T22:03:46.760+00:00`). |
| `event_time` | text | When the sensor saw the packet, in the capture's time (`2017-07-06T15:56:14.663411+00:00`). |
| `signature_id` | integer | The identifier of this rule (`2009714`). |
| `signature` | text | The sensor rule that raised the alert (`ET WEB_SERVER Script tag in URI Possible Cross Site Scripting Attempt`). |
| `summary_en`, `summary_fr` | text | A short title for this signature, in English and in French (`XSS possible : balise script dans l'URL`). See `Doc/assistant.md`. |
| `category` | text | The category of this rule (`Web Application Attack`). |
| `severity` | text | `low`, `medium`, `high` or `critical`, from the severity given by the rule's authors. |
| `src_ip`, `src_port` | text, integer | Source of the packet. `null` for a non-IP frame. |
| `dest_ip` | text | Destination of the packet. `null` for a non-IP frame. |
| `destination_port` | integer | Destination port, 0 without a port. |
| `protocol` | text | `TCP`, `UDP`, `ICMP`… |
| `triage_tier` | text | The tier that decided: `rules` or `model`. |
| `triage_reason` | text | Why the alert was escalated or closed (`looks like Web Attack - XSS`, `burst: 53 alerts from this source in the last minute`…). |
| `confidence` | number or `null` | Probability that the alert is real, given by the model, from 0 to 1. `null` when a rule decided. |
| `predicted_attack` | text or `null` | The CIC-IDS-2017 attack the model finds closest. |
| `triage_action` | text | What the triage decided: `escalate` (escalated to the analysts) or `close`, whatever the analysts have done since. |
| `status` | text | `new`, `acknowledged` (taken on by an analyst) or `closed`. An alert the triage closes is `closed` on arrival. |
| `assignee` | text or `null` | The analyst who took it on, or closed it without taking it on. |
| `verdict` | text or `null` | The conclusion of the analyst who closed it: `true_positive` (real attack), `benign_positive` (real activity, but expected or authorized) or `false_positive` (the rule fired without the activity it describes). |
| `acknowledged_at`, `resolved_at` | text or `null` | When an analyst took it on, and when they closed it. |
| `incident_id` | integer or `null` | The incident of an escalated alert, once it has been filed there (see `Doc/incidents.md`). |
| `review` | integer or `null` | An alert closed by the triage, drawn at random for an analyst to check that it was not an attack: `1` waiting, `2` checked (see "Analyst feedback" in `Doc/flux-alertes.md`). |

Alerts are in the `alerts` table of the alerts SQLite database, and what the analysts did with them in `alert_events`. The schema is in `backend/db.py`. In Docker, the database is in the `harness-data` volume (`/var/lib/harness/alerts.sqlite`, see `Doc/docker.md`); started outside Docker, the API uses `data/alerts.sqlite`. `ALERTS_DB` points to another one.

## Alerts

### `GET /api/health`

Answers `{"status": "ok", "siem": "connected"}`. `siem` is the connector's state: `connected`, `unreachable: …` when the SIEM does not answer, or `disabled` when the API was started without a SIEM (`WAZUH_INDEXER_URL` not set).

### `GET /api/alerts`

Lists the alerts, most recent first by default. The given filters add up; the "Filters" button of the Alerts page gives the order and the fine filters (`sort` to `min_confidence`).

| Parameter | Default | Description |
| --- | --- | --- |
| `limit` | 50 | Number of alerts to return, from 1 to 200. |
| `offset` | 0 | Number of alerts to skip. |
| `signature` | none | Keep only this signature. |
| `severity` | none | Keep only this severity. |
| `status` | none | Keep only this state. |
| `incident` | none | Keep only the alerts of this incident (or of the one it was merged into). |
| `review` | none | `waiting`: the closed alerts drawn for a review, not yet checked; `checked`: those that have been. |
| `sort` | `recent` | The order: `recent` (most recent first), `oldest`, `severity` (most severe first, then most recent), `confidence` (highest model confidence first; alerts closed by the rules, without confidence, last). |
| `triage` | none | What the triage decided: `rules` (closed by the rules), `model` (closed by the model), `escalated` (escalated to the analysts). |
| `attack` | none | The attack the model judges most likely (`predicted_attack`, for example `PortScan`), whatever its confidence. |
| `address` | none | An IPv4 or IPv6 address, at the source or the destination of the alert. |
| `port` | none | The destination port. |
| `since`, `until` | none | The detection period, in ISO 8601 (`2026-10-17T22:00:00Z`); a time without a zone is read as UTC. |
| `min_confidence` | none | The model's minimum confidence, from 0 to 1. |

Response:

```json
{
  "total": 1187,
  "items": [
    {
      "id": 8306,
      "detected_at": "2026-10-17T22:03:46.760+00:00",
      "event_time": "2017-07-06T15:56:14.663411+00:00",
      "signature_id": 2023883,
      "signature": "ET PHISHING Possible Phishing Redirect Dec 13 2016",
      "summary_en": "Possible phishing redirect",
      "summary_fr": "Redirection d'hameçonnage possible",
      "category": "Possible Social Engineering Attempted",
      "severity": "critical",
      "src_ip": "104.23.129.81",
      "src_port": 80,
      "dest_ip": "192.168.10.9",
      "destination_port": 4842,
      "protocol": "TCP",
      "triage_tier": "model",
      "triage_reason": "signature new to the model (2 alerts of it in the training)",
      "confidence": 0.04,
      "predicted_attack": "Infiltration",
      "triage_action": "escalate",
      "status": "new",
      "assignee": null,
      "verdict": null,
      "acknowledged_at": null,
      "resolved_at": null,
      "incident_id": 1503,
      "review": null
    }
  ]
}
```

`total` is the number of alerts matching the filters, across all pages. An invalid filter value gives a 422 error.

### `GET /api/alerts/{id}`

Returns an alert in full, for its page. Answers 404 if the identifier does not exist. In addition to an alert's fields:

| Field | Description |
| --- | --- |
| `siem` | The alert as the SIEM recorded it: its Wazuh rule (`rule`) and the sensor's record (`data`: the flow, the HTTP, TLS, DNS… application layer, the rule's metadata). |
| `features` | The numbers the classifier read, and the number of alerts of this signature in the training (`signature_times_in_training`). |
| `history` | What the analysts did with it, oldest to most recent: `at`, `analyst`, `action`, `verdict`, `comment`, `batch_size` (the number of alerts the action was applied to at the same time), and `incident_id` when the action was on a whole incident. |
| `similar_open` | The number of other open alerts of the same signature and the same source. |
| `incident` | Its incident, as in the incident list, or `null`. |

### `POST /api/alerts/{id}/actions`

What an analyst does with an alert (`backend/actions.py`). Nothing is written to the SIEM: actions stay in the harness database.

```json
{ "action": "close", "verdict": "false_positive", "comment": "Scanner autorisé", "analyst": "Thomas", "similar": true }
```

| Action | For an alert | Effect |
| --- | --- | --- |
| `acknowledge` | new | Takes it on: `acknowledged`, in the analyst's name. |
| `close` | new or acknowledged | Closes it with a `verdict` (required). |
| `reopen` | closed | Puts it back among the new ones and clears its verdict. An alert drawn for a review then counts as checked: the triage had closed an attack. |
| `comment` | all | Adds a note (`comment`, required) to its history. |
| `review` | closed by the triage, drawn for a review, without a verdict | Confirms that it was not an attack: `verdict` is `false_positive` or `benign_positive`. The alert stays closed. |

`similar: true` also applies the action to the open alerts of the same signature and the same source (not for a note or a review). `analyst` is the name given in the interface settings. Answers with `applied` (the number of alerts changed) and `alert` (the alert, as `GET /api/alerts/{id}`); 404 for an unknown alert, 409 when the action does not apply to the alert in its state, or when its verdict or its text is missing.

### `GET /api/assistant`

Says whether the assistant can answer, and which models serve tiers 2 and 3.

```json
{
  "available": true,
  "provider": "lmstudio",
  "tier2_model": "qwen/qwen3.5-9b",
  "tier3_model": "qwen/qwen3.5-9b",
  "tier2_context": 8192,
  "tier3_context": 8192,
  "tier2_paused_until": null,
  "tier3_paused_until": null,
  "error": null
}
```

`error` explains why the assistant is not available: `LLM_PROVIDER` not set, server stopped, no chat model, requested model missing. `tierN_context` is the number of tokens the tier's model holds; `tierN_paused_until`, the time (in Unix seconds) until which a tier is paused after repeated failures (see `Doc/assistant.md`).

### `POST /api/chat`

Asks the assistant a question about what the analyst is looking at. The browser keeps the conversation and sends it whole, the latest question last, with the scope: the page, the item open on it (`id`) and the filters of its list as the page holds them (`filters`, the query parameters of `GET /api/alerts` or `GET /api/incidents`):

```json
{
  "scope": { "page": "incidents", "filters": { "kind": "attack", "status": "open" } },
  "messages": [{ "role": "user", "content": "Lequel ouvrir en premier ?" }],
  "lang": "fr"
}
```

`page` is one of `dashboard`, `incidents`, `incident`, `alerts`, `alert`, `detection`, `reports`, `report`, `journal` and `settings`; `incident`, `alert` and `report` take the `id` of the item. What the model is given for each page is in `Doc/assistant.md` ("The assistant on every page"). Answers 404 for an item that does not exist.

The answer arrives as it is written, one JSON object per line (`application/x-ndjson`): `{"type": "text", "text": "..."}` for each chunk, then `{"type": "done", "truncated": false}` (`truncated` is `true` when the length allowed to the model cut the answer), or `{"type": "error", "message": "..."}` if the model cannot answer. Answers 503 if no model is configured.

### `POST /api/alerts/{id}/chat`

The same, about one alert: the body has no scope.

### `GET /api/stats`

Returns the counts shown at the top of the alerts page. They are recounted at most every 5 seconds.

```json
{
  "total": 11108,
  "by_signature": [{ "name": "SURICATA Ethertype unknown", "count": 4506 }],
  "by_severity": [{ "name": "low", "count": 9300 }],
  "by_status": [{ "name": "closed", "count": 9921 }]
}
```

Each list is sorted from the highest count to the lowest.

## Incidents

The escalated alerts that tell the same story, grouped by the harness (`backend/incidents.py`, see `Doc/incidents.md`).

### `GET /api/incidents`

| Parameter | Default | Description |
| --- | --- | --- |
| `limit`, `offset` | 50, 0 | As for alerts. |
| `kind` | none | `attack` (an attack the model recognized), `burst` (a burst from one source), `new_signature` (a signature new to the model) or `other`. |
| `status` | none | `new`, `acknowledged`, `closed`, or `open` (new and acknowledged). |
| `sort` | `recent` | `recent` (those that received alerts last, first), `severity` or `alerts`. |

Response: `total`, `counts` (the number of incidents of each kind in each state, whatever the filters: `{"attack": {"new": 101}, ...}`) and `items`, each:

| Field | Description |
| --- | --- |
| `id`, `kind` | Its number and its kind. |
| `status` | `new` as long as one of its alerts is new, `acknowledged` as long as one is acknowledged, `closed` when all are closed. |
| `severity`, `attack` | The highest severity of its alerts, and the attack the model recognized in most of them. |
| `alerts`, `new_alerts`, `acknowledged_alerts` | The number of its alerts, in total and in each open state. |
| `first_event`, `last_event` | The traffic time of its first and its last alert. |
| `first_detected`, `last_detected` | When the SIEM raised its first and its last alert. |
| `host_count`, `signature_count` | The number of hosts and of signatures of its alerts. |
| `main_chain` | The source, the destination and the signature (with its titles) of most of its alerts. |
| `title_en`, `title_fr`, `summary_en`, `summary_fr`, `named_by` | The title and summary the tier 2 model wrote, checked, and the model; `null` until it has written one (the interface then composes a title). |

### `GET /api/incidents/{id}`

An incident in full. An incident merged into another returns that one: its `id` then differs from the one requested. In addition to the list's fields:

| Field | Description |
| --- | --- |
| `chains`, `chain_count` | Its largest chains (one source, one destination, one signature: `alerts`, `first`, `last`, `port`, the signature's titles), and their number. |
| `internal_hosts`, `external_hosts` | The network's hosts and the outside addresses of its alerts, with their number of alerts. |
| `signatures`, `recognized` | Its signatures, and the attacks the model recognized in its alerts. |
| `timeline` | Its alerts per slice of traffic time: `start`, `slice_seconds`, `counts`. |
| `merged` | The incidents merged into this one. |
| `history` | What the analysts did with the whole incident. |
| `second_opinion` | The tier 3 model's opinion on the facts (`verdict`: `attack`, `ordinary` or `unsure`; `reasons_en`, `reasons_fr`), the model, and its share of correct answers on the labeled incidents of the replay (`accuracy`, `cases`, `measured_at`); `null` until there is one, or as long as the model does not reach 90% on that test. See `Doc/incidents.md`. |

### `POST /api/incidents/{id}/actions`

As for an alert (`acknowledge`, `close` with `verdict`, `reopen`, `comment`), applied to all the incident's alerts that are in a state where the action applies; a note is written only once. Answers with `applied` and `incident`.

## The dashboard pages

### `GET /api/dashboard`

The Dashboard figures (`backend/reports.py`), recounted at most every 30 seconds and after each analyst action: alerts received, triage decisions, hour-by-hour activity (`timeline`: per traffic hour, `rules`, `model`, `escalated` and, among the escalated ones, `attack`, those where the model recognized an attack), severity and recognized attacks of the escalated alerts, hosts involved, incidents (`incidents.by_kind`; `open_by_severity` and `open_attacks_by_severity`, from which the interface derives the threat level; `by_attack`, the recognized attacks with their incidents and their alerts, from which it derives the MITRE ATT&CK tactics; and the five open attacks to handle first in `top`), review of closed alerts (`review`), analyst response (delays, verdicts). `system` gives the state of the SIEM, the classifier and the language models (`models` as `GET /api/assistant`, `llm` as below).

### `GET /api/triage`

The Detection page. The detection rules (`signatures`: each signature that raised alerts, its alerts closed by the rules, by the classifier and escalated, the analysts' verdicts, its last alert, the number of its alerts in the training; recounted at most every two minutes), what each triage tier did, the checkpoint settings, the classifier (`classifier.card`: its algorithm, its classes, its inputs, its training date) and its evaluation, the signature titles, the incidents and their measure against the CIC-IDS-2017 labels (`incidents.evaluation`), the analysts' feedback (`feedback`: verdicts, reopened alerts, review, verdicts usable for retraining and the number needed), the latest retrainings (`retrainings`), and for the language models:

- `llm`: for each tier, its calls of the last 24 hours by outcome (`ok`, `truncated`, `empty`, `invalid_json`, `rejected`, `timeout`, `unavailable`, `error`, `stopped`) and by use (`title`, `incident`, `chat`, `report`, `evaluation`), their average duration, its last failure, its pause;
- `llm_evaluations`: the latest evaluations (`suite`, `tier`, `model`, `prompt_version`, `cases`, `score` from 0 to 1, `results`);
- `second_opinion`: whether tier 3's second opinions are written and displayed (`on`), the model, its measure on the `second_opinion` test (`measure`: `score`, `cases`, `at`, or `null`), the required share (`minimum_accuracy`) and the number of opinions written (`written`);
- `ai_analyst`: likewise for the verdicts the tier 3 model gives in place of the analysts (`verdicts` test, "A model's verdicts" in `Doc/flux-alertes.md`);
- `recommendations`: what the team could do, most urgent first (`backend/recommendations.py`). Each has a `kind` (`critical_attacks`, `review_waiting`, `model_failing`, `bursts`, `new_signatures`, `retrain_ready`, `noisy_signature`…), a `tone` (`critical`, `warning`, `info`) and the figures it cites; the interface writes it in its language.

### `GET /api/activity`

The activity log: the analysts' actions, most recent first. An action applied to several alerts (the similar ones, or a whole incident) is a single entry, with the number of alerts (`alerts`) and the incident (`incident`) when it was on one. Parameters `limit` (30) and `offset`.

## Long jobs and reports

A retraining, a report or an evaluation of the models takes from a few seconds to several minutes. It runs in the background (`backend/jobs.py`) and says where it is; the page follows it.

### `POST /api/jobs`

```json
{ "kind": "report", "lang": "fr" }
```

`kind` is `retrain` (retrain the classifier, see `Doc/flux-alertes.md`), `report` (write a report, in the language `lang`) or `evaluate` (evaluate the language models, see `Doc/assistant.md`). If a job of the same kind is already running, that one is returned. Response: the job, as below.

### `GET /api/jobs/{id}?after=0`

| Field | Description |
| --- | --- |
| `status` | `queued`, `running`, `done` or `failed`. |
| `stage`, `progress` | The current step and the progress, from 0 to 1. |
| `events` | Its messages after the one numbered `after`, oldest to most recent: `id`, `at`, `message`. |
| `result`, `error` | What it produced (`{"report_id": 3, "gate": "pass"}` for a report), or why it failed. |

`GET /api/jobs?kind=retrain&limit=10` lists the latest ones, without their messages. A job running when the API stops is marked as failed on its restart.

### `GET /api/reports`, `GET /api/reports/{id}`

The list of reports (`id`, `created_at`, `lang`, `gate`, `model`), and a report in full: its figures (`figures`), its main incidents, its days, the language models, and its summary (`summary`: `text`, `highlights`, `written_by`) with the checks it passed (`gate`, `checks`). See `Doc/rapports.md`.

### `GET /api/settings`, `PUT /api/settings/anthropic-key`, `DELETE /api/settings/anthropic-key`, `PUT /api/settings/tiers`

The Settings page (`backend/routes/settings.py`, "The Claude API" in `Doc/assistant.md`). `GET` gives:

| Field | Description |
| --- | --- |
| `local` | The local server: `provider`, `url`, `available`, `models` (those it offers), `error`. |
| `anthropic` | The Claude API without its key: `configured` (a key is in place), `active` (the API accepts it), `models` (those it offers to this key), `error`, `source` (`page`, `environment` or `null`). The key is never returned. |
| `tiers` | Per tier (`"2"`, `"3"`): `provider` (`local` or `anthropic`), `model` (or `null` for the first offered), `in_use` (the one that answers). |
| `known_anthropic_models` | The Claude API models proposed until it has given its list. |

`PUT /api/settings/anthropic-key` with `{"api_key": "…"}` keeps the key, asks the Claude API whether it accepts it and returns the same object; `DELETE` removes the page's key (a key from the environment takes over). `PUT /api/settings/tiers` with `{"tiers": {"2": {"provider": "anthropic", "model": "claude-haiku-5-5"}, "3": {"provider": "local", "model": null}}}` applies the choice to the following calls, without a restart.

---

<a id="français"></a>
[English](#english) · [Français](#français)

# API du SIEM

L'interface web lit les alertes et les incidents par cette API, et les analystes agissent par elle. Le code est dans `backend/main.py` (les alertes, le tableau de bord, le triage, le journal) et dans `backend/routes/` (les incidents, les travaux longs et les rapports). Les formes des réponses sont dans `backend/schemas.py`, et les types TypeScript correspondants dans `frontend/src/api.ts` : toute modification d'un côté doit être reportée de l'autre.

Une fois l'API lancée, FastAPI publie une documentation interactive à http://localhost:8000/docs.

Les alertes viennent du SIEM, lues par le connecteur (`backend/stream.py`) et décidées par le triage (`backend/triage.py`). Le flux est décrit dans `Doc/flux-alertes.md`, les incidents dans `Doc/incidents.md`, les modèles de langue dans `Doc/assistant.md` et les rapports dans `Doc/rapports.md`.

## Une alerte

| Champ | Type | Description |
| --- | --- | --- |
| `id` | entier | Identifiant de l'alerte dans le tableau de bord. |
| `detected_at` | texte | Moment où le SIEM a levé l'alerte, en ISO 8601 avec fuseau horaire (`2026-10-17T22:03:46.760+00:00`). |
| `event_time` | texte | Moment où le capteur a vu le paquet, dans le temps de la capture (`2017-07-06T15:56:14.663411+00:00`). |
| `signature_id` | entier | L'identifiant de cette règle (`2009714`). |
| `signature` | texte | La règle du capteur qui a levé l'alerte (`ET WEB_SERVER Script tag in URI Possible Cross Site Scripting Attempt`). |
| `summary_en`, `summary_fr` | texte | Un titre court pour cette signature, en anglais et en français (`XSS possible : balise script dans l'URL`). Voir `Doc/assistant.md`. |
| `category` | texte | La catégorie de cette règle (`Web Application Attack`). |
| `severity` | texte | `low`, `medium`, `high` ou `critical`, d'après la sévérité donnée par les auteurs de la règle. |
| `src_ip`, `src_port` | texte, entier | Source du paquet. `null` pour une trame non IP. |
| `dest_ip` | texte | Destination du paquet. `null` pour une trame non IP. |
| `destination_port` | entier | Port de destination, 0 sans port. |
| `protocol` | texte | `TCP`, `UDP`, `ICMP`… |
| `triage_tier` | texte | L'étage qui a décidé : `rules` ou `model`. |
| `triage_reason` | texte | Pourquoi l'alerte a été transmise ou fermée (`looks like Web Attack - XSS`, `burst: 53 alerts from this source in the last minute`…). |
| `confidence` | nombre ou `null` | Probabilité que l'alerte soit vraie, donnée par le modèle, de 0 à 1. `null` quand une règle a décidé. |
| `predicted_attack` | texte ou `null` | L'attaque de CIC-IDS-2017 que le modèle trouve la plus proche. |
| `triage_action` | texte | Ce que le triage a décidé : `escalate` (transmise aux analystes) ou `close`, quoi que les analystes aient fait depuis. |
| `status` | texte | `new`, `acknowledged` (prise en charge par un analyste) ou `closed`. Une alerte que le triage ferme est `closed` dès son arrivée. |
| `assignee` | texte ou `null` | L'analyste qui l'a prise en charge, ou fermée sans la prendre. |
| `verdict` | texte ou `null` | La conclusion de l'analyste qui l'a fermée : `true_positive` (vraie attaque), `benign_positive` (activité réelle mais attendue ou autorisée) ou `false_positive` (la règle s'est déclenchée sans l'activité qu'elle décrit). |
| `acknowledged_at`, `resolved_at` | texte ou `null` | Quand un analyste l'a prise en charge, et quand il l'a fermée. |
| `incident_id` | entier ou `null` | L'incident d'une alerte transmise, une fois qu'elle y est rangée (voir `Doc/incidents.md`). |
| `review` | entier ou `null` | Une alerte fermée par le triage, tirée au hasard pour qu'un analyste vérifie que ce n'était pas une attaque : `1` en attente, `2` vérifiée (voir « Retour des analystes » dans `Doc/flux-alertes.md`). |

Les alertes sont dans la table `alerts` de la base SQLite des alertes, et ce que les analystes en ont fait dans `alert_events`. Le schéma est dans `backend/db.py`. Dans Docker, la base est dans le volume `harness-data` (`/var/lib/harness/alerts.sqlite`, voir `Doc/docker.md`) ; lancée hors de Docker, l'API utilise `data/alerts.sqlite`. `ALERTS_DB` en désigne une autre.

## Les alertes

### `GET /api/health`

Répond `{"status": "ok", "siem": "connected"}`. `siem` est l'état du connecteur : `connected`, `unreachable: …` quand le SIEM ne répond pas, ou `disabled` quand l'API a été lancée sans SIEM (`WAZUH_INDEXER_URL` non définie).

### `GET /api/alerts`

Liste les alertes, de la plus récente à la plus ancienne par défaut. Les filtres donnés s'additionnent ; le bouton « Filtres » de la page Alertes donne l'ordre et les filtres fins (`sort` à `min_confidence`).

| Paramètre | Défaut | Description |
| --- | --- | --- |
| `limit` | 50 | Nombre d'alertes à renvoyer, de 1 à 200. |
| `offset` | 0 | Nombre d'alertes à sauter. |
| `signature` | aucun | Ne garder que cette signature. |
| `severity` | aucun | Ne garder que cette sévérité. |
| `status` | aucun | Ne garder que cet état. |
| `incident` | aucun | Ne garder que les alertes de cet incident (ou de celui dans lequel il a été fusionné). |
| `review` | aucun | `waiting` : les alertes fermées tirées pour un contrôle, pas encore vérifiées ; `checked` : celles qui l'ont été. |
| `sort` | `recent` | L'ordre : `recent` (les plus récentes d'abord), `oldest`, `severity` (les plus graves d'abord, puis les plus récentes), `confidence` (la plus forte confiance du modèle d'abord ; les alertes fermées par les règles, sans confiance, à la fin). |
| `triage` | aucun | Ce que le triage a décidé : `rules` (fermées par les règles), `model` (fermées par le modèle), `escalated` (transmises aux analystes). |
| `attack` | aucun | L'attaque que le modèle juge la plus probable (`predicted_attack`, par exemple `PortScan`), quelle que soit sa confiance. |
| `address` | aucun | Une adresse IPv4 ou IPv6, à la source ou à la destination de l'alerte. |
| `port` | aucun | Le port de destination. |
| `since`, `until` | aucun | La période de détection, en ISO 8601 (`2026-10-17T22:00:00Z`) ; un moment sans fuseau est lu en UTC. |
| `min_confidence` | aucun | La confiance minimale du modèle, de 0 à 1. |

Réponse :

```json
{
  "total": 1187,
  "items": [
    {
      "id": 8306,
      "detected_at": "2026-10-17T22:03:46.760+00:00",
      "event_time": "2017-07-06T15:56:14.663411+00:00",
      "signature_id": 2023883,
      "signature": "ET PHISHING Possible Phishing Redirect Dec 13 2016",
      "summary_en": "Possible phishing redirect",
      "summary_fr": "Redirection d'hameçonnage possible",
      "category": "Possible Social Engineering Attempted",
      "severity": "critical",
      "src_ip": "104.23.129.81",
      "src_port": 80,
      "dest_ip": "192.168.10.9",
      "destination_port": 4842,
      "protocol": "TCP",
      "triage_tier": "model",
      "triage_reason": "signature new to the model (2 alerts of it in the training)",
      "confidence": 0.04,
      "predicted_attack": "Infiltration",
      "triage_action": "escalate",
      "status": "new",
      "assignee": null,
      "verdict": null,
      "acknowledged_at": null,
      "resolved_at": null,
      "incident_id": 1503,
      "review": null
    }
  ]
}
```

`total` est le nombre d'alertes qui correspondent aux filtres, toutes pages confondues. Une valeur de filtre invalide donne une erreur 422.

### `GET /api/alerts/{id}`

Renvoie une alerte en entier, pour sa page. Répond 404 si l'identifiant n'existe pas. En plus des champs d'une alerte :

| Champ | Description |
| --- | --- |
| `siem` | L'alerte telle que le SIEM l'a enregistrée : sa règle Wazuh (`rule`) et l'enregistrement du capteur (`data` : le flux, la couche applicative HTTP, TLS, DNS…, les métadonnées de la règle). |
| `features` | Les nombres que le classifieur a lus, et le nombre d'alertes de cette signature à l'entraînement (`signature_times_in_training`). |
| `history` | Ce que les analystes en ont fait, du plus ancien au plus récent : `at`, `analyst`, `action`, `verdict`, `comment`, `batch_size` (le nombre d'alertes auxquelles l'action a été appliquée en même temps), et `incident_id` quand l'action portait sur tout un incident. |
| `similar_open` | Le nombre d'autres alertes ouvertes de la même signature et de la même source. |
| `incident` | Son incident, comme dans la liste des incidents, ou `null`. |

### `POST /api/alerts/{id}/actions`

Ce qu'un analyste fait d'une alerte (`backend/actions.py`). Rien n'est écrit dans le SIEM : les actions restent dans la base du harnais.

```json
{ "action": "close", "verdict": "false_positive", "comment": "Scanner autorisé", "analyst": "Thomas", "similar": true }
```

| Action | Pour une alerte | Effet |
| --- | --- | --- |
| `acknowledge` | nouvelle | La prend en charge : `acknowledged`, au nom de l'analyste. |
| `close` | nouvelle ou prise en charge | La ferme avec un `verdict` (obligatoire). |
| `reopen` | fermée | La remet parmi les nouvelles et efface son verdict. Une alerte tirée pour un contrôle compte alors comme vérifiée : le triage avait fermé une attaque. |
| `comment` | toutes | Ajoute une note (`comment`, obligatoire) à son historique. |
| `review` | fermée par le triage, tirée pour un contrôle, sans verdict | Confirme que ce n'était pas une attaque : `verdict` vaut `false_positive` ou `benign_positive`. L'alerte reste fermée. |

`similar: true` applique aussi l'action aux alertes ouvertes de la même signature et de la même source (pas pour une note ni un contrôle). `analyst` est le nom donné dans les paramètres de l'interface. Répond avec `applied` (le nombre d'alertes changées) et `alert` (l'alerte, comme `GET /api/alerts/{id}`) ; 404 pour une alerte inconnue, 409 quand l'action ne s'applique pas à l'alerte dans son état, ou qu'il lui manque son verdict ou son texte.

### `GET /api/assistant`

Dit si l'assistant peut répondre, et quels modèles servent les étages 2 et 3.

```json
{
  "available": true,
  "provider": "lmstudio",
  "tier2_model": "qwen/qwen3.5-9b",
  "tier3_model": "qwen/qwen3.5-9b",
  "tier2_context": 8192,
  "tier3_context": 8192,
  "tier2_paused_until": null,
  "tier3_paused_until": null,
  "error": null
}
```

`error` explique pourquoi l'assistant n'est pas disponible : `LLM_PROVIDER` non défini, serveur arrêté, aucun modèle de conversation, modèle demandé absent. `tierN_context` est le nombre de jetons que le modèle de l'étage tient ; `tierN_paused_until`, le moment (en secondes Unix) jusqu'auquel un étage est en pause après des échecs répétés (voir `Doc/assistant.md`).

### `POST /api/chat`

Pose une question à l'assistant sur ce que l'analyste regarde. Le navigateur garde la conversation et l'envoie entière, la dernière question à la fin, avec la portée : la page, l'élément ouvert dessus (`id`) et les filtres de sa liste tels que la page les tient (`filters`, les paramètres de `GET /api/alerts` ou de `GET /api/incidents`) :

```json
{
  "scope": { "page": "incidents", "filters": { "kind": "attack", "status": "open" } },
  "messages": [{ "role": "user", "content": "Lequel ouvrir en premier ?" }],
  "lang": "fr"
}
```

`page` vaut `dashboard`, `incidents`, `incident`, `alerts`, `alert`, `detection`, `reports`, `report`, `journal` ou `settings` ; `incident`, `alert` et `report` prennent l'`id` de l'élément. Ce que le modèle reçoit pour chaque page est dans `Doc/assistant.md` (« L'assistant sur chaque page »). Répond 404 pour un élément qui n'existe pas.

La réponse arrive au fil de son écriture, un objet JSON par ligne (`application/x-ndjson`) : `{"type": "text", "text": "..."}` pour chaque morceau, puis `{"type": "done", "truncated": false}` (`truncated` vaut `true` quand la longueur permise au modèle a coupé la réponse), ou `{"type": "error", "message": "..."}` si le modèle ne peut pas répondre. Répond 503 si aucun modèle n'est configuré.

### `POST /api/alerts/{id}/chat`

La même chose, sur une alerte : le corps n'a pas de portée.

### `GET /api/stats`

Renvoie les comptes affichés en haut de la page des alertes. Ils sont recomptés au plus toutes les 5 secondes.

```json
{
  "total": 11108,
  "by_signature": [{ "name": "SURICATA Ethertype unknown", "count": 4506 }],
  "by_severity": [{ "name": "low", "count": 9300 }],
  "by_status": [{ "name": "closed", "count": 9921 }]
}
```

Chaque liste est triée du compte le plus élevé au plus bas.

## Les incidents

Les alertes transmises qui racontent une même histoire, regroupées par le harnais (`backend/incidents.py`, voir `Doc/incidents.md`).

### `GET /api/incidents`

| Paramètre | Défaut | Description |
| --- | --- | --- |
| `limit`, `offset` | 50, 0 | Comme pour les alertes. |
| `kind` | aucun | `attack` (une attaque que le modèle a reconnue), `burst` (une rafale d'une source), `new_signature` (une signature nouvelle pour le modèle) ou `other`. |
| `status` | aucun | `new`, `acknowledged`, `closed`, ou `open` (nouveaux et pris en charge). |
| `sort` | `recent` | `recent` (ceux qui ont reçu des alertes en dernier d'abord), `severity` ou `alerts`. |

Réponse : `total`, `counts` (le nombre d'incidents de chaque type dans chaque état, quels que soient les filtres : `{"attack": {"new": 101}, ...}`) et `items`, chacun :

| Champ | Description |
| --- | --- |
| `id`, `kind` | Son numéro et son type. |
| `status` | `new` tant qu'une de ses alertes est nouvelle, `acknowledged` tant qu'une est prise en charge, `closed` quand toutes sont fermées. |
| `severity`, `attack` | La plus haute sévérité de ses alertes, et l'attaque que le modèle a reconnue dans la plupart d'entre elles. |
| `alerts`, `new_alerts`, `acknowledged_alerts` | Le nombre de ses alertes, en tout et dans chaque état ouvert. |
| `first_event`, `last_event` | Le temps du trafic de sa première et de sa dernière alerte. |
| `first_detected`, `last_detected` | Quand le SIEM a levé sa première et sa dernière alerte. |
| `host_count`, `signature_count` | Le nombre de machines et de signatures de ses alertes. |
| `main_chain` | La source, la destination et la signature (avec ses titres) de la plupart de ses alertes. |
| `title_en`, `title_fr`, `summary_en`, `summary_fr`, `named_by` | Le titre et le résumé que le modèle de l'étage 2 a écrits, vérifiés, et le modèle ; `null` tant qu'il n'en a pas écrit (l'interface compose alors un titre). |

### `GET /api/incidents/{id}`

Un incident en entier. Un incident fusionné dans un autre renvoie celui-ci : son `id` diffère alors de celui demandé. En plus des champs de la liste :

| Champ | Description |
| --- | --- |
| `chains`, `chain_count` | Ses chaînes les plus grosses (une source, une destination, une signature : `alerts`, `first`, `last`, `port`, les titres de la signature), et leur nombre. |
| `internal_hosts`, `external_hosts` | Les machines du réseau et les adresses extérieures de ses alertes, avec leur nombre d'alertes. |
| `signatures`, `recognized` | Ses signatures, et les attaques que le modèle a reconnues dans ses alertes. |
| `timeline` | Ses alertes par tranche de temps du trafic : `start`, `slice_seconds`, `counts`. |
| `merged` | Les incidents fusionnés dans celui-ci. |
| `history` | Ce que les analystes ont fait de l'incident entier. |
| `second_opinion` | L'avis du modèle de l'étage 3 sur les faits (`verdict` : `attack`, `ordinary` ou `unsure` ; `reasons_en`, `reasons_fr`), le modèle, et sa part de bonnes réponses sur les incidents étiquetés du rejeu (`accuracy`, `cases`, `measured_at`) ; `null` tant qu'il n'y en a pas, ou tant que le modèle n'atteint pas 90 % à cette épreuve. Voir `Doc/incidents.md`. |

### `POST /api/incidents/{id}/actions`

Comme pour une alerte (`acknowledge`, `close` avec `verdict`, `reopen`, `comment`), appliqué à toutes les alertes de l'incident qui sont dans un état où l'action s'applique ; une note est écrite une seule fois. Répond avec `applied` et `incident`.

## Les pages du tableau de bord

### `GET /api/dashboard`

Les chiffres du tableau de bord (`backend/reports.py`), recomptés au plus toutes les 30 secondes et après chaque action d'un analyste : alertes reçues, décisions du triage, activité heure par heure (`timeline` : par heure du trafic, `rules`, `model`, `escalated` et, parmi les transmises, `attack`, celles où le modèle a reconnu une attaque), gravité et attaques reconnues des alertes transmises, machines concernées, incidents (`incidents.by_kind` ; `open_by_severity` et `open_attacks_by_severity`, d'où l'interface tire le niveau de menace ; `by_attack`, les attaques reconnues avec leurs incidents et leurs alertes, d'où elle tire les tactiques MITRE ATT&CK ; et les cinq attaques ouvertes à traiter en premier dans `top`), contrôle des alertes fermées (`review`), réponse des analystes (délais, verdicts). `system` donne l'état du SIEM, du classifieur et des modèles de langue (`models` comme `GET /api/assistant`, `llm` comme ci-dessous).

### `GET /api/triage`

La page Détection. Les règles de détection (`signatures` : chaque signature qui a levé des alertes, ses alertes fermées par les règles, par le classifieur et transmises, les verdicts des analystes, sa dernière alerte, le nombre de ses alertes à l'entraînement ; recomptées au plus toutes les deux minutes), ce que chaque étage du triage a fait, les réglages du point de contrôle, le classifieur (`classifier.card` : son algorithme, ses classes, ses entrées, sa date d'entraînement) et son évaluation, les titres des signatures, les incidents et leur mesure sur les étiquettes de CIC-IDS-2017 (`incidents.evaluation`), le retour des analystes (`feedback` : verdicts, alertes rouvertes, contrôle, verdicts utilisables pour réentraîner et nombre nécessaire), les derniers réentraînements (`retrainings`), et pour les modèles de langue :

- `llm` : pour chaque étage, ses appels des dernières 24 heures par issue (`ok`, `truncated`, `empty`, `invalid_json`, `rejected`, `timeout`, `unavailable`, `error`, `stopped`) et par usage (`title`, `incident`, `chat`, `report`, `evaluation`), leur durée moyenne, son dernier échec, sa pause ;
- `llm_evaluations` : les dernières évaluations (`suite`, `tier`, `model`, `prompt_version`, `cases`, `score` de 0 à 1, `results`) ;
- `second_opinion` : si les seconds avis de l'étage 3 sont écrits et affichés (`on`), le modèle, sa mesure à l'épreuve `second_opinion` (`measure` : `score`, `cases`, `at`, ou `null`), la part requise (`minimum_accuracy`) et le nombre d'avis écrits (`written`) ;
- `ai_analyst` : de même pour les verdicts que le modèle de l'étage 3 donne à la place des analystes (épreuve `verdicts`, « Les verdicts d'un modèle » dans `Doc/flux-alertes.md`) ;
- `recommendations` : ce que l'équipe pourrait faire, la plus urgente d'abord (`backend/recommendations.py`). Chacune a un `kind` (`critical_attacks`, `review_waiting`, `model_failing`, `bursts`, `new_signatures`, `retrain_ready`, `noisy_signature`…), un `tone` (`critical`, `warning`, `info`) et les chiffres qu'elle cite ; l'interface l'écrit dans sa langue.

### `GET /api/activity`

Le journal : les actions des analystes, de la plus récente à la plus ancienne. Une action appliquée à plusieurs alertes (les semblables, ou tout un incident) est une seule entrée, avec le nombre d'alertes (`alerts`) et l'incident (`incident`) quand elle portait sur lui. Paramètres `limit` (30) et `offset`.

## Les travaux longs et les rapports

Un réentraînement, un rapport ou une évaluation des modèles prend de quelques secondes à plusieurs minutes. Il tourne en arrière-plan (`backend/jobs.py`) et dit où il en est ; la page le suit.

### `POST /api/jobs`

```json
{ "kind": "report", "lang": "fr" }
```

`kind` vaut `retrain` (réentraîner le classifieur, voir `Doc/flux-alertes.md`), `report` (écrire un rapport, dans la langue `lang`) ou `evaluate` (évaluer les modèles de langue, voir `Doc/assistant.md`). Si un travail du même type tourne déjà, c'est lui qui est renvoyé. Réponse : le travail, comme ci-dessous.

### `GET /api/jobs/{id}?after=0`

| Champ | Description |
| --- | --- |
| `status` | `queued`, `running`, `done` ou `failed`. |
| `stage`, `progress` | L'étape en cours et l'avancement, de 0 à 1. |
| `events` | Ses messages après celui numéroté `after`, du plus ancien au plus récent : `id`, `at`, `message`. |
| `result`, `error` | Ce qu'il a donné (`{"report_id": 3, "gate": "pass"}` pour un rapport), ou pourquoi il a échoué. |

`GET /api/jobs?kind=retrain&limit=10` liste les derniers, sans leurs messages. Un travail en cours quand l'API s'arrête est marqué comme échoué à son redémarrage.

### `GET /api/reports`, `GET /api/reports/{id}`

La liste des rapports (`id`, `created_at`, `lang`, `gate`, `model`), et un rapport en entier : ses chiffres (`figures`), ses incidents principaux, ses jours, les modèles de langue, et sa synthèse (`summary` : `text`, `highlights`, `written_by`) avec les contrôles qu'elle a passés (`gate`, `checks`). Voir `Doc/rapports.md`.

### `GET /api/settings`, `PUT /api/settings/anthropic-key`, `DELETE /api/settings/anthropic-key`, `PUT /api/settings/tiers`

La page Réglages (`backend/routes/settings.py`, « L'API Claude » dans `Doc/assistant.md`). `GET` donne :

| Champ | Description |
| --- | --- |
| `local` | Le serveur local : `provider`, `url`, `available`, `models` (ceux qu'il offre), `error`. |
| `anthropic` | L'API Claude sans sa clé : `configured` (une clé est en place), `active` (l'API l'accepte), `models` (ceux qu'elle offre à cette clé), `error`, `source` (`page`, `environment` ou `null`). La clé n'est jamais renvoyée. |
| `tiers` | Par étage (`"2"`, `"3"`) : `provider` (`local` ou `anthropic`), `model` (ou `null` pour le premier offert), `in_use` (celui qui répond). |
| `known_anthropic_models` | Les modèles de l'API Claude proposés tant qu'elle n'a pas donné sa liste. |

`PUT /api/settings/anthropic-key` avec `{"api_key": "…"}` garde la clé, demande à l'API Claude si elle l'accepte et renvoie le même objet ; `DELETE` retire celle de la page (une clé de l'environnement reprend). `PUT /api/settings/tiers` avec `{"tiers": {"2": {"provider": "anthropic", "model": "claude-haiku-5-5"}, "3": {"provider": "local", "model": null}}}` applique le choix aux appels suivants, sans redémarrage.
