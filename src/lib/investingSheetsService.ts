import { TradeRecord, TradeType, TradeStatus, ActiveAssetSummary } from '../types';
import {
  formatSheetRange,
  fetchSheetValues,
  fetchPublicSheetGridGviz,
  SheetsApiError,
  createSheetsApiError
} from './sheetsApi';

const ID_MONTH_MAP: Record<string, string> = {
  jan: '01', januari: '01', january: '01',
  feb: '02', peb: '02', februari: '02', february: '02',
  mar: '03', maret: '03', march: '03',
  apr: '04', april: '04',
  mei: '05', may: '05',
  jun: '06', juni: '06', june: '06',
  jul: '07', juli: '07', july: '07',
  agu: '08', ags: '08', agt: '08', agustus: '08', aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  okt: '10', oktober: '10', oct: '10', october: '10',
  nop: '11', nov: '11', november: '11',
  des: '12', desember: '12', dec: '12', december: '12'
};

/**
 * Parses Indonesian/US regional numeric formats or raw UNFORMATTED_VALUE numbers into clean JavaScript numbers.
 * Accurately distinguishes between dot thousand separators (Rp 10.000.000, Rp -109.060, 17.716)
 * and comma decimals (0,635, 18,25%, 207,7, "3,800", "2.630.000,0").
 */
export function parseIndonesianNumber(
  val: any,
  options?: { isCurrency?: boolean; isKurs?: boolean; isDecimal?: boolean; isPercent?: boolean }
): number {
  if (val === null || val === undefined || val === '') return 0;

  if (typeof val === 'number') {
    if (isNaN(val)) return 0;
    // When Google Sheets returns UNFORMATTED_VALUE for a percentage-formatted cell (e.g. 18.25% -> 0.1825, -2.42% -> -0.0242):
    // Convert decimal fraction to percentage points if isPercent is true and value is within typical fraction range
    if (options?.isPercent && val !== 0 && Math.abs(val) <= 1.5) {
      return Number((val * 100).toFixed(2));
    }
    return val;
  }

  const str = String(val).trim();
  if (!str || str === '—' || str === '-' || str.includes('#VALUE!') || str.includes('#DIV/0!') || str.includes('#REF!')) return 0;

  const hasPercentSign = str.includes('%');
  const hasRp = str.toLowerCase().includes('rp');
  const isCurrency = options?.isCurrency || hasRp;
  const isKurs = options?.isKurs;
  const isDecimal = options?.isDecimal || options?.isPercent;

  // Check for negative indicator: minus (-), en-dash (–), em-dash (—), or accounting parentheses (Rp ...)
  const isNegative =
    str.includes('-') ||
    str.includes('–') ||
    (str.startsWith('(') && str.endsWith(')'));

  // Clean non-numeric characters except digits, dots, commas, minus
  let cleaned = str.replace(/[^\d.,\-]/g, '');
  if (!cleaned) return 0;

  let result = 0;

  // Case 1: Has both dot AND comma (e.g. "2.630.000,0" or "10.000.000,00")
  if (cleaned.includes('.') && cleaned.includes(',')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
    result = parseFloat(cleaned) || 0;
  } else if (cleaned.includes(',') && !cleaned.includes('.')) {
    // Case 2: Only has comma (e.g. "0,635", "18,25%", "207,7", "3,800", "1,940")
    cleaned = cleaned.replace(',', '.');
    result = parseFloat(cleaned) || 0;
  } else if (cleaned.includes('.')) {
    // Case 3: Only has dot
    if (isCurrency || isKurs) {
      cleaned = cleaned.replace(/\./g, '');
      result = parseFloat(cleaned) || 0;
    } else if (isDecimal) {
      result = parseFloat(cleaned) || 0;
    } else {
      const parts = cleaned.split('.');
      if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
        cleaned = cleaned.replace(/\./g, '');
        result = parseFloat(cleaned) || 0;
      } else {
        result = parseFloat(cleaned) || 0;
      }
    }
  } else {
    result = parseFloat(cleaned) || 0;
  }

  const signed = isNegative && result > 0 ? -result : result;

  if (options?.isPercent && !hasPercentSign && signed !== 0 && Math.abs(signed) <= 1.5) {
    return Number((signed * 100).toFixed(2));
  }

  return signed;
}

/**
 * Normalizes input date to ISO YYYY-MM-DD.
 * Supports:
 * - Google Sheets / Excel Serial Date Numbers (e.g. 46027 -> "2026-01-05") when UNFORMATTED_VALUE is used!
 * - "YYYY-MM-DD"
 * - "5-Jan-2026", "19-Mei-2026", "27-Agu-2026", "28-Sep-2026"
 * - "DD/MM/YYYY" or "DD-MM-YYYY"
 */
export function parseDateToIso(val: any): string {
  if (val === null || val === undefined || val === '') return '';

  // Handle Google Sheets / Lotus 1-2-3 serial date number (epoch Dec 30, 1899)
  if (typeof val === 'number' || (typeof val === 'string' && /^\d{5}(\.\d+)?$/.test(val.trim()))) {
    const serial = typeof val === 'number' ? val : parseFloat(val.trim());
    if (serial > 25000 && serial < 80000) {
      const utcDays = Math.floor(serial) - 25569;
      const utcMs = utcDays * 86400 * 1000;
      const d = new Date(utcMs);
      if (!isNaN(d.getTime())) {
        return d.toISOString().slice(0, 10);
      }
    }
  }

  const str = String(val).trim();
  if (!str || str === '-' || str === '—') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  // Match: D-MMM-YYYY or DD-MMM-YYYY e.g. "5-Jan-2026", "19-Mei-2026", "27-Agu-2026"
  const textMonthMatch = str.match(/^(\d{1,2})[-/ ]([A-Za-z]+)[-/ ](\d{2,4})/);
  if (textMonthMatch) {
    const day = textMonthMatch[1].padStart(2, '0');
    const rawMonth = textMonthMatch[2].toLowerCase();
    const month = ID_MONTH_MAP[rawMonth] || ID_MONTH_MAP[rawMonth.slice(0, 3)] || '01';
    let year = textMonthMatch[3];
    if (year.length === 2) year = `20${year}`;
    return `${year}-${month}-${day}`;
  }

  // Match: DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (dmyMatch) {
    let p1 = parseInt(dmyMatch[1], 10);
    let p2 = parseInt(dmyMatch[2], 10);
    let year = dmyMatch[3];
    if (year.length === 2) year = `20${year}`;
    // If p2 > 12, then it's MM/DD/YYYY
    const day = (p2 > 12 ? p2 : p1).toString().padStart(2, '0');
    const month = (p2 > 12 ? p1 : p2).toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  try {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  } catch (e) {}

  return str;
}

