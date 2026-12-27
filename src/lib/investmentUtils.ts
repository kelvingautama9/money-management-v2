import { InvestmentAsset, InvestmentHistory, PortfolioLogSlot, Transaction } from '../types';
import {
  INITIAL_INVESTMENT_ASSETS_BY_MONTH,
  INITIAL_INVESTMENT_HISTORY,
  calculateMonthlyDCA
} from '../data/initialData';
import { MONTH_FULL_NAMES, parseMonthTab } from './dateUtils';

export interface MonthlyInvestmentMetrics {
  monthKey: string;
  isClosed: boolean;
  isPendingValuation: boolean;
  totalCurrentInvestment: number;
  totalDCA: number;
  pureProfit: number;
  purePnl: number;
  prevNetWorth: number;
  assets: InvestmentAsset[];
  historyRecord: InvestmentHistory | null;
}

export interface PortfolioPeriodAnalytics {
  filteredHistory: InvestmentHistory[];
  closedCount: number;
  startingCapital: number;
  startingLabel: string;
  endingNetWorth: number;
  endingLabel: string;
  totalNetDeposit: number;
  totalProfit: number;
  netInvestedCapital: number;
  roiPercent: number; // Total Profit / Net Invested Capital
  twrPercent: number; // Compounded Time-Weighted Return: Π(1 + r_i) - 1
  simplePnlSum: number; // Simple arithmetic sum of monthly PnL% (matching Sheet SUM formula)
  bestMonth: { label: string; profit: number; pnl: number } | null;
  worstMonth: { label: string; profit: number; pnl: number } | null;
  visibleBrokers: {
    pluang: boolean;
    valasBca: boolean;
    usdtBinance: boolean;
    stockbit: boolean;
  };
  missingClosingGap: {
    month: number;
    year: number;
    label: string;
    sheetRow?: number;
  } | null;
}

/**
 * Helper: resolves chronological sortKey (YYYYMM) for an InvestmentHistory record.
 */
export function getHistorySortKey(h: InvestmentHistory): number {
  if (h.year && h.month && h.month >= 1 && h.month <= 12) {
    return h.year * 100 + h.month;
  }
  const parsed = parseMonthTab(h.bulan, h.year || 2026);
  return parsed.isValidMonth ? parsed.sortKey : 999999;
}

/**
 * Helper: computes total net deposit/WD across all brokers for a single history row.
 */
export function getHistoryNetDeposit(h: InvestmentHistory): number {
  const fromBrokers =
    (Number(h.pluangDepositWd) || 0) +
    (Number(h.valasBcaDepositWd) || 0) +
    (Number(h.usdtBinanceDepositWd) || 0) +
    (Number(h.stockbitDepositWd) || 0);
  if (fromBrokers !== 0) return fromBrokers;
  return Number(h.dca) || 0;
}

/**
 * Computes institutional-grade multi-year portfolio performance metrics for a given period ('all' or specific year),
 * accurately bridging year-end closing balances (e.g. Des 2026 -> Jan 2027), separating Net Deposit vs Organic Profit,
 * calculating Compounded TWR + ROI on Invested Capital, and detecting unclosed month gaps.
 */
