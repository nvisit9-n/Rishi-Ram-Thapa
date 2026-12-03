import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, Plus, Search } from 'lucide-react';
import {
  BLOG_CATEGORIES,
  CmsArticle,
  KNOWLEDGE_TOPICS,
} from '../data/knowledgeDefaults';
import { usePageSeo } from '../utils/seo';
import { EditorialProse } from '../components/EditorialProse';
import { ResilientImage } from '../components/ResilientImage';

interface PublicationsHubProps {
  mode: 'blog' | 'knowledge' | 'insights';
  articles: CmsArticle[];
  isOwner: boolean;
  onManageArticles: () => void;
}

const ITEMS_PER_PAGE = 6;

export function PublicationsHubPage({
  mode,
  articles,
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
      ? 'Research articles on Nepalese economy, national budget, economic survey, monetary and fiscal policy, and current affairs.'
      : 'Editorial articles on graphic design, management discipline, banking literacy, and personal growth by Rishi Ram Thapa.',
    path: basePath,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: pageHeading, path: basePath },
    ],
  });

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const visiblePool = useMemo(() => {
    return articles.filter((a) => {
      if (!isOwner && a.status !== 'published') return false;
      return isKnowledge ? a.section === 'knowledge' : true;
    });
  }, [articles, isOwner, isKnowledge]);

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    visiblePool.forEach((a) => a.tags.forEach((t) => tagSet.add(t)));
    return ['All', ...Array.from(tagSet)];
  }, [visiblePool]);

  const categories = isKnowledge
    ? ['All', ...KNOWLEDGE_TOPICS]
    : ['All', ...BLOG_CATEGORIES, ...Array.from(new Set(visiblePool.map((a) => a.category)))].filter(
        (val, idx, arr) => arr.indexOf(val) === idx
      );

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
        a.tags.some((t) => t.toLowerCase().includes(q));
      return catOk && tagOk && qOk;
    });
  }, [visiblePool, selectedCategory, selectedTag, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const featuredArticle = !isKnowledge ? filtered.find((a) => a.featured) || filtered[0] : null;

  return (
    <div className="bg-white dark:bg-[#071021] min-h-[80vh] transition-colors">
      <section className="border-b border-[#E8EDF4] dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="text-xs font-mono text-[var(--brand-accent)]">
              {isKnowledge ? 'Research & Economic Literacy' : 'Writing, Design & Research Archive'}
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white">
              {pageHeading}
            </h1>
            <p className="text-sm sm:text-base text-[#64748B] dark:text-slate-300 leading-relaxed">
              {isKnowledge
                ? 'Analytical study briefs on the Nepalese economy, national budget, monetary & fiscal policy, financial markets, and current affairs.'
                : 'Essays, creative design reflections, financial literacy guides, and learning perspectives written for clarity and practical reference.'}
            </p>
          </div>

          {isOwner && (
            <button
              type="button"
              onClick={onManageArticles}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Write / Manage Articles</span>
            </button>
          )}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-8 space-y-8">
        {/* Controls */}
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    selectedCategory === cat
                      ? 'bg-[var(--brand-accent)] text-white font-semibold'
                      : 'bg-[var(--surface-soft)] dark:bg-[#0B1933] text-[#687386] dark:text-slate-300 border border-slate-200/80 dark:border-slate-800'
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
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search title, tag, or topic..."
                aria-label="Search articles"
                className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:border-[var(--brand-accent)]"
              />
            </div>
          </div>

          {allTags.length > 2 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#687386] dark:text-slate-400 font-medium">Tags:</span>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    setSelectedTag(tag);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded text-[11px] transition-colors ${
                    selectedTag === tag
                      ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white font-semibold'
                      : 'text-[#687386] dark:text-slate-400 hover:text-[var(--brand-accent)]'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Featured Spotlight (Blog page 1 when unfiltered) */}
        {featuredArticle && safePage === 1 && selectedCategory === 'All' && !searchQuery && (
          <Link
            to={`/blog/${featuredArticle.slug}`}
            style={{ borderRadius: 'var(--radius-card)' }}
            className="group grid grid-cols-1 lg:grid-cols-12 overflow-hidden bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 hover:border-[var(--brand-accent)]/60 transition-colors"
          >
            {featuredArticle.featuredImage && (
              <div className="lg:col-span-5 aspect-[16/10] lg:aspect-auto bg-slate-100 dark:bg-[#071021] overflow-hidden">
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
              } p-7 sm:p-9 flex flex-col justify-between space-y-4`}
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs text-[#687386] dark:text-slate-400 tabular-nums">
                  <span className="font-semibold text-[var(--brand-accent)]">
                    Featured · {featuredArticle.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{featuredArticle.publishedDate}</span>
                  <span aria-hidden="true">·</span>
                  <span>{featuredArticle.readTime}</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] transition-colors">
                  {featuredArticle.title}
                </h2>
                {featuredArticle.subtitle && (
                  <p className="text-sm text-[#687386] dark:text-slate-300 leading-relaxed">
                    {featuredArticle.subtitle}
                  </p>
                )}
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)]">
                <span>Read Full Publication</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
            </div>
          </Link>
        )}

        {/* Article Grid */}
        {paginated.length === 0 ? (
          <div className="py-16 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-sm text-[#687386]">
            No publications matched your filter criteria.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {paginated.map((article) => (
              <Link
                key={article.id}
                to={`/blog/${article.slug}`}
                style={{ borderRadius: 'var(--radius-card)' }}
                className="group flex flex-col bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 hover:border-[var(--brand-accent)]/60 overflow-hidden transition-all"
              >
                {article.featuredImage && (
                  <div className="aspect-[16/10] bg-slate-100 dark:bg-[#071021] overflow-hidden border-b border-slate-200/70 dark:border-slate-800">
                    <ResilientImage
                      src={article.featuredImage}
                      alt={article.title}
                      priority
                      fallbackLabel={article.category}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                )}

                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#687386] dark:text-slate-400 tabular-nums">
                      <span className="font-semibold text-[var(--brand-accent)]">
                        {article.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{article.publishedDate}</span>
                      <span aria-hidden="true">·</span>
                      <span>{article.readTime}</span>
                      {article.status !== 'published' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-600 font-semibold uppercase">
                            {article.status}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="mt-2 text-base font-bold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] transition-colors leading-snug">
                      {article.title}
                    </h3>

                    <p className="mt-2 text-sm text-[#687386] dark:text-slate-300 leading-relaxed line-clamp-3">
                      {article.excerpt}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-[#687386] dark:text-slate-400 truncate">
                      {article.tags.slice(0, 2).join(' · ')}
                    </span>
                    <span className="font-semibold text-[var(--brand-accent)] inline-flex items-center gap-1 shrink-0">
                      Read <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="pt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3.5 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-800 rounded-md disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-xs text-[#687386] tabular-nums px-2">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3.5 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-800 rounded-md disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

interface ArticleReaderPageProps {
  articles: CmsArticle[];
  isOwner: boolean;
  onEditArticle: () => void;
}

export function ArticleReaderPage({
  articles,
  isOwner,
  onEditArticle,
}: ArticleReaderPageProps) {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  const article = articles.find(
    (a) => a.slug === slug && (isOwner || a.status === 'published')
  );

  usePageSeo({
    title: article
      ? article.seoTitle || `${article.title} | Rishi Ram Thapa`
      : 'Article Not Found | Rishi Ram Thapa',
    description: article
      ? article.seoDescription || article.excerpt
      : 'Requested publication was not found.',
    path: `/blog/${slug || ''}`,
    ogType: article ? 'article' : 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Blog', path: '/blog' },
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

  if (!article) {
    return (
      <div className="max-w-3xl mx-auto px-5 sm:px-8 py-24 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[var(--brand-primary)] dark:text-white">
          Article Not Found
        </h1>
        <p className="text-sm text-[#687386] dark:text-slate-400">
          This publication may have been moved or is still in draft review.
        </p>
        <Link
          to="/blog"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[var(--brand-accent)] rounded-md"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Blog</span>
        </Link>
      </div>
    );
  }

  const related = articles
    .filter(
      (other) =>
        other.id !== article.id &&
        (isOwner || other.status === 'published') &&
        (other.category === article.category ||
          other.tags.some((t) => article.tags.includes(t)))
    )
    .slice(0, 3);

  const shareUrl =
    typeof window !== 'undefined' ? window.location.href : `https://www.rishiramthapa.com.np/blog/${article.slug}`;

  const handleCopyLink = () => {
    void navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <article className="bg-white dark:bg-[#071021] py-10 lg:py-16 transition-colors">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
        {/* Top Back Navigation */}
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#687386] dark:text-slate-400 hover:text-[var(--brand-accent)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>

          {isOwner && (
            <button
              type="button"
              onClick={onEditArticle}
              className="text-xs font-semibold text-[var(--brand-accent)] hover:underline"
            >
              Edit Article in Admin
            </button>
          )}
        </div>

        {/* Asymmetric Reading Layout (70% Body / 30% Margin Notes & Sources) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          <div className="lg:col-span-8 space-y-8">
            <header className="space-y-4 pb-6 border-b border-slate-200/80 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#687386] dark:text-slate-400 tabular-nums">
                <span className="font-semibold text-[var(--brand-accent)]">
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
                <span aria-hidden="true">·</span>
                <span>{article.readTime}</span>
              </div>

              <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white leading-tight">
                {article.title}
              </h1>

              {article.subtitle && (
                <p className="text-base sm:text-lg text-[#687386] dark:text-slate-300 leading-relaxed">
                  {article.subtitle}
                </p>
              )}

              <div className="text-xs font-medium text-[#252B36] dark:text-slate-300">
                By {article.authorName || 'Rishi Ram Thapa'}
              </div>
            </header>

            {article.featuredImage && (
              <div
                style={{ borderRadius: 'var(--radius-card)' }}
                className="aspect-[16/9] overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-slate-100 dark:bg-[#0B1933]"
              >
                <ResilientImage
                  src={article.featuredImage}
                  alt={article.title}
                  priority
                  fallbackLabel={article.category}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <EditorialProse content={article.body} />

            {/* Share Row */}
            <div className="pt-6 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-[#687386] dark:text-slate-400">
                Topics: {article.tags.join(' · ') || article.category}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-md hover:border-[var(--brand-accent)] transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95"
                >
                  <span>Share</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          {/* Right Margin Metadata & Sources */}
          <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
            {article.references.length > 0 && (
              <div
                style={{ borderRadius: 'var(--radius-card)' }}
                className="p-6 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-3"
              >
                <div className="text-xs font-mono text-[var(--brand-accent)]">
                  Sources &amp; Citations
                </div>
                <ul className="space-y-2 text-xs">
                  {article.references.map((ref, idx) => (
                    <li key={idx}>
                      <a
                        href={ref.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-[var(--brand-primary)] dark:text-slate-200 hover:text-[var(--brand-accent)]"
                      >
                        <ExternalLink className="w-3 h-3 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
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
                className="p-6 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-4"
              >
                <div className="text-xs font-mono text-[var(--brand-accent)]">
                  Related Publications
                </div>
                <div className="space-y-4 divide-y divide-slate-200/80 dark:divide-slate-800">
                  {related.map((item, idx) => (
                    <Link
                      key={item.id}
                      to={`/blog/${item.slug}`}
                      className={`block group ${idx > 0 ? 'pt-3' : ''}`}
                    >
                      <div className="text-[11px] text-[#687386] dark:text-slate-400">
                        {item.category} · {item.readTime}
                      </div>
                      <div className="mt-1 text-sm font-bold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] leading-snug">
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
