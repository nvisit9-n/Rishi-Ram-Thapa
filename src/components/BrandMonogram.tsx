interface BrandMonogramProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BrandMonogram({ size = 'sm', className = '' }: BrandMonogramProps) {
  const sizeClass =
    size === 'lg' ? 'w-10 h-10' : size === 'md' ? 'w-8 h-8' : 'w-7 h-7';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`${sizeClass} shrink-0 rounded-md transition-transform duration-200 ${className}`}
    >
      <rect width="64" height="64" rx="14" className="fill-[#102747] dark:fill-[#1769E8]" />
      <path
        d="M15 44V20H26.5C31.2 20 34.2 22.8 34.2 27.1C34.2 30.6 32.1 33.1 28.6 33.9L34.8 44H28.9L23.4 34.5H20.2V44H15ZM20.2 29.8H26C28.1 29.8 29.1 28.8 29.1 27.1C29.1 25.4 28.1 24.5 26 24.5H20.2V29.8Z"
        fill="#FFFFFF"
      />
      <path d="M35.5 24.6V20H50.5V24.6H45.6V44H40.4V24.6H35.5Z" fill="#FFFFFF" />
      <rect
        x="35.5"
        y="40.2"
        width="3.8"
        height="3.8"
        rx="0.8"
        className="fill-[#1769E8] dark:fill-[#102747]"
      />
    </svg>
  );
}
