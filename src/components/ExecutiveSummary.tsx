import React, { useState, useMemo } from 'react';
import {
  GlassSettings,
  BudgetCategory,
  AccountBalance,
  Transaction,
  InvestmentAsset,
  InvestmentHistory,
  EmergencyFund,
  ActivePage,
  SpendingBreakdownItem
} from '../types';
import { formatRupiah } from '../lib/sheetsApi';
import { triggerHaptic } from '../lib/haptics';
import { UnifiedMonthlyReportModal } from './UnifiedMonthlyReportModal';
import { RingkasanLineChart } from './RingkasanLineChart';
import { BankLogo } from './BankLogo';
import {
  Wallet,
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  PieChart,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Zap,
  Coffee,
  Heart,
  Car,
  TrendingUp,
  Calculator,
  FileDown,
  ShieldCheck,
  Flame,
  Scale,
  Landmark
} from 'lucide-react';

interface ExecutiveSummaryProps {
  totalAset: number;
  cashStandbyDanaDarurat: number;
  totalInvestment: number;
  totalPemasukan: number;
  totalPengeluaran: number;
  sisaSaldoIncome: number;
  settings: GlassSettings;
  budgets?: BudgetCategory[];
  spendingBreakdown?: SpendingBreakdownItem[];
  accounts?: AccountBalance[];
  transactions?: Transaction[];
  assets?: InvestmentAsset[];
  history?: InvestmentHistory[];
  emergencyFund?: EmergencyFund;
  onNavigate?: (page: ActivePage) => void;
  onSyncGoogleSheets?: () => void;
  onOpenProjectManager?: () => void;
  onOpenCalculator?: () => void;
  isSyncing?: boolean;
  currentMonthSheet?: string;
  availableSheets?: string[];
  onSelectMonthSheet?: (name: string) => void;
  sheetSummaries?: Record<string, any>;
}

