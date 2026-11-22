import unittest

from nsh_composer_provenance import desktop_chat_recovery_evidence


class DesktopChatRecoveryInstallTests(unittest.TestCase):
    def test_install_receipt_matches_signed_package_and_preserves_history(self):
        evidence = desktop_chat_recovery_evidence()
        update = evidence['localUpdate']
        self.assertEqual(update['state'], 'success')
        self.assertEqual(update['archiveSha256'], evidence['package']['archiveSha256'])
        self.assertFalse(evidence['package']['installed'])
        self.assertEqual(update['historyRead']['withMessages'], update['originalRowsVerified']['conversations'])
        self.assertGreater(update['originalRowsVerified']['messages'], 0)
        self.assertGreater(update['historyRead']['readableImportedImages'], 0)
        self.assertGreater(update['modelCatalog']['models'], 0)

        for field in ('signatureVerified', 'singleLaunch', 'independentProcess',
                      'packagedChatRecoveryVerified', 'oldElectronSealUnchanged',
                      'startupClipsAndArtworkPreserved', 'offlineBackupVerified',
                      'credentialsByteIdentical', 'protectedProfileFilesByteIdentical',
                      'dataRecheckedDuringCleanup', 'updateBackupCleaned',
                      'oldProgramBackupCleaned', 'oneshotUpdaterUnloaded'):
            with self.subTest(field=field):
                self.assertTrue(update[field])
        self.assertFalse(update['providerRequestsSent'])
