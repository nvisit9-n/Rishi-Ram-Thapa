import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Layers,
  LayoutGrid,
  Pencil,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { PortfolioProject } from '../data/siteData';
import { getSafeExternalUrl } from '../utils/url';
import { ResilientImage } from './ResilientImage';

interface ProjectDetailModalProps {
  project: PortfolioProject | null;
  isOwner: boolean;
  onClose: () => void;
  onEditProject: () => void;
  onManageProjectGallery?: () => void;
  onDeleteProjectImage?: (projectId: string, imageUrl: string) => void;
  onDeleteProject?: (projectId: string) => void;
}

export function ProjectDetailModal({
  project,
  isOwner,
  onClose,
  onEditProject,
  onManageProjectGallery,
  onDeleteProjectImage,
  onDeleteProject,
}: ProjectDetailModalProps) {
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [stackAllMode, setStackAllMode] = useState<boolean>(false);
  const [confirmDeleteImageUrl, setConfirmDeleteImageUrl] = useState<string | null>(null);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState<boolean>(false);

  const allImages = useMemo(() => {
    if (!project) return [];
    return Array.from(
      new Set([project.imageUrl, ...(project.galleryImages || [])].filter(Boolean))
    );
  }, [project]);

  useEffect(() => {
    setZoomLevel(1);
    setActiveIndex(0);
    setStackAllMode(false);
    setConfirmDeleteImageUrl(null);
    setConfirmDeleteProject(false);
  }, [project?.id]);

  useEffect(() => {
    if (!project || allImages.length <= 1 || typeof window === 'undefined') return;
    for (const url of allImages) {
      if (!url || url.startsWith('data:') || url.startsWith('media://')) continue;
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = url;
    }
  }, [project?.id, allImages]);

  useEffect(() => {
    if (allImages.length > 0 && activeIndex >= allImages.length) {
      setActiveIndex(allImages.length - 1);
    }
    setConfirmDeleteImageUrl(null);
  }, [allImages.length, activeIndex]);

  useEffect(() => {
    if (!project) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (allImages.length > 1 && !stackAllMode) {
        if (e.key === 'ArrowRight') {
          setZoomLevel(1);
          setActiveIndex((prev) => (prev + 1) % allImages.length);
        } else if (e.key === 'ArrowLeft') {
          setZoomLevel(1);
          setActiveIndex((prev) => (prev - 1 + allImages.length) % allImages.length);
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [project, onClose, allImages.length, stackAllMode]);

  if (!project) return null;

  const activeImage = allImages[activeIndex] || project.imageUrl || '';

  const toggleZoom = () => {
    setZoomLevel((prev) => (prev === 1 ? 1.6 : prev === 1.6 ? 2.2 : 1));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3.5 border-b border-[#E8EDF4] dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 min-w-0">
            <span className="font-semibold text-[var(--brand-accent)] dark:text-blue-400">
              {project.category}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{project.yearLabel}</span>
            {allImages.length > 1 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[var(--brand-primary)] dark:text-slate-200">
                  {stackAllMode
                    ? `${allImages.length} images`
                    : `${activeIndex + 1} / ${allImages.length}`}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {allImages.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setZoomLevel(1);
                  setStackAllMode((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B1933] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-lg transition-colors"
              >
                {stackAllMode ? (
                  <>
                    <LayoutGrid className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                    <span>Slide View</span>
                  </>
                ) : (
                  <>
                    <Layers className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                    <span>View All ({allImages.length})</span>
                  </>
                )}
              </button>
            )}

            {!stackAllMode && activeImage && (
              <button
                type="button"
                onClick={toggleZoom}
                aria-label={zoomLevel > 1 ? 'Reset zoom' : 'Zoom in on artwork'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B1933] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-lg transition-colors"
              >
                {zoomLevel > 1 ? (
                  <>
                    <ZoomOut className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                    <span className="font-mono tabular-nums">{zoomLevel.toFixed(1)}×</span>
                  </>
                ) : (
                  <>
                    <ZoomIn className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                    <span>Zoom</span>
                  </>
                )}
              </button>
            )}

            {isOwner && !stackAllMode && activeImage && onDeleteProjectImage &&
              (confirmDeleteImageUrl === activeImage ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteProjectImage(project.id, activeImage);
                      setConfirmDeleteImageUrl(null);
                    }}
                    className="font-bold text-rose-700 dark:text-rose-300 hover:underline"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteImageUrl(null)}
                    className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteImageUrl(activeImage)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 border border-[#E8EDF4] dark:border-slate-700 hover:border-rose-400 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Delete Image</span>
                </button>
              ))}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close project details"
              className="inline-flex items-center justify-center w-9 h-9 text-[#64748B] hover:text-[#0B1933] dark:text-slate-400 dark:hover:text-white rounded-lg transition-colors"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="max-h-[84vh] overflow-y-auto">
          {stackAllMode ? (
            /* Behance-Style Full Stacked View: Every design image shown in full without cropping */
            <div className="bg-slate-950/95 dark:bg-[#040914] border-b border-[#E8EDF4] dark:border-slate-800 p-4 sm:p-6 space-y-5">
              {allImages.map((imgUrl, idx) => (
                <div
                  key={`${imgUrl.slice(0, 40)}-${idx}`}
                  className="bg-slate-900/60 rounded-lg overflow-hidden border border-white/10 flex flex-col items-center"
                >
                  {isOwner && onDeleteProjectImage && (
                    <div className="w-full flex items-center justify-between px-3.5 py-2 border-b border-white/10 bg-slate-950/60 text-xs">
                      <span className="font-mono text-slate-300">
                        Image #{idx + 1} {idx === 0 ? '(Cover)' : ''}
                      </span>
                      {confirmDeleteImageUrl === imgUrl ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProjectImage(project.id, imgUrl);
                              setConfirmDeleteImageUrl(null);
                            }}
                            className="font-bold text-rose-300 hover:underline"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteImageUrl(null)}
                            className="text-slate-400 hover:text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteImageUrl(imgUrl)}
                          className="inline-flex items-center gap-1 text-rose-300 hover:text-rose-200 font-medium"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Delete This Image</span>
                        </button>
                      )}
                    </div>
                  )}
                  <ResilientImage
                    src={imgUrl}
                    alt={`${project.title} — artwork ${idx + 1}`}
                    title={`${project.title} (${idx + 1})`}
                    revealOnView={false}
                    naturalAspect
                    priority={idx === 0}
                    className="w-full h-auto max-h-[80vh] object-contain mx-auto"
                  />
                </div>
              ))}
            </div>
          ) : (
            /* Single Full Uncropped Stage + Optional Multi-Image Navigation & Thumbnails */
            <div className="bg-slate-950/95 dark:bg-[#040914] border-b border-[#E8EDF4] dark:border-slate-800">
              <div className="relative">
                {activeImage ? (
                  <div
                    onClick={toggleZoom}
                    title="Click to zoom in / out"
                    className={`w-full max-h-[74vh] overflow-auto flex items-center justify-center p-3 sm:p-6 ${
                      zoomLevel > 1 ? 'cursor-zoom-out' : 'cursor-zoom-in'
                    }`}
                  >
                    <div
                      style={{
                        transform: `scale(${zoomLevel})`,
                        transformOrigin: 'center center',
                      }}
                      className="w-full flex items-center justify-center transition-transform duration-300 ease-out"
                    >
                      <ResilientImage
                        src={activeImage}
                        alt={`${project.title}${allImages.length > 1 ? ` (${activeIndex + 1} of ${allImages.length})` : ''}`}
                        title={project.title}
                        revealOnView={false}
                        naturalAspect
                        priority
                        className="w-full h-auto max-h-[68vh] object-contain mx-auto rounded-md"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="py-16 px-6 text-center space-y-3">
                    <p className="text-sm text-slate-300">No artwork image currently set for this project.</p>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEditProject();
                        }}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-lg"
                      >
                        Upload Image
                      </button>
                    )}
                  </div>
                )}

                {allImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setZoomLevel(1);
                        setActiveIndex((prev) => (prev - 1 + allImages.length) % allImages.length);
                      }}
                      aria-label="Previous image"
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white border border-white/20 flex items-center justify-center transition-colors shadow-md"
                    >
                      <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setZoomLevel(1);
                        setActiveIndex((prev) => (prev + 1) % allImages.length);
                      }}
                      aria-label="Next image"
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white border border-white/20 flex items-center justify-center transition-colors shadow-md"
                    >
                      <ChevronRight className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>

              {allImages.length > 1 && (
                <div className="px-4 sm:px-6 pb-4 pt-1 flex items-center gap-2.5 overflow-x-auto">
                  {allImages.map((imgUrl, idx) => (
                    <button
                      key={`${imgUrl.slice(0, 40)}-${idx}`}
                      type="button"
                      onClick={() => {
                        setZoomLevel(1);
                        setActiveIndex(idx);
                      }}
                      aria-label={`View image ${idx + 1}`}
                      className={`w-20 h-14 rounded-md overflow-hidden shrink-0 border-2 transition-all ${
                        idx === activeIndex
                          ? 'border-[var(--brand-accent)] opacity-100 scale-[1.02]'
                          : 'border-white/15 opacity-60 hover:opacity-95'
                      }`}
                    >
                      <img
                        src={imgUrl}
                        alt=""
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="p-6 sm:p-8 space-y-6">
            <div>
              <h2
                id="project-modal-title"
                className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1933] dark:text-white"
              >
                {project.title}
              </h2>
              <p className="mt-2.5 text-sm sm:text-base text-[#64748B] dark:text-slate-300 leading-relaxed">
                {project.fullBrief}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-[#E8EDF4] dark:border-slate-800 text-sm">
              <div>
                <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                  Client / Context
                </div>
                <div className="mt-1 font-semibold text-[#17243A] dark:text-white">
                  {project.clientLabel}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                  Deliverables
                </div>
                <div className="mt-1 font-semibold text-[#17243A] dark:text-white">
                  {project.deliverables}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                  {Array.isArray(project.tools) && project.tools.length > 0 ? 'Tools & Year' : 'Timeline'}
                </div>
                <div className="mt-1 font-semibold text-[#17243A] dark:text-white">
                  {Array.isArray(project.tools) && project.tools.length > 0
                    ? `${project.tools.join(' · ')} (${project.yearLabel})`
                    : project.yearLabel}
                </div>
              </div>
            </div>

            <div className={`flex flex-wrap items-center gap-3 pt-1 ${isOwner ? 'justify-between' : 'justify-end'}`}>
              {isOwner && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEditProject();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-[#0B1933] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-lg transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                    <span>Edit &amp; Zoom Cover</span>
                  </button>
                  {onManageProjectGallery && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onManageProjectGallery();
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-[var(--brand-accent)] border border-[var(--brand-accent)]/40 hover:bg-[var(--brand-accent)]/10 rounded-lg transition-colors"
                    >
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Manage Multiple Images</span>
                    </button>
                  )}
                  {onDeleteProject &&
                    (confirmDeleteProject ? (
                      <div className="inline-flex items-center gap-2 px-3 py-2 min-h-[40px] bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteProject(project.id);
                            onClose();
                          }}
                          className="font-bold text-rose-700 dark:text-rose-300 hover:underline"
                        >
                          Confirm Delete Work
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProject(false)}
                          className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteProject(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-rose-600 dark:text-rose-400 border border-[#E8EDF4] dark:border-slate-700 hover:border-rose-400 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete Work</span>
                      </button>
                    ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                {(() => {
                  const safeProjectUrl = getSafeExternalUrl(project.externalUrl);
                  if (!safeProjectUrl) return null;
                  return (
                    <a
                      href={safeProjectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[40px] text-xs font-semibold text-[#0B1933] dark:text-slate-100 border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)] rounded-lg transition-colors"
                    >
                      <span>
                        {safeProjectUrl.toLowerCase().includes('behance.net')
                          ? 'View on Behance'
                          : 'Open Project Link'}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  );
                })()}

                <Link
                  to="/contact"
                  onClick={onClose}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[40px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-90 rounded-lg transition-opacity"
                >
                  <span>Discuss Similar Work</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
