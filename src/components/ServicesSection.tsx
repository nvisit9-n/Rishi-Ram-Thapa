import { ArrowRight } from 'lucide-react';
import { ServiceItem } from '../data/siteData';
import { SectionReveal, StaggerItem } from './MotionPrimitives';

interface ServicesSectionProps {
  services: ServiceItem[];
  onInquireService: (serviceTitle: string) => void;
}

export function ServicesSection({
  services,
  onInquireService,
}: ServicesSectionProps) {
  if (services.length === 0) return null;

  return (
    <section
      id="services"
      className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#060E1F] py-20 lg:py-24 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left Summary */}
          <SectionReveal className="lg:col-span-4 space-y-3">
            <div className="text-xs font-mono text-[var(--brand-accent)]">
              PRACTICE &amp; CAPABILITIES
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
              Services &amp; Design Scope
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Structured visual communication built for corporate identity, multi-page print
              systems, and analytical clarity.
            </p>
          </SectionReveal>

          {/* Right: Numbered Corporate Capability Ledger */}
          <SectionReveal delay={0.08} className="lg:col-span-8">
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0B1933] divide-y divide-slate-200/90 dark:divide-slate-800 overflow-hidden"
            >
              {services.map((service, idx) => (
                <StaggerItem key={service.id} index={idx}>
                  <div className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-start justify-between gap-6 hover:bg-[var(--surface-soft)]/60 dark:hover:bg-white/[0.02] transition-colors duration-200">
                    <div className="space-y-2 max-w-xl">
                      <div className="flex items-center gap-3 text-xs font-mono text-slate-400 dark:text-slate-500">
                        <span className="text-[var(--brand-accent)] font-semibold tabular-nums">
                          0{idx + 1}.
                        </span>
                        <span>{service.category}</span>
                      </div>
                      <h3 className="text-lg font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
                        {service.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {service.description}
                      </p>
                      <div className="pt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                        {service.deliverables}
                      </div>
                    </div>

                    <div className="sm:text-right flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {service.timelineNote}
                      </span>
                      <button
                        type="button"
                        onClick={() => onInquireService(service.title)}
                        className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-accent)] hover:underline underline-offset-4 whitespace-nowrap"
                      >
                        <span>Inquire</span>
                        <ArrowRight
                          className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>
                </StaggerItem>
              ))}
            </div>
          </SectionReveal>
        </div>
      </div>
    </section>
  );
}
