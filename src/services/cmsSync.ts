import {
  FieldValue,
  Timestamp,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CmsArticle,
  ContactInquiry,
  DEFAULT_CMS_ARTICLES,
  DEFAULT_LOKSEWA_NOTES,
  DEFAULT_NRB_NOTES,
  DEFAULT_STUDY_RESOURCES,
  LoksewaNote,
  McqQuestion,
  NrbNote,
  PublicMcqQuestion,
  StudyResource,
  slugifyText,
  toPublicMcqQuestion,
} from '../data/knowledgeDefaults';
import {
  BEHANCE_RISHI_PROJECTS,
  PortfolioProject,
  PortfolioSiteData,
} from '../data/siteData';
import {
  OperationType,
  db,
  handleFirestoreError,
  reportSnapshotListenerError,
} from '../firebase';
import {
  FirestoreWritePrecondition,
  FirestoreWriteSdkOps,
  defaultFirestoreWriteSdkOps,
  ensureMediaStored,
  resolveMediaRef,
  runWithConcurrencyLimit,
} from './portfolioSync';
import {
  MAX_PERSISTED_URL_LENGTH,
  SAFE_FIRESTORE_DOC_BYTES,
  measureFirestoreDocUtf8Bytes,
} from '../utils/backupValidation';
import { ContactValidationError, sanitizePlainText } from '../utils/securityGuards';
import { seedStarterMcqsOnServer } from './apiClient';
import { getSafeExternalUrl, getSafeHttpsUrl } from '../utils/url';
import { getSafeResourceDataUrl, isUnresolvedMediaRef } from '../utils/resourceDownload';

export interface CmsWriteOptions {
  sdkOps?: FirestoreWriteSdkOps;
  precondition?: FirestoreWritePrecondition;
}

const FIRESTORE_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export const COLLECTIONS = {
  projects: 'projects',
  articles: 'articles',
  loksewa: 'loksewa_notes',
  nrb: 'nrb_notes',
  resources: 'resources',
  mcqs: 'mcqs',
  mcqPublic: 'mcq_public',
  mcqAnswers: 'mcq_answers',
  messages: 'contact_messages',
  adminAuditLogs: 'admin_audit_logs',
} as const;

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
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (v !== undefined) {
          result[k] = stripUndefinedDeep(v);
        }
      }
      return result as T;
    }
  }
  return value;
}

