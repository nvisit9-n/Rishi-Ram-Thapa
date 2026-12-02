import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Landmark,
  Layers,
  Mail,
  Pencil,
  Trash2,
  User,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { CmsArticle } from '../data/knowledgeDefaults';
import { PortfolioProject, PortfolioSiteData } from '../data/siteData';
import { usePageSeo } from '../utils/seo';
import { CORPORATE_EASE, SectionReveal, StaggerItem } from '../components/MotionPrimitives';
import { ResilientImage } from '../components/ResilientImage';
import { SocialIcons } from '../components/SocialIcons';

interface HomePageProps {
  siteData: PortfolioSiteData;
  articles: CmsArticle[];
  projects: PortfolioProject[];
  isPortraitLoading: boolean;
  isOwner: boolean;
  onOpenPortraitEditor: () => void;
  onDeletePortrait: () => void;
  onConfigureSocials: () => void;
  onSelectProject: (project: PortfolioProject) => void;
}

const AREAS_OF_INTEREST = [
  {
    title: 'Creative & Design',
    description:
      'Brand identity systems, social campaigns, editorial print layouts, and visual storytelling crafted with clarity.',
    to: '/portfolio',
    cta: 'View Portfolio',
    icon: Layers,
  },
  {
    title: 'Loksewa & NRB',
    description:
      'Structured study notes, Constitution & Governance summaries, NRB frameworks, and 5/10-mark model answers.',
    to: '/loksewa',
    cta: 'Study Guides',
    icon: Landmark,
  },
  {
    title: 'Finance & Knowledge',
    description:
      'Nepal Rastra Bank monetary policy insights, commercial banking concepts, fiscal policy, and practice MCQs.',
    to: '/nrb',
    cta: 'Explore Banking',
    icon: Briefcase,
  },
  {
    title: 'Research & Publications',
    description:
      'Long-form essays, economic analysis, downloadable reference PDFs, and curated institutional notes.',
    to: '/knowledge',
    cta: 'Read Knowledge Hub',
    icon: BookOpen,
  },
];

