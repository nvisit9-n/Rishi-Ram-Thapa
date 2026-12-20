import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Briefcase,
  ExternalLink,
  Landmark,
  Mail,
  Pencil,
  Trash2,
  TrendingUp,
  User,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CmsArticle } from '../data/knowledgeDefaults';
import { PortfolioProject, PortfolioSiteData } from '../data/siteData';
import { usePageSeo } from '../utils/seo';
import { getSafeExternalUrl } from '../utils/url';
import { SectionReveal, StaggerItem } from '../components/MotionPrimitives';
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
  onConfigureInitiative: () => void;
  onSelectProject: (project: PortfolioProject) => void;
}

const CORE_ABOUT_PILLARS = [
  'Graphic Design',
  'Management Studies',
  'Banking & Financial Literacy',
  'Economics & Policy Analysis',
  'Loksewa Preparation',
  'Research & Knowledge Sharing',
];

const LEARNING_DESTINATIONS = [
  {
    title: 'Banking & Finance',
    description:
      'Nepal Rastra Bank directives, monetary instruments, BAFIA 2073, and commercial banking study guides.',
    to: '/nrb',
    cta: 'Explore NRB & Banking',
    icon: Landmark,
  },
  {
    title: 'Management & Leadership',
    description:
      'Organizational behavior, strategic planning, administrative workflows, and institutional decision discipline.',
    to: '/learning',
    cta: 'Open Learning Hub',
    icon: Briefcase,
  },
  {
    title: 'Economics & Public Policy',
    description:
      'Macroeconomic indicators, national budget analysis, fiscal frameworks, and development planning briefs.',
    to: '/knowledge',
    cta: 'Read Knowledge Hub',
    icon: TrendingUp,
  },
  {
    title: 'Loksewa Preparation & Research',
    description:
      'Syllabus-aligned Constitution & Governance notes, 5/10-mark model answers, and interactive topic MCQs.',
    to: '/loksewa',
    cta: 'Study Loksewa Notes',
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
  onConfigureInitiative,
  onSelectProject,
}: HomePageProps) {
  usePageSeo({
    title: `${siteData.name} — Designing Ideas. Learning Every Day.`,
    description:
      'Graphic Designer, Loksewa Aspirant, Management & Banking Learner, and Research Enthusiast — creative portfolio, Banking Tayari Nepal, study notes, and insights.',
    path: '/',
    breadcrumbs: [{ name: 'Home', path: '/' }],
  });

  const [confirmDeletePortrait, setConfirmDeletePortrait] = useState(false);
  const reduceMotion = useReducedMotion();
  const portraitDataUrl = siteData.portraitDataUrl;

  useEffect(() => {
    setConfirmDeletePortrait(false);
  }, [portraitDataUrl]);

  const publishedArticles = articles
    .filter((a) => a.status === 'published')
    .slice(0, 3);

  const featuredExplicit = projects.filter((p) => p.featured);
  const featuredProjects = (
    featuredExplicit.length > 0 ? featuredExplicit : projects
  ).slice(0, 3);

  const { sectionVisibility, initiative, skills } = siteData;

  const headlineClass =
    siteData.theme.headingScale === 'compact'
      ? 'text-[clamp(2.15rem,3.6vw,3.2rem)]'
      : siteData.theme.headingScale === 'editorial'
      ? 'text-[clamp(2.6rem,4.8vw,4.15rem)]'
      : 'text-[clamp(2.4rem,4.2vw,3.65rem)]';

  return (
    <div className="bg-white dark:bg-[#071021] transition-colors">
      {/* A. HERO SECTION */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-9 pb-14 sm:pt-14 sm:pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-14">
          {/* Left Column: Brand Typography & CTAs */}
          <SectionReveal className="lg:col-span-7 flex flex-col justify-between space-y-7">
            <div className="space-y-5 sm:space-y-6">
              <div className="inline-flex items-center gap-2 text-[10px] sm:text-xs font-mono tracking-[0.04em] sm:tracking-[0.12em] text-[#64748B] dark:text-slate-400">
                <span className="w-4 sm:w-6 h-px bg-[var(--brand-accent)] shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">
                  {siteData.heroBadge || 'DESIGNER · LEARNER · RESEARCH ENTHUSIAST'}
                </span>
              </div>

              <h1
                className={`${headlineClass} font-extrabold leading-[1.08] text-[var(--brand-primary)] dark:text-white`}
              >
                <motion.span
                  className="block"
                  initial={reduceMotion ? false : { opacity: 0, y: 34, rotateX: -12 }}
                  animate={{ opacity: 1, y: 0, rotateX: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.9, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  style={{ transformOrigin: 'left bottom' }}
                >
                  Designing Ideas.
                </motion.span>
                <motion.span
                  className="block"
                  initial={reduceMotion ? false : { opacity: 0, y: 34, rotateX: -12 }}
                  animate={{ opacity: 1, y: 0, rotateX: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.9, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  style={{ transformOrigin: 'left bottom' }}
                >
                  <span className="text-[var(--brand-accent)]">Learning</span> Every Day.
                </motion.span>
              </h1>

              <motion.p
                initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.7, delay: 0.48, ease: [0.22, 1, 0.36, 1] }}
                className="text-base sm:text-lg text-[#17243A]/85 dark:text-slate-300 leading-relaxed max-w-xl"
              >
                {siteData.heroIntro}
              </motion.p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  to="/portfolio"
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 hover:-translate-y-0.5 rounded-md transition-all duration-200 whitespace-nowrap"
                >
                  <span>View Portfolio</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>

                <Link
                  to="/learning"
                  className="inline-flex items-center justify-center px-6 py-3 min-h-[44px] text-sm font-semibold text-[var(--brand-primary)] dark:text-slate-100 bg-white dark:bg-[#0B1933] border border-[#CBD5E1] dark:border-slate-700 hover:border-[var(--brand-primary)] dark:hover:border-slate-500 hover:-translate-y-0.5 rounded-md transition-all duration-200 whitespace-nowrap"
                >
                  Explore Learning
                </Link>
              </div>
            </div>

            <div className="pt-5 border-t border-[#E8EDF4] dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <SocialIcons
                socials={siteData.socials}
                isOwner={isOwner}
                onConfigureSocials={onConfigureSocials}
              />
              <span className="font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                Design · Banking &amp; Management · Loksewa Research
              </span>
            </div>
          </SectionReveal>

          {/* Right Column: CONCEPT D — REFINED CIRCULAR PORTRAIT */}
          <SectionReveal delay={0.08} className="lg:col-span-5 flex flex-col items-center justify-center relative py-2">
            {/* Subtle light-blue ambient glow */}
            <div
              aria-hidden="true"
              className="absolute w-72 h-72 sm:w-80 sm:h-80 rounded-full bg-[var(--brand-accent)]/[0.08] dark:bg-[var(--brand-accent)]/[0.14] blur-3xl pointer-events-none"
            />

            {/* Single thin navy-blue outer ring + clean white border around uploaded portrait */}
            <div className="relative z-10 p-2 rounded-full border border-[var(--brand-primary)]/85 dark:border-slate-500/80 bg-white/90 dark:bg-[#071021]/90">
              {portraitDataUrl ? (
                <div className="w-60 h-60 sm:w-72 sm:h-72 rounded-full overflow-hidden border-[6px] border-white dark:border-[#0B1933] bg-white">
                  <img
                    src={portraitDataUrl}
                    alt={`${siteData.name} — Graphic Designer and Lifelong Learner`}
                    loading="eager"
                    decoding="sync"
                    fetchPriority="high"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : isPortraitLoading ? (
                <div className="w-60 h-60 sm:w-72 sm:h-72 rounded-full border-[6px] border-white dark:border-[#0B1933] bg-[#F7F9FC] dark:bg-slate-800 animate-pulse" />
              ) : (
                <div className="w-60 h-60 sm:w-72 sm:h-72 rounded-full border-[6px] border-white dark:border-[#0B1933] bg-[#F7F9FC] dark:bg-[#0B1933] flex flex-col items-center justify-center text-center p-6">
                  <div className="w-12 h-12 rounded-full bg-[var(--brand-accent)]/10 text-[var(--brand-accent)] flex items-center justify-center mb-3">
                    <User className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <span className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                    {siteData.name}
                  </span>
                  <span className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                    Graphic Designer &amp; Loksewa Aspirant
                  </span>
                </div>
              )}
            </div>

            {/* Small refined identity caption */}
            <div className="relative z-10 mt-5 text-center space-y-0.5">
              <div className="text-sm font-bold text-[var(--brand-primary)] dark:text-white tracking-tight">
                {siteData.name}
              </div>
              <div className="text-xs text-[#64748B] dark:text-slate-400">
                Graphic Designer · Management &amp; Banking Learner
              </div>
            </div>

            {/* Subtle owner-only portrait controls */}
            {isOwner && (
              <div className="relative z-10 mt-3 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onOpenPortraitEditor}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--brand-primary)] dark:text-slate-200 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md transition-colors"
                >
                  <Pencil className="w-3 h-3 text-[var(--brand-accent)]" aria-hidden="true" />
                  <span>{portraitDataUrl ? 'Edit Portrait' : 'Upload Portrait'}</span>
                </button>
                {portraitDataUrl &&
                  (confirmDeletePortrait ? (
                    <div className="inline-flex items-center gap-1 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-md px-2 py-1">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeletePortrait(false);
                          onDeletePortrait();
                        }}
                        className="text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:underline px-1"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePortrait(false)}
                        className="text-[11px] text-[#64748B] px-1"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePortrait(true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 hover:border-rose-400 rounded-md transition-colors"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  ))}
              </div>
            )}
          </SectionReveal>
        </div>
      </section>

      {/* B. ABOUT PREVIEW */}
      {sectionVisibility.about && (
        <section className="border-t border-[#E8EDF4] dark:border-slate-800/80 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-16 lg:py-20 transition-colors">
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <SectionReveal>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
                {/* Left: Heading & Lead Summary */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="text-xs font-mono text-[var(--brand-accent)]">
                    About Profile
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[var(--brand-primary)] dark:text-white leading-tight">
                    Creativity grounded in continuous study.
                  </h2>
                  <p className="text-sm sm:text-base text-[#17243A]/90 dark:text-slate-200 leading-relaxed">
                    {siteData.about.introduction}
                  </p>
                  <div className="pt-2">
                    <Link
                      to="/about"
                      className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--brand-accent)] hover:underline"
                    >
                      <span>Read Full Biography</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                {/* Right: 2x2 Editorial Hierarchy Matrix */}
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className="p-5 sm:p-6 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-2"
                  >
                    <div className="text-xs font-mono text-[var(--brand-accent)] tabular-nums">
                      01 · Professional Identity
                    </div>
                    <h3 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                      Graphic Designer &amp; Lifelong Learner
                    </h3>
                    <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                      Combining graphic design and visual communication with structured study across Loksewa, management, banking, and public-sector research.
                    </p>
                  </div>

                  <div
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className="p-5 sm:p-6 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-2"
                  >
                    <div className="text-xs font-mono text-[var(--brand-accent)] tabular-nums">
                      02 · Education
                    </div>
                    <h3 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                      Academic &amp; Study Foundation
                    </h3>
                    <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                      {siteData.about.educationPlaceholder &&
                      !siteData.about.educationPlaceholder.toLowerCase().includes('site customizer') &&
                      !siteData.about.educationPlaceholder.toLowerCase().includes('update academic credentials') &&
                      !siteData.about.educationPlaceholder.toLowerCase().includes('kept blank until verified')
                        ? siteData.about.educationPlaceholder
                        : 'Ongoing academic and self-directed study across Management, Economics, Banking Systems, and Public Administration.'}
                    </p>
                  </div>

                  <div
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className="p-5 sm:p-6 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-2"
                  >
                    <div className="text-xs font-mono text-[var(--brand-accent)] tabular-nums">
                      03 · Creative Journey
                    </div>
                    <h3 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                      Visual Craft &amp; Communication
                    </h3>
                    <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                      {siteData.about.personalJourney || siteData.about.designExpertise}
                    </p>
                  </div>

                  <div
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className="p-5 sm:p-6 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-2"
                  >
                    <div className="text-xs font-mono text-[var(--brand-accent)] tabular-nums">
                      04 · Learning Interests
                    </div>
                    <h3 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                      Management, Banking, Economics &amp; Loksewa
                    </h3>
                    <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                      {siteData.about.financeFocus || siteData.about.interestsSummary}
                    </p>
                  </div>
                </div>
              </div>

              {/* Subtle bottom focus line */}
              <div className="mt-8 pt-6 border-t border-[#E8EDF4] dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B] dark:text-slate-400">
                <span className="font-mono text-[11px] text-[var(--brand-primary)] dark:text-slate-300">
                  Core Focus Areas
                </span>
                <span>{CORE_ABOUT_PILLARS.join(' · ')}</span>
              </div>
            </SectionReveal>
          </div>
        </section>
      )}

      {/* C. SELECTED CREATIVE WORKS */}
      {sectionVisibility.portfolio && (
        <section className="border-t border-[#E8EDF4] dark:border-slate-800/80 bg-white dark:bg-[#071021] py-16 lg:py-20 transition-colors">
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <SectionReveal>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-[var(--brand-accent)]">
                    PORTFOLIO SHOWCASE
                  </div>
                  <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--brand-primary)] dark:text-white">
                    Selected Creative Works
                  </h2>
                </div>

                <Link
                  to="/portfolio"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-accent)] hover:underline whitespace-nowrap"
                >
                  <span>Explore All Projects ({projects.length})</span>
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
                      className="group w-full h-full text-left flex flex-col bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 overflow-hidden transition-all duration-200"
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
                        } w-full bg-slate-100 dark:bg-[#071021] overflow-hidden border-b border-[#E8EDF4] dark:border-slate-800`}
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
                          <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                            <span className="font-medium text-[var(--brand-accent)]">
                              {project.category}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{project.yearLabel}</span>
                          </div>
                          <h3 className="mt-2 text-base font-bold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] transition-colors">
                            {project.title}
                          </h3>
                          <p className="mt-1.5 text-sm text-[#64748B] dark:text-slate-300 leading-relaxed line-clamp-2">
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
      )}

      {/* D. LEARNING BEYOND DESIGN */}
      {sectionVisibility.learning && (
        <section className="border-t border-[#E8EDF4] dark:border-slate-800/80 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-16 lg:py-20 transition-colors">
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <SectionReveal>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="max-w-2xl">
                  <div className="text-xs font-mono text-[var(--brand-accent)]">
                    CONTINUOUS STUDY
                  </div>
                  <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--brand-primary)] dark:text-white">
                    Learning Beyond Design
                  </h2>
                </div>

                <Link
                  to="/learning"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-accent)] hover:underline whitespace-nowrap"
                >
                  <span>Explore Learning Hub</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {LEARNING_DESTINATIONS.map((area, index) => {
                  const Icon = area.icon;
                  return (
                    <StaggerItem key={area.title} index={index}>
                      <Link
                        to={area.to}
                        style={{ borderRadius: 'var(--radius-card)' }}
                        className="group h-full flex flex-col justify-between p-6 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 transition-all duration-200"
                      >
                        <div>
                          <div className="w-9 h-9 rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 flex items-center justify-center text-[var(--brand-accent)] mb-4">
                            <Icon className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <h3 className="text-base font-bold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] transition-colors">
                            {area.title}
                          </h3>
                          <p className="mt-2 text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                            {area.description}
                          </p>
                        </div>

                        <div className="mt-5 pt-4 border-t border-[#E8EDF4] dark:border-slate-800 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)]">
                          <span>{area.cta}</span>
                          <ArrowRight
                            className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </div>
                      </Link>
                    </StaggerItem>
                  );
                })}
              </div>
            </SectionReveal>
          </div>
        </section>
      )}

      {/* E. FEATURED INITIATIVE — BANKING TAYARI NEPAL */}
      {sectionVisibility.initiative && (
        <section
          aria-label="Featured Initiative"
          className="border-t border-[#E8EDF4] dark:border-slate-800/80 bg-white dark:bg-[#071021] py-16 lg:py-20 transition-colors"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <SectionReveal>
              <div
                style={{ borderRadius: 'var(--radius-card)' }}
                className="bg-[var(--brand-primary)] text-white border border-slate-800 overflow-hidden"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                  <div
                    className={`${
                      initiative.imageUrl ? 'lg:col-span-7' : 'lg:col-span-12'
                    } p-8 sm:p-10 lg:p-12 flex flex-col justify-between space-y-8`}
                  >
                    <div className="space-y-4">
                      <div className="inline-flex items-center gap-2 text-xs font-mono text-blue-300">
                        <BookMarked className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>FEATURED INITIATIVE</span>
                      </div>

                      <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white">
                        {initiative.name || 'Banking Tayari Nepal'}
                      </h2>

                      <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                        {initiative.description}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-5 border-t border-white/10">
                      {initiative.pillars.map((pillar, index) => (
                        <div key={pillar.title} className="space-y-1.5">
                          <div className="font-mono text-xs font-semibold text-blue-300 tabular-nums">
                            0{index + 1}.
                          </div>
                          <div className="text-sm font-bold text-white">
                            {pillar.title}
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {pillar.detail}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Link
                        to="/nrb"
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap"
                      >
                        <span>Explore Study Materials</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </Link>

                      {getSafeExternalUrl(initiative.platformUrl) ? (
                        <a
                          href={getSafeExternalUrl(initiative.platformUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-white border border-white/25 hover:bg-white/10 rounded-md transition-colors whitespace-nowrap"
                        >
                          <span>Visit Platform</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      ) : isOwner ? (
                        <button
                          type="button"
                          onClick={onConfigureInitiative}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-blue-200 border border-white/20 hover:bg-white/10 rounded-md transition-colors whitespace-nowrap"
                        >
                          <span>Edit Initiative in Admin</span>
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {initiative.imageUrl && (
                    <div className="relative lg:col-span-5 min-h-[260px] lg:min-h-full border-t lg:border-t-0 lg:border-l border-white/10 overflow-hidden bg-slate-900/60">
                      <ResilientImage
                        src={initiative.imageUrl}
                        alt={`${initiative.name} — Banking and Loksewa preparation resources`}
                        priority
                        fallbackLabel={initiative.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                </div>
              </div>
            </SectionReveal>
          </div>
        </section>
      )}

      {/* F. INSIGHTS & PERSPECTIVES (STRICTLY 3 ARTICLES) */}
      {sectionVisibility.insights && (
        <section className="border-t border-[#E8EDF4] dark:border-slate-800/80 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-16 lg:py-20 transition-colors">
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <SectionReveal>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-[var(--brand-accent)]">
                    WRITING &amp; RESEARCH
                  </div>
                  <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--brand-primary)] dark:text-white">
                    Insights &amp; Perspectives
                  </h2>
                </div>

                <Link
                  to="/insights"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-accent)] hover:underline whitespace-nowrap"
                >
                  <span>View All Insights</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
                {publishedArticles.map((article, index) => (
                  <StaggerItem key={article.id} index={index}>
                    <Link
                      to={`/blog/${article.slug}`}
                      style={{ borderRadius: 'var(--radius-card)' }}
                      className="group h-full flex flex-col bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 overflow-hidden transition-all duration-200"
                    >
                      {article.featuredImage && (
                        <div className="aspect-[16/10] bg-slate-100 dark:bg-[#071021] overflow-hidden border-b border-[#E8EDF4] dark:border-slate-800">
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
                          <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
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

                          <p className="mt-2 text-sm text-[#64748B] dark:text-slate-300 leading-relaxed line-clamp-3">
                            {article.excerpt}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[#E8EDF4] dark:border-slate-800 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)]">
                          <span>Read Insight</span>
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
      )}

      {/* G. SKILLS & TOOLS */}
      {sectionVisibility.skills && skills.length > 0 && (
        <section
          aria-label="Skills and Tools"
          className="border-t border-[#E8EDF4] dark:border-slate-800/80 bg-white dark:bg-[#071021] py-16 lg:py-20 transition-colors"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <SectionReveal>
              <div className="max-w-2xl">
                <div className="text-xs font-mono text-[var(--brand-accent)]">
                  PRACTICAL CRAFT
                </div>
                <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--brand-primary)] dark:text-white">
                  Skills &amp; Tools
                </h2>
              </div>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {skills.map((skill, idx) => (
                  <StaggerItem key={skill.id} index={idx}>
                    <div
                      style={{ borderRadius: 'var(--radius-card)' }}
                      className="p-5 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 flex items-start gap-4 hover:border-[var(--brand-accent)]/50 transition-colors"
                    >
                      <div className="w-10 h-10 rounded-md bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {skill.code}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white leading-snug">
                          {skill.name}
                        </h3>
                        <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                          {skill.focus}
                        </p>
                      </div>
                    </div>
                  </StaggerItem>
                ))}
              </div>
            </SectionReveal>
          </div>
        </section>
      )}

      {/* H. CONTACT CTA SECTION */}
      <section className="bg-[var(--brand-primary)] text-white border-t border-slate-800 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl space-y-3">
            <div className="text-xs font-mono text-blue-300">
              PROFESSIONAL COLLABORATION
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Let&apos;s Create Something Meaningful.
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Available for graphic design commissions, brand identity systems, visual communication projects, and collaborative research or learning initiatives.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              <span>Contact Me</span>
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
