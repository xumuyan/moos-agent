import unittest

from nsh_composer_provenance import desktop_image_actions_permissions_evidence


class DesktopImageActionsPermissionsInstallTests(unittest.TestCase):
    def test_signed_candidate_is_installed_with_existing_conversations_and_models(self):
        evidence = desktop_image_actions_permissions_evidence()
        receipt = evidence['localUpdate']
        self.assertEqual(receipt['state'], 'success')
        self.assertEqual(receipt['archiveSha256'], evidence['package']['archiveSha256'])
        self.assertEqual(receipt['historyRead']['withMessages'], receipt['originalRowsVerified']['conversations'])
        self.assertGreater(receipt['originalRowsVerified']['messages'], 0)
        self.assertGreater(receipt['historyRead']['readableImportedImages'], 0)
        self.assertGreater(receipt['modelCatalog']['models'], 0)
        for field in ('signatureVerified', 'singleLaunch', 'packagedRightClickCopyVerified',
                      'packagedPermissionReadVerified', 'oldElectronSealUnchanged',
                      'protectedProfileFilesByteIdentical', 'credentialsByteIdentical',
                      'offlineBackupVerified', 'dataRecheckedDuringCleanup',
                      'updateBackupCleaned', 'oldProgramBackupCleaned', 'oneshotUpdaterUnloaded'):
            with self.subTest(field=field):
                self.assertTrue(receipt[field])
        self.assertFalse(receipt['installedGuiPermissionsQueried'])
        self.assertFalse(receipt['providerRequestsSent'])
