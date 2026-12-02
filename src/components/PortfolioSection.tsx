import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  PROJECT_CATEGORIES,
  PortfolioProject,
  ProjectCategory,
} from '../data/siteData';
import { SectionReveal, StaggerItem } from './MotionPrimitives';
import { ResilientImage } from './ResilientImage';

interface PortfolioSectionProps {
  projects: PortfolioProject[];
  behanceUrl?: string;
  onSelectProject: (project: PortfolioProject) => void;
}

export function PortfolioSection({
  projects,
  behanceUrl,
  onSelectProject,
}: PortfolioSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | ProjectCategory>('All');
  const [showAll, setShowAll] = useState(false);

  const filteredProjects =
    selectedCategory === 'All'
      ? projects
      : projects.filter((p) => p.category === selectedCategory);

  const visibleProjects =
    showAll || selectedCategory !== 'All'
      ? filteredProjects
      : filteredProjects.slice(0, 8);

  return (
    <section
      id="portfolio"
      className="border-t border-slate-200/80 dark:border-slate-800/80 bg-[var(--surface-soft)] dark:bg-[#081226] py-20 lg:py-24 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <SectionReveal>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div className="text-xs font-mono text-[var(--brand-accent)]">
                SELECTED PORTFOLIO
              </div>
              <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
                Featured Works
              </h2>
              <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-300">
                A glimpse of my creative journey in design and visual communication.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 self-start lg:self-auto">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setShowAll(true);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)] hover:underline underline-offset-4 py-2 transition-colors"
              >
                <span>View All Projects ({projects.length})</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              {behanceUrl && (
                <a
                  href={behanceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#0B1933] border border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)] rounded-md transition-colors"
                >
                  <span>Full Behance Portfolio</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          {/* Clean Underline Filter Bar */}
          <div
            role="tablist"
            aria-label="Filter projects by category"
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
              All Categories
            </button>

            {PROJECT_CATEGORIES.map((category) => {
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

        {/* Crisp 4-Column Desktop Showcase Grid with Gentle Stagger */}
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {visibleProjects.map((project, idx) => (
            <StaggerItem key={project.id} index={idx} className="flex">
              <article
                style={{ borderRadius: 'var(--radius-card)' }}
                className="group flex flex-col w-full bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 overflow-hidden hover:border-[var(--brand-accent)]/60 hover:-translate-y-0.5 transition-all duration-200"
              >
                <button
                  type="button"
                  onClick={() => onSelectProject(project)}
                  className="text-left flex flex-col flex-1 focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)] focus-visible:outline-offset-[-2px]"
                >
                  <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 overflow-hidden">
                    <ResilientImage
                      src={project.imageUrl}
                      alt={project.title}
                      title={project.title}
                      className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                    />
                  </div>

                  <div className="p-5 flex flex-col flex-1 justify-between space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400 dark:text-slate-500">
                        <span className="truncate text-[var(--brand-accent)] dark:text-blue-400 font-sans font-semibold">
                          {project.category}
                        </span>
                        <span className="tabular-nums shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </div>
                      <h3 className="mt-2 text-base font-bold tracking-tight text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] dark:group-hover:text-blue-400 transition-colors leading-snug">
                        {project.title}
                      </h3>
                      <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                        {project.shortDescription}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200 group-hover:text-[var(--brand-accent)] dark:group-hover:text-blue-400 transition-colors">
                      <span>View Project</span>
                      <ArrowUpRight
                        className="w-3.5 h-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </button>
              </article>
            </StaggerItem>
          ))}
        </div>

        {selectedCategory === 'All' && filteredProjects.length > 8 && (
          <div className="mt-10 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#0B1933] border border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)] rounded-md transition-colors"
            >
              {showAll
                ? 'Show Featured 8 Works'
                : `Show All ${filteredProjects.length} Works`}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
