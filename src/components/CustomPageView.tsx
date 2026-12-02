import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { CustomPage } from '../data/siteData';
import { ResilientImage } from './ResilientImage';

interface CustomPageViewProps {
  page: CustomPage;
  isOwner: boolean;
  onBackHome: () => void;
  onEditPage: () => void;
  onDeletePage: (pageId: string) => void;
}

export function CustomPageView({
  page,
  isOwner,
  onBackHome,
  onEditPage,
  onDeletePage,
}: CustomPageViewProps) {
  return (
    <div className="max-w-5xl mx-auto px-5 sm:px-8 py-12 lg:py-16 space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#E8EDF4] dark:border-slate-800">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--brand-accent)] hover:underline min-h-[36px]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Main Portfolio</span>
        </button>

        {isOwner && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onEditPage}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium bg-[var(--surface-soft)] dark:bg-[#0B1933] text-[var(--brand-primary)] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)] rounded-lg"
            >
              <Pencil className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
              <span>Edit This Page</span>
            </button>
            <button
              type="button"
              onClick={() => onDeletePage(page.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium text-rose-700 dark:text-rose-400 border border-[#E8EDF4] dark:border-slate-800 hover:border-rose-400 rounded-lg"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Delete Page</span>
            </button>
          </div>
        )}
      </div>

      <header className="space-y-4">
        <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
          Custom Page · {page.navLabel || page.title}
        </p>
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[var(--brand-primary)] dark:text-white leading-tight">
          {page.title}
        </h1>
        {page.subtitle && (
          <p className="text-base sm:text-lg text-[#64748B] dark:text-slate-300 leading-relaxed max-w-3xl">
            {page.subtitle}
          </p>
        )}
      </header>

      {page.bannerImage && (
        <div
          style={{ borderRadius: 'var(--radius-card)' }}
          className="aspect-[16/7] w-full overflow-hidden border border-[#E8EDF4] dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0B1933]"
        >
          <ResilientImage
            src={page.bannerImage}
            alt={page.title}
            title={page.title}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <div className="space-y-8">
        {page.blocks.length === 0 ? (
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-8 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 text-center space-y-3"
          >
            <p className="text-sm text-[#64748B] dark:text-slate-300">
              {isOwner
                ? 'This page has no content blocks yet.'
                : 'Content for this section will be published soon.'}
            </p>
            {isOwner && (
              <button
                type="button"
                onClick={onEditPage}
                className="px-4 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-lg"
              >
                Add Content Blocks
              </button>
            )}
          </div>
        ) : (
          page.blocks.map((block) => (
            <section
              key={block.id}
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-6 sm:p-8 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-4"
            >
              {block.heading && (
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
                  {block.heading}
                </h2>
              )}
              {block.body && (
                <div className="text-sm sm:text-base text-[#0B1933]/85 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                  {block.body}
                </div>
              )}
              {block.imageUrl && (
                <div className="pt-2">
                  <div className="aspect-[16/9] w-full rounded-xl overflow-hidden border border-[#E8EDF4] dark:border-slate-800">
                    <ResilientImage
                      src={block.imageUrl}
                      alt={block.heading || page.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              )}
            </section>
          ))
        )}
      </div>
    </div>
  );
}
