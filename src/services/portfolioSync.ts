import {
  FieldValue,
  Timestamp,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  BEHANCE_RISHI_PROJECTS,
  DEFAULT_SITE_DATA,
  PortfolioProject,
  PortfolioSiteData,
} from '../data/siteData';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  getMediaFromIndexedDb,
  persistMediaEntryEverywhere,
  preloadAllIndexedDbMedia,
  seedLocalSmallMediaCache,
} from './mediaStorage';
import {
  DANGEROUS_OBJECT_KEYS,
  INTERNAL_DOC_META_KEYS,
  MAX_PERSISTED_URL_LENGTH,
  MEDIA_ID_FORMAT_RE,
  SAFE_FIRESTORE_DOC_BYTES,
  computeMediaId,
  isPlainRecord,
  measureFirestoreDocUtf8Bytes,
  stripSensitiveAndInternalFields,
} from '../utils/backupValidation';
import { getSafeResourceDataUrl } from '../utils/resourceDownload';

export { computeMediaId };

export const PORTFOLIO_SITE_COLLECTION = 'portfolio_site';
export const PORTFOLIO_SITE_DOC_ID = 'main';
export const PORTFOLIO_MEDIA_COLLECTION = 'portfolio_media';
export const MEDIA_PREFIX = 'media://';
const MAX_MEDIA_DATA_URL_LENGTH = 890000;
const FIRESTORE_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const pendingMediaFetches = new Map<string, Promise<string | null>>();
const pendingMediaWrites = new Map<string, Promise<string>>();

export interface FirestoreDocSnapshotLike {
  exists: () => boolean;
  data: () => Record<string, unknown> | undefined;
}

export interface FirestoreTransactionOps {
  getDoc: (colName: string, docId: string) => Promise<FirestoreDocSnapshotLike>;
  setDoc: (colName: string, docId: string, data: Record<string, unknown>) => void;
  updateDoc: (colName: string, docId: string, data: Record<string, unknown>) => void;
}

export type FirestoreWritePrecondition = (
  liveSnap: FirestoreDocSnapshotLike,
  docPath: string
) => void;

export interface FirestoreWriteSdkOps {
  getDoc: (colName: string, docId: string) => Promise<FirestoreDocSnapshotLike>;
  setDoc: (colName: string, docId: string, data: Record<string, unknown>) => Promise<void>;
  updateDoc: (colName: string, docId: string, data: Record<string, unknown>) => Promise<void>;
  runTransaction: <T>(fn: (tx: FirestoreTransactionOps) => Promise<T>) => Promise<T>;
  serverTimestamp: () => unknown;
}

export const defaultFirestoreWriteSdkOps: FirestoreWriteSdkOps = {
  getDoc: async (colName, docId) => {
    const snap = await runTransaction(db, async (fbTx) =>
      fbTx.get(doc(db, colName, docId))
    );
    return {
      exists: () => snap.exists(),
      data: () => snap.data() as Record<string, unknown> | undefined,
    };
  },
  setDoc: async (colName, docId, data) => {
    await setDoc(doc(db, colName, docId), data);
  },
  updateDoc: async (colName, docId, data) => {
    await updateDoc(doc(db, colName, docId), data);
  },
  runTransaction: async <T>(fn: (tx: FirestoreTransactionOps) => Promise<T>): Promise<T> =>
    runTransaction(db, async (fbTx) => {
      const txOps: FirestoreTransactionOps = {
        getDoc: async (colName, docId) => {
          const snap = await fbTx.get(doc(db, colName, docId));
          return {
            exists: () => snap.exists(),
            data: () => snap.data() as Record<string, unknown> | undefined,
          };
        },
        setDoc: (colName, docId, data) => {
          fbTx.set(doc(db, colName, docId), data);
        },
        updateDoc: (colName, docId, data) => {
          fbTx.update(doc(db, colName, docId), data);
        },
      };
      return fn(txOps);
    }),
  serverTimestamp: () => serverTimestamp(),
};

/**
 * Runs async tasks with a strict upper bound on simultaneous in-flight promises,
 * preserving result ordering and surfacing the first failure without leaking unhandled rejections.
 */
export async function runWithConcurrencyLimit<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const concurrency = Math.max(1, Math.min(items.length, Math.floor(limit) || 1));
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  let firstError: unknown = null;
  let hasFailed = false;

  const runner = async () => {
    while (!hasFailed) {
      const current = nextIndex++;
      if (current >= items.length) return;
      try {
        results[current] = await worker(items[current], current);
      } catch (err) {
        if (!hasFailed) {
          hasFailed = true;
          firstError = err;
        }
        return;
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => runner()));
  if (hasFailed) {
    throw firstError;
  }
  return results;
}

export function seedMediaCacheFromStorage(mediaCache: Map<string, string>): void {
  seedLocalSmallMediaCache(mediaCache);
}

