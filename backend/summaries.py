"""Short titles for the signatures, shown in the rows of the dashboard instead of the whole signature.

Three sources, in this order:
  1. backend/signature_summaries.json, written by hand for every signature the sensor raises on CIC-IDS-2017
  2. the table signature_titles, filled by the tier 2 model for any other signature (TitleWriter)
  3. the signature itself, without the name of its rule set and family ("ET WEB_SERVER ...")
A title the model writes is checked before it is kept (check_title). A signature it fails on is tried a few times,
then given up: the plain signature stays.
"""

import json
import re
import threading
from datetime import datetime, timezone
from pathlib import Path

from backend.db import connect
from backend.llm import CallFailed, prompt_version

CURATED = {
    int(signature_id): entry
    for signature_id, entry in json.loads(Path(__file__).with_name("signature_summaries.json").read_text(encoding="utf-8")).items()
}

RULE_SETS = {"ET", "ETPRO", "SURICATA", "GPL"}
# The model writes the titles of this many signatures at a time
BATCH = 8
POLL_SECONDS = 20
# A signature the model failed on this many times is given up
MOST_ATTEMPTS = 3
LONGEST_TITLE = 80
# What a small model writes about itself instead of a title
NOT_A_TITLE = re.compile(r"(as an ai|i cannot|i can't|sorry|note\b|je ne peux|désolé|en tant qu)", re.IGNORECASE)


def plain_signature(signature):
    """The signature without its rule set and family: "ET WEB_SERVER Script tag in URI" -> "Script tag in URI" """
    words = signature.split()
    if len(words) > 2 and words[0] in RULE_SETS:
        words = words[2:] if words[1].isupper() else words[1:]
    return " ".join(words) or signature


def french_spaces(text):
    """A non-breaking space before the French : ; ? and %, where a plain space would let the line break there"""
    for mark in (":", ";", "?", "%"):
        text = text.replace(f" {mark}", f"\u00a0{mark}")
    return text


def titles(connection, signatures):
    """{signature_id: {"en", "fr"}} for the (signature_id, signature) pairs given"""
    signatures = dict(signatures)
    written = {}
    unknown = [s for s in signatures if s not in CURATED and s is not None]
    for start in range(0, len(unknown), 500):
        chunk = unknown[start:start + 500]
        for row in connection.execute(
            f"SELECT signature_id, en, fr FROM signature_titles WHERE signature_id IN ({','.join('?' * len(chunk))})", chunk
        ):
            written[row["signature_id"]] = {"en": row["en"], "fr": row["fr"]}
    result = {}
    for signature_id, signature in signatures.items():
        entry = CURATED.get(signature_id) or written.get(signature_id)
        result[signature_id] = entry or {"en": plain_signature(signature), "fr": plain_signature(signature)}
    return result


def with_titles(connection, rows):
    """The rows of alerts as dicts, each with the title of its signature in both languages"""
    items = [dict(row) for row in rows]
    found = titles(connection, {(i["signature_id"], i["signature"]) for i in items})
    for item in items:
        title = found[item["signature_id"]]
        item["summary_en"], item["summary_fr"] = title["en"], title["fr"]
    return items


SYSTEM = """You write the titles of intrusion-detection alerts for the dashboard of a security operations team.
A title says in a few plain words what the alert is about, at most 50 characters, without the name of the rule set
(ET, SURICATA, GPL) and without jargon an analyst would not use. Give each title in English and in French.
The French one is natural French, not a word-for-word translation, with a non-breaking space before ":" and "?".
Answer only with the JSON object asked for."""

EXAMPLES = [2009714, 2002383, 2210044, 2023207, 2027757, 2226001]

