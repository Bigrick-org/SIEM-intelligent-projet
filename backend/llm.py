"""The language models of the harness: the local servers (LM Studio, Ollama) and the Claude API, behind one interface.

Each tier has a provider and a model (see Doc/assistant.md):
  - tier 2, fast: the titles of new signatures (backend/summaries.py) and of incidents (backend/incidents.py)
  - tier 3, the best available: the assistant an analyst talks to (backend/assistant.py), the prose of the reports
    (backend/management_report.py) and the second opinion on incidents (backend/second_opinion.py)
A model only writes text. It has no access to the SIEM, to the alerts or to the network, and acts on nothing.

Every call is recorded with its outcome (backend/llm_health.py): the dashboard shows the health of each tier, and
the evaluation compares models and prompts on those records. A tier whose calls keep failing is paused for a while
rather than called again and again. An analyst waiting for an answer comes first: the work done in the background
waits while an answer is being written (foreground()).

Settings, as environment variables; the Settings page of the dashboard overrides them (backend/settings.py):
  LLM_PROVIDER        lmstudio (default) or ollama: the local server a tier uses unless it names another
  LMSTUDIO_URL, OLLAMA_URL  where each local server answers (compose.yaml sets both for the containers); LLM_BASE_URL
                      replaces the one of LLM_PROVIDER
  LLM_TIER2_PROVIDER  lmstudio, ollama or anthropic: who answers for tier 2 (local: the one of LLM_PROVIDER)
  LLM_TIER2_MODEL     the model of tier 2, as the server names it (lms ls, ollama list) or the id of the Claude API
  LLM_TIER3_PROVIDER, LLM_TIER3_MODEL  the same for tier 3
  ANTHROPIC_API_KEY   the key of the Claude API. The Settings page can set one instead, kept in the database.
  LLM_CONTEXT_TOKENS  how many tokens a request to a local server may hold, prompt and answer (default 8192). The
                      server may cut a longer prompt without saying so; LM Studio says how long the loaded model's
                      context is, and the smaller of the two is used.
  LLM_REASONING_EFFORT  how much a thinking model reasons before it answers: none (default), low, medium or high;
                      "default" leaves it to the server. On a local server its reasoning counts in the length of
                      the answer: a small model reasoned through all of it and never wrote the JSON asked for. On the
                      Claude API it is the effort of the model (none counts as low).
A tier without a named model uses the first chat model its provider offers.
"""

import hashlib
import json
import os
import socket
import threading
import time
import urllib.error
import urllib.request
from contextlib import contextmanager

DEFAULT_URLS = {"lmstudio": "http://localhost:1234/v1", "ollama": "http://localhost:11434/v1"}
LOCAL_PROVIDERS = tuple(DEFAULT_URLS)
TIERS = (2, 3)
PROVIDERS = (*LOCAL_PROVIDERS, "anthropic")
DEFAULT_CONTEXT_TOKENS = 8192
# What a request to the Claude API may hold: the prompts of the harness stay far below the context of its models
ANTHROPIC_CONTEXT_TOKENS = 200_000
ANTHROPIC_TIMEOUT = 120.0
# The models of the Claude API shown on the Settings page when the API has not given its list (October 2026)
ANTHROPIC_KNOWN_MODELS = ("claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5", "claude-fable-5-1")
# LLM_REASONING_EFFORT, as the Claude API names the effort of a model
ANTHROPIC_EFFORT = {"none": "low", "low": "low", "medium": "medium", "high": "high"}
# The thinking of a model of the Claude API counts in the length of its answer: room is added for it
ANTHROPIC_THINKING_ROOM = 4000

# A local model may first think aloud between these tags; that part is not shown
THINK_OPEN, THINK_CLOSE = "<think>", "</think>"

# Loading a model into the GPU can take a while on the first request
FIRST_TOKEN_TIMEOUT = 300
STATUS_TIMEOUT = 3
# The list of models is asked again after this many seconds: often to the local server, rarely to the Claude API
STATUS_LIFETIME = 15
ANTHROPIC_STATUS_LIFETIME = 600

