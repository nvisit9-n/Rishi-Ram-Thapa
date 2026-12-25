import {
  DEFAULT_CMS_ARTICLES,
  DEFAULT_LOKSEWA_NOTES,
  DEFAULT_NRB_NOTES,
  DEFAULT_STUDY_RESOURCES,
} from '../data/knowledgeDefaults';
import { DEFAULT_MCQS } from '../../api/_lib/starterMcqs';
import { DEFAULT_SITE_DATA, PortfolioSiteData } from '../data/siteData';
import {
  OperationType,
  handleSnapshotListenerError,
  isTransientFirestoreNetworkError,
  reportSnapshotListenerError,
  resolveAppCheckConfig,
} from '../firebase';
import defaultAppletConfig from '../../firebase-applet-config.json';
import {
  resolveFirebaseConfig,
  resolvedFirebaseConfig,
} from '../firebaseConfig';
import {
  COLLECTIONS,
  createSnapshotSequenceGuard,
  submitContactInquiry,
  upsertArticleRecord,
  upsertLoksewaRecord,
  upsertMcqRecord,
  upsertNrbRecord,
  upsertProjectRecord,
  upsertResourceRecord,
} from '../services/cmsSync';
import {
  CONTACT_HONEYPOT_FIELD_NAME,
  ContactValidationError,
  checkContactThrottle,
  getSafeContactErrorMessage,
  isHoneypotTriggered,
  sanitizePlainText,
} from './securityGuards';
import {
  FirestoreDocSnapshotLike,
  FirestoreTransactionOps,
  FirestoreWriteSdkOps,
  PORTFOLIO_MEDIA_COLLECTION,
  PORTFOLIO_SITE_COLLECTION,
  PORTFOLIO_SITE_DOC_ID,
  ensureMediaStored,
  restoreMediaAssetToFirestore,
  runWithConcurrencyLimit,
  saveSiteDataToFirestore,
} from '../services/portfolioSync';
import {
  RemoteDocState,
  RestorePersistenceAdapter,
  RestoreSessionCheckpoint,
  captureRestorePreconditionSnapshots,
  clearRestoreCheckpointFromSession,
  createAsyncExecutionMutex,
  createDefaultFirestoreAdapter,
  createSiteBackupBundle,
  evaluateRestoreResumability,
  loadRestoreCheckpointFromSession,
  restoreNonPiiBackupToFirestore,
  saveRestoreCheckpointToSession,
  validateAndDryRunRestore,
} from './backupRecovery';
import {
  MAX_BUNDLE_BACKUP_FILE_BYTES,
  MAX_SITE_BACKUP_FILE_BYTES,
  SAFE_FIRESTORE_DOC_BYTES,
  computeMediaId,
  detectAndValidateSiteImport,
  measureDehydratedSiteDataUtf8Bytes,
  measureFirestoreDocUtf8Bytes,
  measureUtf8Bytes,
  preScanJsonText,
  prepareSafeSiteDataForExport,
  validateAndNormalizeSiteData,
  validateBackupFileMetadata,
} from './backupValidation';
import { getSafeResourceDataUrl } from './resourceDownload';

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function asciiBytes(text: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    out.push(text.charCodeAt(i) & 0xff);
  }
  return out;
}

function buildValidPdfDataUrl(): string {
  const bytes = new Uint8Array(asciiBytes('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF'));
  return `data:application/pdf;base64,${bytesToBase64(bytes)}`;
}

function buildValidPngDataUrl(variant = 0): string {
  const bytes = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, variant & 0xff, (variant >> 8) & 0xff,
  ]);
  return `data:image/png;base64,${bytesToBase64(bytes)}`;
}

function buildValidJpegDataUrl(): string {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  return `data:image/jpeg;base64,${bytesToBase64(bytes)}`;
}

function buildValidWebpDataUrl(): string {
  const bytes = new Uint8Array([
    ...asciiBytes('RIFF'),
    0x24, 0x00, 0x00, 0x00,
    ...asciiBytes('WEBP'),
    ...asciiBytes('VP8 '),
  ]);
  return `data:image/webp;base64,${bytesToBase64(bytes)}`;
}

function buildMinimalZipDataUrl(mime: string, entryNames: string[]): string {
  const chunks: number[] = [];
  const cdEntries: { nameBytes: number[]; localOffset: number }[] = [];

  for (const name of entryNames) {
    const localOffset = chunks.length;
    const nameBytes = asciiBytes(name);
    chunks.push(
      0x50, 0x4b, 0x03, 0x04,
      0x14, 0x00,
      0x00, 0x00,
      0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      nameBytes.length & 0xff, (nameBytes.length >> 8) & 0xff,
      0x00, 0x00,
      ...nameBytes
    );
    cdEntries.push({ nameBytes, localOffset });
  }

  const cdOffset = chunks.length;
  for (const entry of cdEntries) {
    const nLen = entry.nameBytes.length;
    const off = entry.localOffset;
    chunks.push(
      0x50, 0x4b, 0x01, 0x02,
      0x14, 0x00, 0x14, 0x00,
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      nLen & 0xff, (nLen >> 8) & 0xff,
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      off & 0xff, (off >> 8) & 0xff, (off >> 16) & 0xff, (off >> 24) & 0xff,
      ...entry.nameBytes
    );
  }
  const cdSize = chunks.length - cdOffset;
  const count = cdEntries.length;
  chunks.push(
    0x50, 0x4b, 0x05, 0x06,
    0x00, 0x00, 0x00, 0x00,
    count & 0xff, (count >> 8) & 0xff,
    count & 0xff, (count >> 8) & 0xff,
    cdSize & 0xff, (cdSize >> 8) & 0xff, (cdSize >> 16) & 0xff, (cdSize >> 24) & 0xff,
    cdOffset & 0xff, (cdOffset >> 8) & 0xff, (cdOffset >> 16) & 0xff, (cdOffset >> 24) & 0xff,
    0x00, 0x00
  );

  return `data:${mime};base64,${bytesToBase64(new Uint8Array(chunks))}`;
}

function buildValidLegacyDocDataUrl(includeWordDocumentMarker: boolean): string {
  const buf = new Uint8Array(512);
  const magic = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  magic.forEach((b, i) => {
    buf[i] = b;
  });
  if (includeWordDocumentMarker) {
    const marker = [
      0x57, 0x00, 0x6f, 0x00, 0x72, 0x00, 0x64, 0x00,
      0x44, 0x00, 0x6f, 0x00, 0x63, 0x00, 0x75, 0x00,
      0x6d, 0x00, 0x65, 0x00, 0x6e, 0x00, 0x74, 0x00,
    ];
    marker.forEach((b, i) => {
      buf[128 + i] = b;
    });
  }
  return `data:application/msword;base64,${bytesToBase64(buf)}`;
}

