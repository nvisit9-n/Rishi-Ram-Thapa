import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ArticleItem,
  DEFAULT_SITE_DATA,
  LearningTrack,
  PortfolioProject,
  PortfolioSiteData,
} from './data/siteData';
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
import { ContentStudioModal, EditorTab } from './components/ContentStudioModal';
import { CropShape, ImageEditorModal } from './components/ImageEditorModal';

const STORAGE_KEY = 'rishi_ram_thapa_dynamic_v2';
const THEME_STORAGE_KEY = 'rishi_ram_thapa_theme_v1';

function loadInitialData(): PortfolioSiteData {
  try {
    const saved =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem('rishi_ram_thapa_portfolio_v1');
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        ...DEFAULT_SITE_DATA,
        ...parsed,
        theme: { ...DEFAULT_SITE_DATA.theme, ...(parsed.theme || {}) },
        sectionVisibility: {
          ...DEFAULT_SITE_DATA.sectionVisibility,
          ...(parsed.sectionVisibility || {}),
        },
        about: { ...DEFAULT_SITE_DATA.about, ...(parsed.about || {}) },
        initiative: { ...DEFAULT_SITE_DATA.initiative, ...(parsed.initiative || {}) },
        socials: { ...DEFAULT_SITE_DATA.socials, ...(parsed.socials || {}) },
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_SITE_DATA;
}

export default function App() {
  const [siteData, setSiteData] = useState<PortfolioSiteData>(loadInitialData);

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
  }, [siteData.theme]);

  useEffect(() => {
    document.title = `${siteData.name} — Graphic Designer & Learning Enthusiast`;
  }, [siteData.name]);

  const persistData = (nextData: PortfolioSiteData) => {
    setSiteData(nextData);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextData));
    } catch {
      // Ignore quota exceeded warnings if oversized media is uploaded
    }
  };

  const handleResetAll = () => {
    setSiteData(DEFAULT_SITE_DATA);
    setActivePageId('home');
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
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
    setStudioState({ open: true, tab });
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

  const activeCustomPage =
    activePageId !== 'home'
      ? siteData.customPages.find((p) => p.id === activePageId) || null
      : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-white dark:bg-[#060E1F] text-[var(--brand-primary)] dark:text-slate-100 transition-colors">
        <Navbar
          name={siteData.name}
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          hasCv={Boolean(siteData.cvDataUrl)}
          onDownloadCv={handleDownloadCvAction}
          onOpenCustomizer={() => openEditor('theme')}
          customPages={siteData.customPages}
          activePageId={activeCustomPage ? activeCustomPage.id : 'home'}
          onSelectPage={handleSelectPage}
        />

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
                  onBackHome={() => handleSelectPage('home')}
                  onEditPage={() => openEditor('pages')}
                  onDeletePage={(pageId) => {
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
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22, ease: CORPORATE_EASE }}
              >
                <HeroSection
                  name={siteData.name}
                  heroBadge={siteData.heroBadge}
                  heroIntro={siteData.heroIntro}
                  portraitDataUrl={siteData.portraitDataUrl}
                  socials={siteData.socials}
                  headingScale={siteData.theme.headingScale}
                  onOpenPortraitEditor={() =>
                    setQuickImageEditor({
                      title: 'Hero Portrait — Zoom, Position & Crop',
                      imageUrl: siteData.portraitDataUrl,
                      aspectRatio: 1,
                      shape: 'circle',
                      onSave: (croppedUrl) =>
                        persistData({ ...siteData, portraitDataUrl: croppedUrl }),
                      onRemove: () =>
                        persistData({ ...siteData, portraitDataUrl: null }),
                    })
                  }
                  onConfigureSocials={() => openEditor('identity')}
                />

                {siteData.sectionVisibility.highlights && (
                  <HighlightsStrip highlights={siteData.highlights} />
                )}

                {siteData.sectionVisibility.portfolio && (
                  <PortfolioSection
                    projects={siteData.projects}
                    onSelectProject={(project) => setSelectedProject(project)}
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
                    onConfigureInitiative={() => openEditor('identity')}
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
          onSelectPage={handleSelectPage}
          onConfigureSocials={() => openEditor('identity')}
          onOpenContentStudio={() => openEditor('theme')}
          onOpenPrivacy={() => setInfoModalMode('privacy')}
          onOpenSitemap={() => setInfoModalMode('sitemap')}
        />

        <ProjectDetailModal
          project={selectedProject}
          onClose={() => setSelectedProject(null)}
          onEditProject={() => {
            if (!selectedProject) {
              openEditor('projects');
              return;
            }
            const targetProject = selectedProject;
            setQuickImageEditor({
              title: `Zoom & Crop: ${targetProject.title}`,
              imageUrl: targetProject.imageUrl,
              aspectRatio: 4 / 3,
              shape: 'rect',
              onSave: (croppedUrl) => {
                persistData({
                  ...siteData,
                  projects: siteData.projects.map((p) =>
                    p.id === targetProject.id ? { ...p, imageUrl: croppedUrl } : p
                  ),
                });
              },
            });
          }}
        />

        <ArticleDetailModal
          article={selectedArticle}
          authorName={siteData.name}
          onClose={() => setSelectedArticle(null)}
          onEditArticle={() => openEditor('articles')}
        />

        <LearningDetailModal
          track={selectedTrack}
          onClose={() => setSelectedTrack(null)}
        />

        <CvModal
          isOpen={cvModalOpen}
          name={siteData.name}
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

        <ContentStudioModal
          isOpen={studioState.open}
          initialTab={studioState.tab}
          data={siteData}
          onUpdate={persistData}
          onResetAll={handleResetAll}
          onOpenCustomPage={(pageId) => handleSelectPage(pageId)}
          onClose={() => setStudioState((prev) => ({ ...prev, open: false }))}
        />

        <ImageEditorModal
          isOpen={Boolean(quickImageEditor)}
          initialImageUrl={quickImageEditor?.imageUrl || null}
          title={quickImageEditor?.title}
          aspectRatio={quickImageEditor?.aspectRatio}
          shape={quickImageEditor?.shape}
          onSave={(croppedUrl) => {
            quickImageEditor?.onSave(croppedUrl);
            setQuickImageEditor(null);
          }}
          onRemove={
            quickImageEditor?.onRemove
              ? () => {
                  quickImageEditor.onRemove?.();
                  setQuickImageEditor(null);
                }
              : undefined
          }
          onClose={() => setQuickImageEditor(null)}
        />
      </div>
    </MotionConfig>
  );
}
