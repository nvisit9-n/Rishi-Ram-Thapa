import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Landmark,
  Layers,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  BLOG_CATEGORIES,
  CmsArticle,
  KNOWLEDGE_TOPICS,
  StudyResource,
  estimateReadTime,
} from '../data/knowledgeDefaults';
import { usePageSeo } from '../utils/seo';
import { getSafeExternalUrl } from '../utils/url';
import { triggerStudyResourceDownload } from '../utils/resourceDownload';
import { EditorialProse } from '../components/EditorialProse';
import { PageBreadcrumbs } from '../components/PageBreadcrumbs';
import { ResilientImage } from '../components/ResilientImage';

interface PublicationsHubProps {
  mode: 'blog' | 'knowledge' | 'insights';
  articles: CmsArticle[];
  resources?: StudyResource[];
  isOwner: boolean;
  onManageArticles: () => void;
}

const ITEMS_PER_PAGE = 6;

function resolveReadTime(article: CmsArticle): string {
  const body = article.body?.trim();
  if (!body) return article.readTime?.trim() || '';
  return article.readTime?.trim() || estimateReadTime(body);
}

export function PublicationsHubPage({
  mode,
  articles,
  resources = [],
  isOwner,
  onManageArticles,
}: PublicationsHubProps) {
  const isKnowledge = mode === 'knowledge';
  const isInsights = mode === 'insights';
  const basePath = isKnowledge ? '/knowledge' : isInsights ? '/insights' : '/blog';
  const pageHeading = isKnowledge
    ? 'Knowledge Hub'
    : isInsights
    ? 'Insights & Perspectives'
    : 'Blog & Publications';

  usePageSeo({
    title: isKnowledge
      ? 'Knowledge Hub — Nepalese Economy, Policy & Research | Rishi Ram Thapa'
      : isInsights
      ? 'Insights & Perspectives — Design, Banking & Research | Rishi Ram Thapa'
      : 'Blog & Publications — Design, Banking & Research | Rishi Ram Thapa',
    description: isKnowledge
      ? 'Research briefs on Nepalese economy, national budget, economic survey, monetary and fiscal policy, and current affairs.'
      : 'Editorial articles on graphic design, management discipline, banking literacy, and personal growth by Rishi Ram Thapa.',
    path: basePath,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      ...(isKnowledge ? [{ name: 'Learning Hub', path: '/learning' }] : []),
      { name: pageHeading, path: basePath },
    ],
  });

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const visiblePool = useMemo(() => {
    return articles.filter((a) => {
      if (!isOwner && a.status !== 'published') return false;
      return isKnowledge ? a.section === 'knowledge' : true;
    });
  }, [articles, isOwner, isKnowledge]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    visiblePool.forEach((a) => {
      map.set(a.category, (map.get(a.category) || 0) + 1);
    });
    return map;
  }, [visiblePool]);

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    visiblePool.forEach((a) => a.tags.forEach((t) => tagSet.add(t)));
    return ['All', ...Array.from(tagSet)];
  }, [visiblePool]);

  const categories = useMemo(() => {
    const extraCats = Array.from(new Set(visiblePool.map((a) => a.category)));
    const base = isKnowledge ? KNOWLEDGE_TOPICS : BLOG_CATEGORIES;
    return ['All', ...base, ...extraCats].filter((val, idx, arr) => arr.indexOf(val) === idx);
  }, [isKnowledge, visiblePool]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visiblePool.filter((a) => {
      const catOk = selectedCategory === 'All' || a.category === selectedCategory;
      const tagOk = selectedTag === 'All' || a.tags.includes(selectedTag);
      const qOk =
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        a.excerpt.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q));
      return catOk && tagOk && qOk;
    });
  }, [visiblePool, selectedCategory, selectedTag, searchQuery]);

  const hasActiveFilters =
    selectedCategory !== 'All' || selectedTag !== 'All' || searchQuery.trim().length > 0;

  const featuredArticle = !isKnowledge
    ? filtered.find((a) => a.featured) || filtered[0] || null
    : null;

  const showSpotlight = Boolean(featuredArticle && !hasActiveFilters && page === 1);

  const gridPool = useMemo(() => {
    if (!showSpotlight || !featuredArticle) return filtered;
    return filtered.filter((a) => a.id !== featuredArticle.id);
  }, [filtered, showSpotlight, featuredArticle]);

  const totalPages = Math.max(1, Math.ceil(gridPool.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paginated = gridPool.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const matchingKnowledgeResources = useMemo(() => {
    if (!isKnowledge) return [];
    return resources
      .filter((r) => isOwner || r.status === 'published')
      .filter((r) =>
        /econom|fiscal|budget|policy|research|banking|general|financial/i.test(
          `${r.subjectArea} ${r.category} ${r.title}`
        )
      )
      .slice(0, 4);
  }, [isKnowledge, resources, isOwner]);

  const handleResetFilters = () => {
    setSelectedCategory('All');
    setSelectedTag('All');
    setSearchQuery('');
    setPage(1);
  };

  return (
    <div className="bg-white dark:bg-[#071021] min-h-[80vh] transition-colors">
      {/* Page Header */}
      <section className="border-b border-[#E8EDF4] dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-10 lg:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <PageBreadcrumbs
            items={[
              { label: 'Home', to: '/' },
              ...(isKnowledge ? [{ label: 'Learning Hub', to: '/learning' }] : []),
              { label: pageHeading },
            ]}
          />

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <div className="text-xs font-mono text-[var(--brand-accent)] dark:text-blue-400">
                {isKnowledge
                  ? 'Research, Economy & Public Policy'
                  : 'Editorial Writing & Perspectives'}
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--brand-primary)] dark:text-white">
                {pageHeading}
              </h1>
              <p className="text-sm sm:text-base text-[#64748B] dark:text-slate-300 leading-relaxed max-w-2xl">
                {isKnowledge
                  ? 'Structured study briefs covering Nepal’s macroeconomy, national budget priorities, monetary & fiscal policy, financial markets, and current policy affairs.'
                  : 'Long-form essays and practical reflections connecting visual communication systems, banking literacy, management discipline, and continuous learning.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {isKnowledge ? (
                <Link
                  to="/insights"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)] rounded-md transition-colors whitespace-nowrap"
                >
                  <span>Explore Insights</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              ) : (
                <Link
                  to="/knowledge"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)] rounded-md transition-colors whitespace-nowrap"
                >
                  <span>Knowledge Hub</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}

              {isOwner && (
                <button
                  type="button"
                  onClick={onManageArticles}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Write / Manage Articles</span>
                </button>
              )}
            </div>
          </div>

          {/* Knowledge Hub Topic Matrix */}
          {isKnowledge && (
            <div className="pt-2 space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[11px] font-mono text-[#64748B] dark:text-slate-400">
                  Topic Directory ({visiblePool.length} published briefs)
                </span>
                {selectedCategory !== 'All' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('All');
                      setPage(1);
                    }}
                    className="text-xs font-semibold text-[var(--brand-accent)] dark:text-blue-400 hover:underline"
                  >
                    Show All Topics
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {KNOWLEDGE_TOPICS.map((topic) => {
                  const count = categoryCounts.get(topic) || 0;
                  const active = selectedCategory === topic;
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(active ? 'All' : topic);
                        setPage(1);
                      }}
                      aria-pressed={active}
                      className={`p-3 rounded-md border text-left transition-colors flex flex-col justify-between gap-2 min-h-[72px] ${
                        active
                          ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white border-[var(--brand-primary)] dark:border-[var(--brand-accent)]'
                          : 'bg-white dark:bg-[#0B1933] border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 text-[var(--brand-primary)] dark:text-slate-100'
                      }`}
                    >
                      <span className="text-xs font-semibold leading-snug line-clamp-2">
                        {topic}
                      </span>
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          active
                            ? 'text-blue-200 dark:text-blue-100'
                            : count > 0
                            ? 'text-[var(--brand-accent)] dark:text-blue-400'
                            : 'text-[#64748B] dark:text-slate-500'
                        }`}
                      >
                        {count} {count === 1 ? 'brief' : 'briefs'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 space-y-8">
        {/* Filter & Search Toolbar */}
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            {!isKnowledge ? (
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="tablist"
                aria-label="Article categories"
              >
                {categories.map((cat) => {
                  const count =
                    cat === 'All' ? visiblePool.length : categoryCounts.get(cat) || 0;
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedCategory(cat);
                        setPage(1);
                      }}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors tabular-nums ${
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
            ) : (
              <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                <Layers className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
                <span>
                  Showing <strong className="text-[var(--brand-primary)] dark:text-white">{filtered.length}</strong> of {visiblePool.length} publications
                  {selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}
                </span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto shrink-0">
              <div className="relative w-full sm:w-72">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={isKnowledge ? 'Search briefs, policy, tags...' : 'Search title, tag, or topic...'}
                  aria-label="Search articles"
                  className="w-full pl-9 pr-8 py-2 min-h-[40px] text-sm bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-md text-[var(--brand-primary)] dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[var(--brand-accent)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setPage(1);
                    }}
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

          {allTags.length > 2 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#64748B] dark:text-slate-400 font-medium">Tags:</span>
              {allTags.map((tag) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setSelectedTag(tag);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded text-xs transition-colors ${
                      active
                        ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white font-semibold'
                        : 'text-[#64748B] dark:text-slate-300 hover:text-[var(--brand-accent)] dark:hover:text-blue-400 border border-transparent hover:border-[#E8EDF4] dark:hover:border-slate-800'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Featured Spotlight (Insights / Blog page 1 unfiltered) */}
        {showSpotlight && featuredArticle && (
          <Link
            to={`/blog/${featuredArticle.slug}`}
            style={{ borderRadius: 'var(--radius-card)' }}
            className="group grid grid-cols-1 lg:grid-cols-12 items-stretch overflow-hidden bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 transition-colors"
          >
            {featuredArticle.featuredImage && (
              <div className="lg:col-span-5 aspect-[16/10] lg:aspect-auto lg:min-h-[280px] bg-slate-100 dark:bg-[#071021] overflow-hidden border-b lg:border-b-0 lg:border-r border-[#E8EDF4] dark:border-slate-800">
                <ResilientImage
                  src={featuredArticle.featuredImage}
                  alt={featuredArticle.title}
                  priority
                  fallbackLabel={featuredArticle.category}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </div>
            )}
            <div
              className={`${
                featuredArticle.featuredImage ? 'lg:col-span-7' : 'lg:col-span-12'
              } p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6`}
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                  <span className="font-semibold text-[var(--brand-accent)] dark:text-blue-400">
                    Featured · {featuredArticle.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{featuredArticle.publishedDate}</span>
                  {resolveReadTime(featuredArticle) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{resolveReadTime(featuredArticle)}</span>
                    </>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] dark:group-hover:text-blue-400 transition-colors leading-snug">
                  {featuredArticle.title}
                </h2>
                {featuredArticle.subtitle && (
                  <p className="text-sm sm:text-base text-[#64748B] dark:text-slate-300 leading-relaxed">
                    {featuredArticle.subtitle}
                  </p>
                )}
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)] dark:text-blue-400">
                <span>Read Full Publication</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
            </div>
          </Link>
        )}

        {/* Article Grid */}
        {filtered.length === 0 ? (
          <div className="py-16 px-5 text-center border border-dashed border-[#E8EDF4] dark:border-slate-700 rounded-lg space-y-3">
            <p className="text-sm font-medium text-[var(--brand-primary)] dark:text-slate-200">
              No publications matched your current filter or search criteria.
            </p>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              {selectedCategory !== 'All'
                ? `No briefs are published under "${selectedCategory}" yet. Reset filters to view all available briefs.`
                : 'Try adjusting your search keywords or clearing active tag filters.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Show All Publications</span>
              </button>
            )}
          </div>
        ) : (
          paginated.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {paginated.map((article) => {
                const readTimeText = resolveReadTime(article);
                return (
                  <Link
                    key={article.id}
                    to={`/blog/${article.slug}`}
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className="group flex flex-col bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 overflow-hidden transition-colors"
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

                    <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                          <span className="font-semibold text-[var(--brand-accent)] dark:text-blue-400">
                            {article.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{article.publishedDate}</span>
                          {readTimeText && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{readTimeText}</span>
                            </>
                          )}
                          {article.status !== 'published' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-600 dark:text-amber-400 font-semibold uppercase">
                                {article.status}
                              </span>
                            </>
                          )}
                        </div>

                        <h2 className="mt-2.5 text-base font-bold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] dark:group-hover:text-blue-400 transition-colors leading-snug break-words">
                          {article.title}
                        </h2>

                        <p className="mt-2 text-sm text-[#64748B] dark:text-slate-300 leading-relaxed line-clamp-3">
                          {article.excerpt}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#E8EDF4] dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#64748B] dark:text-slate-400 truncate">
                          {article.tags.slice(0, 2).join(' · ') || article.category}
                        </span>
                        <span className="font-semibold text-[var(--brand-accent)] dark:text-blue-400 inline-flex items-center gap-1 shrink-0">
                          Read <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-800 rounded-md disabled:opacity-40 hover:border-[var(--brand-accent)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Previous</span>
            </button>
            <span className="text-xs text-[#64748B] dark:text-slate-400 tabular-nums px-2">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-800 rounded-md disabled:opacity-40 hover:border-[var(--brand-accent)]"
            >
              <span>Next</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Knowledge Hub Matching Research Materials */}
        {isKnowledge && matchingKnowledgeResources.length > 0 && (
          <div className="pt-4 border-t border-[#E8EDF4] dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--brand-primary)] dark:text-white">
                  Related Study Guides &amp; Reference Sheets
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Download concise study notes and policy outlines from the Resource Library.
                </p>
              </div>
              <Link
                to="/resources"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)] dark:text-blue-400 hover:underline shrink-0"
              >
                <span>Open All Study Resources</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            {downloadError && (
              <div
                role="alert"
                className="p-3.5 rounded-md border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-200 flex items-center justify-between gap-3"
              >
                <span>{downloadError}</span>
                <button
                  type="button"
                  onClick={() => setDownloadError(null)}
                  className="font-semibold underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {matchingKnowledgeResources.map((res) => (
                <div
                  key={res.id}
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className="p-4 sm:p-5 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 flex items-start justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-md bg-white dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 flex items-center justify-center text-[var(--brand-accent)] shrink-0">
                      <FileText className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
                        {res.category} · {res.subjectArea} · {res.sizeLabel}
                      </div>
                      <div className="text-sm font-bold text-[var(--brand-primary)] dark:text-white leading-snug">
                        {res.title}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const result = triggerStudyResourceDownload(res);
                      if (!result.ok) {
                        setDownloadError(result.message || 'Unable to download resource.');
                      } else {
                        setDownloadError(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] text-xs font-semibold text-white bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] hover:opacity-95 rounded-md shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Cross-Hub Navigation */}
        <div className="pt-4 border-t border-[#E8EDF4] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                  Central bank policy &amp; BAFIA notes
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
          </Link>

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
                  Subject briefs &amp; model answers
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
          </Link>

          <Link
            to="/quiz"
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-4 sm:p-5 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Layers className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--brand-primary)] dark:text-white truncate">
                  MCQ Practice Bank
                </div>
                <div className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                  Test comprehension topic by topic
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}

interface ArticleReaderPageProps {
  articles: CmsArticle[];
  isLoading?: boolean;
  isOwner: boolean;
  onEditArticle: () => void;
}

export function ArticleReaderPage({
  articles,
  isLoading = false,
  isOwner,
  onEditArticle,
}: ArticleReaderPageProps) {
  const { slug } = useParams<{ slug: string }>();
  const [copied, setCopied] = useState(false);

  const visiblePool = useMemo(
    () => articles.filter((a) => isOwner || a.status === 'published'),
    [articles, isOwner]
  );

  const article = visiblePool.find((a) => a.slug === slug);
  const isInitialLoading = !article && isLoading;
  const isConfirmedMissing = !article && !isLoading;

  const parentSection =
    article?.section === 'knowledge'
      ? { label: 'Knowledge Hub', to: '/knowledge' }
      : { label: 'Insights', to: '/insights' };

  usePageSeo({
    title: article
      ? article.seoTitle || `${article.title} | Rishi Ram Thapa`
      : isInitialLoading
      ? 'Loading Publication... | Rishi Ram Thapa'
      : 'Article Not Found | Rishi Ram Thapa',
    description: article
      ? article.seoDescription || article.excerpt
      : isInitialLoading
      ? 'Loading publication from Rishi Ram Thapa Knowledge Hub and Insights.'
      : 'Requested publication was not found.',
    path: `/blog/${slug || ''}`,
    ogType: article ? 'article' : 'website',
    noIndex: isConfirmedMissing,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: parentSection.label, path: parentSection.to },
      ...(article ? [{ name: article.title, path: `/blog/${article.slug}` }] : []),
    ],
    articleSchema: article
      ? {
          headline: article.title,
          description: article.excerpt,
          datePublished: article.publishedDate,
          dateModified: article.updatedDateLabel || article.publishedDate,
          authorName: article.authorName || 'Rishi Ram Thapa',
          keywords: article.tags,
        }
      : undefined,
  });

  if (isInitialLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6" aria-busy="true">
        <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-9 w-3/4 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-5 w-1/2 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
        <div className="space-y-3 pt-4">
          <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
          <div className="h-4 w-11/12 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
          <div className="h-4 w-4/5 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
        </div>
        <p className="text-xs font-mono text-[#64748B] dark:text-slate-400">
          Loading publication...
        </p>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-24 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[var(--brand-primary)] dark:text-white">
          Publication Not Found
        </h1>
        <p className="text-sm text-[#64748B] dark:text-slate-400">
          This publication may have been moved or is still in draft review.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/insights"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Insights</span>
          </Link>
          <Link
            to="/knowledge"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[var(--brand-primary)] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-800 rounded-md hover:border-[var(--brand-accent)]"
          >
            <span>Open Knowledge Hub</span>
          </Link>
        </div>
      </div>
    );
  }

  const readTimeText = resolveReadTime(article);
  const currentIndex = visiblePool.findIndex((a) => a.id === article.id);
  const prevArticle = currentIndex > 0 ? visiblePool[currentIndex - 1] : null;
  const nextArticle =
    currentIndex >= 0 && currentIndex + 1 < visiblePool.length
      ? visiblePool[currentIndex + 1]
      : null;

  const related = visiblePool
    .filter(
      (other) =>
        other.id !== article.id &&
        other.slug !== article.slug &&
        other.title !== article.title &&
        (other.category === article.category ||
          other.tags.some((t) => article.tags.includes(t)))
    )
    .slice(0, 3);

  const shareUrl =
    typeof window !== 'undefined'
      ? window.location.href
      : `https://www.rishiramthapa.com.np/blog/${article.slug}`;

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
        return;
      }
    } catch {
      // Fallback below for iframe/permission-restricted environments
    }

    try {
      const input = document.createElement('textarea');
      input.value = shareUrl;
      input.setAttribute('readonly', '');
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      const success = document.execCommand('copy');
      document.body.removeChild(input);
      if (success) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Clipboard unavailable
    }
  };

  const validReferences = article.references
    .map((ref) => ({ ...ref, url: getSafeExternalUrl(ref.url) }))
    .filter((ref) => Boolean(ref.url));

  return (
    <article className="bg-white dark:bg-[#071021] py-8 sm:py-12 lg:py-14 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Breadcrumb + Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E8EDF4] dark:border-slate-800">
          <PageBreadcrumbs
            items={[
              { label: 'Home', to: '/' },
              { label: parentSection.label, to: parentSection.to },
              { label: article.title },
            ]}
          />

          <div className="flex items-center gap-4 shrink-0">
            <Link
              to={parentSection.to}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] dark:text-slate-400 hover:text-[var(--brand-accent)] dark:hover:text-blue-400"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to {parentSection.label}</span>
            </Link>

            {isOwner && (
              <button
                type="button"
                onClick={onEditArticle}
                className="text-xs font-semibold text-[var(--brand-accent)] dark:text-blue-400 hover:underline"
              >
                Edit Article in Admin
              </button>
            )}
          </div>
        </div>

        {/* Asymmetric Editorial Layout (70% Body / 30% Margin Notes & Sources) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          <div className="lg:col-span-8 min-w-0 space-y-8">
            <header className="space-y-4 pb-6 border-b border-[#E8EDF4] dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                <span className="font-semibold text-[var(--brand-accent)] dark:text-blue-400">
                  {article.category}
                </span>
                <span aria-hidden="true">·</span>
                <span>Published {article.publishedDate}</span>
                {article.updatedDateLabel &&
                  article.updatedDateLabel !== article.publishedDate && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Updated {article.updatedDateLabel}</span>
                    </>
                  )}
                {readTimeText && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{readTimeText}</span>
                  </>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white leading-tight break-words">
                {article.title}
              </h1>

              {article.subtitle && (
                <p className="text-base sm:text-lg text-[#64748B] dark:text-slate-300 leading-relaxed">
                  {article.subtitle}
                </p>
              )}

              <div className="text-xs font-medium text-[#252B36] dark:text-slate-300">
                By {article.authorName || 'Rishi Ram Thapa'}
              </div>
            </header>

            {article.featuredImage && (
              <figure className="space-y-2">
                <div
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className="aspect-[16/9] overflow-hidden border border-[#E8EDF4] dark:border-slate-800 bg-slate-100 dark:bg-[#0B1933]"
                >
                  <ResilientImage
                    src={article.featuredImage}
                    alt={article.title}
                    priority
                    fallbackLabel={article.category}
                    className="w-full h-full object-cover"
                  />
                </div>
              </figure>
            )}

            <EditorialProse content={article.body} />

            {/* Share Row */}
            <div className="pt-6 border-t border-[#E8EDF4] dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-[#64748B] dark:text-slate-400">
                Topics: {article.tags.join(' · ') || article.category}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-700 rounded-md hover:border-[var(--brand-accent)] transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy Article Link</span>
                    </>
                  )}
                </button>
                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
                    shareUrl
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95"
                >
                  <span>Share</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Previous / Next Article Navigation */}
            {(prevArticle || nextArticle) && (
              <div className="pt-4 border-t border-[#E8EDF4] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {prevArticle ? (
                  <Link
                    to={`/blog/${prevArticle.slug}`}
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className="p-4 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 space-y-1 transition-colors"
                  >
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                      <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                      Previous Publication
                    </span>
                    <div className="text-xs sm:text-sm font-bold text-[var(--brand-primary)] dark:text-white line-clamp-2">
                      {prevArticle.title}
                    </div>
                  </Link>
                ) : (
                  <div />
                )}

                {nextArticle && (
                  <Link
                    to={`/blog/${nextArticle.slug}`}
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className="p-4 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 space-y-1 sm:text-right transition-colors"
                  >
                    <span className="inline-flex items-center justify-end gap-1 text-[11px] font-semibold text-[#64748B] dark:text-slate-400 w-full">
                      Next Publication
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </span>
                    <div className="text-xs sm:text-sm font-bold text-[var(--brand-primary)] dark:text-white line-clamp-2">
                      {nextArticle.title}
                    </div>
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* Right Margin Metadata & Sources */}
          <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
            {validReferences.length > 0 && (
              <div
                style={{ borderRadius: 'var(--radius-card)' }}
                className="p-6 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-3"
              >
                <div className="text-xs font-mono text-[var(--brand-accent)] dark:text-blue-400">
                  Sources &amp; Citations
                </div>
                <ul className="space-y-2.5 text-xs">
                  {validReferences.map((ref, idx) => (
                    <li key={idx}>
                      <a
                        href={ref.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-start gap-1.5 font-medium text-[var(--brand-primary)] dark:text-slate-200 hover:text-[var(--brand-accent)] dark:hover:text-blue-400 break-words"
                      >
                        <ExternalLink
                          className="w-3.5 h-3.5 text-[var(--brand-accent)] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{ref.label}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {related.length > 0 && (
              <div
                style={{ borderRadius: 'var(--radius-card)' }}
                className="p-6 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-4"
              >
                <div className="text-xs font-mono text-[var(--brand-accent)] dark:text-blue-400">
                  Related Publications
                </div>
                <div className="space-y-4 divide-y divide-[#E8EDF4] dark:divide-slate-800">
                  {related.map((item, idx) => (
                    <Link
                      key={item.id}
                      to={`/blog/${item.slug}`}
                      className={`block group ${idx > 0 ? 'pt-3.5' : ''}`}
                    >
                      <div className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
                        {item.category}
                        {resolveReadTime(item) ? ` · ${resolveReadTime(item)}` : ''}
                      </div>
                      <div className="mt-1 text-sm font-bold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] dark:group-hover:text-blue-400 leading-snug">
                        {item.title}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </article>
  );
}
