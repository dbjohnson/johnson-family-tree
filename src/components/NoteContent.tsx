import React from 'react';
import { ExternalLink } from 'lucide-react';
import { parseNoteBlocks, type InlineToken } from '../lib/noteFormat.ts';

interface NoteContentProps {
  text: string;
  className?: string;
}

function renderTokens(tokens: InlineToken[]): React.ReactNode {
  return tokens.map((tok, idx) => {
    switch (tok.kind) {
      case 'link':
        return (
          <a
            key={idx}
            href={tok.url}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-baseline gap-0.5 break-all font-medium text-[#2C5B46] underline decoration-[#2C5B46]/45 underline-offset-2 hover:decoration-[#2C5B46]"
          >
            <span>{tok.label}</span>
            <ExternalLink className="inline h-2.5 w-2.5 shrink-0 translate-y-[1px]" />
          </a>
        );
      case 'bold':
        return (
          <strong key={idx} className="font-semibold text-[#1E2420]">
            {tok.text}
          </strong>
        );
      case 'italic':
        return (
          <em key={idx} className="italic">
            {tok.text}
          </em>
        );
      case 'code':
        return (
          <code
            key={idx}
            className="rounded bg-[#EFE9DC] px-1 py-0.5 font-mono-code text-[11px] text-[#2E3631]"
          >
            {tok.text}
          </code>
        );
      default:
        return <React.Fragment key={idx}>{tok.text}</React.Fragment>;
    }
  });
}

export const NoteContent: React.FC<NoteContentProps> = ({ text, className = '' }) => {
  const blocks = parseNoteBlocks(text);
  if (blocks.length === 0) return null;

  return (
    <div className={`space-y-1.5 text-xs leading-relaxed text-[#383F3A] ${className}`}>
      {blocks.map((block, idx) => {
        switch (block.kind) {
          case 'heading': {
            const sizeClass =
              block.level === 1
                ? 'font-display text-base font-bold text-[#1E2420]'
                : block.level === 2
                  ? 'text-[13px] font-semibold text-[#1E2420]'
                  : 'text-xs font-semibold text-[#1E2420]';
            return (
              <div key={idx} className={sizeClass}>
                {renderTokens(block.tokens)}
              </div>
            );
          }
          case 'ul':
            return (
              <ul key={idx} className="list-disc space-y-0.5 pl-4">
                {block.items.map((item, j) => (
                  <li key={j}>{renderTokens(item)}</li>
                ))}
              </ul>
            );
          case 'ol':
            return (
              <ol key={idx} className="list-decimal space-y-0.5 pl-4">
                {block.items.map((item, j) => (
                  <li key={j}>{renderTokens(item)}</li>
                ))}
              </ol>
            );
          case 'quote':
            return (
              <blockquote
                key={idx}
                className="border-l-2 border-[#C7BEB0] pl-2.5 italic text-[#59625C]"
              >
                {block.lines.map((line, j) => (
                  <div key={j}>{renderTokens(line)}</div>
                ))}
              </blockquote>
            );
          case 'paragraph':
            return (
              <p key={idx} className="break-words">
                {block.lines.map((line, j) => (
                  <React.Fragment key={j}>
                    {j > 0 && <br />}
                    {renderTokens(line)}
                  </React.Fragment>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
};
