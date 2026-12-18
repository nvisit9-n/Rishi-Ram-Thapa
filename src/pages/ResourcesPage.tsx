import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Check,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  Landmark,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { RESOURCE_CATEGORIES, StudyResource } from '../data/knowledgeDefaults';
import { UploadedFileItem } from '../data/siteData';
import { usePageSeo } from '../utils/seo';
import { getSafeHttpsUrl } from '../utils/url';
import {
  ResourcePreviewKind,
  getResourcePreviewKind,
  getSafeResourceHref,
  isUnresolvedMediaRef,
  openValidatedPdfInNewTab,
  triggerStudyResourceDownload,
} from '../utils/resourceDownload';
import { PageBreadcrumbs } from '../components/PageBreadcrumbs';
import { ResilientImage } from '../components/ResilientImage';

interface ResourcesPageProps {
  resources: StudyResource[];
  legacyFiles: UploadedFileItem[];
  isOwner: boolean;
  onManageResources: () => void;
}

const PREVIEW_TYPE_LABEL: Record<ResourcePreviewKind, string> = {
  pdf: 'PDF',
  image: 'Image',
  external: 'External Link',
  text: 'Study Sheet',
  syncing: 'Syncing File',
  invalid: 'Restricted Link',
};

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
      { name: 'Learning Hub', path: '/learning' },
      { name: 'Study Resources', path: '/resources' },
    ],
  });

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewResource, setPreviewResource] = useState<StudyResource | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [recentlyDownloadedId, setRecentlyDownloadedId] = useState<string | null>(null);

  useEffect(() => {
    if (!previewResource) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewResource(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewResource]);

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

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    combinedResources.forEach((r) => {
      map.set(r.category, (map.get(r.category) || 0) + 1);
    });
    return map;
  }, [combinedResources]);

  const availableSubjects = useMemo(() => {
    const subjects = Array.from(
      new Set(combinedResources.map((r) => r.subjectArea).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
    return ['All', ...subjects];
  }, [combinedResources]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedResources.filter((r) => {
      const catOk = selectedCategory === 'All' || r.category === selectedCategory;
      const subOk = selectedSubject === 'All' || r.subjectArea === selectedSubject;
      const qOk =
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.subjectArea.toLowerCase().includes(q) ||
        r.fileName.toLowerCase().includes(q);
      return catOk && subOk && qOk;
    });
  }, [combinedResources, selectedCategory, selectedSubject, searchQuery]);

  const hasActiveFilters =
    selectedCategory !== 'All' || selectedSubject !== 'All' || searchQuery.trim().length > 0;

  const handleResetFilters = () => {
    setSelectedCategory('All');
    setSelectedSubject('All');
    setSearchQuery('');
  };

  const handleDownload = (item: StudyResource) => {
    const result = triggerStudyResourceDownload(item);
    if (!result.ok) {
      setDownloadError(result.message || 'Unable to start download.');
      return;
    }
    setDownloadError(null);
    setRecentlyDownloadedId(item.id);
    window.setTimeout(() => {
      setRecentlyDownloadedId((prev) => (prev === item.id ? null : prev));
    }, 2200);
  };

  const handleOpenUploadedPdf = (item: StudyResource) => {
    const result = openValidatedPdfInNewTab(item.mediaRef);
    if (!result.ok) {
      setDownloadError(result.message || 'Unable to open PDF preview.');
      return;
    }
    setDownloadError(null);
  };

  const previewKind = previewResource ? getResourcePreviewKind(previewResource) : null;
  const previewIsSyncing = previewResource ? isUnresolvedMediaRef(previewResource.mediaRef) : false;
  const previewSafeHref = previewResource
    ? getSafeResourceHref(previewResource.mediaRef, { allowOfficeDocuments: true })
    : '';
  const previewSafeExternalUrl = previewResource ? getSafeHttpsUrl(previewResource.mediaRef) : '';
  const previewIsVerifiedDataPdf = Boolean(
    previewSafeHref && previewSafeHref.startsWith('data:application/pdf;base64,')
  );
  const previewExternalHost = useMemo(() => {
    if (!previewSafeExternalUrl) return '';
    try {
      return new URL(previewSafeExternalUrl).hostname;
    } catch {
      return '';
    }
  }, [previewSafeExternalUrl]);

  return (
    <div className="bg-white dark:bg-[#071021] min-h-[75vh] transition-colors">
      {/* Header */}
      <section className="border-b border-[#E8EDF4] dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-10 lg:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <PageBreadcrumbs
            items={[
              { label: 'Home', to: '/' },
              { label: 'Learning Hub', to: '/learning' },
              { label: 'Study Resources' },
            ]}
          />

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <div className="text-xs font-mono text-[var(--brand-accent)] dark:text-blue-400">
                Educational Resource Library
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--brand-primary)] dark:text-white">
                Study Resources &amp; Downloads
              </h1>
              <p className="text-sm sm:text-base text-[#64748B] dark:text-slate-300 leading-relaxed max-w-2xl">
                Downloadable study sheets, PDF documents, model answer frameworks, and structured reference materials for Loksewa and banking examinations.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/quiz"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap"
              >
                <BookOpenCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Practice MCQ Questions</span>
              </Link>
              {isOwner && (
                <button
                  type="button"
                  onClick={onManageResources}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-accent)] dark:text-blue-400 border border-[var(--brand-accent)]/40 rounded-md hover:bg-[var(--brand-accent)] hover:text-white transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload / Manage PDFs</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 space-y-6">
        {/* Filter Bar */}
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
              role="tablist"
              aria-label="Resource categories"
            >
              {['All', ...RESOURCE_CATEGORIES].map((cat) => {
                const count =
                  cat === 'All' ? combinedResources.length : categoryCounts.get(cat) || 0;
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      active
                        ? 'bg-[var(--brand-accent)] text-white'
                        : 'bg-[var(--surface-soft)] dark:bg-[#0B1933] text-[#64748B] dark:text-slate-300 border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/50'
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              {availableSubjects.length > 2 && (
                <select
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  aria-label="Filter by subject area"
                  className="px-3 py-2 min-h-[40px] text-xs font-medium bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-md text-[var(--brand-primary)] dark:text-slate-200 focus:outline-none focus:border-[var(--brand-accent)]"
                >
                  {availableSubjects.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj === 'All' ? 'All Subject Areas' : subj}
                    </option>
                  ))}
                </select>
              )}

              <div className="relative w-full sm:w-64">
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
                  className="w-full pl-9 pr-8 py-2 min-h-[40px] text-sm bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-md text-[var(--brand-primary)] dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[var(--brand-accent)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search query"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[var(--brand-primary)] dark:hover:text-white p-0.5"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-[var(--brand-accent)] dark:text-blue-400 border border-[#E8EDF4] dark:border-slate-800 rounded-md hover:border-[var(--brand-accent)] transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          <div className="text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
            Showing <strong className="text-[var(--brand-primary)] dark:text-white">{filtered.length}</strong> of {combinedResources.length} study resources
          </div>
        </div>

        {/* Download Error Alert */}
        {downloadError && (
          <div
            role="alert"
            className="p-4 rounded-md border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs sm:text-sm text-rose-700 dark:text-rose-200 flex items-center justify-between gap-4"
          >
            <span>{downloadError}</span>
            <button
              type="button"
              onClick={() => setDownloadError(null)}
              className="text-xs font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Resource List */}
        {filtered.length === 0 ? (
          <div className="py-16 px-5 text-center border border-dashed border-[#E8EDF4] dark:border-slate-700 rounded-lg space-y-3">
            <p className="text-sm font-medium text-[var(--brand-primary)] dark:text-slate-200">
              No study resources match your current filters.
            </p>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Try clearing your search term or selecting another category or subject area.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Show All Resources</span>
              </button>
            )}
          </div>
        ) : (
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="border border-[#E8EDF4] dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0B1933] divide-y divide-[#E8EDF4] dark:divide-slate-800 overflow-hidden"
          >
            {filtered.map((res) => {
              const kind = getResourcePreviewKind(res);
              const isDownloaded = recentlyDownloadedId === res.id;
              return (
                <div
                  key={res.id}
                  className="p-5 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/80 dark:hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-10 h-10 rounded-md bg-white dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 flex items-center justify-center text-[var(--brand-accent)] shrink-0">
                      {kind === 'image' ? (
                        <ImageIcon className="w-4 h-4" aria-hidden="true" />
                      ) : kind === 'external' ? (
                        <ExternalLink className="w-4 h-4" aria-hidden="true" />
                      ) : kind === 'invalid' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      ) : (
                        <FileText className="w-4 h-4" aria-hidden="true" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                        <span className="font-semibold text-[var(--brand-accent)] dark:text-blue-400">
                          {res.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{res.subjectArea}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{PREVIEW_TYPE_LABEL[kind]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{res.sizeLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>Updated {res.uploadedAt}</span>
                      </div>
                      <h2 className="text-sm sm:text-base font-bold text-[var(--brand-primary)] dark:text-white leading-snug break-words">
                        {res.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                        {res.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewResource(res)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200 bg-white dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md transition-colors whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Preview</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownload(res)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-xs font-semibold text-white bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap"
                    >
                      {isDownloaded ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Downloaded</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Download</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Cross-Hub Navigation */}
        <div className="pt-4 border-t border-[#E8EDF4] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link
            to="/loksewa"
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-4 sm:p-5 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <BookOpen className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--brand-primary)] dark:text-white truncate">
                  Loksewa Preparation
                </div>
                <div className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                  Read full notes &amp; model answers
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
          </Link>

          <Link
            to="/nrb"
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-4 sm:p-5 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Landmark className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--brand-primary)] dark:text-white truncate">
                  NRB &amp; Banking Hub
                </div>
                <div className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                  Monetary policy &amp; BAFIA briefs
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
          </Link>

          <Link
            to="/knowledge"
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-4 sm:p-5 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <FileText className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--brand-primary)] dark:text-white truncate">
                  Knowledge Hub
                </div>
                <div className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                  Economy &amp; policy research briefs
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Accessible Resource Preview Modal */}
      {previewResource && previewKind && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="resource-preview-title"
          className="fixed inset-0 z-50 bg-[#071021]/75 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
          onClick={() => setPreviewResource(null)}
        >
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-[#E8EDF4] dark:border-slate-800 flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[var(--brand-accent)] dark:text-blue-400 tabular-nums">
                  <span>{previewResource.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{previewResource.subjectArea}</span>
                  <span aria-hidden="true">·</span>
                  <span>{previewResource.sizeLabel}</span>
                </div>
                <h2
                  id="resource-preview-title"
                  className="text-base sm:text-lg font-bold text-[var(--brand-primary)] dark:text-white leading-snug break-words"
                >
                  {previewResource.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setPreviewResource(null)}
                aria-label="Close resource preview"
                className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-[#E8EDF4] dark:border-slate-700 text-[#64748B] dark:text-slate-300 hover:text-[var(--brand-primary)] dark:hover:text-white shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              {previewKind === 'invalid' ? (
                <div
                  role="alert"
                  className="p-5 sm:p-6 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-md space-y-2 text-xs sm:text-sm text-amber-900 dark:text-amber-200"
                >
                  <div className="font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Resource Link Blocked for Security</span>
                  </div>
                  <p className="leading-relaxed">
                    This resource reference is not a verified HTTPS destination or supported document format, so preview and direct download are disabled.
                  </p>
                </div>
              ) : previewKind === 'syncing' || previewIsSyncing ? (
                <div className="p-5 sm:p-6 bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 rounded-md space-y-3">
                  <div className="text-xs font-mono text-[var(--brand-accent)] dark:text-blue-400">
                    Syncing Cloud Resource
                  </div>
                  <p className="text-sm text-[#252B36] dark:text-slate-200 leading-relaxed">
                    This file is still loading from cloud storage. Close and reopen in a moment once sync finishes.
                  </p>
                </div>
              ) : previewKind === 'pdf' && previewIsVerifiedDataPdf ? (
                <div className="p-5 sm:p-6 bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 rounded-md space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#64748B] dark:text-slate-400">
                    <span>Verified Uploaded PDF · {previewResource.fileName}</span>
                    <span>{previewResource.sizeLabel}</span>
                  </div>
                  <p className="text-sm sm:text-base text-[#252B36] dark:text-slate-200 leading-[1.8] break-words">
                    {previewResource.description || 'Verified PDF study document ready to open or download.'}
                  </p>
                  <div className="pt-3 border-t border-[#E8EDF4] dark:border-slate-800 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleOpenUploadedPdf(previewResource)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] text-xs font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 rounded-md hover:border-[var(--brand-accent)]"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                      <span>Open PDF in New Tab</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(previewResource)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Download PDF</span>
                    </button>
                  </div>
                </div>
              ) : previewSafeExternalUrl && previewKind !== 'image' ? (
                <div className="p-5 sm:p-6 bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 rounded-md space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#64748B] dark:text-slate-400">
                    <span>External HTTPS Resource{previewExternalHost ? ` · ${previewExternalHost}` : ''}</span>
                    <span>{previewResource.fileName || previewResource.sizeLabel}</span>
                  </div>
                  <p className="text-sm sm:text-base text-[#252B36] dark:text-slate-200 leading-[1.8] break-words">
                    {previewResource.description}
                  </p>
                  <div className="pt-3 border-t border-[#E8EDF4] dark:border-slate-800 text-xs text-[#64748B] dark:text-slate-400 grid grid-cols-1 sm:grid-cols-2 gap-2 tabular-nums">
                    <div>Subject Area: {previewResource.subjectArea}</div>
                    <div>Last Updated: {previewResource.uploadedAt}</div>
                  </div>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    External files open directly on the source domain in a new tab rather than embedding inside the page.
                  </p>
                </div>
              ) : previewKind === 'image' && previewSafeHref && !previewIsSyncing ? (
                <div className="bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 rounded-md p-3 flex justify-center">
                  <ResilientImage
                    src={previewSafeHref}
                    alt={previewResource.title}
                    fallbackLabel={`${previewResource.title} — Image could not be displayed inline`}
                    naturalAspect
                    className="max-h-[55vh] w-auto object-contain rounded"
                  />
                </div>
              ) : (
                <div className="p-5 sm:p-6 bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 rounded-md space-y-4">
                  <div className="text-xs font-mono text-[#64748B] dark:text-slate-400">
                    Study Sheet Summary · {previewResource.fileName || `${previewResource.id}.txt`}
                  </div>
                  <p className="text-sm sm:text-base text-[#252B36] dark:text-slate-200 leading-[1.8] break-words">
                    {previewResource.description}
                  </p>
                  <div className="pt-3 border-t border-[#E8EDF4] dark:border-slate-800 text-xs text-[#64748B] dark:text-slate-400 grid grid-cols-1 sm:grid-cols-2 gap-2 tabular-nums">
                    <div>Subject Area: {previewResource.subjectArea}</div>
                    <div>Last Updated: {previewResource.uploadedAt}</div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 sm:px-6 py-4 border-t border-[#E8EDF4] dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setPreviewResource(null)}
                className="px-4 py-2 min-h-[38px] text-xs font-semibold text-[#64748B] dark:text-slate-300 border border-[#E8EDF4] dark:border-slate-700 rounded-md hover:border-[var(--brand-accent)]"
              >
                Close
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                {previewSafeExternalUrl && (
                  <a
                    href={previewSafeExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-700 rounded-md hover:border-[var(--brand-accent)]"
                  >
                    <span>Open Source Link</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}

                {previewKind !== 'invalid' && previewKind !== 'syncing' && (
                  <button
                    type="button"
                    onClick={() => handleDownload(previewResource)}
                    className="inline-flex items-center gap-2 px-4 py-2 min-h-[38px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {previewKind === 'text' && !previewSafeHref
                        ? 'Download Study Sheet (.txt)'
                        : previewSafeExternalUrl
                        ? 'Open Resource'
                        : 'Download File'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}