# A tier is paused after this many failed calls in a row, for this long. Only the failures that say the model cannot
# work (it does not answer, answers nothing, or answers what cannot be read) count, not an answer cut short or turned
# down by the checks of the caller.
FAILURES_TO_PAUSE = 5
PAUSE_SECONDS = 600
HEALTH_FAILURES = {"unavailable", "timeout", "error", "empty", "invalid_json"}

# The outcome of a call: ok, or what went wrong
OUTCOMES = ("ok", "truncated", "empty", "invalid_json", "rejected", "timeout", "unavailable", "error", "stopped")

# The end of an answer that the length limit cut: yielded by stream_chat after the text
TRUNCATED = object()


def prompt_version(*parts):
    """A short name for a version of a prompt: the evaluation compares the results of each one"""
    return hashlib.sha1("\n".join(parts).encode()).hexdigest()[:8]


def estimate_tokens(text):
    """About how many tokens a text takes: a little more than a quarter of its characters, to stay on the safe side"""
    return len(text) * 10 // 35 + 1


class CallFailed(Exception):
    """A call gave nothing usable. outcome is one of OUTCOMES."""

    def __init__(self, outcome, message):
        super().__init__(message)
        self.outcome = outcome


class ModelUnavailable(CallFailed):
    """No model can answer: none configured, the server is stopped, it serves no chat model, or the tier is paused"""

    def __init__(self, message):
        super().__init__("unavailable", message)


class TierPaused(ModelUnavailable):
    """The tier failed too many times in a row and waits before being called again. Such a call is not recorded:
    counting it as one more failure would keep the tier paused for ever."""


class ThinkFilter:
    """Removes the <think>...</think> parts of a text that arrives in pieces"""

    def __init__(self):
        self.inside = False
        self.pending = ""

    def feed(self, text):
        self.pending += text
        shown = []
        while self.pending:
            tag = THINK_CLOSE if self.inside else THINK_OPEN
            index = self.pending.find(tag)
            if index >= 0:
                if not self.inside:
                    shown.append(self.pending[:index])
                self.pending = self.pending[index + len(tag):]
                self.inside = not self.inside
                continue
            # Keep back what could be the start of a tag cut in two
            keep = next((n for n in range(len(tag) - 1, 0, -1) if self.pending.endswith(tag[:n])), 0)
            if not self.inside:
                shown.append(self.pending[:len(self.pending) - keep])
            self.pending = self.pending[len(self.pending) - keep:]
            break
        return "".join(shown)


# ---- The servers: each one answers two questions, which models it offers and what one of them says

