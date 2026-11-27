"""Check which approved visual settings the recommendation CLI can reuse."""

import json
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIYA = "bhakti_sacred_diya_3d_9x16"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


class VisionPresetCompatibilityTests(unittest.TestCase):
    def recommend(self, **options):
        cmd = [sys.executable, str(ROOT / "loops/vision_memory/trajectory_store.py"), "recommend"]
        for key, value in options.items():
            cmd.extend([f"--{key.replace('_', '-')}", value])
        run = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", check=True)
        return json.loads(run.stdout)

    def queued_topic(self, channel, topic_id):
        directory = ROOT / "channels" / channel
        manifest = read_json(directory / "manifest.json")
        queue = read_json(directory / "topic_queue.json")
        return {
            "channel": channel,
            "engine": manifest["render_engine"],
            "aspect_ratio": manifest["aspect_ratio"],
            "topic": next(t["title"] for t in queue["topics"] if t["topic_id"] == topic_id),
        }

    def assert_no_settings(self, result):
        self.assertEqual(result["recommended_preset"], {})
        self.assertEqual(result["primary_trajectory_id"], "")
        self.assertEqual(result["primary_final_image"], "")
        self.assertEqual(result["key_parameter_deltas"], [])
        self.assertEqual(result["known_pitfalls_and_fixes"], [])

    def test_rhea_does_not_inherit_a_portrait_story_preset(self):
        result = self.recommend(**self.queued_topic("01_tech_lifestyle_news", "tech-001"))
        self.assert_no_settings(result)
        self.assertEqual(result["matched_count"], 0)
        self.assertEqual(result["reference_trajectories"], [])

    def test_bhakti_default_engine_does_not_inherit_hyperframes_settings(self):
        result = self.recommend(**self.queued_topic("03_bhakti_spiritual", "bhakti-001"))
        self.assert_no_settings(result)
        self.assertEqual(result["matched_count"], 0)

    def test_diya_preserves_its_preset_only_for_the_compatible_context(self):
        trajectory = read_json(ROOT / "knowledge/vision_memory/trajectories" / f"{DIYA}.json")
        matching = dict(channel=trajectory["channel_id"], engine=trajectory["engine"],
                        aspect_ratio=trajectory["aspect_ratio"], topic=trajectory["title"])
        result = self.recommend(**matching)
        self.assertEqual(result["primary_trajectory_id"], DIYA)
        self.assertEqual(result["recommended_preset"], trajectory["golden_preset"])
        self.assertTrue(result["key_parameter_deltas"])
        self.assertTrue(result["known_pitfalls_and_fixes"])
        self.assertEqual([r["trajectory_id"] for r in result["reference_trajectories"]], [DIYA])
        for mismatch in ({"engine": "godmode_swarm_bhakti"}, {"aspect_ratio": "16:9"},
                         {"channel": "02_ai_storytelling"}):
            with self.subTest(mismatch=mismatch):
                result = self.recommend(**{**matching, **mismatch})
                self.assert_no_settings(result)
                self.assertEqual(result["matched_count"], 0)

    def test_portrait_exploration_only_returns_attributed_references(self):
        result = self.recommend(aspect_ratio="9:16", topic="sacred diya")
        self.assert_no_settings(result)
        self.assertGreater(result["matched_count"], 0)
        self.assertTrue(any(r["trajectory_id"] == DIYA for r in result["reference_trajectories"]))
        for reference in result["reference_trajectories"]:
            self.assertTrue(reference["channel_id"])
            self.assertTrue(reference["engine"])
            self.assertEqual(reference["aspect_ratio"], "9:16")
