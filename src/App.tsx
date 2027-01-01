import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { User, onIdTokenChanged, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { ArrowLeft } from 'lucide-react';
import {
  DEFAULT_SITE_DATA,
  IMAGE_RATIO_VALUES,
  PortfolioProject,
  PortfolioSiteData,
} from './data/siteData';
import {
  CmsArticle,
  ContactInquiry,
  DEFAULT_CMS_ARTICLES,
  DEFAULT_LOKSEWA_NOTES,
  DEFAULT_NRB_NOTES,
  DEFAULT_PUBLIC_MCQS,
  DEFAULT_STUDY_RESOURCES,
  LoksewaNote,
  McqQuestion,
  NrbNote,
  PublicMcqQuestion,
  StudyResource,
  slugifyText,
  toPublicMcqQuestion,
} from './data/knowledgeDefaults';
import {
  OperationType,
  auth,
  db,
  reportSnapshotListenerError,
  hasVerifiedMfaSignIn,
  verifyOwnerAccessStatus,
} from './firebase';
import {
  PORTFOLIO_SITE_COLLECTION,
  PORTFOLIO_SITE_DOC_ID,
  applyCachedMediaRefs,
  hydrateCoverImagesOnly,
  hydrateSiteDataMedia,
  hydrateVisualMediaOnly,
  normalizeSiteData,
  resolvePortraitOnly,
  saveSiteDataToFirestore,
  seedMediaCacheFromStorage,
  warmMediaCacheFromIndexedDb,
} from './services/portfolioSync';
import {
  loadFastPortraitLocally,
  saveFastPortraitLocally,
} from './services/mediaStorage';
import {
  COLLECTIONS,
  deleteCollectionDoc,
  subscribeArticlesCollection,
  subscribeContactMessages,
  subscribeLoksewaCollection,
  subscribeMcqsCollection,
  subscribeNrbCollection,
  subscribeProjectsCollection,
  subscribeResourcesCollection,
  upsertProjectRecord,
} from './services/cmsSync';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CustomPageView } from './components/CustomPageView';
import { ProjectDetailModal } from './components/ProjectDetailModal';
import { CvModal, InfoModal } from './components/UtilityModals';
import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { LearningHubPage } from './pages/LearningHubPage';
import { PortfolioPage } from './pages/PortfolioPage';
import { LoksewaPage } from './pages/LoksewaPage';
import { NrbBankingPage } from './pages/NrbBankingPage';
import { ArticleReaderPage, PublicationsHubPage } from './pages/KnowledgeBlogPages';
import { ResourcesPage } from './pages/ResourcesPage';
import { QuizPage } from './pages/QuizPage';
import { ContactPage } from './pages/ContactPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import type { EditorTab } from './components/ContentStudioModal';
import type { CropShape } from './components/ImageEditorModal';
import { usePageSeo } from './utils/seo';
import { trackPageView } from './utils/analytics';
import { getSafeResourceHref, triggerSafeDocumentDownload } from './utils/resourceDownload';

const ContentStudioModal = lazy(() =>
  import('./components/ContentStudioModal').then((m) => ({ default: m.ContentStudioModal }))
);
const ImageEditorModal = lazy(() =>
  import('./components/ImageEditorModal').then((m) => ({ default: m.ImageEditorModal }))
);

const LEGACY_STORAGE_KEY = 'rishi_ram_thapa_dynamic_v2';
const PUBLIC_CACHE_KEY = 'rishi_ram_thapa_public_cache_v2';
const THEME_STORAGE_KEY = 'rishi_ram_thapa_theme_v1';

const OPTIONAL_GOOGLE_FONT_SPECS: Record<string, string> = {
  Outfit: 'Outfit:wght@400;500;600;700;800',
  'Bricolage Grotesque': 'Bricolage+Grotesque:wght@400;500;600;700;800',
  Manrope: 'Manrope:wght@400;500;600;700;800',
  'Playfair Display': 'Playfair+Display:wght@500;600;700;800',
  Fraunces: 'Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700',
  'Cormorant Garamond': 'Cormorant+Garamond:wght@500;600;700',
  'Public Sans': 'Public+Sans:wght@400;500;600;700',
  Lora: 'Lora:wght@400;500;600;700',
  'Source Serif 4': 'Source+Serif+4:wght@400;500;600;700',
};

function loadInitialPublicCache(): PortfolioSiteData {
  const fastPortrait = loadFastPortraitLocally();
  try {
    const cached = localStorage.getItem(PUBLIC_CACHE_KEY);
    if (cached) {
      const parsed = normalizeSiteData(JSON.parse(cached));
      if (!parsed.portraitDataUrl && fastPortrait) {
        return { ...parsed, portraitDataUrl: fastPortrait };
      }
      return parsed;
    }
  } catch {
    // Ignore cache read errors
  }
  return fastPortrait ? { ...DEFAULT_SITE_DATA, portraitDataUrl: fastPortrait } : DEFAULT_SITE_DATA;
}

function stripLargeDataUrls(val: string): string {
  return val && val.startsWith('data:') && val.length > 140000 ? '' : val;
}

