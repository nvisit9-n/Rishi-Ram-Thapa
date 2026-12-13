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
  COLLECTIONS,
  upsertArticleRecord,
  upsertLoksewaRecord,
  upsertMcqRecord,
  upsertNrbRecord,
  upsertProjectRecord,
  upsertResourceRecord,
} from '../services/cmsSync';
import {
  FirestoreDocSnapshotLike,
  FirestoreWritePrecondition,
  FirestoreWriteSdkOps,
  PORTFOLIO_MEDIA_COLLECTION,
  PORTFOLIO_SITE_COLLECTION,
  PORTFOLIO_SITE_DOC_ID,
  defaultFirestoreWriteSdkOps,
  restoreMediaAssetToFirestore,
  saveSiteDataToFirestore,
} from '../services/portfolioSync';
import { resolvedFirebaseConfig } from '../firebaseConfig';
import { getSafeExternalUrl } from './url';
import { sanitizeFileName } from './fileHelpers';
import { getSafeResourceDataUrl } from './resourceDownload';
import {
  DANGEROUS_OBJECT_KEYS,
  MAX_BUNDLE_BACKUP_FILE_BYTES,
  MAX_MEDIA_ASSETS_COUNT,
  MAX_MEDIA_DATA_URL_LENGTH,
  MAX_PERSISTED_URL_LENGTH,
  MEDIA_ID_FORMAT_RE,
  PRIVILEGED_AND_AUTH_KEYS,
  SAFE_FIRESTORE_DOC_BYTES,
  computeMediaId,
  computeSha256Details,
  computeSha256Hex,
  isPlainRecord,
  isValidFirestoreDocIdStrict,
  isValidIsoOrCalendarDateString,
  isValidOptionalDisplayDate,
  measureFirestoreDocUtf8Bytes,
  parseBackupJsonSafely,
  stripSensitiveAndInternalFields,
  validateAndNormalizeSiteData,
  validateMediaOrDocumentRef,
} from './backupValidation';

export { computeSha256Details, computeSha256Hex };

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

export type RestoreScopeMode = 'full_cms' | 'site_data_only' | 'invalid';
export type ChecksumAlgorithmStatus = 'SHA-256' | 'UNAVAILABLE' | 'NONE';

export interface RestoreOperationSummary {
  key: string;
  label: string;
  collection: string;
}

export interface DryRunRestoreReport {
  ok: boolean;
  restoreScope: RestoreScopeMode;
  formatLabel: string;
  backupVersion: number | null;
  siteDataAvailable: boolean;
  checksumValid: boolean;
  checksumAlgorithm: ChecksumAlgorithmStatus;
  checksumTrustNote: string;
  expectedChecksum: string;
  computedChecksum: string;
  createdAt: string;
  projectId: string;
  includesContactPii: boolean;
  includesMediaAssets: boolean;
  mediaAssetsTotalBytes: number;
  danglingMediaIds: string[];
  recordCounts: SiteBackupBundle['recordCounts'];
  plannedOperationsCount: number;
  protectedCollections: string[];
  errors: string[];
  warnings: string[];
  bundle: SiteBackupBundle | null;
  siteOnlyData: PortfolioSiteData | null;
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

export interface RestoreFailureDetail {
  key: string;
  label: string;
  error: string;
}

export interface RestoreExecutionProgress {
  completed: number;
  total: number;
  currentLabel: string;
}

export interface RemoteDocState {
  exists: boolean;
  updatedAtMs: number | null;
  hasUpdatedAtField: boolean;
}

export interface RemoteMediaState {
  exists: boolean;
  matchesExpectedDataUrl: boolean;
}

export interface RestoreSessionCheckpoint {
  checksumSha256: string;
  restoreScope: RestoreScopeMode;
  totalPlanned: number;
  succeededKeys: string[];
  pendingKeys: string[];
  dryRunSnapshots: Record<string, RemoteDocState>;
  reconciledDocStates: Record<string, RemoteDocState>;
  updatedAt: string;
}

export interface RestoreExecutionResult {
  ok: boolean;
  atomic: false;
  restoreScope: RestoreScopeMode;
  restoredRecords: number;
  totalPlanned: number;
  succeededKeys: string[];
  failedOperations: RestoreFailureDetail[];
  pendingKeys: string[];
  dryRunSnapshots: Record<string, RemoteDocState>;
  reconciledDocStates: Record<string, RemoteDocState>;
  reconciledSkippedCount: number;
  message: string;
}

export interface RestorePersistenceAdapter {
  docExists: (colName: string, docId: string) => Promise<boolean>;
  getDocState?: (colName: string, docId: string) => Promise<RemoteDocState>;
  getMediaState?: (mediaId: string, expectedDataUrl: string) => Promise<RemoteMediaState>;
  storeMediaAsset: (mediaId: string, dataUrl: string, ownerUid: string, mediaCache: Map<string, string>) => Promise<void>;
  saveSiteData: (
    siteData: PortfolioSiteData,
    ownerUid: string,
    mediaCache: Map<string, string>,
    precondition?: FirestoreWritePrecondition
  ) => Promise<void>;
  upsertProject: (
    project: PortfolioProject,
    ownerUid: string,
    mediaCache: Map<string, string>,
    isExisting: boolean,
    indexOrder: number,
    precondition?: FirestoreWritePrecondition
  ) => Promise<void>;
  upsertArticle: (
    article: CmsArticle,
    ownerUid: string,
    mediaCache: Map<string, string>,
    isExisting: boolean,
    precondition?: FirestoreWritePrecondition
  ) => Promise<void>;
  upsertLoksewa: (
    note: LoksewaNote,
    ownerUid: string,
    isExisting: boolean,
    precondition?: FirestoreWritePrecondition
  ) => Promise<void>;
  upsertNrb: (
    note: NrbNote,
    ownerUid: string,
    isExisting: boolean,
    precondition?: FirestoreWritePrecondition
  ) => Promise<void>;
  upsertResource: (
    resource: StudyResource,
    ownerUid: string,
    mediaCache: Map<string, string>,
    isExisting: boolean,
    precondition?: FirestoreWritePrecondition
  ) => Promise<void>;
  upsertMcq: (
    mcq: McqQuestion,
    ownerUid: string,
    isExisting: boolean,
    precondition?: FirestoreWritePrecondition
  ) => Promise<void>;
}

export interface AsyncExecutionMutex {
  isLocked: () => boolean;
  tryAcquire: () => boolean;
  release: () => void;
}

export function createAsyncExecutionMutex(): AsyncExecutionMutex {
  let locked = false;
  return {
    isLocked: () => locked,
    tryAcquire: () => {
      if (locked) return false;
      locked = true;
      return true;
    },
    release: () => {
      locked = false;
    },
  };
}

export interface RestoreResumabilityEvaluation {
  canResume: boolean;
  reason: string;
  completedCount: number;
  pendingCount: number;
  totalPlanned: number;
  resumeCompletedKeys: string[];
  baselineSnapshots: Record<string, RemoteDocState> | null;
  resumedDocStates: Record<string, RemoteDocState>;
}

const BACKUP_HISTORY_KEY = 'rishi_backup_history_v1';
const RESTORE_CHECKPOINT_SESSION_KEY = 'rishi_restore_checkpoint_meta_v1';
const SLUG_RE = /^[a-z0-9-]+$/;
const CHECKSUM_TRUST_NOTE =
  'SHA-256 verifies integrity against accidental corruption; it does not prove origin authenticity or prevent tampering by someone who also updates the checksum.';

const VALID_ARTICLE_SECTIONS = new Set(['blog', 'knowledge']);
const VALID_ARTICLE_STATUSES = new Set(['draft', 'published', 'scheduled']);
const VALID_SIMPLE_STATUSES = new Set(['draft', 'published']);
const VALID_THUMBNAIL_MODES = new Set(['single', 'collage']);
const VALID_THUMBNAIL_RATIOS = new Set(['4:3', '6:7', '1:1', '16:9']);
const VALID_LOKSEWA_TYPES = new Set([
  'note',
  'model_answer_5',
  'model_answer_10',
  'practice_question',
]);
const VALID_NRB_CLASSIFICATIONS = new Set(['educational_note', 'official_reference']);
const VALID_MCQ_DIFFICULTIES = new Set(['basic', 'intermediate', 'exam_level']);

function emptyRecordCounts(): SiteBackupBundle['recordCounts'] {
  return {
    projects: 0,
    articles: 0,
    loksewa_notes: 0,
    nrb_notes: 0,
    resources: 0,
    mcqs: 0,
    contact_messages: 0,
    mediaAssets: 0,
  };
}

function validateReferencesArray(
  rawRefs: unknown,
  fieldLabel: string,
  maxItems: number,
  errors: string[]
): { label: string; url: string }[] {
  if (!Array.isArray(rawRefs)) {
    errors.push(`${fieldLabel} must be an array.`);
    return [];
  }
  if (rawRefs.length > maxItems) {
    errors.push(`${fieldLabel} cannot exceed ${maxItems} items.`);
    return [];
  }
  const out: { label: string; url: string }[] = [];
  rawRefs.forEach((r, idx) => {
    if (!isPlainRecord(r) || typeof r.label !== 'string' || typeof r.url !== 'string') {
      errors.push(`${fieldLabel}[${idx}] must have string label and url.`);
      return;
    }
    if (r.label.length > 140) {
      errors.push(`${fieldLabel}[${idx}].label exceeds 140-character limit.`);
      return;
    }
    const trimmedUrl = r.url.trim();
    if (trimmedUrl) {
      const safe = getSafeExternalUrl(trimmedUrl);
      if (!safe) {
        errors.push(`${fieldLabel}[${idx}].url must be a valid http(s) URL.`);
        return;
      }
      if (safe.length > MAX_PERSISTED_URL_LENGTH) {
        errors.push(
          `${fieldLabel}[${idx}].url exceeds Firestore's ${MAX_PERSISTED_URL_LENGTH}-character URL limit (${safe.length} chars).`
        );
        return;
      }
      out.push({ label: r.label, url: safe });
    } else {
      out.push({ label: r.label, url: '' });
    }
  });
  return out;
}

function validateCollectionStringArray(
  rawArr: unknown,
  fieldLabel: string,
  maxItems: number,
  maxItemLen: number,
  errors: string[]
): string[] {
  if (!Array.isArray(rawArr)) {
    errors.push(`${fieldLabel} must be an array of strings.`);
    return [];
  }
  if (rawArr.length > maxItems) {
    errors.push(`${fieldLabel} cannot exceed ${maxItems} items.`);
    return [];
  }
  const out: string[] = [];
  rawArr.forEach((item, idx) => {
    if (typeof item !== 'string') {
      errors.push(`${fieldLabel}[${idx}] must be text.`);
      return;
    }
    if (item.length > maxItemLen) {
      errors.push(`${fieldLabel}[${idx}] exceeds ${maxItemLen}-character limit.`);
      return;
    }
    out.push(item);
  });
  return out;
}

function dehydrateCmsRefForSizeCheck(val: string | undefined | null): string {
  if (!val) return '';
  const trimmed = val.trim();
  if (trimmed.toLowerCase().startsWith('data:')) {
    return `media://${computeMediaId(trimmed)}`;
  }
  return trimmed;
}

function measureDehydratedCmsDocBytes(
  docPayload: Record<string, unknown>,
  docPath: string,
  mediaFields: string[] = []
): number {
  const clone: Record<string, unknown> = {
    ...docPayload,
    ownerUid: 'owner_uid_placeholder_000000000000',
    createdAt: '1970-01-01T00:00:00.000Z',
    updatedAt: '1970-01-01T00:00:00.000Z',
  };
  for (const field of mediaFields) {
    const val = clone[field];
    if (typeof val === 'string') {
      clone[field] = dehydrateCmsRefForSizeCheck(val);
    } else if (Array.isArray(val)) {
      clone[field] = val.map((item) =>
        typeof item === 'string' ? dehydrateCmsRefForSizeCheck(item) : item
      );
    }
  }
  return measureFirestoreDocUtf8Bytes(clone, docPath);
}

function checkDuplicateAndDangerousKeysInCollection(
  items: unknown[],
  collectionName: string,
  errors: string[]
): Set<string> {
  const seen = new Set<string>();
  items.forEach((item, idx) => {
    if (!isPlainRecord(item)) return;
    for (const k of Object.getOwnPropertyNames(item)) {
      if (DANGEROUS_OBJECT_KEYS.has(k)) {
        errors.push(`${collectionName}[${idx}] contains forbidden key "${k}".`);
      }
    }
    if (typeof item.id === 'string') {
      if (seen.has(item.id)) {
        errors.push(`Duplicate ID "${item.id}" in ${collectionName}[${idx}].`);
      } else {
        seen.add(item.id);
      }
    }
  });
  return seen;
}

/**
 * Exports a validated, owner-sanitized JSON backup bundle without private auth fields
 * and without silently dropping user data when size limits are exceeded.
 */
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

