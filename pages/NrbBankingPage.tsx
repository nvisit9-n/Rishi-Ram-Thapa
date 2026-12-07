import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  Info,
  Landmark,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { NRB_CATEGORIES, NrbNote, StudyResource } from '../data/knowledgeDefaults';
import { usePageSeo } from '../utils/seo';
import { getSafeExternalUrl } from '../utils/url';
import { triggerStudyResourceDownload } from '../utils/resourceDownload';
import { EditorialProse } from '../components/EditorialProse';
import { PageBreadcrumbs } from '../components/PageBreadcrumbs';

interface NrbBankingPageProps {
  notes: NrbNote[];
  resources?: StudyResource[];
  isOwner: boolean;
  onManageNrb: () => void;
}

export function NrbBankingPage({
  notes,
  resources = [],
  isOwner,
  onManageNrb,
}: NrbBankingPageProps) {
  usePageSeo({
    title: 'Nepal Rastra Bank & Banking Study Hub | Rishi Ram Thapa',
    description:
      'Detailed study guides on Nepal Rastra Bank, Monetary Policy, BAFIA banking system, financial regulations, and institutional references.',
    path: '/nrb',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Learning Hub', path: '/learning' },
      { name: 'NRB & Banking', path: '/nrb' },
    ],
  });

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedClassification, setSelectedClassification] = useState<
    'all' | 'educational_note' | 'official_reference'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);
  const readerRef = useRef<HTMLDivElement | null>(null);
  const listTopRef = useRef<HTMLDivElement | null>(null);

  const publishedPool = useMemo(
    () => notes.filter((n) => isOwner || n.status === 'published'),
    [notes, isOwner]
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set('All', publishedPool.length);
    for (const cat of NRB_CATEGORIES) {
      counts.set(cat, 0);
    }
    for (const note of publishedPool) {
      counts.set(note.category, (counts.get(note.category) || 0) + 1);
    }
    return counts;
  }, [publishedPool]);

  const visibleNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publishedPool.filter((n) => {
      const catOk = selectedCategory === 'All' || n.category === selectedCategory;
      const clsOk =
        selectedClassification === 'all' || n.contentClassification === selectedClassification;
      const qOk =
        !q ||
        n.title.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q);
      return catOk && clsOk && qOk;
    });
  }, [publishedPool, selectedCategory, selectedClassification, searchQuery]);

  const activeNote = visibleNotes.find((n) => n.id === activeId) || visibleNotes[0] || null;
  const resolvedIndex = activeNote
    ? visibleNotes.findIndex((n) => n.id === activeNote.id)
    : -1;
  const prevNote = resolvedIndex > 0 ? visibleNotes[resolvedIndex - 1] : null;
  const nextNote =
    resolvedIndex >= 0 && resolvedIndex < visibleNotes.length - 1
      ? visibleNotes[resolvedIndex + 1]
      : null;

  const bankingResources = useMemo(() => {
    return resources
      .filter((r) => isOwner || r.status === 'published')
      .filter(
        (r) =>
          r.subjectArea.toLowerCase().includes('bank') ||
          r.subjectArea.toLowerCase().includes('econom') ||
          r.title.toLowerCase().includes('nrb') ||
          r.title.toLowerCase().includes('bank')
      )
      .slice(0, 3);
  }, [resources, isOwner]);

  const hasActiveFilters =
    selectedCategory !== 'All' ||
    selectedClassification !== 'all' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setSelectedCategory('All');
    setSelectedClassification('all');
    setSearchQuery('');
  };

  const handleSelectNote = (id: string) => {
    setActiveId(id);
    setDownloadFeedback(null);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.setTimeout(() => {
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        readerRef.current?.scrollIntoView({
          behavior: reduced ? 'auto' : 'smooth',
          block: 'start',
        });
      }, 60);
    }
  };

  const handleResourceDownload = (item: StudyResource) => {
    const res = triggerStudyResourceDownload(item);
    if (!res.ok) {
      setDownloadFeedback(res.message || 'Unable to download resource.');
    } else {
      setDownloadFeedback(null);
    }
  };

  return (
    <div className="bg-white dark:bg-[#071021] min-h-[80vh] transition-colors">
      {/* Header Band */}
      <section className="border-b border-[#E8EDF4] dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-10 sm:py-12 lg:py-14">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-5">
          <PageBreadcrumbs
            items={[
              { label: 'Home', to: '/' },
              { label: 'Learning', to: '/learning' },
              { label: 'NRB & Banking' },
            ]}
          />

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <div className="text-xs font-mono text-[var(--brand-accent)]">
                Central Banking &amp; Financial Knowledge Portal
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white leading-tight">
                Nepal Rastra Bank &amp; Banking Section
              </h1>
              <p className="text-sm sm:text-base text-[#64748B] dark:text-slate-300 leading-relaxed">
                Structured banking study guides covering Nepal Rastra Bank mandates, Monetary Policy instruments, BAFIA 2073, financial supervision, and institutional references.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/resources"
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#0B1933] border border-[#CBD5E1] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                <span>Study Resources</span>
              </Link>
              <Link
                to="/quiz"
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap"
              >
                <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Banking MCQ Practice</span>
              </Link>
              {isOwner && (
                <button
                  type="button"
                  onClick={onManageNrb}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-accent)] border border-[var(--brand-accent)]/40 rounded-md hover:bg-[var(--brand-accent)] hover:text-white transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Manage NRB Notes</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-8 lg:py-10 space-y-6">
        {/* Institutional Distinction Notice */}
        <div
          style={{ borderRadius: 'var(--radius-card)' }}
          className="p-4 sm:p-5 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 flex items-start gap-3 text-xs sm:text-[13px] text-[#64748B] dark:text-slate-300 leading-relaxed"
        >
          <Info className="w-4 h-4 text-[var(--brand-accent)] shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            <strong className="text-[var(--brand-primary)] dark:text-white">
              Educational Independence Notice:
            </strong>{' '}
            Entries tagged <em>Educational Note</em> are personal analytical summaries prepared for banking literacy and exam study. Always verify binding policy rates, directives, and statutory amendments against{' '}
            <a
              href="https://www.nrb.org.np/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--brand-accent)] hover:underline font-medium"
            >
              Official NRB Publications
            </a>
            .
          </p>
        </div>

        {/* Filter Bar + Classification + Search */}
        <div ref={listTopRef} className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'all', label: 'All Types' },
                  { key: 'educational_note', label: 'Educational Notes' },
                  { key: 'official_reference', label: 'Official References' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelectedClassification(item.key)}
                  className={`px-3 py-2 min-h-[38px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    selectedClassification === item.key
                      ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white'
                      : 'bg-[var(--surface-soft)] dark:bg-[#0B1933] text-[#64748B] dark:text-slate-300 border border-[#E8EDF4] dark:border-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-80 shrink-0">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search NRB, BAFIA, monetary policy..."
                aria-label="Search NRB and banking notes"
                className="w-full pl-9 pr-9 py-2.5 min-h-[42px] text-sm bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-md focus:outline-none focus:border-[var(--brand-accent)] text-[var(--brand-primary)] dark:text-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[var(--brand-primary)] dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Topic Category Navigation */}
          <div
            aria-label="Banking domain categories"
            className="flex flex-wrap items-center gap-1.5 pb-4 border-b border-[#E8EDF4] dark:border-slate-800"
          >
            {['All', ...NRB_CATEGORIES].map((cat) => {
              const count = categoryCounts.get(cat) || 0;
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md whitespace-nowrap transition-colors tabular-nums ${
                    active
                      ? 'bg-[var(--brand-accent)] text-white font-semibold'
                      : 'text-[#64748B] dark:text-slate-300 hover:bg-[var(--surface-soft)] dark:hover:bg-[#0B1933]'
                  }`}
                >
                  <span>{cat}</span>
                  <span className={`font-mono text-[10px] ${active ? 'text-blue-100' : 'opacity-70'}`}>
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B] dark:text-slate-400">
            <span className="tabular-nums">
              Showing <strong className="text-[var(--brand-primary)] dark:text-white">{visibleNotes.length}</strong>{' '}
              {visibleNotes.length === 1 ? 'banking guide' : 'banking guides'}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)] hover:underline"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>

        {/* Split Study Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Guide Index */}
          <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-3 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto lg:pr-1">
            {visibleNotes.length === 0 ? (
              <div className="p-6 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg space-y-3">
                <p className="text-sm text-[#64748B] dark:text-slate-300">
                  No banking notes match this category or search yet.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Show All Banking Notes</span>
                  </button>
                )}
              </div>
            ) : (
              visibleNotes.map((note, idx) => {
                const selected = activeNote?.id === note.id;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => handleSelectNote(note.id)}
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className={`w-full text-left p-5 border transition-colors ${
                      selected
                        ? 'bg-[var(--surface-soft)] dark:bg-[#0B1933] border-[var(--brand-accent)]'
                        : 'bg-white dark:bg-[#0B1933]/60 border-[#E8EDF4] dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
                      <span className="truncate">
                        <span className="font-semibold text-[var(--brand-accent)]">
                          {note.category}
                        </span>{' '}
                        ·{' '}
                        {note.contentClassification === 'official_reference'
                          ? 'Official Reference'
                          : 'Educational Note'}
                      </span>
                      <span className="font-mono text-[10px] shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <h2 className="mt-1.5 text-sm font-bold text-[var(--brand-primary)] dark:text-white leading-snug">
                      {note.title}
                    </h2>
                    <p className="mt-1.5 text-xs text-[#64748B] dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {note.summary}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Structured Banking Reader */}
          <div ref={readerRef} className="lg:col-span-8 scroll-mt-20 space-y-6">
            {activeNote ? (
              <article
                style={{ borderRadius: 'var(--radius-card)' }}
                className="p-6 sm:p-8 lg:p-10 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-7"
              >
                <header className="space-y-3 pb-6 border-b border-[#E8EDF4] dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                    <span className="font-semibold text-[var(--brand-accent)]">
                      {activeNote.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {activeNote.contentClassification === 'official_reference'
                        ? 'Official Institutional Reference Summary'
                        : 'Educational Study Note'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Published {activeNote.publishedDate}</span>
                    {activeNote.updatedDateLabel &&
                      activeNote.updatedDateLabel !== activeNote.publishedDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Updated {activeNote.updatedDateLabel}</span>
                        </>
                      )}
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--brand-primary)] dark:text-white leading-snug">
                    {activeNote.title}
                  </h2>

                  {activeNote.summary && (
                    <p className="text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                      {activeNote.summary}
                    </p>
                  )}
                </header>

                <EditorialProse content={activeNote.content} />

                {activeNote.officialSources.length > 0 && (
                  <div className="pt-6 border-t border-[#E8EDF4] dark:border-slate-800 space-y-2.5">
                    <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
                      Official Sources &amp; External Legal References
                    </div>
                    <div className="space-y-2">
                      {activeNote.officialSources.map((src, idx) => {
                        const safeHref = getSafeExternalUrl(src.url);
                        if (!safeHref) return null;
                        return (
                          <a
                            key={idx}
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-xs font-medium text-[var(--brand-accent)] hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{src.label}</span>
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Downloadable Banking Study Sheets */}
                {bankingResources.length > 0 && (
                  <div className="pt-5 border-t border-[#E8EDF4] dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
                        Related Banking Study Downloads
                      </div>
                      <Link
                        to="/resources"
                        className="text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                      >
                        Browse Library →
                      </Link>
                    </div>
                    {downloadFeedback && (
                      <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                        {downloadFeedback}
                      </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {bankingResources.map((item) => (
                        <div
                          key={item.id}
                          className="p-3.5 rounded-lg bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-mono text-[var(--brand-accent)] truncate">
                              {item.category} · {item.sizeLabel}
                            </div>
                            <div className="text-xs font-bold text-[var(--brand-primary)] dark:text-white truncate">
                              {item.title}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleResourceDownload(item)}
                            aria-label={`Download ${item.title}`}
                            className="inline-flex items-center gap-1 px-3 py-2 min-h-[36px] text-xs font-semibold text-white bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] hover:opacity-95 rounded-md shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Get</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(prevNote || nextNote) && (
                  <div className="pt-5 border-t border-[#E8EDF4] dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    {prevNote ? (
                      <button
                        type="button"
                        onClick={() => handleSelectNote(prevNote.id)}
                        className="flex-1 text-left p-3.5 rounded-lg border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)] transition-colors"
                      >
                        <div className="inline-flex items-center gap-1 text-[11px] font-mono text-[#64748B] dark:text-slate-400">
                          <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                          <span>Previous Guide</span>
                        </div>
                        <div className="mt-1 text-xs font-bold text-[var(--brand-primary)] dark:text-white line-clamp-1">
                          {prevNote.title}
                        </div>
                      </button>
                    ) : (
                      <div className="hidden sm:block flex-1" />
                    )}

                    {nextNote ? (
                      <button
                        type="button"
                        onClick={() => handleSelectNote(nextNote.id)}
                        className="flex-1 text-left sm:text-right p-3.5 rounded-lg border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)] transition-colors"
                      >
                        <div className="inline-flex items-center gap-1 text-[11px] font-mono text-[#64748B] dark:text-slate-400">
                          <span>Next Guide</span>
                          <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        </div>
                        <div className="mt-1 text-xs font-bold text-[var(--brand-primary)] dark:text-white line-clamp-1">
                          {nextNote.title}
                        </div>
                      </button>
                    ) : (
                      <div className="hidden sm:block flex-1" />
                    )}
                  </div>
                )}

                <div className="pt-3 lg:hidden">
                  <button
                    type="button"
                    onClick={() =>
                      listTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                  >
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Back to Guide List</span>
                  </button>
                </div>
              </article>
            ) : (
              <div className="p-10 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg space-y-3">
                <p className="text-sm text-[#64748B] dark:text-slate-300">
                  No banking notes match this category or search.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset Filters</span>
                  </button>
                )}
              </div>
            )}

            {/* Cross-Hub Navigation */}
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-5 sm:p-6 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="text-xs font-mono text-[var(--brand-accent)]">
                  Related Knowledge Sections
                </div>
                <div className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                  Explore Macroeconomic Policy Briefs &amp; Loksewa Notes
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link
                  to="/knowledge"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#071021] border border-[#CBD5E1] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md"
                >
                  <span>Knowledge Hub</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
                <Link
                  to="/loksewa"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#071021] border border-[#CBD5E1] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                  <span>Loksewa Prep</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
