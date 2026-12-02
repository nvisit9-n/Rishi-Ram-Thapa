import { Download } from 'lucide-react';
import { UploadedFileItem } from '../data/siteData';

interface FilesVaultSectionProps {
  files: UploadedFileItem[];
}

export function FilesVaultSection({ files }: FilesVaultSectionProps) {
  if (files.length === 0) return null;

  return (
    <section
      id="resources"
      className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#060E1F] py-16 lg:py-20 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="max-w-2xl">
          <div className="text-xs font-mono text-[var(--brand-accent)]">
            PUBLICATIONS &amp; DOWNLOADS
          </div>
          <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
            Shared Files &amp; Resources
          </h2>
        </div>

        <div
          style={{ borderRadius: 'var(--radius-card)' }}
          className="mt-8 border border-slate-200/90 dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0B1933] divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden"
        >
          {files.map((file) => (
            <div
              key={file.id}
              className="p-4 sm:px-6 flex items-center justify-between gap-4 hover:bg-white/70 dark:hover:bg-white/[0.02] transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="px-2 py-1 rounded bg-white dark:bg-[#060E1F] border border-slate-200/90 dark:border-slate-800 font-mono text-[10px] font-bold text-[var(--brand-accent)] shrink-0">
                  {file.category}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--brand-primary)] dark:text-white truncate">
                    {file.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {file.sizeLabel} · {file.uploadedAt}
                  </div>
                </div>
              </div>

              <a
                href={file.dataUrl}
                download={file.name}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] text-xs font-semibold text-[var(--brand-accent)] bg-white dark:bg-[#060E1F] border border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download</span>
              </a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
