import { Fragment, type ReactNode } from 'react';

interface MarkdownRendererProps {
  content: string;
}

type TableAlignment = 'left' | 'center' | 'right';

const SAFE_URL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:']);

function sanitizeHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (!SAFE_URL_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

function splitTrailingUrlPunctuation(rawUrl: string): { url: string; trailing: string } {
  let url = rawUrl;
  let trailing = '';
  while (url.length > 0 && /[.,;:!?)]$/.test(url)) {
    const last = url[url.length - 1];
    if (last === ')') {
      const openCount = (url.match(/\(/g) ?? []).length;
      const closeCount = (url.match(/\)/g) ?? []).length;
      if (closeCount <= openCount) break;
    }
    trailing = last + trailing;
    url = url.slice(0, -1);
  }
  return { url, trailing };
}

/**
 * Safe pure-React inline Markdown parser.
 * Never renders raw HTML or executes embedded content.
 */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let remaining = text;
  let idx = 0;

  const pattern =
    /\\([\\`*_{}[\]()#+\-.!~|])|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*\*\*([^*]+)\*\*\*|___([^_]+)___|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|\*([^*]+)\*|(?<!\w)_([^_]+)_(?!\w)|(https?:\/\/[^\s<>]+)/;

  while (remaining.length > 0) {
    const match = pattern.exec(remaining);
    if (!match || match.index === undefined) {
      nodes.push(<Fragment key={`${keyPrefix}-t-${idx++}`}>{remaining}</Fragment>);
      break;
    }

    if (match.index > 0) {
      nodes.push(
        <Fragment key={`${keyPrefix}-t-${idx++}`}>
          {remaining.slice(0, match.index)}
        </Fragment>
      );
    }

    const key = `${keyPrefix}-m-${idx++}`;

    if (match[1] !== undefined) {
      // Escaped character
      nodes.push(<Fragment key={key}>{match[1]}</Fragment>);
    } else if (match[2] !== undefined) {
      // Inline code
      nodes.push(
        <code
          key={key}
          className="rounded bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[0.82em] text-[var(--text-primary)] break-words"
        >
          {match[2]}
        </code>
      );
    } else if (match[3] !== undefined && match[4] !== undefined) {
      // Markdown link [label](url)
      const safeHref = sanitizeHref(match[4]);
      const labelNodes = renderInline(match[3], `${key}-lbl`);
      if (safeHref) {
        nodes.push(
          <a
            key={key}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--accent-primary)] underline underline-offset-2 break-words hover:opacity-85"
          >
            {labelNodes}
          </a>
        );
      } else {
        nodes.push(<Fragment key={key}>{labelNodes}</Fragment>);
      }
    } else if (match[5] !== undefined || match[6] !== undefined) {
      // Bold + italic
      const inner = match[5] ?? match[6];
      nodes.push(
        <strong key={key} className="font-semibold text-[var(--text-primary)]">
          <em>{renderInline(inner, `${key}-bi`)}</em>
        </strong>
      );
    } else if (match[7] !== undefined || match[8] !== undefined) {
      // Bold
      const inner = match[7] ?? match[8];
      nodes.push(
        <strong key={key} className="font-semibold text-[var(--text-primary)]">
          {renderInline(inner, `${key}-b`)}
        </strong>
      );
    } else if (match[9] !== undefined) {
      // Strikethrough
      nodes.push(
        <del key={key} className="opacity-75">
          {renderInline(match[9], `${key}-del`)}
        </del>
      );
    } else if (match[10] !== undefined || match[11] !== undefined) {
      // Italic
      const inner = match[10] ?? match[11];
      nodes.push(<em key={key}>{renderInline(inner, `${key}-i`)}</em>);
    } else if (match[12] !== undefined) {
      // Bare HTTP/HTTPS autolink
      const { url, trailing } = splitTrailingUrlPunctuation(match[12]);
      const safeHref = sanitizeHref(url);
      if (safeHref) {
        nodes.push(
          <a
            key={key}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--accent-primary)] underline underline-offset-2 break-all hover:opacity-85"
          >
            {url}
          </a>
        );
      } else {
        nodes.push(<Fragment key={key}>{url}</Fragment>);
      }
      if (trailing) {
        nodes.push(<Fragment key={`${key}-tr`}>{trailing}</Fragment>);
      }
    }

    remaining = remaining.slice(match.index + match[0].length);
  }

  return nodes;
}

function isHorizontalRule(line: string): boolean {
  return /^\s*(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(line);
}

function isHeading(line: string): RegExpExecArray | null {
  return /^(#{1,6})\s+(.+?)\s*#*$/.exec(line.trim());
}

function isFenceStart(line: string): RegExpExecArray | null {
  return /^(\s*)(`{3,}|~{3,})\s*([^\s`~]*)\s*$/.exec(line);
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const cells = splitTableCells(trimmed);
  if (cells.length === 0) return false;
  return cells.every((cell) => /^:?-{3,}:?$/.test(cell.trim()));
}

function splitTableCells(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((c) => c.trim());
}

function parseTableAlignments(separatorLine: string): TableAlignment[] {
  return splitTableCells(separatorLine).map((cell) => {
    const trimmed = cell.trim();
    if (trimmed.startsWith(':') && trimmed.endsWith(':')) return 'center';
    if (trimmed.endsWith(':')) return 'right';
    return 'left';
  });
}

function isTableStart(lines: readonly string[], index: number): boolean {
  if (index + 1 >= lines.length) return false;
  const headerLine = lines[index];
  const sepLine = lines[index + 1];
  if (!headerLine.includes('|')) return false;
  return isTableSeparatorLine(sepLine);
}

function matchListItem(line: string): {
  indent: number;
  ordered: boolean;
  content: string;
} | null {
  const ul = /^(\s*)[-*+]\s+(.*)$/.exec(line);
  if (ul) {
    return { indent: ul[1].length, ordered: false, content: ul[2] };
  }
  const ol = /^(\s*)\d+\.\s+(.*)$/.exec(line);
  if (ol) {
    return { indent: ol[1].length, ordered: true, content: ol[2] };
  }
  return null;
}

function isBlockStarter(lines: readonly string[], index: number): boolean {
  const line = lines[index];
  if (!line.trim()) return true;
  if (isFenceStart(line)) return true;
  if (isHeading(line)) return true;
  if (isHorizontalRule(line)) return true;
  if (/^\s*>\s?/.test(line)) return true;
  if (matchListItem(line)) return true;
  if (isTableStart(lines, index)) return true;
  return false;
}

function renderHeading(level: number, text: string, key: string): ReactNode {
  const children = renderInline(text, `${key}-h`);
  switch (level) {
    case 1:
      return (
        <h1
          key={key}
          className="text-lg font-extrabold tracking-tight text-[var(--text-primary)] leading-snug"
        >
          {children}
        </h1>
      );
    case 2:
      return (
        <h2
          key={key}
          className="text-base font-bold text-[var(--text-primary)] pt-2 pb-1 border-b border-[var(--border-subtle)] leading-snug"
        >
          {children}
        </h2>
      );
    case 3:
      return (
        <h3
          key={key}
          className="text-sm font-bold text-[var(--accent-primary)] pt-1 leading-snug"
        >
          {children}
        </h3>
      );
    default:
      return (
        <h4
          key={key}
          className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)] pt-1"
        >
          {children}
        </h4>
      );
  }
}

function parseListBlock(
  lines: readonly string[],
  startIndex: number,
  baseIndent: number,
  ordered: boolean,
  keyPrefix: string
): { node: ReactNode; nextIndex: number } {
  const items: ReactNode[] = [];
  let i = startIndex;
  let itemIdx = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      // Allow a single blank line between list items if the next non-blank line continues this list
      const next = lines[i + 1];
      const nextMatch = next ? matchListItem(next) : null;
      if (nextMatch && nextMatch.indent === baseIndent && nextMatch.ordered === ordered) {
        i++;
        continue;
      }
      break;
    }

    const match = matchListItem(line);
    if (!match || match.indent !== baseIndent || match.ordered !== ordered) {
      break;
    }

    const itemLines: string[] = [match.content];
    const nestedNodes: ReactNode[] = [];
    i++;

    while (i < lines.length) {
      const lookahead = lines[i];
      if (!lookahead.trim()) break;

      const nestedList = matchListItem(lookahead);
      if (nestedList) {
        if (nestedList.indent > baseIndent) {
          const parsedNested = parseListBlock(
            lines,
            i,
            nestedList.indent,
            nestedList.ordered,
            `${keyPrefix}-sub-${itemIdx}-${nestedNodes.length}`
          );
          nestedNodes.push(parsedNested.node);
          i = parsedNested.nextIndex;
          continue;
        }
        break;
      }

      // Indented continuation line of the current list item
      const leadingSpaces = /^(\s*)/.exec(lookahead)?.[1].length ?? 0;
      if (leadingSpaces > baseIndent && !isBlockStarter(lines, i)) {
        itemLines.push(lookahead.trim());
        i++;
        continue;
      }

      break;
    }

    const itemKey = `${keyPrefix}-li-${itemIdx++}`;
    items.push(
      <li key={itemKey} className="leading-relaxed text-sm text-[var(--text-secondary)]">
        <span>{renderInline(itemLines.join(' '), itemKey)}</span>
        {nestedNodes.length > 0 && <div className="mt-1.5">{nestedNodes}</div>}
      </li>
    );
  }

  const ListTag = ordered ? 'ol' : 'ul';
  const listClass = ordered
    ? 'list-decimal pl-5 space-y-1.5 marker:text-[var(--accent-primary)] marker:font-semibold'
    : 'list-disc pl-5 space-y-1.5 marker:text-[var(--accent-primary)]';

  return {
    node: (
      <ListTag key={keyPrefix} className={listClass}>
        {items}
      </ListTag>
    ),
    nextIndex: i,
  };
}

function parseBlocks(lines: readonly string[], keyPrefix: string): ReactNode[] {
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockIdx = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    const key = `${keyPrefix}-b-${blockIdx++}`;

    // 1. Fenced code block
    const fence = isFenceStart(line);
    if (fence) {
      const fenceMarker = fence[2];
      const fenceChar = fenceMarker[0];
      const fenceLen = fenceMarker.length;
      const language = fence[3] || '';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length) {
        const closeMatch = new RegExp(`^\\s*${fenceChar}{${fenceLen},}\\s*$`);
        if (closeMatch.test(lines[i])) {
          i++;
          break;
        }
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push(
        <div
          key={key}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] overflow-hidden"
        >
          {language && (
            <div className="px-3 py-1 border-b border-[var(--border-subtle)] text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              {language}
            </div>
          )}
          <pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed text-[var(--text-primary)]">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>
      );
      continue;
    }

    // 2. Heading
    const heading = isHeading(line);
    if (heading) {
      blocks.push(renderHeading(heading[1].length, heading[2], key));
      i++;
      continue;
    }

    // 3. Horizontal rule
    if (isHorizontalRule(line)) {
      blocks.push(<hr key={key} className="border-[var(--border-subtle)] my-3" />);
      i++;
      continue;
    }

    // 4. Table (GFM)
    if (isTableStart(lines, i)) {
      const headerCells = splitTableCells(lines[i]);
      const alignments = parseTableAlignments(lines[i + 1]);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        bodyRows.push(splitTableCells(lines[i]));
        i++;
      }
      const alignClass = (colIdx: number): string => {
        const align = alignments[colIdx] ?? 'left';
        if (align === 'center') return 'text-center';
        if (align === 'right') return 'text-right';
        return 'text-left';
      };

      blocks.push(
        <div
          key={key}
          className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]"
        >
          <table className="w-full border-collapse text-xs">
            <thead className="bg-[var(--bg-card-subtle)]">
              <tr>
                {headerCells.map((cell, cIdx) => (
                  <th
                    key={`${key}-th-${cIdx}`}
                    className={`px-3 py-2 font-bold text-[var(--text-primary)] border-b border-[var(--border-subtle)] ${alignClass(cIdx)}`}
                  >
                    {renderInline(cell, `${key}-th-${cIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {bodyRows.map((row, rIdx) => (
                <tr key={`${key}-tr-${rIdx}`}>
                  {headerCells.map((_, cIdx) => (
                    <td
                      key={`${key}-td-${rIdx}-${cIdx}`}
                      className={`px-3 py-2 text-[var(--text-secondary)] align-top ${alignClass(cIdx)}`}
                    >
                      {renderInline(row[cIdx] ?? '', `${key}-td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // 5. Blockquote
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote
          key={key}
          className="border-l-2 border-[var(--accent-primary)] pl-3 py-0.5 space-y-2 text-[var(--text-secondary)]"
        >
          {parseBlocks(quoteLines, `${key}-bq`)}
        </blockquote>
      );
      continue;
    }

    // 6. Ordered or unordered list
    const listMatch = matchListItem(line);
    if (listMatch) {
      const parsed = parseListBlock(lines, i, listMatch.indent, listMatch.ordered, key);
      blocks.push(parsed.node);
      i = parsed.nextIndex;
      continue;
    }

    // 7. Paragraph
    const paraLines: string[] = [line.trim()];
    i++;
    while (i < lines.length && !isBlockStarter(lines, i)) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p key={key} className="text-sm leading-relaxed text-[var(--text-secondary)]">
        {renderInline(paraLines.join(' '), key)}
      </p>
    );
  }

  return blocks;
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const normalized = content.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');

  return (
    <article className="space-y-3 break-words">
      {parseBlocks(lines, 'md')}
    </article>
  );
}
