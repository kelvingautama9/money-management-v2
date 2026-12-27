import {
  Transaction,
  SheetSummary,
  InvestmentAsset,
  InvestmentHistory,
  AccountBalance,
  PortfolioLogData,
  PortfolioLogSlot,
  PortfolioLogYearlySummary
} from '../types';
import { normalizeMonthTitleCase } from './sheetStyles';
import {
  isUtilitySheetTab,
  isPortfolioLogTab,
  MONTH_FULL_NAMES,
  MONTH_ORDER_MAP,
  parseMonthTab
} from './dateUtils';

export { normalizeMonthTitleCase };

export function getStandardAssetColor(name: string, index: number = 0): string {
  const n = (name || '').toLowerCase();
  if (n.includes('pluang') || n.includes('saham') || n.includes('reksadana')) return '#38bdf8'; // Sky
  if (n.includes('valas') || n.includes('usd') || n.includes('bca')) return '#34d399'; // Emerald
  if (n.includes('usdt') || n.includes('binance') || n.includes('kripto') || n.includes('crypto')) return '#fbbf24'; // Amber
  if (n.includes('bibit')) return '#10b981';
  if (n.includes('ajaib')) return '#06b6d4';
  if (n.includes('gold') || n.includes('emas')) return '#eab308';
  const palette = ['#38bdf8', '#34d399', '#fbbf24', '#a855f7', '#f43f5e', '#6366f1', '#14b8a6'];
  return palette[index % palette.length];
}

/**
 * Extracts Google Spreadsheet ID from a URL or raw ID string.
 * Supports /spreadsheets/d/{id}, /spreadsheets/u/0/d/{id}, /d/{id}, and raw IDs.
 */
export function extractSpreadsheetId(input: string): string {
  if (!input) return '';
  const trimmed = input.trim();
  const match = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  const cleaned = trimmed
    .replace(/^https?:\/\/[^/]+\//, '')
    .split('?')[0]
    .split('#')[0]
    .split('/')[0];
  return cleaned || trimmed;
}

/**
 * Saves the connected Google Sheet ID & title to both localStorage and browser cookies (1 year expiry)
 * so the link stays permanently attached across reloads and sessions without requiring Google Login.
 */
export function savePersistedSheetLink(idOrUrl: string, title: string = 'INVESTMENT'): string {
  const cleanId = extractSpreadsheetId(idOrUrl);
  if (!cleanId) return '';
  try {
    localStorage.setItem('kelvin_financial_sheet_id', cleanId);
    localStorage.setItem('kelvin_financial_spreadsheet_title', title);
  } catch (e) {}
  try {
    if (typeof document !== 'undefined') {
      const maxAge = 60 * 60 * 24 * 365; // 1 year
      document.cookie = `kelvin_sheet_id=${encodeURIComponent(cleanId)}; path=/; max-age=${maxAge}; SameSite=Lax`;
      document.cookie = `kelvin_sheet_title=${encodeURIComponent(title)}; path=/; max-age=${maxAge}; SameSite=Lax`;
    }
  } catch (e) {}
  return cleanId;
}

/**
 * Reads the persisted Google Sheet ID & title from localStorage or browser cookies.
 */
export function getPersistedSheetLink(): { id: string; title: string } {
  let id = '';
  let title = 'INVESTMENT';
  try {
    id = localStorage.getItem('kelvin_financial_sheet_id') || '';
    title = localStorage.getItem('kelvin_financial_spreadsheet_title') || 'INVESTMENT';
  } catch (e) {}

  if ((!id || id.startsWith('1x_SheetsID')) && typeof document !== 'undefined') {
    try {
      const cookies = document.cookie.split(';').map((c) => c.trim());
      for (const c of cookies) {
        if (c.startsWith('kelvin_sheet_id=')) {
          const val = decodeURIComponent(c.substring('kelvin_sheet_id='.length));
          if (val && !val.startsWith('1x_SheetsID')) id = val;
        } else if (c.startsWith('kelvin_sheet_title=')) {
          const val = decodeURIComponent(c.substring('kelvin_sheet_title='.length));
          if (val) title = val;
        }
      }
    } catch (e) {}
  }

  if (id.startsWith('1x_SheetsID')) {
    id = '';
  }
  return { id, title };
}

/**
 * Fetches sheet grid data directly via Google Visualization API (gviz/tq) without requiring OAuth login.
 * Works for any Google Sheet shared via link ("Anyone with the link can view/edit").
 */
export async function fetchPublicSheetGridGviz(
  spreadsheetId: string,
  sheetName?: string,
  range: string = 'A1:Z200'
): Promise<{ rawGrid: any[][]; formattedGrid: string[][]; unformatted: any[][]; formatted: string[][] }> {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  if (!cleanId) return { rawGrid: [], formattedGrid: [], unformatted: [], formatted: [] };

  const cleanSheet = (sheetName || '').replace(/^'|'$/g, '').replace(/''/g, "'");
  const sheetQuery = cleanSheet ? `&sheet=${encodeURIComponent(cleanSheet)}` : '';
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
    cleanId
  )}/gviz/tq?tqx=out:json${sheetQuery}&range=${encodeURIComponent(
    range
  )}&headers=0`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Gagal mengakses link Google Sheet (HTTP ${res.status})`);
  }
  const text = await res.text();
  const startIdx = text.indexOf('{');
  const endIdx = text.lastIndexOf('}');
  if (startIdx === -1 || endIdx === -1) {
    throw new Error('Respons Google Sheet tidak valid atau akses link belum dibuka.');
  }

  const json = JSON.parse(text.substring(startIdx, endIdx + 1));
  if (json.status === 'error') {
    throw new Error(json.errors?.[0]?.detailed_message || 'Tab tidak ditemukan di Google Sheet');
  }

  const table = json.table;
  if (!table || !Array.isArray(table.rows)) {
    return { rawGrid: [], formattedGrid: [], unformatted: [], formatted: [] };
  }

  const rawGrid: any[][] = [];
  const formattedGrid: string[][] = [];

  for (const r of table.rows) {
    const cells = r?.c || [];
    const rawRow: any[] = [];
    const fmtRow: string[] = [];
    for (const cell of cells) {
      if (!cell || (cell.v === null && cell.f === undefined)) {
        rawRow.push('');
        fmtRow.push('');
      } else {
        rawRow.push(cell.v !== null && cell.v !== undefined ? cell.v : cell.f || '');
        fmtRow.push(
          cell.f !== undefined && cell.f !== null
            ? String(cell.f)
            : cell.v !== null && cell.v !== undefined
            ? String(cell.v)
            : ''
        );
      }
    }
    rawGrid.push(rawRow);
    formattedGrid.push(fmtRow);
  }

  return { rawGrid, formattedGrid, unformatted: rawGrid, formatted: formattedGrid };
}

/**
 * Formats a number to Indonesian Rupiah currency string.
 */
export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(amount);
}

/**
 * Parses Indonesian currency strings like "Rp5.916.058", "Rp 200.122", "5.916.058" into a number.
 */
export function parseCurrencyToNumber(val: string | number | undefined): number {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (val === undefined || val === null) return 0;
  let str = val.toString().trim();
  if (!str) return 0;

  // Check for negative indicator: minus (-), en-dash (–), em-dash (—), or accounting parentheses (Rp...)
  const isNegative =
    str.includes('-') ||
    str.includes('–') ||
    str.includes('—') ||
    (str.startsWith('(') && str.endsWith(')'));

  // Remove currency words, parentheses, non-breaking spaces, and leave digits, commas, dots
  str = str.replace(/[^0-9,.]/g, '');
  if (!str) return 0;

  let cleanNumberStr = '';
  if (str.includes('.') && str.includes(',')) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      // Indonesian format: 1.125.940,50
      cleanNumberStr = str.replace(/\./g, '').replace(',', '.');
    } else {
      // US format: 1,125,940.50
      cleanNumberStr = str.replace(/,/g, '');
    }
  } else if (str.includes('.')) {
    const parts = str.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      // Thousands separator like 126.090 or 1.125.940
      cleanNumberStr = parts.join('');
    } else {
      cleanNumberStr = str;
    }
  } else if (str.includes(',')) {
    const parts = str.split(',');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      cleanNumberStr = parts.join('');
    } else {
      cleanNumberStr = str.replace(',', '.');
    }
  } else {
    cleanNumberStr = str;
  }

  const num = parseFloat(cleanNumberStr);
  if (isNaN(num)) return 0;
  return isNegative ? -Math.abs(num) : num;
}

export function colIndexToA1(colIndex: number): string {
  let temp = colIndex;
  let letter = '';
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

export interface ReconciledBudgetMetrics {
  saldoAwal: number;
  budgeting: number;
  totalSaldo: number;
  actualSpend: number;
  sisa: number;
}

/**
 * Reconciles and sanitizes budget category metrics to prevent swapped monthly budget / prior balance,
 * and fixes erroneous calculation where actual spend mistakenly reads total wallet capacity.
 */
export function reconcileBudgetMetrics(
  categoryName: string,
  raw: {
    saldoAwal?: number;
    budgeting?: number;
    totalSaldo?: number;
    actualSpend?: number;
    sisa?: number;
  },
  candidateSlice?: number[]
): ReconciledBudgetMetrics {
  let saldoAwal = raw.saldoAwal ?? 0;
  let budgeting = raw.budgeting ?? 0;
  let totalSaldo = raw.totalSaldo ?? 0;
  let actualSpend = raw.actualSpend ?? 0;
  let sisa = raw.sisa;

  // 1. If we have the 5 sequential numeric columns from the sheet row:
  // Layout in Google Sheet:
  // [Col 0: Saldo Awal / Sisa Bulan Lalu, Col 1: Budgeting Bulanan, Col 2: Total Saldo, Col 3: Actual Spend, Col 4: Sisa]
  if (candidateSlice && candidateSlice.length >= 4) {
    const c1 = candidateSlice[0] ?? 0;
    const c2 = candidateSlice[1] ?? 0;
    const c3 = candidateSlice[2] ?? 0;
    const c4 = candidateSlice[3] ?? 0;
    const c5 = candidateSlice[4];

    // Check if c1 + c2 ≈ c3 (e.g. 200.122 + 300.000 = 500.122)
    if (c3 > 0 && Math.abs((c1 + c2) - c3) <= 10) {
      totalSaldo = c3;
      actualSpend = c4;
      sisa = c5 !== undefined ? c5 : totalSaldo - actualSpend;
      saldoAwal = c1;
      budgeting = c2;
    }
  }

  // 2. Validate totalSaldo = saldoAwal + budgeting
  if (totalSaldo === 0 && (saldoAwal > 0 || budgeting > 0)) {
    totalSaldo = saldoAwal + budgeting;
  }

  // 3. Resolve swapped saldoAwal vs budgeting based on category name hint or roundness
  // E.g. "Budget Listrik (300K/Bulan)": 300K means budgeting = 300.000, not saldoAwal = 300.000
  const kMatch = categoryName.match(/(\d+)\s*k/i);
  if (kMatch) {
    const hint = parseInt(kMatch[1], 10) * 1000;
    if (Math.abs(saldoAwal - hint) <= 100 && Math.abs(budgeting - hint) > 100) {
      const tmp = budgeting;
      budgeting = saldoAwal;
      saldoAwal = tmp;
    }
  } else {
    // If one is clean round thousands and the other has odd balance, clean is budgeting
    if (budgeting % 1000 !== 0 && saldoAwal > 0 && saldoAwal % 10000 === 0 && saldoAwal > budgeting) {
      const tmp = budgeting;
      budgeting = saldoAwal;
      saldoAwal = tmp;
    }
  }

  // Ensure totalSaldo is consistent
  if (totalSaldo === 0 || Math.abs(totalSaldo - (saldoAwal + budgeting)) > 10) {
    totalSaldo = saldoAwal + budgeting;
  }

  // 4. Resolve actualSpend vs sisa
  // If actualSpend mistakenly captured totalSaldo (e.g. actualSpend = 500.122 and sisa = 0)
  if (sisa === undefined || (actualSpend === totalSaldo && totalSaldo > 0 && sisa === 0)) {
    sisa = totalSaldo - actualSpend;
  }

  // Re-verify sisa = totalSaldo - actualSpend
  if (Math.abs((totalSaldo - actualSpend) - (sisa ?? 0)) > 10 && actualSpend > 0) {
    sisa = totalSaldo - actualSpend;
  }

  return {
    saldoAwal,
    budgeting,
    totalSaldo,
    actualSpend,
    sisa: sisa ?? (totalSaldo - actualSpend)
  };
}

function parsePercentageCell(val: any): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') {
    if (isNaN(val)) return 0;
    if (val !== 0 && Math.abs(val) <= 1.5) {
      return Number((val * 100).toFixed(2));
    }
    return Number(val.toFixed(2));
  }
  const str = String(val).trim();
  if (!str) return 0;
  const hasPct = str.includes('%');
  const cleaned = str.replace(/[^0-9.,-]/g, '').replace(',', '.');
  const parsed = parseFloat(cleaned);
  if (isNaN(parsed)) return 0;
  if (!hasPct && parsed !== 0 && Math.abs(parsed) <= 1.5) {
    return Number((parsed * 100).toFixed(2));
  }
  return Number(parsed.toFixed(2));
}

/**
 * Identifies opening balance / carry-over rows (e.g. "Saldo Bulan Lalu", "Saldo Awal", "Modal Awal")
 * even if the user accidentally tagged column D as "Income" during their first recorded month.
 */
export function isOpeningOrCarryOverTransaction(tx: {
  tipe?: string;
  kategori?: string;
  catatan?: string;
}): boolean {
  const tipe = (tx.tipe || '').toLowerCase().trim();
  const kat = (tx.kategori || '').toLowerCase().trim();
  const note = (tx.catatan || '').toLowerCase().trim();

  if (tipe.includes('saldo') || tipe.includes('opening') || tipe.includes('carry')) {
    return true;
  }

  const openingKeywords = [
    'saldo awal',
    'saldo bulan lalu',
    'saldo sebelumnya',
    'sisa bulan lalu',
    'opening balance',
    'initial balance',
    'carry over',
    'carry-over',
    'carryover',
    'modal awal',
    'aset awal',
    'dana awal',
    'saldo bawaan'
  ];

  return openingKeywords.some((kw) => kat.includes(kw) || note.includes(kw));
}

/**
 * Strict validator for wallet/account names so numeric columns (e.g. Nominal IDR "10000000" from INVESTMENT tab),
 * currency strings, percentages, or header labels can NEVER pollute Saldo Rekening.
 */
export function isValidWalletName(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-' || trimmed.includes(',')) return false;

  // Must contain alphabetic characters (rejects pure numbers like "10000000", "14800000", "6110000")
  if (!/[a-zA-Z]/.test(trimmed)) return false;

  // Strip currency prefix ("Rp") and numbers/punctuation — must still have >= 2 real letters
  const lettersOnly = trimmed.replace(/^rp\.?\s*/i, '').replace(/[^a-zA-Z]/g, '');
  if (lettersOnly.length < 2) return false;

  const lower = trimmed.toLowerCase();
  const blockedExact = new Set([
    'akun',
    'nama akun',
    'rekening',
    'sumber wallet',
    'wallet',
    'type',
    'asset',
    'nominal',
    'nominal (idr)',
    'kurs',
    'jumlah',
    'entry date',
    'exit date',
    'entry price',
    'exit price',
    'pnl',
    'pnl (%)',
    'laba bersih',
    'status',
    'buy',
    'sell',
    'realized',
    'floating',
    'income',
    'expense',
    'transfer keluar',
    'transfer masuk',
    'saldo bulan lalu'
  ]);
  if (blockedExact.has(lower)) return false;
  if (
    lower.startsWith('total') ||
    lower.startsWith('subtotal') ||
    lower.startsWith('grand total') ||
    lower.startsWith('dana darurat')
  ) {
    return false;
  }
  return true;
}

