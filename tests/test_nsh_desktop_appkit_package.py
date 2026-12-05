import hashlib
import json
from pathlib import Path
import unittest

from nsh_composer_provenance import desktop_dock_badge_evidence, desktop_goal_time_evidence, compact_goal_design_evidence, compact_goal_ui_evidence, stopped_goal_delete_evidence, desktop_stop_display_evidence, desktop_raw_error_evidence, desktop_followup_queue_evidence, desktop_editor_drafts_evidence, desktop_model_default_evidence, desktop_model_picker_hit_evidence, desktop_workspace_archive_evidence, desktop_history_paragraphs_evidence, desktop_background_skills_fixes_evidence, desktop_background_skills_evidence, desktop_conversation_flow_evidence, desktop_goal_native_build_evidence, desktop_goal_release_evidence, desktop_goal_boundaries_evidence, desktop_goal_stream_evidence, desktop_goal_lifecycle_evidence, desktop_goal_runtime_evidence, desktop_provider_errors_evidence, desktop_reconnect_evidence, desktop_workspace_registry_evidence, desktop_view_refresh_evidence, desktop_workspace_choice_evidence, desktop_chat_links_evidence, desktop_image_actions_permissions_evidence, desktop_chat_recovery_evidence, desktop_inline_attachment_evidence, desktop_chat_image_copy_evidence, desktop_workbench_workflows_evidence, desktop_image_generation_evidence, desktop_return_latest_evidence, desktop_reasoning_labels_evidence, desktop_usage_evidence, desktop_image_preview_evidence, desktop_composer_font_evidence, desktop_composer_layout_evidence, desktop_session_completion_evidence, desktop_analysis_caption_evidence, desktop_command_preview_evidence, desktop_archive_evidence, desktop_first_draft_evidence, desktop_session_switch_evidence, desktop_startup_splash_evidence, desktop_import_evidence, desktop_turn_layout_evidence, desktop_workspace_layout_evidence, desktop_workspace_migration_evidence, desktop_management_evidence, desktop_team_goal_evidence, idle_host_evidence, successor_input


ROOT = Path(__file__).resolve().parents[1]
PROBE = ROOT / 'probes/nsh-validation'


class AppKitPackageEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.evidence = json.loads((PROBE / 'desktop-appkit-package-evidence.json').read_text())

    def test_same_brand_and_same_runner_with_isolated_signed_app(self):
        original, slim = (self.evidence[key] for key in ('full', 'trimmed'))
        for variant in (original, slim):
            self.assertEqual(variant['identity']['displayName'], '沐码')
            self.assertEqual(variant['identity']['bundleIdentifier'], 'dev.muma.probe.nsh.appkit.package.check')
            self.assertEqual(variant['signed'], 'ad-hoc deep strict')
            self.assertEqual(variant['runtime']['icon']['sha256'], hashlib.sha256(
                (ROOT / 'apps/electron/assets/moos.icns').read_bytes()).hexdigest())
            self.assertTrue(variant['relocated'])
            self.assertTrue(variant['fixtureOnly'])
            self.assertFalse(variant['installed'])
            self.assertEqual(variant['downloadsAtFirstRun'], 0)
            self.assertIn('PI continuation uses prior context', variant['checks'])
            self.assertIn('Stop then terminal and fully drained', variant['checks'])
            self.assertIn('both protocols on packaged Node/PI using loopback', variant['checks'])
        # The bundle signatures seal different resources. The compared
        # executables match after removing the signatures on isolated copies.
        self.assertEqual(original['runner']['bytes'], slim['runner']['bytes'])
        self.assertRegex(self.evidence['comparison']['unsignedRunnerSha256'], r'^[0-9a-f]{64}$')
        self.assertEqual(original['runtime'], slim['runtime'])

    def test_size_claim_and_comparison_boundaries(self):
        original, slim = (self.evidence[key] for key in ('full', 'trimmed'))
        self.assertFalse(original['trimMaps'])
        self.assertTrue(slim['trimMaps'])
        self.assertEqual(original['nodeKiB'], slim['nodeKiB'])
        self.assertGreater(original['dependencyKiB'], slim['dependencyKiB'])
        self.assertGreater(original['bundleKiB'], slim['bundleKiB'])
        self.assertGreater(original['zipBytes'], slim['zipBytes'])
        self.assertGreater(self.evidence['comparison']['removedMapCount'], 0)
        self.assertTrue(self.evidence['comparison']['remainingDependencyEntriesIdentical'])
        for key in ('developerID', 'notarized', 'humanGUI', 'externalModels', 'productionCutover', 'matchedPerformance'):
            self.assertFalse(self.evidence['boundaries'][key])

    def test_bind_current_inputs_and_available_logs(self):
        successor = idle_host_evidence()
        goal_team = desktop_team_goal_evidence()
        for name, expected in self.evidence['inputs'].items():
            data = (ROOT / name).read_bytes()
            current = successor_input(self, successor, name, expected)
            current = successor_input(self, goal_team, name, current)
            current = successor_input(self, desktop_management_evidence(), name, current)
            current = successor_input(self, desktop_archive_evidence(), name, current)
            current = successor_input(self, desktop_import_evidence(), name, current)
            current = successor_input(self, desktop_workspace_layout_evidence(), name, current)
            current = successor_input(self, desktop_workspace_migration_evidence(), name, current)
            current = successor_input(self, desktop_turn_layout_evidence(), name, current)
            current = successor_input(self, desktop_first_draft_evidence(), name, current)
            current = successor_input(self, desktop_session_switch_evidence(), name, current)
            current = successor_input(self, desktop_startup_splash_evidence(), name, current)
            current = successor_input(self, desktop_command_preview_evidence(), name, current)
            current = successor_input(self, desktop_analysis_caption_evidence(), name, current)
            current = successor_input(self, desktop_session_completion_evidence(), name, current)
            current = successor_input(self, desktop_composer_layout_evidence(), name, current)
            current = successor_input(self, desktop_composer_font_evidence(), name, current)
            current = successor_input(self, desktop_image_preview_evidence(), name, current)
            current = successor_input(self, desktop_usage_evidence(), name, current)
            current = successor_input(self, desktop_reasoning_labels_evidence(), name, current)
            current = successor_input(self, desktop_return_latest_evidence(), name, current)
            current = successor_input(self, desktop_image_generation_evidence(), name, current)
            current = successor_input(self, desktop_workbench_workflows_evidence(), name, current)
            current = successor_input(self, desktop_chat_image_copy_evidence(), name, current)
            current = successor_input(self, desktop_inline_attachment_evidence(), name, current)
            current = successor_input(self, desktop_chat_recovery_evidence(), name, current)
            current = successor_input(self, desktop_image_actions_permissions_evidence(), name, current)
            current = successor_input(self, desktop_chat_links_evidence(), name, current)
            current = successor_input(self, desktop_workspace_choice_evidence(), name, current)
            current = successor_input(self, desktop_view_refresh_evidence(), name, current)
            current = successor_input(self, desktop_workspace_registry_evidence(), name, current)
            current = successor_input(self, desktop_reconnect_evidence(), name, current)
            current = successor_input(self, desktop_provider_errors_evidence(), name, current)
            current = successor_input(self, desktop_goal_runtime_evidence(), name, current)
            current = successor_input(self, desktop_goal_lifecycle_evidence(), name, current)
            current = successor_input(self, desktop_goal_stream_evidence(), name, current)
            current = successor_input(self, desktop_goal_boundaries_evidence(), name, current)
            current = successor_input(self, desktop_goal_release_evidence(), name, current)
            current = successor_input(self, desktop_goal_native_build_evidence(), name, current)
            current = successor_input(self, desktop_conversation_flow_evidence(), name, current)
            current = successor_input(self, desktop_background_skills_evidence(), name, current)
            current = successor_input(self, desktop_background_skills_fixes_evidence(), name, current)
            current = successor_input(self, desktop_history_paragraphs_evidence(), name, current)
            current = successor_input(self, desktop_workspace_archive_evidence(), name, current)
            current = successor_input(self, desktop_model_picker_hit_evidence(), name, current)
            current = successor_input(self, desktop_model_default_evidence(), name, current)
            current = successor_input(self, desktop_editor_drafts_evidence(), name, current)
            current = successor_input(self, desktop_followup_queue_evidence(), name, current)
            current = successor_input(self, desktop_raw_error_evidence(), name, current)
            current = successor_input(self, desktop_stop_display_evidence(), name, current)
            current = successor_input(self, desktop_dock_badge_evidence(), name, current)
            current = successor_input(self, desktop_goal_time_evidence(), name, current)
            current = successor_input(self, compact_goal_design_evidence(), name, current)
            current = successor_input(self, compact_goal_ui_evidence(), name, current)
            current = successor_input(self, stopped_goal_delete_evidence(), name, current)
            self.assertEqual(current, hashlib.sha256(data).hexdigest(), name)
        for name, expected in self.evidence['artifacts'].items():
            path = ROOT / name
            if path.is_file():
                self.assertEqual(expected, hashlib.sha256(path.read_bytes()).hexdigest(), name)
