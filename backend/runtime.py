"""What the API starts and the routes share: the connector to the SIEM and the language models (backend/main.py sets
them when the API starts)."""

connector = None
models = None


def assistant_status():
    """Whether the language models answer, and which serves each tier"""
    if models is None:
        return {"available": False, "provider": None, "tier2_model": None, "tier3_model": None,
                "tier2_provider": "lmstudio", "tier3_provider": "lmstudio", "error": "the API is starting"}
    return models.status()
