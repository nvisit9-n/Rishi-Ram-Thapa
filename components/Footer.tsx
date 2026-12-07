import { Link } from 'react-router-dom';
import { LayoutDashboard, Lock, LogOut } from 'lucide-react';
import { CustomPage, SocialLinks } from '../data/siteData';
import { BrandMonogram } from './BrandMonogram';
import { SocialIcons } from './SocialIcons';

interface FooterProps {
  name: string;
  brandStatement: string;
  footerTagline: string;
  socials: SocialLinks;
  customPages: CustomPage[];
  isOwner: boolean;
  onConfigureSocials: () => void;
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
  onConfigureSocials,
  onSignOutOwner,
  onOpenPrivacy,
  onOpenSitemap,
}: FooterProps) {
  return (
    <footer className="bg-white dark:bg-[#071021] border-t border-[#E8EDF4] dark:border-slate-800/80 py-12 lg:py-14 transition-colors">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Left: RT Monogram + Brand Statement */}
          <div className="md:col-span-5 space-y-4">
            <Link to="/" className="inline-flex items-center gap-3">
              <BrandMonogram size="md" />
              <span className="text-base font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
                {name}
              </span>
            </Link>

            <p className="text-sm text-[#64748B] dark:text-slate-300 leading-relaxed max-w-md">
              {brandStatement}
            </p>

            <p className="text-xs font-semibold text-[var(--brand-accent)] dark:text-blue-400">
              {footerTagline}
            </p>
          </div>

          {/* Center: Multi-Page Navigation */}
          <div className="md:col-span-4 space-y-3">
            <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
              Navigation &amp; Study Hubs
            </div>
            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm text-[#64748B] dark:text-slate-300">
              {[
                { label: 'Home', to: '/' },
                { label: 'About', to: '/about' },
                { label: 'Learning Hub', to: '/learning' },
                { label: 'Portfolio', to: '/portfolio' },
                { label: 'Insights', to: '/insights' },
                { label: 'Loksewa Prep', to: '/loksewa' },
                { label: 'NRB & Banking', to: '/nrb' },
                { label: 'Knowledge Hub', to: '/knowledge' },
                { label: 'Study Resources', to: '/resources' },
                { label: 'MCQ Practice', to: '/quiz' },
                { label: 'Contact', to: '/contact' },
              ].map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="hover:text-[var(--brand-accent)] transition-colors"
                >
                  {item.label}
                </Link>
              ))}

              {customPages.map((page) => (
                <Link
                  key={page.id}
                  to={`/page/${page.id}`}
                  className="hover:text-[var(--brand-accent)] transition-colors truncate"
                >
                  {page.navLabel || page.title}
                </Link>
              ))}
            </div>
          </div>

          {/* Right: Connect & Admin */}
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
              <Link
                to="/admin/dashboard"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--brand-accent)] dark:text-blue-400 hover:underline transition-colors pt-1"
              >
                <LayoutDashboard className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open Admin Dashboard</span>
              </Link>
            )}
          </div>
        </div>

        <div className="pt-6 border-t border-[#E8EDF4] dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#64748B] dark:text-slate-400">
          <div className="tabular-nums">
            © {new Date().getFullYear()} {name} · rishiramthapa.com.np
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
                title="Sign out of owner session"
                className="inline-flex items-center gap-1.5 text-[var(--brand-accent)] dark:text-blue-400 hover:underline transition-colors"
              >
                <LogOut className="w-3 h-3" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            ) : (
              <Link
                to="/admin/login"
                className="inline-flex items-center gap-1 text-[#64748B]/80 hover:text-[var(--brand-primary)] dark:text-slate-500 dark:hover:text-white transition-colors"
              >
                <Lock className="w-3 h-3" aria-hidden="true" />
                <span>Admin Login</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
