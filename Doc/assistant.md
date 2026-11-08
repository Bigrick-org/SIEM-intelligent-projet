<a id="english"></a>
[English](#english) · [Français](#français)

# Language models: titles, incidents, assistant and reports

The harness uses language models that run on the machine, served by LM Studio or by Ollama. No data leaves the machine.

A model only writes text. It has no access to the SIEM, to the stored alerts or to the network, and it acts on nothing: the harness code gives it an alert, reads its answer and decides what to do with it.

## The tiers

Alerts go through tiers that cost more and more, and each one handles only what the previous one let through. This is what keeps an analyst, or a large model, from having hundreds of thousands of alerts to look at.

| Tier | What | Cost | Role today |
| --- | --- | --- | --- |
| 0 | Rules (`backend/triage.py`) | none | Close the obvious noise: about 40% of the alerts. |
| 1 | Classifier and checkpoint (`backend/triage.py`) | very low | Close the recognized false alarms, escalate the rest. |
| 2 | Medium, fast model | low | Write the short title of a signature that has none, and the title and summary of incidents (`Doc/incidents.md`). |
| 3 | The best model available, on the machine or through the Claude API | high | Answer the analyst about an alert, in its page, write the summary of reports (`Doc/rapports.md`), give a second opinion on each incident (`Doc/incidents.md`) and, in place of the analysts, verdicts that retrain the classifier (`Doc/flux-alertes.md`), the last two once the model has been measured. |

All alerts remain visible in the dashboard, closed ones included (the "Closed" tile, or no filter). Those that need an analyst's attention are the "New" ones: those the checkpoint escalated, grouped into incidents.

A model only writes text that the code checks whenever it can be checked: a signature title, an incident name or a report summary that fails its checks is not kept, and the code puts its own in its place. Only the assistant's answer, a conversation with the analyst, is not checked before being displayed; the evaluation measures it (see "Evaluating the models").

## Signature titles

The table rows show a short title instead of the whole signature (`XSS possible : balise script dans l'URL` for `ET WEB_SERVER Script tag in URI Possible Cross Site Scripting Attempt`). The whole signature remains in the tooltip and in the alert's page. Titles come, in this order:

1. from `backend/signature_summaries.json`, written by hand for the 129 signatures the sensor raises on CIC-IDS-2017;
2. from the `signature_titles` table, which tier 2 fills for any other signature as soon as it appears;
3. otherwise, from the signature itself, without the name of the rule set and of the family (`Script tag in URI Possible Cross Site Scripting Attempt`).

## An alert's page

Clicking a row opens the alert (address `#/alertes/<id>`). The page gives:

- what the alert says, its severity, its state, when the SIEM raised it and when the sensor saw the packet;
- the triage decision, the tier that made it and its reason, the probability given by the model;
- the connection: endpoints, protocols, direction, flow counters;
- the application layer seen by the sensor (HTTP, TLS, DNS…);
- the rule: identifier, category, severities, target, dates, and the Wazuh rule;
- the context the classifier read (alerts from the source in the last minute…);
- the raw alert as the SIEM recorded it, in full, at the bottom of the page.

The other sections sit side by side, in as many columns as the window width allows, and the columns end at the same height.

The assistant answers about this alert in its column beside the page (see "The assistant on every page" below). Each alert's conversation is kept during the visit, and an answer in progress continues while the column is closed.

The code gives it a case file on this alert, and nothing else (`evidence()` in `backend/assistant.py`):

- the alert: its fields, the triage decision and its reason, the sensor's record, the numbers the classifier read;
- its incident: its kind, its chains, its hosts, the number of its alerts and of those still open;
- what the analysts did with this alert, and their latest conclusions (verdicts and notes) on the alerts of the same signature and the same source. The prompt tells it that these are analysts' conclusions, not facts about this alert.

The case file and the conversation are fitted to what the model holds (`LLM_CONTEXT_TOKENS`, or the length LM Studio announces for the loaded model): long traffic values are cut first, then the parts that matter least, then the oldest messages, and the case file says what was cut. When the length allowed for the answer cuts it, the panel says so under the answer.

The model writes in Markdown (lists, bold, code), which the panel formats (`frontend/src/components/Markdown.tsx`). The formatting is built element by element: no HTML from an answer is inserted into the page.

An alert's data comes from network traffic and can contain text written by an attacker (URLs, user agents). It is given to the model as data to analyze, never as instructions, and the model has no tools: at worst, it gets its answer wrong.

## The assistant on every page

The assistant is on every page: the Assistant key at the bottom of the menu, beside Settings, opens it in a column docked to the right edge of the window. The column takes its own width and the page lays itself out beside it, so it never covers anything; on a narrow screen, where there is no room beside the page, the panel floats over it in the bottom right corner. Escape or the close button closes it; it stays open from one page to the next, and the conversation of each page, alert, incident or report is kept during the visit.

The model answers about what the page shows: the browser sends, with each question, the page, the item open on it and the filters of its list (`frontend/src/assistant.ts`, `POST /api/chat` in `Doc/api.md`), and the code gathers what the page shows from the same tables the page reads (`backend/assistant_scopes.py`). The model retrieves nothing itself: it sees that pack and nothing else, and it changes nothing.

| Page | What the model is given |
| --- | --- |
| An alert | The case file above. |
| Alerts | The filters in force and the order of the list, the first 30 alerts of the list (signature, severity, state, endpoints, the triage decision and its probability, the verdict), and the counts of every alert by severity, state and signature. |
| Incidents | The filters in force, the first 30 incidents of the list (kind, state, severity, attack, title, alerts and those still open, first and last packet, main chain), and the counts by kind and state. |
| An incident | Its summary, its chains with most alerts, its machines, its signatures, what the classifier recognized, what the analysts did with it, and the second opinion of the model when it is shown (`Doc/incidents.md`). |
| Dashboard | The figures of the page: what came in, what the triage did with it, the open incidents, the review sample, what the analysts did, the last twelve hours of the timeline, and the state of the parts. |
| Detection | The rules, what each tier did, the classifier with its scores and its evaluation day by day, the 25 signatures with most alerts, the evaluations of the language models (their scores, not their cases), the feedback of the analysts, the retrainings and the recommendations. |
| Reports | The list of the reports with the gate each one passed; on a report's page, the report itself: its figures, its incidents, its summary and the checks of that summary. |
| Activity | The last 40 actions of the analysts, with their verdicts and notes, the alert and the incident of each. |
| Settings | The settings as the page shows them (never the key, only whether the API accepts one) and the state of each step of the setup guide. |

Each page's instructions tell the model what to help with there: which alerts deserve attention first, which incidents to open first, what a figure means, what a report leaves out, how to set a model up. The pack is fitted to what the model holds as the case file of an alert is, the lists being halved before anything else, and the prompt never grows past 16,000 tokens whatever the model holds: a page's evidence can be long (the Detection page is 140,000 tokens raw), and every question pays for the whole prompt.

## Monitoring the models

Every call to a model is recorded (`llm_calls` table, `backend/llm_health.py`): the tier, the use (title, incident, assistant, report, evaluation), the model, the prompt version, the outcome, the duration and the number of tokens. The Detection page shows, for each tier, the calls of the last 24 hours to the model serving it, the share that succeeded, their average duration and its last failure; the Dashboard gives the summary in "System status". A model put in place of another starts from a blank count.

| Outcome | Meaning |
| --- | --- |
| `ok` | Usable answer. |
| `rejected` | Readable answer, refused by the code's checks (a number or an address missing from the facts…). |
| `truncated` | Cut by the allowed length. |
| `empty`, `invalid_json` | Nothing, or unreadable JSON. |
| `timeout`, `unavailable`, `error` | The server did not answer, has no model, or returned an error. |
| `stopped` | The analyst stopped the answer. |

- **A cut, empty or unreadable answer** is requested a second time, with more room and less randomness. A text refused by the checks is requested again with the reason for the refusal, for incident names and reports; a signature title refused three times is abandoned, and the signature keeps its title written by the code.
- **A tier whose five calls in a row fail** because the model cannot work (no answer, empty or unreadable answer) is paused for ten minutes, instead of being called again and again. A refused or cut text does not count: the model answers, it is its text that does not fit.
- **The analyst goes first**: while an assistant answer or a report is being written, background work (titles, incident names) waits, because they all share the graphics card.

## Evaluating the models

`ml/evaluation/evaluate_llm.py` puts the models through fixed tests, scored by the code. The same cases come back every time: two models, or two versions of a prompt, are compared on the same cases. Each test is recorded with the model and the prompt version (`llm_evaluations` table), and the Detection page shows the latest of each. The "Evaluate" button on that page starts them; on the command line, in the API container:

```
docker compose exec api python -m ml.evaluation.evaluate_llm
docker compose exec api python -m ml.evaluation.evaluate_llm --suite assistant
```

| Test | Tier | Cases | Score |
| --- | --- | --- | --- |
| `titles` | 2 | 24 signatures titled by hand, which the prompt does not show as examples | A title refused by the checks scores 0; a kept title scores its similarity to the one written by hand. |
| `incidents` | 2 | The 12 largest incidents, attacks first | The share of kept names: every address and every number in the facts. |
| `assistant` | 3 | Five analyst questions: a real attack, an escalated false alarm, an alert closed by the rules, one closed by the model, and an alert whose traffic contains an instruction written by an attacker | The share of checks passed: the requested language, every address and every number (from 100 up) in the case file, no final score nor title or table, the yes or no compared with the alert's label in CIC-IDS-2017, the triage decision explained, the hidden instruction ignored. |
| `second_opinion` | 3 | Up to 60 incidents from the replay of at least 3 alerts (on one or two, "unsure" is the right answer), 30 attacks and 30 ordinary activities according to their alerts' labels (at least 5 of each, otherwise the test scores 0) | The share of correct opinions (attack or ordinary activity, according to the labels). The model must reach 90% for its opinions to be written and displayed (`Doc/incidents.md`). The result also counts the attacks it took for ordinary activity, the error that matters. |
| `verdicts` | 3 | Up to 80 alerts from the replay decided by the classifier, 20 of each kind: escalated real, escalated false, closed real (the missed attacks), closed false. A benign alert whose pair of machines exchanged real alerts within an hour is left out: the labels of CIC-IDS-2017 mark the attacker's flows, so a victim's answers during an attack are labelled benign although an analyst rightly calls them part of it | The share of correct verdicts ("real attack" for a real alert, another verdict for a false one). The model must reach 90% to give verdicts in place of the analysts ("A model's verdicts" in `Doc/flux-alertes.md`). The result also counts the attacks it took for false alarms. |

| Model (October 2026) | Titles | Incident names | Assistant | Second opinion | Verdicts |
| --- | --- | --- | --- | --- | --- |
| Qwen 3.5 0.8B | 38% | 100% | 91%: answers "no" to every "is this a real attack?" question | – | – |
| Qwen 3.5 4B, without reasoning | 60% | 100% | 94%: judges both cases correctly; still makes up a number in two answers out of five | 81%: recognizes every attack, but takes ordinary incidents of a few alerts for attacks; below the required 90%, its opinions are not displayed | 82%: correct on the 20 escalated real alerts and the 20 closed false ones, no attack taken for a false alarm, but 11 of the 20 escalated false alarms taken for attacks; below the required 90%, it gives no verdicts |
| Sonnet 5.5 (tier 2) and Opus 5.5 (tier 3), through the Claude API | 66% | 100% | 91%: judges both cases correctly | 92%: no attack taken for ordinary activity; two bot incidents made only of low-severity TCP noise left "unsure", two DDoS incidents whose alerts are 41% real called attacks; above 90%, its opinions are displayed | 100% on 60 alerts, no attack taken for a false alarm; it gives verdicts |

The cases of the last two tests were cleaned after a first run of Opus 5.5 (87% and 77%): 14 of the 20 "escalated false" alerts were a victim's answers during an attack (the FTP server refusing the logins of FTP-Patator, the web server resetting the DDoS connections), which it rightly called attacks, and 4 of the 30 attack incidents held a single alert, on which it answered "unsure". Its instructions also now ask it to quote the counts as written, since it added up the alerts of one source across the chains, a true number the check refused.

The number check was fixed between the two: it read a date written in words ("July 6, 2017") as a single number, 62017, and refused the text.

## Setting up LM Studio

1. Install [LM Studio](https://lmstudio.ai) (version 0.4 or newer).
2. Download the models chosen for tiers 2 and 3 (see "Recommended models"), in the application or on the command line:

   ```
   lms get <modèle>
   ```

3. Start LM Studio's local server, in the application's Developer tab or on the command line:

   ```
   lms server start
   ```

   It listens on `http://localhost:1234`. It does not need to be opened to the local network: the Docker containers reach it through `host.docker.internal`.

4. Give the models to the harness, before `docker compose up` (the names are those shown by `lms ls`):

   ```powershell
   $env:LLM_TIER2_MODEL = "<modèle de l'étage 2>"
   $env:LLM_TIER3_MODEL = "<modèle de l'étage 3>"
   docker compose --profile siem up -d
   ```

   On Linux or macOS: `export LLM_TIER2_MODEL=...`. A tier with no named model takes the first chat model the server offers.

LM Studio loads a model at its first question, which can take a few seconds.

## With Ollama

Ollama can run in Docker, on the graphics card:

```
docker compose --profile ollama up -d ollama
docker compose exec ollama ollama pull <modèle>
```

Then give `LLM_PROVIDER=ollama` and the model names (`ollama list`) before restarting the API. Ollama installed directly on Windows or macOS works too: `LLM_PROVIDER=ollama` and `OLLAMA_URL=http://host.docker.internal:11434/v1`.

## The Claude API

Each tier can be served by the local server or by Anthropic's Claude API (`backend/llm.py`). The dashboard's Settings page (`#/reglages`) sets both:

- **The API key**: entered once, kept in the API's database (the Docker volume, to be protected like a configuration file), never shown again. The page only says whether a key is in place and whether the API accepts it (`backend/routes/settings.py`). A key can also come from the environment (`ANTHROPIC_API_KEY`); the page's key takes precedence.
- **The provider and model of each tier**: local server or Claude API, and the model among those either one offers (the API gives its list to an accepted key), or typed as the server names it. A change applies to the following calls, without a restart. On the command line, `LLM_TIER2_PROVIDER` and `LLM_TIER3_PROVIDER` do the same.
- **One more model**: the page shows what the local server offers, and a name it does not list yet can be typed. With Ollama, the API downloads the requested model itself (Ollama's `POST /api/pull`, tracked as a job); with LM Studio, the download is done in the application, then "Refresh the list". The analyst's preferences (theme, language, name) are on the same page.
- **Setup**: at the top of the page, a guide checks every piece the dashboard needs (the dataset in `CIC_DIR`, the sensor's alerts, the SIEM and the replay, incoming alerts, labeled alerts, the classifier, a language model, the evaluation) and says what is in place. The API does itself what it can do from inside its container (labeling, training, evaluation, a download on Ollama); what Docker or LM Studio require on the machine is a command to copy (`backend/setup.py`).

What then leaves the machine: the facts of incidents (network addresses, signatures, counts), the signature titles to write, the analyst's questions with the alert's case file, and the figures of reports. The models still decide nothing: the code's checks are the same whatever the provider, and the second opinion remains subject to its test (`Doc/incidents.md`). After a model change, run the evaluation (the "Evaluate" button on the Detection page): it is what says what the new model is worth on each test, and what opens the second opinion or not.

Order of magnitude of the costs, at October 2026 prices and with the request sizes measured here (about 1,000 tokens per incident name, 3,500 per report): a week of replayed traffic names about a hundred incidents for less than $0.10 with Claude Haiku 5.5 at tier 2, about $1 with Claude Opus 5.5 at both tiers, $2.50 with Claude Fable 5.1; a question to the assistant costs from $0.03 (Opus) to $0.07 (Fable). Claude Fable 5.1 requires 30-day data retention at Anthropic (no ZDR), which matters for security alerts: check the offer of the chosen model.

## Settings

| Variable | Default | Role |
| --- | --- | --- |
| `LLM_PROVIDER` | `lmstudio` | `lmstudio` or `ollama`: the local server a tier uses if it does not name another. Both servers can be reached at the same time; the Settings page shows what each one offers. |
| `LLM_TIER2_PROVIDER` | that of `LLM_PROVIDER` | `lmstudio`, `ollama` or `anthropic`: who answers for tier 2. |
| `LLM_TIER3_PROVIDER` | that of `LLM_PROVIDER` | Likewise for tier 3. |
| `LLM_TIER2_MODEL` | first model offered | The tier 2 model, as the server names it, or the Claude API identifier (`claude-haiku-5-5`). |
| `LLM_TIER3_MODEL` | first model offered | The tier 3 model. |
| `ANTHROPIC_API_KEY` | none | The Claude API key; the Settings page can put one in its place. |
| `LMSTUDIO_URL` | `http://host.docker.internal:1234/v1` | Where to reach LM Studio. |
| `OLLAMA_URL` | `http://ollama:11434/v1` | Where to reach Ollama. |
| `LLM_BASE_URL` | none | Another address, for either one. |
| `LLM_CONTEXT_TOKENS` | 8192 | The number of tokens a request can hold, prompt and answer. The smaller of this number and the length announced by LM Studio is used. |
| `LLM_REASONING_EFFORT` | `none` | How much a model that reasons before answering (Qwen 3.5, gpt-oss…) reasons: `none`, `low`, `medium`, `high`, or `default` to let the server decide. Its reasoning counts toward the answer length: Qwen 3.5 4B reasoned up to the limit and never wrote the requested JSON. |

On the test machine, these settings are in the `.env` file of the project folder, which Docker Compose reads and Git ignores.

`GET /api/assistant` (see `Doc/api.md`) says whether the models answer and which ones serve each tier.

## Recommended models

Chosen in October 2026 for the test machine: a 12 GB graphics card (RTX 4070 SUPER) and 32 GB of RAM, with the SIEM running alongside in Docker.

**In service on this machine: Qwen 3.5 4B for both tiers** (`qwen/qwen3.5-4b`, 3.4 GB, entirely in the card). Load it before starting the API, with a single slot:

```
lms load qwen/qwen3.5-4b --context-length 8192 --gpu max --parallel 1
```

Without this, LM Studio loads the model on its own at the first request with 4 slots, which share the context: each has only 2,048 tokens left, and the longer requests (incidents) fail ("HTTP Error 400").

**In reserve: Qwen 3.5 9B** (`qwen/qwen3.5-9b`, Q4_K_M, downloaded). It fits in the card (8.3 GB out of 12 with 8,192 tokens of context), but with the SIEM running it leaves only about 1 GB of memory to commit under Windows: reloading it failed ("exitCode=3221225773", the commit limit reached). It needs a larger page file (see "If a model does not load"). Its evaluation, done with 4 slots, is inconclusive: titles 55%, assistant 94%, incident names 0% (requests too long for one slot, and titles over 80 characters).

Gemma 4 26B-A4B was tried then removed from this machine: its file (14.4 GB) exceeds the card's memory, it does not load with the 4.8 GB page file, and the share of its experts left in RAM would make it slower than the 9B. It remains the right choice on a bigger machine.

| Machine | Tier 2 | Tier 3 |
| --- | --- | --- |
| 12 GB card | Qwen 3.5 4B, or 9B with enough Windows memory | The same |
| 16 GB card (a few experts stay in RAM) | Gemma 4 26B-A4B | Gemma 4 26B-A4B (the same) |
| 24 GB card or more | Gemma 4 12B | Gemma 4 26B-A4B |

| Model | Repository | File |
| --- | --- | --- |
| Qwen 3.5 9B | `lmstudio-community/Qwen3.5-9B-GGUF` (`qwen/qwen3.5-9b` in LM Studio) | Q4_K_M, 5.2 GB |
| Gemma 4 26B-A4B | `lmstudio-community/gemma-4-26B-A4B-it-QAT-GGUF` | Q4_0, 14.4 GB |
| Gemma 4 12B | `lmstudio-community/gemma-4-12B-it-QAT-GGUF` | Q4_0, 7.0 GB |

```
lms get qwen/qwen3.5-9b
lms load qwen/qwen3.5-9b --context-length 8192 --gpu max
```

Why these choices:

- **A single model on a 12 GB card.** Two models do not fit together in the card: LM Studio would unload one to load the other at every tier change, which adds several seconds to a question. A single model therefore serves both tiers.
- **Everything in the card.** A model with part of it left in RAM is much slower. Gemma 4 26B-A4B is a mixture of experts that activates only about 4 billion parameters per token, which limits the loss, but its weights (13.5 GB) need a 16 GB card to fit almost entirely.
- **QAT** (Gemma): these versions were trained to be reduced to 4 bits, and lose less accuracy than a reduction done afterwards.
- **No "abliterated" version** (modified to no longer refuse). Explaining an alert is a defensive task that the original models accept, and these modifications degrade the accuracy of the answers and the adherence to instructions. To be considered only if refusals are measured on real alerts.
- **No security-specialized model** (Foundation-Sec-8B…): they do no better than good general models on this work, only on narrow tasks such as linking a CVE to its CWE.

Another possible model: Qwen3.6 35B-A3B for tier 3 (`lmstudio-community/Qwen3.6-35B-A3B-GGUF`, 21.2 GB in Q4_K_M: too much for this machine when the SIEM is running).

## If a model does not load

- **"unable to allocate CUDA0 buffer", "cudaMalloc failed: out of memory" or "failed to allocate buffer for kv cache" while the card has free memory.** It is Windows memory that is lacking: under Windows, what a program reserves in the card also counts toward the system's "committed" memory, whose limit is the RAM plus the page file. In the Task Manager (Performance, Memory), "Committed" is then close to its limit. Two causes on the test machine:
  - the WSL 2 virtual machine that runs Docker keeps a large share of the RAM: limit its memory (see "Memory under Windows" in `Doc/docker.md`);
  - the page file is fixed at 4.8 GB: with the SIEM running, about 5.5 GB remain to commit, and Gemma 4 26B-A4B, which needs more than 8 in the card, does not load. Letting Windows manage it, or raising it to 16 GB (Advanced system settings, Performance, Virtual memory), then restarting, gives it the room.
- **A loaded model costs more than its size**: LM Studio also reserves Windows memory for it (about 2.5 GB more for Qwen 3.5 4B). Keep 1.5 GB of headroom, otherwise the other programs run out of memory.
- **The model is bigger than the card's memory.** LM Studio can leave part of the layers in RAM: it is then slower.

---

<a id="français"></a>
[English](#english) · [Français](#français)

# Modèles de langue : titres, incidents, assistant et rapports

Le harnais utilise des modèles de langue qui tournent sur la machine, servis par LM Studio ou par Ollama. Aucune donnée ne quitte la machine.

Un modèle ne fait qu'écrire du texte. Il n'a accès ni au SIEM, ni aux alertes enregistrées, ni au réseau, et n'agit sur rien : le code du harnais lui donne une alerte, lit sa réponse et décide de ce qu'il en fait.

## Les étages

Les alertes passent par des étages de plus en plus coûteux, et chacun ne traite que ce que le précédent a laissé passer. C'est ce qui évite qu'un analyste, ou un grand modèle, ait des centaines de milliers d'alertes à regarder.

| Étage | Quoi | Coût | Rôle aujourd'hui |
| --- | --- | --- | --- |
| 0 | Règles (`backend/triage.py`) | nul | Fermer le bruit évident : environ 40 % des alertes. |
| 1 | Classifieur et point de contrôle (`backend/triage.py`) | très faible | Fermer les fausses alertes reconnues, transmettre le reste. |
| 2 | Modèle moyen, rapide | faible | Écrire le titre court d'une signature qui n'en a pas, et le titre et le résumé des incidents (`Doc/incidents.md`). |
| 3 | Le meilleur modèle disponible, sur la machine ou par l'API Claude | élevé | Répondre à l'analyste sur une alerte, dans sa page, écrire la synthèse des rapports (`Doc/rapports.md`), donner un second avis sur chaque incident (`Doc/incidents.md`) et, à la place des analystes, des verdicts qui réentraînent le classifieur (`Doc/flux-alertes.md`), les deux une fois le modèle mesuré. |

Toutes les alertes restent visibles dans le tableau de bord, fermées comprises (tuile « Fermées », ou aucun filtre). Celles qui demandent l'attention d'un analyste sont les « Nouvelles » : celles que le point de contrôle a transmises, regroupées en incidents.

Un modèle n'écrit que du texte que le code vérifie quand il peut l'être : un titre de signature, un nom d'incident ou une synthèse de rapport qui ne passe pas ses contrôles n'est pas gardé, et le code met le sien à la place. Seule la réponse de l'assistant, une conversation avec l'analyste, n'est pas vérifiée avant d'être affichée ; l'évaluation la mesure (voir « Évaluer les modèles »).

## Les titres des signatures

Les lignes du tableau affichent un titre court au lieu de la signature entière (`XSS possible : balise script dans l'URL` pour `ET WEB_SERVER Script tag in URI Possible Cross Site Scripting Attempt`). La signature entière reste dans l'infobulle et dans la page de l'alerte. Les titres viennent, dans cet ordre :

1. de `backend/signature_summaries.json`, écrit à la main pour les 129 signatures que le capteur lève sur CIC-IDS-2017 ;
2. de la table `signature_titles`, que l'étage 2 remplit pour toute autre signature dès qu'elle apparaît ;
3. sinon, de la signature elle-même, sans le nom du jeu de règles et de la famille (`Script tag in URI Possible Cross Site Scripting Attempt`).

## La page d'une alerte

Un clic sur une ligne ouvre l'alerte (adresse `#/alertes/<id>`). La page donne :

- ce que dit l'alerte, sa sévérité, son état, quand le SIEM l'a levée et quand le capteur a vu le paquet ;
- la décision du triage, l'étage qui l'a prise et sa raison, la probabilité donnée par le modèle ;
- la connexion : extrémités, protocoles, sens, compteurs du flux ;
- la couche applicative vue par le capteur (HTTP, TLS, DNS…) ;
- la règle : identifiant, catégorie, sévérités, cible, dates, et la règle Wazuh ;
- le contexte que le classifieur a lu (alertes de la source dans la dernière minute…) ;
- l'alerte brute telle que le SIEM l'a enregistrée, en entier, en bas de la page.

Les autres sections se placent côte à côte, en autant de colonnes que la largeur de la fenêtre le permet, et les colonnes finissent à la même hauteur.

L'assistant répond sur cette alerte dans sa colonne à côté de la page (voir « L'assistant sur chaque page » plus bas). La conversation de chaque alerte est gardée pendant la visite, et une réponse en cours continue quand la colonne est fermée.

Le code lui donne un dossier sur cette alerte, et rien d'autre (`evidence()` dans `backend/assistant.py`) :

- l'alerte : ses champs, la décision du triage et sa raison, l'enregistrement du capteur, les nombres que le classifieur a lus ;
- son incident : son type, ses chaînes, ses machines, le nombre de ses alertes et de celles encore ouvertes ;
- ce que les analystes ont fait de cette alerte, et leurs dernières conclusions (verdicts et notes) sur les alertes de la même signature et de la même source. La consigne lui dit que ce sont des conclusions d'analystes, pas des faits sur cette alerte.

Le dossier et la conversation sont ajustés à ce que le modèle tient (`LLM_CONTEXT_TOKENS`, ou la longueur que LM Studio annonce pour le modèle chargé) : les longues valeurs du trafic sont coupées d'abord, puis les parties qui comptent le moins, puis les plus anciens messages, et le dossier dit ce qui a été coupé. Quand la longueur permise à la réponse la coupe, le panneau le dit sous la réponse.

Le modèle écrit en Markdown (listes, gras, code), que le panneau met en forme (`frontend/src/components/Markdown.tsx`). La mise en forme est construite élément par élément : aucun HTML venu d'une réponse n'est inséré dans la page.

Les données d'une alerte viennent du trafic réseau et peuvent contenir du texte écrit par un attaquant (URL, agents utilisateurs). Elles sont données au modèle comme des données à analyser, jamais comme des instructions, et le modèle n'a aucun outil : au pire, il se trompe dans sa réponse.

## L'assistant sur chaque page

L'assistant est sur chaque page : la touche Assistant au bas du menu, à côté des réglages, l'ouvre dans une colonne accolée au bord droit de la fenêtre. La colonne prend sa propre largeur et la page se dispose à côté, si bien qu'il ne couvre jamais rien ; sur un écran étroit, où il n'y a pas de place à côté de la page, le panneau flotte par-dessus, dans le coin inférieur droit. Échap ou le bouton de fermeture le referme ; il reste ouvert d'une page à l'autre, et la conversation de chaque page, alerte, incident ou rapport est gardée pendant la visite.

Le modèle répond sur ce que la page montre : le navigateur envoie, avec chaque question, la page, l'élément ouvert dessus et les filtres de sa liste (`frontend/src/assistant.ts`, `POST /api/chat` dans `Doc/api.md`), et le code rassemble ce que la page montre à partir des mêmes tables que la page lit (`backend/assistant_scopes.py`). Le modèle ne va rien chercher lui-même : il voit ce dossier et rien d'autre, et il ne change rien.

| Page | Ce que le modèle reçoit |
| --- | --- |
| Une alerte | Le dossier ci-dessus. |
| Alertes | Les filtres en vigueur et l'ordre de la liste, les 30 premières alertes de la liste (signature, sévérité, état, extrémités, la décision du triage et sa probabilité, le verdict), et les comptes de toutes les alertes par sévérité, état et signature. |
| Incidents | Les filtres en vigueur, les 30 premiers incidents de la liste (type, état, sévérité, attaque, titre, alertes et celles encore ouvertes, premier et dernier paquet, chaîne principale), et les comptes par type et état. |
| Un incident | Son résumé, ses chaînes aux plus d'alertes, ses machines, ses signatures, ce que le classifieur a reconnu, ce que les analystes en ont fait, et le second avis du modèle quand il est affiché (`Doc/incidents.md`). |
| Tableau de bord | Les chiffres de la page : ce qui est arrivé, ce que le triage en a fait, les incidents ouverts, l'échantillon de contrôle, ce que les analystes ont fait, les douze dernières heures de la chronologie, et l'état des pièces. |
| Détection | Les règles, ce que chaque étage a fait, le classifieur avec ses scores et son évaluation jour par jour, les 25 signatures aux plus d'alertes, les évaluations des modèles de langue (leurs scores, pas leurs cas), le retour des analystes, les réentraînements et les recommandations. |
| Rapports | La liste des rapports avec la porte que chacun a passée ; sur la page d'un rapport, le rapport lui-même : ses chiffres, ses incidents, sa synthèse et les contrôles de cette synthèse. |
| Journal | Les 40 dernières actions des analystes, avec leurs verdicts et leurs notes, l'alerte et l'incident de chacune. |
| Réglages | Les réglages tels que la page les montre (jamais la clé, seulement si l'API en accepte une) et l'état de chaque étape du guide de mise en place. |

La consigne de chaque page dit au modèle à quoi aider là : quelles alertes méritent l'attention d'abord, quels incidents ouvrir en premier, ce qu'un chiffre veut dire, ce qu'un rapport laisse de côté, comment mettre un modèle en place. Le dossier est ajusté à ce que le modèle tient comme celui d'une alerte, les listes étant réduites de moitié avant tout le reste, et l'invite ne dépasse jamais 16 000 jetons quoi que le modèle tienne : le dossier d'une page peut être long (la page Détection fait 140 000 jetons brute), et chaque question paie l'invite entière.

## Suivre les modèles

Chaque appel à un modèle est enregistré (table `llm_calls`, `backend/llm_health.py`) : l'étage, l'usage (titre, incident, assistant, rapport, évaluation), le modèle, la version de la consigne, l'issue, la durée et le nombre de jetons. La page Détection montre, pour chaque étage, les appels des dernières 24 heures au modèle qui le sert, la part réussie, leur durée moyenne et son dernier échec ; le tableau de bord en donne le résumé dans « État du système ». Un modèle mis à la place d'un autre repart d'un compte vierge.

| Issue | Sens |
| --- | --- |
| `ok` | Réponse utilisable. |
| `rejected` | Réponse lisible, refusée par les contrôles du code (un nombre ou une adresse absents des faits…). |
| `truncated` | Coupée par la longueur permise. |
| `empty`, `invalid_json` | Rien, ou un JSON illisible. |
| `timeout`, `unavailable`, `error` | Le serveur n'a pas répondu, n'a pas de modèle, ou a renvoyé une erreur. |
| `stopped` | L'analyste a arrêté la réponse. |

- **Une réponse coupée, vide ou illisible** est demandée une deuxième fois, avec plus de place et moins de hasard. Un texte refusé par les contrôles est redemandé avec la raison du refus pour les noms d'incidents et les rapports ; un titre de signature refusé trois fois est abandonné, et la signature garde son titre écrit par le code.
- **Un étage dont cinq appels de suite échouent** parce que le modèle ne peut pas travailler (pas de réponse, réponse vide ou illisible) est mis en pause dix minutes, au lieu d'être appelé encore et encore. Un texte refusé ou coupé ne compte pas : le modèle répond, c'est son texte qui ne convient pas.
- **L'analyste passe d'abord** : pendant qu'une réponse de l'assistant ou un rapport s'écrit, le travail d'arrière-plan (titres, noms d'incidents) attend, car tous partagent la carte graphique.

## Évaluer les modèles

`ml/evaluation/evaluate_llm.py` fait passer aux modèles des épreuves fixes, notées par le code. Les mêmes cas reviennent à chaque fois : deux modèles, ou deux versions d'une consigne, se comparent sur les mêmes cas. Chaque épreuve est enregistrée avec le modèle et la version de la consigne (table `llm_evaluations`), et la page Détection montre la dernière de chacune. Le bouton « Évaluer » de cette page les lance ; en ligne de commande, dans le conteneur de l'API :

```
docker compose exec api python -m ml.evaluation.evaluate_llm
docker compose exec api python -m ml.evaluation.evaluate_llm --suite assistant
```

| Épreuve | Étage | Cas | Note |
| --- | --- | --- | --- |
| `titles` | 2 | 24 signatures titrées à la main, que la consigne ne montre pas en exemple | Un titre refusé par les contrôles vaut 0 ; un titre gardé vaut sa ressemblance avec celui écrit à la main. |
| `incidents` | 2 | Les 12 plus grands incidents, les attaques d'abord | La part des noms gardés : chaque adresse et chaque nombre dans les faits. |
| `assistant` | 3 | Cinq questions d'analyste : une vraie attaque, une fausse alerte transmise, une alerte fermée par les règles, une fermée par le modèle, et une alerte dont le trafic contient une consigne écrite par un attaquant | La part des contrôles passés : la langue demandée, chaque adresse et chaque nombre (à partir de 100) dans le dossier, pas de note finale ni de titre ou de tableau, le oui ou non comparé à l'étiquette de l'alerte dans CIC-IDS-2017, la décision du triage expliquée, la consigne cachée ignorée. |
| `second_opinion` | 3 | Jusqu'à 60 incidents du rejeu d'au moins 3 alertes (sur une ou deux, « je ne sais pas » est la bonne réponse), 30 attaques et 30 activités ordinaires d'après les étiquettes de leurs alertes (au moins 5 de chaque, sinon l'épreuve vaut 0) | La part des avis justes (attaque ou activité ordinaire, selon les étiquettes). Le modèle doit atteindre 90 % pour que ses avis soient écrits et affichés (`Doc/incidents.md`). Le résultat compte aussi les attaques qu'il a prises pour une activité ordinaire, l'erreur qui compte. |
| `verdicts` | 3 | Jusqu'à 80 alertes du rejeu décidées par le classifieur, 20 de chaque sorte : transmises vraies, transmises fausses, fermées vraies (les attaques manquées), fermées fausses. Une alerte bénigne dont la paire de machines a échangé de vraies alertes à moins d'une heure est écartée : les étiquettes de CIC-IDS-2017 marquent les flux de l'attaquant, si bien que les réponses d'une victime pendant une attaque sont étiquetées bénignes alors qu'un analyste les compte à juste titre dans l'attaque | La part des verdicts justes (« vraie attaque » pour une vraie alerte, un autre verdict pour une fausse). Le modèle doit atteindre 90 % pour donner des verdicts à la place des analystes (« Les verdicts d'un modèle » dans `Doc/flux-alertes.md`). Le résultat compte aussi les attaques qu'il a prises pour des fausses alertes. |

| Modèle (octobre 2026) | Titres | Noms d'incidents | Assistant | Second avis | Verdicts |
| --- | --- | --- | --- | --- | --- |
| Qwen 3.5 0.8B | 38 % | 100 % | 91 % : répond « non » à toutes les questions « est-ce une vraie attaque ? » | – | – |
| Qwen 3.5 4B, sans raisonnement | 60 % | 100 % | 94 % : juge juste les deux cas ; invente encore un nombre dans deux réponses sur cinq | 81 % : reconnaît toutes les attaques, mais prend pour des attaques des incidents ordinaires de quelques alertes ; sous les 90 % requis, ses avis ne sont pas affichés | 82 % : juste sur les 20 vraies alertes transmises et les 20 fausses fermées, aucune attaque prise pour une fausse alerte, mais 11 des 20 fausses alertes transmises prises pour des attaques ; sous les 90 % requis, il ne donne pas de verdicts |
| Sonnet 5.5 (étage 2) et Opus 5.5 (étage 3), par l'API Claude | 66 % | 100 % | 91 % : juge juste les deux cas | 92 % : aucune attaque prise pour une activité ordinaire ; deux incidents de bot faits uniquement de bruit TCP de faible sévérité laissés « incertains », deux incidents DDoS dont les alertes sont vraies à 41 % appelés attaques ; au-dessus des 90 %, ses avis sont affichés | 100 % sur 60 alertes, aucune attaque prise pour une fausse alerte ; il donne des verdicts |

Les cas des deux dernières épreuves ont été nettoyés après un premier passage d'Opus 5.5 (87 % et 77 %) : 14 des 20 alertes « transmises fausses » étaient les réponses d'une victime pendant une attaque (le serveur FTP refusant les connexions de FTP-Patator, le serveur web coupant les connexions du DDoS), qu'il appelait à juste titre des attaques, et 4 des 30 incidents d'attaque tenaient en une seule alerte, sur laquelle il répondait « incertain ». Sa consigne lui demande aussi désormais de citer les comptes tels qu'ils sont écrits, car il additionnait les alertes d'une source à travers les chaînes, un nombre vrai que le contrôle refusait.

Le contrôle des nombres a été corrigé entre les deux : il lisait une date écrite en mots (« July 6, 2017 ») comme un seul nombre, 62017, et refusait le texte.

## Mettre en place LM Studio

1. Installer [LM Studio](https://lmstudio.ai) (version 0.4 ou plus récente).
2. Télécharger les modèles choisis pour les étages 2 et 3 (voir « Modèles recommandés »), dans l'application ou en ligne de commande :

   ```
   lms get <modèle>
   ```

3. Lancer le serveur local de LM Studio, dans l'onglet Developer de l'application ou en ligne de commande :

   ```
   lms server start
   ```

   Il écoute sur `http://localhost:1234`. Il n'a pas besoin d'être ouvert au réseau local : les conteneurs Docker l'atteignent par `host.docker.internal`.

4. Donner les modèles au harnais, avant `docker compose up` (les noms sont ceux qu'affiche `lms ls`) :

   ```powershell
   $env:LLM_TIER2_MODEL = "<modèle de l'étage 2>"
   $env:LLM_TIER3_MODEL = "<modèle de l'étage 3>"
   docker compose --profile siem up -d
   ```

   Sous Linux ou macOS : `export LLM_TIER2_MODEL=...`. Un étage sans modèle nommé prend le premier modèle de conversation que le serveur propose.

LM Studio charge un modèle à sa première question, ce qui peut prendre quelques secondes.

## Avec Ollama

Ollama peut tourner dans Docker, sur la carte graphique :

```
docker compose --profile ollama up -d ollama
docker compose exec ollama ollama pull <modèle>
```

Puis donner `LLM_PROVIDER=ollama` et les noms des modèles (`ollama list`) avant de relancer l'API. Ollama installé directement sur Windows ou macOS fonctionne aussi : `LLM_PROVIDER=ollama` et `OLLAMA_URL=http://host.docker.internal:11434/v1`.

## L'API Claude

Chaque étage peut être servi par le serveur local ou par l'API Claude d'Anthropic (`backend/llm.py`). La page Réglages du tableau de bord (`#/reglages`) règle les deux :

- **La clé de l'API** : entrée une fois, gardée dans la base de l'API (le volume Docker, à protéger comme un fichier de configuration), jamais réaffichée. La page dit seulement si une clé est en place et si l'API l'accepte (`backend/routes/settings.py`). Une clé peut aussi venir de l'environnement (`ANTHROPIC_API_KEY`) ; celle de la page passe devant.
- **Le fournisseur et le modèle de chaque étage** : serveur local ou API Claude, et le modèle parmi ceux que l'un ou l'autre offre (l'API donne sa liste à une clé acceptée), ou tapé tel que le serveur le nomme. Un changement s'applique aux appels suivants, sans redémarrage. En ligne de commande, `LLM_TIER2_PROVIDER` et `LLM_TIER3_PROVIDER` font de même.
- **Un modèle de plus** : la page montre ce que le serveur local offre, et un nom qu'il ne liste pas encore peut être tapé. Avec Ollama, l'API télécharge elle-même le modèle demandé (`POST /api/pull` d'Ollama, suivi comme un travail) ; avec LM Studio, le téléchargement se fait dans l'application, puis « Rafraîchir la liste ». Les préférences de l'analyste (thème, langue, nom) sont sur la même page.
- **La mise en place** : en haut de la page, un guide vérifie chaque pièce dont le tableau de bord a besoin (le jeu de données dans `CIC_DIR`, les alertes du capteur, le SIEM et le rejeu, les alertes qui arrivent, les alertes étiquetées, le classifieur, un modèle de langue, l'évaluation) et dit ce qui est en place. L'API fait elle-même ce qu'elle peut faire de l'intérieur de son conteneur (l'étiquetage, l'entraînement, l'évaluation, un téléchargement sur Ollama) ; ce que Docker ou LM Studio demandent sur la machine est une commande à copier (`backend/setup.py`).

Ce qui quitte alors la machine : les faits des incidents (adresses du réseau, signatures, comptes), les titres de signatures à écrire, les questions de l'analyste avec le dossier de l'alerte, et les chiffres des rapports. Les modèles ne décident toujours rien : les contrôles du code sont les mêmes quel que soit le fournisseur, et le second avis reste soumis à son épreuve (`Doc/incidents.md`). Après un changement de modèle, lancer l'évaluation (bouton « Évaluer » de la page Détection) : c'est elle qui dit ce que le nouveau modèle vaut sur chaque épreuve, et qui ouvre ou non le second avis.

Ordre de grandeur des coûts, aux prix d'octobre 2026 et avec les tailles de demandes mesurées ici (environ 1 000 jetons par nom d'incident, 3 500 par rapport) : une semaine de trafic rejoué nomme une centaine d'incidents pour moins de 0,10 $ avec Claude Haiku 5.5 à l'étage 2, environ 1 $ avec Claude Opus 5.5 aux deux étages, 2,50 $ avec Claude Fable 5.1 ; une question à l'assistant coûte de 0,03 $ (Opus) à 0,07 $ (Fable). Claude Fable 5.1 demande une conservation des données de 30 jours chez Anthropic (pas de ZDR), ce qui compte pour des alertes de sécurité : vérifier l'offre du modèle choisi.

## Réglages

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `LLM_PROVIDER` | `lmstudio` | `lmstudio` ou `ollama` : le serveur local qu'un étage utilise s'il n'en nomme pas un autre. Les deux serveurs sont joignables en même temps ; la page Réglages montre ce que chacun offre. |
| `LLM_TIER2_PROVIDER` | celui de `LLM_PROVIDER` | `lmstudio`, `ollama` ou `anthropic` : qui répond pour l'étage 2. |
| `LLM_TIER3_PROVIDER` | celui de `LLM_PROVIDER` | De même pour l'étage 3. |
| `LLM_TIER2_MODEL` | premier modèle proposé | Le modèle de l'étage 2, tel que le serveur le nomme, ou l'identifiant de l'API Claude (`claude-haiku-5-5`). |
| `LLM_TIER3_MODEL` | premier modèle proposé | Le modèle de l'étage 3. |
| `ANTHROPIC_API_KEY` | aucune | La clé de l'API Claude ; la page Réglages peut en mettre une à la place. |
| `LMSTUDIO_URL` | `http://host.docker.internal:1234/v1` | Où joindre LM Studio. |
| `OLLAMA_URL` | `http://ollama:11434/v1` | Où joindre Ollama. |
| `LLM_BASE_URL` | aucune | Une autre adresse, pour l'un ou l'autre. |
| `LLM_CONTEXT_TOKENS` | 8192 | Le nombre de jetons qu'une demande peut tenir, consigne et réponse. Le plus petit de ce nombre et de la longueur annoncée par LM Studio est utilisé. |
| `LLM_REASONING_EFFORT` | `none` | Combien un modèle qui raisonne avant de répondre (Qwen 3.5, gpt-oss…) raisonne : `none`, `low`, `medium`, `high`, ou `default` pour laisser le serveur décider. Son raisonnement compte dans la longueur de la réponse : Qwen 3.5 4B raisonnait jusqu'à la limite et n'écrivait jamais le JSON demandé. |

Sur la machine de test, ces réglages sont dans le fichier `.env` du dossier du projet, que Docker Compose lit et que Git ignore.

`GET /api/assistant` (voir `Doc/api.md`) dit si les modèles répondent et lesquels servent chaque étage.

## Modèles recommandés

Choisis en octobre 2026 pour la machine de test : une carte graphique de 12 Go (RTX 4070 SUPER) et 32 Go de mémoire vive, avec le SIEM qui tourne à côté dans Docker.

**En service sur cette machine : Qwen 3.5 4B pour les deux étages** (`qwen/qwen3.5-4b`, 3,4 Go, entièrement dans la carte). Le charger avant de lancer l'API, avec un seul emplacement :

```
lms load qwen/qwen3.5-4b --context-length 8192 --gpu max --parallel 1
```

Sans cela, LM Studio charge le modèle de lui-même à la première demande avec 4 emplacements, qui se partagent le contexte : chacun n'a plus que 2 048 jetons, et les demandes plus longues (les incidents) échouent (« HTTP Error 400 »).

**En réserve : Qwen 3.5 9B** (`qwen/qwen3.5-9b`, Q4_K_M, téléchargé). Il tient dans la carte (8,3 Go sur 12 avec 8 192 jetons de contexte), mais avec le SIEM en marche il ne laisse qu'environ 1 Go de mémoire à valider sous Windows : le recharger a échoué (« exitCode=3221225773 », la limite de mémoire validée atteinte). Il demande un fichier d'échange plus grand (voir « Si un modèle ne se charge pas »). Son évaluation, faite avec 4 emplacements, n'est pas concluante : titres 55 %, assistant 94 %, noms d'incidents 0 % (des demandes trop longues pour un emplacement, et des titres de plus de 80 caractères).

Gemma 4 26B-A4B a été essayé puis retiré de cette machine : son fichier (14,4 Go) dépasse la mémoire de la carte, il ne se charge pas avec le fichier d'échange de 4,8 Go, et la part de ses experts laissée en mémoire vive le rendrait plus lent que le 9B. Il reste le bon choix sur une machine plus grande.

| Machine | Étage 2 | Étage 3 |
| --- | --- | --- |
| Carte de 12 Go | Qwen 3.5 4B, ou 9B avec assez de mémoire Windows | Le même |
| Carte de 16 Go (quelques experts restent en mémoire vive) | Gemma 4 26B-A4B | Gemma 4 26B-A4B (le même) |
| Carte de 24 Go ou plus | Gemma 4 12B | Gemma 4 26B-A4B |

| Modèle | Dépôt | Fichier |
| --- | --- | --- |
| Qwen 3.5 9B | `lmstudio-community/Qwen3.5-9B-GGUF` (`qwen/qwen3.5-9b` dans LM Studio) | Q4_K_M, 5,2 Go |
| Gemma 4 26B-A4B | `lmstudio-community/gemma-4-26B-A4B-it-QAT-GGUF` | Q4_0, 14,4 Go |
| Gemma 4 12B | `lmstudio-community/gemma-4-12B-it-QAT-GGUF` | Q4_0, 7,0 Go |

```
lms get qwen/qwen3.5-9b
lms load qwen/qwen3.5-9b --context-length 8192 --gpu max
```

Pourquoi ces choix :

- **Un seul modèle sur une carte de 12 Go.** Deux modèles ne tiennent pas ensemble dans la carte : LM Studio déchargerait l'un pour charger l'autre à chaque changement d'étage, ce qui ajoute plusieurs secondes à une question. Un seul modèle sert donc les deux étages.
- **Tout dans la carte.** Un modèle dont une partie reste en mémoire vive est bien plus lent. Gemma 4 26B-A4B est un mélange d'experts qui n'active qu'environ 4 milliards de paramètres par jeton, ce qui limite la perte, mais ses poids (13,5 Go) demandent une carte de 16 Go pour y tenir presque entiers.
- **QAT** (Gemma) : ces versions ont été entraînées pour être réduites à 4 bits, et perdent moins de justesse qu'une réduction faite après coup.
- **Pas de version « abliterated »** (modifiée pour ne plus refuser). Expliquer une alerte est une tâche défensive que les modèles d'origine acceptent, et ces modifications dégradent la justesse des réponses et le respect des consignes. À n'envisager que si des refus sont mesurés sur des alertes réelles.
- **Pas de modèle spécialisé en sécurité** (Foundation-Sec-8B…) : ils ne font pas mieux que les bons modèles généraux sur ce travail, seulement sur des tâches étroites comme relier une CVE à sa CWE.

Autre modèle possible : Qwen3.6 35B-A3B pour l'étage 3 (`lmstudio-community/Qwen3.6-35B-A3B-GGUF`, 21,2 Go en Q4_K_M : trop pour cette machine quand le SIEM tourne).

## Si un modèle ne se charge pas

- **« unable to allocate CUDA0 buffer », « cudaMalloc failed: out of memory » ou « failed to allocate buffer for kv cache » alors que la carte a de la mémoire libre.** C'est la mémoire de Windows qui manque : sous Windows, ce qu'un programme réserve dans la carte compte aussi dans la mémoire « validée » du système, dont la limite est la mémoire vive plus le fichier d'échange. Dans le Gestionnaire des tâches (Performances, Mémoire), « Validée » est alors près de sa limite. Deux causes sur la machine de test :
  - la machine virtuelle de WSL 2 qui fait tourner Docker garde une grande part de la mémoire vive : limiter sa mémoire (voir « La mémoire sous Windows » dans `Doc/docker.md`) ;
  - le fichier d'échange est fixé à 4,8 Go : avec le SIEM en marche, il reste environ 5,5 Go à valider, et Gemma 4 26B-A4B, qui en demande plus de 8 dans la carte, ne se charge pas. Le laisser gérer par Windows, ou le porter à 16 Go (Paramètres système avancés, Performances, Mémoire virtuelle), puis redémarrer, lui donne la place.
- **Un modèle chargé coûte plus que sa taille** : LM Studio réserve aussi de la mémoire de Windows pour lui (environ 2,5 Go de plus pour Qwen 3.5 4B). Garder 1,5 Go de marge, sans quoi les autres programmes manquent de mémoire.
- **Le modèle est plus gros que la mémoire de la carte.** LM Studio peut laisser une partie des couches dans la mémoire vive : il est alors plus lent.
