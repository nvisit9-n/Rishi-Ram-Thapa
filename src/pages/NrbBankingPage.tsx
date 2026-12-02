import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Info, Landmark, Plus, Search } from 'lucide-react';
import { NRB_CATEGORIES, NrbNote } from '../data/knowledgeDefaults';
import { usePageSeo } from '../utils/seo';
import { EditorialProse } from '../components/EditorialProse';

interface NrbBankingPageProps {
  notes: NrbNote[];
  isOwner: boolean;
  onManageNrb: () => void;
}

export function NrbBankingPage({ notes, isOwner, onManageNrb }: NrbBankingPageProps) {
  usePageSeo({
    title: 'Nepal Rastra Bank & Banking Study Hub | Rishi Ram Thapa',
    description:
      'Detailed study guides on Nepal Rastra Bank, Monetary Policy, BAFIA banking system, financial regulations, and institutional references.',
    path: '/nrb',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'NRB & Banking', path: '/nrb' },
    ],
  });

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);

  const visibleNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (!isOwner && n.status !== 'published') return false;
      const catOk = selectedCategory === 'All' || n.category === selectedCategory;
      const qOk =
        !q ||
        n.title.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [notes, isOwner, selectedCategory, searchQuery]);

  const activeNote = visibleNotes.find((n) => n.id === activeId) || visibleNotes[0] || null;

  return (
    <div className="bg-white dark:bg-[#071021] min-h-[80vh] transition-colors">
      <section className="border-b border-slate-200/80 dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="text-xs font-mono text-[var(--brand-accent)]">
              Central Banking &amp; Finance Knowledge
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white">
              Nepal Rastra Bank &amp; Banking Section
            </h1>
            <p className="text-sm sm:text-base text-[#687386] dark:text-slate-300 leading-relaxed">
              Structured banking study notes, monetary policy breakdowns, and regulatory frameworks—always clearly distinguished from official Nepal Rastra Bank publications.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/quiz"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity"
            >
              <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Banking MCQ Practice</span>
            </Link>
            {isOwner && (
              <button
                type="button"
                onClick={onManageNrb}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-accent)] border border-[var(--brand-accent)]/40 rounded-md hover:bg-[var(--brand-accent)] hover:text-white transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Manage NRB Notes</span>
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-8 space-y-6">
        {/* Institutional Distinction Banner */}
        <div className="p-4 rounded-md bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-[#687386] dark:text-slate-300">
          <Info className="w-4 h-4 text-[var(--brand-accent)] shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            <strong className="text-[var(--brand-primary)] dark:text-white">
              Educational Independence Notice:
            </strong>{' '}
            Study guides marked <em>Educational Note</em> are personal analytical summaries prepared for banking literacy and exam study. Always verify binding policy rates, directives, and statutory amendments against linked{' '}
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

        {/* Category Filter + Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {['All', ...NRB_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === cat
                    ? 'bg-[var(--brand-accent)] text-white font-semibold'
                    : 'text-[#687386] dark:text-slate-300 hover:bg-[var(--surface-soft)] dark:hover:bg-[#0B1933]'
                }`}
              >
                {cat}
              </button>
            ))}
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
              placeholder="Search banking notes..."
              aria-label="Search NRB and banking notes"
              className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:border-[var(--brand-accent)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 space-y-3">
            {visibleNotes.map((note) => {
              const selected = activeNote?.id === note.id;
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setActiveId(note.id)}
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className={`w-full text-left p-5 border transition-all ${
                    selected
                      ? 'bg-[var(--surface-soft)] dark:bg-[#0B1933] border-[var(--brand-accent)]'
                      : 'bg-white dark:bg-[#0B1933]/60 border-slate-200/90 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 text-[11px] text-[#687386] dark:text-slate-400">
                    <span className="font-semibold text-[var(--brand-accent)]">{note.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {note.contentClassification === 'official_reference'
                        ? 'Official Reference'
                        : 'Educational Note'}
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-sm font-bold text-[var(--brand-primary)] dark:text-white leading-snug">
                    {note.title}
                  </h2>
                  <p className="mt-1.5 text-xs text-[#687386] dark:text-slate-400 line-clamp-2">
                    {note.summary}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8">
            {activeNote ? (
              <article
                style={{ borderRadius: 'var(--radius-card)' }}
                className="p-6 sm:p-10 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-6"
              >
                <div className="space-y-3 pb-6 border-b border-slate-200/80 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#687386] dark:text-slate-400 tabular-nums">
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
                    <span>Updated {activeNote.updatedDateLabel || activeNote.publishedDate}</span>
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--brand-primary)] dark:text-white">
                    {activeNote.title}
                  </h2>
                </div>

                <EditorialProse content={activeNote.content} />

                {activeNote.officialSources.length > 0 && (
                  <div className="pt-6 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                    <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
                      Official Sources &amp; External References
                    </div>
                    <div className="space-y-1.5">
                      {activeNote.officialSources.map((src, idx) => (
                        <a
                          key={idx}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 text-xs font-medium text-[var(--brand-accent)] hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{src.label}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            ) : (
              <div className="p-10 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-sm text-[#687386]">
                No banking notes match this category or search.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