async function computeTestSha256(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function mutateBundle(
  baseSerialized: string,
  mutator: (b: Record<string, unknown>) => void,
  recomputeChecksum = true
): Promise<string> {
  const clone = JSON.parse(baseSerialized) as Record<string, unknown>;
  mutator(clone);
  if (recomputeChecksum && clone.payload) {
    clone.checksumSha256 = await computeTestSha256(JSON.stringify(clone.payload));
  }
  return JSON.stringify(clone);
}

/**
 * In-memory mock of the Firestore SDK boundary (`FirestoreWriteSdkOps`) used strictly
 * to exercise REAL production functions (`ensureMediaStored`, `restoreMediaAssetToFirestore`,
 * `createDefaultFirestoreAdapter`, `saveSiteDataToFirestore`, all 6 CMS `upsert*Record`, and
 * `restoreNonPiiBackupToFirestore`) without touching live Firestore.
 */
function createMockFirestoreSdkHarness(options: {
  initialDocs?: Record<string, Record<string, unknown>>;
  delayMs?: number;
  failSetDocOn?: (colName: string, docId: string) => Error | null;
  onTxAfterGet?: (colName: string, docId: string, attempt: number) => Promise<void> | void;
} = {}) {
  const docs = new Map<string, Record<string, unknown>>(
    Object.entries(options.initialDocs || {})
  );
  const versions = new Map<string, number>();
  for (const path of docs.keys()) {
    versions.set(path, 1);
  }
  const calls: { op: 'getDoc' | 'setDoc' | 'updateDoc' | 'runTransaction'; path: string }[] = [];
  let activeOps = 0;
  let maxConcurrentOps = 0;
  let tick = 1_700_000_000_000;

  const trackConcurrency = async () => {
    activeOps++;
    if (activeOps > maxConcurrentOps) {
      maxConcurrentOps = activeOps;
    }
    if (options.delayMs) {
      await new Promise((r) => setTimeout(r, options.delayMs));
    }
    activeOps--;
  };

  const applySet = (colName: string, docId: string, data: Record<string, unknown>) => {
    const path = `${colName}/${docId}`;
    const customErr = options.failSetDocOn?.(colName, docId);
    if (customErr) throw customErr;
    tick += 1000;
    const resolved = { ...data };
    if (resolved.createdAt === '__SERVER_TS__') resolved.createdAt = tick;
    if (resolved.updatedAt === '__SERVER_TS__') resolved.updatedAt = tick;
    docs.set(path, resolved);
    versions.set(path, (versions.get(path) || 0) + 1);
  };

  const applyUpdate = (colName: string, docId: string, data: Record<string, unknown>) => {
    const path = `${colName}/${docId}`;
    const customErr = options.failSetDocOn?.(colName, docId);
    if (customErr) throw customErr;
    const existing = docs.get(path);
    if (!existing) throw new Error(`Doc ${path} does not exist`);
    tick += 1000;
    const resolved = { ...existing, ...data };
    if (resolved.updatedAt === '__SERVER_TS__') resolved.updatedAt = tick;
    docs.set(path, resolved);
    versions.set(path, (versions.get(path) || 0) + 1);
  };

  const sdkOps: FirestoreWriteSdkOps = {
    getDoc: async (colName, docId): Promise<FirestoreDocSnapshotLike> => {
      const path = `${colName}/${docId}`;
      calls.push({ op: 'getDoc', path });
      await trackConcurrency();
      const stored = docs.get(path);
      return {
        exists: () => stored !== undefined,
        data: () => (stored ? { ...stored } : undefined),
      };
    },
    setDoc: async (colName, docId, data) => {
      const path = `${colName}/${docId}`;
      calls.push({ op: 'setDoc', path });
      await trackConcurrency();
      applySet(colName, docId, data);
    },
    updateDoc: async (colName, docId, data) => {
      const path = `${colName}/${docId}`;
      calls.push({ op: 'updateDoc', path });
      await trackConcurrency();
      applyUpdate(colName, docId, data);
    },
    runTransaction: async <T>(fn: (tx: FirestoreTransactionOps) => Promise<T>): Promise<T> => {
      calls.push({ op: 'runTransaction', path: '*transaction*' });
      for (let attempt = 1; attempt <= 4; attempt++) {
        const readVersions = new Map<string, number>();
        const queuedWrites: {
          kind: 'set' | 'update';
          colName: string;
          docId: string;
          data: Record<string, unknown>;
        }[] = [];

        const txOps: FirestoreTransactionOps = {
          getDoc: async (colName, docId) => {
            const path = `${colName}/${docId}`;
            calls.push({ op: 'getDoc', path });
            await trackConcurrency();
            readVersions.set(path, versions.get(path) || 0);
            const stored = docs.get(path);
            if (options.onTxAfterGet) {
              await options.onTxAfterGet(colName, docId, attempt);
            }
            return {
              exists: () => stored !== undefined,
              data: () => (stored ? { ...stored } : undefined),
            };
          },
          setDoc: (colName, docId, data) => {
            queuedWrites.push({ kind: 'set', colName, docId, data });
          },
          updateDoc: (colName, docId, data) => {
            queuedWrites.push({ kind: 'update', colName, docId, data });
          },
        };

        const result = await fn(txOps);

        // Optimistic concurrency validation at commit time (mirrors real Firestore transaction abort/retry)
        let aborted = false;
        for (const [path, expectedVer] of readVersions.entries()) {
          if ((versions.get(path) || 0) !== expectedVer) {
            aborted = true;
            break;
          }
        }
        if (aborted) {
          if (attempt === 4) {
            throw new Error('Transaction aborted due to repeated concurrent modifications.');
          }
          continue;
        }

        for (const w of queuedWrites) {
          if (w.kind === 'set') {
            calls.push({ op: 'setDoc', path: `${w.colName}/${w.docId}` });
            applySet(w.colName, w.docId, w.data);
          } else {
            calls.push({ op: 'updateDoc', path: `${w.colName}/${w.docId}` });
            applyUpdate(w.colName, w.docId, w.data);
          }
        }
        return result;
      }
      throw new Error('Transaction exhausted attempts');
    },
    serverTimestamp: () => '__SERVER_TS__',
  };

  const bumpDocExternally = (path: string, value: Record<string, unknown>) => {
    docs.set(path, value);
    versions.set(path, (versions.get(path) || 0) + 1);
  };

  return {
    sdkOps,
    docs,
    calls,
    bumpDocExternally,
    getMaxConcurrentOps: () => maxConcurrentOps,
  };
}

export async function runBackupSecurityTestSuite(): Promise<{ passed: number; total: number }> {
  let passed = 0;
  let total = 0;

  const test = async (label: string, fn: () => Promise<void> | void) => {
    total++;
    await fn();
    passed++;
    console.log(`PASS [${total}]: ${label}`);
  };

  const samplePng = buildValidPngDataUrl(1);
  const samplePngId = computeMediaId(samplePng);
  const validMediaCache = new Map<string, string>([[samplePngId, samplePng]]);

  const baseBundleRes = await createSiteBackupBundle({
    siteData: DEFAULT_SITE_DATA,
    projects: DEFAULT_SITE_DATA.projects,
    articles: DEFAULT_CMS_ARTICLES,
    loksewaNotes: DEFAULT_LOKSEWA_NOTES,
    nrbNotes: DEFAULT_NRB_NOTES,
    resources: DEFAULT_STUDY_RESOURCES,
    mcqs: DEFAULT_MCQS,
    messages: [
      {
        id: 'msg-1',
        senderName: 'Visitor',
        senderEmail: 'visitor@example.com',
        subject: 'Hello',
        inquiryType: 'General',
        message: 'Testing private contact exclusion',
        isRead: false,
      },
    ],
    mediaCache: validMediaCache,
    includeContactPii: false,
    includeMediaAssets: true,
  });

  // --- JSON & Schema Tests ---
  await test('File metadata rejects empty, wrong extension, and oversized files before reading', () => {
    assert(!validateBackupFileMetadata({ name: 'bad.txt', size: 100, type: 'text/plain' }).ok, 'wrong ext');
    assert(!validateBackupFileMetadata({ name: 'empty.json', size: 0, type: 'application/json' }).ok, 'empty');
    assert(
      !validateBackupFileMetadata(
        {
          name: 'huge.json',
          size: MAX_BUNDLE_BACKUP_FILE_BYTES + 1,
          type: 'application/json',
        },
        MAX_BUNDLE_BACKUP_FILE_BYTES
      ).ok,
      'oversized'
    );
    assert(
      validateBackupFileMetadata(
        { name: 'ok.json', size: 2048, type: 'application/json' },
        MAX_SITE_BACKUP_FILE_BYTES
      ).ok,
      'valid metadata'
    );
  });

  await test('Malformed JSON, empty JSON, array root, and primitive roots rejected', async () => {
    for (const raw of ['{ "name": "x", ', '', '{}', '[]', '"str"', '123', 'true', 'null']) {
      assert(!(await detectAndValidateSiteImport(raw)).ok, `Site import must reject: ${raw}`);
      assert(!(await validateAndDryRunRestore(raw)).ok, `Bundle dry-run must reject: ${raw}`);
    }
  });

  await test('Excessive nesting depth and oversized strings rejected before JSON.parse', () => {
    const deep = '{"a":'.repeat(30) + '1' + '}'.repeat(30);
    const deepScan = preScanJsonText(deep);
    assert(!deepScan.ok && deepScan.error?.includes('depth'), 'deep nesting rejected pre-parse');

    const hugeStr = `{"name":"Rishi","heroIntro":"${'A'.repeat(1_000_000)}"}`;
    const strScan = preScanJsonText(hugeStr);
    assert(!strScan.ok && strScan.error?.includes('exceeds'), 'oversized string rejected pre-parse');
  });

  await test('Unicode-escaped prototype keys rejected pre-parse while strings and escaped quotes pass', async () => {
    const unicodeEscapes = [
      '{"name":"Rishi","__prot\\u006f__":{"polluted":true}}',
      '{"name":"Rishi","construct\\u006fr":{"polluted":true}}',
      '{"name":"Rishi","prototyp\\u0065":{"polluted":true}}',
      '{"name":"Rishi","\\u005f_proto__":{"polluted":true}}',
    ];
    for (const payload of unicodeEscapes) {
      const scan = preScanJsonText(payload);
      assert(!scan.ok, `preScanJsonText must reject Unicode escape payload: ${payload}`);
      assert(!(await detectAndValidateSiteImport(payload)).ok, `Flow A must reject ${payload}`);
      assert(!(await validateAndDryRunRestore(payload)).ok, `Flow B must reject ${payload}`);
    }

    const legitimateStrings = JSON.stringify({
      name: 'Rishi',
      tagline: 'JavaScript constructor & prototype design notes with "quoted" \\ escaped text',
    });
    assert(preScanJsonText(legitimateStrings).ok, 'legitimate values mentioning prototype/constructor allowed');
    assert((await detectAndValidateSiteImport(legitimateStrings)).ok, 'legitimate import succeeds');
  });

  await test('Missing required fields and wrong field types rejected cleanly', async () => {
    assert(!(await detectAndValidateSiteImport(JSON.stringify({ tagline: 'No name' }))).ok, 'missing name');
    assert(
      !(await detectAndValidateSiteImport(JSON.stringify({ name: 'Rishi', projects: 'bad', theme: 'bad' }))).ok,
      'wrong types'
    );
    const missingCols = await mutateBundle(baseBundleRes.serialized, (b) => {
      delete (b.payload as Record<string, unknown>).collections;
    });
    assert(!(await validateAndDryRunRestore(missingCols)).ok, 'missing collections');
  });

  await test('Complete CMS collection schema validation catches malformed fields across all 6 collections with 0 writes', async () => {
    const cases: { label: string; mutate: (cols: Record<string, unknown[]>) => void }[] = [
      {
        label: 'projects[0].tools = "not-an-array"',
        mutate: (cols) => {
          cols.projects[0] = { ...DEFAULT_SITE_DATA.projects[0], tools: 'not-an-array' };
        },
      },
      {
        label: 'articles[0].tags = "not-an-array"',
        mutate: (cols) => {
          cols.articles[0] = { ...DEFAULT_CMS_ARTICLES[0], tags: 'not-an-array' };
        },
      },
      {
        label: 'loksewa_notes[0] missing status',
        mutate: (cols) => {
          const copy: Record<string, unknown> = { ...DEFAULT_LOKSEWA_NOTES[0] };
          delete copy.status;
          cols.loksewa_notes[0] = copy;
        },
      },
      {
        label: 'mcqs[0] missing difficulty',
        mutate: (cols) => {
          const copy: Record<string, unknown> = { ...DEFAULT_MCQS[0] };
          delete copy.difficulty;
          cols.mcqs[0] = copy;
        },
      },
      {
        label: 'nrb_notes[0].category = 12345',
        mutate: (cols) => {
          cols.nrb_notes[0] = { ...DEFAULT_NRB_NOTES[0], category: 12345 };
        },
      },
    ];

    for (const c of cases) {
      const badBundle = await mutateBundle(baseBundleRes.serialized, (b) => {
        c.mutate((b.payload as Record<string, unknown>).collections as Record<string, unknown[]>);
      });
      const report = await validateAndDryRunRestore(badBundle);
      assert(!report.ok && report.errors.length > 0, `dry-run must reject ${c.label}`);

      let writes = 0;
      const countingAdapter: RestorePersistenceAdapter = {
        docExists: async () => false,
        storeMediaAsset: async () => { writes++; },
        saveSiteData: async () => { writes++; },
        upsertProject: async () => { writes++; },
        upsertArticle: async () => { writes++; },
        upsertLoksewa: async () => { writes++; },
        upsertNrb: async () => { writes++; },
        upsertResource: async () => { writes++; },
        upsertMcq: async () => { writes++; },
      };

      let threw = false;
      try {
        await restoreNonPiiBackupToFirestore(badBundle, 'owner-1', new Map(), { adapter: countingAdapter });
      } catch {
        threw = true;
      }
      assert(threw && writes === 0, `${c.label} must throw with 0 writes`);
    }
  });

  await test('Nested null values, invalid dates, and non-finite/out-of-range numbers rejected', async () => {
    const nestedNull = JSON.stringify({ name: 'Rishi', theme: null, socials: null, about: null, projects: [null] });
    assert(!(await detectAndValidateSiteImport(nestedNull)).ok, 'nested nulls rejected');

    const badThemeNums = JSON.stringify({
      name: 'Rishi',
      theme: { ...DEFAULT_SITE_DATA.theme, bodySizePx: -500, lineHeight: 0 },
    });
    assert(!(await detectAndValidateSiteImport(badThemeNums)).ok, 'negative/out-of-range theme numbers rejected');

    const badArticleDate = JSON.stringify({
      name: 'Rishi',
      articles: [{ ...DEFAULT_SITE_DATA.articles[0], publishedDate: '2026-99-99' }],
    });
    assert(!(await detectAndValidateSiteImport(badArticleDate)).ok, 'invalid calendar date rejected');

    const badBundleDate = await mutateBundle(baseBundleRes.serialized, (b) => {
      b.createdAt = 'not-a-date';
    });
    assert(!(await validateAndDryRunRestore(badBundleDate)).ok, 'invalid bundle createdAt rejected');

    const floatMcqIndex = await mutateBundle(baseBundleRes.serialized, (b) => {
      ((b.payload as Record<string, unknown>).collections as Record<string, unknown[]>).mcqs[0] = {
        ...DEFAULT_MCQS[0],
        correctIndex: 1.5,
      };
    });
    assert(!(await validateAndDryRunRestore(floatMcqIndex)).ok, 'non-integer MCQ correctIndex rejected');
  });

  await test('Oversized arrays (>40 projects) rejected cleanly', () => {
    const tooMany = Array.from({ length: 45 }, (_, i) => ({
      ...DEFAULT_SITE_DATA.projects[0],
      id: `p-${i}`,
    }));
    const res = validateAndNormalizeSiteData({ name: 'Rishi', projects: tooMany });
    assert(!res.ok, 'oversized projects array rejected');
  });

  await test('Firestore URL (>400 chars) & multi-byte UTF-8 doc size ceilings reject explicitly without silent truncation', async () => {
    const longHttpsUrl = `https://example.com/${'a'.repeat(400)}`;
    assert(longHttpsUrl.length > 400, 'test URL > 400 chars');

    const longSocialSite: PortfolioSiteData = {
      ...DEFAULT_SITE_DATA,
      socials: { ...DEFAULT_SITE_DATA.socials, behance: longHttpsUrl },
    };
    const siteCheck = validateAndNormalizeSiteData(longSocialSite);
    assert(!siteCheck.ok, 'validateAndNormalizeSiteData rejects >400-char URL instead of truncating');

    const harness = createMockFirestoreSdkHarness();
    let threwUrl = false;
    try {
      await saveSiteDataToFirestore(longSocialSite, 'owner-1', new Map(), { sdkOps: harness.sdkOps });
    } catch {
      threwUrl = true;
    }
    assert(threwUrl && harness.calls.length === 0, 'saveSiteDataToFirestore rejects >400-char URL with 0 writes');

    const badRefBundle = await mutateBundle(baseBundleRes.serialized, (b) => {
      ((b.payload as Record<string, unknown>).collections as Record<string, Record<string, unknown>[]>).articles[0] = {
        ...DEFAULT_CMS_ARTICLES[0],
        references: [{ label: 'Long Ref', url: longHttpsUrl }],
      };
    });
    assert(!(await validateAndDryRunRestore(badRefBundle)).ok, 'article reference >400 chars rejected');

    // Multi-byte UTF-8 expansion test (Devanagari character 'क' = 3 UTF-8 bytes per JS UTF-16 code unit)
    const devanagariText = 'क'.repeat(300_000);
    assert(measureUtf8Bytes(devanagariText) === 900_000, '300k Devanagari chars measure as 900k UTF-8 bytes');
    assert(
      measureFirestoreDocUtf8Bytes({ text: devanagariText }, 'articles/test-mb') > SAFE_FIRESTORE_DOC_BYTES,
      'multi-byte Firestore doc size exceeds SAFE_FIRESTORE_DOC_BYTES'
    );

    const largeMultiByteCustomPages = Array.from({ length: 2 }, (_, pIdx) => ({
      id: `page-${pIdx}`,
      slug: `page-${pIdx}`,
      title: `Page ${pIdx}`,
      subtitle: 'UTF-8 stress',
      navLabel: `Page ${pIdx}`,
      showInNav: false,
      status: 'draft' as const,
      bannerImage: '',
      blocks: Array.from({ length: 30 }, (__, bIdx) => ({
        id: `blk-${pIdx}-${bIdx}`,
        type: 'text' as const,
        heading: `Heading ${bIdx}`,
        body: 'क'.repeat(5500),
        imageUrl: '',
        ctaLabel: '',
        ctaUrl: '',
      })),
    }));
    const oversizedSiteData: PortfolioSiteData = {
      ...DEFAULT_SITE_DATA,
      customPages: largeMultiByteCustomPages,
    };
    const dehydratedBytes = measureDehydratedSiteDataUtf8Bytes(oversizedSiteData);
    assert(
      dehydratedBytes > SAFE_FIRESTORE_DOC_BYTES,
      `dehydrated multi-byte siteData (${dehydratedBytes} B) exceeds safe limit`
    );
    assert(!validateAndNormalizeSiteData(oversizedSiteData).ok, 'validateAndNormalizeSiteData rejects >850KB doc');

    let threwOversized = false;
    try {
      await saveSiteDataToFirestore(oversizedSiteData, 'owner-1', new Map(), { sdkOps: harness.sdkOps });
    } catch {
      threwOversized = true;
    }
    assert(threwOversized && harness.calls.length === 0, 'saveSiteDataToFirestore rejects >850KB doc with 0 writes');
  });

  // --- Security Tests ---
  await test('Dangerous prototype keys (__proto__, constructor, prototype) rejected before parse & post-parse', async () => {
    for (const key of ['__proto__', 'constructor', 'prototype']) {
      const payload = `{"name":"Rishi","${key}":{"polluted":true}}`;
      assert(!(await detectAndValidateSiteImport(payload)).ok, `${key} rejected in ContentStudio`);
      assert(!(await validateAndDryRunRestore(payload)).ok, `${key} rejected in Admin dry-run`);
    }
  });

  await test('ownerUid and isOwner injection stripped on import & export without granting privileges', async () => {
    const injected = JSON.stringify({
      name: 'Rishi',
      ownerUid: 'attacker-uid',
      isOwner: true,
      apiKey: 'fake-key',
    });
    const imported = await detectAndValidateSiteImport(injected);
    assert(imported.ok && imported.siteData, 'import succeeds safely after stripping metadata');
    assert(!('ownerUid' in imported.siteData!), 'ownerUid stripped');
    assert(!('isOwner' in imported.siteData!), 'isOwner stripped');
    assert(!('apiKey' in imported.siteData!), 'apiKey stripped');

    const exported = prepareSafeSiteDataForExport({
      ...DEFAULT_SITE_DATA,
      ownerUid: 'owner-123',
      isOwner: true,
    } as PortfolioSiteData);
    assert(exported.ok && exported.serialized, 'export succeeds');
    assert(!exported.serialized!.includes('owner-123'), 'ownerUid omitted from Flow A export');
    assert(!exported.serialized!.includes('"isOwner"'), 'isOwner omitted from Flow A export');
  });

  await test('javascript:, data:text/html, SVG data URLs, and invalid Base64 rejected across all sinks', async () => {
    const jsAttempt = JSON.stringify({
      name: 'Rishi',
      socials: { ...DEFAULT_SITE_DATA.socials, linkedin: 'javascript:alert(1)' },
    });
    assert(!(await detectAndValidateSiteImport(jsAttempt)).ok, 'javascript: URL rejected');

    const htmlAttempt = JSON.stringify({
      name: 'Rishi',
      cvDataUrl: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
    });
    assert(!(await detectAndValidateSiteImport(htmlAttempt)).ok, 'data:text/html rejected');

    const svgAttempt = JSON.stringify({
      name: 'Rishi',
      portraitDataUrl: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
    });
    assert(!(await detectAndValidateSiteImport(svgAttempt)).ok, 'SVG data URL rejected');

    const badB64 = JSON.stringify({
      name: 'Rishi',
      cvDataUrl: 'data:application/pdf;base64,NOT!VALID!BASE64',
    });
    assert(!(await detectAndValidateSiteImport(badB64)).ok, 'invalid Base64 rejected');

    const bundleBadResource = await mutateBundle(baseBundleRes.serialized, (b) => {
      ((b.payload as Record<string, unknown>).collections as Record<string, Record<string, unknown>[]>).resources[0] = {
        ...DEFAULT_STUDY_RESOURCES[0],
        mediaRef: 'javascript:alert(1)',
      };
    });
    assert(!(await validateAndDryRunRestore(bundleBadResource)).ok, 'bad resource mediaRef caught in dry-run');
  });

  await test('Decoded file signatures validate PDF, PNG, JPEG, WEBP, DOC, and DOCX (rejecting spoofed & generic ZIPs)', () => {
    const htmlBase64 = btoa('<html><script>alert(1)</script></html>');
    assert(!getSafeResourceDataUrl(`data:application/pdf;base64,${htmlBase64}`), 'HTML spoofed as PDF rejected');
    assert(!getSafeResourceDataUrl(`data:image/png;base64,${htmlBase64}`), 'HTML spoofed as PNG rejected');
    assert(!getSafeResourceDataUrl(`data:image/jpeg;base64,${htmlBase64}`), 'HTML spoofed as JPEG rejected');
    assert(!getSafeResourceDataUrl(`data:image/webp;base64,${htmlBase64}`), 'HTML spoofed as WEBP rejected');

    assert(getSafeResourceDataUrl(buildValidPdfDataUrl()) !== '', 'valid PDF passes');
    assert(getSafeResourceDataUrl(buildValidPngDataUrl()) !== '', 'valid PNG passes');
    assert(getSafeResourceDataUrl(buildValidJpegDataUrl()) !== '', 'valid JPEG passes');
    assert(getSafeResourceDataUrl(buildValidWebpDataUrl()) !== '', 'valid WEBP passes');

    const genericZipAsDocx = buildMinimalZipDataUrl(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ['random.txt']
    );
    assert(
      !getSafeResourceDataUrl(genericZipAsDocx, { allowOfficeDocuments: true }),
      'generic ZIP disguised as DOCX rejected'
    );

    const validDocx = buildMinimalZipDataUrl(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ['[Content_Types].xml', 'word/document.xml']
    );
    assert(
      getSafeResourceDataUrl(validDocx, { allowOfficeDocuments: true }) !== '',
      'valid DOCX OOXML passes'
    );

    assert(
      !getSafeResourceDataUrl(buildValidLegacyDocDataUrl(false), { allowOfficeDocuments: true }),
      'non-Word OLE2 CFBF disguised as DOC rejected'
    );
    assert(
      getSafeResourceDataUrl(buildValidLegacyDocDataUrl(true), { allowOfficeDocuments: true }) !== '',
      'valid Word OLE2 DOC passes'
    );
  });

  await test('text/plain full-decode rejects invalid UTF-8, NUL/C0 control bytes, and late HTML/script payloads (>8 KB)', () => {
    const validTextBytes = new TextEncoder().encode('Study note line 1\tCol 2\r\nNepali: नेपाल राष्ट्र बैंक\n');
    assert(
      getSafeResourceDataUrl(`data:text/plain;base64,${bytesToBase64(validTextBytes)}`) !== '',
      'valid UTF-8 plain text with tabs/newlines passes'
    );

    const badUtf8Bytes = new Uint8Array([0x48, 0x69, 0xff, 0xfe, 0x21]);
    assert(
      !getSafeResourceDataUrl(`data:text/plain;base64,${bytesToBase64(badUtf8Bytes)}`),
      'invalid UTF-8 bytes rejected'
    );

    const nulBytes = new Uint8Array([0x48, 0x69, 0x00, 0x21]);
    assert(
      !getSafeResourceDataUrl(`data:text/plain;base64,${bytesToBase64(nulBytes)}`),
      'NUL byte in text/plain rejected'
    );

    const c0Bytes = new Uint8Array([0x48, 0x69, 0x07, 0x21]);
    assert(
      !getSafeResourceDataUrl(`data:text/plain;base64,${bytesToBase64(c0Bytes)}`),
      'C0 control byte in text/plain rejected'
    );

    const earlyScript = new TextEncoder().encode('Hello\n<script>alert(1)</script>');
    assert(
      !getSafeResourceDataUrl(`data:text/plain;base64,${bytesToBase64(earlyScript)}`),
      'early <script> in text/plain rejected'
    );

    const lateScriptText = `${'Valid study text line.\n'.repeat(450)}<script>alert(1)</script>`;
    assert(lateScriptText.length > 9000, 'test payload exceeds 8192-byte window');
    const lateScriptBytes = new TextEncoder().encode(lateScriptText);
    assert(
      !getSafeResourceDataUrl(`data:text/plain;base64,${bytesToBase64(lateScriptBytes)}`),
      '<script> after byte 8192 rejected by full-text scan'
    );

    const cleanLongText = `${'Valid plain study paragraph.\n'.repeat(450)}`;
    const cleanLongBytes = new TextEncoder().encode(cleanLongText);
    assert(
      getSafeResourceDataUrl(`data:text/plain;base64,${bytesToBase64(cleanLongBytes)}`) !== '',
      'legitimate long multi-line UTF-8 text passes'
    );
  });

  await test('Malformed media:// paths rejected; dangling media:// references flagged in dry-run', async () => {
    const badMedia = JSON.stringify({
      name: 'Rishi',
      portraitDataUrl: 'media://../../../etc/passwd',
    });
    assert(!(await detectAndValidateSiteImport(badMedia)).ok, 'malformed media:// rejected');

    const danglingBundle = await mutateBundle(baseBundleRes.serialized, (b) => {
      ((b.payload as Record<string, unknown>).siteData as Record<string, unknown>).portraitDataUrl =
        'media://m_missing_123';
    });
    const report = await validateAndDryRunRestore(danglingBundle);
    assert(report.ok, 'dry-run allows cloud-only media refs with warning');
    assert(report.danglingMediaIds.includes('m_missing_123'), 'dangling media ID surfaced');
  });

  await test('Duplicate IDs rejected and traversal-style filenames sanitized', async () => {
    const dupProjects = JSON.stringify({
      name: 'Rishi',
      projects: [DEFAULT_SITE_DATA.projects[0], DEFAULT_SITE_DATA.projects[0]],
    });
    assert(!(await detectAndValidateSiteImport(dupProjects)).ok, 'duplicate project IDs rejected');

    const traversalFile = JSON.stringify({
      name: 'Rishi',
      uploadedFiles: [
        {
          id: 'file-1',
          name: '../../evil/cv.pdf',
          category: 'PDF',
          sizeLabel: '10 KB',
          uploadedAt: '2026-06-01',
          dataUrl: buildValidPdfDataUrl(),
        },
      ],
    });
    const res = await detectAndValidateSiteImport(traversalFile);
    assert(res.ok && res.siteData, 'file imported safely');
    assert(!res.siteData!.uploadedFiles[0].name.includes('/'), 'slashes stripped from filename');
    assert(!res.siteData!.uploadedFiles[0].name.includes('..'), '.. sanitized from filename');
  });

  // --- Backup Compatibility, Flow A Bundle Import, & Checksum Tests ---
  await test('Legacy backup missing optional fields migrates safely with defaults', async () => {
    const oldBackup = JSON.stringify({
      name: 'Rishi Ram Thapa',
      projects: DEFAULT_SITE_DATA.projects,
      theme: {
        primaryColor: '#102747',
        accentColor: '#1769E8',
      },
    });
    const csRes = await detectAndValidateSiteImport(oldBackup);
    assert(csRes.ok && csRes.siteData, 'legacy backup accepted by ContentStudio');
    assert(csRes.siteData!.learningTracks.length > 0, 'missing learningTracks defaulted');
    assert(csRes.siteData!.theme.cardRadius === 'balanced', 'missing nested theme subfields deep-merged');
    assert(csRes.warnings.length > 0, 'legacy defaults reported via warnings');

    const adminReport = await validateAndDryRunRestore(oldBackup);
    assert(adminReport.ok && adminReport.restoreScope === 'site_data_only', 'Admin detects site_data_only scope');
  });

  await test('Flow A bundle import verifies SHA-256, hydrates site media only, and surfaces missing mediaIds', async () => {
    const siteImg = buildValidPngDataUrl(2);
    const siteImgId = computeMediaId(siteImg);
    const cmsOnlyImg = buildValidPngDataUrl(3);
    const cmsOnlyImgId = computeMediaId(cmsOnlyImg);

    const hydratedBundleRes = await createSiteBackupBundle({
      siteData: {
        ...DEFAULT_SITE_DATA,
        portraitDataUrl: `media://${siteImgId}`,
      },
      projects: DEFAULT_SITE_DATA.projects,
      articles: DEFAULT_CMS_ARTICLES,
      loksewaNotes: DEFAULT_LOKSEWA_NOTES,
      nrbNotes: DEFAULT_NRB_NOTES,
      resources: DEFAULT_STUDY_RESOURCES,
      mcqs: DEFAULT_MCQS,
      messages: [],
      mediaCache: new Map<string, string>([
        [siteImgId, siteImg],
        [cmsOnlyImgId, cmsOnlyImg],
      ]),
      includeContactPii: false,
      includeMediaAssets: true,
    });

    // Valid bundle hydrates site media
    const validFlowA = await detectAndValidateSiteImport(hydratedBundleRes.serialized);
    assert(validFlowA.ok && validFlowA.checksumVerified, 'Flow A bundle SHA-256 verified');
    assert(validFlowA.hydratedMediaCount === 1, 'hydrated exactly 1 site-referenced media asset');
    assert(validFlowA.siteData?.portraitDataUrl === siteImg, 'siteData.portraitDataUrl hydrated to real Data URL');
    assert(validFlowA.missingMediaIds.length === 0, 'no missing mediaIds when all site refs present');

    // Tampered bundle rejected in Flow A
    const tamperedBundle = await mutateBundle(
      hydratedBundleRes.serialized,
      (b) => {
        ((b.payload as Record<string, unknown>).siteData as Record<string, unknown>).name = 'Tampered';
      },
      false
    );
    const tamperedFlowA = await detectAndValidateSiteImport(tamperedBundle);
    assert(!tamperedFlowA.ok && !tamperedFlowA.checksumVerified, 'Flow A rejects tampered bundle checksum');

    // Missing media reference surfaced explicitly for confirmation
    const missingRefBundle = await mutateBundle(hydratedBundleRes.serialized, (b) => {
      ((b.payload as Record<string, unknown>).siteData as Record<string, unknown>).cvDataUrl =
        'media://m_missing_ref_1';
    });
    const missingFlowA = await detectAndValidateSiteImport(missingRefBundle);
    assert(missingFlowA.ok, 'Flow A parses valid bundle with missing media warning');
    assert(missingFlowA.missingMediaIds.includes('m_missing_ref_1'), 'missingMediaIds populated');
    assert(
      missingFlowA.warnings.some((w) => w.includes('m_missing_ref_1')),
      'warning explicitly names missing media reference'
    );
  });

  await test('Cross-format compatibility and round-trips (Flow A & Flow B)', async () => {
    const flowAExport = prepareSafeSiteDataForExport(DEFAULT_SITE_DATA);
    assert(flowAExport.ok && flowAExport.serialized, 'Flow A export ok');
    const flowAInA = await detectAndValidateSiteImport(flowAExport.serialized!);
    assert(flowAInA.ok && flowAInA.format === 'site_data', 'Flow A -> Flow A ok');

    const flowBInA = await detectAndValidateSiteImport(baseBundleRes.serialized);
    assert(flowBInA.ok && flowBInA.format === 'site_backup_bundle' && flowBInA.siteData, 'Flow B -> Flow A ok');

    const flowBInB = await validateAndDryRunRestore(baseBundleRes.serialized);
    assert(flowBInB.ok && flowBInB.restoreScope === 'full_cms', 'Flow B -> Flow B ok');
    assert(flowBInB.recordCounts.contact_messages === 0 && !flowBInB.includesContactPii, 'Contact PII excluded by default');
  });

  await test('Checksum mismatch and invalid backupVersion rejected', async () => {
    const corrupted = await mutateBundle(
      baseBundleRes.serialized,
      (b) => {
        ((b.payload as Record<string, unknown>).siteData as Record<string, unknown>).name = 'Tampered';
      },
      false
    );
    const badCheck = await validateAndDryRunRestore(corrupted);
    assert(!badCheck.ok && !badCheck.checksumValid, 'checksum mismatch caught');

    const badVer = await mutateBundle(baseBundleRes.serialized, (b) => {
      b.backupVersion = 2;
    });
    assert(!(await validateAndDryRunRestore(badVer)).ok, 'invalid backupVersion rejected');
  });

  // --- REAL Production Function Tests over Mocked Firestore SDK Boundary ---
  await test('REAL restoreMediaAssetToFirestore & createDefaultFirestoreAdapter ignore pre-populated mediaCache and verify content hashes', async () => {
    const pngUrl = buildValidPngDataUrl(7);
    const pngId = computeMediaId(pngUrl);

    // 1. Pre-populated mediaCache MUST NOT skip Firestore persistence when remote doc is missing!
    const harness1 = createMockFirestoreSdkHarness();
    const prePopulatedCache = new Map<string, string>([[pngId, pngUrl]]);
    const refUri = await restoreMediaAssetToFirestore(
      pngId,
      pngUrl,
      'owner-1',
      prePopulatedCache,
      harness1.sdkOps
    );
    assert(refUri === `media://${pngId}`, 'returns canonical media:// URI');
    assert(
      harness1.docs.has(`${PORTFOLIO_MEDIA_COLLECTION}/${pngId}`),
      'Firestore setDoc ACTUALLY executed despite pre-populated mediaCache'
    );

    // 2. Through createDefaultFirestoreAdapter + restoreNonPiiBackupToFirestore with pre-populated cache
    const harness2 = createMockFirestoreSdkHarness();
    const bundleForMedia = await createSiteBackupBundle({
      siteData: DEFAULT_SITE_DATA,
      projects: [],
      articles: [],
      loksewaNotes: [],
      nrbNotes: [],
      resources: [],
      mcqs: [],
      messages: [],
      mediaCache: new Map([[pngId, pngUrl]]),
      includeMediaAssets: true,
    });
    const staleLocalCache = new Map<string, string>([[pngId, pngUrl]]);
    const adapter = createDefaultFirestoreAdapter(harness2.sdkOps);
    const restoreRes = await restoreNonPiiBackupToFirestore(
      bundleForMedia.serialized,
      'owner-1',
      staleLocalCache,
      { adapter }
    );
    assert(restoreRes.ok, 'restore with createDefaultFirestoreAdapter succeeded');
    assert(
      harness2.docs.has(`${PORTFOLIO_MEDIA_COLLECTION}/${pngId}`),
      'restoreNonPiiBackupToFirestore persisted portfolio_media doc even when mediaCache already contained it'
    );
    assert(
      harness2.docs.has(`${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`),
      'restoreNonPiiBackupToFirestore persisted portfolio_site/main doc'
    );

    // 3. Existing matching remote doc does not rewrite unnecessarily
    const setCountBeforeVerify = harness2.calls.filter((c) => c.op === 'setDoc').length;
    await restoreMediaAssetToFirestore(pngId, pngUrl, 'owner-1', new Map(), harness2.sdkOps);
    const setCountAfterVerify = harness2.calls.filter((c) => c.op === 'setDoc').length;
    assert(setCountAfterVerify === setCountBeforeVerify, 'existing matching media doc verified without extra setDoc');

    // 4. Existing conflicting remote doc rejects loudly
    const conflictHarness = createMockFirestoreSdkHarness({
      initialDocs: {
        [`${PORTFOLIO_MEDIA_COLLECTION}/${pngId}`]: {
          mediaId: pngId,
          dataUrl: buildValidPngDataUrl(99),
        },
      },
    });
    let conflictErr = false;
    try {
      await restoreMediaAssetToFirestore(pngId, pngUrl, 'owner-1', new Map(), conflictHarness.sdkOps);
    } catch {
      conflictErr = true;
    }
    assert(conflictErr, 'conflicting existing remote media doc throws');

    // 5. Mismatched mediaId / hash fails before Firestore setDoc
    let hashErr = false;
    try {
      await restoreMediaAssetToFirestore('m_sample_png_1', pngUrl, 'owner-1', new Map(), harness2.sdkOps);
    } catch {
      hashErr = true;
    }
    assert(hashErr, 'invalid/mismatched mediaId rejects');

    // 6. Firestore setDoc failure leaves mediaCache clean (unpopulated)
    const failingHarness = createMockFirestoreSdkHarness({
      failSetDocOn: () => new Error('Simulated Firestore write failure'),
    });
    const cleanCache = new Map<string, string>();
    let writeFailed = false;
    try {
      await restoreMediaAssetToFirestore(pngId, pngUrl, 'owner-1', cleanCache, failingHarness.sdkOps);
    } catch {
      writeFailed = true;
    }
    assert(writeFailed && !cleanCache.has(pngId), 'failed Firestore write does NOT mark mediaCache populated');
  });

  await test('REAL saveSiteDataToFirestore bounds concurrent media writes (<=5) and dedupes duplicate Data URLs', async () => {
    // 18 distinct valid PNGs across projects
    const distinctProjects = Array.from({ length: 18 }, (_, i) => ({
      ...DEFAULT_SITE_DATA.projects[0],
      id: `conc-proj-${i}`,
      title: `Concurrent Project ${i}`,
      imageUrl: buildValidPngDataUrl(10 + i),
      galleryImages: undefined,
    }));
    const site18: PortfolioSiteData = {
      ...DEFAULT_SITE_DATA,
      portraitDataUrl: null,
      cvDataUrl: null,
      projects: distinctProjects,
    };
    const harnessA = createMockFirestoreSdkHarness({ delayMs: 8 });
    await saveSiteDataToFirestore(site18, 'owner-1', new Map(), {
      mediaConcurrency: 5,
      sdkOps: harnessA.sdkOps,
    });
    assert(harnessA.getMaxConcurrentOps() <= 5, `maxConcurrentOps (${harnessA.getMaxConcurrentOps()}) must be <= 5`);
    const writtenMediaCount = Array.from(harnessA.docs.keys()).filter((k) =>
      k.startsWith(`${PORTFOLIO_MEDIA_COLLECTION}/`)
    ).length;
    assert(writtenMediaCount === 18, `expected 18 media docs written, got ${writtenMediaCount}`);

    // Identical Data URL referenced across 8 project slots must dedupe to 1 media write
    const sharedPng = buildValidPngDataUrl(200);
    const sharedProjects = Array.from({ length: 8 }, (_, i) => ({
      ...DEFAULT_SITE_DATA.projects[0],
      id: `dup-proj-${i}`,
      imageUrl: sharedPng,
      galleryImages: undefined,
    }));
    const siteShared: PortfolioSiteData = {
      ...DEFAULT_SITE_DATA,
      portraitDataUrl: null,
      cvDataUrl: null,
      projects: sharedProjects,
    };
    const harnessB = createMockFirestoreSdkHarness({ delayMs: 8 });
    await saveSiteDataToFirestore(siteShared, 'owner-1', new Map(), {
      mediaConcurrency: 5,
      sdkOps: harnessB.sdkOps,
    });
    const mediaSetCalls = harnessB.calls.filter(
      (c) => c.op === 'setDoc' && c.path.startsWith(`${PORTFOLIO_MEDIA_COLLECTION}/`)
    );
    assert(mediaSetCalls.length === 1, `expected 1 deduped media setDoc call, got ${mediaSetCalls.length}`);

    // runWithConcurrencyLimit surfaces worker errors cleanly
    let workerErrCaught = false;
    try {
      await runWithConcurrencyLimit([1, 2, 3, 4], 2, async (n) => {
        if (n === 3) throw new Error('worker failed');
        return n;
      });
    } catch {
      workerErrCaught = true;
    }
    assert(workerErrCaught, 'runWithConcurrencyLimit propagates worker errors');
  });

  // --- Restore Safety, Reconciliation, Session Checkpoints & Concurrent Conflict Detection ---
  await test('Invalid import never mutates state/localStorage and dry-run failure executes 0 writes', async () => {
    let mutatedState = false;
    const fakePersist = () => {
      mutatedState = true;
    };
    const bad = await detectAndValidateSiteImport('{"name":"Rishi","theme":null}');
    if (bad.ok && bad.siteData) fakePersist();
    assert(!mutatedState, 'state must not mutate on failed import');

    let writeCalls = 0;
    const mockAdapter: RestorePersistenceAdapter = {
      docExists: async () => false,
      storeMediaAsset: async () => { writeCalls++; },
      saveSiteData: async () => { writeCalls++; },
      upsertProject: async () => { writeCalls++; },
      upsertArticle: async () => { writeCalls++; },
      upsertLoksewa: async () => { writeCalls++; },
      upsertNrb: async () => { writeCalls++; },
      upsertResource: async () => { writeCalls++; },
      upsertMcq: async () => { writeCalls++; },
    };

    const lateBadBundle = await mutateBundle(baseBundleRes.serialized, (b) => {
      ((b.payload as Record<string, unknown>).collections as Record<string, Record<string, unknown>[]>).mcqs.push({
        ...DEFAULT_MCQS[0],
        id: 'mcq-bad',
        correctIndex: 99,
      });
    });

    let threw = false;
    try {
      await restoreNonPiiBackupToFirestore(lateBadBundle, 'owner-1', new Map(), {
        adapter: mockAdapter,
      });
    } catch {
      threw = true;
    }
    assert(threw && writeCalls === 0, 'dry-run failure must reject before any write');
  });

  await test('Partial failure stops cleanly, persists metadata-only checkpoint, reconciles missing Firestore items on resume, and detects concurrent edits', async () => {
    const imgA = buildValidPngDataUrl(41);
    const imgAId = computeMediaId(imgA);
    const imgB = buildValidPngDataUrl(42);
    const imgBId = computeMediaId(imgB);

    const recoverBundle = await createSiteBackupBundle({
      siteData: DEFAULT_SITE_DATA,
      projects: [],
      articles: [],
      loksewaNotes: [],
      nrbNotes: [],
      resources: [],
      mcqs: [],
      messages: [],
      mediaCache: new Map([
        [imgAId, imgA],
        [imgBId, imgB],
      ]),
      includeMediaAssets: true,
    });

    // Harness fails on imgB during first attempt
    let failImgB = true;
    const harness = createMockFirestoreSdkHarness({
      initialDocs: {
        [`${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`]: {
          name: 'Existing Site',
          updatedAt: 1_700_000_000_000,
        },
      },
      failSetDocOn: (colName, docId) => {
        if (failImgB && colName === PORTFOLIO_MEDIA_COLLECTION && docId === imgBId) {
          return new Error('Simulated Firestore network timeout on imgB');
        }
        return null;
      },
    });
    const adapter = createDefaultFirestoreAdapter(harness.sdkOps);
    const dryReport = await validateAndDryRunRestore(recoverBundle.serialized);
    const dryRunSnapshots = await captureRestorePreconditionSnapshots(dryReport, adapter);

    const firstAttempt = await restoreNonPiiBackupToFirestore(
      recoverBundle.serialized,
      'owner-1',
      new Map(),
      { adapter, dryRunSnapshots }
    );
    assert(!firstAttempt.ok, 'first attempt reports partial failure on imgB');
    assert(firstAttempt.succeededKeys.includes(`media:${imgAId}`), 'imgA succeeded in attempt 1');
    assert(firstAttempt.pendingKeys.includes(`media:${imgBId}`), 'imgB remained pending');
    assert(firstAttempt.pendingKeys.includes('site:main'), 'site:main remained pending');

    // Verify metadata-only sessionStorage checkpoint stores ZERO base64/PII payloads
    const mockStorage = new Map<string, string>();
    const prevWindow = (globalThis as Record<string, unknown>).window;
    (globalThis as Record<string, unknown>).window = {
      sessionStorage: {
        getItem: (k: string) => mockStorage.get(k) ?? null,
        setItem: (k: string, v: string) => mockStorage.set(k, v),
        removeItem: (k: string) => mockStorage.delete(k),
      },
    };
    try {
      const savedMeta: RestoreSessionCheckpoint = {
        checksumSha256: dryReport.computedChecksum,
        restoreScope: firstAttempt.restoreScope,
        totalPlanned: firstAttempt.totalPlanned,
        succeededKeys: firstAttempt.succeededKeys,
        pendingKeys: firstAttempt.pendingKeys,
        dryRunSnapshots: firstAttempt.dryRunSnapshots,
        reconciledDocStates: firstAttempt.reconciledDocStates,
        updatedAt: new Date().toISOString(),
      };
      saveRestoreCheckpointToSession(savedMeta);
      const rawStoredCheckpoint = Array.from(mockStorage.values())[0] || '';
      assert(!rawStoredCheckpoint.includes('data:image/'), 'sessionStorage checkpoint MUST NOT contain data URLs');
      assert(!rawStoredCheckpoint.includes('visitor@example.com'), 'sessionStorage checkpoint MUST NOT contain PII');
      const loadedMeta = loadRestoreCheckpointFromSession();
      assert(loadedMeta && loadedMeta.succeededKeys.length === 1, 'checkpoint reloads cleanly after simulated refresh');

      // Delete imgA from Firestore externally BEFORE resume -> reconciliation must detect missing doc & re-write it!
      harness.docs.delete(`${PORTFOLIO_MEDIA_COLLECTION}/${imgAId}`);
      failImgB = false;

      const resumed = await restoreNonPiiBackupToFirestore(
        recoverBundle.serialized,
        'owner-1',
        new Map(),
        {
          adapter,
          resumeCompletedKeys: loadedMeta!.succeededKeys,
          dryRunSnapshots: loadedMeta!.dryRunSnapshots,
          resumedDocStates: loadedMeta!.reconciledDocStates,
        }
      );
      assert(resumed.ok, 'resume succeeds and reconciles missing Firestore doc');
      assert(
        harness.docs.has(`${PORTFOLIO_MEDIA_COLLECTION}/${imgAId}`),
        'imgA deleted between attempt 1 and resume was re-written instead of blindly skipped'
      );
      assert(
        harness.docs.has(`${PORTFOLIO_MEDIA_COLLECTION}/${imgBId}`),
        'imgB written cleanly on resume'
      );

      clearRestoreCheckpointFromSession();
      assert(loadRestoreCheckpointFromSession() === null, 'checkpoint clears cleanly after full restore');
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = prevWindow;
      }
    }

    // Concurrent edit between dry-run and live restore MUST abort cleanly
    const concurrentHarness = createMockFirestoreSdkHarness({
      initialDocs: {
        [`${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`]: {
          name: 'Original Before DryRun',
          updatedAt: 1_700_000_000_000,
        },
      },
    });
    const concurrentAdapter = createDefaultFirestoreAdapter(concurrentHarness.sdkOps);
    const concurrentReport = await validateAndDryRunRestore(recoverBundle.serialized);
    const staleBaseline: Record<string, RemoteDocState> = await captureRestorePreconditionSnapshots(
      concurrentReport,
      concurrentAdapter
    );
    // Simulate another session editing portfolio_site/main right after dry-run
    concurrentHarness.docs.set(`${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`, {
      name: 'Externally Edited After DryRun',
      updatedAt: 1_700_000_999_000,
    });
    const conflictAttempt = await restoreNonPiiBackupToFirestore(
      recoverBundle.serialized,
      'owner-1',
      new Map(),
      { adapter: concurrentAdapter, dryRunSnapshots: staleBaseline }
    );
    assert(!conflictAttempt.ok, 'concurrent external modification causes restore to halt safely');
    assert(
      conflictAttempt.failedOperations[0]?.error.toLowerCase().includes('concurrent modification'),
      'failure clearly identifies concurrent modification'
    );

    // Existing doc missing updatedAt fails snapshot check safely
    const noTimestampHarness = createMockFirestoreSdkHarness({
      initialDocs: {
        [`${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`]: {
          name: 'Legacy Doc Missing Timestamp',
        },
      },
    });
    let missingTsThrew = false;
    try {
      await captureRestorePreconditionSnapshots(
        concurrentReport,
        createDefaultFirestoreAdapter(noTimestampHarness.sdkOps)
      );
    } catch {
      missingTsThrew = true;
    }
    assert(missingTsThrew, 'doc without updatedAt aborts concurrent conflict guard safely');
  });

  await test('Site-only restore updates only portfolio_site/main and leaves CMS collections untouched', async () => {
    const touched: string[] = [];
    const mockAdapter: RestorePersistenceAdapter = {
      docExists: async () => true,
      storeMediaAsset: async () => { touched.push('media'); },
      saveSiteData: async () => { touched.push('site:main'); },
      upsertProject: async () => { touched.push('project'); },
      upsertArticle: async () => { touched.push('article'); },
      upsertLoksewa: async () => { touched.push('loksewa'); },
      upsertNrb: async () => { touched.push('nrb'); },
      upsertResource: async () => { touched.push('resource'); },
      upsertMcq: async () => { touched.push('mcq'); },
    };

    const res = await restoreNonPiiBackupToFirestore(
      JSON.stringify(DEFAULT_SITE_DATA),
      'owner-1',
      new Map(),
      { adapter: mockAdapter }
    );
    assert(res.ok && res.restoreScope === 'site_data_only', 'site_data_only succeeded');
    assert(touched.length === 1 && touched[0] === 'site:main', 'unrelated collections untouched');
  });

  // --- Remediation 2 Tests: Fixes 1, 2, 3, 4, & 5 ---
  await test('FIX 1: ensureMediaStored never skips on warm mediaCache and persists legacy inline Data URLs on restore', async () => {
    const portraitPng = buildValidPngDataUrl(71);
    const portraitId = computeMediaId(portraitPng);
    const cvPdf = buildValidPdfDataUrl();
    const cvId = computeMediaId(cvPdf);
    const projPng = buildValidPngDataUrl(72);
    const projImgId = computeMediaId(projPng);
    const uploadPng = buildValidPngDataUrl(73);
    const uploadId = computeMediaId(uploadPng);

    // 1a. Warm mediaCache + missing remote doc -> MUST write to Firestore
    const hMissing = createMockFirestoreSdkHarness();
    const warmCache = new Map<string, string>([[portraitId, portraitPng]]);
    const ret = await ensureMediaStored(portraitPng, 'owner-1', warmCache, hMissing.sdkOps);
    assert(ret === `media://${portraitId}`, 'returns media:// URI');
    assert(
      hMissing.docs.has(`${PORTFOLIO_MEDIA_COLLECTION}/${portraitId}`),
      'warm mediaCache did NOT bypass remote Firestore persistence when missing'
    );

    // 1b. Warm mediaCache + matching remote doc -> verifies without duplicate setDoc
    const setBefore = hMissing.calls.filter((c) => c.op === 'setDoc').length;
    await ensureMediaStored(portraitPng, 'owner-1', warmCache, hMissing.sdkOps);
    const setAfter = hMissing.calls.filter((c) => c.op === 'setDoc').length;
    assert(setAfter === setBefore, 'matching remote doc verified without duplicate write');

    // 1c. Warm mediaCache + conflicting remote doc -> rejects loudly without overwriting
    const hConflict = createMockFirestoreSdkHarness({
      initialDocs: {
        [`${PORTFOLIO_MEDIA_COLLECTION}/${portraitId}`]: {
          mediaId: portraitId,
          dataUrl: buildValidPngDataUrl(99),
        },
      },
    });
    let threwConflict = false;
    try {
      await ensureMediaStored(portraitPng, 'owner-1', warmCache, hConflict.sdkOps);
    } catch {
      threwConflict = true;
    }
    assert(threwConflict, 'conflicting remote media doc rejects loudly');
    assert(
      hConflict.docs.get(`${PORTFOLIO_MEDIA_COLLECTION}/${portraitId}`)?.dataUrl !== portraitPng,
      'conflicting remote doc was not overwritten'
    );

    // 1d. Failed Firestore write leaves mediaCache unpopulated so retry succeeds
    let allowWrite = false;
    const hFlaky = createMockFirestoreSdkHarness({
      failSetDocOn: () => (allowWrite ? null : new Error('Simulated media write failure')),
    });
    const coldCache = new Map<string, string>();
    let failedFirst = false;
    try {
      await ensureMediaStored(portraitPng, 'owner-1', coldCache, hFlaky.sdkOps);
    } catch {
      failedFirst = true;
    }
    assert(failedFirst && !coldCache.has(portraitId), 'failed ensureMediaStored keeps cache clean');
    allowWrite = true;
    await ensureMediaStored(portraitPng, 'owner-1', coldCache, hFlaky.sdkOps);
    assert(
      coldCache.get(portraitId) === portraitPng &&
        hFlaky.docs.has(`${PORTFOLIO_MEDIA_COLLECTION}/${portraitId}`),
      'subsequent retry persists remote doc and warms cache'
    );

    // 1e. Legacy site_data_only backup with inline Data URLs + pre-populated cache
    const legacyInlineSite: PortfolioSiteData = {
      ...DEFAULT_SITE_DATA,
      portraitDataUrl: portraitPng,
      cvDataUrl: cvPdf,
      projects: [
        {
          ...DEFAULT_SITE_DATA.projects[0],
          imageUrl: projPng,
          galleryImages: undefined,
        },
      ],
      uploadedFiles: [
        {
          id: 'file-legacy-1',
          name: 'notes.png',
          category: 'Image',
          sizeLabel: '1 KB',
          uploadedAt: '2026-06-01',
          dataUrl: uploadPng,
        },
      ],
    };
    const hLegacy = createMockFirestoreSdkHarness();
    const legacyWarmCache = new Map<string, string>([
      [portraitId, portraitPng],
      [cvId, cvPdf],
      [projImgId, projPng],
      [uploadId, uploadPng],
    ]);
    const legacyRestore = await restoreNonPiiBackupToFirestore(
      JSON.stringify(legacyInlineSite),
      'owner-1',
      legacyWarmCache,
      { adapter: createDefaultFirestoreAdapter(hLegacy.sdkOps) }
    );
    assert(legacyRestore.ok, 'legacy inline site_data_only restore succeeded');
    for (const id of [portraitId, cvId, projImgId, uploadId]) {
      assert(
        hLegacy.docs.has(`${PORTFOLIO_MEDIA_COLLECTION}/${id}`),
        `legacy inline asset ${id} persisted in portfolio_media despite warm cache`
      );
    }
    const storedSite = hLegacy.docs.get(`${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`);
    assert(storedSite?.portraitDataUrl === `media://${portraitId}`, 'portrait stored as media:// ref');
    assert(storedSite?.cvDataUrl === `media://${cvId}`, 'cv stored as media:// ref');
    assert(
      (storedSite?.projects as { imageUrl: string }[])?.[0]?.imageUrl === `media://${projImgId}`,
      'project image stored as media:// ref'
    );
    assert(
      (storedSite?.uploadedFiles as { dataUrl: string }[])?.[0]?.dataUrl === `media://${uploadId}`,
      'uploaded file stored as media:// ref'
    );
  });

  await test('FIX 2: Checkpoint resumability allows resume after step-0 failure (succeededKeys.length === 0) and rejects invalid/mismatched state', async () => {
    const img0 = buildValidPngDataUrl(81);
    const img0Id = computeMediaId(img0);
    const step0Bundle = await createSiteBackupBundle({
      siteData: DEFAULT_SITE_DATA,
      projects: [],
      articles: [],
      loksewaNotes: [],
      nrbNotes: [],
      resources: [],
      mcqs: [],
      messages: [],
      mediaCache: new Map([[img0Id, img0]]),
      includeMediaAssets: true,
    });

    let failStep0 = true;
    const h = createMockFirestoreSdkHarness({
      failSetDocOn: (colName, docId) => {
        if (failStep0 && colName === PORTFOLIO_MEDIA_COLLECTION && docId === img0Id) {
          return new Error('Simulated step-0 transient outage');
        }
        return null;
      },
    });
    const adapter = createDefaultFirestoreAdapter(h.sdkOps);
    const dryReport = await validateAndDryRunRestore(step0Bundle.serialized);
    const baselines = await captureRestorePreconditionSnapshots(dryReport, adapter);

    const step0Fail = await restoreNonPiiBackupToFirestore(
      step0Bundle.serialized,
      'owner-1',
      new Map(),
      { adapter, dryRunSnapshots: baselines }
    );
    assert(!step0Fail.ok, 'step-0 failure halts cleanly');
    assert(step0Fail.succeededKeys.length === 0, 'step-0 failure leaves succeededKeys.length === 0');
    assert(step0Fail.pendingKeys.length === step0Fail.totalPlanned, 'all planned steps remain pending');

    const step0Checkpoint: RestoreSessionCheckpoint = {
      checksumSha256: dryReport.computedChecksum,
      restoreScope: step0Fail.restoreScope,
      totalPlanned: step0Fail.totalPlanned,
      succeededKeys: step0Fail.succeededKeys,
      pendingKeys: step0Fail.pendingKeys,
      dryRunSnapshots: step0Fail.dryRunSnapshots,
      reconciledDocStates: step0Fail.reconciledDocStates,
      updatedAt: new Date().toISOString(),
    };

    const evalStep0 = evaluateRestoreResumability({
      checkpoint: step0Checkpoint,
      verifiedChecksum: dryReport.computedChecksum,
      report: dryReport,
      dryRunSnapshots: baselines,
    });
    assert(evalStep0.canResume, 'evaluateRestoreResumability MUST allow resume when succeededKeys is empty & pending > 0');
    assert(evalStep0.completedCount === 0 && evalStep0.pendingCount === 2, 'counts reflect 0/2 completed');

    // Also test corrupted checkpoint & wrong checksum & 0 pending rejection
    assert(
      !evaluateRestoreResumability({
        checkpoint: null,
        verifiedChecksum: dryReport.computedChecksum,
        report: dryReport,
        dryRunSnapshots: baselines,
      }).canResume,
      'null checkpoint cannot resume'
    );
    assert(
      !evaluateRestoreResumability({
        checkpoint: { ...step0Checkpoint, checksumSha256: 'deadbeef' },
        verifiedChecksum: dryReport.computedChecksum,
        report: dryReport,
        dryRunSnapshots: baselines,
      }).canResume,
      'checksum mismatch cannot resume'
    );
    assert(
      !evaluateRestoreResumability({
        checkpoint: {
          ...step0Checkpoint,
          succeededKeys: [...step0Fail.pendingKeys],
          pendingKeys: [],
        },
        verifiedChecksum: dryReport.computedChecksum,
        report: dryReport,
        dryRunSnapshots: baselines,
      }).canResume,
      'completed checkpoint (pendingKeys.length === 0) cannot resume'
    );

    const mockStorage = new Map<string, string>([['rrt_admin_restore_checkpoint_v1', '{broken']]);
    const prevWin = (globalThis as Record<string, unknown>).window;
    (globalThis as Record<string, unknown>).window = {
      sessionStorage: {
        getItem: (k: string) => mockStorage.get(k) ?? null,
        setItem: (k: string, v: string) => mockStorage.set(k, v),
        removeItem: (k: string) => mockStorage.delete(k),
      },
    };
    try {
      assert(loadRestoreCheckpointFromSession() === null, 'corrupted JSON checkpoint rejected cleanly');
      mockStorage.set(
        'rrt_admin_restore_checkpoint_v1',
        JSON.stringify({ checksumSha256: 'abc', restoreScope: 'full_cms', totalPlanned: 0 })
      );
      assert(loadRestoreCheckpointFromSession() === null, 'malformed metadata checkpoint rejected cleanly');
    } finally {
      if (prevWin === undefined) delete (globalThis as Record<string, unknown>).window;
      else (globalThis as Record<string, unknown>).window = prevWin;
    }

    // Resume after step-0 recovery succeeds
    failStep0 = false;
    const resumedAfterStep0 = await restoreNonPiiBackupToFirestore(
      step0Bundle.serialized,
      'owner-1',
      new Map(),
      {
        adapter,
        resumeCompletedKeys: evalStep0.resumeCompletedKeys,
        dryRunSnapshots: evalStep0.baselineSnapshots!,
        resumedDocStates: evalStep0.resumedDocStates,
      }
    );
    assert(resumedAfterStep0.ok && resumedAfterStep0.restoredRecords === 2, 'resume after step-0 completes 2/2');
    assert(h.docs.has(`${PORTFOLIO_MEDIA_COLLECTION}/${img0Id}`), 'media doc persisted on step-0 resume');
    assert(h.docs.has(`${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`), 'site doc persisted on step-0 resume');
  });

  await test('FIX 3: AsyncExecutionMutex enforces synchronous double-trigger guard and releases on error', async () => {
    const mutex = createAsyncExecutionMutex();
    assert(!mutex.isLocked(), 'mutex starts unlocked');
    assert(mutex.tryAcquire(), 'first synchronous acquire succeeds');
    assert(mutex.isLocked(), 'mutex locked immediately before any await');
    assert(!mutex.tryAcquire(), 'concurrent second trigger blocked synchronously');

    // Simulated async handler throwing error releases in finally
    let threw = false;
    try {
      await (async () => {
        throw new Error('simulated failure');
      })();
    } catch {
      threw = true;
    } finally {
      mutex.release();
    }
    assert(threw && !mutex.isLocked(), 'mutex released reliably in finally after failure');
    assert(mutex.tryAcquire(), 'subsequent legitimate retry acquires mutex cleanly');
    mutex.release();
  });

  await test('FIX 4: All 6 CMS collections use injectable FirestoreWriteSdkOps for create/update and match firestore.rules shapes', async () => {
    const checkRuleKeys = (docData: Record<string, unknown>, expectedKeys: string[], label: string) => {
      const actualKeys = Object.keys(docData);
      for (const reqKey of expectedKeys) {
        assert(reqKey in docData, `${label} missing required firestore.rules field "${reqKey}"`);
      }
      for (const k of actualKeys) {
        assert(expectedKeys.includes(k), `${label} contains unexpected field "${k}" rejected by hasOnly`);
      }
      assert(docData.ownerUid === 'owner-uid-1', `${label} preserves ownerUid`);
      assert(typeof docData.createdAt === 'number', `${label} has createdAt timestamp`);
      assert(typeof docData.updatedAt === 'number', `${label} has updatedAt timestamp`);
    };

    const harness = createMockFirestoreSdkHarness();
    const adapter = createDefaultFirestoreAdapter(harness.sdkOps);

    // Run full multi-collection restore via createDefaultFirestoreAdapter(harness.sdkOps) (CREATE path)
    const fullRes = await restoreNonPiiBackupToFirestore(
      baseBundleRes.serialized,
      'owner-uid-1',
      new Map(),
      { adapter }
    );
    assert(fullRes.ok, 'full 6-collection restore via injected sdkOps succeeded');

    const proj0 = DEFAULT_SITE_DATA.projects[0];
    const art0 = DEFAULT_CMS_ARTICLES[0];
    const lok0 = DEFAULT_LOKSEWA_NOTES[0];
    const nrb0 = DEFAULT_NRB_NOTES[0];
    const res0 = DEFAULT_STUDY_RESOURCES[0];
    const mcq0 = DEFAULT_MCQS[0];

    const projectDoc = harness.docs.get(`${COLLECTIONS.projects}/${proj0.id}`)!;
    const articleDoc = harness.docs.get(`${COLLECTIONS.articles}/${art0.id}`)!;
    const loksewaDoc = harness.docs.get(`${COLLECTIONS.loksewa}/${lok0.id}`)!;
    const nrbDoc = harness.docs.get(`${COLLECTIONS.nrb}/${nrb0.id}`)!;
    const resourceDoc = harness.docs.get(`${COLLECTIONS.resources}/${res0.id}`)!;
    const mcqDoc = harness.docs.get(`${COLLECTIONS.mcqs}/${mcq0.id}`)!;

    checkRuleKeys(
      projectDoc,
      [
        'id', 'slug', 'ownerUid', 'title', 'category', 'shortDescription',
        'fullBrief', 'clientLabel', 'yearLabel', 'deliverables', 'tools',
        'imageUrl', 'galleryImages', 'thumbnailMode', 'thumbnailRatio',
        'externalUrl', 'featured', 'sortOrder', 'createdAt', 'updatedAt',
      ],
      'projects create'
    );
    assert(/^[a-z0-9-]+$/.test(String(projectDoc.slug)), 'project slug matches firestore.rules');
    assert(String(projectDoc.imageUrl).length <= 400, 'project imageUrl <= 400 chars');

    checkRuleKeys(
      articleDoc,
      [
        'id', 'slug', 'ownerUid', 'section', 'title', 'subtitle', 'category',
        'tags', 'featuredImage', 'excerpt', 'body', 'references', 'authorName',
        'publishedDate', 'updatedDateLabel', 'readTime', 'status', 'publishAt',
        'featured', 'seoTitle', 'seoDescription', 'createdAt', 'updatedAt',
      ],
      'articles create'
    );
    checkRuleKeys(
      loksewaDoc,
      [
        'id', 'slug', 'ownerUid', 'subject', 'topic', 'noteType', 'title',
        'questionPrompt', 'summary', 'content', 'keyTakeaways', 'references',
        'publishedDate', 'updatedDateLabel', 'status', 'createdAt', 'updatedAt',
      ],
      'loksewa_notes create'
    );
    checkRuleKeys(
      nrbDoc,
      [
        'id', 'slug', 'ownerUid', 'category', 'title', 'summary', 'content',
        'contentClassification', 'officialSources', 'publishedDate',
        'updatedDateLabel', 'status', 'createdAt', 'updatedAt',
      ],
      'nrb_notes create'
    );
    checkRuleKeys(
      resourceDoc,
      [
        'id', 'ownerUid', 'title', 'description', 'category', 'subjectArea',
        'fileName', 'sizeLabel', 'mediaRef', 'uploadedAt', 'status',
        'createdAt', 'updatedAt',
      ],
      'resources create'
    );
    checkRuleKeys(
      mcqDoc,
      [
        'id', 'ownerUid', 'topic', 'difficulty', 'question', 'options',
        'correctIndex', 'explanation', 'referenceLabel', 'status',
        'createdAt', 'updatedAt',
      ],
      'mcqs create'
    );

    // Direct upsert*Record UPDATE path preserves createdAt/ownerUid/id and updates updatedAt via updateDoc
    const prevCreated = {
      p: projectDoc.createdAt,
      a: articleDoc.createdAt,
      l: loksewaDoc.createdAt,
      n: nrbDoc.createdAt,
      r: resourceDoc.createdAt,
      m: mcqDoc.createdAt,
    };

    const callsBeforeUpdate = harness.calls.length;
    await upsertProjectRecord({ ...proj0, title: 'Updated Project Title' }, 'owner-uid-1', new Map(), true, 0, {
      sdkOps: harness.sdkOps,
    });
    await upsertArticleRecord({ ...art0, title: 'Updated Article Title' }, 'owner-uid-1', new Map(), true, {
      sdkOps: harness.sdkOps,
    });
    await upsertLoksewaRecord({ ...lok0, title: 'Updated Loksewa Title' }, 'owner-uid-1', true, {
      sdkOps: harness.sdkOps,
    });
    await upsertNrbRecord({ ...nrb0, title: 'Updated NRB Title' }, 'owner-uid-1', true, {
      sdkOps: harness.sdkOps,
    });
    await upsertResourceRecord({ ...res0, title: 'Updated Resource Title' }, 'owner-uid-1', new Map(), true, {
      sdkOps: harness.sdkOps,
    });
    await upsertMcqRecord({ ...mcq0, question: 'Updated MCQ question text?' }, 'owner-uid-1', true, {
      sdkOps: harness.sdkOps,
    });

    const newUpdateCalls = harness.calls.slice(callsBeforeUpdate).filter((c) => c.op === 'updateDoc');
    assert(newUpdateCalls.length === 6, `expected 6 updateDoc calls across all CMS collections, got ${newUpdateCalls.length}`);

    assert(harness.docs.get(`${COLLECTIONS.projects}/${proj0.id}`)?.createdAt === prevCreated.p, 'projects update preserves createdAt');
    assert(harness.docs.get(`${COLLECTIONS.articles}/${art0.id}`)?.createdAt === prevCreated.a, 'articles update preserves createdAt');
    assert(harness.docs.get(`${COLLECTIONS.loksewa}/${lok0.id}`)?.createdAt === prevCreated.l, 'loksewa update preserves createdAt');
    assert(harness.docs.get(`${COLLECTIONS.nrb}/${nrb0.id}`)?.createdAt === prevCreated.n, 'nrb update preserves createdAt');
    assert(harness.docs.get(`${COLLECTIONS.resources}/${res0.id}`)?.createdAt === prevCreated.r, 'resources update preserves createdAt');
    assert(harness.docs.get(`${COLLECTIONS.mcqs}/${mcq0.id}`)?.createdAt === prevCreated.m, 'mcqs update preserves createdAt');
  });

  await test('FIX 5 (TOCTOU): Concurrent modification during write transaction aborts atomically without overwriting newer remote state', async () => {
    const inlineImg = buildValidPngDataUrl(95);
    const siteWithMedia: PortfolioSiteData = {
      ...DEFAULT_SITE_DATA,
      portraitDataUrl: inlineImg,
      cvDataUrl: null,
      projects: [],
    };
    const siteOnlyRaw = JSON.stringify(siteWithMedia);

    const newerRemoteRecord = {
      name: 'Newer Concurrent Admin Edit',
      updatedAt: 1_700_005_000_000,
    };
    let injectedConcurrentEdit = false;

    const toctouHarness = createMockFirestoreSdkHarness({
      initialDocs: {
        [`${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`]: {
          name: 'Baseline Before DryRun',
          updatedAt: 1_700_000_000_000,
        },
      },
      // Simulate another admin modifying portfolio_site/main right as the transaction opens
      onTxAfterGet: (colName, docId) => {
        if (!injectedConcurrentEdit && colName === PORTFOLIO_SITE_COLLECTION && docId === PORTFOLIO_SITE_DOC_ID) {
          injectedConcurrentEdit = true;
          toctouHarness.bumpDocExternally(
            `${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`,
            newerRemoteRecord
          );
        }
      },
    });

    const adapter = createDefaultFirestoreAdapter(toctouHarness.sdkOps);
    const report = await validateAndDryRunRestore(siteOnlyRaw);
    const baselines = await captureRestorePreconditionSnapshots(report, adapter);

    const res = await restoreNonPiiBackupToFirestore(siteOnlyRaw, 'owner-1', new Map(), {
      adapter,
      dryRunSnapshots: baselines,
    });
    assert(!res.ok, 'TOCTOU race between pre-check/media hydration and commit aborts cleanly');
    assert(
      res.failedOperations[0]?.error.toLowerCase().includes('concurrent modification'),
      'failure reports concurrent modification explicitly'
    );
    const persisted = toctouHarness.docs.get(`${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`);
    assert(
      persisted?.name === 'Newer Concurrent Admin Edit' && persisted?.updatedAt === 1_700_005_000_000,
      'newer remote document was NOT overwritten by stale restore'
    );
  });

  await test('STEP 7 (Firestore Error Classification): Transient network errors warn cleanly while permission-denied and schema errors still throw', async () => {
    assert(
      isTransientFirestoreNetworkError({ code: 'unavailable', message: 'offline' }),
      'code=unavailable classified as transient'
    );
    assert(
      isTransientFirestoreNetworkError({ code: 'deadline-exceeded', message: 'timeout' }),
      'code=deadline-exceeded classified as transient'
    );
    assert(
      isTransientFirestoreNetworkError(new Error('Failed to get document because the client is offline.')),
      'offline message classified as transient'
    );
    assert(
      isTransientFirestoreNetworkError(
        new Error('@firebase/firestore: Could not reach Cloud Firestore backend.')
      ),
      'backend unreachable message classified as transient'
    );
    assert(
      !isTransientFirestoreNetworkError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' }),
      'permission-denied is NOT treated as transient network error'
    );
    assert(
      !isTransientFirestoreNetworkError({ code: 'invalid-argument', message: 'Schema field mismatch' }),
      'invalid-argument is NOT treated as transient network error'
    );

    const origWarn = console.warn;
    const origError = console.error;
    const warnLogs: unknown[] = [];
    console.warn = (...args: unknown[]) => {
      warnLogs.push(args);
    };
    console.error = () => {};
    try {
      // Transient offline error does not throw inside snapshot listener handler
      handleSnapshotListenerError(
        { code: 'unavailable', message: 'The operation could not be completed' },
        OperationType.LIST,
        'articles'
      );
      assert(warnLogs.length === 1, 'transient listener error logs warning cleanly');

      // Permission error MUST throw structured FirestoreErrorInfo
      let permThrown: Error | null = null;
      try {
        handleSnapshotListenerError(
          { code: 'permission-denied', message: 'Missing or insufficient permissions.' },
          OperationType.LIST,
          'contact_messages'
        );
      } catch (err) {
        permThrown = err instanceof Error ? err : new Error(String(err));
      }
      assert(permThrown !== null, 'permission-denied MUST throw');
      const parsedPerm = JSON.parse(permThrown!.message) as {
        operationType: string;
        path: string | null;
      };
      assert(
        parsedPerm.operationType === OperationType.LIST && parsedPerm.path === 'contact_messages',
        'structured FirestoreErrorInfo preserves operationType and path'
      );

      // Schema/argument error MUST throw structured FirestoreErrorInfo
      let schemaThrown = false;
      try {
        handleSnapshotListenerError(
          { code: 'invalid-argument', message: 'Unsupported field value' },
          OperationType.GET,
          'portfolio_site/main'
        );
      } catch {
        schemaThrown = true;
      }
      assert(schemaThrown, 'schema/invalid-argument error MUST throw');
    } finally {
      console.warn = origWarn;
      console.error = origError;
    }
  });

  await test('STEP 7 (Listener Lifecycle Guard): Superseded snapshots and disposed/unmounted listeners never emit stale state', async () => {
    const guard = createSnapshotSequenceGuard();
    const s1 = guard.next();
    assert(s1 === 1 && guard.isCurrent(s1), 'first snapshot sequence active');

    const s2 = guard.next();
    assert(s2 === 2 && guard.isCurrent(s2), 'second snapshot supersedes first');
    assert(!guard.isCurrent(s1), 'older snapshot s1 invalidated once s2 arrives');

    guard.dispose();
    assert(!guard.isCurrent(s2), 'disposed listener invalidates active snapshot');
    assert(guard.next() === -1 && !guard.isCurrent(-1), 'disposed listener rejects future emissions');
  });

  await test('STEP 7 (Site-Only Resume & Checksum Isolation): Legacy site_data_only resume rejects mismatched scope/checksum and passes exact match', async () => {
    const siteOnlyPayload = JSON.stringify({
      name: 'Rishi Ram Thapa',
      projects: DEFAULT_SITE_DATA.projects,
    });
    const report = await validateAndDryRunRestore(siteOnlyPayload);
    assert(report.ok && report.restoreScope === 'site_data_only', 'legacy JSON detected as site_data_only');

    const siteKey = 'site:main';
    const validCheckpoint: RestoreSessionCheckpoint = {
      checksumSha256: 'site-only-hash-1',
      restoreScope: 'site_data_only',
      totalPlanned: report.plannedOperationsCount,
      succeededKeys: [],
      pendingKeys: [siteKey],
      dryRunSnapshots: {
        [siteKey]: { exists: true, updatedAtMs: 1_700_000_000_000, hasUpdatedAtField: true },
      },
      reconciledDocStates: {},
      updatedAt: new Date().toISOString(),
    };

    const mismatchScope = evaluateRestoreResumability({
      checkpoint: { ...validCheckpoint, restoreScope: 'full_cms' },
      verifiedChecksum: 'site-only-hash-1',
      report,
      dryRunSnapshots: validCheckpoint.dryRunSnapshots,
    });
    assert(!mismatchScope.canResume, 'mismatched restoreScope blocks resume');

    const mismatchHash = evaluateRestoreResumability({
      checkpoint: validCheckpoint,
      verifiedChecksum: 'site-only-hash-2',
      report,
      dryRunSnapshots: validCheckpoint.dryRunSnapshots,
    });
    assert(!mismatchHash.canResume, 'mismatched checksum blocks resume');

    const exactMatch = evaluateRestoreResumability({
      checkpoint: validCheckpoint,
      verifiedChecksum: 'site-only-hash-1',
      report,
      dryRunSnapshots: validCheckpoint.dryRunSnapshots,
    });
    assert(
      exactMatch.canResume && exactMatch.pendingCount === 1 && exactMatch.completedCount === 0,
      'exact site_data_only step-0 checkpoint resumes cleanly'
    );
  });

  await test('FIREBASE CONFIG (Default & Staging Override Separation): No-override preserves production, complete staging resolves to (default), partial/mixed overrides fail safely', async () => {
    const noOverride = resolveFirebaseConfig({});
    assert(noOverride.source === 'default_applet_config', 'no override uses default_applet_config');
    assert(
      noOverride.projectId === 'plasma-tribute-kf6jr' &&
        noOverride.projectId === defaultAppletConfig.projectId,
      'no override preserves production projectId verbatim'
    );
    assert(
      noOverride.firestoreDatabaseId ===
        'ai-studio-aaravadhikarigra-2b4204ab-333c-4d9e-9800-a5c113596360' &&
        noOverride.firestoreDatabaseId === defaultAppletConfig.firestoreDatabaseId,
      'no override preserves production firestoreDatabaseId verbatim'
    );
    assert(
      resolvedFirebaseConfig.projectId === defaultAppletConfig.projectId &&
        resolvedFirebaseConfig.firestoreDatabaseId === defaultAppletConfig.firestoreDatabaseId,
      'runtime resolvedFirebaseConfig defaults cleanly to production config'
    );

    const stagingFull = resolveFirebaseConfig({
      VITE_FIREBASE_API_KEY: 'AIzaSyStagingTestKey1234567890',
      VITE_FIREBASE_AUTH_DOMAIN: 'rishi-portfolio-staging.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'rishi-portfolio-staging',
      VITE_FIREBASE_STORAGE_BUCKET: 'rishi-portfolio-staging.firebasestorage.app',
      VITE_FIREBASE_MESSAGING_SENDER_ID: '998877665544',
      VITE_FIREBASE_APP_ID: '1:998877665544:web:abcdef1234567890',
      VITE_FIREBASE_DATABASE_ID: '(default)',
      VITE_FIREBASE_MEASUREMENT_ID: 'G-STAGING01',
    });
    assert(stagingFull.source === 'env_override', 'staging override marks source=env_override');
    assert(stagingFull.projectId === 'rishi-portfolio-staging', 'staging projectId resolved');
    assert(stagingFull.firestoreDatabaseId === '(default)', 'staging databaseId explicitly supports (default)');
    assert(stagingFull.storageBucket === 'rishi-portfolio-staging.firebasestorage.app', 'staging storageBucket resolved');
    assert(stagingFull.measurementId === 'G-STAGING01', 'staging measurementId resolved');
    assert(stagingFull.recaptchaSiteKey === '', 'override mode never inherits production recaptchaSiteKey');

    // Omitting VITE_FIREBASE_DATABASE_ID in override mode must resolve to (default), never production named DB
    const stagingImplicitDefaultDb = resolveFirebaseConfig({
      VITE_FIREBASE_API_KEY: 'AIzaSyStagingTestKey1234567890',
      VITE_FIREBASE_AUTH_DOMAIN: 'rishi-portfolio-staging.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'rishi-portfolio-staging',
      VITE_FIREBASE_APP_ID: '1:998877665544:web:abcdef1234567890',
    });
    assert(
      stagingImplicitDefaultDb.firestoreDatabaseId === '(default)',
      'omitted databaseId in override mode defaults to (default), never production named DB'
    );
    assert(
      stagingImplicitDefaultDb.storageBucket === '' &&
        stagingImplicitDefaultDb.messagingSenderId === '' &&
        stagingImplicitDefaultDb.measurementId === '',
      'omitted optional staging fields stay empty and never mix with production values'
    );

    const expectResolverError = (envObj: Record<string, unknown>, label: string) => {
      let threw = false;
      try {
        resolveFirebaseConfig(envObj);
      } catch {
        threw = true;
      }
      assert(threw, `${label} must fail safely`);
    };

    expectResolverError({ VITE_FIREBASE_PROJECT_ID: 'rishi-portfolio-staging' }, 'projectId-only partial override');
    expectResolverError({ VITE_FIREBASE_DATABASE_ID: '(default)' }, 'databaseId-only partial override');
    expectResolverError(
      {
        VITE_FIREBASE_API_KEY: 'AIzaSyStagingTestKey1234567890',
        VITE_FIREBASE_AUTH_DOMAIN: 'https://rishi-portfolio-staging.firebaseapp.com',
        VITE_FIREBASE_PROJECT_ID: 'rishi-portfolio-staging',
        VITE_FIREBASE_APP_ID: '1:998877665544:web:abcdef1234567890',
      },
      'authDomain containing URL scheme'
    );
    expectResolverError(
      {
        VITE_FIREBASE_API_KEY: 'AIzaSyStagingTestKey1234567890',
        VITE_FIREBASE_AUTH_DOMAIN: 'rishi-portfolio-staging.firebaseapp.com',
        VITE_FIREBASE_PROJECT_ID: 'rishi-portfolio-staging',
        VITE_FIREBASE_APP_ID: '1:998877665544:web:abcdef1234567890',
        VITE_FIREBASE_DATABASE_ID: 'default',
      },
      'unparenthesized "default" databaseId typo'
    );
    expectResolverError(
      {
        VITE_FIREBASE_API_KEY: defaultAppletConfig.apiKey,
        VITE_FIREBASE_AUTH_DOMAIN: 'rishi-portfolio-staging.firebaseapp.com',
        VITE_FIREBASE_PROJECT_ID: 'rishi-portfolio-staging',
        VITE_FIREBASE_APP_ID: '1:998877665544:web:abcdef1234567890',
        VITE_FIREBASE_DATABASE_ID: '(default)',
      },
      'mixing staging projectId with production apiKey'
    );
    expectResolverError(
      {
        VITE_FIREBASE_API_KEY: 'AIzaSyStagingTestKey1234567890',
        VITE_FIREBASE_AUTH_DOMAIN: 'rishi-portfolio-staging.firebaseapp.com',
        VITE_FIREBASE_PROJECT_ID: 'rishi-portfolio-staging',
        VITE_FIREBASE_APP_ID: '1:998877665544:web:abcdef1234567890',
        VITE_FIREBASE_DATABASE_ID: defaultAppletConfig.firestoreDatabaseId,
      },
      'mixing staging projectId with production firestoreDatabaseId'
    );
  });

  await test('APP CHECK CONFIG (Enterprise Provider & Localhost Debug Guard): Staging site key activates Enterprise provider and strips debug tokens off non-loopback hosts', async () => {
    const previewCfg = resolveAppCheckConfig(
      {
        VITE_RECAPTCHA_SITE_KEY: '6LcStagingEnterpriseSiteKey123',
        VITE_APPCHECK_DEBUG_TOKEN: 'true',
      },
      'rishi-portfolio-git-new-branch.vercel.app',
      ''
    );
    assert(
      previewCfg.siteKey === '6LcStagingEnterpriseSiteKey123' &&
        previewCfg.provider === 'enterprise' &&
        previewCfg.debugToken === undefined &&
        !previewCfg.isLocalDevHost,
      'Vercel preview host defaults to enterprise provider and strips debug token'
    );

    const localCfg = resolveAppCheckConfig(
      {
        VITE_RECAPTCHA_SITE_KEY: '6LcStagingEnterpriseSiteKey123',
        VITE_APPCHECK_PROVIDER: 'enterprise',
        VITE_APPCHECK_DEBUG_TOKEN: 'true',
      },
      'localhost',
      ''
    );
    assert(
      localCfg.isLocalDevHost && localCfg.debugToken === true && localCfg.provider === 'enterprise',
      'localhost preserves debug token opt-in for local App Check testing'
    );
  });

  await test('CONTACT FORM (Honeypot, Throttle & Sanitization): Non-semantic honeypot prevents profile autofill heuristics while catching bots', async () => {
    const lowerName = CONTACT_HONEYPOT_FIELD_NAME.toLowerCase();
    for (const badToken of ['website', 'company', 'url', 'email', 'phone', 'name', 'address']) {
      assert(!lowerName.includes(badToken), `honeypot field name must not include "${badToken}"`);
    }
    assert(!isHoneypotTriggered(''), 'empty honeypot does not trigger');
    assert(!isHoneypotTriggered('   \t\n '), 'whitespace-only honeypot does not trigger');
    assert(isHoneypotTriggered('https://spam.example'), 'bot-filled honeypot triggers rejection');

    assert(
      sanitizePlainText('  Hello\u0000\u0007\nWorld  ', 50) === 'Hello\nWorld',
      'sanitizePlainText strips control bytes while keeping newlines'
    );

    const now = 1_700_000_000_000;
    assert(checkContactThrottle(now, []).allowed, 'first submission allowed');
    assert(!checkContactThrottle(now, [now - 5_000]).allowed, 'rapid submission within 45s blocked');
    assert(
      !checkContactThrottle(now, [
        now - 100_000,
        now - 200_000,
        now - 300_000,
        now - 400_000,
        now - 500_000,
      ]).allowed,
      'hourly cap of 5 submissions enforced'
    );
  });

  await test('CONTACT FORM (Error Sanitization): Raw Firestore JSON errors never leak paths or authInfo to visitors', async () => {
    const rawPermJson = JSON.stringify({
      error: 'Missing or insufficient permissions.',
      authInfo: { isSignedIn: false, emailVerified: false, isAnonymous: false },
      operationType: 'create',
      path: 'contact_messages/msg-secret-123',
    });
    const permMsg = getSafeContactErrorMessage(new Error(rawPermJson));
    assert(!permMsg.includes('{') && !permMsg.includes('contact_messages') && !permMsg.includes('authInfo'), 'permission error strips JSON/path/authInfo');
    assert(permMsg.toLowerCase().includes('temporarily unable'), 'permission error displays clear user message');

    const netMsg = getSafeContactErrorMessage({ code: 'unavailable', message: 'client is offline' });
    assert(netMsg.toLowerCase().includes('internet connection'), 'unavailable maps to network message');

    const quotaMsg = getSafeContactErrorMessage({ code: 'resource-exhausted', message: 'Quota exceeded' });
    assert(quotaMsg.toLowerCase().includes('temporarily busy'), 'quota error maps to friendly message');

    const unknownMsg = getSafeContactErrorMessage(new Error('Internal stack trace at /projects/plasma-tribute-kf6jr'));
    assert(!unknownMsg.includes('plasma-tribute-kf6jr') && !unknownMsg.includes('stack trace'), 'unknown error never leaks internals');

    const valMsg = getSafeContactErrorMessage(new ContactValidationError('Please enter a valid email address.'));
    assert(valMsg === 'Please enter a valid email address.', 'validation error displays cleanly');
  });

  await test('CONTACT FORM (Payload Validation & Safe Listener Error Reporting): submitContactInquiry validates schema and reportSnapshotListenerError avoids uncaught crashes', async () => {
    const writes: { colName: string; docId: string; data: Record<string, unknown> }[] = [];
    await submitContactInquiry(
      {
        senderName: '  Aarav\u0000 Shrestha  ',
        senderEmail: 'aarav@example.com',
        inquiryType: 'General Professional Message',
        subject: 'Design Collaboration',
        message: 'Hello, would like to collaborate on a branding system.',
      },
      {
        writeDoc: async (colName, docId, data) => {
          writes.push({ colName, docId, data });
        },
        getTimestamp: () => 'SERVER_TIMESTAMP',
      }
    );
    assert(writes.length === 1 && writes[0].colName === COLLECTIONS.messages, 'writes to contact_messages');
    const saved = writes[0].data;
    assert(
      saved.id === writes[0].docId &&
        /^[a-zA-Z0-9_-]{1,128}$/.test(String(saved.id)) &&
        saved.senderName === 'Aarav Shrestha' &&
        saved.senderEmail === 'aarav@example.com' &&
        saved.isRead === false &&
        saved.createdAt === 'SERVER_TIMESTAMP' &&
        saved.updatedAt === 'SERVER_TIMESTAMP' &&
        Object.keys(saved).length === 9,
      'payload strictly matches firestore.rules contact_messages schema'
    );

    const expectContactReject = async (bad: Parameters<typeof submitContactInquiry>[0], label: string) => {
      let rejected = false;
      const before = writes.length;
      try {
        await submitContactInquiry(bad, {
          writeDoc: async (colName, docId, data) => {
            writes.push({ colName, docId, data });
          },
        });
      } catch (err) {
        rejected = err instanceof ContactValidationError;
      }
      assert(rejected && writes.length === before, `${label} rejects before Firestore write`);
    };

    await expectContactReject(
      { senderName: '', senderEmail: 'a@b.com', inquiryType: 'General', subject: 'Hi', message: 'Hello world' },
      'empty senderName'
    );
    await expectContactReject(
      { senderName: 'User', senderEmail: 'not-an-email', inquiryType: 'General', subject: 'Hi', message: 'Hello world' },
      'invalid senderEmail'
    );
    await expectContactReject(
      { senderName: 'User', senderEmail: 'a@b.com', inquiryType: 'General', subject: '', message: 'Hello world' },
      'empty subject'
    );
    await expectContactReject(
      { senderName: 'User', senderEmail: 'a@b.com', inquiryType: 'General', subject: 'Hi', message: 'Hey' },
      'message shorter than 5 chars'
    );

    const origWarn = console.warn;
    const origError = console.error;
    let errLogCount = 0;
    console.warn = () => {};
    console.error = () => {
      errLogCount++;
    };
    try {
      const transientOk = reportSnapshotListenerError(
        { code: 'unavailable', message: 'offline' },
        OperationType.LIST,
        COLLECTIONS.articles
      );
      assert(transientOk === true, 'transient offline listener error returns true cleanly');

      const permOk = reportSnapshotListenerError(
        { code: 'permission-denied', message: 'Missing or insufficient permissions.' },
        OperationType.LIST,
        COLLECTIONS.mcqs
      );
      assert(permOk === false && errLogCount === 1, 'permission-denied logs developer diagnostic without throwing uncaught from observer');
    } finally {
      console.warn = origWarn;
      console.error = origError;
    }
  });

  console.log(`\nALL BACKUP SECURITY TESTS PASSED: ${passed}/${total}`);
  return { passed, total };
}

void runBackupSecurityTestSuite().catch((err) => {
  console.error(err);
  throw err;
});
