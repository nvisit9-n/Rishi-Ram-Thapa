import {
  FieldValue,
  Timestamp,
  doc,
  getDoc,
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

export const PORTFOLIO_SITE_COLLECTION = 'portfolio_site';
export const PORTFOLIO_SITE_DOC_ID = 'main';
export const PORTFOLIO_MEDIA_COLLECTION = 'portfolio_media';
export const MEDIA_PREFIX = 'media://';
const MAX_MEDIA_DATA_URL_LENGTH = 890000;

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

function hashStringFnv1a(str: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 255);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(36);
  const part2 = (h2 >>> 0).toString(36);
  return `m_${part1}_${part2}_${str.length.toString(36)}`;
}

function extractMimeType(dataUrl: string): string {
  const match = /^data:([^;,]+)[;,]/.exec(dataUrl);
  return (match?.[1] || 'application/octet-stream').slice(0, 100);
}

function clampString(val: string | undefined | null, maxLen: number): string {
  if (!val) return '';
  return String(val).slice(0, maxLen);
}

export function normalizeSiteData(raw: Partial<PortfolioSiteData>): PortfolioSiteData {
  const mergedSocials = { ...DEFAULT_SITE_DATA.socials, ...(raw.socials || {}) };
  if (!mergedSocials.behance) {
    mergedSocials.behance = DEFAULT_SITE_DATA.socials.behance;
  }

  const rawProjects = Array.isArray(raw.projects)
    ? raw.projects
    : DEFAULT_SITE_DATA.projects;
  const resolvedProjects = isUntouchedLegacySamples(rawProjects)
    ? BEHANCE_RISHI_PROJECTS
    : rawProjects;

  return {
    ...DEFAULT_SITE_DATA,
    ...raw,
    theme: { ...DEFAULT_SITE_DATA.theme, ...(raw.theme || {}) },
    sectionVisibility: {
      ...DEFAULT_SITE_DATA.sectionVisibility,
      ...(raw.sectionVisibility || {}),
    },
    about: { ...DEFAULT_SITE_DATA.about, ...(raw.about || {}) },
    initiative: { ...DEFAULT_SITE_DATA.initiative, ...(raw.initiative || {}) },
    socials: mergedSocials,
    highlights: Array.isArray(raw.highlights)
      ? raw.highlights
      : DEFAULT_SITE_DATA.highlights,
    projects: resolvedProjects,
    services: Array.isArray(raw.services)
      ? raw.services
      : DEFAULT_SITE_DATA.services,
    learningTracks: Array.isArray(raw.learningTracks)
      ? raw.learningTracks
      : DEFAULT_SITE_DATA.learningTracks,
    articles: Array.isArray(raw.articles)
      ? raw.articles
      : DEFAULT_SITE_DATA.articles,
    skills: Array.isArray(raw.skills)
      ? raw.skills
      : DEFAULT_SITE_DATA.skills,
    customPages: Array.isArray(raw.customPages)
      ? raw.customPages
      : DEFAULT_SITE_DATA.customPages,
    uploadedFiles: Array.isArray(raw.uploadedFiles)
      ? raw.uploadedFiles
      : DEFAULT_SITE_DATA.uploadedFiles,
  };
}

