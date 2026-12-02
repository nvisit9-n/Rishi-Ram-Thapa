import { ArrowRight, BookOpen, Briefcase, Landmark, LineChart } from 'lucide-react';
import { LearningTrack } from '../data/siteData';
import { SectionReveal, StaggerItem } from './MotionPrimitives';

interface LearningSectionProps {
  tracks: LearningTrack[];
  onExploreTrack: (track: LearningTrack) => void;
}

const TRACK_ICONS = [Briefcase, Landmark, LineChart, BookOpen];

export function LearningSection({
  tracks,
  onExploreTrack,
}: LearningSectionProps) {
  return (
    <section
      id="learning"
      className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#060E1F] py-20 lg:py-24 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <SectionReveal className="max-w-2xl">
          <div className="text-xs font-mono text-[var(--brand-accent)]">
            ACADEMIC &amp; RESEARCH TRACK
          </div>
          <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
            Learning Beyond Design
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Structured exploration across management systems, banking operations, public economics,
            and Loksewa research.
          </p>
        </SectionReveal>

        <SectionReveal delay={0.08}>
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0B1933] divide-y md:divide-y-0 md:divide-x divide-slate-200/90 dark:divide-slate-800 overflow-hidden"
          >
            {tracks.map((track, idx) => {
              const IconComponent = TRACK_ICONS[idx % TRACK_ICONS.length];
              return (
                <StaggerItem key={track.id} index={idx} className="flex">
                  <article className="p-6 sm:p-7 flex flex-col justify-between w-full space-y-8 hover:bg-[var(--surface-soft)]/60 dark:hover:bg-white/[0.02] transition-colors duration-200">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                          0{idx + 1}
                        </span>
                        <IconComponent
                          className="w-4 h-4 text-[var(--brand-accent)]"
                          aria-hidden="true"
                        />
                      </div>

                      <div>
                        <h3 className="text-base font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
                          {track.title}
                        </h3>
                        <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {track.shortDescription}
                        </p>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => onExploreTrack(track)}
                        className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)] dark:text-blue-400 hover:underline min-h-[32px]"
                      >
                        <span>Explore More</span>
                        <ArrowRight
                          className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </article>
                </StaggerItem>
              );
            })}
          </div>
        </SectionReveal>
      </div>
    </section>
  );
}