export function computePortfolioAnalytics(
  history: InvestmentHistory[],
  selectedPeriod: 'all' | number,
  currentSheetName?: string,
  allSlots: PortfolioLogSlot[] = []
): PortfolioPeriodAnalytics {
  const sortedAll = [...(history || [])]
    .filter((h) => !String(h.bulan || '').toLowerCase().includes('est'))
    .sort((a, b) => getHistorySortKey(a) - getHistorySortKey(b));

  const filteredHistory =
    selectedPeriod === 'all'
      ? sortedAll
      : sortedAll.filter((h) => {
          const yr = h.year || parseMonthTab(h.bulan, 2026).year;
          return yr === selectedPeriod;
        });

  // Identify starting capital:
  // - If filtering by a specific year (e.g. 2027), use the latest closed Net Worth from prior year(s) (e.g. Des 2026).
  // - Otherwise use the first closed record in the filtered range (baseline month, e.g. April 2026).
  let startingCapital = 0;
  let startingLabel = '';

  if (selectedPeriod !== 'all') {
    const priorClosed = sortedAll.filter((h) => {
      const yr = h.year || parseMonthTab(h.bulan, 2026).year;
      return yr < selectedPeriod && (Number(h.totalNetWorth) || 0) > 0;
    });
    if (priorClosed.length > 0) {
      const bridge = priorClosed[priorClosed.length - 1];
      startingCapital = Number(bridge.totalNetWorth) || 0;
      startingLabel = bridge.bulan;
    } else if (filteredHistory.length > 0) {
      startingCapital = Number(filteredHistory[0].totalNetWorth) || 0;
      startingLabel = filteredHistory[0].bulan;
    }
  } else if (filteredHistory.length > 0) {
    startingCapital = Number(filteredHistory[0].totalNetWorth) || 0;
    startingLabel = filteredHistory[0].bulan;
  }

  const closedRows = filteredHistory.filter((h) => (Number(h.totalNetWorth) || 0) > 0);
  const endingRow = closedRows.length > 0 ? closedRows[closedRows.length - 1] : null;
  const endingNetWorth = endingRow ? Number(endingRow.totalNetWorth) || 0 : 0;
  const endingLabel = endingRow?.bulan || '';

  // Exclude pure baseline row (e.g. April 2026 with 0 profit & 0 deposit) from return/flow sums
  const activeFlowRows = filteredHistory.filter((h, idx) => {
    if (selectedPeriod === 'all' && idx === 0 && h.isBaseline) return false;
    return true;
  });

  const totalNetDeposit = activeFlowRows.reduce((sum, h) => sum + getHistoryNetDeposit(h), 0);
  const totalProfit = activeFlowRows.reduce((sum, h) => sum + (Number(h.netProfitMoM) || 0), 0);
  const simplePnlSum = Number(
    activeFlowRows.reduce((sum, h) => sum + (Number(h.pnlPercent) || 0), 0).toFixed(2)
  );

  // Compounded Time-Weighted Return (TWR): Π(1 + r_i/100) - 1
  const perfRows = activeFlowRows.filter(
    (h) => !h.isBaseline && ((Number(h.netProfitMoM) || 0) !== 0 || (Number(h.pnlPercent) || 0) !== 0)
  );
  let twrMultiplier = 1;
  perfRows.forEach((h) => {
    const r = (Number(h.pnlPercent) || 0) / 100;
    twrMultiplier *= 1 + r;
  });
  const twrPercent = perfRows.length > 0 ? Number(((twrMultiplier - 1) * 100).toFixed(2)) : 0;

  // Net Invested Capital = Starting Capital + Net Deposit during period
  const netInvestedCapital = startingCapital + totalNetDeposit;
  const roiPercent =
    netInvestedCapital > 0 ? Number(((totalProfit / netInvestedCapital) * 100).toFixed(2)) : 0;

  // Best & worst performing months
  let bestMonth: { label: string; profit: number; pnl: number } | null = null;
  let worstMonth: { label: string; profit: number; pnl: number } | null = null;
  perfRows.forEach((h) => {
    const p = Number(h.netProfitMoM) || 0;
    const pct = Number(h.pnlPercent) || 0;
    if (!bestMonth || p > bestMonth.profit) {
      bestMonth = { label: h.bulan, profit: p, pnl: pct };
    }
    if (!worstMonth || p < worstMonth.profit) {
      worstMonth = { label: h.bulan, profit: p, pnl: pct };
    }
  });

  // Determine which brokers are active in the filtered view (keeps closed brokers hidden in newer years if all 0)
  const checkBrokerActive = (valKey: keyof InvestmentHistory, depKey: keyof InvestmentHistory) =>
    filteredHistory.some(
      (h) => (Number(h[valKey]) || 0) !== 0 || (Number(h[depKey]) || 0) !== 0
    );

  const visibleBrokers = {
    pluang: filteredHistory.length === 0 ? true : checkBrokerActive('pluang', 'pluangDepositWd'),
    valasBca: filteredHistory.length === 0 ? true : checkBrokerActive('valasBca', 'valasBcaDepositWd'),
    usdtBinance:
      filteredHistory.length === 0 ? true : checkBrokerActive('usdtBinance', 'usdtBinanceDepositWd'),
    stockbit: filteredHistory.length === 0 ? true : checkBrokerActive('stockbit', 'stockbitDepositWd')
  };
  // Ensure at least the 3 core brokers show if every row is baseline-only
  if (!visibleBrokers.pluang && !visibleBrokers.valasBca && !visibleBrokers.usdtBinance && !visibleBrokers.stockbit) {
    visibleBrokers.pluang = true;
    visibleBrokers.valasBca = true;
    visibleBrokers.usdtBinance = true;
    visibleBrokers.stockbit = true;
  }

  // Detect unclosed previous month gap (e.g. user is on JANUARI 2027, last closed in PORTOFOLIO LOG is NOVEMBER 2026 -> DESEMBER 2026 is missing!)
  let missingClosingGap: PortfolioPeriodAnalytics['missingClosingGap'] = null;
  if (sortedAll.length > 0 && currentSheetName) {
    const currParsed = parseMonthTab(currentSheetName, 2026);
    const lastClosed = sortedAll[sortedAll.length - 1];
    const lastKey = getHistorySortKey(lastClosed);
    if (currParsed.isValidMonth && lastKey < 999999) {
      const lastYear = Math.floor(lastKey / 100);
      const lastMonth = lastKey % 100;
      let nextMonth = lastMonth + 1;
      let nextYear = lastYear;
      if (nextMonth > 12) {
        nextMonth = 1;
        nextYear += 1;
      }
      const nextKey = nextYear * 100 + nextMonth;
      // If the month immediately after the last closed log is strictly BEFORE the active sheet month,
      // that previous month hasn't been closed yet!
      if (nextKey < currParsed.sortKey) {
        const matchedSlot = allSlots.find((s) => s.sortKey === nextKey);
        missingClosingGap = {
          month: nextMonth,
          year: nextYear,
          label: `${MONTH_FULL_NAMES[nextMonth]} ${nextYear}`,
          sheetRow: matchedSlot?.sheetRow
        };
      }
    }
  }

  return {
    filteredHistory,
    closedCount: closedRows.length,
    startingCapital,
    startingLabel,
    endingNetWorth,
    endingLabel,
    totalNetDeposit,
    totalProfit,
    netInvestedCapital,
    roiPercent,
    twrPercent,
    simplePnlSum,
    bestMonth,
    worstMonth,
    visibleBrokers,
    missingClosingGap
  };
}

