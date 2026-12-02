import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  ArticleItem,
  DEFAULT_SITE_DATA,
  IMAGE_RATIO_VALUES,
  LearningTrack,
  PortfolioProject,
  PortfolioSiteData,
} from './data/siteData';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  isVerifiedOwnerUser,
} from './firebase';
import {
  PORTFOLIO_SITE_COLLECTION,
  PORTFOLIO_SITE_DOC_ID,
  applyCachedMediaRefs,
  hydrateSiteDataMedia,
  hydrateVisualMediaOnly,
  normalizeSiteData,
  resolvePortraitOnly,
  saveSiteDataToFirestore,
  seedMediaCacheFromStorage,
} from './services/portfolioSync';
import { CORPORATE_EASE } from './components/MotionPrimitives';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { HighlightsStrip } from './components/HighlightsStrip';
import { PortfolioSection } from './components/PortfolioSection';
import { ServicesSection } from './components/ServicesSection';
import { AboutSection } from './components/AboutSection';
import { LearningSection } from './components/LearningSection';
import { InitiativeSection } from './components/InitiativeSection';
import { InsightsSection } from './components/InsightsSection';
import { SkillsSection } from './components/SkillsSection';
import { FilesVaultSection } from './components/FilesVaultSection';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';
import { CustomPageView } from './components/CustomPageView';
import { ProjectDetailModal } from './components/ProjectDetailModal';
import { ArticleDetailModal } from './components/ArticleDetailModal';
import { LearningDetailModal } from './components/LearningDetailModal';
import { CvModal, InfoModal } from './components/UtilityModals';
import type { EditorTab } from './components/ContentStudioModal';
import type { CropShape } from './components/ImageEditorModal';