async function ensureMediaStored(
  dataUrl: string,
  ownerUid: string,
  mediaCache: Map<string, string>
): Promise<string> {
  if (!dataUrl.startsWith('data:')) {
    return dataUrl;
  }

  if (dataUrl.length > MAX_MEDIA_DATA_URL_LENGTH) {
    throw new Error(
      'File or image is too large for cloud sync (max ~650 KB binary). Please compress or choose a smaller file.'
    );
  }

  const mediaId = hashStringFnv1a(dataUrl);
  const refUri = `${MEDIA_PREFIX}${mediaId}`;

  if (mediaCache.get(mediaId) === dataUrl) {
    return refUri;
  }

  const mediaPath = `${PORTFOLIO_MEDIA_COLLECTION}/${mediaId}`;
  const mediaDocRef = doc(db, PORTFOLIO_MEDIA_COLLECTION, mediaId);

  try {
    const existingSnap = await getDoc(mediaDocRef);
    if (!existingSnap.exists()) {
      await setDoc(mediaDocRef, {
        mediaId,
        ownerUid,
        mimeType: extractMimeType(dataUrl),
        dataUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    mediaCache.set(mediaId, dataUrl);
    return refUri;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, mediaPath);
  }
}

async function resolveMediaRef(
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

  const mediaPath = `${PORTFOLIO_MEDIA_COLLECTION}/${mediaId}`;
  try {
    const snap = await getDoc(doc(db, PORTFOLIO_MEDIA_COLLECTION, mediaId));
    if (snap.exists()) {
      const dataUrl = snap.data()?.dataUrl;
      if (typeof dataUrl === 'string') {
        mediaCache.set(mediaId, dataUrl);
        return dataUrl;
      }
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, mediaPath);
  }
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
  fallbackPortrait: string | null = null
): PortfolioSiteData {
  const fromCache = (val: string | null): string | null => {
    if (!val) return null;
    if (!val.startsWith(MEDIA_PREFIX)) return val;
    return mediaCache.get(val.slice(MEDIA_PREFIX.length)) || null;
  };
  const strFromCache = (val: string): string => fromCache(val) || '';

  return {
    ...siteData,
    portraitDataUrl: fromCache(siteData.portraitDataUrl) ?? fallbackPortrait,
    cvDataUrl: fromCache(siteData.cvDataUrl),
    initiative: {
      ...siteData.initiative,
      imageUrl: strFromCache(siteData.initiative.imageUrl),
    },
    projects: siteData.projects.map((p) => ({
      ...p,
      imageUrl: strFromCache(p.imageUrl),
      galleryImages: Array.isArray(p.galleryImages)
        ? p.galleryImages.map((g) => strFromCache(g)).filter(Boolean)
        : undefined,
    })),
    articles: siteData.articles.map((a) => ({
      ...a,
      imageUrl: strFromCache(a.imageUrl),
    })),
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
      siteData.projects.map(async (p) => ({
        ...p,
        imageUrl: await resolveStr(p.imageUrl),
        galleryImages: Array.isArray(p.galleryImages)
          ? (await Promise.all(p.galleryImages.map((g) => resolveStr(g)))).filter(Boolean)
          : undefined,
      }))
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
  mediaCache: Map<string, string>
): Promise<void> {
  const extStr = (val: string) => ensureMediaStored(val, ownerUid, mediaCache);

  const [
    portraitDataUrl,
    cvDataUrl,
    initiativeImageUrl,
    projects,
    articles,
    customPages,
    uploadedFiles,
  ] = await Promise.all([
    data.portraitDataUrl ? ensureMediaStored(data.portraitDataUrl, ownerUid, mediaCache) : Promise.resolve(null),
    data.cvDataUrl ? ensureMediaStored(data.cvDataUrl, ownerUid, mediaCache) : Promise.resolve(null),
    extStr(data.initiative.imageUrl),
    Promise.all(
      data.projects.slice(0, 40).map(async (p) => {
        const storedGallery = Array.isArray(p.galleryImages)
          ? (
              await Promise.all(
                p.galleryImages
                  .slice(0, 12)
                  .filter(Boolean)
                  .map(async (g) => clampString(await extStr(g), 400))
              )
            ).filter(Boolean)
          : undefined;
        return {
          ...p,
          imageUrl: clampString(await extStr(p.imageUrl), 400),
          ...(storedGallery && storedGallery.length > 0
            ? { galleryImages: storedGallery }
            : {}),
        };
      })
    ),
    Promise.all(
      data.articles.slice(0, 50).map(async (a) => ({
        ...a,
        imageUrl: clampString(await extStr(a.imageUrl), 400),
      }))
    ),
    Promise.all(
      data.customPages.slice(0, 20).map(async (page) => ({
        ...page,
        bannerImage: clampString(await extStr(page.bannerImage), 400),
        blocks: await Promise.all(
          page.blocks.map(async (blk) => ({
            ...blk,
            imageUrl: clampString(await extStr(blk.imageUrl), 400),
          }))
        ),
      }))
    ),
    Promise.all(
      data.uploadedFiles.slice(0, 40).map(async (f) => ({
        ...f,
        dataUrl: clampString(await extStr(f.dataUrl), 400),
      }))
    ),
  ]);

  const cleanPayload: Omit<StoredPortfolioSiteDoc, 'createdAt' | 'updatedAt'> = {
    schemaVersion: 1,
    ownerUid,
    name: clampString(data.name.trim() || DEFAULT_SITE_DATA.name, 120),
    tagline: clampString(data.tagline, 200),
    heroBadge: clampString(data.heroBadge, 160),
    heroIntro: clampString(data.heroIntro, 600),
    brandStatement: clampString(data.brandStatement, 800),
    footerTagline: clampString(data.footerTagline, 200),
    portraitDataUrl: portraitDataUrl ? clampString(portraitDataUrl, 400) : null,
    cvFileName: data.cvFileName ? clampString(data.cvFileName, 180) : null,
    cvDataUrl: cvDataUrl ? clampString(cvDataUrl, 400) : null,
    theme: data.theme,
    sectionVisibility: data.sectionVisibility,
    highlights: data.highlights.slice(0, 10),
    projects,
    services: data.services.slice(0, 25),
    about: data.about,
    learningTracks: data.learningTracks.slice(0, 15),
    initiative: {
      ...data.initiative,
      imageUrl: clampString(initiativeImageUrl, 400),
    },
    articles,
    skills: data.skills.slice(0, 30),
    customPages,
    uploadedFiles,
    socials: data.socials,
  };

  const docPath = `${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`;
  const siteRef = doc(db, PORTFOLIO_SITE_COLLECTION, PORTFOLIO_SITE_DOC_ID);

  try {
    const existingSnap = await getDoc(siteRef);
    if (!existingSnap.exists()) {
      await setDoc(siteRef, {
        ...cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { ownerUid: _omitOwner, ...updatableFields } = cleanPayload;
      await updateDoc(siteRef, {
        ...updatableFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}