  const validatedSite = validateAndNormalizeSiteData(input.siteData);
  if (!validatedSite.ok || !validatedSite.data) {
    throw new Error(
      `Site configuration failed pre-export validation: ${validatedSite.errors[0] || 'Invalid siteData.'}`
    );
  }

  const mediaAssets: Record<string, string> = {};
  if (includeMediaAssets) {
    if (input.mediaCache.size > MAX_MEDIA_ASSETS_COUNT) {
      throw new Error(
        `Cached media asset count (${input.mediaCache.size}) exceeds the ${MAX_MEDIA_ASSETS_COUNT} item backup export limit. Disable "Cached Uploaded Media Assets" to export a metadata-only backup.`
      );
    }
    for (const [key, val] of input.mediaCache.entries()) {
      if (!isValidFirestoreDocIdStrict(key) || !MEDIA_ID_FORMAT_RE.test(key)) {
        throw new Error(`Invalid cached media asset ID "${key}" encountered during export.`);
      }
      if (typeof val !== 'string') {
        throw new Error(`Cached media asset "${key}" has a non-string value.`);
      }
      if (val.length > MAX_MEDIA_DATA_URL_LENGTH) {
        throw new Error(
          `Cached media asset "${key}" (${Math.round(val.length / 1024)} KB) exceeds the ${Math.round(MAX_MEDIA_DATA_URL_LENGTH / 1024)} KB cloud storage limit and cannot be exported inside a full media bundle. Uncheck "Cached Uploaded Media Assets" or replace that file.`
        );
      }
      const safeMedia = getSafeResourceDataUrl(val, { allowOfficeDocuments: true });
      if (!safeMedia) {
        throw new Error(
          `Cached media asset "${key}" failed binary signature verification and was blocked from export.`
        );
      }
      const expectedMediaId = computeMediaId(safeMedia);
      if (expectedMediaId !== key) {
        throw new Error(
          `Cached media asset key "${key}" does not match content hash "${expectedMediaId}".`
        );
      }
      mediaAssets[key] = safeMedia;
    }
  }

  const exportProjects = stripSensitiveAndInternalFields(input.projects, PRIVILEGED_AND_AUTH_KEYS);
  const exportArticles = stripSensitiveAndInternalFields(input.articles, PRIVILEGED_AND_AUTH_KEYS);
  const exportLoksewa = stripSensitiveAndInternalFields(input.loksewaNotes, PRIVILEGED_AND_AUTH_KEYS);
  const exportNrb = stripSensitiveAndInternalFields(input.nrbNotes, PRIVILEGED_AND_AUTH_KEYS);
  const exportResources = stripSensitiveAndInternalFields(input.resources, PRIVILEGED_AND_AUTH_KEYS);
  const exportMcqs = stripSensitiveAndInternalFields(input.mcqs, PRIVILEGED_AND_AUTH_KEYS);

  // Pre-export doc size & URL ceiling guard so corrupted/oversized CMS items fail explicitly on export
  exportProjects.forEach((p, idx) => {
    if (p.externalUrl && p.externalUrl.length > MAX_PERSISTED_URL_LENGTH) {
      throw new Error(`projects[${idx}].externalUrl exceeds ${MAX_PERSISTED_URL_LENGTH}-character limit.`);
    }
    if (p.imageUrl && !p.imageUrl.startsWith('data:') && p.imageUrl.length > MAX_PERSISTED_URL_LENGTH) {
      throw new Error(`projects[${idx}].imageUrl exceeds ${MAX_PERSISTED_URL_LENGTH}-character limit.`);
    }
    const bytes = measureDehydratedCmsDocBytes(p as unknown as Record<string, unknown>, `${COLLECTIONS.projects}/${p.id}`, [
      'imageUrl',
      'galleryImages',
    ]);
    if (bytes > SAFE_FIRESTORE_DOC_BYTES) {
      throw new Error(`Project "${p.id}" exceeds Firestore's safe UTF-8 document byte limit (${bytes} bytes).`);
    }
  });

  exportArticles.forEach((a, idx) => {
    a.references?.forEach((r, rIdx) => {
      if (r.url && r.url.length > MAX_PERSISTED_URL_LENGTH) {
        throw new Error(`articles[${idx}].references[${rIdx}].url exceeds ${MAX_PERSISTED_URL_LENGTH}-character limit.`);
      }
    });
    const bytes = measureDehydratedCmsDocBytes(a as unknown as Record<string, unknown>, `${COLLECTIONS.articles}/${a.id}`, [
      'featuredImage',
    ]);
    if (bytes > SAFE_FIRESTORE_DOC_BYTES) {
      throw new Error(`Article "${a.id}" exceeds Firestore's safe UTF-8 document byte limit (${bytes} bytes).`);
    }
  });

  exportLoksewa.forEach((n, idx) => {
    n.references?.forEach((r, rIdx) => {
      if (r.url && r.url.length > MAX_PERSISTED_URL_LENGTH) {
        throw new Error(`loksewa_notes[${idx}].references[${rIdx}].url exceeds ${MAX_PERSISTED_URL_LENGTH}-character limit.`);
      }
    });
    const bytes = measureDehydratedCmsDocBytes(n as unknown as Record<string, unknown>, `${COLLECTIONS.loksewa}/${n.id}`);
    if (bytes > SAFE_FIRESTORE_DOC_BYTES) {
      throw new Error(`Loksewa note "${n.id}" exceeds Firestore's safe UTF-8 document byte limit (${bytes} bytes).`);
    }
  });

  exportNrb.forEach((n, idx) => {
    n.officialSources?.forEach((r, rIdx) => {
      if (r.url && r.url.length > MAX_PERSISTED_URL_LENGTH) {
        throw new Error(`nrb_notes[${idx}].officialSources[${rIdx}].url exceeds ${MAX_PERSISTED_URL_LENGTH}-character limit.`);
      }
    });
    const bytes = measureDehydratedCmsDocBytes(n as unknown as Record<string, unknown>, `${COLLECTIONS.nrb}/${n.id}`);
    if (bytes > SAFE_FIRESTORE_DOC_BYTES) {
      throw new Error(`NRB note "${n.id}" exceeds Firestore's safe UTF-8 document byte limit (${bytes} bytes).`);
    }
  });

  exportResources.forEach((r, idx) => {
    if (r.mediaRef && !r.mediaRef.startsWith('data:') && r.mediaRef.length > MAX_PERSISTED_URL_LENGTH) {
      throw new Error(`resources[${idx}].mediaRef exceeds ${MAX_PERSISTED_URL_LENGTH}-character limit.`);
    }
    const bytes = measureDehydratedCmsDocBytes(r as unknown as Record<string, unknown>, `${COLLECTIONS.resources}/${r.id}`, [
      'mediaRef',
    ]);
    if (bytes > SAFE_FIRESTORE_DOC_BYTES) {
      throw new Error(`Resource "${r.id}" exceeds Firestore's safe UTF-8 document byte limit (${bytes} bytes).`);
    }
  });

  exportMcqs.forEach((q) => {
    const bytes = measureDehydratedCmsDocBytes(q as unknown as Record<string, unknown>, `${COLLECTIONS.mcqs}/${q.id}`);
    if (bytes > SAFE_FIRESTORE_DOC_BYTES) {
      throw new Error(`MCQ "${q.id}" exceeds Firestore's safe UTF-8 document byte limit (${bytes} bytes).`);
    }
  });

