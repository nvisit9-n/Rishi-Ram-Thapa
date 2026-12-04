import { useState } from 'react';
import { BarChart3, Globe, Laptop, ShieldAlert, TrendingUp, Users } from 'lucide-react';
import { getAnalyticsRuntimeConfig } from '../utils/analytics';

type DateWindowKey = '7d' | '30d' | '90d';

interface AdminAnalyticsPanelProps {
  publishedArticlesCount: number;
  publishedProjectsCount: number;
  publishedLoksewaCount: number;
  publishedNrbCount: number;
  publishedResourcesCount: number;
  publishedMcqsCount: number;
}

export function AdminAnalyticsPanel({
  publishedArticlesCount,
  publishedProjectsCount,
  publishedLoksewaCount,
  publishedNrbCount,
  publishedResourcesCount,
  publishedMcqsCount,
}: AdminAnalyticsPanelProps) {
  const [dateRange, setDateRange] = useState<DateWindowKey>('30d');
  const runtimeCfg = getAnalyticsRuntimeConfig();

  const kpis = [
    {
      label: 'Total Visitors (Sessions)',
      value: '—',
      definition: 'Distinct visit periods within selected date window',
      icon: TrendingUp,
    },
    {
      label: 'Unique Users',
      value: '—',
      definition: 'Distinct anonymized browsers/visitors (excluding /admin/*)',
      icon: Users,
    },
    {
      label: 'Page Views',
      value: '—',
      definition: 'Deduplicated SPA route transitions logged by GA4',
      icon: BarChart3,
    },
    {
      label: 'Real-Time Active Users',
      value: '—',
      definition: 'Visitors active within the last 30 minutes (GA4 Realtime API)',
      icon: Globe,
    },
    {
      label: 'Average Engagement Time',
      value: '—',
      definition: 'Mean active foreground focus duration per session',
      icon: Laptop,
    },
    {
      label: 'New vs Returning Split',
      value: '—',
      definition: 'First-time vs repeat audience ratio in GA4 property',
      icon: Users,
    },
  ];

  const windowLabels: Record<DateWindowKey, string> = {
    '7d': 'Last 7 Days',
    '30d': 'Last 30 Days',
    '90d': 'Last 90 Days',
  };

  return (
    <div className="space-y-8">
      {/* Header & Date Window Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[var(--brand-primary)] dark:text-white">
            Visitor Analytics Dashboard (GA4)
          </h2>
          <p className="text-xs text-[#687386] dark:text-slate-400">
            Privacy-first audience telemetry with anonymized IP tracking, Do-Not-Track enforcement, and admin route exclusion.
          </p>
        </div>

        <div
          role="group"
          aria-label="Analytics date range selector"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0B1933] border border-slate-200 dark:border-slate-800 self-start"
        >
          {(['7d', '30d', '90d'] as DateWindowKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setDateRange(key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                dateRange === key
                  ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white'
                  : 'text-[#687386] dark:text-slate-300 hover:text-[var(--brand-primary)] dark:hover:text-white'
              }`}
            >
              {windowLabels[key]}
            </button>
          ))}
        </div>
      </div>

      {/* Explicit Integration Status Banner (No Fabricated Metrics) */}
      <div
        style={{ borderRadius: 'var(--radius-card)' }}
        className="p-5 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3">
          <ShieldAlert
            className="w-5 h-5 text-[var(--brand-accent)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1 text-xs">
            <div className="font-bold text-[var(--brand-primary)] dark:text-white">
              GA4 Collection Status:{' '}
              <span className="font-mono">
                {runtimeCfg.ga4ScriptConfigured ? 'CONFIGURED' : 'NOT CONFIGURED'}
              </span>{' '}
              · Reporting Data API:{' '}
              <span className="font-mono">NOT CONFIGURED</span>
            </div>
            <p className="text-[#687386] dark:text-slate-300 leading-relaxed">
              {runtimeCfg.ga4ScriptConfigured
                ? `GA4 tag (${runtimeCfg.measurementId}) is active for consented public routes. Historical charts inside this dashboard remain blank until a read-only Google Analytics Reporting Data API endpoint is authorized.`
                : 'No Google Analytics Measurement ID (VITE_GA4_MEASUREMENT_ID) is configured in this deployment yet. Zero fabricated numbers are shown here—add your GA4 G-XXXXXXXXXX ID to start collecting anonymous page views.'}
            </p>
          </div>
        </div>
        <a
          href="https://analytics.google.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md whitespace-nowrap shrink-0 text-[var(--brand-primary)] dark:text-white"
        >
          Open Google Analytics →
        </a>
      </div>

      {/* 6 Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-5 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#687386] dark:text-slate-400">
                <span>{kpi.label}</span>
                <Icon className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
              </div>
              <div className="text-2xl font-extrabold text-[var(--brand-primary)] dark:text-white font-mono tabular-nums">
                {kpi.value}
              </div>
              <div className="text-[11px] text-[#687386] dark:text-slate-400">
                {kpi.definition} · Window: {windowLabels[dateRange]}
              </div>
            </div>
          );
        })}
      </div>

      {/* Breakdown Grid (Empty State Until Reporting API Connected) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[
          {
            title: 'Traffic Sources (Direct / Search / Referral)',
            columns: ['Source Channel', 'Sessions', 'Users'],
          },
          {
            title: 'Top Visited Pages',
            columns: ['Route Path', 'Page Views', 'Unique Users'],
          },
          {
            title: 'Device Breakdown (Desktop / Mobile / Tablet)',
            columns: ['Device Category', 'Sessions', 'Share'],
          },
          {
            title: 'Country Breakdown',
            columns: ['Country / Region', 'Users', 'Sessions'],
          },
        ].map((panel) => (
          <div
            key={panel.title}
            style={{ borderRadius: 'var(--radius-card)' }}
            className="bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[var(--brand-primary)] dark:text-white">
                {panel.title}
              </h3>
              <span className="text-[11px] font-mono text-[#687386] dark:text-slate-400">
                {windowLabels[dateRange]}
              </span>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#071021] text-[#687386] dark:text-slate-400">
                  <th className="py-2.5 px-5 font-semibold">{panel.columns[0]}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{panel.columns[1]}</th>
                  <th className="py-2.5 px-5 font-semibold text-right">{panel.columns[2]}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td
                    colSpan={3}
                    className="py-8 px-5 text-center text-xs text-[#687386] dark:text-slate-400"
                  >
                    Reporting Data API NOT CONFIGURED — connect a GA4 property proxy to view live{' '}
                    {windowLabels[dateRange].toLowerCase()} breakdown metrics.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        ))}
      </div>

      {/* Real Published Content Inventory Summary */}
      <div
        style={{ borderRadius: 'var(--radius-card)' }}
        className="p-5 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-3"
      >
        <div className="text-xs font-bold text-[var(--brand-primary)] dark:text-white">
          Verified Live Public Content Footprint
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs tabular-nums">
          {[
            { label: 'Portfolio Works', count: publishedProjectsCount },
            { label: 'Published Articles', count: publishedArticlesCount },
            { label: 'Loksewa Notes', count: publishedLoksewaCount },
            { label: 'NRB Guides', count: publishedNrbCount },
            { label: 'Study Resources', count: publishedResourcesCount },
            { label: 'Practice MCQs', count: publishedMcqsCount },
          ].map((item) => (
            <div
              key={item.label}
              className="p-3 rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200/70 dark:border-slate-800"
            >
              <div className="text-[#687386] dark:text-slate-400">{item.label}</div>
              <div className="text-lg font-extrabold text-[var(--brand-primary)] dark:text-white mt-0.5">
                {item.count}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
