"""仓库文档契约检查。运行：python3 -m unittest discover -s tests -v。"""
from pathlib import Path
import re
import json
import hashlib
import subprocess
import unittest

from nsh_composer_provenance import current_composer_input

ROOT = Path(__file__).resolve().parents[1]



class OptionalTeamBudgetDesignTests(unittest.TestCase):
    def test_budget_design_preserves_confirmed_scope_and_goal_boundary(self):
        spec = (ROOT / 'docs/superpowers/specs/2026-11-17-optional-team-budget-design.md').read_text()
        for text in ('默认不设置上限', '正安全整数', '旧客户端', '实际开始时', '2–6', '不是跨轮次持久目标'):
            self.assertIn(text, spec)
        self.assertIn('P03.14.11', (ROOT / 'PLAN.md').read_text())


class OptionalTeamBudgetEvidenceTests(unittest.TestCase):
    def test_optional_budget_acceptance_keeps_limits_and_goal_scope_truthful(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/optional-team-budget.json').read_text())
        self.assertEqual(e['configuration']['default'], {'tokens': None, 'requests': None})
        self.assertEqual(e['configuration']['failureCodes'], ['team_budget', 'team_request_budget'])
        self.assertTrue(all(row['packagedMatch'] for row in e['sourcePackageChecks'].values()))
        self.assertTrue(e['configuration']['snapshotAtTaskStart'])
        self.assertTrue(e['configuration']['httpGateIncludesCompactionAndRetries'])
        self.assertEqual(e['tests']['coreSerial']['passed'], 333)
        self.assertEqual(e['tests']['electronPackagedSerial']['passed'], 143)
        self.assertEqual(e['rendererAcceptance']['status'], 'passed')
        self.assertEqual(e['rendererAcceptance']['shutdown']['exitCode'], 0)
        self.assertTrue(e['rendererAcceptance']['checks']['budgetSettingsPersistAndClear'])
        self.assertGreater(e['syntheticUsage']['nonCachedInputPlusOutput'], 2000000)
        self.assertFalse(e['syntheticUsage']['realPaidModel'])
        self.assertFalse(e['goalSemantics']['persistentGoalLoop'])
        self.assertFalse(e['goalSemantics']['nodeResume'])
        for field in ('installed', 'productionWritten', 'productionRestarted', 'normalGUI', 'externalModel', 'nshModified', 'overallP0314Complete'):
            self.assertFalse(e[field])


class InstalledElectronPerformanceTests(unittest.TestCase):
    def test_update_and_performance_evidence_preserves_data_and_measurement_limits(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/electron-installed-performance-0152.json').read_text())
        self.assertEqual(e['update']['installedVersion'], '0.1.52')
        for field in ('backupVerified', 'apiAndCredentialsIdentical', 'guiVerified', 'backupAndOldAppRemoved'):
            self.assertTrue(e['update'][field])
        self.assertTrue(all(row['originalRowsChangedOrMissing'] == 0 for row in e['update']['databaseRows'].values()))
        self.assertFalse(e['cpuMemoryTargetAccepted'])
        self.assertFalse(e['nshModified'])
        self.assertFalse(e['controlledTeamWorkload']['normalGUI'])
        self.assertFalse(e['controlledTeamWorkload']['externalModel'])
        self.assertTrue(e['limitations']['restartConfoundsMemoryComparison'])
        self.assertFalse(e['limitations']['longDurationLeakFreedomProven'])
        self.assertGreaterEqual(len(e['excludedOrQualifiedSamples']), 3)
        for row in e['controlledTeamWorkload']['runs']:
            self.assertEqual(row['status'], 'passed')
            self.assertEqual(row['requests'], 9)
            self.assertEqual(row['normalExit'], 0)
        self.assertIn('P03.14.12', (ROOT / 'PLAN.md').read_text())


class ElectronResourceReviewTests(unittest.TestCase):
    def test_resource_checkpoint_does_not_claim_unmeasured_memory_or_hidden_window_gains(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/electron-polling-cache-review.json').read_text())
        self.assertEqual(e['version'], '0.1.51')
        cache = e['fixes']['screenshotCache']
        self.assertEqual(cache['maximumEntries'], 8)
        self.assertEqual(cache['maximumDataUrlChars'], 4 * 1024 * 1024)
        self.assertFalse(cache['nativeImageDecodeMemoryIncluded'])
        self.assertTrue(all(value['packagedMatch'] for value in e['sourceChecks'].values()))
        self.assertEqual(e['tests']['client']['passed'], 14)
        self.assertTrue(all(sample['visible'] for run in e['measurements'] for sample in run['samples']))
        for field in ('installed', 'productionRestarted', 'cpuMemoryTargetAccepted', 'nshModified'):
            self.assertFalse(e[field])
        self.assertTrue(e['sensitiveFixtureCleanup']['completedBenchmarkAppAndDataCopiesRemoved'])
        self.assertFalse(e['sensitiveFixtureCleanup']['credentialsCopied'])
        self.assertIn('P03.14.10', (ROOT / 'PLAN.md').read_text())


class TeamContextRecoveryTests(unittest.TestCase):
    def test_team_checkpoint_records_real_sdk_and_renderer_scope_without_install_claims(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/team-recovery-context-images.json').read_text())
        self.assertEqual(e['tests']['coreSerial']['passed'], 319)
        self.assertEqual(e['tests']['electronPackagedSerial']['passed'], 140)
        self.assertEqual(e['acceptance']['status'], 'passed')
        self.assertTrue(all(e['acceptance']['checks'].values()))
        self.assertEqual(e['acceptance']['shutdown']['exitCode'], 0)
        for field in ('installed', 'productionWritten', 'normalGUI', 'externalModel', 'overallP0314Complete'):
            self.assertFalse(e[field])
        self.assertIn('P03.14.9', (ROOT / 'PLAN.md').read_text())


class TeamLongPanelTests(unittest.TestCase):
    def test_bounded_member_panel_evidence_keeps_runtime_and_visual_scope_truthful(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-long-panel.json').read_text())
        self.assertEqual(e['status'], 'bounded-member-panel-layout-accepted-normal-exit-blocked-not-installed')
        # Historical acceptance describes its committed source, not all future UI revisions.
        # Keep the original hashes/evidence intact when the current client evolves.
        accepted_revision = '862453351a023dfffc5760cce4e25fd81efdd73c'
        for path, digest in e['sourceSha256'].items():
            accepted_source = subprocess.check_output(
                ['git', 'show', f'{accepted_revision}:{path}'], cwd=ROOT)
            self.assertEqual(hashlib.sha256(accepted_source).hexdigest(), digest)
        self.assertEqual(len(e['build']['sourcePackageMatches']), 6)
        self.assertTrue(all(a['match'] for a in e['build']['sourcePackageMatches'].values()))
        for name in ('success-final', 'blocked-final'):
            a = e['acceptance'][name]
            r = json.loads((ROOT / a['report']).read_text())
            self.assertEqual(r['status'], 'failed')
            self.assertTrue(all(r['checks'].values()))
            self.assertIsNone(r['shutdown']['exitCode'])
            self.assertIn('normal QA quit', r['error'])
            self.assertEqual(len(r['longPanel']), 2)
            for b in r['longPanel']:
                for k in ('bounded', 'fits', 'focused', 'finalMemberVisible', 'finalReceiptVisible', 'panelAboveComposer', 'homeReturnedToStart'):
                    self.assertTrue(b[k])
            self.assertFalse(r['normalGUI']); self.assertFalse(r['externalModel'])
        self.assertFalse(e['allRegressionsGreen'])
        self.assertFalse(e['installed']); self.assertFalse(e['rootCauseRepaired'])
        self.assertFalse(e['backendModified']); self.assertFalse(e['overallP0314Complete'])
        self.assertEqual(len(e['remainingScenarios']), 6)
        for a in e['screenshots']:
            self.assertTrue(a['visuallyReviewed'])
            self.assertEqual(hashlib.sha256((ROOT / a['path']).read_bytes()).hexdigest(), a['sha256'])
        for k, v in e['protection'].items(): self.assertFalse(v, k)
        self.assertIn('成员长面板收尾检查点', (ROOT / 'PLAN.md').read_text())


class TeamQaNativeCalibrationTests(unittest.TestCase):
    def test_real_native_fixture_calibration_does_not_claim_electron_quit_repair(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-native-calibration.json').read_text())
        self.assertEqual(e['status'], 'native-fixture-sample-format-calibrated-not-electron-root-cause-not-installed')
        for path, digest in e['sourceSha256'].items():
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), digest)
        self.assertEqual(e['acceptance']['positiveBoundaryKeys'], ['idleLoop', 'singletonCleanup', 'nodeTeardown', 'browserContextTeardown', 'chromiumShutdown'])
        self.assertTrue(e['acceptance']['sameBinaryNegativeControl'])
        self.assertEqual(e['acceptance']['normalExitCodes'], [0, 0])
        self.assertTrue(e['acceptance']['sampleRemovedBeforeRelease'])
        self.assertTrue(e['acceptance']['processStillAliveAfterClassification'])
        for k in ('productRuntimeModified', 'parserModified', 'rebuilt', 'installed', 'naturalFailureObserved', 'rootCauseConfirmed', 'rootCauseRepaired', 'overallP0314Complete'):
            self.assertFalse(e[k])
        self.assertEqual(e['regression']['targeted']['summary']['pass'], 21)
        for name, a in e['regression'].items():
            log = ROOT / a['log']
            self.assertEqual(hashlib.sha256(log.read_bytes()).hexdigest(), a['logSha256'])
        self.assertEqual(e['regression']['native']['exit'], 101)
        self.assertFalse(e['allRegressionsGreen'])
        for k in ('productionTouched', 'realDataModified', 'rawSampleExported', 'desktopGuardsChanged', 'exitDeadlineChanged'):
            self.assertFalse(e['protection'][k])
        source = (ROOT / 'scripts/team-qa-native-calibration.test.mjs').read_text()
        for anchor in ("'/usr/bin/clang++'", "'/usr/bin/sample'", 'sampleQaProcess(child', "child.stdin.end('release')", 'samplePath', '0o600', '0o700', 'positive ? []'):
            self.assertIn(anchor, source)
        self.assertNotIn('/Applications/', source)
        self.assertIn('原生采样格式校准检查点', (ROOT / 'PLAN.md').read_text())
        for n in range(1, 7):
            self.assertIn(f'- [ ] P03.14.{n}', (ROOT / 'PLAN.md').read_text())
        self.assertIn('### 7.28 原生采样格式校准', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())


class TeamQaNativeFramesTests(unittest.TestCase):
    def test_native_frame_diagnostic_is_bounded_private_and_not_a_root_cause_claim(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-native-frames.json').read_text())
        for path, digest in e['implementation']['sourceSha256'].items():
            self.assertEqual(hashlib.sha256(subprocess.check_output(['git', 'show', 'c945b55:' + path], cwd=ROOT)).hexdigest(), digest)
        self.assertEqual(len(e['implementation']['boundaryKeys']), 8)
        self.assertEqual((e['implementation']['exitDeadlineMs'], e['implementation']['normalExitCode']), (10000, 0))
        self.assertEqual((e['implementation']['sampleTimeoutMs'], e['implementation']['maxBytes']), (3000, 2097152))
        self.assertFalse(e['implementation']['synchronousSampling'])
        self.assertTrue(e['implementation']['postFailureOnly'])
        self.assertTrue(e['implementation']['privateTransientFileDeleted'])
        for k in ('runtimeModified', 'rebuilt', 'installed', 'rootCauseConfirmed', 'rootCauseRepaired', 'overallP0314Complete'):
            self.assertFalse(e[k])
        for name, a in e['acceptance'].items():
            r = json.loads((ROOT / a['path']).read_bytes())
            self.assertEqual(hashlib.sha256((ROOT / a['path']).read_bytes()).hexdigest(), a['sha256'])
            self.assertTrue(all(r['checks'].values()))
            self.assertFalse(r['productionTouched'])
            self.assertFalse(r['normalGUI'])
            self.assertFalse(r['externalModel'])
            if name == 'injected':
                self.assertEqual(a['command']['exit'], 1)
                self.assertIsNone(r['shutdown']['exitCode'])
                sample = r['shutdown']['failureSample']
                self.assertEqual(sample['status'], 'observed')
                self.assertEqual(list(sample['boundary']), e['implementation']['boundaryKeys'])
                self.assertTrue(all(isinstance(v, bool) for v in sample['boundary'].values()))
                self.assertTrue(sample['mainThread']['machMessageWait'])
                self.assertTrue(r['cleanup']['killSent'])
                self.assertIn('normal QA quit', r['error'])
            else:
                self.assertEqual((a['command']['exit'], r['shutdown']['exitCode']), (0, 0))
                self.assertNotIn('failureSample', r['shutdown'])
        self.assertEqual(e['regression']['commands']['targeted']['summary']['pass'], 20)
        for path, digest in e['logs'].items():
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), digest)
        self.assertTrue(all(v is False for v in e['protection'].values()))
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('原生主线程分类检查点', plan)
        for n in range(1, 7):
            self.assertIn(f'- [ ] P03.14.{n}', plan)
        self.assertIn('### 7.27 原生主线程白名单分类', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())


class TeamQaNativeBoundaryReviewTests(unittest.TestCase):
    def test_native_quit_source_review_keeps_failure_and_unobserved_hook_unknown(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-native-boundary-review.json').read_text())
        self.assertEqual(e['electron']['frameworkVersion'], '44.7.0')
        self.assertEqual(e['electron']['sourceCommit'], '61f55c4ce540416b3e43f75f6c0f125d22e5e908')
        for s in e['sourceReview']:
            b = (ROOT / s['localEvidencePath']).read_bytes()
            self.assertEqual(hashlib.sha256(b).hexdigest(), s['sha256'])
            text = b.decode()
            for a, z in s['orderedAnchors']:
                self.assertLess(text.index(a), text.index(z))
        for h in e['historicalFailures']:
            b = (ROOT / h['path']).read_bytes()
            self.assertEqual(hashlib.sha256(b).hexdigest(), h['sha256'])
            r = json.loads(b)
            self.assertIsNone(r['shutdown']['exitCode'])
            self.assertIn('normal QA quit', r['error'])
        a = e['experiment']
        r = json.loads((ROOT / a['reportPath']).read_bytes())
        self.assertEqual(hashlib.sha256((ROOT / a['reportPath']).read_bytes()).hexdigest(), a['reportSha256'])
        self.assertEqual(a['command']['exit'], 0)
        self.assertTrue(all(r['checks'].values()))
        self.assertEqual(len(r['checks']), 20)
        self.assertEqual(r['shutdown']['exitCode'], 0)
        self.assertLess(r['shutdown']['observedAt'] - r['shutdown']['closeDispatchedAt'], 10000)
        self.assertNotIn('failureSample', r['shutdown'])
        for k in ('sampleHookReached', 'classifierDelivered', 'repairedHistoricalFailure'):
            self.assertFalse(a[k])
        for k in ('runtimeModified', 'rebuilt', 'installed', 'nativeRootConfirmed', 'nativeRootRepaired', 'overallP0314Complete'):
            self.assertFalse(e[k])
        self.assertTrue(all(v is False for v in e['protection'].values()))
        self.assertFalse(e['regression']['allRegressionsGreen'])
        for path, digest in e['logs'].items():
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), digest)
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('原生退出源码边界检查点', plan)
        for n in range(1, 7):
            self.assertIn(f'- [ ] P03.14.{n}', plan)
        self.assertIn('### 7.26 原生退出源码边界', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())


class TeamQaExitDeadlineTests(unittest.TestCase):
    def test_close_dispatch_deadline_does_not_wait_for_ack_or_erase_history(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-qa-exit-deadline.json').read_text())
        self.assertFalse(e['runtimeModified'])
        i = e['implementation']
        for path, digest in i['sourceSha256'].items():
            content = subprocess.check_output(['git', 'show', 'f054c14:' + path], cwd=ROOT)
            self.assertEqual(hashlib.sha256(content).hexdigest(), digest)
        self.assertEqual((i['deadlineMs'], i['normalExitCode']), (10000, 0))
        self.assertTrue(i['armedBeforeRequestClose'])
        self.assertFalse(i['cdpAcknowledgementExtendsDeadline'])
        self.assertTrue(i['timerCancelledOnSettlement'])
        self.assertTrue(i['samplingAndCleanupAfterStrictFailure'])
        self.assertEqual(e['tests']['targeted']['pass'], 16)
        self.assertEqual(len(e['acceptance']), 9)
        for n, a in e['acceptance'].items():
            self.assertEqual(hashlib.sha256((ROOT / a['path']).read_bytes()).hexdigest(), a['sha256'])
            r = a['report']
            self.assertTrue(all(r['checks'].values()))
            self.assertFalse(r['productionTouched'])
            self.assertFalse(r['normalGUI'])
            self.assertFalse(r['externalModel'])
            self.assertEqual(a['observedElapsedFromCloseDispatchMs'], r['shutdown']['observedAt'] - r['shutdown']['closeDispatchedAt'])
            if n in ('injected', 'interrupt-retry'):
                self.assertEqual(a['command']['exit'], 1)
                self.assertIsNone(r['shutdown']['exitCode'])
                self.assertIn('normal QA quit', r['error'])
                if n == 'injected':
                    self.assertTrue(r['cleanup']['killSent'])
                else:
                    self.assertEqual(r['cleanup']['status'], 'already-exited')
                    self.assertTrue(r['shutdown']['failureSample']['mainThread']['machMessageWait'])
                    self.assertEqual(len(r['checks']), 20)
                self.assertGreaterEqual(a['observedElapsedFromCloseDispatchMs'], 10000)
            else:
                self.assertEqual((a['command']['exit'], r['shutdown']['exitCode']), (0, 0))
        for key in ('nativeExitRootCauseConfirmed', 'nativeExitRootCauseRepaired', 'normalStopPassIsRepair', 'overallP0314Complete', 'previousEvidenceInvalidated'):
            self.assertFalse(e['findings'][key])
        self.assertTrue(e['findings']['qaDeadlineLoopholeCorrected'])
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertFalse(e['build']['installed'])
        self.assertFalse(e['build']['rebuilt'])
        self.assertTrue(all(v is False for v in e['protection'].values()))
        for path, digest in e['logs'].items():
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), digest)
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('QA关闭请求计时检查点', plan)
        for n in range(1, 7):
            self.assertIn(f'- [ ] P03.14.{n}', plan)
        self.assertIn('### 7.25 QA关闭请求计时', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())


class TeamQaCleanupTests(unittest.TestCase):
    def test_qa_cleanup_preserves_strict_failure_and_reaps_only_owned_child(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-qa-cleanup.json').read_text())
        self.assertFalse(e['runtimeModified'])
        self.assertFalse(e['build']['installed'])
        self.assertFalse(e['build']['rebuilt'])
        for path, digest in e['implementation']['sourceSha256'].items():
            content = subprocess.check_output(['git', 'show', '5a5bd67:' + path], cwd=ROOT)
            self.assertEqual(hashlib.sha256(content).hexdigest(), digest)
        i = e['implementation']
        self.assertEqual((i['termWaitMs'], i['killWaitMs'], i['normalQuitMs'], i['normalQuitCode']), (5000, 5000, 10000, 0))
        self.assertTrue(i['postEvidenceOnly'])
        self.assertFalse(i['forceCleanupIsSuccess'])
        self.assertFalse(i['exitSnapshotOverwritten'])
        self.assertEqual(i['resultKeys'], ['status', 'termSent', 'killSent'])
        for n, a in e['acceptance'].items():
            self.assertEqual(hashlib.sha256((ROOT / a['path']).read_bytes()).hexdigest(), a['sha256'])
            r = a['report']
            self.assertTrue(all(r['checks'].values()))
            for key in ('productionTouched', 'normalGUI', 'externalModel'):
                self.assertFalse(r[key])
            if n == 'injected':
                self.assertEqual(a['command']['exit'], 1)
                self.assertEqual(r['status'], 'failed')
                self.assertIsNone(r['shutdown']['exitCode'])
                self.assertIn('normal QA quit', r['error'])
                self.assertEqual(r['cleanup'], {'status': 'exited-after-cleanup', 'termSent': True, 'killSent': True})
            else:
                self.assertEqual((a['command']['exit'], r['shutdown']['exitCode']), (0, 0))
        self.assertEqual(len(e['acceptance']), 9)
        self.assertTrue(e['findings']['qaCleanupDefectFixedAndScopedAccepted'])
        for key in ('nativeQuitRootCauseConfirmed', 'nativeQuitRootCauseRepaired', 'normalStopRerunIsRepair', 'overallAcceptanceComplete'):
            self.assertFalse(e['findings'][key])
        for observed in e['postCleanupObservations'].values():
            self.assertEqual(observed['stillPresent'], [])
        self.assertTrue(e['exploration']['residuals']['finalAllHistoricalObservedPidsAbsent'])
        self.assertFalse(e['exploration']['resourceObservation']['causalConclusionConfirmed'])
        self.assertEqual(e['exploration']['failure']['report']['shutdown']['failureSample']['reason'], 'command')
        c = e['regression']['counts']
        self.assertEqual(c['targeted']['pass'], 14)
        self.assertEqual((c['core']['pass'], c['core']['fail']), (290, 1))
        self.assertEqual(c['core-serial']['pass'], 291)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        for path, digest in e['logs'].items():
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), digest)
        self.assertTrue(all(v is False for v in e['protection'].values()))
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('QA失败后清理检查点', plan)
        for n in range(1, 7):
            self.assertIn(f'- [ ] P03.14.{n}', plan)
        self.assertIn('### 7.24 QA失败后有界清理', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())


class TeamQaNativeSampleTests(unittest.TestCase):
    def test_native_qa_sample_is_sanitized_and_preserves_failed_stop(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-qa-native-sample.json').read_text())
        self.assertEqual(e['status'], 'isolated-qa-native-exit-diagnostic-checkpoint-root-cause-unresolved-not-installed')
        self.assertFalse(e['runtimeModified'])
        i = e['implementation']
        for path, digest in i['sourceSha256'].items():
            content = subprocess.check_output(['git', 'show', 'd7cf54a:' + path], cwd=ROOT)
            self.assertEqual(hashlib.sha256(content).hexdigest(), digest)
        self.assertEqual((i['strictExitMs'], i['strictExitCode'], i['sampleTimeoutMs'], i['sampleMaxBytes']), (10000, 0, 3000, 2097152))
        for key in ('samplingAfterFailureOnly', 'temporaryFileRemovedInFinally', 'failureExitCodeCapturedBeforeDiagnostics'):
            self.assertTrue(i[key])
        for key in ('rawSampleExported', 'hostStopThenQuitOrderChanged', 'desktopGuardsChanged'):
            self.assertFalse(i[key])
        self.assertEqual((i['privateDirectoryMode'], i['privateFileMode']), ('0700', '0600'))
        stop = e['acceptance']['stop']
        self.assertEqual(stop['command']['exit'], 1)
        self.assertIsNone(stop['shutdown']['exitCode'])
        self.assertTrue(all(stop['checks'].values()))
        self.assertIn('normal QA quit', stop['error'])
        self.assertEqual(stop['shutdown']['failureSample']['status'], 'observed')
        self.assertTrue(stop['shutdown']['failureSample']['mainThread']['machMessageWait'])
        for key in ('rootCauseConfirmed', 'rootCauseRepaired'):
            self.assertFalse(e['findings'][key])
        for n, a in e['acceptance'].items():
            self.assertEqual(hashlib.sha256((ROOT / a['path']).read_bytes()).hexdigest(), a['sha256'])
            self.assertTrue(all(a['checks'].values()))
            for key in ('productionTouched', 'normalGUI', 'externalModel'):
                self.assertFalse(a[key])
            if n not in ('stop', 'injected', 'injected-final'):
                self.assertEqual((a['command']['exit'], a['shutdown']['exitCode']), (0, 0))
        self.assertEqual(e['acceptance']['injected']['shutdown']['failureSample']['status'], 'unavailable')
        self.assertTrue(e['acceptance']['injected-final']['shutdown']['failureSample']['mainThread']['appKitRunLoop'])
        counts = e['regression']['counts']
        self.assertEqual(counts['targeted-final']['pass'], 12)
        self.assertEqual(counts['core-serial-delivery']['pass'], 289)
        self.assertEqual((counts['core-delivery']['pass'], counts['core-delivery']['fail'], counts['core-delivery']['cancelled']), (287, 1, 1))
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertEqual(e['regression']['offlineRustExit'], 101)
        for path, digest in e['artifactLogs'].items():
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), digest)
        self.assertFalse(e['build']['installed'])
        self.assertFalse(e['build']['rebuilt'])
        self.assertEqual(len(e['build']['sourceSha256UnchangedSinceUsageCandidate']), 6)
        for path, digest in e['build']['sourceSha256UnchangedSinceUsageCandidate'].items():
            self.assertEqual(hashlib.sha256(subprocess.check_output(['git', 'show', 'd7cf54a:' + path], cwd=ROOT)).hexdigest(), digest)
        self.assertTrue(all(value is False for value in e['protection'].values()))
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('QA退出原生采样检查点', plan)
        for n in range(1, 7):
            self.assertIn(f'- [ ] P03.14.{n}', plan)
        self.assertIn('### 7.23 QA退出原生采样', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())


