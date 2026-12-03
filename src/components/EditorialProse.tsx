import { Fragment, ReactNode } from 'react';

interface EditorialProseProps {
  content: string;
  className?: string;
}

function renderInlineFormatting(text: string): ReactNode {
  // Support **bold** and `inline code` safely without raw HTML injection
  const segments = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return segments.map((seg, i) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong
          key={i}
          className="font-semibold text-[var(--brand-primary)] dark:text-white"
        >
          {seg.slice(2, -2)}
        </strong>
      );
    }
    if (seg.startsWith('`') && seg.endsWith('`') && seg.length > 2) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-700 font-mono text-[0.875em] text-[var(--brand-primary)] dark:text-blue-300"
        >
          {seg.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={i}>{seg}</Fragment>;
  });
}

function parseMarkdownTable(lines: string[]): { headers: string[]; rows: string[][] } | null {
  if (lines.length < 2) return null;
  if (!lines.every((l) => l.includes('|'))) return null;

  const splitRow = (line: string) =>
    line
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim());

  const headers = splitRow(lines[0]);
  const separator = splitRow(lines[1]);
  const isDivider = separator.every((cell) => /^:?-{2,}:?$/.test(cell));
  if (!isDivider || headers.length === 0) return null;

  const rows = lines.slice(2).map(splitRow);
  return { headers, rows };
}

export function EditorialProse({ content, className = '' }: EditorialProseProps) {
  const blocks = content
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div
      className={`space-y-5 max-w-[70ch] text-[15.5px] sm:text-base leading-[1.8] text-[#17243A]/90 dark:text-slate-200 break-words ${className}`}
    >
      {blocks.map((block, index) => {
        if (block.startsWith('#### ')) {
          return (
            <h4
              key={index}
              className="pt-2 text-base sm:text-lg font-bold text-[var(--brand-primary)] dark:text-white tracking-tight leading-snug"
            >
              {renderInlineFormatting(block.slice(5).trim())}
            </h4>
          );
        }

        if (block.startsWith('### ')) {
          return (
            <h3
              key={index}
              className="pt-3 text-lg sm:text-xl font-bold text-[var(--brand-primary)] dark:text-white tracking-tight leading-snug"
            >
              {renderInlineFormatting(block.slice(4).trim())}
            </h3>
          );
        }

        if (block.startsWith('## ')) {
          return (
            <h2
              key={index}
              className="pt-4 text-xl sm:text-2xl font-bold text-[var(--brand-primary)] dark:text-white tracking-tight leading-snug"
            >
              {renderInlineFormatting(block.slice(3).trim())}
            </h2>
          );
        }

        const lines = block
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);

        // Responsive academic / financial table support
        const tableData = parseMarkdownTable(lines);
        if (tableData) {
          return (
            <div
              key={index}
              className="overflow-x-auto rounded-lg border border-[#E8EDF4] dark:border-slate-800 bg-white dark:bg-[#071021]"
            >
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[var(--surface-soft)] dark:bg-[#0B1933] border-b border-[#E8EDF4] dark:border-slate-800">
                    {tableData.headers.map((header, hIdx) => (
                      <th
                        key={hIdx}
                        className="px-4 py-3 font-bold text-[var(--brand-primary)] dark:text-white whitespace-nowrap"
                      >
                        {renderInlineFormatting(header)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EDF4] dark:divide-slate-800">
                  {tableData.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-[var(--surface-soft)]/60 dark:hover:bg-white/[0.02]">
                      {tableData.headers.map((_, cIdx) => (
                        <td
                          key={cIdx}
                          className="px-4 py-3 text-[#17243A]/90 dark:text-slate-300 tabular-nums align-top"
                        >
                          {renderInlineFormatting(row[cIdx] || '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        // Legal / editorial callout quote block (clean hairline border, no thick left bar)
        const isQuote = lines.length > 0 && lines.every((l) => l.startsWith('> '));
        if (isQuote) {
          return (
            <blockquote
              key={index}
              className="p-4 sm:p-5 rounded-lg bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 text-sm sm:text-[15px] text-[#17243A]/90 dark:text-slate-200 leading-relaxed space-y-2"
            >
              {lines.map((line, qIdx) => (
                <p key={qIdx}>{renderInlineFormatting(line.replace(/^>\s+/, ''))}</p>
              ))}
            </blockquote>
          );
        }

        const isBulletList =
          lines.length > 0 && lines.every((l) => l.startsWith('- ') || l.startsWith('• '));
        if (isBulletList) {
          return (
            <ul
              key={index}
              className="space-y-2.5 pl-5 list-disc marker:text-[var(--brand-accent)]"
            >
              {lines.map((line, i) => {
                const raw = line.replace(/^[-•]\s+/, '');
                const colonIdx = raw.indexOf(':');
                if (colonIdx > 0 && colonIdx < 56) {
                  return (
                    <li key={i} className="pl-1">
                      <span className="font-semibold text-[var(--brand-primary)] dark:text-white">
                        {renderInlineFormatting(raw.slice(0, colonIdx))}:
                      </span>
                      {renderInlineFormatting(raw.slice(colonIdx + 1))}
                    </li>
                  );
                }
                return (
                  <li key={i} className="pl-1">
                    {renderInlineFormatting(raw)}
                  </li>
                );
              })}
            </ul>
          );
        }

        const isNumberedList =
          lines.length > 0 && lines.every((l) => /^\d+\.\s+/.test(l));
        if (isNumberedList) {
          return (
            <ol
              key={index}
              className="space-y-2.5 pl-5 list-decimal marker:font-semibold marker:text-[var(--brand-accent)] tabular-nums"
            >
              {lines.map((line, i) => (
                <li key={i} className="pl-1">
                  {renderInlineFormatting(line.replace(/^\d+\.\s+/, ''))}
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
                {renderInlineFormatting(line)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
