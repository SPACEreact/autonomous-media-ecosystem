"""Strict contracts and CLI failure reporting for the standalone factory."""
from __future__ import annotations

import functools
import json
import os
import re
import sys
import traceback
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parents[2]


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


@functools.lru_cache
def validator(name):
    schema = read(ROOT / "config" / "schemas" / f"factory_{name}.schema.json")
    Draft202012Validator.check_schema(schema)
    return Draft202012Validator(schema)


def validate(name, data):
    errors = sorted(validator(name).iter_errors(data), key=lambda e: list(map(str, e.absolute_path)))
    if errors:
        raise ValueError(f"{name} {errors[0].json_path}: {errors[0].message}")
    return data


def https_url(value):
    try:
        parts = urlsplit(value)
        return (parts.scheme == "https" and bool(parts.hostname) and not parts.username
                and not parts.password and not any(c.isspace() for c in value))
    except (ValueError, TypeError, AttributeError):
        return False


def reviewed_script(seed,cfg):
    validate("seed",seed)
    script=validate("script",seed["script"])
    if seed["channel_id"]!=cfg["channel_id"]:
        raise ValueError("Job seed channel mismatch")
    rules=cfg["rules"]
    if rules["require_rights_note"] and not seed["rights_note"].strip():
        raise ValueError("Reviewed rights note required for this channel")
    if rules["required_disclaimer"] and rules["required_disclaimer"] not in [s["narration"] for s in script["scenes"]]:
        raise ValueError("Required disclaimer needs its own narration scene")
    for scene in script["scenes"]:
        if "local_clip" in scene and not scene["local_clip"]["review_note"].strip():
            raise ValueError("A local clip needs a nonempty editorial review note")
        ev=scene["evidence"]
        voice=scene["narration"]
        if (not https_url(ev["url"]) or not ev["locator"].strip() or ev["reviewed_narration"]!=voice
                or not voice.strip() or any(ord(c)<32 for c in voice)):
            raise ValueError("A scene lacks reviewed wording or a source section")
        if not re.fullmatch(r"[\x20-\x7e]+",voice):
            raise ValueError("Local Flite worker supports ASCII English narration; use reviewed English copy")
    return script


def channel_configs(root, selected):
    if selected != "all" and not re.fullmatch(r"[a-z0-9_]+", selected):
        raise ValueError("Invalid channel id")
    folder = root / "channels"
    paths = sorted(folder.glob("*/channel_config.json")) if selected == "all" else [folder / selected / "channel_config.json"]
    configs = []
    for path in paths:
        cfg = validate("channel", read(path))
        if cfg["channel_id"] != path.parent.name:
            raise ValueError(f"Config id does not match {path.parent.name}")
        if cfg["enabled"]:
            configs.append(cfg)
        elif selected != "all":
            raise ValueError(f"{selected} is a disabled template")
    if not configs:
        raise ValueError("No enabled channel configs")
    return configs


def require_feature(feature):
    if os.getenv(f"MEDIA_ENABLE_{feature.upper()}") != "1":
        raise RuntimeError(f"{feature} is parked. To opt in to the legacy tool, set MEDIA_ENABLE_{feature.upper()}=1.")


def notify_failure(component, exc):
    # Use a non-sensitive summary: no tokens, raw provider response, or URL.
    url = os.getenv("MEDIA_TELEGRAM_WEBHOOK_URL")
    if url:
        try:
            parts = urlsplit(url)
            if (parts.hostname != "api.telegram.org" or parts.port not in (None, 443)
                    or not https_url(url) or not re.fullmatch(r"/bot[\w:-]+/sendMessage", parts.path)
                    or parts.query or parts.fragment):
                raise ValueError("Invalid Telegram sendMessage endpoint")
            chat_id = os.environ["MEDIA_TELEGRAM_CHAT_ID"]
            body = json.dumps({"chat_id": chat_id, "text": f"Media factory {component} failed ({type(exc).__name__}). Read worker logs."})
            req = urllib.request.Request(url, body.encode("utf-8"), {"Content-Type": "application/json"})
            with urllib.request.build_opener(NoRedirect()).open(req, timeout=8) as response:
                if not json.loads(response.read(8192)).get("ok"):
                    raise RuntimeError("Telegram returned a failure")
        except Exception as error:
            print(f"ALERT DELIVERY FAILED ({type(error).__name__})", file=sys.stderr)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def run_cli(component, main):
    try:
        return main()
    except Exception as exc:
        traceback.print_exc()
        notify_failure(component, exc)
        return 1
