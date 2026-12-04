import {
  CmsArticle,
  ContactInquiry,
  LoksewaNote,
  McqQuestion,
  NrbNote,
  StudyResource,
} from '../data/knowledgeDefaults';
import { PortfolioProject, PortfolioSiteData } from '../data/siteData';
import {
  saveProjectRecord,
  upsertArticleRecord,
  upsertLoksewaRecord,
  upsertMcqRecord,
  upsertNrbRecord,
  upsertResourceRecord,
} from '../services/cmsSync';
import { ensureMediaStored, saveSiteDataToFirestore } from '../services/portfolioSync';
import firebaseConfig from '../../firebase-applet-config.json';

export interface BackupPayloadContent {
  siteData: PortfolioSiteData;
  collections: {
    projects: PortfolioProject[];
    articles: CmsArticle[];
    loksewa_notes: LoksewaNote[];
    nrb_notes: NrbNote[];
    resources: StudyResource[];
    mcqs: McqQuestion[];
    contact_messages?: ContactInquiry[];
  };
  mediaAssets: Record<string, string>;
}

export interface SiteBackupBundle {
  backupVersion: number;
  exportScope: 'selected_cms_collections';
  exportScopeNote: string;
  createdAt: string;
  projectId: string;
  includesContactPii: boolean;
  includesMediaAssets: boolean;
  includedCollections: string[];
  excludedCollections: string[];
  recordCounts: {
    projects: number;
    articles: number;
    loksewa_notes: number;
    nrb_notes: number;
    resources: number;
    mcqs: number;
    contact_messages: number;
    mediaAssets: number;
  };
  checksumSha256: string;
  payload: BackupPayloadContent;
}

export interface DryRunRestoreReport {
  ok: boolean;
  checksumValid: boolean;
  expectedChecksum: string;
  computedChecksum: string;
  createdAt: string;
  projectId: string;
  includesContactPii: boolean;
  includesMediaAssets: boolean;
  recordCounts: SiteBackupBundle['recordCounts'];
  errors: string[];
  warnings: string[];
  bundle: SiteBackupBundle | null;
}

export interface BackupHistoryEntry {
  id: string;
  type: 'manual_export' | 'sandbox_restore_test' | 'live_restore';
  status: 'PASS' | 'FAILED';
  createdAt: string;
  totalRecords: number;
  bytes: number;
  checksumPrefix: string;
  note: string;
}

const BACKUP_HISTORY_KEY = 'rishi_backup_history_v1';
const SENSITIVE_KEYS = new Set(['ownerUid', 'uid', 'apiKey', 'authToken', 'refreshToken', 'password', 'secret']);

function stripPrivateAuthFields<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripPrivateAuthFields(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k)) continue;
      out[k] = stripPrivateAuthFields(v);
    }
    return out as T;
  }
  return value;
}

export async function computeSha256Hex(text: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic digest only if WebCrypto subtle is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 255);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function createSiteBackupBundle(input: {
  siteData: PortfolioSiteData;
  projects: PortfolioProject[];
  articles: CmsArticle[];
  loksewaNotes: LoksewaNote[];
  nrbNotes: NrbNote[];
  resources: StudyResource[];
  mcqs: McqQuestion[];
  messages: ContactInquiry[];
  mediaCache: Map<string, string>;
  includeContactPii?: boolean;
  includeMediaAssets?: boolean;
}): Promise<{ bundle: SiteBackupBundle; serialized: string; bytes: number }> {
  const includeContactPii = Boolean(input.includeContactPii);
  const includeMediaAssets = input.includeMediaAssets !== false;

  const mediaAssets: Record<string, string> = {};
  if (includeMediaAssets) {
    input.mediaCache.forEach((val, key) => {
      if (typeof val === 'string' && val.length <= 900000) {
        mediaAssets[key] = val;
      }
    });
  }

  const payload: BackupPayloadContent = {
    siteData: stripPrivateAuthFields(input.siteData),
    collections: {
      projects: stripPrivateAuthFields(input.projects),
      articles: stripPrivateAuthFields(input.articles),
      loksewa_notes: stripPrivateAuthFields(input.loksewaNotes),
      nrb_notes: stripPrivateAuthFields(input.nrbNotes),
      resources: stripPrivateAuthFields(input.resources),
      mcqs: stripPrivateAuthFields(input.mcqs),
      ...(includeContactPii ? { contact_messages: stripPrivateAuthFields(input.messages) } : {}),
    },
    mediaAssets,
  };

  const canonicalPayloadJson = JSON.stringify(payload);
  const checksumSha256 = await computeSha256Hex(canonicalPayloadJson);

  const includedCollections = [
    'portfolio_site/main',
    'projects',
    'articles',
    'loksewa_notes',
    'nrb_notes',
    'resources',
    'mcqs',
    ...(includeMediaAssets ? ['cached_media_assets'] : []),
    ...(includeContactPii ? ['contact_messages'] : []),
  ];

  const excludedCollections = [
    ...(!includeContactPii ? ['contact_messages (private visitor PII excluded)'] : []),
    ...(!includeMediaAssets ? ['cached_media_assets (excluded)'] : []),
    'firebase_auth_accounts_and_credentials (never exported)',
    'uncached_raw_firestore_media_docs_or_system_metadata',
  ];

  const bundle: SiteBackupBundle = {
    backupVersion: 1,
    exportScope: 'selected_cms_collections',
    exportScopeNote:
      'Selected CMS JSON export of website content collections. Does not include Firebase Auth accounts, private credentials, or a full native GCP Firestore snapshot.',
    createdAt: new Date().toISOString(),
    projectId: firebaseConfig.projectId,
    includesContactPii: includeContactPii,
    includesMediaAssets: includeMediaAssets,
    includedCollections,
    excludedCollections,
    recordCounts: {
      projects: input.projects.length,
      articles: input.articles.length,
      loksewa_notes: input.loksewaNotes.length,
      nrb_notes: input.nrbNotes.length,
      resources: input.resources.length,
      mcqs: input.mcqs.length,
      contact_messages: includeContactPii ? input.messages.length : 0,
      mediaAssets: Object.keys(mediaAssets).length,
    },
    checksumSha256,
    payload,
  };

  const serialized = JSON.stringify(bundle, null, 2);
  const bytes = new Blob([serialized]).size;
  return { bundle, serialized, bytes };
}