class TeamMemberUsageTests(unittest.TestCase):
    def test_reported_member_usage_preserves_unknowns_privacy_and_failed_acceptance(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-member-usage.json').read_text())
        self.assertEqual(e['status'], 'isolated-reported-member-usage-candidate-overall-acceptance-blocked-not-installed')
        i = e['implementation']
        self.assertEqual((i['maxUsageEvents'], i['queryLimit'], i['maxCounter']), (256, 257, 1000000000))
        for key in ('replyAndCompactionSeparated', 'reportedZeroIsRecord', 'missingIsUnknown'):
            self.assertTrue(i[key])
        for key in ('estimateMissing', 'costExposed', 'providerModelOrRawPayloadExposed', 'newPolling'):
            self.assertFalse(i[key])
        for path, digest in i['sourceSha256'].items():
            content = subprocess.check_output(['git', 'show', '023cc22:' + path], cwd=ROOT)
            self.assertEqual(hashlib.sha256(content).hexdigest(), digest)
        for name in ('usage-success', 'usage-blocked', 'usage-history-success', 'usage-history-blocked'):
            a = e['acceptance'][name]
            self.assertEqual(a['command']['exit'], 0)
            self.assertEqual(a['report']['status'], 'passed')
            self.assertEqual(a['report']['shutdown']['exitCode'], 0)
            self.assertTrue(all(a['report']['checks'].values()))
            text = json.dumps(a['report']['memberUsage'], ensure_ascii=False)
            self.assertIn('总计 24 token', text)
            self.assertIn('总计 36 token', text)
            self.assertIn('上下文压缩：未报告', text)
            if 'history' in name:
                h = a['report']['historyReload']
                self.assertTrue(h['projectionEqual'] and h['tasksAndEventsEqual'])
                self.assertEqual(h['observationMs'], 1000)
                self.assertEqual(h['modelRequestsBefore'], h['modelRequestsAfter'])
                self.assertFalse(h['appRelaunched'])
        a = e['acceptance']['stop']
        self.assertEqual(a['command']['exit'], 1)
        self.assertEqual(a['report']['status'], 'failed')
        self.assertIsNone(a['report']['shutdown']['exitCode'])
        self.assertTrue(all(a['report']['checks'].values()))
        self.assertEqual(len(e['preservedFailures']), 6)
        self.assertEqual(sum('stop' in f['name'] for f in e['preservedFailures']), 3)
        for f in e['preservedFailures']:
            self.assertNotEqual(f['command']['exit'], 0)
            self.assertEqual(hashlib.sha256((ROOT / f['path']).read_bytes()).hexdigest(), f['sha256'])
        r = e['regression']
        self.assertFalse(r['allRegressionsGreen'])
        self.assertEqual(r['counts']['targeted-final']['pass'], 42)
        self.assertEqual(r['counts']['core']['fail'], 1)
        self.assertEqual(r['counts']['core-serial']['pass'], 286)
        self.assertEqual(r['counts']['electron']['pass'], 126)
        self.assertEqual(r['counts']['packaged']['pass'], 135)
        self.assertEqual(r['commands']['native']['exit'], 101)
        self.assertEqual(e['build']['strictCodesign']['exit'], 0)
        self.assertFalse(e['build']['installed'])
        self.assertEqual(len(e['build']['sourceArchiveMatches']), 6)
        for p, digest in e['build']['sourceArchiveMatches'].items():
            self.assertEqual(hashlib.sha256(subprocess.check_output(['git', 'show', '023cc22:' + p], cwd=ROOT)).hexdigest(), digest)
        for item in e['screenshots']:
            self.assertTrue(item['visuallyReviewed'])
            data = (ROOT / item['path']).read_bytes()
            self.assertTrue(data.startswith(b'\x89PNG'))
            self.assertEqual(hashlib.sha256(data).hexdigest(), item['sha256'])
        self.assertFalse(any(e['protection'].values()))
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('成员已报告用量检查点', plan)
        for n in range(1, 7):
            self.assertIn(f'- [ ] P03.14.{n}', plan)
        self.assertIn('### 7.22', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())


class PiRpcSignalShutdownTests(unittest.TestCase):
    def test_candidate_preserves_partial_results_and_signal_before_eof(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/pi-rpc-signal-shutdown.json').read_text())
        self.assertEqual(e['observations']['finalStopCheckpoint']['passed'], 4)
        self.assertEqual(e['observations']['finalBashCheckpoint']['passed'], 1)
        self.assertTrue(e['regression']['next-core-final']['timedOut'])
        self.assertEqual(e['observations']['electron']['failed'], 2)
        self.assertEqual(e['finalRecheck']['core']['passed'], 265)
        self.assertEqual(e['finalRecheck']['packagedElectron']['passed'], 112)
        self.assertEqual(e['finalRecheck']['packagedElectron']['skipped'], 1)
        self.assertFalse(e['limits']['allTestsPassed'])
        self.assertFalse(e['limits']['fullCancellationVerified'])
        self.assertFalse(e['limits']['deployed'])
        self.assertFalse(e['build']['includesPiFixture'])
        self.assertEqual(e['build']['strictCodesignExit'], 0)
        source = (ROOT / 'packages/pi-adapter/index.mjs').read_text().split('export async function stopPiProcess(child) {', 1)[1].split('/** Run one real PI RPC task.', 1)[0]
        self.assertLess(source.index("child.kill('SIGTERM')"), source.index('child.stdin.end()'))
        self.assertLess(source.index('child.stdin.end()'), source.index("child.kill('SIGKILL')"))
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('PI RPC 关闭顺序修正候选', plan)
        self.assertIn('- [ ] PI RPC 取消清理剩余回归', plan)
        self.assertIn('中间完整核心仍重现bash残留', plan)


class M06CancellationHandoffTests(unittest.TestCase):
    def test_plan_preserves_historical_evidence_and_new_handoff_boundary(self):
        plan = (ROOT / 'PLAN.md').read_text()
        evidence = json.loads((ROOT / 'docs/evidence/desktop/m06-cancel-handoff.json').read_text())
        self.assertEqual(evidence['regression']['finalLease']['passed'], 24)
        self.assertEqual(evidence['regression']['finalNativeChild']['exit'], 0)
        self.assertFalse(evidence['limits']['allTestsPassed'])
        self.assertFalse(evidence['limits']['deployed'])
        self.assertFalse(evidence['build']['includesPiFixture'])
        self.assertIn('不覆盖E116历史', plan)
        self.assertIn('宽限只结束调用方', plan)
        self.assertIn('桌面锁仍保留到executor实际settle', plan)
        self.assertIn('- [ ] P06.3a', plan)
        self.assertIn('- [ ] P06.6', plan)
        source = (ROOT / 'packages/pi-runtime/desktop-queue.mjs').read_text()
        self.assertIn('execution.then(settled, settled)', source)
        self.assertIn('if (!execution || executionSettled) release()', source)


class M06ShotBridgeTests(unittest.TestCase):
    """E123：P06.5a 截图聊天可见受限桥（路径不进读取模型/DOM/IPC 响应）。"""

    def test_m06_shot_bridge_keeps_thumbnail_path_free_and_installation_pending(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/m06-shot-bridge.json').read_text())
        self.assertEqual(e['id'], 'E123')
        self.assertEqual(e['status'], 'candidate-verified')
        impl = e['implementation']
        for key in ['screenshotEventNoImageBytes', 'noPathInReadModel', 'noPathInIpcResponse',
                    'ipcBehindVerifyWorkbench']:
            self.assertTrue(impl[key], key)
        self.assertEqual(impl['readModelShotFieldsOnly'], ['height', 'id', 'width'])
        self.assertIn('realpath 必须位于会话截图根目录内', impl['restrictedShotReaderChecks'])
        self.assertIn('PNG 魔数 89504e470d0a1a0a', impl['restrictedShotReaderChecks'])
        self.assertIn('MOOS_FIXTURE_SHOT', impl['fixtureScenario'])
        self.assertFalse(impl['businessGoalAutomaticallyVerified'])
        package = e['package']
        self.assertEqual(package['version'], '0.1.44')
        self.assertEqual(package['bundleId'], 'dev.moos.agent.electron')
        self.assertTrue(package['strictDeepSignatureVerified'])
        self.assertFalse(package['includesPiFixture'])
        self.assertFalse(package['nativeInputOrScreenCaptureExecuted'])
        self.assertRegex(package['helperSha256'], r'^[0-9a-f]{64}$')
        self.assertTrue(package['clientEmbedded'])
        for check in e['checks'].values():
            self.assertEqual((check['failed'], check['exit'], check['skipped']), (0, 0, 0))
        gui = e['gui']
        self.assertTrue(gui['isolatedData'])
        self.assertTrue(gui['syntheticHelperOnly'])
        self.assertTrue(gui['noRealScreenCapture'])
        self.assertTrue(gui['report']['thumbnailRendered'])
        self.assertEqual(gui['report']['thumbnailNatural'], {'width': 768, 'height': 384})
        self.assertTrue(gui['report']['noPathInText'])
        self.assertTrue(gui['report']['noPathInDom'])
        self.assertEqual(gui['exit'], {'code': 0, 'signal': None, 'method': 'Page.close'})
        for key, value in e['limits'].items():
            if key != 'notes':
                self.assertFalse(value, key)
        for key in ['installed', 'productionAppExitedOrReplaced', 'productionUserDataModifiedForTests', 'migration']:
            self.assertFalse(e['deployment'][key], key)
        self.assertEqual(e['deployment']['productionVersion'], '0.1.41')
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('- [x] P06.5a', plan)
        self.assertIn('证据：E123', plan)
        for pending in ['P06.3a', 'P06.6']:
            self.assertIn('- [ ] ' + pending, plan)
        self.assertIn('| E123 |', plan)
        self.assertIn('MOOS_FIXTURE_SHOT', plan)


class ForkRestartRecoveryTests(unittest.TestCase):
    """E124：P03.13 会话恢复子项收尾（分支跨应用重启恢复 + 超限前缀窗口回归）。"""

    def test_fork_restart_recovery_evidence_and_plan_state(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/p03-fork-restart.json').read_text())
        self.assertEqual(e['id'], 'E124')
        self.assertIn('P03.13 会话恢复子项', e['task'])
        self.assertIn('分支应用重启恢复', e['task'])
        self.assertIn('超限前缀', e['task'])
        unit = e['unit']
        self.assertEqual(unit['totalAfter'], 7)
        self.assertEqual(unit['totalBefore'], 5)
        self.assertEqual(len(unit['added']), 2)
        gui = e['gui']
        self.assertTrue(gui['branchViewExcludesLaterTurn'])
        self.assertTrue(gui['branchViewShowsSelectedTurn'])
        self.assertEqual(gui['inheritedCardAfterBranch'], '执行过程 · 2 项操作 · 已完成')
        self.assertEqual(gui['inheritedCardAfterFullRestart'], '执行过程 · 2 项操作 · 已完成')
        self.assertTrue(gui['restartViewExcludesLaterTurn'])
        self.assertTrue(gui['noTasksOrEventsAddedByReopen'])
        self.assertEqual(gui['tasksAfterBranch'], gui['tasksAfterRestart'])
        self.assertEqual(gui['eventsAfterBranch'], gui['eventsAfterRestart'])
        self.assertTrue(gui['branchHasNoPiSessionUntilSubmit'])
        self.assertTrue(gui['parentHasPiSession'])
        self.assertGreaterEqual(gui['inheritedRefsPersistedInSqlite'], 1)
        self.assertEqual(gui['branchReopenMethod'], 'sidebar-row-click')
        self.assertEqual(gui['firstGracefulExit']['code'], 0)
        self.assertEqual(gui['secondGracefulExit']['code'], 0)
        self.assertIsNone(gui['firstGracefulExit']['signal'])
        self.assertIsNone(gui['secondGracefulExit']['signal'])
        self.assertFalse(e['scope']['productionDataTouched'])
        self.assertFalse(e['scope']['deploymentPerformed'])
        self.assertIn('0.1.41', e['scope']['productionStill'])
        # 超限行为如实记录为单元回归覆盖，未用真实 1600+ 事件会话实测
        self.assertTrue(any('未用真实 1600+ 事件会话实测' in item for item in e['limits']))
        regression = e['regression']
        self.assertEqual(regression['core'], '207/207 0 fail 0 skipped')
        self.assertEqual(regression['electron'], '108/108 0 fail 0 skipped（含本轮新增 2 项分支窗口回归）')
        self.assertEqual(regression['guiExit'], 0)
        self.assertEqual(regression['docs'], '98/98')
        evidence_dir = ROOT / e['evidence']['directory']
        if not (evidence_dir / 'report.json').exists():
            correction = json.loads((ROOT / 'docs/evidence/desktop/p03-fork-restart-reverification.json').read_text())
            self.assertTrue(correction['originalArtifactsUnavailable'])
            self.assertFalse(correction['productionChanged'])
            checks = correction['reverification']['report']['checks']
            for field in ('branchViewExcludesLaterTurn', 'branchViewShowsSelectedTurn', 'inheritedCardAfterRestart', 'restartViewExcludesLaterTurn'):
                self.assertTrue(checks[field])
            self.assertEqual(checks['tasksAfterBranch'], checks['tasksAfterRestart'])
            self.assertEqual(checks['eventsAfterBranch'], checks['eventsAfterRestart'])
            self.assertEqual(checks['firstExit']['code'], 0)
            self.assertEqual(checks['secondExit']['code'], 0)
        else:
            self.assertTrue((evidence_dir / 'restart-view.png').exists())
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('- [x] P03.13 会话恢复子项', plan)
        self.assertIn('证据：E124。', plan)
        self.assertIn('| E124 |', plan)
        # E113/E115/E114 安装状态更正与证据 deployment.installed=true 一致
        for name in ('p03-link-handling.json', 'p03-copy-image.json', 'p03-image-per-image-limit.json'):
            self.assertTrue(json.loads((ROOT / 'docs/evidence/desktop' / name).read_text())['deployment']['installed'], name)
        self.assertIn('已随 0.1.41（build-8lWx61）于 2026-11-11 12:44 经 E84 流程安装', plan)
        self.assertIn('linkFixInInstalled=true', plan)
        self.assertIn('copyImageFixInInstalled=true', plan)
        self.assertIn('perImageLimitInInstalled=true', plan)


class RepositoryDocsTests(unittest.TestCase):
    def test_requested_wechat_plugin_plan_keeps_source_history_and_acceptance_explicit(self):
        plan = (ROOT / 'PLAN.md').read_text()
        stage = plan.split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        guide = (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text()
        url = 'https://mp.weixin.qq.com/s/QMGPqxxe0m5g8BSzYDNpRw'
        for text in (stage, guide):
            for required in (url, '环境异常', '正文', '仓库', '许可证', '未实现' if text == guide else '客户端生成模式请求ID的钩子仍未接',
                             'PI', 'customTools', 'resourceLoader', 'P06.3a', 'P06.5a', 'P06.6',
                             '凭据', '停止', '正式', 'E84', '授权'):
                self.assertIn(required, text)
        tasks = re.findall(r'^- \[([ x])\] P03\.14\.(\d+) (.+)$', stage, re.MULTILINE)
        self.assertEqual([int(number) for _, number, _ in tasks], list(range(1, 7)))
        self.assertTrue(all(status == ' ' for status, _, _ in tasks))
        for _, number, text in tasks:
            self.assertTrue(all(int(ref) < int(number) for ref in re.findall(r'P03\.14\.(\d+)', text)))
        for term in ('测试与实际验收', '受阻原因', '解除条件', '同目录串行', '不停止 P06.5a'):
            self.assertIn(term, stage)
        for term in ('仅计划', '条件路线', '不自动执行安装脚本', '普通 Node/Cordis 插件代码',
                     '不是第三方插件已兼容的证明', '不绕过验证页', '不自动重放', '模拟和真实结果分开记录'):
            self.assertIn(term, guide)
        for path in re.findall(r'`((?:apps|packages|services)/[^`]+)`', guide):
            self.assertTrue((ROOT / path).is_file(), path)

    def test_agent_teams_source_review_and_mode_design_are_not_runtime_acceptance(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-source-review.json').read_text())
        self.assertEqual(evidence['status'], 'source-reviewed-design-only')
        self.assertEqual(evidence['upstream']['commit'], '4354b0f6a793b75c1904c0ee85eef4043a37c733')
        self.assertEqual(evidence['upstream']['license'], 'MIT')
        for digest in evidence['upstream']['sourceHashes'].values():
            self.assertRegex(digest, r'^[0-9a-f]{64}$')
        self.assertEqual(evidence['observations']['captainTools'], 14)
        self.assertEqual(evidence['observations']['memberTools'], 4)
        self.assertTrue(all(value is False for value in evidence['limits'].values()))
        self.assertTrue(evidence['proposed']['submissionSnapshotsMode'])
        self.assertTrue(evidence['proposed']['noNestedSchedulerDeadlock'])
        guide = (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text().split('## 7.', 1)[1]
        for term in ('commandUi.register', 'conversation.input.left', '团队协作 ×',
                     'approval: automatic', '快照', '自锁', '同目录', 'attempt',
                     '事件增量', '一队长＋两成员', '未实现', 'E84'):
            self.assertIn(term, guide)
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        self.assertIn('来源已识别', plan)
        self.assertIn('历史微信来源阻塞已解除', plan)
        self.assertNotIn('- [x] P03.14.', plan)

    def test_agent_teams_backend_checkpoint_keeps_mode_and_deployment_pending(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-pi-backend.json').read_text())
        self.assertEqual(e['status'], 'isolated-backend-candidate-not-exposed')
        self.assertTrue(all(value is False for value in e['limits'].values()))
        self.assertEqual(e['acceptance']['pass'], 9)
        self.assertIn('274/274', e['regression']['finalCoreSerial'])
        self.assertIn('exit101', e['regression']['native'])
        self.assertTrue((ROOT / e['implementation']['entry']).is_file())
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        for term in ('团队租约', '274/274', '全仓未全绿', '正式host路由', '模式快照', '未安装'):
            self.assertIn(term, plan)
        self.assertNotIn('- [x] P03.14.', plan)

    def test_agent_teams_host_route_keeps_sender_ui_and_installation_pending(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-host-route.json').read_text())
        self.assertEqual(e['status'], 'host-routed-mode-snapshot-candidate-no-ui')
        for key in ('hostDispatch', 'taskSubmissionTransaction', 'queuedModeImmutable', 'retryRetainsPersistedMode'):
            self.assertTrue(e['implementation'][key])
        self.assertFalse(e['implementation']['requestIdIsAuthorization'])
        self.assertEqual(e['acceptance']['pass'], 19)
        self.assertEqual(e['regression']['core']['pass'], 275)
        self.assertEqual(e['regression']['packaged']['pass'], 118)
        self.assertEqual(e['regression']['native']['exitCode'], 101)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertTrue(all(e['pending'].values()))
        self.assertTrue(all(value is False for value in e['protection'].values()))
        self.assertFalse(e['build']['includesPiFixture'])
        self.assertEqual(e['build']['strictCodesignExitCode'], 0)
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        self.assertIn('客户端生成模式请求ID的钩子仍未接', plan)
        self.assertNotIn('- [x] P03.14.', plan)
        guide = (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text()
        self.assertIn('7.6 Host路由与提交模式快照候选', guide)
        self.assertIn('不能充当外部副作用去重保证', guide)

    def test_agent_teams_client_checkpoint_separates_hidden_fixture_from_normal_gui(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-client-ui.json').read_text())
        self.assertEqual(e['status'], 'client-ui-isolated-local-model-candidate-not-installed')
        for key in ('clientSubmissionIdentityHook', 'menuAndRemovableTag', 'parentOwnedBoundedProgress'):
            self.assertTrue(e['implementation'][key])
        self.assertFalse(e['implementation']['newPollingTimers'])
        self.assertEqual(e['acceptance']['targeted']['pass'], 34)
        self.assertEqual(e['acceptance']['renderer']['status'], 'passed')
        self.assertTrue(all(e['acceptance']['renderer']['checks'].values()))
        self.assertIn('not normal', e['acceptance']['renderer']['scope'])
        self.assertEqual(e['regression']['defaultCore']['fail'], 1)
        self.assertEqual(e['regression']['coreFinalSerial']['pass'], 276)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertEqual(e['regression']['native']['exitCode'], 101)
        self.assertFalse(e['build']['includesPiFixture'])
        self.assertTrue(e['build']['turnAndTeamRuntimeMatchSource'])
        self.assertTrue(e['build']['stagedModeMethodsPresent'])
        self.assertTrue(all(e['pending'].values()))
        self.assertTrue(all(value is False for value in e['protection'].values()))
        self.assertTrue((ROOT / e['acceptance']['renderer']['script']).is_file())
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        for term in ('客户端隔离闭环候选', '客户端检查点', 'CDP', '未安装', '全仓未全绿'):
            self.assertIn(term, plan)
        self.assertNotIn('- [x] P03.14.', plan)
        self.assertIn('7.7 客户端发送身份', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_team_attempt_checkpoint_keeps_legacy_and_acceptance_limits_explicit(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-attempt-lifecycle.json').read_text())
        self.assertEqual(e['status'], 'isolated-attempt-lifecycle-candidate-not-installed')
        self.assertEqual(e['implementation']['nodeAttemptsPerParent'], 1)
        self.assertTrue(e['implementation']['matchingDoneBeforeTerminal'])
        self.assertFalse(e['implementation']['nodeRecovery'])
        self.assertTrue(e['implementation']['legacyUncorrelatedTerminalIgnored'])
        for name in ('success', 'blocked', 'stop'):
            self.assertEqual(e['acceptance'][name]['status'], 'passed')
            self.assertTrue(all(e['acceptance'][name]['checks'].values()))
            self.assertFalse(e['acceptance'][name]['normalGUI'])
            self.assertFalse(e['acceptance'][name]['externalModel'])
            self.assertFalse(e['acceptance'][name]['productionTouched'])
        self.assertTrue(e['acceptance']['stop']['checks']['explicitStopCancels'])
        self.assertTrue(e['acceptance']['blocked']['checks']['noFalseDeliveryOrDownstream'])
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertEqual(e['regression']['coreFinal']['pass'], 276)
        self.assertEqual(e['regression']['coreFinal']['fail'], 0)
        self.assertEqual(e['regression']['coreOverlappingQA']['fail'], 1)
        self.assertFalse(e['build']['installed'])
        self.assertTrue(e['build']['sourceMatches'])
        self.assertTrue(all(e['pending'].values()))
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        self.assertIn('轮次关联与异常链路检查点', plan)
        self.assertNotIn('- [x] P03.14.', plan)
        self.assertIn('7.8 节点轮次关联', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_team_retry_acceptance_keeps_composer_and_saved_mode_distinct(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-retry-ui.json').read_text())
        self.assertEqual(e['status'], 'isolated-retry-ui-acceptance-not-installed')
        report = e['acceptance']['retry']
        self.assertEqual(report['status'], 'passed')
        for key in ('retryRetainsModeAndGoal', 'freshParentAndRoleContexts',
                    'artifactInspectedNotRewritten', 'ordinaryAfterClear'):
            self.assertTrue(report['checks'][key])
        self.assertTrue(all(report['checks'].values()))
        for key in ('normalGUI', 'externalModel', 'productionTouched'):
            self.assertFalse(report[key])
        self.assertTrue(e['build']['reusedExistingCandidate'])
        self.assertFalse(e['build']['installed'])
        self.assertFalse(e['runtimeModified'])
        self.assertFalse(e['nodeRecovery'])
        self.assertFalse(e['exactlyOnceSideEffects'])
        self.assertEqual(e['regression']['counts']['core']['pass'], 276)
        self.assertEqual(e['regression']['counts']['core']['fail'], 0)
        self.assertEqual(e['regression']['counts']['packaged']['skipped'], 1)
        self.assertEqual(len(e['historicalFailures']), 2)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertTrue(all(e['pending'].values()))
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        self.assertIn('显式重试隔离检查点', plan)
        self.assertNotIn('- [x] P03.14.', plan)
        self.assertIn('7.9 显式重试', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_active_team_reload_keeps_original_work_and_stop_without_replay_claim(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-active-reload.json').read_text())
        self.assertEqual(e['status'], 'isolated-active-team-renderer-reload-acceptance-not-installed')
        self.assertFalse(e['runtimeModified'])
        self.assertEqual(e['implementation']['allowedScenarios'], ['stop', 'shell-stop'])
        self.assertTrue(e['implementation']['guardBeforeCopy'])
        for path, digest in e['implementation']['sourceSha256'].items():
            self.assertEqual(hashlib.sha256(subprocess.check_output(['git', 'show', 'f50851a:' + path], cwd=ROOT)).hexdigest(), digest)
        for name, events in [('stop', 11), ('shell-stop', 13)]:
            a = e['acceptance'][name]
            self.assertEqual(a['command']['exit'], 0)
            self.assertEqual(a['env']['MOOS_QA_ACTIVE_RELOAD'], '1')
            self.assertEqual(hashlib.sha256((ROOT / a['path']).read_bytes()).hexdigest(), a['sha256'])
            r = a['report']
            self.assertEqual(r['status'], 'passed')
            self.assertEqual(r['shutdown']['exitCode'], 0)
            self.assertTrue(all(r['checks'].values()))
            state = r['activeReload']
            self.assertEqual(state['observationMs'], 1000)
            self.assertEqual(state['taskCount'], 1)
            self.assertEqual(state['eventCount'], events)
            self.assertEqual(state['modelRequestsBefore'], 3)
            self.assertEqual(state['modelRequestsAfter'], 3)
            self.assertTrue(state['tasksAndEventsEqual'])
            self.assertFalse(state['appRelaunched'])
        self.assertEqual(len(e['preservedFailures']), 5)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertEqual(e['regression']['counts']['core']['pass'], 284)
        self.assertEqual(e['regression']['commands']['native']['exit'], 101)
        for shot in e['screenshots']:
            content = (ROOT / shot['path']).read_bytes()
            self.assertTrue(content.startswith(b'\x89PNG'))
            self.assertEqual(hashlib.sha256(content).hexdigest(), shot['sha256'])
        self.assertFalse(e['protection']['productionTouched'])
        self.assertIn('7.21 执行中团队', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_settled_team_history_reload_does_not_replay_or_claim_cold_recovery(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-history-reload.json').read_text())
        self.assertEqual(e['status'], 'isolated-settled-team-history-reload-acceptance-not-installed')
        self.assertFalse(e['runtimeModified'])
        self.assertEqual(e['implementation']['allowedScenarios'], ['success', 'blocked'])
        self.assertEqual(e['implementation']['observationMs'], 1000)
        self.assertTrue(e['implementation']['guardBeforeCopy'])
        for path, digest in e['implementation']['sourceSha256'].items():
            content = subprocess.check_output(['git', 'show', '3850730:' + path], cwd=ROOT)
            self.assertEqual(hashlib.sha256(content).hexdigest(), digest)
        for name, requests, events in [('success', 9, 37), ('blocked', 8, 33)]:
            item = e['acceptance'][name]
            self.assertEqual(hashlib.sha256((ROOT / item['path']).read_bytes()).hexdigest(), item['sha256'])
            r = item['report']
            self.assertEqual(item['env']['MOOS_QA_HISTORY_RELOAD'], '1')
            self.assertEqual(item['command']['exit'], 0)
            self.assertEqual(r['status'], 'passed')
            self.assertTrue(all(r['checks'].values()))
            self.assertEqual(r['shutdown']['exitCode'], 0)
            h = r['historyReload']
            self.assertEqual((h['taskCount'], h['eventCount']), (2, events))
            self.assertEqual(h['modelRequestsBefore'], requests)
            self.assertEqual(h['modelRequestsAfter'], requests)
            self.assertTrue(h['projectionEqual'] and h['tasksAndEventsEqual'])
            self.assertFalse(h['appRelaunched'])
            self.assertFalse(any(r[key] for key in ['productionTouched', 'normalGUI', 'externalModel']))
            for shot in e['screenshots'][name]:
                content = (ROOT / shot['path']).read_bytes()
                self.assertTrue(content.startswith(b'\x89PNG'))
                self.assertEqual(hashlib.sha256(content).hexdigest(), shot['sha256'])
                self.assertEqual(shot['encoding'], 'PNG')
                self.assertTrue(shot['visuallyReviewed'])
        self.assertTrue(e['build']['reused'])
        self.assertFalse(e['build']['installed'] or e['build']['rebuilt'])
        self.assertEqual(e['build']['strictCodesign']['exit'], 0)
        self.assertEqual(len(e['build']['sourceArchiveMatches']), 6)
        for name, passed in [('targeted', 25), ('core', 283), ('electron', 123), ('packaged', 132)]:
            self.assertEqual(e['regression']['counts'][name]['pass'], passed)
            self.assertEqual(e['regression']['counts'][name]['fail'], 0)
        failure = e['regression']['coreDefault']
        self.assertEqual(failure['command']['exit'], 1)
        self.assertEqual(failure['failed'], 1)
        self.assertFalse(failure['rootCauseRepaired'] or failure['guardChanged'])
        self.assertEqual(hashlib.sha256((ROOT / failure['log']).read_bytes()).hexdigest(), failure['sha256'])
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertEqual(e['regression']['commands']['native']['exit'], 101)
        self.assertFalse(any(e['protection'].values()))
        self.assertTrue(any('not full cold restart' in x for x in e['limits']))
        self.assertTrue(any('partly covered' in x for x in e['limits']))
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        self.assertIn('历史团队刷新恢复检查点', plan)
        self.assertNotIn('- [x] P03.14.', plan)
        self.assertIn('7.20 已结束团队', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_member_file_index_is_owned_event_navigation_not_arbitrary_file_access(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-member-files.json').read_text())
        self.assertEqual(e['status'], 'isolated-member-file-event-index-candidate-not-installed')
        self.assertEqual(e['implementation']['toolNames'], ['write', 'edit'])
        self.assertEqual(e['implementation']['maxPathsPerNode'], 12)
        self.assertEqual(e['implementation']['maxToolEvents'], 400)
        self.assertEqual(e['implementation']['maxTeamStates'], 128)
        self.assertTrue(e['runtimeModified'])
        self.assertFalse(e['build']['installed'])
        self.assertFalse(e['build']['runtime']['includesPiFixture'])
        self.assertEqual(e['build']['strictCodesign']['exit'], 0)
        self.assertTrue(e['build']['sourceArchiveMatched'])
        self.assertEqual(e['regression']['counts']['targeted']['pass'], 24)
        self.assertEqual(e['regression']['counts']['core']['pass'], 282)
        self.assertEqual(e['regression']['counts']['electron']['pass'], 123)
        self.assertEqual(e['regression']['counts']['packaged']['pass'], 132)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertEqual(e['regression']['commands']['native']['exit'], 101)
        self.assertTrue(e['acceptance']['success']['checks']['memberFileIndexNavigation'])
        for name in ['retry', 'stop-retry', 'interrupt-retry']:
            self.assertTrue(e['acceptance'][name]['checks']['retriedReadOnlyMemberHasNoInventedFiles'])
        self.assertEqual(len(e['acceptance']), 8)
        for report in e['acceptance'].values():
            self.assertEqual(report['status'], 'passed')
            self.assertEqual(report['shutdown']['exitCode'], 0)
            self.assertFalse(report['productionTouched'])
            self.assertFalse(report['normalGUI'])
            self.assertFalse(report['externalModel'])
            path = ROOT / report['path']
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), report['sha256'])
        self.assertEqual(len(e['preservedFailures']), 6)
        self.assertEqual(sum(item['name'] == 'core' for item in e['preservedFailures']), 2)
        for item in e['preservedFailures']:
            self.assertEqual(item['command']['exit'], 1)
            self.assertFalse(item['rootCauseConfirmed'])
            self.assertFalse(item['guardChanged'])
            self.assertEqual(hashlib.sha256((ROOT / item['log']).read_bytes()).hexdigest(), item['sha256'])
        # Historical runtime/QA acceptance is checked at its evidence commit;
        # later increments must not rewrite accepted hashes.
        for path, digest in e['implementation']['sourceSha256'].items():
            content = subprocess.check_output(['git', 'show', '5b9bf8e:' + path], cwd=ROOT)
            self.assertEqual(hashlib.sha256(content).hexdigest(), digest)
        for item in e['screenshots'].values():
            self.assertEqual(item['encoding'], 'PNG')
            self.assertTrue(item['visuallyReviewed'])
            self.assertTrue((ROOT / item['path']).read_bytes().startswith(b'\x89PNG'))
        source = (ROOT / 'apps/electron/plugin/client.js').read_text()
        self.assertIn('data-moos-team-file', source)
        self.assertIn('不代表当前文件仍存在或验收通过', source)
        self.assertIn('命令产物不在此推断', source)
        self.assertIn("closest('[data-moos-pi-process]')", source)
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('成员文件索引检查点', plan)
        for number in range(1, 7):
            self.assertIn(f'- [ ] P03.14.{number}', plan)
        for value in e['protection'].values():
            self.assertFalse(value)

    def test_team_member_details_are_structured_and_keep_unverified_gates_pending(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-member-details.json').read_text())
        self.assertEqual(e['status'], 'isolated-member-details-candidate-not-installed')
        impl = e['implementation']
        for key in ('structuredReceipts', 'attemptCorrelated', 'legacyUnknownNotInvented',
                    'transitiveDependencyBlockers'):
            self.assertTrue(impl[key])
        for key in ('rawMemberProseExposed', 'rawVerdictProseExposed', 'privateReasoningExposed',
                    'newPolling', 'memberMessagePanelComplete', 'semanticGoalProof'):
            self.assertFalse(impl[key])
        self.assertEqual((impl['receiptVersion'], impl['countsCap'], impl['maxNodes'], impl['maxEvents']),
                         (1, 10000, 6, 128))
        self.assertEqual(set(impl['codes']), {'member_finished', 'verified', 'rejected',
                                            'missing_verdict', 'tool_failure'})
        for name, report in e['acceptance'].items():
            self.assertEqual(report['status'], 'passed')
            self.assertTrue(all(report['checks'].values()))
            for key in ('normalGUI', 'externalModel', 'productionTouched'):
                self.assertFalse(report[key])
            self.assertEqual(report['command']['exit'], 0)
            self.assertRegex(report['reportSha256'], r'^[0-9a-f]{64}$')
            self.assertTrue(report['checks']['noInventedStoppedReceipt'] if name == 'stop'
                            else report['checks']['readableMemberLayout'])
        self.assertTrue(e['acceptance']['blocked']['checks']['downstreamBlockerDetails'])
        self.assertFalse(e['build']['installed'])
        self.assertTrue(e['build']['sourceMatches'])
        self.assertTrue(e['build']['clientArchiveSourceMatches'])
        self.assertFalse(e['build']['includesPiFixture'])
        self.assertEqual(e['build']['strictCodesign']['exit'], 0)
        for name, expected in (('targeted', 31), ('core', 277), ('electron', 117), ('packaged', 126)):
            self.assertEqual(e['regression']['counts'][name]['pass'], expected)
            self.assertEqual(e['regression']['counts'][name]['fail'], 0)
        self.assertEqual(e['regression']['counts']['packaged']['skipped'], 1)
        self.assertEqual(e['regression']['commands']['native']['exit'], 101)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertEqual(len(e['historicalObservations']), 2)
        self.assertFalse(e['historicalObservations'][1]['visualAccepted'])
        self.assertTrue(all(e['pending'].values()))
        self.assertFalse(any(e['protection'].values()))
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        self.assertIn('成员结果凭据与依赖阻塞检查点', plan)
        self.assertNotIn('- [x] P03.14.', plan)
        self.assertIn('7.10 成员结果凭据', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_team_attachment_queue_acceptance_keeps_native_and_network_gates_pending(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-attachment-queue.json').read_text())
        self.assertEqual(e['status'], 'isolated-file-upload-queue-acceptance-not-installed')
        self.assertFalse(e['runtimeModified'])
        case = e['case']
        for key in ('browserFiles', 'actualUploadAndReceiptServices', 'largeBytesPreserved',
                    'captainAndImplementerActuallyReadUpload', 'verifierActuallyReadArtifact',
                    'queuedTaskContainsOwnAttachment', 'noClaimOfAtomicUploadRollback'):
            self.assertTrue(case[key])
        self.assertFalse(case['localPathMentionShortcutUsed'])
        self.assertEqual((case['textInlineBytes'], case['largeFileBytes'], case['queuedTextBytes']),
                         (17, 154016, 20))
        self.assertGreater(case['largeFileBytes'], case['largeFileBudgetBytes'])
        self.assertEqual((case['overLimitFiles'], case['allowedFiles']), (9, 8))
        self.assertEqual(case['modelRequestsOnRejectedSubmission'], 0)
        self.assertEqual(case['piTasksOnRejectedSubmission'], 0)
        self.assertEqual(case['queueModes'], ['team', 'ordinary'])
        self.assertEqual(case['futureComposerMode'], 'team')
        self.assertEqual(case['terminalStatuses'], ['succeeded', 'succeeded'])
        self.assertEqual(set(e['acceptance']), {'attachments', 'success', 'blocked', 'stop', 'retry'})
        for report in e['acceptance'].values():
            self.assertEqual(report['status'], 'passed')
            self.assertEqual(report['command']['exit'], 0)
            self.assertTrue(all(report['checks'].values()))
            self.assertRegex(report['reportSha256'], r'^[0-9a-f]{64}$')
            for key in ('normalGUI', 'externalModel', 'productionTouched'):
                self.assertFalse(report[key])
        attachment = e['acceptance']['attachments']
        self.assertEqual(attachment['requests'], 11)
        for key in ('attachmentAdmissionFailureNoTask', 'actualUploadsAndQueueAdmission',
                    'uploadBytesAndCaptainMemberReads', 'queuedModeImmutableAfterFutureSelection'):
            self.assertTrue(attachment['checks'][key])
        self.assertTrue(e['build']['reusedExistingCandidate'])
        for key in ('rebuilt', 'installed', 'includesPiFixture'):
            self.assertFalse(e['build'][key])
        self.assertTrue(e['build']['sourceMatches'])
        self.assertTrue(e['build']['clientArchiveSourceMatches'])
        self.assertEqual(e['build']['strictCodesign']['exit'], 0)
        for name, passed in (('targeted', 11), ('core', 277), ('electron', 117), ('packaged', 126)):
            self.assertEqual(e['regression']['counts'][name]['pass'], passed)
            self.assertEqual(e['regression']['counts'][name]['fail'], 0)
        self.assertEqual(e['regression']['commands']['native']['exit'], 101)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertTrue(all(e['pending'].values()))
        self.assertFalse(any(e['protection'].values()))
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        self.assertIn('文件附件与排队检查点', plan)
        self.assertNotIn('- [x] P03.14.', plan)
        self.assertIn('7.11 文件附件与排队', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_team_stopped_retry_preserves_cancelled_parent_and_is_not_node_recovery(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-stopped-retry.json').read_text())
        self.assertEqual(e['status'], 'isolated-stopped-retry-acceptance-not-installed')
        for key in ('runtimeModified', 'nodeRecovery', 'exactlyOnceSideEffects'):
            self.assertFalse(e[key])
        case = e['case']
        self.assertEqual(case['modes'], ['team', 'team', 'ordinary'])
        self.assertEqual(case['statuses'], ['cancelled', 'succeeded', 'succeeded'])
        self.assertEqual(case['persistedRoleHistories'], 5)
        for key in ('writeBeforeStop', 'actualModelConnectionClosed', 'artifactReadBeforeRetry',
                    'oldTaskEventsUnchanged', 'freshParentAndAttempts', 'noAutomaticReplayObserved',
                    'retryInspectsWithoutRewriting', 'ordinaryComposerUnchanged'):
            self.assertTrue(case[key])
        self.assertEqual(set(e['acceptance']), {'stop-retry', 'attachments', 'success', 'blocked', 'stop', 'retry'})
        for report in e['acceptance'].values():
            self.assertEqual(report['status'], 'passed')
            self.assertEqual(report['command']['exit'], 0)
            self.assertTrue(all(report['checks'].values()))
            for key in ('normalGUI', 'externalModel', 'productionTouched'):
                self.assertFalse(report[key])
            self.assertRegex(report['reportSha256'], r'^[0-9a-f]{64}$')
        report = e['acceptance']['stop-retry']
        self.assertEqual(report['requests'], 14)
        for key in ('stoppedPartialArtifactNoAutoReplay', 'stoppedTaskHistoryUnchanged',
                    'retryRetainsModeAndGoal', 'freshParentAndRoleContexts', 'artifactInspectedNotRewritten'):
            self.assertTrue(report['checks'][key])
        self.assertTrue(e['build']['reusedExistingCandidate'])
        self.assertTrue(e['build']['sourceMatches'])
        self.assertTrue(e['build']['clientArchiveSourceMatches'])
        self.assertFalse(e['build']['installed'])
        self.assertFalse(e['build']['includesPiFixture'])
        self.assertEqual(e['build']['strictCodesign']['exit'], 0)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertEqual(e['regression']['commands']['native']['exit'], 101)
        self.assertTrue(all(e['pending'].values()))
        self.assertFalse(any(e['protection'].values()))
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        self.assertIn('停止后显式重试检查点', plan)
        self.assertNotIn('- [x] P03.14.', plan)
        self.assertIn('7.12 停止后的显式重试', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_team_interrupted_retry_preserves_event_prefix_and_never_replays_on_startup(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-interrupted-retry.json').read_text())
        self.assertEqual(e['status'], 'isolated-interrupted-retry-acceptance-not-installed')
        for key in ('runtimeModified', 'nodeRecovery', 'exactlyOnceSideEffects'):
            self.assertFalse(e[key])
        case = e['case']
        self.assertEqual(case['modes'], ['team', 'team', 'ordinary'])
        self.assertEqual(case['statuses'], ['interrupted', 'succeeded', 'succeeded'])
        self.assertEqual(case['persistedRoleHistories'], 5)
        for key in ('writeBeforeFault', 'coldTaskStillRunning', 'startupAddsOnlyInterruptedEvent', 'oldEventPrefixPreserved', 'actualModelConnectionClosed', 'artifactReadBeforeRetry',
                    'oldTaskEventsUnchanged', 'freshParentAndAttempts', 'noAutomaticReplayObserved',
                    'retryInspectsWithoutRewriting', 'ordinaryComposerUnchanged'):
            self.assertTrue(case[key])
        self.assertEqual(set(e['acceptance']), {'interrupt-retry', 'stop-retry', 'attachments', 'success', 'blocked', 'stop', 'retry'})
        for report in e['acceptance'].values():
            self.assertEqual(report['status'], 'passed')
            self.assertEqual(report['command']['exit'], 0)
            self.assertTrue(all(report['checks'].values()))
            for key in ('normalGUI', 'externalModel', 'productionTouched'):
                self.assertFalse(report[key])
            self.assertRegex(report['reportSha256'], r'^[0-9a-f]{64}$')
        report = e['acceptance']['interrupt-retry']
        self.assertEqual(report['requests'], 14)
        for key in ('abruptOwnedQAFaultAndColdRunning', 'restartMarksInterruptedWithoutReplay', 'restartPreservesEventPrefixAndArtifact', 'stoppedPartialArtifactNoAutoReplay', 'stoppedTaskHistoryUnchanged',
                    'retryRetainsModeAndGoal', 'freshParentAndRoleContexts', 'artifactInspectedNotRewritten'):
            self.assertTrue(report['checks'][key])
        self.assertTrue(e['build']['reusedExistingCandidate'])
        self.assertTrue(e['build']['sourceMatches'])
        self.assertTrue(e['build']['clientArchiveSourceMatches'])
        self.assertFalse(e['build']['installed'])
        self.assertFalse(e['build']['includesPiFixture'])
        self.assertEqual(e['build']['strictCodesign']['exit'], 0)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertEqual(e['regression']['commands']['native']['exit'], 101)
        self.assertTrue(all(e['pending'].values()))
        self.assertFalse(any(e['protection'].values()))
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        self.assertIn('中断重启后显式重试检查点', plan)
        self.assertNotIn('- [x] P03.14.', plan)
        self.assertIn('7.13 中断重启后的显式重试', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_team_shell_stop_requires_actual_owned_process_exit_not_only_model_abort(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-shell-stop.json').read_text())
        self.assertEqual(e['status'], 'isolated-active-shell-stop-acceptance-not-installed')
        self.assertFalse(e['runtimeModified'])
        case = e['case']
        self.assertEqual(case['modes'], ['team', 'ordinary'])
        self.assertEqual(case['statuses'], ['cancelled', 'succeeded'])
        for key in ('actualBashToolStart', 'shellAndChildRunningBeforeStop', 'childParentRelationChecked',
                    'ancestorIsExactQAInstance', 'bothPidsGoneAfterUIStop', 'noDirectTestKillOfToolProcesses',
                    'preStopArtifactPreserved', 'noLateWriteObserved', 'noVerifierOrSummary', 'nextOrdinarySucceeds'):
            self.assertTrue(case[key])
        self.assertEqual(case['childSleepSeconds'], 120)
        self.assertEqual(case['postStopObservationMs'], 1000)
        self.assertEqual(set(e['acceptance']), {'shell-stop', 'interrupt-retry', 'stop-retry', 'attachments', 'success', 'blocked', 'stop', 'retry'})
        for report in e['acceptance'].values():
            self.assertEqual(report['status'], 'passed')
            self.assertEqual(report['command']['exit'], 0)
            self.assertTrue(all(report['checks'].values()))
            for key in ('productionTouched', 'normalGUI', 'externalModel'):
                self.assertFalse(report[key])
            self.assertRegex(report['reportSha256'], r'^[0-9a-f]{64}$')
        report = e['acceptance']['shell-stop']
        self.assertEqual(report['requests'], 4)
        for key in ('actualOwnedShellAndChildRunning', 'shellAndChildExitedAfterStop', 'noPostStopShellWrite',
                    'noInventedStoppedReceipt', 'explicitStopCancels', 'ordinaryAfterClear'):
            self.assertTrue(report['checks'][key])
        for key in ('sourceMatches', 'clientArchiveSourceMatches', 'reusedExistingCandidate'):
            self.assertTrue(e['build'][key])
        self.assertFalse(e['build']['installed'])
        self.assertFalse(e['build']['includesPiFixture'])
        self.assertEqual(e['build']['strictCodesign']['exit'], 0)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertEqual(e['regression']['commands']['native']['exit'], 101)
        self.assertTrue(all(e['pending'].values()))
        self.assertFalse(any(e['protection'].values()))
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        self.assertIn('活跃shell停止检查点', plan)
        self.assertNotIn('- [x] P03.14.', plan)
        self.assertIn('7.14 活跃 shell 与子进程停止', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_team_stop_isolation_keeps_other_project_live_through_actual_host(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-stop-isolation.json').read_text())
        self.assertEqual(e['status'], 'isolated-cross-project-team-stop-acceptance-not-installed')
        self.assertFalse(e['runtimeModified'])
        self.assertEqual(e['case']['modes'], ['team', 'team', 'ordinary'])
        self.assertEqual(e['case']['statuses'], ['cancelled', 'succeeded', 'succeeded'])
        for run in e['hostAcceptance'].values():
            self.assertEqual(run['command']['exit'], 0)
            self.assertEqual(run['requests'], 12)
            self.assertEqual(len(run['checks']), 8)
            self.assertTrue(all(run['checks'].values()))
            for key in ('normalGUI', 'externalModel', 'productionTouched'):
                self.assertFalse(run[key])
            self.assertEqual(run['postAbortObservationMs'], 1000)
            self.assertEqual(run['childSleepSeconds'], 120)
            self.assertRegex(run['logSha256'], r'^[0-9a-f]{64}$')
        self.assertFalse(e['hostAcceptance']['source']['packagedRuntime'])
        self.assertTrue(e['hostAcceptance']['packaged']['packagedRuntime'])
        self.assertEqual(len(e['preservedFailures']), 1)
        failure = e['preservedFailures'][0]
        self.assertTrue(failure['businessChecksAllTrue'])
        self.assertEqual(failure['firstCommand']['exit'], 1)
        self.assertEqual(failure['unchangedSerialRerun']['exit'], 0)
        self.assertFalse(failure['rootCauseConfirmed'])
        self.assertFalse(failure['exitGuardChanged'])
        self.assertEqual(len(e['rendererRegression']), 8)
        for report in e['rendererRegression'].values():
            self.assertEqual(report['status'], 'passed')
            self.assertEqual(report['command']['exit'], 0)
            self.assertTrue(all(report['checks'].values()))
        self.assertTrue(e['build']['sourceMatches'])
        self.assertTrue(e['build']['clientArchiveSourceMatches'])
        self.assertFalse(e['build']['installed'])
        self.assertFalse(e['build']['includesPiFixture'])
        self.assertEqual(e['build']['strictCodesign']['exit'], 0)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertEqual(e['regression']['commands']['native']['exit'], 101)
        self.assertTrue(all(e['pending'].values()))
        self.assertFalse(any(e['protection'].values()))
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        self.assertIn('跨项目团队停止隔离检查点', plan)
        self.assertNotIn('- [x] P03.14.', plan)
        self.assertIn('7.15 跨项目团队停止隔离', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_dual_shell_isolation_preserves_original_other_project_processes(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-dual-shell-isolation.json').read_text())
        self.assertEqual(e['status'], 'isolated-cross-project-active-shell-survival-not-installed')
        self.assertFalse(e['runtimeModified'])
        self.assertEqual(e['case']['modes'], ['team', 'team', 'ordinary'])
        self.assertEqual(e['case']['statuses'], ['cancelled', 'succeeded', 'succeeded'])
        for run in e['hostAcceptance'].values():
            self.assertEqual(run['command']['exit'], 0)
            self.assertEqual(run['requests'], 12)
            self.assertEqual(len(run['checks']), 11)
            self.assertTrue(all(run['checks'].values()))
            for key in ('bActualOwnedShellAndChildRunning', 'bOriginalProcessesSurviveAStop',
                        'bToolAndEventsUnaffected', 'bNaturalExitAfterDataRelease'):
                self.assertTrue(run['checks'][key])
            self.assertEqual(run['otherProjectActivity'], 'actual bash and direct cat FIFO reader')
            self.assertEqual(run['postAbortObservationMs'], 1000)
            for key in ('normalGUI', 'externalModel', 'productionTouched'):
                self.assertFalse(run[key])
            self.assertRegex(run['logSha256'], r'^[0-9a-f]{64}$')
        self.assertFalse(e['hostAcceptance']['source']['packagedRuntime'])
        self.assertTrue(e['hostAcceptance']['packaged']['packagedRuntime'])
        self.assertIn('O_WRONLY|O_NONBLOCK', e['case']['release'])
        self.assertIn('module parse failed', e['scriptFailure']['execution'])
        self.assertEqual({f['scenario'] for f in e['preservedFailures']},
                         {'shell-stop', 'stop-retry', 'attachments'})
        for failure in e['preservedFailures']:
            self.assertTrue(failure['businessChecksAllTrue'])
            self.assertEqual(failure['firstCommand']['exit'], 1)
            self.assertEqual(failure['unchangedSerialRerun']['exit'], 0)
            self.assertFalse(failure['rootCauseConfirmed'])
            self.assertFalse(failure['exitGuardChanged'])
        self.assertEqual(len(e['rendererRegression']), 8)
        for report in e['rendererRegression'].values():
            self.assertEqual(report['command']['exit'], 0)
            self.assertEqual(report['status'], 'passed')
            self.assertTrue(all(report['checks'].values()))
        for key in ('sourceMatches', 'clientArchiveSourceMatches', 'reusedExistingCandidate'):
            self.assertTrue(e['build'][key])
        for key in ('rebuilt', 'installed', 'includesPiFixture'):
            self.assertFalse(e['build'][key])
        self.assertEqual(e['build']['strictCodesign']['exit'], 0)
        self.assertEqual(e['regression']['commands']['native']['exit'], 101)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertTrue(all(e['pending'].values()))
        self.assertFalse(any(e['protection'].values()))
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        self.assertIn('双项目活跃shell停止隔离检查点', plan)
        self.assertNotIn('- [x] P03.14.', plan)
        self.assertIn('7.16 双项目活跃 shell 停止隔离',
                      (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_qa_shutdown_diagnostics_keep_strict_exit_and_unknown_root_cause(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-qa-shutdown.json').read_text())
        self.assertEqual(e['status'], 'qa-shutdown-instrumentation-timeout-not-reproduced')
        self.assertFalse(e['runtimeModified'])
        self.assertTrue(e['instrumentation']['normalExitRequired'])
        self.assertEqual(e['instrumentation']['exitWindowMs'], 10000)
        self.assertFalse(e['instrumentation']['exitGuardChanged'])
        self.assertEqual(e['instrumentation']['fields'], ['event', 'at'])
        self.assertEqual(len(e['acceptance']), 8)
        for report in e['acceptance'].values():
            self.assertEqual(report['status'], 'passed')
            self.assertEqual(report['command']['exit'], 0)
            self.assertTrue(all(report['checks'].values()))
            self.assertEqual(report['shutdown']['exitCode'], 0)
            self.assertGreaterEqual(report['hostStopMs'], 0)
            events = [x['event'] for x in report['shutdown']['events']]
            self.assertLess(events.index('host-stop-start'), events.index('host-stop-settled'))
            self.assertLess(events.index('host-stop-settled'), events.index('quit'))
            self.assertRegex(report['reportSha256'], r'^[0-9a-f]{64}$')
            self.assertFalse(report['productionTouched'])
            self.assertFalse(report['normalGUI'])
            self.assertFalse(report['externalModel'])
        self.assertFalse(any(e['diagnosis'][key] for key in
                             ['timeoutReproduced', 'rootCauseConfirmed', 'rootCauseRepaired']))
        self.assertFalse(any(e['protection'].values()))
        self.assertEqual(e['regression']['commands']['native']['exit'], 101)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        failure = e['preservedFailures'][0]
        self.assertEqual(failure['firstCommand']['exit'], 1)
        self.assertEqual(failure['unchangedSerialRerun']['exit'], 0)
        self.assertFalse(failure['rootCauseConfirmed'])
        self.assertFalse(failure['desktopSafeguardsChanged'])
        self.assertEqual(e['build']['strictCodesign']['exit'], 0)
        self.assertTrue(e['build']['sourceMatches'])
        self.assertFalse(e['build']['installed'])
        plan = (ROOT / 'PLAN.md').read_text().split('## P03.14｜', 1)[1].split('\n## ', 1)[0]
        self.assertIn('QA退出诊断检查点', plan)
        self.assertNotIn('- [x] P03.14.', plan)
        self.assertIn('7.17 QA退出时间线', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_qa_quit_failure_preserves_bounded_process_snapshot_before_cleanup(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-qa-quit-process.json').read_text())
        self.assertEqual(e['status'], 'isolated-qa-quit-failure-process-diagnostics-not-installed')
        self.assertFalse(e['runtimeModified'])
        self.assertEqual(e['implementation']['processFields'], ['pid', 'ppid', 'state'])
        self.assertEqual(e['implementation']['maxRows'], 128)
        self.assertEqual(e['implementation']['snapshotTimeoutMs'], 1500)
        self.assertEqual(e['implementation']['exitWindowMs'], 10000)
        self.assertTrue(e['implementation']['normalExitRequired'])
        self.assertFalse(e['implementation']['exitGuardChanged'])
        injected = e['injectedAcceptance']
        self.assertEqual(injected['expectedCommandExit'], 1)
        r = injected['report']
        self.assertEqual(r['status'], 'failed')
        self.assertTrue(all(r['checks'].values()))
        self.assertEqual(r['requests'], 9)
        self.assertTrue(r['shutdown']['injectedQuitBlock'])
        self.assertIsNone(r['shutdown']['exitCode'])
        events = [event['event'] for event in r['shutdown']['events']]
        self.assertIn('host-stop-settled', events)
        self.assertNotIn('quit', events)
        self.assertEqual(r['shutdown']['failureProcesses']['status'], 'observed')
        self.assertEqual(len(r['shutdown']['failureProcesses']['processes']), 3)
        self.assertEqual(len(e['normalAcceptance']), 8)
        for r in [injected['report'], *e['normalAcceptance'].values()]:
            self.assertFalse(r['productionTouched'])
            self.assertFalse(r['normalGUI'])
            self.assertFalse(r['externalModel'])
            self.assertRegex(r['sha256'], r'^[0-9a-f]{64}$')
            for row in r['shutdown']['beforeClose']['processes']:
                self.assertEqual(set(row), {'pid', 'ppid', 'state'})
        for r in e['normalAcceptance'].values():
            self.assertEqual(r['status'], 'passed')
            self.assertEqual(r['shutdown']['exitCode'], 0)
            self.assertFalse(r['shutdown']['injectedQuitBlock'])
        self.assertFalse(any(e['diagnosis'][k] for k in
                             ['historicalTimeoutReproduced', 'historicalRootCauseConfirmed', 'historicalRootCauseRepaired']))
        self.assertFalse(any(e['protection'].values()))
        self.assertEqual(e['regression']['commands']['native']['exit'], 101)
        self.assertFalse(e['regression']['allRegressionsGreen'])
        self.assertFalse(e['build']['installed'])
        self.assertEqual(e['build']['strictCodesign']['exit'], 0)
        self.assertEqual(e['defaultConcurrencyRerun']['command']['exit'], 1)
        self.assertEqual(e['serialFirstFailure']['command']['exit'], 1)
        self.assertEqual(e['serialFirstFailure']['unchangedFullSerialRerun']['exit'], 0)
        self.assertFalse(e['serialFirstFailure']['snapshotTimeoutChanged'])
        self.assertIn('QA退出失败进程诊断检查点', (ROOT / 'PLAN.md').read_text())
        self.assertIn('7.18 QA退出失败进程快照', (ROOT / 'docs/plugins/wechat-plugin-integration.md').read_text())

    def test_m06_transactions_keep_native_acceptance_and_deployment_pending(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/m06-desktop-transactions.json').read_text())
        self.assertEqual(e['id'], 'E122')
        self.assertEqual(e['status'], 'candidate-verified-native-focus-acceptance-pending')
        impl = e['implementation']
        for key in ['crossCallTransaction', 'inputNeedsFreshSingleUseObservation',
                    'sdkFinallyCleanup', 'resultObservationRequiredBeforeEnd']:
            self.assertTrue(impl[key], key)
        self.assertEqual((impl['waitTimeoutMs'], impl['runTimeoutMs'], impl['graceMs']), (20000, 120000, 3000))
        self.assertEqual(impl['desktopToolCount'], 11)
        self.assertFalse(impl['businessGoalAutomaticallyVerified'])
        package = e['package']
        self.assertEqual(package['version'], '0.1.43')
        self.assertEqual(package['bundleId'], 'dev.moos.agent.electron')
        self.assertTrue(package['strictDeepSignatureVerified'])
        self.assertFalse(package['includesPiFixture'])
        self.assertFalse(package['nativeInputOrScreenCaptureExecuted'])
        self.assertEqual(package['blockedFocus']['exit'], 3)
        self.assertTrue(all(not case['posted'] for case in package['nonPostingFocusPlans']))
        for digest in [package['helperSha256'], package['helperSourceSha256'], *package['sourceMatches'].values()]:
            self.assertRegex(digest, r'^[0-9a-f]{64}$')
        for check in e['checks'].values():
            self.assertEqual((check['failed'], check['exit'], check['skipped']), (0, 0, 0))
        concurrency = e['sdkConcurrencyAcceptance']
        for key in ['actualPiSdk', 'twoConcurrentProjects', 'aModelWaitsWhileBQueues',
                    'observeActionVerifyDoNotInterleave', 'missingEndReleasesOnTaskFinish', 'isolatedData']:
            self.assertTrue(concurrency[key], key)
        self.assertFalse(concurrency['nativeBrowserInput'])
        self.assertFalse(concurrency['onlineProviderCalled'])
        self.assertEqual(e['packagedIntegration']['toolsExecuted'],
                         ['desktop_permissions', 'desktop_displays', 'desktop_begin'])
        self.assertTrue(e['packagedIntegration']['taskFinallyUnlocked'])
        self.assertFalse(e['packagedIntegration']['installedGuiHostPermissionAttribution'])
        self.assertFalse(e['focusAcceptance']['nativeCheckAndPostAtomic'])
        self.assertFalse(e['focusAcceptance']['nativePermissionGrantedFocus'])
        for key, value in e['limits'].items():
            if key != 'notes':
                self.assertFalse(value, key)
        self.assertEqual(e['gui']['report']['shell'], '0.1.43')
        self.assertEqual(e['gui']['report']['exit'], {
            'code': 0, 'signal': None, 'usedTerm': False, 'method': 'QA SIGUSR2 → app.quit',
        })
        for key in ['installed', 'productionAppExitedOrReplaced', 'productionUserDataModifiedForTests', 'migration']:
            self.assertFalse(e['deployment'][key])
        self.assertEqual(e['deployment']['productionVersion'], '0.1.41')
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('| E122 |', plan)
        for pending in ['P06.3a', 'P06.6']:
            self.assertIn('- [ ] ' + pending, plan)

    def test_m06_candidate_separates_packaged_readonly_acceptance_from_desktop_completion(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/m06-hardening-candidate.json').read_text())
        self.assertEqual(evidence['id'], 'E121')
        self.assertEqual(evidence['status'], 'candidate-verified-m06-acceptance-blocked')
        package = evidence['package']
        self.assertEqual(package['version'], '0.1.42')
        self.assertEqual(package['bundleId'], 'dev.moos.agent.electron')
        self.assertTrue(package['strictDeepSignatureVerified'])
        self.assertFalse(package['includesPiFixture'])
        self.assertFalse(package['dryRunClick']['posted'])
        self.assertEqual([e['clickCount'] for e in package['dryRunClick']['events']], [1, 1, 2, 2])
        self.assertEqual([p['exit'] for p in package['blocked']], [3, 3])
        self.assertFalse(package['blocked'][1]['imageCreated'])
        for digest in [package['helperSha256'], package['helperSourceSha256'], *package['sourceMatches'].values()]:
            self.assertRegex(digest, r'^[0-9a-f]{64}$')
        integration = evidence['packagedIntegration']
        self.assertEqual(integration['toolsAdvertised'], 9)
        self.assertEqual(integration['toolsExecuted'], ['desktop_permissions', 'desktop_displays'])
        self.assertFalse(integration['realOnlineModel'])
        self.assertTrue(integration['isolatedData'])
        self.assertTrue(integration['noNativeInputOrScreenCapture'])
        for check in evidence['checks'].values():
            self.assertEqual((check['failed'], check['exit']), (0, 0))
        self.assertEqual(evidence['gui']['report']['exit'], {
            'code': 0, 'signal': None, 'usedTerm': False, 'method': 'QA SIGUSR2 → app.quit',
        })
        for key, value in evidence['limits'].items():
            if key != 'next':
                self.assertFalse(value, key)
        self.assertFalse(evidence['deployment']['installed'])
        self.assertFalse(evidence['deployment']['productionAppExitedOrReplaced'])
        self.assertFalse(evidence['deployment']['productionUserDataModifiedForTests'])
        plan = (ROOT / 'PLAN.md').read_text()
        for pending in ['P06.3a', 'P06.6']:
            self.assertIn('- [ ] ' + pending, plan)
        self.assertIn('| E121 |', plan)
        self.assertIn('跨调用', plan)
        self.assertTrue(evidence['correctionsToEarlierEvidence'])

    def test_chinese_brand_display_keeps_electron_helper_technical_name(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/p03-chinese-display.json').read_text())
        self.assertEqual(e['evidence'], 'E109')
        self.assertEqual(e['display']['sidebar'], '沐码')
        self.assertEqual(e['display']['applicationFile'], '沐码.app')
        self.assertEqual(e['technical']['CFBundleName'], 'MuMa')
        self.assertEqual(e['technical']['CFBundleExecutable'], 'MuMa')
        self.assertEqual(e['gui']['branding']['name'], '沐码')
        self.assertEqual(e['gui']['branding']['title'], '沐码')
        self.assertFalse(e['includesPiFixture'])
        self.assertFalse(e['install']['dataMigration'])
        self.assertEqual(e['install']['target'], '/Applications/沐码.app')
        self.assertTrue(e['failures'])

    def test_chinese_display_install_result_recorded_as_success(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/p03-chinese-display.json').read_text())
        inst = e['install']
        self.assertEqual(inst['state'], 'success')
        result = inst['resultRecord']
        self.assertEqual(result['state'], 'success')
        self.assertEqual(result['targetShell'], '0.1.39')
        self.assertFalse(result['stoppedActiveTasks'])
        self.assertFalse(result['productionDataReset'])
        self.assertFalse(result['automaticDataRestore'])
        self.assertTrue(result['backupVerified'])
        self.assertGreater(result['fullBackupFilesVerified'], 0)
        self.assertEqual(result['beforeCounts'], result['afterCounts'])
        self.assertEqual(result['formalPath'], '/Applications/沐码.app')
        self.assertTrue(result['oldFormalPathAbsent'])
        self.assertTrue(result['originalDatabaseRowsRetained'])
        self.assertTrue(result['apiAndCredentialsIdentical'])
        self.assertTrue(result['userPluginDependenciesRetained'])
        self.assertFalse(result['nativeVisibleAppearanceVerified'])

    def test_attachment_limits_raise_image_cap_and_stage_large_uploads(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/p03-attachment-limits.json').read_text())
        self.assertEqual(e['evidence'], 'E110')
        self.assertFalse(e['installStatus'] == 'installed')
        self.assertIn('512 KiB', e['change']['rootCause'])
        self.assertTrue(e['tests']['core'].startswith('npm test 163/163'))
        self.assertTrue(e['tests']['electron'].startswith('npm run test:electron 82/82'))
        self.assertIn('build-g04nDJ', e['build']['app'])
        self.assertIn('recovery-kzbAHF', e['gui']['report'])
        self.assertIn('recovery-mk2CAR', e['gui']['report'])
        self.assertTrue(e['gui']['limits'])
        self.assertIn('/Applications/沐码.app 仍为 0.1.39', e['installStatus'])

    def test_muma_icon_update_preserves_identity_and_truthful_install_state(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/p03-muma-icon-update.json').read_text())
        self.assertEqual(e['evidence'], 'E108')
        self.assertTrue(e['authorized'])
        self.assertFalse(e['includesPiFixture'])
        self.assertEqual(e['version'], '0.1.38')
        self.assertEqual(e['install']['target'], '/Applications/MuMa.app')
        self.assertIn('dev.moos.agent.electron', e['install']['data'])
        self.assertEqual(e['gui']['branding']['name'], 'MuMa')
        self.assertEqual(e['gui']['branding']['iconWidth'], 32)
        self.assertEqual(e['gui']['branding']['icnsSha256'], e['assets']['sha256']['moos.icns'])
        # E108 records the 0.1.38-era gradient asset digests as a historical
        # fact; the live assets were later replaced by the E111 v2 redesign
        # and this historical file must not be rewritten in place.
        self.assertNotEqual(
            e['assets']['sha256']['moos.icns'],
            json.loads((ROOT / 'apps/electron/assets/brand-assets.json').read_text())['sha256']['moos.icns'])
        self.assertIn(e['install']['state'], ['preflight-passed-awaiting-independent-terminal', 'success', 'stopped-for-review'])
        if e['install']['state'] == 'success':
            self.assertTrue(e['install']['resultRecord']['originalDatabaseRowsRetained'])
            self.assertTrue(e['install']['resultRecord']['apiAndCredentialsIdentical'])

    def test_icon_redesign_e111_follows_deepseek_language_with_live_assets(self):
        import hashlib as _hl
        e = json.loads((ROOT / 'docs/evidence/desktop/p03-icon-redesign.json').read_text())
        self.assertEqual(e['evidence'], 'E111')
        self.assertEqual(e['task'], 'P03.13.13')
        for key in ('flatSingleColor', 'noGradient', 'no3dOrGloss', 'noGlow',
                    'whiteSquircle', 'singleMark', 'smallSizeReadable'):
            self.assertTrue(e['design']['principles'][key])
        self.assertIn('>_', e['design']['mark'])
        self.assertEqual(e['design']['candidates']['integrated'], 'A-prompt')
        # live assets match both the evidence file and the manifest
        manifest = json.loads((ROOT / 'apps/electron/assets/brand-assets.json').read_text())
        for name, digest in e['assets']['sha256'].items():
            self.assertEqual(manifest['sha256'][name], digest)
            self.assertEqual(
                _hl.sha256((ROOT / 'apps/electron/assets' / name).read_bytes()).hexdigest(), digest)
        self.assertNotEqual(e['assets']['sha256']['moos.icns'],
                            '28717cab0a871d013ec9d849d367e5a3fdf5a48fb2fd42656b658df8a48870f4')
        # build keeps code untouched and bundles the new icon
        self.assertEqual(e['build']['id'], 'build-JHNLSY')
        self.assertEqual(e['build']['version'], '0.1.40')
        self.assertFalse(e['build']['includesPiFixture'])
        self.assertTrue(e['build']['codesignDeepStrict'])
        self.assertTrue(e['build']['bundleIcnsByteIdenticalToRepo'])
        self.assertTrue(e['build']['sidebarInlineBase64MatchesRepo'])
        self.assertEqual(e['tests']['electron'], 'npm run test:electron: 82/82 no skips')
        self.assertEqual(e['tests']['core'], 'npm test: 163/163')
        self.assertEqual(e['gui']['exit']['code'], 0)
        self.assertEqual(e['gui']['branding']['icnsSha256'], e['assets']['sha256']['moos.icns'])
        self.assertIn('installed-verified', e['install']['state'])
        self.assertTrue(e['install']['checks']['installedIconMatchesManifest'])
        self.assertTrue(e['install']['checks']['apiAndCredentialsIdentical'])
        self.assertTrue(e['install']['checks']['originalDatabaseRowsRetained'])
        self.assertFalse(e['install']['stoppedActiveTasks'])
        self.assertFalse(e['install']['nativeVisibleAppearanceVerified'])
        self.assertTrue(e['install']['checks']['installedIconMatchesManifest'])
        self.assertTrue(any('Finder/Dock' in limit for limit in e['limits']))
        # cross-platform variants per Apple HIG / Google Play spec
        pv = e['platformVariants']
        self.assertTrue(pv['notIntegratedIntoApp'])
        self.assertEqual(pv['play']['size'], [512, 512])
        self.assertTrue(pv['play']['markInsideKeylineGrid'])
        self.assertLess(pv['play']['safeAreaWorstPx512'], pv['play']['safeAreaLimitPx512'])
        self.assertIn('no baked shadow', pv['play']['format'])
        self.assertTrue(pv['ios']['sameSafeAreaCheck'])
        self.assertIn('未能抓取正文', e['specCompliance']['appleHig'])
        self.assertIn('单一符号', e['specCompliance']['simplicity'])
        self.assertIn('P03.13.13', (ROOT / 'PLAN.md').read_text())
        self.assertIn('| E111 |', (ROOT / 'PLAN.md').read_text())

    def test_family_icon_assets_keep_formats_and_deployment_limits(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/p03-family-icon-assets.json').read_text())
        self.assertEqual(e['id'], 'E107')
        self.assertEqual([i['name'] for i in e['source']['icons']], ['沐言', '沐码', '沐序', '沐宿'])
        self.assertFalse(e['verification']['integratedIntoApps'])
        self.assertEqual(e['source']['sourceSize'], [1254, 1254])
        for icon, check in zip(e['source']['icons'], e['verification']['icons']):
            self.assertEqual(icon['fileCount'], 37)
            self.assertEqual(len(icon['sha256']), 64)
            self.assertEqual(check['result'], 'passed')
            self.assertEqual(check['icnsDecodedImages'], 10)
        self.assertTrue(any('Lanczos' in limit for limit in e['limits']))

    def test_copy_image_evidence_matches_fix(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/p03-copy-image.json').read_text())
        self.assertEqual(e['id'], 'E115')
        self.assertIn('clipboard-sanitized-write', e['rootCause'])
        self.assertIn('只放行 clipboard-sanitized-write', e['fix'])
        self.assertTrue(e['deployment']['installed'])
        self.assertIn('P03.13.15', (ROOT / 'PLAN.md').read_text())
        self.assertIn('| E115 |', (ROOT / 'PLAN.md').read_text())
        self.assertIn('聊天图片「复制图片」修复（E115', (ROOT / 'PLAN.md').read_text())

    def test_image_per_image_limit_evidence_matches_change(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/p03-image-per-image-limit.json').read_text())
        self.assertEqual(e['id'], 'E114')
        self.assertIn('每张图片各自', e['scope'])
        self.assertEqual(e['validation']['electron'].split()[0], 'npm')
        self.assertTrue(e['deployment']['installed'])
        self.assertIn('perImageLimitInInstalled=true', e['deployment']['note'])
        self.assertIn('E114', (ROOT / 'PLAN.md').read_text())
        self.assertIn('| E114 |', (ROOT / 'PLAN.md').read_text())
        self.assertIn('图片附件按张限额修订（E114', (ROOT / 'PLAN.md').read_text())

    def test_link_handling_evidence_matches_fix_and_deployment(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/p03-link-handling.json').read_text())
        self.assertEqual(e['id'], 'E113')
        self.assertEqual(e['task'], 'P03.13.14')
        self.assertIn('setWindowOpenHandler', ''.join(e['rootCause']))
        self.assertIn('shell.openExternal', e['fix']['files'][1])
        self.assertIn('link-handler.mjs', e['fix']['files'][2])
        e2e = e['regression']['e2e']
        self.assertEqual(e2e['exitCode'], 0)
        self.assertIn('PASS', e2e['windowOpenPath'])
        self.assertIn('PASS', e2e['willNavigatePath'])
        self.assertTrue(e['deployment']['installed'])
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('P03.13.14', plan)
        self.assertIn('| E113 |', plan)
        self.assertIn('聊天外链打开系统浏览器（E113', plan)

    def test_muyan_icon_v2_evidence_matches_delivery(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/p03-muyan-icon-v2.json').read_text())
        self.assertEqual(e['id'], 'E112')
        self.assertTrue(e['requestedByUser'])
        self.assertEqual(e['design']['brandColor'], '#F76B5B')
        self.assertEqual(e['design']['candidates']['integrated'], 'A-bubble')
        self.assertFalse(e['integratedIntoApps'])
        d = e['delivery']
        self.assertEqual(d['fileCount'], 37)
        self.assertEqual(len(d['zipSha256']), 64)
        pv = e['design']['specCompliance']['googlePlay']
        self.assertIn('66/108', pv)
        self.assertIn('118.7', pv)
        self.assertIn('未集成任何应用', (ROOT / 'PLAN.md').read_text())
        self.assertIn('| E112 |', (ROOT / 'PLAN.md').read_text())
        self.assertIn('沐宿/沐序仍为 E107 v1', (ROOT / 'PLAN.md').read_text())


    def test_image_tool_evidence_matches_scope_and_guards(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-image-tool.json').read_text())
        self.assertEqual(evidence['task'], 'P03.13.9')
        self.assertEqual(evidence['evidence'], 'E100')
        self.assertIn('图片写入 <项目工作区>/images/（0600）', evidence['feature']['output'])
        self.assertIn('相对路径', evidence['feature']['output'])
        self.assertIn('无自动重试', evidence['feature']['costGuards'])
        self.assertIn('n=1', evidence['feature']['costGuards'])
        self.assertIn('chmod 600', evidence['feature']['keySafety'])
        self.assertFalse(evidence['install']['performed'])
        self.assertIn('真实云桥扣费调用未由助手发起', evidence['limits'][0])
        self.assertIn('createImageTool 返回 null', evidence['feature']['mountRule'])
        self.assertIn('设置页配置经 host 每任务注入 runPiSdk 优先', evidence['feature']['mountRule'])
        self.assertIn('160/160', evidence['tests']['core'])
        self.assertIn('77/77', evidence['tests']['electron'])
        self.assertIn('17/17', evidence['tests']['imageToolUnit'])
        card = evidence['settingsCard']
        self.assertEqual(card['storage'].count('0600'), 1)
        self.assertIn('credentials.json', card['storage'])
        self.assertIn('credentialId=image-gen-key', card['storage'])
        self.assertIn('GET {baseUrl}/models', card['testConnection'])
        self.assertIn('不发付费生成请求', card['testConnection'])
        self.assertIn('测试连接不扣费', card['ui'])
        self.assertIn('注入优先，文件回退', card['runtime'])
        self.assertEqual(evidence['build']['id'], 'build-GTPRV2')
        self.assertEqual(evidence['build']['shellVersion'], '0.1.36')
        self.assertIn('TMPDIR', evidence['envNote'])
        chatTable = json.loads((ROOT / 'docs/evidence/desktop/p03-chat-table.json').read_text())
        self.assertEqual(chatTable['evidence'], 'E102')
        self.assertFalse(chatTable['install']['performed'])
        self.assertIn('overflow-x:auto !important', chatTable['change'])
        self.assertIn('不依赖 DSH 哈希类名', chatTable['change'])
        probe = chatTable['verification']['probe']
        self.assertEqual(probe['overflowX'], 'auto')
        self.assertEqual(probe['wideWidth'], probe['cardWidth'])
        self.assertEqual(probe['documentHorizontalOverflow'], 0)
        self.assertGreater(probe['tableScrollWidth'], probe['wideClientWidth'])
        self.assertIn('160/160', chatTable['tests']['core'])
        self.assertIn('77/77', chatTable['tests']['electron'])
        self.assertIn('build-KoM45V', chatTable['tests']['build'])
        self.assertIn('recovery-TGq3BC/chat-table.png', chatTable['verification']['screenshot'])
        clientSource = (ROOT / 'apps/electron/plugin/client.js').read_text()
        self.assertIn('[class*="md-table-wide"]', clientSource)
        self.assertIn('overflow-x: auto !important', clientSource)
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('P03.13.9 **聊天原生图片生成工具（云桥 gpt-image-2）', plan)
        self.assertIn('| E100 |', plan)
        self.assertIn('| E101 |', plan)
        self.assertIn('| E102 |', plan)
        self.assertIn('| E103 |', plan)
        self.assertIn('| E104 |', plan)
        self.assertIn('- [x] P03.13.9 **聊天原生图片生成工具（云桥 gpt-image-2）', plan)
        self.assertIn('证据 E104', plan)
        live = json.loads((ROOT / 'docs/evidence/desktop/p03-image-tool-live.json').read_text())
        self.assertEqual(live['evidence'], 'E104')
        self.assertTrue(live['install']['performed'])
        self.assertTrue(live['install']['userAuthorized'])
        self.assertTrue(live['install']['from'].startswith('0.1.34'))
        self.assertTrue(live['install']['to'].startswith('0.1.36'))
        self.assertTrue(live['realBillingCall']['call'].startswith('POST /v1/images/generations'))
        self.assertIn('1842096', live['realBillingCall']['result'])
        self.assertIn('24.4s', live['realBillingCall']['result'])
        self.assertIn('n=1', live['realBillingCall']['call'])
        self.assertIn('30s', (ROOT / 'apps/electron/host.test.mjs').read_text())
        self.assertIn('命令执行', plan)
        self.assertIn('danger-full-access', plan)
        policy = json.loads((ROOT / 'docs/evidence/desktop/p03-execution-policy.json').read_text())
        self.assertEqual(policy['evidence'], 'E103')
        self.assertEqual(policy['install']['performed'], False)
        self.assertEqual(policy['verification']['policyFile']['mode'], 'danger-full-access')
        self.assertEqual(policy['verification']['policyFile']['fileMode'], '600')
        self.assertEqual(policy['verification']['stages']['fullAccess']['home'], '/Users/xuguopeng')
        self.assertTrue(policy['verification']['stages']['escalated']['approvedWithoutDialog'])
        self.assertIn('execution-policy', (ROOT / 'apps/electron/plugin/pi-models.js').read_text())
        self.assertIn('refreshPolicy', (ROOT / 'apps/electron/plugin/host.js').read_text())
        self.assertIn('danger-full-access', (ROOT / 'packages/pi-runtime/tool-policy.mjs').read_text())
        self.assertIn('moosExecutionPolicy', (ROOT / 'apps/electron/window-preload.cjs').read_text())
        self.assertIn('聊天表格溢出修复', plan)
        self.assertIn('设置页「图片生成」配置项', plan)
        self.assertIn('GET /models 验证认证，零费用不发付费请求', plan)
        self.assertIn('只读会话拒绝', plan)
        log = (ROOT / 'operatelog.md').read_text()
        self.assertIn('P03.13.9：聊天原生图片生成工具', log)
        self.assertIn('P03.13.9：设置页新增「图片生成」配置项', log)
        self.assertIn('P03：修复聊天表格溢出消息卡片并重建 build-KoM45V', log)
        self.assertIn('feat(P03.13.9): settings-page image generation card', log)
        self.assertIn('TMPDIR=/private/tmp', log)
        self.assertIn('feat(P03.13.9): add chat-native generate_image tool', log)
        toolSource = (ROOT / 'packages/pi-runtime/image-tool.mjs').read_text()
        self.assertIn('generate_image', toolSource)
        self.assertIn('/images/generations', toolSource)
        self.assertIn('createImageTool', (ROOT / 'packages/pi-runtime/sdk-runtime.mjs').read_text())
        self.assertIn("packages/pi-runtime/*.test.mjs", (ROOT / 'package.json').read_text())

    def test_installed_0134_preservation_checkpoint(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-installed-update-0134.json').read_text())
        self.assertEqual(evidence['state'], 'installed-success')
        self.assertTrue(evidence['userAuthorizedUpdate'])
        self.assertEqual(evidence['verified']['backupFiles'], 751)
        self.assertEqual(evidence['verified']['beforeCounts'], evidence['verified']['afterCountsAtCheckpoint'])
        for key in ('backupVerified', 'apiAndCredentialsIdentical', 'originalDatabaseRowsRetained',
                    'skinsRetained', 'userPluginDependenciesRetained', 'glmEffortsInInstalled'):
            self.assertTrue(evidence['verified'][key])
        self.assertEqual(evidence['verified']['installedAndLoadedShell'], '0.1.34')
        self.assertIn('仅删除本次', evidence['cleanup'])
        self.assertIn('| E99 |', (ROOT / 'PLAN.md').read_text())

    def test_glm_official_efforts_evidence_matches_official_three_levels(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-glm-official-efforts.json').read_text())
        self.assertEqual(evidence['wireMapping']['off'], 'reasoning.effort=none（放弃思考）')
        self.assertEqual(evidence['wireMapping']['legacyDegrade'], {'minimal': 'low', 'medium': 'high', 'xhigh': 'max（经 PI clamp 归一到最近官方档）'})
        self.assertEqual(evidence['build']['shellVersion'], '0.1.34')
        self.assertFalse(evidence['install']['performed'])
        self.assertIn('GLM 卡片仅显示官方四档', evidence['isolatedGui']['verified'])
        self.assertIn('| E98 |', (ROOT / 'PLAN.md').read_text())
        self.assertIn('E97/E98', (ROOT / 'apps/electron/README.md').read_text())

    def test_glm_reasoning_levels_wire_evidence_records_mapping_and_controller_fix(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-glm-reasoning-levels.json').read_text())
        self.assertEqual(evidence['wireMapping']['off'], 'reasoning.effort=none（放弃思考）')
        self.assertEqual(evidence['wireMapping']['xhigh'], 'xhigh（sdk-runtime 注入 thinkingLevelMap）')
        self.assertTrue(any('说法有误' in item for item in evidence['finding']))
        self.assertTrue(evidence['packagedAppUnchanged'])
        self.assertIn('核心套件 141/141', (ROOT / 'PLAN.md').read_text())
        self.assertIn('| E97 |', (ROOT / 'PLAN.md').read_text())
    def test_glm_responses_probe_budget_matches_documented_token_accounting(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-glm-responses-probe.json').read_text())
        self.assertTrue(evidence['reported']['result'].startswith('模型服务返回格式异常'))
        self.assertIn('包含回答与思维链', ' '.join(evidence['rootCause']['facts']))
        self.assertTrue(evidence['build']['packagedFixPresent'])
        self.assertFalse(evidence['build']['includesPiFixture'])
        self.assertTrue(evidence['notInstalled'])
        self.assertIn('| E94 |', (ROOT / 'PLAN.md').read_text())

    def test_installed_0133_update_preserved_data_and_shipped_both_fixes(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-installed-update-0133.json').read_text())
        self.assertEqual(evidence['state'], 'installed-success')
        self.assertTrue(evidence['userAuthorizedUpdate'])
        self.assertEqual(evidence['verified']['backup']['files'], 732)
        self.assertEqual(evidence['verified']['beforeCounts'], evidence['verified']['afterCounts'])
        self.assertTrue(evidence['verified']['apiAndCredentialsIdentical'])
        self.assertTrue(evidence['verified']['postInstall']['probeFixInInstalled'])
        self.assertTrue(evidence['verified']['postInstall']['hintStyleInInstalled'])
        self.assertEqual(evidence['verified']['postInstall']['loadedShell'], '0.1.33')
        self.assertIn('历史 .moos-update-0.1.31/.moos-update-0.1.32 未动', evidence['cleanup'])
        feedback = evidence['userRealWorldFeedback']
        self.assertIn('图片可以识别出来', feedback['content'])
        self.assertTrue(feedback['testConnection']['result'].startswith('模型服务验证成功'))
        self.assertEqual(feedback['testConnection']['model'], 'glm-5.3-flash')
        self.assertEqual(feedback['notCovered'], ['图片内容与模型回复正文不写入档案'])
        self.assertIn('聊天识图可用', (ROOT / 'PLAN.md').read_text())
        self.assertIn('| E96 |', (ROOT / 'PLAN.md').read_text())

    def test_model_settings_text_size_evidence_records_candidate_and_visual_check(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-model-settings-text-size.json').read_text())
        self.assertTrue(evidence['change'][0].startswith('client.js 新增共享 noteStyle'))
        self.assertIn('build-uy2KoB', evidence['candidate']['build'])
        gui = evidence['tests']['isolatedGui']
        self.assertTrue(gui['retry'].startswith('PASS'))
        self.assertIn('FAIL', gui['firstRun'])
        self.assertTrue(evidence['notInstalled'])
        self.assertIn('| E95 |', (ROOT / 'PLAN.md').read_text())
        guide = (ROOT / 'apps/electron/README.md').read_text()
        self.assertIn('不影响实际聊天通道', guide)

    def test_authorized_0132_install_keeps_distinct_checkpoints_and_does_not_claim_completion(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-installed-update-0132.json').read_text())
        self.assertTrue(evidence['userAuthorized'])
        self.assertEqual(evidence['targetShell'], '0.1.32')
        self.assertEqual(evidence['fromShell'], '0.1.31')
        self.assertFalse(evidence['preflight']['fixture'])
        self.assertTrue(evidence['preflight']['candidateFileBytesMatchAccepted'])
        self.assertEqual(evidence['preflight']['checkpointTests'], '4/4')
        for key in ('backup', 'oldPackage', 'result', 'log'):
            self.assertIn('.moos-update-0.1.32/', evidence['handoff'][key])
        self.assertTrue(evidence['handoff']['oneTimeOnly'])
        installed = json.loads((ROOT / 'docs/evidence/desktop/p03-installed-update-0132.json').read_text())
        self.assertEqual(installed['state'], 'installed-success')
        self.assertEqual(installed['installedResult']['state'], 'success')
        for key in ('apiAndCredentialsIdentical', 'chatFilesRetained', 'piHistoryFilesRetained', 'skinsRetained',
                    'workspaceRetained', 'originalDatabaseRowsRetained', 'userPluginDependenciesRetained'):
            self.assertTrue(installed['installedResult'][key])
        self.assertFalse(installed['installedResult']['stoppedActiveTasks'])
        self.assertEqual(installed['independentVerification']['loadedShell'], '0.1.32')
        self.assertEqual(installed['independentVerification']['userSavedGlm']['baseUrl'], 'https://open.bigmodel.cn/api/v1')
        self.assertEqual(installed['independentVerification']['userSavedGlm']['api'], 'openai-responses')
        self.assertTrue(installed['cleanup']['removed'])
        self.assertIn('| E93 |', (ROOT / 'PLAN.md').read_text())

    def test_glm_responses_fix_distinguishes_listing_from_generation_and_installation(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-glm-responses-settings.json').read_text())
        self.assertEqual(evidence['documentation']['codexProtocol'], 'openai-responses')
        self.assertEqual(evidence['documentation']['codexEndpoint'], 'https://open.bigmodel.cn/api/v1')
        for key in ('protocolSelectEnabled', 'bothProtocolsSelectable', 'saveReopenGlmResponses', 'credentialsUnchanged'):
            self.assertTrue(evidence['acceptance'][key])
        self.assertFalse(evidence['acceptance']['externalApiTested'])
        self.assertIn('not-installed', evidence['state'])
        self.assertIn('| E92 |', (ROOT / 'PLAN.md').read_text())
        guide = (ROOT / 'apps/electron/README.md').read_text()
        self.assertIn('失败不等于模型不可用', guide)
        self.assertIn('尚未安装至正式 Moos', guide)

    def test_update_resume_preserves_failed_checkpoint_and_uses_new_stopped_snapshot(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-installed-update-0131-resume.json').read_text())
        self.assertFalse(evidence['firstAttempt']['packageWasSwitched'])
        self.assertTrue(evidence['firstAttempt']['backupVerified'])
        self.assertTrue(evidence['resume']['oldBackupPreserved'])
        self.assertEqual(evidence['resume']['newBackup'], 'data-before-install-resume')
        self.assertIn('3/3', evidence['resume']['moveDestinationTests'])

    def test_model_catalog_layout_preserves_identity_and_records_actual_acceptance(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-model-catalog-layout.json').read_text())
        self.assertTrue(evidence['acceptance']['modelIdRetained'])
        self.assertTrue(evidence['acceptance']['imageFlagSaveReopen'])
        self.assertTrue(evidence['acceptance']['credentialsUnchanged'])
        for layout in evidence['acceptance']['layouts']:
            field = next(item for item in layout['fields'] if item['label'] == '模型 ID 1')
            self.assertGreaterEqual(field['rect']['width'], 120)
        self.assertIn('| E88 |', (ROOT / 'PLAN.md').read_text())

    def test_updates_require_user_deployment_and_preserve_chat_and_configuration(self):
        rules = (ROOT / 'AGENTS.md').read_text(encoding='utf-8')
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        guide = (ROOT / 'apps/electron/README.md').read_text(encoding='utf-8')
        for term in ('修改后先不部署', '用户明确', '聊天记录和配置文件', '不得静默', '独立临时目录'):
            self.assertIn(term, rules)
        self.assertIn('P03.13 数据保护子项', plan)
        self.assertIn('P03.13 会话恢复子项', plan)
        self.assertIn('不代表完整安装升级验收已完成', plan)
        self.assertIn('不自动替换或重启正式安装', guide)
        self.assertIn('内置壳', guide)

    def test_shell_upgrade_documentation_distinguishes_fixture_from_real_installer(self):
        guide = (ROOT / 'apps/electron/README.md').read_text(encoding='utf-8')
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        for term in ('版本相同不运行安装器', '不静默补装', '拒绝意外降级',
                     '不是实际 DSH 插件安装器', '没有实现或宣称自动回滚用户配置'):
            self.assertIn(term, guide)
        self.assertIn('真实 DSH 安装器升级的数据保留与失败恢复仍待', plan)

    def test_e82_keeps_verified_upgrade_and_unresolved_branch_and_native_failure_separate(self):
        report = json.loads((ROOT / 'docs/evidence/desktop/p03-upgrade-data-recovery.json').read_text())
        self.assertTrue(report['realInstaller']['passed'])
        self.assertTrue(report['gui']['realStartupUpgradesOlderFixtureAndRetainsTwoTurns'])
        self.assertTrue(report['gui']['branchSelectedTextHistory'])
        self.assertFalse(report['gui']['branchInheritedProcessVisible'])
        self.assertEqual(report['checks']['core']['failed'], 1)
        self.assertEqual(report['checks']['electron']['skipped'], 0)
        self.assertFalse(report['evidence']['screenshotsVisuallyReviewed'])
        self.assertIn('继承轮次的 PI 过程卡片缺失', (ROOT / 'PLAN.md').read_text())

    def test_e83_fork_process_fix_does_not_overwrite_historical_failure(self):
        old = json.loads((ROOT / 'docs/evidence/desktop/p03-upgrade-data-recovery.json').read_text())
        report = json.loads((ROOT / 'docs/evidence/desktop/p03-fork-process-recovery.json').read_text())
        self.assertFalse(old['gui']['branchInheritedProcessVisible'])
        for key in ('branchInheritedProcessVisible', 'branchDoesNotReplayTasks', 'branchProcessSurvivesPageReload'):
            self.assertTrue(report['gui'][key])
        self.assertFalse(report['scope']['productionDataTouched'])
        self.assertFalse(report['scope']['deploymentPerformed'])
        self.assertIn('1600', (ROOT / 'apps/electron/README.md').read_text())
        self.assertIn('| E83 |', (ROOT / 'PLAN.md').read_text())

    def test_github_authorization_recovery_is_source_delivery_not_deployment(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        log = (ROOT / 'operatelog.md').read_text(encoding='utf-8')
        self.assertIn('9b9858e9294660b78bf3bd02c9f34b7006cc6b3f', plan)
        self.assertIn('GitHub 认证阻塞已解除', plan)
        self.assertIn('不表示 Swift 探针、完整会话恢复或应用部署通过', plan)
        record = log.split('｜P03.13 GitHub 授权恢复与源码推送核对', 1)[1]
        self.assertIn('四批提交', record)
        self.assertIn('未部署', record)
        self.assertIn('未修改全局 Git 配置', record)

    def test_authorized_update_checkpoint_does_not_preclaim_installation_success(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        self.assertIn('用户已明确授权停止当前任务并更新本机应用', plan)
        self.assertIn('独立 Terminal', plan)
        self.assertIn('未读取成功结果前不得声称更新完成', plan)
        self.assertIn('不自动恢复或覆盖用户数据', plan)

    def test_e84_installation_preserves_data_without_claiming_full_stage_pass(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-installed-data-preservation.json').read_text())
        self.assertEqual(evidence['shellVersion'], '0.1.27')
        self.assertTrue(evidence['userAuthorizedStopAndUpdate'])
        result = evidence['verification']
        self.assertEqual(result['state'], 'success')
        self.assertFalse(result['productionDataReset'])
        self.assertFalse(result['automaticDataRestore'])
        self.assertEqual(result['beforeCounts'], result['afterCounts'])
        for key in ('apiAndCredentialsIdentical', 'chatFilesRetained', 'piHistoryFilesRetained',
                    'skinsRetained', 'workspaceRetained', 'originalDatabaseRowsRetained',
                    'userPluginDependenciesRetained'):
            self.assertTrue(result[key])
        self.assertIn('不扩大为完整阶段或 Swift 探针通过', (ROOT / 'PLAN.md').read_text())

    def test_e87_installed_long_context_fix_preserves_original_data(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-context-update-installation.json').read_text())
        self.assertEqual(evidence['shellVersion'], '0.1.29')
        self.assertEqual(evidence['signatureDeepStrict'], 'passed')
        self.assertTrue(evidence['independentTerminal'])
        self.assertTrue(evidence['rollbackPackageRetained'])
        self.assertTrue(evidence['stoppedDataBackupRetained'])
        result = evidence['verification']
        self.assertEqual(result['state'], 'success')
        self.assertEqual(result['installedMainProcesses'], 1)
        self.assertGreater(result['fullBackupFilesVerified'], 0)
        self.assertEqual(result['beforeCounts'], result['afterCounts'])
        for key in ('backupVerified', 'backupPermissionsVerified', 'loadedClientMatches',
                    'apiAndCredentialsIdentical', 'originalDatabaseRowsRetained', 'piHistoryFilesRetained',
                    'chatFilesRetained', 'skinsRetained', 'workspaceRetained', 'userPluginDependenciesRetained'):
            self.assertTrue(result[key], key)
        for key in ('stoppedActiveTasks', 'productionDataReset', 'automaticDataRestore'):
            self.assertFalse(result[key], key)
        self.assertFalse(evidence['limits']['existingOverLimitConversationRetried'])
        self.assertIn('| E87 |', (ROOT / 'PLAN.md').read_text())

    def test_authorized_installation_procedure_requires_independent_worker_and_data_checks(self):
        rules = (ROOT / 'AGENTS.md').read_text(encoding='utf-8')
        section = rules.split('### 已验证的 Mac 应用更新流程', 1)[1].split('\n## ', 1)[0]
        for term in ('独立 Terminal', '进程祖先', '正常退出', '停机完整备份',
                     '0700', '0600', '同一卷', '只替换应用包',
                     'providers.json', 'private/credentials.json', '原有消息',
                     '任务 ID', '用户插件', '单实例', '不自动恢复',
                     '结果文件', '不能仅凭窗口重新出现', '一次性脚本', 'E84'):
            self.assertIn(term, section)
        cleanup = next(line for line in section.splitlines() if '成功后清理备份' in line)
        for term in ('独立更新结果为成功', '原有聊天记录和模型配置均可读取',
                     '可以删除本次更新生成的停机备份', '核对未通过时保留备份和旧包'):
            self.assertIn(term, cleanup)
        self.assertIn('更新流程已固化到 AGENTS.md', (ROOT / 'PLAN.md').read_text())

    def test_image_input_configuration_does_not_infer_support_from_gpt_name(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-image-input-settings.json').read_text())
        self.assertTrue(evidence['gui']['visibleWithoutAdvanced'])
        self.assertTrue(evidence['gui']['savedAndReopened'])
        self.assertTrue(evidence['gui']['credentialBytesUnchanged'])
        guide = (ROOT / 'apps/electron/README.md').read_text()
        for term in ('不按 GPT 名称自动启用', '既有配置未被此更新自动修改', '不提供图片生成接口'):
            self.assertIn(term, guide)
        self.assertIn('| E85 |', (ROOT / 'PLAN.md').read_text())

    def test_muma_renaming_preserves_data_identity_and_distinguishes_family_products(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        guide = (ROOT / 'apps/electron/README.md').read_text(encoding='utf-8')
        for text in ('MuMa', '沐码', '沐言', '沐序', '沐宿', '沐声', 'AI 音乐电台'):
            self.assertIn(text, plan)
        for text in ('沐码.app', 'dev.moos.agent.electron', 'persist:moos-workbench', 'moos-pi',
                     '不迁移或重置聊天与配置', '不自动替换或重启正式安装'):
            self.assertIn(text, guide)

    def test_muma_evidence_separates_isolated_gui_from_production_deployment(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-muma-brand.json').read_text())
        self.assertEqual(evidence['id'], 'E106')
        self.assertEqual(evidence['branding']['name'], 'MuMa')
        self.assertEqual(evidence['branding']['chinese'], '沐码')
        self.assertEqual(evidence['branding']['bundleId'], 'dev.moos.agent.electron')
        self.assertFalse(evidence['preserved']['productionDataTouched'])
        self.assertFalse(evidence['build']['includesPiFixture'])
        self.assertEqual(evidence['gui']['actual']['exit']['code'], 0)
        self.assertFalse(evidence['gui']['actual']['exit']['usedTerm'])
        self.assertEqual(evidence['gui']['scriptExitCode'], 0)
        self.assertEqual(evidence['sourcePush']['localHead'], evidence['sourcePush']['remoteMain'])
        self.assertFalse(evidence['sourcePush']['deployment'])
        self.assertIn('| E106 |', (ROOT / 'PLAN.md').read_text())

    def test_electron_migration_plan_orders_dependencies_and_requires_own_evidence(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        stage = plan.split('## P03.13｜', 1)[1].split('\n## ', 1)[0]
        tasks = re.findall(r'^- \[([ x])\] P03\.13\.(\d+) (.+)$', stage, re.MULTILINE)
        self.assertEqual([int(number) for _, number, _ in tasks], list(range(1, 22)))
        for status, number, text in tasks:
            references = re.findall(r'P03\.13\.(\d+)', text)
            self.assertTrue(all(int(reference) < int(number) for reference in references))
            if status == 'x':
                evidence = re.search(r'证据 (E\d+)', text)
                self.assertIsNotNone(evidence)
                self.assertNotIn(evidence[1], ('E36', 'E37'))
                self.assertIn(f'| {evidence[1]} |', plan)

    def test_image_skin_guide_distinguishes_historical_and_current_desktop(self):
        guide = (ROOT / 'docs/plugins/image-skin.md').read_text()
        self.assertIn('已退役的 Tauri 桌面端', guide)
        self.assertIn('../../apps/electron/README.md', guide)
        self.assertIn('DSH 皮肤中心发行的 v2 皮肤使用 `skin.json`', guide)

    def test_direct_source_copy_and_local_wallpaper_keep_provenance_and_boundaries(self):
        lock = json.loads((ROOT / 'docs/evidence/desktop/tauri-upstream-source-lock.json').read_text())
        self.assertEqual(lock['license'], 'MIT')
        self.assertEqual(lock['commit'], 'fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159')
        copied = [item for item in lock['files'] if item['mode'] == 'verbatim']
        self.assertEqual(len(copied), 44)
        for item in copied:
            self.assertRegex(item['sha256'], r'^[a-f0-9]{64}$')
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-direct-source.json').read_text())
        self.assertTrue(evidence['gui']['restartImageAndMask38Restored'])
        self.assertTrue(evidence['gui']['finalReturnButtonClickedAndDisappeared'])
        self.assertTrue(evidence['installed']['allRegularFilesMatch'])
        self.assertEqual(evidence['checks']['uiFinalAffectedFile']['status'], 'passed')
        self.assertEqual(evidence['delivery']['codeCommitVerifiedOnGitHubMain'], evidence['sourceCommit'])
        self.assertIn('per-command', evidence['delivery']['resolution'])
        self.assertIn('证据：E32', (ROOT / 'PLAN.md').read_text())
        report = (ROOT / 'docs/third-party/dsh-direct-source-p037.md').read_text()
        for term in ('Lexical', 'IndexedDB', '2000万像素', '第三方hooks', '试穿页浏览器加载两次超时'):
            self.assertIn(term, report)

    def test_user_override_uses_local_private_credentials_without_keychain_migration(self):
        rules = (ROOT / 'AGENTS.md').read_text()
        models = (ROOT / 'apps/electron/plugin/pi-models.js').read_text()
        self.assertIn('2026-11-06', rules)
        self.assertIn('private/credentials.json', rules)
        self.assertIn("join(privateRoot, 'credentials.json')", models)
        self.assertNotIn('NativeKeychain', models)
        self.assertIn('**/credentials.json', (ROOT / '.gitignore').read_text())

    def test_latest_ui_installation_keeps_scope_and_source_traceable(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p02-installed-ui.json').read_text())
        self.assertEqual(evidence['installedPath'], '/Applications/Moos.app')
        self.assertRegex(evidence['sourceCommit'], r'^[a-f0-9]{40}$')
        self.assertRegex(evidence['sourceAndInstalledExecutableSha256'], r'^[a-f0-9]{64}$')
        self.assertTrue(evidence['gui']['localZipAndFolderButtons'])
        self.assertTrue(evidence['process']['appFromApplications'])
        self.assertFalse(evidence['limits']['notarized'])
        self.assertFalse(evidence['limits']['nativePtyImplemented'])

    def test_e79_separates_installed_build_checks_from_local_relay_acceptance(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        evidence = next(line for line in plan.splitlines() if line.startswith('| E79 |'))
        for term in ('build-KA6RuZ', '0.1.25', '/Applications/Moos.app',
                     '单实例', '本地合成中转', '真实站点的档位支持需分别验收'):
            self.assertIn(term, evidence)
        log = (ROOT / 'operatelog.md').read_text(encoding='utf-8')
        record = log.split('｜P03.13.5 安装会话推理和站点分组版\n', 1)[1].split('\n## ', 1)[0]
        for term in ('0a8a4d3', 'previous/Moos.app', 'codesign --verify --deep --strict', '一个主进程'):
            self.assertIn(term, record)

    def test_confirmed_dsh_ui_plugin_design_keeps_implementation_unclaimed(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        design_path = ROOT / 'docs/superpowers/specs/2026-11-05-dsh-ui-plugin-design.md'
        design = design_path.read_text(encoding='utf-8')
        for term in ('选择性移植 DeepSeek Harness', 'Moos UI Adapter', 'Tauri 2',
                     'PI SDK', '单一隐藏运行时', 'Token', '缓存命中率',
                     'plugin.json', '沙箱', 'Tauri 原生 PTY'):
            self.assertIn(term, design)
        self.assertIn('fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159', design)
        self.assertIn('600.0 秒和 600.1 秒', design)
        self.assertIn('P02｜DSH 风格前端、插件与长任务运行时（实施中）', plan)
        self.assertIn('- [x] P02.1 ', plan)
        self.assertIn('证据：E19', plan)
        self.assertIn('- [x] P02.2 ', plan)
        self.assertIn('证据：E20', plan)
        self.assertIn('- [x] P02.3 ', plan)
        self.assertIn('证据：E21', plan)
        self.assertIn('- [x] P02.4 ', plan)
        self.assertIn('证据：E22', plan)
        self.assertIn('- [x] P02.5 ', plan)
        self.assertIn('证据：E23', plan)
        self.assertIn('- [x] P02.6 ', plan)
        self.assertIn('证据：E24', plan)
        self.assertIn('- [x] P02.7 ', plan)
        self.assertIn('证据：E25', plan)
        for number in range(9, 10):
            self.assertIn(f'- [ ] P02.{number} ', plan)
        p02 = plan.split('## P02｜', 1)[1].split('## P01｜', 1)[0]
        self.assertEqual(p02.count('- [x]'), 8)
        self.assertIn('在线插件市场不在首批范围', p02)

    def test_p02_1_records_license_adapter_and_shell_evidence(self):
        notice = (ROOT / 'THIRD_PARTY_NOTICES.md').read_text(encoding='utf-8')
        source = (ROOT / 'docs/third-party/deepseek-harness.md').read_text(encoding='utf-8')
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        for document in (notice, source):
            self.assertIn('fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159', document)
            self.assertIn('MIT', document)
            self.assertIn('Copyright (c) 2026 DeepSeek', document)
        self.assertIn('没有复制或实质性改写', source)
        self.assertIn('apps/desktop/src/ui-adapter/', source)
        self.assertIn('apps/desktop/src/layout/', source)
        self.assertIn('| E19 |', plan)

    def test_p02_2_records_truthful_settings_and_packaged_gui_evidence(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        evidence = (ROOT / 'docs/evidence/desktop/p02-workspace-experience.json').read_text(encoding='utf-8')
        self.assertIn('- [x] P02.2 ', plan)
        self.assertIn('| E20 |', plan)
        for term in ('请求批准', '帮我批准', '完全访问权限', 'permissionPolicyBackendConnected',
                     'verifiedUsageImplemented', 'tauriReportedSizeMiB'):
            self.assertIn(term, evidence)

    def test_p02_3_records_single_sdk_runtime_and_process_evidence(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p02-sdk-runtime.json').read_text())
        runtime = (ROOT / 'packages/pi-runtime/sdk-runtime.mjs').read_text(encoding='utf-8')
        self.assertIn('- [x] P02.3 ', plan)
        self.assertIn('| E21 |', plan)
        self.assertEqual(evidence['runtime']['piVersion'], '1.5.0')
        self.assertEqual(evidence['runtime']['packagedNodeHosts'], 1)
        self.assertEqual(evidence['runtime']['perTaskPiCliProcesses'], 0)
        self.assertTrue(evidence['sdkAcceptance']['conversationResumeAfterControllerRestart'])
        self.assertTrue(evidence['sdkAcceptance']['activeToolCancellationStopsOwnedChild'])
        self.assertTrue(evidence['processAcceptance']['forcedAppSigkillStoppedNodeHost'])
        self.assertFalse(evidence['limits']['taskLongerThanTenMinutesTested'])
        self.assertIn('createAgentSession', runtime)

    def test_p02_4_records_bounded_policy_safe_errors_and_actual_long_task(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p02-long-tasks.json').read_text())
        self.assertIn('- [x] P02.4 ', plan)
        self.assertIn('| E22 |', plan)
        self.assertEqual(evidence['policy']['choicesMs'],
                         [600000, 1800000, 3600000, 7200000, 21600000, 86400000])
        self.assertEqual(evidence['policy']['defaultMs'], 7200000)
        self.assertGreater(evidence['actualLongTask']['durationMs'], 600000)
        self.assertEqual(evidence['actualLongTask']['status'], 'succeeded')
        self.assertGreaterEqual(evidence['actualLongTask']['heartbeatCount'], 40)
        self.assertTrue(evidence['safeErrors']['rawProviderTextAbsent'])
        self.assertEqual(evidence['packagedGui']['restoredTaskTimeoutMs'], 7200000)
        self.assertFalse(evidence['limits']['realChargedProviderTested'])

    def test_p02_5_records_only_verified_usage_and_preserves_real_provider_limits(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p02-verified-usage.json').read_text())
        usage = (ROOT / 'services/agent/usage.mjs').read_text(encoding='utf-8')
        self.assertIn('- [x] P02.5 ', plan)
        self.assertIn('| E23 |', plan)
        self.assertEqual(evidence['fixtureAcceptance']['openaiCompletions']['cacheHitRate'], 0.2)
        self.assertIsNone(evidence['fixtureAcceptance']['openaiResponses']['cacheHitRate'])
        self.assertFalse(evidence['fixtureAcceptance']['failedProviderRequestCreatesUsageRecord'])
        self.assertFalse(evidence['implementation']['exportContainsPromptOrCredential'])
        self.assertFalse(evidence['limits']['realGlmOrRelayProviderTested'])
        self.assertFalse(evidence['limits']['p02Complete'])
        self.assertIn('cacheReadTokens / denominator', usage)

    def test_p02_6_records_typed_slots_builtin_plugin_and_safe_theme_limits(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p02-plugin-theme-core.json').read_text())
        self.assertIn('- [x] P02.6 ', plan)
        self.assertIn('| E24 |', plan)
        self.assertEqual(len(evidence['slots']['approved']), 10)
        self.assertTrue(evidence['slots']['allMounted'])
        self.assertTrue(evidence['slots']['unknownRejected'])
        self.assertTrue(evidence['slots']['duplicatePluginIdRejected'])
        self.assertTrue(evidence['slots']['incompatibleVersionRejected'])
        self.assertTrue(evidence['slots']['idempotentRevokeVerified'])
        self.assertTrue(evidence['slots']['disableCleanupVerified'])
        self.assertEqual(evidence['slots']['renderErrorLimit'], 3)
        self.assertTrue(evidence['builtinPlugin']['runsInsideExistingWebView'])
        self.assertFalse(evidence['builtinPlugin']['startsNodeOrWebService'])
        self.assertTrue(evidence['builtinPlugin']['browserDisableRemovedContribution'])
        self.assertTrue(evidence['builtinPlugin']['browserEnableRestoredContribution'])
        self.assertFalse(evidence['themes']['previewChangedRootTheme'])
        self.assertTrue(evidence['themes']['explicitApplyPersistedAcrossReload'])
        self.assertTrue(evidence['themes']['invalidStartupFixtureFellBackToDefault'])
        self.assertFalse(evidence['themes']['horizontalOverflow'])
        self.assertFalse(evidence['limits']['thirdPartyPluginInstallImplemented'])
        self.assertFalse(evidence['limits']['zipValidationAndSandboxImplemented'])
        self.assertFalse(evidence['limits']['p02Complete'])

    def test_p02_7_records_local_installer_sandbox_lifecycle_and_limits(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p02-local-plugins.json').read_text())
        self.assertIn('- [x] P02.7 ', plan)
        self.assertIn('| E25 |', plan)
        self.assertTrue(evidence['installer']['folderInstallVerifiedInPackagedGui'])
        self.assertTrue(evidence['installer']['zipInstallVerifiedInPackagedGui'])
        self.assertTrue(evidence['installer']['invalidUpgradePreservedInstalledVersion'])
        self.assertTrue(evidence['sandbox']['hostRendersOnlyValidatedDeclarativeUi'])
        self.assertTrue(evidence['sandbox']['workerCrashAutoDisabledInPackagedGui'])
        self.assertTrue(evidence['sandbox']['healthWatchdog'])
        self.assertFalse(evidence['sandbox']['hardPerWorkerMemoryQuotaAvailable'])
        self.assertEqual(evidence['packagedGui']['pluginNodeOrWebServiceProcesses'], 0)
        self.assertTrue(evidence['lifecycle']['installEnableDisableUpgradeRollbackUninstallAutomated'])
        self.assertFalse(evidence['lifecycle']['guiUninstallDestructiveConfirmationExecuted'])
        self.assertFalse(evidence['limits']['onlineMarketplaceImplemented'])

    def test_dsh_implementation_plan_is_ordered_and_unclaimed(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        design = (ROOT / 'docs/superpowers/specs/2026-11-05-dsh-ui-plugin-design.md').read_text(encoding='utf-8')
        implementation_path = ROOT / 'docs/superpowers/plans/2026-11-05-dsh-ui-plugin-implementation.md'
        implementation = implementation_path.read_text(encoding='utf-8')
        self.assertIn(str(implementation_path.relative_to(ROOT)), plan)
        self.assertIn('macOS Keychain', design)
        self.assertNotIn('本地密钥文件', design)
        for number in range(1, 10):
            self.assertIn(f'P02.{number}', implementation)
        self.assertIn('- [x] P02.1 ', plan)
        self.assertIn('- [x] P02.2 ', plan)
        self.assertIn('- [x] P02.3 ', plan)
        self.assertIn('- [x] P02.4 ', plan)
        self.assertIn('- [x] P02.5 ', plan)
        self.assertIn('- [x] P02.6 ', plan)
        self.assertIn('- [x] P02.7 ', plan)
        for number in range(9, 10):
            self.assertIn(f'- [ ] P02.{number} ', plan)
        for term in ('测试先行', 'SDK 单运行时可行性门禁',
                     'SDK 验证通过以前不得删除已验证的 RPC 路径',
                     'Activity Monitor', '超过 10 分钟', 'plugin.json',
                     'Tauri 原生 PTY', 'npm run build:app', 'git diff --check'):
            self.assertIn(term, implementation)
        p02 = plan.split('## P02｜', 1)[1].split('## P01｜', 1)[0]
        self.assertEqual(p02.count('- [x]'), 8)

    def test_provider_diagnostics_keep_acceptance_scope_explicit(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        for term in ('模型配置诊断', '草稿', '钥匙串', '独立诊断通道', '真实模型未验收'):
            self.assertIn(term, plan)
        self.assertIn('- [ ] M04 接入 GLM Coding Plan', plan)

    def test_product_chat_evidence_preserves_unverified_real_provider_scope(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        for term in ('P01', 'npm run dev:app', 'npm run build:app', '真实模型未验收',
                     '本地模拟模型', '同真实目录串行', '手机、原生电脑操作和自动模型路由暂不接入'):
            self.assertIn(term, plan)
        self.assertIn('- [ ] M04 接入 GLM Coding Plan', plan)
        self.assertIn('- [ ] M01 整体验收', plan)


    def test_permission_routing_evidence_preserves_failed_browser_retest(self):
        report = json.loads((ROOT / 'probes/m01/evidence/desktop-permission-routing.json').read_text())
        self.assertTrue(report['permissionNavigation']['bothClickedInInstalledGUI'])
        self.assertNotEqual(report['permissionNavigation']['screen'], report['permissionNavigation']['accessibility'])
        self.assertEqual(report['priorGuiBrowserResult']['status'], 'passed')
        self.assertEqual(report['currentGuiBrowserResult']['reason'], 'target-url-not-observed')
        self.assertFalse(report['revokeRestoreVerified'])
        self.assertFalse(report['sizeOptimizationComplete'])
        self.assertGreater(report['sizeBeforeReplacementMiB']['allocated'], report['sizeBeforeReplacementMiB']['logical'])

    def test_git_plugin_is_deferred_with_dependencies_and_acceptance(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        section = plan.split('## 后续计划：D01｜', 1)[1].split('## 最终验收清单', 1)[0]
        for term in ('WebStorm', '暂缓开发', '未实现、未验收', '不阻塞当前 M01',
                     'M09', 'M03', 'M06', '规范化工作目录锁', '三方对比', 'bare remote',
                     'Mac 安装版', '受阻原因', '解除条件'):
            self.assertIn(term, section)
        self.assertNotIn('- [x]', section)
        for number in range(1, 9):
            self.assertIn(f'- [ ] D01.{number} ', section)

    def test_browser_keyboard_fix_keeps_gui_evidence_and_remaining_limits(self):
        report = json.loads((ROOT / 'probes/m01/evidence/desktop-browser-keyboard-fix.json').read_text())
        self.assertTrue(report['beforeFixDiagnostic']['textEventFlags'] & report['commandMask'])
        self.assertEqual(report['beforeFixDiagnostic']['reason'], 'target-url-not-observed')
        self.assertTrue(all(run['result']['status'] == 'passed' for run in report['runs'][:3]))
        self.assertEqual(report['runs'][-2]['result']['status'], 'cancelled')
        self.assertFalse(report['runs'][-2]['screenshotExists'])
        self.assertEqual(report['runs'][-1]['result']['status'], 'passed')
        for run in report['runs']:
            if run['result']['status'] == 'passed':
                self.assertTrue(run['result']['urlVerified'])
                self.assertTrue(run['result']['markerVerified'])
                self.assertEqual(run['result']['captureScope'], 'verified-test-page-content')
        screenshot = ROOT / report['screenshot']['path']
        self.assertEqual(hashlib.sha256(screenshot.read_bytes()).hexdigest(), report['screenshot']['sha256'])
        self.assertFalse(report['permissionRevokeRestoreVerified'])
        self.assertFalse(report['piModelPlanningVerified'])

    def test_permission_completion_requires_both_real_gui_recovery_cycles(self):
        report = json.loads((ROOT / 'probes/m01/evidence/desktop-permission-recovery.json').read_text())
        self.assertTrue(report['allPermissionCyclesComplete'])
        for kind, revoked_key, other_key in [
            ('screen', 'screenCaptureGranted', 'accessibilityGranted'),
            ('accessibility', 'accessibilityGranted', 'screenCaptureGranted')]:
            case = report[kind]
            self.assertTrue(case['cycleComplete'])
            revoked = case['revoked']['report']
            self.assertEqual(revoked['launchContext'], 'GUI application command')
            self.assertEqual(revoked['status'], 'blocked')
            self.assertEqual(revoked['reason'], 'system-permission-required')
            self.assertFalse(revoked[revoked_key])
            self.assertTrue(revoked[other_key])
            self.assertFalse(case['revoked']['screenshotExists'])
            restored = case['restored']['report']
            self.assertEqual(restored['status'], 'passed')
            self.assertTrue(restored['keyboardNavigation'])
            self.assertTrue(restored['urlVerified'])
            self.assertTrue(restored['markerVerified'])
            self.assertEqual(restored['captureScope'], 'verified-test-page-content')
            self.assertTrue(case['restored']['screenshotExists'])
            self.assertNotEqual(case['revoked']['id'], case['restored']['id'])
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        self.assertRegex(plan, r'- \[x\] M01\.6[^\n]*证据：[^\n]*E15')
        self.assertIn('- [ ] M01 整体验收', plan)
        self.assertIn('- [ ] M01.7', plan)

    def test_gui_exit_evidence_does_not_complete_crash_or_coordinate_acceptance(self):
        report = json.loads((ROOT / 'probes/m01/evidence/desktop-gui-exit.json').read_text())
        acceptance = report['acceptance']
        self.assertEqual(acceptance['status'], 'passed')
        self.assertTrue(acceptance['piActiveBeforeExit'])
        self.assertTrue(acceptance['hostProcessExited'])
        self.assertTrue(acceptance['piProcessExited'])
        self.assertFalse(acceptance['realProviderVerified'])
        self.assertTrue(report['unitTests']['postShutdownSpawnRejected'])
        self.assertTrue(report['unitTests']['sigkillFallbackVerified'])
        self.assertTrue(report['unitTests']['unrelatedProcessUntouched'])
        self.assertTrue(report['unitTests']['largeStderrDrained'])
        self.assertTrue(report['unitTests']['descendantOutputWaitBounded'])
        self.assertFalse(report['limits']['guiCrashCleanupVerified'])
        self.assertFalse(report['limits']['retinaAndMultiDisplayCoordinatesVerified'])
        self.assertFalse(report['limits']['m01_7Complete'])
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        self.assertIn('| E16 |', plan)
        self.assertIn('- [ ] M01.7', plan)

    def test_gui_crash_evidence_covers_runtime_chain_without_coordinate_acceptance(self):
        report = json.loads((ROOT / 'probes/m01/evidence/desktop-gui-crash.json').read_text())
        acceptance = report['acceptance']
        self.assertEqual(acceptance['status'], 'passed')
        self.assertEqual(acceptance['crashTrigger'],
                         'SIGKILL only to the packaged probe process spawned by this verification')
        self.assertTrue(acceptance['piActiveBeforeCrash'])
        self.assertTrue(acceptance['appProcessExited'])
        self.assertTrue(acceptance['hostProcessExited'])
        self.assertTrue(acceptance['piProcessExited'])
        self.assertFalse(acceptance['realProviderVerified'])
        self.assertEqual(report['verificationTests']['ownedProcessCleanupPassed'], 4)
        self.assertTrue(report['verificationTests']['cleanupWaitsForOwnedProcessExit'])
        self.assertTrue(report['verificationTests']['cleanupFailureIsReported'])
        self.assertTrue(report['verificationTests']['childExitWaitBounded'])
        self.assertTrue(report['verificationTests']['rejectedExitReturnedAsCleanupError'])
        self.assertFalse(report['cleanupPath']['productionCodeChangeRequired'])
        self.assertFalse(report['limits']['retinaAndMultiDisplayCoordinatesVerified'])
        self.assertFalse(report['limits']['m01_7Complete'])
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        self.assertIn('| E17 |', plan)
        self.assertRegex(plan, r'- \[x\] M01\.7b[^\n]*证据：[^\n]*E17')
        self.assertIn('- [ ] M01.7', plan)

    def test_required_documents_are_nonempty_utf8(self):
        for name in ('AGENTS.md', 'operatelog.md', 'PLAN.md'):
            with self.subTest(name=name):
                self.assertTrue((ROOT / name).read_text(encoding='utf-8').strip())

    def test_five_numbered_rules_and_required_obligations(self):
        text = (ROOT / 'AGENTS.md').read_text(encoding='utf-8')
        rules = re.findall(r'^([1-5])\. (.+)$', text, re.MULTILINE)
        self.assertEqual([number for number, _ in rules], list('12345'))
        expected = [('Git commit', '回滚'), ('测试', '验收', '全部通过'),
                    ('operatelog.md', '北京时间', '密码', '令牌', '原始抓包载荷'),
                    ('PLAN.md', '依赖', '证据', '解除条件'), ('推送', 'GitHub')]
        for (_, rule), terms in zip(rules, expected):
            for term in terms:
                with self.subTest(term=term):
                    self.assertIn(term, rule)

    def test_testing_policy_is_scoped_to_changed_and_directly_affected_parts(self):
        rules = (ROOT / 'AGENTS.md').read_text(encoding='utf-8')
        self.assertIn('本次改动及直接受影响部分', rules)
        self.assertIn('开发、交付和安装更新均不默认运行全量测试', rules)
        self.assertIn('只有用户明确要求时才运行全量测试', rules)
        self.assertNotIn('相关测试、现有全部测试及对应实际验收必须全部通过', rules)
        self.assertIn('运行本次相关测试与对应实际验收', rules)

    def test_log_records_required_audit_fields(self):
        text = (ROOT / 'operatelog.md').read_text(encoding='utf-8')
        self.assertRegex(text, r'\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} \+08:00')
        for field in ('修改或新增内容', '遇到的难题', '处理方式', '验证结果', '遗留问题', '对应 Git 提交'):
            self.assertIn('- ' + field + '：', text)
        self.assertNotIn('待执行本轮自动检查', text)

    def test_push_status_has_log_and_acceptance_evidence(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        log = (ROOT / 'operatelog.md').read_text(encoding='utf-8')
        if '远程推送受阻：' in plan:
            self.assertIn('- [ ] 推送 origin/main', plan)
            self.assertIn('解除条件', plan)
            self.assertIn('HTTP 403', log)
        if '- [x] 推送 origin/main' in plan:
            self.assertIn('git ls-remote', plan)
            hashes = re.findall(r'`([0-9a-f]{40})`', plan)
            self.assertTrue(hashes)
            self.assertIn(hashes[-1], log)
            self.assertIn('远程推送阻塞已解除', plan)

    def test_plan_contains_dependencies_and_acceptance_evidence(self):
        text = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        for term in ('依赖', '验收标准', '证据', '受阻原因', '解除条件'):
            self.assertIn(term, text)
        self.assertRegex(text, r'- \[x\]')
        self.assertRegex(text, r'- \[ \]')


    def test_mvp_stages_have_ordered_dependencies_and_acceptance(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        stages = re.findall(r'^### (M\d{2})｜[^\n]+\n(.*?)(?=^### |^## |\Z)',
                            plan, re.MULTILINE | re.DOTALL)
        self.assertEqual([stage for stage, _ in stages],
                         [f'M{i:02}' for i in range(1, 10)])
        seen = set()
        for stage, body in stages:
            with self.subTest(stage=stage):
                dependency = re.search(r'^依赖：(.+)$', body, re.MULTILINE)
                self.assertIsNotNone(dependency)
                for required in re.findall(r'M\d{2}', dependency.group(1)):
                    self.assertIn(required, seen, '依赖必须存在且先于当前阶段')
                self.assertIn('测试与实际验收：', body)
                self.assertIn('- [ ] ' + stage, body)
                seen.add(stage)

    def test_mvp_completed_subtasks_require_evidence(self):
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        stages = plan.split('## MVP 开发任务', 1)[1]
        for line in re.findall(r'^- \[x\].+$', stages, re.MULTILINE):
            self.assertIn('证据：', line)
            evidence_ids = re.findall(r'E\d{2}', line)
            self.assertTrue(evidence_ids)
            for evidence_id in evidence_ids:
                self.assertIn('| ' + evidence_id + ' |', plan)
        self.assertIn('- [ ] M01 整体验收', stages)
        self.assertIn('- [x] M01.6', stages)
        self.assertIn('- [ ] M01.8', stages)
        rows = re.findall(r'^\| (A\d{2}) \|.*?\| ([^|]+) \|$',
                          plan, re.MULTILINE)
        self.assertEqual([row[0] for row in rows],
                         [f'A{i:02}' for i in range(1, 11)])
        self.assertTrue(all(status.strip() == '未执行' for _, status in rows))

    def test_confirmed_execution_constraints_are_consistent(self):
        agents = (ROOT / 'AGENTS.md').read_text(encoding='utf-8')
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        for term in ('Tauri 2', 'Electron', 'uni-app x', 'PI',
                     'GLM Coding Plan', 'OpenAI 中转站', '两轮修复',
                     '无需', '同一 Wi-Fi', '同一', '串行', '全局',
                     '停止', '凭据', '体积'):
            with self.subTest(term=term):
                self.assertIn(term, agents)
                self.assertIn(term, plan)
        self.assertNotIn('当前受阻原因：用户尚未提供业务开发', plan)

    def test_each_log_entry_has_audit_fields_and_commit_reference(self):
        log = (ROOT / 'operatelog.md').read_text(encoding='utf-8')
        entries = re.split(r'^## ', log, flags=re.MULTILINE)[1:]
        self.assertGreaterEqual(len(entries), 4)
        for entry in entries:
            with self.subTest(entry=entry.splitlines()[0]):
                correction = json.loads((ROOT / 'docs/evidence/desktop/p03-fork-restart-reverification.json').read_text())['timestampCorrection']
                normalized = entry
                if entry.splitlines()[0] == correction['originalHeading']:
                    self.assertIn('历史标题格式更正：' + correction['originalHeading'], log)
                    self.assertFalse(correction['timeValueChanged'])
                    normalized = correction['normalizedPrefix'] + entry[len('2026-11-26 14:35:35+08:00'):]
                self.assertRegex(normalized, r'^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} \+08:00')
                for field in ('修改或新增内容', '遇到的难题', '处理方式',
                              '验证结果', '遗留问题', '对应 Git 提交'):
                    self.assertIn('- ' + field + '：', entry)

    def test_m01_report_does_not_confuse_fixture_terminal_and_gui_acceptance(self):
        report = json.loads((ROOT / 'probes/m01/evidence/report.json').read_text())
        self.assertEqual(report['packagedResult']['pi']['status'], 'passed')
        self.assertFalse(report['packagedResult']['pi']['realProviderVerified'])
        self.assertEqual(report['desktop']['captureScope'], 'probe-window-only')
        self.assertFalse(report['normalGuiLaunch']['desktopInputVerified'])
        self.assertFalse(report['normalGuiLaunch']['screenCaptureGranted'])
        self.assertFalse(report['normalGuiLaunch']['accessibilityGranted'])
        screenshot = ROOT / 'probes/m01/evidence/native-window.png'
        self.assertEqual(hashlib.sha256(screenshot.read_bytes()).hexdigest(),
                         report['desktop']['screenshotSha256'])
        self.assertGreater(report['sizes']['appLogicalBytes'], report['sizes']['nodeBytes'])
        self.assertGreater(report['sizes']['appAllocatedBytes'], 0)


    def test_ios_preflight_distinguishes_usb_pairing_from_app_acceptance(self):
        preflight = json.loads((ROOT / 'probes/m01/evidence/ios-preflight.json').read_text())
        self.assertEqual(set(preflight['device']), {
            'platform', 'productType', 'osVersion', 'pairingState', 'transportType',
            'tunnelState', 'developerModeStatus'})
        self.assertEqual(preflight['device']['pairingState'], 'paired')
        self.assertEqual(preflight['device']['tunnelState'], 'connected')
        self.assertFalse(preflight['appInstalledByThisCheck'])
        self.assertFalse(preflight['lanVerified'])
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        self.assertIn('| E06 |', plan)
        if (preflight['device']['developerModeStatus'] != 'enabled'
                or preflight['validCodeSigningIdentities'] == 0):
            self.assertIn('- [ ] M01.8', plan)
        self.assertNotIn('当前无连接设备', plan)
        self.assertNotIn('devicectl 无设备', plan)

    def test_enabled_developer_mode_does_not_claim_signed_app_or_lan_acceptance(self):
        evidence = json.loads((ROOT / 'probes/m01/evidence/ios-preflight-enabled.json').read_text())
        self.assertEqual(evidence['device']['developerModeStatus'], 'enabled')
        self.assertEqual(evidence['device']['tunnelState'], 'connected')
        self.assertFalse(evidence['appInstalledByThisCheck'])
        self.assertFalse(evidence['lanVerified'])
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        self.assertIn('| E07 |', plan)
        if evidence['validCodeSigningIdentities'] == 0:
            self.assertIn('- [ ] M01.8', plan)
            historical_row = re.search(r'^\| E07 \|.*$', plan, re.MULTILINE)
            self.assertIsNotNone(historical_row)
            self.assertRegex(historical_row.group(0), r'有效签名身份.*0')

    def test_display_evidence_limits_acceptance_to_own_window(self):
        evidence = json.loads((ROOT / 'probes/m01/evidence/desktop-displays.json').read_text())
        self.assertEqual(evidence['status'], 'passed')
        self.assertFalse(evidence['displays']['inputInjected'])
        self.assertEqual({item['screenScale'] for item in evidence['displayTests']}, {1, 2})
        for item in evidence['displayTests']:
            self.assertTrue(item['inputVerified'])
            self.assertTrue(item['clickVerified'])
            self.assertEqual(item['captureScale'], item['screenScale'])
        self.assertTrue(any(item['clickPoint']['x'] < 0 for item in evidence['displayTests']))
        self.assertTrue(all(value is False for value in evidence['limits'].values()))
        self.assertIn('- [ ] M01.7 ', (ROOT / 'PLAN.md').read_text())

    def test_signing_identity_readiness_is_not_app_install_acceptance(self):
        evidence = json.loads((ROOT / 'probes/m01/evidence/ios-signing-ready.json').read_text())
        signing = evidence['signing']
        self.assertEqual(signing['validIdentitiesBeforeRepair'], 0)
        self.assertGreaterEqual(signing['validIdentitiesAfterRepair'], 1)
        self.assertTrue(signing['appleDevelopmentIdentityDetected'])
        self.assertEqual(signing['officialIntermediateVerifyExitCode'], 0)
        self.assertFalse(signing['trustSettingsChanged'])
        self.assertFalse(signing['privateKeyExported'])
        self.assertFalse(evidence['appInstalledByThisCheck'])
        self.assertFalse(evidence['lanVerified'])
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        self.assertIn('| E08 |', plan)
        self.assertIn('- [ ] M01.8 验证', plan)

    def test_mobile_runtime_evidence_keeps_http_separate_from_product_acceptance(self):
        report = json.loads((ROOT / 'probes/m01/evidence/ios-mobile-runtime.json').read_text())
        self.assertTrue(report['base']['appInstalled'])
        self.assertTrue(report['base']['appLaunchVerified'])
        self.assertTrue(report['base']['signedBaseVerified'])
        self.assertFalse(report['provisioning']['privateKeyExported'])
        self.assertTrue(report['lan']['healthVerified'])
        self.assertEqual(report['lan']['clientNetworkType'], 'wifi')
        self.assertFalse(report['lan']['serverRequestFromLoopback'])
        self.assertEqual(report['lan']['transport'], 'HTTP')
        self.assertFalse(report['lan']['agentTaskApiExposed'])
        self.assertIn('TLS certificate trust', report['notVerified'])
        plan = (ROOT / 'PLAN.md').read_text(encoding='utf-8')
        self.assertIn('- [ ] M01.8 验证完整手机通信', plan)
        self.assertIn('| E09 |', plan)
        self.assertIn('| E10 |', plan)

    def test_desktop_browser_preflight_does_not_claim_gui_acceptance(self):
        report = json.loads((ROOT / 'probes/m01/evidence/desktop-browser-preflight.json').read_text())
        self.assertTrue(report['prepared']['packagedBuildSucceeded'])
        self.assertTrue(report['prepared']['signatureVerified'])
        self.assertFalse(report['prepared']['privateKeyExported'])
        self.assertEqual(report['prepared']['capturePolicy'], 'verified-test-page-content')
        self.assertFalse(report['guiBrowserVerified'])
        self.assertFalse(report['permissionRevocationRecoveryVerified'])
        self.assertIn('| E11 |', (ROOT / 'PLAN.md').read_text(encoding='utf-8'))

    def test_desktop_installation_is_not_permission_or_browser_acceptance(self):
        report = json.loads((ROOT / 'probes/m01/evidence/desktop-installation.json').read_text())
        self.assertEqual(report['installedPath'], '/Applications/Moos M01 Probe.app')
        self.assertEqual(report['bundleId'], 'dev.moos.m01-probe')
        self.assertTrue(report['installedSignatureVerified'])
        self.assertTrue(report['guiLaunchVerified'])
        self.assertTrue(report['runningFromInstalledPath'])
        self.assertEqual(report['runningProbeInstances'], 1)
        self.assertEqual(report['guiPiFixtureStatus'], 'passed')
        self.assertFalse(report['realProviderVerified'])
        self.assertFalse(report['guiBrowserVerified'])
        self.assertFalse(report['observedPermissions']['screenCaptureGranted'])
        self.assertFalse(report['observedPermissions']['accessibilityGranted'])


    def test_native_terminal_boundaries_and_bundled_license_are_recorded(self):
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('- [x] P02.8 ', plan)
        self.assertIn('- [ ] P02.9 ', plan)
        report = json.loads((ROOT / 'docs/evidence/desktop/p02-native-terminal.json').read_text())
        for field in ('normalQuitOwnedProcessesGone', 'projectRemovalOtherProjectSurvives',
                      'twoTabsOutputIsolated', 'interruptAndContinue', 'relaunchDoesNotReplayCommands'):
            self.assertTrue(report['gui'][field])
        self.assertFalse(report['gui']['newPaidTaskSubmitted'])
        self.assertEqual(report['boundaries']['perProjectTabs'], 4)
        self.assertTrue(report['build']['allRegularFilesMatchBuiltBundle'])
        notices = (ROOT / 'THIRD_PARTY_NOTICES.md').read_text()
        for text in ('portable-pty 0.9.0', '@xterm/xterm 6.0.0', '2018 Wez Furlong', 'The xterm.js authors'):
            self.assertIn(text, notices)
        spec = (ROOT / 'docs/superpowers/specs/2026-11-06-native-terminal.md').read_text()
        for text in ('1MiB', '4个', '8个', '不自动重放', '目录锁', '强制SIGKILL', 'P02.9'):
            self.assertIn(text, spec)


    def test_owner_death_evidence_does_not_claim_gui_or_real_usage(self):
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('- [ ] P02.9 ', plan)
        self.assertIn('| E27 |', plan)
        report = json.loads((ROOT / 'docs/evidence/desktop/p02-owner-death.json').read_text())
        self.assertEqual(report['packagedRuntime']['shortTasks'], 20)
        self.assertGreater(report['packagedRuntime']['longElapsedMs'], 600000)
        self.assertTrue(report['packagedRuntime']['fixtureUsageOnly'])
        self.assertFalse(report['packagedRuntimeOwnerDeath']['guiAppKilled'])
        self.assertFalse(report['remaining']['detachedDaemonsCovered'])
        self.assertFalse(report['remaining']['realProviderUsageVerified'])
        self.assertEqual(report['nativePty']['releaseGuardianSuitePassed'], 6)
        spec = (ROOT / 'docs/superpowers/specs/2026-11-06-pty-owner-death.md').read_text()
        for term in ('CLOEXEC', 'SID', '目录锁', '不能代替', 'P02.9'):
            self.assertIn(term, spec)


    def test_gui_stability_evidence_keeps_remaining_acceptance_open(self):
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('- [ ] P02.9 ', plan)
        self.assertIn('| E28 |', plan)
        report = json.loads((ROOT / 'docs/evidence/desktop/p02-gui-stability.json').read_text())
        self.assertEqual(report['gui']['shortTaskCount'], 20)
        self.assertGreater(report['gui']['longElapsedMs'], 600000)
        self.assertEqual(report['gui']['longHeartbeats'], 40)
        self.assertEqual(report['installedAppSigkill']['remainingPids'], [])
        self.assertTrue(report['installedAppSigkill']['unrelatedSurvived'])
        self.assertTrue(report['installedAppSigkill']['proxyClosed'])
        self.assertTrue(report['build']['allRegularFilesMatch'])
        self.assertTrue(report['plugins']['crashFixtureUninstalledWithUserActionTimeConfirmation'])
        self.assertFalse(report['realProvider']['requestSent'])
        self.assertFalse(report['realProvider']['usageVerified'])
        self.assertFalse(report['plugins']['themeAppliedMarkerOnFallbackSynchronized'])
        followup = report['realProviderFollowup']
        self.assertTrue(followup['requestSucceeded'])
        self.assertEqual(followup['inputTokens'], 208)
        self.assertEqual(followup['outputTokens'], 8)
        self.assertEqual(followup['cacheReadTokens'], 25856)
        self.assertIsNone(followup['costUsd'])
        self.assertFalse(followup['glmVerified'])
        self.assertFalse(followup['billingReconciled'])


    def test_selection_state_fix_has_real_gui_evidence_and_remaining_scope(self):
        report = json.loads((ROOT / 'docs/evidence/desktop/p02-selection-state.json').read_text())
        for key in ('missingKeyErrorVisibleBeforeSwitch', 'conversationSwitchClearsError',
                    'projectSwitchClearsError', 'defaultThemeMarkedAppliedAfterLocalThemeDisabled', 'graphiteRestored'):
            self.assertTrue(report['gui'][key])
        self.assertFalse(report['gui']['newModelRequestSent'])
        self.assertFalse(report['limits']['p029Complete'])
        self.assertTrue(report['build']['allRegularFilesMatch'])
        self.assertIn('| E29 |', (ROOT / 'PLAN.md').read_text())


    def test_electron_moos_icon_source_is_square_rgba(self):
        import struct
        data = (ROOT / 'apps/electron/assets/moos-icon-v1.png').read_bytes()
        self.assertEqual(data[:8], b'\x89PNG\r\n\x1a\n')
        width, height, depth, color = struct.unpack('>IIBB', data[16:26])
        self.assertEqual(width, height)
        self.assertGreaterEqual(width, 1024)
        self.assertEqual((depth, color), (8, 6))


    def test_packaged_moos_icon_uses_electron_owned_assets(self):
        import struct
        assets = ROOT / 'apps/electron/assets'
        sidebar = (assets / 'sidebar-icon.png').read_bytes()
        self.assertEqual(sidebar[:8], b'\x89PNG\r\n\x1a\n')
        self.assertEqual(struct.unpack('>II', sidebar[16:24]), (32, 32))
        data = (assets / 'moos.icns').read_bytes()
        self.assertEqual(data[:4], b'icns')
        self.assertEqual(struct.unpack('>I', data[4:8])[0], len(data))
        packager = (ROOT / 'apps/electron/prepare-local.mjs').read_text()
        for name in ('sidebar-icon.png', 'moos.icns'):
            self.assertIn(f"join(source, 'assets', '{name}')", packager)
        self.assertFalse((ROOT / 'apps/desktop').exists())
        self.assertTrue((ROOT / 'probes/m01/desktop/src-tauri/Cargo.toml').is_file())

    def test_full_dsh_design_keeps_scope_and_rightbar_confirmation_explicit(self):
        plan = (ROOT / 'PLAN.md').read_text()
        spec = (ROOT / 'docs/superpowers/specs/2026-11-07-dsh-full-frontend-design.md').read_text()
        for number in range(1, 6):
            self.assertIn(f'- [x] P03.{number} ', plan)
        for term in ('右栏按需打开', 'Codex', 'Moos UI Adapter', 'fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159',
                     '不安装或启动DSH服务', 'private/credentials.json', '逐页对照', 'MIT'):
            self.assertIn(term, spec)
        self.assertIn('尚未实施', spec)


    def test_dsh_transplant_records_source_license_and_installed_gui_limits(self):
        report = json.loads((ROOT / 'docs/evidence/desktop/p03-dsh-frontend.json').read_text())
        self.assertTrue(report['build']['allRegularFilesMatch'])
        self.assertEqual(report['process']['nodeHostsOwnedByApp'], 1)
        self.assertFalse(report['process']['newProductionWebServer'])
        self.assertEqual(len(report['gui']['settingsSections']), 9)
        for field in ('rightInitiallyClosed', 'rightFilesTaskPluginTabs', 'halfScreenRightOverlayVisibleAndCloseable',
                      'localPiWriteAndBashTaskSucceeded', 'toolCancellation', 'cancelledToolExited', 'graphiteRestored'):
            self.assertTrue(report['gui'][field])
        self.assertFalse(report['limits']['allOriginalStatesPixelCompared'])
        self.assertFalse(report['limits']['arbitraryFileEditorOrGitAdded'])
        notice = (ROOT / 'docs/third-party/dsh-full-frontend-sources.md').read_text()
        self.assertIn('Copyright (c) 2026 DeepSeek', notice)
        self.assertIn('Permission is hereby granted', notice)
        self.assertIn('layout/dsh-columns.ts', notice)

    def test_pi_online_benchmark_records_matched_inputs_and_separate_acceptance(self):
        report = json.loads((ROOT / 'docs/evidence/desktop/p03-pi-crossfile-benchmark.json').read_text())
        self.assertIn('| E52 |', (ROOT / 'PLAN.md').read_text())
        self.assertEqual(report['case']['allowedFiles'], ['parse-count.mjs', 'summary.mjs', 'summary.test.mjs'])
        self.assertEqual(report['case']['independentTests'], 5)
        self.assertEqual(report['model'], 'gpt-6.1-sol')
        self.assertEqual(report['effort'], 'high')
        self.assertTrue(report['sameEndpointAndCredential'])
        self.assertFalse(report['limits']['cacheControlled'])
        self.assertFalse(report['limits']['supportsGeneralSpeedClaim'])
        moos, dsh = report['moos'], report['dsh']
        self.assertEqual([moos['mode'], dsh['mode']], ['electron-gui', 'headless'])
        self.assertEqual(moos['baselineTree'], dsh['baselineTree'])
        self.assertEqual(moos['promptSha256'], dsh['promptSha256'])
        self.assertEqual(moos['toolAcceptance']['npmTest'], 'sandbox-denied')
        self.assertEqual(moos['toolAcceptance']['nodeTest'], 'passed')
        self.assertEqual(dsh['toolAcceptance']['npmTest'], 'passed')
        self.assertGreater(moos['approvalWaitMs'], 0)
        self.assertEqual(moos['requestSpanMs'] - moos['approvalWaitMs'], moos['requestSpanExcludingApprovalMs'])
        for side in (moos, dsh):
            self.assertEqual(side['requests'], side['http200'])
            self.assertEqual(side['totalTokens'], side['inputTokens'] + side['outputTokens'])
            self.assertLessEqual(side['cacheReadTokens'], side['inputTokens'])
            self.assertLess(side['firstActionMs'], side['requestSpanMs'])
            self.assertEqual(side['changedFiles'], report['case']['allowedFiles'])
            self.assertEqual(side['publicTests']['exit'], 0)
            self.assertEqual(side['publicTests']['failed'], 0)
            self.assertEqual(side['independentTests']['passed'], report['case']['independentTests'])
            self.assertEqual(side['independentTests']['failed'], 0)


    def test_pi_desktop_benchmark_compares_native_apps_on_matching_inputs(self):
        report = json.loads((ROOT / 'docs/evidence/desktop/p03-pi-desktop-benchmark.json').read_text())
        reference = json.loads((ROOT / 'docs/evidence/desktop/p03-pi-crossfile-benchmark.json').read_text())
        self.assertIn('| E55 |', (ROOT / 'PLAN.md').read_text())
        self.assertEqual(report['runOrder'], ['dsh', 'moos'])
        for field in ('model', 'effort', 'case'):
            self.assertEqual(report[field], reference[field])
        self.assertTrue(report['sameEndpointAndCredential'])
        self.assertEqual(report['permissionLabel'], '工作区内修改')
        self.assertTrue(report['limits']['sameApplicationMode'])
        self.assertFalse(report['limits']['supportsGeneralSpeedClaim'])
        self.assertFalse(report['limits']['cacheControlled'])
        self.assertEqual(report['limits']['pairedSamples'], 1)
        self.assertEqual(report['moos']['taskStatus'], 'succeeded')
        self.assertEqual(report['dsh']['taskStatus'], 'completed')
        for name in report['runOrder']:
            side = report[name]
            self.assertEqual(side['mode'], 'electron-gui')
            self.assertEqual(side['baselineTree'], reference[name]['baselineTree'])
            self.assertEqual(side['promptSha256'], reference[name]['promptSha256'])
            self.assertGreater(side['requests'], 0)
            for field in ('effectiveHighRequests', 'http200', 'usageResponses'):
                self.assertEqual(side[field], side['requests'])
            self.assertLess(side['firstActionMs'], side['requestSpanMs'])
            self.assertEqual(side['totalTokens'], side['inputTokens'] + side['outputTokens'])
            self.assertLessEqual(side['cacheReadTokens'], side['inputTokens'])
            self.assertEqual(side['changedFiles'], report['case']['allowedFiles'])
            self.assertEqual(side['toolAcceptance']['npmTest'], 'passed')
            self.assertEqual(side['toolAcceptance']['approvalRequests'], 0)
            self.assertEqual(side['publicTests']['exit'], 0)
            self.assertEqual(side['independentTests'], {
                'passed': report['case']['independentTests'], 'failed': 0, 'exit': 0,
            })


    def test_pi_desktop_multiturn_comparison_records_each_round(self):
        report = json.loads((ROOT / 'docs/evidence/desktop/p03-pi-desktop-multiturn.json').read_text())
        reference = json.loads((ROOT / 'docs/evidence/desktop/p03-pi-desktop-benchmark.json').read_text())
        self.assertIn('| E58 |', (ROOT / 'PLAN.md').read_text())
        self.assertEqual(report['runOrder'], list(reversed(reference['runOrder'])))
        for field in ('model', 'effort', 'permissionLabel', 'sameEndpointAndCredential'):
            self.assertEqual(report[field], reference[field])
        self.assertEqual(report['mode'], 'electron-gui')
        self.assertFalse(report['limits']['cacheControlled'])
        self.assertFalse(report['limits']['supportsGeneralSpeedClaim'])
        for name, status in (('moos', 'succeeded'), ('dsh', 'completed')):
            side = report[name]
            self.assertTrue(side['sameSession'])
            initial, followup = side['rounds']
            self.assertEqual(initial['promptSha256'], reference[name]['promptSha256'])
            self.assertNotEqual(initial['promptSha256'], followup['promptSha256'])
            self.assertNotEqual(initial['diffSha256'], followup['diffSha256'])
            for turn in side['rounds']:
                self.assertEqual(turn['taskStatus'], status)
                self.assertEqual(turn['baselineTree'], reference[name]['baselineTree'])
                self.assertEqual(turn['changedFiles'], report['allowedFiles'])
                self.assertGreater(turn['requests'], 0)
                self.assertEqual(turn['http200'], turn['requests'])
                self.assertLess(turn['firstActionMs'], turn['requestSpanMs'])
                self.assertEqual(turn['totalTokens'], turn['inputTokens'] + turn['outputTokens'])
                self.assertTrue(turn['npmTestPassedInApp'])
                self.assertEqual(turn['approvalRequests'], 0)
                self.assertEqual(turn['projectTests']['exit'], 0)
                self.assertEqual(turn['baselineIndependentTests'], {'passed': 5, 'failed': 0, 'exit': 0})
            self.assertEqual(followup['optionsIndependentTests'], {'passed': 4, 'failed': 0, 'exit': 0})
        self.assertEqual(report['moos']['rounds'][1]['promptSha256'], report['dsh']['rounds'][1]['promptSha256'])


    def test_pi_vision_probe_keeps_provider_capabilities_and_product_scope_separate(self):
        evidence = ROOT / 'docs/evidence/desktop/p03-pi-vision-provider-probe.json'
        report = json.loads(evidence.read_text())
        self.assertIn('| E62 |', (ROOT / 'PLAN.md').read_text())
        self.assertEqual(report['mode'], 'isolated-pi-sdk-probe')
        self.assertFalse(report['limits']['productImageInputVerified'])
        self.assertFalse(report['limits']['otherModelCapabilitiesVerified'])
        self.assertFalse(report['limits']['glmRejectionReasonVerified'])
        self.assertEqual(report['case']['stripes'], 6)
        self.assertTrue(report['case']['independentRandomImagePerService'])
        gpt, glm = report['providers']
        self.assertNotEqual(gpt['imageSha256'], glm['imageSha256'])
        for provider in (gpt, glm):
            control, image = provider['control'], provider['image']
            self.assertTrue(control['exact'])
            self.assertFalse(control['requests'][0]['containsImage'])
            self.assertEqual(control['requests'][0]['status'], 200)
            for sample in (control, image):
                self.assertEqual(len(sample['requests']), 1)
                self.assertEqual(sample['requests'][0]['model'], provider['model'])
                self.assertEqual(sample['tools'], 0)
            self.assertTrue(image['requests'][0]['containsImage'])
        self.assertEqual((gpt['model'], gpt['api']), ('gpt-6.1-sol', 'openai-responses'))
        self.assertEqual(gpt['image']['requests'][0]['reasoningEffort'], 'high')
        self.assertEqual(gpt['image']['requests'][0]['status'], 200)
        self.assertTrue(gpt['image']['exact'])
        self.assertEqual((glm['model'], glm['api']), ('glm-5.3', 'openai-completions'))
        self.assertEqual(glm['image']['requests'][0]['status'], 400)
        self.assertFalse(glm['image']['exact'])

    def test_pi_desktop_attachments_record_gui_routing_and_recovery_separately_from_benchmarks(self):
        evidence = ROOT / 'docs/evidence/desktop/p03-pi-desktop-attachments.json'
        report = json.loads(evidence.read_text())
        self.assertIn('| E65 |', (ROOT / 'PLAN.md').read_text())
        self.assertEqual(report['mode'], 'electron-gui')
        self.assertEqual(report['modelSelection'], 'auto')
        self.assertTrue(report['nativeFilePicker'])
        image, text = report['turns']
        self.assertEqual((image['attachment'], image['model']), ('image/png', 'gpt-6.1-sol'))
        self.assertEqual((text['attachment'], text['model']), ('text/plain', 'glm-5.3'))
        for turn in (image, text):
            self.assertEqual(turn['status'], 'succeeded')
            self.assertTrue(turn['exactAnswer'])
            self.assertEqual(turn['toolCalls'], 0)
            self.assertGreater(turn['reportedTotalTokens'], 0)
            self.assertRegex(turn['sha256'], r'^[0-9a-f]{64}$')
        self.assertEqual(report['afterRestart'], {
            'sameConversation': True, 'attachmentsAndAnswersVisible': True,
            'taskCount': len(report['turns']), 'usageEventCount': len(report['turns']),
        })
        self.assertEqual(report['defaultInstalledExtensions'], ['@linxin666/dsh-client-ui-skin-center'])
        self.assertTrue(report['addPluginEntryVisible'])
        self.assertFalse(report['limits']['supportsSpeedComparison'])

    def test_pi_desktop_ledger_benchmark_uses_equal_scope_and_independent_acceptance(self):
        evidence = ROOT / 'docs/evidence/desktop/p03-pi-desktop-ledger-benchmark.json'
        report = json.loads(evidence.read_text())
        self.assertIn('| E66 |', (ROOT / 'PLAN.md').read_text())
        self.assertEqual(report['runOrder'], ['dsh', 'moos'])
        self.assertEqual((report['model'], report['effort']), ('gpt-6.1-sol', 'high'))
        self.assertTrue(report['sameEndpointAndCredential'])
        self.assertEqual(report['permissionLabel'], '工作区内修改')
        moos, dsh = report['moos'], report['dsh']
        self.assertEqual(moos['baselineTree'], dsh['baselineTree'])
        self.assertEqual(moos['promptSha256'], dsh['promptSha256'])
        self.assertEqual(len(report['case']['allowedFiles']), 5)
        self.assertEqual(report['case']['independentTestsFailedOnBaseline'], 8)
        self.assertTrue(dsh['includesTitleRequest'])
        for side, status in ((moos, 'succeeded'), (dsh, 'completed')):
            self.assertEqual(side['mode'], 'electron-gui')
            self.assertEqual(side['taskStatus'], status)
            self.assertEqual(side['changedFiles'], report['case']['allowedFiles'])
            self.assertEqual(side['independentTests'], {'passed': 11, 'failed': 0, 'exit': 0})
            self.assertEqual(side['publicTests']['exit'], 0)
            self.assertEqual(side['toolAcceptance'], {
                'npmTest': 'passed', 'approvalRequests': 0, 'gitDiffCheck': 'passed',
            })
            for field in ('effectiveHighRequests', 'http200', 'usageResponses'):
                self.assertEqual(side[field], side['requests'])
            self.assertEqual(side['totalTokens'], side['inputTokens'] + side['outputTokens'])
            self.assertLess(side['longestRequestMs'], side['requestSpanMs'])
        self.assertEqual(report['limits']['pairedSamples'], 1)
        self.assertFalse(report['limits']['cacheControlled'])
        self.assertFalse(report['limits']['supportsGeneralSpeedClaim'])

    def test_pi_electron_installation_distinguishes_local_acceptance_from_distribution(self):
        evidence = ROOT / 'docs/evidence/desktop/p03-pi-electron-installation.json'
        report = json.loads(evidence.read_text())
        self.assertIn('| E67 |', (ROOT / 'PLAN.md').read_text())
        self.assertEqual(report['installedPath'], '/Applications/Moos.app')
        self.assertNotEqual(report['guiAcceptancePath'], report['installedPath'])
        self.assertEqual(report['bundleId'], 'dev.moos.agent.electron')
        self.assertRegex(report['sourceCommit'], r'^[0-9a-f]{40}$')
        bundle = report['bundle']
        self.assertEqual(bundle['signatureType'], 'ad-hoc')
        self.assertTrue(bundle['strictDeepSignatureVerified'])
        self.assertTrue(bundle['allRegularFilesAndSymlinksMatch'])
        self.assertTrue(bundle['localZipIntegrityVerified'])
        self.assertTrue(bundle['runtimeBundled'])
        self.assertLess(bundle['localZipBytes'], bundle['logicalFileBytes'])
        self.assertLess(bundle['logicalFileBytes'], bundle['diskAllocatedKiB'] * 1024)
        acceptance = report['acceptance']
        self.assertTrue(acceptance['launchFromInstalledPathVerified'])
        self.assertTrue(acceptance['sameBundleRestoredToInstalledPath'])
        self.assertTrue(acceptance['isolatedUserData'])
        self.assertEqual(acceptance['onlineModel'], 'glm-5.3')
        self.assertEqual(acceptance['successfulTools'], ['write', 'bash'])
        self.assertEqual(acceptance['taskStatus'], 'succeeded')
        self.assertTrue(acceptance['appHostAndHelpersExited'])
        self.assertTrue(acceptance['sameConversationReopened'])
        self.assertEqual(acceptance['taskCountAfterRestart'], 1)
        self.assertEqual(acceptance['defaultInstalledExtensions'], ['@linxin666/dsh-client-ui-skin-center'])
        self.assertTrue(acceptance['addPluginEntryVisible'])
        self.assertTrue(all(value is False for value in report['limits'].values()))


class TaskTimeoutQueueTests(unittest.TestCase):
    """E125：任务超时强制执行与排队可见。"""

    def test_task_timeout_and_queue_visibility_evidence_is_complete_and_plan_referenced(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-task-timeout-queue.json').read_text())
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertEqual(evidence['id'], 'E125')
        self.assertIn('| E125 |', plan)
        self.assertIn('证据 E125。', plan)
        self.assertEqual(evidence['machine']['os'], 'macOS 27.0.1')
        self.assertTrue(evidence['trigger']['readOnlyDiagnosis'])
        self.assertIn('timeoutMs 仅在提交时校验并存储', ''.join(evidence['trigger']['defects']))
        impl = evidence['implementation']
        self.assertTrue(impl['timeoutEnforcedAtHeartbeat'])
        self.assertIn('排队等待不消耗预算', impl['timeoutClockStartsAtExecution'])
        self.assertIn('errorCode=timeout', impl['timeoutAction'])
        self.assertTrue(impl['timeoutCoveredByUnitTestsWithFakeClock'])
        self.assertEqual(impl['queuedCard']['selector'], '[data-moos-pi-process][data-moos-queued]')
        self.assertEqual(impl['queuedCard']['summary'], '排队中 · 前方 N 个任务')
        self.assertTrue(impl['noEventStreamAdditions'])
        self.assertTrue(impl['productionUntouched'])
        package = evidence['package']
        self.assertEqual(package['version'], '0.1.45')
        self.assertEqual(package['bundleId'], 'dev.moos.agent.electron')
        self.assertFalse(package['includesPiFixture'])
        self.assertIn('data-moos-queued', package['packagedSourceChecks'])
        unit = evidence['unit']['totals']
        self.assertEqual((unit['coreBefore'], unit['coreAfter']), (207, 210))
        self.assertEqual((unit['electronBefore'], unit['electronAfter']), (108, 110))
        validation = evidence['validation']
        for name in ['core', 'electron', 'native', 'bridge', 'skin']:
            self.assertEqual(validation[name]['failed'], 0, name)
        self.assertEqual(validation['electron']['pass'], 110)
        self.assertEqual(validation['core']['pass'], 210)
        self.assertEqual(validation['native']['pass'], 11)
        self.assertTrue(validation['validationJsonAllZero'])
        gui = evidence['gui']
        self.assertEqual(gui['run'], 'recovery-bZ9o2n')
        self.assertEqual(gui['alphaQueuedSummary'], '排队中 · 前方 0 个任务')
        self.assertEqual(gui['betaQueuedSummary'], '排队中 · 前方 1 个任务')
        self.assertEqual(gui['storeQueueAheadOfBetaAtSnapshot'], 1)
        self.assertTrue(gui['holdStillRunningWhileBetaQueued'])
        self.assertTrue(gui['allTasksSucceededAfterDrain'])
        self.assertTrue(gui['noTasksAddedAfterQuit'])
        self.assertEqual(gui['gracefulExit'], {'code': 0, 'signal': None, 'method': 'Page.close'})
        for field, value in gui['hashesSha256'].items():
            self.assertRegex(value, r'^[0-9a-f]{64}$', field)
        limits = evidence['limits']
        self.assertTrue(limits['timeoutNotExercisedInGui'])
        self.assertTrue(limits['installedNotUpdated'])  # 指撰写证据时（安装前）的状态
        deployment = evidence['deployment']
        self.assertTrue(deployment['authorized'].startswith('用户在 E125 交付后'))
        self.assertEqual(deployment['state'], 'success')
        self.assertEqual(deployment['successAtUtc'], '2026-11-11T23:40:51.687Z')
        self.assertEqual(deployment['successAtBeijing'], '2026-11-12 07:40:51 +08:00')
        self.assertEqual(deployment['installedVersion'], '0.1.45')
        self.assertEqual(deployment['originalShell'], '0.1.41')
        self.assertEqual(deployment['stoppedBackup']['filesVerified'], 6546)
        self.assertTrue(deployment['stoppedBackup']['backupVerified'])
        preserve = deployment['dataPreservation']
        self.assertEqual(preserve['beforeCounts'], preserve['afterCounts'])
        self.assertTrue(preserve['apiAndCredentialsIdentical'] and preserve['originalDatabaseRowsRetained'])
        installed = deployment['installedChecks']
        self.assertTrue(installed['loadedClientMatches'] and installed['hostRunning'])
        self.assertEqual(installed['installedMainProcesses'], 1)
        self.assertTrue(installed['timeoutEnforcementInInstalled'])
        self.assertTrue(installed['queuedCardInLiveClient'])
        self.assertTrue(installed['queueAheadReadModelInInstalled'])
        self.assertIn('succeeded', deployment['interruptedTaskTerminalState'])
        self.assertTrue(deployment['backupCleanup'].startswith('pending-gui-confirmation'))



class ContextCompactionTests(unittest.TestCase):
    """E127：上下文满载自救（P03.13.18）。"""

    def test_context_compaction_evidence_is_complete_and_plan_referenced(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-context-compaction.json').read_text())
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertEqual(evidence['id'], 'E127')
        self.assertIn('| E127 |', plan)
        self.assertIn('证据 E127。', plan)
        self.assertIn('P03.13.18', evidence['source']['task'])
        impl = evidence['source']['implementation']
        self.assertTrue(any('reserveTokens 16384→32768' in item for item in impl))
        self.assertTrue(any('PRE_COMPACT_MARGIN_TOKENS' in item for item in impl))
        package = evidence['package']
        self.assertEqual(package['version'], '0.1.47')
        self.assertEqual(package['bundleId'], 'dev.moos.agent.electron')
        self.assertEqual(package['build'], 'build-9jwHgP')
        self.assertTrue(package['codesignStrict'])
        self.assertFalse(package['includesPiFixture'])
        unit = evidence['unit']
        self.assertEqual(unit['core'], '214/214 (npm test)')
        self.assertEqual(unit['native'], '11/11 (cargo test --release)')
        self.assertEqual(unit['docs'], '103/103 (python3 -m unittest discover -s tests)')
        self.assertIn('0 fail', unit['electron'])
        self.assertTrue(evidence['gui']['skipped'])
        self.assertIn('125k', evidence['gui']['reason'])
        limits = evidence['limits']
        self.assertTrue(any('0.1.47' in item and '授权' in item for item in limits))
        self.assertTrue(any('E126' in item for item in limits))

    def test_source_precompacts_before_prompt_and_classifies_recovery_failure(self):
        errors = (ROOT / 'services/agent/errors.mjs').read_text()
        self.assertIn('上下文已满且自动压缩未能完成', errors)
        self.assertIn('compact(?:ion)?[- ]?and[- ]?retry recovery failed', errors)
        self.assertIn('truncated response recovery failed', errors)
        self.assertIn('上下文.{0,12}(超限|溢出|已满|过长)', errors)
        runtime = (ROOT / 'packages/pi-runtime/sdk-runtime.mjs').read_text()
        self.assertIn('reserveTokens: 32768', runtime)
        self.assertIn('PRE_COMPACT_MARGIN_TOKENS', runtime)
        self.assertIn("findLast(item => item.role === 'assistant')?.usage", runtime)
        self.assertIn("reason.includes('Nothing to compact')", runtime)
        self.assertIn("throw new TaskFailure('context_limit')", runtime)


if __name__ == '__main__':
    unittest.main()

class ProjectQueueTests(unittest.TestCase):
    """E126：项目独立队列与默认并发四（P03.13.17）。"""

    def test_project_queue_evidence_is_complete_and_plan_referenced(self):
        evidence = json.loads((ROOT / 'docs/evidence/desktop/p03-project-queue.json').read_text())
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertEqual(evidence['id'], 'E126')
        self.assertIn('| E126 |', plan)
        self.assertIn('证据 E126。', plan)
        self.assertIn('项目独立队列', evidence['source']['task'])
        impl = evidence['source']['implementation']
        self.assertTrue(any('concurrency 2→4' in item for item in impl))
        self.assertTrue(any('projectRunning' in item for item in impl))
        package = evidence['package']
        self.assertEqual(package['version'], '0.1.46')
        self.assertEqual(package['bundleId'], 'dev.moos.agent.electron')
        self.assertEqual(package['build'], 'build-vK3FJH')
        self.assertTrue(package['codesignStrict'])
        self.assertFalse(package['includesPiFixture'])
        unit = evidence['unit']
        self.assertEqual(unit['core'], '211/211 (npm test)')
        self.assertEqual(unit['electron'], '111/111 (npm run test:electron)')
        self.assertEqual(unit['native'], '11/11 (CARGO_NET_OFFLINE=true RUST_TEST_THREADS=1)')
        validation = evidence['validation']
        for name in ['core', 'electron', 'native', 'bridge', 'skin', 'gui', 'docs']:
            self.assertEqual(validation['results'][name], 0, name)
        gui = evidence['gui']
        self.assertEqual(gui['exit'], {'code': 0, 'signal': None, 'method': 'Page.close'})
        self.assertEqual(gui['assertions']['alphaQueuedSummary'], '排队中 · 等待本项目上一任务完成')
        self.assertEqual(gui['assertions']['betaQueuedSummary'], '排队中 · 本项目前方 1 个任务')
        self.assertEqual(gui['assertions']['storeQueueAheadOfBetaAtSnapshot'], 1)
        self.assertTrue(gui['assertions']['holdStillRunningWhileBetaQueued'])
        self.assertEqual(gui['assertions']['drainedTasksAllSucceeded'], 4)
        for field, value in gui['artifactsSha256'].items():
            self.assertRegex(value, r'^[0-9a-f]{64}$', field)
        limits = evidence['limits']
        self.assertTrue(any('跨项目' in item and '单元测试覆盖' in item for item in limits))
        self.assertTrue(any('等待空闲执行位' in item for item in limits))
        self.assertTrue(any('0.1.45' in item and '授权' in item for item in limits))

    def test_source_implements_project_independent_queues(self):
        scheduler = (ROOT / 'services/agent/scheduler.mjs').read_text()
        self.assertIn('concurrency = 4', scheduler)
        self.assertIn('每个项目一条独立队列', scheduler)
        pi_turn = (ROOT / 'apps/electron/pi-turn.mjs').read_text()
        self.assertIn("projectId = (SELECT projectId FROM tasks WHERE id = ?)", pi_turn)
        self.assertIn('projectRunning', pi_turn)
        client = (ROOT / 'apps/electron/plugin/client.js').read_text()
        for copy in ['排队中 · 本项目前方', '排队中 · 等待本项目上一任务完成', '排队中 · 等待空闲执行位']:
            self.assertIn(copy, client)
        for name in ['services/agent/scheduler.test.mjs', 'apps/electron/pi-turn.test.mjs', 'apps/electron/client.test.mjs']:
            self.assertIn('concurrency', (ROOT / name).read_text()) if name.endswith('scheduler.test.mjs') else None
        self.assertIn("排队中 · 本项目前方 2 个任务", (ROOT / 'apps/electron/client.test.mjs').read_text())
        self.assertIn('queue positions never cross projects', (ROOT / 'apps/electron/pi-turn.test.mjs').read_text())
        self.assertIn('fifth waits for a free slot', (ROOT / 'services/agent/scheduler.test.mjs').read_text())


class DockSurfaceCandidateTests(unittest.TestCase):
    """E128: narrowly verified candidate is not full native acceptance or deployment."""

    def test_dock_candidate_records_semantics_and_unresolved_musu_input(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/m06-dock-surface.json').read_text())
        self.assertEqual(e['id'], 'E128')
        self.assertEqual(e['status'], 'candidate-subset-verified-native-acceptance-incomplete')
        impl = e['implementation']
        self.assertEqual(impl['dockBundle'], 'com.apple.dock')
        self.assertEqual(impl['layer'], 20)
        for key in ['exactDisplayBoundsRequired', 'liveAXHitExactFocusedWindowRequired', 'boundedRefusalReasons']:
            self.assertTrue(impl[key], key)
        self.assertFalse(impl['arbitraryOverlayBypass'])
        self.assertFalse(impl['automaticFocusReclaimOrReplay'])
        fixture = e['acceptance']['fixture']
        self.assertEqual(fixture['visibleInput'], 'MUSU_CONTROL_TEST')
        self.assertEqual((fixture['clickCountBefore'], fixture['clickCountAfter']), (0, 1))
        self.assertTrue(fixture['screenshotsManuallyRead'])
        self.assertFalse(fixture['toolBusinessGoalVerified'])
        self.assertFalse(e['acceptance']['musu']['semanticTypingPassed'])
        self.assertTrue(e['acceptance']['musu']['textDispatchReportedSuccessButVisibleFieldEmpty'])
        self.assertTrue(e['acceptance']['musu']['textFieldClickReturnedFocusChange'])
        for key in ['installed', 'productionAppExitedOrReplaced', 'productionUserDataModifiedForTests']:
            self.assertFalse(e['deployment'][key], key)
        self.assertTrue(e['deployment']['authorizationRequired'])
        for name, expected in e['evidenceSha256'].items():
            self.assertEqual(hashlib.sha256((ROOT / 'docs/evidence/desktop/m06-dock-surface' / name).read_bytes()).hexdigest(), expected)
        plan = (ROOT / 'PLAN.md').read_text()
        for pending in ['P06.3a', 'P06.6']:
            self.assertIn('- [ ] ' + pending, plan)
        self.assertIn('| E128 |', plan)
        self.assertIn('m06-dock-surface.json', plan)


class UnicodeLifetimeCandidateTests(unittest.TestCase):
    """E129 keeps observed subset success distinct from posting and deployment."""

    def test_lifetime_candidate_preserves_baseline_failure_and_acceptance_limits(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/m06-unicode-lifetime.json').read_text())
        self.assertEqual(e['id'], 'E129')
        self.assertEqual(e['status'], 'candidate-subset-verified-native-acceptance-incomplete')
        impl = e['implementation']
        self.assertEqual(impl['postEventLifetimeSeconds'], 0.25)
        for key in ['deliveryAcknowledgement', 'automaticRetry', 'focusGuardRelaxed', 'clipboardOrAXValueWrite']:
            self.assertFalse(impl[key], key)
        a = e['acceptance']
        self.assertTrue(a['baseline']['visibleFieldEmpty'])
        self.assertFalse(a['baseline']['nativeSuccess'])
        self.assertEqual(a['delayedExperimental']['successfulMuSuRuns'], 2)
        self.assertTrue(a['sourceCandidate']['semanticTypingPassed'])
        self.assertTrue(a['sourceCandidate']['fieldCleared'])
        self.assertFalse(a['sourceCandidate']['toolBusinessGoalVerified'])
        self.assertTrue(a['swiftUIControl']['normalExitConfirmed'])
        self.assertFalse(a['packagedHelper']['nativeTypingPassed'])
        self.assertEqual(e['validation']['docs'], {'passed': 105, 'failed': 0})
        for key in ['installed', 'productionAppExitedOrReplaced', 'productionUserDataModifiedForTests']:
            self.assertFalse(e['deployment'][key], key)
        for name, expected in e['evidenceSha256'].items():
            self.assertEqual(hashlib.sha256((ROOT / 'docs/evidence/desktop/m06-unicode-lifetime' / name).read_bytes()).hexdigest(), expected)
            self.assertEqual(e['sourceScreenshots'][name]['cropTopLeftPixels'], [860, 395, 260, 60])
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('| E129 |', plan)
        for pending in ['P06.3a', 'P06.6']:
            self.assertIn('- [ ] ' + pending, plan)
        self.assertIn('m06-unicode-lifetime.json', plan)


class PackagedUnicodeAcceptanceTests(unittest.TestCase):
    """E130 supplements E129 without rewriting historical refusals or deployment."""

    def test_packaged_input_success_preserves_focus_and_deployment_limits(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/m06-packaged-unicode.json').read_text())
        self.assertEqual(e['id'], 'E130')
        self.assertEqual(e['status'], 'packaged-subset-verified-native-acceptance-incomplete')
        self.assertFalse(e['candidate']['runtimeSourceChanged'])
        self.assertTrue(e['candidate']['strictSignaturePassed'])
        self.assertTrue(e['candidate']['desktopToolsSourceMatched'])
        a = e['acceptance']
        self.assertEqual(a['packagedInput']['text'], '打包验收🙂ABC')
        self.assertEqual(a['packagedInput']['reportedCharacters'], 8)
        self.assertTrue(a['packagedInput']['semanticTypingPassed'])
        self.assertTrue(a['packagedInput']['expiredBeforeCleanup'])
        self.assertEqual(a['packagedInput']['inputDelivery'], 'posted-unverified')
        self.assertNotEqual(a['packagedInput']['transaction'], a['cleanup']['transaction'])
        for key in ['freshObservation', 'fieldCleared', 'screenshotsManuallyRead', 'resultObservationConfirmed']:
            self.assertTrue(a['cleanup'][key], key)
        for case in ['packagedInput', 'cleanup', 'click']:
            self.assertFalse(a[case]['toolBusinessGoalVerified'])
        self.assertTrue(a['click']['focusMetadataUnchanged'])
        for key in ['earlierFocusFailureReproduced', 'earlierFocusFailureExplained']:
            self.assertFalse(a['click'][key], key)
        self.assertTrue(a['allRunnersDisposed'])
        self.assertEqual(len(a['refusals']), 3)
        for name, expected in e['evidenceSha256'].items():
            self.assertEqual(hashlib.sha256((ROOT / 'docs/evidence/desktop/m06-packaged-unicode' / name).read_bytes()).hexdigest(), expected)
        for item in e['sourceScreenshots'].values():
            self.assertEqual(item['cropTopLeftPixels'], [860, 395, 260, 60])
        self.assertEqual(e['validation']['core'], {'passed': 216, 'failed': 0})
        self.assertEqual(e['validation']['electron'], {'passed': 113, 'failed': 0, 'skipped': 0})
        self.assertEqual(e['validation']['docs'], {'passed': 106, 'failed': 0})
        for key in ['installed', 'productionAppExitedOrReplaced', 'productionUserDataModifiedForTests']:
            self.assertFalse(e['deployment'][key], key)
        historical = json.loads((ROOT / 'docs/evidence/desktop/m06-unicode-lifetime.json').read_text())
        self.assertFalse(historical['acceptance']['packagedHelper']['nativeTypingPassed'])
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('| E130 |', plan)
        for pending in ['P06.3a', 'P06.6']:
            self.assertIn('- [ ] ' + pending, plan)
        regression = (ROOT / 'packages/pi-runtime/desktop-tools.test.mjs').read_text()
        self.assertIn('post-click editable focus may change only within the exact bound window', regression)


class PostClickGeometryEvidenceTests(unittest.TestCase):
    def test_one_geometry_refusal_is_not_a_runtime_fix_or_delivery_guarantee(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/m06-focus-geometry.json').read_text())
        self.assertEqual(e['id'], 'E131')
        self.assertEqual(e['status'], 'post-click-geometry-refusal-reproduced-not-fixed')
        self.assertTrue(e['instrumentation']['diagnosticHelperUsedForReproduction'])
        self.assertFalse(e['instrumentation']['runtimeSourceChanged'])
        self.assertFalse(e['instrumentation']['packagedAcceptanceSubstitute'])
        a = e['acceptance']
        self.assertFalse(a['firstClick']['semanticFocusObtained'])
        self.assertTrue(a['firstClick']['reportedPosted'])
        r = a['reproduction']
        self.assertTrue(r['clickPosted'])
        self.assertEqual(r['errorCode'], 'DESKTOP_FOCUS_CHANGED')
        self.assertIn('pre-capture', r['rejectionSite'])
        self.assertTrue(r['samePidWindowBoundsRolePath'])
        self.assertEqual(r['firstElement'], {'x': 1594, 'y': 585, 'width': 218, 'height': 18})
        self.assertEqual(r['nextElement'], {'x': 1583, 'y': 573, 'width': 240, 'height': 42})
        self.assertFalse(r['postClickScreenshotReturned'])
        self.assertTrue(r['subsequentSnapshotRejected'])
        self.assertFalse(r['eventReplayed'])
        for key in ['fieldFocused', 'fieldEmpty', 'packagedHelper', 'resultObservationConfirmed']:
            self.assertTrue(a['laterIndependentObservation'][key])
        self.assertFalse(a['laterIndependentObservation']['businessGoalVerified'])
        self.assertFalse(a['textTyped'])
        self.assertTrue(a['allRunnersDisposed'])
        d = ROOT / 'docs/evidence/desktop/m06-focus-geometry'
        for name, expected in e['evidenceSha256'].items():
            self.assertEqual(hashlib.sha256((d / name).read_bytes()).hexdigest(), expected)
        seq = json.loads((d / 'focus-sequence.json').read_text())
        self.assertEqual([row['mode'] for row in seq], ['click', 'focus', 'focus'])
        self.assertEqual(seq[0]['exit'], 0)
        for key in ['pid', 'windowId', 'window', 'path', 'role', 'bundleId']:
            self.assertEqual(seq[1]['focus'][key], seq[2]['focus'][key])
        self.assertNotEqual(seq[1]['focus']['element'], seq[2]['focus']['element'])
        self.assertNotIn('value', json.dumps(seq))
        self.assertEqual(e['validation']['core'], {'passed': 217, 'failed': 0})
        self.assertEqual(e['validation']['docs'], {'passed': 107, 'failed': 0})
        self.assertTrue(all(value is False for value in e['deployment'].values()))
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('| E131 |', plan)
        for pending in ['P06.3a', 'P06.6']:
            self.assertIn('- [ ] ' + pending, plan)
        runtime = (ROOT / 'packages/pi-runtime/desktop-tools.mjs').read_text()
        self.assertIn('lastFocus && !isDeepStrictEqual(lastFocus, focus)', runtime)
        regression = (ROOT / 'packages/pi-runtime/desktop-tools.test.mjs').read_text()
        self.assertIn('post-click AX element geometry drift between refresh and capture stops without replay', regression)


class ClickSettleEvidenceTests(unittest.TestCase):
    def test_bounded_observation_does_not_authorize_input_or_claim_complete_delivery(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/m06-click-settle.json').read_text())
        self.assertEqual(e['id'], 'E132')
        self.assertEqual(e['status'], 'bounded-click-observation-packaged-subset-verified-not-deployed')
        design = e['design']
        for name, value in [('maxReads', 6), ('deadlineMs', 2000), ('identicalSnapshots', 3), ('intervalMs', 100)]:
            self.assertEqual(design[name], value)
        for name in ['observationOnly', 'strictCaptureRetained', 'inputPreflightUnchanged']:
            self.assertTrue(design[name])
        for name in ['pathProvesIdentity', 'automaticReplay', 'automaticFocusReclaim']:
            self.assertFalse(design[name])
        a = e['acceptance']
        self.assertEqual(a['initialRole'], 'AXWindow')
        self.assertEqual(a['nativeClickPosts'], 1)
        self.assertEqual(a['settleReads'], 4)
        self.assertEqual(a['geometrySequence'], [[218, 18], [240, 42], [240, 42], [240, 42]])
        for name in ['newObservationAfterClick', 'manualEmptyFocused', 'resultObservationConfirmed', 'earlierSidebarPostedButNotSwitched', 'allRunnersDisposed']:
            self.assertTrue(a[name])
        self.assertFalse(a['businessGoalVerified'])
        self.assertFalse(a['textTyped'])
        d = ROOT / 'docs/evidence/desktop/m06-click-settle'
        for name, expected in e['evidenceSha256'].items():
            self.assertEqual(hashlib.sha256((d / name).read_bytes()).hexdigest(), expected)
        seq = json.loads((d / 'focus-sequence.json').read_text())
        self.assertEqual([row['mode'] for row in seq], ['click'] + ['focus'] * 5 + ['screenshot', 'focus'])
        self.assertEqual([seq[i]['focus']['element']['width'] for i in range(1, 5)], [218, 240, 240, 240])
        for i in [3, 4, 5, 7]:
            self.assertEqual(seq[i]['focus'], seq[2]['focus'])
        for name, sha in e['package']['runtimeSha256'].items():
            path = 'packages/pi-runtime/' + name
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), current_composer_input(self, path, sha))
        self.assertEqual(e['validation']['core'], 227)
        self.assertEqual(e['validation']['docs'], 108)
        self.assertTrue(all(value is False for value in e['deployment'].values()))
        self.assertTrue(e['failedOrIncomplete'])
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('| E132 |', plan)
        for pending in ['P06.3a', 'P06.6']:
            self.assertIn('- [ ] ' + pending, plan)
        runtime = (ROOT / 'packages/pi-runtime/desktop-tools.mjs').read_text()
        self.assertIn('lastFocus && !isDeepStrictEqual(lastFocus, focus)', runtime)
        self.assertIn('focusArgs(focus)', runtime)
        self.assertIn('settleClickFocus({ expected: focus', runtime)
        regression = (ROOT / 'packages/pi-runtime/desktop-tools.test.mjs').read_text()
        self.assertIn('cancelling click settling closes its focus child before another owner runs', regression)
        self.assertIn('drift during capture', regression)


class ClickReceiptEvidenceTests(unittest.TestCase):
    def test_one_click_receipt_subset_and_dock_attribution_stay_within_limits(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/m06-click-receipt.json').read_text())
        self.assertEqual(e['id'], 'E133')
        self.assertEqual(e['status'], 'click-receipt-subset-verified-dock-false-positive-reconfirmed-not-deployed')
        self.assertEqual(e['task'], 'P06.6')
        installed = e['observations']['installedHelper']
        self.assertFalse(installed['clickResult']['posted'])
        self.assertEqual(installed['clickResult']['reason'], 'target-occluded')
        self.assertEqual(installed['clickResult']['eventRowsNew'], 0)
        candidate = e['observations']['candidateHelper']['clickResult']
        self.assertTrue(candidate['posted'])
        receipt = e['observations']['candidateHelper']['fixtureReceipt']
        self.assertEqual((receipt['countBefore'], receipt['countAfter']), (0, 1))
        self.assertEqual(e['observations']['focusProbes'], {'reads': 6, 'identical': True})
        self.assertEqual(e['observations']['frontmostSampling'], {'seconds': 20, 'flips': 0})
        self.assertFalse(e['attribution']['newFocusInstabilityClaimed'])
        self.assertFalse(e['attribution']['sidebarPostedNotSwitchedExplained'])
        self.assertTrue(all(value is False for value in e['deployment'].values()))
        self.assertTrue(e['failedOrIncomplete'])
        d = ROOT / 'docs/evidence/desktop/m06-click-receipt'
        for name, expected in e['evidenceSha256'].items():
            self.assertEqual(hashlib.sha256((d / name).read_bytes()).hexdigest(), expected)
        rows = [json.loads(line) for line in (d / 'events.jsonl').read_text().splitlines() if '"semantic"' in line]
        self.assertEqual([row['count'] for row in rows], [1, 2, 1])
        self.assertEqual(rows[-1], {'count': 1, 'semantic': 'swiftui'})
        plan = (ROOT / 'PLAN.md').read_text()
        self.assertIn('送达子集（E133，2026-11-12）', plan)
        for pending in ['P06.3a', 'P06.6']:
            self.assertIn('- [ ] ' + pending, plan)
        log = (ROOT / 'operatelog.md').read_text()
        self.assertIn('record one-click SwiftUI receipt', log)
        self.assertIn('E133', log)


class TeamLiveEvidenceTests(unittest.TestCase):
    def test_visible_live_team_evidence_stays_within_page_driven_scope_and_keeps_failures_truthful(self):
        e = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-live.json').read_text())
        self.assertEqual(e['id'], 'E139')
        self.assertEqual(e['status'],
                         'visible-window-page-driven-external-model-team-accepted-exit-receipt-defect-not-deployed')
        m = e['method']
        for name in ['visibleWindow', 'pageDriven', 'externalModel']:
            self.assertTrue(m[name])
        for name in ['nativeInput', 'productionDataCopied']:
            self.assertFalse(m[name])
        self.assertFalse(e['environment']['productionTouched'])
        self.assertIn('cancelled on focus-unavailable', m['desktopTransaction'])
        self.assertEqual([s['taskStatus'] for s in e['scenarios']],
                         ['succeeded', 'failed', 'cancelled', 'failed'])
        self.assertEqual(e['scenarios'][0]['verifierOutcome'], 'verified')
        self.assertEqual(e['scenarios'][1]['verifierOutcome'], 'rejected')
        self.assertTrue(e['scenarios'][1]['noFalseSuccess'])
        self.assertEqual(e['scenarios'][2]['retryOfPrevious'], 1)
        self.assertEqual(e['scenarios'][3]['retryOfPrevious'], 2)
        self.assertTrue(e['scenarios'][3]['freshAttempts'])
        inv = e['invariants']
        self.assertTrue(inv['oldTaskEventStreamsUnchangedByLaterRetries'])
        self.assertTrue(inv['attemptIdsNeverReusedAcrossTasks'])
        defects = {d['id']: d for d in e['defects']}
        self.assertFalse(defects['exit-receipt']['normalExitConfirmed'])
        self.assertIn('no repair claimed', defects['exit-receipt']['note'])
        self.assertIn('PI 任务执行失败 INTERNAL', defects['blocked-summary-wording']['note'])
        self.assertEqual(e['regression']['core']['fail'], 4)
        self.assertIn('not a repair', e['regression']['core']['note'])
        self.assertEqual(e['regression']['rustOffline']['exit'], 101)
        for name, digest in e['evidenceSha256'].items():
            self.assertEqual(hashlib.sha256((ROOT / 'docs/evidence/desktop/agent-teams-live' / name)
                                            .read_bytes()).hexdigest(), digest)
        v = json.loads((ROOT / 'docs/evidence/desktop/agent-teams-live/verified.json').read_text())
        self.assertEqual(v['taskStatuses'], ['succeeded', 'failed', 'cancelled', 'failed'])
        self.assertTrue(v['normalExit']['runnerExitCodeMissing'])
        self.assertFalse(v['normalExit']['confirmed'])
        for name in ['installed', 'deployed', 'overallP0314Complete', 'nativeKeyboardAcceptance',
                     'exitRootCauseRepaired', 'allRegressionsGreen']:
            self.assertFalse(e['boundaries'][name])
        log = (ROOT / 'operatelog.md').read_text()
        self.assertIn('E139', log)
