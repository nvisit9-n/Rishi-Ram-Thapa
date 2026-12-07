import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  Landmark,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  LOKSEWA_SUBJECTS,
  LoksewaNote,
  LoksewaNoteType,
  StudyResource,
} from '../data/knowledgeDefaults';
import { usePageSeo } from '../utils/seo';
import { getSafeExternalUrl } from '../utils/url';
import { triggerStudyResourceDownload } from '../utils/resourceDownload';
import { EditorialProse } from '../components/EditorialProse';
import { PageBreadcrumbs } from '../components/PageBreadcrumbs';

interface LoksewaPageProps {
  notes: LoksewaNote[];
  resources?: StudyResource[];
  isOwner: boolean;
  onManageLoksewa: () => void;
}

const NOTE_TYPE_LABELS: Record<LoksewaNoteType, string> = {
  note: 'Topic Note',
  model_answer_5: '5-Mark Model Answer',
  model_answer_10: '10-Mark Model Answer',
  practice_question: 'Practice Prompt',
};

export function LoksewaPage({
  notes,
  resources = [],
  isOwner,
  onManageLoksewa,
}: LoksewaPageProps) {
  usePageSeo({
    title: 'Loksewa Preparation — Notes & 5/10-Mark Model Answers | Rishi Ram Thapa',
    description:
      'Examination-oriented Loksewa preparation covering Management, Public Administration, Constitution of Nepal, Governance, and model answers.',
    path: '/loksewa',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Learning Hub', path: '/learning' },
      { name: 'Loksewa Preparation', path: '/loksewa' },
    ],
  });

  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [selectedType, setSelectedType] = useState<'all' | LoksewaNoteType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);
  const readerRef = useRef<HTMLDivElement | null>(null);
  const listTopRef = useRef<HTMLDivElement | null>(null);

  const publishedPool = useMemo(
    () => notes.filter((n) => isOwner || n.status === 'published'),
    [notes, isOwner]
  );

  const subjectCounts = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set('All', publishedPool.length);
    for (const subject of LOKSEWA_SUBJECTS) {
      counts.set(subject, 0);
    }
    for (const note of publishedPool) {
      counts.set(note.subject, (counts.get(note.subject) || 0) + 1);
    }
    return counts;
  }, [publishedPool]);

  const formatCounts = useMemo(() => {
    const counts: Record<'all' | LoksewaNoteType, number> = {
      all: publishedPool.length,
      note: 0,
      model_answer_5: 0,
      model_answer_10: 0,
      practice_question: 0,
    };
    for (const note of publishedPool) {
      if (selectedSubject === 'All' || note.subject === selectedSubject) {
        counts[note.noteType] = (counts[note.noteType] || 0) + 1;
      }
    }
    if (selectedSubject !== 'All') {
      counts.all =
        counts.note +
        counts.model_answer_5 +
        counts.model_answer_10 +
        counts.practice_question;
    }
    return counts;
  }, [publishedPool, selectedSubject]);

  const visibleNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publishedPool.filter((n) => {
      const subOk = selectedSubject === 'All' || n.subject === selectedSubject;
      const typeOk = selectedType === 'all' || n.noteType === selectedType;
      const queryOk =
        !q ||
        n.title.toLowerCase().includes(q) ||
        n.topic.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.questionPrompt.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q);
      return subOk && typeOk && queryOk;
    });
  }, [publishedPool, selectedSubject, selectedType, searchQuery]);

  const activeIndex = visibleNotes.findIndex((n) => n.id === activeNoteId);
  const activeNote =
    (activeIndex >= 0 ? visibleNotes[activeIndex] : visibleNotes[0]) || null;
  const resolvedIndex = activeNote
    ? visibleNotes.findIndex((n) => n.id === activeNote.id)
    : -1;

  const prevNote = resolvedIndex > 0 ? visibleNotes[resolvedIndex - 1] : null;
  const nextNote =
    resolvedIndex >= 0 && resolvedIndex < visibleNotes.length - 1
      ? visibleNotes[resolvedIndex + 1]
      : null;

  const relatedNotes = useMemo(() => {
    if (!activeNote) return [];
    return publishedPool
      .filter(
        (n) =>
          n.id !== activeNote.id &&
          (n.subject === activeNote.subject || n.noteType === activeNote.noteType)
      )
      .slice(0, 3);
  }, [activeNote, publishedPool]);

  const relevantResources = useMemo(() => {
    return resources
      .filter((r) => isOwner || r.status === 'published')
      .filter(
        (r) =>
          r.category === 'Model Answers' ||
          r.subjectArea.toLowerCase().includes('answer') ||
          r.subjectArea.toLowerCase().includes('loksewa') ||
          r.subjectArea.toLowerCase().includes('public') ||
          (activeNote &&
            r.subjectArea.toLowerCase().includes(activeNote.subject.toLowerCase()))
      )
      .slice(0, 3);
  }, [resources, isOwner, activeNote]);

  const hasActiveFilters =
    selectedSubject !== 'All' || selectedType !== 'all' || searchQuery.trim().length > 0;

  const resetFilters = () => {
    setSelectedSubject('All');
    setSelectedType('all');
    setSearchQuery('');
  };

  const handleSelectNote = (noteId: string) => {
    setActiveNoteId(noteId);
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
              { label: 'Loksewa Preparation' },
            ]}
          />

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <div className="text-xs font-mono text-[var(--brand-accent)]">
                Public Service Examination Hub
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white leading-tight">
                Loksewa Preparation Platform
              </h1>
              <p className="text-sm sm:text-base text-[#64748B] dark:text-slate-300 leading-relaxed">
                Organized, syllabus-focused subject notes, Constitution &amp; Governance briefs, and structured 5-mark and 10-mark model answers for written and objective preparation.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/resources"
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#0B1933] border border-[#CBD5E1] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                <span>Download Study PDFs</span>
              </Link>
              <Link
                to="/quiz"
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap"
              >
                <BookOpenCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Practice MCQs</span>
              </Link>
              {isOwner && (
                <button
                  type="button"
                  onClick={onManageLoksewa}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-accent)] border border-[var(--brand-accent)]/40 rounded-md hover:bg-[var(--brand-accent)] hover:text-white transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Manage Notes</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content & Filter Controls */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-8 lg:py-10 space-y-6">
        {/* Format Controls + Search */}
        <div
          ref={listTopRef}
          className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div
            role="group"
            aria-label="Filter by study material format"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(['all', 'note', 'model_answer_5', 'model_answer_10', 'practice_question'] as const).map(
              (typeKey) => {
                const count = formatCounts[typeKey] ?? 0;
                const active = selectedType === typeKey;
                return (
                  <button
                    key={typeKey}
                    type="button"
                    onClick={() => setSelectedType(typeKey)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap tabular-nums ${
                      active
                        ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white'
                        : 'bg-[var(--surface-soft)] dark:bg-[#0B1933] text-[#64748B] dark:text-slate-300 border border-[#E8EDF4] dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span>{typeKey === 'all' ? 'All Formats' : NOTE_TYPE_LABELS[typeKey]}</span>
                    <span className={`font-mono text-[11px] ${active ? 'text-blue-200' : 'text-slate-400'}`}>
                      ({count})
                    </span>
                  </button>
                );
              }
            )}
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
              placeholder="Search Nepali/English notes..."
              aria-label="Search Loksewa notes"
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

        {/* Subject Navigation Strip */}
        <div
          aria-label="Subject-wise navigation"
          className="flex flex-wrap items-center gap-1.5 pb-4 border-b border-[#E8EDF4] dark:border-slate-800"
        >
          {['All', ...LOKSEWA_SUBJECTS].map((subject) => {
            const count = subjectCounts.get(subject) || 0;
            const active = selectedSubject === subject;
            return (
              <button
                key={subject}
                type="button"
                onClick={() => setSelectedSubject(subject)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md whitespace-nowrap transition-colors tabular-nums ${
                  active
                    ? 'bg-[var(--brand-accent)]/12 text-[var(--brand-accent)] font-semibold border border-[var(--brand-accent)]/30'
                    : 'text-[#64748B] dark:text-slate-400 hover:text-[var(--brand-primary)] dark:hover:text-white hover:bg-[var(--surface-soft)] dark:hover:bg-[#0B1933]'
                }`}
              >
                <span>{subject}</span>
                <span className="font-mono text-[10px] opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        {/* Result summary & reset row */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B] dark:text-slate-400">
          <span className="tabular-nums">
            Showing <strong className="text-[var(--brand-primary)] dark:text-white">{visibleNotes.length}</strong>{' '}
            {visibleNotes.length === 1 ? 'study entry' : 'study entries'}
            {selectedSubject !== 'All' ? ` in ${selectedSubject}` : ''}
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

        {/* Split Study Index + Active Editorial Reader */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Topic List */}
          <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-3 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto lg:pr-1">
            {visibleNotes.length === 0 ? (
              <div className="p-6 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg space-y-3">
                <p className="text-sm text-[#64748B] dark:text-slate-300">
                  No study notes match your current filter or search query.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Show All Study Notes</span>
                  </button>
                )}
              </div>
            ) : (
              visibleNotes.map((note, idx) => {
                const isSelected = activeNote?.id === note.id;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => handleSelectNote(note.id)}
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className={`w-full text-left p-5 border transition-colors ${
                      isSelected
                        ? 'bg-[var(--surface-soft)] dark:bg-[#0B1933] border-[var(--brand-accent)]'
                        : 'bg-white dark:bg-[#0B1933]/60 border-[#E8EDF4] dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
                      <span className="font-semibold text-[var(--brand-accent)] truncate">
                        {NOTE_TYPE_LABELS[note.noteType]} · {note.subject}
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

          {/* Right: Full Answer / Note Reader */}
          <div ref={readerRef} className="lg:col-span-8 scroll-mt-20 space-y-6">
            {activeNote ? (
              <article
                style={{ borderRadius: 'var(--radius-card)' }}
                className="p-6 sm:p-8 lg:p-10 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-7"
              >
                <header className="space-y-3 pb-6 border-b border-[#E8EDF4] dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                    <span className="font-semibold text-[var(--brand-accent)]">
                      {activeNote.subject}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{NOTE_TYPE_LABELS[activeNote.noteType]}</span>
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

                  <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                    Syllabus Topic: <span className="text-[var(--brand-primary)] dark:text-slate-200">{activeNote.topic}</span>
                  </div>

                  {activeNote.questionPrompt && (
                    <div className="mt-4 p-4 sm:p-5 rounded-lg bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 space-y-1.5">
                      <div className="text-[11px] font-mono text-[var(--brand-accent)]">
                        Exam Question Prompt
                      </div>
                      <p className="text-sm sm:text-[15px] font-semibold text-[var(--brand-primary)] dark:text-slate-100 leading-relaxed">
                        {activeNote.questionPrompt}
                      </p>
                    </div>
                  )}
                </header>

                <EditorialProse content={activeNote.content} />

                {activeNote.keyTakeaways.length > 0 && (
                  <div className="pt-6 border-t border-[#E8EDF4] dark:border-slate-800 space-y-3">
                    <h3 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                      Exam Revision Key Points
                    </h3>
                    <ul className="space-y-2 text-sm text-[#17243A]/85 dark:text-slate-300 list-disc pl-5 leading-relaxed">
                      {activeNote.keyTakeaways.map((point, idx) => (
                        <li key={idx}>{point}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeNote.references.length > 0 && (
                  <div className="pt-5 border-t border-[#E8EDF4] dark:border-slate-800 space-y-2.5">
                    <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
                      References &amp; Legal Sources
                    </div>
                    <div className="flex flex-wrap gap-4 text-xs">
                      {activeNote.references.map((ref, idx) => {
                        const safeHref = getSafeExternalUrl(ref.url);
                        if (!safeHref) return null;
                        return (
                          <a
                            key={idx}
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-[var(--brand-accent)] hover:underline font-medium"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{ref.label}</span>
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Downloadable Loksewa Study Resources */}
                {relevantResources.length > 0 && (
                  <div className="pt-5 border-t border-[#E8EDF4] dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
                        Downloadable Study Materials
                      </div>
                      <Link
                        to="/resources"
                        className="text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                      >
                        All Resources →
                      </Link>
                    </div>
                    {downloadFeedback && (
                      <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                        {downloadFeedback}
                      </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {relevantResources.map((item) => (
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

                {/* Sequential Next/Prev Note Navigation */}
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
                          <span>Previous Note</span>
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
                          <span>Next Note</span>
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

                {relatedNotes.length > 0 && (
                  <div className="pt-5 border-t border-[#E8EDF4] dark:border-slate-800 space-y-3">
                    <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
                      Related Study Notes
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {relatedNotes.map((rel) => (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => handleSelectNote(rel.id)}
                          className="p-3.5 text-left rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)] transition-colors"
                        >
                          <div className="text-[11px] text-[var(--brand-accent)] font-medium">
                            {rel.subject}
                          </div>
                          <div className="mt-1 text-xs font-semibold text-[var(--brand-primary)] dark:text-white line-clamp-2">
                            {rel.title}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Mobile quick jump back to topic index */}
                <div className="pt-3 lg:hidden">
                  <button
                    type="button"
                    onClick={() =>
                      listTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                  >
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Back to Topic List</span>
                  </button>
                </div>
              </article>
            ) : (
              <div className="p-10 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-center space-y-3">
                <p className="text-sm text-[#64748B] dark:text-slate-300">
                  No study note matches your current filters.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-4">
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
                  <Link
                    to="/quiz"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                  >
                    <span>Go to MCQ Practice</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            )}

            {/* Cross-Hub Related Destinations */}
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-5 sm:p-6 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="text-xs font-mono text-[var(--brand-accent)]">
                  Related Study Sections
                </div>
                <div className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                  Continue with NRB Banking Guides or Topic Quizzes
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link
                  to="/nrb"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#071021] border border-[#CBD5E1] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md"
                >
                  <Landmark className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                  <span>NRB &amp; Banking</span>
                </Link>
                <Link
                  to="/knowledge"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#071021] border border-[#CBD5E1] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md"
                >
                  <span>Knowledge Hub</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