function clamp(val: string | undefined | null, max: number): string {
  return val ? String(val).slice(0, max) : '';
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

function assertFirestoreDocSizeWithinLimit(payload: Record<string, unknown>, docPath: string): void {
  const bytes = measureFirestoreDocUtf8Bytes(
    {
      ...payload,
      createdAt: '1970-01-01T00:00:00.000Z',
      updatedAt: '1970-01-01T00:00:00.000Z',
    },
    docPath
  );
  if (bytes > SAFE_FIRESTORE_DOC_BYTES) {
    throw new Error(
      `Document "${docPath}" (${bytes.toLocaleString()} UTF-8 bytes) exceeds Firestore's ${SAFE_FIRESTORE_DOC_BYTES.toLocaleString()}-byte safety limit.`
    );
  }
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `doc-${Date.now().toString(36)}`;
}

async function commitCmsRecordTransaction(
  colName: string,
  docId: string,
  ownerUid: string,
  payload: Record<string, unknown>,
  options: CmsWriteOptions = {}
): Promise<void> {
  if (!ownerUid || !FIRESTORE_DOC_ID_RE.test(ownerUid)) {
    throw new Error(`Invalid ownerUid when persisting ${colName}/${docId}.`);
  }
  const sdkOps = options.sdkOps ?? defaultFirestoreWriteSdkOps;
  const cleanPayload = stripUndefinedDeep(payload);
  const docPath = `${colName}/${docId}`;
  assertFirestoreDocSizeWithinLimit(cleanPayload, docPath);

  try {
    await sdkOps.runTransaction(async (tx) => {
      const existingSnap = await tx.getDoc(colName, docId);
      options.precondition?.(existingSnap, docPath);
      if (existingSnap.exists()) {
        const { ownerUid: _u, id: _i, ...updatable } = cleanPayload;
        tx.updateDoc(colName, docId, {
          ...updatable,
          updatedAt: sdkOps.serverTimestamp(),
        });
      } else {
        tx.setDoc(colName, docId, {
          ...cleanPayload,
          createdAt: sdkOps.serverTimestamp(),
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

function readCachedMedia(val: string | undefined, mediaCache: Map<string, string>): string {
  if (!val) return '';
  if (!val.startsWith('media://')) return val;
  return mediaCache.get(val.slice('media://'.length)) || '';
}

export interface SnapshotSequenceGuard {
  next: () => number;
  isCurrent: (seq: number) => boolean;
  dispose: () => void;
}

export function createSnapshotSequenceGuard(): SnapshotSequenceGuard {
  let disposed = false;
  let currentSeq = 0;
  return {
    next: () => {
      if (disposed) return -1;
      currentSeq += 1;
      return currentSeq;
    },
    isCurrent: (seq: number) => !disposed && seq === currentSeq,
    dispose: () => {
      disposed = true;
    },
  };
}

export function subscribeProjectsCollection(
  isOwner: boolean,
  mediaCache: Map<string, string>,
  onData: (projects: PortfolioProject[] | null) => void
): () => void {
  const colRef = collection(db, COLLECTIONS.projects);
  const q = isOwner ? colRef : query(colRef, where('featured', 'in', [true, false]));
  const guard = createSnapshotSequenceGuard();

  const unsubscribe = onSnapshot(
    q,
    async (snap) => {
      const seq = guard.next();
      if (!guard.isCurrent(seq)) return;

      try {
        if (snap.empty) {
          onData(null);
          return;
        }
        const rawItems = snap.docs.map((d) => d.data() as PortfolioProject & { sortOrder?: number });
        rawItems.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));

        // Tier 1: Emit immediately with any already-cached / IndexedDB / HTTPS URLs
        const immediate = rawItems.map((p) => ({
          ...p,
          imageUrl: readCachedMedia(p.imageUrl, mediaCache),
          galleryImages: Array.isArray(p.galleryImages)
            ? p.galleryImages.map((g) => readCachedMedia(g, mediaCache)).filter(Boolean)
            : [],
        }));
        onData(immediate);

        // Tier 2: Resolve missing cover images first so cards render without waiting on gallery slides
        const coverUrls = await Promise.all(
          rawItems.map(async (p) => (await resolveMediaRef(p.imageUrl, mediaCache)) || '')
        );
        if (!guard.isCurrent(seq)) return;

        const withCovers = rawItems.map((p, idx) => ({
          ...p,
          imageUrl: coverUrls[idx],
          galleryImages: immediate[idx].galleryImages,
        }));
        onData(withCovers);

        // Tier 3: Resolve remaining gallery images in background
        const hasUnresolvedGallery = rawItems.some(
          (p, idx) =>
            Array.isArray(p.galleryImages) &&
            p.galleryImages.filter(Boolean).length > immediate[idx].galleryImages.length
        );
        if (hasUnresolvedGallery) {
          const galleries = await Promise.all(
            rawItems.map(async (p) =>
              Array.isArray(p.galleryImages)
                ? (
                    await Promise.all(
                      p.galleryImages.map(async (g) => (await resolveMediaRef(g, mediaCache)) || '')
                    )
                  ).filter(Boolean)
                : []
            )
          );
          if (!guard.isCurrent(seq)) return;
          onData(
            withCovers.map((p, idx) => ({
              ...p,
              galleryImages: galleries[idx],
            }))
          );
        }
      } catch (err) {
        reportSnapshotListenerError(err, OperationType.GET, COLLECTIONS.projects);
      }
    },
    (error) => reportSnapshotListenerError(error, OperationType.LIST, COLLECTIONS.projects)
  );

  return () => {
    guard.dispose();
    unsubscribe();
  };
}

export function subscribeArticlesCollection(
  isOwner: boolean,
  mediaCache: Map<string, string>,
  onData: (articles: CmsArticle[] | null) => void
): () => void {
  const colRef = collection(db, COLLECTIONS.articles);
  const q = isOwner ? colRef : query(colRef, where('status', '==', 'published'));
  const guard = createSnapshotSequenceGuard();

  const unsubscribe = onSnapshot(
    q,
    async (snap) => {
      const seq = guard.next();
      if (!guard.isCurrent(seq)) return;

      try {
        if (snap.empty) {
          onData(null);
          return;
        }
        const rawItems = snap.docs.map((d) => d.data() as CmsArticle);
        rawItems.sort((a, b) => (b.publishedDate || '').localeCompare(a.publishedDate || ''));

        // Emit cached/HTTPS thumbnails immediately
        const immediate = rawItems.map((a) => ({
          ...a,
          featuredImage: readCachedMedia(a.featuredImage, mediaCache),
        }));
        onData(immediate);

        if (rawItems.some((a) => a.featuredImage?.startsWith('media://'))) {
          const hydrated = await Promise.all(
            rawItems.map(async (a) => ({
              ...a,
              featuredImage: (await resolveMediaRef(a.featuredImage, mediaCache)) || '',
            }))
          );
          if (!guard.isCurrent(seq)) return;
          onData(hydrated);
        }
      } catch (err) {
        reportSnapshotListenerError(err, OperationType.GET, COLLECTIONS.articles);
      }
    },
    (error) => reportSnapshotListenerError(error, OperationType.LIST, COLLECTIONS.articles)
  );

  return () => {
    guard.dispose();
    unsubscribe();
  };
}

export function subscribeLoksewaCollection(
  isOwner: boolean,
  onData: (notes: LoksewaNote[] | null) => void
): () => void {
  const colRef = collection(db, COLLECTIONS.loksewa);
  const q = isOwner ? colRef : query(colRef, where('status', '==', 'published'));

  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onData(null);
        return;
      }
      const items = snap.docs.map((d) => d.data() as LoksewaNote);
      items.sort((a, b) => (b.publishedDate || '').localeCompare(a.publishedDate || ''));
      onData(items);
    },
    (error) => reportSnapshotListenerError(error, OperationType.LIST, COLLECTIONS.loksewa)
  );
}

export function subscribeNrbCollection(
  isOwner: boolean,
  onData: (notes: NrbNote[] | null) => void
): () => void {
  const colRef = collection(db, COLLECTIONS.nrb);
  const q = isOwner ? colRef : query(colRef, where('status', '==', 'published'));

  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onData(null);
        return;
      }
      const items = snap.docs.map((d) => d.data() as NrbNote);
      items.sort((a, b) => (b.publishedDate || '').localeCompare(a.publishedDate || ''));
      onData(items);
    },
    (error) => reportSnapshotListenerError(error, OperationType.LIST, COLLECTIONS.nrb)
  );
}