SCHEMA = {
    "type": "object",
    "properties": {
        "titles": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "signature_id": {"type": "integer"},
                    "en": {"type": "string"},
                    "fr": {"type": "string"},
                },
                "required": ["signature_id", "en", "fr"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["titles"],
    "additionalProperties": False,
}

# The version of the prompt, recorded with each call: the evaluation compares the results of each version
PROMPT_VERSION = prompt_version(SYSTEM, json.dumps(SCHEMA))


def prompt_for(batch, examples=EXAMPLES):
    shown = "\n".join(
        f'- {CURATED[i]["signature"]} -> en: "{CURATED[i]["en"]}", fr: "{CURATED[i]["fr"]}"' for i in examples
    )
    asked = "\n".join(f"- signature_id {signature_id}: {signature} (category: {category})"
                      for signature_id, signature, category in batch)
    return f"Examples of titles:\n{shown}\n\nWrite the titles of these signatures:\n{asked}"


def check_title(en, fr, signature):
    """Why a title is not one to keep, or None"""
    for text in (en, fr):
        if not text:
            return "a language is missing"
        if len(text) > LONGEST_TITLE:
            return f"longer than {LONGEST_TITLE} characters"
        if "\n" in text:
            return "more than one line"
        if text.split()[0].rstrip(":").upper() in RULE_SETS:
            return "starts with the name of a rule set"
        if text.lower() in (signature.lower(), plain_signature(signature).lower()):
            return "repeats the signature"
        if NOT_A_TITLE.search(text):
            return "speaks of itself rather than of the alert"
    return None


def write_titles(models, batch, examples=EXAMPLES, purpose="title"):
    """
    Ask tier 2 for the titles of a batch of (signature_id, signature, category). Return ({signature_id: (en, fr)} of
    the titles kept, {signature_id: why it was not}). Raises CallFailed when the model gave nothing usable.
    """
    asked = {signature_id: signature for signature_id, signature, _ in batch}
    answer = models.complete_json(2, SYSTEM, prompt_for(batch, examples), SCHEMA, purpose=purpose, version=PROMPT_VERSION)
    kept, refused = {}, {}
    for item in answer.get("titles", []):
        signature_id = item.get("signature_id")
        if signature_id not in asked or signature_id in kept:
            continue
        en, fr = str(item.get("en", "")).strip(), str(item.get("fr", "")).strip()
        fr = french_spaces(fr)
        why = check_title(en, fr, asked[signature_id])
        if why:
            refused[signature_id] = why
        else:
            kept[signature_id] = (en, fr)
    for signature_id in asked:
        if signature_id not in kept and signature_id not in refused:
            refused[signature_id] = "not in the answer"
    return kept, refused


class TitleWriter:
    """Asks the tier 2 model for the titles of the signatures that have none, in the background"""

    def __init__(self, models):
        self.models = models

    def missing(self, connection):
        rows = connection.execute(
            "SELECT DISTINCT signature_id, signature, category FROM alerts WHERE signature_id IS NOT NULL"
            " AND signature_id NOT IN (SELECT signature_id FROM signature_titles)"
            " AND signature_id NOT IN (SELECT signature_id FROM title_failures WHERE attempts >= ?)", [MOST_ATTEMPTS]
        ).fetchall()
        return [(r["signature_id"], r["signature"], r["category"]) for r in rows if r["signature_id"] not in CURATED]

    def failed(self, failures):
        """Count one more attempt for each of these {signature_id: why}"""
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with connect() as connection:
            connection.executemany(
                "INSERT INTO title_failures (signature_id, attempts, last_at, last_error) VALUES (?, 1, ?, ?)"
                " ON CONFLICT(signature_id) DO UPDATE SET attempts = attempts + 1, last_at = excluded.last_at,"
                " last_error = excluded.last_error", [(s, now, why[:200]) for s, why in failures.items()])

    def write_once(self, stop=None):
        """Write the titles of one batch of signatures. Return how many were written."""
        with connect() as connection:
            batch = self.missing(connection)[:BATCH]
        if not batch:
            return 0
        # An analyst waiting for an answer comes first: they share the graphics card
        self.models.wait_for_foreground(stop)
        model = self.models.model_for(2)
        try:
            kept, refused = write_titles(self.models, batch)
        except CallFailed as error:
            self.failed({signature_id: f"{error.outcome}: {error}" for signature_id, _, _ in batch})
            raise
        if refused:
            self.failed(refused)
        signatures = {signature_id: signature for signature_id, signature, _ in batch}
        with connect() as connection:
            connection.executemany(
                "INSERT OR REPLACE INTO signature_titles (signature_id, signature, en, fr, model) VALUES (?, ?, ?, ?, ?)",
                [(s, signatures[s], en, fr, model) for s, (en, fr) in kept.items()])
        return len(kept)

    def run(self, stop):
        while not stop.is_set():
            # No model answers (none set up, or the server is down): quiet until the settings or the server change
            if not self.models.available():
                stop.wait(60)
                continue
            try:
                written = self.write_once(stop)
                if written:
                    print(f"Titles: {written} signatures", flush=True)
                    continue
            except Exception as error:  # a model that is down must not stop the API
                print(f"Titles: {error}", flush=True)
            stop.wait(POLL_SECONDS)


def start_title_writer(models):
    stop = threading.Event()
    threading.Thread(target=TitleWriter(models).run, args=(stop,), name="titles", daemon=True).start()
    return stop
