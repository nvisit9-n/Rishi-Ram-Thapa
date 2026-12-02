import { useState } from 'react';
import { Download, Lock, Menu, Moon, SlidersHorizontal, Sun, X } from 'lucide-react';
import { motion } from 'motion/react';
import { CustomPage } from '../data/siteData';
import { CORPORATE_EASE } from './MotionPrimitives';

interface NavbarProps {
  name: string;
  isDark: boolean;
  isOwner: boolean;
  onToggleTheme: () => void;
  hasCv: boolean;
  onDownloadCv: () => void;
  onOpenCustomizer: () => void;
  onOpenOwnerAuth: () => void;
  customPages: CustomPage[];
  activePageId: string;
  onSelectPage: (pageId: string, sectionAnchor?: string) => void;
}

const BASE_NAV_ITEMS = [
  { label: 'Work', href: '#portfolio' },
  { label: 'Services', href: '#services' },
  { label: 'About', href: '#about' },
  { label: 'Learning', href: '#learning' },
  { label: 'Insights', href: '#insights' },
  { label: 'Contact', href: '#contact' },
];

export function Navbar({
  name,
  isDark,
  isOwner,
  onToggleTheme,
  hasCv,
  onDownloadCv,
  onOpenCustomizer,
  onOpenOwnerAuth,
  customPages,
  activePageId,
  onSelectPage,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navCustomPages = customPages.filter((p) => p.showInNav);

  const handleBuiltInNav = (href: string) => {
    setMobileMenuOpen(false);
    onSelectPage('home', href);
  };

  const handleCustomPageNav = (pageId: string) => {
    setMobileMenuOpen(false);
    onSelectPage(pageId);
  };

  const navLinkClass =
    'relative py-2 whitespace-nowrap shrink-0 transition-colors duration-200 after:content-[""] after:absolute after:left-0 after:bottom-1 after:h-[1.5px] after:w-full after:bg-[var(--brand-accent)] after:origin-left after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:duration-200';

  return (
    <motion.header
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: CORPORATE_EASE }}
      className="sticky top-0 z-40 bg-white/95 dark:bg-[#060E1F]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Architectural Brand Mark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleBuiltInNav('#home');
          }}
          className="inline-flex items-center gap-3 whitespace-nowrap shrink-0 group focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)] focus-visible:outline-offset-4 rounded-sm"
        >
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-md bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white flex items-center justify-center font-bold text-xs tracking-tight transition-transform duration-200 group-hover:scale-105"
          >
            R
          </span>
          <span className="text-sm sm:text-base font-bold tracking-tight text-[var(--brand-primary)] dark:text-white">
            {name}
          </span>
        </a>

        {/* Zone 2: Clean Editorial Navigation with Animated Underlines */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-7 text-[13px] font-medium text-slate-600 dark:text-slate-300"
        >
          {BASE_NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => {
                e.preventDefault();
                handleBuiltInNav(item.href);
              }}
              className={`${navLinkClass} hover:text-[var(--brand-primary)] dark:hover:text-white`}
            >
              {item.label}
            </a>
          ))}

          {navCustomPages.map((page) => (
            <button
              key={page.id}
              type="button"
              onClick={() => handleCustomPageNav(page.id)}
              className={`${navLinkClass} ${
                activePageId === page.id
                  ? 'text-[var(--brand-accent)] dark:text-blue-400 after:scale-x-100'
                  : 'hover:text-[var(--brand-primary)] dark:hover:text-white'
              }`}
            >
              {page.navLabel || page.title}
            </button>
          ))}
        </nav>

        {/* Zone 3: Restrained Action Group */}
        <div className="flex items-center gap-2 shrink-0">
          {isOwner ? (
            <button
              type="button"
              onClick={onOpenCustomizer}
              title="Edit Site — Customize Colors, Fonts, Pages, Images & Content"
              aria-label="Open Site Customizer"
              className="hidden sm:inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] rounded-md border border-[var(--brand-accent)]/40 bg-[var(--brand-accent)]/10 text-[var(--brand-accent)] hover:bg-[var(--brand-accent)] hover:text-white hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit Site</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenOwnerAuth}
              title="Owner Login (nvisit9@gmail.com)"
              aria-label="Owner Login"
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-md border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-[var(--brand-accent)] hover:border-slate-300 dark:hover:border-slate-700 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 shrink-0"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Light mode' : 'Dark mode'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-[var(--brand-primary)] dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-700 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 shrink-0"
          >
            {isDark ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onDownloadCv}
            className="hidden sm:inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[38px] text-xs font-semibold text-white bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] hover:opacity-90 hover:-translate-y-0.5 active:translate-y-0 rounded-md transition-all duration-200 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{hasCv ? 'Download CV' : 'Download CV'}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-md border border-slate-200 dark:border-slate-800 text-[var(--brand-primary)] dark:text-slate-200"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: CORPORATE_EASE }}
          className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#060E1F] px-5 py-4 space-y-1"
        >
          {BASE_NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => {
                e.preventDefault();
                handleBuiltInNav(item.href);
              }}
              className="block py-2.5 text-sm font-medium text-[var(--brand-primary)] dark:text-slate-200"
            >
              {item.label}
            </a>
          ))}

          {navCustomPages.map((page) => (
            <button
              key={page.id}
              type="button"
              onClick={() => handleCustomPageNav(page.id)}
              className="block w-full text-left py-2.5 text-sm font-medium text-[var(--brand-accent)]"
            >
              {page.navLabel || page.title}
            </button>
          ))}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2.5">
            {isOwner ? (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenCustomizer();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-semibold text-[var(--brand-accent)] border border-[var(--brand-accent)]/40 bg-[var(--brand-accent)]/10 rounded-md"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Edit Site</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenOwnerAuth();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-semibold text-[var(--brand-primary)] dark:text-white border border-slate-200 dark:border-slate-700 rounded-md"
              >
                <Lock className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                <span>Owner Login</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onDownloadCv();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-semibold text-white bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] rounded-md"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{hasCv ? 'Download CV' : 'Download CV'}</span>
            </button>
          </div>
        </motion.div>
      )}
    </motion.header>
  );
}
