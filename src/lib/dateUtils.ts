export const MONTH_FULL_NAMES = [
  '',
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
] as const;

export const MONTH_SHORT_NAMES = [
  '',
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Ags',
  'Sep',
  'Okt',
  'Nov',
  'Des'
] as const;

export const MONTH_ORDER_MAP: Record<string, number> = {
  januari: 1,
  january: 1,
  jan: 1,
  februari: 2,
  february: 2,
  feb: 2,
  maret: 3,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  june: 6,
  jun: 6,
  juli: 7,
  july: 7,
  jul: 7,
  agustus: 8,
  august: 8,
  agu: 8,
  ags: 8,
  aug: 8,
  september: 9,
  sept: 9,
  sep: 9,
  oktober: 10,
  october: 10,
  okt: 10,
  oct: 10,
  november: 11,
  nov: 11,
  desember: 12,
  december: 12,
  des: 12,
  dec: 12
};

export interface ParsedMonthTab {
  rawName: string;
  year: number;
  month: number; // 1..12, or 99 if unrecognized
  sortKey: number; // year * 100 + month (e.g. 202612, 202701)
  isValidMonth: boolean;
  hasExplicitYear: boolean;
  monthLabel: string; // e.g. "Januari"
  shortLabel: string; // e.g. "Jan"
  shortWithYear: string; // e.g. "Jan '27"
  fullLabel: string; // e.g. "Januari 2027"
}

/**
 * Returns true if the sheet tab name corresponds to the master investment closing log
 * (e.g. "PORTOFOLIO LOG", "PORTFOLIO LOG", "CLOSING INVESTASI").
 */
export function isPortfolioLogTab(name: string): boolean {
  const lower = (name || '').trim().toLowerCase();
  if (!lower) return false;
  return (
    lower === 'portofolio log' ||
    lower === 'portfolio log' ||
    lower === 'portofolio_log' ||
    lower === 'portfolio_log' ||
    lower === 'closing investasi' ||
    (lower.includes('portofolio') && lower.includes('log')) ||
    (lower.includes('portfolio') && lower.includes('log'))
  );
}

/**
 * Returns true for non-monthly utility tabs that should NOT appear in month dropdowns or charts
 * (e.g. INVESTMENT, PORTOFOLIO LOG, Copy of INVESTMENT, Template Spend, PREVIEW, CONFIG, REKAP).
 */
export function isUtilitySheetTab(name: string): boolean {
  const raw = (name || '').trim();
  if (!raw) return true;
  const lower = raw.toLowerCase();

  if (
    isPortfolioLogTab(raw) ||
    lower === 'investment' ||
    lower === 'investing' ||
    lower === 'preview' ||
    lower.startsWith('copy of') ||
    lower.startsWith('salinan') ||
    lower.includes('template') ||
    lower.includes('invest') ||
    lower.includes('portofolio') ||
    lower.includes('portfolio') ||
    lower === 'config' ||
    lower === 'settings' ||
    lower === 'master' ||
    lower === 'summary' ||
    lower === 'dashboard'
  ) {
    return true;
  }

  // Must actually contain a recognizable month name
  const parsed = parseMonthTab(raw);
  return !parsed.isValidMonth;
}

/**
 * Parses a Google Sheet tab title like "APRIL", "DESEMBER", "JANUARI 2027", "Feb 2027"
 * into normalized year, month (1..12), chronological sortKey (YYYYMM), and display labels.
 * Tabs without an explicit 4-digit year default to 2026 (base year of existing sheets).
 */
