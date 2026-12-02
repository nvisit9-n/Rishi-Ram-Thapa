import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Pencil, Trash2, User } from 'lucide-react';
import { motion } from 'motion/react';
import { HeadingScaleOption, SocialLinks } from '../data/siteData';
import { CORPORATE_EASE } from './MotionPrimitives';
import { SocialIcons } from './SocialIcons';

interface HeroSectionProps {
  name: string;
  heroBadge: string;
  heroIntro: string;
  portraitDataUrl: string | null;
  isPortraitLoading?: boolean;
  socials: SocialLinks;
  headingScale: HeadingScaleOption;
  isOwner: boolean;
  onOpenPortraitEditor: () => void;
  onDeletePortrait?: () => void;
  onConfigureSocials: () => void;
}

export function HeroSection({
  name,
  heroBadge,
  heroIntro,
  portraitDataUrl,
  isPortraitLoading = false,
  socials,
  headingScale,
  isOwner,
  onOpenPortraitEditor,
  onDeletePortrait,
  onConfigureSocials,
}: HeroSectionProps) {
  const portraitImgRef = useRef<HTMLImageElement | null>(null);
  const [loadedPortraitSrc, setLoadedPortraitSrc] = useState<string | null>(null);
  const [confirmDeletePortrait, setConfirmDeletePortrait] = useState(false);
  const isPortraitLoaded = Boolean(portraitDataUrl && loadedPortraitSrc === portraitDataUrl);

  useEffect(() => {
    const el = portraitImgRef.current;
    if (portraitDataUrl && el && el.complete && el.naturalWidth > 0) {
      setLoadedPortraitSrc(portraitDataUrl);
    }
    setConfirmDeletePortrait(false);
  }, [portraitDataUrl]);

  const headlineClass =
    headingScale === 'compact'
      ? 'text-[clamp(2.1rem,3.6vw,3.15rem)]'
      : headingScale === 'editorial'
      ? 'text-[clamp(2.65rem,5vw,4.25rem)]'
      : 'text-[clamp(2.4rem,4.3vw,3.75rem)]';

  return (
    <section
      id="home"
      className="max-w-7xl mx-auto px-5 sm:px-8 pt-14 pb-12 lg:pt-20 lg:pb-16"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-12 lg:gap-16">
        {/* Left Column: Immediate Crisp Entrance */}
        <div className="lg:col-span-7 flex flex-col justify-between py-2">
          <div className="space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: CORPORATE_EASE }}
              className="flex items-center gap-3 text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400"
            >
              <span className="w-6 h-px bg-[var(--brand-accent)]" aria-hidden="true" />
              <span>{heroBadge}</span>
            </motion.div>

            <h1
              className={`${headlineClass} font-extrabold leading-[1.06] text-[var(--brand-primary)] dark:text-white`}
            >
              <motion.span
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, delay: 0.04, ease: CORPORATE_EASE }}
                className="block"
              >
                Designing Ideas.
              </motion.span>
              <span className="block">
                <motion.span
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.08, ease: CORPORATE_EASE }}
                  className="inline-block text-[var(--brand-accent)]"
                >
                  Learning
                </motion.span>{' '}
                <motion.span
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.12, ease: CORPORATE_EASE }}
                  className="inline-block"
                >
                  Every Day.
                </motion.span>
              </span>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.14, ease: CORPORATE_EASE }}
              className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl"
            >
              {heroIntro}
            </motion.p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <motion.a
                href="#portfolio"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: 0.18, ease: CORPORATE_EASE }}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 hover:-translate-y-0.5 active:translate-y-0 rounded-md transition-all duration-200 whitespace-nowrap shrink-0"
              >
                <span>Explore My Work</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </motion.a>

              <motion.a
                href="#about"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: 0.22, ease: CORPORATE_EASE }}
                className="inline-flex items-center justify-center px-6 py-3 min-h-[44px] text-sm font-semibold text-[var(--brand-primary)] dark:text-slate-100 bg-white dark:bg-[#0B1933] border border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 hover:-translate-y-0.5 active:translate-y-0 rounded-md transition-all duration-200 whitespace-nowrap shrink-0"
              >
                About Me
              </motion.a>
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.24, ease: CORPORATE_EASE }}
            className="mt-10 pt-6 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4"
          >
            <SocialIcons
              socials={socials}
              isOwner={isOwner}
              onConfigureSocials={onConfigureSocials}
            />
            <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
              Kathmandu · Visual Communication &amp; Civic Study
            </span>
          </motion.div>
        </div>

        {/* Right Column: Instant Profile Frame + Single Smooth First-View Portrait Reveal */}
        <div className="lg:col-span-5">
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="relative h-full min-h-[380px] lg:min-h-[460px] bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 overflow-hidden p-7 sm:p-9 flex flex-col justify-between group"
          >
            {/* Precision Architectural Grid (plays once on initial view) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 460 500"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              <motion.circle
                cx="230"
                cy="215"
                r="148"
                fill="var(--brand-accent)"
                initial={{ fillOpacity: 0 }}
                animate={{ fillOpacity: 0.08 }}
                transition={{ duration: 0.55, delay: 0.1, ease: CORPORATE_EASE }}
              />
              <motion.circle
                cx="230"
                cy="215"
                r="176"
                fill="none"
                stroke="var(--brand-accent)"
                strokeOpacity="0.18"
                strokeWidth="1"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.55, delay: 0.14, ease: CORPORATE_EASE }}
                style={{ transformOrigin: '230px 215px' }}
              />
              <line
                x1="230"
                y1="20"
                x2="230"
                y2="480"
                stroke="currentColor"
                strokeOpacity="0.04"
                strokeWidth="1"
              />
              <line
                x1="20"
                y1="215"
                x2="440"
                y2="215"
                stroke="currentColor"
                strokeOpacity="0.04"
                strokeWidth="1"
              />
              <motion.rect
                x="36"
                y="36"
                width="10"
                height="10"
                fill="var(--brand-accent)"
                fillOpacity="0.65"
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.4, delay: 0.18, ease: CORPORATE_EASE }}
              />
              <motion.path
                d="M0 415 L72 364 L126 390 L198 328 L266 374 L334 320 L402 366 L460 338 L460 500 L0 500 Z"
                className="fill-[#0B1933]/[0.04] dark:fill-white/[0.04]"
                initial={{ y: 12, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.55, delay: 0.22, ease: CORPORATE_EASE }}
              />
              <motion.path
                d="M0 442 L88 396 L156 418 L232 368 L308 404 L388 360 L460 398 L460 500 L0 500 Z"
                fill="var(--brand-accent)"
                fillOpacity="0.07"
                initial={{ y: 16, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.28, ease: CORPORATE_EASE }}
              />
            </svg>

            {/* Subtle Top Index */}
            <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-slate-400 dark:text-slate-500">
              <span>PORTRAIT // 01</span>
              {isOwner && (
                <button
                  type="button"
                  onClick={onOpenPortraitEditor}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity duration-200 text-[11px] font-sans font-medium text-[var(--brand-accent)] hover:underline"
                >
                  {portraitDataUrl ? 'Zoom / Edit Photo' : 'Upload & Zoom Photo'}
                </button>
              )}
            </div>

            {/* Central Portrait Mat (animates once on first view, calm afterwards) */}
            <div className="relative z-10 my-auto flex items-center justify-center py-4">
              <div className="relative flex items-center justify-center">
                {/* Architectural orbit ring — fast one-time initial settle */}
                <motion.svg
                  aria-hidden="true"
                  viewBox="0 0 280 280"
                  initial={{ opacity: 0, scale: 0.92, rotate: -16 }}
                  animate={{ opacity: 1, scale: 1, rotate: 0 }}
                  transition={{ duration: 0.45, ease: CORPORATE_EASE }}
                  className="absolute w-60 h-60 sm:w-[272px] sm:h-[272px] pointer-events-none text-[var(--brand-accent)]"
                >
                  <circle
                    cx="140"
                    cy="140"
                    r="132"
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.28"
                    strokeWidth="1"
                    strokeDasharray="4 7"
                  />
                  <circle cx="140" cy="8" r="2.5" fill="currentColor" fillOpacity="0.7" />
                  <circle cx="272" cy="140" r="2" fill="currentColor" fillOpacity="0.45" />
                </motion.svg>

                {portraitDataUrl ? (
                  isOwner ? (
                    <motion.button
                      type="button"
                      onClick={onOpenPortraitEditor}
                      title="Click to zoom, crop, or change photo"
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      whileHover={{ scale: 1.025 }}
                      whileTap={{ scale: 0.99 }}
                      transition={{ duration: 0.36, ease: CORPORATE_EASE }}
                      className="w-52 h-52 sm:w-60 sm:h-60 rounded-full overflow-hidden border-[5px] border-white dark:border-[#060E1F] shadow-md bg-white cursor-pointer hover:border-[var(--brand-accent)] transition-colors"
                    >
                      <img
                        ref={portraitImgRef}
                        src={portraitDataUrl}
                        alt={`${name} portrait`}
                        loading="eager"
                        decoding="sync"
                        fetchPriority="high"
                        onLoad={() => setLoadedPortraitSrc(portraitDataUrl)}
                        className={`w-full h-full object-cover ${
                          portraitDataUrl.startsWith('data:') || isPortraitLoaded
                            ? 'opacity-100'
                            : 'opacity-0 transition-opacity duration-200'
                        }`}
                      />
                    </motion.button>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      whileHover={{ scale: 1.025 }}
                      transition={{ duration: 0.36, ease: CORPORATE_EASE }}
                      className="w-52 h-52 sm:w-60 sm:h-60 rounded-full overflow-hidden border-[5px] border-white dark:border-[#060E1F] shadow-md bg-white"
                    >
                      <img
                        ref={portraitImgRef}
                        src={portraitDataUrl}
                        alt={`${name} portrait`}
                        loading="eager"
                        decoding="sync"
                        fetchPriority="high"
                        onLoad={() => setLoadedPortraitSrc(portraitDataUrl)}
                        className={`w-full h-full object-cover ${
                          portraitDataUrl.startsWith('data:') || isPortraitLoaded
                            ? 'opacity-100'
                            : 'opacity-0 transition-opacity duration-200'
                        }`}
                      />
                    </motion.div>
                  )
                ) : isPortraitLoading ? (
                  <div
                    aria-label="Loading profile portrait"
                    className="w-52 h-52 sm:w-60 sm:h-60 rounded-full border-[5px] border-white dark:border-[#060E1F] shadow-md bg-slate-200/80 dark:bg-slate-800/80 animate-pulse"
                  />
                ) : isOwner ? (
                  <motion.button
                    type="button"
                    onClick={onOpenPortraitEditor}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    whileHover={{ scale: 1.025 }}
                    whileTap={{ scale: 0.99 }}
                    transition={{ duration: 0.36, ease: CORPORATE_EASE }}
                    className="w-52 h-52 sm:w-60 sm:h-60 rounded-full border border-slate-300/80 dark:border-slate-700 bg-white/95 dark:bg-[#060E1F]/95 shadow-sm flex flex-col items-center justify-center text-center p-6 hover:border-[var(--brand-accent)] transition-colors duration-200 cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-[var(--brand-accent)]/10 text-[var(--brand-accent)] flex items-center justify-center mb-3">
                      <User className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <span className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
                      {name}
                    </span>
                    <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Portrait Placeholder · Click to upload
                    </span>
                  </motion.button>
                ) : (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    whileHover={{ scale: 1.025 }}
                    transition={{ duration: 0.36, ease: CORPORATE_EASE }}
                    className="w-52 h-52 sm:w-60 sm:h-60 rounded-full border border-slate-300/80 dark:border-slate-700 bg-white/95 dark:bg-[#060E1F]/95 shadow-sm flex flex-col items-center justify-center text-center p-6"
                  >
                    <div className="w-12 h-12 rounded-full bg-[var(--brand-accent)]/10 text-[var(--brand-accent)] flex items-center justify-center mb-3">
                      <User className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <span className="text-xs font-semibold text-[var(--brand-primary)] dark:text-white">
                      {name}
                    </span>
                    <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Graphic Designer &amp; Researcher
                    </span>
                  </motion.div>
                )}
              </div>

              {isOwner && portraitDataUrl && onDeletePortrait && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 relative z-10">
                  <button
                    type="button"
                    onClick={onOpenPortraitEditor}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--brand-primary)] dark:text-slate-200 bg-white/90 dark:bg-[#060E1F]/90 border border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md transition-colors"
                  >
                    <Pencil className="w-3 h-3 text-[var(--brand-accent)]" aria-hidden="true" />
                    <span>Edit Photo</span>
                  </button>
                  {confirmDeletePortrait ? (
                    <div className="inline-flex items-center gap-1 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-md px-2 py-1">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeletePortrait(false);
                          onDeletePortrait();
                        }}
                        className="text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:underline px-1"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePortrait(false)}
                        className="text-[11px] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white px-1"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePortrait(true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-white/90 dark:bg-[#060E1F]/90 border border-slate-200 dark:border-slate-700 hover:border-rose-400 rounded-md transition-colors"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>Delete Photo</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Handwritten Signature Draw Reveal */}
            <div className="relative z-10 flex items-end justify-between gap-4 pt-3 border-t border-slate-200/70 dark:border-slate-800/80">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Personal Monograph
              </span>

              <div className="text-right">
                <svg
                  viewBox="0 0 220 44"
                  className="w-36 h-8 text-[var(--brand-primary)] dark:text-white"
                  role="img"
                  aria-label={`Signature: ${name}`}
                >
                  <motion.path
                    d="M12 32 C16 12, 24 8, 28 22 C30 30, 20 26, 34 20 C44 16, 48 32, 56 24 C62 18, 66 30, 74 22 C80 16, 88 10, 92 24 C95 32, 102 18, 110 24 C116 28, 122 16, 128 26 C134 32, 144 14, 152 22 C158 28, 166 16, 174 24 C182 30, 192 18, 208 22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.45, delay: 0.12, ease: CORPORATE_EASE }}
                  />
                  <motion.path
                    d="M14 38 Q 112 33 204 37"
                    fill="none"
                    stroke="var(--brand-accent)"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    strokeOpacity="0.85"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 0.85 }}
                    transition={{ duration: 0.25, delay: 0.35, ease: CORPORATE_EASE }}
                  />
                </svg>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 -mt-0.5">
                  {name}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