function savePublicCache(data: PortfolioSiteData): void {
  saveFastPortraitLocally(data.portraitDataUrl);
  try {
    const json = JSON.stringify(data);
    if (json.length <= 2_500_000) {
      localStorage.setItem(PUBLIC_CACHE_KEY, json);
      return;
    }
  } catch {
    // Fall through to compact cache
  }

  try {
    // Keep lightweight metadata, HTTPS URLs, and portrait; heavy data URLs stay in IndexedDB
    const compact: PortfolioSiteData = {
      ...data,
      portraitDataUrl:
        data.portraitDataUrl && data.portraitDataUrl.length <= 250000
          ? data.portraitDataUrl
          : null,
      cvDataUrl: null,
      uploadedFiles: data.uploadedFiles.map((f) => ({ ...f, dataUrl: '' })),
      projects: data.projects.map((p) => ({
        ...p,
        imageUrl: stripLargeDataUrls(p.imageUrl),
        galleryImages: Array.isArray(p.galleryImages)
          ? p.galleryImages.map(stripLargeDataUrls).filter(Boolean)
          : [],
      })),
      articles: data.articles.map((a) => ({
        ...a,
        imageUrl: stripLargeDataUrls(a.imageUrl),
      })),
    };
    localStorage.setItem(PUBLIC_CACHE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors
  }
}

function loadLegacyLocalDraft(): PortfolioSiteData | null {
  try {
    const saved = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (saved) {
      return normalizeSiteData(JSON.parse(saved));
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function CustomPageRoute({
  siteData,
  isOwner,
  onEditPage,
  onDeletePage,
}: {
  siteData: PortfolioSiteData;
  isOwner: boolean;
  onEditPage: () => void;
  onDeletePage: (pageId: string) => void;
}) {
  const { pageId } = useParams<{ pageId: string }>();
  const navigate = useNavigate();
  const page = siteData.customPages.find((p) => p.id === pageId);

  usePageSeo(
    page
      ? {
          title: `${page.title} | Rishi Ram Thapa`,
          description: page.subtitle || `${page.title} — ${siteData.name}`,
          path: `/page/${page.id}`,
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: page.navLabel || page.title, path: `/page/${page.id}` },
          ],
        }
      : {
          title: 'Page Not Found | Rishi Ram Thapa',
          description: 'The requested page does not exist or may have been moved.',
          path: `/page/${pageId || ''}`,
          noIndex: true,
        }
  );

  if (!page) {
    return (
      <div className="max-w-3xl mx-auto px-5 sm:px-8 py-24 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[var(--brand-primary)] dark:text-white">
          Page Not Found
        </h1>
        <p className="text-sm text-[#687386] dark:text-slate-400">
          The requested page does not exist or may have been removed.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[var(--brand-accent)] rounded-md"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>
      </div>
    );
  }

  return (
    <CustomPageView
      page={page}
      isOwner={isOwner}
      onBackHome={() => navigate('/')}
      onEditPage={onEditPage}
      onDeletePage={(id) => {
        onDeletePage(id);
        navigate('/');
      }}
    />
  );
}

function NotFoundView() {
  const location = useLocation();
  usePageSeo({
    title: '404 — Page Not Found | Rishi Ram Thapa',
    description:
      'The requested page could not be found. Browse portfolio projects, Loksewa notes, or banking insights.',
    path: location.pathname || '/404',
    noIndex: true,
  });

  return (
    <div className="max-w-3xl mx-auto px-5 sm:px-8 py-24 text-center space-y-5">
      <div className="text-xs font-mono text-[var(--brand-accent)]">404 · Not Found</div>
      <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white">
        This page could not be found.
      </h1>
      <p className="text-sm sm:text-base text-[#687386] dark:text-slate-400">
        Explore the creative portfolio, Loksewa preparation notes, or latest publications below.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[var(--brand-accent)] rounded-md"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Return Home</span>
        </Link>
        <Link
          to="/blog"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[var(--brand-primary)] dark:text-white border border-slate-300 dark:border-slate-700 rounded-md"
        >
          <span>Browse Publications</span>
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();

  const [siteData, setSiteData] = useState<PortfolioSiteData>(() => loadInitialPublicCache());
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isOwner, setIsOwner] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const authCheckSeqRef = useRef<number>(0);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [isPortraitLoading, setIsPortraitLoading] = useState<boolean>(false);

  // Normalized multi-collection CMS state (null = collection not yet seeded in Firestore)
  const [firestoreProjects, setFirestoreProjects] = useState<PortfolioProject[] | null>(null);
  const [firestoreArticles, setFirestoreArticles] = useState<CmsArticle[] | null>(null);
  const [articlesLoaded, setArticlesLoaded] = useState<boolean>(false);
  const [firestoreLoksewa, setFirestoreLoksewa] = useState<LoksewaNote[] | null>(null);
  const [firestoreNrb, setFirestoreNrb] = useState<NrbNote[] | null>(null);
  const [firestoreResources, setFirestoreResources] = useState<StudyResource[] | null>(null);
  const [firestoreMcqs, setFirestoreMcqs] = useState<McqQuestion[] | null>(null);
  const [firestorePublicMcqs, setFirestorePublicMcqs] = useState<PublicMcqQuestion[] | null>(null);
  const [contactMessages, setContactMessages] = useState<ContactInquiry[]>([]);

  const mediaCacheRef = useRef<Map<string, string> | null>(null);
  if (!mediaCacheRef.current) {
    const initialMap = new Map<string, string>();
    seedMediaCacheFromStorage(initialMap);
    mediaCacheRef.current = initialMap;
  }
  const mediaCache = mediaCacheRef.current;
  const rawCloudSiteRef = useRef<PortfolioSiteData | null>(null);
  const cloudDocExistsRef = useRef<boolean | null>(null);
  const seededLegacyRef = useRef<boolean>(false);

  // Warm mediaCache from IndexedDB within ~5ms at startup so previously seen images appear instantly
  useEffect(() => {
    let active = true;
    void warmMediaCacheFromIndexedDb(mediaCache).then((count) => {
      if (!active || count === 0) return;
      if (rawCloudSiteRef.current) {
        const snapshot = rawCloudSiteRef.current;
        setSiteData((prev) => applyCachedMediaRefs(snapshot, mediaCache, prev));
      }
    });
    return () => {
      active = false;
    };
  }, [mediaCache]);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [selectedProject, setSelectedProject] = useState<PortfolioProject | null>(null);
  const [cvModalOpen, setCvModalOpen] = useState(false);
  const [infoModalMode, setInfoModalMode] = useState<'privacy' | 'sitemap' | null>(null);
  const [studioState, setStudioState] = useState<{ open: boolean; tab: EditorTab }>({
    open: false,
    tab: 'theme',
  });
  const [quickImageEditor, setQuickImageEditor] = useState<{
    title: string;
    imageUrl: string | null;
    aspectRatio: number;
    shape: CropShape;
    onSave: (url: string) => void;
    onRemove?: () => void;
  } | null>(null);

  // Scroll to top cleanly and record deduplicated public route views when analytics is active
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    const timer = window.setTimeout(() => {
      trackPageView(location.pathname, document.title);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  // Listen to Firebase Auth state and enforce server-verified owner permissions
  useEffect(() => {
    let active = true;
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      const seq = ++authCheckSeqRef.current;
      if (!user) {
        if (!active) return;
        setAuthUser(null);
        setIsOwner(false);
        setStudioState((prev) => ({ ...prev, open: false }));
        setQuickImageEditor(null);
        setAuthReady(true);
        return;
      }

      // A valid Google session is not sufficient for owner privileges.
      // Keep the user signed in so /admin/login can enroll the first TOTP factor,
      // but fail closed until Firebase reports an enrolled second factor.
      if (!(await hasVerifiedMfaSignIn(user))) {
        if (!active || seq !== authCheckSeqRef.current) return;
        setAuthUser(user);
        setIsOwner(false);
        setStudioState((prev) => ({ ...prev, open: false }));
        setQuickImageEditor(null);
        setAuthReady(true);
        return;
      }

      void verifyOwnerAccessStatus(user).then(async (accessStatus) => {
        if (!active || seq !== authCheckSeqRef.current) return;
        if (accessStatus === 'transient_error') {
          // Fail closed for owner privileges while preserving the underlying Google Auth session during offline hiccups.
          setAuthUser(user);
          setIsOwner(false);
          setStudioState((prev) => ({ ...prev, open: false }));
          setQuickImageEditor(null);
          setAuthReady(true);
          return;
        }
        if (accessStatus !== 'authorized') {
          // A signed-in learner is not an administrator. Preserve the Firebase
          // session for student registration while keeping every owner capability
          // disabled unless the server-verified owner check succeeds.
          setAuthUser(user);
          setIsOwner(false);
          setStudioState((prev) => ({ ...prev, open: false }));
          setQuickImageEditor(null);
          setAuthReady(true);
          return;
        }
        setAuthUser(user);
        setIsOwner(true);
        setAuthReady(true);
      });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Subscribe to primary site config & portrait document (portfolio_site/main)
  useEffect(() => {
    const sitePath = `${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`;
    const siteRef = doc(db, PORTFOLIO_SITE_COLLECTION, PORTFOLIO_SITE_DOC_ID);
    let active = true;
    let snapshotSeq = 0;

    const unsubscribe = onSnapshot(
      siteRef,
      (snapshot) => {
        const seq = ++snapshotSeq;
        const isCurrentSnapshot = () => active && seq === snapshotSeq;

        if (snapshot.exists()) {
          cloudDocExistsRef.current = true;
          const normalized = normalizeSiteData(snapshot.data() as Partial<PortfolioSiteData>);
          rawCloudSiteRef.current = normalized;
          const hasUnresolvedPortrait = Boolean(
            normalized.portraitDataUrl?.startsWith('media://')
          );

          setSiteData((prev) => {
            const immediate = applyCachedMediaRefs(normalized, mediaCache, prev);
            if (hasUnresolvedPortrait && !immediate.portraitDataUrl) {
              setIsPortraitLoading(true);
            }
            return immediate;
          });

          // Tier 1: Hero portrait (1 doc, IndexedDB-backed)
          void resolvePortraitOnly(normalized.portraitDataUrl, mediaCache)
            .then((resolvedPortrait) => {
              if (!isCurrentSnapshot()) return;
              setIsPortraitLoading(false);
              saveFastPortraitLocally(resolvedPortrait);
              setSiteData((prev) => {
                const updated = { ...prev, portraitDataUrl: resolvedPortrait };
                savePublicCache(updated);
                return updated;
              });
            })
            .catch((err) => {
              if (isCurrentSnapshot()) setIsPortraitLoading(false);
              console.error('Failed to resolve portrait reference:', err);
            });

          // Tier 2: Visible cover images & article thumbnails BEFORE gallery images
          void hydrateCoverImagesOnly(normalized, mediaCache)
            .then((coversHydrated) => {
              if (!isCurrentSnapshot()) return;
              setIsPortraitLoading(false);
              setSiteData((prev) => {
                const merged: PortfolioSiteData = {
                  ...coversHydrated,
                  projects: coversHydrated.projects.map((proj, i) => ({
                    ...proj,
                    galleryImages: prev.projects[i]?.galleryImages || proj.galleryImages,
                  })),
                  cvDataUrl: prev.cvDataUrl,
                  uploadedFiles: prev.uploadedFiles,
                };
                savePublicCache(merged);
                return merged;
              });
            })
            .catch((err) => {
              if (isCurrentSnapshot()) setIsPortraitLoading(false);
              console.error('Failed to resolve cover images:', err);
            });

          // Tier 3: Gallery images & custom pages in background
          void hydrateVisualMediaOnly(normalized, mediaCache)
            .then((visualHydrated) => {
              if (!isCurrentSnapshot()) return;
              setIsPortraitLoading(false);
              setSiteData((prev) => {
                const merged: PortfolioSiteData = {
                  ...visualHydrated,
                  cvDataUrl: prev.cvDataUrl,
                  uploadedFiles: prev.uploadedFiles,
                };
                savePublicCache(merged);
                return merged;
              });
            })
            .catch((err) => {
              if (isCurrentSnapshot()) setIsPortraitLoading(false);
              console.error('Failed to resolve visual media:', err);
            });

          // Tier 4: Heavy CV / Resource Vault PDFs last
          void hydrateSiteDataMedia(normalized, mediaCache)
            .then((hydrated) => {
              if (!isCurrentSnapshot()) return;
              setIsPortraitLoading(false);
              setSiteData(hydrated);
              savePublicCache(hydrated);
            })
            .catch((err) => {
              if (isCurrentSnapshot()) setIsPortraitLoading(false);
              console.error('Failed to resolve media references:', err);
            });
        } else {
          cloudDocExistsRef.current = false;
        }
      },
      (error) => {
        setIsPortraitLoading(false);
        reportSnapshotListenerError(error, OperationType.GET, sitePath);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [mediaCache]);

  // Subscribe to normalized multi-collection CMS datasets
  useEffect(() => {
    const unsubProjects = subscribeProjectsCollection(isOwner, mediaCache, setFirestoreProjects);
    const unsubArticles = subscribeArticlesCollection(isOwner, mediaCache, (items) => {
      setFirestoreArticles(items);
      setArticlesLoaded(true);
    });
    const unsubLoksewa = subscribeLoksewaCollection(isOwner, setFirestoreLoksewa);
    const unsubNrb = subscribeNrbCollection(isOwner, setFirestoreNrb);
    const unsubResources = subscribeResourcesCollection(isOwner, mediaCache, setFirestoreResources);
    const unsubMcqs = subscribeMcqsCollection(
      isOwner,
      setFirestoreMcqs,
      setFirestorePublicMcqs
    );
    const unsubMessages = subscribeContactMessages(isOwner, setContactMessages);

    return () => {
      unsubProjects();
      unsubArticles();
      unsubLoksewa();
      unsubNrb();
      unsubResources();
      unsubMcqs();
      unsubMessages();
    };
  }, [isOwner, mediaCache]);

  // Resolve active collections with non-destructive preservation of existing works & starter content
  const resolvedProjects = useMemo<PortfolioProject[]>(() => {
    if (firestoreProjects && firestoreProjects.length > 0) {
      return firestoreProjects;
    }
    return siteData.projects;
  }, [firestoreProjects, siteData.projects]);

  const resolvedArticles = useMemo<CmsArticle[]>(() => {
    const base =
      firestoreArticles && firestoreArticles.length > 0
        ? firestoreArticles
        : DEFAULT_CMS_ARTICLES;
    const baseSlugs = new Set(base.map((a) => a.slug));
    const baseIds = new Set(base.map((a) => a.id));

    const legacyMapped: CmsArticle[] = siteData.articles
      .filter((a) => !baseIds.has(a.id) && !baseSlugs.has(slugifyText(a.title)))
      .map((a) => ({
        id: a.id,
        slug: slugifyText(a.title),
        section: 'blog' as const,
        title: a.title,
        subtitle: a.excerpt,
        category: a.category || 'Research & Learning',
        tags: [a.category || 'Journal'],
        featuredImage: a.imageUrl || '',
        excerpt: a.excerpt,
        body: Array.isArray(a.content) ? a.content.join('\n\n') : String(a.content || ''),
        references: [],
        authorName: siteData.name,
        publishedDate: a.publishedDate || '2025-05-01',
        updatedDateLabel: a.publishedDate || '2025-05-01',
        readTime: a.readTime || '4 min read',
        status: 'published' as const,
        publishAt: '',
        featured: false,
        seoTitle: a.title,
        seoDescription: a.excerpt,
      }));

    return [...base, ...legacyMapped];
  }, [firestoreArticles, siteData.articles, siteData.name]);

  const resolvedLoksewa = useMemo<LoksewaNote[]>(() => {
    return firestoreLoksewa && firestoreLoksewa.length > 0
      ? firestoreLoksewa
      : DEFAULT_LOKSEWA_NOTES;
  }, [firestoreLoksewa]);

  const resolvedNrb = useMemo<NrbNote[]>(() => {
    return firestoreNrb && firestoreNrb.length > 0 ? firestoreNrb : DEFAULT_NRB_NOTES;
  }, [firestoreNrb]);

  const resolvedResources = useMemo<StudyResource[]>(() => {
    return firestoreResources && firestoreResources.length > 0
      ? firestoreResources
      : DEFAULT_STUDY_RESOURCES;
  }, [firestoreResources]);

  const resolvedMcqs = useMemo<McqQuestion[]>(() => {
    return firestoreMcqs && firestoreMcqs.length > 0 ? firestoreMcqs : [];
  }, [firestoreMcqs]);

  const resolvedPublicMcqs = useMemo<PublicMcqQuestion[]>(() => {
    if (firestorePublicMcqs && firestorePublicMcqs.length > 0) {
      return firestorePublicMcqs.map((q) => toPublicMcqQuestion(q));
    }
    return DEFAULT_PUBLIC_MCQS;
  }, [firestorePublicMcqs]);

  // Background idle preloader for visible project covers & article thumbnails
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const timer = window.setTimeout(() => {
      const candidateUrls = [
        siteData.portraitDataUrl,
        ...resolvedProjects.slice(0, 8).map((p) => p.imageUrl),
        ...resolvedArticles.slice(0, 4).map((a) => a.featuredImage),
      ];
      for (const url of candidateUrls) {
        if (!url || url.startsWith('data:') || url.startsWith('media://')) continue;
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        img.src = url;
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [siteData.portraitDataUrl, resolvedProjects, resolvedArticles]);

  // One-time legacy localStorage draft migration for owner
  useEffect(() => {
    if (!isOwner || !authUser || seededLegacyRef.current) return;
    if (cloudDocExistsRef.current !== false) return;

    const legacyDraft = loadLegacyLocalDraft();
    if (!legacyDraft) return;

    seededLegacyRef.current = true;
    void saveSiteDataToFirestore(legacyDraft, authUser.uid, mediaCache).catch((err) => {
      console.error('Legacy migration skipped:', err);
    });
  }, [isOwner, authUser, mediaCache]);

  // Dark / Light mode sync
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage write errors
    }
  }, [isDark]);

  // Dynamic CSS theme & Google font variables
  useEffect(() => {
    const root = document.documentElement;
    const { theme } = siteData;
    const radiusValue =
      theme.cardRadius === 'sharp'
        ? '0.25rem'
        : theme.cardRadius === 'soft'
        ? '1.25rem'
        : '0.5rem';

    root.style.setProperty('--brand-primary', theme.primaryColor);
    root.style.setProperty('--brand-accent', theme.accentColor);
    root.style.setProperty('--surface-soft', theme.softSurfaceColor);
    root.style.setProperty(
      '--font-display-active',
      `"${theme.displayFont}", "Noto Sans Devanagari", ui-sans-serif, system-ui, sans-serif`
    );
    root.style.setProperty(
      '--font-body-active',
      `"${theme.bodyFont}", "Noto Sans Devanagari", ui-sans-serif, system-ui, sans-serif`
    );
    root.style.setProperty('--body-font-size', `${theme.bodySizePx}px`);
    root.style.setProperty('--body-line-height', String(theme.lineHeight));
    root.style.setProperty('--radius-card', radiusValue);

    const extraSpecs = Array.from(
      new Set(
        [
          OPTIONAL_GOOGLE_FONT_SPECS[theme.displayFont],
          OPTIONAL_GOOGLE_FONT_SPECS[theme.bodyFont],
        ].filter((spec): spec is string => Boolean(spec))
      )
    );
    const linkId = 'dynamic-theme-fonts';
    const existingLink = document.getElementById(linkId) as HTMLLinkElement | null;
    if (extraSpecs.length > 0) {
      const href = `https://fonts.googleapis.com/css2?${extraSpecs
        .map((spec) => `family=${spec}`)
        .join('&')}&display=swap`;
      if (existingLink) {
        if (existingLink.href !== href) existingLink.href = href;
      } else {
        const link = document.createElement('link');
        link.id = linkId;
        link.rel = 'stylesheet';
        link.href = href;
        document.head.appendChild(link);
      }
    } else if (existingLink) {
      existingLink.remove();
    }
  }, [siteData.theme]);

  const persistData = (nextData: PortfolioSiteData) => {
    if (!isOwner || !authUser) return;
    setSyncNotice(null);
    setSiteData(nextData);
    savePublicCache(nextData);
    void saveSiteDataToFirestore(nextData, authUser.uid, mediaCache).catch((error) => {
      const msg = error instanceof Error ? error.message : 'Unable to save changes to cloud.';
      setSyncNotice(msg);
    });
  };

  const handleResetAll = () => {
    if (!isOwner || !authUser) return;
    navigate('/');
    persistData(DEFAULT_SITE_DATA);
  };

  const handleDownloadCvAction = () => {
    const safeCvHref = getSafeResourceHref(siteData.cvDataUrl, { allowOfficeDocuments: true });
    if (safeCvHref && siteData.cvFileName) {
      const result = triggerSafeDocumentDownload(safeCvHref, siteData.cvFileName);
      if (!result.ok) {
        setCvModalOpen(true);
      }
    } else {
      setCvModalOpen(true);
    }
  };

  const openEditor = (tab: EditorTab) => {
    if (!isOwner) return;
    setStudioState({ open: true, tab });
  };

  const handleSignOutOwner = async () => {
    setStudioState({ open: false, tab: 'theme' });
    setQuickImageEditor(null);
    setIsOwner(false);
    setAuthUser(null);
    await signOut(auth);
  };

  const removeImageFromProject = (p: PortfolioProject, imageUrlToDelete: string): PortfolioProject => {
    const currentGallery = Array.isArray(p.galleryImages) ? p.galleryImages : [];
    if (p.imageUrl === imageUrlToDelete) {
      const remainingGallery = currentGallery.filter((img) => img !== imageUrlToDelete);
      const [nextCover, ...restGallery] = remainingGallery;
      return {
        ...p,
        imageUrl: nextCover || '',
        galleryImages: restGallery,
      };
    }
    return {
      ...p,
      galleryImages: currentGallery.filter((img) => img !== imageUrlToDelete),
    };
  };

  const handleDeleteProjectImage = (projectId: string, imageUrlToDelete: string) => {
    if (!isOwner || !authUser || !imageUrlToDelete) return;

    if (siteData.projects.some((p) => p.id === projectId)) {
      const nextProjects = siteData.projects.map((p) =>
        p.id === projectId ? removeImageFromProject(p, imageUrlToDelete) : p
      );
      persistData({ ...siteData, projects: nextProjects });
    }

    const cloudProject = firestoreProjects?.find((p) => p.id === projectId);
    if (cloudProject) {
      const updated = removeImageFromProject(cloudProject, imageUrlToDelete);
      void upsertProjectRecord(updated, authUser.uid, mediaCache, true).catch((err) => {
        setSyncNotice(err instanceof Error ? err.message : 'Unable to update cloud project.');
      });
    }
  };

  const handleDeleteProject = (projectId: string) => {
    if (!isOwner || !authUser) return;

    if (siteData.projects.some((p) => p.id === projectId)) {
      persistData({
        ...siteData,
        projects: siteData.projects.filter((p) => p.id !== projectId),
      });
    }

    if (firestoreProjects?.some((p) => p.id === projectId)) {
      void deleteCollectionDoc(COLLECTIONS.projects, projectId).catch((err) => {
        setSyncNotice(err instanceof Error ? err.message : 'Unable to delete cloud project.');
      });
    }

    if (selectedProject?.id === projectId) {
      setSelectedProject(null);
    }
  };

  const activeSelectedProject = selectedProject
    ? resolvedProjects.find((p) => p.id === selectedProject.id) || selectedProject
    : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-white dark:bg-[#071021] text-[var(--brand-primary)] dark:text-slate-100 transition-colors">
        <Navbar
          name={siteData.name}
          isDark={isDark}
          isOwner={isOwner}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          customPages={siteData.customPages}
        />

        {syncNotice && isOwner && (
          <div
            role="alert"
            className="bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-800 px-5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200 flex items-center justify-between gap-4"
          >
            <span>{syncNotice}</span>
            <button
              type="button"
              onClick={() => setSyncNotice(null)}
              className="underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1">
          <Routes>
            <Route
              path="/"
              element={
                <HomePage
                  siteData={siteData}
                  articles={resolvedArticles}
                  projects={resolvedProjects}
                  isPortraitLoading={isPortraitLoading}
                  isOwner={isOwner}
                  onOpenPortraitEditor={() => {
                    if (!isOwner) return;
                    setQuickImageEditor({
                      title: 'Hero Portrait — Zoom, Position & Crop',
                      imageUrl: siteData.portraitDataUrl,
                      aspectRatio: 1,
                      shape: 'circle',
                      onSave: (croppedUrl) =>
                        persistData({ ...siteData, portraitDataUrl: croppedUrl }),
                      onRemove: () =>
                        persistData({ ...siteData, portraitDataUrl: null }),
                    });
                  }}
                  onDeletePortrait={() => {
                    if (!isOwner) return;
                    persistData({ ...siteData, portraitDataUrl: null });
                  }}
                  onConfigureSocials={() => navigate('/admin/dashboard?tab=settings')}
                  onConfigureInitiative={() => navigate('/admin/dashboard?tab=settings')}
                  onSelectProject={(project) => setSelectedProject(project)}
                />
              }
            />

            <Route
              path="/about"
              element={
                <AboutPage
                  siteData={siteData}
                  isOwner={isOwner}
                  onDownloadCv={handleDownloadCvAction}
                  onConfigureAbout={() => navigate('/admin/dashboard?tab=settings')}
                />
              }
            />

            <Route
              path="/portfolio"
              element={
                <PortfolioPage
                  projects={resolvedProjects}
                  behanceUrl={siteData.socials.behance}
                  isOwner={isOwner}
                  onSelectProject={(project) => setSelectedProject(project)}
                  onManageProjects={() => navigate('/admin/dashboard?tab=portfolio')}
                  onDeleteProjectImage={handleDeleteProjectImage}
                  onDeleteProject={handleDeleteProject}
                />
              }
            />

            <Route
              path="/learning"
              element={
                <LearningHubPage
                  tracks={siteData.learningTracks}
                  initiative={siteData.initiative}
                  loksewaNotes={resolvedLoksewa}
                  nrbNotes={resolvedNrb}
                  articles={resolvedArticles}
                  resources={resolvedResources}
                  mcqs={resolvedPublicMcqs}
                  isOwner={isOwner}
                  onManageLearning={() => navigate('/admin/dashboard?tab=loksewa')}
                />
              }
            />

            <Route
              path="/loksewa"
              element={
                <LoksewaPage
                  notes={resolvedLoksewa}
                  resources={resolvedResources}
                  isOwner={isOwner}
                  onManageLoksewa={() => navigate('/admin/dashboard?tab=loksewa')}
                />
              }
            />

            <Route
              path="/nrb"
              element={
                <NrbBankingPage
                  notes={resolvedNrb}
                  resources={resolvedResources}
                  isOwner={isOwner}
                  onManageNrb={() => navigate('/admin/dashboard?tab=nrb')}
                />
              }
            />

            <Route
              path="/knowledge"
              element={
                <PublicationsHubPage
                  mode="knowledge"
                  articles={resolvedArticles}
                  resources={resolvedResources}
                  isOwner={isOwner}
                  onManageArticles={() => navigate('/admin/dashboard?tab=articles')}
                />
              }
            />

            <Route
              path="/insights"
              element={
                <PublicationsHubPage
                  mode="insights"
                  articles={resolvedArticles}
                  isOwner={isOwner}
                  onManageArticles={() => navigate('/admin/dashboard?tab=articles')}
                />
              }
            />

            <Route
              path="/blog"
              element={
                <PublicationsHubPage
                  mode="blog"
                  articles={resolvedArticles}
                  isOwner={isOwner}
                  onManageArticles={() => navigate('/admin/dashboard?tab=articles')}
                />
              }
            />

            <Route
              path="/blog/:slug"
              element={
                <ArticleReaderPage
                  articles={resolvedArticles}
                  isLoading={!articlesLoaded}
                  isOwner={isOwner}
                  onEditArticle={() => navigate('/admin/dashboard?tab=articles')}
                />
              }
            />

            <Route
              path="/resources"
              element={
                <ResourcesPage
                  resources={resolvedResources}
                  legacyFiles={siteData.uploadedFiles}
                  isOwner={isOwner}
                  onManageResources={() => navigate('/admin/dashboard?tab=resources')}
                />
              }
            />

            <Route
              path="/quiz"
              element={
                <QuizPage
                  questions={resolvedPublicMcqs}
                  isOwner={isOwner}
                  onManageMcqs={() => navigate('/admin/dashboard?tab=mcqs')}
                />
              }
            />

            <Route
              path="/contact"
              element={
                <ContactPage
                  socials={siteData.socials}
                  isOwner={isOwner}
                  onConfigureContact={() => navigate('/admin/dashboard?tab=settings')}
                />
              }
            />

            <Route
              path="/page/:pageId"
              element={
                <CustomPageRoute
                  siteData={siteData}
                  isOwner={isOwner}
                  onEditPage={() => openEditor('pages')}
                  onDeletePage={(pageId) => {
                    if (!isOwner) return;
                    persistData({
                      ...siteData,
                      customPages: siteData.customPages.filter((p) => p.id !== pageId),
                    });
                  }}
                />
              }
            />

            <Route
              path="/admin/login"
              element={<AdminLoginPage isOwner={isOwner} authReady={authReady} />}
            />

            <Route
              path="/admin/dashboard"
              element={
                <AdminDashboardPage
                  isOwner={isOwner}
                  authReady={authReady}
                  ownerUid={authUser?.uid || null}
                  siteData={siteData}
                  articles={resolvedArticles}
                  projects={resolvedProjects}
                  loksewaNotes={resolvedLoksewa}
                  nrbNotes={resolvedNrb}
                  resources={resolvedResources}
                  mcqs={resolvedMcqs}
                  messages={contactMessages}
                  mediaCache={mediaCache}
                  onUpdateSiteData={persistData}
                  onOpenLegacyStudio={(tab) => openEditor(tab)}
                  onOpenImageCropper={({ title, imageUrl, aspectRatio, onSave }) => {
                    if (!isOwner) return;
                    setQuickImageEditor({
                      title,
                      imageUrl,
                      aspectRatio,
                      shape: 'rect',
                      onSave,
                    });
                  }}
                />
              }
            />

            <Route path="*" element={<NotFoundView />} />
          </Routes>
        </main>

        <Footer
          name={siteData.name}
          brandStatement={siteData.brandStatement}
          footerTagline={siteData.footerTagline}
          socials={siteData.socials}
          customPages={siteData.customPages}
          isOwner={isOwner}
          onConfigureSocials={() => navigate('/admin/dashboard?tab=settings')}
          onSignOutOwner={() => {
            void handleSignOutOwner();
          }}
          onOpenPrivacy={() => setInfoModalMode('privacy')}
          onOpenSitemap={() => setInfoModalMode('sitemap')}
        />

        <ProjectDetailModal
          project={activeSelectedProject}
          isOwner={isOwner}
          onClose={() => setSelectedProject(null)}
          onEditProject={() => {
            if (!isOwner || !authUser) return;
            if (!activeSelectedProject) {
              navigate('/admin/dashboard?tab=portfolio');
              return;
            }
            const targetProject = activeSelectedProject;
            setQuickImageEditor({
              title: `Zoom & Crop Cover: ${targetProject.title}`,
              imageUrl: targetProject.imageUrl,
              aspectRatio: IMAGE_RATIO_VALUES[targetProject.thumbnailRatio || '4:3'],
              shape: 'rect',
              onSave: (croppedUrl) => {
                if (siteData.projects.some((p) => p.id === targetProject.id)) {
                  persistData({
                    ...siteData,
                    projects: siteData.projects.map((p) =>
                      p.id === targetProject.id ? { ...p, imageUrl: croppedUrl } : p
                    ),
                  });
                }
                if (firestoreProjects?.some((p) => p.id === targetProject.id)) {
                  void upsertProjectRecord(
                    { ...targetProject, imageUrl: croppedUrl },
                    authUser.uid,
                    mediaCache,
                    true
                  ).catch((err) => {
                    setSyncNotice(
                      err instanceof Error ? err.message : 'Unable to save cropped cover.'
                    );
                  });
                }
              },
              onRemove: () =>
                handleDeleteProjectImage(targetProject.id, targetProject.imageUrl),
            });
          }}
          onManageProjectGallery={() => navigate('/admin/dashboard?tab=portfolio')}
          onDeleteProjectImage={handleDeleteProjectImage}
          onDeleteProject={handleDeleteProject}
        />

        <CvModal
          isOpen={cvModalOpen}
          name={siteData.name}
          isOwner={isOwner}
          cvFileName={siteData.cvFileName}
          cvDataUrl={siteData.cvDataUrl}
          onUploadCv={(fileName, dataUrl) =>
            persistData({ ...siteData, cvFileName: fileName, cvDataUrl: dataUrl })
          }
          onRemoveCv={() =>
            persistData({ ...siteData, cvFileName: null, cvDataUrl: null })
          }
          onClose={() => setCvModalOpen(false)}
        />

        <InfoModal
          mode={infoModalMode}
          name={siteData.name}
          onClose={() => setInfoModalMode(null)}
        />

        <Suspense fallback={null}>
          {isOwner && studioState.open && (
            <ContentStudioModal
              isOpen={studioState.open}
              initialTab={studioState.tab}
              data={siteData}
              onUpdate={persistData}
              onResetAll={handleResetAll}
              onOpenCustomPage={(pageId) => navigate(`/page/${pageId}`)}
              onClose={() => setStudioState((prev) => ({ ...prev, open: false }))}
            />
          )}

          {isOwner && quickImageEditor && (
            <ImageEditorModal
              isOpen={Boolean(quickImageEditor)}
              initialImageUrl={quickImageEditor.imageUrl}
              title={quickImageEditor.title}
              aspectRatio={quickImageEditor.aspectRatio}
              shape={quickImageEditor.shape}
              onSave={(croppedUrl) => {
                quickImageEditor.onSave(croppedUrl);
                setQuickImageEditor(null);
              }}
              onRemove={
                quickImageEditor.onRemove
                  ? () => {
                      quickImageEditor.onRemove?.();
                      setQuickImageEditor(null);
                    }
                  : undefined
              }
              onClose={() => setQuickImageEditor(null)}
            />
          )}
        </Suspense>
      </div>
    </MotionConfig>
  );
}
