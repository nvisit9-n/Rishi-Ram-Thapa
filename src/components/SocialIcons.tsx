import { Mail, Youtube, Linkedin, Github } from 'lucide-react';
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
  const baseBtnClass =
    variant === 'dark'
      ? 'inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/15 text-slate-200 hover:text-white hover:border-white/40 hover:bg-white/10 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-white'
      : 'inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E8EDF4] dark:border-slate-800 bg-white dark:bg-[#0B1933] text-[var(--brand-primary)] dark:text-slate-200 hover:text-[var(--brand-accent)] dark:hover:text-blue-400 hover:border-[var(--brand-accent)]/50 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)]';

  const inertIconClass =
    variant === 'dark'
      ? 'inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/10 text-slate-400/50 cursor-default'
      : 'inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E8EDF4]/70 dark:border-slate-800/70 bg-white/60 dark:bg-[#0B1933]/60 text-slate-400/70 dark:text-slate-500/60 cursor-default';

  const items = [
    {
      key: 'behance',
      label: 'Behance',
      href: socials.behance,
      icon: (
        <span className="text-xs font-extrabold tracking-tight" aria-hidden="true">
          Bē
        </span>
      ),
    },
    {
      key: 'youtube',
      label: 'YouTube',
      href: socials.youtube,
      icon: <Youtube className="w-4 h-4" aria-hidden="true" />,
    },
    {
      key: 'linkedin',
      label: 'LinkedIn',
      href: socials.linkedin,
      icon: <Linkedin className="w-4 h-4" aria-hidden="true" />,
    },
    {
      key: 'github',
      label: 'GitHub',
      href: socials.github,
      icon: <Github className="w-4 h-4" aria-hidden="true" />,
    },
    {
      key: 'email',
      label: 'Email',
      href: socials.email ? `mailto:${socials.email}` : '',
      icon: <Mail className="w-4 h-4" aria-hidden="true" />,
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {items.map((item) =>
        item.href ? (
          <a
            key={item.key}
            href={item.href}
            target={item.key === 'email' ? undefined : '_blank'}
            rel={item.key === 'email' ? undefined : 'noopener noreferrer'}
            aria-label={item.label}
            title={item.label}
            className={baseBtnClass}
          >
            {item.icon}
          </a>
        ) : isOwner ? (
          <button
            key={item.key}
            type="button"
            onClick={onConfigureSocials}
            aria-label={`Configure ${item.label} link`}
            title={`${item.label} (Click to set link)`}
            className={baseBtnClass}
          >
            {item.icon}
          </button>
        ) : (
          <span
            key={item.key}
            aria-label={`${item.label} not linked yet`}
            title={`${item.label} link not published yet`}
            className={inertIconClass}
          >
            {item.icon}
          </span>
        )
      )}
    </div>
  );
}
