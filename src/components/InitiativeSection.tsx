import { useState } from 'react';
import { ArrowUpRight, BookMarked, ExternalLink, ImagePlus, Trash2 } from 'lucide-react';
import { InitiativeConfig } from '../data/siteData';
import { SectionReveal } from './MotionPrimitives';
import { ResilientImage } from './ResilientImage';

interface InitiativeSectionProps {
  initiative: InitiativeConfig;
  isOwner: boolean;
  onConfigureInitiative: () => void;
  onDeleteInitiativeImage?: () => void;
}

export function InitiativeSection({
  initiative,
  isOwner,
  onConfigureInitiative,
  onDeleteInitiativeImage,
}: InitiativeSectionProps) {
  const [confirmDeleteImg, setConfirmDeleteImg] = useState(false);

  return (
    <section
      aria-label="Featured Initiative"
      className="border-t border-slate-200/80 dark:border-slate-800/80 bg-[var(--surface-soft)] dark:bg-[#081226] py-20 lg:py-24 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <SectionReveal>
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="bg-[var(--brand-primary)] text-white border border-slate-800 overflow-hidden"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-6 p-8 sm:p-10 lg:p-12 flex flex-col justify-between space-y-8" style={!initiative.imageUrl && !isOwner ? { gridColumn: '1 / -1' } : undefined}>
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-2 text-xs font-mono text-blue-300">
                    <BookMarked className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>FEATURED INITIATIVE</span>
                  </div>

                  <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white">
                    {initiative.name}
                  </h2>

                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    {initiative.description}
                  </p>
                </div>

                <div className="space-y-4 pt-5 border-t border-white/10">
                  {initiative.pillars.map((pillar, index) => (
                    <div key={pillar.title} className="flex items-start gap-3">
                      <span className="font-mono text-xs font-semibold text-blue-300 pt-0.5 tabular-nums shrink-0">
                        0{index + 1}.
                      </span>
                      <div>
                        <div className="text-sm font-bold text-white">
                          {pillar.title}
                        </div>
                        <p className="mt-0.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                          {pillar.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2">
                  {initiative.platformUrl ? (
                    <a
                      href={initiative.platformUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 hover:-translate-y-0.5 active:translate-y-0 rounded-md transition-all duration-200 whitespace-nowrap"
                    >
                      <span>Visit Platform</span>
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </a>
                  ) : isOwner ? (
                    <button
                      type="button"
                      onClick={onConfigureInitiative}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 hover:-translate-y-0.5 active:translate-y-0 rounded-md transition-all duration-200 whitespace-nowrap"
                    >
                      <span>Add Platform URL</span>
                      <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>

              {(initiative.imageUrl || isOwner) && (
                <div className="relative lg:col-span-6 min-h-[280px] lg:min-h-full border-t lg:border-t-0 lg:border-l border-white/10 overflow-hidden bg-slate-900/60">
                  {initiative.imageUrl ? (
                    <ResilientImage
                      src={initiative.imageUrl}
                      alt={`${initiative.name} learning resources and study workspace`}
                      title={initiative.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full min-h-[280px] flex flex-col items-center justify-center p-8 text-center space-y-3">
                      <ImagePlus className="w-7 h-7 text-blue-300/70" aria-hidden="true" />
                      <p className="text-xs text-slate-300">No initiative banner image set</p>
                      <button
                        type="button"
                        onClick={onConfigureInitiative}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md"
                      >
                        Upload Image
                      </button>
                    </div>
                  )}

                  {isOwner && initiative.imageUrl && (
                    <div className="absolute bottom-3 right-3 flex items-center gap-2 z-10">
                      <button
                        type="button"
                        onClick={onConfigureInitiative}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-950/80 hover:bg-slate-950 border border-white/20 rounded-md backdrop-blur-xs"
                      >
                        <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Change Image</span>
                      </button>
                      {onDeleteInitiativeImage &&
                        (confirmDeleteImg ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-rose-950/90 border border-rose-500/60 rounded-md text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteImg(false);
                                onDeleteInitiativeImage();
                              }}
                              className="font-bold text-rose-200 hover:underline"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteImg(false)}
                              className="text-slate-300 hover:text-white"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteImg(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-200 bg-rose-950/80 hover:bg-rose-900 border border-rose-500/40 rounded-md backdrop-blur-xs"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Delete Image</span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </SectionReveal>
      </div>
    </section>
  );
}
