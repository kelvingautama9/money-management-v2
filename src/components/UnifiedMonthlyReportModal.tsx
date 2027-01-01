import React, { useState, useRef, useMemo } from 'react';
import {
  Transaction,
  BudgetCategory,
  AccountBalance,
  EmergencyFund,
  InvestmentAsset,
  InvestmentHistory,
  PortfolioLogData,
  TradeRecord,
  ActiveAssetSummary,
  GlassSettings
} from '../types';
import { formatRupiah, isOpeningOrCarryOverTransaction } from '../lib/sheetsApi';
import { parseMonthTab } from '../lib/dateUtils';
import {
  getMonthlyInvestmentMetrics,
  computePortfolioAnalytics,
  getHistorySortKey
} from '../lib/investmentUtils';
import { triggerHaptic } from '../lib/haptics';
import { FileDown, X, Loader2 } from 'lucide-react';
import jsPDF from 'jspdf';

export interface UnifiedMonthlyReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSheetName: string;
  totalAset: number;
  totalIncome: number;
  totalExpense: number;
  sisaSaldoIncome: number;
  cashStandbyDanaDarurat?: number;
  totalInvestment: number;
  transactions?: Transaction[];
  budgets?: BudgetCategory[];
  accounts?: AccountBalance[];
  assets?: InvestmentAsset[];
  history?: InvestmentHistory[];
  portfolioLog?: PortfolioLogData | null;
  investingTrades?: TradeRecord[];
  investingActiveSummaries?: ActiveAssetSummary[];
  emergencyFund?: EmergencyFund;
  settings?: GlassSettings;
}

const formatCompactRupiah = (val: number, showPlus = false): string => {
  const absVal = Math.abs(val);
  const sign = val < 0 ? '-' : showPlus && val > 0 ? '+' : '';
  if (absVal >= 1_000_000_000) {
    return `${sign}Rp ${(absVal / 1_000_000_000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} M`;
  }
  if (absVal >= 1_000_000) {
    return `${sign}Rp ${(absVal / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} Jt`;
  }
  if (absVal >= 1_000) {
    return `${sign}Rp ${Math.round(absVal / 1_000).toLocaleString('id-ID')} Rb`;
  }
  return `${sign}Rp ${Math.round(absVal).toLocaleString('id-ID')}`;
};

const formatHoldingPrice = (asset: string, price: number): string => {
  if (!price || price === 0) return '-';
  const up = (asset || '').toUpperCase();
  if (up === 'GOLD' || up.includes('EMAS') || price >= 100000) {
    return formatCompactRupiah(price);
  }
  return `$${price.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}`;
};