function isValidFirestoreDocId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

/**
 * Validates backup JSON integrity, recomputes SHA-256 payload checksum, and checks every record
 * against Firestore security-rule schemas without mutating live production documents.
 */
export async function validateAndDryRunRestore(
  rawInput: string | SiteBackupBundle
): Promise<DryRunRestoreReport> {
  const errors: string[] = [];
  const warnings: string[] = [];

  let parsed: SiteBackupBundle | null = null;
  try {
    parsed =
      typeof rawInput === 'string'
        ? (JSON.parse(rawInput) as SiteBackupBundle)
        : rawInput;
  } catch {
    return {
      ok: false,
      checksumValid: false,
      expectedChecksum: '',
      computedChecksum: '',
      createdAt: '',
      projectId: '',
      includesContactPii: false,
      includesMediaAssets: false,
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
      errors: ['Backup file is not valid JSON.'],
      warnings: [],
      bundle: null,
    };
  }

  if (!parsed || typeof parsed !== 'object' || parsed.backupVersion !== 1 || !parsed.payload) {
    return {
      ok: false,
      checksumValid: false,
      expectedChecksum: parsed?.checksumSha256 || '',
      computedChecksum: '',
      createdAt: parsed?.createdAt || '',
      projectId: parsed?.projectId || '',
      includesContactPii: false,
      includesMediaAssets: false,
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
      errors: ['Unsupported or corrupted backup schema (expected backupVersion: 1).'],
      warnings: [],
      bundle: null,
    };
  }

  const computedChecksum = await computeSha256Hex(JSON.stringify(parsed.payload));
  const checksumValid = Boolean(
    parsed.checksumSha256 && parsed.checksumSha256 === computedChecksum
  );
  if (!checksumValid) {
    errors.push('SHA-256 payload integrity checksum mismatch — backup file may have been altered.');
  }

  if (parsed.projectId !== firebaseConfig.projectId) {
    warnings.push(
      `Backup originated from project "${parsed.projectId}" while current project is "${firebaseConfig.projectId}".`
    );
  }

  const { siteData, collections, mediaAssets } = parsed.payload;
  if (!siteData || typeof siteData.name !== 'string' || !siteData.name.trim()) {
    errors.push('siteData.name is missing or empty.');
  }

  if (!collections || typeof collections !== 'object') {
    errors.push('collections block is missing from backup payload.');
  } else {
    if (!Array.isArray(collections.projects)) {
      errors.push('collections.projects must be an array.');
    } else {
      collections.projects.forEach((p, idx) => {
        if (!isValidFirestoreDocId(p.id) || !p.title || p.title.length > 180) {
          errors.push(`Project at index ${idx} violates Firestore ID/title constraints.`);
        }
      });
    }

    if (!Array.isArray(collections.articles)) {
      errors.push('collections.articles must be an array.');
    } else {
      collections.articles.forEach((a, idx) => {
        if (
          !isValidFirestoreDocId(a.id) ||
          !a.title ||
          !a.body ||
          !['draft', 'published', 'scheduled'].includes(a.status)
        ) {
          errors.push(`Article at index ${idx} violates required article rule schema.`);
        }
      });
    }

    if (!Array.isArray(collections.loksewa_notes)) {
      errors.push('collections.loksewa_notes must be an array.');
    } else {
      collections.loksewa_notes.forEach((n, idx) => {
        if (!isValidFirestoreDocId(n.id) || !n.title || !n.content) {
          errors.push(`Loksewa note at index ${idx} violates required schema.`);
        }
      });
    }

    if (!Array.isArray(collections.nrb_notes)) {
      errors.push('collections.nrb_notes must be an array.');
    } else {
      collections.nrb_notes.forEach((n, idx) => {
        if (!isValidFirestoreDocId(n.id) || !n.title || !n.content) {
          errors.push(`NRB note at index ${idx} violates required schema.`);
        }
      });
    }

    if (!Array.isArray(collections.resources)) {
      errors.push('collections.resources must be an array.');
    }

    if (!Array.isArray(collections.mcqs)) {
      errors.push('collections.mcqs must be an array.');
    } else {
      collections.mcqs.forEach((q, idx) => {
        if (
          !isValidFirestoreDocId(q.id) ||
          !Array.isArray(q.options) ||
          q.options.length !== 4 ||
          q.correctIndex < 0 ||
          q.correctIndex > 3
        ) {
          errors.push(`MCQ at index ${idx} violates 4-option/correctIndex rule schema.`);
        }
      });
    }
  }

  if (mediaAssets && typeof mediaAssets === 'object') {
    for (const [k, v] of Object.entries(mediaAssets)) {
      if (typeof v !== 'string' || v.length > 900000) {
        errors.push(`Media blob "${k}" exceeds 900 KB Firestore document size limit.`);
      }
    }
  }

  const recordCounts: SiteBackupBundle['recordCounts'] = {
    projects: collections?.projects?.length || 0,
    articles: collections?.articles?.length || 0,
    loksewa_notes: collections?.loksewa_notes?.length || 0,
    nrb_notes: collections?.nrb_notes?.length || 0,
    resources: collections?.resources?.length || 0,
    mcqs: collections?.mcqs?.length || 0,
    contact_messages: collections?.contact_messages?.length || 0,
    mediaAssets: mediaAssets ? Object.keys(mediaAssets).length : 0,
  };

  return {
    ok: errors.length === 0 && checksumValid,
    checksumValid,
    expectedChecksum: parsed.checksumSha256,
    computedChecksum,
    createdAt: parsed.createdAt,
    projectId: parsed.projectId,
    includesContactPii: Boolean(parsed.includesContactPii || (collections?.contact_messages?.length || 0) > 0),
    includesMediaAssets: Boolean(parsed.includesMediaAssets || (mediaAssets ? Object.keys(mediaAssets).length > 0 : false)),
    recordCounts,
    errors,
    warnings,
    bundle: errors.length === 0 && checksumValid ? parsed : null,
  };
}