/**
 * Detects if a fetched grid is actually the INVESTMENT trading journal tab
 * (which Google GViz silently returns as Tab 0 fallback whenever a requested monthly tab name does not exist).
 */
export function isLikelyInvestmentJournalGrid(rows: any[][]): boolean {
  if (!Array.isArray(rows) || rows.length === 0) return false;

  const headerScanLimit = Math.min(rows.length, 6);
  for (let r = 0; r < headerScanLimit; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const cellsLower = row.map((c) => String(c || '').trim().toLowerCase());
    const hasNominalIdr = cellsLower.some((c) => c.includes('nominal (idr)') || c === 'nominal idr');
    const hasEntryExit = cellsLower.some(
      (c) => c === 'entry date' || c === 'exit date' || c === 'entry price' || c === 'exit price'
    );
    const hasLabaOrSpread = cellsLower.some(
      (c) => c === 'laba bersih' || c.includes('spread') || c === 'average buy'
    );
    const hasTypeAssetKurs =
      cellsLower.includes('type') &&
      cellsLower.includes('asset') &&
      cellsLower.some((c) => c.includes('kurs') || c.includes('nominal'));

    if (hasNominalIdr || hasEntryExit || hasLabaOrSpread || hasTypeAssetKurs) {
      return true;
    }
  }

  // Secondary check: trade rows with BUY/SELL in Col A and large numeric IDR in Col C
  let tradeRowHits = 0;
  const dataScanLimit = Math.min(rows.length, 20);
  for (let r = 1; r < dataScanLimit; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const c0 = String(row[0] || '').trim().toUpperCase();
    const c2 = String(row[2] || '').trim();
    if ((c0 === 'BUY' || c0 === 'SELL') && /^\d[\d.,]*$/.test(c2.replace(/^rp\.?\s*/i, ''))) {
      tradeRowHits += 1;
      if (tradeRowHits >= 2) return true;
    }
  }

  return false;
}

/**
 * Parses both transaction records (columns A..F) and the spreadsheet's precalculated
 * monthly summary tables (columns H..S) from Google Sheets grid data.
 */
