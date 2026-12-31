import React, { useState, useMemo, useEffect } from 'react';
import { GlassSettings, InvestmentHistory, SheetSummary, Transaction } from '../types';
import { formatRupiah, isOpeningOrCarryOverTransaction, isValidWalletName } from '../lib/sheetsApi';
import { groupTabsByYear, parseMonthTab } from '../lib/dateUtils';
import { BankLogo } from './BankLogo';
import { FrostedGlassSelect } from './ui/FrostedGlassSelect';
import { triggerHaptic } from '../lib/haptics';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import {
  CalendarRange,
  CalendarPlus,
  Eye,
  EyeOff,
  TrendingUp,
  TrendingDown,
  Award,
  Flame,
  Coins,
  ArrowUpRight,
  ChevronRight,
  ChevronLeft,
  AlertTriangle,
  Search,
  Wallet,
  ExternalLink,
  ListChecks,
  CheckCircle2
} from 'lucide-react';

interface AnnualSummaryPageProps {
  settings: GlassSettings;
  availableSheets: string[];
  sheetSummaries: Record<string, SheetSummary | any>;
  currentMonthSheet: string;
  liveTotalAset: number;
  liveKasCair: number;
  liveInvestasi: number;
  livePemasukan: number;
  livePengeluaran: number;
  liveTransactions?: Transaction[];
  history: InvestmentHistory[];
  onSelectMonthTab?: (tabName: string) => void;
  onSelectMonthAndGoSummary: (tabName: string) => void;
  onSelectMonthAndGoCashflow?: (tabName: string) => void;
  onOpenNewMonth?: () => void;
}

interface AuditTxItem {
  kategori: string;
  akun: string;
  jumlah: number;
  catatan: string;
  rowIndex?: number;
}

interface MonthlyRecapRow {
  tabName: string;
  month: number;
  year: number;
  sortKey: number;
  monthLabel: string;
  shortLabel: string;
  pemasukan: number;
  pengeluaran: number;
  netCashflow: number;
  savingRate: number;
  kasCair: number;
  investasi: number;
  totalAset: number;
  openingBalanceTotal: number;
  incomeItems: AuditTxItem[];
  expenseItems: AuditTxItem[];
  spendingBreakdown: Array<{ jenis: string; totalSpend: number; persentaseKas: number; sumberWallet: string }>;
  accountBalancesList: Array<{ nama: string; saldo: number }>;
  hasCashflow: boolean;
  hasData: boolean;
  isCurrent: boolean;
}

const formatCompactIdr = (val: number): string => {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1)}M`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}jt`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}rb`;
  return `${sign}${Math.round(abs)}`;
};

function readCachedTabTransactions(tabName: string): Transaction[] {
  try {
    const raw =
      localStorage.getItem(`kelvin_financial_txs_${tabName}`) ||
      localStorage.getItem(`kelvin_financial_txs_${tabName.toUpperCase()}`) ||
      localStorage.getItem(`kelvin_financial_txs_${tabName.toLowerCase()}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Reject corrupted cache entries (e.g. INVESTMENT journal rows with numeric akun)
    const isCorrupted = parsed.some(
      (tx: any) =>
        !isValidWalletName(tx?.akun) ||
        String(tx?.bulan || '').toUpperCase() === 'BUY' ||
        String(tx?.bulan || '').toUpperCase() === 'SELL'
    );
    return isCorrupted ? [] : parsed;
  } catch {
    return [];
  }
}

