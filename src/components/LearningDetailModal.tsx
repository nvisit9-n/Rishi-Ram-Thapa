import { useEffect } from 'react';
import { X } from 'lucide-react';
import { LearningTrack } from '../data/siteData';

interface LearningDetailModalProps {
  track: LearningTrack | null;
  onClose: () => void;
}

export function LearningDetailModal({
  track,
  onClose,
}: LearningDetailModalProps) {
  useEffect(() => {
    if (!track) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [track, onClose]);

  if (!track) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="learning-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E8EDF4] dark:border-slate-800">
          <span className="text-xs font-semibold text-[#1769E8] dark:text-blue-400">
            Learning &amp; Research Track
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close learning details"
            className="inline-flex items-center justify-center w-10 h-10 text-[#64748B] hover:text-[#0B1933] dark:text-slate-400 dark:hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <div>
            <h2
              id="learning-modal-title"
              className="text-2xl font-bold tracking-tight text-[#0B1933] dark:text-white"
            >
              {track.title}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-[#64748B] dark:text-slate-300 leading-relaxed">
              {track.shortDescription}
            </p>
          </div>

          <div className="space-y-3 pt-4 border-t border-[#E8EDF4] dark:border-slate-800">
            <h3 className="text-xs font-semibold text-[#0B1933] dark:text-white">
              Core Study Modules
            </h3>
            <ul className="space-y-2.5">
              {track.focusAreas.map((area, idx) => (
                <li
                  key={area}
                  className="flex items-start gap-3 text-sm text-[#0B1933]/85 dark:text-slate-200"
                >
                  <span className="font-mono text-xs font-semibold text-[#1769E8] pt-0.5 tabular-nums">
                    0{idx + 1}.
                  </span>
                  <span>{area}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-4 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-xl">
            <div className="text-xs font-semibold text-[#0B1933] dark:text-white">
              Research &amp; Practice Approach
            </div>
            <p className="mt-1.5 text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
              {track.studyNotes}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