class LocalServer:
    """LM Studio or Ollama on this machine: the chat endpoint in the format OpenAI defined, so one client talks to
    either"""

    def __init__(self, provider, base_url=None, context_tokens=DEFAULT_CONTEXT_TOKENS, reasoning_effort=None):
        self.provider = provider
        self.base_url = (base_url or DEFAULT_URLS[provider]).rstrip("/")
        self.context_setting = context_tokens
        # Sent with each request, until the server refuses the field
        self.reasoning_effort = reasoning_effort or None
        self._reasoning_taken = True
        self._offered, self._offered_time, self._error = [], 0.0, None
        self._contexts = {}

    def _request(self, path, body=None, timeout=STATUS_TIMEOUT, base=None):
        request = urllib.request.Request(
            (base or self.base_url) + path,
            data=json.dumps(body).encode() if body is not None else None,
            headers={"Content-Type": "application/json"},
            method="POST" if body is not None else "GET",
        )
        return urllib.request.urlopen(request, timeout=timeout)

    def _post_chat(self, body):
        """A request to the chat endpoint, with the reasoning setting if the server takes it"""
        if self.reasoning_effort and self._reasoning_taken:
            try:
                return self._request("/chat/completions", {**body, "reasoning_effort": self.reasoning_effort},
                                     timeout=FIRST_TOKEN_TIMEOUT)
            except urllib.error.HTTPError as error:
                if error.code != 400:
                    raise
                response = self._request("/chat/completions", body, timeout=FIRST_TOKEN_TIMEOUT)
                # Only the setting was refused: it is not sent again
                self._reasoning_taken = False
                return response
        return self._request("/chat/completions", body, timeout=FIRST_TOKEN_TIMEOUT)

    def chat_models(self):
        """The models the server offers, without those that only make embeddings"""
        with self._request("/models") as response:
            names = [model["id"] for model in json.load(response).get("data", [])]
        return [name for name in names if "embed" not in name.lower()]

    def offered(self, again=False):
        """The models the server offers, asked again after STATUS_LIFETIME seconds (or now, with again): the list,
        and the error when the server does not answer"""
        if again or time.time() - self._offered_time >= STATUS_LIFETIME:
            try:
                self._offered, self._error = self.chat_models(), None
            except (OSError, ValueError) as error:
                self._offered, self._error = [], f"{self.base_url} does not answer: {error}"
            self._offered_time = time.time()
        return self._offered, self._error

    def describe(self):
        """For the Settings page"""
        offered, error = self.offered()
        return {"provider": self.provider, "url": self.base_url, "available": bool(offered), "models": offered,
                "error": error or (None if offered else "the server offers no chat model")}

    def _loaded_context(self, model):
        """How many tokens the loaded model holds, as LM Studio says (its own API, beside /v1); None if unknown"""
        if self.provider != "lmstudio" or not self.base_url.endswith("/v1"):
            return None
        try:
            with self._request("/api/v0/models", base=self.base_url[:-3]) as response:
                for entry in json.load(response).get("data", []):
                    if entry.get("id") == model:
                        return entry.get("loaded_context_length") or entry.get("max_context_length")
        except (OSError, ValueError):
            return None
        return None

    def context_of(self, model):
        """How many tokens a request for this model may hold, prompt and answer"""
        if model not in self._contexts:
            loaded = self._loaded_context(model)
            self._contexts[model] = min(self.context_setting, loaded) if loaded else self.context_setting
        return self._contexts[model]

    @staticmethod
    def failure_of(error):
        """The outcome of an exception raised while talking to the server"""
        if isinstance(error, CallFailed):
            return error.outcome
        if isinstance(error, (socket.timeout, TimeoutError)) or "timed out" in str(error):
            return "timeout"
        if isinstance(error, (urllib.error.URLError, ConnectionError)):
            return "unavailable"
        return "error"

    def complete(self, model, system, prompt, schema, max_tokens, temperature):
        """One answer that should follow the JSON schema, as text: (text, usage, finish), finish being "length" when
        the limit cut the answer"""
        body = {
            "model": model,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
            "max_tokens": max_tokens,
            "temperature": temperature,
            "response_format": {"type": "json_schema",
                                "json_schema": {"name": "answer", "strict": True, "schema": schema}},
        }
        try:
            response = self._post_chat(body)
        except urllib.error.HTTPError as error:
            if error.code != 400:
                raise CallFailed("error", f"the model refused the request ({error.code})") from error
            # A server that does not know JSON schemas: the prompt asks for the JSON anyway
            del body["response_format"]
            response = self._post_chat(body)
        with response:
            reply = json.load(response)
        choice = (reply.get("choices") or [{}])[0]
        text = ThinkFilter().feed((choice.get("message") or {}).get("content") or "")
        return text, reply.get("usage"), "length" if choice.get("finish_reason") == "length" else "stop"

    def stream(self, model, system, messages, max_tokens):
        """The answer piece by piece. The generator returns (finish, usage), finish being "length" when the limit cut
        the answer."""
        body = {
            "model": model,
            "messages": [{"role": "system", "content": system}, *messages],
            "stream": True,
            "max_tokens": max_tokens,
        }
        hidden, finish = ThinkFilter(), None
        try:
            response = self._post_chat(body)
        except urllib.error.HTTPError as error:
            raise CallFailed("error", f"the model refused the request ({error.code}): {error.read()[:300]!r}") from error
        with response:
            # Server-sent events: one "data: {...}" line per piece, "data: [DONE]" at the end
            for raw in response:
                line = raw.decode("utf-8", errors="replace").strip()
                if not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    break
                choice = (json.loads(data).get("choices") or [{}])[0]
                finish = choice.get("finish_reason") or finish
                # The reasoning of a thinking model may also come in a field of its own; it is not shown
                text = hidden.feed((choice.get("delta") or {}).get("content") or "")
                if text:
                    yield text
        return ("length" if finish == "length" else "stop"), None


