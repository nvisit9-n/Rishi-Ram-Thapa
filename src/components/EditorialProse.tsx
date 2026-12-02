import { Fragment } from 'react';

interface EditorialProseProps {
  content: string;
  className?: string;
}

export function EditorialProse({ content, className = '' }: EditorialProseProps) {
  const blocks = content
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className={`space-y-5 max-w-[70ch] text-[15.5px] sm:text-base leading-[1.75] text-[#252B36] dark:text-slate-200 ${className}`}>
      {blocks.map((block, index) => {
        if (block.startsWith('### ')) {
          return (
            <h3
              key={index}
              className="pt-3 text-lg sm:text-xl font-bold text-[var(--brand-primary)] dark:text-white tracking-tight"
            >
              {block.slice(4).trim()}
            </h3>
          );
        }

        if (block.startsWith('## ')) {
          return (
            <h2
              key={index}
              className="pt-4 text-xl sm:text-2xl font-bold text-[var(--brand-primary)] dark:text-white tracking-tight"
            >
              {block.slice(3).trim()}
            </h2>
          );
        }

        const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
        const isBulletList = lines.length > 0 && lines.every((l) => l.startsWith('- ') || l.startsWith('• '));
        if (isBulletList) {
          return (
            <ul key={index} className="space-y-2.5 pl-5 list-disc marker:text-[var(--brand-accent)]">
              {lines.map((line, i) => {
                const raw = line.replace(/^[-•]\s+/, '');
                const colonIdx = raw.indexOf(':');
                if (colonIdx > 0 && colonIdx < 48) {
                  return (
                    <li key={i} className="pl-1">
                      <span className="font-semibold text-[var(--brand-primary)] dark:text-white">
                        {raw.slice(0, colonIdx)}:
                      </span>
                      {raw.slice(colonIdx + 1)}
                    </li>
                  );
                }
                return (
                  <li key={i} className="pl-1">
                    {raw}
                  </li>
                );
              })}
            </ul>
          );
        }

        const isNumberedList = lines.length > 0 && lines.every((l) => /^\d+\.\s+/.test(l));
        if (isNumberedList) {
          return (
            <ol key={index} className="space-y-2.5 pl-5 list-decimal marker:font-semibold marker:text-[var(--brand-accent)]">
              {lines.map((line, i) => (
                <li key={i} className="pl-1">
                  {line.replace(/^\d+\.\s+/, '')}
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={index}>
            {lines.map((line, i) => (
              <Fragment key={i}>
                {i > 0 && <br />}
                {line}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
