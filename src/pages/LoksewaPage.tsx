import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpenCheck, FileText, Plus, Search } from 'lucide-react';
import { LOKSEWA_SUBJECTS, LoksewaNote, LoksewaNoteType } from '../data/knowledgeDefaults';
import { usePageSeo } from '../utils/seo';
import { EditorialProse } from '../components/EditorialProse';

interface LoksewaPageProps {
  notes: LoksewaNote[];
  isOwner: boolean;
  onManageLoksewa: () => void;
}

const NOTE_TYPE_LABELS: Record<LoksewaNoteType, string> = {
  note: 'Topic Note',
  model_answer_5: '5-Mark Model Answer',
  model_answer_10: '10-Mark Model Answer',
  practice_question: 'Practice Prompt',
};

export function LoksewaPage({ notes, isOwner, onManageLoksewa }: LoksewaPageProps) {
  usePageSeo({
    title: 'Loksewa Preparation — Notes & 5/10-Mark Model Answers | Rishi Ram Thapa',
    description:
      'Examination-oriented Loksewa preparation covering Management, Public Administration, Constitution of Nepal, Governance, and model answers.',
    path: '/loksewa',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Loksewa Preparation', path: '/loksewa' },
    ],
  });

  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [selectedType, setSelectedType] = useState<'all' | LoksewaNoteType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);

  const visibleNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (!isOwner && n.status !== 'published') return false;
      const subOk = selectedSubject === 'All' || n.subject === selectedSubject;
      const typeOk = selectedType === 'all' || n.noteType === selectedType;
      const queryOk =
        !q ||
        n.title.toLowerCase().includes(q) ||
        n.topic.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.questionPrompt.toLowerCase().includes(q);
      return subOk && typeOk && queryOk;
    });
  }, [notes, isOwner, selectedSubject, selectedType, searchQuery]);

  const activeNote =
    visibleNotes.find((n) => n.id === activeNoteId) || visibleNotes[0] || null;

  const relatedNotes = useMemo(() => {
    if (!activeNote) return [];
    return visibleNotes
      .filter((n) => n.id !== activeNote.id && (n.subject === activeNote.subject || n.noteType === activeNote.noteType))
      .slice(0, 3);
  }, [activeNote, visibleNotes]);

  return (
    <div className="bg-white dark:bg-[#071021] min-h-[80vh] transition-colors">
      {/* Header */}
      <section className="border-b border-slate-200/80 dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="text-xs font-mono text-[var(--brand-accent)]">
              Public Service Examination Hub
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white">
              Loksewa Preparation Platform
            </h1>
            <p className="text-sm sm:text-base text-[#687386] dark:text-slate-300 leading-relaxed">
              Organized, syllabus-focused subject notes, Constitution &amp; Governance briefs, and structured 5-mark and 10-mark model answers for written and objective preparation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/resources"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#0B1933] border border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
              <span>Download Study PDFs</span>
            </Link>
            <Link
              to="/quiz"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity"
            >
              <BookOpenCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Practice MCQs</span>
            </Link>
            {isOwner && (
              <button
                type="button"
                onClick={onManageLoksewa}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-accent)] border border-[var(--brand-accent)]/40 rounded-md hover:bg-[var(--brand-accent)] hover:text-white transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Manage Notes</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Filters */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'note', 'model_answer_5', 'model_answer_10', 'practice_question'] as const).map(
              (typeKey) => (
                <button
                  key={typeKey}
                  type="button"
                  onClick={() => setSelectedType(typeKey)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    selectedType === typeKey
                      ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white'
                      : 'bg-[var(--surface-soft)] dark:bg-[#0B1933] text-[#687386] dark:text-slate-300 border border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  {typeKey === 'all' ? 'All Formats' : NOTE_TYPE_LABELS[typeKey]}
                </button>
              )
            )}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search topic or question..."
              aria-label="Search Loksewa notes"
              className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:border-[var(--brand-accent)]"
            />
          </div>
        </div>

        {/* Subject Pills/Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-slate-200/80 dark:border-slate-800">
          {['All', ...LOKSEWA_SUBJECTS].map((subject) => (
            <button
              key={subject}
              type="button"
              onClick={() => setSelectedSubject(subject)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                selectedSubject === subject
                  ? 'bg-[var(--brand-accent)]/15 text-[var(--brand-accent)] font-semibold'
                  : 'text-[#687386] dark:text-slate-400 hover:text-[var(--brand-primary)] dark:hover:text-white'
              }`}
            >
              {subject}
            </button>
          ))}
        </div>

        {/* Split Study Index + Active Editorial Reader */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Topic List */}
          <div className="lg:col-span-4 space-y-3">
            {visibleNotes.length === 0 ? (
              <div className="p-6 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-sm text-[#687386]">
                No study notes found for this filter.
              </div>
            ) : (
              visibleNotes.map((note) => {
                const isSelected = activeNote?.id === note.id;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => setActiveNoteId(note.id)}
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className={`w-full text-left p-5 border transition-all ${
                      isSelected
                        ? 'bg-[var(--surface-soft)] dark:bg-[#0B1933] border-[var(--brand-accent)]'
                        : 'bg-white dark:bg-[#0B1933]/60 border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[11px] text-[#687386] dark:text-slate-400 tabular-nums">
                      <span className="font-semibold text-[var(--brand-accent)]">
                        {NOTE_TYPE_LABELS[note.noteType]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{note.subject}</span>
                    </div>
                    <h2 className="mt-1.5 text-sm font-bold text-[var(--brand-primary)] dark:text-white leading-snug">
                      {note.title}
                    </h2>
                    <p className="mt-1.5 text-xs text-[#687386] dark:text-slate-400 line-clamp-2">
                      {note.summary}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Full Answer / Note Reader */}
          <div className="lg:col-span-8">
            {activeNote ? (
              <article
                style={{ borderRadius: 'var(--radius-card)' }}
                className="p-6 sm:p-10 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-6"
              >
                <div className="space-y-3 pb-6 border-b border-slate-200/80 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#687386] dark:text-slate-400 tabular-nums">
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

                  <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--brand-primary)] dark:text-white">
                    {activeNote.title}
                  </h2>

                  <div className="text-xs font-medium text-[#687386] dark:text-slate-400">
                    Syllabus Topic: {activeNote.topic}
                  </div>

                  {activeNote.questionPrompt && (
                    <div className="mt-4 p-4 rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-800">
                      <div className="text-[11px] font-mono text-[var(--brand-accent)] mb-1">
                        Exam Question Prompt
                      </div>
                      <p className="text-sm font-medium text-[var(--brand-primary)] dark:text-slate-100">
                        {activeNote.questionPrompt}
                      </p>
                    </div>
                  )}
                </div>

                <EditorialProse content={activeNote.content} />

                {activeNote.keyTakeaways.length > 0 && (
                  <div className="pt-6 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                    <h3 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                      Exam Revision Key Points
                    </h3>
                    <ul className="space-y-1.5 text-sm text-[#687386] dark:text-slate-300 list-disc pl-5">
                      {activeNote.keyTakeaways.map((point, idx) => (
                        <li key={idx}>{point}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeNote.references.length > 0 && (
                  <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-semibold text-[#687386] dark:text-slate-400">
                      References &amp; Legal Sources
                    </div>
                    <div className="flex flex-wrap gap-4 text-xs">
                      {activeNote.references.map((ref, idx) => (
                        <a
                          key={idx}
                          href={ref.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--brand-accent)] hover:underline font-medium"
                        >
                          {ref.label}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {relatedNotes.length > 0 && (
                  <div className="pt-6 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
                    <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
                      Related Study Notes
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {relatedNotes.map((rel) => (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => setActiveNoteId(rel.id)}
                          className="p-3 text-left rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200/80 dark:border-slate-800 hover:border-[var(--brand-accent)] transition-colors"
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
              </article>
            ) : (
              <div className="p-10 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-center space-y-3">
                <p className="text-sm text-[#687386]">Select a study note to start reading.</p>
                <Link
                  to="/quiz"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                >
                  <span>Go to MCQ Practice</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
