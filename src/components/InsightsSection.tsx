import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  ARTICLE_CATEGORIES,
  ArticleCategory,
  ArticleItem,
} from '../data/siteData';
import { SectionReveal, StaggerItem } from './MotionPrimitives';
import { ResilientImage } from './ResilientImage';

interface InsightsSectionProps {
  articles: ArticleItem[];
  onSelectArticle: (article: ArticleItem) => void;
}

export function InsightsSection({
  articles,
  onSelectArticle,
}: InsightsSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | ArticleCategory>('All');

  const filteredArticles =
    selectedCategory === 'All'
      ? articles
      : articles.filter((a) => a.category === selectedCategory);

  return (
    <section
      id="insights"
      className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#060E1F] py-20 lg:py-24 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <SectionReveal>
          <div className="max-w-2xl">
            <div className="text-xs font-mono text-[var(--brand-accent)]">
              PUBLICATIONS &amp; STUDY NOTES
            </div>
            <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
              Insights &amp; Perspectives
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Reflections, research notes, and analytical essays across banking, economics,
              management, and visual design.
            </p>
          </div>

          {/* Clean Underline Filter Tabs */}
          <div
            role="tablist"
            aria-label="Filter articles by category"
            className="mt-8 flex items-center gap-6 border-b border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'All'}
              onClick={() => setSelectedCategory('All')}
              className={`pb-3.5 text-xs font-semibold border-b-2 transition-colors duration-200 whitespace-nowrap shrink-0 ${
                selectedCategory === 'All'
                  ? 'border-[var(--brand-accent)] text-[var(--brand-primary)] dark:text-white'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-[var(--brand-primary)] dark:hover:text-white'
              }`}
            >
              All Topics
            </button>

            {ARTICLE_CATEGORIES.map((category) => {
              const isActive = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSelectedCategory(category)}
                  className={`pb-3.5 text-xs font-semibold border-b-2 transition-colors duration-200 whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-[var(--brand-accent)] text-[var(--brand-primary)] dark:text-white'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-[var(--brand-primary)] dark:hover:text-white'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </SectionReveal>

        {/* Article Grid */}
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {filteredArticles.map((article, idx) => (
            <StaggerItem key={article.id} index={idx} className="flex">
              <article
                style={{ borderRadius: 'var(--radius-card)' }}
                className="group flex flex-col w-full bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 overflow-hidden hover:border-[var(--brand-accent)]/60 hover:-translate-y-0.5 transition-all duration-200"
              >
                <button
                  type="button"
                  onClick={() => onSelectArticle(article)}
                  className="text-left flex flex-col flex-1 focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)] focus-visible:outline-offset-[-2px]"
                >
                  {article.imageUrl && (
                    <div className="aspect-[16/10] w-full bg-slate-100 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 overflow-hidden">
                      <ResilientImage
                        src={article.imageUrl}
                        alt={article.title}
                        title={article.title}
                        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                      />
                    </div>
                  )}

                  <div className="p-5 flex flex-col flex-1 justify-between space-y-4">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-[var(--brand-accent)] dark:text-blue-400">
                          {article.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{article.publishedDate}</span>
                      </div>

                      <h3 className="mt-2 text-base font-bold tracking-tight text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] dark:group-hover:text-blue-400 transition-colors leading-snug">
                        {article.title}
                      </h3>

                      <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                        {article.excerpt}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200 group-hover:text-[var(--brand-accent)] dark:group-hover:text-blue-400 transition-colors">
                      <span>Read More</span>
                      <ArrowRight
                        className="w-3.5 h-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </button>
              </article>
            </StaggerItem>
          ))}
        </div>
      </div>
    </section>
  );
}