/**
 * Calculates individual trade metrics according to exact Google Sheet institutional formulas:
 * - Realized Trade (BUY closed): Spread 0.5% applies on BOTH Entry (0.5% of Nominal) and Exit (0.5% of Gross Exit Value)
 *   Gross Exit Value = Nominal * (ExitPrice / EntryPrice)
 *   Spread Realized = -Round(Nominal * 0.005 + GrossExitValue * 0.005)
 *   Laba Bersih Realized = Round((GrossExitValue - Nominal) + SpreadCost)
 * - Floating Trade (Open position): Spread 0.5% applies on current market valuation (or entry)
 *   Gross Market Value = Nominal * (CurrentPrice / EntryPrice)
 *   Spread Floating = -Round(GrossMarketValue * 0.005)
 *   Laba Bersih Floating = Round((GrossMarketValue - Nominal) + SpreadCost)
 *   Nilai Aset Floating = Round(Nominal + LabaBersih)
 */
export function calculateTradeMetrics(input: {
  nominalIdr: number;
  entryPrice: number;
  exitPrice?: number;
  status: TradeStatus;
  type?: TradeType;
}): {
  pnlPercent: number;
  spreadCost: number;
  labaBersih: number;
  nilaiAset: number;
} {
  const { nominalIdr, entryPrice, exitPrice = 0, status, type = 'BUY' } = input;
  const effectivePrice = exitPrice > 0 ? exitPrice : entryPrice;

  const rawPnlRatio =
    entryPrice > 0
      ? type === 'SELL'
        ? (entryPrice - effectivePrice) / entryPrice
        : (effectivePrice - entryPrice) / entryPrice
      : 0;

  const pnlPercent = rawPnlRatio * 100;
  const grossExitOrCurrentValue = nominalIdr * (1 + rawPnlRatio);

  // Realized has entry + exit spread (0.5% entry + 0.5% exit), Floating has single-side 0.5% spread
  const spreadCost =
    status === 'Realized'
      ? -Math.round(nominalIdr * 0.005 + grossExitOrCurrentValue * 0.005)
      : -Math.round(grossExitOrCurrentValue * 0.005);

  const grossProfit = grossExitOrCurrentValue - nominalIdr;
  const labaBersih = Math.round(grossProfit + spreadCost);
  const nilaiAset = status === 'Floating' ? Math.round(nominalIdr + labaBersih) : 0;

  return {
    pnlPercent: Number(pnlPercent.toFixed(2)),
    spreadCost,
    labaBersih,
    nilaiAset
  };
}

/**
 * Converts a TradeRecord object to an array of cell values matching columns A..N.
 */
export function tradeToRowValues(trade: TradeRecord): any[] {
  return [
    trade.type, // Col A: Type (BUY/SELL)
    trade.asset.toUpperCase(), // Col B: Asset (Ticker)
    Math.round(trade.nominalIdr), // Col C: Nominal (IDR)
    trade.kurs > 1 ? trade.kurs : '', // Col D: Kurs IDR-USD
    trade.jumlah, // Col E: Jumlah
    trade.entryDate, // Col F: Entry Date
    trade.exitDate || '', // Col G: Exit Date
    trade.entryPrice, // Col H: Entry Price
    trade.exitPrice || '', // Col I: Exit Price
    `${trade.pnlPercent}%`, // Col J: PnL (%)
    trade.spreadCost, // Col K: SPREAD 0.5%
    trade.labaBersih, // Col L: Laba Bersih
    trade.status, // Col M: Notes / Status (Realized/Floating)
    trade.status === 'Floating' ? trade.nilaiAset : '' // Col N: Nilai Aset
  ];
}

/**
 * Standard table headers for tab INVESTING.
 */
export const INVESTING_HEADERS = [
  'Type',
  'Asset',
  'Nominal (IDR)',
  'Kurs IDR-USD',
  'Jumlah',
  'Entry Date',
  'Exit Date',
  'Entry Price',
  'Exit Price',
  'PnL',
  'SPREAD 0.5%',
  'Laba Bersih',
  'Notes',
  'Nilai Aset'
];

/**
 * Finds matching tab name in the spreadsheet (supports both OAuth token and direct public link).
 */
export async function findInvestingTabName(
  spreadsheetId: string,
  accessToken?: string | null,
  preferredTitle?: string
): Promise<{ title: string; sheetId?: number } | null> {
  if (accessToken) {
    try {
      const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });

      if (res.ok) {
        const data = await res.json();
        const sheets: any[] = data.sheets || [];
        if (sheets.length > 0) {
          if (preferredTitle) {
            const cleanPref = preferredTitle.trim().toUpperCase();
            for (const s of sheets) {
              const title = s?.properties?.title || '';
              if (title.toUpperCase() === cleanPref) {
                return { title, sheetId: s.properties.sheetId };
              }
            }
          }

          for (const s of sheets) {
            const title = s?.properties?.title || '';
            if (title.toUpperCase() === 'INVESTMENT') {
              return { title, sheetId: s.properties.sheetId };
            }
          }

          for (const s of sheets) {
            const title = s?.properties?.title || '';
            if (title.toUpperCase() === 'INVESTING') {
              return { title, sheetId: s.properties.sheetId };
            }
          }

          for (const s of sheets) {
            const title = s?.properties?.title || '';
            if (title.toLowerCase().includes('invest')) {
              return { title, sheetId: s.properties.sheetId };
            }
          }

          for (const s of sheets) {
            const title = s?.properties?.title || '';
            const low = title.toLowerCase();
            if (
              low.includes('trading') ||
              low.includes('jurnal') ||
              low.includes('portfolio') ||
              low.includes('portofolio') ||
              low.includes('saham') ||
              low.includes('stock') ||
              low.includes('asset') ||
              low.includes('aset') ||
              low.includes('rekap')
            ) {
              return { title, sheetId: s.properties.sheetId };
            }
          }

          if (sheets.length === 1 && sheets[0]?.properties?.title) {
            return { title: sheets[0].properties.title, sheetId: sheets[0].properties.sheetId };
          }
        }
      }
    } catch (e) {
      console.warn('OAuth findInvestingTabName fallback to direct link:', e);
    }
  }

  // Direct link fallback without OAuth login: probe candidate tab names via GViz
  const candidates = Array.from(
    new Set([preferredTitle || 'INVESTMENT', 'INVESTMENT', 'INVESTING', 'Sheet1'])
  ).filter(Boolean);

  for (const cand of candidates) {
    try {
      const { unformatted } = await fetchPublicSheetGridGviz(spreadsheetId, cand);
      if (unformatted && unformatted.length > 0) {
        return { title: cand };
      }
    } catch (e) {}
  }

  // Final fallback: default first tab of the spreadsheet
  return { title: preferredTitle || 'INVESTMENT' };
}

