from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from loops.production_pipeline.studio_visual_style import (
    load_studio_visual_style,
    visual_style_prompt,
)

ROOT = Path(__file__).resolve().parents[1]


class StudioVisualStyleTests(unittest.TestCase):
    def test_four_channel_identities_share_pixel_rules(self):
        channels = {
            "01_tech_lifestyle_news": "Rhea",
            "02_ai_storytelling": "Kabir",
            "03_bhakti_spiritual": "Aarav",
            "04_finance_wealth": "Vikram",
        }
        for channel, creator in channels.items():
            with self.subTest(channel=channel):
                contract = load_studio_visual_style(ROOT, channel)
                prompt = visual_style_prompt(contract)
                self.assertEqual(contract["version"], "studio-visual-v1")
                self.assertIn(creator, prompt)
                self.assertIn("nearest-neighbor", prompt)
                self.assertIn("screen captures", prompt)

    def test_new_channels_inherit_the_playbook(self):
        contract = load_studio_visual_style(ROOT, "future_channel")
        self.assertIn("named palette", visual_style_prompt(contract))
        self.assertIn("clear audience payoff", visual_style_prompt(contract))

    def test_legacy_fixture_remains_valid_without_config(self):
        with TemporaryDirectory() as root:
            self.assertEqual(visual_style_prompt(load_studio_visual_style(Path(root), "old")), "")