export async function warmMediaCacheFromIndexedDb(mediaCache: Map<string, string>): Promise<number> {
  return preloadAllIndexedDbMedia(mediaCache);
}

export interface StoredPortfolioSiteDoc extends PortfolioSiteData {
  schemaVersion: number;
  ownerUid: string;
  createdAt?: Timestamp | FieldValue;
  updatedAt?: Timestamp | FieldValue;
}

const LEGACY_SAMPLE_PROJECT_IDS = new Set([
  'proj-brand-identity',
  'proj-social-campaign',
  'proj-brochure-print',
  'proj-infographics-viz',
]);

function isUntouchedLegacySamples(projects: PortfolioProject[]): boolean {
  return (
    projects.length === 4 &&
    projects.every((p) => LEGACY_SAMPLE_PROJECT_IDS.has(p.id))
  );
}

function extractMimeType(dataUrl: string): string {
  const match = /^data:([^;,]+)[;,]/.exec(dataUrl);
  return (match?.[1] || 'application/octet-stream').slice(0, 100);
}

function clampString(val: string | undefined | null, maxLen: number): string {
  if (!val) return '';
  return String(val).slice(0, maxLen);
}

function assertUrlWithinLimit(
  val: string | undefined | null,
  fieldLabel: string,
  maxLen = MAX_PERSISTED_URL_LENGTH
): string {
  if (!val) return '';
  const str = String(val);
  if (str.length > maxLen) {
    throw new Error(
      `${fieldLabel} exceeds Firestore's ${maxLen}-character URL/reference limit (${str.length} chars) and cannot be persisted safely.`
    );
  }
  return str;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      const result: Record<string, unknown> = {};
      for (const k of Object.getOwnPropertyNames(value)) {
        if (DANGEROUS_OBJECT_KEYS.has(k)) continue;
        const v = (value as Record<string, unknown>)[k];
        if (v !== undefined) {
          result[k] = stripUndefinedDeep(v);
        }
      }
      return result as T;
    }
  }
  return value;
}