def portable_schema(schema):
    """The JSON schema without the bounds the Claude API does not take (the checks of the callers hold them)"""
    if isinstance(schema, dict):
        return {key: portable_schema(value) for key, value in schema.items() if key not in ("minItems", "maxItems")}
    if isinstance(schema, list):
        return [portable_schema(item) for item in schema]
    return schema


class AnthropicServer:
    """The Claude API, through the anthropic SDK. The key never leaves this process: the page only learns whether the
    API accepts it."""

    provider = "anthropic"

    def __init__(self, api_key, reasoning_effort=None):
        import anthropic  # only needed once a key is set

        self.anthropic = anthropic
        self.client = anthropic.Anthropic(api_key=api_key, timeout=ANTHROPIC_TIMEOUT, max_retries=2)
        self.effort = ANTHROPIC_EFFORT.get(reasoning_effort) if reasoning_effort else None
        self._offered, self._offered_time, self._error = [], 0.0, None

    def explain(self, error):
        a = self.anthropic
        if isinstance(error, a.AuthenticationError):
            return "the Claude API refused the key"
        if isinstance(error, a.PermissionDeniedError):
            return "the key lacks the permission for this"
        if isinstance(error, a.RateLimitError):
            return "the Claude API limits the rate of this key: try again later"
        if isinstance(error, a.APITimeoutError):
            return "the Claude API did not answer in time"
        if isinstance(error, a.APIConnectionError):
            return f"the Claude API cannot be reached: {error}"
        if isinstance(error, a.APIStatusError):
            return f"the Claude API answered {error.status_code}: {error.message}"
        return str(error)

    def offered(self, again=False):
        """The models the API offers to this key, asked again after ANTHROPIC_STATUS_LIFETIME seconds (or now, with
        again): the list, and the error when the key is refused or the API does not answer"""
        if again or time.time() - self._offered_time >= ANTHROPIC_STATUS_LIFETIME:
            try:
                self._offered = [model.id for model in self.client.models.list()]
                self._error = None
            except Exception as error:
                self._offered, self._error = [], self.explain(error)
            self._offered_time = time.time()
        return self._offered, self._error

    def describe(self):
        """For the Settings page: the key is set; whether the API accepts it; its models"""
        offered, error = self.offered()
        return {"configured": True, "active": bool(offered) and not error, "models": offered, "error": error}

    @staticmethod
    def context_of(model):
        return ANTHROPIC_CONTEXT_TOKENS

    def failure_of(self, error):
        a = self.anthropic
        if isinstance(error, CallFailed):
            return error.outcome
        if isinstance(error, a.APITimeoutError):
            return "timeout"
        if isinstance(error, (a.AuthenticationError, a.PermissionDeniedError, a.APIConnectionError)):
            return "unavailable"
        return "error"

    def _settings(self):
        return {"output_config": {"effort": self.effort}} if self.effort else {}

    @staticmethod
    def _refusal(message):
        details = getattr(message, "stop_details", None)
        category = getattr(details, "category", None) if details else None
        return CallFailed("rejected", f"the model refused ({category or 'no category'})")

    def complete(self, model, system, prompt, schema, max_tokens, temperature):
        """One answer in the JSON schema (held by the API itself): (text, usage, finish). No sampling setting: the
        models of the API refuse them."""
        settings = self._settings()
        settings["output_config"] = {**settings.get("output_config", {}),
                                     "format": {"type": "json_schema", "schema": portable_schema(schema)}}
        try:
            response = self.client.messages.create(
                model=model, max_tokens=max_tokens + ANTHROPIC_THINKING_ROOM, system=system,
                messages=[{"role": "user", "content": prompt}], **settings)
        except self.anthropic.APIError as error:
            raise CallFailed(self.failure_of(error), self.explain(error)) from error
        if response.stop_reason == "refusal":
            raise self._refusal(response)
        text = "".join(block.text for block in response.content if block.type == "text")
        usage = {"prompt_tokens": response.usage.input_tokens, "completion_tokens": response.usage.output_tokens}
        return text, usage, "length" if response.stop_reason == "max_tokens" else "stop"

    def stream(self, model, system, messages, max_tokens):
        """The answer piece by piece. The generator returns (finish, usage)."""
        try:
            with self.client.messages.stream(
                    model=model, max_tokens=max_tokens + ANTHROPIC_THINKING_ROOM, system=system, messages=messages,
                    **self._settings()) as stream:
                for text in stream.text_stream:
                    yield text
                final = stream.get_final_message()
        except self.anthropic.APIError as error:
            raise CallFailed(self.failure_of(error), self.explain(error)) from error
        if final.stop_reason == "refusal":
            raise self._refusal(final)
        usage = {"prompt_tokens": final.usage.input_tokens, "completion_tokens": final.usage.output_tokens}
        return ("length" if final.stop_reason == "max_tokens" else "stop"), usage


