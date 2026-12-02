import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { motion } from 'motion/react';
import { CORPORATE_EASE } from './MotionPrimitives';

interface ResilientImageProps {
  src: string;
  alt: string;
  title?: string;
  className?: string;
  priority?: boolean;
  revealOnView?: boolean;
}

export function ResilientImage({
  src,
  alt,
  title,
  className = '',
  priority = false,
  revealOnView = true,
}: ResilientImageProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-[var(--surface-soft)] dark:bg-[#0F1E3A] border border-[#E8EDF4] dark:border-slate-800 text-[#64748B] dark:text-slate-400 p-6 text-center ${className}`}
      >
        <ImageOff className="w-6 h-6 mb-2 opacity-60" aria-hidden="true" />
        <span className="text-xs font-medium max-w-xs">{title || alt}</span>
      </div>
    );
  }

  if (!revealOnView) {
    return (
      <img
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className={className}
      />
    );
  }

  return (
    <motion.img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      initial={{ opacity: 0, clipPath: 'inset(4% 0% 0% 0%)' }}
      whileInView={{ opacity: 1, clipPath: 'inset(0% 0% 0% 0%)' }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.6, ease: CORPORATE_EASE }}
      className={className}
    />
  );
}
