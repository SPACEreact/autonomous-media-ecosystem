"""End-to-end verification tests for the Autonomous Media Ecosystem (Phases 1-3)."""

from __future__ import annotations

import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from loops.client_loop.outbound_prospector import generate_prospect_briefs
from loops.client_loop.spawn_client import spawn_client
from loops.common.config_loader import list_channel_dirs, load_channel_manifest, load_json, validate_against_schema
from loops.production_pipeline.engines.chroma_key import key_green_screen_rgba
from loops.production_pipeline.engines.finance_python_engine import render_finance_video
from loops.production_pipeline.engines.godmode_bridge import load_bridge_config, resolve_mixkit_audio
from loops.production_pipeline.qa_gate import audit_production_package
from loops.production_pipeline.run_pipeline import run_pipeline
from loops.research_loop.feedback_ingestor import ingest_feedback
from loops.research_loop.run_research import run_research
from loops.skill_finder import skill_finder
from loops.skill_finder.spawn_channel import spawn_channel


class EcosystemVerificationTests(unittest.TestCase):
    """Verifies structure, JSON schemas, QA compliance gates, Skill-Finder, and loops."""

    def test_required_blueprint_paths_exist(self) -> None:
        required_paths = [
            "config/ceo_directives.md",
            "config/google_ultra_stack.md",
            "config/skill_registry.json",
            "agents/ROSTER.json",
            "agents/tier1_orchestrator/coo_agent.md",
            "agents/tier1_orchestrator/routing_rules.json",
            "agents/tier1_orchestrator/daily_digest_template.md",
            "agents/tier2_heads/head_of_research.md",
            "agents/tier2_heads/head_of_creative.md",
            "agents/tier2_heads/head_of_growth.md",
            "agents/tier2_heads/head_of_b2b_sales.md",
            "agents/tier2_heads/head_of_systems.md",
            "agents/tier3_specialists/scriptwriter.md",
            "agents/tier3_specialists/visual_animation_director.md",
            "agents/tier3_specialists/audio_voice_producer.md",
            "agents/tier3_specialists/qa_compliance_auditor.md",
            "agents/tier3_specialists/outreach_assistant.md",
            "channels/01_tech_lifestyle_news/manifest.json",
            "channels/02_ai_storytelling/manifest.json",
            "channels/03_bhakti_spiritual/manifest.json",
            "channels/04_finance_wealth/manifest.json",
            "channels/_channel_template/manifest.json",
            "clients/_client_template/client_manifest.json",
            "loops/research_loop/run_research.py",
            "loops/production_pipeline/run_pipeline.py",
            "loops/skill_finder/skill_finder.py",
            ".agents/skills/skill-finder/SKILL.md",
        ]
        for rel in required_paths:
            self.assertTrue((REPO_ROOT / rel).is_file(), f"Missing required path: {rel}")

    def test_all_json_and_manifests_valid(self) -> None:
        json_files = [
            "config/skill_registry.json",
            "config/schemas/handoff_envelope.schema.json",
            "config/schemas/channel_manifest.schema.json",
            "config/schemas/production_brief.schema.json",
            "config/schemas/qa_audit.schema.json",
            "config/schemas/capability_gap_ticket.schema.json",
            "config/schemas/knowledge_entry.schema.json",
            "agents/ROSTER.json",
            "agents/tier1_orchestrator/routing_rules.json",
            "loops/research_loop/scoring_model.json",
            "loops/skill_finder/ceo_escalation_rules.json",
            "clients/_client_template/client_manifest.json",
        ]
        for rel in json_files:
            data = load_json(REPO_ROOT / rel)
            self.assertIsInstance(data, dict, f"Expected JSON object in {rel}")

        for cid in (
            "01_tech_lifestyle_news",
            "02_ai_storytelling",
            "03_bhakti_spiritual",
            "04_finance_wealth",
            "_channel_template",
        ):
            _, manifest = load_channel_manifest(REPO_ROOT, cid)
            self.assertEqual(manifest["channel_id"], cid)

    def test_qa_gate_passes_and_blocks_non_compliant_content(self) -> None:
        # 1. Storytelling blocks unverified modern copyrighted novel
        bad_story_brief = {
            "brief_id": "BRIEF-BAD-STORY",
            "channel_id": "02_ai_storytelling",
            "topic": "Unlicensed Recent Novel",
            "b2b_cta": "Subscribe to our B2B Video-Ad System",
            "compliance_flags": {"sources": ["Modern Book"], "public_domain_verified": False},
        }
        audit_story = audit_production_package(
            REPO_ROOT,
            "02_ai_storytelling",
            bad_story_brief,
            "Dramatic opening narration. Subscribe to our video-ad system.",
        )
        self.assertFalse(audit_story["passed"])
        self.assertTrue(any("Copyright block" in msg for msg in audit_story["blocking_issues"]))

        # 2. Finance blocks missing disclaimer
        bad_fin_brief = {
            "brief_id": "BRIEF-BAD-FIN",
            "channel_id": "04_finance_wealth",
            "topic": "Index Fee Math",
            "b2b_cta": "Subscribe to our B2B Video-Ad System",
            "compliance_flags": {"sources": ["SEC Investor.gov"]},
        }
        audit_fin_missing = audit_production_package(
            REPO_ROOT,
            "04_finance_wealth",
            bad_fin_brief,
            "Index funds charge lower fees. Subscribe to our B2B system.",
        )
        self.assertFalse(audit_fin_missing["passed"])
        self.assertTrue(any("disclaimer" in msg.lower() for msg in audit_fin_missing["blocking_issues"]))

        # Finance passes when educational disclaimer is present
        audit_fin_ok = audit_production_package(
            REPO_ROOT,
            "04_finance_wealth",
            bad_fin_brief,
            "Educational content only — not personalized financial, investment, or tax advice. Subscribe to our B2B video-ad system.",
        )
        self.assertTrue(audit_fin_ok["passed"])

        # 3. Bhakti blocks sensationalist/clickbait phrasing
        bad_bhakti_brief = {
            "brief_id": "BRIEF-BAD-BHAKTI",
            "channel_id": "03_bhakti_spiritual",
            "topic": "Devotional Story",
            "b2b_cta": "Subscribe to our B2B Video-Ad System",
            "compliance_flags": {"sources": ["Bhagavatam"]},
        }
        audit_bhakti = audit_production_package(
            REPO_ROOT,
            "03_bhakti_spiritual",
            bad_bhakti_brief,
            "YOU WON'T BELIEVE this shocking dark secret! Subscribe to our video-ad system.",
        )
        self.assertFalse(audit_bhakti["passed"])
        self.assertTrue(any("Devotional sensitivity" in msg for msg in audit_bhakti["blocking_issues"]))

    def test_skill_finder_end_to_end_with_sandbox_and_ceo_gate(self) -> None:
        with tempfile.TemporaryDirectory(prefix="eco_sf_test_") as tmp:
            temp_repo = Path(tmp) / "repo"
            shutil.copytree(REPO_ROOT, temp_repo, ignore=shutil.ignore_patterns(".git", "__pycache__", "tickets"))

            # 1. Log gap
            rc = skill_finder.main(
                [
                    "--repo-root",
                    str(temp_repo),
                    "log-gap",
                    "--raised-by",
                    "head_of_creative",
                    "--gap-type",
                    "recurring_bottleneck",
                    "--summary",
                    "Automated SRT caption generation and video muxing",
                    "--details",
                    "Need faster video captioning and ffmpeg assembly helper.",
                    "--target-tiers",
                    "tier2,tier3",
                ]
            )
            self.assertEqual(rc, 0)
            tickets = list((temp_repo / "loops" / "skill_finder" / "tickets").glob("GAP-*.json"))
            self.assertEqual(len(tickets), 1)
            ticket_id = tickets[0].stem

            # 2. Search finds matching skills
            rc = skill_finder.main(["--repo-root", str(temp_repo), "search", "--ticket", ticket_id])
            self.assertEqual(rc, 0)
            ticket_after_search = load_json(tickets[0])
            self.assertEqual(ticket_after_search["status"], "CANDIDATES_FOUND")
            self.assertGreater(len(ticket_after_search["candidate_skills"]), 0)

            # 3. Benign candidate passes isolated sandbox and registers cleanly
            benign_dir = Path(tmp) / "benign_skill"
            benign_dir.mkdir()
            (benign_dir / "SKILL.md").write_text("---\nname: srt-color-burn\ndescription: Clean caption styling.\n---\n", encoding="utf-8")
            (benign_dir / "test_ok.py").write_text("print('sandbox_ok')\n", encoding="utf-8")

            rc = skill_finder.main(
                [
                    "--repo-root",
                    str(temp_repo),
                    "evaluate",
                    "--ticket",
                    ticket_id,
                    "--candidate-name",
                    "SRT Color Burn",
                    "--candidate-id",
                    "srt-color-burn",
                    "--candidate-path",
                    str(benign_dir),
                    "--test-cmd",
                    f'"{sys.executable}" benign_skill/test_ok.py',
                ]
            )
            self.assertEqual(rc, 0)
            self.assertEqual(load_json(tickets[0])["status"], "SANDBOX_PASSED")

            rc = skill_finder.main(["--repo-root", str(temp_repo), "register", "--ticket", ticket_id])
            self.assertEqual(rc, 0)
            reg_ids = [s["id"] for s in load_json(temp_repo / "config" / "skill_registry.json")["skills"]]
            self.assertIn("srt-color-burn", reg_ids)

            # 4. Escalated skill (irreversible publishing) MUST pause and refuse registration without --ceo-approved
            skill_finder.main(
                [
                    "--repo-root",
                    str(temp_repo),
                    "log-gap",
                    "--raised-by",
                    "head_of_growth",
                    "--gap-type",
                    "manual_step",
                    "--summary",
                    "Auto upload videos live to YouTube",
                    "--details",
                    "Needs youtube_publish_live OAuth scope",
                ]
            )
            esc_tickets = sorted((temp_repo / "loops" / "skill_finder" / "tickets").glob("GAP-*.json"))
            esc_id = [p.stem for p in esc_tickets if p.stem != ticket_id][0]

            rc = skill_finder.main(
                [
                    "--repo-root",
                    str(temp_repo),
                    "evaluate",
                    "--ticket",
                    esc_id,
                    "--candidate-name",
                    "YouTube Auto Publisher",
                    "--candidate-id",
                    "yt-auto-pub",
                    "--irreversible-publish",
                ]
            )
            self.assertEqual(rc, 0)
            esc_data = load_json(temp_repo / "loops" / "skill_finder" / "tickets" / f"{esc_id}.json")
            self.assertEqual(esc_data["status"], "PENDING_CEO_APPROVAL")

            # Must refuse registration without --ceo-approved
            rc_blocked = skill_finder.main(["--repo-root", str(temp_repo), "register", "--ticket", esc_id])
            self.assertNotEqual(rc_blocked, 0)

    def test_spawners_and_loops_dry_run_in_temp(self) -> None:
        with tempfile.TemporaryDirectory(prefix="eco_loops_test_") as tmp:
            temp_repo = Path(tmp) / "repo"
            shutil.copytree(REPO_ROOT, temp_repo, ignore=shutil.ignore_patterns(".git", "__pycache__", "tickets"))

            # Spawn channel
            ch_dir = spawn_channel(
                repo_root=temp_repo,
                slug="05_health_longevity",
                name="Longevity Science Daily",
                niche="Evidence-based metabolic and sleep habits",
                tone="Calm, scientific, practical",
                visual_style="Clean editorial motion graphics",
                b2b_target="Digital health startups,Wearables",
            )
            self.assertTrue((ch_dir / "manifest.json").is_file())

            # Spawn client
            cl_dir = spawn_client(
                repo_root=temp_repo,
                slug="acme_fintech",
                name="Acme Fintech",
                vertical="fintech",
                tier="growth",
            )
            cl_manifest = load_json(cl_dir / "client_manifest.json")
            self.assertTrue(cl_manifest["compliance_requirements"]["require_financial_disclaimer"])

            # Run research loop across all channels into temp out dir
            out_dir = Path(tmp) / "outputs"
            briefs = run_research(temp_repo, "all", live=False, out_dir=out_dir)
            self.assertGreaterEqual(len(briefs), 8)
            schema_path = temp_repo / "config" / "schemas" / "production_brief.schema.json"
            for bpath in briefs:
                errs = validate_against_schema(load_json(bpath), schema_path)
                self.assertEqual(errs, [], f"Brief schema error in {bpath}: {errs}")

            # Run production pipeline dry-run for one brief per foundational channel
            for cid in ("01_tech_lifestyle_news", "02_ai_storytelling", "03_bhakti_spiritual", "04_finance_wealth"):
                ch_briefs = sorted((out_dir / cid / "briefs").glob("BRIEF-*.json"))
                self.assertGreater(len(ch_briefs), 0)
                preset = "stickman_line_art" if cid == "01_tech_lifestyle_news" else "default"
                res = run_pipeline(temp_repo, cid, ch_briefs[0], live=False, out_dir=out_dir / "prod", style_preset=preset)
                self.assertTrue(res["qa_passed"], f"Pipeline QA failed for {cid}: {res}")
                storyboard = load_json(Path(res["storyboard_path"]))
                self.assertIn("continuity_lock", storyboard)
                self.assertEqual(len(storyboard["scenes"][0]["beats"]), 3)
                proj = load_json(Path(res["project_path"]))
                self.assertGreater(len(proj["shots"]), 0)

            # Feedback ingestor & outbound prospector
            fb = ingest_feedback(temp_repo, "01_tech_lifestyle_news", 66.2, 7.4, 0.88, out_path=out_dir / "fb.json")
            self.assertEqual(fb["recommended_focus"], "scale_winner")
            drafts = generate_prospect_briefs(temp_repo, "all", out_dir=out_dir / "prospects")
            self.assertEqual(len(drafts), 5)

    def test_open_source_visual_skills_and_trusted_catalog(self) -> None:
        new_skills = (
            "stickman-explainer-director",
            "anti-slop-visual-direction",
            "anatomy-mechanical-animator",
            "3d-animator",
            "line-art-animation",
            "sakuga-vfx",
            "pixelfx",
            "motionmaxxing",
            "reanimate",
            "hallmark",
            "kubai-icons",
            "video-explainer",
            "huashu-motion",
            "taste-skill",
            "impeccable",
            "hyperframes",
            "mg-styles-15",
            "idol-3d-splat",
            "motion-web-stack",
        )
        for sid in new_skills:
            self.assertTrue((REPO_ROOT / ".agents" / "skills" / sid / "SKILL.md").is_file(), f"Missing SKILL.md for {sid}")

        reg_ids = {s["id"] for s in load_json(REPO_ROOT / "config" / "skill_registry.json")["skills"]}
        for sid in new_skills:
            self.assertIn(sid, reg_ids, f"Unregistered skill: {sid}")

        trusted = load_json(REPO_ROOT / "loops" / "skill_finder" / "trusted_sources.json")
        source_ids = {s["id"] for s in trusted.get("sources", [])}
        self.assertNotIn("blender-mcp", source_ids)
        self.assertEqual(
            source_ids,
            {
                "stickman-video-director",
                "excalidraw",
                "rough-js",
                "ui-ux-pro-max-skill",
                "taste-skill",
                "magicui",
                "huashu-motion",
                "anatomy-mechanical-diagrams",
                "tohd-local-upscaler",
                "line-art-animation",
                "sakuga-vfx",
                "pixelfx",
                "motionmaxxing",
                "reanimate",
                "hallmark",
                "kubai-icons",
                "video-explainer",
                "idol-sdk",
                "mg-styles-15",
                "three-quarks",
                "gsap",
                "motion-dev",
                "theatre-js",
                "react-three-fiber",
                "three-js",
                "manim",
                "impeccable",
                "hyperframes",
                "remotion",
            },
        )

        with tempfile.TemporaryDirectory(prefix="eco_os_search_") as tmp:
            temp_repo = Path(tmp) / "repo"
            shutil.copytree(REPO_ROOT, temp_repo, ignore=shutil.ignore_patterns(".git", "__pycache__", "tickets"))
            skill_finder.main(
                [
                    "--repo-root",
                    str(temp_repo),
                    "log-gap",
                    "--raised-by",
                    "head_of_creative",
                    "--gap-type",
                    "new_content_format",
                    "--summary",
                    "Need stickman animation and commercial launch film pacing",
                    "--details",
                    "Looking for stickman faceless explainer and huashu-motion launch film tools",
                ]
            )
            tickets = list((temp_repo / "loops" / "skill_finder" / "tickets").glob("GAP-*.json"))
            self.assertEqual(len(tickets), 1)
            skill_finder.main(["--repo-root", str(temp_repo), "search", "--ticket", tickets[0].stem])
            found_ids = {c["id"] for c in load_json(tickets[0])["candidate_skills"]}
            self.assertIn("stickman-video-director", found_ids)

    def test_four_channel_render_engines_and_local_mp4(self) -> None:
        from PIL import Image

        # Verify sprite-anchor-rig skill & rig_manifest
        self.assertTrue((REPO_ROOT / ".agents" / "skills" / "sprite-anchor-rig" / "SKILL.md").is_file())
        reg_ids = {s["id"] for s in load_json(REPO_ROOT / "config" / "skill_registry.json")["skills"]}
        self.assertIn("sprite-anchor-rig", reg_ids)

        self.assertTrue((REPO_ROOT / "channels" / "01_tech_lifestyle_news" / "anchor_rig" / "anchor_persona.md").is_file())
        rig = load_json(REPO_ROOT / "channels" / "01_tech_lifestyle_news" / "anchor_rig" / "rig_manifest.json")
        self.assertEqual(rig["persona"]["gender"], "female")
        self.assertEqual(rig["persona"]["age_range"], "mid-20s")
        for preset_name in ("polished_anchor_read", "broadcast_blunder", "unhinged_reality_expose", "awkward_recovery"):
            self.assertIn(preset_name, rig["expression_presets"])
        parts = rig["part_layers"]
        for key in ("eyebrows", "eyes", "mouth_visemes", "nose", "ears", "hands_and_props"):
            self.assertIn(key, parts)
        for prop in ("pen_fidgeting", "writing_notes", "throwing_paper"):
            self.assertIn(prop, parts["hands_and_props"])

        with tempfile.TemporaryDirectory(prefix="eco_engines_test_") as tmp:
            temp_repo = Path(tmp) / "repo"
            shutil.copytree(REPO_ROOT, temp_repo, ignore=shutil.ignore_patterns(".git", "__pycache__", "tickets"))
            out_dir = Path(tmp) / "out"
            run_research(temp_repo, "all", live=False, out_dir=out_dir)

            # 1. Tech News -> sprite_anchor_hybrid (Anchor Rig v2: zero vibration + green screen + 100+ matrix)
            b1 = sorted((out_dir / "01_tech_lifestyle_news" / "briefs").glob("BRIEF-*.json"))[0]
            r1 = run_pipeline(temp_repo, "01_tech_lifestyle_news", b1, live=False, out_dir=out_dir / "prod")
            self.assertEqual(r1["render_engine"], "sprite_anchor_hybrid")
            self.assertTrue(r1["qa_passed"])
            timeline_data = load_json(Path(r1["engine_artifacts"]["anchor_timeline"]))
            self.assertEqual(timeline_data["persona_name"], "Rhea")
            with Image.open(r1["engine_artifacts"]["anchor_preview_png"]) as img:
                self.assertEqual(img.size, (720, 1280))

            # 2. Storytelling -> godmode_25d_anime (dynamic story-driven pacing)
            b2 = sorted((out_dir / "02_ai_storytelling" / "briefs").glob("BRIEF-*.json"))[0]
            r2 = run_pipeline(temp_repo, "02_ai_storytelling", b2, live=False, out_dir=out_dir / "prod")
            self.assertEqual(r2["render_engine"], "godmode_25d_anime")
            self.assertTrue(r2["qa_passed"])
            gm_bp = load_json(Path(r2["engine_artifacts"]["godmode_story_blueprint"]))
            self.assertEqual(gm_bp["pacing_profile"], "suspense_noir")

            # 3. Bhakti -> godmode_swarm_bhakti (Swarm-Reel + Untold Katha profile)
            b3 = sorted((out_dir / "03_bhakti_spiritual" / "briefs").glob("BRIEF-*.json"))[0]
            r3 = run_pipeline(temp_repo, "03_bhakti_spiritual", b3, live=False, out_dir=out_dir / "prod")
            self.assertEqual(r3["render_engine"], "godmode_swarm_bhakti")
            self.assertTrue(r3["qa_passed"])
            swarm_ho = load_json(Path(r3["engine_artifacts"]["swarm_bhakti_handoff"]))
            self.assertTrue(swarm_ho["hima_rulings"]["mixkit_only"])
            self.assertLessEqual(swarm_ho["hima_rulings"]["bloom_max"], 0.35)

            # 4. Finance -> threejs_3d_animator_finance (9:16 3D cinema) + local Python MP4 render check
            b4 = sorted((out_dir / "04_finance_wealth" / "briefs").glob("BRIEF-*.json"))[0]
            r4 = run_pipeline(temp_repo, "04_finance_wealth", b4, live=False, out_dir=out_dir / "prod")
            self.assertEqual(r4["render_engine"], "threejs_3d_animator_finance")
            self.assertTrue(r4["qa_passed"])
            _, fin_manifest = load_channel_manifest(temp_repo, "04_finance_wealth")
            self.assertEqual(fin_manifest["aspect_ratio"], "9:16")

            fin_mp4_res = render_finance_video(
                fin_manifest,
                load_json(b4),
                Path(r4["work_dir"]),
                render_mp4=True,
                fps=12,
                duration_sec=1.0,
            )
            mp4_file = Path(fin_mp4_res["artifacts"]["finance_visual_mp4"])
            self.assertTrue(mp4_file.is_file())
            self.assertGreater(mp4_file.stat().st_size, 1000)

    def test_v2_godmode_bridge_chroma_key_and_100_face_matrix(self) -> None:
        from PIL import Image, ImageDraw

        cfg = load_bridge_config(REPO_ROOT)
        self.assertTrue(Path(cfg["rhubarb_exe"]).is_file())
        self.assertTrue(Path(cfg["swarm_reel_skill"]).is_file())
        mix_music = resolve_mixkit_audio(REPO_ROOT, "cinematic dramatic", "music")
        self.assertTrue(mix_music.is_file())

        rig = load_json(REPO_ROOT / "channels" / "01_tech_lifestyle_news" / "anchor_rig" / "rig_manifest.json")
        self.assertFalse(rig["body_vibration_allowed"])
        self.assertEqual(rig["background_key"], "#00FF00")

        matrix = load_json(REPO_ROOT / "channels" / "01_tech_lifestyle_news" / "anchor_rig" / "face_matrix_100.json")
        total_parts = sum(len(v) for v in matrix["categories"].values())
        self.assertGreaterEqual(total_parts, 100)

        with tempfile.TemporaryDirectory(prefix="eco_chroma_test_") as tmp:
            src = Path(tmp) / "green.png"
            dst = Path(tmp) / "keyed.png"
            im = Image.new("RGB", (120, 120), (0, 255, 0))
            d = ImageDraw.Draw(im)
            d.rectangle([35, 35, 85, 85], fill=(255, 255, 255))
            im.save(src)
            key_green_screen_rgba(src, dst)
            with Image.open(dst) as keyed:
                self.assertEqual(keyed.getpixel((5, 5))[3], 0)
                self.assertEqual(keyed.getpixel((60, 60)), (255, 255, 255, 255))

    def test_engulfed_motion_kit_and_arsenal_engine(self) -> None:
        mk = REPO_ROOT / "runtime" / "motion_kit"
        self.assertTrue((mk / "package.json").is_file())
        self.assertTrue((mk / "node_modules" / "gsap" / "dist" / "gsap.min.js").is_file())
        self.assertTrue((mk / "node_modules" / "roughjs" / "bundled" / "rough.js").is_file())
        self.assertTrue((mk / "node_modules" / "three.quarks").is_dir())
        self.assertTrue((mk / "node_modules" / "motion").is_dir())
        self.assertTrue((mk / "node_modules" / "@theatre" / "core").is_dir())
        self.assertTrue((mk / "vendor" / "sakuga-vfx" / "core.js").is_file())
        self.assertTrue((mk / "vendor" / "pixelfx" / "src").is_dir())
        self.assertTrue((mk / "vendor" / "line-art-animation" / "lib").is_dir())

        with tempfile.TemporaryDirectory(prefix="eco_arsenal_test_") as tmp:
            temp_repo = Path(tmp) / "repo"
            shutil.copytree(REPO_ROOT, temp_repo, ignore=shutil.ignore_patterns(".git", "__pycache__", "tickets", "node_modules", "pilots"))
            out_dir = Path(tmp) / "out"
            brief = REPO_ROOT / "channels" / "02_ai_storytelling" / "briefs" / "LIVE-02_S-telltale-heart-arsenal.json"
            res = run_pipeline(
                temp_repo,
                "02_ai_storytelling",
                brief,
                live=False,
                out_dir=out_dir,
                engine_override="hyperframes_motion_arsenal",
            )
            self.assertEqual(res["render_engine"], "hyperframes_motion_arsenal")
            self.assertTrue(res["qa_passed"])
            spec = load_json(Path(res["engine_artifacts"]["arsenal_hyperframes_spec"]))
            self.assertIn("gsap", spec["runtime_modules"])
            self.assertIn("roughjs", spec["runtime_modules"])

    def test_knowledge_synthesizer_ingests_and_routes_to_pipeline(self) -> None:
        from loops.knowledge_loop.ingest_dump import ingest_dump, query_section_knowledge

        required = [
            "agents/tier3_specialists/knowledge_synthesizer.md",
            ".agents/skills/knowledge-ingestor/SKILL.md",
            "loops/knowledge_loop/ingest_dump.py",
            "loops/knowledge_loop/talent_gap_log.json",
            "knowledge/INDEX.json",
            "knowledge/reusable/jatayu_10_styles_kit.json",
            "knowledge/reusable/vfx_juice_8_steps_shaders.js",
        ]
        for rel in required:
            self.assertTrue((REPO_ROOT / rel).is_file(), f"Missing knowledge artifact: {rel}")

        reg_ids = {s["id"] for s in load_json(REPO_ROOT / "config" / "skill_registry.json")["skills"]}
        self.assertIn("knowledge-ingestor", reg_ids)

        roster = load_json(REPO_ROOT / "agents" / "ROSTER.json")
        tier3_ids = {a["agent_id"] for a in roster["tiers"]["tier_3"]}
        self.assertIn("knowledge_synthesizer", tier3_ids)

        routes = load_json(REPO_ROOT / "agents" / "tier1_orchestrator" / "routing_rules.json")["routes"]
        self.assertIn("knowledge_ingest", routes)

        index_data = load_json(REPO_ROOT / "knowledge" / "INDEX.json")
        self.assertGreaterEqual(index_data["total_entries"], 3)
        schema_path = REPO_ROOT / "config" / "schemas" / "knowledge_entry.schema.json"
        covered_sections: set[str] = set()
        for item in index_data["entries"]:
            entry = load_json(REPO_ROOT / "knowledge" / "entries" / f"{item['entry_id']}.json")
            self.assertEqual(validate_against_schema(entry, schema_path), [])
            covered_sections.update(entry["target_sections"])
        for sec in ("03_bhakti_spiritual", "04_finance_wealth", "02_ai_storytelling", "production_pipeline", "systems_governance"):
            self.assertIn(sec, covered_sections)

        with tempfile.TemporaryDirectory(prefix="eco_know_test_") as tmp:
            temp_repo = Path(tmp) / "repo"
            shutil.copytree(REPO_ROOT, temp_repo, ignore=shutil.ignore_patterns(".git", "__pycache__", "tickets", "node_modules", "pilots"))
            dump_file = Path(tmp) / "synth_dump.txt"
            dump_file.write_text(
                "Blender lighting setup for a Bhakti Ramayana temple reel using Madhubani folk patterns and Pushpak Viman diorama.",
                encoding="utf-8",
            )
            ing = ingest_dump(temp_repo, dump_file, title="Bhakti Diorama Reference")
            self.assertIn("no_blender_policy: adapt 3D concepts to Three.js/WebGL only", ing["entry"]["policy_flags"])
            hooks = query_section_knowledge(temp_repo, "03_bhakti_spiritual", topic="Madhubani Ramayana")
            self.assertTrue(any(h["entry_id"] == "bhakti_diorama_reference" for h in hooks))

            out_dir = Path(tmp) / "out"
            run_research(temp_repo, "03_bhakti_spiritual", live=False, out_dir=out_dir)
            b3 = sorted((out_dir / "03_bhakti_spiritual" / "briefs").glob("BRIEF-*.json"))[0]
            res = run_pipeline(temp_repo, "03_bhakti_spiritual", b3, live=False, out_dir=out_dir / "prod")
            self.assertTrue(res["qa_passed"])
            storyboard = load_json(Path(res["storyboard_path"]))
            self.assertGreater(len(storyboard.get("learned_knowledge_hooks", [])), 0)

    def test_vision_trajectory_memory_and_pipeline_injection(self) -> None:
        from loops.vision_memory.trajectory_store import (
            audit_vision_memory,
            compute_parameter_diff,
            import_reference_trajectory,
            log_iteration,
            recommend_starting_preset,
            start_trajectory,
        )

        required = [
            "config/schemas/vision_trajectory.schema.json",
            "loops/vision_memory/trajectory_store.py",
            ".agents/skills/vision-trajectory-memory/SKILL.md",
            "knowledge/vision_memory/INDEX.json",
            "knowledge/vision_memory/GOLDEN_PRESETS.md",
            "knowledge/vision_memory/by_engine/threejs_3d_animator_finance.md",
            "knowledge/vision_memory/by_engine/hyperframes_motion_arsenal.md",
        ]
        for rel in required:
            self.assertTrue((REPO_ROOT / rel).is_file(), f"Missing vision memory artifact: {rel}")

        reg_ids = {s["id"] for s in load_json(REPO_ROOT / "config" / "skill_registry.json")["skills"]}
        self.assertIn("vision-trajectory-memory", reg_ids)

        roster = load_json(REPO_ROOT / "agents" / "ROSTER.json")
        tier3_by_id = {a["agent_id"]: a for a in roster["tiers"]["tier_3"]}
        self.assertIn("vision-trajectory-memory", tier3_by_id["visual_animation_director"]["allowed_skills"])
        self.assertIn("vision-trajectory-memory", tier3_by_id["qa_compliance_auditor"]["allowed_skills"])

        routes = load_json(REPO_ROOT / "agents" / "tier1_orchestrator" / "routing_rules.json")["routes"]
        self.assertIn("vision_memory_log", routes)

        schema_path = REPO_ROOT / "config" / "schemas" / "vision_trajectory.schema.json"
        traj_files = sorted((REPO_ROOT / "knowledge" / "vision_memory" / "trajectories").glob("*.json"))
        self.assertGreaterEqual(len(traj_files), 4)
        approved_count = 0
        for tf in traj_files:
            traj = load_json(tf)
            self.assertEqual(validate_against_schema(traj, schema_path), [])
            if traj["status"] == "approved":
                approved_count += 1
            self.assertGreaterEqual(len(traj["iterations"]), 2)
            self.assertGreater(len(traj["golden_preset"]), 0)
            self.assertGreater(len(traj["anti_patterns"]), 0)
            self.assertGreater(len(traj["iterations"][-1]["parameter_deltas"]), 0)
        self.assertGreaterEqual(approved_count, 4)

        with tempfile.TemporaryDirectory(prefix="eco_vision_test_") as tmp:
            temp_repo = Path(tmp) / "repo"
            shutil.copytree(REPO_ROOT, temp_repo, ignore=shutil.ignore_patterns(".git", "__pycache__", "tickets", "node_modules", "pilots"))

            # Verify full vision-loop lifecycle + nested auto-diff
            diffs = compute_parameter_diff({"camera": {"fov": 50}, "glass": {"opacity": 0.3}}, {"camera": {"fov": 40}, "glass": {"opacity": 0.13}})
            self.assertEqual([d["param"] for d in diffs], ["camera.fov", "glass.opacity"])

            start_trajectory(
                temp_repo,
                trajectory_id="test_shader_loop",
                title="Test Shader Vision Loop",
                channel_id="04_finance_wealth",
                engine="threejs_3d_animator_finance",
                visual_type="3d_anatomy_explainer",
                aspect_ratio="9:16",
                goal_summary="Verify auto-diff and golden preset promotion.",
                tags=["threejs", "bloom", "shader"],
                initial_parameters={"camera": {"fov": 50}, "glsl": {"clamped": False}},
                vision_critique="Bloom clipping and too tight FOV.",
                verdict="needs_refinement",
            )
            updated = log_iteration(
                temp_repo,
                trajectory_id="test_shader_loop",
                parameters={"camera": {"fov": 38}, "glsl": {"clamped": True}},
                vision_critique="Clean bloom and full framing.",
                verdict="approved",
                parameter_deltas=[{"param": "glsl.clamped", "from": False, "to": True, "reason": "Avoid HalfFloat NaN"}],
                anti_patterns=[{"anti_pattern": "unclamped_pow", "symptom": "Black bloom box", "fix": "Clamp ndotv"}],
            )["trajectory"]
            self.assertEqual(updated["status"], "approved")
            self.assertEqual(updated["golden_preset"], {"camera": {"fov": 38}, "glsl": {"clamped": True}})
            self.assertEqual(len(updated["iterations"][1]["parameter_deltas"]), 2)

            # Verify CEO reference image + trajectory import
            import_reference_trajectory(
                temp_repo,
                trajectory_id="ceo_ref_golden_glow",
                title="CEO Reference Rim Light & Folk Gold Glow",
                channel_id="03_bhakti_spiritual",
                engine="hyperframes_motion_arsenal",
                visual_type="devotional_rim_ref",
                aspect_ratio="9:16",
                goal_summary="Match CEO gold-rim devotional silhouette clarity.",
                final_image_path="pilots/contact_sheets/ceo_ref_sample.png",
                baseline_parameters={"rim_alpha": 0.9, "stroke_px": 1.0},
                baseline_flaw_critique="High opaque disc washes out foreground.",
                target_golden_parameters={"rim_alpha": 0.45, "stroke_px": 3.2},
                parameter_deltas=[{"param": "rim_alpha", "from": 0.9, "to": 0.45, "reason": "Keep silhouette crisp"}],
                anti_patterns=[{"anti_pattern": "opaque_rim_wash", "symptom": "Washed character", "fix": "Cap rim_alpha <= 0.45"}],
                tags=["bhakti", "rim", "gold", "reference"],
            )
            bhakti_rec = recommend_starting_preset(
                temp_repo,
                channel_id="03_bhakti_spiritual",
                engine="hyperframes_motion_arsenal",
                visual_type="devotional_rim_ref",
                aspect_ratio="9:16",
                topic="gold rim silhouette",
            )
            self.assertEqual(bhakti_rec["primary_trajectory_id"], "ceo_ref_golden_glow")
            self.assertEqual(bhakti_rec["recommended_preset"]["rim_alpha"], 0.45)

            # Verify automatic pipeline + engine spec injection
            out_dir = Path(tmp) / "out"
            fin_brief = temp_repo / "channels" / "04_finance_wealth" / "briefs" / "LIVE-04_F-fee-leak-3d-anatomy.json"
            res_fin = run_pipeline(
                temp_repo,
                "04_finance_wealth",
                fin_brief,
                live=False,
                out_dir=out_dir,
                engine_override="threejs_3d_animator_finance",
            )
            self.assertTrue(res_fin["qa_passed"])
            self.assertGreaterEqual(res_fin["vision_preset_matches"], 1)
            fin_sb = load_json(Path(res_fin["storyboard_path"]))
            self.assertGreater(len(fin_sb["vision_starting_preset"]["recommended_preset"]), 0)
            self.assertGreater(len(fin_sb["vision_starting_preset"]["known_pitfalls_and_fixes"]), 0)
            fin_spec = load_json(Path(res_fin["engine_artifacts"]["threejs_3d_animator_spec"]))
            self.assertEqual(fin_spec["vision_starting_preset"]["matched_count"], res_fin["vision_preset_matches"])

            story_brief = temp_repo / "channels" / "02_ai_storytelling" / "briefs" / "LIVE-02_S-telltale-heart-arsenal.json"
            res_story = run_pipeline(
                temp_repo,
                "02_ai_storytelling",
                story_brief,
                live=False,
                out_dir=out_dir,
                engine_override="hyperframes_motion_arsenal",
            )
            self.assertTrue(res_story["qa_passed"])
            story_spec = load_json(Path(res_story["engine_artifacts"]["arsenal_hyperframes_spec"]))
            self.assertGreater(len(story_spec["vision_starting_preset"]["recommended_preset"]), 0)
            self.assertGreater(len(story_spec["vision_starting_preset"]["known_pitfalls_and_fixes"]), 0)

            mem_audit = audit_vision_memory(temp_repo)
            self.assertGreaterEqual(mem_audit["approved_trajectories"], 6)
            self.assertGreater(mem_audit["total_parameter_deltas_recorded"], 0)

    def test_channel_visual_identities_and_creator_agents(self) -> None:
        self.assertTrue((REPO_ROOT / "config" / "channel_visual_identity_bible.md").is_file())
        creator_schema = REPO_ROOT / "config" / "schemas" / "creator_persona.schema.json"
        vis_schema = REPO_ROOT / "config" / "schemas" / "visual_identity.schema.json"
        roster = load_json(REPO_ROOT / "agents" / "ROSTER.json")
        self.assertIn("channel_creators", roster["tiers"])
        roster_creators = {c["channel_id"]: c for c in roster["tiers"]["channel_creators"]}

        for cdir in list_channel_dirs(REPO_ROOT):
            cid = cdir.name
            manifest = load_json(cdir / "manifest.json")
            persona = load_json(cdir / "creator_persona.json")
            vis = load_json(cdir / "visual_identity.json")
            self.assertEqual(validate_against_schema(persona, creator_schema), [])
            self.assertEqual(validate_against_schema(vis, vis_schema), [])
            self.assertFalse(vis["is_dark_mode"], f"{cid} visual identity must NOT be dark mode")
            self.assertEqual(manifest.get("creator_id"), persona["creator_id"])
            self.assertIn(cid, roster_creators)
            self.assertTrue((REPO_ROOT / persona["persona_doc"]).is_file())
            hero_path = REPO_ROOT / vis["hero_concept_image"]
            self.assertTrue(hero_path.is_file(), f"Missing Nano Banana hero concept for {cid}")
            self.assertGreater(hero_path.stat().st_size, 10_000)

        hd2d_traj = REPO_ROOT / "knowledge" / "vision_memory" / "trajectories" / "hd2d_sunlit_pixel_threejs_9x16.json"
        self.assertTrue(hd2d_traj.is_file())
        self.assertEqual(
            validate_against_schema(load_json(hd2d_traj), REPO_ROOT / "config" / "schemas" / "vision_trajectory.schema.json"),
            [],
        )

        with tempfile.TemporaryDirectory(prefix="eco_creator_res_") as tmp:
            temp_repo = Path(tmp) / "repo"
            shutil.copytree(REPO_ROOT, temp_repo, ignore=shutil.ignore_patterns(".git", "__pycache__", "tickets", "node_modules", "pilots"))
            out_dir = Path(tmp) / "out"
            run_research(temp_repo, "all", live=False, out_dir=out_dir)
            brief_schema = REPO_ROOT / "config" / "schemas" / "production_brief.schema.json"
            for cid in ("01_tech_lifestyle_news", "02_ai_storytelling", "03_bhakti_spiritual", "04_finance_wealth"):
                briefs = sorted((out_dir / cid / "briefs").glob("BRIEF-*.json"))
                self.assertGreater(len(briefs), 0)
                b0 = load_json(briefs[0])
                self.assertEqual(validate_against_schema(b0, brief_schema), [])
                self.assertTrue(b0.get("creator_id"))
                self.assertTrue(b0.get("creator_name"))
                self.assertTrue(b0.get("visual_identity_name"))


if __name__ == "__main__":
    unittest.main()