const ContentStudioModal = lazy(() =>
  import('./components/ContentStudioModal').then((m) => ({ default: m.ContentStudioModal }))
);
const ImageEditorModal = lazy(() =>
  import('./components/ImageEditorModal').then((m) => ({ default: m.ImageEditorModal }))
);
const OwnerAuthModal = lazy(() =>
  import('./components/OwnerAuthModal').then((m) => ({ default: m.OwnerAuthModal }))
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

function loadInitialPublicCache(): PortfolioSiteData | null {
  try {
    const cached = localStorage.getItem(PUBLIC_CACHE_KEY);
    if (cached) {
      return normalizeSiteData(JSON.parse(cached));
    }
  } catch {
    // Ignore cache read errors
  }
  return null;
}

function savePublicCache(data: PortfolioSiteData): void {
  try {
    localStorage.setItem(PUBLIC_CACHE_KEY, JSON.stringify(data));
  } catch {
    // If CV or Resource Vault files exceed localStorage 5MB quota, persist trimmed copy keeping portrait & text instant
    try {
      const trimmed: PortfolioSiteData = {
        ...data,
        cvDataUrl: null,
        uploadedFiles: data.uploadedFiles.map((f) => ({ ...f, dataUrl: '' })),
      };
      localStorage.setItem(PUBLIC_CACHE_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore storage quota errors
    }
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

export default function App() {
  const [siteData, setSiteData] = useState<PortfolioSiteData>(
    () => loadInitialPublicCache() ?? DEFAULT_SITE_DATA
  );
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [ownerAuthOpen, setOwnerAuthOpen] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [isPortraitLoading, setIsPortraitLoading] = useState<boolean>(false);

  const mediaCacheRef = useRef<Map<string, string> | null>(null);
  if (!mediaCacheRef.current) {
    const initialMap = new Map<string, string>();
    seedMediaCacheFromStorage(initialMap);
    mediaCacheRef.current = initialMap;
  }
  const mediaCache = mediaCacheRef.current;
  const cloudDocExistsRef = useRef<boolean | null>(null);
  const seededLegacyRef = useRef<boolean>(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [activePageId, setActivePageId] = useState<string>('home');
  const [contactPrefill, setContactPrefill] = useState<string>('');
  const [selectedProject, setSelectedProject] = useState<PortfolioProject | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<ArticleItem | null>(null);
  const [selectedTrack, setSelectedTrack] = useState<LearningTrack | null>(null);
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

  const isOwner = authReady && isVerifiedOwnerUser(authUser);

  // Listen to Firebase Auth state and enforce strict nvisit9@gmail.com verification
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user && !isVerifiedOwnerUser(user)) {
        await signOut(auth);
        setAuthUser(null);
        setAuthReady(true);
        return;
      }
      setAuthUser(user);
      if (!user) {
        setStudioState((prev) => ({ ...prev, open: false }));
        setQuickImageEditor(null);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Subscribe immediately to public portfolio_site/main in parallel with Auth initialization
  useEffect(() => {
    const sitePath = `${PORTFOLIO_SITE_COLLECTION}/${PORTFOLIO_SITE_DOC_ID}`;
    const siteRef = doc(db, PORTFOLIO_SITE_COLLECTION, PORTFOLIO_SITE_DOC_ID);

    const unsubscribe = onSnapshot(
      siteRef,
      (snapshot) => {
        if (snapshot.exists()) {
          cloudDocExistsRef.current = true;
          const normalized = normalizeSiteData(snapshot.data() as Partial<PortfolioSiteData>);
          const hasUnresolvedPortrait = Boolean(
            normalized.portraitDataUrl?.startsWith('media://')
          );

          // Apply text/theme/cached media immediately without flashing previously loaded images
          setSiteData((prev) => {
            const immediate = applyCachedMediaRefs(normalized, mediaCache, prev);
            if (hasUnresolvedPortrait && !immediate.portraitDataUrl) {
              setIsPortraitLoading(true);
            }
            return immediate;
          });

          // Priority 1: Resolve Hero portrait first (1 small doc)
          void resolvePortraitOnly(normalized.portraitDataUrl, mediaCache)
            .then((resolvedPortrait) => {
              setIsPortraitLoading(false);
              setSiteData((prev) => {
                const updated = { ...prev, portraitDataUrl: resolvedPortrait };
                savePublicCache(updated);
                return updated;
              });
            })
            .catch(() => {
              setIsPortraitLoading(false);
            });

          // Priority 2: Hydrate all visual images (projects, initiative, articles) before heavy CV/Vault PDFs
          void hydrateVisualMediaOnly(normalized, mediaCache)
            .then((visualHydrated) => {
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
            .catch(() => {
              setIsPortraitLoading(false);
            });

          // Priority 3: Hydrate remaining CV / Resource Vault files in background
          void hydrateSiteDataMedia(normalized, mediaCache)
            .then((hydrated) => {
              setIsPortraitLoading(false);
              setSiteData(hydrated);
              savePublicCache(hydrated);
            })
            .catch((err) => {
              setIsPortraitLoading(false);
              console.error('Failed to resolve media references:', err);
            });
        } else {
          cloudDocExistsRef.current = false;
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, sitePath);
      }
    );

    return () => unsubscribe();
  }, [mediaCache]);

  // Background idle preloader for visible project covers, initiative, and article thumbnails
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const timer = window.setTimeout(() => {
      const candidateUrls = [
        siteData.portraitDataUrl,
        ...siteData.projects.slice(0, 8).map((p) => p.imageUrl),
        siteData.initiative.imageUrl,
        ...siteData.articles.slice(0, 4).map((a) => a.imageUrl),
      ];
      for (const url of candidateUrls) {
        if (!url || url.startsWith('data:') || url.startsWith('media://')) continue;
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        img.src = url;
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [siteData.portraitDataUrl, siteData.projects, siteData.initiative.imageUrl, siteData.articles]);

  // If the owner logs in for the first time and has legacy localStorage customizations, migrate once to Firestore
  useEffect(() => {
    if (!isOwner || !authUser || seededLegacyRef.current) return;
    if (cloudDocExistsRef.current !== false) return;

    const legacyDraft = loadLegacyLocalDraft();
    if (!legacyDraft) return;

    seededLegacyRef.current = true;
    void saveSiteDataToFirestore(legacyDraft, authUser.uid, mediaCache).catch(
      (err) => {
        console.error('Legacy migration skipped:', err);
      }
    );
  }, [isOwner, authUser, mediaCache]);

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

  useEffect(() => {
    const root = document.documentElement;
    const { theme } = siteData;
    const radiusValue =
      theme.cardRadius === 'sharp'
        ? '0.25rem'
        : theme.cardRadius === 'soft'
        ? '1.25rem'
        : '0.75rem';

    root.style.setProperty('--brand-primary', theme.primaryColor);
    root.style.setProperty('--brand-accent', theme.accentColor);
    root.style.setProperty('--surface-soft', theme.softSurfaceColor);
    root.style.setProperty(
      '--font-display-active',
      `"${theme.displayFont}", ui-sans-serif, system-ui, sans-serif`
    );
    root.style.setProperty(
      '--font-body-active',
      `"${theme.bodyFont}", ui-sans-serif, system-ui, sans-serif`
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

  useEffect(() => {
    document.title = `${siteData.name} — Graphic Designer & Learning Enthusiast`;
  }, [siteData.name]);

  const persistData = (nextData: PortfolioSiteData) => {
    if (!isOwner || !authUser) return;
    setSyncNotice(null);
    setSiteData(nextData);
    savePublicCache(nextData);
    void saveSiteDataToFirestore(nextData, authUser.uid, mediaCache).catch(
      (error) => {
        const msg = error instanceof Error ? error.message : 'Unable to save changes to cloud.';
        setSyncNotice(msg);
      }
    );
  };

  const handleResetAll = () => {
    if (!isOwner || !authUser) return;
    setActivePageId('home');
    persistData(DEFAULT_SITE_DATA);
  };

  const handleDownloadCvAction = () => {
    if (siteData.cvDataUrl && siteData.cvFileName) {
      const link = document.createElement('a');
      link.href = siteData.cvDataUrl;
      link.download = siteData.cvFileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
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
    await signOut(auth);
  };

  const handleSelectPage = (pageId: string, anchor?: string) => {
    setActivePageId(pageId);
    if (pageId === 'home') {
      setTimeout(() => {
        if (anchor && anchor.startsWith('#')) {
          const el = document.querySelector(anchor);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth' });
            return;
          }
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleInquireService = (serviceTitle: string) => {
    setContactPrefill(`Inquiry: ${serviceTitle}`);
    handleSelectPage('home', '#contact');
  };

  const handleDeleteProjectImage = (projectId: string, imageUrlToDelete: string) => {
    if (!isOwner || !imageUrlToDelete) return;
    const nextProjects = siteData.projects.map((p) => {
      if (p.id !== projectId) return p;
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
    });
    persistData({ ...siteData, projects: nextProjects });
  };

  const handleDeleteProject = (projectId: string) => {
    if (!isOwner) return;
    persistData({
      ...siteData,
      projects: siteData.projects.filter((p) => p.id !== projectId),
    });
    if (selectedProject?.id === projectId) {
      setSelectedProject(null);
    }
  };

  const handleDeleteArticleImage = (articleId: string) => {
    if (!isOwner) return;
    const nextArticles = siteData.articles.map((art) =>
      art.id === articleId ? { ...art, imageUrl: '' } : art
    );
    persistData({ ...siteData, articles: nextArticles });
    if (selectedArticle?.id === articleId) {
      setSelectedArticle((prev) => (prev ? { ...prev, imageUrl: '' } : null));
    }
  };

  const activeCustomPage =
    activePageId !== 'home'
      ? siteData.customPages.find((p) => p.id === activePageId) || null
      : null;

  const activeSelectedProject = selectedProject
    ? siteData.projects.find((p) => p.id === selectedProject.id) || selectedProject
    : null;

  const activeSelectedArticle = selectedArticle
    ? siteData.articles.find((a) => a.id === selectedArticle.id) || selectedArticle
    : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-white dark:bg-[#060E1F] text-[var(--brand-primary)] dark:text-slate-100 transition-colors">
        <Navbar
          name={siteData.name}
          isDark={isDark}
          isOwner={isOwner}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          hasCv={Boolean(siteData.cvDataUrl)}
          onDownloadCv={handleDownloadCvAction}
          onOpenCustomizer={() => openEditor('theme')}
          customPages={siteData.customPages}
          activePageId={activeCustomPage ? activeCustomPage.id : 'home'}
          onSelectPage={handleSelectPage}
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
          <AnimatePresence mode="wait">
            {activeCustomPage ? (
              <motion.div
                key={`custom-${activeCustomPage.id}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: CORPORATE_EASE }}
              >
                <CustomPageView
                  page={activeCustomPage}
                  isOwner={isOwner}
                  onBackHome={() => handleSelectPage('home')}
                  onEditPage={() => openEditor('pages')}
                  onDeletePage={(pageId) => {
                    if (!isOwner) return;
                    persistData({
                      ...siteData,
                      customPages: siteData.customPages.filter((p) => p.id !== pageId),
                    });
                    setActivePageId('home');
                  }}
                />
              </motion.div>
            ) : (
              <motion.div
                key="home-page"
                initial={false}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: CORPORATE_EASE }}
              >
                <HeroSection
                  name={siteData.name}
                  heroBadge={siteData.heroBadge}
                  heroIntro={siteData.heroIntro}
                  portraitDataUrl={siteData.portraitDataUrl}
                  isPortraitLoading={isPortraitLoading}
                  socials={siteData.socials}
                  headingScale={siteData.theme.headingScale}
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
                  onConfigureSocials={() => openEditor('identity')}
                />

                {siteData.sectionVisibility.highlights && (
                  <HighlightsStrip highlights={siteData.highlights} />
                )}

                {siteData.sectionVisibility.portfolio && (
                  <PortfolioSection
                    projects={siteData.projects}
                    behanceUrl={siteData.socials.behance}
                    isOwner={isOwner}
                    onSelectProject={(project) => setSelectedProject(project)}
                    onEditProject={() => openEditor('projects')}
                    onDeleteProjectImage={handleDeleteProjectImage}
                    onDeleteProject={handleDeleteProject}
                  />
                )}

                {siteData.sectionVisibility.services && (
                  <ServicesSection
                    services={siteData.services}
                    onInquireService={handleInquireService}
                  />
                )}

                {siteData.sectionVisibility.about && (
                  <AboutSection about={siteData.about} />
                )}

                {siteData.sectionVisibility.learning && (
                  <LearningSection
                    tracks={siteData.learningTracks}
                    onExploreTrack={(track) => setSelectedTrack(track)}
                  />
                )}

                {siteData.sectionVisibility.initiative && (
                  <InitiativeSection
                    initiative={siteData.initiative}
                    isOwner={isOwner}
                    onConfigureInitiative={() => openEditor('identity')}
                    onDeleteInitiativeImage={() => {
                      if (!isOwner) return;
                      persistData({
                        ...siteData,
                        initiative: { ...siteData.initiative, imageUrl: '' },
                      });
                    }}
                  />
                )}

                {siteData.sectionVisibility.insights && (
                  <InsightsSection
                    articles={siteData.articles}
                    onSelectArticle={(article) => setSelectedArticle(article)}
                  />
                )}

                {siteData.sectionVisibility.skills && (
                  <SkillsSection skills={siteData.skills} />
                )}

                {siteData.sectionVisibility.files && (
                  <FilesVaultSection files={siteData.uploadedFiles} />
                )}

                <ContactSection
                  socials={siteData.socials}
                  prefilledSubject={contactPrefill}
                  isOwner={isOwner}
                  onConfigureContact={() => openEditor('identity')}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <Footer
          name={siteData.name}
          brandStatement={siteData.brandStatement}
          footerTagline={siteData.footerTagline}
          socials={siteData.socials}
          customPages={siteData.customPages}
          isOwner={isOwner}
          ownerEmail={authUser?.email || null}
          onSelectPage={handleSelectPage}
          onConfigureSocials={() => openEditor('identity')}
          onOpenContentStudio={() => openEditor('theme')}
          onOpenOwnerAuth={() => setOwnerAuthOpen(true)}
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
            if (!isOwner) return;
            if (!activeSelectedProject) {
              openEditor('projects');
              return;
            }
            const targetProject = activeSelectedProject;
            setQuickImageEditor({
              title: `Zoom & Crop Cover: ${targetProject.title}`,
              imageUrl: targetProject.imageUrl,
              aspectRatio: IMAGE_RATIO_VALUES[targetProject.thumbnailRatio || '4:3'],
              shape: 'rect',
              onSave: (croppedUrl) => {
                persistData({
                  ...siteData,
                  projects: siteData.projects.map((p) =>
                    p.id === targetProject.id ? { ...p, imageUrl: croppedUrl } : p
                  ),
                });
              },
              onRemove: () =>
                handleDeleteProjectImage(targetProject.id, targetProject.imageUrl),
            });
          }}
          onManageProjectGallery={() => openEditor('projects')}
          onDeleteProjectImage={handleDeleteProjectImage}
          onDeleteProject={handleDeleteProject}
        />

        <ArticleDetailModal
          article={activeSelectedArticle}
          authorName={siteData.name}
          isOwner={isOwner}
          onClose={() => setSelectedArticle(null)}
          onEditArticle={() => openEditor('articles')}
          onDeleteArticleImage={handleDeleteArticleImage}
        />

        <LearningDetailModal
          track={selectedTrack}
          onClose={() => setSelectedTrack(null)}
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
          {ownerAuthOpen && (
            <OwnerAuthModal
              isOpen={ownerAuthOpen}
              onClose={() => setOwnerAuthOpen(false)}
            />
          )}

          {isOwner && studioState.open && (
            <ContentStudioModal
              isOpen={studioState.open}
              initialTab={studioState.tab}
              data={siteData}
              onUpdate={persistData}
              onResetAll={handleResetAll}
              onOpenCustomPage={(pageId) => handleSelectPage(pageId)}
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