export function parseSheetGridData(
  rows: string[][],
  sheetName: string
): { transactions: Transaction[]; summary: SheetSummary } {
  const transactions: Transaction[] = [];
  const summary: SheetSummary = {
    accountNames: [],
    accountBalances: {},
    accountSpendPercents: {}
  };
  const seenAccountClean = new Set<string>();

  if (!rows || rows.length === 0) {
    return { transactions, summary };
  }

  // CRITICAL GUARD: Never parse INVESTMENT trading journal grid as a monthly cashflow sheet
  if (isLikelyInvestmentJournalGrid(rows)) {
    console.warn(`[parseSheetGridData] Ignored INVESTMENT journal grid mistakenly returned for tab "${sheetName}".`);
    return { transactions: [], summary: { hasRealActivity: false } };
  }

  let accountColIndex = -1;
  let readingAccountSection = false;
  let budgetColIndex = -1;
  let readingBudgetSection = false;
  let spendingColIndex = -1;
  let readingSpendingSection = false;
  let historyColIndex = -1;
  let readingHistorySection = false;
  const budgetHeaderMap = {
    name: -1,
    saldoAwal: -1,
    budgeting: -1,
    totalSaldo: -1,
    actualSpend: -1,
    sisa: -1,
    keterangan: -1
  };

  rows.forEach((row, rowIndex) => {
    if (!row || row.length === 0) return;

    // --- 1. Extract Transaction from columns A..F ---
    const col0 = (row[0] || '').toString().trim();
    const col1 = (row[1] || '').toString().trim();
    const col2 = (row[2] || '').toString().trim();
    const col3 = (row[3] || '').toString().trim();
    const col4 = (row[4] || '').toString().trim();
    const col5 = (row[5] || '').toString().trim();

    const isHeaderRow =
      rowIndex === 0 ||
      col1.toLowerCase() === 'kategori' ||
      col2.toLowerCase() === 'akun' ||
      col3.toLowerCase() === 'tipe' ||
      (col0.toLowerCase().includes('bulan') &&
        (col1.toLowerCase().includes('kategori') || col2.toLowerCase().includes('akun')));

    // Only consider valid rows that have real category/account/amount, ignoring black empty separator rows
    const isBlankSeparator = !col1 && !col2 && !col4 && !col5;

    if (!isHeaderRow && !isBlankSeparator && (col1 || col2 || col4 || col5)) {
      const parsedAmount = parseCurrencyToNumber(col4);
      // Only treat as a valid transaction if it has an actual non-zero nominal (or explicit note + category)
      const isTotalRow =
        col0.toLowerCase().startsWith('total') ||
        col1.toLowerCase().startsWith('total') ||
        col1.toLowerCase().startsWith('subtotal');
      const col0Upper = col0.toUpperCase();
      const isTradeRow = col0Upper === 'BUY' || col0Upper === 'SELL';
      const safeAkun = isValidWalletName(col2) ? col2 : '';
      if (!isTotalRow && !isTradeRow && (parsedAmount !== 0 || (Boolean(col1) && Boolean(col5)))) {
        transactions.push({
          id: `sheet-tx-${sheetName}-${rowIndex + 1}`,
          bulan: normalizeMonthTitleCase(col0 || sheetName),
          kategori: col1 || 'Lain-lain',
          akun: safeAkun || 'Bank BCA',
          tipe: (col3 as any) || 'Expense',
          jumlah: parsedAmount,
          catatan: col5 || '',
          rowIndex: rowIndex + 1
        });
      }
    }

    // --- 2. Extract Precalculated Summary from columns G..N ---
    // Section A: Budgeting Categories Section row reading
    if (readingBudgetSection && budgetColIndex >= 0) {
      const budNameCell = (row[budgetColIndex] || '').toString().trim();
      const budLower = budNameCell.toLowerCase();

      // Section terminator
      if (
        !budNameCell ||
        budLower.startsWith('total') ||
        budLower.startsWith('nama akun') ||
        budLower.startsWith('dana darurat') ||
        budLower.startsWith('grand total')
      ) {
        readingBudgetSection = false;
      } else if (!budLower.includes('jenis budgeting') && !budLower.includes('kategori')) {
        // Resolve actual column indices for each metric
        const saldoAwalCol = budgetHeaderMap.saldoAwal >= 0 ? budgetHeaderMap.saldoAwal : budgetColIndex + 1;
        const budgetingCol = budgetHeaderMap.budgeting >= 0 ? budgetHeaderMap.budgeting : budgetColIndex + 2;
        const totalSaldoCol = budgetHeaderMap.totalSaldo >= 0 ? budgetHeaderMap.totalSaldo : budgetColIndex + 3;
        const actualSpendCol = budgetHeaderMap.actualSpend >= 0 ? budgetHeaderMap.actualSpend : budgetColIndex + 4;
        const sisaCol = budgetHeaderMap.sisa >= 0 ? budgetHeaderMap.sisa : budgetColIndex + 5;
        const ketCol = budgetHeaderMap.keterangan >= 0 ? budgetHeaderMap.keterangan : budgetColIndex + 6;

        const candidateSlice = [
          parseCurrencyToNumber(row[budgetColIndex + 1]),
          parseCurrencyToNumber(row[budgetColIndex + 2]),
          parseCurrencyToNumber(row[budgetColIndex + 3]),
          parseCurrencyToNumber(row[budgetColIndex + 4]),
          parseCurrencyToNumber(row[budgetColIndex + 5]),
        ];

        const rawSaldoAwal = parseCurrencyToNumber(row[saldoAwalCol]);
        const rawBudgeting = parseCurrencyToNumber(row[budgetingCol]);
        const rawTotalSaldo = parseCurrencyToNumber(row[totalSaldoCol]);
        const rawActualSpend = parseCurrencyToNumber(row[actualSpendCol]);
        const rawSisa = row[sisaCol] !== undefined && row[sisaCol] !== '' ? parseCurrencyToNumber(row[sisaCol]) : undefined;

        const reconciled = reconcileBudgetMetrics(
          budNameCell,
          {
            saldoAwal: rawSaldoAwal,
            budgeting: rawBudgeting,
            totalSaldo: rawTotalSaldo,
            actualSpend: rawActualSpend,
            sisa: rawSisa
          },
          candidateSlice
        );

        const ketText = (row[ketCol] || '').toString().trim() || (reconciled.sisa > 0 ? `Sisa: ${formatRupiah(reconciled.sisa)}` : 'Anggaran Terserap');

        const rowNumber = rowIndex + 1;
        const colLetter = colIndexToA1(budgetColIndex);
        const cellA1 = `${colLetter}${rowNumber}`;

        if (!summary.budgets) summary.budgets = [];
        summary.budgets.push({
          nama: budNameCell,
          saldoAwal: reconciled.saldoAwal,
          budgeting: reconciled.budgeting,
          targetBulanan: reconciled.budgeting,
          totalSaldo: reconciled.totalSaldo,
          actualSpend: reconciled.actualSpend,
          sisa: reconciled.sisa,
          keterangan: ketText,
          sheetCell: cellA1,
          sheetRow: rowNumber,
          sheetCol: budgetColIndex
        });
      }
    }

    // Section B: Account Section Header or Read active Account Section row
    if (readingAccountSection && accountColIndex >= 0) {
      const accCell = (row[accountColIndex] || '').toString().trim();
      const accCellLower = accCell.toLowerCase();

      // Section terminator
      if (
        !accCell ||
        accCellLower.startsWith('total') ||
        accCellLower.startsWith('subtotal') ||
        accCellLower.startsWith('grand total') ||
        accCellLower.startsWith('dana darurat') ||
        accCellLower.startsWith('jenis budgeting') ||
        accCellLower.startsWith('target bulanan')
      ) {
        readingAccountSection = false;
      } else if (
        accCellLower !== 'nama akun' &&
        accCellLower !== 'rekening' &&
        accCellLower !== 'akun' &&
        !accCellLower.includes('dompet & rekening')
      ) {
        const cleanKey = accCellLower.replace(/[^a-z0-9]/g, '');
        if (cleanKey && !seenAccountClean.has(cleanKey)) {
          seenAccountClean.add(cleanKey);
          summary.accountNames?.push(accCell);
        }

        // Look for balance in adjacent columns (c+1, c+2, c+3)
        let rawSaldo = row[accountColIndex + 1];
        if ((rawSaldo === undefined || rawSaldo === '') && row[accountColIndex + 2] !== undefined) {
          rawSaldo = row[accountColIndex + 2];
        }

        if (rawSaldo !== undefined && rawSaldo !== '') {
          const balance = parseCurrencyToNumber(rawSaldo);
          if (summary.accountBalances) {
            summary.accountBalances[accCell] = balance;
            summary.accountBalances[accCellLower] = balance;
            if (cleanKey) {
              summary.accountBalances[cleanKey] = balance;
            }
          }
          // Capture Spend Bulan Ini (%) in column accountColIndex + 2 (Col J) if present
          const rawSpendPct = row[accountColIndex + 2];
          if (rawSpendPct !== undefined && rawSpendPct !== '' && summary.accountSpendPercents) {
            const pct = parsePercentageCell(rawSpendPct);
            summary.accountSpendPercents[accCell] = pct;
            summary.accountSpendPercents[accCellLower] = pct;
            if (cleanKey) {
              summary.accountSpendPercents[cleanKey] = pct;
            }
          }
        }
      }
    }

    // Section C: Read active "Jenis Spending" table rows (L7:O12)
    if (readingSpendingSection && spendingColIndex >= 0) {
      const jenisCell = (row[spendingColIndex] || '').toString().trim();
      const jenisLower = jenisCell.toLowerCase();

      if (
        !jenisCell ||
        jenisLower.startsWith('total') ||
        jenisLower.includes('jenis budgeting') ||
        jenisLower === 'date'
      ) {
        readingSpendingSection = false;
      } else if (!jenisLower.includes('jenis spending')) {
        const totalSpend = parseCurrencyToNumber(row[spendingColIndex + 1]);
        const persentaseKas = parsePercentageCell(row[spendingColIndex + 2]);
        const sumberWallet = (row[spendingColIndex + 3] || '').toString().trim() || 'Bank BCA';

        if (!summary.spendingBreakdown) summary.spendingBreakdown = [];
        summary.spendingBreakdown.push({
          jenis: jenisCell,
          totalSpend,
          persentaseKas,
          sumberWallet
        });
      }
    }

    // Section D: Read active Multi-Broker Investment History table rows (H31:S45)
    // Auto-detect history section start if not yet active (handles gviz/tq stripping string headers in numeric columns I..S)
    if (!readingHistorySection) {
      const monthNamesList = [
        'januari',
        'februari',
        'maret',
        'april',
        'mei',
        'juni',
        'juli',
        'agustus',
        'september',
        'oktober',
        'november',
        'desember'
      ];
      for (let hc = 5; hc < Math.min(row.length, 12); hc++) {
        const cellLower = (row[hc] || '').toString().trim().toLowerCase();
        if (monthNamesList.includes(cellLower)) {
          const nextRowCell = (rows[rowIndex + 1]?.[hc] || '').toString().trim().toLowerCase();
          const prevRowCell = (rows[rowIndex - 1]?.[hc] || '').toString().trim().toLowerCase();
          if (monthNamesList.includes(nextRowCell) || monthNamesList.includes(prevRowCell) || prevRowCell === 'date') {
            readingHistorySection = true;
            historyColIndex = hc;
            break;
          }
        }
      }
    }

    if (readingHistorySection && historyColIndex >= 0) {
      const dateCell = (row[historyColIndex] || '').toString().trim();
      const dateLower = dateCell.toLowerCase();

      // Check if this row is the footer row containing "Total Profit (2026)" or "Note :"
      // (Note: gviz/tq strips "Total Profit (2026) >" in numeric Col P, leaving "Note : ..." in string Col H and numbers in Col R & S)
      const hasTotalProfitLabel = row.some((cell) =>
        String(cell || '').toLowerCase().includes('total profit')
      );
      if (hasTotalProfitLabel || dateLower.startsWith('note') || dateLower.startsWith('total')) {
        const tpVal = parseCurrencyToNumber(row[historyColIndex + 10]);
        const tpPct = parsePercentageCell(row[historyColIndex + 11]);
        if (tpVal !== 0) summary.totalProfit2026 = tpVal;
        if (tpPct !== 0) summary.totalProfit2026Pct = tpPct;
        readingHistorySection = false;
      } else if (
        dateCell &&
        dateLower !== 'date' &&
        !row.some((cell) => String(cell || '').toLowerCase().includes('nilai akhir bulan'))
      ) {
        const monthNames = [
          'januari',
          'februari',
          'maret',
          'april',
          'mei',
          'juni',
          'juli',
          'agustus',
          'september',
          'oktober',
          'november',
          'desember'
        ];
        if (monthNames.includes(dateLower)) {
          const pluang = parseCurrencyToNumber(row[historyColIndex + 1]);
          const pluangDepositWd = parseCurrencyToNumber(row[historyColIndex + 2]);
          const valasBca = parseCurrencyToNumber(row[historyColIndex + 3]);
          const valasBcaDepositWd = parseCurrencyToNumber(row[historyColIndex + 4]);
          const usdtBinance = parseCurrencyToNumber(row[historyColIndex + 5]);
          const usdtBinanceDepositWd = parseCurrencyToNumber(row[historyColIndex + 6]);
          const stockbit = parseCurrencyToNumber(row[historyColIndex + 7]);
          const stockbitDepositWd = parseCurrencyToNumber(row[historyColIndex + 8]);
          const totalNetWorth = parseCurrencyToNumber(row[historyColIndex + 9]);
          const netProfitMoM = parseCurrencyToNumber(row[historyColIndex + 10]);
          const pnlPercent = parsePercentageCell(row[historyColIndex + 11]);

          const hasAnyValue =
            totalNetWorth > 0 ||
            pluang !== 0 ||
            valasBca !== 0 ||
            usdtBinance !== 0 ||
            stockbit !== 0 ||
            pluangDepositWd !== 0 ||
            valasBcaDepositWd !== 0 ||
            usdtBinanceDepositWd !== 0 ||
            stockbitDepositWd !== 0;

          if (hasAnyValue) {
            const netDca =
              pluangDepositWd + valasBcaDepositWd + usdtBinanceDepositWd + stockbitDepositWd;
            if (!summary.investmentHistory) summary.investmentHistory = [];
            summary.investmentHistory.push({
              bulan: normalizeMonthTitleCase(dateCell),
              pluang,
              pluangDepositWd,
              valasBca,
              valasBcaDepositWd,
              usdtBinance,
              usdtBinanceDepositWd,
              stockbit,
              stockbitDepositWd,
              totalNetWorth,
              netProfitMoM,
              pnlPercent,
              dca: netDca,
              isClosed: totalNetWorth > 0
            });
          }
        }
      }
    }

    // Scan cells for KPI labels and section headers
    for (let c = 5; c < row.length; c++) {
      const cellText = (row[c] || '').toString().trim();
      const cellTextLower = cellText.toLowerCase();
      if (!cellText) continue;

      // Check Jenis Budgeting / Pos Budgeting Header
      if (
        cellTextLower === 'jenis budgeting' ||
        cellTextLower === 'pos budgeting' ||
        cellTextLower.includes('jenis budgeting') ||
        cellTextLower.includes('alokasi budgeting')
      ) {
        readingBudgetSection = true;
        budgetColIndex = c;
        budgetHeaderMap.name = c;

        // Scan columns in this row to detect exact column indices for each metric
        for (let hc = c; hc < Math.min(row.length, c + 10); hc++) {
          const hText = (row[hc] || '').toString().trim().toLowerCase();
          if (
            hText.includes('saldo awal') ||
            hText.includes('s. awal') ||
            hText.includes('saldo bulan lalu') ||
            hText.includes('sisa saldo bulan lalu') ||
            hText.includes('sisa bulan lalu') ||
            hText.includes('saldo lalu') ||
            hText.includes('saldo kemarin') ||
            hText.includes('carry over')
          ) {
            budgetHeaderMap.saldoAwal = hc;
          } else if (
            (hText === 'budgeting' ||
              hText.includes('budgeting') ||
              hText.includes('target') ||
              hText.includes('plafon') ||
              hText.includes('alokasi') ||
              hText.includes('kuota') ||
              hText.includes('jatah')) &&
            !hText.includes('jenis') &&
            !hText.includes('total')
          ) {
            budgetHeaderMap.budgeting = hc;
          } else if (
            hText.includes('total saldo') ||
            hText.includes('saldo total') ||
            hText.includes('kapasitas') ||
            hText.includes('jumlah saldo')
          ) {
            budgetHeaderMap.totalSaldo = hc;
          } else if (
            hText.includes('actual') ||
            hText.includes('spend') ||
            hText.includes('realisasi') ||
            hText.includes('pemakaian') ||
            hText.includes('terpakai') ||
            hText.includes('pengeluaran')
          ) {
            budgetHeaderMap.actualSpend = hc;
          } else if (hText.includes('sisa') && !hText.includes('bulan lalu') && !hText.includes('awal')) {
            budgetHeaderMap.sisa = hc;
          } else if (hText.includes('keterangan') || hText.includes('catatan') || hText.includes('ket') || hText.includes('status')) {
            budgetHeaderMap.keterangan = hc;
          }
        }

        // Fallback default offsets if headers didn't strictly match:
        // Col H (0): Jenis Budgeting
        // Col I (1): Saldo Awal / Sisa Saldo Bulan Lalu
        // Col J (2): Budgeting Bulanan
        // Col K (3): Total Saldo
        // Col L (4): Actual Spend
        // Col M (5): Sisa
        // Col N (6): Keterangan
        if (budgetHeaderMap.saldoAwal === -1) budgetHeaderMap.saldoAwal = c + 1;
        if (budgetHeaderMap.budgeting === -1) budgetHeaderMap.budgeting = c + 2;
        if (budgetHeaderMap.totalSaldo === -1) budgetHeaderMap.totalSaldo = c + 3;
        if (budgetHeaderMap.actualSpend === -1) budgetHeaderMap.actualSpend = c + 4;
        if (budgetHeaderMap.sisa === -1) budgetHeaderMap.sisa = c + 5;
        if (budgetHeaderMap.keterangan === -1) budgetHeaderMap.keterangan = c + 6;
      }

      // Check Total Aset (Net Worth) - ignore table header "NET WORTH (AKHIR BULAN)"
      if (
        !cellTextLower.includes('akhir bulan') &&
        (cellTextLower === 'total aset' ||
          cellTextLower === 'total asset' ||
          cellTextLower === 'total assets' ||
          cellTextLower.includes('total aset') ||
          cellTextLower.includes('kekayaan bersih') ||
          (!summary.totalAset && cellTextLower === 'net worth'))
      ) {
        let targetCol = c + 1;
        let targetRow = rowIndex + 1;
        let nextVal: any = undefined;

        if (row[c + 1] !== undefined && row[c + 1] !== '') {
          nextVal = row[c + 1];
          targetCol = c + 1;
        } else if (row[c + 2] !== undefined && row[c + 2] !== '') {
          nextVal = row[c + 2];
          targetCol = c + 2;
        } else if (row[c + 3] !== undefined && row[c + 3] !== '') {
          nextVal = row[c + 3];
          targetCol = c + 3;
        } else if (rows[rowIndex + 1]) {
          if (rows[rowIndex + 1][c] !== undefined && rows[rowIndex + 1][c] !== '') {
            nextVal = rows[rowIndex + 1][c];
            targetCol = c;
            targetRow = rowIndex + 2;
          } else if (rows[rowIndex + 1][c + 1] !== undefined && rows[rowIndex + 1][c + 1] !== '') {
            nextVal = rows[rowIndex + 1][c + 1];
            targetCol = c + 1;
            targetRow = rowIndex + 2;
          }
        }

        const num = parseCurrencyToNumber(nextVal);
        if (num !== 0 || nextVal === '0' || nextVal === 0) {
          summary.totalAset = num;
          summary.sourceCell = `${colIndexToA1(targetCol)}${targetRow}`;
          summary.sourceMethod = 'cell_anchor';
        }
      }

      // Check Total Cash Standby + Dana Darurat
      if (
        cellTextLower.includes('total cash standby') ||
        cellTextLower.includes('cash standby') ||
        cellTextLower.includes('kas cair')
      ) {
        let nextVal: any = row[c + 1] ?? row[c + 2] ?? row[c + 3];
        if ((nextVal === undefined || nextVal === '') && rows[rowIndex + 1]) {
          nextVal = rows[rowIndex + 1][c] ?? rows[rowIndex + 1][c + 1];
        }
        const num = parseCurrencyToNumber(nextVal);
        if (num !== 0 || nextVal === '0' || nextVal === 0) {
          summary.cashStandbyDanaDarurat = num;
        }
      }

      // Check Total Investment
      if (
        cellTextLower === 'total investment' ||
        cellTextLower === 'total investasi' ||
        cellTextLower.includes('total investment') ||
        cellTextLower.includes('portofolio investasi') ||
        cellTextLower.includes('total portofolio')
      ) {
        let nextVal: any = row[c + 1] ?? row[c + 2] ?? row[c + 3];
        if ((nextVal === undefined || nextVal === '') && rows[rowIndex + 1]) {
          nextVal = rows[rowIndex + 1][c] ?? rows[rowIndex + 1][c + 1];
        }
        const num = parseCurrencyToNumber(nextVal);
        if (num !== 0 || nextVal === '0' || nextVal === 0) {
          summary.totalInvestment = num;
        }
      }

      // Check Account Balances section header
      if (
        cellTextLower === 'nama akun' ||
        cellTextLower === 'rekening' ||
        cellTextLower.includes('nama akun') ||
        cellTextLower.includes('dompet & rekening')
      ) {
        readingAccountSection = true;
        accountColIndex = c;
      }

      // Check Jenis Spending table header (L7:O12)
      if (cellTextLower === 'jenis spending') {
        readingSpendingSection = true;
        spendingColIndex = c;
      }

      // Check Multi-Broker Investment History table header (H31:S45)
      if (cellTextLower === 'date') {
        const hasBrokerHeader = row.some((cell) => {
          const s = String(cell || '').toLowerCase();
          return s.includes('pluang') || s.includes('net worth') || s.includes('valas');
        });
        const monthSet = new Set([
          'januari',
          'februari',
          'maret',
          'april',
          'mei',
          'juni',
          'juli',
          'agustus',
          'september',
          'oktober',
          'november',
          'desember'
        ]);
        let hasUpcomingMonthInCol = false;
        for (let look = 1; look <= 5; look++) {
          const candidate = (rows[rowIndex + look]?.[c] || '').toString().trim().toLowerCase();
          if (monthSet.has(candidate)) {
            hasUpcomingMonthInCol = true;
            break;
          }
        }
        if (hasBrokerHeader || hasUpcomingMonthInCol) {
          readingHistorySection = true;
          historyColIndex = c;
        }
      }

      // Check Emergency Fund: catches "Dana Darurat (SEABANK)", "Dana Darurat (Blu BCA)", or any bank in parentheses
      // Exclude "Target Dana Darurat (6x2Juta)" so it does not overwrite current balance or accountName
      if (
        !cellTextLower.includes('target') &&
        !cellTextLower.includes('kekurangan') &&
        (cellTextLower.startsWith('dana darurat (') ||
          cellTextLower.includes('dana darurat (') ||
          cellTextLower.includes('dana darurat saat ini'))
      ) {
        const nextVal = row[c + 1] ?? row[c + 2];
        const num = parseCurrencyToNumber(nextVal);
        const walletMatch = cellText.match(/\(([^)]+)\)/);
        const walletName = walletMatch ? walletMatch[1].trim() : undefined;
        if (num >= 0 && nextVal !== undefined && nextVal !== '') {
          summary.emergencyFund = {
            ...(summary.emergencyFund || { target: 12000000, kekurangan: 0, persentase: 0 }),
            current: num,
            ...(walletName ? { accountName: walletName } : {})
          };
        }
      }

      if (cellTextLower.includes('target dana darurat')) {
        const nextVal = row[c + 1] ?? row[c + 2];
        const num = parseCurrencyToNumber(nextVal);
        if (num > 0) {
          summary.emergencyFund = {
            ...(summary.emergencyFund || { current: 0, kekurangan: 0, persentase: 0 }),
            target: num
          };
        }
      }

      if (cellTextLower.includes('kekurangan dana darurat')) {
        const rawKekurangan = row[c + 1];
        const rawPct = row[c + 2] ?? row[c + 3];
        const kekuranganVal =
          rawKekurangan !== undefined && rawKekurangan !== ''
            ? parseCurrencyToNumber(rawKekurangan)
            : undefined;
        const pctVal =
          rawPct !== undefined && rawPct !== '' ? parsePercentageCell(rawPct) : undefined;

        summary.emergencyFund = {
          ...(summary.emergencyFund || { current: 0, target: 12000000, kekurangan: 0, persentase: 0 }),
          ...(kekuranganVal !== undefined ? { kekurangan: kekuranganVal } : {}),
          ...(pctVal !== undefined && pctVal > 0 ? { persentase: pctVal } : {})
        };
      }
    }
  });

  // Reconcile Emergency Fund if gviz/tq stripped the text progress bar cell (e.g. "████ 43%") in numeric column J
  if (summary.emergencyFund) {
    const efTarget = summary.emergencyFund.target || 12000000;
    const efKekurangan = summary.emergencyFund.kekurangan;
    if (
      (summary.emergencyFund.current === undefined ||
        (summary.emergencyFund.current === efTarget && efKekurangan !== undefined && efKekurangan !== 0)) &&
      efKekurangan !== undefined &&
      efKekurangan !== 0
    ) {
      summary.emergencyFund.current = Math.max(0, efTarget - Math.abs(efKekurangan));
    }
    const efCurrent = summary.emergencyFund.current || 0;
    if (!summary.emergencyFund.persentase || (summary.emergencyFund.persentase >= 100 && efCurrent < efTarget)) {
      summary.emergencyFund.persentase = efTarget > 0 ? Math.round((efCurrent / efTarget) * 100) : 0;
    }
  }

  // --- Self-Auditing & Component Reconciliation ---
  // 1. Compute pure Income & Expense from transactions (excluding Saldo Bulan Lalu, Saldo Awal, and Transfer Internal)
  const pureIncomeTxs = transactions.filter(
    (t) => t.tipe === 'Income' && !isOpeningOrCarryOverTransaction(t)
  );
  const pureExpenseTxs = transactions.filter((t) => t.tipe === 'Expense');
  const openingTxs = transactions.filter((t) => isOpeningOrCarryOverTransaction(t));

  const pureIncome = pureIncomeTxs.reduce((sum, t) => sum + (Number(t.jumlah) || 0), 0);
  const pureExpense = pureExpenseTxs.reduce((sum, t) => sum + (Number(t.jumlah) || 0), 0);
  const openingTotal = openingTxs.reduce((sum, t) => sum + (Number(t.jumlah) || 0), 0);

  summary.totalPemasukan = pureIncome;
  summary.totalPengeluaran = pureExpense;
  summary.netCashflow = pureIncome - pureExpense;
  summary.openingBalanceTotal = openingTotal;
  summary.incomeItems = pureIncomeTxs
    .filter((t) => (Number(t.jumlah) || 0) !== 0)
    .map((t) => ({
      kategori: t.kategori || 'Lain-lain',
      akun: t.akun || 'Bank BCA',
      jumlah: Number(t.jumlah) || 0,
      catatan: t.catatan || '',
      rowIndex: t.rowIndex
    }));
  summary.expenseItems = pureExpenseTxs
    .filter((t) => (Number(t.jumlah) || 0) !== 0)
    .map((t) => ({
      kategori: t.kategori || 'Lain-lain',
      akun: t.akun || 'Bank BCA',
      jumlah: Number(t.jumlah) || 0,
      catatan: t.catatan || '',
      rowIndex: t.rowIndex
    }));

  // 2. Reconcile Account Balances table (Nama Akun) into liquid cash vs investment
  let accountTableLiquid = 0;
  let accountTableInvest = 0;
  let hasAccountTableBalances = false;

  if (summary.accountBalances && Object.keys(summary.accountBalances).length > 0) {
    const balances = summary.accountBalances;
    const seenKeys = new Set<string>();

    // Priority 1: Iterate over exact parsed accountNames from Nama Akun table (supports ANY renamed/custom wallet)
    if (summary.accountNames && summary.accountNames.length > 0) {
      for (const acc of summary.accountNames) {
        const lower = acc.toLowerCase().trim();
        const clean = lower.replace(/[^a-z0-9]/g, '');
        if (!clean || seenKeys.has(clean)) continue;
        const val = balances[acc] ?? balances[lower] ?? balances[clean];
        if (typeof val === 'number') {
          seenKeys.add(clean);
          if (lower.includes('invest') || lower.includes('pluang') || lower.includes('bibit') || lower.includes('binance')) {
            accountTableInvest += val;
          } else {
            accountTableLiquid += val;
          }
          hasAccountTableBalances = true;
        }
      }
    }

    // Fallback: Deduplicate raw balance keys if accountNames wasn't populated
    if (!hasAccountTableBalances) {
      Object.entries(balances).forEach(([k, v]) => {
        const lowerK = k.toLowerCase().trim();
        const cleanK = lowerK.replace(/[^a-z0-9]/g, '');
        if (
          typeof v === 'number' &&
          cleanK &&
          !seenKeys.has(cleanK) &&
          !lowerK.startsWith('total') &&
          !lowerK.startsWith('subtotal') &&
          !lowerK.startsWith('grand total')
        ) {
          seenKeys.add(cleanK);
          if (lowerK.includes('invest') || lowerK.includes('pluang') || lowerK.includes('bibit') || lowerK.includes('binance')) {
            accountTableInvest += v;
          } else {
            accountTableLiquid += v;
          }
          hasAccountTableBalances = true;
        }
      });
    }
  }

  const accountTableTotal = accountTableLiquid + accountTableInvest;

  // Fill missing component breakdown (Kas Cair vs Portofolio Investasi)
  if (summary.cashStandbyDanaDarurat === undefined && hasAccountTableBalances) {
    summary.cashStandbyDanaDarurat = accountTableLiquid;
  }
  if (summary.totalInvestment === undefined && hasAccountTableBalances && accountTableInvest > 0) {
    summary.totalInvestment = accountTableInvest;
  }

  // Fallback 1: If Total Aset anchor cell was not explicitly present, use Account Balances Table sum
  if (!summary.totalAset && hasAccountTableBalances && accountTableTotal !== 0) {
    summary.totalAset = accountTableTotal;
    summary.sourceMethod = 'account_table';
    summary.sourceCell = 'Tabel Nama Akun';
  }

  // Fallback 2: If totalAset is still not set, check cashStandbyDanaDarurat + totalInvestment
  if (!summary.totalAset && (summary.cashStandbyDanaDarurat || summary.totalInvestment)) {
    const combined = (summary.cashStandbyDanaDarurat || 0) + (summary.totalInvestment || 0);
    if (combined !== 0) {
      summary.totalAset = combined;
      summary.sourceMethod = 'component_sum';
      summary.sourceCell = 'Kas + Investasi';
    }
  }

  // Reconcile components if totalAset is known from cell anchor: ensure Kas + Investasi = Total Aset
  if (summary.totalAset && summary.totalAset !== 0) {
    if (summary.cashStandbyDanaDarurat !== undefined && summary.totalInvestment === undefined) {
      summary.totalInvestment = Math.max(0, summary.totalAset - summary.cashStandbyDanaDarurat);
    } else if (summary.totalInvestment !== undefined && summary.cashStandbyDanaDarurat === undefined) {
      summary.cashStandbyDanaDarurat = summary.totalAset - summary.totalInvestment;
    } else if (summary.cashStandbyDanaDarurat === undefined && summary.totalInvestment === undefined) {
      summary.cashStandbyDanaDarurat = summary.totalAset;
      summary.totalInvestment = 0;
    }
  }

  // Determine if this month tab has real financial activity (to filter out empty future template tabs)
  const hasRealTx = transactions.some((t) => (Number(t.jumlah) || 0) !== 0);
  const hasRealAset = Boolean(summary.totalAset && summary.totalAset !== 0);
  summary.hasRealActivity = hasRealAset || hasRealTx || hasAccountTableBalances;

  return { transactions, summary };
}