export function normalizeSiteData(rawInput: Partial<PortfolioSiteData>): PortfolioSiteData {
  const safeRawInput = isPlainRecord(rawInput)
    ? (stripSensitiveAndInternalFields(
        rawInput,
        INTERNAL_DOC_META_KEYS
      ) as Partial<PortfolioSiteData>)
    : ({} as Partial<PortfolioSiteData>);
  const raw = safeRawInput;

  const rawSocials = isPlainRecord(raw.socials) ? raw.socials : {};
  const mergedSocials = { ...DEFAULT_SITE_DATA.socials, ...rawSocials };
  if (!mergedSocials.behance) {
    mergedSocials.behance = DEFAULT_SITE_DATA.socials.behance;
  }
  if (!mergedSocials.youtube) {
    mergedSocials.youtube = DEFAULT_SITE_DATA.socials.youtube;
  }

  const rawProjects = Array.isArray(raw.projects)
    ? raw.projects.filter(isPlainRecord) as unknown as PortfolioProject[]
    : DEFAULT_SITE_DATA.projects;
  const resolvedProjects = isUntouchedLegacySamples(rawProjects)
    ? BEHANCE_RISHI_PROJECTS
    : rawProjects;

  const rawTheme = isPlainRecord(raw.theme)
    ? (raw.theme as Partial<PortfolioSiteData['theme']>)
    : ({} as Partial<PortfolioSiteData['theme']>);
  const isLegacyPresetColors =
    (!rawTheme.primaryColor || rawTheme.primaryColor === '#101C32') &&
    (!rawTheme.accentColor || rawTheme.accentColor === '#2864D8');

  const resolvedTheme = {
    ...DEFAULT_SITE_DATA.theme,
    ...rawTheme,
    ...(isLegacyPresetColors
      ? {
          primaryColor: DEFAULT_SITE_DATA.theme.primaryColor,
          accentColor: DEFAULT_SITE_DATA.theme.accentColor,
          softSurfaceColor: DEFAULT_SITE_DATA.theme.softSurfaceColor,
        }
      : {}),
  };

  const legacyHeroBadge =
    !raw.heroBadge || raw.heroBadge === 'Creativity. Knowledge. Growth.'
      ? DEFAULT_SITE_DATA.heroBadge
      : raw.heroBadge;

  const legacyHeroIntro =
    !raw.heroIntro ||
    raw.heroIntro ===
      "I'm Rishi Ram Thapa — a Graphic Designer and Finance Learner with a passion for creativity, knowledge, banking and public service." ||
    raw.heroIntro ===
      "I'm Rishi Ram Thapa — a Graphic Designer and Loksewa Aspirant, passionate about creativity, knowledge and meaningful impact."
      ? DEFAULT_SITE_DATA.heroIntro
      : raw.heroIntro;

  const rawSkillIds = Array.isArray(raw.skills)
    ? raw.skills.filter(isPlainRecord).map((s) => String(s.id || ''))
    : [];
  const isLegacySkillsDefault =
    rawSkillIds.length === 8 &&
    ['ps', 'ai', 'pr', 'ae', 'fg', 'cv', 'cd', 'ms'].every((id) =>
      rawSkillIds.includes(id)
    );

  const rawInitiative: Partial<PortfolioSiteData['initiative']> = isPlainRecord(raw.initiative)
    ? (raw.initiative as Partial<PortfolioSiteData['initiative']>)
    : {};
  const mergedInitiative = {
    ...DEFAULT_SITE_DATA.initiative,
    ...rawInitiative,
    pillars: Array.isArray(rawInitiative.pillars)
      ? rawInitiative.pillars.filter(isPlainRecord).map((p: Record<string, unknown>) => ({
          title: typeof p.title === 'string' ? p.title : '',
          detail: typeof p.detail === 'string' ? p.detail : '',
        }))
      : DEFAULT_SITE_DATA.initiative.pillars,
  };

  const rawCustomPages = Array.isArray(raw.customPages)
    ? raw.customPages
        .filter(isPlainRecord)
        .map((pg) => ({
          ...pg,
          blocks: Array.isArray(pg.blocks) ? pg.blocks.filter(isPlainRecord) : [],
        }))
    : DEFAULT_SITE_DATA.customPages;

  return {
    ...DEFAULT_SITE_DATA,
    ...raw,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : DEFAULT_SITE_DATA.name,
    heroBadge: legacyHeroBadge,
    heroIntro: legacyHeroIntro,
    theme: resolvedTheme,
    sectionVisibility: {
      ...DEFAULT_SITE_DATA.sectionVisibility,
      ...(isPlainRecord(raw.sectionVisibility) ? raw.sectionVisibility : {}),
    },
    about: {
      ...DEFAULT_SITE_DATA.about,
      ...(isPlainRecord(raw.about) ? raw.about : {}),
    },
    initiative: mergedInitiative as PortfolioSiteData['initiative'],
    socials: mergedSocials,
    highlights: Array.isArray(raw.highlights)
      ? (raw.highlights.filter(isPlainRecord) as unknown as PortfolioSiteData['highlights'])
      : DEFAULT_SITE_DATA.highlights,
    projects: resolvedProjects,
    services: Array.isArray(raw.services)
      ? (raw.services.filter(isPlainRecord) as unknown as PortfolioSiteData['services'])
      : DEFAULT_SITE_DATA.services,
    learningTracks: Array.isArray(raw.learningTracks)
      ? (raw.learningTracks.filter(isPlainRecord) as unknown as PortfolioSiteData['learningTracks'])
      : DEFAULT_SITE_DATA.learningTracks,
    articles: Array.isArray(raw.articles)
      ? (raw.articles.filter(isPlainRecord) as unknown as PortfolioSiteData['articles'])
      : DEFAULT_SITE_DATA.articles,
    skills:
      !Array.isArray(raw.skills) || isLegacySkillsDefault
        ? DEFAULT_SITE_DATA.skills
        : (raw.skills.filter(isPlainRecord) as unknown as PortfolioSiteData['skills']),
    customPages: rawCustomPages as unknown as PortfolioSiteData['customPages'],
    uploadedFiles: Array.isArray(raw.uploadedFiles)
      ? (raw.uploadedFiles.filter(isPlainRecord) as unknown as PortfolioSiteData['uploadedFiles'])
      : DEFAULT_SITE_DATA.uploadedFiles,
  };
}

