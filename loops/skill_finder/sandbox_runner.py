"""Isolated sandbox evaluation and CEO escalation scanner for candidate skills."""

from __future__ import annotations

import os
import shlex
import shutil
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Any

from loops.common.config_loader import load_json


def scan_escalation_triggers(
    candidate_path: Path | None,
    rules_path: Path,
    explicit_flags: dict[str, bool] | None = None,
    extra_text: str = "",
) -> list[dict[str, str]]:
    """Scan explicit flags, text, and candidate files against ceo_escalation_rules.json."""
    rules_data = load_json(rules_path)
    triggers: list[dict[str, str]] = []
    seen_rules: set[str] = set()
    flags = explicit_flags or {}

    flag_map = {
        "paid_external_account": flags.get("requires_paid_account", False),
        "irreversible_publishing": flags.get("irreversible_publish", False),
        "legal_financial_commitment": flags.get("legal_financial", False),
    }

    corpus_parts = [extra_text.lower()]
    if candidate_path and candidate_path.exists():
        files_to_read = [candidate_path] if candidate_path.is_file() else sorted(candidate_path.rglob("*"))
        for fpath in files_to_read:
            if fpath.is_file() and fpath.suffix.lower() in {".md", ".py", ".json", ".txt", ".yaml", ".yml", ".sh", ".ps1"}:
                try:
                    corpus_parts.append(fpath.read_text(encoding="utf-8", errors="ignore").lower())
                except OSError:
                    continue
    corpus = "\n".join(corpus_parts)

    for rule in rules_data.get("rules", []):
        rid = rule["rule_id"]
        if flag_map.get(rid):
            triggers.append({"rule_id": rid, "reason": f"Explicit flag set: {rule['description']}"})
            seen_rules.add(rid)
            continue
        for pat in rule.get("patterns", []):
            if pat.lower() in corpus and rid not in seen_rules:
                triggers.append({"rule_id": rid, "reason": f"Matched policy pattern '{pat}': {rule['description']}"})
                seen_rules.add(rid)
                break
    return triggers


def run_in_sandbox(
    candidate_path: Path | None,
    rules_path: Path,
    test_cmd: str | None = None,
    explicit_flags: dict[str, bool] | None = None,
    extra_text: str = "",
    timeout_sec: int = 15,
) -> dict[str, Any]:
    """Evaluate candidate skill in a clean, isolated temporary directory."""
    from loops.common.factory_contract import require_feature
    require_feature("skill_finder")
    triggers = scan_escalation_triggers(
        candidate_path=candidate_path,
        rules_path=rules_path,
        explicit_flags=explicit_flags,
        extra_text=extra_text,
    )

    if candidate_path is not None and not candidate_path.exists():
        return {
            "passed": False,
            "escalation_triggers": triggers,
            "exit_code": -1,
            "stdout_preview": "",
            "stderr_preview": f"Candidate path does not exist: {candidate_path}",
            "duration_ms": 0,
        }

    start = time.monotonic()
    with tempfile.TemporaryDirectory(prefix="skill_sandbox_") as tmpdir:
        tmp_path = Path(tmpdir)
        if candidate_path is not None:
            dest = tmp_path / candidate_path.name
            if candidate_path.is_dir():
                shutil.copytree(candidate_path, dest)
            else:
                shutil.copy2(candidate_path, dest)

        if not test_cmd:
            has_content = True
            if candidate_path and candidate_path.is_dir():
                has_content = (candidate_path / "SKILL.md").is_file() or any(candidate_path.iterdir())
            return {
                "passed": bool(has_content),
                "escalation_triggers": triggers,
                "exit_code": 0 if has_content else 1,
                "stdout_preview": "Static sandbox validation passed." if has_content else "",
                "stderr_preview": "" if has_content else "Candidate directory is empty.",
                "duration_ms": int((time.monotonic() - start) * 1000),
            }

        # Scrub sensitive credentials before executing candidate test command
        scrubbed_env = {
            k: v
            for k, v in os.environ.items()
            if not any(tok in k.upper() for tok in ("KEY", "TOKEN", "SECRET", "PASSWORD", "CREDENTIAL"))
        }
        cmd_parts = [part.strip('"').strip("'") for part in shlex.split(test_cmd, posix=(os.name != "nt"))]
        try:
            proc = subprocess.run(
                cmd_parts,
                cwd=str(tmp_path),
                env=scrubbed_env,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=timeout_sec,
            )
            return {
                "passed": proc.returncode == 0,
                "escalation_triggers": triggers,
                "exit_code": proc.returncode,
                "stdout_preview": proc.stdout[:1000],
                "stderr_preview": proc.stderr[:1000],
                "duration_ms": int((time.monotonic() - start) * 1000),
            }
        except subprocess.TimeoutExpired:
            return {
                "passed": False,
                "escalation_triggers": triggers,
                "exit_code": -2,
                "stdout_preview": "",
                "stderr_preview": f"Sandbox command timed out after {timeout_sec}s.",
                "duration_ms": int((time.monotonic() - start) * 1000),
            }
        except OSError as exc:
            return {
                "passed": False,
                "escalation_triggers": triggers,
                "exit_code": -3,
                "stdout_preview": "",
                "stderr_preview": f"Sandbox execution error: {exc}",
                "duration_ms": int((time.monotonic() - start) * 1000),
            }
