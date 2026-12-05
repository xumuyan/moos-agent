"""Link frozen receipts to the inputs that superseded them."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROBE = ROOT / 'probes/nsh-validation'


def controls_evidence():
    return json.loads((PROBE / 'desktop-composer-controls-verification.json').read_text())


def picker_evidence():
    return json.loads((PROBE / 'desktop-model-picker-verification.json').read_text())


def hover_evidence():
    return json.loads((PROBE / 'desktop-control-hover-verification.json').read_text())


def session_preview_evidence():
    return json.loads((PROBE / 'desktop-session-preview-verification.json').read_text())


def turn_queue_evidence():
    return json.loads((PROBE / 'desktop-turn-queue-verification.json').read_text())


def successor_input(test, evidence, path, previous):
    for receipt in (evidence, evidence.get('localUpdate', {})):
        if path not in receipt.get('previousInputs', {}):
            continue
        digest = previous if isinstance(previous, str) else previous['sha256']
        test.assertEqual(receipt['previousInputs'][path], digest, path)
        current = receipt['inputs'][path]
        previous = current['sha256'] if isinstance(previous, str) else current
    return previous


def statistics_evidence():
    return json.loads((PROBE / 'desktop-composer-statistics-verification.json').read_text())


def statistics_split_evidence():
    return json.loads((PROBE / 'desktop-statistics-split-verification.json').read_text())


def sidebar_jewel_evidence():
    return json.loads((PROBE / 'desktop-sidebar-jewel-verification.json').read_text())


def settings_evidence():
    return json.loads((PROBE / 'desktop-settings-verification.json').read_text())


def wenkai_evidence():
    return json.loads((PROBE / 'desktop-wenkai-verification.json').read_text())


def live_models_evidence():
    return json.loads((PROBE / 'desktop-live-models-evidence.json').read_text())


def desktop_profile_evidence():
    return json.loads((PROBE / 'desktop-profile-evidence.json').read_text())


def desktop_persistent_evidence():
    return json.loads((PROBE / 'desktop-persistent-evidence.json').read_text())


def desktop_package_evidence():
    return json.loads((PROBE / 'desktop-package-evidence.json').read_text())


def idle_host_evidence():
    return json.loads((PROBE / 'desktop-appkit-idle-host-evidence.json').read_text())


def desktop_team_goal_evidence():
    return json.loads((PROBE / 'desktop-team-goal-evidence.json').read_text())


def desktop_management_evidence():
    return json.loads((PROBE / 'desktop-management-evidence.json').read_text())


def desktop_archive_evidence():
    return json.loads((PROBE / 'desktop-archive-evidence.json').read_text())


def desktop_import_evidence():
    return json.loads((PROBE / 'desktop-import-evidence.json').read_text())


def desktop_workspace_layout_evidence():
    return json.loads((PROBE / 'desktop-workspace-layout-evidence.json').read_text())


def desktop_workspace_migration_evidence():
    return json.loads((PROBE / 'desktop-workspace-migration-evidence.json').read_text())


def desktop_turn_layout_evidence():
    return json.loads((PROBE / 'desktop-turn-layout-evidence.json').read_text())


def desktop_first_draft_evidence():
    return json.loads((PROBE / 'desktop-first-draft-evidence.json').read_text())


def desktop_session_switch_evidence():
    return json.loads((PROBE / 'desktop-session-switch-evidence.json').read_text())


def desktop_startup_splash_evidence():
    return json.loads((PROBE / "desktop-startup-splash-evidence.json").read_text())


def desktop_command_preview_evidence():
    return json.loads((PROBE / 'desktop-command-preview-evidence.json').read_text())


def desktop_analysis_caption_evidence():
    return json.loads((PROBE / 'desktop-analysis-caption-evidence.json').read_text())


def desktop_session_completion_evidence():
    return json.loads((PROBE / 'desktop-session-completion-evidence.json').read_text())


def desktop_composer_layout_evidence():
    return json.loads((PROBE / 'desktop-composer-layout-evidence.json').read_text())


def desktop_composer_font_evidence():
    return json.loads((PROBE / 'desktop-composer-font-evidence.json').read_text())


def desktop_image_preview_evidence():
    return json.loads((PROBE / 'desktop-image-preview-evidence.json').read_text())


def desktop_usage_evidence():
    return json.loads((PROBE / 'desktop-usage-evidence.json').read_text())


def desktop_reasoning_labels_evidence():
    return json.loads((PROBE / 'desktop-reasoning-labels-evidence.json').read_text())


def desktop_return_latest_evidence():
    return json.loads((PROBE / 'desktop-return-latest-evidence.json').read_text())


def desktop_image_generation_evidence():
    return json.loads((PROBE / 'desktop-image-generation-evidence.json').read_text())


def desktop_workbench_workflows_evidence():
    return json.loads((PROBE / 'desktop-workbench-workflows-evidence.json').read_text())


def desktop_chat_image_copy_evidence():
    return json.loads((PROBE / 'desktop-chat-image-copy-evidence.json').read_text())


def desktop_inline_attachment_evidence():
    return json.loads((PROBE / 'desktop-inline-attachment-evidence.json').read_text())


def desktop_chat_recovery_evidence():
    return json.loads((PROBE / 'desktop-chat-recovery-evidence.json').read_text())


def desktop_image_actions_permissions_evidence():
    return json.loads((PROBE / 'desktop-image-actions-permissions-evidence.json').read_text())


def desktop_chat_links_evidence():
    return json.loads((PROBE / 'desktop-chat-links-evidence.json').read_text())


def desktop_workspace_choice_evidence():
    return json.loads((PROBE / 'desktop-workspace-choice-evidence.json').read_text())


def desktop_view_refresh_evidence():
    return json.loads((PROBE / 'desktop-view-refresh-evidence.json').read_text())


def desktop_workspace_registry_evidence():
    return json.loads((PROBE / 'desktop-workspace-registry-evidence.json').read_text())


def desktop_reconnect_evidence():
    return json.loads((PROBE / 'desktop-reconnect-evidence.json').read_text())


def desktop_provider_errors_evidence():
    return json.loads((PROBE / 'desktop-provider-errors-evidence.json').read_text())


def desktop_goal_runtime_evidence():
    return json.loads((PROBE / 'desktop-goal-runtime-evidence.json').read_text())


def desktop_goal_lifecycle_evidence():
    return json.loads((PROBE / 'desktop-goal-lifecycle-evidence.json').read_text())


def desktop_goal_stream_evidence():
    return json.loads((PROBE / 'desktop-goal-stream-evidence.json').read_text())


def desktop_goal_boundaries_evidence():
    return json.loads((PROBE / 'desktop-goal-boundaries-evidence.json').read_text())


def desktop_goal_release_evidence():
    return json.loads((PROBE / 'desktop-goal-release-evidence.json').read_text())


def desktop_goal_native_build_evidence():
    return json.loads((PROBE / 'desktop-goal-native-build-evidence.json').read_text())


def desktop_conversation_flow_evidence():
    return json.loads((PROBE / 'desktop-conversation-flow-evidence.json').read_text())


def desktop_background_skills_evidence():
    # Source-only successor: test/build acceptance is explicitly deferred.
    return json.loads((PROBE / 'desktop-background-skills-evidence.json').read_text())


def desktop_background_skills_fixes_evidence():
    return json.loads((PROBE / 'desktop-background-skills-fixes-evidence.json').read_text())


def desktop_history_paragraphs_evidence():
    return json.loads((PROBE / 'desktop-history-paragraphs-evidence.json').read_text())


def desktop_workspace_archive_evidence():
    return json.loads((PROBE / 'desktop-workspace-archive-evidence.json').read_text())


def desktop_model_picker_hit_evidence():
    return json.loads((PROBE / 'desktop-model-picker-hit-evidence.json').read_text())


def desktop_model_default_evidence():
    return json.loads((PROBE / 'desktop-model-default-evidence.json').read_text())


def desktop_editor_drafts_evidence():
    return json.loads((PROBE / 'desktop-editor-drafts-evidence.json').read_text())


def desktop_followup_queue_evidence():
    return json.loads((PROBE / 'desktop-followup-queue-evidence.json').read_text())


def desktop_raw_error_evidence():
    return json.loads((PROBE / 'desktop-raw-error-evidence.json').read_text())


def desktop_stop_display_evidence():
    return json.loads((PROBE / 'desktop-stop-display-evidence.json').read_text())


def desktop_dock_badge_evidence():
    return json.loads((PROBE / 'desktop-dock-badge-evidence.json').read_text())


def desktop_goal_time_evidence():
    return json.loads((PROBE / 'desktop-goal-time-evidence.json').read_text())


def compact_goal_design_evidence():
    return json.loads((PROBE / 'desktop-compact-goal-design-evidence.json').read_text())


def compact_goal_ui_evidence():
    return json.loads((PROBE / 'desktop-compact-goal-ui-evidence.json').read_text())


def stopped_goal_delete_evidence():
    return json.loads((PROBE / 'desktop-stopped-goal-delete-evidence.json').read_text())


def current_composer_input(test, path, previous, *, after=None):
    evidence_chain = (controls_evidence, picker_evidence, hover_evidence, session_preview_evidence,
                      turn_queue_evidence, statistics_evidence, statistics_split_evidence, sidebar_jewel_evidence,
                      settings_evidence, wenkai_evidence, live_models_evidence, desktop_profile_evidence,
                      desktop_persistent_evidence, desktop_package_evidence, idle_host_evidence,
                      desktop_team_goal_evidence, desktop_management_evidence, desktop_archive_evidence, desktop_import_evidence,
                      desktop_workspace_layout_evidence, desktop_workspace_migration_evidence, desktop_turn_layout_evidence, desktop_first_draft_evidence,
                      desktop_session_switch_evidence, desktop_startup_splash_evidence, desktop_command_preview_evidence,
                      desktop_analysis_caption_evidence, desktop_session_completion_evidence, desktop_composer_layout_evidence, desktop_composer_font_evidence, desktop_image_preview_evidence, desktop_usage_evidence, desktop_reasoning_labels_evidence, desktop_return_latest_evidence, desktop_image_generation_evidence, desktop_workbench_workflows_evidence, desktop_chat_image_copy_evidence, desktop_inline_attachment_evidence, desktop_chat_recovery_evidence, desktop_image_actions_permissions_evidence, desktop_chat_links_evidence, desktop_workspace_choice_evidence, desktop_view_refresh_evidence, desktop_workspace_registry_evidence, desktop_reconnect_evidence, desktop_provider_errors_evidence, desktop_goal_runtime_evidence, desktop_goal_lifecycle_evidence, desktop_goal_stream_evidence, desktop_goal_boundaries_evidence, desktop_goal_release_evidence, desktop_goal_native_build_evidence, desktop_conversation_flow_evidence, desktop_background_skills_evidence, desktop_background_skills_fixes_evidence, desktop_history_paragraphs_evidence, desktop_workspace_archive_evidence, desktop_model_picker_hit_evidence, desktop_model_default_evidence, desktop_editor_drafts_evidence, desktop_followup_queue_evidence, desktop_raw_error_evidence, desktop_stop_display_evidence, desktop_dock_badge_evidence, desktop_goal_time_evidence, compact_goal_design_evidence, compact_goal_ui_evidence, stopped_goal_delete_evidence)
    start = evidence_chain.index(after) + 1 if after is not None else 0
    for evidence in evidence_chain[start:]:
        previous = successor_input(test, evidence(), path, previous)
    return previous
