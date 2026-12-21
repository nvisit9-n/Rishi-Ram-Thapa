import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCheck2,
  HardDriveDownload,
  Info,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { auth, getFirebaseSecurityPosture } from '../firebase';
import {
  CmsArticle,
  ContactInquiry,
  LoksewaNote,
  McqQuestion,
  NrbNote,
  StudyResource,
} from '../data/knowledgeDefaults';
import { PortfolioProject, PortfolioSiteData } from '../data/siteData';
import { getAnalyticsRuntimeConfig } from '../utils/analytics';
import {
  AsyncExecutionMutex,
  BackupHistoryEntry,
  DryRunRestoreReport,
  RemoteDocState,
  RestoreExecutionProgress,
  RestoreExecutionResult,
  RestoreSessionCheckpoint,
  appendBackupHistoryLog,
  captureRestorePreconditionSnapshots,
  clearRestoreCheckpointFromSession,
  computeSha256Hex,
  createAsyncExecutionMutex,
  createSiteBackupBundle,
  evaluateRestoreResumability,
  getBackupHistoryLog,
  loadRestoreCheckpointFromSession,
  restoreNonPiiBackupToFirestore,
  saveRestoreCheckpointToSession,
  validateAndDryRunRestore,
} from '../utils/backupRecovery';
import {
  MAX_BUNDLE_BACKUP_FILE_BYTES,
  validateBackupFileMetadata,
} from '../utils/backupValidation';
import { formatFileSize } from '../utils/fileHelpers';
import {
  AdminAuditEntry,
  appendAdminAuditEntry,
  getAdminAuditEntries,
} from '../utils/securityGuards';
import {
  ServerAuditLogEntry,
  ServerSecurityStatusResponse,
  fetchServerAuditLogs,
  fetchServerSecurityStatus,
  postServerAuditEvent,
} from '../services/apiClient';

interface AdminSecurityBackupPanelProps {
  ownerUid: string | null;
  siteData: PortfolioSiteData;
  projects: PortfolioProject[];
  articles: CmsArticle[];
  loksewaNotes: LoksewaNote[];
  nrbNotes: NrbNote[];
  resources: StudyResource[];
  mcqs: McqQuestion[];
  messages: ContactInquiry[];
  mediaCache: Map<string, string>;
  onNotify: (msg: string) => void;
}

type HealthStatus = 'PASS' | 'WARNING' | 'FAILED' | 'NOT CONFIGURED';

interface LastExportStatus {
  status: 'SUCCESS' | 'ERROR';
  createdAt: string;
  fileName: string;
  bytes: number;
  totalRecords: number;
  checksumPrefix: string;
  includesMediaAssets: boolean;
  includesContactPii: boolean;
  message: string;
}

function StatusBadge({ status }: { status: HealthStatus }) {
  if (status === 'PASS') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>PASS</span>
      </span>
    );
  }
  if (status === 'WARNING') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>WARNING</span>
      </span>
    );
  }
  if (status === 'FAILED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>FAILED</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
      <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>NOT CONFIGURED</span>
    </span>
  );
}