/**
 * Normalizes a wallet/account name for case-insensitive, punctuation-tolerant comparison.
 * e.g. "Jago-Listrik" and "Jago - Listrik" both normalize to "jagolistrik".
 */
export function normalizeAccountKey(name: string): string {
  return (name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Smartly extracts the latest active wallet/account names directly from Google Sheets data:
 * 1. Column C ("Akun") Data Validation dropdown (`summary.dropdownAccounts`) — authoritative source when available
 * 2. Ordered rows from the sheet's "Nama Akun" table (`summary.accountNames`)
 * 3. Real single-wallet names used in Column C ("Akun") of `transactions`
 * Strictly ignores multi-wallet comma-joined strings (e.g. from "Jenis Spending" / TEXTJOIN formulas).
 * Only falls back to `fallbackAccounts` if the sheet has no detected accounts at all.
 */
export function extractDynamicAccountNames(
  summary?: SheetSummary,
  transactions?: Transaction[],
  fallbackAccounts: string[] = []
): string[] {
  const ordered: string[] = [];
  const seen = new Set<string>();

  const isIgnoredLabel = (raw: string): boolean => !isValidWalletName(raw);

  const addIfNew = (raw: string) => {
    const trimmed = (raw || '').trim();
    if (isIgnoredLabel(trimmed)) return;
    const key = normalizeAccountKey(trimmed);
    if (!key || seen.has(key)) return;
    seen.add(key);
    ordered.push(trimmed);
  };

  // Collect ordered names from Nama Akun table (or legacy accountBalances)
  const tableNames: string[] = [];
  if (summary?.accountNames && summary.accountNames.length > 0) {
    summary.accountNames.forEach((n) => {
      if (!isIgnoredLabel(n)) tableNames.push(n.trim());
    });
  } else if (summary?.accountBalances && Object.keys(summary.accountBalances).length > 0) {
    const bestByClean = new Map<string, string>();
    Object.keys(summary.accountBalances).forEach((rawKey) => {
      const trimmed = rawKey.trim();
      if (isIgnoredLabel(trimmed)) return;
      const clean = normalizeAccountKey(trimmed);
      if (!clean) return;
      const existing = bestByClean.get(clean);
      const score = (s: string) =>
        (/[A-Z]/.test(s) ? 4 : 0) + (/[\s-]/.test(s) ? 2 : 0) + s.length * 0.01;
      if (!existing || score(trimmed) > score(existing)) {
        bestByClean.set(clean, trimmed);
      }
    });
    bestByClean.forEach((displayName) => tableNames.push(displayName));
  }

  const dropdownList = (summary?.dropdownAccounts || [])
    .map((n) => (n || '').trim())
    .filter((n) => !isIgnoredLabel(n));

  if (dropdownList.length > 0) {
    // Authoritative mode: use Column C dropdown list, preserving Nama Akun display ordering first
    const dropdownKeyMap = new Map<string, string>();
    dropdownList.forEach((d) => {
      const k = normalizeAccountKey(d);
      if (k && !dropdownKeyMap.has(k)) dropdownKeyMap.set(k, d);
    });

    tableNames.forEach((tName) => {
      const k = normalizeAccountKey(tName);
      const exactDropdownLabel = dropdownKeyMap.get(k);
      if (exactDropdownLabel) {
        addIfNew(exactDropdownLabel);
      }
    });

    // Append any remaining dropdown wallets (e.g. newly added/renamed like Jago-Listrik)
    dropdownList.forEach(addIfNew);
  } else {
    // Public/gviz mode (no OAuth metadata): use Nama Akun table rows
    tableNames.forEach(addIfNew);
  }

  // Always include real single-wallet names used in Transaction Column C (Akun)
  if (Array.isArray(transactions) && transactions.length > 0) {
    transactions.forEach((tx) => {
      if (tx?.akun) {
        addIfNew(tx.akun);
      }
    });
  }

  if (ordered.length > 0) {
    return ordered;
  }

  return fallbackAccounts;
}

/**
 * Reads the exact Data Validation dropdown options configured on Column C ("Akun")
 * of a Google Sheet tab via the Sheets API (supports ONE_OF_LIST and ONE_OF_RANGE).
 */
export async function fetchColumnCDropdownAccounts(
  spreadsheetId: string,
  sheetName: string,
  accessToken?: string | null
): Promise<string[]> {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  if (!cleanId || !sheetName || !accessToken) return [];

  try {
    const safeRange = formatSheetRange(sheetName, 'C2:C15');
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      cleanId
    )}?ranges=${encodeURIComponent(safeRange)}&fields=sheets.data.rowData.values.dataValidation`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) return [];

    const data = await res.json();
    const rowData = data?.sheets?.[0]?.data?.[0]?.rowData;
    if (!Array.isArray(rowData)) return [];

    for (const row of rowData) {
      const dv = row?.values?.[0]?.dataValidation;
      const condType = dv?.condition?.type;
      const values = dv?.condition?.values;
      if (!Array.isArray(values) || values.length === 0) continue;

      if (condType === 'ONE_OF_LIST') {
        const list = values
          .map((v: any) => String(v?.userEnteredValue || '').trim())
          .filter((v: string) => Boolean(v) && !v.includes(','));
        if (list.length > 0) return Array.from(new Set(list));
      } else if (condType === 'ONE_OF_RANGE') {
        const rangeFormula = String(values[0]?.userEnteredValue || '').replace(/^=/, '').trim();
        if (rangeFormula) {
          const refRange = rangeFormula.includes('!')
            ? rangeFormula
            : formatSheetRange(sheetName, rangeFormula);
          const refUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
            cleanId
          )}/values/${encodeURIComponent(refRange)}`;
          const refRes = await fetch(refUrl, {
            headers: { Authorization: `Bearer ${accessToken}` }
          });
          if (refRes.ok) {
            const refData = await refRes.json();
            const flat = (refData?.values || [])
              .flat()
              .map((v: any) => String(v || '').trim())
              .filter((v: string) => Boolean(v) && !v.includes(','));
            if (flat.length > 0) return Array.from(new Set(flat));
          }
        }
      }
    }
  } catch (e) {
    // Silent fallback when metadata lookup is unavailable
  }

  return [];
}

export class SheetsApiError extends Error {
  status: number;
  isAuthError: boolean;
  isPermissionError: boolean;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
    this.isAuthError = status === 401;
    this.isPermissionError = status === 403;
  }
}

export async function createSheetsApiError(res: Response, fallbackMsg: string): Promise<SheetsApiError> {
  const errData = await res.json().catch(() => ({}));
  const rawMsg = errData?.error?.message || '';
  if (res.status === 401) {
    return new SheetsApiError(
      'Sesi izin Google Sheets telah berakhir (401). Silakan login ulang dengan akun Google Anda.',
      401
    );
  }
  if (res.status === 403) {
    return new SheetsApiError(
      `Akses ditolak (403): Akun Google Anda belum memiliki izin Editor pada Google Sheet ini. Buka Google Sheet → klik "Bagikan (Share)" → tambahkan akun Google Anda sebagai Editor. (${rawMsg})`,
      403
    );
  }
  return new SheetsApiError(rawMsg || `${fallbackMsg} (HTTP ${res.status})`, res.status);
}

/**
 * Batch fetches multiple month tabs in a single Google Sheets API call (`values:batchGet`)
 * using `valueRenderOption=UNFORMATTED_VALUE`, or via public GViz fallback when connected via direct link without OAuth.
 */
export async function batchFetchAllMonthTabs(
  spreadsheetId: string,
  tabTitles: string[],
  accessToken?: string | null
): Promise<Record<string, { transactions: Transaction[]; summary: SheetSummary }>> {
  const result: Record<string, { transactions: Transaction[]; summary: SheetSummary }> = {};
  if (!spreadsheetId || !Array.isArray(tabTitles) || tabTitles.length === 0) {
    return result;
  }

  // Filter out non-month utility tabs like INVESTMENT, Copy of INVESTMENT, Template Spend, PREVIEW
  const monthTabs = tabTitles.filter((t) => !isUtilitySheetTab(t));

  if (monthTabs.length === 0) return result;

  if (accessToken) {
    try {
      const queryParams = monthTabs
        .map((tab) => `ranges=${encodeURIComponent(formatSheetRange(tab, 'A1:T500'))}`)
        .join('&');
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&${queryParams}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });

      if (res.ok) {
        const data = await res.json();
        const valueRanges: Array<{ range?: string; values?: any[][] }> = data.valueRanges || [];

        valueRanges.forEach((vr, idx) => {
          const tabName = monthTabs[idx];
          if (!tabName) return;
          const rows = (vr.values || []) as string[][];
          const parsed = parseSheetGridData(rows, tabName);
          result[tabName] = parsed;
        });
        return result;
      }
    } catch (err) {
      console.warn('batchFetchAllMonthTabs OAuth error, falling back to public link:', err);
    }
  }

  // Public link fallback (no Google login required): fetch Tab 0 fingerprint first so silent GViz fallbacks are rejected
  let tab0Signature = '';
  let tab0MonthWord = '';
  try {
    const { rawGrid: tab0Grid } = await fetchPublicSheetGridGviz(spreadsheetId, undefined, 'A1:I4');
    if (tab0Grid && tab0Grid.length > 0) {
      tab0Signature = JSON.stringify(tab0Grid.slice(0, 4));
      if (!isLikelyInvestmentJournalGrid(tab0Grid)) {
        tab0MonthWord = String(tab0Grid[1]?.[0] || tab0Grid[0]?.[7] || '').toLowerCase().trim();
      }
    }
  } catch {}

  await Promise.all(
    monthTabs.map(async (tabName) => {
      try {
        const { rawGrid } = await fetchPublicSheetGridGviz(spreadsheetId, tabName, 'A1:T500');
        if (!rawGrid || rawGrid.length === 0) return;
        if (isLikelyInvestmentJournalGrid(rawGrid)) return;

        // Detect silent GViz fallback to Tab 0 when tabName does not exist
        const sig = JSON.stringify(rawGrid.slice(0, 4));
        if (tab0Signature && sig === tab0Signature) {
          const tabMonthWord = tabName.toLowerCase().replace(/\d+/g, '').trim();
          if (!tab0MonthWord || (tabMonthWord && !tab0MonthWord.includes(tabMonthWord.slice(0, 3)))) {
            return;
          }
        }

        const parsed = parseSheetGridData(rawGrid as string[][], tabName);
        if (parsed.transactions.length > 0 || parsed.summary.hasRealActivity) {
          result[tabName] = parsed;
        }
      } catch (e) {
        // Ignore missing month tabs when probing via public link
      }
    })
  );

  return result;
}

/**
 * Fetches sheet metadata to determine sheet names and titles.
 */
export async function getSpreadsheetDetails(spreadsheetId: string, accessToken: string) {
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?includeGridData=false`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!res.ok) {
    throw await createSheetsApiError(res, 'Gagal membaca informasi spreadsheet');
  }
  return await res.json();
}

/**
 * Reads range values from Google Sheets using `UNFORMATTED_VALUE` or via public GViz link fallback.
 * When `requireAuth` is true (used by write/edit/delete operations), throws SheetsApiError instead of falling back to GViz.
 */
export async function fetchSheetValues(
  spreadsheetId: string,
  range: string,
  accessToken?: string | null,
  requireAuth: boolean = false
): Promise<string[][]> {
  if (accessToken) {
    const encodedRange = encodeURIComponent(range);
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}?valueRenderOption=UNFORMATTED_VALUE`,
      {
        headers: { Authorization: `Bearer ${accessToken}` }
      }
    );
    if (res.ok) {
      const data = await res.json();
      return data.values || [];
    }
    if (requireAuth) {
      throw await createSheetsApiError(res, `Gagal membaca range ${range} dari Google Sheets`);
    }
  } else if (requireAuth) {
    throw new SheetsApiError(
      'Izin tulis Google Sheets dibutuhkan. Silakan login dengan akun Google terlebih dahulu.',
      401
    );
  }

  // Direct link fallback without Google login (read-only)
  let sheetName = 'SEPTEMBER';
  let cellRange = 'A1:T500';
  if (range.includes('!')) {
    const parts = range.split('!');
    sheetName = parts[0].replace(/^'|'$/g, '').replace(/''/g, "'");
    cellRange = parts[1] || 'A1:T500';
  }
  const { rawGrid } = await fetchPublicSheetGridGviz(spreadsheetId, sheetName, cellRange);
  const grid = (rawGrid as string[][]) || [];

  // Guard: If caller asked for a monthly tab (not INVESTMENT) but GViz silently returned Tab 0 INVESTMENT, reject it!
  if (!sheetName.toLowerCase().includes('invest') && isLikelyInvestmentJournalGrid(grid)) {
    console.warn(`[fetchSheetValues] Tab "${sheetName}" not found in Google Sheet (GViz fell back to INVESTMENT).`);
    return [];
  }
  return grid;
}

/**
 * Formats a sheet name and range into a safe Google Sheets A1 notation string with single quotes.
 */