/**
 * Ensures tab INVESTING exists; if missing, creates it with standard column headers.
 */
export async function ensureInvestingTabExists(
  spreadsheetId: string,
  accessToken: string,
  preferredTitle: string = 'INVESTMENT'
): Promise<{ title: string; sheetId?: number }> {
  // Check actual sheet metadata via OAuth first
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!metaRes.ok) {
    throw await createSheetsApiError(metaRes, 'Gagal memeriksa daftar tab pada Google Sheet.');
  }
  const metaJson = await metaRes.json();
  const sheets = metaJson?.sheets || [];
  const exactExisting = sheets.find(
    (s: any) =>
      (s?.properties?.title || '').toUpperCase().trim() === preferredTitle.toUpperCase().trim() ||
      (s?.properties?.title || '').toUpperCase().trim() === 'INVESTMENT' ||
      (s?.properties?.title || '').toUpperCase().trim() === 'INVESTING'
  );
  if (exactExisting?.properties?.title) {
    return {
      title: exactExisting.properties.title,
      sheetId: exactExisting.properties.sheetId
    };
  }

  const targetTitle = preferredTitle;
  const addRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      requests: [
        {
          addSheet: {
            properties: {
              title: targetTitle,
              gridProperties: {
                frozenRowCount: 1
              }
            }
          }
        }
      ]
    })
  });

  if (!addRes.ok) {
    throw await createSheetsApiError(addRes, `Gagal membuat tab ${targetTitle} di Google Sheet.`);
  }

  const addJson = await addRes.json();
  const sheetId = addJson?.replies?.[0]?.addSheet?.properties?.sheetId;

  const safeRange = formatSheetRange(targetTitle, 'A1:N1');
  const headerRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(safeRange)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ values: [INVESTING_HEADERS] })
    }
  );

  if (!headerRes.ok) {
    throw await createSheetsApiError(headerRes, `Gagal menulis header tab ${targetTitle} di Google Sheet.`);
  }

  return { title: targetTitle, sheetId };
}

/**
 * Fetches both UNFORMATTED_VALUE and FORMATTED_VALUE via OAuth API or direct public GViz endpoint.
 */
async function fetchInvestingGridDual(
  spreadsheetId: string,
  range: string,
  accessToken?: string | null,
  tabName?: string
): Promise<{ unformatted: any[][]; formatted: string[][] }> {
  if (accessToken) {
    try {
      const encodedRange = encodeURIComponent(range);
      const [unfmtRes, fmtRes] = await Promise.all([
        fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}?valueRenderOption=UNFORMATTED_VALUE`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        ),
        fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}?valueRenderOption=FORMATTED_VALUE`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        )
      ]);

      if (unfmtRes.ok) {
        const unfmtJson = await unfmtRes.json();
        const fmtJson = fmtRes.ok ? await fmtRes.json().catch(() => ({})) : {};
        return {
          unformatted: unfmtJson.values || [],
          formatted: fmtJson.values || []
        };
      }
    } catch (e) {
      console.warn('OAuth fetchInvestingGridDual fallback to public link:', e);
    }
  }

  // Public link GViz fallback (works without Google login!)
  try {
    return await fetchPublicSheetGridGviz(spreadsheetId, tabName);
  } catch (e) {
    // If specific tab name failed on single-tab sheet, retry default first tab
    return await fetchPublicSheetGridGviz(spreadsheetId);
  }
}

/**
 * Parses a percentage cell accurately using both unformatted value and formatted string.
 */
function parseSheetPercentage(rawVal: any, formattedStr?: string): number {
  if (formattedStr && typeof formattedStr === 'string' && formattedStr.includes('%')) {
    return Number(parseIndonesianNumber(formattedStr, { isDecimal: true }).toFixed(2));
  }
  if (typeof rawVal === 'number') {
    if (isNaN(rawVal)) return 0;
    if (Math.abs(rawVal) <= 1.5 && rawVal !== 0) {
      return Number((rawVal * 100).toFixed(2));
    }
    return Number(rawVal.toFixed(2));
  }
  return Number(parseIndonesianNumber(rawVal, { isPercent: true }).toFixed(2));
}

/**
 * Fetches and parses all trade records and active asset summaries from tab INVESTING / INVESTMENT (A1:Z200).
 * Supports both authenticated OAuth and direct public Google Sheet links without login.
 */