/**
 * Executes a verified owner-only non-PII CMS restoration from a validated backup bundle.
 * Does NOT overwrite or mutate contact_messages PII.
 */
export async function restoreNonPiiBackupToFirestore(
  bundle: SiteBackupBundle,
  ownerUid: string,
  mediaCache: Map<string, string>
): Promise<{ restoredRecords: number }> {
  const report = await validateAndDryRunRestore(bundle);
  if (!report.ok || !report.bundle) {
    throw new Error(report.errors.join(' ') || 'Backup validation failed before restore.');
  }

  const { payload } = report.bundle;

  for (const [mediaId, dataUrl] of Object.entries(payload.mediaAssets || {})) {
    mediaCache.set(mediaId, dataUrl);
    await ensureMediaStored(dataUrl, ownerUid, mediaCache);
  }

  await saveSiteDataToFirestore(payload.siteData, ownerUid, mediaCache);

  let count = 1;
  for (let i = 0; i < payload.collections.projects.length; i++) {
    await saveProjectRecord(payload.collections.projects[i], ownerUid, mediaCache, i);
    count++;
  }
  for (const art of payload.collections.articles) {
    await upsertArticleRecord(art, ownerUid, mediaCache, true).catch(() =>
      upsertArticleRecord(art, ownerUid, mediaCache, false)
    );
    count++;
  }
  for (const lok of payload.collections.loksewa_notes) {
    await upsertLoksewaRecord(lok, ownerUid, true).catch(() =>
      upsertLoksewaRecord(lok, ownerUid, false)
    );
    count++;
  }
  for (const nrb of payload.collections.nrb_notes) {
    await upsertNrbRecord(nrb, ownerUid, true).catch(() =>
      upsertNrbRecord(nrb, ownerUid, false)
    );
    count++;
  }
  for (const res of payload.collections.resources) {
    await upsertResourceRecord(res, ownerUid, mediaCache, true).catch(() =>
      upsertResourceRecord(res, ownerUid, mediaCache, false)
    );
    count++;
  }
  for (const mcq of payload.collections.mcqs) {
    await upsertMcqRecord(mcq, ownerUid, true).catch(() =>
      upsertMcqRecord(mcq, ownerUid, false)
    );
    count++;
  }

  return { restoredRecords: count };
}

export function getBackupHistoryLog(): BackupHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BACKUP_HISTORY_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as BackupHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendBackupHistoryLog(entry: Omit<BackupHistoryEntry, 'id'>): BackupHistoryEntry[] {
  const record: BackupHistoryEntry = {
    id: `bak-${Date.now().toString(36)}`,
    ...entry,
  };
  if (typeof window === 'undefined') return [record];
  try {
    const existing = getBackupHistoryLog();
    const next = [record, ...existing].slice(0, 25);
    window.localStorage.setItem(BACKUP_HISTORY_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [record];
  }
}