export function formatSheetRange(sheetName: string, cellRange: string): string {
  const clean = sheetName.replace(/'/g, "''");
  return `'${clean}'!${cellRange}`;
}

/**
 * Verifies or resolves the exact 1-based row index of a transaction in Google Sheets (A1:F500)
 * using OAuth API so Edit/Delete NEVER hit the wrong row even if previously loaded via GViz or shifted.
 */
export async function resolveTransactionRowIndex(
  spreadsheetId: string,
  sheetName: string,
  tx: {
    rowIndex?: number;
    kategori?: string;
    akun?: string;
    tipe?: string;
    jumlah?: number;
    catatan?: string;
  },
  accessToken: string
): Promise<number> {
  const rows = await fetchSheetValues(
    spreadsheetId,
    formatSheetRange(sheetName, 'A1:F500'),
    accessToken,
    true
  );

  const norm = (v: any) => (v ?? '').toString().trim().toLowerCase();
  const targetKat = norm(tx.kategori);
  const targetAcc = norm(tx.akun);
  const targetTipe = norm(tx.tipe);
  const targetAmt = Math.round(Number(tx.jumlah) || 0);
  const targetNote = norm(tx.catatan);

  const rowMatchesStrict = (row: any[] | undefined): boolean => {
    if (!row || row.length === 0) return false;
    const rKat = norm(row[1]);
    const rAcc = norm(row[2]);
    const rTipe = norm(row[3]);
    const rAmt = Math.round(parseCurrencyToNumber(row[4]));
    const rNote = norm(row[5]);
    return rKat === targetKat && rAcc === targetAcc && rTipe === targetTipe && rAmt === targetAmt && rNote === targetNote;
  };

  const rowMatchesLoose = (row: any[] | undefined): boolean => {
    if (!row || row.length === 0) return false;
    const rKat = norm(row[1]);
    const rAcc = norm(row[2]);
    const rAmt = Math.round(parseCurrencyToNumber(row[4]));
    const rNote = norm(row[5]);
    return rKat === targetKat && rAcc === targetAcc && rAmt === targetAmt && (!targetNote || rNote === targetNote);
  };

  // 1. Check current rowIndex first if available
  if (tx.rowIndex && tx.rowIndex >= 2 && tx.rowIndex <= rows.length) {
    const candidate = rows[tx.rowIndex - 1];
    if (rowMatchesStrict(candidate) || rowMatchesLoose(candidate)) {
      return tx.rowIndex;
    }
  }

  // 2. Scan all rows for strict match
  for (let i = 1; i < rows.length; i++) {
    if (rowMatchesStrict(rows[i])) {
      return i + 1;
    }
  }

  // 3. Fallback scan for loose match (kategori + akun + jumlah)
  for (let i = 1; i < rows.length; i++) {
    if (rowMatchesLoose(rows[i])) {
      return i + 1;
    }
  }

  // 4. If tx.rowIndex was given and points to a populated non-header row, use it only if no exact match
  if (tx.rowIndex && tx.rowIndex >= 2 && tx.rowIndex <= rows.length) {
    const candidate = rows[tx.rowIndex - 1];
    if (candidate && (norm(candidate[1]) || norm(candidate[2]) || parseCurrencyToNumber(candidate[4]) !== 0)) {
      return tx.rowIndex;
    }
  }

  throw new SheetsApiError(
    `Baris transaksi "${tx.catatan || tx.kategori}" tidak ditemukan di tab ${sheetName}. Silakan tekan Refresh untuk menyegarkan data dari Google Sheets.`,
    404
  );
}

/**
 * Appends a transaction row to Google Sheets.
 * Uses smart row detection to insert immediately below the last populated row (A1:F500),
 * avoiding blank divider rows or formulas in adjacent columns, then falls back to append API.
 */
export async function appendRowToSheet(
  spreadsheetId: string,
  sheetName: string,
  tx: Omit<Transaction, 'id'>,
  accessToken: string
): Promise<{ rowIndex?: number; rawResponse: any }> {
  // Normalize month into Title Case (e.g. "Desember") so Google Sheet dropdown matches exact string
  const normalizedMonth = normalizeMonthTitleCase(tx.bulan || sheetName);
  // CRITICAL: Send raw number for numeric amount column, NEVER formatted string "Rp 126.090"
  const numericJumlah = Math.round(Number(tx.jumlah) || 0);
  const rowValues = [[normalizedMonth, tx.kategori, tx.akun, tx.tipe, numericJumlah, tx.catatan || '']];

  // Try last-populated row detection: scan A1:F500 with requireAuth=true so 401/403 surface immediately
  try {
    const existingRows = await fetchSheetValues(
      spreadsheetId,
      formatSheetRange(sheetName, 'A1:F500'),
      accessToken,
      true
    );

    if (existingRows && existingRows.length > 0) {
      let lastPopulatedRow = 1; // Default after header row

      for (let i = 1; i < existingRows.length; i++) {
        const row = existingRows[i];
        if (!row || row.length === 0) continue;

        const col1 = (row[1] || '').toString().trim(); // Kategori
        const col2 = (row[2] || '').toString().trim(); // Akun
        const col3 = (row[3] || '').toString().trim(); // Tipe
        const col4 = (row[4] || '').toString().trim(); // Jumlah
        const col5 = (row[5] || '').toString().trim(); // Catatan

        const isHeader =
          col1.toLowerCase() === 'kategori' ||
          col2.toLowerCase() === 'akun' ||
          col3.toLowerCase() === 'tipe';

        if (isHeader) continue;

        // A row is considered populated if it has a Category or Note or Non-zero Amount or Account
        const hasRealData =
          Boolean(col1 && col1 !== '-') ||
          Boolean(col5 && col5 !== '-') ||
          (Boolean(col4) && parseCurrencyToNumber(col4) !== 0) ||
          (Boolean(col2) && Boolean(col3));

        if (hasRealData) {
          lastPopulatedRow = Math.max(lastPopulatedRow, i + 1); // 1-indexed row number
        }
      }

      const targetRow = lastPopulatedRow + 1;

      if (targetRow >= 2 && targetRow <= 500) {
        const updateRes = await updateRowInSheet(
          spreadsheetId,
          sheetName,
          targetRow,
          {
            ...tx,
            bulan: normalizedMonth
          } as any,
          accessToken
        );
        return { rowIndex: targetRow, rawResponse: updateRes };
      }
    }
  } catch (e: any) {
    // NEVER swallow 401/403 authentication or permission errors!
    if (e instanceof SheetsApiError && (e.isAuthError || e.isPermissionError)) {
      throw e;
    }
    console.warn('Smart last-row detection fallback to append endpoint:', e);
  }

  // Fallback: standard Google Sheets append endpoint
  const range = encodeURIComponent(formatSheetRange(sheetName, 'A:F'));
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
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
    throw await createSheetsApiError(res, 'Gagal menambahkan baris ke Google Sheets');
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

  return { rowIndex, rawResponse: resJson };
}

/**
 * Updates a specific row in Google Sheets.
 */
export async function updateRowInSheet(
  spreadsheetId: string,
  sheetName: string,
  rowIndex: number,
  tx: Transaction,
  accessToken: string
) {
  // CRITICAL: Send raw number for numeric amount column, NEVER "Rp 126.090"
  const numericJumlah = Math.round(Number(tx.jumlah) || 0);
  const normalizedMonth = normalizeMonthTitleCase(tx.bulan || sheetName);
  const rowValues = [[normalizedMonth, tx.kategori, tx.akun, tx.tipe, numericJumlah, tx.catatan || '']];
  const range = encodeURIComponent(formatSheetRange(sheetName, `A${rowIndex}:F${rowIndex}`));

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=USER_ENTERED`,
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
    throw await createSheetsApiError(res, 'Gagal memperbarui baris di Google Sheets');
  }
  return await res.json();
}

/**
 * Clears/Empties a row in Google Sheets when deleting.
 */
export async function clearRowInSheet(
  spreadsheetId: string,
  sheetName: string,
  rowIndex: number,
  accessToken: string
) {
  const range = encodeURIComponent(formatSheetRange(sheetName, `A${rowIndex}:F${rowIndex}`));
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:clear`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({})
  });

  if (!res.ok) {
    throw await createSheetsApiError(res, 'Gagal menghapus baris dari Google Sheets');
  }
  return await res.json();
}

/**
 * Executes a batch update to Google Sheets cells.
 */
export async function batchUpdateSheetValues(
  spreadsheetId: string,
  data: Array<{ range: string; values: any[][] }>,
  accessToken: string
) {
  if (!data || data.length === 0) return { totalUpdatedCells: 0 };
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data
      })
    }
  );
  if (!res.ok) {
    throw await createSheetsApiError(res, 'Gagal batch update Google Sheets');
  }
  return await res.json();
}

/**
 * Creates a brand new Google Spreadsheet with the exact template headers & formatting.
 */
export async function createNewProjectSpreadsheet(
  title: string,
  accessToken: string
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; sheetName: string }> {
  const payload = {
    properties: {
      title: title || 'Financial Tracker - Mutasi & Cashflow'
    },
    sheets: [
      {
        properties: {
          title: 'Sheet1',
          gridProperties: {
            frozenRowCount: 1
          }
        },
        data: [
          {
            startRow: 0,
            startColumn: 0,
            rowData: [
              {
                values: [
                  { userEnteredValue: { stringValue: 'Bulan' } },
                  { userEnteredValue: { stringValue: 'Kategori' } },
                  { userEnteredValue: { stringValue: 'Akun' } },
                  { userEnteredValue: { stringValue: 'Tipe' } },
                  { userEnteredValue: { stringValue: 'Jumlah' } },
                  { userEnteredValue: { stringValue: 'Catatan' } }
                ]
              }
            ]
          }
        ]
      }
    ]
  };

  const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    throw await createSheetsApiError(res, 'Gagal membuat spreadsheet baru');
  }

  const data = await res.json();
  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl: data.spreadsheetUrl,
    sheetName: 'Sheet1'
  };
}

/**
 * Lists user spreadsheets from Google Drive to allow 1-click project selection.
 */
export async function listUserSpreadsheets(
  accessToken: string
): Promise<Array<{ id: string; name: string; modifiedTime?: string; webViewLink?: string }>> {
  const query = encodeURIComponent("mimeType='application/vnd.google-apps.spreadsheet' and trashed=false");
  const fields = encodeURIComponent('files(id, name, modifiedTime, webViewLink)');
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=modifiedTime desc&pageSize=20&fields=${fields}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );

  if (!res.ok) {
    throw await createSheetsApiError(res, 'Gagal mengambil daftar file spreadsheet');
  }

  const data = await res.json();
  return data.files || [];
}

/**
 * Searches user Google Drive for a spreadsheet matching a name (e.g. 'INVESTMENT').
 */
export async function findSpreadsheetByName(
  namePattern: string,
  accessToken: string
): Promise<{ id: string; name: string; webViewLink?: string } | null> {
  try {
    const files = await listUserSpreadsheets(accessToken);
    if (!files || files.length === 0) return null;
    const target = namePattern.toUpperCase().trim();
    const exact = files.find((f) => f.name.toUpperCase().trim() === target);
    if (exact) return exact;
    const contains = files.find((f) => f.name.toUpperCase().includes(target));
    if (contains) return contains;
    return null;
  } catch (err) {
    console.warn('findSpreadsheetByName failed:', err);
    return null;
  }
}

/**
 * Probes real existing tabs in a public Google Sheet via GViz (without OAuth) by comparing against Tab 0 fingerprint
 * and rejecting silent GViz fallbacks to INVESTMENT or mismatched tabs.
 * Discovers year-suffixed tabs ("APRIL 2026".."DESEMBER 2026", "JANUARI 2027"..) and bare month tabs seamlessly.
 */
async function discoverPublicSheetTitles(spreadsheetId: string): Promise<string[]> {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  if (!cleanId) return [];

  let tab0Signature = '';
  let tab0IsInvestment = false;
  let tab0MonthHint = '';

  try {
    const { rawGrid } = await fetchPublicSheetGridGviz(cleanId, undefined, 'A1:I4');
    if (rawGrid && rawGrid.length > 0) {
      tab0Signature = JSON.stringify(rawGrid.slice(0, 4));
      tab0IsInvestment = isLikelyInvestmentJournalGrid(rawGrid);
      if (!tab0IsInvestment) {
        tab0MonthHint = `${String(rawGrid[1]?.[0] || '')} ${String(rawGrid[0]?.[7] || '')}`.toLowerCase();
      }
    }
  } catch {
    return [];
  }

  const months = [
    'JANUARI',
    'FEBRUARI',
    'MARET',
    'APRIL',
    'MEI',
    'JUNI',
    'JULI',
    'AGUSTUS',
    'SEPTEMBER',
    'OKTOBER',
    'NOVEMBER',
    'DESEMBER'
  ];

  const currentYear = Math.max(2026, new Date().getFullYear());
  const yearsToProbe = Array.from(new Set([2026, 2027, currentYear, currentYear + 1])).sort();

  // Build candidate list: year-suffixed first (preferred), plus bare 2026 names as fallback
  const candidates: string[] = [];
  for (const yr of yearsToProbe) {
    for (const m of months) {
      candidates.push(`${m} ${yr}`);
    }
  }
  for (const m of months) {
    candidates.push(m);
  }

  const discovered: string[] = [];
  if (tab0IsInvestment) {
    discovered.push('INVESTMENT');
  }

  const probeResults = await Promise.all(
    candidates.map(async (candidate) => {
      try {
        const { rawGrid } = await fetchPublicSheetGridGviz(cleanId, candidate, 'A1:I4');
        if (!rawGrid || rawGrid.length === 0) return null;
        if (isLikelyInvestmentJournalGrid(rawGrid)) return null;

        const sig = JSON.stringify(rawGrid.slice(0, 4));
        if (tab0Signature && sig === tab0Signature) {
          // Only valid if Tab 0 itself genuinely belongs to this candidate's month
          const mWord = candidate.toLowerCase().replace(/\d+/g, '').trim();
          if (!tab0MonthHint || !tab0MonthHint.includes(mWord.slice(0, 3))) {
            return null;
          }
        }
        return candidate;
      } catch {
        return null;
      }
    })
  );

  // Also probe master PORTOFOLIO LOG / PORTFOLIO LOG tabs
  const portfolioLogCandidates = ['PORTOFOLIO LOG', 'PORTFOLIO LOG'];
  for (const logCand of portfolioLogCandidates) {
    try {
      const { rawGrid } = await fetchPublicSheetGridGviz(cleanId, logCand, 'A1:M6');
      if (!rawGrid || rawGrid.length === 0) continue;
      if (isLikelyInvestmentJournalGrid(rawGrid)) continue;
      const sig = JSON.stringify(rawGrid.slice(0, 4));
      if (tab0Signature && sig === tab0Signature) continue;
      if (isLikelyPortfolioLogGrid(rawGrid)) {
        discovered.push(logCand);
        break;
      }
    } catch {
      // ignore missing candidate
    }
  }

  // Add discovered month tabs, avoiding duplicates if both "DESEMBER 2026" and "DESEMBER" somehow matched
  const seenKeys = new Set<string>();
  for (const hit of probeResults) {
    if (!hit) continue;
    const key = hit.toLowerCase().trim();
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      discovered.push(hit);
    }
  }

  return discovered;
}

/**
 * Retrieves all sheet/tab titles from a Google Spreadsheet (supports both OAuth token and live public GViz discovery).
 */
