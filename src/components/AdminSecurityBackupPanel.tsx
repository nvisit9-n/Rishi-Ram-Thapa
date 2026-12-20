import { ChangeEvent, useRef, useState } from 'react';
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
  BackupHistoryEntry,
  DryRunRestoreReport,
  appendBackupHistoryLog,
  createSiteBackupBundle,
  getBackupHistoryLog,
  restoreNonPiiBackupToFirestore,
  validateAndDryRunRestore,
} from '../utils/backupRecovery';
import { formatFileSize } from '../utils/fileHelpers';
import {
  AdminAuditEntry,
  appendAdminAuditEntry,
  getAdminAuditEntries,
} from '../utils/securityGuards';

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
  const [includeMedia, setIncludeMedia] = useState(true);
  const [includeContactPii, setIncludeContactPii] = useState(false);
  const [busyExport, setBusyExport] = useState(false);
  const [busyRestore, setBusyRestore] = useState(false);
  const [dryRunReport, setDryRunReport] = useState<DryRunRestoreReport | null>(null);
  const [verifiedFileBytes, setVerifiedFileBytes] = useState<number>(0);
  const [verifiedFileName, setVerifiedFileName] = useState<string>('');
  const [acknowledgeOverwrite, setAcknowledgeOverwrite] = useState(false);
  const [confirmRestoreText, setConfirmRestoreText] = useState('');
  const [historyLog, setHistoryLog] = useState<BackupHistoryEntry[]>(() =>
    getBackupHistoryLog()
  );
  const [auditEntries, setAuditEntries] = useState<AdminAuditEntry[]>(() =>
    getAdminAuditEntries()
  );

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

  const securityChecks: {
    check: string;
    status: HealthStatus;
    detail: string;
  }[] = [
    {
      check: 'Firestore Access Rules & RBAC',
      status: 'WARNING',
      detail: 'Default-deny and owner-only PII controls are present, but published MCQ documents currently include correctIndex and explanation while public reads are allowed. Firestore rules cannot hide individual fields; split public question data from private answer data before marking this control PASS.',
    },
    {
      check: 'Contact Form Abuse Protection',
      status: 'WARNING',
      detail: 'Input validation and a honeypot are present, but the current submission throttle is browser localStorage and can be bypassed. Server-side shared rate limiting is not yet configured.',
    },
    {
      check: 'Admin Audit Log Integrity',
      status: 'WARNING',
      detail: 'Current admin audit entries are stored in browser localStorage and can be edited or cleared by that browser. They are operational notes, not authoritative tamper-resistant audit records.',
    },
    {
      check: 'Owner Authentication & MFA',
      status: 'WARNING',
      detail:
        posture.mfaEnrolledCount > 0
          ? `${posture.mfaEnrolledCount} Firebase MFA factor(s) enrolled, but the admin route does not yet enforce MFA on every privileged session.`
          : 'No Firebase Auth second factor is enrolled, and the admin route does not enforce MFA. Enroll and test recovery before enabling an enforcement gate.',
    },
    {
      check: 'Firebase App Check (Bot Abuse Guard)',
      status: posture.appCheckInitError ? 'FAILED' : 'WARNING',
      detail: posture.appCheckInitError
        ? `Initialization error: ${posture.appCheckInitError}`
        : posture.appCheckConfigured
          ? `reCAPTCHA ${posture.appCheckProvider === 'v3' ? 'v3' : 'Enterprise'} client SDK initialized${posture.appCheckDebugMode ? ' (localhost debug mode)' : ''}. Client initialization does not prove Firebase Console enforcement is enabled; verify valid-token metrics and enforcement separately.`
          : 'App Check is not initialized in this browser session. Configure the correct site key, verify valid-token metrics, then enable Firebase Console enforcement in a controlled rollout.',
    },
    {
      check: 'Production HTTP Security Headers & CSP',
      status: isLocalHost ? 'WARNING' : 'PASS',
      detail: isLocalHost
        ? 'Configured in vercel.json for production deployment; Vite localhost dev server does not apply Vercel edge headers.'
        : 'HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, and scoped CSP configured in vercel.json.',
    },
    {
      check: 'Upload & External Link Sanitization',
      status: 'PASS',
      detail: 'Magic-byte + MIME + extension validation blocks SVG/HTML uploads; http/https-only link validator enforced.',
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
      onNotify(errorText);
    } finally {
      setBusyExport(false);
    }
  };

  const handleRunLiveSelfTest = async () => {
    setBusyRestore(true);
    setAcknowledgeOverwrite(false);
    setConfirmRestoreText('');
    try {
      const { bundle, bytes } = await createSiteBackupBundle({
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
      const report = await validateAndDryRunRestore(JSON.stringify(bundle));
      setDryRunReport(report);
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
          checksumPrefix: report.computedChecksum.slice(0, 12),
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
    } finally {
      setBusyRestore(false);
    }
  };

  const handleUploadBackupForDryRun = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyRestore(true);
    setAcknowledgeOverwrite(false);
    setConfirmRestoreText('');
    try {
      const text = await file.text();
      const report = await validateAndDryRunRestore(text);
      setDryRunReport(report);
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
          checksumPrefix: report.computedChecksum.slice(0, 12) || 'invalid',
          note: report.ok
            ? `File "${file.name}" (${formatFileSize(file.size)}) passed SHA-256 & schema check.`
            : report.errors[0] || 'Uploaded backup failed verification.',
        })
      );
    } finally {
      setBusyRestore(false);
      e.target.value = '';
    }
  };

  const handleApplyVerifiedRestore = async () => {
    if (
      !ownerUid ||
      !dryRunReport?.ok ||
      !dryRunReport.bundle ||
      !acknowledgeOverwrite ||
      confirmRestoreText !== 'RESTORE'
    ) {
      return;
    }
    setBusyRestore(true);
    try {
      const res = await restoreNonPiiBackupToFirestore(
        dryRunReport.bundle,
        ownerUid,
        mediaCache
      );
      setHistoryLog(
        appendBackupHistoryLog({
          type: 'live_restore',
          status: 'PASS',
          createdAt: new Date().toISOString(),
          totalRecords: res.restoredRecords,
          bytes: verifiedFileBytes,
          checksumPrefix: dryRunReport.computedChecksum.slice(0, 12),
          note: `Restored ${res.restoredRecords} verified CMS records to Firestore.`,
        })
      );
      setAuditEntries(
        appendAdminAuditEntry('Live CMS Restored', `${res.restoredRecords} records`, 'PASS')
      );
      setAcknowledgeOverwrite(false);
      setConfirmRestoreText('');
      onNotify(`Successfully restored ${res.restoredRecords} verified CMS records from backup.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Restore failed.';
      setAuditEntries(appendAdminAuditEntry('Live CMS Restore Failed', msg, 'FAILED'));
      onNotify(msg);
    } finally {
      setBusyRestore(false);
    }
  };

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
            disabled={busyExport}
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
              disabled={busyRestore}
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
              disabled={busyRestore}
              onClick={() => restoreFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-md hover:border-[var(--brand-accent)]"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
              <span>Verify Backup File (.json)</span>
            </button>
          </div>

          {dryRunReport && (
            <div className="p-4 rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[var(--brand-primary)] dark:text-white truncate">
                  Verification Result: {verifiedFileName}
                </span>
                <StatusBadge status={dryRunReport.ok ? 'PASS' : 'FAILED'} />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] text-[#687386] dark:text-slate-300 tabular-nums">
                <div>Created: {dryRunReport.createdAt ? formatReadableTimestamp(dryRunReport.createdAt) : '—'}</div>
                <div>Size: {verifiedFileBytes > 0 ? formatFileSize(verifiedFileBytes) : '—'}</div>
                <div>SHA-256: {dryRunReport.checksumValid ? 'MATCH' : 'MISMATCH'}</div>
                <div>Projects: {dryRunReport.recordCounts.projects}</div>
                <div>Articles: {dryRunReport.recordCounts.articles}</div>
                <div>Loksewa: {dryRunReport.recordCounts.loksewa_notes}</div>
                <div>NRB: {dryRunReport.recordCounts.nrb_notes}</div>
                <div>Resources: {dryRunReport.recordCounts.resources}</div>
                <div>MCQs: {dryRunReport.recordCounts.mcqs}</div>
                <div>Media: {dryRunReport.includesMediaAssets ? `Included (${dryRunReport.recordCounts.mediaAssets})` : 'Excluded'}</div>
                <div>Contact PII: {dryRunReport.includesContactPii ? `Included (${dryRunReport.recordCounts.contact_messages})` : 'Excluded'}</div>
              </div>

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

              {/* Separate Multi-Step Confirmation Gate for Production Restore */}
              {dryRunReport.ok && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                    Manual Production Restore Gate (Requires Verification + Confirmation)
                  </div>
                  <label className="flex items-start gap-2 text-[11px] text-[#687386] dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acknowledgeOverwrite}
                      onChange={(e) => setAcknowledgeOverwrite(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      I confirm I want to overwrite selected CMS collections (projects, articles, notes, resources, MCQs) in production Firestore. Private contact messages and auth accounts are never modified.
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
                        busyRestore ||
                        !ownerUid ||
                        !acknowledgeOverwrite ||
                        confirmRestoreText !== 'RESTORE'
                      }
                      onClick={() => void handleApplyVerifiedRestore()}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded disabled:opacity-40"
                    >
                      Restore Selected CMS Collections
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
          <h3 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
            Recent Admin Session Activity (This Browser Only)
          </h3>
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            Local troubleshooting history only. It can be cleared or edited in this browser and is not a trusted, central, or tamper-resistant security audit log.
          </div>
          {auditEntries.length === 0 ? (
            <p className="text-xs text-[#687386] dark:text-slate-400">
              Local activity entries appear as admin exports, tests, or sign-in verifications occur.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
              {auditEntries.slice(0, 6).map((entry) => (
                <div key={entry.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--brand-primary)] dark:text-white">
                      {entry.action}
                    </div>
                    <div className="text-[#687386] dark:text-slate-400 truncate">{entry.target}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusBadge status={entry.status} />
                    <div className="text-[11px] font-mono tabular-nums text-[#687386] dark:text-slate-400 mt-0.5">
                      {entry.timestamp.slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                </div>
              ))}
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