export function parseMonthTab(name: string, defaultYear: number = 2026): ParsedMonthTab {
  const raw = (name || '').trim();
  const yearMatch = raw.match(/\b(20\d{2})\b/);
  const hasExplicitYear = Boolean(yearMatch);
  const year = yearMatch ? parseInt(yearMatch[1], 10) : defaultYear;

  // Strip digits and symbols to isolate month words
  const alphaTokens = raw
    .toLowerCase()
    .replace(/\b20\d{2}\b/g, ' ')
    .split(/[^a-z]+/)
    .filter(Boolean);

  let month = 99;
  for (const tok of alphaTokens) {
    if (MONTH_ORDER_MAP[tok] !== undefined) {
      month = MONTH_ORDER_MAP[tok];
      break;
    }
  }

  // Secondary prefix match if compact (e.g. "JAN2027")
  if (month === 99) {
    const cleanAlpha = raw.toLowerCase().replace(/[^a-z]/g, '');
    if (cleanAlpha) {
      for (const [k, v] of Object.entries(MONTH_ORDER_MAP)) {
        if (cleanAlpha === k || (k.length >= 3 && cleanAlpha.startsWith(k))) {
          month = v;
          break;
        }
      }
    }
  }

  const isValidMonth = month >= 1 && month <= 12;
  const sortKey = isValidMonth ? year * 100 + month : 999999;
  const monthLabel = isValidMonth ? MONTH_FULL_NAMES[month] : raw || 'Bulan';
  const shortLabel = isValidMonth ? MONTH_SHORT_NAMES[month] : raw.slice(0, 4) || 'Bln';
  const shortWithYear = isValidMonth ? `${shortLabel} '${String(year).slice(-2)}` : shortLabel;
  const fullLabel = isValidMonth ? `${monthLabel} ${year}` : raw || 'Bulan';

  return {
    rawName: raw,
    year,
    month,
    sortKey,
    isValidMonth,
    hasExplicitYear,
    monthLabel,
    shortLabel,
    shortWithYear,
    fullLabel
  };
}

/**
 * Returns only real monthly tabs sorted chronologically across all years (e.g. Apr 2026 -> Des 2026 -> Jan 2027).
 */
export function getMonthlyTabsSorted(sheets: string[]): ParsedMonthTab[] {
  const map = new Map<number, ParsedMonthTab>();
  (sheets || []).forEach((s) => {
    if (isUtilitySheetTab(s)) return;
    const parsed = parseMonthTab(s);
    if (!parsed.isValidMonth) return;
    if (!map.has(parsed.sortKey)) {
      map.set(parsed.sortKey, parsed);
    }
  });
  return Array.from(map.values()).sort((a, b) => a.sortKey - b.sortKey);
}

/**
 * Groups monthly tabs by year (sorted ascending by year, and chronologically Jan..Dec within each year).
 */
export function groupTabsByYear(sheets: string[]): Array<{ year: number; tabs: ParsedMonthTab[] }> {
  const sorted = getMonthlyTabsSorted(sheets);
  const byYear = new Map<number, ParsedMonthTab[]>();
  sorted.forEach((t) => {
    if (!byYear.has(t.year)) byYear.set(t.year, []);
    byYear.get(t.year)!.push(t);
  });
  return Array.from(byYear.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, tabs]) => ({ year, tabs }));
}

/**
 * Suggests the next chronological month tab based on the latest existing monthly tab.
 * Example: latest is "JANUARI 2027" -> suggests "FEBRUARI 2027" (source: "JANUARI 2027").
 * Example: latest is "DESEMBER" (2026) -> suggests "JANUARI 2027" (source: "DESEMBER").
 */
export function suggestNextMonthTab(sheets: string[], currentSheet?: string): {
  tabTitle: string;
  monthLabel: string;
  year: number;
  month: number;
  sourceTab: string;
} {
  const sorted = getMonthlyTabsSorted(sheets);
  const latest = sorted.length > 0 ? sorted[sorted.length - 1] : parseMonthTab(currentSheet || 'DESEMBER');

  let nextMonth = latest.isValidMonth ? latest.month + 1 : 1;
  let nextYear = latest.year;
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear += 1;
  }

  const monthLabel = MONTH_FULL_NAMES[nextMonth];
  const tabTitle = `${monthLabel.toUpperCase()} ${nextYear}`;

  return {
    tabTitle,
    monthLabel,
    year: nextYear,
    month: nextMonth,
    sourceTab: latest.rawName || currentSheet || 'DESEMBER'
  };
}
