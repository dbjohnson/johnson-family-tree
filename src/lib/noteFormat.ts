export type InlineToken =
  | { kind: 'text'; text: string }
  | { kind: 'link'; label: string; url: string }
  | { kind: 'bold'; text: string }
  | { kind: 'italic'; text: string }
  | { kind: 'code'; text: string };

export type NoteBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; tokens: InlineToken[] }
  | { kind: 'ul'; items: InlineToken[][] }
  | { kind: 'ol'; items: InlineToken[][] }
  | { kind: 'quote'; lines: InlineToken[][] }
  | { kind: 'paragraph'; lines: InlineToken[][] };

export function sanitizeLinkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Allow http(s) and mailto; prepend https:// for bare www. links
  const candidate = /^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function parseInlineTokens(input: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  // Matches: [label](url) | bare http(s)://... or www.... | `code` | **bold** | *italic*
  const re =
    /\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]+|www\.[^\s<>()]+)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = re.exec(input)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ kind: 'text', text: input.slice(lastIdx, match.index) });
    }

    if (match[1] !== undefined && match[2] !== undefined) {
      const safe = sanitizeLinkUrl(match[2]);
      if (safe) {
        tokens.push({ kind: 'link', label: match[1], url: safe });
      } else {
        tokens.push({ kind: 'text', text: match[0] });
      }
    } else if (match[3] !== undefined) {
      // Trim trailing sentence punctuation off bare URLs
      let rawUrl = match[3];
      let trailing = '';
      while (/[.,;:!?]$/.test(rawUrl)) {
        trailing = rawUrl.slice(-1) + trailing;
        rawUrl = rawUrl.slice(0, -1);
      }
      const safe = sanitizeLinkUrl(rawUrl);
      if (safe) {
        tokens.push({ kind: 'link', label: rawUrl, url: safe });
        if (trailing) tokens.push({ kind: 'text', text: trailing });
      } else {
        tokens.push({ kind: 'text', text: match[0] });
      }
    } else if (match[4] !== undefined) {
      tokens.push({ kind: 'code', text: match[4] });
    } else if (match[5] !== undefined) {
      tokens.push({ kind: 'bold', text: match[5] });
    } else if (match[6] !== undefined) {
      tokens.push({ kind: 'italic', text: match[6] });
    }

    lastIdx = re.lastIndex;
  }

  if (lastIdx < input.length) {
    tokens.push({ kind: 'text', text: input.slice(lastIdx) });
  }
  return tokens;
}

export function parseNoteBlocks(raw: string): NoteBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: NoteBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    // Heading (#, ##, ###)
    const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      blocks.push({
        kind: 'heading',
        level: hMatch[1].length as 1 | 2 | 3,
        tokens: parseInlineTokens(hMatch[2].trim()),
      });
      i++;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(line)) {
      const qLines: InlineToken[][] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        qLines.push(parseInlineTokens(lines[i].replace(/^>\s?/, '')));
        i++;
      }
      blocks.push({ kind: 'quote', lines: qLines });
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: InlineToken[][] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(parseInlineTokens(lines[i].replace(/^\s*[-*]\s+/, '')));
        i++;
      }
      blocks.push({ kind: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: InlineToken[][] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(parseInlineTokens(lines[i].replace(/^\s*\d+\.\s+/, '')));
        i++;
      }
      blocks.push({ kind: 'ol', items });
      continue;
    }

    // Paragraph (contiguous plain lines)
    const pLines: InlineToken[][] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3})\s+/.test(lines[i]) &&
      !/^>\s?/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      pLines.push(parseInlineTokens(lines[i]));
      i++;
    }
    blocks.push({ kind: 'paragraph', lines: pLines });
  }

  return blocks;
}
