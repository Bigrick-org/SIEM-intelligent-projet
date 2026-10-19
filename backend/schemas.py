"""What the API takes and gives (backend/main.py and backend/routes/). The endpoints are described in Doc/api.md."""

from typing import Literal

from pydantic import BaseModel, Field

Severity = Literal["low", "medium", "high", "critical"]
Status = Literal["new", "acknowledged", "closed"]
Verdict = Literal["true_positive", "benign_positive", "false_positive"]
# What an analyst can do with an alert (backend/actions.py). review: confirm that an alert the triage closed, drawn
# for a check (backend/review.py), was indeed no attack.
Action = Literal["acknowledge", "close", "reopen", "comment", "review"]
IncidentAction = Literal["acknowledge", "close", "reopen", "comment"]
# Why the escalated alerts of an incident were grouped (backend/incidents.py): an attack the model recognized, a
# burst of one source, a signature new to the model, anything else
IncidentKind = Literal["attack", "burst", "new_signature", "other"]
Lang = Literal["fr", "en"]


class Alert(BaseModel):
    id: int
    detected_at: str
    event_time: str
    signature_id: int | None
    signature: str
    # A short title for the signature, in each language of the interface (backend/summaries.py)
    summary_en: str
    summary_fr: str
    category: str
    severity: Severity
    src_ip: str | None
    src_port: int | None
    dest_ip: str | None
    destination_port: int
    protocol: str
    triage_tier: Literal["rules", "model"]
    triage_reason: str
    confidence: float | None
    predicted_attack: str | None
    # What the triage decided, whatever the analysts did since
    triage_action: Literal["escalate", "close"] | None
    status: Status
    # The analyst who took the alert, their verdict when they closed it, and when (backend/actions.py)
    assignee: str | None
    verdict: Verdict | None
    acknowledged_at: str | None
    resolved_at: str | None
    # The incident of an escalated alert, once it is put in one (backend/incidents.py)
    incident_id: int | None
    # A closed alert drawn for an analyst to check (backend/review.py): 1 while it waits, 2 once checked
    review: int | None


class Event(BaseModel):
    at: str
    analyst: str
    action: Action
    verdict: Verdict | None
    comment: str | None
    # How many alerts the action was applied to: more than 1 when the alerts like this one were included
    batch_size: int
    # The incident, when the action was taken on all its alerts at once
    incident_id: int | None = None


class MainChain(BaseModel):
    """The source, the destination and the signature of most alerts of an incident"""
    src: str | None
    dest: str | None
    signature_id: int | None
    title_en: str | None
    title_fr: str | None


class IncidentSummary(BaseModel):
    id: int
    kind: IncidentKind
    # new while one of its alerts is new, acknowledged while one is being handled, closed when all are
    status: Status
    severity: Severity | None
    # The attack the model recognized in most of its alerts, if any
    attack: str | None
    alerts: int
    new_alerts: int
    acknowledged_alerts: int
    # The time of the traffic of its first and last alerts, and when the SIEM raised them
    first_event: str | None
    last_event: str | None
    first_detected: str | None
    last_detected: str | None
    host_count: int
    signature_count: int
    main_chain: MainChain | None
    # Written by the tier 2 model from the facts of the incident (named_by), or none: the interface then composes
    # one from the kind and the main chain
    title_en: str | None
    title_fr: str | None
    summary_en: str | None
    summary_fr: str | None
    named_by: str | None


class AlertDetail(Alert):
    # The alert as the SIEM stored it: its rule, and the record of the sensor with the traffic it saw
    siem: dict | None
    # The numbers the classifier read, and the inputs of the checkpoint
    features: dict | None
    # What the analysts did with it, oldest first
    history: list[Event]
    # The other open alerts with the same signature from the same source
    similar_open: int
    # Its incident, if it is in one
    incident: IncidentSummary | None


class ActionRequest(BaseModel):
    action: Action
    # Needed to close, and to confirm a check
    verdict: Verdict | None = None
    comment: str | None = Field(None, max_length=2000)
    # The name the analyst gave in the settings of the interface
    analyst: str = Field("", max_length=60)
    # Also apply it to the alerts like this one (not for a comment or a check)
    similar: bool = False


class ActionResult(BaseModel):
    # How many alerts the action was applied to
    applied: int
    alert: AlertDetail


class ActivityEntry(BaseModel):
    at: str
    analyst: str
    action: Action
    verdict: Verdict | None
    comment: str | None
    # The alert the analyst acted on, and how many alerts the action was applied to in all
    alert_id: int
    alerts: int
    signature: str
    summary_en: str
    summary_fr: str
    severity: Severity
    # The incident, when the action was taken on all its alerts at once
    incident: IncidentSummary | None


class ActivityPage(BaseModel):
    total: int
    items: list[ActivityEntry]


class AlertPage(BaseModel):
    total: int
    items: list[Alert]


class Count(BaseModel):
    name: str
    count: int


class Stats(BaseModel):
    total: int
    by_signature: list[Count]
    by_severity: list[Count]
    by_status: list[Count]


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=8000)


# The pages of the dashboard the assistant can be asked about, and the item open on one (backend/assistant_scopes.py)
ScopePage = Literal["dashboard", "incidents", "incident", "alerts", "alert", "detection", "reports", "report", "journal",
                    "settings"]


