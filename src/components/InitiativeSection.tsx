import { ArrowUpRight, BookMarked, ExternalLink } from 'lucide-react';
import { InitiativeConfig } from '../data/siteData';
import { SectionReveal } from './MotionPrimitives';
import { ResilientImage } from './ResilientImage';

interface InitiativeSectionProps {
  initiative: InitiativeConfig;
  isOwner: boolean;
  onConfigureInitiative: () => void;
}

export function InitiativeSection({
  initiative,
  isOwner,
  onConfigureInitiative,
}: InitiativeSectionProps) {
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
              <div className="lg:col-span-6 p-8 sm:p-10 lg:p-12 flex flex-col justify-between space-y-8">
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

              <div className="lg:col-span-6 min-h-[280px] lg:min-h-full border-t lg:border-t-0 lg:border-l border-white/10 overflow-hidden">
                <ResilientImage
                  src={initiative.imageUrl}
                  alt={`${initiative.name} learning resources and study workspace`}
                  title={initiative.name}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </SectionReveal>
      </div>
    </section>
  );
}