export const UnifiedMonthlyReportModal: React.FC<UnifiedMonthlyReportModalProps> = ({
  isOpen,
  onClose,
  currentSheetName,
  totalAset,
  totalIncome,
  totalExpense,
  cashStandbyDanaDarurat = 0,
  totalInvestment,
  transactions = [],
  budgets = [],
  accounts = [],
  assets = [],
  history = [],
  portfolioLog = null,
  investingTrades = [],
  investingActiveSummaries = []
}) => {
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  const reportData = useMemo(() => {
    const safeTransactions = Array.isArray(transactions) ? transactions : [];
    const safeBudgets = Array.isArray(budgets) ? budgets : [];
    const safeAccounts = Array.isArray(accounts) ? accounts : [];
    const safeAssets = Array.isArray(assets) ? assets : [];
    const safeHistory = Array.isArray(history) ? history : [];
    const safeTrades = Array.isArray(investingTrades) ? investingTrades : [];
    const safeActiveSummaries = Array.isArray(investingActiveSummaries)
      ? investingActiveSummaries
      : [];

    // 0. Multi-Year Accurate Period Label (Fixes hardcoded 2026 bug on 2027+ tabs)
    const parsedPeriod = parseMonthTab(currentSheetName || '', 2026);
    const periodLabel = parsedPeriod.isValidMonth
      ? parsedPeriod.fullLabel
      : /\d{4}/.test(currentSheetName || '')
      ? currentSheetName.trim()
      : `${(currentSheetName || 'PERIODE').trim()} 2026`;
    const periodUpper = periodLabel.toUpperCase();
    const periodSlug = periodUpper.replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'BULANAN';

    // 1. Pure Monthly Cashflow (Excludes Saldo Awal / Carry-Over rows)
    const computedPureIncome = safeTransactions
      .filter((t) => t.tipe === 'Income' && !isOpeningOrCarryOverTransaction(t))
      .reduce((sum, t) => sum + (Number(t.jumlah) || 0), 0);
    const computedPureExpense = safeTransactions
      .filter((t) => t.tipe === 'Expense')
      .reduce((sum, t) => sum + (Number(t.jumlah) || 0), 0);

    const effectiveIncome = totalIncome > 0 ? totalIncome : computedPureIncome;
    const effectiveExpense = totalExpense > 0 ? totalExpense : computedPureExpense;
    const netSavings = effectiveIncome - effectiveExpense;
    const isSurplus = netSavings >= 0;
    const savingsRate =
      effectiveIncome > 0 ? ((netSavings / effectiveIncome) * 100).toFixed(1) : '0.0';
    const spendRate =
      effectiveIncome > 0 ? ((effectiveExpense / effectiveIncome) * 100).toFixed(1) : '0.0';

    // 2. Top Expense Categories (Max 5 rows, rolls excess into "Lainnya")
    const expenseByCategory: Record<string, number> = {};
    safeTransactions
      .filter((t) => t.tipe === 'Expense')
      .forEach((t) => {
        const cat = t.kategori?.trim() || 'Lain-lain';
        expenseByCategory[cat] = (expenseByCategory[cat] || 0) + (Number(t.jumlah) || 0);
      });

    const allSortedCategories = Object.entries(expenseByCategory).sort((a, b) => b[1] - a[1]);
    let topCategories: Array<[string, number]> = allSortedCategories.slice(0, 5);
    if (allSortedCategories.length > 5) {
      const restSum = allSortedCategories.slice(4).reduce((s, [, v]) => s + v, 0);
      topCategories = [...allSortedCategories.slice(0, 4), ['Kategori Lainnya', restSum]];
    }

    // Top 5 Individual Expenses
    const topExpenses = safeTransactions
      .filter((t) => t.tipe === 'Expense')
      .sort((a, b) => (Number(b.jumlah) || 0) - (Number(a.jumlah) || 0))
      .slice(0, 5);

    // 3. Rekening & Kas Likuid (Top 5 active accounts + Lainnya rollup, clean no Masuk/Keluar)
    const nonInvAccounts = safeAccounts.filter((a) => {
      const n = (a.nama || '').toLowerCase();
      return !n.includes('investasi') && !n.includes('rdn');
    });

    const accountsTotal = nonInvAccounts.reduce(
      (sum, a) => sum + (Number(a.totalSaldo) || 0),
      0
    );

    const liquidCash =
      cashStandbyDanaDarurat > 0
        ? cashStandbyDanaDarurat
        : nonInvAccounts.reduce((sum, a) => sum + Math.max(0, Number(a.totalSaldo) || 0), 0);

    const sortedAccounts = [...nonInvAccounts]
      .filter((a) => Math.abs(Number(a.totalSaldo) || 0) > 0)
      .sort((a, b) => (Number(b.totalSaldo) || 0) - (Number(a.totalSaldo) || 0));

    let displayAccounts: Array<{ nama: string; totalSaldo: number }> = sortedAccounts
      .slice(0, 5)
      .map((a) => ({ nama: a.nama, totalSaldo: Number(a.totalSaldo) || 0 }));

    if (sortedAccounts.length > 5) {
      const otherBal = sortedAccounts.slice(4).reduce((s, a) => s + (Number(a.totalSaldo) || 0), 0);
      displayAccounts = [
        ...sortedAccounts.slice(0, 4).map((a) => ({ nama: a.nama, totalSaldo: Number(a.totalSaldo) || 0 })),
        { nama: `Lainnya (${sortedAccounts.length - 4} rek)`, totalSaldo: otherBal }
      ];
    }

    // 4. Budgeting Bulanan (Clean, no false Bank BCA)
    const budgetItems = safeBudgets.map((b) => {
      const kuota = Number(b.budgeting || b.targetBulanan || 0);
      const saldoAwal = Number(b.saldoAwal || 0);
      const totalSaldo = b.totalSaldo !== undefined ? Number(b.totalSaldo) : saldoAwal + kuota;
      const terpakai = Number(b.actualSpend || 0);
      const sisa = b.sisa !== undefined ? Number(b.sisa) : totalSaldo - terpakai;
      const pct = kuota > 0 ? Math.min(100, Math.round((terpakai / kuota) * 100)) : 0;
      return {
        id: b.id,
        nama: b.nama,
        kuota,
        saldoAwal,
        terpakai,
        sisa,
        pct,
        isOver: (terpakai > kuota && kuota > 0) || sisa < 0
      };
    });

    const totalBudgetKuota = budgetItems.reduce((s, b) => s + b.kuota, 0);
    const totalBudgetTerpakai = budgetItems.reduce((s, b) => s + b.terpakai, 0);
    const totalBudgetSisa = budgetItems.reduce((s, b) => s + b.sisa, 0);
    const displayBudgets = budgetItems.slice(0, 5);

    // 5. Portofolio & Investasi (Synced with PORTOFOLIO LOG + investmentUtils)
    const effectiveHistoryList =
      portfolioLog && portfolioLog.history.length > 0 ? portfolioLog.history : safeHistory;

    const monthlyMetrics = getMonthlyInvestmentMetrics(
      currentSheetName,
      safeAssets,
      effectiveHistoryList,
      safeTransactions
    );
    const analytics = computePortfolioAnalytics(
      effectiveHistoryList,
      'all',
      currentSheetName,
      portfolioLog?.allSlots || []
    );

    const effectiveTotalInvestment =
      totalInvestment > 0
        ? totalInvestment
        : monthlyMetrics.totalCurrentInvestment > 0
        ? monthlyMetrics.totalCurrentInvestment
        : analytics.endingNetWorth;

    const effectiveNetWorth =
      totalAset > 0 ? totalAset : liquidCash + effectiveTotalInvestment;

    const cashRatioPct =
      effectiveNetWorth > 0 ? Math.round((liquidCash / effectiveNetWorth) * 100) : 0;
    const investRatioPct =
      effectiveNetWorth > 0 ? Math.max(0, 100 - cashRatioPct) : 0;

    // Cumulative Portfolio Profit & TWR (from PORTOFOLIO LOG)
    const cumulativeProfit =
      analytics.closedCount > 0 ? analytics.totalProfit : monthlyMetrics.pureProfit;
    const cumulativeTwrPct =
      analytics.closedCount > 0 ? analytics.twrPercent : monthlyMetrics.purePnl;

    // Month-over-Month Performance for active month (or latest closed month)
    const sortedHist = [...effectiveHistoryList]
      .filter((h) => !String(h.bulan || '').toLowerCase().includes('est'))
      .sort((a, b) => getHistorySortKey(a) - getHistorySortKey(b));

    let momNominal = 0;
    let momPct = 0;
    let momLabel = periodLabel;

    if (monthlyMetrics.historyRecord && monthlyMetrics.isClosed) {
      momNominal = Number(monthlyMetrics.historyRecord.netProfitMoM) || 0;
      momPct = Number(monthlyMetrics.historyRecord.pnlPercent) || 0;
      momLabel = monthlyMetrics.historyRecord.bulan || periodLabel;
    } else if (sortedHist.length > 0) {
      const latestClosed = [...sortedHist].reverse().find((h) => (Number(h.totalNetWorth) || 0) > 0);
      if (latestClosed) {
        momNominal = Number(latestClosed.netProfitMoM) || 0;
        momPct = Number(latestClosed.pnlPercent) || 0;
        momLabel = latestClosed.bulan || 'Terakhir';
      }
    }

    // Active Investment Holdings (from Tab INVESTMENT)
    let activeHoldings: ActiveAssetSummary[] = [];
    if (safeActiveSummaries.length > 0) {
      activeHoldings = [...safeActiveSummaries]
        .filter((h) => (Number(h.valueTotalIdr) || 0) > 0)
        .sort((a, b) => (Number(b.valueTotalIdr) || 0) - (Number(a.valueTotalIdr) || 0))
        .slice(0, 5);
    } else if (safeTrades.length > 0) {
      const floatingTrades = safeTrades.filter((t) => t.status === 'Floating');
      const map = new Map<
        string,
        { totalUnits: number; weightedEntry: number; latestPrice: number; totalValue: number }
      >();
      floatingTrades.forEach((t) => {
        const key = (t.asset || '').toUpperCase();
        if (!key) return;
        const units = t.jumlah > 0 ? t.jumlah : 1;
        const cur = map.get(key) || {
          totalUnits: 0,
          weightedEntry: 0,
          latestPrice: 0,
          totalValue: 0
        };
        cur.totalUnits += units;
        cur.weightedEntry += (Number(t.entryPrice) || 0) * units;
        if (t.exitPrice > 0) cur.latestPrice = t.exitPrice;
        else if (cur.latestPrice === 0) cur.latestPrice = Number(t.entryPrice) || 0;
        cur.totalValue += Number(t.nilaiAset) || (Number(t.nominalIdr) || 0) + (Number(t.labaBersih) || 0);
        map.set(key, cur);
      });
      activeHoldings = Array.from(map.entries())
        .map(([asset, d]) => {
          const avgBuy = d.totalUnits > 0 ? d.weightedEntry / d.totalUnits : 0;
          const priceNow = d.latestPrice || avgBuy;
          const pnlPercent = avgBuy > 0 ? Number((((priceNow - avgBuy) / avgBuy) * 100).toFixed(2)) : 0;
          return {
            asset,
            avgBuy: Number(avgBuy.toFixed(2)),
            priceNow: Number(priceNow.toFixed(2)),
            pnlPercent,
            valueTotalIdr: Math.round(d.totalValue)
          };
        })
        .sort((a, b) => b.valueTotalIdr - a.valueTotalIdr)
        .slice(0, 5);
    }

    // Broker Allocation: prefer true Broker breakdown from PORTOFOLIO LOG (Pluang, Valas BCA, Binance, Stockbit)
    // to prevent duplicating the exact same tickers already shown in Active Holdings.
    const hasBrokerData = (h?: InvestmentHistory | null) =>
      Boolean(
        h &&
          ((Number(h.pluang) || 0) > 0 ||
            (Number(h.valasBca) || 0) > 0 ||
            (Number(h.usdtBinance) || 0) > 0 ||
            (Number(h.stockbit) || 0) > 0)
      );

    const brokerSourceRow = hasBrokerData(monthlyMetrics.historyRecord)
      ? monthlyMetrics.historyRecord
      : [...sortedHist].reverse().find((h) => hasBrokerData(h)) || null;

    let brokerAssets: InvestmentAsset[] = [];
    if (brokerSourceRow) {
      brokerAssets = [
        {
          nama: 'Pluang - Saham US',
          nilaiAkhirBulan: Number(brokerSourceRow.pluang) || 0,
          depositWd: Number(brokerSourceRow.pluangDepositWd) || 0,
          alokasiPercent: 0,
          warna: '#38bdf8'
        },
        {
          nama: 'USD-Valas BCA',
          nilaiAkhirBulan: Number(brokerSourceRow.valasBca) || 0,
          depositWd: Number(brokerSourceRow.valasBcaDepositWd) || 0,
          alokasiPercent: 0,
          warna: '#10b981'
        },
        {
          nama: 'BTC/USD-Binance',
          nilaiAkhirBulan: Number(brokerSourceRow.usdtBinance) || 0,
          depositWd: Number(brokerSourceRow.usdtBinanceDepositWd) || 0,
          alokasiPercent: 0,
          warna: '#f59e0b'
        },
        {
          nama: 'Stockbit - Saham Indo',
          nilaiAkhirBulan: Number(brokerSourceRow.stockbit) || 0,
          depositWd: Number(brokerSourceRow.stockbitDepositWd) || 0,
          alokasiPercent: 0,
          warna: '#8b5cf6'
        }
      ]
        .filter((b) => b.nilaiAkhirBulan > 0)
        .sort((a, b) => b.nilaiAkhirBulan - a.nilaiAkhirBulan);
    } else {
      const candidateAssets = (monthlyMetrics.assets.length > 0 ? monthlyMetrics.assets : safeAssets)
        .filter((a) => (Number(a.nilaiAkhirBulan) || 0) > 0 || (Number(a.depositWd) || 0) !== 0)
        .sort((a, b) => (Number(b.nilaiAkhirBulan) || 0) - (Number(a.nilaiAkhirBulan) || 0))
        .slice(0, 5);

      const holdingTickerSet = new Set(activeHoldings.map((h) => h.asset.toUpperCase()));
      const overlapCount = candidateAssets.filter((a) =>
        holdingTickerSet.has((a.nama || '').trim().toUpperCase())
      ).length;

      // Only keep brokerAssets if they are distinct from activeHoldings (zero duplicate tables)
      if (activeHoldings.length === 0 || overlapCount < Math.ceil(candidateAssets.length / 2)) {
        brokerAssets = candidateAssets;
      }
    }

    const brokerTotal = brokerAssets.reduce((s, a) => s + (Number(a.nilaiAkhirBulan) || 0), 0);
    const holdingsTotal = activeHoldings.reduce((s, h) => s + (Number(h.valueTotalIdr) || 0), 0);

    // Trading Journal Summary Metrics
    const hasTradingJournal = safeTrades.length > 0;
    const realizedPnl = safeTrades
      .filter((t) => t.status === 'Realized')
      .reduce((s, t) => s + (Number(t.labaBersih) || 0), 0);
    const floatingPnl = safeTrades
      .filter((t) => t.status === 'Floating')
      .reduce((s, t) => s + (Number(t.labaBersih) || 0), 0);
    const assetRoiMap = new Map<string, { nom: number; laba: number }>();
    safeTrades.forEach((t) => {
      const k = (t.asset || '').toUpperCase();
      if (!k) return;
      const cur = assetRoiMap.get(k) || { nom: 0, laba: 0 };
      cur.nom += Number(t.nominalIdr) || 0;
      cur.laba += Number(t.labaBersih) || 0;
      assetRoiMap.set(k, cur);
    });
    const uniqueAssetStats = Array.from(assetRoiMap.values());
    const winRatePct =
      uniqueAssetStats.length > 0
        ? Math.round(
            (uniqueAssetStats.filter((a) => a.laba >= 0).length / uniqueAssetStats.length) * 100
          )
        : 0;

    // 6. Liquidity Runway
    const monthsRunwayText =
      effectiveExpense > 0
        ? `${(liquidCash / effectiveExpense).toFixed(1)} bulan`
        : liquidCash > 0
        ? 'Sangat Aman'
        : '0 bulan';

    const formattedDate = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date());

    return {
      periodLabel,
      periodUpper,
      periodSlug,
      formattedDate,
      effectiveIncome,
      effectiveExpense,
      netSavings,
      isSurplus,
      savingsRate,
      spendRate,
      topCategories,
      topExpenses,
      accountsTotal,
      liquidCash,
      displayAccounts,
      displayBudgets,
      totalBudgetKuota,
      totalBudgetTerpakai,
      totalBudgetSisa,
      effectiveTotalInvestment,
      effectiveNetWorth,
      cashRatioPct,
      investRatioPct,
      brokerAssets,
      brokerTotal,
      cumulativeProfit,
      cumulativeTwrPct,
      momNominal,
      momPct,
      momLabel,
      activeHoldings,
      holdingsTotal,
      hasTradingJournal,
      realizedPnl,
      floatingPnl,
      winRatePct,
      monthsRunwayText
    };
  }, [
    currentSheetName,
    totalAset,
    totalIncome,
    totalExpense,
    cashStandbyDanaDarurat,
    totalInvestment,
    transactions,
    budgets,
    accounts,
    assets,
    history,
    portfolioLog,
    investingTrades,
    investingActiveSummaries
  ]);

  if (!isOpen) return null;

  // Strictly 1-Page A4 Vector PDF Generator (210mm x 297mm, Zero Overflow, Zero addPage)
  const handleExportPdf = async () => {
    triggerHaptic('medium');
    setIsExportingPdf(true);
    setExportError(null);

    try {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const pageW = 210;
      const pageH = 297;
      const marginX = 13;
      const contentW = pageW - marginX * 2; // 184mm
      const rightX = pageW - marginX; // 197mm
      const colGap = 6;
      const colW = (contentW - colGap) / 2; // 89mm
      const col1X = marginX;
      const col1Right = col1X + colW; // 102mm
      const col2X = col1Right + colGap; // 108mm
      const col2Right = rightX; // 197mm

      const cDark = [15, 23, 42] as const; // slate-900
      const cSlate700 = [51, 65, 85] as const;
      const cMuted = [100, 116, 139] as const; // slate-500
      const cBorder = [226, 232, 240] as const; // slate-200
      const cSurface = [248, 250, 252] as const; // slate-50
      const cBlue = [29, 78, 216] as const; // blue-700
      const cRed = [185, 28, 28] as const; // red-700
      const cGreen = [4, 120, 87] as const; // emerald-700
      const cTrack = [232, 238, 245] as const;

      const drawHLine = (
        x1: number,
        x2: number,
        yPos: number,
        thickness = 0.2,
        color: readonly [number, number, number] = cBorder
      ) => {
        pdf.setDrawColor(color[0], color[1], color[2]);
        pdf.setLineWidth(thickness);
        pdf.line(x1, yPos, x2, yPos);
      };

      const fitText = (text: string, maxWidthMm: number): string => {
        const clean = String(text || '-').replace(/\s+/g, ' ').trim();
        if (!clean) return '-';
        if (pdf.getTextWidth(clean) <= maxWidthMm) return clean;
        let trimmed = clean;
        while (trimmed.length > 2 && pdf.getTextWidth(`${trimmed}...`) > maxWidthMm) {
          trimmed = trimmed.slice(0, -1);
        }
        return `${trimmed.trim()}...`;
      };

      let y = 13;

      // =====================================================
      // HEADER (y = 13 -> 24mm)
      // =====================================================
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(13.5);
      pdf.setTextColor(...cDark);
      pdf.text('LAPORAN FINANSIAL BULANAN', marginX, y);

      pdf.setFontSize(10);
      pdf.setTextColor(...cBlue);
      pdf.text(reportData.periodUpper, rightX, y, { align: 'right' });

      y += 4.6;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.8);
      pdf.setTextColor(...cMuted);
      pdf.text('Ringkasan Arus Kas, Rekening, Budgeting & Portofolio Investasi', marginX, y);
      pdf.text(`Dicetak ${reportData.formattedDate}`, rightX, y, { align: 'right' });

      y += 3.2;
      drawHLine(marginX, rightX, y, 0.55, cDark);
      y += 4;

      // =====================================================
      // EXECUTIVE KPI STRIP (4 Columns, y = 24.8 -> 41.8mm)
      // =====================================================
      const kpiH = 16.5;
      pdf.setFillColor(...cSurface);
      pdf.setDrawColor(...cBorder);
      pdf.setLineWidth(0.25);
      pdf.roundedRect(marginX, y, contentW, kpiH, 2, 2, 'FD');

      const kpiW = contentW / 4;
      const kpis: Array<{
        label: string;
        value: string;
        sub: string;
        color: readonly [number, number, number];
      }> = [
        {
          label: 'TOTAL KEKAYAAN BERSIH',
          value: formatRupiah(reportData.effectiveNetWorth),
          sub: `Kas ${reportData.cashRatioPct}%  |  Inv ${reportData.investRatioPct}%`,
          color: cDark
        },
        {
          label: 'PEMASUKAN',
          value: formatRupiah(reportData.effectiveIncome),
          sub: 'Arus kas masuk berjalan',
          color: cDark
        },
        {
          label: 'PENGELUARAN',
          value: `-${formatRupiah(reportData.effectiveExpense)}`,
          sub: `${reportData.spendRate}% dari pemasukan`,
          color: cRed
        },
        {
          label: reportData.isSurplus ? 'SURPLUS BERSIH' : 'DEFISIT BERSIH',
          value: `${reportData.isSurplus ? '+' : ''}${formatRupiah(reportData.netSavings)}`,
          sub: `Rasio tabungan ${reportData.savingsRate}%`,
          color: reportData.isSurplus ? cGreen : cRed
        }
      ];

      kpis.forEach((kpi, idx) => {
        const kx = marginX + idx * kpiW;
        if (idx > 0) {
          pdf.setDrawColor(...cBorder);
          pdf.setLineWidth(0.2);
          pdf.line(kx, y + 2.5, kx, y + kpiH - 2.5);
        }

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(6.5);
        pdf.setTextColor(...cMuted);
        pdf.text(kpi.label, kx + 3, y + 4.8);

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9.6);
        pdf.setTextColor(...kpi.color);
        pdf.text(fitText(kpi.value, kpiW - 5.5), kx + 3, y + 10.3);

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6.7);
        pdf.setTextColor(...cMuted);
        pdf.text(fitText(kpi.sub, kpiW - 5.5), kx + 3, y + 14.2);
      });

      y += kpiH + 6.5;

      // =====================================================
      // ROW 1: 2-COLUMN (OUTCOME PER KATEGORI | TRANSAKSI TERBESAR)
      // =====================================================
      const row1StartY = y;

      // --- Left Col: 1. Pengeluaran per Kategori ---
      let yL = row1StartY;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.2);
      pdf.setTextColor(...cDark);
      pdf.text('1. PENGELUARAN PER KATEGORI', col1X, yL);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.2);
      pdf.setTextColor(...cMuted);
      pdf.text('Top 5 Kategori', col1Right, yL, { align: 'right' });

      yL += 2.2;
      drawHLine(col1X, col1Right, yL, 0.35, cDark);
      yL += 4.3;

      if (reportData.topCategories.length > 0) {
        reportData.topCategories.forEach(([cat, amount]) => {
          const pct = reportData.effectiveExpense > 0 ? (amount / reportData.effectiveExpense) * 100 : 0;

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.7);
          pdf.setTextColor(...cDark);
          pdf.text(fitText(cat, 46), col1X, yL);

          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(7.2);
          pdf.setTextColor(...cMuted);
          pdf.text(`${pct.toFixed(0)}%`, col1Right - 27, yL, { align: 'right' });

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.7);
          pdf.setTextColor(...cRed);
          pdf.text(formatRupiah(amount), col1Right, yL, { align: 'right' });

          // Sleek inline bar
          yL += 1.6;
          pdf.setFillColor(...cTrack);
          pdf.roundedRect(col1X, yL, colW, 1.1, 0.5, 0.5, 'F');
          pdf.setFillColor(...cSlate700);
          pdf.roundedRect(col1X, yL, Math.max(2, (colW * Math.min(100, pct)) / 100), 1.1, 0.5, 0.5, 'F');

          yL += 5.4;
        });
      } else {
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(7.5);
        pdf.setTextColor(...cMuted);
        pdf.text('Belum ada data pengeluaran periode ini.', col1X, yL);
        yL += 8;
      }

      // --- Right Col: 2. Transaksi Pengeluaran Terbesar ---
      let yR = row1StartY;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.2);
      pdf.setTextColor(...cDark);
      pdf.text('2. TRANSAKSI TERBESAR', col2X, yR);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.2);
      pdf.setTextColor(...cMuted);
      pdf.text('Top 5 Outcome', col2Right, yR, { align: 'right' });

      yR += 2.2;
      drawHLine(col2X, col2Right, yR, 0.35, cDark);
      yR += 4.3;

      if (reportData.topExpenses.length > 0) {
        reportData.topExpenses.forEach((tx, idx) => {
          const title = (tx.catatan || tx.kategori || '-').trim();
          const sub = `${tx.kategori || '-'}  |  ${tx.akun || '-'}`;

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.6);
          pdf.setTextColor(...cDark);
          pdf.text(fitText(title, 57), col2X, yR);

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.7);
          pdf.setTextColor(...cRed);
          pdf.text(`-${formatRupiah(tx.jumlah)}`, col2Right, yR, { align: 'right' });

          yR += 3.1;
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(6.6);
          pdf.setTextColor(...cMuted);
          pdf.text(fitText(sub, 62), col2X, yR);

          yR += 1.7;
          if (idx < reportData.topExpenses.length - 1) {
            drawHLine(col2X, col2Right, yR, 0.12, cBorder);
          }
          yR += 2.2;
        });
      } else {
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(7.5);
        pdf.setTextColor(...cMuted);
        pdf.text('Belum ada transaksi pengeluaran.', col2X, yR);
        yR += 8;
      }

      y = Math.max(yL, yR) + 4.5;

      // =====================================================
      // ROW 2: 2-COLUMN (SALDO REKENING | BUDGETING BULANAN)
      // =====================================================
      const row2StartY = y;

      // --- Left Col: 3. Saldo Rekening ---
      let yAcc = row2StartY;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.2);
      pdf.setTextColor(...cDark);
      pdf.text('3. SALDO REKENING', col1X, yAcc);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.5);
      pdf.setTextColor(...cDark);
      pdf.text(
        formatRupiah(reportData.accountsTotal > 0 ? reportData.accountsTotal : reportData.liquidCash),
        col1Right,
        yAcc,
        { align: 'right' }
      );

      yAcc += 2.2;
      drawHLine(col1X, col1Right, yAcc, 0.35, cDark);
      yAcc += 4.3;

      if (reportData.displayAccounts.length > 0) {
        reportData.displayAccounts.forEach((acc, idx) => {
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(7.7);
          pdf.setTextColor(...cDark);
          pdf.text(fitText(acc.nama, 54), col1X, yAcc);

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.7);
          const accColor = acc.totalSaldo < 0 ? cRed : cDark;
          pdf.setTextColor(accColor[0], accColor[1], accColor[2]);
          pdf.text(formatRupiah(acc.totalSaldo), col1Right, yAcc, { align: 'right' });

          yAcc += 2.3;
          if (idx < reportData.displayAccounts.length - 1) {
            drawHLine(col1X, col1Right, yAcc, 0.12, cBorder);
          }
          yAcc += 3.8;
        });
      } else {
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(7.5);
        pdf.setTextColor(...cMuted);
        pdf.text('Belum ada saldo rekening tercatat.', col1X, yAcc);
        yAcc += 7;
      }

      // --- Right Col: 4. Budgeting Bulanan ---
      let yBud = row2StartY;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.2);
      pdf.setTextColor(...cDark);
      pdf.text('4. BUDGETING BULANAN', col2X, yBud);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.3);
      const budTotalColor = reportData.totalBudgetSisa < 0 ? cRed : cGreen;
      pdf.setTextColor(budTotalColor[0], budTotalColor[1], budTotalColor[2]);
      pdf.text(`Sisa ${formatRupiah(reportData.totalBudgetSisa)}`, col2Right, yBud, { align: 'right' });

      yBud += 2.2;
      drawHLine(col2X, col2Right, yBud, 0.35, cDark);
      yBud += 4.3;

      if (reportData.displayBudgets.length > 0) {
        reportData.displayBudgets.forEach((b) => {
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.5);
          pdf.setTextColor(...cDark);
          pdf.text(fitText(b.nama, 48), col2X, yBud);

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.5);
          const budSisaColor = b.isOver ? cRed : cGreen;
          pdf.setTextColor(budSisaColor[0], budSisaColor[1], budSisaColor[2]);
          pdf.text(formatRupiah(b.sisa), col2Right, yBud, { align: 'right' });

          yBud += 2.8;
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(6.5);
          pdf.setTextColor(...cMuted);
          pdf.text(
            `Terpakai ${formatRupiah(b.terpakai)} / ${formatRupiah(b.kuota)}`,
            col2X,
            yBud
          );

          yBud += 1.4;
          pdf.setFillColor(...cTrack);
          pdf.roundedRect(col2X, yBud, colW, 1.0, 0.5, 0.5, 'F');
          if (b.pct > 0) {
            const barColor = b.isOver ? cRed : cBlue;
            pdf.setFillColor(barColor[0], barColor[1], barColor[2]);
            pdf.roundedRect(
              col2X,
              yBud,
              Math.max(1.8, (colW * Math.min(100, b.pct)) / 100),
              1.0,
              0.5,
              0.5,
              'F'
            );
          }

          yBud += 3.5;
        });
      } else {
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(7.5);
        pdf.setTextColor(...cMuted);
        pdf.text('Belum ada pos budgeting di periode ini.', col2X, yBud);
        yBud += 7;
      }

      y = Math.max(yAcc, yBud) + 4.5;

      // =====================================================
      // ROW 3: FULL-WIDTH — 5. PORTOFOLIO & INVESTASI
      // =====================================================
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.2);
      pdf.setTextColor(...cDark);
      pdf.text('5. PORTOFOLIO & INVESTASI', marginX, y);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.2);
      pdf.setTextColor(...cMuted);
      pdf.text('Valuasi, Return & Alokasi Aset', rightX, y, { align: 'right' });

      y += 2.2;
      drawHLine(marginX, rightX, y, 0.35, cDark);
      y += 3.2;

      // Mini 4-Col Portfolio KPI Bar (height 14mm)
      const pKpiH = 14;
      pdf.setFillColor(...cSurface);
      pdf.setDrawColor(...cBorder);
      pdf.setLineWidth(0.2);
      pdf.roundedRect(marginX, y, contentW, pKpiH, 1.8, 1.8, 'FD');

      const pKpis: Array<{
        label: string;
        value: string;
        sub: string;
        color: readonly [number, number, number];
      }> = [
        {
          label: 'VALUASI INVESTASI',
          value: formatRupiah(reportData.effectiveTotalInvestment),
          sub: `${reportData.investRatioPct}% dari total aset`,
          color: cDark
        },
        {
          label: 'RETURN AKUMULASI',
          value: `${reportData.cumulativeProfit >= 0 ? '+' : ''}${formatRupiah(reportData.cumulativeProfit)}`,
          sub: `TWR ${reportData.cumulativeTwrPct >= 0 ? '+' : ''}${reportData.cumulativeTwrPct}%`,
          color: reportData.cumulativeProfit >= 0 ? cGreen : cRed
        },
        {
          label: `PERFORMA (${reportData.momLabel.toUpperCase()})`,
          value: `${reportData.momNominal >= 0 ? '+' : ''}${formatRupiah(reportData.momNominal)}`,
          sub: `MoM ${reportData.momPct >= 0 ? '+' : ''}${reportData.momPct}%`,
          color: reportData.momNominal >= 0 ? cGreen : cRed
        },
        reportData.hasTradingJournal
          ? {
              label: 'JURNAL INVESTMENT',
              value: `${reportData.realizedPnl >= 0 ? '+' : ''}${formatCompactRupiah(reportData.realizedPnl)}`,
              sub: `Realized  |  Win Rate ${reportData.winRatePct}%`,
              color: reportData.realizedPnl >= 0 ? cGreen : cRed
            }
          : {
              label: 'CADANGAN KAS',
              value: formatRupiah(reportData.liquidCash),
              sub: `Ketahanan ${reportData.monthsRunwayText}`,
              color: cDark
            }
      ];

      pKpis.forEach((pk, idx) => {
        const px = marginX + idx * kpiW;
        if (idx > 0) {
          pdf.setDrawColor(...cBorder);
          pdf.setLineWidth(0.2);
          pdf.line(px, y + 2, px, y + pKpiH - 2);
        }
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(6.2);
        pdf.setTextColor(...cMuted);
        pdf.text(fitText(pk.label, kpiW - 5), px + 3, y + 4.3);

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8.8);
        pdf.setTextColor(...pk.color);
        pdf.text(fitText(pk.value, kpiW - 5), px + 3, y + 9.2);

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6.5);
        pdf.setTextColor(...cMuted);
        pdf.text(fitText(pk.sub, kpiW - 5), px + 3, y + 12.4);
      });

      y += pKpiH + 4.5;

      // Sub-tables: Side-by-side ONLY when both distinct Broker Allocation & Active Holdings exist
      const hasBrokers = reportData.brokerAssets.length > 0;
      const hasHoldings = reportData.activeHoldings.length > 0;
      const showTwoPortCols = hasBrokers && hasHoldings;

      if (showTwoPortCols) {
        const tableY = y;

        // Left Sub-Table: Alokasi Broker (from PORTOFOLIO LOG)
        let yB = tableY;
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(6.8);
        pdf.setTextColor(...cSlate700);
        pdf.text('ALOKASI BROKER', col1X, yB);
        pdf.text('VALUASI', col1Right - 14, yB, { align: 'right' });
        pdf.text('PORSI', col1Right, yB, { align: 'right' });
        yB += 1.8;
        drawHLine(col1X, col1Right, yB, 0.2, cBorder);
        yB += 4;

        const brokerDenom =
          reportData.brokerTotal > 0 ? reportData.brokerTotal : reportData.effectiveTotalInvestment;

        reportData.brokerAssets.forEach((asset, idx) => {
          const val = Number(asset.nilaiAkhirBulan) || 0;
          const pct = brokerDenom > 0 ? (val / brokerDenom) * 100 : 0;

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.3);
          pdf.setTextColor(...cDark);
          pdf.text(fitText(asset.nama, 42), col1X, yB);

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.3);
          pdf.setTextColor(...cDark);
          pdf.text(formatRupiah(val), col1Right - 14, yB, { align: 'right' });

          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(7.0);
          pdf.setTextColor(...cMuted);
          pdf.text(`${pct.toFixed(1)}%`, col1Right, yB, { align: 'right' });

          yB += 2;
          if (idx < reportData.brokerAssets.length - 1) {
            drawHLine(col1X, col1Right, yB, 0.12, cBorder);
          }
          yB += 3.6;
        });

        // Right Sub-Table: Aset Investasi Aktif
        let yH = tableY;
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(6.8);
        pdf.setTextColor(...cSlate700);
        pdf.text('ASET INVESTASI AKTIF', col2X, yH);
        pdf.text('PNL', col2Right - 27, yH, { align: 'right' });
        pdf.text('VALUE (IDR)', col2Right, yH, { align: 'right' });
        yH += 1.8;
        drawHLine(col2X, col2Right, yH, 0.2, cBorder);
        yH += 4;

        reportData.activeHoldings.forEach((h, idx) => {
          const isPos = h.pnlPercent >= 0;
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.3);
          pdf.setTextColor(...cDark);
          pdf.text(fitText(h.asset, 15), col2X, yH);

          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(6.4);
          pdf.setTextColor(...cMuted);
          pdf.text(
            fitText(`Avg ${formatHoldingPrice(h.asset, h.avgBuy)}`, 24),
            col2X + 16,
            yH
          );

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.2);
          const holdingColor = isPos ? cGreen : cRed;
          pdf.setTextColor(holdingColor[0], holdingColor[1], holdingColor[2]);
          pdf.text(`${isPos ? '+' : ''}${h.pnlPercent}%`, col2Right - 27, yH, { align: 'right' });

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.3);
          pdf.setTextColor(...cDark);
          pdf.text(formatRupiah(h.valueTotalIdr), col2Right, yH, { align: 'right' });

          yH += 2;
          if (idx < reportData.activeHoldings.length - 1) {
            drawHLine(col2X, col2Right, yH, 0.12, cBorder);
          }
          yH += 3.6;
        });

        y = Math.max(yB, yH);
      } else if (hasHoldings) {
        // Full-width Aset Investasi Aktif (Zero duplication!)
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(6.8);
        pdf.setTextColor(...cSlate700);
        pdf.text('ASET INVESTASI AKTIF', marginX, y);
        pdf.text('AVERAGE BUY', marginX + 66, y, { align: 'right' });
        pdf.text('PRICE NOW', marginX + 100, y, { align: 'right' });
        pdf.text('PNL (%)', marginX + 128, y, { align: 'right' });
        pdf.text('VALUE (IDR)', marginX + 166, y, { align: 'right' });
        pdf.text('PORSI', rightX, y, { align: 'right' });
        y += 1.8;
        drawHLine(marginX, rightX, y, 0.2, cBorder);
        y += 4;

        const holdDenom =
          reportData.holdingsTotal > 0 ? reportData.holdingsTotal : reportData.effectiveTotalInvestment;

        reportData.activeHoldings.forEach((h, idx) => {
          const isPos = h.pnlPercent >= 0;
          const pct = holdDenom > 0 ? (h.valueTotalIdr / holdDenom) * 100 : 0;

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.5);
          pdf.setTextColor(...cDark);
          pdf.text(fitText(h.asset, 32), marginX, y);

          pdf.setFont('helvetica', 'normal');
          pdf.setTextColor(...cMuted);
          pdf.text(formatHoldingPrice(h.asset, h.avgBuy), marginX + 66, y, { align: 'right' });

          pdf.setTextColor(...cDark);
          pdf.text(formatHoldingPrice(h.asset, h.priceNow), marginX + 100, y, { align: 'right' });

          pdf.setFont('helvetica', 'bold');
          const hc = isPos ? cGreen : cRed;
          pdf.setTextColor(hc[0], hc[1], hc[2]);
          pdf.text(`${isPos ? '+' : ''}${h.pnlPercent}%`, marginX + 128, y, { align: 'right' });

          pdf.setTextColor(...cDark);
          pdf.text(formatRupiah(h.valueTotalIdr), marginX + 166, y, { align: 'right' });

          pdf.setFont('helvetica', 'normal');
          pdf.setTextColor(...cMuted);
          pdf.text(`${pct.toFixed(1)}%`, rightX, y, { align: 'right' });

          y += 2;
          if (idx < reportData.activeHoldings.length - 1) {
            drawHLine(marginX, rightX, y, 0.12, cBorder);
          }
          y += 3.8;
        });
      } else {
        // Full-width Broker Table
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(6.8);
        pdf.setTextColor(...cSlate700);
        pdf.text('ALOKASI BROKER / ASET', marginX, y);
        pdf.text('ARUS MODAL', marginX + 94, y, { align: 'right' });
        pdf.text('VALUASI', marginX + 148, y, { align: 'right' });
        pdf.text('PORSI', rightX, y, { align: 'right' });
        y += 1.8;
        drawHLine(marginX, rightX, y, 0.2, cBorder);
        y += 4;

        const brokerDenom =
          reportData.brokerTotal > 0 ? reportData.brokerTotal : reportData.effectiveTotalInvestment;

        if (reportData.brokerAssets.length > 0) {
          reportData.brokerAssets.forEach((asset, idx) => {
            const val = Number(asset.nilaiAkhirBulan) || 0;
            const modal = Number(asset.depositWd) || 0;
            const pct = brokerDenom > 0 ? (val / brokerDenom) * 100 : 0;

            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(7.6);
            pdf.setTextColor(...cDark);
            pdf.text(fitText(asset.nama, 60), marginX, y);

            pdf.setFont('helvetica', 'normal');
            pdf.setTextColor(...cMuted);
            pdf.text(modal !== 0 ? formatRupiah(modal) : '-', marginX + 94, y, { align: 'right' });

            pdf.setFont('helvetica', 'bold');
            pdf.setTextColor(...cDark);
            pdf.text(formatRupiah(val), marginX + 148, y, { align: 'right' });

            pdf.setFont('helvetica', 'normal');
            pdf.setTextColor(...cMuted);
            pdf.text(`${pct.toFixed(1)}%`, rightX, y, { align: 'right' });

            y += 2;
            if (idx < reportData.brokerAssets.length - 1) {
              drawHLine(marginX, rightX, y, 0.12, cBorder);
            }
            y += 3.8;
          });
        } else {
          pdf.setFont('helvetica', 'italic');
          pdf.setFontSize(7.4);
          pdf.setTextColor(...cMuted);
          pdf.text('Belum ada aset investasi aktif terdaftar.', marginX, y);
          y += 6;
        }
      }

      // =====================================================
      // BOTTOM SUMMARY BAR: LIKUIDITAS & EVALUASI (Pinned neatly above footer)
      // =====================================================
      const evalH = 14.5;
      const evalY = Math.min(Math.max(y + 5, 257), 263);

      pdf.setFillColor(...cSurface);
      pdf.rect(marginX, evalY, contentW, evalH, 'F');
      drawHLine(marginX, rightX, evalY, 0.45, cDark);
      drawHLine(marginX, rightX, evalY + evalH, 0.45, cDark);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.4);
      pdf.setTextColor(...cDark);
      pdf.text(`Cadangan Kas Likuid: ${formatRupiah(reportData.liquidCash)}`, marginX + 3, evalY + 5.8);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.2);
      pdf.setTextColor(...cMuted);
      pdf.text(
        `Estimasi ketahanan dana operasional ${reportData.monthsRunwayText} berdasarkan pengeluaran berjalan.`,
        marginX + 3,
        evalY + 10.8
      );

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(6.5);
      pdf.setTextColor(...cMuted);
      pdf.text('STATUS EVALUASI', rightX - 3, evalY + 5.2, { align: 'right' });

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      const evalColor = reportData.isSurplus ? cGreen : cRed;
      pdf.setTextColor(evalColor[0], evalColor[1], evalColor[2]);
      pdf.text(
        reportData.isSurplus ? 'ARUS KAS SEHAT' : 'DEFISIT TERDETEKSI',
        rightX - 3,
        evalY + 10.8,
        { align: 'right' }
      );

      // =====================================================
      // FOOTER (Single Page Guarantee: Halaman 1 dari 1)
      // =====================================================
      const footerY = pageH - 10;
      drawHLine(marginX, rightX, footerY - 3.8, 0.18, cBorder);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7);
      pdf.setTextColor(...cMuted);
      pdf.text(`Laporan Finansial Bulanan  |  ${reportData.periodLabel}`, marginX, footerY);
      pdf.text('Halaman 1 dari 1  |  Format A4', rightX, footerY, { align: 'right' });

      const fileName = `Laporan-Finansial-${reportData.periodSlug}.pdf`;
      const pdfBlob = pdf.output('blob');
      const blobUrl = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

      triggerHaptic('success');
    } catch (err: any) {
      console.error('Gagal mengunduh file PDF:', err);
      setExportError('Terjadi kendala saat membuat file PDF. Silakan coba kembali.');
      triggerHaptic('error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-5 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={() => !isExportingPdf && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[840px] max-h-[94vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Action Bar */}
        <div className="px-4 py-3 bg-slate-100/90 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight truncate">
              Laporan Finansial Bulanan
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {reportData.periodLabel} · 1 Halaman A4
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="px-4 py-2 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-95 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {isExportingPdf ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Mengunduh...</span>
                </>
              ) : (
                <>
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Unduh PDF (1 Hal)</span>
                </>
              )}
            </button>

            <button
              onClick={() => {
                triggerHaptic('light');
                onClose();
              }}
              className="p-1.5 rounded-lg hover:bg-slate-200/80 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Error banner if any */}
        {exportError && (
          <div className="mx-4 mt-3 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs flex items-center justify-between">
            <span>{exportError}</span>
            <button
              onClick={() => setExportError(null)}
              className="text-rose-600 dark:text-rose-300 font-semibold underline ml-3 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Scrollable 1-Page A4 Preview Sheet (No flex-stretch clipping) */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-6 bg-slate-100 dark:bg-slate-950">
          <div
            id="unified-monthly-report-sheet"
            ref={reportRef}
            className="mx-auto w-full max-w-[760px] bg-white text-slate-900 px-4 py-5 sm:px-8 sm:py-7 rounded-xl shadow-md border border-slate-200 space-y-5 font-sans"
          >
            {/* Document Header */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b-2 border-slate-900 pb-3">
              <div>
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950 uppercase">
                  Laporan Finansial Bulanan
                </h1>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Ringkasan Arus Kas, Rekening, Budgeting & Portofolio Investasi
                </p>
              </div>

              <div className="sm:text-right flex sm:flex-col items-center sm:items-end justify-between text-xs">
                <span className="font-mono font-extrabold text-[#1d4ed8] uppercase">
                  {reportData.periodUpper}
                </span>
                <span className="text-[10px] text-slate-500 mt-0.5">
                  Dicetak {reportData.formattedDate}
                </span>
              </div>
            </div>

            {/* Executive 4-Column KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 rounded-xl overflow-hidden border border-slate-200">
              <div className="bg-slate-50/70 px-3 py-2.5 space-y-0.5 min-w-0">
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block">
                  Total Kekayaan Bersih
                </span>
                <span className="text-xs sm:text-sm font-mono font-extrabold text-slate-950 tabular-nums block truncate">
                  {formatRupiah(reportData.effectiveNetWorth)}
                </span>
                <span className="text-[10px] text-slate-500 block truncate">
                  Kas {reportData.cashRatioPct}% · Inv {reportData.investRatioPct}%
                </span>
              </div>

              <div className="bg-slate-50/70 px-3 py-2.5 space-y-0.5 min-w-0">
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block">
                  Pemasukan
                </span>
                <span className="text-xs sm:text-sm font-mono font-extrabold text-slate-950 tabular-nums block truncate">
                  {formatRupiah(reportData.effectiveIncome)}
                </span>
                <span className="text-[10px] text-slate-500 block truncate">
                  Arus kas masuk berjalan
                </span>
              </div>

              <div className="bg-slate-50/70 px-3 py-2.5 space-y-0.5 min-w-0">
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block">
                  Pengeluaran
                </span>
                <span className="text-xs sm:text-sm font-mono font-extrabold text-red-700 tabular-nums block truncate">
                  -{formatRupiah(reportData.effectiveExpense)}
                </span>
                <span className="text-[10px] text-slate-500 block truncate">
                  {reportData.spendRate}% dari pemasukan
                </span>
              </div>

              <div className="bg-slate-50/70 px-3 py-2.5 space-y-0.5 min-w-0">
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block">
                  {reportData.isSurplus ? 'Surplus Bersih' : 'Defisit Bersih'}
                </span>
                <span
                  className={`text-xs sm:text-sm font-mono font-extrabold tabular-nums block truncate ${
                    reportData.isSurplus ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {reportData.isSurplus ? '+' : ''}
                  {formatRupiah(reportData.netSavings)}
                </span>
                <span className="text-[10px] text-slate-500 block truncate">
                  Rasio tabungan {reportData.savingsRate}%
                </span>
              </div>
            </div>

            {/* Row 1: 2-Column Pengeluaran per Kategori | Transaksi Terbesar */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* 1. Pengeluaran per Kategori */}
              <section>
                <div className="flex items-baseline justify-between border-b border-slate-900 pb-1 mb-2">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
                    1. Pengeluaran per Kategori
                  </h2>
                  <span className="text-[10px] text-slate-500">Top 5 Kategori</span>
                </div>

                {reportData.topCategories.length > 0 ? (
                  <div className="space-y-2">
                    {reportData.topCategories.map(([cat, amount]) => {
                      const pct =
                        reportData.effectiveExpense > 0
                          ? (amount / reportData.effectiveExpense) * 100
                          : 0;
                      return (
                        <div key={cat} className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-800 truncate">{cat}</span>
                            <span className="font-mono tabular-nums shrink-0 text-[11px]">
                              <span className="text-slate-400 mr-1.5">{pct.toFixed(0)}%</span>
                              <strong className="font-bold text-red-700">
                                {formatRupiah(amount)}
                              </strong>
                            </span>
                          </div>
                          <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-slate-700 rounded-full"
                              style={{ width: `${Math.min(100, Math.max(3, pct))}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-2">
                    Belum ada data pengeluaran periode ini.
                  </p>
                )}
              </section>

              {/* 2. Transaksi Terbesar */}
              <section>
                <div className="flex items-baseline justify-between border-b border-slate-900 pb-1 mb-2">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
                    2. Transaksi Terbesar
                  </h2>
                  <span className="text-[10px] text-slate-500">Top 5 Outcome</span>
                </div>

                {reportData.topExpenses.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {reportData.topExpenses.map((tx, idx) => (
                      <div
                        key={tx.id || idx}
                        className="py-1.5 first:pt-0 flex items-baseline justify-between gap-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900 block truncate">
                            {tx.catatan || tx.kategori}
                          </span>
                          <span className="text-[10px] text-slate-500 block truncate">
                            {tx.kategori} · {tx.akun}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-red-700 tabular-nums shrink-0 text-[11px]">
                          -{formatRupiah(tx.jumlah)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-2">Belum ada transaksi pengeluaran.</p>
                )}
              </section>
            </div>

            {/* Row 2: 2-Column Saldo Rekening | Budgeting Bulanan */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* 3. Saldo Rekening */}
              <section>
                <div className="flex items-baseline justify-between border-b border-slate-900 pb-1 mb-2">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
                    3. Saldo Rekening
                  </h2>
                  <span className="text-[11px] font-mono font-extrabold text-slate-900 tabular-nums">
                    {formatRupiah(
                      reportData.accountsTotal > 0 ? reportData.accountsTotal : reportData.liquidCash
                    )}
                  </span>
                </div>

                {reportData.displayAccounts.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {reportData.displayAccounts.map((acc) => (
                      <div
                        key={acc.nama}
                        className="py-1.5 first:pt-0 flex items-baseline justify-between gap-2 text-xs"
                      >
                        <span className="font-medium text-slate-800 truncate">{acc.nama}</span>
                        <span
                          className={`font-mono font-bold tabular-nums shrink-0 text-[11px] ${
                            acc.totalSaldo < 0 ? 'text-red-700' : 'text-slate-900'
                          }`}
                        >
                          {formatRupiah(acc.totalSaldo)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-2">Belum ada saldo rekening tercatat.</p>
                )}
              </section>

              {/* 4. Budgeting Bulanan */}
              <section>
                <div className="flex items-baseline justify-between border-b border-slate-900 pb-1 mb-2">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
                    4. Budgeting Bulanan
                  </h2>
                  <span
                    className={`text-[11px] font-mono font-extrabold tabular-nums ${
                      reportData.totalBudgetSisa < 0 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    Sisa {formatRupiah(reportData.totalBudgetSisa)}
                  </span>
                </div>

                {reportData.displayBudgets.length > 0 ? (
                  <div className="space-y-2.5">
                    {reportData.displayBudgets.map((b) => (
                      <div key={b.id} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900 truncate">{b.nama}</span>
                          <span
                            className={`font-mono font-bold tabular-nums shrink-0 text-[11px] ${
                              b.isOver ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {formatRupiah(b.sisa)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 font-mono">
                          <span>
                            Terpakai {formatRupiah(b.terpakai)} / {formatRupiah(b.kuota)}
                          </span>
                        </div>
                        <div className="w-full h-1 bg-slate-200/80 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${b.isOver ? 'bg-red-600' : 'bg-[#1d4ed8]'}`}
                            style={{ width: `${Math.min(100, b.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-2">
                    Belum ada pos budgeting di periode ini.
                  </p>
                )}
              </section>
            </div>

            {/* Row 3: Full-Width 5. Portofolio & Investasi */}
            <section className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-slate-900 pb-1">
                <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
                  5. Portofolio & Investasi
                </h2>
                <span className="text-[10px] text-slate-500">Valuasi, Return & Alokasi Aset</span>
              </div>

              {/* Mini 4-Column Portfolio KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 rounded-lg overflow-hidden border border-slate-200">
                <div className="bg-slate-50/70 px-3 py-2 space-y-0.5 min-w-0">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block">
                    Valuasi Investasi
                  </span>
                  <span className="text-xs font-mono font-extrabold text-slate-950 tabular-nums block truncate">
                    {formatRupiah(reportData.effectiveTotalInvestment)}
                  </span>
                  <span className="text-[10px] text-slate-500 block truncate">
                    {reportData.investRatioPct}% dari total aset
                  </span>
                </div>

                <div className="bg-slate-50/70 px-3 py-2 space-y-0.5 min-w-0">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block">
                    Return Akumulasi
                  </span>
                  <span
                    className={`text-xs font-mono font-extrabold tabular-nums block truncate ${
                      reportData.cumulativeProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {reportData.cumulativeProfit >= 0 ? '+' : ''}
                    {formatRupiah(reportData.cumulativeProfit)}
                  </span>
                  <span className="text-[10px] text-slate-500 block truncate">
                    TWR {reportData.cumulativeTwrPct >= 0 ? '+' : ''}
                    {reportData.cumulativeTwrPct}%
                  </span>
                </div>

                <div className="bg-slate-50/70 px-3 py-2 space-y-0.5 min-w-0">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block truncate">
                    Performa ({reportData.momLabel})
                  </span>
                  <span
                    className={`text-xs font-mono font-extrabold tabular-nums block truncate ${
                      reportData.momNominal >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {reportData.momNominal >= 0 ? '+' : ''}
                    {formatRupiah(reportData.momNominal)}
                  </span>
                  <span className="text-[10px] text-slate-500 block truncate">
                    MoM {reportData.momPct >= 0 ? '+' : ''}
                    {reportData.momPct}%
                  </span>
                </div>

                <div className="bg-slate-50/70 px-3 py-2 space-y-0.5 min-w-0">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block">
                    {reportData.hasTradingJournal ? 'Jurnal Investment' : 'Cadangan Kas'}
                  </span>
                  {reportData.hasTradingJournal ? (
                    <>
                      <span
                        className={`text-xs font-mono font-extrabold tabular-nums block truncate ${
                          reportData.realizedPnl >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {reportData.realizedPnl >= 0 ? '+' : ''}
                        {formatCompactRupiah(reportData.realizedPnl)}
                      </span>
                      <span className="text-[10px] text-slate-500 block truncate">
                        Realized · Win Rate {reportData.winRatePct}%
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-xs font-mono font-extrabold text-slate-950 tabular-nums block truncate">
                        {formatRupiah(reportData.liquidCash)}
                      </span>
                      <span className="text-[10px] text-slate-500 block truncate">
                        Ketahanan {reportData.monthsRunwayText}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Broker Allocation + Active Holdings (Deduplicated) */}
              {reportData.brokerAssets.length > 0 && reportData.activeHoldings.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Left: Alokasi Broker */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="py-1 pr-2">Alokasi Broker</th>
                          <th className="py-1 px-2 text-right">Valuasi</th>
                          <th className="py-1 pl-2 text-right">Porsi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {reportData.brokerAssets.map((asset) => {
                          const val = Number(asset.nilaiAkhirBulan) || 0;
                          const denom =
                            reportData.brokerTotal > 0
                              ? reportData.brokerTotal
                              : reportData.effectiveTotalInvestment;
                          const pct = denom > 0 ? (val / denom) * 100 : 0;
                          return (
                            <tr key={asset.nama}>
                              <td className="py-1.5 pr-2 font-semibold text-slate-900 text-[11px]">
                                {asset.nama}
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 text-[11px] whitespace-nowrap">
                                {formatRupiah(val)}
                              </td>
                              <td className="py-1.5 pl-2 text-right font-mono text-slate-500 text-[11px] whitespace-nowrap">
                                {pct.toFixed(1)}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Right: Aset Investasi Aktif */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="py-1 pr-2">Aset Investasi Aktif</th>
                          <th className="py-1 px-2 text-right">PnL</th>
                          <th className="py-1 pl-2 text-right">Value (IDR)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {reportData.activeHoldings.map((h) => {
                          const isPos = h.pnlPercent >= 0;
                          return (
                            <tr key={h.asset}>
                              <td className="py-1.5 pr-2 text-[11px] whitespace-nowrap">
                                <span className="font-bold text-slate-900 font-mono">{h.asset}</span>
                                <span className="text-[10px] text-slate-500 ml-1.5 font-mono">
                                  Avg {formatHoldingPrice(h.asset, h.avgBuy)}
                                </span>
                              </td>
                              <td
                                className={`py-1.5 px-2 text-right font-mono font-bold text-[11px] whitespace-nowrap ${
                                  isPos ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {isPos ? '+' : ''}
                                {h.pnlPercent}%
                              </td>
                              <td className="py-1.5 pl-2 text-right font-mono font-bold text-slate-900 text-[11px] whitespace-nowrap">
                                {formatRupiah(h.valueTotalIdr)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : reportData.activeHoldings.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-1 pr-2">Aset Investasi Aktif</th>
                        <th className="py-1 px-2 text-right">Average Buy</th>
                        <th className="py-1 px-2 text-right">Price Now</th>
                        <th className="py-1 px-2 text-right">PnL (%)</th>
                        <th className="py-1 px-2 text-right">Value (IDR)</th>
                        <th className="py-1 pl-2 text-right">Porsi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {reportData.activeHoldings.map((h) => {
                        const isPos = h.pnlPercent >= 0;
                        const denom =
                          reportData.holdingsTotal > 0
                            ? reportData.holdingsTotal
                            : reportData.effectiveTotalInvestment;
                        const pct = denom > 0 ? (h.valueTotalIdr / denom) * 100 : 0;
                        return (
                          <tr key={h.asset}>
                            <td className="py-1.5 pr-2 font-bold text-slate-900 font-mono text-[11px]">
                              {h.asset}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono text-slate-500 text-[11px] whitespace-nowrap">
                              {formatHoldingPrice(h.asset, h.avgBuy)}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono text-slate-800 text-[11px] whitespace-nowrap">
                              {formatHoldingPrice(h.asset, h.priceNow)}
                            </td>
                            <td
                              className={`py-1.5 px-2 text-right font-mono font-bold text-[11px] whitespace-nowrap ${
                                isPos ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {isPos ? '+' : ''}
                              {h.pnlPercent}%
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 text-[11px] whitespace-nowrap">
                              {formatRupiah(h.valueTotalIdr)}
                            </td>
                            <td className="py-1.5 pl-2 text-right font-mono text-slate-500 text-[11px] whitespace-nowrap">
                              {pct.toFixed(1)}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-1 pr-2">Alokasi Broker / Aset</th>
                        <th className="py-1 px-2 text-right">Arus Modal</th>
                        <th className="py-1 px-2 text-right">Valuasi</th>
                        <th className="py-1 pl-2 text-right">Porsi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {reportData.brokerAssets.length > 0 ? (
                        reportData.brokerAssets.map((asset) => {
                          const val = Number(asset.nilaiAkhirBulan) || 0;
                          const modal = Number(asset.depositWd) || 0;
                          const denom =
                            reportData.brokerTotal > 0
                              ? reportData.brokerTotal
                              : reportData.effectiveTotalInvestment;
                          const pct = denom > 0 ? (val / denom) * 100 : 0;
                          return (
                            <tr key={asset.nama}>
                              <td className="py-1.5 pr-2 font-semibold text-slate-900 text-[11px]">
                                {asset.nama}
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono text-slate-500 text-[11px] whitespace-nowrap">
                                {modal !== 0 ? formatRupiah(modal) : '-'}
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 text-[11px] whitespace-nowrap">
                                {formatRupiah(val)}
                              </td>
                              <td className="py-1.5 pl-2 text-right font-mono text-slate-500 text-[11px] whitespace-nowrap">
                                {pct.toFixed(1)}%
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={4} className="py-2 text-slate-500 text-xs">
                            Belum ada aset investasi aktif terdaftar.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Bottom Liquidity & Evaluation Bar */}
            <section className="border-y-2 border-slate-900 bg-slate-50/70 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-950 tabular-nums">
                  Cadangan Kas Likuid:{' '}
                  <span className="font-mono">{formatRupiah(reportData.liquidCash)}</span>
                </div>
                <p className="text-[10px] text-slate-600 mt-0.5">
                  Estimasi ketahanan dana operasional{' '}
                  <strong>{reportData.monthsRunwayText}</strong> berdasarkan pengeluaran berjalan.
                </p>
              </div>

              <div className="sm:text-right flex sm:flex-col items-baseline sm:items-end justify-between gap-1 shrink-0">
                <span className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                  Status Evaluasi
                </span>
                <span
                  className={`text-xs font-extrabold uppercase tracking-wider ${
                    reportData.isSurplus ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {reportData.isSurplus ? 'Arus Kas Sehat' : 'Defisit Terdeteksi'}
                </span>
              </div>
            </section>

            {/* Document Footer */}
            <div className="pt-0.5 flex items-center justify-between text-[10px] text-slate-500">
              <span>Laporan Finansial Bulanan · {reportData.periodLabel}</span>
              <span>Halaman 1 dari 1 · Format A4</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
