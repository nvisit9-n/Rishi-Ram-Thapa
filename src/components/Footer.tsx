import { Lock, LogOut, SlidersHorizontal } from 'lucide-react';
import { CustomPage, SocialLinks } from '../data/siteData';
import { SocialIcons } from './SocialIcons';

interface FooterProps {
  name: string;
  brandStatement: string;
  footerTagline: string;
  socials: SocialLinks;
  customPages: CustomPage[];
  isOwner: boolean;
  ownerEmail: string | null;
  onSelectPage: (pageId: string, anchor?: string) => void;
  onConfigureSocials: () => void;
  onOpenContentStudio: () => void;
  onOpenOwnerAuth: () => void;
  onSignOutOwner: () => void;
  onOpenPrivacy: () => void;
  onOpenSitemap: () => void;
}

export function Footer({
  name,
  brandStatement,
  footerTagline,
  socials,
  customPages,
  isOwner,
  ownerEmail,
  onSelectPage,
  onConfigureSocials,
  onOpenContentStudio,
  onOpenOwnerAuth,
  onSignOutOwner,
  onOpenPrivacy,
  onOpenSitemap,
}: FooterProps) {
  return (
    <footer className="bg-white dark:bg-[#060E1F] border-t border-[#E8EDF4] dark:border-slate-800/80 py-12 lg:py-14 transition-colors">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Left: Monogram + Statement */}
          <div className="md:col-span-5 space-y-4">
            <a
              href="#home"
              onClick={(e) => {
                e.preventDefault();
                onSelectPage('home', '#home');
              }}
              className="inline-flex items-center gap-3"
            >
              <span
                aria-hidden="true"
                className="w-8 h-8 rounded-lg bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white flex items-center justify-center font-bold text-sm"
              >
                R
              </span>
              <span className="text-base font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
                {name}
              </span>
            </a>

            <p className="text-sm text-[#64748B] dark:text-slate-300 leading-relaxed max-w-md">
              {brandStatement}
            </p>

            <p className="text-xs font-semibold text-[var(--brand-accent)] dark:text-blue-400">
              {footerTagline}
            </p>
          </div>

          {/* Center: Navigation & Custom Pages */}
          <div className="md:col-span-4 space-y-3">
            <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
              Navigation
            </div>
            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm text-[#64748B] dark:text-slate-300">
              {[
                { label: 'Home', href: '#home' },
                { label: 'About', href: '#about' },
                { label: 'Portfolio', href: '#portfolio' },
                { label: 'Services', href: '#services' },
                { label: 'Learning', href: '#learning' },
                { label: 'Insights', href: '#insights' },
                { label: 'Resources', href: '#resources' },
                { label: 'Contact', href: '#contact' },
              ].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectPage('home', item.href);
                  }}
                  className="hover:text-[var(--brand-accent)] transition-colors"
                >
                  {item.label}
                </a>
              ))}

              {customPages.map((page) => (
                <button
                  key={page.id}
                  type="button"
                  onClick={() => onSelectPage(page.id)}
                  className="text-left hover:text-[var(--brand-accent)] transition-colors truncate"
                >
                  {page.navLabel || page.title}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Socials & Owner Controls */}
          <div className="md:col-span-3 space-y-4">
            <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
              Connect
            </div>
            <SocialIcons
              socials={socials}
              isOwner={isOwner}
              onConfigureSocials={onConfigureSocials}
            />
            {isOwner && (
              <button
                type="button"
                onClick={onOpenContentStudio}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-slate-300 hover:text-[var(--brand-accent)] dark:hover:text-blue-400 transition-colors pt-1"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Customize Theme, Pages &amp; Content</span>
              </button>
            )}
          </div>
        </div>

        <div className="pt-6 border-t border-[#E8EDF4] dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#64748B] dark:text-slate-400">
          <div className="tabular-nums">
            © {new Date().getFullYear()} {name}. All rights reserved.
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="hover:text-[var(--brand-primary)] dark:hover:text-white transition-colors"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={onOpenSitemap}
              className="hover:text-[var(--brand-primary)] dark:hover:text-white transition-colors"
            >
              Sitemap
            </button>
            {isOwner ? (
              <button
                type="button"
                onClick={onSignOutOwner}
                title={`Signed in as ${ownerEmail}`}
                className="inline-flex items-center gap-1.5 text-[var(--brand-accent)] dark:text-blue-400 hover:underline transition-colors"
              >
                <LogOut className="w-3 h-3" aria-hidden="true" />
                <span>Sign Out ({ownerEmail})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenOwnerAuth}
                className="inline-flex items-center gap-1 text-[#64748B]/80 hover:text-[var(--brand-primary)] dark:text-slate-500 dark:hover:text-white transition-colors"
              >
                <Lock className="w-3 h-3" aria-hidden="true" />
                <span>Owner Login</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