export function subscribeResourcesCollection(
  isOwner: boolean,
  mediaCache: Map<string, string>,
  onData: (resources: StudyResource[] | null) => void
): () => void {
  const colRef = collection(db, COLLECTIONS.resources);
  const q = isOwner ? colRef : query(colRef, where('status', '==', 'published'));
  const guard = createSnapshotSequenceGuard();

  const unsubscribe = onSnapshot(
    q,
    async (snap) => {
      const seq = guard.next();
      if (!guard.isCurrent(seq)) return;

      try {
        if (snap.empty) {
          onData(null);
          return;
        }
        const rawItems = snap.docs.map((d) => d.data() as StudyResource);
        const hydrated = await Promise.all(
          rawItems.map(async (r) => ({
            ...r,
            mediaRef: (await resolveMediaRef(r.mediaRef, mediaCache)) || r.mediaRef || '',
          }))
        );
        if (!guard.isCurrent(seq)) return;
        onData(hydrated);
      } catch (err) {
        reportSnapshotListenerError(err, OperationType.GET, COLLECTIONS.resources);
      }
    },
    (error) => reportSnapshotListenerError(error, OperationType.LIST, COLLECTIONS.resources)
  );

  return () => {
    guard.dispose();
    unsubscribe();
  };
}

/**
 * Public visitors subscribe strictly to `mcq_public` (which NEVER contains
 * `correctIndex` or `explanation`). Verified owners subscribe to `mcqs` so
 * the Admin CMS editor has full access to answer keys and explanations.
 */
export function subscribeMcqsCollection(
  isOwner: boolean,
  onData: (mcqs: McqQuestion[] | null) => void,
  onPublicData?: (publicMcqs: PublicMcqQuestion[] | null) => void
): () => void {
  if (isOwner) {
    const colRef = collection(db, COLLECTIONS.mcqs);
    return onSnapshot(
      colRef,
      (snap) => {
        if (snap.empty) {
          onData(null);
          onPublicData?.(null);
          return;
        }
        const items = snap.docs.map((d) => d.data() as McqQuestion);
        onData(items);
        onPublicData?.(items.map((q) => toPublicMcqQuestion(q)));
      },
      (error) => reportSnapshotListenerError(error, OperationType.LIST, COLLECTIONS.mcqs)
    );
  }

  const publicRef = collection(db, COLLECTIONS.mcqPublic);
  const publicQuery = query(publicRef, where('status', '==', 'published'));
  return onSnapshot(
    publicQuery,
    (snap) => {
      if (snap.empty) {
        onData(null);
        onPublicData?.(null);
        return;
      }
      const items = snap.docs.map((d) =>
        toPublicMcqQuestion(d.data() as PublicMcqQuestion)
      );
      onPublicData?.(items);
    },
    (error) => reportSnapshotListenerError(error, OperationType.LIST, COLLECTIONS.mcqPublic)
  );
}

