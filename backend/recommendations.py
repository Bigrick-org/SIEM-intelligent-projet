"""What the detection page advises the team to do next (GET /api/triage, "recommendations").

Each piece of advice is a fact the code counted from the figures of the harness, never a guess: an attack still open,
closed alerts waiting for their check, a model that fails, a signature the analysts keep dismissing, enough verdicts to
retrain. The page writes each one in the language of the interface, from its kind and its figures.
"""

from backend.triage import NEW_SIGNATURE_BELOW

# A tier whose calls succeeded less often than this, over at least this many calls, is worth a look
FAILING_SHARE, FAILING_CALLS = 0.8, 10
# The bursts are worth a look when they are at least this share of what the triage escalates
BURST_SHARE = 0.25
# A signature the analysts dismissed this many times, and never confirmed, could be closed by a rule
DISMISSED_AT_LEAST = 5
NOISY_SIGNATURES = 3
TONE_ORDER = {"critical": 0, "warning": 1, "info": 2}


def recommendations(triage, dashboard, siem):
    """The advice, the most urgent first: {"kind", "tone", and the figures it names}"""
    items = []
    if siem.startswith("unreachable"):
        items.append({"kind": "siem_down", "tone": "critical", "detail": siem})

    open_attacks = dashboard["incidents"]["open_attacks_by_severity"]
    if open_attacks.get("critical"):
        items.append({"kind": "critical_attacks", "tone": "critical", "count": open_attacks["critical"]})

    models = triage["models"]
    if not models.get("available"):
        items.append({"kind": "no_model", "tone": "warning", "detail": models.get("error")})
    for tier, health in sorted(triage["llm"]["tiers"].items()):
        if health["paused_until"]:
            items.append({"kind": "model_paused", "tone": "critical", "tier": int(tier), "model": health["model"]})
        elif health["calls"] >= FAILING_CALLS and health["ok"] / health["calls"] < FAILING_SHARE:
            items.append({"kind": "model_failing", "tone": "warning", "tier": int(tier), "model": health["model"],
                          "share": round(health["ok"] / health["calls"], 3)})

    feedback = triage["feedback"]
    if feedback["review"].get("waiting"):
        items.append({"kind": "review_waiting", "tone": "warning", "count": feedback["review"]["waiting"]})
    last = triage["retrainings"][0] if triage["retrainings"] else None
    if feedback["usable_verdicts"] >= feedback["minimum_verdicts"] and (last is None or feedback["usable_verdicts"] > last["verdicts"]):
        items.append({"kind": "retrain_ready", "tone": "info", "count": feedback["usable_verdicts"]})

    noisy = 0
    for signature in sorted(triage["signatures"], key=lambda s: -s["escalated"]):
        verdicts = signature["verdicts"]
        dismissed = verdicts["false_positive"] + verdicts["benign_positive"]
        if dismissed >= DISMISSED_AT_LEAST and not verdicts["true_positive"]:
            items.append({"kind": "noisy_signature", "tone": "info", "signature": signature["signature"],
                          "title_en": signature["title_en"], "title_fr": signature["title_fr"],
                          "escalated": signature["escalated"], "dismissed": dismissed})
            noisy += 1
            if noisy == NOISY_SIGNATURES:
                break

    escalated = sum(kind["count"] for kind in triage["escalations"])
    bursts = next((kind["count"] for kind in triage["escalations"] if kind["name"] == "burst"), 0)
    if escalated and bursts / escalated >= BURST_SHARE:
        items.append({"kind": "bursts", "tone": "info", "share": round(bursts / escalated, 3), "alerts": bursts,
                      "incidents": dashboard["incidents"]["by_kind"].get("burst", {}).get("open", 0)})

    # Signatures the classifier hardly saw in training: their alerts are escalated until verdicts teach it
    new = [s for s in triage["signatures"] if s["escalated"] and s["in_training"] < NEW_SIGNATURE_BELOW]
    if new:
        items.append({"kind": "new_signatures", "tone": "info", "count": len(new),
                      "alerts": sum(s["escalated"] for s in new)})

    current = {models.get("tier2_model"), models.get("tier3_model")} - {None}
    evaluated = {evaluation["model"] for evaluation in triage["llm_evaluations"]}
    if models.get("available") and current - evaluated:
        items.append({"kind": "evaluate_models", "tone": "info", "models": sorted(current - evaluated)})
    if triage["titles"]["given_up"]:
        items.append({"kind": "titles_given_up", "tone": "info", "count": triage["titles"]["given_up"]})
    return sorted(items, key=lambda item: TONE_ORDER[item["tone"]])