export function HomePage({
  siteData,
  articles,
  projects,
  isPortraitLoading,
  isOwner,
  onOpenPortraitEditor,
  onDeletePortrait,
  onConfigureSocials,
  onSelectProject,
}: HomePageProps) {
  usePageSeo({
    title: `${siteData.name} — Designing Ideas. Learning Every Day.`,
    description:
      'Graphic Designer, Finance Learner, and Loksewa Aspirant — portfolio works, Loksewa notes, NRB banking guides, and publications.',
    path: '/',
    breadcrumbs: [{ name: 'Home', path: '/' }],
  });

  const portraitImgRef = useRef<HTMLImageElement | null>(null);
  const [loadedPortraitSrc, setLoadedPortraitSrc] = useState<string | null>(null);
  const [confirmDeletePortrait, setConfirmDeletePortrait] = useState(false);

  const portraitDataUrl = siteData.portraitDataUrl;
  const isPortraitLoaded = Boolean(portraitDataUrl && loadedPortraitSrc === portraitDataUrl);

  useEffect(() => {
    const el = portraitImgRef.current;
    if (portraitDataUrl && el && el.complete && el.naturalWidth > 0) {
      setLoadedPortraitSrc(portraitDataUrl);
    }
    setConfirmDeletePortrait(false);
  }, [portraitDataUrl]);

  const publishedArticles = articles
    .filter((a) => a.status === 'published')
    .slice(0, 3);

  const featuredExplicit = projects.filter((p) => p.featured);
  const featuredProjects = (featuredExplicit.length > 0 ? featuredExplicit : projects).slice(0, 3);

  const headlineClass =
    siteData.theme.headingScale === 'compact'
      ? 'text-[clamp(2.1rem,3.6vw,3.15rem)]'
      : siteData.theme.headingScale === 'editorial'
      ? 'text-[clamp(2.6rem,4.8vw,4.15rem)]'
      : 'text-[clamp(2.35rem,4.2vw,3.65rem)]';

  return (
    <div>
      {/* SECTION 2: HERO */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-12 pb-14 lg:pt-20 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-10 lg:gap-16">
          <div className="lg:col-span-7 flex flex-col justify-between py-1">
            <div className="space-y-6">
              <div className="flex items-center gap-3 text-xs font-medium tracking-wide text-[#687386] dark:text-slate-400">
                <span className="w-6 h-px bg-[var(--brand-accent)]" aria-hidden="true" />
                <span>{siteData.tagline || 'Creativity. Knowledge. Growth.'}</span>
              </div>

              <h1
                className={`${headlineClass} font-extrabold leading-[1.08] text-[var(--brand-primary)] dark:text-white`}
              >
                <span className="block">Designing Ideas.</span>
                <span className="block text-[var(--brand-accent)]">Learning Every Day.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#252B36]/85 dark:text-slate-300 leading-relaxed max-w-xl">
                {siteData.heroIntro}
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link
                  to="/portfolio"
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 hover:-translate-y-0.5 rounded-md transition-all duration-200 whitespace-nowrap"
                >
                  <span>View Portfolio</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>

                <Link
                  to="/knowledge"
                  className="inline-flex items-center justify-center px-6 py-3 min-h-[44px] text-sm font-semibold text-[var(--brand-primary)] dark:text-slate-100 bg-white dark:bg-[#0B1933] border border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 hover:-translate-y-0.5 rounded-md transition-all duration-200 whitespace-nowrap"
                >
                  Explore Knowledge
                </Link>
              </div>
            </div>

            <div className="mt-10 pt-6 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <SocialIcons
                socials={siteData.socials}
                isOwner={isOwner}
                onConfigureSocials={onConfigureSocials}
              />
              <span className="font-mono text-[11px] text-[#687386] dark:text-slate-400">
                Design · Banking &amp; Finance · Loksewa Study
              </span>
            </div>
          </div>

          {/* Portrait Panel */}
          <div className="lg:col-span-5">
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="relative h-full min-h-[380px] lg:min-h-[440px] bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 overflow-hidden p-7 sm:p-9 flex flex-col justify-between group"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 460 500"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <circle cx="230" cy="215" r="150" fill="var(--brand-accent)" fillOpacity="0.07" />
                <circle
                  cx="230"
                  cy="215"
                  r="178"
                  fill="none"
                  stroke="var(--brand-accent)"
                  strokeOpacity="0.18"
                  strokeWidth="1"
                />
                <line x1="230" y1="20" x2="230" y2="480" stroke="currentColor" strokeOpacity="0.04" />
                <line x1="20" y1="215" x2="440" y2="215" stroke="currentColor" strokeOpacity="0.04" />
              </svg>

              <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-[#687386] dark:text-slate-400">
                <span>rishiramthapa.com.np</span>
                {isOwner && (
                  <button
                    type="button"
                    onClick={onOpenPortraitEditor}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity text-[11px] font-sans font-semibold text-[var(--brand-accent)] hover:underline"
                  >
                    {portraitDataUrl ? 'Edit Portrait' : 'Upload Portrait'}
                  </button>
                )}
              </div>

              <div className="relative z-10 my-auto flex flex-col items-center justify-center py-4">
                {portraitDataUrl ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.3, ease: CORPORATE_EASE }}
                    className="w-52 h-52 sm:w-60 sm:h-60 rounded-full overflow-hidden border-[5px] border-white dark:border-[#071021] shadow-md bg-white"
                  >
                    <img
                      ref={portraitImgRef}
                      src={portraitDataUrl}
                      alt={`${siteData.name} portrait`}
                      loading="eager"
                      decoding="sync"
                      fetchPriority="high"
                      onLoad={() => setLoadedPortraitSrc(portraitDataUrl)}
                      className={`w-full h-full object-cover ${
                        portraitDataUrl.startsWith('data:') || isPortraitLoaded
                          ? 'opacity-100'
                          : 'opacity-0 transition-opacity duration-200'
                      }`}
                    />
                  </motion.div>
                ) : isPortraitLoading ? (
                  <div className="w-52 h-52 sm:w-60 sm:h-60 rounded-full border-[5px] border-white dark:border-[#071021] shadow-md bg-slate-200/80 dark:bg-slate-800/80 animate-pulse" />
                ) : (
                  <div className="w-52 h-52 sm:w-60 sm:h-60 rounded-full border border-slate-300/80 dark:border-slate-700 bg-white/95 dark:bg-[#071021]/95 shadow-sm flex flex-col items-center justify-center text-center p-6">
                    <div className="w-12 h-12 rounded-full bg-[var(--brand-accent)]/10 text-[var(--brand-accent)] flex items-center justify-center mb-3">
                      <User className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <span className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
                      {siteData.name}
                    </span>
                    <span className="mt-1 text-[11px] text-[#687386] dark:text-slate-400">
                      Graphic Designer &amp; Finance Learner
                    </span>
                  </div>
                )}

                {isOwner && (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={onOpenPortraitEditor}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--brand-primary)] dark:text-slate-200 bg-white/90 dark:bg-[#071021]/90 border border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md transition-colors"
                    >
                      <Pencil className="w-3 h-3 text-[var(--brand-accent)]" aria-hidden="true" />
                      <span>{portraitDataUrl ? 'Edit Photo' : 'Upload Photo'}</span>
                    </button>
                    {portraitDataUrl && (
                      confirmDeletePortrait ? (
                        <div className="inline-flex items-center gap-1 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-md px-2 py-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeletePortrait(false);
                              onDeletePortrait();
                            }}
                            className="text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:underline px-1"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePortrait(false)}
                            className="text-[11px] text-slate-500 px-1"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePortrait(true)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-white/90 dark:bg-[#071021]/90 border border-slate-200 dark:border-slate-700 hover:border-rose-400 rounded-md transition-colors"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>Delete Photo</span>
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>

              <div className="relative z-10 flex items-center justify-between pt-3 border-t border-slate-200/70 dark:border-slate-800 text-[11px] text-[#687386] dark:text-slate-400">
                <span>Creative &amp; Analytical Practice</span>
                <span className="font-semibold text-[var(--brand-primary)] dark:text-white">
                  {siteData.name}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: ABOUT PREVIEW */}
      <section className="border-t border-slate-200/80 dark:border-slate-800/80 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-16 lg:py-20 transition-colors">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <SectionReveal>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              <div className="lg:col-span-5">
                <div className="text-xs font-mono text-[var(--brand-accent)]">
                  About Profile
                </div>
                <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--brand-primary)] dark:text-white">
                  Creativity grounded in continuous study.
                </h2>
              </div>

              <div className="lg:col-span-7 space-y-5">
                <p className="text-base text-[#252B36] dark:text-slate-200 leading-relaxed">
                  {siteData.about.introduction}
                </p>
                <p className="text-sm text-[#687386] dark:text-slate-400 leading-relaxed">
                  {siteData.about.personalJourney || siteData.about.careerGoalsPlaceholder}
                </p>
                <div className="pt-1">
                  <Link
                    to="/about"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--brand-accent)] hover:underline"
                  >
                    <span>Read Full Background &amp; Vision</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </SectionReveal>
        </div>
      </section>

      {/* SECTION 4: AREAS OF INTEREST (4 DESTINATIONS) */}
      <section className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#071021] py-16 lg:py-20 transition-colors">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <SectionReveal>
            <div className="max-w-2xl">
              <div className="text-xs font-mono text-[var(--brand-accent)]">
                Focus Areas
              </div>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--brand-primary)] dark:text-white">
                Four Disciplines, One Cohesive Platform
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {AREAS_OF_INTEREST.map((area, index) => {
                const Icon = area.icon;
                return (
                  <StaggerItem key={area.to} index={index}>
                    <Link
                      to={area.to}
                      style={{ borderRadius: 'var(--radius-card)' }}
                      className="group h-full flex flex-col justify-between p-6 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 hover:border-[var(--brand-accent)]/60 transition-all duration-200"
                    >
                      <div>
                        <div className="w-9 h-9 rounded-md bg-white dark:bg-[#071021] border border-slate-200/80 dark:border-slate-800 flex items-center justify-center text-[var(--brand-accent)] mb-4">
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <h3 className="text-base font-bold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] transition-colors">
                          {area.title}
                        </h3>
                        <p className="mt-2 text-sm text-[#687386] dark:text-slate-300 leading-relaxed">
                          {area.description}
                        </p>
                      </div>

                      <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)]">
                        <span>{area.cta}</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                      </div>
                    </Link>
                  </StaggerItem>
                );
              })}
            </div>
          </SectionReveal>
        </div>
      </section>

      {/* SECTION 5: LATEST PUBLICATIONS (STRICTLY 3 ARTICLES) */}
      <section className="border-t border-slate-200/80 dark:border-slate-800/80 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-16 lg:py-20 transition-colors">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <SectionReveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-[var(--brand-accent)]">
                  Editorial &amp; Research
                </div>
                <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--brand-primary)] dark:text-white">
                  Latest Publications
                </h2>
              </div>

              <Link
                to="/blog"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-accent)] hover:underline whitespace-nowrap"
              >
                <span>All Articles &amp; Notes</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
              {publishedArticles.map((article, index) => (
                <StaggerItem key={article.id} index={index}>
                  <Link
                    to={`/blog/${article.slug}`}
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className="group h-full flex flex-col bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 hover:border-[var(--brand-accent)]/60 overflow-hidden transition-all duration-200"
                  >
                    {article.featuredImage && (
                      <div className="aspect-[16/10] bg-slate-100 dark:bg-[#071021] overflow-hidden border-b border-slate-200/70 dark:border-slate-800">
                        <ResilientImage
                          src={article.featuredImage}
                          alt={article.title}
                          priority
                          fallbackLabel={article.category}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      </div>
                    )}

                    <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-[#687386] dark:text-slate-400 tabular-nums">
                          <span className="font-medium text-[var(--brand-accent)]">
                            {article.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{article.publishedDate || 'Recent'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{article.readTime}</span>
                        </div>

                        <h3 className="mt-2.5 text-base font-bold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] transition-colors leading-snug">
                          {article.title}
                        </h3>

                        <p className="mt-2 text-sm text-[#687386] dark:text-slate-300 leading-relaxed line-clamp-3">
                          {article.excerpt}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)]">
                        <span>Read Article</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                    </div>
                  </Link>
                </StaggerItem>
              ))}
            </div>
          </SectionReveal>
        </div>
      </section>

      {/* SECTION 6: FEATURED PORTFOLIO (STRICTLY 3 SELECTED PROJECTS) */}
      <section className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#071021] py-16 lg:py-20 transition-colors">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <SectionReveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-[var(--brand-accent)]">
                  Selected Works
                </div>
                <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--brand-primary)] dark:text-white">
                  Featured Portfolio
                </h2>
              </div>

              <Link
                to="/portfolio"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-accent)] hover:underline whitespace-nowrap"
              >
                <span>Explore Full Portfolio ({projects.length})</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
              {featuredProjects.map((project, index) => (
                <StaggerItem key={project.id} index={index}>
                  <button
                    type="button"
                    onClick={() => onSelectProject(project)}
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className="group w-full h-full text-left flex flex-col bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 hover:border-[var(--brand-accent)]/60 overflow-hidden transition-all duration-200"
                  >
                    <div
                      className={`${
                        project.thumbnailRatio === '6:7'
                          ? 'aspect-[6/7]'
                          : project.thumbnailRatio === '1:1'
                          ? 'aspect-square'
                          : project.thumbnailRatio === '16:9'
                          ? 'aspect-video'
                          : 'aspect-[4/3]'
                      } w-full bg-slate-100 dark:bg-[#071021] overflow-hidden border-b border-slate-200/70 dark:border-slate-800`}
                    >
                      <ResilientImage
                        src={project.imageUrl}
                        alt={project.title}
                        priority
                        fallbackLabel={project.category}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>

                    <div className="p-6 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-[#687386] dark:text-slate-400 tabular-nums">
                          <span className="font-medium text-[var(--brand-accent)]">
                            {project.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{project.yearLabel}</span>
                        </div>
                        <h3 className="mt-2 text-base font-bold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] transition-colors">
                          {project.title}
                        </h3>
                        <p className="mt-1.5 text-sm text-[#687386] dark:text-slate-300 leading-relaxed line-clamp-2">
                          {project.shortDescription}
                        </p>
                      </div>

                      <div className="pt-2 text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200 group-hover:text-[var(--brand-accent)] inline-flex items-center gap-1.5">
                        <span>Inspect Project</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                    </div>
                  </button>
                </StaggerItem>
              ))}
            </div>
          </SectionReveal>
        </div>
      </section>

      {/* SECTION 7: PROFESSIONAL CONTACT CTA */}
      <section className="bg-[var(--brand-primary)] text-white border-t border-slate-800 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl space-y-3">
            <div className="text-xs font-mono text-blue-300">
              Professional Communication
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Have a creative brief, collaboration, or study question?
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Reach out directly for graphic design commissions, visual communication systems, or shared research notes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              <span>Send an Inquiry</span>
            </Link>
            <Link
              to="/quiz"
              className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-white border border-white/25 hover:bg-white/10 rounded-md transition-colors whitespace-nowrap"
            >
              <span>Try MCQ Practice</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