export async function fetchInvestingSheetTrades(
  spreadsheetId: string,
  accessToken?: string | null,
  preferredTabTitle?: string
): Promise<{ tabTitle: string; sheetId?: number; trades: TradeRecord[]; activeSummaries: ActiveAssetSummary[] }> {
  const tabInfo = await findInvestingTabName(spreadsheetId, accessToken, preferredTabTitle);
  if (!tabInfo) {
    throw new Error('Tab Jurnal Investasi belum ditemukan pada Google Spreadsheet ini');
  }

  const safeRange = formatSheetRange(tabInfo.title, 'A1:Z200');
  const { unformatted: rows, formatted: fmtRows } = await fetchInvestingGridDual(
    spreadsheetId,
    safeRange,
    accessToken,
    tabInfo.title
  );

  const trades: TradeRecord[] = [];
  const activeSummaries: ActiveAssetSummary[] = [];

  if (!rows || rows.length === 0) {
    return { tabTitle: tabInfo.title, sheetId: tabInfo.sheetId, trades, activeSummaries };
  }

  // 1. Locate trade header row dynamically (limiting search to columns 0..14 so we never confuse with P..U summary headers)
  let headerRowIndex = 0;
  let colType = 0;
  let colAsset = 1;
  let colNominal = 2;
  let colKurs = 3;
  let colJumlah = 4;
  let colEntryDate = 5;
  let colExitDate = 6;
  let colEntryPrice = 7;
  let colExitPrice = 8;
  let colPnl = 9;
  let colSpread = 10;
  let colLaba = 11;
  let colStatus = 12; // In user sheet: "Notes"
  let colNilaiAset = 13;

  for (let r = 0; r < Math.min(12, rows.length); r++) {
    const row = rows[r];
    if (!row) continue;
    const tradeCols = row.slice(0, 15).map((c) => String(c || '').toLowerCase().trim());

    const hasType = tradeCols.findIndex((c) => c === 'type' || c === 'tipe' || c.includes('type'));
    const hasAsset = tradeCols.findIndex((c) => c === 'asset' || c === 'aset' || c.includes('ticker') || c.includes('simbol'));
    const hasNominal = tradeCols.findIndex((c) => c.includes('nominal') || c.includes('modal'));

    if (hasType >= 0 && (hasAsset >= 0 || hasNominal >= 0)) {
      headerRowIndex = r;
      colType = hasType;
      if (hasAsset >= 0) colAsset = hasAsset;
      if (hasNominal >= 0) colNominal = hasNominal;

      const fKurs = tradeCols.findIndex((c) => c.includes('kurs') || c.includes('rate'));
      if (fKurs >= 0) colKurs = fKurs;

      const fJumlah = tradeCols.findIndex((c) => c.includes('jumlah') || c.includes('qty') || c.includes('unit') || c.includes('lot'));
      if (fJumlah >= 0) colJumlah = fJumlah;

      const fEntryDate = tradeCols.findIndex((c) => c.includes('entry date') || c.includes('tgl beli') || c.includes('tgl entry'));
      if (fEntryDate >= 0) colEntryDate = fEntryDate;

      const fExitDate = tradeCols.findIndex((c) => c.includes('exit date') || c.includes('tgl jual') || c.includes('tgl exit'));
      if (fExitDate >= 0) colExitDate = fExitDate;

      const fEntryPrice = tradeCols.findIndex((c) => c.includes('entry price') || c.includes('harga beli') || c.includes('avg buy'));
      if (fEntryPrice >= 0) colEntryPrice = fEntryPrice;

      const fExitPrice = tradeCols.findIndex((c) => c.includes('exit price') || c.includes('harga jual') || c.includes('current price'));
      if (fExitPrice >= 0) colExitPrice = fExitPrice;

      const fPnl = tradeCols.findIndex((c) => c === 'pnl' || c.includes('pnl') || c.includes('roi') || c.includes('return'));
      if (fPnl >= 0) colPnl = fPnl;

      const fSpread = tradeCols.findIndex((c) => c.includes('spread') || c.includes('fee') || c.includes('pajak'));
      if (fSpread >= 0) colSpread = fSpread;

      const fLaba = tradeCols.findIndex((c) => c.includes('laba') || c.includes('profit') || c.includes('net pnl'));
      if (fLaba >= 0) colLaba = fLaba;

      const fStatus = tradeCols.findIndex((c) => c.includes('notes') || c.includes('status') || c.includes('note') || c.includes('keterangan'));
      if (fStatus >= 0) colStatus = fStatus;

      const fNilaiAset = tradeCols.findIndex((c) => c.includes('nilai aset') || c.includes('valuasi') || c.includes('value'));
      if (fNilaiAset >= 0) colNilaiAset = fNilaiAset;

      break;
    }
  }

  // 2. Parse trades starting right after header row
  for (let i = headerRowIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    const fmtRow = fmtRows[i] || [];
    if (!row || row.length === 0) continue;
    const rowIndex = i + 1; // 1-indexed row number in Google Sheets

    const rawType = (row[colType] ?? fmtRow[colType] ?? '').toString().trim().toUpperCase();
    const asset = (row[colAsset] ?? fmtRow[colAsset] ?? '').toString().trim().toUpperCase();

    // Skip non-trade rows (e.g. header echoes, totals, dot separators, blank lines)
    if (
      !asset ||
      asset === '-' ||
      asset === '—' ||
      asset === '.' ||
      asset === 'ASSET' ||
      asset.includes('TOTAL') ||
      asset.includes('TYPE') ||
      asset.includes('TRANSPORT')
    ) {
      continue;
    }
    if (rawType !== 'BUY' && rawType !== 'SELL') continue;

    const type: TradeType = rawType === 'SELL' ? 'SELL' : 'BUY';
    const nominalIdr = Math.round(parseIndonesianNumber(row[colNominal], { isCurrency: true }));
    if (nominalIdr <= 0) continue;

    const rawKursVal = row[colKurs];
    const parsedKurs = parseIndonesianNumber(rawKursVal, { isKurs: true });
    // If asset is GOLD or Kurs cell is empty/1, keep kurs = 1 (IDR-denominated asset); otherwise use parsedKurs
    const isIdrAsset = asset === 'GOLD' || asset.includes('EMAS') || asset.includes('IDR');
    const kurs = parsedKurs > 1 ? parsedKurs : isIdrAsset ? 1 : 17890;

    const jumlah = parseIndonesianNumber(row[colJumlah], { isDecimal: true }) || 0;

    // Prefer formatted date string if available (e.g. "5-Jan-2026"), or serial number conversion via parseDateToIso
    const entryDate = parseDateToIso(fmtRow[colEntryDate] || row[colEntryDate]);
    const exitDate = parseDateToIso(fmtRow[colExitDate] || row[colExitDate]);

    const entryPrice = parseIndonesianNumber(row[colEntryPrice], { isDecimal: true });
    const exitPrice = parseIndonesianNumber(row[colExitPrice], { isDecimal: true });

    // Status: Check column 12 (Notes/Status), or fallback based on Nilai Aset / exitDate
    const rawStatus = (row[colStatus] ?? fmtRow[colStatus] ?? '').toString().trim().toLowerCase();
    const rawNilaiAsetCell = parseIndonesianNumber(row[colNilaiAset], { isCurrency: true });

    let status: TradeStatus = 'Floating';
    if (rawStatus.includes('real') || rawStatus.includes('closed') || rawStatus.includes('jual') || rawStatus.includes('sold')) {
      status = 'Realized';
    } else if (rawStatus.includes('float') || rawStatus.includes('open') || rawStatus.includes('hold') || rawStatus.includes('aktif')) {
      status = 'Floating';
    } else if (rawNilaiAsetCell > 0 && !exitDate) {
      status = 'Floating';
    } else if (exitDate) {
      status = 'Realized';
    }

    // Calculate fallback metrics in case any formula column in Google Sheet is blank
    const fallbackMetrics = calculateTradeMetrics({
      nominalIdr,
      entryPrice,
      exitPrice,
      status,
      type
    });

    const hasSheetPnl = row[colPnl] !== undefined && row[colPnl] !== '';
    const pnlPercent = hasSheetPnl
      ? parseSheetPercentage(row[colPnl], fmtRow[colPnl])
      : fallbackMetrics.pnlPercent;

    const hasSheetSpread = row[colSpread] !== undefined && row[colSpread] !== '';
    const spreadCost = hasSheetSpread
      ? Math.round(parseIndonesianNumber(row[colSpread], { isCurrency: true }))
      : fallbackMetrics.spreadCost;

    const hasSheetLaba = row[colLaba] !== undefined && row[colLaba] !== '';
    const labaBersih = hasSheetLaba
      ? Math.round(parseIndonesianNumber(row[colLaba], { isCurrency: true }))
      : fallbackMetrics.labaBersih;

    const hasSheetNilaiAset = row[colNilaiAset] !== undefined && row[colNilaiAset] !== '';
    const nilaiAset =
      status === 'Floating'
        ? hasSheetNilaiAset && rawNilaiAsetCell > 0
          ? Math.round(rawNilaiAsetCell)
          : Math.round(nominalIdr + labaBersih)
        : 0;

    trades.push({
      id: `trade-row-${rowIndex}-${asset}`,
      rowIndex,
      type,
      asset,
      nominalIdr,
      kurs,
      jumlah,
      entryDate,
      exitDate,
      entryPrice,
      exitPrice,
      pnlPercent,
      spreadCost,
      labaBersih,
      status,
      nilaiAset
    });
  }

  // 3. Parse Active Summary Table from columns O..Z (typically P=15, Q=16, R=17, S=18, T=19) INDEPENDENTLY of trades
  let sumHeaderRow = -1;
  let sumColAsset = 15; // Col P
  let sumColAvgBuy = 16; // Col Q
  let sumColPriceNow = 17; // Col R
  let sumColPnl = 18; // Col S
  let sumColValue = 19; // Col T

  for (let r = 0; r < Math.min(15, rows.length); r++) {
    const row = rows[r];
    if (!row) continue;
    for (let c = 13; c < Math.min(25, row.length); c++) {
      const cell = String(row[c] || '').toLowerCase().trim();
      if (cell === 'asset' || cell === 'ticker' || cell === 'aset' || cell === 'simbol') {
        // Confirm adjacent columns look like summary headers (average buy, price now, pnl, value)
        const next1 = String(row[c + 1] || '').toLowerCase().trim();
        const next2 = String(row[c + 2] || '').toLowerCase().trim();
        if (next1.includes('avg') || next1.includes('average') || next1.includes('buy') || next2.includes('price') || next2.includes('harga')) {
          sumHeaderRow = r;
          sumColAsset = c;
          sumColAvgBuy = c + 1;
          sumColPriceNow = c + 2;
          sumColPnl = c + 3;
          sumColValue = c + 4;

          // Dynamically map exact summary columns if headers vary slightly
          for (let sc = c + 1; sc <= Math.min(row.length - 1, c + 6); sc++) {
            const hText = String(row[sc] || '').toLowerCase().trim();
            if (hText.includes('avg') || hText.includes('average') || hText.includes('beli')) {
              sumColAvgBuy = sc;
            } else if (hText.includes('now') || hText.includes('current') || hText.includes('sekarang') || (hText.includes('price') && !hText.includes('avg'))) {
              sumColPriceNow = sc;
            } else if (hText.includes('pnl') || hText.includes('roi') || hText.includes('%')) {
              sumColPnl = sc;
            } else if (hText.includes('value') || hText.includes('total') || hText.includes('nilai') || hText.includes('idr')) {
              sumColValue = sc;
            }
          }
          break;
        }
      }
    }
    if (sumHeaderRow >= 0) break;
  }

  const startSummaryRow = sumHeaderRow >= 0 ? sumHeaderRow + 1 : 1;
  for (let i = startSummaryRow; i < rows.length; i++) {
    const row = rows[i];
    const fmtRow = fmtRows[i] || [];
    if (!row || row.length <= sumColAsset) continue;

    const sumAsset = (row[sumColAsset] ?? fmtRow[sumColAsset] ?? '').toString().trim().toUpperCase();
    if (!sumAsset) continue;

    // Stop reading summary table if we hit GRAND TOTAL / TOTAL row
    if (sumAsset.includes('TOTAL') || sumAsset === 'GRAND TOTAL' || sumAsset === 'JUMLAH') {
      break;
    }

    if (
      sumAsset !== 'ASSET' &&
      sumAsset !== 'TICKER' &&
      sumAsset !== 'BROKER' &&
      sumAsset !== '-' &&
      sumAsset !== '—' &&
      sumAsset !== '.' &&
      !sumAsset.includes('TYPE') &&
      !sumAsset.includes('NOTES')
    ) {
      const avgBuy = parseIndonesianNumber(row[sumColAvgBuy], { isDecimal: true });
      const priceNow = parseIndonesianNumber(row[sumColPriceNow], { isDecimal: true });

      const hasSumPnl = row[sumColPnl] !== undefined && row[sumColPnl] !== '';
      const sumPnl = hasSumPnl
        ? parseSheetPercentage(row[sumColPnl], fmtRow[sumColPnl])
        : avgBuy > 0 && priceNow > 0
          ? Number((((priceNow - avgBuy) / avgBuy) * 100).toFixed(2))
          : 0;

      // Check sumColValue; if 0 and sumColPnl actually holds IDR value (4-column layout), handle gracefully
      let valueTotal = Math.round(parseIndonesianNumber(row[sumColValue], { isCurrency: true }));
      if (valueTotal === 0 && sumColValue !== sumColPnl) {
        // Check if value is in the next column or if floating trades for this asset exist
        const nextColVal = Math.round(parseIndonesianNumber(row[sumColValue + 1], { isCurrency: true }));
        if (nextColVal > 10000) {
          valueTotal = nextColVal;
        }
      }

      // If valueTotal is still 0, compute from matching floating trades in column N
      if (valueTotal === 0 && trades.length > 0) {
        const matchingFloating = trades.filter(
          (t) => t.status === 'Floating' && t.asset.toUpperCase() === sumAsset
        );
        valueTotal = matchingFloating.reduce((s, t) => s + (t.nilaiAset || t.nominalIdr), 0);
      }

      if (avgBuy > 0 || priceNow > 0 || valueTotal > 0) {
        activeSummaries.push({
          asset: sumAsset,
          avgBuy: Number(avgBuy.toFixed(2)),
          priceNow: Number(priceNow.toFixed(2)),
          pnlPercent: sumPnl,
          valueTotalIdr: valueTotal,
          rowIndex: i + 1
        });
      }
    }
  }

  // 4. Fallback: If no explicit active summaries table found in columns P..T, derive accurately from floating trades using unit-weighted USD/IDR prices
  if (activeSummaries.length === 0 && trades.length > 0) {
    const floatingTrades = trades.filter((t) => t.status === 'Floating');
    const assetMap = new Map<
      string,
      {
        totalNominalIdr: number;
        totalUnits: number;
        weightedEntryPriceSum: number;
        latestPrice: number;
        totalValueIdr: number;
        totalLabaIdr: number;
      }
    >();

    floatingTrades.forEach((t) => {
      const asset = t.asset.toUpperCase();
      const units = t.jumlah > 0 ? t.jumlah : 1;
      const existing = assetMap.get(asset) || {
        totalNominalIdr: 0,
        totalUnits: 0,
        weightedEntryPriceSum: 0,
        latestPrice: 0,
        totalValueIdr: 0,
        totalLabaIdr: 0
      };
      existing.totalNominalIdr += t.nominalIdr;
      existing.totalUnits += units;
      existing.weightedEntryPriceSum += t.entryPrice * units;
      if (t.exitPrice > 0) {
        existing.latestPrice = t.exitPrice;
      } else if (existing.latestPrice === 0) {
        existing.latestPrice = t.entryPrice;
      }
      existing.totalValueIdr += t.nilaiAset || (t.nominalIdr + t.labaBersih);
      existing.totalLabaIdr += t.labaBersih;
      assetMap.set(asset, existing);
    });

    assetMap.forEach((data, asset) => {
      const avgBuy = data.totalUnits > 0 ? data.weightedEntryPriceSum / data.totalUnits : 0;
      const priceNow = data.latestPrice || avgBuy;
      const pnlPercent = avgBuy > 0 ? ((priceNow - avgBuy) / avgBuy) * 100 : 0;
      activeSummaries.push({
        asset,
        avgBuy: Number(avgBuy.toFixed(2)),
        priceNow: Number(priceNow.toFixed(2)),
        pnlPercent: Number(pnlPercent.toFixed(2)),
        valueTotalIdr: Math.round(data.totalValueIdr)
      });
    });
  }

  return { tabTitle: tabInfo.title, sheetId: tabInfo.sheetId, trades, activeSummaries };
}

