const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const MONTH_INDEX: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/**
 * Derives day-by-day date labels from an extracted operationWindow string (e.g. "20 to 24 Nov" or "5 to 9 Dec")
 * without hardcoding any district or campaign dates. Falls back cleanly to "Day 01" .. "Day N".
 */
export function buildOperationDateLabels(
  operationWindow: string,
  operationDays: number
): string[] {
  const labels: string[] = [];

  // Pattern 1: "20 to 24 Nov" or "20 - 24 Nov"
  const rangeSameMonth = operationWindow.match(
    /(\d{1,2})\s*(?:to|-|–)\s*(\d{1,2})\s+([A-Za-z]{3,})/i
  );
  if (rangeSameMonth) {
    const startDay = Number(rangeSameMonth[1]);
    const monKey = rangeSameMonth[3].slice(0, 3).toLowerCase();
    const monIdx = MONTH_INDEX[monKey];
    if (monIdx !== undefined && !Number.isNaN(startDay)) {
      const base = new Date(Date.UTC(2026, monIdx, startDay));
      for (let i = 0; i < operationDays; i++) {
        const d = new Date(base.getTime() + i * 86400000);
        labels.push(`${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`);
      }
      return labels;
    }
  }

  // Pattern 2: "20 Nov to 24 Nov"
  const startMonthDay = operationWindow.match(/(\d{1,2})\s+([A-Za-z]{3,})/i);
  if (startMonthDay) {
    const startDay = Number(startMonthDay[1]);
    const monKey = startMonthDay[2].slice(0, 3).toLowerCase();
    const monIdx = MONTH_INDEX[monKey];
    if (monIdx !== undefined && !Number.isNaN(startDay)) {
      const base = new Date(Date.UTC(2026, monIdx, startDay));
      for (let i = 0; i < operationDays; i++) {
        const d = new Date(base.getTime() + i * 86400000);
        labels.push(`${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`);
      }
      return labels;
    }
  }

  for (let i = 0; i < operationDays; i++) {
    labels.push(`Day ${String(i + 1).padStart(2, '0')}`);
  }
  return labels;
}

export function parseDayNumberFromString(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const iso = dateStr.match(/\d{4}-\d{2}-(\d{2})/);
  if (iso) return Number(iso[1]);
  const dmy = dateStr.match(/(\d{1,2})\s+[A-Za-z]{3,}/);
  if (dmy) return Number(dmy[1]);
  const mdy = dateStr.match(/[A-Za-z]{3,}\s+(\d{1,2})/);
  if (mdy) return Number(mdy[1]);
  return null;
}

export function formatHour24(h: number): string {
  const norm = ((h % 24) + 24) % 24;
  return `${String(norm).padStart(2, '0')}:00`;
}

export function parseWindowHours(windowStr: string | null | undefined): { start: number; end: number } {
  if (!windowStr) return { start: 8, end: 20 };
  const match = windowStr.match(
    /(\d{1,2})(?::\d{2})?\s*(am|pm)?\s*(?:-|to|–)\s*(\d{1,2})(?::\d{2})?\s*(am|pm)?/i
  );
  if (!match) return { start: 8, end: 20 };

  let start = Number(match[1]);
  const startMeridiem = match[2]?.toLowerCase();
  let end = Number(match[3]);
  const endMeridiem = match[4]?.toLowerCase();

  if (startMeridiem === 'pm' && start < 12) start += 12;
  if (startMeridiem === 'am' && start === 12) start = 0;
  if (endMeridiem === 'pm' && end < 12) end += 12;
  if (endMeridiem === 'am' && end === 12) end = 0;

  return { start, end };
}