export async function getSpreadsheetSheetTitles(
  spreadsheetId: string,
  accessToken?: string | null
): Promise<string[]> {
  if (accessToken) {
    try {
      const details = await getSpreadsheetDetails(spreadsheetId, accessToken);
      if (details && details.sheets && Array.isArray(details.sheets)) {
        const list = details.sheets
          .map((s: any) => s.properties?.title)
          .filter((title: any) => typeof title === 'string' && title.trim().length > 0);
        if (list.length > 0) return list;
      }
    } catch (err) {
      console.warn('OAuth getSpreadsheetSheetTitles fallback to live public link probing:', err);
    }
  }

  // Live public GViz discovery (finds APRIL 2026..DESEMBER 2026, JANUARI 2027, etc. even when OAuth token is expired!)
  try {
    const probed = await discoverPublicSheetTitles(spreadsheetId);
    if (probed.length > 0) {
      return probed;
    }
  } catch (err) {
    console.warn('discoverPublicSheetTitles failed:', err);
  }

  // Last-resort fallback: prefer previously synced real tab titles from cache if available
  try {
    const cached = typeof localStorage !== 'undefined' ? localStorage.getItem('kelvin_financial_available_sheets') : null;
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {}

  return [
    'APRIL 2026',
    'MEI 2026',
    'JUNI 2026',
    'JULI 2026',
    'AGUSTUS 2026',
    'SEPTEMBER 2026',
    'OKTOBER 2026',
    'NOVEMBER 2026',
    'DESEMBER 2026',
    'JANUARI 2027',
    'INVESTMENT'
  ];
}

/**
 * Updates a single cell or small range directly in Google Sheets.
 */
export async function updateCellInSheet(
  spreadsheetId: string,
  sheetName: string,
  cellA1: string,
  value: string | number,
  accessToken: string
) {
  const range = encodeURIComponent(formatSheetRange(sheetName, cellA1));
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ values: [[value]] })
    }
  );

  if (!res.ok) {
    throw await createSheetsApiError(res, `Gagal memperbarui sel ${cellA1}`);
  }
  return await res.json();
}

/**
 * Synchronizes account/wallet rename (and optional initial balance update) across Google Sheets
 * transaction rows (A1:F500) and account tables (G1:N100) using atomic batchUpdate.
 */
export async function syncRenameAccountInSheet(
  spreadsheetId: string,
  sheetName: string,
  oldAccountName: string,
  newAccountName: string,
  accessToken: string,
  newInitialBalance?: number
): Promise<number> {
  const targetOld = oldAccountName.trim().toLowerCase();
  const newName = newAccountName.trim();
  const updates: Array<{ range: string; values: any[][] }> = [];
  let saldoAwalRowFound = false;

  // 1. Scan transactions A1:F500 (strict OAuth)
  const rows = await fetchSheetValues(
    spreadsheetId,
    formatSheetRange(sheetName, 'A1:F500'),
    accessToken,
    true
  );

  if (rows && rows.length > 0) {
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length < 3) continue;
      const currentAcc = (row[2] || '').toString().trim().toLowerCase();
      if (currentAcc === targetOld) {
        const rowNumber = i + 1;
        if (oldAccountName.trim() !== newName) {
          updates.push({
            range: formatSheetRange(sheetName, `C${rowNumber}`),
            values: [[newName]]
          });
        }
        const colKat = (row[1] || '').toString().trim().toLowerCase();
        const colTipe = (row[3] || '').toString().trim().toLowerCase();
        if (
          newInitialBalance !== undefined &&
          (colTipe === 'saldo bulan lalu' || colKat.includes('saldo awal'))
        ) {
          saldoAwalRowFound = true;
          updates.push({
            range: formatSheetRange(sheetName, `E${rowNumber}`),
            values: [[Math.round(Number(newInitialBalance) || 0)]]
          });
        }
      }
    }
  }

  // 2. Scan side accounts grid G1:N100
  const sideGrid = await fetchSheetValues(
    spreadsheetId,
    formatSheetRange(sheetName, 'G1:N100'),
    accessToken,
    true
  );

  if (sideGrid && sideGrid.length > 0 && oldAccountName.trim() !== newName) {
    const colLetters = ['G', 'H', 'I', 'J', 'K', 'L', 'M', 'N'];
    for (let r = 0; r < sideGrid.length; r++) {
      const row = sideGrid[r];
      if (!row) continue;
      for (let c = 0; c < row.length; c++) {
        const cellVal = (row[c] || '').toString().trim().toLowerCase();
        if (cellVal === targetOld) {
          const cellRef = `${colLetters[c]}${r + 1}`;
          updates.push({
            range: formatSheetRange(sheetName, cellRef),
            values: [[newName]]
          });
        }
      }
    }
  }

  if (updates.length > 0) {
    await batchUpdateSheetValues(spreadsheetId, updates, accessToken);
  }

  // If user edited saldoAwal and no Saldo Awal row existed yet for this account, append one
  if (newInitialBalance !== undefined && newInitialBalance !== 0 && !saldoAwalRowFound) {
    await appendRowToSheet(
      spreadsheetId,
      sheetName,
      {
        bulan: sheetName,
        kategori: 'Saldo Awal',
        akun: newName,
        tipe: 'Saldo Bulan Lalu',
        jumlah: Math.round(Number(newInitialBalance) || 0),
        catatan: `Saldo Awal Rekening ${newName}`
      },
      accessToken
    );
    return updates.length + 1;
  }

  return updates.length;
}

/**
 * Adds a new wallet/account to Google Sheets with its initial balance row in A:F
 * and registers its name in the Nama Akun side table if an empty slot is available.
 */
export async function syncAddAccountToSheet(
  spreadsheetId: string,
  sheetName: string,
  accountName: string,
  initialBalance: number = 0,
  accessToken: string
) {
  const cleanName = accountName.trim();
  const newTx: Omit<Transaction, 'id'> = {
    bulan: sheetName,
    kategori: 'Saldo Awal',
    akun: cleanName,
    tipe: 'Saldo Bulan Lalu',
    jumlah: Math.round(Number(initialBalance) || 0),
    catatan: `Saldo Awal Rekening ${cleanName}`
  };

  const appendRes = await appendRowToSheet(spreadsheetId, sheetName, newTx, accessToken);

  // Also check if Nama Akun table in G1:N100 has an empty slot right below its entries
  try {
    const grid = await fetchSheetValues(
      spreadsheetId,
      formatSheetRange(sheetName, 'G1:N100'),
      accessToken,
      true
    );
    let accCol = -1;
    let headerRow = -1;
    let alreadyExists = false;
    let lastAccRow = -1;

    for (let r = 0; r < grid.length; r++) {
      const row = grid[r] || [];
      if (headerRow === -1) {
        for (let c = 0; c < row.length; c++) {
          const val = (row[c] || '').toString().trim().toLowerCase();
          if (val === 'nama akun' || val === 'rekening' || val.includes('nama akun') || val.includes('dompet & rekening')) {
            headerRow = r;
            accCol = c;
            lastAccRow = r;
            break;
          }
        }
      } else if (accCol >= 0) {
        const val = (row[accCol] || '').toString().trim();
        const low = val.toLowerCase();
        if (!val || low.startsWith('total') || low.startsWith('dana darurat') || low.startsWith('jenis budgeting')) {
          // If this row is blank (not a Total row), we can safely write the account name here
          if (!val && !alreadyExists) {
            const targetCell = `${colIndexToA1(6 + accCol)}${r + 1}`;
            await updateCellInSheet(spreadsheetId, sheetName, targetCell, cleanName, accessToken);
          }
          break;
        }
        if (low === cleanName.toLowerCase()) {
          alreadyExists = true;
        }
        lastAccRow = r;
      }
    }
    if (headerRow >= 0 && !alreadyExists && lastAccRow === grid.length - 1) {
      const targetCell = `${colIndexToA1(6 + accCol)}${lastAccRow + 2}`;
      await updateCellInSheet(spreadsheetId, sheetName, targetCell, cleanName, accessToken);
    }
  } catch (e) {
    if (e instanceof SheetsApiError && (e.isAuthError || e.isPermissionError)) {
      throw e;
    }
  }

  return appendRes;
}

/**
 * Removes an account entry from the Nama Akun side table and clears its Saldo Awal row in Google Sheets.
 */
export async function syncDeleteAccountFromSheet(
  spreadsheetId: string,
  sheetName: string,
  accountName: string,
  accessToken: string
): Promise<number> {
  const targetLower = accountName.trim().toLowerCase();
  let clearedCount = 0;

  // 1. Clear Saldo Awal / Saldo Bulan Lalu rows for this account in A1:F500
  const rows = await fetchSheetValues(
    spreadsheetId,
    formatSheetRange(sheetName, 'A1:F500'),
    accessToken,
    true
  );
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    const colKat = (row[1] || '').toString().trim().toLowerCase();
    const colAcc = (row[2] || '').toString().trim().toLowerCase();
    const colTipe = (row[3] || '').toString().trim().toLowerCase();
    if (colAcc === targetLower && (colTipe === 'saldo bulan lalu' || colKat.includes('saldo awal'))) {
      await clearRowInSheet(spreadsheetId, sheetName, i + 1, accessToken);
      clearedCount++;
    }
  }

  // 2. Clear matching account name in G1:N100 Nama Akun table
  const sideGrid = await fetchSheetValues(
    spreadsheetId,
    formatSheetRange(sheetName, 'G1:N100'),
    accessToken,
    true
  );
  for (let r = 0; r < sideGrid.length; r++) {
    const row = sideGrid[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c++) {
      const val = (row[c] || '').toString().trim().toLowerCase();
      if (val === targetLower) {
        const cellA1 = `${colIndexToA1(6 + c)}${r + 1}`;
        await updateCellInSheet(spreadsheetId, sheetName, cellA1, '', accessToken);
        clearedCount++;
      }
    }
  }

  return clearedCount;
}

/**
 * Synchronizes new or updated investment asset to Google Sheets (when no INVESTMENT tab exists).
 */
export async function syncAssetToSheet(
  spreadsheetId: string,
  sheetName: string,
  oldAssetName: string,
  updatedAsset: { nama: string; nilaiAkhirBulan: number; depositWd?: number; alokasiPercent?: number; warna?: string },
  accessToken: string
): Promise<{ updated: boolean; rowIndex?: number }> {
  const targetOld = oldAssetName.trim().toLowerCase();
  const safeName = updatedAsset.nama.trim();
  const safeAmount = Math.round(Number(updatedAsset.nilaiAkhirBulan) || 0);

  // 1. Look for existing row in A1:F500 (strict OAuth)
  const rows = await fetchSheetValues(
    spreadsheetId,
    formatSheetRange(sheetName, 'A1:F500'),
    accessToken,
    true
  );
  if (rows && rows.length > 0 && targetOld) {
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row) continue;
      const colKat = (row[1] || '').toString().trim().toLowerCase();
      const colAcc = (row[2] || '').toString().trim().toLowerCase();
      const colNote = (row[5] || '').toString().trim().toLowerCase();

      const isMatch =
        colAcc === targetOld ||
        ((colKat.includes('investasi') || colKat.includes('investment')) &&
          (colAcc === targetOld || colNote.includes(targetOld)));

      if (isMatch) {
        const rowNumber = i + 1;
        await batchUpdateSheetValues(
          spreadsheetId,
          [
            { range: formatSheetRange(sheetName, `C${rowNumber}`), values: [[safeName]] },
            { range: formatSheetRange(sheetName, `E${rowNumber}`), values: [[safeAmount]] }
          ],
          accessToken
        );
        return { updated: true, rowIndex: rowNumber };
      }
    }
  }

  // 2. If not found in rows, append as a new investment row so Google Sheet holds this asset
  const newTx: Omit<Transaction, 'id'> = {
    bulan: sheetName,
    kategori: 'Investment',
    akun: safeName,
    tipe: 'Saldo Bulan Lalu',
    jumlah: safeAmount,
    catatan: `Aset Investasi: ${safeName}`
  };

  const appendRes = await appendRowToSheet(spreadsheetId, sheetName, newTx, accessToken);
  return { updated: true, rowIndex: appendRes?.rowIndex };
}

/**
 * Deletes an investment asset row from a monthly sheet (fallback when no INVESTMENT tab exists).
 */
export async function deleteAssetFromSheet(
  spreadsheetId: string,
  sheetName: string,
  assetName: string,
  accessToken: string
): Promise<boolean> {
  const target = assetName.trim().toLowerCase();
  const rows = await fetchSheetValues(
    spreadsheetId,
    formatSheetRange(sheetName, 'A1:F500'),
    accessToken,
    true
  );
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    const colKat = (row[1] || '').toString().trim().toLowerCase();
    const colAcc = (row[2] || '').toString().trim().toLowerCase();
    const colNote = (row[5] || '').toString().trim().toLowerCase();
    if (
      colAcc === target &&
      (colKat.includes('investasi') || colKat.includes('investment') || colNote.includes('aset investasi'))
    ) {
      await clearRowInSheet(spreadsheetId, sheetName, i + 1, accessToken);
      return true;
    }
  }
  return false;
}

/**
 * Internal helper to locate the "Jenis Budgeting" header and column indices in A1:N100.
 */
function findBudgetTableLayout(grid: string[][]): {
  headerRow: number;
  nameCol: number;
  saldoAwalCol: number;
  budgetingCol: number;
  endCol: number;
} | null {
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];
    if (!row) continue;
    for (let c = 5; c < row.length; c++) {
      const text = (row[c] || '').toString().trim().toLowerCase();
      if (
        text === 'jenis budgeting' ||
        text === 'pos budgeting' ||
        text.includes('jenis budgeting') ||
        text.includes('alokasi budgeting')
      ) {
        let saldoAwalCol = -1;
        let budgetingCol = -1;
        for (let hc = c + 1; hc < Math.min(row.length, c + 9); hc++) {
          const hText = (row[hc] || '').toString().trim().toLowerCase();
          if (
            saldoAwalCol === -1 &&
            (hText.includes('saldo awal') ||
              hText.includes('s. awal') ||
              hText.includes('saldo bulan lalu') ||
              hText.includes('sisa saldo bulan lalu') ||
              hText.includes('sisa bulan lalu') ||
              hText.includes('saldo lalu') ||
              hText.includes('carry over'))
          ) {
            saldoAwalCol = hc;
          } else if (
            budgetingCol === -1 &&
            (hText === 'budgeting' ||
              hText.includes('budgeting') ||
              hText.includes('target') ||
              hText.includes('plafon') ||
              hText.includes('alokasi') ||
              hText.includes('kuota') ||
              hText.includes('jatah')) &&
            !hText.includes('jenis') &&
            !hText.includes('total')
          ) {
            budgetingCol = hc;
          }
        }
        if (saldoAwalCol === -1) saldoAwalCol = c + 1;
        if (budgetingCol === -1) budgetingCol = c + 2;
        return {
          headerRow: r,
          nameCol: c,
          saldoAwalCol,
          budgetingCol,
          endCol: c + 6
        };
      }
    }
  }
  return null;
}

/**
 * Adds a new budget envelope row to the "Jenis Budgeting" table in Google Sheets.
 */
