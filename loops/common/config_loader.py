"""Configuration loading and structural validation helpers."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any


def find_repo_root(start: Path | None = None) -> Path:
    """Resolve the ecosystem repository root containing config/skill_registry.json."""
    cur = (start or Path(__file__).resolve()).resolve()
    if cur.is_file():
        cur = cur.parent
    for candidate in [cur, *cur.parents]:
        if (candidate / "config" / "skill_registry.json").is_file():
            return candidate
    raise FileNotFoundError("Could not locate ecosystem repository root (missing config/skill_registry.json).")


def load_json(path: Path) -> Any:
    """Load UTF-8 JSON from disk."""
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data: Any) -> None:
    """Atomically write UTF-8 formatted JSON to disk."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    tmp_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp_path.replace(path)


def validate_against_schema(data: dict[str, Any], schema_path: Path) -> list[str]:
    """Validate required fields and top-level enum/type rules from a JSON schema."""
    schema = load_json(schema_path)
    errors: list[str] = []
    if not isinstance(data, dict):
        return [f"Expected object for {schema.get('title', schema_path.name)}, got {type(data).__name__}"]

    props = schema.get("properties", {})
    for req in schema.get("required", []):
        if req not in data:
            errors.append(f"Missing required field '{req}' for {schema.get('title', schema_path.name)}")
        elif data[req] is None:
            spec_type = props.get(req, {}).get("type")
            allows_null = isinstance(spec_type, list) and "null" in spec_type
            if not allows_null:
                errors.append(f"Field '{req}' cannot be null for {schema.get('title', schema_path.name)}")
    for key, spec in props.items():
        if key not in data or data[key] is None:
            continue
        val = data[key]
        expected_type = spec.get("type")
        if expected_type == "string" and not isinstance(val, str):
            errors.append(f"Field '{key}' must be string")
        elif expected_type == "array" and not isinstance(val, list):
            errors.append(f"Field '{key}' must be array")
        elif expected_type == "object" and not isinstance(val, dict):
            errors.append(f"Field '{key}' must be object")
        elif expected_type == "boolean" and not isinstance(val, bool):
            errors.append(f"Field '{key}' must be boolean")

        if isinstance(val, str) and "minLength" in spec and len(val.strip()) < spec["minLength"]:
            errors.append(f"Field '{key}' must have minLength {spec['minLength']}")
        if isinstance(val, list) and "minItems" in spec and len(val) < spec["minItems"]:
            errors.append(f"Field '{key}' must have at least {spec['minItems']} items")
        if "enum" in spec and val not in spec["enum"]:
            errors.append(f"Field '{key}' value {val!r} not in allowed enum {spec['enum']}")
    return errors


def list_channel_dirs(repo_root: Path, include_template: bool = False) -> list[Path]:
    """Return sorted channel directories under channels/."""
    channels_dir = repo_root / "channels"
    dirs = []
    for entry in sorted(channels_dir.iterdir()):
        if not entry.is_dir():
            continue
        if not include_template and entry.name.startswith("_"):
            continue
        if (entry / "manifest.json").is_file():
            dirs.append(entry)
    return dirs


def load_channel_manifest(repo_root: Path, channel_id: str) -> tuple[Path, dict[str, Any]]:
    """Load and validate a channel manifest by channel_id."""
    channel_dir = repo_root / "channels" / channel_id
    manifest_path = channel_dir / "manifest.json"
    if not manifest_path.is_file():
        raise FileNotFoundError(f"Channel manifest not found: {manifest_path}")
    manifest = load_json(manifest_path)
    errors = validate_against_schema(manifest, repo_root / "config" / "schemas" / "channel_manifest.schema.json")
    if errors:
        raise ValueError(f"Invalid channel manifest {channel_id}: {'; '.join(errors)}")
    return channel_dir, manifest