export function subscribeContactMessages(
  isOwner: boolean,
  onData: (messages: ContactInquiry[]) => void
): () => void {
  if (!isOwner) {
    onData([]);
    return () => {};
  }
  const colRef = collection(db, COLLECTIONS.messages);
  return onSnapshot(
    colRef,
    (snap) => {
      const items = snap.docs.map((d) => {
        const raw = d.data() as ContactInquiry & { createdAt?: Timestamp | FieldValue };
        const ts = raw.createdAt instanceof Timestamp ? raw.createdAt.toDate() : null;
        return {
          id: raw.id || d.id,
          senderName: raw.senderName,
          senderEmail: raw.senderEmail,
          subject: raw.subject,
          inquiryType: raw.inquiryType,
          message: raw.message,
          isRead: Boolean(raw.isRead),
          createdAtLabel: ts ? ts.toISOString().slice(0, 10) : 'Recent',
        };
      });
      items.sort((a, b) => Number(a.isRead) - Number(b.isRead));
      onData(items);
    },
    (error) => reportSnapshotListenerError(error, OperationType.LIST, COLLECTIONS.messages)
  );
}

export async function saveProjectRecord(
  project: PortfolioProject,
  ownerUid: string,
  mediaCache: Map<string, string>,
  indexOrder = 0
): Promise<void> {
  const id = sanitizeId(project.id);
  const safeExternalUrl = project.externalUrl?.trim()
    ? assertUrlWithinLimit(getSafeExternalUrl(project.externalUrl), `projects[${id}].externalUrl`)
    : '';
  const storedImage = project.imageUrl
    ? assertUrlWithinLimit(
        await ensureMediaStored(project.imageUrl, ownerUid, mediaCache),
        `projects[${id}].imageUrl`
      )
    : '';
  const galleryInputs = Array.isArray(project.galleryImages)
    ? project.galleryImages.slice(0, 12).filter(Boolean)
    : [];
  const storedGallery = await runWithConcurrencyLimit(
    galleryInputs,
    5,
    async (g, gIdx) =>
      assertUrlWithinLimit(
        await ensureMediaStored(g, ownerUid, mediaCache),
        `projects[${id}].galleryImages[${gIdx}]`
      )
  );

  const payload = stripUndefinedDeep({
    id,
    slug: slugifyText(project.slug || project.title).slice(0, 160),
    ownerUid,
    title: clamp(project.title.trim() || 'Untitled Project', 180),
    category: clamp(project.category || 'Graphic Design', 80),
    shortDescription: clamp(project.shortDescription, 500),
    fullBrief: clamp(project.fullBrief, 4000),
    clientLabel: clamp(project.clientLabel, 120),
    yearLabel: clamp(project.yearLabel, 40),
    deliverables: clamp(project.deliverables, 240),
    tools: (project.tools || []).slice(0, 15).map((t) => clamp(t, 60)),
    imageUrl: storedImage,
    galleryImages: storedGallery,
    thumbnailMode: project.thumbnailMode === 'collage' ? 'collage' : 'single',
    thumbnailRatio:
      project.thumbnailRatio && ['4:3', '6:7', '1:1', '16:9'].includes(project.thumbnailRatio)
        ? project.thumbnailRatio
        : '4:3',
    externalUrl: safeExternalUrl,
    featured: Boolean(project.featured),
    sortOrder: typeof project.sortOrder === 'number' ? project.sortOrder : indexOrder,
  });

  await commitCmsRecordTransaction(
    COLLECTIONS.projects,
    id,
    ownerUid,
    payload as unknown as Record<string, unknown>
  );
}