/**
 * Converts ActiveAssetSummary[] or derived trade holdings into InvestmentAsset[] for the Portfolio page.
 */
export function activeSummariesToInvestmentAssets(
  summaries: ActiveAssetSummary[],
  trades: TradeRecord[] = []
): import('../types').InvestmentAsset[] {
  if (!summaries || summaries.length === 0) return [];
  const palette = [
    '#38bdf8', // sky-400
    '#818cf8', // indigo-400
    '#34d399', // emerald-400
    '#f472b6', // pink-400
    '#fbbf24', // amber-400
    '#a78bfa', // violet-400
    '#f87171', // red-400
    '#2dd4bf', // teal-400
    '#fb923c'  // orange-400
  ];

  const totalValue = summaries.reduce((acc, s) => acc + (Number(s.valueTotalIdr) || 0), 0);

  return summaries.map((s, idx) => {
    const val = Number(s.valueTotalIdr) || 0;
    const alokasi = totalValue > 0 ? Number(((val / totalValue) * 100).toFixed(1)) : 0;
    // Active working DCA capital: sum of nominalIdr of Floating BUY trades for this asset
    const floatingAssetTrades = trades.filter(
      (t) => t.asset.toUpperCase() === s.asset.toUpperCase() && t.status === 'Floating'
    );
    const totalDCA =
      floatingAssetTrades.length > 0
        ? floatingAssetTrades.reduce((sum, t) => sum + (Number(t.nominalIdr) || 0), 0)
        : trades
            .filter((t) => t.asset.toUpperCase() === s.asset.toUpperCase() && t.type === 'BUY')
            .reduce((sum, t) => sum + (Number(t.nominalIdr) || 0), 0);

    return {
      nama: s.asset,
      nilaiAkhirBulan: val,
      depositWd: totalDCA,
      alokasiPercent: alokasi,
      warna: palette[idx % palette.length]
    };
  });
}

