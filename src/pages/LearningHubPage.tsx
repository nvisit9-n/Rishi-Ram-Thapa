import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  FileText,
  Landmark,
  Library,
  Plus,
} from 'lucide-react';
import {
  CmsArticle,
  LoksewaNote,
  McqQuestion,
  NrbNote,
  PublicMcqQuestion,
  StudyResource,
} from '../data/knowledgeDefaults';
import { InitiativeConfig, LearningTrack } from '../data/siteData';
import { usePageSeo } from '../utils/seo';
import { SectionReveal, StaggerItem } from '../components/MotionPrimitives';

interface LearningHubPageProps {
  tracks: LearningTrack[];
  initiative: InitiativeConfig;
  loksewaNotes: LoksewaNote[];
  nrbNotes: NrbNote[];
  articles: CmsArticle[];
  resources: StudyResource[];
  mcqs: (PublicMcqQuestion | McqQuestion)[];
  isOwner: boolean;
  onManageLearning: () => void;
}

export function LearningHubPage({
  tracks,
  initiative,
  loksewaNotes,
  nrbNotes,
  articles,
  resources,
  mcqs,
  isOwner,
  onManageLearning,
}: LearningHubPageProps) {
  usePageSeo({
    title: 'Learning Hub — Loksewa, NRB & Banking, Knowledge Hub, Resources & MCQs | Rishi Ram Thapa',
    description:
      'Organized continuous learning hub linking Loksewa preparation, NRB & banking notes, Knowledge Hub guides, downloadable study resources, and interactive MCQ practice.',
    path: '/learning',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Learning Hub', path: '/learning' },
    ],
  });

  const [selectedTrackId, setSelectedTrackId] = useState<string>('all');

  const publishedLoksewa = loksewaNotes.filter((n) => isOwner || n.status === 'published');
  const publishedNrb = nrbNotes.filter((n) => isOwner || n.status === 'published');
  const publishedKnowledge = articles.filter(
    (a) => (isOwner || a.status === 'published') && a.section === 'knowledge'
  );
  const publishedAllInsights = articles.filter((a) => isOwner || a.status === 'published');
  const publishedResources = resources.filter((r) => isOwner || r.status === 'published');
  const publishedMcqs = mcqs.filter((q) => isOwner || q.status === 'published');

  const STUDY_DESTINATIONS = [
    {
      index: '01.',
      title: 'Loksewa Preparation',
      countLabel: `${publishedLoksewa.length} Notes & Model Answers`,
      description:
        'Public administration, Constitution of Nepal, governance frameworks, and 5-mark / 10-mark analytical model answers.',
      to: '/loksewa',
      cta: 'Open Loksewa Prep',
      icon: BookOpen,
    },
    {
      index: '02.',
      title: 'NRB & Banking',
      countLabel: `${publishedNrb.length} Policy & Banking Briefs`,
      description:
        'Nepal Rastra Bank monetary instruments, BAFIA 2073, liquidity policy tools, and commercial banking study guides.',
      to: '/nrb',
      cta: 'Explore NRB & Banking',
      icon: Landmark,
    },
    {
      index: '03.',
      title: 'Knowledge Hub',
      countLabel: `${publishedKnowledge.length > 0 ? publishedKnowledge.length : publishedAllInsights.length} Structured Guides`,
      description:
        'Curated articles across Economics, Management, Financial Literacy, Graphic Design, and Research Methodology.',
      to: '/knowledge',
      cta: 'Browse Knowledge Hub',
      icon: Library,
    },
    {
      index: '04.',
      title: 'Study Resources',
      countLabel: `${publishedResources.length} Downloadable Files`,
      description:
        'Revision checklists, formula sheets, syllabus guides, and PDF references organized by exam track.',
      to: '/resources',
      cta: 'Access Downloads',
      icon: FileText,
    },
    {
      index: '05.',
      title: 'MCQ Practice',
      countLabel: `${publishedMcqs.length} Interactive Questions`,
      description:
        'Topic-wise timed objective tests with immediate verification, clear explanations, and instant score tracking.',
      to: '/quiz',
      cta: 'Start Practice Quiz',
      icon: BookOpenCheck,
    },
  ];

  const visibleTracks =
    selectedTrackId === 'all'
      ? tracks
      : tracks.filter((t) => t.id === selectedTrackId);

  return (
    <div className="bg-white dark:bg-[#071021] min-h-[80vh] transition-colors">
      {/* Header Band */}
      <section className="border-b border-[#E8EDF4] dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2.5 text-xs font-mono uppercase tracking-[0.12em] text-[var(--brand-accent)]">
              <span className="w-5 h-px bg-[var(--brand-accent)] shrink-0" aria-hidden="true" />
              <span>Continuous Study &amp; Examination Hub</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white">
              Learning Beyond Design
            </h1>
            <p className="text-sm sm:text-base text-[#64748B] dark:text-slate-300 leading-relaxed">
              Structured academic notes, central banking breakdowns, Loksewa preparation resources, downloadable PDFs, and interactive MCQ practice organized for focused daily study.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/quiz"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap"
            >
              <BookOpenCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Practice MCQs</span>
            </Link>
            <Link
              to="/resources"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
              <span>Study Downloads</span>
            </Link>
            {isOwner && (
              <button
                type="button"
                onClick={onManageLearning}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-accent)] border border-[var(--brand-accent)]/40 rounded-md hover:bg-[var(--brand-accent)] hover:text-white transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Manage Study Content</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Main Directory & Tracks */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-12 lg:py-16 space-y-16">
        {/* All 5 Dedicated Study Sections */}
        <SectionReveal>
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-[var(--brand-accent)]">
                  DEDICATED PLATFORMS
                </div>
                <h2 className="mt-1.5 text-2xl font-bold text-[var(--brand-primary)] dark:text-white">
                  Five Core Learning Destinations
                </h2>
              </div>
              <span className="text-xs font-mono text-[#64748B] dark:text-slate-400 tabular-nums">
                Loksewa · NRB · Knowledge · Resources · Quiz
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {STUDY_DESTINATIONS.map((dest, idx) => {
                const Icon = dest.icon;
                return (
                  <StaggerItem key={dest.to} index={idx}>
                    <Link
                      to={dest.to}
                      style={{ borderRadius: 'var(--radius-card)' }}
                      className="group h-full flex flex-col justify-between p-6 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 transition-all duration-200"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-4">
                          <div className="w-9 h-9 rounded-md bg-white dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 flex items-center justify-center text-[var(--brand-accent)]">
                            <Icon className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <span className="text-xs font-mono text-[#64748B] dark:text-slate-400 tabular-nums">
                            {dest.index}
                          </span>
                        </div>
                        <div className="text-xs font-mono text-[var(--brand-accent)] tabular-nums">
                          {dest.countLabel}
                        </div>
                        <h3 className="mt-1 text-base font-bold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] transition-colors">
                          {dest.title}
                        </h3>
                        <p className="mt-2 text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                          {dest.description}
                        </p>
                      </div>

                      <div className="mt-5 pt-4 border-t border-[#E8EDF4] dark:border-slate-800 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)]">
                        <span>{dest.cta}</span>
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
          </div>
        </SectionReveal>

        {/* Core Disciplinary Study Tracks with Category Filter */}
        <SectionReveal delay={0.04}>
          <div className="space-y-6">
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-[var(--brand-accent)]">
                    SUBJECT CATEGORIES &amp; SYLLABUS FOCUS
                  </div>
                  <h2 className="mt-1.5 text-2xl font-bold text-[var(--brand-primary)] dark:text-white">
                    Four Disciplines of Structured Study
                  </h2>
                </div>
                <span className="text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                  {visibleTracks.length} of {tracks.length} tracks displayed
                </span>
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedTrackId('all')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    selectedTrackId === 'all'
                      ? 'bg-[var(--brand-accent)] text-white'
                      : 'bg-[var(--surface-soft)] dark:bg-[#0B1933] text-[#64748B] dark:text-slate-300 border border-[#E8EDF4] dark:border-slate-800 hover:text-[var(--brand-primary)] dark:hover:text-white'
                  }`}
                >
                  All Disciplines ({tracks.length})
                </button>
                {tracks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTrackId(t.id)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      selectedTrackId === t.id
                        ? 'bg-[var(--brand-accent)] text-white'
                        : 'bg-[var(--surface-soft)] dark:bg-[#0B1933] text-[#64748B] dark:text-slate-300 border border-[#E8EDF4] dark:border-slate-800 hover:text-[var(--brand-primary)] dark:hover:text-white'
                    }`}
                  >
                    {t.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {visibleTracks.map((track, idx) => (
                <article
                  key={track.id}
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className="p-6 sm:p-7 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 flex flex-col justify-between space-y-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-[var(--brand-accent)] tabular-nums">
                        TRACK 0{idx + 1}
                      </span>
                      <span className="text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                        {track.focusAreas.length} Focus Areas
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                      {track.title}
                    </h3>
                    <p className="text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                      {track.shortDescription}
                    </p>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-[#17243A] dark:text-slate-300 list-disc pl-5">
                      {track.focusAreas.map((focus) => (
                        <li key={focus}>{focus}</li>
                      ))}
                    </ul>
                  </div>

                  {track.studyNotes && (
                    <p className="pt-4 border-t border-[#E8EDF4] dark:border-slate-800 text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                      {track.studyNotes}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </div>
        </SectionReveal>

        {/* Banking Tayari Nepal Spotlight */}
        <SectionReveal delay={0.06}>
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-7 sm:p-9 bg-[var(--brand-primary)] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-6"
          >
            <div className="max-w-3xl space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-mono text-blue-300">
                <BookMarked className="w-3.5 h-3.5" aria-hidden="true" />
                <span>FEATURED INITIATIVE</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold">
                {initiative.name || 'Banking Tayari Nepal'}
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                {initiative.description}
              </p>
            </div>

            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                to="/nrb"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95 whitespace-nowrap"
              >
                <span>NRB &amp; Banking Notes</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
              <Link
                to="/loksewa"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] text-xs font-semibold text-white border border-white/25 rounded-md hover:bg-white/10 whitespace-nowrap"
              >
                <span>Loksewa Notes</span>
              </Link>
              <Link
                to="/knowledge"
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] text-xs font-semibold text-white border border-white/25 rounded-md hover:bg-white/10 whitespace-nowrap"
              >
                <span>Knowledge Hub</span>
              </Link>
            </div>
          </div>
        </SectionReveal>
      </section>
    </div>
  );
}