export async function upsertProjectRecord(
  project: PortfolioProject,
  ownerUid: string,
  mediaCache: Map<string, string>,
  _isExisting: boolean,
  sortOrder = 0,
  options: CmsWriteOptions = {}
): Promise<void> {
  const sdkOps = options.sdkOps ?? defaultFirestoreWriteSdkOps;
  const id = sanitizeId(project.id);
  const safeExternalUrl = project.externalUrl?.trim()
    ? assertUrlWithinLimit(getSafeExternalUrl(project.externalUrl), `projects[${id}].externalUrl`)
    : '';
  const storedImage = project.imageUrl
    ? assertUrlWithinLimit(
        await ensureMediaStored(project.imageUrl, ownerUid, mediaCache, sdkOps),
        `projects[${id}].imageUrl`
      )
    : '';
  const galleryInputs = Array.isArray(project.galleryImages)
    ? project.galleryImages.slice(0, 12).filter(Boolean)
    : [];
  const storedGallery = await runWithConcurrencyLimit(
    galleryInputs,
    5,
    async (g, gIdx) =>
      assertUrlWithinLimit(
        await ensureMediaStored(g, ownerUid, mediaCache, sdkOps),
        `projects[${id}].galleryImages[${gIdx}]`
      )
  );

  const payload = {
    id,
    slug: slugifyText(project.slug || project.title).slice(0, 160),
    ownerUid,
    title: clamp(project.title.trim() || 'Untitled Project', 180),
    category: clamp(project.category || 'Graphic Design', 80),
    shortDescription: clamp(project.shortDescription, 500),
    fullBrief: clamp(project.fullBrief, 4000),
    clientLabel: clamp(project.clientLabel, 120),
    yearLabel: clamp(project.yearLabel, 40),
    deliverables: clamp(project.deliverables, 240),
    tools: (project.tools || []).slice(0, 15).map((t) => clamp(t, 60)),
    imageUrl: storedImage,
    galleryImages: storedGallery,
    thumbnailMode: (project.thumbnailMode === 'collage' ? 'collage' : 'single') as 'single' | 'collage',
    thumbnailRatio: (project.thumbnailRatio &&
    ['4:3', '6:7', '1:1', '16:9'].includes(project.thumbnailRatio)
      ? project.thumbnailRatio
      : '4:3') as '4:3' | '6:7' | '1:1' | '16:9',
    externalUrl: safeExternalUrl,
    featured: Boolean(project.featured),
    sortOrder: typeof project.sortOrder === 'number' ? project.sortOrder : sortOrder,
  };

  await commitCmsRecordTransaction(
    COLLECTIONS.projects,
    id,
    ownerUid,
    payload as unknown as Record<string, unknown>,
    options
  );
}