# ---- The tiers

class Models:
    """The tiers of the harness, each served by a provider: LM Studio, Ollama or the Claude API. Holds the record of
    the calls, the pauses, and the analyst-first order. reconfigure() applies the settings of the dashboard without
    a restart: the threads of the API keep this object."""

    def __init__(self, recorder=None):
        # Called with the record of each call (backend/llm_health.py); nothing is recorded without it
        self.recorder = recorder
        self._lock = threading.Lock()
        self._failures = {tier: 0 for tier in TIERS}
        self._paused_until = {tier: 0.0 for tier in TIERS}
        self._foreground = 0
        # One LocalServer per local provider, and the Claude API once a key is set (None otherwise)
        self.servers = {provider: None for provider in PROVIDERS}
        self.tiers = {tier: (LOCAL_PROVIDERS[0], None) for tier in TIERS}

    def configure(self, settings):
        """settings: the dict of settings_from_environment(), overridden by the page (backend/settings.py)"""
        context, effort = settings.get("context_tokens") or DEFAULT_CONTEXT_TOKENS, settings.get("reasoning_effort")
        self.servers = {provider: LocalServer(provider, settings.get(f"{provider}_url"), context, effort)
                        for provider in LOCAL_PROVIDERS}
        key = settings.get("anthropic_api_key")
        self.servers["anthropic"] = AnthropicServer(key, effort) if key else None
        default = settings.get("default_provider") or LOCAL_PROVIDERS[0]
        self.tiers = {}
        for tier in TIERS:
            provider = settings.get(f"tier{tier}_provider") or default
            self.tiers[tier] = (provider if provider in PROVIDERS else default, settings.get(f"tier{tier}_model") or None)
        return self

    def reconfigure(self):
        """Read the settings again (the page changed them) and serve the next calls with them"""
        from backend import settings  # here: backend.settings reads this module's constants

        return self.configure(settings.effective())

    @property
    def anthropic(self):
        return self.servers.get("anthropic")

    def server_of(self, tier):
        provider, _ = self.tiers[tier]
        server = self.servers.get(provider)
        if server is None:
            raise ModelUnavailable(f"tier {tier}: no key for the Claude API")
        return server

    # ---- The status

    def status(self):
        """Whether the tiers answer, which provider and model serve each, how much each holds, and the pauses"""
        status = {"available": True, "provider": None, "error": None}
        errors, providers = [], []
        for tier in TIERS:
            provider, named = self.tiers[tier]
            server = self.servers.get(provider)
            status[f"tier{tier}_provider"] = provider
            status[f"tier{tier}_model"], status[f"tier{tier}_context"] = named, None
            if server is None:
                errors.append(f"tier {tier}: no key for the Claude API")
                status["available"] = False
                continue
            providers.append(server.provider)
            offered, error = server.offered()
            model = named or (offered[0] if offered else None)
            status[f"tier{tier}_model"] = model
            status[f"tier{tier}_context"] = server.context_of(model) if model else None
            if error or not offered:
                errors.append(f"tier {tier}: {error or 'the server offers no chat model'}")
                status["available"] = False
            elif named and named not in offered:
                errors.append(f"tier {tier}: {named} is not offered by the server (download or load it)")
        status["provider"] = " + ".join(dict.fromkeys(providers)) or None
        status["error"] = "; ".join(errors) or None
        return self._with_pauses(status)

    def _with_pauses(self, status):
        now = time.time()
        return {**status, **{f"tier{tier}_paused_until": self._paused_until[tier] if self._paused_until[tier] > now else None
                             for tier in TIERS}}

    def available(self):
        return self.status()["available"]

    def model_for(self, tier):
        status = self.status()
        if not status["available"]:
            raise ModelUnavailable(status["error"])
        paused = status[f"tier{tier}_paused_until"]
        if paused:
            raise TierPaused(f"tier {tier} is paused after {FAILURES_TO_PAUSE} failed calls in a row, until "
                             f"{time.strftime('%H:%M', time.localtime(paused))}")
        return status[f"tier{tier}_model"]

    def context_tokens(self, tier):
        """How many tokens a request of this tier may hold, prompt and answer"""
        return self.status().get(f"tier{tier}_context") or DEFAULT_CONTEXT_TOKENS

    # ---- The order of the work: an analyst waiting comes first

    @contextmanager
    def foreground(self):
        """While an analyst waits for an answer, the work in the background does not start new calls"""
        with self._lock:
            self._foreground += 1
        try:
            yield
        finally:
            with self._lock:
                self._foreground -= 1

    def wait_for_foreground(self, stop=None, longest=600):
        """Wait, at most longest seconds, until no analyst is waiting for an answer"""
        waited = 0.0
        while self._foreground > 0 and waited < longest and not (stop and stop.is_set()):
            time.sleep(0.5)
            waited += 0.5

    # ---- The record of each call, and the pause of a tier that keeps failing

    def _record(self, tier, purpose, version, model, outcome, started, usage=None, detail=None):
        with self._lock:
            if outcome in HEALTH_FAILURES:
                self._failures[tier] += 1
                if self._failures[tier] >= FAILURES_TO_PAUSE:
                    self._paused_until[tier] = time.time() + PAUSE_SECONDS
                    self._failures[tier] = 0
            elif outcome in ("ok", "truncated", "rejected"):
                self._failures[tier] = 0
        if self.recorder:
            usage = usage or {}
            self.recorder({
                "tier": tier, "purpose": purpose, "model": model, "prompt_version": version, "outcome": outcome,
                "latency_ms": int((time.time() - started) * 1000), "prompt_tokens": usage.get("prompt_tokens"),
                "completion_tokens": usage.get("completion_tokens"), "detail": (detail or "")[:500] or None,
            })

    # ---- The calls

    def stream_chat(self, tier, system, messages, max_tokens=2048, purpose="chat", version=None):
        """
        The answer of the model of this tier, piece by piece. messages: [{"role", "content"}] after the system one.
        After the last piece comes TRUNCATED if the length limit cut the answer.
        """
        started, model = time.time(), self.model_for(tier)
        server = self.server_of(tier)
        outcome, detail, usage, shown = "error", None, None, False
        try:
            pieces = server.stream(model, system, messages, max_tokens)
            while True:
                try:
                    text = next(pieces)
                except StopIteration as done:
                    finish, usage = done.value or ("stop", None)
                    break
                if text:
                    shown = shown or bool(text.strip())
                    yield text
            if finish == "length":
                outcome = "truncated"
                yield TRUNCATED
            else:
                outcome = "ok" if shown else "empty"
        except GeneratorExit:
            # The analyst stopped the answer, or left the page
            outcome = "stopped"
            raise
        except Exception as error:
            outcome, detail = server.failure_of(error), str(error)
            if isinstance(error, CallFailed):
                raise
            raise CallFailed(outcome, detail) from error
        finally:
            self._record(tier, purpose, version, model, outcome, started, usage, detail)

    def complete_json(self, tier, system, prompt, schema, max_tokens=2048, purpose="json", version=None, check=None):
        """
        An answer that follows the JSON schema, parsed. The server is asked to hold to the schema. check(answer), when
        given, returns why an answer is not acceptable (or None): such an answer counts as rejected. An answer cut by
        the length limit, or that cannot be read, is asked once more with more room and less randomness.
        Raises CallFailed when nothing usable came.
        """
        model = self.model_for(tier)
        server = self.server_of(tier)
        for attempt in (1, 2):
            started, usage, detail = time.time(), None, None
            try:
                text, usage, finish = server.complete(model, system, prompt, schema, max_tokens * attempt,
                                                      0.3 if attempt == 1 else 0.0)
                if finish == "length":
                    raise CallFailed("truncated", "the answer was cut by the length limit")
                if not text.strip():
                    raise CallFailed("empty", "the model answered nothing (or only its reasoning)")
                # A server that ignores the schema may still wrap the object in other text
                start, end = text.find("{"), text.rfind("}")
                try:
                    answer = json.loads(text[start:end + 1])
                except ValueError as error:
                    raise CallFailed("invalid_json", f"not JSON: {text[:200]!r}") from error
                refusal = check(answer) if check else None
                if refusal:
                    raise CallFailed("rejected", refusal)
                self._record(tier, purpose, version, model, "ok", started, usage)
                return answer
            except Exception as error:
                outcome = server.failure_of(error)
                detail = str(error)
                self._record(tier, purpose, version, model, outcome, started, usage, detail)
                if attempt == 1 and outcome in ("truncated", "invalid_json", "empty"):
                    continue
                if isinstance(error, CallFailed):
                    raise
                raise CallFailed(outcome, detail) from error