  const payload: BackupPayloadContent = {
    siteData: validatedSite.data,
    collections: {
      projects: exportProjects,
      articles: exportArticles,
      loksewa_notes: exportLoksewa,
      nrb_notes: exportNrb,
      resources: exportResources,
      mcqs: exportMcqs,
      ...(includeContactPii
        ? { contact_messages: stripSensitiveAndInternalFields(input.messages, PRIVILEGED_AND_AUTH_KEYS) }
        : {}),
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
    projectId: resolvedFirebaseConfig.projectId,
    includesContactPii: includeContactPii,
    includesMediaAssets: includeMediaAssets,
    includedCollections,
    excludedCollections,
    recordCounts: {
      projects: payload.collections.projects.length,
      articles: payload.collections.articles.length,
      loksewa_notes: payload.collections.loksewa_notes.length,
      nrb_notes: payload.collections.nrb_notes.length,
      resources: payload.collections.resources.length,
      mcqs: payload.collections.mcqs.length,
      contact_messages: includeContactPii ? payload.collections.contact_messages?.length || 0 : 0,
      mediaAssets: Object.keys(mediaAssets).length,
    },
    checksumSha256,
    payload,
  };

  const serialized = JSON.stringify(bundle, null, 2);
  const bytes = new Blob([serialized]).size;
  if (bytes > MAX_BUNDLE_BACKUP_FILE_BYTES) {
    const actualMb = (bytes / (1024 * 1024)).toFixed(2);
    const maxMb = (MAX_BUNDLE_BACKUP_FILE_BYTES / (1024 * 1024)).toFixed(0);
    throw new Error(
      `Generated backup (${actualMb} MB) exceeds the ${maxMb} MB safe restore limit (primarily due to ${Object.keys(mediaAssets).length} embedded media assets). Uncheck "Cached Uploaded Media Assets" to export CMS records separately.`
    );
  }

  return { bundle, serialized, bytes };
}

/**
 * Deeply validates a backup JSON string or object (supporting both SiteBackupBundle v1
 * and legacy site-data-only PortfolioSiteData JSON) without mutating Firestore or state.
 */
export async function validateAndDryRunRestore(
  rawInput: string | SiteBackupBundle | PortfolioSiteData
): Promise<DryRunRestoreReport> {
  const errors: string[] = [];
  const warnings: string[] = [];

  let root: Record<string, unknown>;
  if (typeof rawInput === 'string') {
    const parsedRes = parseBackupJsonSafely(rawInput, MAX_BUNDLE_BACKUP_FILE_BYTES);
    if (!parsedRes.ok || !parsedRes.value) {
      return {
        ok: false,
        restoreScope: 'invalid',
        formatLabel: 'Invalid JSON',
        backupVersion: null,
        siteDataAvailable: false,
        checksumValid: false,
        checksumAlgorithm: 'NONE',
        checksumTrustNote: CHECKSUM_TRUST_NOTE,
        expectedChecksum: '',
        computedChecksum: '',
        createdAt: '',
        projectId: '',
        includesContactPii: false,
        includesMediaAssets: false,
        mediaAssetsTotalBytes: 0,
        danglingMediaIds: [],
        recordCounts: emptyRecordCounts(),
        plannedOperationsCount: 0,
        protectedCollections: ['contact_messages', 'firebase_auth'],
        errors: [parsedRes.error || 'Backup file is not valid JSON.'],
        warnings: [],
        bundle: null,
        siteOnlyData: null,
      };
    }
    root = parsedRes.value;
  } else if (isPlainRecord(rawInput)) {
    const reserialized = parseBackupJsonSafely(
      JSON.stringify(rawInput),
      MAX_BUNDLE_BACKUP_FILE_BYTES
    );
    if (!reserialized.ok || !reserialized.value) {
      return {
        ok: false,
        restoreScope: 'invalid',
        formatLabel: 'Invalid Backup Object',
        backupVersion: null,
        siteDataAvailable: false,
        checksumValid: false,
        checksumAlgorithm: 'NONE',
        checksumTrustNote: CHECKSUM_TRUST_NOTE,
        expectedChecksum: '',
        computedChecksum: '',
        createdAt: '',
        projectId: '',
        includesContactPii: false,
        includesMediaAssets: false,
        mediaAssetsTotalBytes: 0,
        danglingMediaIds: [],
        recordCounts: emptyRecordCounts(),
        plannedOperationsCount: 0,
        protectedCollections: ['contact_messages', 'firebase_auth'],
        errors: [reserialized.error || 'Unsupported backup object.'],
        warnings: [],
        bundle: null,
        siteOnlyData: null,
      };
    }
    root = reserialized.value;
  } else {
    return {
      ok: false,
      restoreScope: 'invalid',
      formatLabel: 'Unsupported Backup Type',
      backupVersion: null,
      siteDataAvailable: false,
      checksumValid: false,
      checksumAlgorithm: 'NONE',
      checksumTrustNote: CHECKSUM_TRUST_NOTE,
      expectedChecksum: '',
      computedChecksum: '',
      createdAt: '',
      projectId: '',
      includesContactPii: false,
      includesMediaAssets: false,
      mediaAssetsTotalBytes: 0,
      danglingMediaIds: [],
      recordCounts: emptyRecordCounts(),
      plannedOperationsCount: 0,
      protectedCollections: ['contact_messages', 'firebase_auth'],
      errors: ['Backup root must be a plain JSON object.'],
      warnings: [],
      bundle: null,
      siteOnlyData: null,
    };
  }

  // Format A detection: Legacy PortfolioSiteData (no backupVersion envelope)
  if (!('backupVersion' in root)) {
    const siteRes = validateAndNormalizeSiteData(root);
    warnings.push(
      'Legacy Site Customizer backup (PortfolioSiteData) detected. Restoring will update ONLY site settings & layout (portfolio_site/main) and will NOT overwrite or delete CMS collections (projects, articles, Loksewa, NRB, resources, MCQs, or contact messages).'
    );
    warnings.push(...siteRes.warnings);
    if (siteRes.referencedMediaIds.length > 0) {
      warnings.push(
        `This site-only backup references ${siteRes.referencedMediaIds.length} media:// asset(s); existing portfolio_media documents in Firestore are required to resolve them.`
      );
    }

    return {
      ok: siteRes.ok,
      restoreScope: siteRes.ok ? 'site_data_only' : 'invalid',
      formatLabel: 'Legacy Site Config JSON (Site-Data-Only)',
      backupVersion: null,
      siteDataAvailable: Boolean(siteRes.data),
      checksumValid: false,
      checksumAlgorithm: 'NONE',
      checksumTrustNote: 'Legacy Site Config JSON files do not include a SHA-256 envelope.',
      expectedChecksum: '',
      computedChecksum: '',
      createdAt: '',
      projectId: '',
      includesContactPii: false,
      includesMediaAssets: false,
      mediaAssetsTotalBytes: 0,
      danglingMediaIds: siteRes.referencedMediaIds,
      recordCounts: emptyRecordCounts(),
      plannedOperationsCount: siteRes.ok ? 1 : 0,
      protectedCollections: [
        'projects',
        'articles',
        'loksewa_notes',
        'nrb_notes',
        'resources',
        'mcqs',
        'contact_messages',
        'firebase_auth',
      ],
      errors: siteRes.errors,
      warnings,
      bundle: null,
      siteOnlyData: siteRes.ok ? siteRes.data : null,
    };
  }

  // Format B: SiteBackupBundle (must be backupVersion: 1)
  if (root.backupVersion !== 1 || !isPlainRecord(root.payload)) {
    return {
      ok: false,
      restoreScope: 'invalid',
      formatLabel: 'Unsupported Bundle Version',
      backupVersion: typeof root.backupVersion === 'number' ? root.backupVersion : null,
      siteDataAvailable: false,
      checksumValid: false,
      checksumAlgorithm: 'NONE',
      checksumTrustNote: CHECKSUM_TRUST_NOTE,
      expectedChecksum: typeof root.checksumSha256 === 'string' ? root.checksumSha256 : '',
      computedChecksum: '',
      createdAt: typeof root.createdAt === 'string' ? root.createdAt : '',
      projectId: typeof root.projectId === 'string' ? root.projectId : '',
      includesContactPii: false,
      includesMediaAssets: false,
      mediaAssetsTotalBytes: 0,
      danglingMediaIds: [],
      recordCounts: emptyRecordCounts(),
      plannedOperationsCount: 0,
      protectedCollections: ['contact_messages', 'firebase_auth'],
      errors: [
        `Unsupported or corrupted backup schema (found backupVersion: ${String(root.backupVersion)}, expected 1 with payload object).`,
      ],
      warnings: [],
      bundle: null,
      siteOnlyData: null,
    };
  }

  const rawBundle = root as unknown as SiteBackupBundle;

  if (!isValidIsoOrCalendarDateString(rawBundle.createdAt)) {
    errors.push('Bundle createdAt must be a valid ISO date timestamp.');
  }

  if (typeof rawBundle.projectId !== 'string' || !rawBundle.projectId.trim()) {
    errors.push('Bundle projectId is missing or invalid.');
  } else if (rawBundle.projectId !== resolvedFirebaseConfig.projectId) {
    warnings.push(
      `Backup originated from project "${rawBundle.projectId}" while current project is "${resolvedFirebaseConfig.projectId}".`
    );
  }

  const checksumDetails = await computeSha256Details(JSON.stringify(rawBundle.payload));
  const checksumValid =
    checksumDetails.algorithm === 'SHA-256' &&
    typeof rawBundle.checksumSha256 === 'string' &&
    rawBundle.checksumSha256.length === 64 &&
    rawBundle.checksumSha256 === checksumDetails.hash;

  if (checksumDetails.algorithm === 'UNAVAILABLE') {
    errors.push(
      'WebCrypto SHA-256 is unavailable in this browser context; cannot verify backup integrity before restore.'
    );
  } else if (!checksumValid) {
    errors.push('SHA-256 payload integrity checksum mismatch — backup file may have been altered or corrupted.');
  }

  const referencedMediaIds = new Set<string>();
  const rawPayload = rawBundle.payload as unknown as Record<string, unknown>;

  // 1. Validate siteData deeply
  const siteCheck = validateAndNormalizeSiteData(rawPayload.siteData);
  if (!siteCheck.ok) {
    errors.push(...siteCheck.errors.map((e) => `siteData.${e}`));
  }
  warnings.push(...siteCheck.warnings);
  siteCheck.referencedMediaIds.forEach((id) => referencedMediaIds.add(id));

  // 2. Validate mediaAssets
  const rawMediaAssets = rawPayload.mediaAssets;
  const validatedMediaAssets: Record<string, string> = {};
  let mediaAssetsTotalBytes = 0;

  if (rawMediaAssets !== undefined) {
    if (!isPlainRecord(rawMediaAssets)) {
      errors.push('payload.mediaAssets must be a key-value map.');
    } else {
      const entries = Object.entries(rawMediaAssets);
      if (entries.length > MAX_MEDIA_ASSETS_COUNT) {
        errors.push(`payload.mediaAssets exceeds ${MAX_MEDIA_ASSETS_COUNT} assets limit.`);
      }
      for (const [k, v] of entries) {
        if (!isValidFirestoreDocIdStrict(k) || !MEDIA_ID_FORMAT_RE.test(k)) {
          errors.push(`Media asset key "${k}" violates canonical Firestore media ID format.`);
          continue;
        }
        if (typeof v !== 'string') {
          errors.push(`Media blob "${k}" must be a Data URL string.`);
          continue;
        }
        if (v.length < 10 || v.length > MAX_MEDIA_DATA_URL_LENGTH) {
          errors.push(
            `Media blob "${k}" exceeds ${Math.round(MAX_MEDIA_DATA_URL_LENGTH / 1024)} KB Firestore document limit.`
          );
          continue;
        }
        const safeData = getSafeResourceDataUrl(v, { allowOfficeDocuments: true });
        if (!safeData) {
          errors.push(
            `Media blob "${k}" failed MIME, Base64, or decoded file signature verification.`
          );
          continue;
        }
        const expectedId = computeMediaId(safeData);
        if (expectedId !== k) {
          errors.push(
            `Media blob key "${k}" does not match content hash "${expectedId}".`
          );
          continue;
        }
        mediaAssetsTotalBytes += safeData.length;
        validatedMediaAssets[k] = safeData;
      }
    }
  }

  // 3. Validate all CMS collections (complete schema matching firestore.rules & cmsSync.ts)
  const rawCollections = rawPayload.collections;
  const cleanProjects: PortfolioProject[] = [];
  const cleanArticles: CmsArticle[] = [];
  const cleanLoksewa: LoksewaNote[] = [];
  const cleanNrb: NrbNote[] = [];
  const cleanResources: StudyResource[] = [];
  const cleanMcqs: McqQuestion[] = [];

  if (!isPlainRecord(rawCollections)) {
    errors.push('collections block is missing or not an object.');
  } else {
    // Projects
    if (!Array.isArray(rawCollections.projects)) {
      errors.push('collections.projects must be an array.');
    } else {
      checkDuplicateAndDangerousKeysInCollection(
        rawCollections.projects,
        'collections.projects',
        errors
      );
      rawCollections.projects.forEach((p, idx) => {
        if (!isPlainRecord(p)) {
          errors.push(`collections.projects[${idx}] must be an object.`);
          return;
        }
        if (
          !isValidFirestoreDocIdStrict(p.id) ||
          typeof p.title !== 'string' ||
          !p.title.trim() ||
          p.title.length > 180
        ) {
          errors.push(`Project at index ${idx} violates Firestore ID/title constraints.`);
          return;
        }
        if (
          p.slug !== undefined &&
          (typeof p.slug !== 'string' ||
            p.slug.length > 160 ||
            (p.slug.length > 0 && !SLUG_RE.test(p.slug)))
        ) {
          errors.push(`collections.projects[${idx}].slug must match lowercase kebab-case (max 160 chars).`);
        }
        if (typeof p.category !== 'string' || !p.category.trim() || p.category.length > 80) {
          errors.push(`collections.projects[${idx}].category is required (max 80 chars).`);
        }
        if (typeof p.shortDescription !== 'string' || p.shortDescription.length > 500) {
          errors.push(`collections.projects[${idx}].shortDescription must be text (max 500 chars).`);
        }
        if (typeof p.fullBrief !== 'string' || p.fullBrief.length > 4000) {
          errors.push(`collections.projects[${idx}].fullBrief must be text (max 4000 chars).`);
        }
        if (typeof p.clientLabel !== 'string' || p.clientLabel.length > 120) {
          errors.push(`collections.projects[${idx}].clientLabel must be text (max 120 chars).`);
        }
        if (typeof p.yearLabel !== 'string' || p.yearLabel.length > 40) {
          errors.push(`collections.projects[${idx}].yearLabel must be text (max 40 chars).`);
        }
        if (typeof p.deliverables !== 'string' || p.deliverables.length > 240) {
          errors.push(`collections.projects[${idx}].deliverables must be text (max 240 chars).`);
        }
        const tools =
          p.tools !== undefined
            ? validateCollectionStringArray(
                p.tools,
                `collections.projects[${idx}].tools`,
                15,
                60,
                errors
              )
            : undefined;
        if (
          p.thumbnailMode !== undefined &&
          (typeof p.thumbnailMode !== 'string' || !VALID_THUMBNAIL_MODES.has(p.thumbnailMode))
        ) {
          errors.push(`collections.projects[${idx}].thumbnailMode must be "single" or "collage".`);
        }
        if (
          p.thumbnailRatio !== undefined &&
          (typeof p.thumbnailRatio !== 'string' || !VALID_THUMBNAIL_RATIOS.has(p.thumbnailRatio))
        ) {
          errors.push(`collections.projects[${idx}].thumbnailRatio must be one of 4:3, 6:7, 1:1, 16:9.`);
        }
        if (p.featured !== undefined && typeof p.featured !== 'boolean') {
          errors.push(`collections.projects[${idx}].featured must be boolean.`);
        }
        const imgCheck = validateMediaOrDocumentRef(
          p.imageUrl ?? '',
          `collections.projects[${idx}].imageUrl`,
          { allowEmpty: true, allowLocalAssetPath: true, referencedMediaIds }
        );
        if (!imgCheck.ok) errors.push(imgCheck.error!);

        const gallery: string[] = [];
        if (p.galleryImages !== undefined) {
          if (!Array.isArray(p.galleryImages) || p.galleryImages.length > 12) {
            errors.push(`collections.projects[${idx}].galleryImages must be an array (max 12).`);
          } else {
            p.galleryImages.forEach((g, gIdx) => {
              const gCheck = validateMediaOrDocumentRef(
                g,
                `collections.projects[${idx}].galleryImages[${gIdx}]`,
                { allowEmpty: false, allowLocalAssetPath: true, referencedMediaIds }
              );
              if (!gCheck.ok) errors.push(gCheck.error!);
              else gallery.push(gCheck.value);
            });
          }
        }

        let cleanExternalUrl = '';
        if (typeof p.externalUrl === 'string' && p.externalUrl.trim()) {
          const safeExt = getSafeExternalUrl(p.externalUrl);
          if (!safeExt) {
            errors.push(`collections.projects[${idx}].externalUrl must be a valid http(s) URL.`);
          } else if (safeExt.length > MAX_PERSISTED_URL_LENGTH) {
            errors.push(
              `collections.projects[${idx}].externalUrl exceeds ${MAX_PERSISTED_URL_LENGTH}-character limit.`
            );
          } else {
            cleanExternalUrl = safeExt;
          }
        } else if (p.externalUrl !== undefined && typeof p.externalUrl !== 'string') {
          errors.push(`collections.projects[${idx}].externalUrl must be text.`);
        }

        if (
          p.sortOrder !== undefined &&
          (typeof p.sortOrder !== 'number' || !Number.isFinite(p.sortOrder))
        ) {
          errors.push(`collections.projects[${idx}].sortOrder must be a finite number.`);
        }

        const sanitizedProj: PortfolioProject = {
          ...(stripSensitiveAndInternalFields(p, PRIVILEGED_AND_AUTH_KEYS) as unknown as PortfolioProject),
          imageUrl: imgCheck.value,
          ...(tools !== undefined ? { tools } : {}),
          ...(cleanExternalUrl || p.externalUrl !== undefined ? { externalUrl: cleanExternalUrl } : {}),
          ...(p.galleryImages !== undefined ? { galleryImages: gallery } : {}),
        };
        const docBytes = measureDehydratedCmsDocBytes(
          sanitizedProj as unknown as Record<string, unknown>,
          `${COLLECTIONS.projects}/${sanitizedProj.id}`,
          ['imageUrl', 'galleryImages']
        );
        if (docBytes > SAFE_FIRESTORE_DOC_BYTES) {
          errors.push(
            `collections.projects[${idx}] (${docBytes.toLocaleString()} UTF-8 bytes) exceeds Firestore's ${SAFE_FIRESTORE_DOC_BYTES.toLocaleString()}-byte safety limit.`
          );
        }
        cleanProjects.push(sanitizedProj);
      });
    }

    // Articles
    if (!Array.isArray(rawCollections.articles)) {
      errors.push('collections.articles must be an array.');
    } else {
      checkDuplicateAndDangerousKeysInCollection(
        rawCollections.articles,
        'collections.articles',
        errors
      );
      rawCollections.articles.forEach((a, idx) => {
        if (!isPlainRecord(a)) {
          errors.push(`collections.articles[${idx}] must be an object.`);
          return;
        }
        if (
          !isValidFirestoreDocIdStrict(a.id) ||
          typeof a.title !== 'string' ||
          !a.title.trim() ||
          a.title.length > 200 ||
          typeof a.body !== 'string' ||
          !a.body.trim() ||
          a.body.length > 35000 ||
          typeof a.status !== 'string' ||
          !VALID_ARTICLE_STATUSES.has(a.status)
        ) {
          errors.push(`Article at index ${idx} violates required article rule schema.`);
          return;
        }
        if (
          typeof a.slug !== 'string' ||
          !a.slug.trim() ||
          a.slug.length > 180 ||
          !SLUG_RE.test(a.slug)
        ) {
          errors.push(`collections.articles[${idx}].slug is required (lowercase kebab-case, max 180 chars).`);
        }
        if (typeof a.section !== 'string' || !VALID_ARTICLE_SECTIONS.has(a.section)) {
          errors.push(`collections.articles[${idx}].section must be "blog" or "knowledge".`);
        }
        if (typeof a.subtitle !== 'string' || a.subtitle.length > 320) {
          errors.push(`collections.articles[${idx}].subtitle must be text (max 320 chars).`);
        }
        if (typeof a.category !== 'string' || !a.category.trim() || a.category.length > 80) {
          errors.push(`collections.articles[${idx}].category is required (max 80 chars).`);
        }
        const tags = validateCollectionStringArray(
          a.tags,
          `collections.articles[${idx}].tags`,
          12,
          50,
          errors
        );
        if (typeof a.excerpt !== 'string' || a.excerpt.length > 600) {
          errors.push(`collections.articles[${idx}].excerpt must be text (max 600 chars).`);
        }
        if (typeof a.authorName !== 'string' || !a.authorName.trim() || a.authorName.length > 120) {
          errors.push(`collections.articles[${idx}].authorName is required (max 120 chars).`);
        }
        if (!isValidOptionalDisplayDate(a.publishedDate)) {
          errors.push(`collections.articles[${idx}].publishedDate must be a valid date string (max 40 chars).`);
        }
        if (!isValidOptionalDisplayDate(a.updatedDateLabel)) {
          errors.push(`collections.articles[${idx}].updatedDateLabel must be a valid date string (max 40 chars).`);
        }
        if (typeof a.readTime !== 'string' || !a.readTime.trim() || a.readTime.length > 40) {
          errors.push(`collections.articles[${idx}].readTime is required (max 40 chars).`);
        }
        if (
          typeof a.publishAt !== 'string' ||
          a.publishAt.length > 40 ||
          (a.publishAt.trim() !== '' && !isValidIsoOrCalendarDateString(a.publishAt))
        ) {
          errors.push(`collections.articles[${idx}].publishAt must be empty or a valid date string.`);
        }
        if (typeof a.featured !== 'boolean') {
          errors.push(`collections.articles[${idx}].featured must be boolean.`);
        }
        if (typeof a.seoTitle !== 'string' || a.seoTitle.length > 160) {
          errors.push(`collections.articles[${idx}].seoTitle must be text (max 160 chars).`);
        }
        if (typeof a.seoDescription !== 'string' || a.seoDescription.length > 320) {
          errors.push(`collections.articles[${idx}].seoDescription must be text (max 320 chars).`);
        }

        const imgCheck = validateMediaOrDocumentRef(
          a.featuredImage ?? '',
          `collections.articles[${idx}].featuredImage`,
          { allowEmpty: true, allowLocalAssetPath: true, referencedMediaIds }
        );
        if (!imgCheck.ok) errors.push(imgCheck.error!);

        const refs = validateReferencesArray(
          a.references,
          `collections.articles[${idx}].references`,
          20,
          errors
        );

        const sanitizedArt: CmsArticle = {
          ...(stripSensitiveAndInternalFields(a, PRIVILEGED_AND_AUTH_KEYS) as unknown as CmsArticle),
          tags,
          featuredImage: imgCheck.value,
          references: refs,
        };
        const docBytes = measureDehydratedCmsDocBytes(
          sanitizedArt as unknown as Record<string, unknown>,
          `${COLLECTIONS.articles}/${sanitizedArt.id}`,
          ['featuredImage']
        );
        if (docBytes > SAFE_FIRESTORE_DOC_BYTES) {
          errors.push(
            `collections.articles[${idx}] (${docBytes.toLocaleString()} UTF-8 bytes) exceeds Firestore's ${SAFE_FIRESTORE_DOC_BYTES.toLocaleString()}-byte safety limit.`
          );
        }
        cleanArticles.push(sanitizedArt);
      });
    }

    // Loksewa Notes
    if (!Array.isArray(rawCollections.loksewa_notes)) {
      errors.push('collections.loksewa_notes must be an array.');
    } else {
      checkDuplicateAndDangerousKeysInCollection(
        rawCollections.loksewa_notes,
        'collections.loksewa_notes',
        errors
      );
      rawCollections.loksewa_notes.forEach((n, idx) => {
        if (!isPlainRecord(n)) {
          errors.push(`collections.loksewa_notes[${idx}] must be an object.`);
          return;
        }
        if (
          !isValidFirestoreDocIdStrict(n.id) ||
          typeof n.title !== 'string' ||
          !n.title.trim() ||
          n.title.length > 200 ||
          typeof n.content !== 'string' ||
          !n.content.trim() ||
          n.content.length > 35000
        ) {
          errors.push(`Loksewa note at index ${idx} violates required schema.`);
          return;
        }
        if (
          typeof n.slug !== 'string' ||
          !n.slug.trim() ||
          n.slug.length > 180 ||
          !SLUG_RE.test(n.slug)
        ) {
          errors.push(`collections.loksewa_notes[${idx}].slug is required (lowercase kebab-case, max 180 chars).`);
        }
        if (typeof n.subject !== 'string' || !n.subject.trim() || n.subject.length > 100) {
          errors.push(`collections.loksewa_notes[${idx}].subject is required (max 100 chars).`);
        }
        if (typeof n.topic !== 'string' || !n.topic.trim() || n.topic.length > 160) {
          errors.push(`collections.loksewa_notes[${idx}].topic is required (max 160 chars).`);
        }
        if (typeof n.noteType !== 'string' || !VALID_LOKSEWA_TYPES.has(n.noteType)) {
          errors.push(`collections.loksewa_notes[${idx}].noteType is required and invalid.`);
        }
        if (typeof n.questionPrompt !== 'string' || n.questionPrompt.length > 600) {
          errors.push(`collections.loksewa_notes[${idx}].questionPrompt must be text (max 600 chars).`);
        }
        if (typeof n.summary !== 'string' || n.summary.length > 600) {
          errors.push(`collections.loksewa_notes[${idx}].summary must be text (max 600 chars).`);
        }
        const keyTakeaways = validateCollectionStringArray(
          n.keyTakeaways,
          `collections.loksewa_notes[${idx}].keyTakeaways`,
          15,
          240,
          errors
        );
        if (!isValidOptionalDisplayDate(n.publishedDate)) {
          errors.push(`collections.loksewa_notes[${idx}].publishedDate must be a valid date string (max 40 chars).`);
        }
        if (!isValidOptionalDisplayDate(n.updatedDateLabel)) {
          errors.push(`collections.loksewa_notes[${idx}].updatedDateLabel must be a valid date string (max 40 chars).`);
        }
        if (typeof n.status !== 'string' || !VALID_SIMPLE_STATUSES.has(n.status)) {
          errors.push(`collections.loksewa_notes[${idx}].status must be "draft" or "published".`);
        }
        const refs = validateReferencesArray(
          n.references,
          `collections.loksewa_notes[${idx}].references`,
          15,
          errors
        );
        const sanitizedLok: LoksewaNote = {
          ...(stripSensitiveAndInternalFields(n, PRIVILEGED_AND_AUTH_KEYS) as unknown as LoksewaNote),
          keyTakeaways,
          references: refs,
        };
        const docBytes = measureDehydratedCmsDocBytes(
          sanitizedLok as unknown as Record<string, unknown>,
          `${COLLECTIONS.loksewa}/${sanitizedLok.id}`
        );
        if (docBytes > SAFE_FIRESTORE_DOC_BYTES) {
          errors.push(
            `collections.loksewa_notes[${idx}] (${docBytes.toLocaleString()} UTF-8 bytes) exceeds Firestore's ${SAFE_FIRESTORE_DOC_BYTES.toLocaleString()}-byte safety limit.`
          );
        }
        cleanLoksewa.push(sanitizedLok);
      });
    }

    // NRB Notes
    if (!Array.isArray(rawCollections.nrb_notes)) {
      errors.push('collections.nrb_notes must be an array.');
    } else {
      checkDuplicateAndDangerousKeysInCollection(
        rawCollections.nrb_notes,
        'collections.nrb_notes',
        errors
      );
      rawCollections.nrb_notes.forEach((n, idx) => {
        if (!isPlainRecord(n)) {
          errors.push(`collections.nrb_notes[${idx}] must be an object.`);
          return;
        }
        if (
          !isValidFirestoreDocIdStrict(n.id) ||
          typeof n.title !== 'string' ||
          !n.title.trim() ||
          n.title.length > 200 ||
          typeof n.content !== 'string' ||
          !n.content.trim() ||
          n.content.length > 35000
        ) {
          errors.push(`NRB note at index ${idx} violates required schema.`);
          return;
        }
        if (
          typeof n.slug !== 'string' ||
          !n.slug.trim() ||
          n.slug.length > 180 ||
          !SLUG_RE.test(n.slug)
        ) {
          errors.push(`collections.nrb_notes[${idx}].slug is required (lowercase kebab-case, max 180 chars).`);
        }
        if (typeof n.category !== 'string' || !n.category.trim() || n.category.length > 100) {
          errors.push(`collections.nrb_notes[${idx}].category is required text (max 100 chars).`);
        }
        if (typeof n.summary !== 'string' || n.summary.length > 600) {
          errors.push(`collections.nrb_notes[${idx}].summary must be text (max 600 chars).`);
        }
        if (
          typeof n.contentClassification !== 'string' ||
          !VALID_NRB_CLASSIFICATIONS.has(n.contentClassification)
        ) {
          errors.push(`collections.nrb_notes[${idx}].contentClassification is required and invalid.`);
        }
        if (!isValidOptionalDisplayDate(n.publishedDate)) {
          errors.push(`collections.nrb_notes[${idx}].publishedDate must be a valid date string (max 40 chars).`);
        }
        if (!isValidOptionalDisplayDate(n.updatedDateLabel)) {
          errors.push(`collections.nrb_notes[${idx}].updatedDateLabel must be a valid date string (max 40 chars).`);
        }
        if (typeof n.status !== 'string' || !VALID_SIMPLE_STATUSES.has(n.status)) {
          errors.push(`collections.nrb_notes[${idx}].status must be "draft" or "published".`);
        }
        const srcs = validateReferencesArray(
          n.officialSources,
          `collections.nrb_notes[${idx}].officialSources`,
          15,
          errors
        );
        const sanitizedNrb: NrbNote = {
          ...(stripSensitiveAndInternalFields(n, PRIVILEGED_AND_AUTH_KEYS) as unknown as NrbNote),
          officialSources: srcs,
        };
        const docBytes = measureDehydratedCmsDocBytes(
          sanitizedNrb as unknown as Record<string, unknown>,
          `${COLLECTIONS.nrb}/${sanitizedNrb.id}`
        );
        if (docBytes > SAFE_FIRESTORE_DOC_BYTES) {
          errors.push(
            `collections.nrb_notes[${idx}] (${docBytes.toLocaleString()} UTF-8 bytes) exceeds Firestore's ${SAFE_FIRESTORE_DOC_BYTES.toLocaleString()}-byte safety limit.`
          );
        }
        cleanNrb.push(sanitizedNrb);
      });
    }

    // Resources (deep validation including ID, title, status, filename sanitization, mediaRef)
    if (!Array.isArray(rawCollections.resources)) {
      errors.push('collections.resources must be an array.');
    } else {
      checkDuplicateAndDangerousKeysInCollection(
        rawCollections.resources,
        'collections.resources',
        errors
      );
      rawCollections.resources.forEach((r, idx) => {
        if (!isPlainRecord(r)) {
          errors.push(`collections.resources[${idx}] must be an object.`);
          return;
        }
        if (
          !isValidFirestoreDocIdStrict(r.id) ||
          typeof r.title !== 'string' ||
          !r.title.trim() ||
          r.title.length > 200
        ) {
          errors.push(`Resource at index ${idx} violates Firestore ID/title constraints.`);
          return;
        }
        if (typeof r.description !== 'string' || r.description.length > 600) {
          errors.push(`collections.resources[${idx}].description must be text (max 600 chars).`);
          return;
        }
        if (typeof r.category !== 'string' || !r.category.trim() || r.category.length > 80) {
          errors.push(`collections.resources[${idx}].category is required (max 80 chars).`);
          return;
        }
        if (typeof r.subjectArea !== 'string' || r.subjectArea.length > 100) {
          errors.push(`collections.resources[${idx}].subjectArea must be text (max 100 chars).`);
          return;
        }
        if (typeof r.fileName !== 'string' || r.fileName.length > 180) {
          errors.push(`collections.resources[${idx}].fileName must be text (max 180 chars).`);
          return;
        }
        const safeFileName = sanitizeFileName(r.fileName);
        if (safeFileName !== r.fileName.trim()) {
          warnings.push(
            `Sanitized filename in collections.resources[${idx}] to "${safeFileName}".`
          );
        }
        if (typeof r.sizeLabel !== 'string' || r.sizeLabel.length > 40) {
          errors.push(`collections.resources[${idx}].sizeLabel must be text (max 40 chars).`);
          return;
        }
        if (!isValidOptionalDisplayDate(r.uploadedAt)) {
          errors.push(`collections.resources[${idx}].uploadedAt must be a valid date string (max 40 chars).`);
          return;
        }
        if (typeof r.status !== 'string' || !VALID_SIMPLE_STATUSES.has(r.status)) {
          errors.push(`collections.resources[${idx}].status must be "draft" or "published".`);
          return;
        }

        const refCheck = validateMediaOrDocumentRef(
          r.mediaRef ?? '',
          `collections.resources[${idx}].mediaRef`,
          { allowEmpty: true, allowOfficeDocuments: true, referencedMediaIds }
        );
        if (!refCheck.ok) {
          errors.push(refCheck.error!);
          return;
        }

        const sanitizedRes: StudyResource = {
          ...(stripSensitiveAndInternalFields(r, PRIVILEGED_AND_AUTH_KEYS) as unknown as StudyResource),
          fileName: safeFileName,
          mediaRef: refCheck.value,
        };
        const docBytes = measureDehydratedCmsDocBytes(
          sanitizedRes as unknown as Record<string, unknown>,
          `${COLLECTIONS.resources}/${sanitizedRes.id}`,
          ['mediaRef']
        );
        if (docBytes > SAFE_FIRESTORE_DOC_BYTES) {
          errors.push(
            `collections.resources[${idx}] (${docBytes.toLocaleString()} UTF-8 bytes) exceeds Firestore's ${SAFE_FIRESTORE_DOC_BYTES.toLocaleString()}-byte safety limit.`
          );
        }
        cleanResources.push(sanitizedRes);
      });
    }

    // MCQs
    if (!Array.isArray(rawCollections.mcqs)) {
      errors.push('collections.mcqs must be an array.');
    } else {
      checkDuplicateAndDangerousKeysInCollection(
        rawCollections.mcqs,
        'collections.mcqs',
        errors
      );
      rawCollections.mcqs.forEach((q, idx) => {
        if (!isPlainRecord(q)) {
          errors.push(`collections.mcqs[${idx}] must be an object.`);
          return;
        }
        if (
          !isValidFirestoreDocIdStrict(q.id) ||
          typeof q.question !== 'string' ||
          q.question.trim().length < 5 ||
          q.question.length > 1000 ||
          !Array.isArray(q.options) ||
          q.options.length !== 4 ||
          q.options.some((opt) => typeof opt !== 'string' || !opt.trim() || opt.length > 300) ||
          typeof q.correctIndex !== 'number' ||
          !Number.isInteger(q.correctIndex) ||
          q.correctIndex < 0 ||
          q.correctIndex > 3
        ) {
          errors.push(
            `MCQ at index ${idx} violates question, 4 string options (max 300 chars each), or integer correctIndex (0-3) schema.`
          );
          return;
        }
        if (typeof q.topic !== 'string' || !q.topic.trim() || q.topic.length > 100) {
          errors.push(`collections.mcqs[${idx}].topic is required (max 100 chars).`);
        }
        if (typeof q.difficulty !== 'string' || !VALID_MCQ_DIFFICULTIES.has(q.difficulty)) {
          errors.push(`collections.mcqs[${idx}].difficulty is required and invalid.`);
        }
        if (typeof q.explanation !== 'string' || q.explanation.length > 2000) {
          errors.push(`collections.mcqs[${idx}].explanation must be text (max 2000 chars).`);
        }
        if (typeof q.referenceLabel !== 'string' || q.referenceLabel.length > 200) {
          errors.push(`collections.mcqs[${idx}].referenceLabel must be text (max 200 chars).`);
        }
        if (typeof q.status !== 'string' || !VALID_SIMPLE_STATUSES.has(q.status)) {
          errors.push(`collections.mcqs[${idx}].status must be "draft" or "published".`);
        }

        const sanitizedMcq = stripSensitiveAndInternalFields(
          q,
          PRIVILEGED_AND_AUTH_KEYS
        ) as unknown as McqQuestion;
        const docBytes = measureDehydratedCmsDocBytes(
          sanitizedMcq as unknown as Record<string, unknown>,
          `${COLLECTIONS.mcqs}/${sanitizedMcq.id}`
        );
        if (docBytes > SAFE_FIRESTORE_DOC_BYTES) {
          errors.push(
            `collections.mcqs[${idx}] (${docBytes.toLocaleString()} UTF-8 bytes) exceeds Firestore's ${SAFE_FIRESTORE_DOC_BYTES.toLocaleString()}-byte safety limit.`
          );
        }
        cleanMcqs.push(sanitizedMcq);
      });
    }
  }

  // Detect dangling media:// references absent from payload.mediaAssets
  const embeddedMediaIds = new Set(Object.keys(validatedMediaAssets));
  const danglingMediaIds = Array.from(referencedMediaIds).filter(
    (id) => !embeddedMediaIds.has(id)
  );
  if (danglingMediaIds.length > 0) {
    warnings.push(
      `${danglingMediaIds.length} media:// reference(s) (${danglingMediaIds.slice(0, 3).join(', ')}${
        danglingMediaIds.length > 3 ? '…' : ''
      }) are not embedded in this backup's mediaAssets and depend on existing Firestore portfolio_media docs.`
    );
  }

  const recordCounts: SiteBackupBundle['recordCounts'] = {
    projects: cleanProjects.length,
    articles: cleanArticles.length,
    loksewa_notes: cleanLoksewa.length,
    nrb_notes: cleanNrb.length,
    resources: cleanResources.length,
    mcqs: cleanMcqs.length,
    contact_messages: Array.isArray((rawCollections as Record<string, unknown>)?.contact_messages)
      ? ((rawCollections as Record<string, unknown>).contact_messages as unknown[]).length
      : 0,
    mediaAssets: Object.keys(validatedMediaAssets).length,
  };

  const ok = errors.length === 0 && checksumValid && Boolean(siteCheck.data);
  const sanitizedBundle: SiteBackupBundle | null =
    ok && siteCheck.data
      ? {
          ...rawBundle,
          payload: {
            siteData: siteCheck.data,
            collections: {
              projects: cleanProjects,
              articles: cleanArticles,
              loksewa_notes: cleanLoksewa,
              nrb_notes: cleanNrb,
              resources: cleanResources,
              mcqs: cleanMcqs,
            },
            mediaAssets: validatedMediaAssets,
          },
        }
      : null;

  const plannedOperationsCount = ok
    ? 1 +
      Object.keys(validatedMediaAssets).length +
      cleanProjects.length +
      cleanArticles.length +
      cleanLoksewa.length +
      cleanNrb.length +
      cleanResources.length +
      cleanMcqs.length
    : 0;

  return {
    ok,
    restoreScope: ok ? 'full_cms' : 'invalid',
    formatLabel: 'Admin CMS Backup Bundle (backupVersion: 1)',
    backupVersion: 1,
    siteDataAvailable: Boolean(siteCheck.data),
    checksumValid,
    checksumAlgorithm: checksumDetails.algorithm,
    checksumTrustNote: CHECKSUM_TRUST_NOTE,
    expectedChecksum: typeof rawBundle.checksumSha256 === 'string' ? rawBundle.checksumSha256 : '',
    computedChecksum: checksumDetails.hash,
    createdAt: rawBundle.createdAt || '',
    projectId: rawBundle.projectId || '',
    includesContactPii: Boolean(
      rawBundle.includesContactPii || recordCounts.contact_messages > 0
    ),
    includesMediaAssets: Boolean(
      rawBundle.includesMediaAssets || recordCounts.mediaAssets > 0
    ),
    mediaAssetsTotalBytes,
    danglingMediaIds,
    recordCounts,
    plannedOperationsCount,
    protectedCollections: ['contact_messages', 'firebase_auth'],
    errors,
    warnings,
    bundle: sanitizedBundle,
    siteOnlyData: null,
  };
}

function parseUpdatedAtMs(rawUpdatedAt: unknown): {
  hasUpdatedAtField: boolean;
  updatedAtMs: number | null;
} {
  if (rawUpdatedAt === undefined || rawUpdatedAt === null) {
    return { hasUpdatedAtField: false, updatedAtMs: null };
  }
  if (
    typeof rawUpdatedAt === 'object' &&
    typeof (rawUpdatedAt as { toMillis?: unknown }).toMillis === 'function'
  ) {
    const ms = (rawUpdatedAt as { toMillis: () => number }).toMillis();
    return Number.isFinite(ms)
      ? { hasUpdatedAtField: true, updatedAtMs: ms }
      : { hasUpdatedAtField: false, updatedAtMs: null };
  }
  if (
    typeof rawUpdatedAt === 'object' &&
    typeof (rawUpdatedAt as { seconds?: unknown }).seconds === 'number'
  ) {
    const ts = rawUpdatedAt as { seconds: number; nanoseconds?: number };
    const ms = ts.seconds * 1000 + Math.floor((ts.nanoseconds || 0) / 1_000_000);
    return Number.isFinite(ms)
      ? { hasUpdatedAtField: true, updatedAtMs: ms }
      : { hasUpdatedAtField: false, updatedAtMs: null };
  }
  if (typeof rawUpdatedAt === 'number' && Number.isFinite(rawUpdatedAt)) {
    return { hasUpdatedAtField: true, updatedAtMs: rawUpdatedAt };
  }
  if (typeof rawUpdatedAt === 'string' && rawUpdatedAt.trim()) {
    const ms = Date.parse(rawUpdatedAt);
    return Number.isFinite(ms)
      ? { hasUpdatedAtField: true, updatedAtMs: ms }
      : { hasUpdatedAtField: false, updatedAtMs: null };
  }
  return { hasUpdatedAtField: false, updatedAtMs: null };
}

function snapshotToRemoteDocState(snap: FirestoreDocSnapshotLike): RemoteDocState {
  if (!snap.exists()) {
    return { exists: false, updatedAtMs: null, hasUpdatedAtField: false };
  }
  const parsed = parseUpdatedAtMs(snap.data()?.updatedAt);
  return {
    exists: true,
    updatedAtMs: parsed.updatedAtMs,
    hasUpdatedAtField: parsed.hasUpdatedAtField,
  };
}

export function createDefaultFirestoreAdapter(
  sdkOps: FirestoreWriteSdkOps = defaultFirestoreWriteSdkOps
): RestorePersistenceAdapter {
  return {
    docExists: async (colName: string, docId: string) => {
      const snap = await sdkOps.getDoc(colName, docId);
      return snap.exists();
    },
    getDocState: async (colName: string, docId: string): Promise<RemoteDocState> => {
      const snap = await sdkOps.getDoc(colName, docId);
      return snapshotToRemoteDocState(snap);
    },
    getMediaState: async (mediaId: string, expectedDataUrl: string): Promise<RemoteMediaState> => {
      const snap = await sdkOps.getDoc(PORTFOLIO_MEDIA_COLLECTION, mediaId);
      if (!snap.exists()) {
        return { exists: false, matchesExpectedDataUrl: false };
      }
      const data = snap.data();
      return {
        exists: true,
        matchesExpectedDataUrl: data?.mediaId === mediaId && data?.dataUrl === expectedDataUrl,
      };
    },
    storeMediaAsset: async (mediaId, dataUrl, ownerUid, mediaCache) => {
      await restoreMediaAssetToFirestore(mediaId, dataUrl, ownerUid, mediaCache, sdkOps);
    },
    saveSiteData: (siteData, ownerUid, mediaCache, precondition) =>
      saveSiteDataToFirestore(siteData, ownerUid, mediaCache, { sdkOps, precondition }),
    upsertProject: (project, ownerUid, mediaCache, isExisting, indexOrder, precondition) =>
      upsertProjectRecord(project, ownerUid, mediaCache, isExisting, indexOrder, {
        sdkOps,
        precondition,
      }),
    upsertArticle: (article, ownerUid, mediaCache, isExisting, precondition) =>
      upsertArticleRecord(article, ownerUid, mediaCache, isExisting, {
        sdkOps,
        precondition,
      }),
    upsertLoksewa: (note, ownerUid, isExisting, precondition) =>
      upsertLoksewaRecord(note, ownerUid, isExisting, {
        sdkOps,
        precondition,
      }),
    upsertNrb: (note, ownerUid, isExisting, precondition) =>
      upsertNrbRecord(note, ownerUid, isExisting, {
        sdkOps,
        precondition,
      }),
    upsertResource: (resource, ownerUid, mediaCache, isExisting, precondition) =>
      upsertResourceRecord(resource, ownerUid, mediaCache, isExisting, {
        sdkOps,
        precondition,
      }),
    upsertMcq: (mcq, ownerUid, isExisting, precondition) =>
      upsertMcqRecord(mcq, ownerUid, isExisting, {
        sdkOps,
        precondition,
      }),
  };
}

export const defaultFirestoreAdapter: RestorePersistenceAdapter = createDefaultFirestoreAdapter();

type PlannedRestoreStep =
  | {
      kind: 'media';
      key: string;
      label: string;
      mediaId: string;
      dataUrl: string;
      run: () => Promise<void>;
    }
  | {
      kind: 'doc';
      key: string;
      label: string;
      colName: string;
      docId: string;
      run: (isExisting: boolean, precondition?: FirestoreWritePrecondition) => Promise<void>;
    };

function buildPlannedRestoreSteps(
  report: DryRunRestoreReport,
  adapter: RestorePersistenceAdapter,
  ownerUid: string,
  mediaCache: Map<string, string>
): PlannedRestoreStep[] {
  const steps: PlannedRestoreStep[] = [];

  if (report.restoreScope === 'site_data_only' && report.siteOnlyData) {
    const siteData = report.siteOnlyData;
    steps.push({
      kind: 'doc',
      key: 'site:main',
      label: 'Site Config (portfolio_site/main)',
      colName: PORTFOLIO_SITE_COLLECTION,
      docId: PORTFOLIO_SITE_DOC_ID,
      run: (_isExisting, precondition) =>
        adapter.saveSiteData(siteData, ownerUid, mediaCache, precondition),
    });
    return steps;
  }

  if (report.restoreScope === 'full_cms' && report.bundle) {
    const { payload } = report.bundle;

    for (const [mediaId, dataUrl] of Object.entries(payload.mediaAssets || {})) {
      steps.push({
        kind: 'media',
        key: `media:${mediaId}`,
        label: `Media Asset (${mediaId})`,
        mediaId,
        dataUrl,
        run: () => adapter.storeMediaAsset(mediaId, dataUrl, ownerUid, mediaCache),
      });
    }

    steps.push({
      kind: 'doc',
      key: 'site:main',
      label: 'Site Config (portfolio_site/main)',
      colName: PORTFOLIO_SITE_COLLECTION,
      docId: PORTFOLIO_SITE_DOC_ID,
      run: (_isExisting, precondition) =>
        adapter.saveSiteData(payload.siteData, ownerUid, mediaCache, precondition),
    });

    payload.collections.projects.forEach((proj, idx) => {
      steps.push({
        kind: 'doc',
        key: `project:${proj.id}`,
        label: `Project (${proj.title})`,
        colName: COLLECTIONS.projects,
        docId: proj.id,
        run: (isExisting, precondition) =>
          adapter.upsertProject(proj, ownerUid, mediaCache, isExisting, idx, precondition),
      });
    });

    payload.collections.articles.forEach((art) => {
      steps.push({
        kind: 'doc',
        key: `article:${art.id}`,
        label: `Article (${art.title})`,
        colName: COLLECTIONS.articles,
        docId: art.id,
        run: (isExisting, precondition) =>
          adapter.upsertArticle(art, ownerUid, mediaCache, isExisting, precondition),
      });
    });

    payload.collections.loksewa_notes.forEach((lok) => {
      steps.push({
        kind: 'doc',
        key: `loksewa:${lok.id}`,
        label: `Loksewa Note (${lok.title})`,
        colName: COLLECTIONS.loksewa,
        docId: lok.id,
        run: (isExisting, precondition) =>
          adapter.upsertLoksewa(lok, ownerUid, isExisting, precondition),
      });
    });

    payload.collections.nrb_notes.forEach((nrb) => {
      steps.push({
        kind: 'doc',
        key: `nrb:${nrb.id}`,
        label: `NRB Note (${nrb.title})`,
        colName: COLLECTIONS.nrb,
        docId: nrb.id,
        run: (isExisting, precondition) =>
          adapter.upsertNrb(nrb, ownerUid, isExisting, precondition),
      });
    });

    payload.collections.resources.forEach((res) => {
      steps.push({
        kind: 'doc',
        key: `resource:${res.id}`,
        label: `Study Resource (${res.title})`,
        colName: COLLECTIONS.resources,
        docId: res.id,
        run: (isExisting, precondition) =>
          adapter.upsertResource(res, ownerUid, mediaCache, isExisting, precondition),
      });
    });

    payload.collections.mcqs.forEach((mcq) => {
      steps.push({
        kind: 'doc',
        key: `mcq:${mcq.id}`,
        label: `MCQ (${mcq.id})`,
        colName: COLLECTIONS.mcqs,
        docId: mcq.id,
        run: (isExisting, precondition) =>
          adapter.upsertMcq(mcq, ownerUid, isExisting, precondition),
      });
    });

    return steps;
  }

  throw new Error('No restorable backup payload found after validation.');
}

export function getPlannedRestoreStepKeys(report: DryRunRestoreReport): string[] {
  if (!report.ok) return [];
  return buildPlannedRestoreSteps(report, defaultFirestoreAdapter, 'key-preview', new Map()).map(
    (s) => s.key
  );
}

function isValidRemoteDocStateRecord(value: unknown): value is RemoteDocState {
  if (!isPlainRecord(value)) return false;
  if (typeof value.exists !== 'boolean' || typeof value.hasUpdatedAtField !== 'boolean') {
    return false;
  }
  return (
    value.updatedAtMs === null ||
    (typeof value.updatedAtMs === 'number' && Number.isFinite(value.updatedAtMs))
  );
}

function isValidRemoteDocStateMap(value: unknown): value is Record<string, RemoteDocState> {
  if (!isPlainRecord(value)) return false;
  return Object.values(value).every((v) => isValidRemoteDocStateRecord(v));
}

export function evaluateRestoreResumability(params: {
  checkpoint: RestoreSessionCheckpoint | null;
  verifiedChecksum: string;
  report: DryRunRestoreReport | null;
  dryRunSnapshots: Record<string, RemoteDocState> | null;
}): RestoreResumabilityEvaluation {
  const { checkpoint, verifiedChecksum, report, dryRunSnapshots } = params;
  if (!report?.ok) {
    return {
      canResume: false,
      reason: 'Backup verification must pass before resuming restore.',
      completedCount: 0,
      pendingCount: 0,
      totalPlanned: 0,
      resumeCompletedKeys: [],
      baselineSnapshots: null,
      resumedDocStates: {},
    };
  }
  if (!checkpoint) {
    return {
      canResume: false,
      reason: 'No saved restore checkpoint was found.',
      completedCount: 0,
      pendingCount: report.plannedOperationsCount,
      totalPlanned: report.plannedOperationsCount,
      resumeCompletedKeys: [],
      baselineSnapshots: null,
      resumedDocStates: {},
    };
  }
  if (
    !checkpoint.checksumSha256 ||
    (checkpoint.restoreScope !== 'full_cms' && checkpoint.restoreScope !== 'site_data_only') ||
    !Array.isArray(checkpoint.succeededKeys) ||
    !Array.isArray(checkpoint.pendingKeys) ||
    !isValidRemoteDocStateMap(checkpoint.dryRunSnapshots) ||
    !isValidRemoteDocStateMap(checkpoint.reconciledDocStates)
  ) {
    return {
      canResume: false,
      reason: 'Saved restore checkpoint metadata is corrupted.',
      completedCount: 0,
      pendingCount: report.plannedOperationsCount,
      totalPlanned: report.plannedOperationsCount,
      resumeCompletedKeys: [],
      baselineSnapshots: null,
      resumedDocStates: {},
    };
  }
  if (!verifiedChecksum || checkpoint.checksumSha256 !== verifiedChecksum) {
    return {
      canResume: false,
      reason: 'Re-uploaded backup SHA-256 checksum does not match the saved restore checkpoint.',
      completedCount: 0,
      pendingCount: report.plannedOperationsCount,
      totalPlanned: report.plannedOperationsCount,
      resumeCompletedKeys: [],
      baselineSnapshots: null,
      resumedDocStates: {},
    };
  }
  if (checkpoint.restoreScope !== report.restoreScope) {
    return {
      canResume: false,
      reason: 'Backup scope does not match the saved restore checkpoint.',
      completedCount: 0,
      pendingCount: report.plannedOperationsCount,
      totalPlanned: report.plannedOperationsCount,
      resumeCompletedKeys: [],
      baselineSnapshots: null,
      resumedDocStates: {},
    };
  }

  const plannedSteps = buildPlannedRestoreSteps(
    report,
    defaultFirestoreAdapter,
    'resume-check',
    new Map()
  );
  const plannedKeys = plannedSteps.map((s) => s.key);
  const plannedKeySet = new Set(plannedKeys);
  if (
    checkpoint.totalPlanned !== plannedKeys.length ||
    checkpoint.succeededKeys.some((k) => typeof k !== 'string' || !plannedKeySet.has(k)) ||
    checkpoint.pendingKeys.some((k) => typeof k !== 'string' || !plannedKeySet.has(k))
  ) {
    return {
      canResume: false,
      reason: 'Saved restore checkpoint operation keys do not match this backup.',
      completedCount: 0,
      pendingCount: plannedKeys.length,
      totalPlanned: plannedKeys.length,
      resumeCompletedKeys: [],
      baselineSnapshots: null,
      resumedDocStates: {},
    };
  }

  const completedSet = new Set(checkpoint.succeededKeys);
  const validSucceededKeys = plannedKeys.filter((k) => completedSet.has(k));
  const pendingKeys = plannedKeys.filter((k) => !completedSet.has(k));

  if (pendingKeys.length === 0) {
    return {
      canResume: false,
      reason: 'All planned operations in the saved checkpoint are already completed.',
      completedCount: validSucceededKeys.length,
      pendingCount: 0,
      totalPlanned: plannedKeys.length,
      resumeCompletedKeys: validSucceededKeys,
      baselineSnapshots: null,
      resumedDocStates: {},
    };
  }

  const requiredDocKeys = plannedSteps.filter((s) => s.kind === 'doc').map((s) => s.key);
  const checkpointHasAllBaselines = requiredDocKeys.every((k) => k in checkpoint.dryRunSnapshots);
  const currentHasAllBaselines = Boolean(
    dryRunSnapshots && requiredDocKeys.every((k) => k in dryRunSnapshots)
  );
  const baselineSnapshots = checkpointHasAllBaselines
    ? checkpoint.dryRunSnapshots
    : currentHasAllBaselines
      ? dryRunSnapshots
      : null;

  if (!baselineSnapshots) {
    return {
      canResume: false,
      reason: 'Missing dry-run precondition baseline snapshots; re-verify the backup before restoring.',
      completedCount: validSucceededKeys.length,
      pendingCount: pendingKeys.length,
      totalPlanned: plannedKeys.length,
      resumeCompletedKeys: validSucceededKeys,
      baselineSnapshots: null,
      resumedDocStates: {},
    };
  }

  return {
    canResume: true,
    reason: '',
    completedCount: validSucceededKeys.length,
    pendingCount: pendingKeys.length,
    totalPlanned: plannedKeys.length,
    resumeCompletedKeys: validSucceededKeys,
    baselineSnapshots,
    resumedDocStates: checkpoint.reconciledDocStates,
  };
}

/**
 * Captures pre-restore Firestore document existence and `updatedAt` timestamps
 * during verification so live restore can detect concurrent edits made after dry-run.
 */
export async function captureRestorePreconditionSnapshots(
  report: DryRunRestoreReport,
  adapter: RestorePersistenceAdapter = defaultFirestoreAdapter
): Promise<Record<string, RemoteDocState>> {
  if (!report.ok) {
    throw new Error('Cannot capture restore preconditions from a failed dry-run report.');
  }
  const snapshots: Record<string, RemoteDocState> = {};
  const steps = buildPlannedRestoreSteps(report, adapter, 'precondition-check', new Map());

  for (const step of steps) {
    if (step.kind !== 'doc') continue;
    if (adapter.getDocState) {
      const state = await adapter.getDocState(step.colName, step.docId);
      if (state.exists && !state.hasUpdatedAtField) {
        throw new Error(
          `Existing Firestore document "${step.colName}/${step.docId}" lacks an updatedAt timestamp and cannot be safely checked for concurrent modifications.`
        );
      }
      snapshots[step.key] = state;
    } else {
      const exists = await adapter.docExists(step.colName, step.docId);
      snapshots[step.key] = {
        exists,
        updatedAtMs: null,
        hasUpdatedAtField: false,
      };
    }
  }

  return snapshots;
}

/**
 * Executes a validated, resumable, non-swallowing CMS restoration with live
 * Firestore reconciliation and concurrent-modification detection.
 * Note: Multi-collection Firestore writes across independent documents/media are NOT globally
 * atomic; if any step fails, execution halts cleanly and returns exact succeeded, failed,
 * pending, and reconciled document states.
 */
export async function restoreNonPiiBackupToFirestore(
  input: string | SiteBackupBundle | PortfolioSiteData,
  ownerUid: string,
  mediaCache: Map<string, string>,
  options: {
    resumeCompletedKeys?: string[];
    dryRunSnapshots?: Record<string, RemoteDocState>;
    resumedDocStates?: Record<string, RemoteDocState>;
    onProgress?: (progress: RestoreExecutionProgress) => void;
    adapter?: RestorePersistenceAdapter;
  } = {}
): Promise<RestoreExecutionResult> {
  const report = await validateAndDryRunRestore(input);
  if (!report.ok) {
    throw new Error(report.errors.join(' ') || 'Backup validation failed before restore.');
  }

  const adapter = options.adapter ?? defaultFirestoreAdapter;
  const steps = buildPlannedRestoreSteps(report, adapter, ownerUid, mediaCache);
  const completedSet = new Set<string>(options.resumeCompletedKeys || []);
  const baselineSnapshots: Record<string, RemoteDocState> = options.dryRunSnapshots
    ? { ...options.dryRunSnapshots }
    : await captureRestorePreconditionSnapshots(report, adapter);
  const reconciledDocStates: Record<string, RemoteDocState> = {
    ...(options.resumedDocStates || {}),
  };

  const totalPlanned = steps.length;
  const succeededKeys: string[] = [];
  const failedOperations: RestoreFailureDetail[] = [];
  let reconciledSkippedCount = 0;

  const assertDocMatchesBaseline = (
    label: string,
    baseline: RemoteDocState | undefined,
    live: RemoteDocState
  ): void => {
    if (!baseline) {
      throw new Error(
        `Missing dry-run snapshot baseline for "${label}"; re-verify backup before restoring.`
      );
    }
    if (live.exists && !live.hasUpdatedAtField) {
      throw new Error(
        `Concurrent conflict guard blocked "${label}": existing Firestore document has no updatedAt timestamp and cannot be safely compared.`
      );
    }
    if (baseline.exists && !baseline.hasUpdatedAtField) {
      throw new Error(
        `Concurrent conflict guard blocked "${label}": dry-run snapshot lacked an updatedAt timestamp.`
      );
    }
    if (!baseline.exists && live.exists) {
      throw new Error(
        `Concurrent modification detected for "${label}": document was created in Firestore after verification dry-run.`
      );
    }
    if (baseline.exists && !live.exists) {
      throw new Error(
        `Concurrent modification detected for "${label}": document was deleted from Firestore after verification dry-run.`
      );
    }
    if (baseline.exists && live.exists && baseline.updatedAtMs !== live.updatedAtMs) {
      throw new Error(
        `Concurrent modification detected for "${label}": document was modified in Firestore after verification dry-run.`
      );
    }
  };

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];