/**
 * Synchronizes an investment asset directly to the active summary table (columns P..T)
 * in the INVESTMENT tab of Google Sheets.
 */
export async function syncActiveAssetToInvestingSheet(
  spreadsheetId: string,
  tabTitle: string,
  oldAssetName: string,
  asset: {
    nama: string;
    nilaiAkhirBulan: number;
    depositWd?: number;
    avgBuy?: number;
    priceNow?: number;
    pnlPercent?: number;
  },
  accessToken: string
): Promise<{ updated: boolean; rowIndex?: number }> {
  const targetOld = (oldAssetName || '').trim().toUpperCase();
  const safeName = asset.nama.trim().toUpperCase();
  const safeAmount = Math.round(Number(asset.nilaiAkhirBulan) || 0);

  const safeRange = formatSheetRange(tabTitle, 'P1:T200');
  const rows = await fetchSheetValues(spreadsheetId, safeRange, accessToken, true);
  let targetRow = -1;
  let firstEmptyRow = -1;

  if (rows && rows.length > 0) {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const cell = (row?.[0] || '').toString().trim().toUpperCase();
      if (targetOld && cell === targetOld) {
        targetRow = i + 1;
        break;
      }
      if (!targetOld && safeName && cell === safeName) {
        targetRow = i + 1;
        break;
      }
      if (!cell && firstEmptyRow === -1 && i > 0) {
        firstEmptyRow = i + 1;
      }
    }
  }

  if (targetRow > 0) {
    const updateRange = formatSheetRange(tabTitle, `P${targetRow}:T${targetRow}`);
    const rowVals = [
      safeName,
      asset.avgBuy ?? '',
      asset.priceNow ?? '',
      asset.pnlPercent !== undefined ? `${asset.pnlPercent}%` : '',
      safeAmount
    ];
    const putRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(updateRange)}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ values: [rowVals] })
      }
    );
    if (!putRes.ok) {
      throw await createSheetsApiError(putRes, `Gagal memperbarui aset "${safeName}" di tab ${tabTitle}.`);
    }
    return { updated: true, rowIndex: targetRow };
  } else {
    const appendRow = firstEmptyRow > 0 ? firstEmptyRow : Math.max(2, (rows?.length || 1) + 1);
    const appendRange = formatSheetRange(tabTitle, `P${appendRow}:T${appendRow}`);
    const rowVals = [
      safeName,
      asset.avgBuy ?? 0,
      asset.priceNow ?? 0,
      '0%',
      safeAmount
    ];
    const putRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(appendRange)}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ values: [rowVals] })
      }
    );
    if (!putRes.ok) {
      throw await createSheetsApiError(putRes, `Gagal menambahkan aset "${safeName}" ke tab ${tabTitle}.`);
    }
    return { updated: true, rowIndex: appendRow };
  }
}