export async function syncAddBudgetToSheet(
  spreadsheetId: string,
  sheetName: string,
  budget: { nama: string; saldoAwal?: number; budgeting?: number; targetBulanan?: number },
  accessToken: string
): Promise<{ success: boolean; cell?: string; row?: number }> {
  const grid = await fetchSheetValues(
    spreadsheetId,
    formatSheetRange(sheetName, 'A1:N100'),
    accessToken,
    true
  );

  const layout = findBudgetTableLayout(grid);
  if (!layout) {
    throw new SheetsApiError(
      `Tabel "Jenis Budgeting" tidak ditemukan di tab ${sheetName}. Pastikan tab memiliki header "Jenis Budgeting".`,
      404
    );
  }

  // Find the first empty row below the header (stop before any Total/Grand Total row)
  let insertRow0Based = layout.headerRow + 1;
  let hitTotalRow = false;
  for (let r = layout.headerRow + 1; r < grid.length; r++) {
    const val = (grid[r]?.[layout.nameCol] || '').toString().trim();
    const low = val.toLowerCase();
    if (!val) {
      insertRow0Based = r;
      break;
    }
    if (low.startsWith('total') || low.startsWith('grand total') || low.startsWith('nama akun') || low.startsWith('dana darurat')) {
      insertRow0Based = r;
      hitTotalRow = true;
      break;
    }
    insertRow0Based = r + 1;
  }

  // If a Total row sits right below the last budget item, shift cells down ONLY in the budget table columns (never breaking A:F)
  if (hitTotalRow) {
    const details = await getSpreadsheetDetails(spreadsheetId, accessToken);
    const sheetMeta = (details.sheets || []).find(
      (s: any) => (s.properties?.title || '').toLowerCase() === sheetName.toLowerCase()
    );
    const numericSheetId = sheetMeta?.properties?.sheetId;
    if (typeof numericSheetId === 'number') {
      const insertRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          requests: [
            {
              insertRange: {
                range: {
                  sheetId: numericSheetId,
                  startRowIndex: insertRow0Based,
                  endRowIndex: insertRow0Based + 1,
                  startColumnIndex: layout.nameCol,
                  endColumnIndex: layout.endCol + 1
                },
                shiftDimension: 'ROWS'
              }
            }
          ]
        })
      });
      if (!insertRes.ok) {
        throw await createSheetsApiError(insertRes, 'Gagal menyisipkan baris budget baru di Google Sheets');
      }
    }
  }

  const rowNum = insertRow0Based + 1;
  const nameCell = `${colIndexToA1(layout.nameCol)}${rowNum}`;
  const saldoAwalCell = `${colIndexToA1(layout.saldoAwalCol)}${rowNum}`;
  const budgetingCell = `${colIndexToA1(layout.budgetingCol)}${rowNum}`;
  const monthlyVal = Math.round(Number(budget.budgeting ?? budget.targetBulanan) || 0);
  const saldoAwalVal = Math.round(Number(budget.saldoAwal) || 0);

  await batchUpdateSheetValues(
    spreadsheetId,
    [
      { range: formatSheetRange(sheetName, nameCell), values: [[budget.nama.trim()]] },
      { range: formatSheetRange(sheetName, saldoAwalCell), values: [[saldoAwalVal]] },
      { range: formatSheetRange(sheetName, budgetingCell), values: [[monthlyVal]] }
    ],
    accessToken
  );

  return { success: true, cell: nameCell, row: rowNum };
}

/**
 * Synchronizes budget category title, monthly target, and initial balance edits to Google Sheets bi-directionally.
 * Accurately updates Name, Saldo Awal, and Budgeting columns without overwriting adjacent columns.
 */
export async function syncBudgetToSheet(
  spreadsheetId: string,
  sheetName: string,
  oldBudgetName: string,
  newBudgetName: string,
  newTarget?: number,
  knownCell?: string,
  accessToken?: string,
  newSaldoAwal?: number
): Promise<{ success: boolean; cell?: string }> {
  if (!accessToken) {
    throw new SheetsApiError('Izin tulis Google Sheets dibutuhkan.', 401);
  }

  const targetOld = oldBudgetName.trim().toLowerCase();
  const safeNewName = newBudgetName.trim();

  const grid = await fetchSheetValues(
    spreadsheetId,
    formatSheetRange(sheetName, 'A1:N100'),
    accessToken,
    true
  );

  const layout = findBudgetTableLayout(grid);

  let targetRow1Based = -1;
  let nameCol = layout ? layout.nameCol : -1;

  // 1. Parse knownCell if provided (e.g. "H18") and verify it matches
  if (knownCell) {
    const match = knownCell.match(/^([A-Z]+)(\d+)$/i);
    if (match) {
      const rowNum = parseInt(match[2], 10);
      let colIdx = 0;
      const letters = match[1].toUpperCase();
      for (let i = 0; i < letters.length; i++) {
        colIdx = colIdx * 26 + (letters.charCodeAt(i) - 64);
      }
      colIdx -= 1;
      const existingVal = (grid[rowNum - 1]?.[colIdx] || '').toString().trim().toLowerCase();
      if (existingVal && (existingVal === targetOld || existingVal.includes(targetOld) || targetOld.includes(existingVal))) {
        targetRow1Based = rowNum;
        nameCol = colIdx;
      }
    }
  }

  // 2. Otherwise search in the budget table (or full grid cols 5..13)
  if (targetRow1Based === -1) {
    const startR = layout ? layout.headerRow + 1 : 0;
    for (let r = startR; r < grid.length; r++) {
      const row = grid[r];
      if (!row) continue;
      const colsToCheck = layout ? [layout.nameCol] : Array.from({ length: Math.max(0, row.length - 5) }, (_, idx) => idx + 5);
      for (const c of colsToCheck) {
        const val = (row[c] || '').toString().trim().toLowerCase();
        if (
          val === targetOld ||
          (targetOld.includes('dating') && val.includes('dating')) ||
          (targetOld.includes('listrik') && val.includes('listrik')) ||
          (targetOld.includes('entertainment') && val.includes('entertainment')) ||
          (targetOld.includes('transport') && val.includes('transport'))
        ) {
          targetRow1Based = r + 1;
          nameCol = c;
          break;
        }
      }
      if (targetRow1Based !== -1) break;
    }
  }

  if (targetRow1Based === -1 || nameCol === -1) {
    throw new SheetsApiError(
      `Pos budgeting "${oldBudgetName}" tidak ditemukan di tab ${sheetName}.`,
      404
    );
  }

  const saldoAwalCol = layout ? layout.saldoAwalCol : nameCol + 1;
  const budgetingCol = layout ? layout.budgetingCol : nameCol + 2;
  const nameCellA1 = `${colIndexToA1(nameCol)}${targetRow1Based}`;

  const updates: Array<{ range: string; values: any[][] }> = [
    { range: formatSheetRange(sheetName, nameCellA1), values: [[safeNewName]] }
  ];

  if (newSaldoAwal !== undefined) {
    const saldoCellA1 = `${colIndexToA1(saldoAwalCol)}${targetRow1Based}`;
    updates.push({
      range: formatSheetRange(sheetName, saldoCellA1),
      values: [[Math.round(Number(newSaldoAwal) || 0)]]
    });
  }

  if (newTarget !== undefined) {
    const targetCellA1 = `${colIndexToA1(budgetingCol)}${targetRow1Based}`;
    updates.push({
      range: formatSheetRange(sheetName, targetCellA1),
      values: [[Math.round(Number(newTarget) || 0)]]
    });
  }

  await batchUpdateSheetValues(spreadsheetId, updates, accessToken);
  return { success: true, cell: nameCellA1 };
}

/**
 * Deletes/clears a budget category row from the "Jenis Budgeting" table in Google Sheets.
 */
export async function syncDeleteBudgetFromSheet(
  spreadsheetId: string,
  sheetName: string,
  budgetName: string,
  knownCell: string | undefined,
  accessToken: string
): Promise<boolean> {
  const targetLower = budgetName.trim().toLowerCase();
  const grid = await fetchSheetValues(
    spreadsheetId,
    formatSheetRange(sheetName, 'A1:N100'),
    accessToken,
    true
  );

  const layout = findBudgetTableLayout(grid);
  let targetRow1Based = -1;
  let startCol = layout ? layout.nameCol : 7;
  let endCol = layout ? layout.endCol : 13;

  if (knownCell) {
    const match = knownCell.match(/^([A-Z]+)(\d+)$/i);
    if (match) {
      const rowNum = parseInt(match[2], 10);
      let colIdx = 0;
      const letters = match[1].toUpperCase();
      for (let i = 0; i < letters.length; i++) {
        colIdx = colIdx * 26 + (letters.charCodeAt(i) - 64);
      }
      colIdx -= 1;
      const existingVal = (grid[rowNum - 1]?.[colIdx] || '').toString().trim().toLowerCase();
      if (existingVal === targetLower) {
        targetRow1Based = rowNum;
        startCol = colIdx;
        endCol = Math.max(endCol, colIdx + 6);
      }
    }
  }

  if (targetRow1Based === -1) {
    const startR = layout ? layout.headerRow + 1 : 0;
    for (let r = startR; r < grid.length; r++) {
      const row = grid[r];
      if (!row) continue;
      const colsToCheck = layout ? [layout.nameCol] : Array.from({ length: Math.max(0, row.length - 5) }, (_, idx) => idx + 5);
      for (const c of colsToCheck) {
        const val = (row[c] || '').toString().trim().toLowerCase();
        if (val === targetLower) {
          targetRow1Based = r + 1;
          startCol = c;
          endCol = Math.max(endCol, c + 6);
          break;
        }
      }
      if (targetRow1Based !== -1) break;
    }
  }

  if (targetRow1Based === -1) {
    return false;
  }

  const clearRange = formatSheetRange(
    sheetName,
    `${colIndexToA1(startCol)}${targetRow1Based}:${colIndexToA1(endCol)}${targetRow1Based}`
  );
  const res = await fetch(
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
  if (!res.ok) {
    throw await createSheetsApiError(res, `Gagal menghapus pos budgeting "${budgetName}" dari Google Sheets`);
  }
  return true;
}

/**
 * Duplicates a source month tab in Google Sheets to open a new month (e.g. "FEBRUARI 2027"),
 * preserving 100% of formulas, Column C wallet dropdowns, formatting, and layout.
 * Optionally clears old transaction rows and carries over ending balances into "Saldo Bulan Lalu" rows.
 */
export async function createNextMonthSheetTab(
  spreadsheetId: string,
  sourceTabName: string,
  newTabTitle: string,
  monthLabel: string,
  accessToken: string,
  options?: {
    cleanTransactions?: boolean;
    carryOverAccounts?: AccountBalance[];
  }
): Promise<{ createdTitle: string; updatedRows: number }> {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  const targetTitle = newTabTitle.trim();
  if (!cleanId || !targetTitle) {
    throw new Error('Nama tab bulan baru tidak valid.');
  }

  const details = await getSpreadsheetDetails(cleanId, accessToken);
  const sheets: any[] = details?.sheets || [];
  if (sheets.length === 0) {
    throw new Error('Tidak ada tab ditemukan di Google Spreadsheet.');
  }

  const alreadyExists = sheets.some(
    (s) => String(s?.properties?.title || '').trim().toLowerCase() === targetTitle.toLowerCase()
  );
  if (alreadyExists) {
    throw new Error(`Tab "${targetTitle}" sudah ada di Google Sheet Anda.`);
  }

  const sourceSheet =
    sheets.find(
      (s) => String(s?.properties?.title || '').trim().toLowerCase() === sourceTabName.trim().toLowerCase()
    ) || sheets[sheets.length - 1];

  const sourceSheetId = sourceSheet?.properties?.sheetId;
  if (typeof sourceSheetId !== 'number') {
    throw new Error(`Tab acuan "${sourceTabName}" tidak ditemukan.`);
  }

  // 1. Duplicate source tab to the end of the workbook (retains all formulas, formatting, and dropdowns)
  const dupRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        requests: [
          {
            duplicateSheet: {
              sourceSheetId,
              insertSheetIndex: sheets.length,
              newSheetName: targetTitle
            }
          }
        ]
      })
    }
  );

  if (!dupRes.ok) {
    throw await createSheetsApiError(dupRes, `Gagal membuat tab baru "${targetTitle}" di Google Sheets`);
  }

  let updatedRows = 0;

  // 2. Optionally clean old transactions, update Bulan column, and carry over ending balances
  if (options?.cleanTransactions) {
    const safeRange = formatSheetRange(targetTitle, 'A1:H140');
    const existingRows = await fetchSheetValues(cleanId, safeRange, accessToken);
    const dataUpdates: Array<{ range: string; values: (string | number)[][] }> = [];

    // Update summary header month label in H1 if present
    const h1 = String(existingRows?.[0]?.[7] || '').trim();
    if (h1) {
      dataUpdates.push({
        range: formatSheetRange(targetTitle, 'H1'),
        values: [[monthLabel]]
      });
    }

    // Build lookup map of ending account balances for carry-over
    const carryMap = new Map<string, number>();
    if (Array.isArray(options.carryOverAccounts)) {
      options.carryOverAccounts.forEach((acc) => {
        const key = normalizeAccountKey(acc.nama);
        if (key) carryMap.set(key, acc.totalSaldo);
      });
    }

    // Track if we already assigned a Saldo Bulan Lalu row for a given account (to avoid overwriting multiple rows of same account blindly)
    const assignedCarryKeys = new Set<string>();

    for (let r = 1; r < existingRows.length; r++) {
      const row = existingRows[r] || [];
      const colA = String(row[0] || '').trim();
      const colB = String(row[1] || '').trim();
      const colC = String(row[2] || '').trim();
      const colD = String(row[3] || '').trim();
      const colE = String(row[4] || '').trim();
      const colF = String(row[5] || '').trim();
      const rowNum = r + 1;

      const isBlankRow = !colA && !colB && !colC && !colD && !colE && !colF;
      if (isBlankRow) continue;

      const tipeLower = colD.toLowerCase();
      const katLower = colB.toLowerCase();
      const isCarryRow =
        tipeLower === 'saldo bulan lalu' || katLower.includes('saldo awal');

      if (isCarryRow) {
        const cleanAcc = normalizeAccountKey(colC);
        const carryVal =
          cleanAcc && !assignedCarryKeys.has(cleanAcc) && carryMap.has(cleanAcc)
            ? carryMap.get(cleanAcc)!
            : undefined;
        if (cleanAcc && carryVal !== undefined) {
          assignedCarryKeys.add(cleanAcc);
          dataUpdates.push({
            range: formatSheetRange(targetTitle, `A${rowNum}`),
            values: [[monthLabel]]
          });
          dataUpdates.push({
            range: formatSheetRange(targetTitle, `E${rowNum}`),
            values: [[carryVal]]
          });
          updatedRows += 1;
        } else if (colA) {
          dataUpdates.push({
            range: formatSheetRange(targetTitle, `A${rowNum}`),
            values: [[monthLabel]]
          });
        }
      } else if (
        tipeLower === 'expense' ||
        tipeLower === 'income' ||
        tipeLower === 'transfer keluar' ||
        tipeLower === 'transfer masuk'
      ) {
        // Clear previous month's transaction values while keeping Column A month label & dropdown rules
        dataUpdates.push({
          range: formatSheetRange(targetTitle, `A${rowNum}:F${rowNum}`),
          values: [[monthLabel, '', '', '', '', '']]
        });
        updatedRows += 1;
      } else if (colA && !colB && !colC && !colD) {
        // Empty ready-to-fill row that already has month dropdown filled
        dataUpdates.push({
          range: formatSheetRange(targetTitle, `A${rowNum}`),
          values: [[monthLabel]]
        });
      }
    }

    if (dataUpdates.length > 0) {
      const updateRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: dataUpdates
          })
        }
      );
      if (!updateRes.ok) {
        console.warn('Tab berhasil dibuat, tetapi pembersihan baris sebagian gagal.');
      }
    }
  }

  return { createdTitle: targetTitle, updatedRows };
}

/**
 * Checks whether a 2D sheet grid matches the master PORTOFOLIO LOG structure
 * (Month + Year columns and Net Worth / broker columns, NOT the INVESTMENT trading journal).
 */
export function isLikelyPortfolioLogGrid(rows: any[][]): boolean {
  if (!Array.isArray(rows) || rows.length < 3) return false;
  if (isLikelyInvestmentJournalGrid(rows)) return false;

  const topText = rows
    .slice(0, 3)
    .flat()
    .map((c) => String(c || '').trim().toLowerCase())
    .join(' ');

  const hasHeaderCue =
    topText.includes('nilai akhir bulan') ||
    topText.includes('net worth') ||
    topText.includes('net profit') ||
    topText.includes('pluang') ||
    topText.includes('total profit');

  let monthYearRows = 0;
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const colA = String(rows[i]?.[0] || '').trim().toLowerCase();
    const colB = String(rows[i]?.[1] || '').trim();
    if (MONTH_ORDER_MAP[colA] !== undefined && /^20\d{2}$/.test(colB)) {
      monthYearRows += 1;
    } else if (colA) {
      const p = parseMonthTab(colA);
      if (p.isValidMonth && p.hasExplicitYear) {
        monthYearRows += 1;
      }
    }
  }

  return monthYearRows >= 2 || (hasHeaderCue && monthYearRows >= 1);
}