export const ExecutiveSummary: React.FC<ExecutiveSummaryProps> = ({
  totalAset,
  cashStandbyDanaDarurat,
  totalInvestment,
  totalPemasukan,
  totalPengeluaran,
  sisaSaldoIncome,
  settings,
  budgets = [],
  spendingBreakdown = [],
  accounts = [],
  transactions = [],
  assets = [],
  history = [],
  emergencyFund,
  onNavigate,
  onOpenCalculator,
  currentMonthSheet = 'SEPTEMBER',
  availableSheets = [],
  sheetSummaries = {}
}) => {
  const [hideBalance, setHideBalance] = useState(false);
  const [isReportPreviewOpen, setIsReportPreviewOpen] = useState(false);
  const [showLineChart, setShowLineChart] = useState(true);
  const [openAccordion, setOpenAccordion] = useState<'accounts' | 'assets' | 'recent' | null>('accounts');

  const theme = settings.themeMode || 'beige';
  const isDark = theme === 'dark';

  const cardSurface =
    theme === 'dark'
      ? 'bg-[#131822] border-[#263042] text-[#f8fafc]'
      : theme === 'light'
      ? 'bg-white border-[#cbd5e1] text-[#0f172a]'
      : 'bg-white border-[#dfd7c6] text-[#1c1917]';

  const subSurface =
    theme === 'dark'
      ? 'bg-[#1a2130] border-[#2e3a4f]'
      : theme === 'light'
      ? 'bg-[#f8fafc] border-[#e2e8f0]'
      : 'bg-[#faf7f2] border-[#e6dfd1]';

  const spendRatio = totalPemasukan > 0 ? Number(((totalPengeluaran / totalPemasukan) * 100).toFixed(1)) : 0;
  const saveRatio = totalPemasukan > 0 ? Number(((sisaSaldoIncome / totalPemasukan) * 100).toFixed(1)) : 0;

  // --- 4 GOLDEN WEALTH MANAGEMENT RATIOS ---
  const wealthRatios = useMemo(() => {
    // 1. Emergency Runway (Months of Survival = Liquid Cash & Emergency Fund / Monthly Expense)
    const monthlyBurn = totalPengeluaran > 0 ? totalPengeluaran : 3500000;
    const runwayMonths = cashStandbyDanaDarurat > 0 ? Number((cashStandbyDanaDarurat / monthlyBurn).toFixed(1)) : 0;
    const runwayStatus =
      runwayMonths >= 6 ? 'Optimal (≥6 Bln)' : runwayMonths >= 3 ? 'Aman (3-6 Bln)' : 'Perlu Top-Up (<3 Bln)';

    // 2. Savings & Deployment Rate (Free Cashflow % of Income)
    const savingsRate = saveRatio;
    const savingsStatus =
      savingsRate >= 30 ? 'Sangat Sehat (≥30%)' : savingsRate >= 15 ? 'Stabil (15-29%)' : 'Ketat (<15%)';

    // 3. Daily Burn & Budget Pace
    const today = new Date().getDate() || 15;
    const dailyBurn = totalPengeluaran > 0 ? Math.round(totalPengeluaran / Math.max(1, today)) : 0;
    const totalBudgetCapacity = budgets.reduce((s, b) => s + (b.totalSaldo || b.budgeting || 0), 0);
    const totalBudgetSpent = budgets.reduce((s, b) => s + (b.actualSpend || 0), 0);
    const budgetUsedPct =
      totalBudgetCapacity > 0
        ? Number(((totalBudgetSpent / totalBudgetCapacity) * 100).toFixed(1))
        : spendRatio;

    // 4. Productive Asset Split (Invested % vs Liquid %)
    const investedPct = totalAset > 0 ? Number(((totalInvestment / totalAset) * 100).toFixed(1)) : 0;
    const liquidPct = totalAset > 0 ? Number((100 - investedPct).toFixed(1)) : 0;

    return {
      runwayMonths,
      runwayStatus,
      savingsRate,
      savingsStatus,
      dailyBurn,
      budgetUsedPct,
      investedPct,
      liquidPct
    };
  }, [cashStandbyDanaDarurat, totalPengeluaran, saveRatio, spendRatio, budgets, totalAset, totalInvestment]);

  // Dynamic MoM growth calculation across all detected Google Sheet month tabs
  const momGrowth = useMemo(() => {
    const monthOrder: Record<string, number> = {
      januari: 1, jan: 1, februari: 2, feb: 2, maret: 3, mar: 3, april: 4, apr: 4,
      mei: 5, may: 5, juni: 6, jun: 6, juli: 7, jul: 7, agustus: 8, agu: 8, ags: 8, aug: 8,
      september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, oct: 10, november: 11, nov: 11, desember: 12, des: 12, dec: 12
    };
    const getIdx = (s: string) => {
      const c = (s || '').toLowerCase().replace(/[^a-z]/g, '');
      for (const [k, v] of Object.entries(monthOrder)) {
        if (c === k || c.startsWith(k)) return v;
      }
      return 99;
    };

    const currIdx = getIdx(currentMonthSheet);
    const tabs = Array.from(new Set([...(availableSheets || []), currentMonthSheet])).filter((t) => {
      const u = (t || '').toUpperCase().trim();
      return u && u !== 'INVESTMENT' && u !== 'INVESTING' && u !== 'PREVIEW';
    });

    const points: Array<{ order: number; val: number; isCurr: boolean }> = [];
    const seen = new Set<number>();

    tabs.forEach((tab) => {
      const idx = getIdx(tab);
      if (idx !== 99 && seen.has(idx)) return;
      const isCurr = tab.toLowerCase() === (currentMonthSheet || '').toLowerCase() || (idx !== 99 && idx === currIdx);
      let val = isCurr && totalAset !== 0 ? totalAset : 0;
      if (val === 0) {
        const sum = sheetSummaries?.[tab] || sheetSummaries?.[tab.toUpperCase()] || sheetSummaries?.[tab.toLowerCase()];
        if (sum) {
          val = Number(sum.totalAset) || ((Number(sum.cashStandbyDanaDarurat) || 0) + (Number(sum.totalInvestment) || 0));
        }
      }
      if (val !== 0) {
        if (idx !== 99) seen.add(idx);
        points.push({ order: idx, val, isCurr });
      }
    });

    points.sort((a, b) => a.order - b.order);
    if (points.length >= 2) {
      const activePos = points.findIndex((p) => p.isCurr);
      const targetPos = activePos >= 1 ? activePos : points.length - 1;
      const currVal = points[targetPos].val;
      const prevVal = points[targetPos - 1].val;
      if (prevVal !== 0) {
        const diff = currVal - prevVal;
        const pct = Number(((diff / Math.abs(prevVal)) * 100).toFixed(1));
        return { diff, pct };
      }
    }
    return null;
  }, [availableSheets, sheetSummaries, currentMonthSheet, totalAset]);

  const displayMoney = (amount: number) => {
    if (hideBalance) return '••••••••';
    return formatRupiah(amount);
  };

  const getCategoryIcon = (kategori: string) => {
    const k = kategori.toLowerCase();
    if (k.includes('listrik')) return <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />;
    if (k.includes('transport')) return <Car className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />;
    if (k.includes('dating')) return <Heart className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />;
    if (k.includes('jajan') || k.includes('makan')) return <Coffee className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />;
    return <CreditCard className="w-3.5 h-3.5 text-slate-500" />;
  };

  const recentTxs = useMemo(() => {
    const valid = transactions.filter((t) => {
      if (!t || (Number(t.jumlah) || 0) === 0) return false;
      const katLower = (t.kategori || '').toLowerCase().trim();
      if (
        t.tipe === 'Saldo Bulan Lalu' ||
        katLower.includes('saldo awal') ||
        katLower.includes('saldo bulan lalu') ||
        katLower.startsWith('total')
      ) {
        return false;
      }
      return (
        t.tipe === 'Expense' ||
        t.tipe === 'Income' ||
        t.tipe === 'Transfer Keluar' ||
        t.tipe === 'Transfer Masuk'
      );
    });

    // Baca dari baris paling terakhir yang dibuat/di-create user (baris terbawah di Google Sheet)
    return valid
      .map((tx, idx) => ({
        tx,
        rowPos: typeof tx.rowIndex === 'number' && tx.rowIndex > 0 ? tx.rowIndex : idx + 1
      }))
      .sort((a, b) => b.rowPos - a.rowPos)
      .slice(0, 6)
      .map((item) => item.tx);
  }, [transactions]);

  return (
    <div className="space-y-5 w-full max-w-full min-w-0">
      {/* 1. TOP ROW: LEFT (7 COLS) UNCONTAINED HERO + CHART | RIGHT (5 COLS) VERTICAL FINANCIAL BREAKDOWN CARD */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (7 COLS): TOTAL KEKAYAAN BERSIH + 2 ICON CARDS + UNCONTAINED TREND KEKAYAAN CHART */}
        <div className="lg:col-span-7 space-y-5 min-w-0">
          {/* Uncontained Hero Block */}
          <div className="space-y-3.5">
            {/* Top Bar: Label + Action Buttons */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider opacity-65">
                Total Kekayaan Bersih
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    triggerHaptic('medium');
                    setIsReportPreviewOpen(true);
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${cardSurface}`}
                  title="Ekspor Laporan PDF"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>

                {onOpenCalculator && (
                  <button
                    onClick={() => {
                      triggerHaptic('light');
                      onOpenCalculator();
                    }}
                    className={`p-1.5 rounded-lg border transition cursor-pointer ${cardSurface}`}
                    title="Kalkulator Pensiun 4%"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  onClick={() => {
                    triggerHaptic('light');
                    setHideBalance(!hideBalance);
                  }}
                  className={`p-1.5 rounded-lg border transition cursor-pointer ${cardSurface}`}
                  title={hideBalance ? 'Tampilkan Saldo' : 'Sembunyikan Saldo'}
                >
                  {hideBalance ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Highlighted Total Balance + Clean Percentage Text (Strictly NO container badge) */}
            <div className="flex items-baseline flex-wrap gap-3 pb-2 border-b border-current/10">
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight font-mono tabular-nums leading-none">
                {displayMoney(totalAset)}
              </h2>
              {momGrowth && (
                <span
                  className={`text-xs sm:text-sm font-mono font-extrabold inline-flex items-baseline gap-1 ${
                    momGrowth.diff >= 0
                      ? isDark
                        ? 'text-emerald-400'
                        : 'text-[#047857]'
                      : isDark
                      ? 'text-rose-400'
                      : 'text-[#be123c]'
                  }`}
                >
                  <span>{momGrowth.pct >= 0 ? `+${momGrowth.pct}%` : `${momGrowth.pct}%`}</span>
                  <span className="text-[11px] font-medium opacity-60">(MoM)</span>
                </span>
              )}
            </div>
          </div>

          {/* Uncontained Trend Kekayaan Line Chart (Strictly NO outer card container) */}
          <div className="pt-1">
            <RingkasanLineChart
              totalAset={totalAset}
              cashStandbyDanaDarurat={cashStandbyDanaDarurat}
              totalInvestment={totalInvestment}
              totalPemasukan={totalPemasukan}
              totalPengeluaran={totalPengeluaran}
              history={history}
              transactions={transactions}
              currentMonthSheet={currentMonthSheet}
              availableSheets={availableSheets}
              sheetSummaries={sheetSummaries}
              isDark={isDark}
              hideBalance={hideBalance}
              onNavigate={onNavigate}
            />
          </div>
        </div>

        {/* RIGHT COLUMN (5 COLS): Vertical Financial Breakdown Card (Matching reference right panel) */}
        <div className="lg:col-span-5 min-w-0">
          <div className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${cardSurface}`}>
            {/* Group 1: Asset Split (Kas & Darurat | Investasi) */}
            <div className="space-y-3.5">
              {/* Row 1: Kas & Darurat */}
              <div
                onClick={() => onNavigate?.('accounts')}
                className="flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isDark ? 'bg-blue-950/60 text-blue-400' : 'bg-[#eff6ff] text-[#2563eb]'
                    }`}
                  >
                    <CreditCard className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-65 block truncate">
                      Kas & Darurat
                    </span>
                    <span className="text-sm sm:text-base font-black font-mono tabular-nums block truncate mt-0.5 group-hover:text-[#2563eb] transition-colors">
                      {displayMoney(cashStandbyDanaDarurat)}
                    </span>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold opacity-65 shrink-0">
                  {wealthRatios.liquidPct}%
                </span>
              </div>

              {/* Row 2: Investasi */}
              <div
                onClick={() => onNavigate?.('portfolio')}
                className="flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isDark ? 'bg-indigo-950/60 text-indigo-400' : 'bg-[#eef2ff] text-[#4f46e5]'
                    }`}
                  >
                    <PieChart className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-65 block truncate">
                      Investasi
                    </span>
                    <span className="text-sm sm:text-base font-black font-mono tabular-nums block truncate mt-0.5 group-hover:text-[#4f46e5] transition-colors">
                      {displayMoney(totalInvestment)}
                    </span>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold opacity-65 shrink-0">
                  {wealthRatios.investedPct}%
                </span>
              </div>
            </div>

            <div className="border-t border-current/10" />

            {/* Group 2: Cashflow Split (Pemasukan | Pengeluaran) */}
            <div className="space-y-3.5">
              {/* Row 3: Pemasukan */}
              <div
                onClick={() => onNavigate?.('cashflow')}
                className="flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isDark ? 'bg-emerald-950/60 text-emerald-400' : 'bg-[#ecfdf5] text-[#059669]'
                    }`}
                  >
                    <ArrowDown className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-65 block truncate">
                      Pemasukan
                    </span>
                    <span className="text-sm sm:text-base font-black font-mono tabular-nums text-[#059669] dark:text-emerald-400 block truncate mt-0.5">
                      {displayMoney(totalPemasukan)}
                    </span>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-[#059669] dark:text-emerald-400 shrink-0">
                  +{saveRatio}%
                </span>
              </div>

              {/* Row 4: Pengeluaran */}
              <div
                onClick={() => onNavigate?.('cashflow')}
                className="flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isDark ? 'bg-rose-950/60 text-rose-400' : 'bg-[#fff1f2] text-[#e11d48]'
                    }`}
                  >
                    <ArrowUp className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-65 block truncate">
                      Pengeluaran
                    </span>
                    <span className="text-sm sm:text-base font-black font-mono tabular-nums text-[#e11d48] dark:text-rose-400 block truncate mt-0.5">
                      {displayMoney(totalPengeluaran)}
                    </span>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-[#e11d48] dark:text-rose-400 shrink-0">
                  -{spendRatio}%
                </span>
              </div>
            </div>

            {/* Footer: Sisa Kas Bersih (Free Cashflow) */}
            <div className="pt-3.5 border-t border-current/10 flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-65 truncate">
                Sisa Kas Bersih (Free Cashflow)
              </span>
              <span
                className={`text-xs sm:text-sm font-mono font-black tabular-nums shrink-0 ${
                  sisaSaldoIncome >= 0
                    ? 'text-[#059669] dark:text-emerald-400'
                    : 'text-[#e11d48] dark:text-rose-400'
                }`}
              >
                {displayMoney(sisaSaldoIncome)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. MIDDLE ROW: 4 KPI RATIO CARDS (Dana Darurat, Rasio Tabungan, Burn Rate Harian, Alokasi Investasi) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
        {/* KPI 1: Dana Darurat */}
        <div className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold opacity-75 truncate">
              Dana Darurat {emergencyFund?.accountName ? `(${emergencyFund.accountName})` : ''}
            </span>
            <ShieldCheck className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0" />
          </div>
          <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
            <span className="text-lg sm:text-xl font-black font-mono tabular-nums leading-none">
              {emergencyFund?.persentase ? `${emergencyFund.persentase}%` : `${wealthRatios.runwayMonths} Bln`}
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-md leading-tight ${
                wealthRatios.runwayMonths >= 6
                  ? isDark
                    ? 'bg-emerald-950/60 text-emerald-300'
                    : 'bg-[#ecfdf5] text-[#059669]'
                  : isDark
                  ? 'bg-amber-950/60 text-amber-300'
                  : 'bg-[#fef3c7] text-[#b45309]'
              }`}
            >
              {wealthRatios.runwayMonths} Bln
            </span>
          </div>
        </div>

        {/* KPI 2: Rasio Tabungan */}
        <div className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold opacity-75 truncate">
              Rasio Tabungan
            </span>
            <TrendingUp className="w-4 h-4 text-[#2563eb] dark:text-blue-400 shrink-0" />
          </div>
          <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
            <span className="text-lg sm:text-xl font-black font-mono tabular-nums leading-none">
              {wealthRatios.savingsRate}%
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-md leading-tight ${
                wealthRatios.savingsRate >= 20
                  ? isDark
                    ? 'bg-emerald-950/60 text-emerald-300'
                    : 'bg-[#ecfdf5] text-[#059669]'
                  : isDark
                  ? 'bg-rose-950/60 text-rose-300'
                  : 'bg-[#fff1f2] text-[#e11d48]'
              }`}
            >
              {wealthRatios.savingsRate >= 30 ? 'Sehat' : wealthRatios.savingsRate >= 15 ? 'Stabil' : 'Ketat'}
            </span>
          </div>
        </div>

        {/* KPI 3: Burn Rate Harian */}
        <div className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold opacity-75 truncate">
              Burn Rate Harian
            </span>
            <Flame className="w-4 h-4 text-[#e11d48] dark:text-rose-400 shrink-0" />
          </div>
          <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
            <span className="text-base sm:text-lg font-black font-mono tabular-nums leading-none truncate">
              {hideBalance ? '••••••' : `${formatRupiah(wealthRatios.dailyBurn)}`}
            </span>
            <span
              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md leading-tight shrink-0 ${
                wealthRatios.budgetUsedPct <= 85
                  ? isDark
                    ? 'bg-blue-950/60 text-blue-300'
                    : 'bg-[#eff6ff] text-[#2563eb]'
                  : isDark
                  ? 'bg-rose-950/60 text-rose-300'
                  : 'bg-[#fff1f2] text-[#e11d48]'
              }`}
            >
              {wealthRatios.budgetUsedPct}% kuota
            </span>
          </div>
        </div>

        {/* KPI 4: Alokasi Investasi */}
        <div className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold opacity-75 truncate">
              Alokasi Investasi
            </span>
            <Scale className="w-4 h-4 text-[#d97706] dark:text-amber-400 shrink-0" />
          </div>
          <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
            <span className="text-lg sm:text-xl font-black font-mono tabular-nums leading-none">
              {wealthRatios.investedPct}%
            </span>
            <span
              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md leading-tight ${
                isDark
                  ? 'bg-[#1a2130] text-slate-300'
                  : 'bg-[#fef3c7]/70 text-[#92400e]'
              }`}
            >
              {wealthRatios.liquidPct}% Kas
            </span>
          </div>
        </div>
      </div>

      {/* 3. BOTTOM SECTION: POS ANGGARAN (LEFT 7 COLS) & SALDO REKENING WITH BANK LOGOS (RIGHT 5 COLS) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN (7 COLS): Budget Envelopes */}
        <div className="lg:col-span-7 space-y-3.5 min-w-0">
          <div className={`p-4 rounded-2xl border space-y-3 ${cardSurface}`}>
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-current/10">
              <div className="flex items-center gap-2 min-w-0">
                <PieChart className="w-4 h-4 text-[#2563eb] shrink-0" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider truncate">
                  Pos Anggaran ({budgets.length})
                </h3>
              </div>
              {onNavigate && (
                <button
                  onClick={() => onNavigate('budgeting')}
                  className="text-[11px] font-bold text-[#2563eb] dark:text-blue-400 hover:underline flex items-center gap-1 transition cursor-pointer shrink-0"
                >
                  <span>Kelola</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              )}
            </div>

            {budgets.length === 0 ? (
              <div className="py-4 text-center text-xs opacity-75">
                Belum ada pos anggaran terdeteksi pada bulan {currentMonthSheet}.
              </div>
            ) : (
              <div className="divide-y divide-current/10">
                {budgets.slice(0, 6).map((b) => {
                  const capacity = b.totalSaldo > 0 ? b.totalSaldo : b.budgeting || b.targetBulanan || 0;
                  const spent = b.actualSpend || 0;
                  const remaining = b.sisa !== undefined ? b.sisa : capacity - spent;
                  const pct = capacity > 0 ? Math.min(100, Math.round((spent / capacity) * 100)) : 0;
                  const isOver = remaining < 0 || pct >= 95;

                  return (
                    <div key={b.id} className="py-2.5 flex flex-col justify-between gap-1.5 first:pt-1 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate">{b.nama}</span>
                        <span
                          className={`text-[11px] font-mono font-bold shrink-0 ${
                            isOver
                              ? 'text-[#e11d48] dark:text-rose-400'
                              : 'text-[#059669] dark:text-emerald-400'
                          }`}
                        >
                          {pct}%
                        </span>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-current/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isOver ? 'bg-[#e11d48]' : pct > 75 ? 'bg-[#d97706]' : 'bg-[#059669]'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(3, pct))}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                        <span className="opacity-70 truncate">Pakai: {displayMoney(spent)}</span>
                        <span className="font-bold shrink-0">Sisa: {displayMoney(remaining)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Separate Card: Rincian Jenis Spending & Sumber Wallet (L7:O12) */}
          {spendingBreakdown.length > 0 && (
            <div className={`p-4 rounded-2xl border space-y-3 ${cardSurface}`}>
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-current/10">
                <div className="flex items-center gap-2 min-w-0">
                  <CreditCard className="w-4 h-4 text-[#2563eb] shrink-0" />
                  <h3 className="text-xs font-extrabold uppercase tracking-wider truncate">
                    Jenis Spending & Sumber Wallet
                  </h3>
                </div>
                <span className="text-[11px] font-bold opacity-60 shrink-0">
                  {spendingBreakdown.length} Kategori
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full table-fixed border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-current/10 text-[10px] font-extrabold uppercase tracking-wider opacity-60">
                      <th className="w-[34%] py-2 pr-2 text-left">Jenis Spending</th>
                      <th className="w-[28%] py-2 px-2 text-left">Sumber Wallet</th>
                      <th className="w-[23%] py-2 px-2 text-right">Total Spend</th>
                      <th className="w-[15%] py-2 pl-2 text-right">Rasio Kas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-current/10">
                    {spendingBreakdown.map((item) => (
                      <tr key={item.jenis} className="transition-colors hover:bg-current/[0.02]">
                        <td className="py-2.5 pr-2 font-bold truncate" title={item.jenis}>
                          {item.jenis}
                        </td>
                        <td className="py-2.5 px-2 font-semibold opacity-80 truncate" title={item.sumberWallet}>
                          {item.sumberWallet || '-'}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono font-extrabold tabular-nums whitespace-nowrap">
                          {displayMoney(item.totalSpend)}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono font-bold tabular-nums opacity-80 whitespace-nowrap">
                          {item.persentaseKas}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (5 COLS): SALDO REKENING WITH REAL BANK PNG LOGOS & ACCORDIONS */}
        <div className="lg:col-span-5 space-y-3.5 min-w-0">
          <div className={`rounded-2xl border divide-y divide-current/10 overflow-hidden ${cardSurface}`}>
            {/* Accordion 1: Saldo Rekening & Dompet with Official Bank PNG Logos */}
            <div>
              <button
                onClick={() => setOpenAccordion(openAccordion === 'accounts' ? null : 'accounts')}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-current/[0.02]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Landmark className="w-4 h-4 text-[#2563eb] shrink-0" />
                  <span className="text-xs font-extrabold uppercase tracking-wider truncate">
                    Saldo Rekening ({accounts.length})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono font-bold tabular-nums opacity-75">
                    {displayMoney(cashStandbyDanaDarurat)}
                  </span>
                  {openAccordion === 'accounts' ? (
                    <ChevronUp className="w-3.5 h-3.5 opacity-60" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                  )}
                </div>
              </button>

              {openAccordion === 'accounts' && (
                <div className="px-4 pb-3 pt-0.5 space-y-2 border-t border-current/10">
                  <div className="divide-y divide-current/10">
                    {accounts.map((acc) => (
                      <div
                        key={acc.nama}
                        className="py-2.5 flex items-center justify-between gap-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <BankLogo name={acc.nama} size="sm" />
                          <span className="font-bold truncate">{acc.nama}</span>
                        </div>
                        <span className="font-mono font-extrabold tabular-nums shrink-0">
                          {displayMoney(acc.totalSaldo)}
                        </span>
                      </div>
                    ))}
                  </div>
                  {onNavigate && (
                    <button
                      onClick={() => onNavigate('accounts')}
                      className="w-full pt-1 text-[11px] font-bold text-[#2563eb] dark:text-blue-400 hover:underline text-right cursor-pointer border-t border-current/10"
                    >
                      Kelola Rekening →
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Accordion 2: Portofolio Aset & Dana Darurat */}
            <div>
              <button
                onClick={() => setOpenAccordion(openAccordion === 'assets' ? null : 'assets')}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-current/[0.02]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <TrendingUp className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                  <span className="text-xs font-extrabold truncate">
                    Detail Aset & Investasi ({assets.length})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-mono font-bold tabular-nums opacity-75">
                    {displayMoney(totalInvestment)}
                  </span>
                  {openAccordion === 'assets' ? (
                    <ChevronUp className="w-3.5 h-3.5 opacity-60" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                  )}
                </div>
              </button>

              {openAccordion === 'assets' && (
                <div className="px-4 pb-3 pt-0.5 space-y-2 border-t border-current/10">
                  <div className="divide-y divide-current/10">
                    {emergencyFund && (
                      <div className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold truncate">
                          Dana Darurat {emergencyFund.accountName ? `(${emergencyFund.accountName})` : ''} • {emergencyFund.persentase}%
                        </span>
                        <span className="font-mono font-extrabold tabular-nums shrink-0">
                          {displayMoney(emergencyFund.current)}
                        </span>
                      </div>
                    )}
                    {assets.map((asset) => (
                      <div
                        key={asset.nama}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <BankLogo name={asset.nama} size="sm" />
                          <span className="font-bold truncate">{asset.nama}</span>
                        </div>
                        <span className="font-mono font-extrabold tabular-nums shrink-0">
                          {displayMoney(asset.nilaiAkhirBulan)}
                        </span>
                      </div>
                    ))}
                  </div>
                  {onNavigate && (
                    <div className="flex items-center justify-between pt-2 border-t border-current/10">
                      <button
                        onClick={() => onNavigate('portfolio')}
                        className="text-[11px] font-bold text-[#1d4ed8] dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Detail Portofolio
                      </button>
                      <button
                        onClick={() => onNavigate('investing')}
                        className="text-[11px] font-bold text-[#047857] dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Jurnal Trading →
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Accordion 3: Mutasi Terakhir */}
            <div>
              <button
                onClick={() => setOpenAccordion(openAccordion === 'recent' ? null : 'recent')}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-current/[0.02]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Wallet className="w-3.5 h-3.5 text-[#d97706] shrink-0" />
                  <span className="text-xs font-extrabold truncate">
                    Mutasi Terakhir ({recentTxs.length})
                  </span>
                </div>
                {openAccordion === 'recent' ? (
                  <ChevronUp className="w-3.5 h-3.5 opacity-60 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
                )}
              </button>

              {openAccordion === 'recent' && (
                <div className="px-4 pb-3 pt-0.5 space-y-2 border-t border-current/10">
                  {recentTxs.length === 0 ? (
                    <p className="text-xs opacity-65 py-2 text-center">Belum ada transaksi tercatat.</p>
                  ) : (
                    <div className="divide-y divide-current/10">
                      {recentTxs.map((tx) => {
                        const isInflow = tx.tipe === 'Income' || tx.tipe === 'Transfer Masuk';
                        return (
                          <div
                            key={tx.id}
                            className="py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {getCategoryIcon(tx.kategori)}
                              <div className="min-w-0">
                                <p className="font-bold truncate">
                                  {tx.tipe === 'Transfer Keluar'
                                    ? tx.kategori && tx.kategori !== 'Transfer Internal'
                                      ? `Transfer Out (${tx.kategori})`
                                      : 'Transfer Out'
                                    : tx.tipe === 'Transfer Masuk'
                                    ? tx.kategori && tx.kategori !== 'Transfer Internal'
                                      ? `Transfer In (${tx.kategori})`
                                      : 'Transfer In'
                                    : tx.kategori}{' '}
                                  <span className="font-medium opacity-75">· {tx.akun}</span>
                                </p>
                                <p className="text-[11px] opacity-60 truncate">
                                  {tx.catatan || tx.tipe}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`font-mono font-extrabold tabular-nums shrink-0 ${
                                isInflow
                                  ? 'text-[#047857] dark:text-emerald-400'
                                  : 'text-[#be123c] dark:text-rose-400'
                              }`}
                            >
                              {isInflow ? '+' : '-'}
                              {displayMoney(tx.jumlah)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {onNavigate && (
                    <button
                      onClick={() => onNavigate('cashflow')}
                      className="w-full pt-2 text-[11px] font-bold text-[#1d4ed8] dark:text-blue-400 hover:underline text-right cursor-pointer border-t border-current/10"
                    >
                      Semua Mutasi →
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Unified Monthly Report Modal */}
      <UnifiedMonthlyReportModal
        isOpen={isReportPreviewOpen}
        onClose={() => setIsReportPreviewOpen(false)}
        currentSheetName={currentMonthSheet}
        totalAset={totalAset}
        totalIncome={totalPemasukan}
        totalExpense={totalPengeluaran}
        sisaSaldoIncome={sisaSaldoIncome}
        cashStandbyDanaDarurat={cashStandbyDanaDarurat}
        totalInvestment={totalInvestment}
        budgets={budgets}
        accounts={accounts}
        transactions={transactions}
        assets={assets}
        history={history}
        emergencyFund={emergencyFund}
      />
    </div>
  );
};
