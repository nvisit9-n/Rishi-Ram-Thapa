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
  DEFAULT_MCQS,
  DEFAULT_NRB_NOTES,
  DEFAULT_STUDY_RESOURCES,
  LoksewaNote,
  McqQuestion,
  NrbNote,
  StudyResource,
  slugifyText,
} from '../data/knowledgeDefaults';
import {
  BEHANCE_RISHI_PROJECTS,
  PortfolioProject,
  PortfolioSiteData,
} from '../data/siteData';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { ensureMediaStored, resolveMediaRef } from './portfolioSync';
import { sanitizePlainText } from '../utils/securityGuards';
import { getSafeExternalUrl } from '../utils/url';

export const COLLECTIONS = {
  projects: 'projects',
  articles: 'articles',
  loksewa: 'loksewa_notes',
  nrb: 'nrb_notes',
  resources: 'resources',
  mcqs: 'mcqs',
  messages: 'contact_messages',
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

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `doc-${Date.now().toString(36)}`;
}

function readCachedMedia(val: string | undefined, mediaCache: Map<string, string>): string {
  if (!val) return '';
  if (!val.startsWith('media://')) return val;
  return mediaCache.get(val.slice('media://'.length)) || '';
}

export function subscribeProjectsCollection(
  isOwner: boolean,
  mediaCache: Map<string, string>,
  onData: (projects: PortfolioProject[] | null) => void
): () => void {
  const colRef = collection(db, COLLECTIONS.projects);
  const q = isOwner ? colRef : query(colRef, where('featured', 'in', [true, false]));

  return onSnapshot(
    q,
    async (snap) => {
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
        onData(
          withCovers.map((p, idx) => ({
            ...p,
            galleryImages: galleries[idx],
          }))
        );
      }
    },
    (error) => handleFirestoreError(error, OperationType.LIST, COLLECTIONS.projects)
  );
}

export function subscribeArticlesCollection(
  isOwner: boolean,
  mediaCache: Map<string, string>,
  onData: (articles: CmsArticle[] | null) => void
): () => void {
  const colRef = collection(db, COLLECTIONS.articles);
  const q = isOwner ? colRef : query(colRef, where('status', '==', 'published'));

  return onSnapshot(
    q,
    async (snap) => {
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
        onData(hydrated);
      }
    },
    (error) => handleFirestoreError(error, OperationType.LIST, COLLECTIONS.articles)
  );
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
    (error) => handleFirestoreError(error, OperationType.LIST, COLLECTIONS.loksewa)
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
    (error) => handleFirestoreError(error, OperationType.LIST, COLLECTIONS.nrb)
  );
}

export function subscribeResourcesCollection(
  isOwner: boolean,
  mediaCache: Map<string, string>,
  onData: (resources: StudyResource[] | null) => void
): () => void {
  const colRef = collection(db, COLLECTIONS.resources);
  const q = isOwner ? colRef : query(colRef, where('status', '==', 'published'));

  return onSnapshot(
    q,
    async (snap) => {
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
      onData(hydrated);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, COLLECTIONS.resources)
  );
}

export function subscribeMcqsCollection(
  isOwner: boolean,
  onData: (mcqs: McqQuestion[] | null) => void
): () => void {
  const colRef = collection(db, COLLECTIONS.mcqs);
  const q = isOwner ? colRef : query(colRef, where('status', '==', 'published'));

  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onData(null);
        return;
      }
      const items = snap.docs.map((d) => d.data() as McqQuestion);
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, COLLECTIONS.mcqs)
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
    (error) => handleFirestoreError(error, OperationType.LIST, COLLECTIONS.messages)
  );
}