function formatReadableTimestamp(iso: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 19).replace('T', ' ');
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function AdminSecurityBackupPanel({
  ownerUid,
  siteData,
  projects,
  articles,
  loksewaNotes,
  nrbNotes,
  resources,
  mcqs,
  messages,
  mediaCache,
  onNotify,
}: AdminSecurityBackupPanelProps) {
  const restoreFileInputRef = useRef<HTMLInputElement | null>(null);
  const restoreMutexRef = useRef<AsyncExecutionMutex | null>(null);
  if (!restoreMutexRef.current) {
    restoreMutexRef.current = createAsyncExecutionMutex();
  }
  const restoreMutex = restoreMutexRef.current;
  const exportMutexRef = useRef<AsyncExecutionMutex | null>(null);
  if (!exportMutexRef.current) {
    exportMutexRef.current = createAsyncExecutionMutex();
  }
  const exportMutex = exportMutexRef.current;
  const [includeMedia, setIncludeMedia] = useState(true);
  const [includeContactPii, setIncludeContactPii] = useState(false);
  const [busyExport, setBusyExport] = useState(false);
  const [busyRestore, setBusyRestore] = useState(false);
  const [dryRunReport, setDryRunReport] = useState<DryRunRestoreReport | null>(null);
  const [dryRunSnapshots, setDryRunSnapshots] = useState<Record<string, RemoteDocState> | null>(null);
  const [verifiedFingerprint, setVerifiedFingerprint] = useState<string>('');
  const [verifiedRawInput, setVerifiedRawInput] = useState<string | null>(null);
  const [verifiedFileBytes, setVerifiedFileBytes] = useState<number>(0);
  const [verifiedFileName, setVerifiedFileName] = useState<string>('');
  const [restoreProgress, setRestoreProgress] = useState<RestoreExecutionProgress | null>(null);
  const [restoreResult, setRestoreResult] = useState<RestoreExecutionResult | null>(null);
  const [resumedDocStates, setResumedDocStates] = useState<Record<string, RemoteDocState>>({});
  const [savedCheckpoint, setSavedCheckpoint] = useState<RestoreSessionCheckpoint | null>(() =>
    loadRestoreCheckpointFromSession()
  );
  const [acknowledgeOverwrite, setAcknowledgeOverwrite] = useState(false);
  const [confirmRestoreText, setConfirmRestoreText] = useState('');
  const [historyLog, setHistoryLog] = useState<BackupHistoryEntry[]>(() =>
    getBackupHistoryLog()
  );
  const [auditEntries, setAuditEntries] = useState<AdminAuditEntry[]>(() =>
    getAdminAuditEntries()
  );
  const [serverAuditEntries, setServerAuditEntries] = useState<ServerAuditLogEntry[]>([]);
  const [serverAuditError, setServerAuditError] = useState<string | null>(null);
  const [serverPosture, setServerPosture] = useState<ServerSecurityStatusResponse | null>(null);
  const [serverPostureError, setServerPostureError] = useState<string | null>(null);

  const refreshServerSecurityData = async () => {
    const [statusRes, auditRes] = await Promise.all([
      fetchServerSecurityStatus(),
      fetchServerAuditLogs(15),
    ]);
    if (statusRes.ok) {
      setServerPosture(statusRes);
      setServerPostureError(null);
    } else {
      setServerPosture(null);
      setServerPostureError(statusRes.error);
    }
    if (auditRes.ok) {
      setServerAuditEntries(auditRes.entries);
      setServerAuditError(null);
    } else {
      setServerAuditEntries([]);
      setServerAuditError(auditRes.error);
    }
  };

  useEffect(() => {
    if (!ownerUid) return;
    void refreshServerSecurityData();
  }, [ownerUid]);

  useEffect(() => {
    if (!busyRestore || typeof window === 'undefined') return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [busyRestore]);

  const initialExportEntry = historyLog.find((h) => h.type === 'manual_export');
  const [lastExportStatus, setLastExportStatus] = useState<LastExportStatus | null>(() =>
    initialExportEntry
      ? {
          status: initialExportEntry.status === 'PASS' ? 'SUCCESS' : 'ERROR',
          createdAt: initialExportEntry.createdAt,
          fileName: `rishiramthapa-cms-backup-${initialExportEntry.createdAt.slice(0, 10)}.json`,
          bytes: initialExportEntry.bytes,
          totalRecords: initialExportEntry.totalRecords,
          checksumPrefix: initialExportEntry.checksumPrefix,
          includesMediaAssets: true,
          includesContactPii: false,
          message: initialExportEntry.note,
        }
      : null
  );

  const posture = getFirebaseSecurityPosture(auth.currentUser);
  const analyticsCfg = getAnalyticsRuntimeConfig();
  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const mcqSplitHealthy = Boolean(
    serverPosture &&
      serverPosture.collections.mcqPublicCount >= serverPosture.collections.legacyMcqsCount &&
      serverPosture.collections.mcqAnswersCount >= serverPosture.collections.mcqPublicCount
  );

  const securityChecks: {
    check: string;
    status: HealthStatus;
    detail: string;
  }[] = [
    {
      check: 'Firestore Rules (Static vs Emulator Verification)',
      status: 'WARNING',
      detail:
        'Default-deny rules and hardened staging rules (mcq_public/mcq_answers/admin_audit_logs/rate_limits) exist in repository; live staging deployment & Emulator verification require owner authorization.',
    },
    {
      check: 'MCQ Answer Confidentiality & Server Grading',
      status: serverPosture
        ? mcqSplitHealthy
          ? 'PASS'
          : 'WARNING'
        : 'NOT CONFIGURED',
      detail: serverPosture
        ? `Public questions: ${serverPosture.collections.mcqPublicCount}, private answer keys: ${serverPosture.collections.mcqAnswersCount}, legacy mcqs: ${serverPosture.collections.legacyMcqsCount}. Run migration script if legacy count exceeds split collections.`
        : serverPostureError ||
          'Requires server Firebase Admin SDK credentials in Vercel Preview/Production to verify split collections and grade answers server-side.',
    },
    {
      check: 'Server API & Shared Rate Limiter',
      status: serverPosture?.serverConfigured
        ? serverPosture.rateLimitSecretConfigured
          ? 'PASS'
          : 'WARNING'
        : 'NOT CONFIGURED',
      detail: serverPosture?.serverConfigured
        ? `Admin SDK active (${serverPosture.credentialSource}, DB: ${serverPosture.databaseId}). ${
            serverPosture.rateLimitSecretConfigured
              ? 'HMAC secret configured for hashed Firestore rate-limit keys.'
              : 'Set RATE_LIMIT_HMAC_SECRET in Vercel env vars for stronger hashed rate-limit keys.'
          }`
        : serverPostureError ||
          'Server-side /api/contact, /api/quiz/grade, and /api/admin/audit endpoints require Vercel server credentials.',
    },
    {
      check: 'Authoritative Server Audit Log',
      status: serverPosture?.serverConfigured ? 'PASS' : 'NOT CONFIGURED',
      detail: serverPosture?.serverConfigured
        ? `${serverPosture.collections.serverAuditLogsCount} append-only record(s) persisted in admin_audit_logs.`
        : 'Browser-local session activity is convenience-only and non-authoritative until Admin SDK credentials are configured.',
    },
    {
      check: 'Owner Authentication & MFA',
      status:
        posture.mfaEnrolledCount > 0 || serverPosture?.verifiedSecondFactorClaim
          ? 'PASS'
          : 'WARNING',
      detail:
        posture.mfaEnrolledCount > 0 || serverPosture?.verifiedSecondFactorClaim
          ? 'Second-factor authentication detected on current owner session.'
          : 'Google sign-in verified; no Firebase Auth MFA factor enrolled. Verify Google Account 2-Step Verification; Firebase TOTP MFA requires Identity Platform (may require Blaze billing approval).',
    },
    {
      check: 'Firebase App Check (Bot Abuse Guard)',
      status: posture.appCheckInitError
        ? 'FAILED'
        : posture.appCheckConfigured
          ? serverPosture?.appCheckEnforceApi
            ? 'PASS'
            : 'WARNING'
          : 'NOT CONFIGURED',
      detail: posture.appCheckInitError
        ? `Initialization error: ${posture.appCheckInitError}`
        : posture.appCheckConfigured
          ? `reCAPTCHA ${posture.appCheckProvider === 'v3' ? 'v3' : 'Enterprise'} client SDK active${
              posture.appCheckDebugMode ? ' (localhost debug mode)' : ''
            }. API enforcement: ${serverPosture?.appCheckEnforceApi ? 'ENFORCED' : 'MONITORING ONLY'}.`
          : 'Requires VITE_RECAPTCHA_SITE_KEY in Vercel environment variables, redeploy, and App Check monitoring before enforcing.',
    },
    {
      check: 'HTTP Security Headers & CSP (vercel.json)',
      status: isLocalHost ? 'WARNING' : 'WARNING',
      detail: isLocalHost
        ? 'Configured in vercel.json for Vercel deployments; Vite localhost dev server does not apply edge headers.'
        : 'HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, and CSP are configured in vercel.json. Verify live response headers externally after deployment (style-src retains unsafe-inline for runtime theme variables).',
    },
    {
      check: 'Upload & External Link Sanitization',
      status: 'WARNING',
      detail:
        'Client magic-byte/OOXML/UTF-8 checks + staging rule MIME allowlist block SVG/HTML uploads; defense-in-depth server scanning is not configured for direct third-party hosting.',
    },
    {
      check: 'Scheduled GCS Cloud Firestore Exports',
      status: 'NOT CONFIGURED',
      detail: 'Requires Google Cloud Billing (Blaze plan), dedicated GCS backup bucket, and scheduled export authorization.',
    },
    {
      check: 'Visitor Analytics (GA4 Measurement)',
      status: analyticsCfg.ga4ScriptConfigured ? 'PASS' : 'NOT CONFIGURED',
      detail: analyticsCfg.ga4ScriptConfigured
        ? `Measurement ID ${analyticsCfg.measurementId} active with anonymize_ip & Do-Not-Track support.`
        : 'Set VITE_GA4_MEASUREMENT_ID to activate privacy-conscious GA4 collection.',
    },
  ];

  const handleDownloadBackupJson = async () => {
    if (restoreMutex.isLocked() || busyRestore || !exportMutex.tryAcquire()) return;
    setBusyExport(true);
    try {
      const { bundle, serialized, bytes } = await createSiteBackupBundle({
        siteData,
        projects,
        articles,
        loksewaNotes,
        nrbNotes,
        resources,
        mcqs,
        messages,
        mediaCache,
        includeContactPii,
        includeMediaAssets: includeMedia,
      });

      const fileName = `rishiramthapa-cms-backup-${bundle.createdAt.slice(0, 10)}.json`;
      const blob = new Blob([serialized], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      const totalRecords =
        1 +
        bundle.recordCounts.projects +
        bundle.recordCounts.articles +
        bundle.recordCounts.loksewa_notes +
        bundle.recordCounts.nrb_notes +
        bundle.recordCounts.resources +
        bundle.recordCounts.mcqs +
        bundle.recordCounts.contact_messages;

      const statusMsg = `Exported ${totalRecords} CMS records (${formatFileSize(bytes)}, SHA-256 verified)`;
      setLastExportStatus({
        status: 'SUCCESS',
        createdAt: bundle.createdAt,
        fileName,
        bytes,
        totalRecords,
        checksumPrefix: bundle.checksumSha256.slice(0, 16),
        includesMediaAssets: bundle.includesMediaAssets,
        includesContactPii: bundle.includesContactPii,
        message: statusMsg,
      });

      setHistoryLog(
        appendBackupHistoryLog({
          type: 'manual_export',
          status: 'PASS',
          createdAt: bundle.createdAt,
          totalRecords,
          bytes,
          checksumPrefix: bundle.checksumSha256.slice(0, 12),
          note: `${fileName} (${formatFileSize(bytes)})`,
        })
      );
      setAuditEntries(
        appendAdminAuditEntry('Database Backup Downloaded', `${totalRecords} records · ${formatFileSize(bytes)}`, 'PASS')
      );
      void postServerAuditEvent(
        'database_backup_downloaded',
        `${totalRecords} records · ${formatFileSize(bytes)}`,
        'PASS',
        { totalRecords, bytes }
      ).then((ok) => {
        if (ok) void refreshServerSecurityData();
      });
      onNotify(`Backup JSON downloaded (${formatFileSize(bytes)}, ${totalRecords} records).`);
    } catch (err) {
      const errorText = err instanceof Error ? err.message : 'Backup export failed.';
      setLastExportStatus({
        status: 'ERROR',
        createdAt: new Date().toISOString(),
        fileName: '—',
        bytes: 0,
        totalRecords: 0,
        checksumPrefix: '—',
        includesMediaAssets: includeMedia,
        includesContactPii: includeContactPii,
        message: errorText,
      });
      setAuditEntries(appendAdminAuditEntry('Database Backup Failed', errorText, 'FAILED'));
      void postServerAuditEvent('database_backup_failed', errorText.slice(0, 120), 'FAILED');
      onNotify(errorText);
    } finally {
      exportMutex.release();
      setBusyExport(false);
    }
  };

  const captureVerifiedReportState = async (
    initialReport: DryRunRestoreReport
  ): Promise<DryRunRestoreReport> => {
    if (!initialReport.ok) {
      setDryRunSnapshots(null);
      setVerifiedFingerprint('');
      return initialReport;
    }

    try {
      const snapshots = await captureRestorePreconditionSnapshots(initialReport);
      const fingerprint =
        initialReport.computedChecksum ||
        (initialReport.siteOnlyData
          ? await computeSha256Hex(JSON.stringify(initialReport.siteOnlyData))
          : 'site-only');
      setDryRunSnapshots(snapshots);
      setVerifiedFingerprint(fingerprint);
      return initialReport;
    } catch (snapErr) {
      const snapMsg =
        snapErr instanceof Error
          ? snapErr.message
          : 'Unable to capture live Firestore precondition snapshots before restore.';
      setDryRunSnapshots(null);
      setVerifiedFingerprint('');
      return {
        ...initialReport,
        ok: false,
        restoreScope: 'invalid',
        errors: [...initialReport.errors, snapMsg],
        bundle: null,
        siteOnlyData: null,
      };
    }
  };

  const handleRunLiveSelfTest = async () => {
    if (exportMutex.isLocked() || busyExport || !restoreMutex.tryAcquire()) return;
    setBusyRestore(true);
    setAcknowledgeOverwrite(false);
    setConfirmRestoreText('');
    setRestoreResult(null);
    setRestoreProgress(null);
    setDryRunSnapshots(null);
    setVerifiedFingerprint('');
    setResumedDocStates({});
    try {
      const { serialized, bytes } = await createSiteBackupBundle({
        siteData,
        projects,
        articles,
        loksewaNotes,
        nrbNotes,
        resources,
        mcqs,
        messages,
        mediaCache,
        includeContactPii: false,
        includeMediaAssets: includeMedia,
      });
      const initialReport = await validateAndDryRunRestore(serialized);
      const report = await captureVerifiedReportState(initialReport);
      setDryRunReport(report);
      setVerifiedRawInput(serialized);
      setVerifiedFileBytes(bytes);
      setVerifiedFileName('In-Memory Snapshot Verification');

      const totalRecords =
        1 +
        report.recordCounts.projects +
        report.recordCounts.articles +
        report.recordCounts.loksewa_notes +
        report.recordCounts.nrb_notes +
        report.recordCounts.resources +
        report.recordCounts.mcqs;

      setHistoryLog(
        appendBackupHistoryLog({
          type: 'sandbox_restore_test',
          status: report.ok ? 'PASS' : 'FAILED',
          createdAt: new Date().toISOString(),
          totalRecords,
          bytes,
          checksumPrefix: report.computedChecksum.slice(0, 12) || 'none',
          note: report.ok
            ? `Snapshot verification passed (${formatFileSize(bytes)}, SHA-256 match).`
            : report.errors[0] || 'Backup verification detected schema errors.',
        })
      );
      setAuditEntries(
        appendAdminAuditEntry(
          'Backup Snapshot Verified',
          `${totalRecords} records validated`,
          report.ok ? 'PASS' : 'FAILED'
        )
      );
      void postServerAuditEvent(
        report.ok ? 'backup_dry_run_passed' : 'backup_dry_run_failed',
        `${totalRecords} records validated`,
        report.ok ? 'PASS' : 'FAILED',
        { totalRecords }
      );
    } catch (err) {
      setDryRunSnapshots(null);
      setVerifiedFingerprint('');
      const msg = err instanceof Error ? err.message : 'Unable to verify snapshot.';
      setDryRunReport({
        ok: false,
        restoreScope: 'invalid',
        formatLabel: 'Pre-Verification Error',
        backupVersion: null,
        siteDataAvailable: false,
        checksumValid: false,
        checksumAlgorithm: 'NONE',
        checksumTrustNote: '',
        expectedChecksum: '',
        computedChecksum: '',
        createdAt: '',
        projectId: '',
        includesContactPii: false,
        includesMediaAssets: false,
        mediaAssetsTotalBytes: 0,
        danglingMediaIds: [],
        recordCounts: {
          projects: 0,
          articles: 0,
          loksewa_notes: 0,
          nrb_notes: 0,
          resources: 0,
          mcqs: 0,
          contact_messages: 0,
          mediaAssets: 0,
        },
        plannedOperationsCount: 0,
        protectedCollections: ['contact_messages', 'firebase_auth'],
        errors: [msg],
        warnings: [],
        bundle: null,
        siteOnlyData: null,
      });
      onNotify(msg);
    } finally {
      restoreMutex.release();
      setBusyRestore(false);
    }
  };

  const handleUploadBackupForDryRun = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || exportMutex.isLocked() || busyExport || !restoreMutex.tryAcquire()) {
      e.target.value = '';
      return;
    }

    setBusyRestore(true);
    setAcknowledgeOverwrite(false);
    setConfirmRestoreText('');
    setRestoreResult(null);
    setRestoreProgress(null);
    setDryRunSnapshots(null);
    setVerifiedFingerprint('');
    setResumedDocStates({});

    try {
      const fileCheck = validateBackupFileMetadata(file, MAX_BUNDLE_BACKUP_FILE_BYTES);
      if (!fileCheck.ok) {
        setVerifiedRawInput(null);
        setVerifiedFileBytes(file.size || 0);
        setVerifiedFileName(file.name);
        setDryRunReport({
          ok: false,
          restoreScope: 'invalid',
          formatLabel: 'Rejected Before Parsing',
          backupVersion: null,
          siteDataAvailable: false,
          checksumValid: false,
          checksumAlgorithm: 'NONE',
          checksumTrustNote: '',
          expectedChecksum: '',
          computedChecksum: '',
          createdAt: '',
          projectId: '',
          includesContactPii: false,
          includesMediaAssets: false,
          mediaAssetsTotalBytes: 0,
          danglingMediaIds: [],
          recordCounts: {
            projects: 0,
            articles: 0,
            loksewa_notes: 0,
            nrb_notes: 0,
            resources: 0,
            mcqs: 0,
            contact_messages: 0,
            mediaAssets: 0,
          },
          plannedOperationsCount: 0,
          protectedCollections: ['contact_messages', 'firebase_auth'],
          errors: [fileCheck.error || 'Unsupported backup file.'],
          warnings: [],
          bundle: null,
          siteOnlyData: null,
        });
        return;
      }

      const text = await file.text();
      const initialReport = await validateAndDryRunRestore(text);
      const report = await captureVerifiedReportState(initialReport);
      setDryRunReport(report);
      setVerifiedRawInput(text);
      setVerifiedFileBytes(file.size);
      setVerifiedFileName(file.name);

      const totalRecords =
        1 +
        report.recordCounts.projects +
        report.recordCounts.articles +
        report.recordCounts.loksewa_notes +
        report.recordCounts.nrb_notes +
        report.recordCounts.resources +
        report.recordCounts.mcqs;

      setHistoryLog(
        appendBackupHistoryLog({
          type: 'sandbox_restore_test',
          status: report.ok ? 'PASS' : 'FAILED',
          createdAt: new Date().toISOString(),
          totalRecords,
          bytes: file.size,
          checksumPrefix: report.computedChecksum.slice(0, 12) || 'none',
          note: report.ok
            ? `File "${file.name}" (${formatFileSize(file.size)}) passed verification (${report.formatLabel}).`
            : report.errors[0] || 'Uploaded backup failed verification.',
        })
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to read or verify backup file.';
      setDryRunSnapshots(null);
      setVerifiedFingerprint('');
      onNotify(msg);
    } finally {
      restoreMutex.release();
      setBusyRestore(false);
      e.target.value = '';
    }
  };

  const handleApplyVerifiedRestore = async (
    mode: 'initial' | 'resume' = 'initial',
    checkpointOverride?: RestoreSessionCheckpoint
  ) => {
    const restoreSource = verifiedRawInput || dryRunReport?.bundle || dryRunReport?.siteOnlyData;
    if (!ownerUid || !dryRunReport?.ok || !restoreSource) {
      return;
    }

    let resumeCompletedKeys: string[] = [];
    let resumeDocStatesArg: Record<string, RemoteDocState> = {};
    let activeSnapshots: Record<string, RemoteDocState> | null = dryRunSnapshots;

    if (mode === 'resume') {
      const targetCheckpoint = checkpointOverride ?? savedCheckpoint;
      const resumability = evaluateRestoreResumability({
        checkpoint: targetCheckpoint,
        verifiedChecksum: verifiedFingerprint || dryRunReport.computedChecksum || 'site-only',
        report: dryRunReport,
        dryRunSnapshots,
      });
      if (!resumability.canResume || !resumability.baselineSnapshots) {
        onNotify(resumability.reason || 'Checkpoint cannot be resumed safely.');
        return;
      }
      resumeCompletedKeys = resumability.resumeCompletedKeys;
      resumeDocStatesArg = resumability.resumedDocStates;
      activeSnapshots = resumability.baselineSnapshots;
    } else {
      if (!activeSnapshots || !acknowledgeOverwrite || confirmRestoreText !== 'RESTORE') {
        return;
      }
    }

    if (exportMutex.isLocked() || busyExport || !restoreMutex.tryAcquire()) {
      return;
    }

    setBusyRestore(true);
    setRestoreResult(null);
    setRestoreProgress({
      completed: resumeCompletedKeys.length,
      total: dryRunReport.plannedOperationsCount,
      currentLabel:
        mode === 'resume'
          ? 'Reconciling previous restore state against Firestore...'
          : 'Validating & starting restore...',
    });

    try {
      const res = await restoreNonPiiBackupToFirestore(
        restoreSource,
        ownerUid,
        mediaCache,
        {
          resumeCompletedKeys,
          dryRunSnapshots: activeSnapshots,
          resumedDocStates: resumeDocStatesArg,
          onProgress: (p) => setRestoreProgress(p),
        }
      );

      setRestoreResult(res);
      setHistoryLog(
        appendBackupHistoryLog({
          type: 'live_restore',
          status: res.ok ? 'PASS' : 'FAILED',
          createdAt: new Date().toISOString(),
          totalRecords: res.restoredRecords,
          bytes: verifiedFileBytes,
          checksumPrefix: dryRunReport.computedChecksum.slice(0, 12) || 'site-only',
          note: res.message,
        })
      );
      setAuditEntries(
        appendAdminAuditEntry(
          res.ok ? 'Live CMS Restored' : 'Live CMS Partial Failure',
          `${res.restoredRecords}/${res.totalPlanned} operations`,
          res.ok ? 'PASS' : 'FAILED'
        )
      );
      void postServerAuditEvent(
        res.ok ? 'live_cms_restore_completed' : 'live_cms_restore_failed',
        `${res.restoredRecords}/${res.totalPlanned} operations`,
        res.ok ? 'PASS' : 'FAILED',
        { restoredRecords: res.restoredRecords, totalPlanned: res.totalPlanned }
      ).then((ok) => {
        if (ok) void refreshServerSecurityData();
      });

      if (res.ok) {
        clearRestoreCheckpointFromSession();
        setSavedCheckpoint(null);
        setResumedDocStates({});
        setAcknowledgeOverwrite(false);
        setConfirmRestoreText('');
        onNotify(res.message);
      } else {
        setResumedDocStates(res.reconciledDocStates);
        const checkpoint: RestoreSessionCheckpoint = {
          checksumSha256: verifiedFingerprint || dryRunReport.computedChecksum || 'site-only',
          restoreScope: res.restoreScope,
          totalPlanned: res.totalPlanned,
          succeededKeys: res.succeededKeys,
          pendingKeys: res.pendingKeys,
          dryRunSnapshots: activeSnapshots,
          reconciledDocStates: res.reconciledDocStates,
          updatedAt: new Date().toISOString(),
        };
        saveRestoreCheckpointToSession(checkpoint);
        setSavedCheckpoint(checkpoint);
        onNotify(res.message);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Restore failed.';
      setAuditEntries(appendAdminAuditEntry('Live CMS Restore Failed', msg, 'FAILED'));
      void postServerAuditEvent('live_cms_restore_failed', msg.slice(0, 120), 'FAILED');
      onNotify(msg);
    } finally {
      restoreMutex.release();
      setBusyRestore(false);
    }
  };

  const handleDiscardSavedCheckpoint = () => {
    if (exportMutex.isLocked() || restoreMutex.isLocked() || busyExport || busyRestore) return;
    clearRestoreCheckpointFromSession();
    setSavedCheckpoint(null);
    setResumedDocStates({});
    onNotify('Saved restore checkpoint discarded.');
  };

  const activeVerifiedChecksum =
    verifiedFingerprint || dryRunReport?.computedChecksum || (dryRunReport?.siteOnlyData ? 'site-only' : '');
  const savedCheckpointEvaluation =
    dryRunReport?.ok && savedCheckpoint
      ? evaluateRestoreResumability({
          checkpoint: savedCheckpoint,
          verifiedChecksum: activeVerifiedChecksum,
          report: dryRunReport,
          dryRunSnapshots,
        })
      : null;

  return (
    <div className="space-y-8">
      {/* Honest Export Scope Notice */}
      <div
        style={{ borderRadius: 'var(--radius-card)' }}
        className="p-5 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 flex items-start gap-3.5"
      >
        <Info className="w-5 h-5 text-[var(--brand-accent)] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1 text-xs">
          <div className="font-bold text-[var(--brand-primary)] dark:text-white">
            Selected CMS Collections JSON Export (Not a Full Native Firestore Backup)
          </div>
          <p className="text-[#687386] dark:text-slate-300 leading-relaxed">
            Exports your website content collections (Site Config, Portfolio Projects, Articles &amp; Hub, Loksewa Notes, NRB &amp; Banking Notes, Study Resources, and MCQ Bank) from your verified Admin session. It is <strong>not</strong> a complete Google Cloud Firestore export (<code className="font-mono">gcloud firestore export</code>) and never exports Firebase Auth user accounts, passwords, API keys, or private credentials.
          </p>
        </div>
      </div>

      {/* Primary Backup Export & Verification Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Card 1: Download Database Backup (JSON) */}
        <div
          style={{ borderRadius: 'var(--radius-card)' }}
          className="lg:col-span-6 p-6 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDriveDownload className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[var(--brand-primary)] dark:text-white">
                Export Website Database Backup
              </h2>
            </div>
            <span className="text-[11px] font-mono text-[#687386] dark:text-slate-400">
              JSON · SHA-256
            </span>
          </div>

          {/* Included Website Collections Summary */}
          <div className="p-3.5 rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
            <div className="font-semibold text-[var(--brand-primary)] dark:text-white">
              Included Website Content Collections
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-[#687386] dark:text-slate-300 tabular-nums">
              <div>Site Config: 1 doc</div>
              <div>Portfolio Projects: {projects.length}</div>
              <div>Articles &amp; Hub: {articles.length}</div>
              <div>Loksewa Notes: {loksewaNotes.length}</div>
              <div>NRB &amp; Banking: {nrbNotes.length}</div>
              <div>Study Resources: {resources.length}</div>
              <div>MCQ Questions: {mcqs.length}</div>
              <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                Credentials / UIDs: Excluded
              </div>
            </div>
          </div>

          {/* Explicit Media & Private Contact Messages Inclusion Status */}
          <div className="space-y-3 text-xs">
            <label className="flex items-start justify-between gap-3 p-3 rounded-md border border-slate-200/80 dark:border-slate-800 cursor-pointer">
              <span className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={includeMedia}
                  onChange={(e) => setIncludeMedia(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <span className="block font-semibold text-[var(--brand-primary)] dark:text-white">
                    Cached Uploaded Media Assets
                  </span>
                  <span className="block text-[11px] text-[#687386] dark:text-slate-400">
                    Embeds {mediaCache.size} cached image/document data URLs. External Behance CDN URLs remain links.
                  </span>
                </span>
              </span>
              <span
                className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                  includeMedia
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {includeMedia ? 'Included' : 'Excluded'}
              </span>
            </label>

            <label className="flex items-start justify-between gap-3 p-3 rounded-md border border-slate-200/80 dark:border-slate-800 cursor-pointer">
              <span className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={includeContactPii}
                  onChange={(e) => setIncludeContactPii(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <span className="block font-semibold text-[var(--brand-primary)] dark:text-white">
                    Private Contact Messages ({messages.length} inquiries)
                  </span>
                  <span className="block text-[11px] text-[#687386] dark:text-slate-400">
                    Excluded by default to protect visitor email &amp; message PII. Store offline encrypted if included.
                  </span>
                </span>
              </span>
              <span
                className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                  includeContactPii
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {includeContactPii ? 'Included (PII)' : 'Excluded'}
              </span>
            </label>
          </div>

          <button
            type="button"
            disabled={busyExport || busyRestore}
            onClick={() => void handleDownloadBackupJson()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95 disabled:opacity-60"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>
              {busyExport ? 'Generating Backup JSON...' : 'Download Database Backup (JSON)'}
            </span>
          </button>

          {/* Creation Date, File Size & Success/Error Status */}
          {lastExportStatus && (
            <div
              className={`p-4 rounded-md border text-xs space-y-2 ${
                lastExportStatus.status === 'SUCCESS'
                  ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900'
                  : 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[var(--brand-primary)] dark:text-white">
                  Latest Backup Status
                </span>
                <StatusBadge status={lastExportStatus.status === 'SUCCESS' ? 'PASS' : 'FAILED'} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[#687386] dark:text-slate-300">
                <div>
                  <strong>Created:</strong> {formatReadableTimestamp(lastExportStatus.createdAt)}
                </div>
                <div>
                  <strong>File Size:</strong>{' '}
                  {lastExportStatus.bytes > 0
                    ? `${formatFileSize(lastExportStatus.bytes)} (${lastExportStatus.bytes.toLocaleString()} bytes)`
                    : '—'}
                </div>
                <div className="truncate">
                  <strong>File:</strong> <code className="font-mono">{lastExportStatus.fileName}</code>
                </div>
                <div>
                  <strong>SHA-256:</strong>{' '}
                  <code className="font-mono">{lastExportStatus.checksumPrefix}…</code>
                </div>
              </div>
              <div className="text-[11px] text-[#687386] dark:text-slate-300">
                {lastExportStatus.message}
              </div>
            </div>
          )}
        </div>

        {/* Card 2: Backup Verification & Safe Manual Restore */}
        <div
          style={{ borderRadius: 'var(--radius-card)' }}
          className="lg:col-span-6 p-6 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-5"
        >
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[var(--brand-primary)] dark:text-white">
              Verify Backup &amp; Controlled Restore
            </h2>
          </div>

          <p className="text-xs text-[#687386] dark:text-slate-300 leading-relaxed">
            Verify that your downloaded <code className="font-mono">.json</code> backup is valid, uncorrupted, and matches Firestore schemas without modifying production data. Live restore remains locked until verification passes and you confirm explicitly.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busyExport || busyRestore}
              onClick={() => void handleRunLiveSelfTest()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] rounded-md hover:opacity-95 disabled:opacity-60"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Verify Current Backup Integrity</span>
            </button>

            <input
              ref={restoreFileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleUploadBackupForDryRun(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={busyExport || busyRestore}
              onClick={() => restoreFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-md hover:border-[var(--brand-accent)] disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
              <span>Verify Backup File (.json)</span>
            </button>
          </div>

          {busyRestore && (
            <div className="p-3 rounded-md bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <strong>Operation active — do not close or refresh this tab.</strong> Leaving mid-restore can leave Firestore partially updated across collections.
              </div>
            </div>
          )}

          {savedCheckpoint && !dryRunReport?.ok && (
            <div className="p-3.5 rounded-md bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800 text-xs space-y-2">
              <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Unfinished Restore Checkpoint Found ({savedCheckpoint.succeededKeys.length}/
                  {savedCheckpoint.totalPlanned} completed)
                </span>
              </div>
              <p className="text-[11px] text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                For security and storage safety, raw backup payloads and media blobs are <strong>never</strong> stored in browser storage. To reconcile already-written documents against Firestore and resume the remaining {savedCheckpoint.pendingKeys.length} pending operation(s), re-upload and verify the exact same <code className="font-mono">.json</code> backup file (SHA-256 prefix:{' '}
                <code className="font-mono">{savedCheckpoint.checksumSha256.slice(0, 12)}…</code>).
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyExport || busyRestore}
                  onClick={() => restoreFileInputRef.current?.click()}
                  className="px-3 py-1.5 text-[11px] font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded disabled:opacity-50"
                >
                  Re-Upload Backup File to Resume
                </button>
                <button
                  type="button"
                  disabled={busyExport || busyRestore}
                  onClick={handleDiscardSavedCheckpoint}
                  className="px-3 py-1.5 text-[11px] font-semibold border border-amber-400/70 text-amber-900 dark:text-amber-200 rounded hover:bg-amber-100/60 dark:hover:bg-amber-900/30 disabled:opacity-50"
                >
                  Discard Checkpoint
                </button>
              </div>
            </div>
          )}

          {dryRunReport && (
            <div className="p-4 rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[var(--brand-primary)] dark:text-white truncate">
                  Verification Result: {verifiedFileName}
                </span>
                <StatusBadge status={dryRunReport.ok ? 'PASS' : 'FAILED'} />
              </div>

              <div className="text-[11px] font-medium text-[var(--brand-primary)] dark:text-slate-200">
                Format: {dryRunReport.formatLabel}
                {dryRunReport.backupVersion !== null ? ` · Version ${dryRunReport.backupVersion}` : ''}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] text-[#687386] dark:text-slate-300 tabular-nums">
                <div>Created: {dryRunReport.createdAt ? formatReadableTimestamp(dryRunReport.createdAt) : '—'}</div>
                <div>File Size: {verifiedFileBytes > 0 ? formatFileSize(verifiedFileBytes) : '—'}</div>
                <div>
                  Integrity:{' '}
                  {dryRunReport.checksumAlgorithm === 'NONE'
                    ? 'No Checksum (Legacy)'
                    : dryRunReport.checksumAlgorithm === 'UNAVAILABLE'
                      ? 'SHA-256 Unavailable'
                      : dryRunReport.checksumValid
                        ? 'SHA-256 MATCH'
                        : 'SHA-256 MISMATCH'}
                </div>
                <div>Site Config: {dryRunReport.siteDataAvailable ? 'Ready' : 'Missing'}</div>
                <div>Projects: {dryRunReport.recordCounts.projects}</div>
                <div>Articles: {dryRunReport.recordCounts.articles}</div>
                <div>Loksewa: {dryRunReport.recordCounts.loksewa_notes}</div>
                <div>NRB: {dryRunReport.recordCounts.nrb_notes}</div>
                <div>Resources: {dryRunReport.recordCounts.resources}</div>
                <div>MCQs: {dryRunReport.recordCounts.mcqs}</div>
                <div>
                  Media:{' '}
                  {dryRunReport.includesMediaAssets
                    ? `${dryRunReport.recordCounts.mediaAssets} (${formatFileSize(dryRunReport.mediaAssetsTotalBytes)})`
                    : 'None'}
                </div>
                <div>
                  Contact PII:{' '}
                  {dryRunReport.includesContactPii
                    ? `Present (${dryRunReport.recordCounts.contact_messages}, Untouched)`
                    : 'Excluded'}
                </div>
              </div>

              {dryRunReport.ok && (
                <div className="p-2.5 rounded bg-white/80 dark:bg-[#0B1933] border border-slate-200/80 dark:border-slate-800 text-[11px] text-[#687386] dark:text-slate-300 space-y-1">
                  <div>
                    <strong>Restore Plan:</strong> {dryRunReport.plannedOperationsCount} upsert operation(s) queued.{' '}
                    <strong>Protected / Untouched:</strong> {dryRunReport.protectedCollections.join(', ')}.
                  </div>
                  {dryRunReport.checksumTrustNote && (
                    <div className="text-[10.5px] opacity-90">{dryRunReport.checksumTrustNote}</div>
                  )}
                </div>
              )}

              {dryRunReport.warnings.length > 0 && (
                <ul className="text-amber-700 dark:text-amber-400 text-[11px] space-y-1">
                  {dryRunReport.warnings.map((w, i) => (
                    <li key={i}>• {w}</li>
                  ))}
                </ul>
              )}

              {dryRunReport.errors.length > 0 && (
                <ul className="text-rose-600 dark:text-rose-400 text-[11px] space-y-1">
                  {dryRunReport.errors.map((err, i) => (
                    <li key={i}>• {err}</li>
                  ))}
                </ul>
              )}

              {restoreProgress && busyRestore && (
                <div className="p-2.5 rounded bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-[11px] text-blue-800 dark:text-blue-200">
                  Restoring ({restoreProgress.completed}/{restoreProgress.total}): {restoreProgress.currentLabel}
                </div>
              )}

              {restoreResult && (
                <div
                  className={`p-3 rounded border text-[11px] space-y-1.5 ${
                    restoreResult.ok
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                      : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <div className="font-semibold">{restoreResult.message}</div>
                  <div>
                    Completed: {restoreResult.succeededKeys.length} · Failed: {restoreResult.failedOperations.length} · Pending:{' '}
                    {restoreResult.pendingKeys.length}
                    {restoreResult.reconciledSkippedCount > 0
                      ? ` · Verified against Firestore: ${restoreResult.reconciledSkippedCount}`
                      : ''}{' '}
                    (Multi-collection writes run sequentially and are not globally atomic.)
                  </div>
                  {!restoreResult.ok && restoreResult.pendingKeys.length > 0 && (
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyExport || busyRestore || !ownerUid}
                        onClick={() =>
                          void handleApplyVerifiedRestore('resume', {
                            checksumSha256: activeVerifiedChecksum,
                            restoreScope: restoreResult.restoreScope,
                            totalPlanned: restoreResult.totalPlanned,
                            succeededKeys: restoreResult.succeededKeys,
                            pendingKeys: restoreResult.pendingKeys,
                            dryRunSnapshots: restoreResult.dryRunSnapshots,
                            reconciledDocStates: restoreResult.reconciledDocStates,
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded disabled:opacity-50"
                      >
                        Resume Remaining Operations ({restoreResult.pendingKeys.length} pending)
                      </button>
                      {savedCheckpoint && (
                        <button
                          type="button"
                          disabled={busyExport || busyRestore}
                          onClick={handleDiscardSavedCheckpoint}
                          className="px-3 py-1.5 text-xs font-semibold border border-rose-400/70 text-rose-700 dark:text-rose-200 rounded hover:bg-rose-100/60 dark:hover:bg-rose-900/30 disabled:opacity-50"
                        >
                          Discard Checkpoint
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {dryRunReport.ok &&
                savedCheckpoint &&
                savedCheckpointEvaluation?.canResume &&
                !restoreResult && (
                  <div className="p-3 rounded bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800 text-[11px] space-y-2">
                    <div className="font-semibold text-amber-900 dark:text-amber-200">
                      Matching Saved Checkpoint ({savedCheckpointEvaluation.completedCount}/
                      {savedCheckpointEvaluation.totalPlanned} completed)
                    </div>
                    <p className="text-amber-900/90 dark:text-amber-200/90">
                      This verified backup matches your unfinished restore checkpoint. Resuming reconciles every previously completed step directly against live Firestore before skipping or re-running.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyExport || busyRestore || !ownerUid}
                        onClick={() => void handleApplyVerifiedRestore('resume', savedCheckpoint)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded disabled:opacity-50"
                      >
                        Resume Unfinished Restore ({savedCheckpointEvaluation.pendingCount} pending)
                      </button>
                      <button
                        type="button"
                        disabled={busyExport || busyRestore}
                        onClick={handleDiscardSavedCheckpoint}
                        className="px-3 py-1.5 text-xs font-semibold border border-amber-400/70 text-amber-900 dark:text-amber-200 rounded"
                      >
                        Discard Checkpoint
                      </button>
                    </div>
                  </div>
                )}

              {dryRunReport.ok &&
                savedCheckpoint &&
                savedCheckpointEvaluation &&
                !savedCheckpointEvaluation.canResume &&
                !restoreResult && (
                  <div className="p-3 rounded bg-slate-100/90 dark:bg-slate-900/60 border border-slate-300 dark:border-slate-700 text-[11px] space-y-2 text-slate-700 dark:text-slate-300">
                    <div>
                      <strong>Saved Checkpoint Notice:</strong> {savedCheckpointEvaluation.reason}
                    </div>
                    <button
                      type="button"
                      disabled={busyExport || busyRestore}
                      onClick={handleDiscardSavedCheckpoint}
                      className="px-3 py-1 text-[11px] font-semibold border border-slate-400/70 rounded"
                    >
                      Discard Old Checkpoint
                    </button>
                  </div>
                )}

              {/* Separate Multi-Step Confirmation Gate for Production Restore */}
              {dryRunReport.ok && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                    {dryRunReport.restoreScope === 'site_data_only'
                      ? 'Manual Production Restore Gate — Site Config Only'
                      : 'Manual Production Restore Gate (Requires Verification + Confirmation)'}
                  </div>
                  <label className="flex items-start gap-2 text-[11px] text-[#687386] dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acknowledgeOverwrite}
                      onChange={(e) => setAcknowledgeOverwrite(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      {dryRunReport.restoreScope === 'site_data_only'
                        ? 'I confirm I want to restore ONLY Site Settings & Layout (portfolio_site/main) from this legacy JSON. Projects, articles, Loksewa/NRB notes, resources, MCQs, contact messages, and auth accounts will remain untouched.'
                        : 'I confirm I want to overwrite Site Config and selected CMS collections (projects, articles, notes, resources, MCQs) in Firestore. Existing records not in this backup are not deleted, and private contact messages and auth accounts are never modified.'}
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={confirmRestoreText}
                      onChange={(e) => setConfirmRestoreText(e.target.value)}
                      placeholder="Type RESTORE to unlock"
                      className="flex-1 min-w-[180px] px-3 py-1.5 text-xs bg-white dark:bg-[#0B1933] border border-slate-200 dark:border-slate-700 rounded"
                    />
                    <button
                      type="button"
                      disabled={
                        busyExport ||
                        busyRestore ||
                        !ownerUid ||
                        !acknowledgeOverwrite ||
                        confirmRestoreText !== 'RESTORE'
                      }
                      onClick={() => void handleApplyVerifiedRestore('initial')}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded disabled:opacity-40"
                    >
                      {dryRunReport.restoreScope === 'site_data_only'
                        ? 'Restore Site Config Only'
                        : 'Restore Selected CMS Collections'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Backup Execution Log & Admin Audit Trail */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div
          style={{ borderRadius: 'var(--radius-card)' }}
          className="p-6 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-3"
        >
          <h3 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
            Backup &amp; Verification Execution Log
          </h3>
          {historyLog.length === 0 ? (
            <p className="text-xs text-[#687386] dark:text-slate-400">
              No backup downloads or verification runs recorded in this browser yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
              {historyLog.slice(0, 6).map((item) => (
                <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--brand-primary)] dark:text-white">
                      {item.type.replace(/_/g, ' ').toUpperCase()} · {item.totalRecords} records
                      {item.bytes > 0 ? ` · ${formatFileSize(item.bytes)}` : ''}
                    </div>
                    <div className="text-[#687386] dark:text-slate-400 truncate">{item.note}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusBadge status={item.status} />
                    <div className="text-[11px] font-mono tabular-nums text-[#687386] dark:text-slate-400 mt-0.5">
                      {item.createdAt.slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          style={{ borderRadius: 'var(--radius-card)' }}
          className="p-6 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
              Authoritative Server Audit Log (admin_audit_logs)
            </h3>
            <button
              type="button"
              onClick={() => void refreshServerSecurityData()}
              className="text-[11px] font-semibold text-[var(--brand-accent)] hover:underline"
            >
              Refresh
            </button>
          </div>
          {serverAuditEntries.length > 0 ? (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
              {serverAuditEntries.slice(0, 6).map((entry) => (
                <div key={entry.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--brand-primary)] dark:text-white">
                      {entry.action}
                    </div>
                    <div className="text-[#687386] dark:text-slate-400 truncate">
                      {entry.target} · {entry.actorEmail}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusBadge status={entry.status} />
                    <div className="text-[11px] font-mono tabular-nums text-[#687386] dark:text-slate-400 mt-0.5">
                      {entry.createdAtIso.slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-[#687386] dark:text-slate-400 space-y-1">
              <p>
                {serverAuditError
                  ? `Server audit log unavailable: ${serverAuditError}`
                  : 'No server-persisted audit events recorded yet.'}
              </p>
              {auditEntries.length > 0 && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Browser-local convenience history ({auditEntries.length} items) is stored locally and is NOT an authoritative audit log.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* System Security Checklist Table */}
      <div
        style={{ borderRadius: 'var(--radius-card)' }}
        className="bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
              Security Posture &amp; Infrastructure Health
            </h2>
          </div>
          <span className="text-xs font-mono text-[#687386] dark:text-slate-400">
            {posture.projectId}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#071021] text-[#687386] dark:text-slate-400">
                <th className="py-3 px-6 font-semibold">Security Control</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Status</th>
                <th className="py-3 px-6 font-semibold">Verified Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {securityChecks.map((row) => (
                <tr key={row.check}>
                  <td className="py-3.5 px-6 font-semibold text-[var(--brand-primary)] dark:text-white whitespace-nowrap">
                    {row.check}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="py-3.5 px-6 text-[#687386] dark:text-slate-300 leading-relaxed">
                    {row.detail}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
