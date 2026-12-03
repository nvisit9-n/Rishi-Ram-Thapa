import { useMemo, useState } from 'react';
import { ExternalLink, Images, Layers, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { PortfolioProject } from '../data/siteData';
import { usePageSeo } from '../utils/seo';
import { getSafeExternalUrl } from '../utils/url';
import { ResilientImage } from '../components/ResilientImage';
import { StaggerItem } from '../components/MotionPrimitives';

interface PortfolioPageProps {
  projects: PortfolioProject[];
  behanceUrl: string;
  isOwner: boolean;
  onSelectProject: (project: PortfolioProject) => void;
  onManageProjects: () => void;
  onDeleteProjectImage: (projectId: string, imageUrl: string) => void;
  onDeleteProject: (projectId: string) => void;
}

export function PortfolioPage({
  projects,
  behanceUrl,
  isOwner,
  onSelectProject,
  onManageProjects,
  onDeleteProjectImage,
  onDeleteProject,
}: PortfolioPageProps) {
  usePageSeo({
    title: 'Creative Portfolio — Graphic Design & Branding | Rishi Ram Thapa',
    description:
      'Explore all real graphic design, branding, social media campaigns, and visual communication projects by Rishi Ram Thapa.',
    path: '/portfolio',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Portfolio', path: '/portfolio' },
    ],
  });

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of projects) {
      counts.set(p.category, (counts.get(p.category) || 0) + 1);
    }
    return counts;
  }, [projects]);

  const categories = useMemo(() => {
    const unique = Array.from(categoryCounts.keys());
    return ['All', ...unique];
  }, [categoryCounts]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      const catOk = selectedCategory === 'All' || p.category === selectedCategory;
      const toolsMatch = Array.isArray(p.tools)
        ? p.tools.some((t) => t.toLowerCase().includes(q))
        : false;
      const queryOk =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.clientLabel.toLowerCase().includes(q) ||
        p.deliverables.toLowerCase().includes(q) ||
        toolsMatch;
      return catOk && queryOk;
    });
  }, [projects, selectedCategory, searchQuery]);

  const hasActiveFilter = selectedCategory !== 'All' || searchQuery.trim().length > 0;

  return (
    <div className="bg-white dark:bg-[#071021] min-h-[75vh] transition-colors">
      {/* Header Band */}
      <section className="border-b border-[#E8EDF4] dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2.5 text-xs font-mono uppercase tracking-[0.12em] text-[var(--brand-accent)]">
              <span className="w-5 h-px bg-[var(--brand-accent)] shrink-0" aria-hidden="true" />
              <span>Creative Portfolio Archive</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white">
              Visual Design &amp; Campaign Works
            </h1>
            <p className="text-sm sm:text-base text-[#64748B] dark:text-slate-300 leading-relaxed">
              Creative projects across branding, social campaigns, cultural posters, and visual communication. Click any card to open full-size artwork frames and project details.
            </p>
            <div className="text-xs font-mono text-[#64748B] dark:text-slate-400 pt-1 tabular-nums">
              {projects.length} Published Works · {Math.max(categories.length - 1, 1)} Categories
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {isOwner && (
              <button
                type="button"
                onClick={onManageProjects}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Manage Works in Admin</span>
              </button>
            )}
            {getSafeExternalUrl(behanceUrl) && (
              <a
                href={getSafeExternalUrl(behanceUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md transition-colors whitespace-nowrap"
              >
                <span>View Full Behance Profile</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-8 lg:py-10 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => {
              const count = cat === 'All' ? projects.length : categoryCounts.get(cat) || 0;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap tabular-nums ${
                    selectedCategory === cat
                      ? 'bg-[var(--brand-accent)] text-white'
                      : 'bg-[var(--surface-soft)] dark:bg-[#0B1933] text-[#64748B] dark:text-slate-300 border border-[#E8EDF4] dark:border-slate-800 hover:text-[var(--brand-primary)] dark:hover:text-white'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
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
              placeholder="Search title, client, deliverable..."
              aria-label="Search portfolio projects"
              className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-md focus:outline-none focus:border-[var(--brand-accent)] text-[#17243A] dark:text-slate-100"
            />
          </div>
        </div>

        {/* Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B] dark:text-slate-400 border-b border-[#E8EDF4] dark:border-slate-800 pb-4 tabular-nums">
          <span>
            Showing <strong className="text-[var(--brand-primary)] dark:text-white">{filtered.length}</strong> of {projects.length} works
            {selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}
          </span>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-1 font-semibold text-[var(--brand-accent)] hover:underline"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Clear Filters</span>
            </button>
          )}
        </div>

        {/* Gallery Grid */}
        {filtered.length === 0 ? (
          <div className="py-16 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg space-y-2.5">
            <p className="text-sm font-semibold text-[var(--brand-primary)] dark:text-white">
              No projects match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
              }}
              className="text-xs font-semibold text-[var(--brand-accent)] hover:underline"
            >
              Show All {projects.length} Works
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((project, index) => {
              const allImgs = [
                project.imageUrl,
                ...(Array.isArray(project.galleryImages) ? project.galleryImages : []),
              ].filter(Boolean);
              const ratioClass =
                project.thumbnailRatio === '6:7'
                  ? 'aspect-[6/7]'
                  : project.thumbnailRatio === '1:1'
                  ? 'aspect-square'
                  : project.thumbnailRatio === '16:9'
                  ? 'aspect-video'
                  : 'aspect-[4/3]';

              return (
                <StaggerItem key={project.id} index={index}>
                  <article
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className="group h-full flex flex-col bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 overflow-hidden transition-all duration-200"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProject(project)}
                      className="text-left flex-1 flex flex-col w-full"
                    >
                      <div
                        className={`${ratioClass} relative w-full bg-slate-100 dark:bg-[#071021] overflow-hidden border-b border-[#E8EDF4] dark:border-slate-800`}
                      >
                        {project.thumbnailMode === 'collage' && allImgs.length >= 2 ? (
                          <div className="grid grid-cols-2 gap-0.5 w-full h-full">
                            {allImgs.slice(0, 4).map((imgSrc, i) => (
                              <ResilientImage
                                key={i}
                                src={imgSrc}
                                alt={`${project.title} preview ${i + 1}`}
                                priority={index < 6}
                                fallbackLabel={project.category}
                                className="w-full h-full object-cover"
                              />
                            ))}
                          </div>
                        ) : (
                          <ResilientImage
                            src={project.imageUrl}
                            alt={project.title}
                            priority={index < 6}
                            fallbackLabel={project.category}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        )}

                        {allImgs.length > 1 && (
                          <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-slate-900/80 text-white text-[10px] font-mono inline-flex items-center gap-1 tabular-nums">
                            <Images className="w-3 h-3" aria-hidden="true" />
                            <span>{allImgs.length} frames</span>
                          </span>
                        )}
                      </div>

                      <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-3">
                        <div>
                          <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                            <span className="font-medium text-[var(--brand-accent)]">
                              {project.category}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{project.yearLabel}</span>
                          </div>

                          <h2 className="mt-1.5 text-base font-bold text-[var(--brand-primary)] dark:text-white group-hover:text-[var(--brand-accent)] transition-colors">
                            {project.title}
                          </h2>

                          <p className="mt-1.5 text-sm text-[#64748B] dark:text-slate-300 leading-relaxed line-clamp-2">
                            {project.shortDescription}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[#E8EDF4] dark:border-slate-800 flex items-center justify-between gap-3 text-xs text-[#64748B] dark:text-slate-400">
                          <span className="truncate">{project.deliverables}</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--brand-accent)] shrink-0">
                            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Inspect</span>
                          </span>
                        </div>
                      </div>
                    </button>

                    {isOwner && (
                      <div className="px-5 py-2.5 bg-white dark:bg-[#071021] border-t border-[#E8EDF4] dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                        {project.imageUrl ? (
                          <button
                            type="button"
                            onClick={() => onDeleteProjectImage(project.id, project.imageUrl)}
                            className="text-slate-500 hover:text-rose-600 transition-colors font-medium"
                          >
                            Remove Cover Image
                          </button>
                        ) : (
                          <span className="text-slate-400">No cover image</span>
                        )}

                        {confirmDeleteId === project.id ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                onDeleteProject(project.id);
                              }}
                              className="font-bold text-rose-600 hover:underline"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-slate-500"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(project.id)}
                            className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold hover:underline"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            <span>Delete Work</span>
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                </StaggerItem>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