export async function ensureMediaStored(
  dataUrl: string,
  ownerUid: string,
  mediaCache: Map<string, string>,
  sdkOps: FirestoreWriteSdkOps = defaultFirestoreWriteSdkOps
): Promise<string> {
  const trimmed = typeof dataUrl === 'string' ? dataUrl.trim() : '';
  if (!trimmed.toLowerCase().startsWith('data:')) {
    return dataUrl;
  }

  if (!ownerUid || !FIRESTORE_DOC_ID_RE.test(ownerUid)) {
    throw new Error('Invalid ownerUid when persisting media asset.');
  }

  const safeDataUrl = getSafeResourceDataUrl(trimmed, { allowOfficeDocuments: true });
  if (!safeDataUrl) {
    throw new Error(
      'Unsupported or malformed embedded file data. Only verified PDF, TXT, DOC, DOCX, PNG, JPEG, or WebP files can be stored.'
    );
  }

  if (safeDataUrl.length < 10 || safeDataUrl.length > MAX_MEDIA_DATA_URL_LENGTH) {
    throw new Error(
      'File or image is too large for cloud sync (max ~650 KB binary). Please compress or choose a smaller file.'
    );
  }

  const normalizedDataUrl = safeDataUrl;
  const mediaId = computeMediaId(normalizedDataUrl);
  const refUri = `${MEDIA_PREFIX}${mediaId}`;
  const mimeType = extractMimeType(normalizedDataUrl);
  if (mimeType.length < 3 || mimeType.length > 100) {
    throw new Error(`Invalid MIME type "${mimeType}" for media asset "${mediaId}".`);
  }

  const inflightKey = `${sdkOps === defaultFirestoreWriteSdkOps ? 'default' : 'custom'}:${ownerUid}:${mediaId}`;
  const existingWrite = pendingMediaWrites.get(inflightKey);
  if (existingWrite) {
    return existingWrite;
  }

  const mediaPath = `${PORTFOLIO_MEDIA_COLLECTION}/${mediaId}`;
  const writePromise = (async (): Promise<string> => {
    try {
      // Never treat local mediaCache as proof of remote Firestore persistence;
      // verify or create the remote portfolio_media doc atomically in a transaction.
      await sdkOps.runTransaction(async (tx) => {
        const existingSnap = await tx.getDoc(PORTFOLIO_MEDIA_COLLECTION, mediaId);
        if (existingSnap.exists()) {
          const existingData = existingSnap.data();
          if (
            existingData?.mediaId !== mediaId ||
            existingData?.dataUrl !== normalizedDataUrl
          ) {
            throw new Error(
              `Existing Firestore media doc "${mediaId}" has conflicting content and cannot be overwritten silently.`
            );
          }
          return;
        }
        tx.setDoc(PORTFOLIO_MEDIA_COLLECTION, mediaId, {
          mediaId,
          ownerUid,
          mimeType,
          dataUrl: normalizedDataUrl,
          createdAt: sdkOps.serverTimestamp(),
          updatedAt: sdkOps.serverTimestamp(),
        });
      });

      mediaCache.set(mediaId, normalizedDataUrl);
      persistMediaEntryEverywhere(mediaId, normalizedDataUrl);
      return refUri;
    } catch (error) {
      if (sdkOps === defaultFirestoreWriteSdkOps) {
        handleFirestoreError(error, OperationType.WRITE, mediaPath);
      }
      throw error;
    } finally {
      pendingMediaWrites.delete(inflightKey);
    }
  })();

  pendingMediaWrites.set(inflightKey, writePromise);
  return writePromise;
}

/**
 * Explicitly persists or verifies a backup media asset directly against Firestore
 * without trusting local mediaCache. Rejects any mediaId / content-hash mismatch
 * or conflicting remote document, and updates mediaCache only after Firestore persistence succeeds.
 */
export async function restoreMediaAssetToFirestore(
  mediaId: string,
  dataUrl: string,
  ownerUid: string,
  mediaCache: Map<string, string>,
  sdkOps: FirestoreWriteSdkOps = defaultFirestoreWriteSdkOps
): Promise<string> {
  if (
    typeof mediaId !== 'string' ||
    !FIRESTORE_DOC_ID_RE.test(mediaId) ||
    !MEDIA_ID_FORMAT_RE.test(mediaId)
  ) {
    throw new Error(`Invalid backup media ID "${String(mediaId)}" — expected canonical hash ID format.`);
  }
  if (typeof ownerUid !== 'string' || !FIRESTORE_DOC_ID_RE.test(ownerUid)) {
    throw new Error('Invalid ownerUid for media restore.');
  }

  const trimmed = typeof dataUrl === 'string' ? dataUrl.trim() : '';
  const safeDataUrl = getSafeResourceDataUrl(trimmed, { allowOfficeDocuments: true });
  if (!safeDataUrl) {
    throw new Error(
      `Media asset "${mediaId}" failed MIME, Base64, or decoded file signature verification.`
    );
  }
  if (safeDataUrl.length < 10 || safeDataUrl.length > MAX_MEDIA_DATA_URL_LENGTH) {
    throw new Error(
      `Media asset "${mediaId}" length (${safeDataUrl.length} chars) is outside Firestore limits.`
    );
  }

  const expectedMediaId = computeMediaId(safeDataUrl);
  if (expectedMediaId !== mediaId) {
    throw new Error(
      `Media ID mismatch: backup key "${mediaId}" does not match content hash "${expectedMediaId}".`
    );
  }

  const mimeType = extractMimeType(safeDataUrl);
  if (mimeType.length < 3 || mimeType.length > 100) {
    throw new Error(`Invalid MIME type "${mimeType}" for media asset "${mediaId}".`);
  }

  const mediaPath = `${PORTFOLIO_MEDIA_COLLECTION}/${mediaId}`;
  try {
    // Always query and create atomically in Firestore; never trust mediaCache as proof of persistence.
    await sdkOps.runTransaction(async (tx) => {
      const existingSnap = await tx.getDoc(PORTFOLIO_MEDIA_COLLECTION, mediaId);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data();
        if (
          existingData?.mediaId !== mediaId ||
          existingData?.dataUrl !== safeDataUrl
        ) {
          throw new Error(
            `Existing Firestore document portfolio_media/${mediaId} does not match backup payload content.`
          );
        }
        return;
      }
      tx.setDoc(PORTFOLIO_MEDIA_COLLECTION, mediaId, {
        mediaId,
        ownerUid,
        mimeType,
        dataUrl: safeDataUrl,
        createdAt: sdkOps.serverTimestamp(),
        updatedAt: sdkOps.serverTimestamp(),
      });
    });

    mediaCache.set(mediaId, safeDataUrl);
    persistMediaEntryEverywhere(mediaId, safeDataUrl);
    return `${MEDIA_PREFIX}${mediaId}`;
  } catch (error) {
    if (sdkOps === defaultFirestoreWriteSdkOps) {
      handleFirestoreError(error, OperationType.WRITE, mediaPath);
    }
    throw error;
  }
}