/**
 * Derives accurate, month-synchronized investment portfolio metrics.
 * Multi-year aware: matches by (year, month) sortKey first so Januari 2027 never collides with Januari 2026.
 */
export function getMonthlyInvestmentMetrics(
  monthName: string,
  rawAssets: InvestmentAsset[] = [],
  history: InvestmentHistory[] = INITIAL_INVESTMENT_HISTORY,
  transactions: Transaction[] = []
): MonthlyInvestmentMetrics {
  const cleanMonth = (monthName || '').trim();
  const parsedActive = parseMonthTab(cleanMonth, 2026);
  const normalizedKey = cleanMonth.toUpperCase().replace(/[^A-Z]/g, '');

  const historyList = Array.isArray(history)
    ? [...history].sort((a, b) => getHistorySortKey(a) - getHistorySortKey(b))
    : [];

  let historyIndex = -1;
  if (parsedActive.isValidMonth) {
    historyIndex = historyList.findIndex((h) => getHistorySortKey(h) === parsedActive.sortKey);
  }
  if (historyIndex < 0 && !parsedActive.hasExplicitYear) {
    historyIndex = historyList.findIndex((h) => {
      const hKey = h.bulan.toUpperCase().replace(/[^A-Z]/g, '');
      return hKey.includes(normalizedKey) || normalizedKey.includes(hKey);
    });
  }
  const historyRecord = historyIndex >= 0 ? historyList[historyIndex] : null;

  // Previous closed month baseline (bridges across years seamlessly, e.g. Des 2026 -> Jan 2027)
  let prevMonth: InvestmentHistory | null = null;
  if (historyIndex > 0) {
    for (let i = historyIndex - 1; i >= 0; i--) {
      if ((Number(historyList[i].totalNetWorth) || 0) > 0) {
        prevMonth = historyList[i];
        break;
      }
    }
  } else if (parsedActive.isValidMonth && historyList.length > 0) {
    const prior = historyList.filter(
      (h) => getHistorySortKey(h) < parsedActive.sortKey && (Number(h.totalNetWorth) || 0) > 0
    );
    if (prior.length > 0) {
      prevMonth = prior[prior.length - 1];
    }
  }
  const prevNetWorth = prevMonth?.totalNetWorth || 0;

  // Dynamic net Deposit/WD (DCA or rotation) for active month from PORTOFOLIO LOG or transactions
  let totalDCA = 0;
  if (historyRecord) {
    const netSheetFlow = getHistoryNetDeposit(historyRecord);
    if (netSheetFlow !== 0) {
      totalDCA = netSheetFlow;
    }
  }
  if (totalDCA === 0 && transactions && transactions.length > 0) {
    totalDCA = calculateMonthlyDCA(transactions, cleanMonth);
  }
  if (totalDCA === 0 && rawAssets && rawAssets.length > 0) {
    const rawDCA = rawAssets.reduce((sum, a) => sum + (Number(a.depositWd) || 0), 0);
    if (rawDCA !== 0) totalDCA = rawDCA;
  }
  if (totalDCA === 0 && INITIAL_INVESTMENT_ASSETS_BY_MONTH[normalizedKey]) {
    const preset = INITIAL_INVESTMENT_ASSETS_BY_MONTH[normalizedKey];
    if (preset) {
      totalDCA = preset.reduce((sum, a) => sum + (Number(a.depositWd) || 0), 0);
    }
  }

  // Determine if month is closed vs pending closing
  let isClosed = false;
  if (historyRecord && historyRecord.isClosed !== undefined) {
    isClosed = historyRecord.isClosed;
  } else if (historyRecord && (Number(historyRecord.totalNetWorth) || 0) > 0) {
    isClosed = true;
  }

  const isPendingValuation = !isClosed;

  // Resolve assets breakdown for this month
  let baseAssets: InvestmentAsset[] = [];
  if (rawAssets && rawAssets.length > 0) {
    baseAssets = rawAssets.map((a) => ({ ...a }));
  } else if (
    historyRecord &&
    (historyRecord.pluang || historyRecord.valasBca || historyRecord.usdtBinance || historyRecord.stockbit)
  ) {
    const fromHist: InvestmentAsset[] = [
      {
        nama: 'Pluang - Saham US',
        nilaiAkhirBulan: historyRecord.pluang || 0,
        depositWd: historyRecord.pluangDepositWd || 0,
        alokasiPercent: 0,
        warna: '#38bdf8'
      },
      {
        nama: 'USD-Valas BCA',
        nilaiAkhirBulan: historyRecord.valasBca || 0,
        depositWd: historyRecord.valasBcaDepositWd || 0,
        alokasiPercent: 0,
        warna: '#10b981'
      },
      {
        nama: 'BTC/USD-Binance',
        nilaiAkhirBulan: historyRecord.usdtBinance || 0,
        depositWd: historyRecord.usdtBinanceDepositWd || 0,
        alokasiPercent: 0,
        warna: '#f59e0b'
      },
      {
        nama: 'Stockbit - Saham Indo',
        nilaiAkhirBulan: historyRecord.stockbit || 0,
        depositWd: historyRecord.stockbitDepositWd || 0,
        alokasiPercent: 0,
        warna: '#8b5cf6'
      }
    ].filter((a) => a.nilaiAkhirBulan !== 0 || a.depositWd !== 0);
    baseAssets = fromHist;
  } else if (
    INITIAL_INVESTMENT_ASSETS_BY_MONTH[normalizedKey] &&
    INITIAL_INVESTMENT_ASSETS_BY_MONTH[normalizedKey].length > 0
  ) {
    baseAssets = INITIAL_INVESTMENT_ASSETS_BY_MONTH[normalizedKey].map((a) => ({ ...a }));
  } else {
    baseAssets = [];
  }

  // Synchronize depositWd only when none of the assets have their own initial invested capital / depositWd
  const hasPerAssetCapital = baseAssets.some((a) => (Number(a.depositWd) || 0) !== 0);
  const resolvedAssets = baseAssets.map((asset, idx) => {
    const isPluang = asset.nama.toLowerCase().includes('pluang');
    const depositWd = hasPerAssetCapital
      ? Number(asset.depositWd) || 0
      : isPluang || idx === 0
      ? totalDCA
      : Number(asset.depositWd) || 0;
    return {
      ...asset,
      depositWd
    };
  });

  const totalCurrentInvestment = resolvedAssets.reduce(
    (sum, a) => sum + (Number(a.nilaiAkhirBulan) || 0),
    0
  );
  const totalInitialInvested = resolvedAssets.reduce((sum, a) => sum + (Number(a.depositWd) || 0), 0);
  const effectiveInitialCapital = totalInitialInvested > 0 ? totalInitialInvested : totalDCA;

  const finalAssets = resolvedAssets.map((a) => ({
    ...a,
    alokasiPercent:
      totalCurrentInvestment > 0
        ? Number(((a.nilaiAkhirBulan / totalCurrentInvestment) * 100).toFixed(1))
        : 0
  }));

  // Floating profit/loss vs total initial invested capital
  const floatingProfit =
    effectiveInitialCapital > 0 ? totalCurrentInvestment - effectiveInitialCapital : 0;
  const floatingPnlPercent =
    effectiveInitialCapital > 0
      ? Number(((floatingProfit / effectiveInitialCapital) * 100).toFixed(2))
      : 0;

  // Return calculation
  let pureProfit = 0;
  let purePnl = 0;

  if (isClosed && historyRecord) {
    pureProfit = historyRecord.netProfitMoM;
    purePnl = historyRecord.pnlPercent;
  } else if (effectiveInitialCapital > 0) {
    pureProfit = floatingProfit;
    purePnl = floatingPnlPercent;
  } else if (!isPendingValuation && prevNetWorth > 0) {
    const grossGrowth = totalCurrentInvestment - prevNetWorth;
    pureProfit = grossGrowth - totalDCA;
    const denominator = prevNetWorth + (totalDCA > 0 ? totalDCA / 2 : 0);
    purePnl = denominator > 0 ? Number(((pureProfit / denominator) * 100).toFixed(2)) : 0;
  } else {
    pureProfit = 0;
    purePnl = 0;
  }

  return {
    monthKey: normalizedKey,
    isClosed,
    isPendingValuation,
    totalCurrentInvestment,
    totalDCA: effectiveInitialCapital,
    pureProfit,
    purePnl,
    prevNetWorth,
    assets: finalAssets,
    historyRecord
  };
}
