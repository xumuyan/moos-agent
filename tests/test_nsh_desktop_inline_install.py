import unittest

from nsh_composer_provenance import desktop_inline_attachment_evidence


class DesktopInlineInstallTests(unittest.TestCase):
    def test_local_receipt_preserves_validation_and_data_evidence(self):
        evidence = desktop_inline_attachment_evidence()
        update = evidence['localUpdate']

        self.assertFalse(evidence['package']['installed'])
        self.assertEqual(update['state'], 'success')
        self.assertRegex(update['sourceCommit'], r'^[0-9a-f]{40}$')
        for field in ('bundleSha256', 'archiveSha256'):
            self.assertRegex(update[field], r'^[0-9a-f]{64}$')

        self.assertEqual(update['installerLaunchCount'], 1)
        self.assertEqual(update['originalRowsVerified']['conversations'], update['historyRead']['conversations'])
        self.assertGreater(update['historyRead']['withMessages'], 0)
        self.assertGreater(update['historyRead']['readableImportedImages'], 0)
        self.assertGreater(update['modelCatalog']['models'], 0)

        for field in ('signatureVerified', 'independentProcess', 'offlineBackupVerified',
                      'credentialsByteIdentical', 'protectedProfileFilesByteIdentical',
                      'packagedInlineImagesVerified', 'packagedClipboardVerified',
                      'oldElectronSealUnchanged', 'offlineRecheckAfterExit',
                      'updateBackupCleaned', 'oldProgramBackupCleaned', 'oneshotUpdaterUnloaded'):
            with self.subTest(field=field):
                self.assertTrue(update[field])

        self.assertFalse(update['providerRequestsSent'])
        self.assertFalse(update['installedProfileChatImagesVisuallyReviewed'])