    try {
      if (completedSet.has(step.key)) {
        if (step.kind === 'media') {
          if (adapter.getMediaState) {
            const mediaState = await adapter.getMediaState(step.mediaId, step.dataUrl);
            if (mediaState.exists && !mediaState.matchesExpectedDataUrl) {
              throw new Error(
                `Concurrent modification detected for "${step.label}": Firestore portfolio_media/${step.mediaId} content does not match backup payload.`
              );
            }
            if (mediaState.exists && mediaState.matchesExpectedDataUrl) {
              mediaCache.set(step.mediaId, step.dataUrl);
              succeededKeys.push(step.key);
              reconciledSkippedCount++;
              options.onProgress?.({
                completed: succeededKeys.length,
                total: totalPlanned,
                currentLabel: `Verified already-restored: ${step.label}`,
              });
              continue;
            }
            // Media missing from Firestore despite checkpoint -> fall through and write it now
          } else {
            succeededKeys.push(step.key);
            reconciledSkippedCount++;
            options.onProgress?.({
              completed: succeededKeys.length,
              total: totalPlanned,
              currentLabel: `Skipped already-restored: ${step.label}`,
            });
            continue;
          }
        } else {
          // Document step claimed completed in previous attempt
          if (adapter.getDocState) {
            const live = await adapter.getDocState(step.colName, step.docId);
            const expectedPrior = options.resumedDocStates?.[step.key];
            if (live.exists) {
              if (!live.hasUpdatedAtField) {
                throw new Error(
                  `Cannot reconcile "${step.label}": existing Firestore document lacks updatedAt timestamp.`
                );
              }
              if (!expectedPrior || !expectedPrior.hasUpdatedAtField) {
                throw new Error(
                  `Cannot reconcile "${step.label}": prior attempt post-write timestamp is unavailable.`
                );
              }
              if (live.updatedAtMs !== expectedPrior.updatedAtMs) {
                throw new Error(
                  `Concurrent modification detected for "${step.label}": document changed in Firestore after previous restore attempt.`
                );
              }
              reconciledDocStates[step.key] = live;
              succeededKeys.push(step.key);
              reconciledSkippedCount++;
              options.onProgress?.({
                completed: succeededKeys.length,
                total: totalPlanned,
                currentLabel: `Verified already-restored: ${step.label}`,
              });
              continue;
            }
            // Document missing from Firestore despite checkpoint -> re-execute write cleanly
          } else {
            succeededKeys.push(step.key);
            reconciledSkippedCount++;
            options.onProgress?.({
              completed: succeededKeys.length,
              total: totalPlanned,
              currentLabel: `Skipped already-restored: ${step.label}`,
            });
            continue;
          }
        }
      }

      options.onProgress?.({
        completed: succeededKeys.length,
        total: totalPlanned,
        currentLabel: `Restoring ${step.label}...`,
      });

      if (step.kind === 'media') {
        await step.run();
      } else {
        let isExisting: boolean;
        let atomicPrecondition: FirestoreWritePrecondition | undefined;
        if (adapter.getDocState) {
          const liveBeforeWrite = await adapter.getDocState(step.colName, step.docId);
          assertDocMatchesBaseline(step.label, baselineSnapshots[step.key], liveBeforeWrite);
          isExisting = liveBeforeWrite.exists;
          // Enforce the final baseline check + write atomically inside the SAME Firestore transaction
          // so concurrent edits between pre-check (or during media uploads) and commit cannot overwrite silently.
          atomicPrecondition = (liveSnap) => {
            const liveTxState = snapshotToRemoteDocState(liveSnap);
            assertDocMatchesBaseline(step.label, baselineSnapshots[step.key], liveTxState);
          };
        } else {
          isExisting = await adapter.docExists(step.colName, step.docId);
        }

        await step.run(isExisting, atomicPrecondition);

        if (adapter.getDocState) {
          const liveAfterWrite = await adapter.getDocState(step.colName, step.docId);
          reconciledDocStates[step.key] = liveAfterWrite;
        }
      }

      succeededKeys.push(step.key);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Write failed.';
      failedOperations.push({
        key: step.key,
        label: step.label,
        error: errMsg,
      });
      const pendingKeys = steps.slice(i).map((s) => s.key);
      return {
        ok: false,
        atomic: false,
        restoreScope: report.restoreScope,
        restoredRecords: succeededKeys.length,
        totalPlanned,
        succeededKeys,
        failedOperations,
        pendingKeys,
        dryRunSnapshots: baselineSnapshots,
        reconciledDocStates,
        reconciledSkippedCount,
        message: `Restore paused at "${step.label}" (${succeededKeys.length}/${totalPlanned} completed): ${errMsg}`,
      };
    }
  }

  return {
    ok: true,
    atomic: false,
    restoreScope: report.restoreScope,
    restoredRecords: succeededKeys.length,
    totalPlanned,
    succeededKeys,
    failedOperations: [],
    pendingKeys: [],
    dryRunSnapshots: baselineSnapshots,
    reconciledDocStates,
    reconciledSkippedCount,
    message:
      report.restoreScope === 'site_data_only'
        ? 'Restored primary Site Settings & Layout (CMS collections left untouched).'
        : `Successfully restored all ${succeededKeys.length} verified CMS items.`,
  };
}