/**
 * Clears an active asset row from columns P..T in the Google Sheet.
 */
export async function deleteActiveAssetFromInvestingSheet(
  spreadsheetId: string,
  tabTitle: string,
  assetName: string,
  accessToken: string
): Promise<boolean> {
  const targetName = (assetName || '').trim().toUpperCase();
  const safeRange = formatSheetRange(tabTitle, 'P1:T200');
  const rows = await fetchSheetValues(spreadsheetId, safeRange, accessToken, true);
  if (!rows || rows.length === 0) return false;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const cell = (row?.[0] || '').toString().trim().toUpperCase();
    if (cell === targetName) {
      const rowNum = i + 1;
      const clearRange = formatSheetRange(tabTitle, `P${rowNum}:T${rowNum}`);
      const clearRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(clearRange)}:clear`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({})
        }
      );
      if (!clearRes.ok) {
        throw await createSheetsApiError(clearRes, `Gagal menghapus aset "${targetName}" dari tab ${tabTitle}.`);
      }
      return true;
    }
  }
  return false;
}

/**
 * Resolves exact 1-based rowIndex for a trade record in columns A..N via OAuth.
 */
export async function resolveInvestingTradeRowIndex(
  spreadsheetId: string,
  tabTitle: string,
  trade: TradeRecord,
  accessToken: string
): Promise<number | null> {
  const safeRange = formatSheetRange(tabTitle, 'A1:N500');
  const rows = await fetchSheetValues(spreadsheetId, safeRange, accessToken, true);
  if (!rows || rows.length === 0) return trade.rowIndex || null;

  const targetAsset = (trade.asset || '').trim().toUpperCase();
  const targetType = (trade.type || '').trim().toUpperCase();
  const targetNominal = Math.round(Number(trade.nominalIdr) || 0);

  // 1. Verify provided rowIndex first
  if (trade.rowIndex && trade.rowIndex >= 2 && trade.rowIndex <= rows.length) {
    const row = rows[trade.rowIndex - 1] || [];
    const rType = String(row[0] || '').trim().toUpperCase();
    const rAsset = String(row[1] || '').trim().toUpperCase();
    if (rAsset === targetAsset && (!targetType || rType === targetType)) {
      return trade.rowIndex;
    }
  }

  // 2. Scan rows for matching asset + type + nominal
  for (let i = rows.length - 1; i >= 1; i--) {
    const row = rows[i] || [];
    const rType = String(row[0] || '').trim().toUpperCase();
    const rAsset = String(row[1] || '').trim().toUpperCase();
    const rNominal = Math.round(parseIndonesianNumber(row[2], { isCurrency: true }));
    if (rAsset === targetAsset && rType === targetType && Math.abs(rNominal - targetNominal) <= 5) {
      return i + 1;
    }
  }

  return trade.rowIndex || null;
}

/**
 * Appends a new trade to the sheet tab.
 */
export async function appendInvestingTrade(
  spreadsheetId: string,
  tabTitle: string,
  trade: TradeRecord,
  accessToken: string
): Promise<{ rowIndex?: number }> {
  const rowValues = [tradeToRowValues(trade)];

  try {
    const safeRange = formatSheetRange(tabTitle, 'A1:B500');
    const existing = await fetchSheetValues(spreadsheetId, safeRange, accessToken, true);
    let targetRow = Math.max(2, (existing?.length || 1) + 1);

    for (let r = existing.length - 1; r >= 0; r--) {
      const row = existing[r];
      const col0 = (row?.[0] || '').toString().trim().toUpperCase();
      const col1 = (row?.[1] || '').toString().trim().toUpperCase();
      if (col0 === 'BUY' || col0 === 'SELL' || col1 === 'BUY' || col1 === 'SELL') {
        targetRow = r + 2; // Place immediately below last BUY/SELL record
        break;
      }
    }

    const writeRange = formatSheetRange(tabTitle, `A${targetRow}:N${targetRow}`);
    const putRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(writeRange)}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ values: rowValues })
      }
    );

    if (putRes.ok) {
      return { rowIndex: targetRow };
    }

    if (putRes.status === 401 || putRes.status === 403) {
      throw await createSheetsApiError(putRes, 'Gagal menulis transaksi trading ke Google Sheets.');
    }
  } catch (scanErr) {
    if (scanErr instanceof SheetsApiError && (scanErr.isAuthError || scanErr.isPermissionError)) {
      throw scanErr;
    }
    console.warn('Smart append scan failed, falling back to append API:', scanErr);
  }

  // Fallback: standard append endpoint
  const appendRange = formatSheetRange(tabTitle, 'A:N');
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(appendRange)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ values: rowValues })
    }
  );

  if (!res.ok) {
    throw await createSheetsApiError(res, 'Gagal menambahkan trade ke Google Sheets.');
  }

  const resJson = await res.json();
  let rowIndex: number | undefined;
  const updatedRange = resJson?.updates?.updatedRange;
  if (updatedRange) {
    const match = updatedRange.match(/[A-Z]+(\d+):[A-Z]+(\d+)/);
    if (match && match[1]) {
      rowIndex = parseInt(match[1], 10);
    }
  }

  return { rowIndex };
}

/**
 * Updates a specific trade row (A{row}:N{row}).
 */
export async function updateInvestingTrade(
  spreadsheetId: string,
  tabTitle: string,
  rowIndex: number,
  trade: TradeRecord,
  accessToken: string
) {
  const rowValues = [tradeToRowValues(trade)];
  const safeRange = formatSheetRange(tabTitle, `A${rowIndex}:N${rowIndex}`);

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(safeRange)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ values: rowValues })
    }
  );

  if (!res.ok) {
    throw await createSheetsApiError(res, 'Gagal memperbarui trade di Google Sheets.');
  }

  return await res.json();
}

/**
 * Deletes or clears a trade row in tab.
 */
export async function deleteInvestingTrade(
  spreadsheetId: string,
  tabTitle: string,
  rowIndex: number,
  sheetId: number | undefined,
  accessToken: string
) {
  if (typeof sheetId === 'number') {
    const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId,
                dimension: 'ROWS',
                startIndex: rowIndex - 1,
                endIndex: rowIndex
              }
            }
          }
        ]
      })
    });

    if (res.ok) {
      return await res.json();
    }
    if (res.status === 401 || res.status === 403) {
      throw await createSheetsApiError(res, 'Gagal menghapus baris trade dari Google Sheets.');
    }
  }

  // Fallback: Clear row values
  const safeRange = formatSheetRange(tabTitle, `A${rowIndex}:N${rowIndex}`);
  const clearRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(safeRange)}:clear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({})
    }
  );

  if (!clearRes.ok) {
    throw await createSheetsApiError(clearRes, 'Gagal menghapus baris dari Google Sheets.');
  }

  return await clearRes.json();
}

/**
 * Exact 10 transactions matching the user's real Google Sheet.
 */
export const INITIAL_INVESTING_TRADES: TradeRecord[] = [
  {
    id: 'trade-row-2-GOLD',
    rowIndex: 2,
    type: 'BUY',
    asset: 'GOLD',
    nominalIdr: 10000000,
    kurs: 1,
    jumlah: 3.8,
    entryDate: '2026-01-05',
    exitDate: '2026-01-29',
    entryPrice: 2630000,
    exitPrice: 3110000,
    pnlPercent: 18.25,
    spreadCost: -109060,
    labaBersih: 1714940,
    status: 'Realized',
    nilaiAset: 0
  },
  {
    id: 'trade-row-3-MSFT',
    rowIndex: 3,
    type: 'BUY',
    asset: 'MSFT',
    nominalIdr: 14800000,
    kurs: 17716,
    jumlah: 1.94,
    entryDate: '2026-05-19',
    exitDate: '2026-06-11',
    entryPrice: 426.0,
    exitPrice: 389.6,
    pnlPercent: -8.54,
    spreadCost: -140157,
    labaBersih: -1404758,
    status: 'Realized',
    nilaiAset: 0
  },
  {
    id: 'trade-row-4-SPCX',
    rowIndex: 4,
    type: 'BUY',
    asset: 'SPCX',
    nominalIdr: 6110000,
    kurs: 17860,
    jumlah: 2.0,
    entryDate: '2026-06-12',
    exitDate: '2026-06-17',
    entryPrice: 172.0,
    exitPrice: 209.0,
    pnlPercent: 21.51,
    spreadCost: -68047,
    labaBersih: 1246314,
    status: 'Realized',
    nilaiAset: 0
  },
  {
    id: 'trade-row-5-WDC',
    rowIndex: 5,
    type: 'BUY',
    asset: 'WDC',
    nominalIdr: 6260000,
    kurs: 17890,
    jumlah: 0.635,
    entryDate: '2026-07-22',
    exitDate: '2026-06-27',
    entryPrice: 550.0,
    exitPrice: 493.0,
    pnlPercent: -10.36,
    spreadCost: -59243,
    labaBersih: -708007,
    status: 'Realized',
    nilaiAset: 0
  },
  {
    id: 'trade-row-6-NVDA',
    rowIndex: 6,
    type: 'BUY',
    asset: 'NVDA',
    nominalIdr: 4850000,
    kurs: 17890,
    jumlah: 1.3,
    entryDate: '2026-07-22',
    exitDate: '',
    entryPrice: 207.7,
    exitPrice: 227.2,
    pnlPercent: 9.39,
    spreadCost: -24152,
    labaBersih: 431425,
    status: 'Floating',
    nilaiAset: 5286586
  },
  {
    id: 'trade-row-7-QCOM',
    rowIndex: 7,
    type: 'BUY',
    asset: 'QCOM',
    nominalIdr: 3635000,
    kurs: 17890,
    jumlah: 1.15,
    entryDate: '2026-07-22',
    exitDate: '2026-07-30',
    entryPrice: 176.0,
    exitPrice: 157.0,
    pnlPercent: -10.80,
    spreadCost: -34255,
    labaBersih: -426670,
    status: 'Realized',
    nilaiAset: 0
  },
  {
    id: 'trade-row-8-SPCX',
    rowIndex: 8,
    type: 'BUY',
    asset: 'SPCX',
    nominalIdr: 3147000,
    kurs: 18140,
    jumlah: 1.5,
    entryDate: '2026-07-28',
    exitDate: '',
    entryPrice: 116.0,
    exitPrice: 149.2,
    pnlPercent: 28.66,
    spreadCost: -15782,
    labaBersih: 885996,
    status: 'Floating',
    nilaiAset: 4006646
  },
  {
    id: 'trade-row-9-QQQ',
    rowIndex: 9,
    type: 'BUY',
    asset: 'QQQ',
    nominalIdr: 5710000,
    kurs: 18033,
    jumlah: 0.465,
    entryDate: '2026-07-30',
    exitDate: '',
    entryPrice: 681.0,
    exitPrice: 737.9,
    pnlPercent: 8.36,
    spreadCost: -28552,
    labaBersih: 448790,
    status: 'Floating',
    nilaiAset: 6141474
  },
  {
    id: 'trade-row-10-SPCX',
    rowIndex: 10,
    type: 'BUY',
    asset: 'SPCX',
    nominalIdr: 2012000,
    kurs: 17767,
    jumlah: 0.8,
    entryDate: '2026-08-27',
    exitDate: '',
    entryPrice: 141.0,
    exitPrice: 149.2,
    pnlPercent: 5.84,
    spreadCost: -10021,
    labaBersih: 107560,
    status: 'Floating',
    nilaiAset: 2136878
  },
  {
    id: 'trade-row-11-MSTR',
    rowIndex: 11,
    type: 'BUY',
    asset: 'MSTR',
    nominalIdr: 2000000,
    kurs: 17980,
    jumlah: 0.7,
    entryDate: '2026-09-28',
    exitDate: '',
    entryPrice: 158.5,
    exitPrice: 154.7,
    pnlPercent: -2.42,
    spreadCost: -9974,
    labaBersih: -58302,
    status: 'Floating',
    nilaiAset: 1946677
  }
];

/**
 * Exact summary of active floating assets matching columns P~T from user's sheet.
 */
export const DEFAULT_ACTIVE_ASSETS: ActiveAssetSummary[] = [
  {
    asset: 'NVDA',
    avgBuy: 207.7,
    priceNow: 227.2,
    pnlPercent: 9.39,
    valueTotalIdr: 5286586
  },
  {
    asset: 'SPCX',
    avgBuy: 124.7,
    priceNow: 149.2,
    pnlPercent: 19.68,
    valueTotalIdr: 6143524
  },
  {
    asset: 'QQQ',
    avgBuy: 681.0,
    priceNow: 737.9,
    pnlPercent: 8.36,
    valueTotalIdr: 6141474
  },
  {
    asset: 'MSTR',
    avgBuy: 158.5,
    priceNow: 154.7,
    pnlPercent: -2.42,
    valueTotalIdr: 1937799
  }
];
