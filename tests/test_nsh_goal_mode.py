import hashlib
import unittest
from pathlib import Path

from nsh_composer_provenance import current_composer_input, desktop_goal_stream_evidence, desktop_goal_native_build_evidence

ROOT = Path(__file__).resolve().parents[1]


class GoalStreamEvidenceTests(unittest.TestCase):
    def test_stream_receipt_links_current_owned_sources_without_adopting_probe_files(self):
        evidence = desktop_goal_stream_evidence()
        for name, record in {**evidence['inputs'], **evidence['addedInputs']}.items():
            expected = current_composer_input(self, name, record['sha256'], after=desktop_goal_stream_evidence)
            self.assertEqual(expected, hashlib.sha256((ROOT / name).read_bytes()).hexdigest(), name)
        self.assertIn('probes/nsh-validation/desktop-session-controller.ts', evidence['addedInputs'])
        self.assertNotIn('probes/nsh-validation/desktop-ui-controller.ts', evidence['inputs'])

    def test_stream_receipt_does_not_claim_installation_or_whole_goal_completion(self):
        evidence = desktop_goal_stream_evidence()
        self.assertFalse(evidence['installed'])
        self.assertFalse(evidence['fullGoalComplete'])
        self.assertEqual(evidence['wire']['pageBytes'], 65536)
        self.assertEqual(evidence['wire']['pageItems'], 100)
        self.assertTrue(evidence['wire']['survivesHostRestart'])
        self.assertTrue(evidence['viewport']['usesIndependentDurableCursor'])
        self.assertEqual(evidence['native']['streamSuite']['passed'], 21)
        self.assertEqual(evidence['native']['copyRecheck']['passed'], 1)


class GoalNativeBuildEvidenceTests(unittest.TestCase):
    def test_current_native_sources_are_compiled_in_both_candidate_and_check(self):
        evidence = desktop_goal_native_build_evidence()
        self.assertFalse(evidence['installed'])
        self.assertTrue(evidence['reconnectPassed'])
        for name, digest in evidence['nativeSources'].items():
            self.assertEqual(current_composer_input(self, 'probes/nsh-validation/' + name, digest, after=desktop_goal_native_build_evidence), hashlib.sha256((ROOT / 'probes/nsh-validation' / name).read_bytes()).hexdigest(), name)
        for record in evidence['inputs'].items():
            name, value = record
            self.assertEqual(current_composer_input(self, name, value['sha256'], after=desktop_goal_native_build_evidence), hashlib.sha256((ROOT / name).read_bytes()).hexdigest(), name)
        for key in ('check', 'candidate'):
            result = evidence[key]
            self.assertTrue(result['nativePipeBuiltFromCurrentSource'])
            self.assertEqual(result['nativeSources'], evidence['nativeSources'])
            self.assertEqual(result['signed'], 'ad-hoc deep strict')
        self.assertTrue(evidence['check']['registeredToolGone'])
        self.assertFalse(evidence['candidate']['fixtureOnly'])
