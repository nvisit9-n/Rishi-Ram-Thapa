import { GraduationCap, Target } from 'lucide-react';
import { AboutProfile } from '../data/siteData';
import { SectionReveal, StaggerItem } from './MotionPrimitives';

interface AboutSectionProps {
  about: AboutProfile;
}

export function AboutSection({ about }: AboutSectionProps) {
  return (
    <section
      id="about"
      className="border-t border-slate-200/80 dark:border-slate-800/80 bg-[var(--surface-soft)] dark:bg-[#081226] py-20 lg:py-24 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left */}
          <SectionReveal className="lg:col-span-7 space-y-8">
            <div>
              <div className="text-xs font-mono text-[var(--brand-accent)]">
                PROFILE &amp; BACKGROUND
              </div>
              <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
                About Me
              </h2>
              <p className="mt-4 text-base sm:text-lg text-[var(--brand-primary)]/90 dark:text-slate-200 leading-relaxed">
                {about.introduction}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-6 border-t border-slate-200/90 dark:border-slate-800">
              <StaggerItem index={0} className="space-y-2">
                <h3 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                  Design &amp; Technical Focus
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {about.skillsSummary}
                </p>
              </StaggerItem>

              <StaggerItem index={1} className="space-y-2">
                <h3 className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                  Research &amp; Domain Interests
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {about.interestsSummary}
                </p>
              </StaggerItem>
            </div>
          </SectionReveal>

          {/* Right: Clean Monograph Card */}
          <SectionReveal delay={0.08} className="lg:col-span-5">
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-7 sm:p-8 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-6 transition-shadow duration-300 hover:shadow-md"
            >
              <div className="pb-4 border-b border-slate-200/80 dark:border-slate-800">
                <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                  DOSSIER SUMMARY
                </div>
                <h3 className="mt-1 text-base font-bold text-[var(--brand-primary)] dark:text-white">
                  Education &amp; Learning Goals
                </h3>
              </div>

              <div className="space-y-5">
                <StaggerItem index={0}>
                  <div className="group/item flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-md bg-[var(--surface-soft)] dark:bg-[#060E1F] border border-slate-200/80 dark:border-slate-800 flex items-center justify-center shrink-0 transition-all duration-200 group-hover/item:scale-105 group-hover/item:border-[var(--brand-accent)]/40">
                      <GraduationCap
                        className="w-4 h-4 text-[var(--brand-accent)]"
                        aria-hidden="true"
                      />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
                        Academic Education
                      </div>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {about.educationPlaceholder}
                      </p>
                    </div>
                  </div>
                </StaggerItem>

                <StaggerItem index={1}>
                  <div className="group/item flex items-start gap-3.5 pt-5 border-t border-slate-200/80 dark:border-slate-800">
                    <div className="w-9 h-9 rounded-md bg-[var(--surface-soft)] dark:bg-[#060E1F] border border-slate-200/80 dark:border-slate-800 flex items-center justify-center shrink-0 transition-all duration-200 group-hover/item:scale-105 group-hover/item:border-[var(--brand-accent)]/40">
                      <Target className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
                        Career &amp; Learning Direction
                      </div>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {about.careerGoalsPlaceholder}
                      </p>
                    </div>
                  </div>
                </StaggerItem>
              </div>
            </div>
          </SectionReveal>
        </div>
      </div>
    </section>
  );
}
