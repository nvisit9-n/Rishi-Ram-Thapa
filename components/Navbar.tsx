import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, Menu, Moon, Sun, X } from 'lucide-react';
import { motion } from 'motion/react';
import { CustomPage } from '../data/siteData';
import { BrandMonogram } from './BrandMonogram';
import { CORPORATE_EASE } from './MotionPrimitives';

interface NavbarProps {
  name: string;
  isDark: boolean;
  isOwner: boolean;
  onToggleTheme: () => void;
  customPages: CustomPage[];
}

const LEARNING_ITEMS = [
  { label: 'Learning Hub', to: '/learning', desc: 'All Study Tracks & Practice Tools' },
  { label: 'Loksewa Preparation', to: '/loksewa', desc: 'Notes & 5 / 10-Mark Model Answers' },
  { label: 'NRB & Banking', to: '/nrb', desc: 'Central Bank, Policy & Regulations' },
  { label: 'Knowledge Hub', to: '/knowledge', desc: 'Economy, Fiscal Policy & Research' },
  { label: 'Study Resources', to: '/resources', desc: 'Downloadable PDFs & Reference Sheets' },
  { label: 'MCQ Practice', to: '/quiz', desc: 'Interactive Topic Quiz Engine' },
];

export function Navbar({
  name,
  isDark,
  isOwner,
  onToggleTheme,
  customPages,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hoverOpen, setHoverOpen] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const learningOpen = hoverOpen || pinnedOpen;
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();

  const closeLearning = () => {
    setHoverOpen(false);
    setPinnedOpen(false);
  };

  const navCustomPages = customPages.filter((p) => p.showInNav);

  useEffect(() => {
    setMobileMenuOpen(false);
    closeLearning();
  }, [location.pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        closeLearning();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeLearning();
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const isLearningActive = [
    '/learning',
    '/loksewa',
    '/nrb',
    '/knowledge',
    '/resources',
    '/quiz',
  ].some((p) => location.pathname.startsWith(p));

  const isInsightsActive =
    location.pathname.startsWith('/insights') || location.pathname.startsWith('/blog');

  const linkBase =
    'relative py-2 whitespace-nowrap shrink-0 transition-colors duration-200 after:content-[""] after:absolute after:left-0 after:bottom-1 after:h-[1.5px] after:w-full after:bg-[var(--brand-accent)] after:origin-left after:transition-transform after:duration-200';

  const getNavLinkClass = ({ isActive }: { isActive: boolean }) =>
    `${linkBase} ${
      isActive
        ? 'text-[var(--brand-accent)] dark:text-blue-400 after:scale-x-100 font-semibold'
        : 'text-[#64748B] dark:text-slate-300 hover:text-[var(--brand-primary)] dark:hover:text-white after:scale-x-0 hover:after:scale-x-100'
    }`;

  return (
    <motion.header
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: CORPORATE_EASE }}
      className="sticky top-0 z-40 bg-white/95 dark:bg-[#071021]/95 backdrop-blur-md border-b border-[#E8EDF4] dark:border-slate-800/80 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-6 lg:gap-8">
        {/* Zone 1: RT Monogram & Brand Name */}
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 sm:gap-3 min-w-0 whitespace-nowrap group focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)] focus-visible:outline-offset-4 rounded-sm"
        >
          <BrandMonogram size="sm" className="group-hover:scale-105 shrink-0" />
          <span className="text-sm sm:text-base font-bold tracking-tight text-[var(--brand-primary)] dark:text-white truncate">
            {name}
          </span>
        </Link>

        {/* Zone 2: Clean Multi-Page Navigation (Home, About, Learning, Portfolio, Insights, Contact) */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-7 text-[13px] font-medium"
        >
          <NavLink to="/" end className={getNavLinkClass}>
            Home
          </NavLink>
          <NavLink to="/about" className={getNavLinkClass}>
            About
          </NavLink>

          {/* Learning Hub + Sub-routes Dropdown */}
          <div
            ref={dropdownRef}
            className="relative"
            onMouseEnter={() => setHoverOpen(true)}
            onMouseLeave={() => setHoverOpen(false)}
          >
            <div className="inline-flex items-center gap-1">
              <NavLink
                to="/learning"
                className={() => getNavLinkClass({ isActive: isLearningActive })}
              >
                Learning
              </NavLink>
              <button
                type="button"
                onClick={() => {
                  if (pinnedOpen) {
                    closeLearning();
                  } else {
                    setPinnedOpen(true);
                  }
                }}
                aria-expanded={learningOpen}
                aria-haspopup="true"
                aria-label="Toggle Learning submenu"
                className="p-1 text-[#64748B] dark:text-slate-300 hover:text-[var(--brand-primary)] dark:hover:text-white transition-colors"
              >
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    learningOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {learningOpen && (
              <div className="absolute left-0 top-full pt-2 w-72 z-50">
                <div className="rounded-lg bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 shadow-lg p-2 space-y-0.5">
                  {LEARNING_ITEMS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={closeLearning}
                      className={`block px-3 py-2.5 rounded-md transition-colors ${
                        location.pathname === item.to
                          ? 'bg-[var(--surface-soft)] dark:bg-[#102747] text-[var(--brand-accent)]'
                          : 'hover:bg-[var(--surface-soft)] dark:hover:bg-[#102747] text-[var(--brand-primary)] dark:text-slate-100'
                      }`}
                    >
                      <div className="text-xs font-semibold">{item.label}</div>
                      <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                        {item.desc}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <NavLink to="/portfolio" className={getNavLinkClass}>
            Portfolio
          </NavLink>

          <NavLink
            to="/insights"
            className={() => getNavLinkClass({ isActive: isInsightsActive })}
          >
            Insights
          </NavLink>

          {navCustomPages.map((page) => (
            <NavLink
              key={page.id}
              to={`/page/${page.id}`}
              className={getNavLinkClass}
            >
              {page.navLabel || page.title}
            </NavLink>
          ))}
        </nav>

        {/* Zone 3: Contact Primary CTA + Light/Dark Toggle + Owner Utility */}
        <div className="flex items-center gap-2 shrink-0">
          {isOwner && (
            <Link
              to="/admin/dashboard"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-md border border-[var(--brand-accent)]/40 bg-[var(--brand-accent)]/10 text-[var(--brand-accent)] hover:bg-[var(--brand-accent)] hover:text-white transition-colors text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <LayoutDashboard className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Admin</span>
            </Link>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Light mode' : 'Dark mode'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-[#E8EDF4] dark:border-slate-800 text-[#64748B] dark:text-slate-300 hover:text-[var(--brand-primary)] dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-700 transition-colors shrink-0"
          >
            {isDark ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <Link
            to="/contact"
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 min-h-[38px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity whitespace-nowrap shrink-0"
          >
            Contact
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-md border border-[#E8EDF4] dark:border-slate-800 text-[var(--brand-primary)] dark:text-slate-200"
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
          className="lg:hidden border-t border-[#E8EDF4] dark:border-slate-800 bg-white dark:bg-[#071021] px-5 py-4 space-y-1 max-h-[82vh] overflow-y-auto"
        >
          <Link to="/" className="block py-2.5 text-sm font-medium text-[var(--brand-primary)] dark:text-slate-200">
            Home
          </Link>
          <Link to="/about" className="block py-2.5 text-sm font-medium text-[var(--brand-primary)] dark:text-slate-200">
            About
          </Link>
          <Link to="/portfolio" className="block py-2.5 text-sm font-medium text-[var(--brand-primary)] dark:text-slate-200">
            Portfolio
          </Link>
          <Link to="/insights" className="block py-2.5 text-sm font-medium text-[var(--brand-primary)] dark:text-slate-200">
            Insights
          </Link>

          <div className="pt-2 pb-1 border-t border-[#E8EDF4] dark:border-slate-800">
            <div className="text-[11px] font-mono text-[#64748B] dark:text-slate-400 py-1">
              Learning &amp; Study Hubs
            </div>
            {LEARNING_ITEMS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="block py-2 pl-2 text-sm text-[var(--brand-primary)] dark:text-slate-300"
              >
                {item.label}
              </Link>
            ))}
          </div>

          {navCustomPages.map((page) => (
            <Link
              key={page.id}
              to={`/page/${page.id}`}
              className="block py-2 text-sm font-medium text-[var(--brand-accent)]"
            >
              {page.navLabel || page.title}
            </Link>
          ))}

          <div className="pt-3 border-t border-[#E8EDF4] dark:border-slate-800 grid grid-cols-1 gap-2.5">
            {isOwner && (
              <Link
                to="/admin/dashboard"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-semibold text-[var(--brand-accent)] border border-[var(--brand-accent)]/40 bg-[var(--brand-accent)]/10 rounded-md"
              >
                <LayoutDashboard className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Admin Dashboard</span>
              </Link>
            )}
            <Link
              to="/contact"
              className="inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md"
            >
              Contact
            </Link>
          </div>
        </motion.div>
      )}
    </motion.header>
  );
}