export async function resolveMediaRef(
  value: string | null,
  mediaCache: Map<string, string>
): Promise<string | null> {
  if (!value || !value.startsWith(MEDIA_PREFIX)) {
    return value;
  }
  const mediaId = value.slice(MEDIA_PREFIX.length);
  if (!mediaId) return null;

  const cached = mediaCache.get(mediaId);
  if (cached) return cached;

  const existingInFlight = pendingMediaFetches.get(mediaId);
  if (existingInFlight) return existingInFlight;

  const mediaPath = `${PORTFOLIO_MEDIA_COLLECTION}/${mediaId}`;
  const promise = (async (): Promise<string | null> => {
    try {
      // Fast local IndexedDB hit before hitting Firestore network
      const idbVal = await getMediaFromIndexedDb(mediaId);
      if (idbVal) {
        mediaCache.set(mediaId, idbVal);
        return idbVal;
      }

      const snap = await getDoc(doc(db, PORTFOLIO_MEDIA_COLLECTION, mediaId));
      if (snap.exists()) {
        const dataUrl = snap.data()?.dataUrl;
        if (typeof dataUrl === 'string') {
          mediaCache.set(mediaId, dataUrl);
          persistMediaEntryEverywhere(mediaId, dataUrl);
          return dataUrl;
        }
      }
      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, mediaPath);
    } finally {
      pendingMediaFetches.delete(mediaId);
    }
  })();

  pendingMediaFetches.set(mediaId, promise);
  return promise;
}

export async function resolvePortraitOnly(
  portraitRef: string | null,
  mediaCache: Map<string, string>
): Promise<string | null> {
  return resolveMediaRef(portraitRef, mediaCache);
}

export function applyCachedMediaRefs(
  siteData: PortfolioSiteData,
  mediaCache: Map<string, string>,
  prevSiteData: PortfolioSiteData | null = null
): PortfolioSiteData {
  const fromCache = (val: string | null): string | null => {
    if (!val) return null;
    if (!val.startsWith(MEDIA_PREFIX)) return val;
    return mediaCache.get(val.slice(MEDIA_PREFIX.length)) || null;
  };
  const strFromCache = (val: string, fallback = ''): string => fromCache(val) || fallback;

  const prevProjectMap = new Map(
    (prevSiteData?.projects || []).map((proj) => [proj.id, proj])
  );
  const prevArticleMap = new Map(
    (prevSiteData?.articles || []).map((art) => [art.id, art])
  );

  return {
    ...siteData,
    portraitDataUrl:
      fromCache(siteData.portraitDataUrl) ?? prevSiteData?.portraitDataUrl ?? null,
    cvDataUrl: fromCache(siteData.cvDataUrl) ?? prevSiteData?.cvDataUrl ?? null,
    initiative: {
      ...siteData.initiative,
      imageUrl: strFromCache(
        siteData.initiative.imageUrl,
        prevSiteData?.initiative?.imageUrl || ''
      ),
    },
    projects: siteData.projects.map((p) => {
      const { galleryImages: rawGallery, ...rest } = p;
      const prevProj = prevProjectMap.get(p.id);
      const cachedGallery = Array.isArray(rawGallery)
        ? rawGallery
            .map((g, gIdx) => strFromCache(g, prevProj?.galleryImages?.[gIdx] || ''))
            .filter(Boolean)
        : [];
      return {
        ...rest,
        imageUrl: strFromCache(p.imageUrl, prevProj?.imageUrl || ''),
        ...(cachedGallery.length > 0 ? { galleryImages: cachedGallery } : {}),
      };
    }),
    articles: siteData.articles.map((a) => {
      const prevArt = prevArticleMap.get(a.id);
      return {
        ...a,
        imageUrl: strFromCache(a.imageUrl, prevArt?.imageUrl || ''),
      };
    }),
    customPages: siteData.customPages.map((page) => ({
      ...page,
      bannerImage: strFromCache(page.bannerImage),
      blocks: page.blocks.map((blk) => ({
        ...blk,
        imageUrl: strFromCache(blk.imageUrl),
      })),
    })),
    uploadedFiles: siteData.uploadedFiles.map((f) => ({
      ...f,
      dataUrl: strFromCache(f.dataUrl),
    })),
  };
}