def settings_from_environment():
    """The settings as the environment gives them (the variables listed at the top of this module)"""
    default = os.environ.get("LLM_PROVIDER", "").strip().lower() or LOCAL_PROVIDERS[0]
    if default not in LOCAL_PROVIDERS:
        raise ValueError(f"LLM_PROVIDER must be one of {', '.join(LOCAL_PROVIDERS)}, not {default!r}")
    effort = os.environ.get("LLM_REASONING_EFFORT", "none").strip().lower()
    values = {
        "default_provider": default,
        "context_tokens": int(os.environ.get("LLM_CONTEXT_TOKENS", "").strip() or DEFAULT_CONTEXT_TOKENS),
        "reasoning_effort": None if effort in ("", "default") else effort,
        "anthropic_api_key": os.environ.get("ANTHROPIC_API_KEY", "").strip() or None,
    }
    for provider in LOCAL_PROVIDERS:
        url = os.environ.get(f"{provider.upper()}_URL", "").strip()
        if provider == default:
            url = os.environ.get("LLM_BASE_URL", "").strip() or url
        values[f"{provider}_url"] = url or None
    for tier in TIERS:
        provider = os.environ.get(f"LLM_TIER{tier}_PROVIDER", "").strip().lower()
        # "local", as the first version named it: the server of LLM_PROVIDER
        provider = default if provider in ("", "local") else provider
        if provider not in PROVIDERS:
            raise ValueError(f"LLM_TIER{tier}_PROVIDER must be one of {', '.join(PROVIDERS)}, not {provider!r}")
        values[f"tier{tier}_provider"] = provider
        values[f"tier{tier}_model"] = os.environ.get(f"LLM_TIER{tier}_MODEL", "").strip() or None
    return values


def models_from_settings(recorder=None):
    """The tiers as the environment and the Settings page configure them. Always an object: the page may set a key or
    a model later, and reconfigure() takes it."""
    from backend import settings  # here: backend.settings reads this module's constants

    return Models(recorder).configure(settings.effective())
