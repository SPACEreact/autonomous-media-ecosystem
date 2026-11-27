"""Prove rejected briefs never start paid or local rendering."""
import io
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

from loops.production_pipeline import run_pipeline as pipeline

ROOT = Path(__file__).resolve().parents[1]


class PreRenderQaTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name)
        self.brief = self.out / "brief.json"
        self.channel = "04_finance_wealth"
        self.spec = {"brief_id": "PREFLIGHT", "topic": "Budget example",
                     "hook": "Where did the money go?", "core_narrative": "Compare two amounts.",
                     "b2b_cta": "See the video-ad service", "compliance_flags": {"sources": []}}
        self._save()
        for name, options in (
            ("log_metric", {}),
            ("apply_to_pipeline", {"return_value": []}),
            ("recommend_starting_preset", {"return_value": {"matched_count": 0}}),
            ("render_finance_video", {"return_value": {"commands": [], "artifacts": {}}}),
            ("subprocess.run", {}),
        ):
            p = patch("loops.production_pipeline.run_pipeline." + name, **options)
            setattr(self, name.split(".")[-1] + "_mock", p.start())
            self.addCleanup(p.stop)

    def _save(self):
        self.brief.write_text(json.dumps(self.spec), encoding="utf-8")

    def invoke(self, *flags):
        sink = io.StringIO()
        with redirect_stdout(sink):
            code = pipeline.main(["--repo-root", str(ROOT), "--channel", self.channel,
                                  "--brief", str(self.brief), "--out-dir", str(self.out / "prod"),
                                  "--engine", "python_code_finance", *flags])
        return code, json.loads(sink.getvalue())

    def test_rejected_live_and_local_skip_engine_even_with_force(self):
        for mode in ("--live", "--render-local"):
            with self.subTest(mode=mode):
                code, result = self.invoke(mode, "--force")
                self.assertEqual(code, 2)
                self.assertFalse(result["qa_passed"])
                self.assertIsNone(result["project_path"])
                self.assertFalse((Path(result["work_dir"]) / "renders").exists())
                audit = json.loads(Path(result["qa_audit_path"]).read_text(encoding="utf-8"))
                self.assertFalse(audit["checks"]["factual_sources_present"])
        self.render_finance_video_mock.assert_not_called()
        self.run_mock.assert_not_called()

    def test_pure_dry_run_retains_plans_when_audit_fails(self):
        code, result = self.invoke("--dry-run")
        self.assertEqual(code, 2)
        self.assertTrue(Path(result["storyboard_path"]).exists())
        self.assertTrue(Path(result["execution_plan_path"]).exists())
        self.assertFalse(self.render_finance_video_mock.call_args.kwargs["render_mp4"])
        self.run_mock.assert_not_called()

    def test_audit_exists_before_engine_for_passing_run(self):
        self.spec["compliance_flags"]["sources"] = ["Illustrative test source"]
        self._save()

        def engine(_, __, work_dir, *, render_mp4):
            self.assertTrue(render_mp4)
            audit = json.loads((work_dir / "qa_audit.json").read_text(encoding="utf-8"))
            self.assertTrue(audit["passed"])
            return {"artifacts": {}, "commands": []}

        self.render_finance_video_mock.side_effect = engine
        code, result = self.invoke("--render-local")
        self.assertEqual(code, 0)
        self.assertTrue(result["qa_passed"])
        self.run_mock.assert_not_called()
