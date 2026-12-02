import { useState } from 'react';
import { ArrowUpRight, ImageOff, Layers, Pencil, Trash2 } from 'lucide-react';
import {
  ImageRatioOption,
  PROJECT_CATEGORIES,
  PortfolioProject,
  ProjectCategory,
} from '../data/siteData';
import { SectionReveal, StaggerItem } from './MotionPrimitives';
import { ResilientImage } from './ResilientImage';

const CARD_RATIO_CLASSES: Record<ImageRatioOption, string> = {
  '6:7': 'aspect-[6/7]',
  '1:1': 'aspect-square',
  '4:3': 'aspect-[4/3]',
  '16:9': 'aspect-video',
};

const prefetchedUrlSet = new Set<string>();
function prefetchUrls(urls: string[]): void {
  if (typeof window === 'undefined') return;
  for (const url of urls) {
    if (!url || url.startsWith('data:') || url.startsWith('media://') || prefetchedUrlSet.has(url)) {
      continue;
    }
    prefetchedUrlSet.add(url);
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = url;
  }
}

interface PortfolioSectionProps {
  projects: PortfolioProject[];
  behanceUrl?: string;
  isOwner?: boolean;
  onSelectProject: (project: PortfolioProject) => void;
  onEditProject?: (project: PortfolioProject) => void;
  onDeleteProjectImage?: (projectId: string, imageUrl: string) => void;
  onDeleteProject?: (projectId: string) => void;
}

export function PortfolioSection({
  projects,
  behanceUrl,
  isOwner = false,
  onSelectProject,
  onEditProject,
  onDeleteProjectImage,
  onDeleteProject,
}: PortfolioSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | ProjectCategory>('All');
  const [showAll, setShowAll] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    projectId: string;
    type: 'image' | 'project';
  } | null>(null);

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
          {visibleProjects.map((project, idx) => {
            const allImages = Array.from(
              new Set([project.imageUrl, ...(project.galleryImages || [])].filter(Boolean))
            );
            const useCollage = project.thumbnailMode === 'collage' && allImages.length > 1;
            const collageImages = allImages.slice(0, 4);
            const cardRatioClass =
              CARD_RATIO_CLASSES[project.thumbnailRatio || '4:3'] || 'aspect-[4/3]';

            return (
              <StaggerItem key={project.id} index={idx} className="flex">
                <article
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className="group flex flex-col w-full bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 overflow-hidden hover:border-[var(--brand-accent)]/60 hover:-translate-y-0.5 transition-all duration-200"
                >
                  <button
                    type="button"
                    onClick={() => onSelectProject(project)}
                    onMouseEnter={() => prefetchUrls(allImages)}
                    onFocus={() => prefetchUrls(allImages)}
                    className="text-left flex flex-col flex-1 focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)] focus-visible:outline-offset-[-2px]"
                  >
                    <div
                      className={`relative ${cardRatioClass} w-full bg-slate-100 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 overflow-hidden`}
                    >
                      {useCollage ? (
                        collageImages.length === 2 ? (
                          <div className="grid grid-cols-2 gap-0.5 w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.03]">
                            {collageImages.map((img, cIdx) => (
                              <ResilientImage
                                key={`${project.id}-col-${cIdx}`}
                                src={img}
                                alt={`${project.title} preview ${cIdx + 1}`}
                                title={project.title}
                                priority={idx < 4}
                                className="w-full h-full object-cover"
                              />
                            ))}
                          </div>
                        ) : collageImages.length === 3 ? (
                          <div className="grid grid-cols-3 grid-rows-2 gap-0.5 w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.03]">
                            <div className="col-span-2 row-span-2 h-full">
                              <ResilientImage
                                src={collageImages[0]}
                                alt={`${project.title} preview 1`}
                                title={project.title}
                                priority={idx < 4}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="h-full">
                              <ResilientImage
                                src={collageImages[1]}
                                alt={`${project.title} preview 2`}
                                title={project.title}
                                priority={idx < 4}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="h-full">
                              <ResilientImage
                                src={collageImages[2]}
                                alt={`${project.title} preview 3`}
                                title={project.title}
                                priority={idx < 4}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 grid-rows-2 gap-0.5 w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.03]">
                            {collageImages.map((img, cIdx) => (
                              <ResilientImage
                                key={`${project.id}-col-${cIdx}`}
                                src={img}
                                alt={`${project.title} preview ${cIdx + 1}`}
                                title={project.title}
                                priority={idx < 4}
                                className="w-full h-full object-cover"
                              />
                            ))}
                          </div>
                        )
                      ) : project.imageUrl ? (
                        <ResilientImage
                          src={project.imageUrl}
                          alt={project.title}
                          title={project.title}
                          priority={idx < 4}
                          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-slate-400 dark:text-slate-500">
                          <ImageOff className="w-6 h-6 mb-1.5 opacity-60" aria-hidden="true" />
                          <span className="text-[11px] font-medium">No cover image</span>
                        </div>
                      )}

                      {allImages.length > 1 && (
                        <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-950/75 text-white text-[10px] font-mono tabular-nums backdrop-blur-xs">
                          <Layers className="w-3 h-3" aria-hidden="true" />
                          <span>{allImages.length}</span>
                        </span>
                      )}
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

                  {isOwner && (
                    <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-[#081226] border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      {confirmAction?.projectId === project.id ? (
                        <div className="w-full flex items-center justify-between gap-2">
                          <span className="font-semibold text-rose-700 dark:text-rose-300">
                            {confirmAction.type === 'image'
                              ? 'Delete cover image?'
                              : 'Delete entire card?'}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (confirmAction.type === 'image' && onDeleteProjectImage) {
                                  onDeleteProjectImage(
                                    project.id,
                                    project.imageUrl || allImages[0] || ''
                                  );
                                } else if (
                                  confirmAction.type === 'project' &&
                                  onDeleteProject
                                ) {
                                  onDeleteProject(project.id);
                                }
                                setConfirmAction(null);
                              }}
                              className="px-2 py-1 font-bold text-white bg-rose-600 hover:bg-rose-700 rounded"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmAction(null)}
                              className="px-2 py-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {onEditProject && (
                            <button
                              type="button"
                              onClick={() => onEditProject(project)}
                              className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-[var(--brand-accent)]"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                          )}
                          <div className="flex items-center gap-3 ml-auto">
                            {allImages.length > 0 && onDeleteProjectImage && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({ projectId: project.id, type: 'image' })
                                }
                                className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400 hover:underline"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                                <span>Delete Image</span>
                              </button>
                            )}
                            {onDeleteProject && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({ projectId: project.id, type: 'project' })
                                }
                                className="inline-flex items-center gap-1 font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                                <span>Delete Card</span>
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </article>
              </StaggerItem>
            );
          })}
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
