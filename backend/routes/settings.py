"""The Settings page: the key of the Claude API (never given back), and the provider and model of each tier
(backend/settings.py). A change applies to the next calls, without a restart."""

from fastapi import APIRouter, HTTPException

from backend import runtime, settings, setup
from backend.db import connect
from backend.llm import ANTHROPIC_KNOWN_MODELS, LOCAL_PROVIDERS, TIERS
from backend.schemas import ApiKeyRequest, SettingsView, TiersRequest

router = APIRouter(prefix="/api/settings")

NO_KEY = {"configured": False, "active": False, "models": [], "error": None}


def view():
    """What the page sees: each local server, the Claude API without its key, and the tiers"""
    models = runtime.models
    status = models.status()
    with connect() as connection:
        source = settings.key_source(connection)
    return {
        "servers": {provider: models.servers[provider].describe() for provider in LOCAL_PROVIDERS},
        "anthropic": {**(models.anthropic.describe() if models.anthropic else NO_KEY), "source": source},
        "tiers": {str(tier): {"provider": models.tiers[tier][0], "model": models.tiers[tier][1],
                              "in_use": status.get(f"tier{tier}_model")} for tier in TIERS},
        "known_anthropic_models": list(ANTHROPIC_KNOWN_MODELS),
    }


@router.get("", response_model=SettingsView)
def get_settings(refresh: bool = False):
    """With refresh, the servers are asked again for their models now (a model just downloaded or loaded)"""
    if refresh:
        for server in runtime.models.servers.values():
            if server is not None:
                server.offered(again=True)
    return view()


@router.get("/setup")
def get_setup():
    """The setup guide: what the dashboard needs, and what is in place (backend/setup.py)"""
    return setup.status()


@router.put("/anthropic-key", response_model=SettingsView)
def set_anthropic_key(request: ApiKeyRequest):
    """Keep the key and ask the Claude API whether it accepts it. The key is not in the answer."""
    key = request.api_key.strip()
    if not key:
        raise HTTPException(status_code=400, detail="The key is empty")
    with connect() as connection:
        settings.save(connection, {"anthropic_api_key": key})
    runtime.models.reconfigure()
    runtime.models.anthropic.offered(again=True)
    return view()


@router.delete("/anthropic-key", response_model=SettingsView)
def remove_anthropic_key():
    """Forget the key set from the page (one given by the environment shows through again)"""
    with connect() as connection:
        settings.save(connection, {"anthropic_api_key": None})
    runtime.models.reconfigure()
    return view()


@router.put("/tiers", response_model=SettingsView)
def set_tiers(request: TiersRequest):
    """The provider and model of each tier; an empty model takes the first the provider offers"""
    values = {}
    for tier, choice in request.tiers.items():
        if int(tier) not in TIERS:
            raise HTTPException(status_code=400, detail=f"No tier {tier}")
        values[f"tier{tier}_provider"] = choice.provider
        values[f"tier{tier}_model"] = (choice.model or "").strip() or None
    with connect() as connection:
        settings.save(connection, values)
    runtime.models.reconfigure()
    return view()
