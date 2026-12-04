import crypto from 'crypto';
import type { RawMessage } from '../../src/types/relief';

function cleanQuotedBody(text: string): string {
  return text.trim();
}

function extractHints(rawBlock: string): {
  sender: string | null;
  channel: string | null;
  date: string | null;
} {
  let sender: string | null = null;
  let channel: string | null = null;
  let date: string | null = null;

  const channelMatch = rawBlock.match(/\b(email|whatsapp|sms|notice|memo)\b/i);
  if (channelMatch) {
    channel = channelMatch[1];
  }

  const dateMatch = rawBlock.match(
    /\b(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+\d{4})?|\d{4}-\d{2}-\d{2})\b/i
  );
  if (dateMatch) {
    date = dateMatch[1];
  }

  const headerLine = rawBlock.split('\n')[0]?.trim() ?? '';
  const colonSplit = headerLine.match(/^(?:#?\d+[.):\s-]+)?([^:|\n]{2,60}):\s+/);
  if (colonSplit) {
    const candidate = colonSplit[1]
      .replace(/\[.*?\]/g, '')
      .replace(/\(.*?\)/g, '')
      .replace(/\b(email|whatsapp|sms|notice|memo)\b/gi, '')
      .replace(/,?\s*\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*/gi, '')
      .replace(/[,|]+$/g, '')
      .trim();
    if (candidate.length >= 2 && candidate.length <= 50) {
      sender = candidate;
    }
  }

  return { sender, channel, date };
}

/**
 * Splits a raw text file or incoming message batch into individual messages
 * while preserving the exact original message text without editing or dropping content.
 */
export function parseRawMessages(
  rawText: string,
  options?: {
    startIndex?: number;
    phase?: 'initial' | 'update';
    updateNumber?: number | null;
  }
): RawMessage[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return [];
  }

  const startIndex = options?.startIndex ?? 1;
  const phase = options?.phase ?? 'initial';
  const updateNumber = options?.updateNumber ?? null;

  let blocks: string[] = [];

  // 1. Check explicit separator lines (--- or ===)
  if (/^\s*[-=]{3,}\s*$/m.test(normalized)) {
    blocks = normalized
      .split(/^\s*[-=]{3,}\s*$/m)
      .map((b) => b.trim())
      .filter(Boolean);
  } else {
    // 2. Check numbered message prefixes at start of lines: e.g. "1. ", "1) ", "#1 ", "Message 1:"
    const lines = normalized.split('\n');
    const numberedHeaderRegex = /^(?:Message\s+#?\d+[:.\s]|#\d+\b|\d{1,2}[.)]\s+)/i;
    const headerCount = lines.filter((line) => numberedHeaderRegex.test(line.trim())).length;

    if (headerCount >= 2) {
      let current: string[] = [];
      for (const line of lines) {
        if (numberedHeaderRegex.test(line.trim()) && current.length > 0) {
          blocks.push(current.join('\n').trim());
          current = [line];
        } else {
          current.push(line);
        }
      }
      if (current.length > 0) {
        blocks.push(current.join('\n').trim());
      }
    } else if (/\n\s*\n/.test(normalized)) {
      // 3. Double-newline separated blocks
      blocks = normalized
        .split(/\n\s*\n+/)
        .map((b) => b.trim())
        .filter(Boolean);
    } else {
      // 4. Single message (or single-line messages if multiple distinct sender lines)
      const nonEmptyLines = lines.map((l) => l.trim()).filter(Boolean);
      if (
        phase === 'initial' &&
        nonEmptyLines.length > 1 &&
        nonEmptyLines.every((l) => /^[^:]{2,50}:\s+.+/.test(l))
      ) {
        blocks = nonEmptyLines;
      } else {
        blocks = [normalized];
      }
    }
  }

  const nowIso = new Date().toISOString();
  return blocks.map((block, offset) => {
    const index = startIndex + offset;
    const id = `MSG-${String(index).padStart(3, '0')}`;
    const exactText = cleanQuotedBody(block);
    const contentHash = crypto.createHash('sha256').update(exactText).digest('hex');
    const hints = extractHints(exactText);

    return {
      id,
      index,
      rawText: exactText,
      contentHash,
      parsedSenderHint: hints.sender,
      parsedDateHint: hints.date,
      parsedChannelHint: hints.channel,
      receivedAt: nowIso,
      phase,
      updateNumber,
    };
  });
}
