import { SkillTool } from '../data/siteData';
import { SectionReveal } from './MotionPrimitives';

interface SkillsSectionProps {
  skills: SkillTool[];
}

export function SkillsSection({ skills }: SkillsSectionProps) {
  return (
    <section
      aria-label="Skills and Software Tools"
      className="border-t border-slate-200/80 dark:border-slate-800/80 bg-[var(--surface-soft)] dark:bg-[#081226] py-16 lg:py-20 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <SectionReveal>
          <div className="max-w-xl">
            <div className="text-xs font-mono text-[var(--brand-accent)]">
              TECHNICAL STACK
            </div>
            <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
              Skills &amp; Software Tools
            </h2>
          </div>

          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="mt-8 grid grid-cols-2 sm:grid-cols-4 border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0B1933] divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800 overflow-hidden"
          >
            {skills.map((skill, idx) => (
              <div
                key={skill.id}
                className={`p-5 flex items-start gap-3.5 hover:bg-[var(--surface-soft)]/50 dark:hover:bg-white/[0.02] transition-colors duration-200 ${
                  idx >= 4 ? 'sm:border-t sm:border-slate-200/80 dark:sm:border-slate-800' : ''
                }`}
              >
                <div className="w-8 h-8 rounded-md bg-[var(--surface-soft)] dark:bg-[#060E1F] border border-slate-200/90 dark:border-slate-800 text-[var(--brand-accent)] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  {skill.code}
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-[var(--brand-primary)] dark:text-white leading-snug truncate">
                    {skill.name}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {skill.focus}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionReveal>
      </div>
    </section>
  );
}