export async function hydrateCoverImagesOnly(
  siteData: PortfolioSiteData,
  mediaCache: Map<string, string>
): Promise<PortfolioSiteData> {
  const resolveStr = async (val: string) => (await resolveMediaRef(val, mediaCache)) || '';

  const [portraitDataUrl, initiativeImageUrl, projectCovers, articleCovers] = await Promise.all([
    resolveMediaRef(siteData.portraitDataUrl, mediaCache),
    resolveStr(siteData.initiative.imageUrl),
    Promise.all(siteData.projects.map((p) => resolveStr(p.imageUrl))),
    Promise.all(siteData.articles.map((a) => resolveStr(a.imageUrl))),
  ]);

  return {
    ...siteData,
    portraitDataUrl,
    initiative: {
      ...siteData.initiative,
      imageUrl: initiativeImageUrl,
    },
    projects: siteData.projects.map((p, idx) => ({
      ...p,
      imageUrl: projectCovers[idx] || '',
    })),
    articles: siteData.articles.map((a, idx) => ({
      ...a,
      imageUrl: articleCovers[idx] || '',
    })),
  };
}

export async function hydrateVisualMediaOnly(
  siteData: PortfolioSiteData,
  mediaCache: Map<string, string>
): Promise<PortfolioSiteData> {
  const resolveStr = async (val: string) => (await resolveMediaRef(val, mediaCache)) || '';

  const [portraitDataUrl, initiativeImageUrl, projects, articles, customPages] =
    await Promise.all([
      resolveMediaRef(siteData.portraitDataUrl, mediaCache),
      resolveStr(siteData.initiative.imageUrl),
      Promise.all(
        siteData.projects.map(async (p) => {
          const { galleryImages: rawGallery, ...rest } = p;
          const resolvedGallery = Array.isArray(rawGallery)
            ? (await Promise.all(rawGallery.map((g) => resolveStr(g)))).filter(Boolean)
            : [];
          return {
            ...rest,
            imageUrl: await resolveStr(p.imageUrl),
            ...(resolvedGallery.length > 0 ? { galleryImages: resolvedGallery } : {}),
          };
        })
      ),
      Promise.all(
        siteData.articles.map(async (a) => ({
          ...a,
          imageUrl: await resolveStr(a.imageUrl),
        }))
      ),
      Promise.all(
        siteData.customPages.map(async (page) => ({
          ...page,
          bannerImage: await resolveStr(page.bannerImage),
          blocks: await Promise.all(
            page.blocks.map(async (blk) => ({
              ...blk,
              imageUrl: await resolveStr(blk.imageUrl),
            }))
          ),
        }))
      ),
    ]);

  return {
    ...siteData,
    portraitDataUrl,
    initiative: {
      ...siteData.initiative,
      imageUrl: initiativeImageUrl,
    },
    projects,
    articles,
    customPages,
  };
}

export async function hydrateSiteDataMedia(
  siteData: PortfolioSiteData,
  mediaCache: Map<string, string>
): Promise<PortfolioSiteData> {
  const resolveStr = async (val: string) => (await resolveMediaRef(val, mediaCache)) || '';

  const [
    portraitDataUrl,
    cvDataUrl,
    initiativeImageUrl,
    projects,
    articles,
    customPages,
    uploadedFiles,
  ] = await Promise.all([
    resolveMediaRef(siteData.portraitDataUrl, mediaCache),
    resolveMediaRef(siteData.cvDataUrl, mediaCache),
    resolveStr(siteData.initiative.imageUrl),
    Promise.all(
      siteData.projects.map(async (p) => {
        const { galleryImages: rawGallery, ...rest } = p;
        const resolvedGallery = Array.isArray(rawGallery)
          ? (await Promise.all(rawGallery.map((g) => resolveStr(g)))).filter(Boolean)
          : [];
        return {
          ...rest,
          imageUrl: await resolveStr(p.imageUrl),
          ...(resolvedGallery.length > 0 ? { galleryImages: resolvedGallery } : {}),
        };
      })
    ),
    Promise.all(
      siteData.articles.map(async (a) => ({
        ...a,
        imageUrl: await resolveStr(a.imageUrl),
      }))
    ),
    Promise.all(
      siteData.customPages.map(async (page) => ({
        ...page,
        bannerImage: await resolveStr(page.bannerImage),
        blocks: await Promise.all(
          page.blocks.map(async (blk) => ({
            ...blk,
            imageUrl: await resolveStr(blk.imageUrl),
          }))
        ),
      }))
    ),
    Promise.all(
      siteData.uploadedFiles.map(async (f) => ({
        ...f,
        dataUrl: await resolveStr(f.dataUrl),
      }))
    ),
  ]);

  return {
    ...siteData,
    portraitDataUrl,
    cvDataUrl,
    initiative: {
      ...siteData.initiative,
      imageUrl: initiativeImageUrl,
    },
    projects,
    articles,
    customPages,
    uploadedFiles,
  };
}

