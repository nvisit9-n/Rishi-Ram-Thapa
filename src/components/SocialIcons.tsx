import { Link } from 'react-router-dom';
import { Github, Linkedin, Mail, Youtube } from 'lucide-react';
import { SocialLinks } from '../data/siteData';

interface SocialIconsProps {
  socials: SocialLinks;
  variant?: 'light' | 'dark';
  isOwner?: boolean;
  onConfigureSocials: () => void;
}

export function SocialIcons({
  socials,
  variant = 'light',
  isOwner = false,
  onConfigureSocials,
}: SocialIconsProps) {
  const activeBtnClass =
    variant === 'dark'
      ? 'inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/35 bg-white/10 text-white shadow-xs hover:bg-[var(--brand-accent)] hover:border-[var(--brand-accent)] hover:text-white hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-white'
      : 'inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-[#102344] text-[#102747] dark:text-white shadow-[0_1px_2px_rgba(16,39,71,0.06)] hover:bg-[var(--brand-accent)] hover:text-white hover:border-[var(--brand-accent)] dark:hover:bg-[var(--brand-accent)] dark:hover:border-[var(--brand-accent)] hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]';

  const ownerSetupClass =
    variant === 'dark'
      ? 'inline-flex items-center justify-center w-10 h-10 rounded-lg border border-dashed border-white/30 text-slate-200 hover:text-white hover:border-white/70 hover:-translate-y-0.5 transition-all duration-200'
      : 'inline-flex items-center justify-center w-10 h-10 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 text-[#475569] dark:text-slate-300 hover:text-[var(--brand-accent)] hover:border-[var(--brand-accent)] hover:-translate-y-0.5 transition-all duration-200';

  const normalizeExternalHref = (rawUrl: string): string => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    return `https://${trimmed}`;
  };

  const items = [
    {
      key: 'behance',
      label: 'Behance Portfolio',
      href: normalizeExternalHref(socials.behance),
      icon: (
        <span className="text-[13.5px] font-black tracking-tight leading-none" aria-hidden="true">
          Bē
        </span>
      ),
    },
    {
      key: 'youtube',
      label: 'YouTube Channel',
      href: normalizeExternalHref(socials.youtube),
      icon: <Youtube className="w-[18px] h-[18px]" strokeWidth={2} aria-hidden="true" />,
    },
    {
      key: 'linkedin',
      label: 'LinkedIn Profile',
      href: normalizeExternalHref(socials.linkedin),
      icon: <Linkedin className="w-[17px] h-[17px]" strokeWidth={2} aria-hidden="true" />,
    },
    {
      key: 'github',
      label: 'GitHub Profile',
      href: normalizeExternalHref(socials.github),
      icon: <Github className="w-[17px] h-[17px]" strokeWidth={2} aria-hidden="true" />,
    },
  ];

  const emailHref = socials.email.trim() ? `mailto:${socials.email.trim()}` : '';

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {items.map((item) => {
        if (item.href) {
          return (
            <a
              key={item.key}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={item.label}
              title={item.label}
              className={activeBtnClass}
            >
              {item.icon}
            </a>
          );
        }
        if (isOwner) {
          return (
            <button
              key={item.key}
              type="button"
              onClick={onConfigureSocials}
              aria-label={`Add ${item.label}`}
              title={`Add ${item.label} in Admin Settings`}
              className={ownerSetupClass}
            >
              {item.icon}
            </button>
          );
        }
        return null;
      })}

      {/* Email always opens direct mailto when set, or /contact page so every visible social icon works */}
      {emailHref ? (
        <a
          href={emailHref}
          aria-label="Send Email"
          title="Send Email"
          className={activeBtnClass}
        >
          <Mail className="w-[17px] h-[17px]" aria-hidden="true" />
        </a>
      ) : (
        <Link
          to="/contact"
          aria-label="Contact Page"
          title="Contact Rishi Ram Thapa"
          className={activeBtnClass}
        >
          <Mail className="w-[17px] h-[17px]" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
