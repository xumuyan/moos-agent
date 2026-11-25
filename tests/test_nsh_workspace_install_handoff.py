import hashlib
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class WorkspaceInstallHandoff(unittest.TestCase):
    def test_interactive_candidate_not_an_install_receipt(self):
        handoff = json.loads((ROOT / 'probes/nsh-validation/desktop-workspace-install-handoff.json').read_text())
        self.assertFalse(handoff['installedAtCheckpoint'])
        self.assertEqual(handoff['result'], {'state': 'waiting', 'activeTasks': 1})
        self.assertEqual(handoff['independentParentPid'], 1)
        report = ROOT / handoff['packageReport']
        if report.exists():
            package = json.loads(report.read_text())
            self.assertEqual(package['head'], handoff['source'])
            self.assertEqual(package['mode'], '--interactive')
            self.assertFalse(package['fixtureOnly'])
            self.assertEqual(hashlib.sha256((ROOT / handoff['archive']).read_bytes()).hexdigest(), handoff['archiveSha256'])