export async function saveSiteDataToFirestore(
  data: PortfolioSiteData,
  ownerUid: string,
  mediaCache: Map<string, string>,
  options: {
    mediaConcurrency?: number;
    sdkOps?: FirestoreWriteSdkOps;
    precondition?: FirestoreWritePrecondition;
  } = {}
): Promise<void> {
  if (!ownerUid || !FIRESTORE_DOC_ID_RE.test(ownerUid)) {
    throw new Error('Invalid ownerUid when persisting site data.');
  }
  const sdkOps = options.sdkOps ?? defaultFirestoreWriteSdkOps;
  const mediaConcurrency = options.mediaConcurrency ?? 5;

  // Enforce URL length constraints before dispatching any Firestore media writes
  assertUrlWithinLimit(data.initiative?.platformUrl, 'initiative.platformUrl');
  assertUrlWithinLimit(data.socials?.behance, 'socials.behance');
  assertUrlWithinLimit(data.socials?.linkedin, 'socials.linkedin');
  assertUrlWithinLimit(data.socials?.youtube, 'socials.youtube');
  assertUrlWithinLimit(data.socials?.github, 'socials.github');
  data.projects.slice(0, 40).forEach((p, idx) => {
    assertUrlWithinLimit(p.externalUrl, `projects[${idx}].externalUrl`);
  });

  const mediaTasks: {
    rawValue: string;
    fieldLabel: string;
    assign: (storedRef: string) => void;
  }[] = [];

  let storedPortraitUrl: string | null = null;
  if (data.portraitDataUrl) {
    mediaTasks.push({
      rawValue: data.portraitDataUrl,
      fieldLabel: 'portraitDataUrl',
      assign: (ref) => {
        storedPortraitUrl = ref || null;
      },
    });
  }

  let storedCvUrl: string | null = null;
  if (data.cvDataUrl) {
    mediaTasks.push({
      rawValue: data.cvDataUrl,
      fieldLabel: 'cvDataUrl',
      assign: (ref) => {
        storedCvUrl = ref || null;
      },
    });
  }

  let storedInitiativeImageUrl = '';
  if (data.initiative?.imageUrl) {
    mediaTasks.push({
      rawValue: data.initiative.imageUrl,
      fieldLabel: 'initiative.imageUrl',
      assign: (ref) => {
        storedInitiativeImageUrl = ref;
      },
    });
  }

  const projects = data.projects.slice(0, 40).map((p, idx) => {
    const { galleryImages: rawGallery, ...rest } = p;
    const targetGallery = Array.isArray(rawGallery)
      ? rawGallery.slice(0, 12).filter(Boolean)
      : [];
    const storedGallery = new Array<string>(targetGallery.length).fill('');
    const outProject = {
      ...rest,
      imageUrl: '',
      ...(targetGallery.length > 0 ? { galleryImages: storedGallery } : {}),
    };

    if (p.imageUrl) {
      mediaTasks.push({
        rawValue: p.imageUrl,
        fieldLabel: `projects[${idx}].imageUrl`,
        assign: (ref) => {
          outProject.imageUrl = ref;
        },
      });
    }

    targetGallery.forEach((g, gIdx) => {
      mediaTasks.push({
        rawValue: g,
        fieldLabel: `projects[${idx}].galleryImages[${gIdx}]`,
        assign: (ref) => {
          storedGallery[gIdx] = ref;
        },
      });
    });

    return outProject;
  });

  const articles = data.articles.slice(0, 50).map((a, idx) => {
    const outArt = { ...a, imageUrl: '' };
    if (a.imageUrl) {
      mediaTasks.push({
        rawValue: a.imageUrl,
        fieldLabel: `articles[${idx}].imageUrl`,
        assign: (ref) => {
          outArt.imageUrl = ref;
        },
      });
    }
    return outArt;
  });

  const customPages = data.customPages.slice(0, 20).map((page, pIdx) => {
    const blocks = page.blocks.map((blk, bIdx) => {
      const outBlk = { ...blk, imageUrl: '' };
      if (blk.imageUrl) {
        mediaTasks.push({
          rawValue: blk.imageUrl,
          fieldLabel: `customPages[${pIdx}].blocks[${bIdx}].imageUrl`,
          assign: (ref) => {
            outBlk.imageUrl = ref;
          },
        });
      }
      return outBlk;
    });
    const outPage = {
      ...page,
      bannerImage: '',
      blocks,
    };
    if (page.bannerImage) {
      mediaTasks.push({
        rawValue: page.bannerImage,
        fieldLabel: `customPages[${pIdx}].bannerImage`,
        assign: (ref) => {
          outPage.bannerImage = ref;
        },
      });
    }
    return outPage;
  });

  const uploadedFiles = data.uploadedFiles.slice(0, 40).map((f, fIdx) => {
    const outFile = { ...f, dataUrl: '' };
    if (f.dataUrl) {
      mediaTasks.push({
        rawValue: f.dataUrl,
        fieldLabel: `uploadedFiles[${fIdx}].dataUrl`,
        assign: (ref) => {
          outFile.dataUrl = ref;
        },
      });
    }
    return outFile;
  });

  await runWithConcurrencyLimit(mediaTasks, mediaConcurrency, async (task) => {
    const storedRef = await ensureMediaStored(task.rawValue, ownerUid, mediaCache, sdkOps);
    task.assign(assertUrlWithinLimit(storedRef, task.fieldLabel));
  });

  const finalizedProjects = projects.map((p) => {
    if (!p.galleryImages) return p;
    const filteredGallery = p.galleryImages.filter(Boolean);
    if (filteredGallery.length === 0) {
      const { galleryImages: _empty, ...rest } = p;
      return rest;
    }
    return { ...p, galleryImages: filteredGallery };
  });

  const cleanPayload: Omit<StoredPortfolioSiteDoc, 'createdAt' | 'updatedAt'> = {
    schemaVersion: 1,
    ownerUid,
    name: clampString(data.name.trim() || DEFAULT_SITE_DATA.name, 120),
    tagline: clampString(data.tagline, 200),
    heroBadge: clampString(data.heroBadge, 160),
    heroIntro: clampString(data.heroIntro, 600),
    brandStatement: clampString(data.brandStatement, 800),
    footerTagline: clampString(data.footerTagline, 200),
    portraitDataUrl: storedPortraitUrl
      ? assertUrlWithinLimit(storedPortraitUrl, 'portraitDataUrl')
      : null,
    cvFileName: data.cvFileName ? clampString(data.cvFileName, 180) : null,
    cvDataUrl: storedCvUrl ? assertUrlWithinLimit(storedCvUrl, 'cvDataUrl') : null,
    theme: data.theme,
    sectionVisibility: data.sectionVisibility,
    highlights: data.highlights.slice(0, 10),
    projects: finalizedProjects,
    services: data.services.slice(0, 25),
    about: data.about,
    learningTracks: data.learningTracks.slice(0, 15),
    initiative: {
      ...data.initiative,
      imageUrl: assertUrlWithinLimit(storedInitiativeImageUrl, 'initiative.imageUrl'),
    },
    articles,
    skills: data.skills.slice(0, 30),
    customPages,
    uploadedFiles,
    socials: data.socials,
  };

  const sanitizedPayload = stripUndefinedDeep(cleanPayload);
  const docPath = `${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`;
  const estimatedBytes = measureFirestoreDocUtf8Bytes(
    {
      ...sanitizedPayload,
      createdAt: '1970-01-01T00:00:00.000Z',
      updatedAt: '1970-01-01T00:00:00.000Z',
    },
    docPath
  );
  if (estimatedBytes > SAFE_FIRESTORE_DOC_BYTES) {
    throw new Error(
      `Site document size (${estimatedBytes.toLocaleString()} UTF-8 bytes) exceeds Firestore's ${SAFE_FIRESTORE_DOC_BYTES.toLocaleString()}-byte safety limit.`
    );
  }

  try {
    await sdkOps.runTransaction(async (tx) => {
      const existingSnap = await tx.getDoc(PORTFOLIO_SITE_COLLECTION, PORTFOLIO_SITE_DOC_ID);
      options.precondition?.(existingSnap, docPath);
      if (!existingSnap.exists()) {
        tx.setDoc(PORTFOLIO_SITE_COLLECTION, PORTFOLIO_SITE_DOC_ID, {
          ...sanitizedPayload,
          createdAt: sdkOps.serverTimestamp(),
          updatedAt: sdkOps.serverTimestamp(),
        });
      } else {
        const { ownerUid: _omitOwner, ...updatableFields } = sanitizedPayload;
        tx.updateDoc(PORTFOLIO_SITE_COLLECTION, PORTFOLIO_SITE_DOC_ID, {
          ...updatableFields,
          updatedAt: sdkOps.serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (sdkOps === defaultFirestoreWriteSdkOps) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
    throw error;
  }
}