export async function deleteCollectionDoc(colName: string, docId: string): Promise<void> {
  const id = sanitizeId(docId);
  const path = `${colName}/${id}`;
  try {
    await deleteDoc(doc(db, colName, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertArticleRecord(
  article: CmsArticle,
  ownerUid: string,
  mediaCache: Map<string, string>,
  _isExisting: boolean,
  options: CmsWriteOptions = {}
): Promise<void> {
  const sdkOps = options.sdkOps ?? defaultFirestoreWriteSdkOps;
  const id = sanitizeId(article.id);
  const refs = (article.references || []).slice(0, 20).map((r, rIdx) => ({
    label: clamp(r.label, 140),
    url: r.url?.trim()
      ? assertUrlWithinLimit(getSafeExternalUrl(r.url), `articles[${id}].references[${rIdx}].url`)
      : '',
  }));
  const storedImg = article.featuredImage
    ? assertUrlWithinLimit(
        await ensureMediaStored(article.featuredImage, ownerUid, mediaCache, sdkOps),
        `articles[${id}].featuredImage`
      )
    : '';

  const payload = {
    id,
    slug: slugifyText(article.slug || article.title).slice(0, 180),
    ownerUid,
    section: (article.section === 'knowledge' ? 'knowledge' : 'blog') as 'blog' | 'knowledge',
    title: clamp(article.title.trim() || 'Untitled Article', 200),
    subtitle: clamp(article.subtitle, 320),
    category: clamp(article.category.trim() || 'Research & Learning', 80),
    tags: (article.tags || []).slice(0, 12).map((t) => clamp(t.trim(), 50)).filter(Boolean),
    featuredImage: storedImg,
    excerpt: clamp(article.excerpt, 600),
    body: clamp(article.body.trim() || article.excerpt || 'Draft content', 35000),
    references: refs,
    authorName: clamp(article.authorName || 'Rishi Ram Thapa', 120),
    publishedDate: clamp(article.publishedDate, 40),
    updatedDateLabel: clamp(article.updatedDateLabel, 40),
    readTime: clamp(article.readTime || '3 min read', 40),
    status: article.status,
    publishAt: clamp(article.publishAt, 40),
    featured: Boolean(article.featured),
    seoTitle: clamp(article.seoTitle || article.title, 160),
    seoDescription: clamp(article.seoDescription || article.excerpt, 320),
  };

  await commitCmsRecordTransaction(
    COLLECTIONS.articles,
    id,
    ownerUid,
    payload as unknown as Record<string, unknown>,
    options
  );
}

export async function upsertLoksewaRecord(
  note: LoksewaNote,
  ownerUid: string,
  _isExisting: boolean,
  options: CmsWriteOptions = {}
): Promise<void> {
  const id = sanitizeId(note.id);
  const payload = {
    id,
    slug: slugifyText(note.slug || note.title).slice(0, 180),
    ownerUid,
    subject: clamp(note.subject.trim() || 'Management', 100),
    topic: clamp(note.topic.trim() || 'Core Syllabus', 160),
    noteType: note.noteType,
    title: clamp(note.title.trim() || 'Untitled Study Note', 200),
    questionPrompt: clamp(note.questionPrompt, 600),
    summary: clamp(note.summary, 600),
    content: clamp(note.content.trim() || note.summary || 'Study note content', 35000),
    keyTakeaways: (note.keyTakeaways || []).slice(0, 15).map((k) => clamp(k, 240)).filter(Boolean),
    references: (note.references || []).slice(0, 15).map((r, rIdx) => ({
      label: clamp(r.label, 140),
      url: r.url?.trim()
        ? assertUrlWithinLimit(getSafeExternalUrl(r.url), `loksewa_notes[${id}].references[${rIdx}].url`)
        : '',
    })),
    publishedDate: clamp(note.publishedDate, 40),
    updatedDateLabel: clamp(note.updatedDateLabel, 40),
    status: note.status,
  };

  await commitCmsRecordTransaction(
    COLLECTIONS.loksewa,
    id,
    ownerUid,
    payload as unknown as Record<string, unknown>,
    options
  );
}

export async function upsertNrbRecord(
  note: NrbNote,
  ownerUid: string,
  _isExisting: boolean,
  options: CmsWriteOptions = {}
): Promise<void> {
  const id = sanitizeId(note.id);
  const payload = {
    id,
    slug: slugifyText(note.slug || note.title).slice(0, 180),
    ownerUid,
    category: clamp(note.category.trim() || 'Nepal Rastra Bank', 100),
    title: clamp(note.title.trim() || 'Untitled Banking Guide', 200),
    summary: clamp(note.summary, 600),
    content: clamp(note.content.trim() || note.summary || 'Banking study guide', 35000),
    contentClassification: note.contentClassification,
    officialSources: (note.officialSources || []).slice(0, 15).map((r, rIdx) => ({
      label: clamp(r.label, 140),
      url: r.url?.trim()
        ? assertUrlWithinLimit(getSafeExternalUrl(r.url), `nrb_notes[${id}].officialSources[${rIdx}].url`)
        : '',
    })),
    publishedDate: clamp(note.publishedDate, 40),
    updatedDateLabel: clamp(note.updatedDateLabel, 40),
    status: note.status,
  };

  await commitCmsRecordTransaction(
    COLLECTIONS.nrb,
    id,
    ownerUid,
    payload as unknown as Record<string, unknown>,
    options
  );
}

export async function upsertResourceRecord(
  resource: StudyResource,
  ownerUid: string,
  mediaCache: Map<string, string>,
  _isExisting: boolean,
  options: CmsWriteOptions = {}
): Promise<void> {
  const sdkOps = options.sdkOps ?? defaultFirestoreWriteSdkOps;
  const id = sanitizeId(resource.id);
  const rawRef = (resource.mediaRef || '').trim();

  let normalizedInputRef = '';
  if (rawRef) {
    if (isUnresolvedMediaRef(rawRef)) {
      if (!/^media:\/\/[a-zA-Z0-9_-]+$/.test(rawRef)) {
        throw new Error('Invalid media reference identifier for study resource.');
      }
      normalizedInputRef = assertUrlWithinLimit(rawRef, `resources[${id}].mediaRef`);
    } else if (rawRef.toLowerCase().startsWith('data:')) {
      const safeData = getSafeResourceDataUrl(rawRef, { allowOfficeDocuments: true });
      if (!safeData) {
        throw new Error('Unsupported or malformed file data in study resource.');
      }
      normalizedInputRef = safeData;
    } else {
      const safeHttps = getSafeHttpsUrl(rawRef);
      if (!safeHttps) {
        throw new Error('External study resource links must be valid https:// URLs.');
      }
      normalizedInputRef = assertUrlWithinLimit(safeHttps, `resources[${id}].mediaRef`);
    }
  }

  const storedRef = normalizedInputRef
    ? assertUrlWithinLimit(
        await ensureMediaStored(normalizedInputRef, ownerUid, mediaCache, sdkOps),
        `resources[${id}].mediaRef`
      )
    : '';
  const payload = {
    id,
    ownerUid,
    title: clamp(resource.title.trim() || 'Study Resource', 200),
    description: clamp(resource.description, 600),
    category: clamp(resource.category || 'Study Notes', 80),
    subjectArea: clamp(resource.subjectArea || 'General', 100),
    fileName: clamp(resource.fileName, 180),
    sizeLabel: clamp(resource.sizeLabel || 'PDF', 40),
    mediaRef: storedRef,
    uploadedAt: clamp(resource.uploadedAt, 40),
    status: resource.status,
  };

  await commitCmsRecordTransaction(
    COLLECTIONS.resources,
    id,
    ownerUid,
    payload as unknown as Record<string, unknown>,
    options
  );
}

export async function upsertMcqRecord(
  mcq: McqQuestion,
  ownerUid: string,
  _isExisting: boolean,
  options: CmsWriteOptions = {}
): Promise<void> {
  const id = sanitizeId(mcq.id);
  const cleanOptions = mcq.options.map((opt) => clamp(opt.trim() || 'Option', 300));
  while (cleanOptions.length < 4) cleanOptions.push('Option');
  const safeCorrectIndex = Math.min(3, Math.max(0, Math.round(mcq.correctIndex)));
  const safeExplanation = clamp(mcq.explanation, 2000);
  const safeReference = clamp(mcq.referenceLabel, 200);
  const safeTopic = clamp(mcq.topic.trim() || 'NRB & Monetary Policy', 100);
  const safeQuestion = clamp(mcq.question.trim() || 'Sample Question?', 1000);

  const payload = {
    id,
    ownerUid,
    topic: safeTopic,
    difficulty: mcq.difficulty,
    question: safeQuestion,
    options: cleanOptions.slice(0, 4),
    correctIndex: safeCorrectIndex,
    explanation: safeExplanation,
    referenceLabel: safeReference,
    status: mcq.status,
  };

  await commitCmsRecordTransaction(
    COLLECTIONS.mcqs,
    id,
    ownerUid,
    payload as unknown as Record<string, unknown>,
    options
  );

  // Mirror split public/private MCQ documents whenever running against live Firestore
  if (!options.sdkOps) {
    const publicPayload = {
      id,
      ownerUid,
      topic: safeTopic,
      difficulty: mcq.difficulty,
      question: safeQuestion,
      options: cleanOptions.slice(0, 4),
      referenceLabel: safeReference,
      status: mcq.status,
    };
    const answerPayload = {
      id,
      ownerUid,
      correctIndex: safeCorrectIndex,
      explanation: safeExplanation,
      referenceLabel: safeReference,
      status: mcq.status,
    };
    await commitCmsRecordTransaction(
      COLLECTIONS.mcqPublic,
      id,
      ownerUid,
      publicPayload as unknown as Record<string, unknown>
    );
    await commitCmsRecordTransaction(
      COLLECTIONS.mcqAnswers,
      id,
      ownerUid,
      answerPayload as unknown as Record<string, unknown>
    );
  }
}

export async function deleteMcqRecord(id: string): Promise<void> {
  const cleanId = sanitizeId(id);
  const batch = writeBatch(db);
  batch.delete(doc(db, COLLECTIONS.mcqs, cleanId));
  batch.delete(doc(db, COLLECTIONS.mcqPublic, cleanId));
  batch.delete(doc(db, COLLECTIONS.mcqAnswers, cleanId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${COLLECTIONS.mcqs}/${cleanId}`);
  }
}

const CONTACT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ContactInquiryWriteOptions {
  writeDoc?: (colName: string, docId: string, data: Record<string, unknown>) => Promise<void>;
  getTimestamp?: () => unknown;
}

export async function submitContactInquiry(
  input: {
    senderName: string;
    senderEmail: string;
    subject: string;
    inquiryType: string;
    message: string;
  },
  options: ContactInquiryWriteOptions = {}
): Promise<void> {
  const senderName = sanitizePlainText(input.senderName, 120);
  const senderEmail = sanitizePlainText(input.senderEmail, 180);
  const subject = sanitizePlainText(input.subject, 200);
  const inquiryType =
    sanitizePlainText(input.inquiryType || 'General Inquiry', 80) || 'General Inquiry';
  const message = sanitizePlainText(input.message, 4000);

  if (senderName.length < 1 || senderName.length > 120) {
    throw new ContactValidationError('Please enter your name (1 to 120 characters).');
  }
  if (senderEmail.length < 3 || senderEmail.length > 180 || !CONTACT_EMAIL_RE.test(senderEmail)) {
    throw new ContactValidationError('Please enter a valid email address.');
  }
  if (subject.length < 1 || subject.length > 200) {
    throw new ContactValidationError('Please enter a subject (1 to 200 characters).');
  }
  if (inquiryType.length < 1 || inquiryType.length > 80) {
    throw new ContactValidationError('Please choose a valid inquiry category.');
  }
  if (message.length < 5 || message.length > 4000) {
    throw new ContactValidationError('Please enter a message between 5 and 4000 characters.');
  }

  const randomSuffix =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Date.now().toString(36);
  const id = `msg-${Date.now().toString(36)}-${randomSuffix}`;
  const path = `${COLLECTIONS.messages}/${id}`;
  const getTimestamp = options.getTimestamp ?? (() => serverTimestamp());
  const payload: Record<string, unknown> = {
    id,
    senderName,
    senderEmail,
    subject,
    inquiryType,
    message,
    isRead: false,
    createdAt: getTimestamp(),
    updatedAt: getTimestamp(),
  };

  try {
    if (options.writeDoc) {
      await options.writeDoc(COLLECTIONS.messages, id, payload);
    } else {
      await setDoc(doc(db, COLLECTIONS.messages, id), payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markContactMessageRead(id: string, isRead: boolean): Promise<void> {
  const cleanId = sanitizeId(id);
  const path = `${COLLECTIONS.messages}/${cleanId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.messages, cleanId), {
      isRead,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Seeds initial multi-collection Firestore documents safely using existing legacy projects,
 * articles, and starter Loksewa/NRB/MCQ entries so the owner has all content live in Admin.
 */
export async function syncStarterCollectionsToFirestore(
  siteData: PortfolioSiteData,
  ownerUid: string,
  mediaCache: Map<string, string>
): Promise<{ counts: Record<string, number>; warning?: string }> {
  const projectsToSeed =
    siteData.projects.length > 0 ? siteData.projects : BEHANCE_RISHI_PROJECTS;

  let projectCount = 0;
  for (let i = 0; i < projectsToSeed.length; i++) {
    const p = projectsToSeed[i];
    await saveProjectRecord(
      {
        ...p,
        featured: p.featured !== undefined ? p.featured : i < 3,
        sortOrder: i,
      },
      ownerUid,
      mediaCache,
      i
    );
    projectCount++;
  }

  for (const art of DEFAULT_CMS_ARTICLES) {
    await upsertArticleRecord(art, ownerUid, mediaCache, false).catch(() =>
      upsertArticleRecord(art, ownerUid, mediaCache, true)
    );
  }

  const batch = writeBatch(db);
  for (const lok of DEFAULT_LOKSEWA_NOTES) {
    batch.set(doc(db, COLLECTIONS.loksewa, lok.id), {
      ...lok,
      ownerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  for (const nrb of DEFAULT_NRB_NOTES) {
    batch.set(doc(db, COLLECTIONS.nrb, nrb.id), {
      ...nrb,
      ownerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  for (const res of DEFAULT_STUDY_RESOURCES) {
    batch.set(doc(db, COLLECTIONS.resources, res.id), {
      ...res,
      ownerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();

  // Seed starter MCQs strictly server-side so answer keys never ship in client JS.
  const mcqSeedResult = await seedStarterMcqsOnServer();
  const seededMcqCount = mcqSeedResult.ok ? mcqSeedResult.seededCount : 0;
  const warning = mcqSeedResult.ok
    ? undefined
    : `Starter MCQs were skipped because the server seeding endpoint is unavailable (${mcqSeedResult.error}).`;

  return {
    counts: {
      projects: projectCount,
      articles: DEFAULT_CMS_ARTICLES.length,
      loksewa: DEFAULT_LOKSEWA_NOTES.length,
      nrb: DEFAULT_NRB_NOTES.length,
      resources: DEFAULT_STUDY_RESOURCES.length,
      mcqs: seededMcqCount,
    },
    ...(warning ? { warning } : {}),
  };
}
