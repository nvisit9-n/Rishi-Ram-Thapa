import { useEffect, useState } from 'react';
import { ArrowUpRight, Pencil, X, ZoomIn, ZoomOut } from 'lucide-react';
import { PortfolioProject } from '../data/siteData';
import { ResilientImage } from './ResilientImage';

interface ProjectDetailModalProps {
  project: PortfolioProject | null;
  isOwner: boolean;
  onClose: () => void;
  onEditProject: () => void;
}

export function ProjectDetailModal({
  project,
  isOwner,
  onClose,
  onEditProject,
}: ProjectDetailModalProps) {
  const [zoomLevel, setZoomLevel] = useState<number>(1);

  useEffect(() => {
    setZoomLevel(1);
  }, [project]);

  useEffect(() => {
    if (!project) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [project, onClose]);

  if (!project) return null;

  const toggleZoom = () => {
    setZoomLevel((prev) => (prev === 1 ? 1.6 : prev === 1.6 ? 2.2 : 1));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#E8EDF4] dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 min-w-0">
            <span className="font-semibold text-[var(--brand-accent)] dark:text-blue-400">
              {project.category}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{project.yearLabel}</span>
          </div>

          <div className="flex items-center gap-2">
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

            <button
              type="button"
              onClick={onClose}
              aria-label="Close project details"
              className="inline-flex items-center justify-center w-10 h-10 text-[#64748B] hover:text-[#0B1933] dark:text-slate-400 dark:hover:text-white rounded-lg transition-colors"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="max-h-[82vh] overflow-y-auto">
          <div
            onClick={toggleZoom}
            title="Click to zoom in / out"
            className={`aspect-[16/9] w-full bg-[#F5F7FB] dark:bg-slate-900 border-b border-[#E8EDF4] dark:border-slate-800 overflow-hidden ${
              zoomLevel > 1 ? 'cursor-zoom-out overflow-auto' : 'cursor-zoom-in'
            }`}
          >
            <div
              style={{
                transform: `scale(${zoomLevel})`,
                transformOrigin: 'center center',
              }}
              className="w-full h-full transition-transform duration-300 ease-out"
            >
              <ResilientImage
                src={project.imageUrl}
                alt={project.title}
                title={project.title}
                revealOnView={false}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-y border-[#E8EDF4] dark:border-slate-800 text-sm">
              <div>
                <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                  Client / Context
                </div>
                <div className="mt-1 font-semibold text-[#0B1933] dark:text-white">
                  {project.clientLabel}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                  Deliverables
                </div>
                <div className="mt-1 font-semibold text-[#0B1933] dark:text-white">
                  {project.deliverables}
                </div>
              </div>
            </div>

            <div className={`flex flex-wrap items-center gap-3 pt-1 ${isOwner ? 'justify-between' : 'justify-end'}`}>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditProject();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-[#0B1933] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-lg transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                  <span>Edit &amp; Zoom Image</span>
                </button>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                {project.externalUrl && (
                  <a
                    href={project.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[40px] text-xs font-semibold text-[#0B1933] dark:text-slate-100 border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)] rounded-lg transition-colors"
                  >
                    <span>
                      {project.externalUrl.toLowerCase().includes('behance.net')
                        ? 'View on Behance'
                        : 'Open Project Link'}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}

                <a
                  href="#contact"
                  onClick={onClose}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[40px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-90 rounded-lg transition-opacity"
                >
                  <span>Discuss Similar Work</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