export const AnnualSummaryPage: React.FC<AnnualSummaryPageProps> = ({
  settings,
  availableSheets,
  sheetSummaries,
  currentMonthSheet,
  liveTotalAset,
  liveKasCair,
  liveInvestasi,
  livePemasukan,
  livePengeluaran,
  liveTransactions = [],
  history,
  onSelectMonthTab,
  onSelectMonthAndGoSummary,
  onSelectMonthAndGoCashflow,
  onOpenNewMonth
}) => {
  const theme = settings.themeMode || 'beige';
  const isDark = theme === 'dark';

  const [viewMode, setViewMode] = useState<'annual' | 'monthly'>('annual');
  const [hideBalance, setHideBalance] = useState(false);
  const [chartMode, setChartMode] = useState<'cashflow' | 'networth'>('cashflow');
  const [showIncomeAudit, setShowIncomeAudit] = useState(false);
  const [excludeOutlierMonths, setExcludeOutlierMonths] = useState(false);

  // Use real availableSheets (plus currentMonthSheet only if its sortKey isn't already present)
  // Never resurrect stale pre-rename or empty ghost tabs from old sheetSummaries cache
  const allCandidateSheets = useMemo(() => {
    const list = [...(availableSheets || [])].filter(Boolean);
    if (currentMonthSheet) {
      const currParsed = parseMonthTab(currentMonthSheet);
      const exists = list.some((s) => {
        if (s.toLowerCase().trim() === currentMonthSheet.toLowerCase().trim()) return true;
        if (!currParsed.isValidMonth) return false;
        const p = parseMonthTab(s);
        return p.isValidMonth && p.sortKey === currParsed.sortKey;
      });
      if (!exists) list.push(currentMonthSheet);
    }
    return list;
  }, [availableSheets, currentMonthSheet]);

  const yearGroups = useMemo(() => groupTabsByYear(allCandidateSheets), [allCandidateSheets]);

  const activeSheetYear = useMemo(() => {
    const parsed = parseMonthTab(currentMonthSheet);
    if (parsed.isValidMonth) return parsed.year;
    return yearGroups.length > 0 ? yearGroups[yearGroups.length - 1].year : 2026;
  }, [currentMonthSheet, yearGroups]);

  const [selectedYear, setSelectedYear] = useState<number>(activeSheetYear);
  const [selectedMonthTab, setSelectedMonthTab] = useState<string>(currentMonthSheet);

  // Immediately synchronize selectedYear & selectedMonthTab whenever the user switches Year/Month from the Sidebar
  useEffect(() => {
    const parsed = parseMonthTab(currentMonthSheet);
    if (parsed.isValidMonth) {
      setSelectedYear(parsed.year);
      setSelectedMonthTab(currentMonthSheet);
    }
  }, [currentMonthSheet]);

  useEffect(() => {
    if (yearGroups.length > 0 && !yearGroups.some((g) => g.year === selectedYear)) {
      setSelectedYear(activeSheetYear);
    }
  }, [yearGroups, selectedYear, activeSheetYear]);

  const findSummaryForTab = (tabName: string, sortKey: number): SheetSummary | undefined => {
    const direct =
      sheetSummaries?.[tabName] ||
      sheetSummaries?.[tabName.toUpperCase()] ||
      sheetSummaries?.[tabName.toLowerCase()];
    if (direct) return direct;
    // Also support matching pre-rename cached summary by sortKey (e.g. "DESEMBER" -> "DESEMBER 2026")
    for (const [k, v] of Object.entries(sheetSummaries || {})) {
      const p = parseMonthTab(k);
      if (p.isValidMonth && p.sortKey === sortKey && v) {
        return v;
      }
    }
    return undefined;
  };

  const buildYearRows = (year: number): MonthlyRecapRow[] => {
    const group = yearGroups.find((g) => g.year === year);
    if (!group) return [];

    const currParsed = parseMonthTab(currentMonthSheet);

    const rawRows: MonthlyRecapRow[] = group.tabs.map((tab) => {
      const isCurrent =
        tab.rawName.toLowerCase().trim() === (currentMonthSheet || '').toLowerCase().trim() ||
        (currParsed.isValidMonth && tab.sortKey === currParsed.sortKey);

      const sum = findSummaryForTab(tab.rawName, tab.sortKey);

      // Verify whether liveTransactions actually belong to this tab (prevents brief bleed during async tab switch)
      const liveMatchesThisTab =
        isCurrent &&
        liveTransactions.length > 0 &&
        liveTransactions.some((t) => {
          const txMonth = (t.bulan || '').toLowerCase();
          return txMonth.includes(tab.monthLabel.toLowerCase().slice(0, 3));
        });

      const tabTxs: Transaction[] = liveMatchesThisTab
        ? liveTransactions
        : readCachedTabTransactions(tab.rawName);

      let incomeItems: AuditTxItem[] = [];
      let expenseItems: AuditTxItem[] = [];
      let openingBalanceTotal = Number(sum?.openingBalanceTotal) || 0;

      if (tabTxs.length > 0) {
        const pureIn = tabTxs.filter(
          (t) => t.tipe === 'Income' && !isOpeningOrCarryOverTransaction(t) && (Number(t.jumlah) || 0) !== 0
        );
        const pureOut = tabTxs.filter((t) => t.tipe === 'Expense' && (Number(t.jumlah) || 0) !== 0);
        const opening = tabTxs.filter((t) => isOpeningOrCarryOverTransaction(t));

        incomeItems = pureIn.map((t) => ({
          kategori: t.kategori || 'Lain-lain',
          akun: t.akun || 'Bank BCA',
          jumlah: Number(t.jumlah) || 0,
          catatan: t.catatan || '',
          rowIndex: t.rowIndex
        }));
        expenseItems = pureOut.map((t) => ({
          kategori: t.kategori || 'Lain-lain',
          akun: t.akun || 'Bank BCA',
          jumlah: Number(t.jumlah) || 0,
          catatan: t.catatan || '',
          rowIndex: t.rowIndex
        }));
        openingBalanceTotal = opening.reduce((s, t) => s + (Number(t.jumlah) || 0), 0);
      } else {
        incomeItems = Array.isArray(sum?.incomeItems) ? sum!.incomeItems : [];
        expenseItems = Array.isArray(sum?.expenseItems) ? sum!.expenseItems : [];
      }

      // Compute clean pemasukan / pengeluaran (prefer tab's own parsed summary/txs; only override with live when verified for this tab)
      let pemasukan =
        tabTxs.length > 0
          ? incomeItems.reduce((s, i) => s + i.jumlah, 0)
          : Number(sum?.totalPemasukan) || 0;
      let pengeluaran =
        tabTxs.length > 0
          ? expenseItems.reduce((s, i) => s + i.jumlah, 0)
          : Number(sum?.totalPengeluaran) || 0;
      let kasCair = Number(sum?.cashStandbyDanaDarurat) || 0;
      let investasi =
        Number(sum?.totalInvestment) ||
        Number(sum?.accountBalances?.['Investasi']) ||
        Number(sum?.accountBalances?.['investasi']) ||
        0;
      let totalAset = Number(sum?.totalAset) || kasCair + investasi;

      if (liveMatchesThisTab || (isCurrent && !sum)) {
        if (livePemasukan > 0 || pemasukan === 0) pemasukan = livePemasukan;
        if (livePengeluaran > 0 || pengeluaran === 0) pengeluaran = livePengeluaran;
        if (liveKasCair !== 0 || kasCair === 0) kasCair = liveKasCair;
        if (liveInvestasi !== 0 || investasi === 0) investasi = liveInvestasi;
        if (liveTotalAset !== 0 || totalAset === 0) totalAset = liveTotalAset;
      }

      // Extract account balances snapshot for detailed monthly view
      const accountBalancesList: Array<{ nama: string; saldo: number }> = [];
      if (sum?.accountNames && sum.accountNames.length > 0 && sum.accountBalances) {
        const seen = new Set<string>();
        sum.accountNames.forEach((accName) => {
          const clean = accName.toLowerCase().replace(/[^a-z0-9]/g, '');
          if (!clean || seen.has(clean)) return;
          seen.add(clean);
          const val =
            sum.accountBalances?.[accName] ??
            sum.accountBalances?.[accName.toLowerCase()] ??
            sum.accountBalances?.[clean] ??
            0;
          accountBalancesList.push({ nama: accName, saldo: Number(val) || 0 });
        });
      }

      const netCashflow = pemasukan - pengeluaran;
      const savingRate =
        pemasukan > 0 ? Number(((netCashflow / pemasukan) * 100).toFixed(1)) : 0;
      const hasCashflow = pemasukan !== 0 || pengeluaran !== 0;
      const hasData = hasCashflow || totalAset !== 0 || investasi !== 0 || kasCair !== 0;

      return {
        tabName: tab.rawName,
        month: tab.month,
        year: tab.year,
        sortKey: tab.sortKey,
        monthLabel: tab.monthLabel,
        shortLabel: tab.shortLabel,
        pemasukan,
        pengeluaran,
        netCashflow,
        savingRate,
        kasCair,
        investasi,
        totalAset,
        openingBalanceTotal,
        incomeItems: [...incomeItems].sort((a, b) => b.jumlah - a.jumlah),
        expenseItems: [...expenseItems].sort((a, b) => b.jumlah - a.jumlah),
        spendingBreakdown: Array.isArray(sum?.spendingBreakdown) ? sum!.spendingBreakdown : [],
        accountBalancesList: accountBalancesList.sort((a, b) => b.saldo - a.saldo),
        hasCashflow,
        hasData,
        isCurrent
      };
    });

    // If this year has months with real cashflow, automatically hide empty/unstarted placeholder tabs
    // (e.g. empty Jan/Feb/Mar 2026 tabs with Rp 0 income & Rp 0 expense) while preserving any active/new year tab like Jan 2027
    const anyCashflowInYear = rawRows.some((r) => r.hasCashflow);
    if (anyCashflowInYear) {
      return rawRows.filter((r) => r.hasCashflow || r.isCurrent);
    }
    return rawRows;
  };

  const rows = useMemo(
    () => buildYearRows(selectedYear),
    [
      yearGroups,
      selectedYear,
      sheetSummaries,
      currentMonthSheet,
      liveTotalAset,
      liveKasCair,
      liveInvestasi,
      livePemasukan,
      livePengeluaran,
      liveTransactions
    ]
  );

  const prevYearRows = useMemo(
    () => buildYearRows(selectedYear - 1),
    [
      yearGroups,
      selectedYear,
      sheetSummaries,
      currentMonthSheet,
      liveTotalAset,
      liveKasCair,
      liveInvestasi,
      livePemasukan,
      livePengeluaran,
      liveTransactions
    ]
  );

  // Keep selectedMonthTab synchronized with available rows in selectedYear
  useEffect(() => {
    if (rows.length === 0) return;
    const exists = rows.some((r) => r.tabName === selectedMonthTab);
    if (!exists) {
      const currentInYear = rows.find((r) => r.isCurrent);
      setSelectedMonthTab((currentInYear || rows[rows.length - 1]).tabName);
    }
  }, [rows, selectedMonthTab]);

  // Reset outlier toggle when switching years
  useEffect(() => {
    setExcludeOutlierMonths(false);
  }, [selectedYear]);

  // Detect anomalous income outlier months (e.g. first month April where initial assets/modal awal were tagged as Income)
  const incomeOutlierInfo = useMemo(() => {
    const withIncome = rows.filter((r) => r.pemasukan > 0);
    if (withIncome.length < 3) {
      return { medianIncome: 0, outlierTabs: new Set<string>(), outlierRows: [] as MonthlyRecapRow[] };
    }
    const sorted = [...withIncome].map((r) => r.pemasukan).sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const medianIncome =
      sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];

    const outlierRows = withIncome.filter(
      (r) => medianIncome > 0 && r.pemasukan >= medianIncome * 2.5
    );
    return {
      medianIncome,
      outlierTabs: new Set(outlierRows.map((r) => r.tabName)),
      outlierRows
    };
  }, [rows]);

  const stats = useMemo(() => {
    const activeRows = rows.filter((r) => r.hasData);
    const cashflowRows = excludeOutlierMonths
      ? activeRows.filter((r) => !incomeOutlierInfo.outlierTabs.has(r.tabName))
      : activeRows;

    const incomeMonths = cashflowRows.filter((r) => r.pemasukan > 0);
    const expenseMonths = cashflowRows.filter((r) => r.pengeluaran > 0);

    const totalIncome = cashflowRows.reduce((s, r) => s + r.pemasukan, 0);
    const totalExpense = cashflowRows.reduce((s, r) => s + r.pengeluaran, 0);
    const netSaving = totalIncome - totalExpense;
    const avgSavingRate =
      totalIncome > 0 ? Number(((netSaving / totalIncome) * 100).toFixed(1)) : 0;
    const avgMonthlyIncome =
      incomeMonths.length > 0 ? Math.round(totalIncome / incomeMonths.length) : 0;
    const avgMonthlyExpense =
      expenseMonths.length > 0 ? Math.round(totalExpense / expenseMonths.length) : 0;

    const firstRow = activeRows[0] || null;
    const lastRow = activeRows[activeRows.length - 1] || null;
    const endingNetWorth = lastRow?.totalAset || 0;
    const endingKasCair = lastRow?.kasCair || 0;
    const endingInvestasi = lastRow?.investasi || 0;

    const prevActive = prevYearRows.filter((r) => r.hasData);
    const prevYearClosing = prevActive.length > 0 ? prevActive[prevActive.length - 1] : null;

    const baselineNetWorth = prevYearClosing?.totalAset || firstRow?.totalAset || 0;
    const baselineLabel = prevYearClosing
      ? `vs ${prevYearClosing.shortLabel} ${prevYearClosing.year}`
      : firstRow && lastRow && firstRow.sortKey !== lastRow.sortKey
      ? `vs ${firstRow.shortLabel} ${firstRow.year}`
      : null;

    const netWorthGrowth =
      baselineNetWorth > 0 && baselineLabel ? endingNetWorth - baselineNetWorth : 0;
    const netWorthGrowthPct =
      baselineNetWorth > 0 && baselineLabel
        ? Number(((netWorthGrowth / baselineNetWorth) * 100).toFixed(1))
        : null;

    const bestSavingMonth =
      cashflowRows.length > 0
        ? [...cashflowRows].sort((a, b) => b.netCashflow - a.netCashflow)[0]
        : null;
    const highestExpenseMonth =
      cashflowRows.length > 0
        ? [...cashflowRows].sort((a, b) => b.pengeluaran - a.pengeluaran)[0]
        : null;

    const yearHistoryEntries = (history || []).filter((h) => {
      if (h.bulan.toLowerCase().includes('est')) return false;
      const parsed = parseMonthTab(h.bulan, 2026);
      return parsed.isValidMonth && parsed.year === selectedYear;
    });
    const realizedProfitYear = yearHistoryEntries.reduce(
      (sum, h) => sum + (Number(h.netProfitMoM) || 0),
      0
    );

    const rangeLabel =
      rows.length === 0
        ? `Belum ada tab bulan untuk ${selectedYear}`
        : rows.length === 1
        ? `${rows[0].monthLabel} ${selectedYear} · 1 Bulan Tercatat`
        : `${rows[0].monthLabel} – ${rows[rows.length - 1].monthLabel} ${selectedYear} · ${rows.length} Bulan Tercatat`;

    return {
      activeCount: activeRows.length,
      incomeMonthCount: incomeMonths.length,
      expenseMonthCount: expenseMonths.length,
      totalIncome,
      totalExpense,
      netSaving,
      avgSavingRate,
      avgMonthlyIncome,
      avgMonthlyExpense,
      endingNetWorth,
      endingKasCair,
      endingInvestasi,
      netWorthGrowth,
      netWorthGrowthPct,
      baselineLabel,
      bestSavingMonth,
      highestExpenseMonth,
      realizedProfitYear,
      yearHistoryCount: yearHistoryEntries.length,
      rangeLabel
    };
  }, [rows, prevYearRows, history, selectedYear, excludeOutlierMonths, incomeOutlierInfo]);

  // Selected month detail object for Mode Bulanan
  const selectedMonthIdx = useMemo(
    () => rows.findIndex((r) => r.tabName === selectedMonthTab),
    [rows, selectedMonthTab]
  );
  const selectedMonthRow = selectedMonthIdx >= 0 ? rows[selectedMonthIdx] : rows[rows.length - 1] || null;
  const prevMonthRow = useMemo(() => {
    if (selectedMonthIdx > 0) return rows[selectedMonthIdx - 1];
    if (selectedMonthIdx === 0 && prevYearRows.length > 0) {
      return prevYearRows[prevYearRows.length - 1];
    }
    return null;
  }, [selectedMonthIdx, rows, prevYearRows]);

  // Group expense items by category for Monthly Detail when spendingBreakdown isn't populated
  const monthlyExpenseCategories = useMemo(() => {
    if (!selectedMonthRow) return [];
    if (selectedMonthRow.spendingBreakdown.length > 0) {
      return selectedMonthRow.spendingBreakdown.map((item) => ({
        kategori: item.jenis,
        total: item.totalSpend,
        wallet: item.sumberWallet,
        pct: item.persentaseKas
      }));
    }
    const map = new Map<string, { total: number; wallets: Set<string> }>();
    selectedMonthRow.expenseItems.forEach((tx) => {
      const k = tx.kategori || 'Lain-lain';
      if (!map.has(k)) map.set(k, { total: 0, wallets: new Set() });
      const entry = map.get(k)!;
      entry.total += tx.jumlah;
      if (tx.akun) entry.wallets.add(tx.akun);
    });
    const grandTotal = selectedMonthRow.pengeluaran || 1;
    return Array.from(map.entries())
      .map(([kategori, v]) => ({
        kategori,
        total: v.total,
        wallet: Array.from(v.wallets).join(', '),
        pct: Number(((v.total / grandTotal) * 100).toFixed(1))
      }))
      .sort((a, b) => b.total - a.total);
  }, [selectedMonthRow]);

  const displayMoney = (val: number) => (hideBalance ? '••••••••' : formatRupiah(val));

  const cardSurface =
    theme === 'dark'
      ? 'bg-[#131822] border-[#263042] text-[#f8fafc]'
      : theme === 'light'
      ? 'bg-white border-[#cbd5e1] text-[#0f172a]'
      : 'bg-white border-[#dfd7c6] text-[#1c1917]';

  const subtleBorder =
    theme === 'dark'
      ? 'border-[#263042]'
      : theme === 'light'
      ? 'border-[#e2e8f0]'
      : 'border-[#e8e0d0]';

  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  const chartData = useMemo(
    () =>
      rows
        .filter((r) => !(excludeOutlierMonths && incomeOutlierInfo.outlierTabs.has(r.tabName)))
        .map((r) => ({
          name: r.shortLabel,
          fullName: `${r.monthLabel} ${r.year}`,
          tabName: r.tabName,
          Pemasukan: r.pemasukan,
          Pengeluaran: r.pengeluaran,
          'Net Cashflow': r.netCashflow,
          'Total Aset': r.totalAset,
          'Kas Cair': r.kasCair,
          Investasi: r.investasi
        })),
    [rows, excludeOutlierMonths, incomeOutlierInfo]
  );

  const openMonthlyDetail = (tabName: string) => {
    triggerHaptic('selection');
    setSelectedMonthTab(tabName);
    setViewMode('monthly');
  };

  return (
    <div className="space-y-4">
      {/* Unified Header + Mode Switcher (Tahunan | Bulanan) + Year Switcher */}
      <div className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 pb-4 border-b border-slate-200/70 dark:border-white/10">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CalendarRange className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
                {viewMode === 'annual'
                  ? `Rekap Tahunan ${selectedYear}`
                  : selectedMonthRow
                  ? `Rekap Bulanan · ${selectedMonthRow.monthLabel} ${selectedMonthRow.year}`
                  : `Rekap Bulanan ${selectedYear}`}
              </h1>
            </div>
            {viewMode === 'annual' && (
              <p className={`text-xs mt-1 ${mutedText}`}>{stats.rangeLabel}</p>
            )}
          </div>

          <div className="flex items-center flex-wrap gap-2">
            {/* Mode Switcher: Tahunan | Bulanan */}
            <div
              className={`inline-flex items-center p-0.5 rounded-lg border ${
                isDark
                  ? 'bg-[#0b0f17] border-[#263042]'
                  : theme === 'beige'
                  ? 'bg-[#f4efe6] border-[#dfd7c6]'
                  : 'bg-slate-100 border-slate-200'
              }`}
            >
              <button
                onClick={() => {
                  triggerHaptic('selection');
                  setViewMode('annual');
                }}
                className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                  viewMode === 'annual'
                    ? isDark
                      ? 'bg-[#1e293b] text-white shadow-sm'
                      : 'bg-white text-slate-900 shadow-sm'
                    : mutedText
                }`}
              >
                Tahunan
              </button>
              <button
                onClick={() => {
                  triggerHaptic('selection');
                  setViewMode('monthly');
                }}
                className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                  viewMode === 'monthly'
                    ? isDark
                      ? 'bg-[#1e293b] text-white shadow-sm'
                      : 'bg-white text-slate-900 shadow-sm'
                    : mutedText
                }`}
              >
                Bulanan
              </button>
            </div>

            {/* Scalable Year Dropdown (Synced with Sidebar) */}
            {yearGroups.length > 0 && (
              <div className="min-w-[116px]">
                <FrostedGlassSelect
                  value={String(selectedYear)}
                  isDark={isDark}
                  onChange={(val) => {
                    triggerHaptic('selection');
                    const yr = Number(val);
                    setSelectedYear(yr);
                    const grp = yearGroups.find((g) => g.year === yr);
                    const targetTab = grp?.tabs[grp.tabs.length - 1];
                    if (targetTab) {
                      setSelectedMonthTab(targetTab.rawName);
                      onSelectMonthTab?.(targetTab.rawName);
                    }
                  }}
                  className="w-full text-xs font-mono"
                >
                  {yearGroups.map((g) => (
                    <option key={g.year} value={String(g.year)}>
                      Tahun {g.year}
                    </option>
                  ))}
                </FrostedGlassSelect>
              </div>
            )}

            {/* Hide / Show Nominal */}
            <button
              onClick={() => {
                triggerHaptic('light');
                setHideBalance((v) => !v);
              }}
              className={`p-2 rounded-lg transition cursor-pointer ${
                isDark
                  ? 'text-slate-400 hover:text-white hover:bg-white/5'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-black/5'
              }`}
              title={hideBalance ? 'Tampilkan Nominal' : 'Sembunyikan Nominal'}
              aria-label={hideBalance ? 'Tampilkan Nominal' : 'Sembunyikan Nominal'}
            >
              {hideBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>

            {/* Shortcut New Month */}
            {onOpenNewMonth && (
              <button
                onClick={() => {
                  triggerHaptic('medium');
                  onOpenNewMonth();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer shadow-sm"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Bulan Baru</span>
              </button>
            )}
          </div>
        </div>

        {/* ============================================================ */}
        {/* VIEW 1: ANNUAL KPI STRIP                                     */}
        {/* ============================================================ */}
        {viewMode === 'annual' && (
          <>
            {/* Outlier / Opening Balance Audit Banner (automatically alerts when a month like April has abnormal Income spike) */}
            {incomeOutlierInfo.outlierRows.length > 0 && (
              <div
                className={`mt-4 rounded-xl border px-3.5 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs ${
                  isDark
                    ? 'bg-amber-950/35 border-amber-500/35 text-amber-100'
                    : 'bg-amber-50/90 border-amber-200 text-amber-950'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold">
                      Terdeteksi lonjakan pemasukan di{' '}
                      {incomeOutlierInfo.outlierRows
                        .map((o) => `${o.monthLabel} (${displayMoney(o.pemasukan)})`)
                        .join(', ')}
                    </p>
                    <p className="opacity-85 leading-relaxed">
                      Median pemasukan bulanan lain adalah{' '}
                      <strong className="font-mono">{displayMoney(incomeOutlierInfo.medianIncome)}</strong>.
                      Lonjakan di bulan awal umumnya berasal dari saldo/modal awal yang bertipe{' '}
                      <code className="font-mono font-bold">Income</code> di Google Sheet (sebaiknya bertipe{' '}
                      <code className="font-mono font-bold">Saldo Bulan Lalu</code>).
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    onClick={() => openMonthlyDetail(incomeOutlierInfo.outlierRows[0].tabName)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-bold text-[11px] border transition cursor-pointer ${
                      isDark
                        ? 'bg-amber-500/15 border-amber-400/40 text-amber-200 hover:bg-amber-500/25'
                        : 'bg-white border-amber-300 text-amber-900 hover:bg-amber-100/70'
                    }`}
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Audit {incomeOutlierInfo.outlierRows[0].monthLabel}</span>
                  </button>
                  <button
                    onClick={() => {
                      triggerHaptic('selection');
                      setExcludeOutlierMonths((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-bold text-[11px] transition cursor-pointer ${
                      excludeOutlierMonths
                        ? 'bg-emerald-600 text-white'
                        : isDark
                        ? 'bg-white/10 text-slate-200 hover:bg-white/15'
                        : 'bg-amber-900/10 text-amber-950 hover:bg-amber-900/15'
                    }`}
                  >
                    {excludeOutlierMonths && <CheckCircle2 className="w-3.5 h-3.5" />}
                    <span>
                      {excludeOutlierMonths ? 'Anomali Dikecualikan' : 'Hitung Tanpa Anomali'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* 4 Editorial KPI Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
              {/* KPI 1: Ending Net Worth */}
              <div className={`sm:pr-4 sm:border-r ${subtleBorder}`}>
                <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>
                  Kekayaan Bersih ({selectedYear})
                </span>
                <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums tracking-tight mt-1">
                  {displayMoney(stats.endingNetWorth)}
                </p>
                <div className="flex items-center gap-1.5 mt-1.5 text-[11px] font-semibold">
                  {stats.netWorthGrowthPct !== null ? (
                    <>
                      <span
                        className={`inline-flex items-center gap-0.5 font-mono tabular-nums ${
                          stats.netWorthGrowth >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {stats.netWorthGrowth >= 0 ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        {stats.netWorthGrowth >= 0 ? '+' : ''}
                        {stats.netWorthGrowthPct}%
                      </span>
                      <span className={mutedText}>{stats.baselineLabel}</span>
                    </>
                  ) : (
                    <span className={mutedText}>
                      Kas {displayMoney(stats.endingKasCair)} · Inv {displayMoney(stats.endingInvestasi)}
                    </span>
                  )}
                </div>
              </div>

              {/* KPI 2: Total Pemasukan + Audit Button */}
              <div className={`lg:pr-4 lg:border-r ${subtleBorder}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>
                    Total Pemasukan ({stats.incomeMonthCount} Bln)
                  </span>
                  <button
                    onClick={() => {
                      triggerHaptic('light');
                      setShowIncomeAudit((v) => !v);
                    }}
                    className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    {showIncomeAudit ? 'Tutup Audit' : 'Cek Sumber'}
                  </button>
                </div>
                <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums tracking-tight mt-1 text-emerald-600 dark:text-emerald-400">
                  {displayMoney(stats.totalIncome)}
                </p>
                <p className={`text-[11px] mt-1.5 font-mono tabular-nums ${mutedText}`}>
                  Rata-rata {displayMoney(stats.avgMonthlyIncome)}/bln
                </p>
              </div>

              {/* KPI 3: Total Pengeluaran */}
              <div className={`sm:pr-4 sm:border-r ${subtleBorder}`}>
                <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>
                  Total Pengeluaran ({stats.expenseMonthCount} Bln)
                </span>
                <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums tracking-tight mt-1 text-rose-600 dark:text-rose-400">
                  {displayMoney(stats.totalExpense)}
                </p>
                <p className={`text-[11px] mt-1.5 font-mono tabular-nums ${mutedText}`}>
                  Rata-rata {displayMoney(stats.avgMonthlyExpense)}/bln
                </p>
              </div>

              {/* KPI 4: Tabungan Bersih */}
              <div>
                <span className={`text-[10px] font-bold uppercase tracking-wider block ${mutedText}`}>
                  Tabungan Bersih
                </span>
                <p
                  className={`text-xl sm:text-2xl font-extrabold font-mono tabular-nums tracking-tight mt-1 ${
                    stats.netSaving >= 0
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {stats.netSaving >= 0 ? '+' : ''}
                  {displayMoney(stats.netSaving)}
                </p>
                <p className={`text-[11px] mt-1.5 font-semibold ${mutedText}`}>
                  Saving Rate:{' '}
                  <span
                    className={`font-mono font-bold ${
                      stats.avgSavingRate >= 25
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : stats.avgSavingRate >= 10
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {stats.avgSavingRate}%
                  </span>
                </p>
              </div>
            </div>

            {/* Expandable Inline Income Audit Panel */}
            {showIncomeAudit && (
              <div className={`mt-4 pt-4 border-t ${subtleBorder}`}>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <ListChecks className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span className="text-xs font-extrabold">
                      Audit Sumber Total Pemasukan {selectedYear}
                    </span>
                  </div>
                  <span className={`text-[11px] ${mutedText}`}>
                    Jumlah dari baris bertipe Income (tanpa Saldo Bulan Lalu / Transfer)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {rows.map((r) => {
                    const isOutlier = incomeOutlierInfo.outlierTabs.has(r.tabName);
                    const excluded = excludeOutlierMonths && isOutlier;
                    return (
                      <button
                        key={r.tabName}
                        onClick={() => openMonthlyDetail(r.tabName)}
                        className={`text-left p-2.5 rounded-xl border transition cursor-pointer ${
                          excluded
                            ? 'opacity-50 line-through ' + subtleBorder
                            : isOutlier
                            ? isDark
                              ? 'border-amber-500/40 bg-amber-950/25 hover:bg-amber-950/40'
                              : 'border-amber-300 bg-amber-50/70 hover:bg-amber-100/60'
                            : isDark
                            ? 'border-[#263042] hover:bg-white/[0.04]'
                            : 'border-slate-200/80 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold">
                            {r.monthLabel} {r.year}
                            {isOutlier && (
                              <span className="ml-1.5 text-[9px] font-extrabold uppercase text-amber-600 dark:text-amber-400">
                                Anomali
                              </span>
                            )}
                          </span>
                          <span className="text-xs font-mono font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {displayMoney(r.pemasukan)}
                          </span>
                        </div>
                        <p className={`text-[10px] mt-1 truncate ${mutedText}`}>
                          {r.incomeItems.length > 0
                            ? r.incomeItems
                                .slice(0, 2)
                                .map((it) => `${it.kategori}${it.catatan ? ` (${it.catatan})` : ''}: ${formatCompactIdr(it.jumlah)}`)
                                .join(' · ')
                            : 'Klik untuk lihat rincian mutasi bulan ini →'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {/* ============================================================ */}
        {/* VIEW 2: MONTHLY SELECTOR STRIP + MONTHLY KPI STRIP           */}
        {/* ============================================================ */}
        {viewMode === 'monthly' && (
          <div className="pt-4 space-y-4">
            {/* Horizontal Month Selector Strip */}
            {rows.length > 0 ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (selectedMonthIdx > 0) {
                      triggerHaptic('selection');
                      setSelectedMonthTab(rows[selectedMonthIdx - 1].tabName);
                    }
                  }}
                  disabled={selectedMonthIdx <= 0}
                  className={`p-1.5 rounded-lg border transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${subtleBorder}`}
                  aria-label="Bulan Sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex-1 flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  {rows.map((r) => {
                    const active = selectedMonthRow?.tabName === r.tabName;
                    const isOutlier = incomeOutlierInfo.outlierTabs.has(r.tabName);
                    return (
                      <button
                        key={r.tabName}
                        onClick={() => {
                          triggerHaptic('selection');
                          setSelectedMonthTab(r.tabName);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer border flex items-center gap-1.5 ${
                          active
                            ? isDark
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'bg-slate-900 border-slate-900 text-white'
                            : isDark
                            ? 'bg-transparent border-[#263042] text-slate-300 hover:bg-white/5'
                            : 'bg-transparent border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span>{r.shortLabel}</span>
                        {isOutlier && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              active ? 'bg-amber-300' : 'bg-amber-500'
                            }`}
                            title="Terdeteksi lonjakan pemasukan"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={() => {
                    if (selectedMonthIdx >= 0 && selectedMonthIdx < rows.length - 1) {
                      triggerHaptic('selection');
                      setSelectedMonthTab(rows[selectedMonthIdx + 1].tabName);
                    }
                  }}
                  disabled={selectedMonthIdx < 0 || selectedMonthIdx >= rows.length - 1}
                  className={`p-1.5 rounded-lg border transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${subtleBorder}`}
                  aria-label="Bulan Berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <p className={`text-xs ${mutedText}`}>
                Belum ada bulan tercatat untuk tahun {selectedYear}.
              </p>
            )}

            {/* Selected Month KPI Grid: Clean 2x2 (Mobile) -> 4-Column (Desktop) Hairline Matrix */}
            {selectedMonthRow && (() => {
              const expenseRatio =
                selectedMonthRow.pemasukan > 0
                  ? ((selectedMonthRow.pengeluaran / selectedMonthRow.pemasukan) * 100).toFixed(1)
                  : null;
              const isSurplus = selectedMonthRow.netCashflow >= 0;
              const cellBg = isDark
                ? 'bg-[#131822]'
                : theme === 'beige'
                ? 'bg-[#fdfbf7]'
                : 'bg-white';
              const gridGapBg = isDark
                ? 'bg-[#263042]'
                : theme === 'beige'
                ? 'bg-[#e8e0d0]'
                : 'bg-slate-200/80';

              return (
                <div
                  className={`rounded-xl border overflow-hidden grid grid-cols-2 lg:grid-cols-4 gap-px ${subtleBorder} ${gridGapBg}`}
                >
                  {/* 1. Pemasukan */}
                  <div className={`px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col justify-between gap-2 min-w-0 ${cellBg}`}>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span className={`text-[11px] font-semibold truncate ${mutedText}`}>
                        Pemasukan
                      </span>
                    </div>
                    <p className="text-[15px] sm:text-lg lg:text-xl font-extrabold font-mono tabular-nums tracking-tight text-emerald-600 dark:text-emerald-400 truncate">
                      {displayMoney(selectedMonthRow.pemasukan)}
                    </p>
                  </div>

                  {/* 2. Pengeluaran */}
                  <div className={`px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col justify-between gap-2 min-w-0 ${cellBg}`}>
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                        <span className={`text-[11px] font-semibold truncate ${mutedText}`}>
                          Pengeluaran
                        </span>
                      </div>
                      {expenseRatio && (
                        <span className={`text-[11px] font-mono font-semibold tabular-nums shrink-0 ${mutedText}`}>
                          {expenseRatio}%
                        </span>
                      )}
                    </div>
                    <p className="text-[15px] sm:text-lg lg:text-xl font-extrabold font-mono tabular-nums tracking-tight text-rose-600 dark:text-rose-400 truncate">
                      {displayMoney(selectedMonthRow.pengeluaran)}
                    </p>
                  </div>

                  {/* 3. Surplus / Defisit */}
                  <div className={`px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col justify-between gap-2 min-w-0 ${cellBg}`}>
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            isSurplus ? 'bg-blue-500' : 'bg-rose-500'
                          }`}
                        />
                        <span className={`text-[11px] font-semibold truncate ${mutedText}`}>
                          {isSurplus ? 'Surplus' : 'Defisit'}
                        </span>
                      </div>
                      <span
                        className={`text-[11px] font-mono font-semibold tabular-nums shrink-0 ${
                          isSurplus
                            ? 'text-blue-600/85 dark:text-blue-400/90'
                            : 'text-rose-600/85 dark:text-rose-400/90'
                        }`}
                      >
                        {selectedMonthRow.savingRate}%
                      </span>
                    </div>
                    <p
                      className={`text-[15px] sm:text-lg lg:text-xl font-extrabold font-mono tabular-nums tracking-tight truncate ${
                        isSurplus
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isSurplus ? '+' : ''}
                      {displayMoney(selectedMonthRow.netCashflow)}
                    </p>
                  </div>

                  {/* 4. Total Aset */}
                  <div className={`px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col justify-between gap-2 min-w-0 ${cellBg}`}>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 shrink-0" />
                      <span className={`text-[11px] font-semibold truncate ${mutedText}`}>
                        Total Aset
                      </span>
                    </div>
                    <p className="text-[15px] sm:text-lg lg:text-xl font-extrabold font-mono tabular-nums tracking-tight truncate">
                      {displayMoney(selectedMonthRow.totalAset)}
                    </p>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* ============================================================ */}
      {/* ANNUAL MODE BODY: CHART + HIGHLIGHTS + MONTHLY TABLE         */}
      {/* ============================================================ */}
      {viewMode === 'annual' && (
        <>
          {/* Annual Visual Chart */}
          <div className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4">
              <div>
                <h2 className="text-sm font-extrabold tracking-tight">
                  {chartMode === 'cashflow'
                    ? `Arus Kas Bulanan ${selectedYear}`
                    : `Pertumbuhan Kekayaan ${selectedYear}`}
                </h2>
                <p className={`text-xs mt-0.5 ${mutedText}`}>
                  {chartMode === 'cashflow'
                    ? 'Hanya menampilkan bulan yang memiliki pencatatan aktif'
                    : 'Akumulasi total aset (kas cair + investasi) sepanjang tahun'}
                </p>
              </div>

              <div
                className={`inline-flex items-center p-0.5 rounded-lg border self-start ${
                  isDark
                    ? 'bg-[#0b0f17] border-[#263042]'
                    : theme === 'beige'
                    ? 'bg-[#f4efe6] border-[#dfd7c6]'
                    : 'bg-slate-100 border-slate-200'
                }`}
              >
                <button
                  onClick={() => {
                    triggerHaptic('selection');
                    setChartMode('cashflow');
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                    chartMode === 'cashflow'
                      ? isDark
                        ? 'bg-[#1e293b] text-white'
                        : 'bg-white text-slate-900 shadow-sm'
                      : mutedText
                  }`}
                >
                  Arus Kas
                </button>
                <button
                  onClick={() => {
                    triggerHaptic('selection');
                    setChartMode('networth');
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                    chartMode === 'networth'
                      ? isDark
                        ? 'bg-[#1e293b] text-white'
                        : 'bg-white text-slate-900 shadow-sm'
                      : mutedText
                  }`}
                >
                  Total Aset
                </button>
              </div>
            </div>

            {chartData.length > 0 ? (
              <div className="w-full h-[250px] sm:h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  {chartMode === 'cashflow' ? (
                    <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke={isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.07)'}
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b', fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={(v) => (hideBalance ? '••' : formatCompactIdr(Number(v)))}
                        tick={{ fontSize: 10, fill: isDark ? '#94a3b8' : '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isDark ? '#0f172a' : '#ffffff',
                          borderColor: isDark ? '#334155' : '#cbd5e1',
                          borderRadius: '12px',
                          fontSize: '12px',
                          boxShadow: '0 10px 25px -5px rgba(0,0,0,0.18)'
                        }}
                        labelFormatter={(_label, payload) => payload?.[0]?.payload?.fullName || _label}
                        formatter={(value: any, name: any) => [
                          hideBalance ? '••••••••' : formatRupiah(Number(value) || 0),
                          String(name || '')
                        ]}
                      />
                      <Bar dataKey="Pemasukan" fill="#10b981" radius={[5, 5, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="Pengeluaran" fill="#f43f5e" radius={[5, 5, 0, 0]} maxBarSize={28} />
                      <Line
                        type="monotone"
                        dataKey="Net Cashflow"
                        stroke="#2563eb"
                        strokeWidth={2.2}
                        dot={{ r: 3.5, fill: '#2563eb' }}
                        activeDot={{ r: 5 }}
                      />
                    </ComposedChart>
                  ) : (
                    <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="annualNetWorthGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2563eb" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#2563eb" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke={isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.07)'}
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b', fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={(v) => (hideBalance ? '••' : formatCompactIdr(Number(v)))}
                        tick={{ fontSize: 10, fill: isDark ? '#94a3b8' : '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isDark ? '#0f172a' : '#ffffff',
                          borderColor: isDark ? '#334155' : '#cbd5e1',
                          borderRadius: '12px',
                          fontSize: '12px',
                          boxShadow: '0 10px 25px -5px rgba(0,0,0,0.18)'
                        }}
                        labelFormatter={(_label, payload) => payload?.[0]?.payload?.fullName || _label}
                        formatter={(value: any, name: any) => [
                          hideBalance ? '••••••••' : formatRupiah(Number(value) || 0),
                          String(name || '')
                        ]}
                      />
                      <Area
                        type="monotone"
                        dataKey="Total Aset"
                        stroke="#2563eb"
                        strokeWidth={2.5}
                        fill="url(#annualNetWorthGrad)"
                        dot={{ r: 3.5, fill: '#2563eb' }}
                        activeDot={{ r: 5 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="Investasi"
                        stroke="#10b981"
                        strokeWidth={1.8}
                        strokeDasharray="4 4"
                        dot={false}
                      />
                    </AreaChart>
                  )}
                </ResponsiveContainer>
              </div>
            ) : (
              <div className={`py-12 text-center text-xs ${mutedText}`}>
                Belum ada data bulanan untuk tahun {selectedYear}.
              </div>
            )}
          </div>

          {/* 3 Highlight Insight Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className={`rounded-2xl border p-4 ${cardSurface}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                  Surplus Tertinggi
                </span>
                <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              {stats.bestSavingMonth ? (
                <>
                  <p className="text-base font-extrabold mt-2">{stats.bestSavingMonth.monthLabel}</p>
                  <p className="text-sm font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {stats.bestSavingMonth.netCashflow >= 0 ? '+' : ''}
                    {displayMoney(stats.bestSavingMonth.netCashflow)}
                  </p>
                  <p className={`text-[11px] mt-1 ${mutedText}`}>
                    Saving rate {stats.bestSavingMonth.savingRate}%
                  </p>
                </>
              ) : (
                <p className={`text-xs mt-2 ${mutedText}`}>Belum tersedia</p>
              )}
            </div>

            <div className={`rounded-2xl border p-4 ${cardSurface}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                  Pengeluaran Tertinggi
                </span>
                <Flame className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              </div>
              {stats.highestExpenseMonth ? (
                <>
                  <p className="text-base font-extrabold mt-2">{stats.highestExpenseMonth.monthLabel}</p>
                  <p className="text-sm font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                    {displayMoney(stats.highestExpenseMonth.pengeluaran)}
                  </p>
                  <p className={`text-[11px] mt-1 ${mutedText}`}>
                    Dari pemasukan {displayMoney(stats.highestExpenseMonth.pemasukan)}
                  </p>
                </>
              ) : (
                <p className={`text-xs mt-2 ${mutedText}`}>Belum tersedia</p>
              )}
            </div>

            <div className={`rounded-2xl border p-4 ${cardSurface}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                  Profit Investasi ({selectedYear})
                </span>
                <Coins className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p
                className={`text-base font-extrabold font-mono tabular-nums mt-2 ${
                  stats.realizedProfitYear >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {stats.realizedProfitYear >= 0 ? '+' : ''}
                {displayMoney(stats.realizedProfitYear)}
              </p>
              <p className={`text-[11px] mt-1 ${mutedText}`}>
                {stats.yearHistoryCount > 0
                  ? `Akumulasi ${stats.yearHistoryCount} bulan performa portofolio`
                  : 'Belum ada closing investasi tercatat'}
              </p>
            </div>
          </div>

          {/* Interactive Monthly Breakdown Table */}
          <div className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
            <div className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2 ${subtleBorder}`}>
              <h3 className="text-sm font-extrabold tracking-tight">
                Rincian Per Bulan ({selectedYear})
              </h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left border-collapse">
                <thead>
                  <tr
                    className={`border-b text-[10px] uppercase tracking-wider font-bold ${subtleBorder} ${mutedText}`}
                  >
                    <th className="py-2.5 pl-4 sm:pl-5 pr-3">Bulan</th>
                    <th className="py-2.5 px-3 text-right">Pemasukan</th>
                    <th className="py-2.5 px-3 text-right">Pengeluaran</th>
                    <th className="py-2.5 px-3 text-right">Net Cashflow</th>
                    <th className="py-2.5 px-3 text-right">Saving</th>
                    <th className="py-2.5 px-3 text-right">Kas Cair</th>
                    <th className="py-2.5 px-3 text-right">Investasi</th>
                    <th className="py-2.5 pl-3 pr-4 sm:pr-5 text-right">Total Aset</th>
                  </tr>
                </thead>
                <tbody className={`divide-y text-xs ${isDark ? 'divide-white/10' : 'divide-slate-200/70'}`}>
                  {rows.map((r) => {
                    const isOutlier = incomeOutlierInfo.outlierTabs.has(r.tabName);
                    const dimmed = excludeOutlierMonths && isOutlier;
                    return (
                      <tr
                        key={r.tabName}
                        onClick={() => openMonthlyDetail(r.tabName)}
                        className={`transition cursor-pointer group ${
                          dimmed ? 'opacity-45' : ''
                        } ${isDark ? 'hover:bg-white/[0.04]' : 'hover:bg-slate-50/90'}`}
                      >
                        <td className="py-3 pl-4 sm:pl-5 pr-3 font-bold whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span>{r.monthLabel}</span>
                            {r.isCurrent && (
                              <span className="text-[9px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                                • Aktif
                              </span>
                            )}
                            {isOutlier && (
                              <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                                • Anomali
                              </span>
                            )}
                            <ChevronRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-70 transition -ml-0.5" />
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                          {displayMoney(r.pemasukan)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 font-semibold whitespace-nowrap">
                          {displayMoney(r.pengeluaran)}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                            r.netCashflow >= 0
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {r.netCashflow >= 0 ? '+' : ''}
                          {displayMoney(r.netCashflow)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                          {r.savingRate}%
                        </td>
                        <td className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${mutedText}`}>
                          {displayMoney(r.kasCair)}
                        </td>
                        <td className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${mutedText}`}>
                          {displayMoney(r.investasi)}
                        </td>
                        <td className="py-3 pl-3 pr-4 sm:pr-5 text-right font-mono tabular-nums font-extrabold whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            {displayMoney(r.totalAset)}
                            <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-60 transition" />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {rows.length > 0 && (
                  <tfoot>
                    <tr
                      className={`border-t-2 text-xs font-extrabold ${subtleBorder} ${
                        isDark ? 'bg-white/[0.03]' : 'bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 pl-4 sm:pl-5 pr-3 uppercase tracking-wider text-[11px]">
                        Total / Akhir {selectedYear}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        {displayMoney(stats.totalIncome)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 whitespace-nowrap">
                        {displayMoney(stats.totalExpense)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                          stats.netSaving >= 0
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {stats.netSaving >= 0 ? '+' : ''}
                        {displayMoney(stats.netSaving)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {stats.avgSavingRate}%
                      </td>
                      <td className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${mutedText}`}>
                        {displayMoney(stats.endingKasCair)}
                      </td>
                      <td className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${mutedText}`}>
                        {displayMoney(stats.endingInvestasi)}
                      </td>
                      <td className="py-3 pl-3 pr-4 sm:pr-5 text-right font-mono tabular-nums whitespace-nowrap">
                        {displayMoney(stats.endingNetWorth)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </>
      )}

      {/* ============================================================ */}
      {/* MONTHLY DETAIL MODE BODY: INCOME AUDIT + SPENDING + WALLETS  */}
      {/* ============================================================ */}
      {viewMode === 'monthly' && selectedMonthRow && (
        <>
          {/* Quick Navigation Actions for Selected Month */}
          <div className="flex items-center justify-end flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() => onSelectMonthAndGoSummary(selectedMonthRow.tabName)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  isDark
                    ? 'border-[#263042] text-slate-200 hover:bg-white/5'
                    : 'border-slate-300 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka Summary</span>
              </button>
              {onSelectMonthAndGoCashflow && (
                <button
                  onClick={() => onSelectMonthAndGoCashflow(selectedMonthRow.tabName)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer"
                >
                  <span>Edit Mutasi Bulan Ini</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 2-Column Audit Breakdown: Pemasukan (Left) & Pengeluaran (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left: Sumber Pemasukan */}
            <div className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
              <div className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2 ${subtleBorder}`}>
                <h3 className="text-sm font-extrabold tracking-tight">
                  Income · {selectedMonthRow.monthLabel}
                </h3>
                <span className="text-sm font-mono font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {displayMoney(selectedMonthRow.pemasukan)}
                </span>
              </div>

              {selectedMonthRow.incomeItems.length > 0 ? (
                <div className={`divide-y ${isDark ? 'divide-white/10' : 'divide-slate-200/70'}`}>
                  {selectedMonthRow.incomeItems.map((item, idx) => (
                    <div
                      key={`${item.kategori}-${item.rowIndex || idx}`}
                      className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <p className="font-bold truncate min-w-0">{item.kategori}</p>
                      <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                        +{displayMoney(item.jumlah)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className={`px-4 sm:px-5 py-8 text-center text-xs ${mutedText}`}>
                  {selectedMonthRow.pemasukan > 0
                    ? 'Klik tombol Sync di kanan atas untuk memuat rincian baris transaksi Income bulan ini.'
                    : 'Belum ada pemasukan tercatat di bulan ini.'}
                </div>
              )}
            </div>

            {/* Right: Rincian Pengeluaran per Kategori */}
            <div className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
              <div className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2 ${subtleBorder}`}>
                <h3 className="text-sm font-extrabold tracking-tight">
                  Outcome · {selectedMonthRow.monthLabel}
                </h3>
                <span className="text-sm font-mono font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
                  {displayMoney(selectedMonthRow.pengeluaran)}
                </span>
              </div>

              {monthlyExpenseCategories.length > 0 ? (
                <div className={`divide-y ${isDark ? 'divide-white/10' : 'divide-slate-200/70'}`}>
                  {monthlyExpenseCategories.map((cat) => {
                    const ratio =
                      selectedMonthRow.pengeluaran > 0
                        ? Math.min(100, (cat.total / selectedMonthRow.pengeluaran) * 100)
                        : 0;
                    return (
                      <div key={cat.kategori} className="px-4 sm:px-5 py-3 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-bold">{cat.kategori}</span>
                            {cat.wallet && (
                              <span className={`ml-2 text-[11px] ${mutedText}`}>{cat.wallet}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                            <span className="font-bold text-rose-600 dark:text-rose-400">
                              {displayMoney(cat.total)}
                            </span>
                            <span className={`text-[10px] w-10 text-right ${mutedText}`}>
                              {ratio.toFixed(0)}%
                            </span>
                          </div>
                        </div>
                        <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-200/80'}`}>
                          <div
                            className="h-full rounded-full bg-rose-500/80"
                            style={{ width: `${Math.max(2, ratio)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className={`px-4 sm:px-5 py-8 text-center text-xs ${mutedText}`}>
                  Belum ada rincian pengeluaran tercatat di bulan ini.
                </div>
              )}
            </div>
          </div>

          {/* Account Balances Snapshot for Selected Month */}
          {selectedMonthRow.accountBalancesList.length > 0 && (
            <div className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
              <div className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2 ${subtleBorder}`}>
                <div className="flex items-center gap-2 min-w-0">
                  <Wallet className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
                  <h3 className="text-sm font-extrabold tracking-tight truncate">
                    Rekening · {selectedMonthRow.monthLabel} {selectedMonthRow.year}
                  </h3>
                </div>
                <span className="text-xs font-mono font-bold tabular-nums whitespace-nowrap shrink-0">
                  Total {displayMoney(selectedMonthRow.totalAset)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 gap-px bg-slate-200/60 dark:bg-white/10">
                {selectedMonthRow.accountBalancesList.map((acc) => {
                  const share =
                    selectedMonthRow.totalAset > 0
                      ? ((acc.saldo / selectedMonthRow.totalAset) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <div
                      key={acc.nama}
                      className={`px-4 py-3 flex items-center justify-between gap-3 ${
                        isDark ? 'bg-[#131822]' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <BankLogo name={acc.nama} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{acc.nama}</p>
                          <p className={`text-[10px] font-mono ${mutedText}`}>{share}% aset</p>
                        </div>
                      </div>
                      <span className="text-xs font-mono font-extrabold tabular-nums shrink-0">
                        {displayMoney(acc.saldo)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
