"""The settings an analyst changes from the Settings page of the dashboard, kept in the alerts database: the key of
the Claude API, and the provider and model of each tier. They override the environment (backend/llm.py lists its
variables), which stays the way to set a machine up without the page.

The key is kept as it was typed, in the database of the API (the Docker volume): protect that file as a
configuration file. It is never given back: the API only says whether one is set and whether the Claude API accepts
it (backend/routes/settings.py).
"""

from datetime import datetime, timezone

from backend.db import connect
from backend.llm import PROVIDERS, TIERS, settings_from_environment

# What the page may set
NAMES = ("anthropic_api_key", "tier2_provider", "tier2_model", "tier3_provider", "tier3_model")


def stored(connection):
    """The values set from the page"""
    return {row["name"]: row["value"] for row in connection.execute(
        f"SELECT name, value FROM settings WHERE name IN ({','.join('?' * len(NAMES))})", NAMES)}


def save(connection, values):
    """Keep these values; None removes one, and the environment shows through again"""
    now = datetime.now(timezone.utc).isoformat(timespec="milliseconds")
    for name, value in values.items():
        if name not in NAMES:
            raise ValueError(f"not a setting of the page: {name}")
        if value is None or value == "":
            connection.execute("DELETE FROM settings WHERE name = ?", [name])
        else:
            connection.execute(
                "INSERT INTO settings (name, value, updated_at) VALUES (?, ?, ?)"
                " ON CONFLICT(name) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                [name, str(value), now])
    connection.commit()


def effective():
    """The settings in force: those of the environment, overridden by those of the page"""
    values = settings_from_environment()
    with connect() as connection:
        values.update(stored(connection))
    for tier in TIERS:
        # "local", as the first version of the page saved it: the server of LLM_PROVIDER
        if values.get(f"tier{tier}_provider") not in PROVIDERS:
            values[f"tier{tier}_provider"] = values["default_provider"]
    return values


def key_source(connection):
    """Where the key of the Claude API comes from: the page, the environment, or nowhere"""
    if stored(connection).get("anthropic_api_key"):
        return "page"
    return "environment" if settings_from_environment().get("anthropic_api_key") else None
