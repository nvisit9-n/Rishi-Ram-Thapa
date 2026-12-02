import { useEffect, useState } from 'react';
import { Pencil, Trash2, X } from 'lucide-react';
import { ArticleItem } from '../data/siteData';
import { ResilientImage } from './ResilientImage';

interface ArticleDetailModalProps {
  article: ArticleItem | null;
  authorName: string;
  isOwner: boolean;
  onClose: () => void;
  onEditArticle: () => void;
  onDeleteArticleImage?: (articleId: string) => void;
}

export function ArticleDetailModal({
  article,
  authorName,
  isOwner,
  onClose,
  onEditArticle,
  onDeleteArticleImage,
}: ArticleDetailModalProps) {
  const [confirmDeleteImg, setConfirmDeleteImg] = useState(false);

  useEffect(() => {
    setConfirmDeleteImg(false);
    if (!article) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [article, onClose]);

  if (!article) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="article-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <article
        className="w-full max-w-3xl bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#E8EDF4] dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
            <span className="font-semibold text-[#1769E8] dark:text-blue-400">
              {article.category}
            </span>
            <span aria-hidden="true">·</span>
            <span>{article.publishedDate}</span>
            <span aria-hidden="true">·</span>
            <span>{article.readTime}</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close article reader"
            className="inline-flex items-center justify-center w-10 h-10 text-[#64748B] hover:text-[#0B1933] dark:text-slate-400 dark:hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[82vh] overflow-y-auto">
          {article.imageUrl && (
            <div className="aspect-[16/9] w-full bg-[#F5F7FB] dark:bg-slate-900 border-b border-[#E8EDF4] dark:border-slate-800">
              <ResilientImage
                src={article.imageUrl}
                alt={article.title}
                title={article.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="p-6 sm:p-10 space-y-6">
            <div>
              <h2
                id="article-modal-title"
                className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1933] dark:text-white leading-tight"
              >
                {article.title}
              </h2>
              <p className="mt-2 text-xs text-[#64748B] dark:text-slate-400">
                By {authorName}
              </p>
            </div>

            <div className="space-y-4 pt-4 border-t border-[#E8EDF4] dark:border-slate-800 text-sm sm:text-base text-[#0B1933]/85 dark:text-slate-200 leading-relaxed">
              {article.content.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>

            <div className={`pt-4 border-t border-[#E8EDF4] dark:border-slate-800 flex flex-wrap items-center gap-4 ${isOwner ? 'justify-between' : 'justify-end'}`}>
              {isOwner && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEditArticle();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-medium text-[#0B1933] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-700 hover:border-[#1769E8] rounded-lg transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#1769E8]" aria-hidden="true" />
                    <span>Edit Article</span>
                  </button>
                  {article.imageUrl && onDeleteArticleImage &&
                    (confirmDeleteImg ? (
                      <div className="inline-flex items-center gap-2 px-3 py-2 min-h-[40px] bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteImg(false);
                            onDeleteArticleImage(article.id);
                          }}
                          className="font-bold text-rose-700 dark:text-rose-300 hover:underline"
                        >
                          Confirm Delete Image
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteImg(false)}
                          className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteImg(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-rose-600 dark:text-rose-400 border border-[#E8EDF4] dark:border-slate-700 hover:border-rose-400 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete Image</span>
                      </button>
                    ))}
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 min-h-[40px] text-xs font-semibold text-white bg-[#0B1933] dark:bg-[#1769E8] rounded-lg transition-colors"
              >
                Close Reader
              </button>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
