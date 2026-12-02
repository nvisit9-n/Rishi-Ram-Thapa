import { useEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';

interface ResilientImageProps {
  src: string;
  alt: string;
  title?: string;
  fallbackLabel?: string;
  className?: string;
  priority?: boolean;
  revealOnView?: boolean;
  naturalAspect?: boolean;
}

export function ResilientImage({
  src,
  alt,
  title,
  fallbackLabel,
  className = '',
  priority = false,
  revealOnView = true,
  naturalAspect = false,
}: ResilientImageProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [errorSrc, setErrorSrc] = useState<string | null>(null);

  const isLoaded = src.startsWith('data:') || loadedSrc === src;
  const hasError = errorSrc === src;

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoadedSrc(src);
    }
  }, [src]);

  if (hasError || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-[var(--surface-soft)] dark:bg-[#0F1E3A] border border-[#E8EDF4] dark:border-slate-800 text-[#64748B] dark:text-slate-400 p-6 text-center ${
          naturalAspect ? 'min-h-[240px] w-full' : ''
        } ${className}`}
      >
        <ImageOff className="w-6 h-6 mb-2 opacity-60" aria-hidden="true" />
        <span className="text-xs font-medium max-w-xs">{fallbackLabel || title || alt}</span>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden ${
        naturalAspect ? 'flex items-center justify-center min-h-[220px]' : 'h-full bg-slate-100 dark:bg-slate-900'
      }`}
    >
      {!isLoaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-slate-200/70 dark:bg-slate-800/70 animate-pulse"
        />
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        onLoad={() => setLoadedSrc(src)}
        onError={() => setErrorSrc(src)}
        className={`${className} ${
          revealOnView ? 'transition-[opacity,transform] duration-200 ease-out' : 'transition-opacity duration-150 ease-out'
        } ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}
