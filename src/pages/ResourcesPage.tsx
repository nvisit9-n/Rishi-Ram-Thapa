import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpenCheck, Download, FileText, Plus, Search } from 'lucide-react';
import { RESOURCE_CATEGORIES, StudyResource } from '../data/knowledgeDefaults';
import { UploadedFileItem } from '../data/siteData';
import { usePageSeo } from '../utils/seo';

interface ResourcesPageProps {
  resources: StudyResource[];
  legacyFiles: UploadedFileItem[];
  isOwner: boolean;
  onManageResources: () => void;
}

export function ResourcesPage({
  resources,
  legacyFiles,
  isOwner,
  onManageResources,
}: ResourcesPageProps) {
  usePageSeo({
    title: 'Study Resources & PDFs — Loksewa & Banking | Rishi Ram Thapa',
    description:
      'Downloadable study notes, PDF documents, model answers, and reference materials for Loksewa and banking preparation.',
    path: '/resources',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Study Resources', path: '/resources' },
    ],
  });

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const combinedResources = useMemo<StudyResource[]>(() => {
    const legacyMapped: StudyResource[] = legacyFiles.map((f) => ({
      id: `legacy-${f.id}`,
      title: f.name,
      description: `Uploaded reference resource (${f.category})`,
      category: 'PDF Documents',
      subjectArea: f.category || 'General',
      fileName: f.name,
      sizeLabel: f.sizeLabel,
      mediaRef: f.dataUrl,
      uploadedAt: f.uploadedAt,
      status: 'published',
    }));
    const existingIds = new Set(resources.map((r) => r.id));
    return [
      ...resources.filter((r) => isOwner || r.status === 'published'),
      ...legacyMapped.filter((l) => !existingIds.has(l.id)),
    ];
  }, [resources, legacyFiles, isOwner]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedResources.filter((r) => {
      const catOk = selectedCategory === 'All' || r.category === selectedCategory;
      const qOk =
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.subjectArea.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [combinedResources, selectedCategory, searchQuery]);

  const handleDownload = (item: StudyResource) => {
    if (item.mediaRef && !item.mediaRef.startsWith('media://')) {
      const link = document.createElement('a');
      link.href = item.mediaRef;
      link.download = item.fileName || `${item.title}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    // Generate clean downloadable summary file for text study sheets without attached binary
    const textContent = `${item.title}\nCategory: ${item.category} (${item.subjectArea})\nUpdated: ${item.uploadedAt}\n\n${item.description}\n\nSource: rishiramthapa.com.np`;
    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = item.fileName || `${item.id}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white dark:bg-[#071021] min-h-[75vh] transition-colors">
      <section className="border-b border-slate-200/80 dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="text-xs font-mono text-[var(--brand-accent)]">
              Educational Resource Library
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white">
              Study Resources &amp; Downloads
            </h1>
            <p className="text-sm sm:text-base text-[#687386] dark:text-slate-300 leading-relaxed">
              Study checklists, PDF documents, model answer frameworks, and curated reference materials for Loksewa and banking examinations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/quiz"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity"
            >
              <BookOpenCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Practice MCQ Questions</span>
            </Link>
            {isOwner && (
              <button
                type="button"
                onClick={onManageResources}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-accent)] border border-[var(--brand-accent)]/40 rounded-md hover:bg-[var(--brand-accent)] hover:text-white transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Upload / Manage PDFs</span>
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {['All', ...RESOURCE_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'bg-[var(--brand-accent)] text-white'
                    : 'bg-[var(--surface-soft)] dark:bg-[#0B1933] text-[#687386] dark:text-slate-300 border border-slate-200/80 dark:border-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72 shrink-0">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search study resources..."
              aria-label="Search study resources"
              className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:border-[var(--brand-accent)]"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-16 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-sm text-[#687386]">
            No study resources match this filter yet.
          </div>
        ) : (
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="border border-slate-200/90 dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0B1933] divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden"
          >
            {filtered.map((res) => (
              <div
                key={res.id}
                className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/70 dark:hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-10 h-10 rounded-md bg-white dark:bg-[#071021] border border-slate-200 dark:border-slate-800 flex items-center justify-center text-[var(--brand-accent)] shrink-0">
                    <FileText className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#687386] dark:text-slate-400 tabular-nums">
                      <span className="font-semibold text-[var(--brand-accent)]">
                        {res.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{res.subjectArea}</span>
                      <span aria-hidden="true">·</span>
                      <span>{res.sizeLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{res.uploadedAt}</span>
                    </div>
                    <h2 className="text-sm sm:text-base font-bold text-[var(--brand-primary)] dark:text-white">
                      {res.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#687386] dark:text-slate-300">
                      {res.description}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDownload(res)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] text-xs font-semibold text-white bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
