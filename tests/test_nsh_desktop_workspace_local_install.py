import json
from pathlib import Path
import unittest


class DesktopWorkspaceLocalInstallTests(unittest.TestCase):
    def test_verified_workspace_update_removes_only_legacy_app_and_preserves_history(self):
        receipt_path = Path(__file__).resolve().parents[1] / 'probes/nsh-validation/desktop-workspace-choice-evidence.json'
        receipt = json.loads(receipt_path.read_text())['localUpdate']
        self.assertEqual(receipt['state'], 'success')
        self.assertEqual(receipt['archiveSha256'], receipt['package']['sha256'])
        self.assertEqual(receipt['historyRead']['withMessages'], receipt['originalRowsVerified']['conversations'])
        self.assertGreater(receipt['historyRead']['readableImportedImages'], 0)
        self.assertGreater(receipt['modelCatalog']['models'], 0)
        for field in ('signatureVerified', 'singleLaunch', 'independentProcess',
                      'workspaceChooserVerifiedInPackage', 'finderLinkVerifiedInPackage',
                      'oldElectronMovedToTrash', 'oldElectronDataDirectoryPresent',
                      'oldElectronTrashSealVerified', 'startupClipsAndArtworkPreserved',
                      'protectedProfileFilesByteIdentical', 'credentialsByteIdentical',
                      'offlineBackupVerified', 'dataRecheckedDuringCleanup',
                      'updateBackupCleaned', 'oldProgramBackupCleaned', 'oneshotUpdaterUnloaded'):
            with self.subTest(field=field):
                self.assertTrue(receipt[field])
        self.assertFalse(receipt['physicalFolderPanelOperated'])
        self.assertFalse(receipt['installedGuiPermissionsQueried'])