class ChatScope(BaseModel):
    page: ScopePage
    # The alert, the incident or the report open on the page
    id: int | None = None
    # The filters of the list shown, as the page holds them
    filters: dict[str, str | int | float | bool] | None = None


class ChatRequest(BaseModel):
    # The whole conversation, kept by the browser, ending with the question of the analyst
    messages: list[ChatMessage] = Field(min_length=1, max_length=60)
    lang: Lang = "fr"
    # What the analyst is looking at; the route of an alert sets it itself
    scope: ChatScope | None = None


# ---- Incidents (backend/routes/incidents.py)

class Chain(BaseModel):
    """Alerts of one signature between two hosts"""
    src: str | None
    dest: str | None
    signature_id: int | None
    signature: str
    title_en: str
    title_fr: str
    alerts: int
    first: str
    last: str
    port: int | None


class HostCount(BaseModel):
    name: str
    count: int


class SignatureCount(BaseModel):
    signature_id: int | None
    signature: str
    title_en: str
    title_fr: str
    count: int


class Timeline(BaseModel):
    # The time of the traffic of the first slice; each slice lasts slice_seconds
    start: str | None
    slice_seconds: int
    counts: list[int]


class IncidentEvent(BaseModel):
    at: str
    analyst: str
    action: IncidentAction
    verdict: Verdict | None
    comment: str | None
    batch_size: int


class ApiKeyRequest(BaseModel):
    api_key: str


Provider = Literal["lmstudio", "ollama", "anthropic"]


class TierChoice(BaseModel):
    provider: Provider
    # Empty: the first model the provider offers
    model: str | None = None


class TiersRequest(BaseModel):
    # "2" and "3"
    tiers: dict[str, TierChoice]


class LocalServerView(BaseModel):
    provider: str
    url: str
    available: bool
    models: list[str]
    error: str | None


class AnthropicView(BaseModel):
    """The Claude API as the page sees it: never the key itself"""
    configured: bool
    active: bool
    models: list[str]
    error: str | None
    # Where the key comes from
    source: Literal["page", "environment"] | None


class TierView(BaseModel):
    provider: Provider
    model: str | None
    # The model that answers now: the one named, or the first the provider offers
    in_use: str | None


class SettingsView(BaseModel):
    # lmstudio and ollama
    servers: dict[str, LocalServerView]
    anthropic: AnthropicView
    tiers: dict[str, TierView]
    known_anthropic_models: list[str]


class SecondOpinion(BaseModel):
    """What the tier 3 model thinks the facts of the incident look like (backend/second_opinion.py): advisory, shown
    with how often that model was right on the labelled incidents of the replay"""
    verdict: Literal["attack", "ordinary", "unsure"]
    reasons_en: list[str]
    reasons_fr: list[str]
    model: str
    accuracy: float
    cases: int
    measured_at: str


class IncidentDetail(IncidentSummary):
    # The chains with the most alerts, and how many there are in all
    chains: list[Chain]
    chain_count: int
    # The hosts at the ends of its alerts, with how many alerts each: those of the network, the others
    internal_hosts: list[HostCount]
    external_hosts: list[HostCount]
    signatures: list[SignatureCount]
    # The attacks the model recognized in its alerts
    recognized: list[Count]
    timeline: Timeline
    # The incidents found later to be the same attack, merged into this one
    merged: list[int]
    # What the analysts did with the incident as a whole, oldest first
    history: list[IncidentEvent]
    # None until the tier 3 model has given one, and only while that model is measured well enough
    second_opinion: SecondOpinion | None = None


class IncidentPage(BaseModel):
    total: int
    # For the filters: how many incidents of each kind are in each state, whatever the filters
    counts: dict[str, dict[str, int]]
    items: list[IncidentSummary]


class IncidentActionRequest(BaseModel):
    action: IncidentAction
    verdict: Verdict | None = None
    comment: str | None = Field(None, max_length=2000)
    analyst: str = Field("", max_length=60)


class IncidentActionResult(BaseModel):
    # How many of its alerts the action was applied to
    applied: int
    incident: IncidentDetail


# ---- Long jobs and reports (backend/routes/work.py)

JobKind = Literal["retrain", "report", "evaluate", "label", "train", "pull", "verdicts"]


class JobRequest(BaseModel):
    kind: JobKind
    # The language of a report
    lang: Lang = "fr"
    # The model a pull downloads on Ollama (the suggested one when empty)
    model: str | None = None


class JobEvent(BaseModel):
    id: int
    at: str
    message: str


class Job(BaseModel):
    id: int
    kind: JobKind
    status: Literal["queued", "running", "done", "failed"]
    created_at: str
    started_at: str | None
    finished_at: str | None
    # Where it is, and how far from 0 to 1
    stage: str | None
    progress: float
    params: dict | None
    result: dict | None
    error: str | None
    # Its messages after the one asked for (GET /api/jobs/{id}?after=...), oldest first
    events: list[JobEvent] = []


class ReportListing(BaseModel):
    id: int
    created_at: str
    lang: Lang
    # pass: the model's summary passed every check; warn: no model, the code's summary; fail: the model's text was
    # refused twice, the code's summary (backend/management_report.py)
    gate: Literal["pass", "warn", "fail"]
    model: str | None