/**
 * Parses the master "PORTOFOLIO LOG" tab grid (A1:R200) into structured multi-year
 * InvestmentHistory records, empty/filled row slots (for formula-safe writeback),
 * broker column metadata, and yearly summary totals (O2:Q4+).
 *
 * Expected Layout (supports both OAuth & public GViz):
 * - Row 1..2: Headers (`DATE` | `PLUANG - SAHAM US` | `USD-VALAS BCA` | `BTC/USD-BINANCE` | `STOCKBIT - SAHAM INDO` | `NET WORTH` | `NET PROFIT (MoM)` | `PNL %`)
 * - Col A: Month name ("Januari".."Desember")
 * - Col B: Year (2026, 2027, 2028...)
 * - Col C/D: Pluang (Nilai Akhir Bulan, Deposit/WD)
 * - Col E/F: USD-Valas BCA (Nilai Akhir Bulan, Deposit/WD)
 * - Col G/H: BTC/USD-Binance (Nilai Akhir Bulan, Deposit/WD)
 * - Col I/J: Stockbit - Saham Indo (Nilai Akhir Bulan, Deposit/WD)
 * - Col K: Net Worth (Akhir Bulan)
 * - Col L: Net Profit (MoM)
 * - Col M: PnL %
 * - Col O..Q: Optional right-side yearly summary ("Total Profit (2026) >" | Rp | %)
 */
export function parsePortfolioLogGrid(rows: any[][], tabName: string = 'PORTOFOLIO LOG'): PortfolioLogData {
  const defaultHeaders = [
    'PLUANG - SAHAM US',
    'USD-VALAS BCA',
    'BTC/USD-BINANCE',
    'STOCKBIT - SAHAM INDO'
  ];

  // Detect column layout dynamically (handles both split A=Bulan, B=Tahun and merged A="Januari 2026")
  let hasSplitYearCol = false;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const cA = String(rows[i]?.[0] || '').trim().toLowerCase();
    const cB = String(rows[i]?.[1] || '').trim();
    if (MONTH_ORDER_MAP[cA] !== undefined && /^20\d{2}$/.test(cB)) {
      hasSplitYearCol = true;
      break;
    }
  }

  const baseBrokerCol = hasSplitYearCol ? 2 : 1; // Col C (idx 2) when A=Month, B=Year; else Col B (idx 1)
  const row0 = rows[0] || [];
  const brokerHeaders = [0, 1, 2, 3].map((idx) => {
    const raw = String(row0[baseBrokerCol + idx * 2] || '').trim();
    return raw && !raw.toLowerCase().includes('nilai akhir') ? raw : defaultHeaders[idx];
  });

  const netWorthCol = baseBrokerCol + 8; // Col K (idx 10)
  const profitCol = baseBrokerCol + 9; // Col L (idx 11)
  const pnlCol = baseBrokerCol + 10; // Col M (idx 12)

  // Extract optional right-side yearly summary box (O2:Q10): "Total Profit (2026) >"
  const yearlySummaries: Record<number, PortfolioLogYearlySummary> = {};
  let note: string | undefined;

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] || [];
    // Check note row at bottom
    const firstCell = String(row[0] || '').trim();
    if (firstCell.toLowerCase().startsWith('note')) {
      note = firstCell;
    }

    // Scan columns >= netWorthCol + 2 for "Total Profit (YYYY)"
    for (let c = netWorthCol + 2; c < Math.min(row.length, 20); c++) {
      const label = String(row[c] || '').trim();
      const match = label.match(/total\s*profit\s*\(?\s*(20\d{2})\s*\)?/i);
      if (match) {
        const yr = parseInt(match[1], 10);
        const profitVal = parseCurrencyToNumber(row[c + 1]);
        const pctVal = parsePercentageCell(row[c + 2]);
        yearlySummaries[yr] = {
          year: yr,
          totalProfit: profitVal,
          pnlPercent: pctVal
        };
      }
    }
  }

  const allSlots: PortfolioLogSlot[] = [];
  const rawHistory: Array<{ sortKey: number; item: InvestmentHistory }> = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] || [];
    const colA = String(row[0] || '').trim();
    const colB = String(row[1] || '').trim();
    if (!colA) continue;
    const colALower = colA.toLowerCase();
    if (
      colALower === 'date' ||
      colALower.startsWith('note') ||
      colALower.startsWith('total') ||
      colALower.includes('nilai akhir')
    ) {
      continue;
    }

    let monthNum = 99;
    let yearNum = 2026;

    if (hasSplitYearCol && MONTH_ORDER_MAP[colALower] !== undefined && /^20\d{2}$/.test(colB)) {
      monthNum = MONTH_ORDER_MAP[colALower];
      yearNum = parseInt(colB, 10);
    } else {
      const parsed = parseMonthTab(hasSplitYearCol && /^20\d{2}$/.test(colB) ? `${colA} ${colB}` : colA, 2026);
      if (parsed.isValidMonth) {
        monthNum = parsed.month;
        yearNum = parsed.year;
      }
    }

    if (monthNum < 1 || monthNum > 12) continue;

    const monthLabel = MONTH_FULL_NAMES[monthNum];
    const sortKey = yearNum * 100 + monthNum;
    const sheetRow = i + 1; // 1-indexed Google Sheet row number
    const fullLabel = `${monthLabel} ${yearNum}`;

    const pluang = parseCurrencyToNumber(row[baseBrokerCol]);
    const pluangDepositWd = parseCurrencyToNumber(row[baseBrokerCol + 1]);
    const valasBca = parseCurrencyToNumber(row[baseBrokerCol + 2]);
    const valasBcaDepositWd = parseCurrencyToNumber(row[baseBrokerCol + 3]);
    const usdtBinance = parseCurrencyToNumber(row[baseBrokerCol + 4]);
    const usdtBinanceDepositWd = parseCurrencyToNumber(row[baseBrokerCol + 5]);
    const stockbit = parseCurrencyToNumber(row[baseBrokerCol + 6]);
    const stockbitDepositWd = parseCurrencyToNumber(row[baseBrokerCol + 7]);

    const rawNetWorth = parseCurrencyToNumber(row[netWorthCol]);
    const brokerSum = pluang + valasBca + usdtBinance + stockbit;
    const totalNetWorth = rawNetWorth > 0 ? rawNetWorth : brokerSum;

    const rawProfitMoM = parseCurrencyToNumber(row[profitCol]);
    const rawPnlPercent = parsePercentageCell(row[pnlCol]);

    const hasBrokerDetail =
      pluang !== 0 ||
      valasBca !== 0 ||
      usdtBinance !== 0 ||
      stockbit !== 0 ||
      pluangDepositWd !== 0 ||
      valasBcaDepositWd !== 0 ||
      usdtBinanceDepositWd !== 0 ||
      stockbitDepositWd !== 0;

    const hasData = totalNetWorth > 0 || hasBrokerDetail;

    allSlots.push({
      bulan: fullLabel,
      monthLabel,
      year: yearNum,
      month: monthNum,
      sortKey,
      sheetRow,
      hasData
    });

    if (hasData) {
      const netDca = pluangDepositWd + valasBcaDepositWd + usdtBinanceDepositWd + stockbitDepositWd;
      const isBaseline = !hasBrokerDetail && totalNetWorth > 0 && rawProfitMoM === 0;

      const brokersMap: Record<string, { value: number; depositWd: number }> = {
        [brokerHeaders[0]]: { value: pluang, depositWd: pluangDepositWd },
        [brokerHeaders[1]]: { value: valasBca, depositWd: valasBcaDepositWd },
        [brokerHeaders[2]]: { value: usdtBinance, depositWd: usdtBinanceDepositWd },
        [brokerHeaders[3]]: { value: stockbit, depositWd: stockbitDepositWd }
      };

      rawHistory.push({
        sortKey,
        item: {
          bulan: fullLabel,
          year: yearNum,
          month: monthNum,
          sheetRow,
          pluang,
          pluangDepositWd,
          valasBca,
          valasBcaDepositWd,
          usdtBinance,
          usdtBinanceDepositWd,
          stockbit,
          stockbitDepositWd,
          brokers: brokersMap,
          totalNetWorth,
          netProfitMoM: rawProfitMoM,
          pnlPercent: rawPnlPercent,
          dca: netDca,
          isClosed: totalNetWorth > 0,
          isBaseline,
          sourceTab: tabName
        }
      });
    }
  }

  // Sort chronologically across all years and reconcile cross-year / gap MoM if a sheet formula returned 0 against a blank prior row
  rawHistory.sort((a, b) => a.sortKey - b.sortKey);

  let prevClosedNetWorth = 0;
  const history: InvestmentHistory[] = rawHistory.map(({ item }) => {
    let netProfitMoM = item.netProfitMoM;
    let pnlPercent = item.pnlPercent;
    const netDca = Number(item.dca) || 0;

    // Guard against sheet formula comparing against an empty row (e.g. Jan 2027 entered while Des 2026 is still blank):
    // If raw sheet profit equals totalNetWorth - netDca (meaning prior cell was 0) while we actually have a prior closed Net Worth,
    // automatically bridge against prevClosedNetWorth so the app never shows a fake +Rp 50jt MoM profit!
    if (prevClosedNetWorth > 0 && item.totalNetWorth > 0) {
      const looksLikeBlankPriorBug =
        Math.abs(netProfitMoM - (item.totalNetWorth - netDca)) <= 5 &&
        Math.abs(prevClosedNetWorth) > 100000;

      if (looksLikeBlankPriorBug || (netProfitMoM === 0 && pnlPercent === 0 && !item.isBaseline)) {
        const bridgedProfit = item.totalNetWorth - prevClosedNetWorth - netDca;
        const denom = prevClosedNetWorth + netDca;
        const bridgedPct = denom > 0 ? Number(((bridgedProfit / denom) * 100).toFixed(2)) : 0;
        netProfitMoM = bridgedProfit;
        pnlPercent = bridgedPct;
      }
    }

    if (item.totalNetWorth > 0) {
      prevClosedNetWorth = item.totalNetWorth;
    }

    return {
      ...item,
      netProfitMoM,
      pnlPercent
    };
  });

  return {
    tabName,
    brokerHeaders,
    history,
    allSlots: allSlots.sort((a, b) => a.sortKey - b.sortKey),
    yearlySummaries,
    note,
    lastSyncedAt: new Date().toISOString()
  };
}

/**
 * Fetches and parses the master "PORTOFOLIO LOG" tab from Google Sheets (supports both OAuth and public GViz).
 */
export async function fetchPortfolioLogFromSheet(
  spreadsheetId: string,
  accessToken?: string | null,
  knownSheetTitles?: string[]
): Promise<PortfolioLogData | null> {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  if (!cleanId || cleanId.startsWith('1x_SheetsID')) return null;

  const matchedKnown = (knownSheetTitles || []).find((t) => isPortfolioLogTab(t));
  const candidates = matchedKnown
    ? [matchedKnown]
    : ['PORTOFOLIO LOG', 'PORTFOLIO LOG'];

  for (const tabName of candidates) {
    try {
      const range = formatSheetRange(tabName, 'A1:R200');
      const rows = await fetchSheetValues(cleanId, range, accessToken);
      if (rows && rows.length >= 3 && isLikelyPortfolioLogGrid(rows)) {
        return parsePortfolioLogGrid(rows, tabName);
      }
    } catch (err) {
      console.warn(`fetchPortfolioLogFromSheet candidate "${tabName}" skipped:`, err);
    }
  }

  return null;
}

/**
 * Saves a monthly investment closing snapshot into the master "PORTOFOLIO LOG" tab.
 * FORMULA-SAFE: When updating an existing row slot (e.g. Row 14 for Desember 2026 or Row 15 for Januari 2027),
 * strictly writes ONLY input columns C:J so Google Sheet formulas in K (Net Worth), L (Net Profit MoM),
 * M (PnL %), and O2:Q4 (Yearly Totals) remain completely untouched and recalculate automatically.
 */
export async function savePortfolioLogClosingRow(
  spreadsheetId: string,
  tabName: string,
  sheetRow: number | null,
  payload: {
    monthLabel: string;
    year: number;
    pluang: number;
    pluangDepositWd: number;
    valasBca: number;
    valasBcaDepositWd: number;
    usdtBinance: number;
    usdtBinanceDepositWd: number;
    stockbit: number;
    stockbitDepositWd: number;
  },
  accessToken: string
): Promise<{ updatedRow: number }> {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  if (!cleanId) throw new Error('Spreadsheet ID tidak valid.');
  if (!accessToken) {
    throw new Error('Silakan hubungkan akun Google (OAuth) terlebih dahulu untuk menyimpan closing ke PORTOFOLIO LOG.');
  }

  const inputCell = (v: number, allowZeroValue: boolean = false): number | string => {
    if (v === 0 && !allowZeroValue) return '';
    return Math.round(v);
  };

  if (sheetRow && sheetRow >= 3) {
    // Formula-safe update: ONLY write columns C..J on the exact row
    const range = formatSheetRange(tabName, `C${sheetRow}:J${sheetRow}`);
    const values = [
      [
        inputCell(payload.pluang, true),
        inputCell(payload.pluangDepositWd, false),
        inputCell(payload.valasBca, true),
        inputCell(payload.valasBcaDepositWd, false),
        inputCell(payload.usdtBinance, true),
        inputCell(payload.usdtBinanceDepositWd, false),
        inputCell(payload.stockbit, true),
        inputCell(payload.stockbitDepositWd, false)
      ]
    ];

    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ values })
      }
    );

    if (!res.ok) {
      throw await createSheetsApiError(res, `Gagal menyimpan closing ${payload.monthLabel} ${payload.year} ke ${tabName}`);
    }
    return { updatedRow: sheetRow };
  }

  // Otherwise append a brand-new row at the bottom (before any Note row if possible, using Sheets append)
  const existingRows = await fetchSheetValues(cleanId, formatSheetRange(tabName, 'A1:B200'), accessToken, true);
  let targetRow = existingRows.length + 1;
  // Find if there's a "Note :" row and insert/replace right above or append after last year row
  for (let i = 2; i < existingRows.length; i++) {
    const a = String(existingRows[i]?.[0] || '').trim().toLowerCase();
    if (a.startsWith('note')) {
      targetRow = i + 2; // append below note if we don't shift rows
      break;
    }
  }
  const prevRow = Math.max(3, targetRow - 1);
  const netWorthFormula = `=C${targetRow}+E${targetRow}+G${targetRow}+I${targetRow}`;
  const profitFormula = `=IF(K${targetRow}=0;0;K${targetRow}-K${prevRow}-(D${targetRow}+F${targetRow}+H${targetRow}+J${targetRow}))`;
  const pnlFormula = `=IF(K${prevRow}+D${targetRow}+F${targetRow}+H${targetRow}+J${targetRow}=0;0;L${targetRow}/(K${prevRow}+D${targetRow}+F${targetRow}+H${targetRow}+J${targetRow}))`;

  const range = formatSheetRange(tabName, `A${targetRow}:M${targetRow}`);
  const values = [
    [
      payload.monthLabel,
      payload.year,
      inputCell(payload.pluang, true),
      inputCell(payload.pluangDepositWd, false),
      inputCell(payload.valasBca, true),
      inputCell(payload.valasBcaDepositWd, false),
      inputCell(payload.usdtBinance, true),
      inputCell(payload.usdtBinanceDepositWd, false),
      inputCell(payload.stockbit, true),
      inputCell(payload.stockbitDepositWd, false),
      netWorthFormula,
      profitFormula,
      pnlFormula
    ]
  ];

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ values })
    }
  );

  if (!res.ok) {
    throw await createSheetsApiError(res, `Gagal menambahkan baris closing ${payload.monthLabel} ${payload.year}`);
  }
  return { updatedRow: targetRow };
}



