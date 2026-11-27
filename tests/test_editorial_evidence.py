"""Exercise the Tech pilot's evidence contract from the checked-in queue to QA."""
import copy
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from loops.production_pipeline import run_pipeline as pipeline
from loops.production_pipeline.qa_gate import audit_production_package
from loops.research_loop.run_research import run_research

ROOT = Path(__file__).resolve().parents[1]
CHANNEL = "01_tech_lifestyle_news"


class EditorialEvidenceTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name)
        with patch("loops.research_loop.run_research.log_metric"):
            paths = run_research(ROOT, CHANNEL, out_dir=self.out / "research")
        self.path = next(p for p in paths if p.stem.endswith("-tech-001"))
        self.brief = json.loads(self.path.read_text(encoding="utf-8"))
        self.patch_metric = patch.object(pipeline, "log_metric")
        self.patch_metric.start()
        self.addCleanup(self.patch_metric.stop)

    def run_pilot(self, **kwargs):
        return pipeline.run_pipeline(ROOT, CHANNEL, self.path, out_dir=self.out / "production", **kwargs)

    def test_research_to_storyboard_keeps_reviewed_wording_and_timing(self):
        with patch.object(pipeline.subprocess, "run", side_effect=AssertionError("Unexpected media command")):
            result = self.run_pilot()
        self.assertTrue(result["qa_passed"])
        storyboard = json.loads(Path(result["storyboard_path"]).read_text(encoding="utf-8"))
        scenes = storyboard["scenes"]
        self.assertEqual(sum(s["duration_sec"] for s in scenes), 21)
        self.assertEqual([s["narration"] for s in scenes],
                         [s["evidence"]["reviewed_narration"] for s in scenes])
        self.assertTrue(all(s["evidence"]["url"] in self.brief["compliance_flags"]["sources"] for s in scenes))
        timeline = json.loads(Path(result["engine_artifacts"]["anchor_timeline"]).read_text(encoding="utf-8"))["timeline"]
        self.assertEqual([s["duration_sec"] for s in timeline], [6, 9, 6])
        self.assertTrue(all(s["pose"]["broll_mode"] == "editor_supplied" for s in timeline))
        plan = json.loads(Path(result["execution_plan_path"]).read_text(encoding="utf-8"))
        self.assertFalse(any(cmd[:2] == ["gemini-api", "video"] for cmd in plan["commands"]))

    def test_live_blocks_on_missing_locator_or_changed_claim_even_with_real_url(self):
        for change in ("locator", "narration"):
            with self.subTest(change=change):
                brief = copy.deepcopy(self.brief)
                scene = brief["editorial_scenes"][1]
                if change == "locator":
                    del scene["evidence"]["locator"]
                else:
                    scene["narration"] = "The update notice always appears in Battery."
                self.path.write_text(json.dumps(brief), encoding="utf-8")
                with patch.object(pipeline, "build_anchor_plan") as engine:
                    result = self.run_pilot(live=True, force=True)
                    engine.assert_not_called()
                audit = json.loads(Path(result["qa_audit_path"]).read_text(encoding="utf-8"))
                checks = {"locator": "editorial_evidence_linked", "narration": "editorial_wording_reviewed"}
                self.assertFalse(audit["checks"][checks[change]])
                self.assertFalse(result["qa_passed"])

    def test_standalone_audit_rejects_extra_narration(self):
        script = "\n".join(f"Narration: {s['narration']}" for s in self.brief["editorial_scenes"])
        audit = audit_production_package(ROOT, CHANNEL, self.brief, script + "\nNarration: This always fixes it.")
        self.assertFalse(audit["checks"]["editorial_narration_matches_brief"])
        self.assertFalse(audit["passed"])