export function saveRestoreCheckpointToSession(checkpoint: RestoreSessionCheckpoint): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    // Store ONLY non-sensitive operation metadata keys/checksums/timestamps — never payloads, media, PII, or auth tokens.
    const safeCheckpoint: RestoreSessionCheckpoint = {
      checksumSha256: String(checkpoint.checksumSha256 || '').slice(0, 80),
      restoreScope: checkpoint.restoreScope,
      totalPlanned: Number(checkpoint.totalPlanned) || 0,
      succeededKeys: checkpoint.succeededKeys.filter((k) => typeof k === 'string'),
      pendingKeys: checkpoint.pendingKeys.filter((k) => typeof k === 'string'),
      dryRunSnapshots: checkpoint.dryRunSnapshots || {},
      reconciledDocStates: checkpoint.reconciledDocStates || {},
      updatedAt: checkpoint.updatedAt,
    };
    window.sessionStorage.setItem(RESTORE_CHECKPOINT_SESSION_KEY, JSON.stringify(safeCheckpoint));
  } catch {
    // Ignore sessionStorage quota issues
  }
}

export function loadRestoreCheckpointFromSession(): RestoreSessionCheckpoint | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(RESTORE_CHECKPOINT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainRecord(parsed)) return null;
    if (
      typeof parsed.checksumSha256 !== 'string' ||
      !parsed.checksumSha256.trim() ||
      (parsed.restoreScope !== 'full_cms' && parsed.restoreScope !== 'site_data_only') ||
      typeof parsed.totalPlanned !== 'number' ||
      !Number.isInteger(parsed.totalPlanned) ||
      parsed.totalPlanned <= 0 ||
      !Array.isArray(parsed.succeededKeys) ||
      parsed.succeededKeys.some((k) => typeof k !== 'string') ||
      !Array.isArray(parsed.pendingKeys) ||
      parsed.pendingKeys.some((k) => typeof k !== 'string') ||
      !isValidRemoteDocStateMap(parsed.dryRunSnapshots) ||
      !isValidRemoteDocStateMap(parsed.reconciledDocStates)
    ) {
      return null;
    }
    return {
      checksumSha256: parsed.checksumSha256,
      restoreScope: parsed.restoreScope,
      totalPlanned: parsed.totalPlanned,
      succeededKeys: parsed.succeededKeys,
      pendingKeys: parsed.pendingKeys,
      dryRunSnapshots: parsed.dryRunSnapshots,
      reconciledDocStates: parsed.reconciledDocStates,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return null;
  }
}

export function clearRestoreCheckpointFromSession(): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.removeItem(RESTORE_CHECKPOINT_SESSION_KEY);
  } catch {
    // Ignore storage removal errors
  }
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