export async function saveProjectRecord(
  project: PortfolioProject,
  ownerUid: string,
  mediaCache: Map<string, string>,
  indexOrder = 0
): Promise<void> {
  const id = sanitizeId(project.id);
  const storedImage = project.imageUrl
    ? await ensureMediaStored(project.imageUrl, ownerUid, mediaCache)
    : '';
  const storedGallery = Array.isArray(project.galleryImages)
    ? (
        await Promise.all(
          project.galleryImages
            .slice(0, 12)
            .filter(Boolean)
            .map((g) => ensureMediaStored(g, ownerUid, mediaCache))
        )
      ).map((g: string) => clamp(g, 400))
    : [];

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
    imageUrl: clamp(storedImage, 400),
    galleryImages: storedGallery,
    thumbnailMode: project.thumbnailMode === 'collage' ? 'collage' : 'single',
    thumbnailRatio:
      project.thumbnailRatio && ['4:3', '6:7', '1:1', '16:9'].includes(project.thumbnailRatio)
        ? project.thumbnailRatio
        : '4:3',
    externalUrl: clamp(getSafeExternalUrl(project.externalUrl), 400),
    featured: Boolean(project.featured),
    sortOrder: typeof project.sortOrder === 'number' ? project.sortOrder : indexOrder,
  });

  const docPath = `${COLLECTIONS.projects}/${id}`;
  const ref = doc(db, COLLECTIONS.projects, id);
  try {
    await setDoc(
      ref,
      {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: false }
    ).catch(async () => {
      const { ownerUid: _u, id: _i, ...updatable } = payload;
      await updateDoc(ref, { ...updatable, updatedAt: serverTimestamp() });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function upsertProjectRecord(
  project: PortfolioProject,
  ownerUid: string,
  mediaCache: Map<string, string>,
  isExisting: boolean,
  sortOrder = 0
): Promise<void> {
  const id = sanitizeId(project.id);
  const storedImage = project.imageUrl
    ? await ensureMediaStored(project.imageUrl, ownerUid, mediaCache)
    : '';
  const storedGallery = Array.isArray(project.galleryImages)
    ? (
        await Promise.all(
          project.galleryImages
            .slice(0, 12)
            .filter(Boolean)
            .map((g) => ensureMediaStored(g, ownerUid, mediaCache))
        )
      ).map((g: string) => clamp(g, 400))
    : [];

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
    imageUrl: clamp(storedImage, 400),
    galleryImages: storedGallery,
    thumbnailMode: (project.thumbnailMode === 'collage' ? 'collage' : 'single') as 'single' | 'collage',
    thumbnailRatio: (project.thumbnailRatio &&
    ['4:3', '6:7', '1:1', '16:9'].includes(project.thumbnailRatio)
      ? project.thumbnailRatio
      : '4:3') as '4:3' | '6:7' | '1:1' | '16:9',
    externalUrl: clamp(getSafeExternalUrl(project.externalUrl), 400),
    featured: Boolean(project.featured),
    sortOrder: typeof project.sortOrder === 'number' ? project.sortOrder : sortOrder,
  };

  const docPath = `${COLLECTIONS.projects}/${id}`;
  const ref = doc(db, COLLECTIONS.projects, id);
  try {
    if (isExisting) {
      const { ownerUid: _u, id: _i, ...updatable } = payload;
      await updateDoc(ref, { ...updatable, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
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
  isExisting: boolean
): Promise<void> {
  const id = sanitizeId(article.id);
  const storedImg = article.featuredImage
    ? await ensureMediaStored(article.featuredImage, ownerUid, mediaCache)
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
    featuredImage: clamp(storedImg, 400),
    excerpt: clamp(article.excerpt, 600),
    body: clamp(article.body.trim() || article.excerpt || 'Draft content', 35000),
    references: (article.references || []).slice(0, 20).map((r) => ({
      label: clamp(r.label, 140),
      url: clamp(getSafeExternalUrl(r.url), 400),
    })),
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

  const docPath = `${COLLECTIONS.articles}/${id}`;
  const ref = doc(db, COLLECTIONS.articles, id);
  try {
    if (isExisting) {
      const { ownerUid: _u, id: _i, ...updatable } = payload;
      await updateDoc(ref, { ...updatable, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function upsertLoksewaRecord(
  note: LoksewaNote,
  ownerUid: string,
  isExisting: boolean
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
    references: (note.references || []).slice(0, 15).map((r) => ({
      label: clamp(r.label, 140),
      url: clamp(getSafeExternalUrl(r.url), 400),
    })),
    publishedDate: clamp(note.publishedDate, 40),
    updatedDateLabel: clamp(note.updatedDateLabel, 40),
    status: note.status,
  };

  const docPath = `${COLLECTIONS.loksewa}/${id}`;
  const ref = doc(db, COLLECTIONS.loksewa, id);
  try {
    if (isExisting) {
      const { ownerUid: _u, id: _i, ...updatable } = payload;
      await updateDoc(ref, { ...updatable, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function upsertNrbRecord(
  note: NrbNote,
  ownerUid: string,
  isExisting: boolean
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
    officialSources: (note.officialSources || []).slice(0, 15).map((r) => ({
      label: clamp(r.label, 140),
      url: clamp(getSafeExternalUrl(r.url), 400),
    })),
    publishedDate: clamp(note.publishedDate, 40),
    updatedDateLabel: clamp(note.updatedDateLabel, 40),
    status: note.status,
  };

  const docPath = `${COLLECTIONS.nrb}/${id}`;
  const ref = doc(db, COLLECTIONS.nrb, id);
  try {
    if (isExisting) {
      const { ownerUid: _u, id: _i, ...updatable } = payload;
      await updateDoc(ref, { ...updatable, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function upsertResourceRecord(
  resource: StudyResource,
  ownerUid: string,
  mediaCache: Map<string, string>,
  isExisting: boolean
): Promise<void> {
  const id = sanitizeId(resource.id);
  const storedRef = resource.mediaRef
    ? await ensureMediaStored(resource.mediaRef, ownerUid, mediaCache)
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
    mediaRef: clamp(storedRef, 400),
    uploadedAt: clamp(resource.uploadedAt, 40),
    status: resource.status,
  };

  const docPath = `${COLLECTIONS.resources}/${id}`;
  const ref = doc(db, COLLECTIONS.resources, id);
  try {
    if (isExisting) {
      const { ownerUid: _u, id: _i, ...updatable } = payload;
      await updateDoc(ref, { ...updatable, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function upsertMcqRecord(
  mcq: McqQuestion,
  ownerUid: string,
  isExisting: boolean
): Promise<void> {
  const id = sanitizeId(mcq.id);
  const cleanOptions = mcq.options.map((opt) => clamp(opt.trim() || 'Option', 300));
  while (cleanOptions.length < 4) cleanOptions.push('Option');

  const payload = {
    id,
    ownerUid,
    topic: clamp(mcq.topic.trim() || 'NRB & Monetary Policy', 100),
    difficulty: mcq.difficulty,
    question: clamp(mcq.question.trim() || 'Sample Question?', 1000),
    options: cleanOptions.slice(0, 4),
    correctIndex: Math.min(3, Math.max(0, Math.round(mcq.correctIndex))),
    explanation: clamp(mcq.explanation, 2000),
    referenceLabel: clamp(mcq.referenceLabel, 200),
    status: mcq.status,
  };

  const docPath = `${COLLECTIONS.mcqs}/${id}`;
  const ref = doc(db, COLLECTIONS.mcqs, id);
  try {
    if (isExisting) {
      const { ownerUid: _u, id: _i, ...updatable } = payload;
      await updateDoc(ref, { ...updatable, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function submitContactInquiry(input: {
  senderName: string;
  senderEmail: string;
  subject: string;
  inquiryType: string;
  message: string;
}): Promise<void> {
  const id = `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `${COLLECTIONS.messages}/${id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.messages, id), {
      id,
      senderName: sanitizePlainText(input.senderName, 120),
      senderEmail: sanitizePlainText(input.senderEmail, 180),
      subject: sanitizePlainText(input.subject, 200),
      inquiryType: sanitizePlainText(input.inquiryType || 'General Inquiry', 80) || 'General Inquiry',
      message: sanitizePlainText(input.message, 4000),
      isRead: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
): Promise<{ counts: Record<string, number> }> {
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
  for (const mcq of DEFAULT_MCQS) {
    batch.set(doc(db, COLLECTIONS.mcqs, mcq.id), {
      ...mcq,
      ownerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();

  return {
    counts: {
      projects: projectCount,
      articles: DEFAULT_CMS_ARTICLES.length,
      loksewa: DEFAULT_LOKSEWA_NOTES.length,
      nrb: DEFAULT_NRB_NOTES.length,
      resources: DEFAULT_STUDY_RESOURCES.length,
      mcqs: DEFAULT_MCQS.length,
    },
  };
}
