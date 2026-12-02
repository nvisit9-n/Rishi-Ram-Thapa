import { Briefcase, Compass, Layers, TrendingUp } from 'lucide-react';
import { HighlightItem } from '../data/siteData';
import { SectionReveal, StaggerItem } from './MotionPrimitives';

interface HighlightsStripProps {
  highlights: HighlightItem[];
}

const HIGHLIGHT_ICONS = [Layers, Compass, Briefcase, TrendingUp];

export function HighlightsStrip({ highlights }: HighlightsStripProps) {
  return (
    <section
      aria-label="Personal Highlights"
      className="max-w-7xl mx-auto px-5 sm:px-8 pb-16"
    >
      <SectionReveal>
        <div
          style={{ borderRadius: 'var(--radius-card)' }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/90 dark:divide-slate-800 overflow-hidden"
        >
          {highlights.map((item, idx) => {
            const IconComponent = HIGHLIGHT_ICONS[idx % HIGHLIGHT_ICONS.length];
            return (
              <StaggerItem
                key={item.id}
                index={idx}
                className="p-6 flex flex-col justify-between space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                    0{idx + 1} · {item.label}
                  </span>
                  <IconComponent
                    className="w-4 h-4 text-[var(--brand-accent)] shrink-0"
                    aria-hidden="true"
                  />
                </div>
                <div>
                  <div className="text-base font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
                    {item.valuePlaceholder}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {item.note}
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </div>
      </SectionReveal>
    </section>
  );
}
