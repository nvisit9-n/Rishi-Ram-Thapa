import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Download,
  GraduationCap,
  Landmark,
  Layers,
  Pencil,
  Target,
  User,
} from 'lucide-react';
import { PortfolioSiteData } from '../data/siteData';
import { usePageSeo } from '../utils/seo';
import { SectionReveal } from '../components/MotionPrimitives';
import { SocialIcons } from '../components/SocialIcons';

interface AboutPageProps {
  siteData: PortfolioSiteData;
  isOwner: boolean;
  onDownloadCv: () => void;
  onConfigureAbout: () => void;
}

function isPlaceholderEducationText(val?: string): boolean {
  const s = (val || '').trim().toLowerCase();
  if (!s) return true;
  return (
    s.includes('site customizer') ||
    s.includes('admin dashboard') ||
    s.includes('update academic credentials') ||
    s.includes('kept blank until verified')
  );
}

export function AboutPage({
  siteData,
  isOwner,
  onDownloadCv,
  onConfigureAbout,
}: AboutPageProps) {
  usePageSeo({
    title: `About ${siteData.name} — Graphic Designer, Finance Learner & Loksewa Aspirant`,
    description:
      'Professional biography, education, personal journey, graphic design background, Loksewa preparation, interests, and future goals of Rishi Ram Thapa.',
    path: '/about',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' },
    ],
  });

  const { about, skills, socials, portraitDataUrl } = siteData;
  const hasCustomEducation = !isPlaceholderEducationText(about.educationPlaceholder);

  return (
    <div className="bg-white dark:bg-[#071021] transition-colors">
      {/* Header Band */}
      <section className="border-b border-[#E8EDF4] dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-12 lg:py-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-8 space-y-5">
            <div className="inline-flex items-center gap-2.5 text-xs font-mono uppercase tracking-[0.12em] text-[var(--brand-accent)]">
              <span className="w-5 h-px bg-[var(--brand-accent)] shrink-0" aria-hidden="true" />
              <span>Biography &amp; Profile</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[var(--brand-primary)] dark:text-white leading-[1.1]">
              About {siteData.name}
            </h1>

            <p className="text-base sm:text-lg text-[#17243A]/90 dark:text-slate-200 leading-relaxed max-w-3xl">
              {about.introduction}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onDownloadCv}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download CV</span>
              </button>
              <Link
                to="/portfolio"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md transition-colors whitespace-nowrap"
              >
                <span>View Portfolio</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/learning"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-[var(--brand-primary)] dark:text-slate-200 hover:text-[var(--brand-accent)] transition-colors whitespace-nowrap"
              >
                <span>Explore Learning Hub</span>
              </Link>
              {isOwner && (
                <button
                  type="button"
                  onClick={onConfigureAbout}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)] hover:underline px-2 py-2"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit Profile in Admin</span>
                </button>
              )}
            </div>
          </div>

          {/* Right Summary Card */}
          <div className="lg:col-span-4">
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-6 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-5"
            >
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full border border-[var(--brand-primary)]/40 dark:border-slate-600 p-0.5 shrink-0 overflow-hidden bg-[var(--surface-soft)] dark:bg-[#071021]">
                  {portraitDataUrl ? (
                    <img
                      src={portraitDataUrl}
                      alt={siteData.name}
                      className="w-full h-full object-cover rounded-full"
                    />
                  ) : (
                    <div className="w-full h-full rounded-full flex items-center justify-center text-[var(--brand-accent)]">
                      <User className="w-6 h-6" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-base font-bold text-[var(--brand-primary)] dark:text-white truncate">
                    {siteData.name}
                  </div>
                  <div className="text-xs text-[#64748B] dark:text-slate-400">
                    Graphic Designer · Loksewa Aspirant
                  </div>
                </div>
              </div>

              <dl className="space-y-3 text-sm divide-y divide-[#E8EDF4] dark:divide-slate-800 border-t border-[#E8EDF4] dark:border-slate-800 pt-3">
                <div className="flex justify-between gap-4">
                  <dt className="text-[#64748B] dark:text-slate-400">Primary Craft</dt>
                  <dd className="font-semibold text-[var(--brand-primary)] dark:text-white text-right">
                    Graphic Design
                  </dd>
                </div>
                <div className="pt-3 flex justify-between gap-4">
                  <dt className="text-[#64748B] dark:text-slate-400">Study Focus</dt>
                  <dd className="font-semibold text-[var(--brand-primary)] dark:text-white text-right">
                    Management, Banking &amp; Loksewa
                  </dd>
                </div>
                <div className="pt-3 flex justify-between gap-4">
                  <dt className="text-[#64748B] dark:text-slate-400">Philosophy</dt>
                  <dd className="font-semibold text-[var(--brand-accent)] text-right">
                    {siteData.footerTagline || 'Designing Ideas. Learning Every Day.'}
                  </dd>
                </div>
              </dl>

              <div className="pt-2 border-t border-[#E8EDF4] dark:border-slate-800">
                <SocialIcons socials={socials} isOwner={isOwner} onConfigureSocials={onConfigureAbout} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Biography Grid */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-14 lg:py-20 space-y-16">
        {/* 01 & 02: Personal Journey + Academic Education */}
        <SectionReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <article
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-7 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-3"
            >
              <div className="text-xs font-mono text-[var(--brand-accent)] tabular-nums">
                01. PERSONAL JOURNEY
              </div>
              <div className="flex items-center gap-2.5 text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                <Target className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
                <h2>Personal Journey &amp; Experience</h2>
              </div>
              <p className="text-sm sm:text-[15px] text-[#17243A] dark:text-slate-200 leading-relaxed">
                {about.personalJourney || about.experienceSummary}
              </p>
              {about.experienceSummary && about.personalJourney && (
                <p className="text-sm text-[#64748B] dark:text-slate-400 leading-relaxed pt-1">
                  {about.experienceSummary}
                </p>
              )}
            </article>

            <article
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-7 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-3"
            >
              <div className="text-xs font-mono text-[var(--brand-accent)] tabular-nums">
                02. EDUCATION &amp; STUDY FOUNDATION
              </div>
              <div className="flex items-center gap-2.5 text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                <GraduationCap className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
                <h2>Academic &amp; Self-Directed Study</h2>
              </div>
              {hasCustomEducation ? (
                <p className="text-sm sm:text-[15px] text-[#17243A] dark:text-slate-200 leading-relaxed">
                  {about.educationPlaceholder}
                </p>
              ) : (
                <p className="text-sm sm:text-[15px] text-[#17243A] dark:text-slate-200 leading-relaxed">
                  Ongoing academic and competitive examination study focused on Management, Banking &amp; Financial Systems, Economics, Constitutional Governance, and Public Administration.
                </p>
              )}
              {isOwner && !hasCustomEducation && (
                <button
                  type="button"
                  onClick={onConfigureAbout}
                  className="text-xs font-semibold text-[var(--brand-accent)] hover:underline pt-1"
                >
                  Add formal degree &amp; institution details in Admin
                </button>
              )}
            </article>
          </div>
        </SectionReveal>

        {/* 03–05: Three Core Domains */}
        <SectionReveal delay={0.04}>
          <div className="space-y-6">
            <div className="max-w-2xl">
              <div className="text-xs font-mono text-[var(--brand-accent)]">
                INTERDISCIPLINARY DISCIPLINES
              </div>
              <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold text-[var(--brand-primary)] dark:text-white">
                Design, Financial Knowledge &amp; Public Service Study
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <article
                style={{ borderRadius: 'var(--radius-card)' }}
                className="p-7 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-[var(--brand-accent)] tabular-nums">03.</span>
                  <Layers className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                  Graphic Design Background
                </h3>
                <p className="text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                  {about.designExpertise || about.skillsSummary}
                </p>
              </article>

              <article
                style={{ borderRadius: 'var(--radius-card)' }}
                className="p-7 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-[var(--brand-accent)] tabular-nums">04.</span>
                  <Landmark className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                  Management, Banking &amp; Interests
                </h3>
                <p className="text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                  {about.financeFocus || about.interestsSummary}
                </p>
              </article>

              <article
                style={{ borderRadius: 'var(--radius-card)' }}
                className="p-7 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-[var(--brand-accent)] tabular-nums">05.</span>
                  <BookOpen className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                  Loksewa Preparation Journey
                </h3>
                <p className="text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                  {about.loksewaJourney || about.careerGoalsPlaceholder}
                </p>
              </article>
            </div>
          </div>
        </SectionReveal>

        {/* Skills & Creative Stack */}
        <SectionReveal delay={0.06}>
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-[var(--brand-accent)]">
                  PRACTICAL CRAFT
                </div>
                <h2 className="mt-1.5 text-2xl font-bold text-[var(--brand-primary)] dark:text-white">
                  Software &amp; Creative Stack
                </h2>
              </div>
              <Link
                to="/portfolio"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)] hover:underline whitespace-nowrap"
              >
                <span>See Work Using These Tools</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {skills.map((skill) => (
                <div
                  key={skill.id}
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className="p-5 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 flex items-start gap-4"
                >
                  <span className="w-10 h-10 rounded-md bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                    {skill.code}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                      {skill.name}
                    </div>
                    <div className="text-xs text-[#64748B] dark:text-slate-400 mt-1 leading-relaxed">
                      {skill.focus}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </SectionReveal>

        {/* Future Goals & Vision */}
        <SectionReveal delay={0.08}>
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-8 sm:p-10 bg-[var(--brand-primary)] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-8"
          >
            <div className="max-w-3xl space-y-2.5">
              <div className="text-xs font-mono text-blue-300">
                FUTURE GOALS &amp; DIRECTION
              </div>
              <h2 className="text-xl sm:text-2xl font-bold">
                Long-Term Commitment &amp; Growth
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                {about.visionGoals || about.careerGoalsPlaceholder}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/learning"
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] text-xs sm:text-sm font-semibold text-white border border-white/25 hover:bg-white/10 rounded-md transition-colors whitespace-nowrap"
              >
                <span>Learning Hub</span>
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] text-xs sm:text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap"
              >
                <span>Connect With Me</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </SectionReveal>
      </section>
    </div>
  );
}
