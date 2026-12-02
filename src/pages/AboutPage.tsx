import { Link } from 'react-router-dom';
import { ArrowRight, Download, GraduationCap, Layers, Landmark, Target } from 'lucide-react';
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

export function AboutPage({
  siteData,
  isOwner,
  onDownloadCv,
  onConfigureAbout,
}: AboutPageProps) {
  usePageSeo({
    title: `About ${siteData.name} — Graphic Designer & Finance Learner`,
    description:
      'Background, graphic design expertise, finance and banking learning focus, Loksewa preparation journey, and creative tools of Rishi Ram Thapa.',
    path: '/about',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About Me', path: '/about' },
    ],
  });

  const { about, skills, socials } = siteData;

  return (
    <div className="bg-white dark:bg-[#071021] transition-colors">
      {/* Header Band */}
      <section className="border-b border-slate-200/80 dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-8 space-y-5">
            <div className="text-xs font-mono text-[var(--brand-accent)]">
              Profile &amp; Background
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[var(--brand-primary)] dark:text-white">
              About {siteData.name}
            </h1>
            <p className="text-base sm:text-lg text-[#252B36] dark:text-slate-200 leading-relaxed max-w-3xl">
              {about.introduction}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onDownloadCv}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download CV</span>
              </button>
              <Link
                to="/portfolio"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-[var(--brand-primary)] dark:text-white border border-slate-300 dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md transition-colors"
              >
                <span>View Design Portfolio</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              {isOwner && (
                <button
                  type="button"
                  onClick={onConfigureAbout}
                  className="text-xs font-semibold text-[var(--brand-accent)] hover:underline px-2 py-2"
                >
                  Edit Profile Details in Admin
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-4">
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-6 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-4"
            >
              <div className="text-xs font-mono text-[#687386] dark:text-slate-400">
                Identity &amp; Focus
              </div>
              <dl className="space-y-3 text-sm divide-y divide-slate-200/70 dark:divide-slate-800">
                <div className="pt-1 flex justify-between gap-4">
                  <dt className="text-[#687386] dark:text-slate-400">Primary Craft</dt>
                  <dd className="font-semibold text-[var(--brand-primary)] dark:text-white text-right">
                    Graphic Design
                  </dd>
                </div>
                <div className="pt-3 flex justify-between gap-4">
                  <dt className="text-[#687386] dark:text-slate-400">Study Focus</dt>
                  <dd className="font-semibold text-[var(--brand-primary)] dark:text-white text-right">
                    Finance, Banking &amp; Loksewa
                  </dd>
                </div>
                <div className="pt-3 flex justify-between gap-4">
                  <dt className="text-[#687386] dark:text-slate-400">Philosophy</dt>
                  <dd className="font-semibold text-[var(--brand-accent)] text-right">
                    Designing Ideas. Learning Every Day.
                  </dd>
                </div>
              </dl>
              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <SocialIcons socials={socials} isOwner={isOwner} onConfigureSocials={onConfigureAbout} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Profile Sections */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-14 lg:py-20 space-y-14">
        <SectionReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-7 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-3"
            >
              <div className="flex items-center gap-2.5 text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                <GraduationCap className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
                <h2>Academic Education</h2>
              </div>
              <p className="text-sm text-[#252B36] dark:text-slate-300 leading-relaxed">
                {about.educationPlaceholder}
              </p>
            </div>

            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-7 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-3"
            >
              <div className="flex items-center gap-2.5 text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                <Target className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
                <h2>Personal Journey &amp; Experience</h2>
              </div>
              <p className="text-sm text-[#252B36] dark:text-slate-300 leading-relaxed">
                {about.personalJourney || about.experienceSummary || about.careerGoalsPlaceholder}
              </p>
              {about.experienceSummary && about.personalJourney && (
                <p className="text-sm text-[#687386] dark:text-slate-400 leading-relaxed">
                  {about.experienceSummary}
                </p>
              )}
            </div>
          </div>
        </SectionReveal>

        {/* Three Domain Pillars */}
        <SectionReveal delay={0.05}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-7 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-3"
            >
              <Layers className="w-5 h-5 text-[var(--brand-accent)]" aria-hidden="true" />
              <h2 className="text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                Graphic Design Expertise
              </h2>
              <p className="text-sm text-[#687386] dark:text-slate-300 leading-relaxed">
                {about.designExpertise || about.skillsSummary}
              </p>
            </div>

            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-7 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-3"
            >
              <Landmark className="w-5 h-5 text-[var(--brand-accent)]" aria-hidden="true" />
              <h2 className="text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                Finance &amp; Banking Interests
              </h2>
              <p className="text-sm text-[#687386] dark:text-slate-300 leading-relaxed">
                {about.financeFocus || about.interestsSummary}
              </p>
            </div>

            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-7 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-3"
            >
              <Target className="w-5 h-5 text-[var(--brand-accent)]" aria-hidden="true" />
              <h2 className="text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                Loksewa Preparation Journey
              </h2>
              <p className="text-sm text-[#687386] dark:text-slate-300 leading-relaxed">
                {about.loksewaJourney || about.careerGoalsPlaceholder}
              </p>
            </div>
          </div>
        </SectionReveal>

        {/* Skills & Tools Matrix */}
        <SectionReveal delay={0.08}>
          <div className="space-y-6">
            <div>
              <div className="text-xs font-mono text-[var(--brand-accent)]">
                Tools &amp; Craft
              </div>
              <h2 className="mt-1.5 text-2xl font-bold text-[var(--brand-primary)] dark:text-white">
                Software &amp; Creative Stack
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {skills.map((skill) => (
                <div
                  key={skill.id}
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className="p-5 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 flex items-start gap-3.5"
                >
                  <span className="w-9 h-9 rounded-md bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                    {skill.code}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[var(--brand-primary)] dark:text-white truncate">
                      {skill.name}
                    </div>
                    <div className="text-xs text-[#687386] dark:text-slate-400 mt-0.5">
                      {skill.focus}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </SectionReveal>

        {/* Vision & Goals */}
        <SectionReveal delay={0.1}>
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-8 bg-[var(--brand-primary)] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-6"
          >
            <div className="max-w-3xl space-y-2">
              <div className="text-xs font-mono text-blue-300">Personal Vision</div>
              <h2 className="text-xl sm:text-2xl font-bold">Long-Term Direction &amp; Commitment</h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                {about.visionGoals || about.careerGoalsPlaceholder}
              </p>
            </div>
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap shrink-0"
            >
              <span>Connect With Me</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </SectionReveal>
      </section>
    </div>
  );
}
