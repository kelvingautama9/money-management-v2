import React, { useState, useMemo } from 'react';
import {
  GlassSettings,
  BudgetCategory,
  AccountBalance,
  Transaction,
  InvestmentAsset,
  InvestmentHistory,
  EmergencyFund,
  ActivePage
} from '../types';
import { formatRupiah } from '../lib/sheetsApi';
import { triggerHaptic } from '../lib/haptics';
import { UnifiedMonthlyReportModal } from './UnifiedMonthlyReportModal';
import { RingkasanLineChart } from './RingkasanLineChart';
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Eye,
  EyeOff,
  PlusCircle,
  PieChart,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Building2,
  Zap,
  Coffee,
  Heart,
  Car,
  TrendingUp,
  LineChart,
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
    return transactions
      .filter((t) => t.tipe === 'Expense' || t.tipe === 'Income')
      .slice(0, 6);
  }, [transactions]);

  return (
    <div className="space-y-3.5 w-full max-w-full min-w-0">
      {/* 1. MINIMALIST SYMMETRICAL KPI STRIP (4 EQUAL CARDS, NO VERBOSE TEXTBOOK CAPTIONS) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 items-stretch">
        {/* KPI 1: Emergency Runway */}
        <div className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-65 truncate">
              Runway Darurat
            </span>
            <ShieldCheck className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />
          </div>
          <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
            <span className="text-base sm:text-lg font-black font-mono tabular-nums leading-none">
              {wealthRatios.runwayMonths} <span className="text-xs font-bold opacity-75">Bln</span>
            </span>
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border leading-tight ${
                wealthRatios.runwayMonths >= 6
                  ? isDark
                    ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                    : 'bg-[#d1fae5] border-[#6ee7b7] text-[#065f46]'
                  : isDark
                  ? 'bg-amber-950/60 border-amber-700 text-amber-300'
                  : 'bg-[#fef3c7] border-[#fcd34d] text-[#92400e]'
              }`}
            >
              {wealthRatios.runwayMonths >= 6 ? 'Optimal' : wealthRatios.runwayMonths >= 3 ? 'Aman' : '<3 Bln'}
            </span>
          </div>
        </div>

        {/* KPI 2: Savings Rate */}
        <div className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-65 truncate">
              Rasio Tabungan
            </span>
            <TrendingUp className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-blue-400 shrink-0" />
          </div>
          <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
            <span className="text-base sm:text-lg font-black font-mono tabular-nums leading-none">
              {wealthRatios.savingsRate}%
            </span>
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border leading-tight ${
                wealthRatios.savingsRate >= 20
                  ? isDark
                    ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                    : 'bg-[#d1fae5] border-[#6ee7b7] text-[#065f46]'
                  : isDark
                  ? 'bg-rose-950/60 border-rose-800 text-rose-300'
                  : 'bg-[#ffe4e6] border-[#fda4af] text-[#9f1239]'
              }`}
            >
              {wealthRatios.savingsRate >= 30 ? 'Sehat' : wealthRatios.savingsRate >= 15 ? 'Stabil' : 'Ketat'}
            </span>
          </div>
        </div>

        {/* KPI 3: Daily Burn & Quota */}
        <div className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-65 truncate">
              Burn Rate Harian
            </span>
            <Flame className="w-3.5 h-3.5 text-[#be123c] dark:text-rose-400 shrink-0" />
          </div>
          <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
            <span className="text-sm sm:text-base font-black font-mono tabular-nums leading-none truncate">
              {hideBalance ? '••••••' : `${formatRupiah(wealthRatios.dailyBurn)}`}
            </span>
            <span
              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border leading-tight shrink-0 ${
                wealthRatios.budgetUsedPct <= 85
                  ? isDark
                    ? 'bg-blue-950/60 border-blue-800 text-blue-300'
                    : 'bg-[#dbeafe] border-[#93c5fd] text-[#1e40af]'
                  : isDark
                  ? 'bg-rose-950/60 border-rose-800 text-rose-300'
                  : 'bg-[#ffe4e6] border-[#fda4af] text-[#9f1239]'
              }`}
            >
              {wealthRatios.budgetUsedPct}% kuota
            </span>
          </div>
        </div>

        {/* KPI 4: Asset Allocation Split */}
        <div className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-65 truncate">
              Alokasi Investasi
            </span>
            <Scale className="w-3.5 h-3.5 text-[#b45309] dark:text-amber-400 shrink-0" />
          </div>
          <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
            <span className="text-base sm:text-lg font-black font-mono tabular-nums leading-none">
              {wealthRatios.investedPct}%
            </span>
            <span
              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border leading-tight ${
                isDark
                  ? 'bg-[#1a2130] border-[#2e3a4f] text-slate-300'
                  : 'bg-[#faf7f2] border-[#e6dfd1] text-stone-700'
              }`}
            >
              {wealthRatios.liquidPct}% Kas
            </span>
          </div>
        </div>
      </div>

      {/* 2. 2-COLUMN WORKBENCH (LEFT 7 COLS: CHART & BUDGETS | RIGHT 5 COLS: SYMMETRICAL NET WORTH & ACCORDIONS) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {/* LEFT COLUMN (7 COLS): Net Worth Line Chart & Budget Envelopes */}
        <div className="lg:col-span-7 space-y-3.5 min-w-0">
          {/* Collapsible Net Worth Multi-Month Line Chart */}
          <div className={`rounded-xl border overflow-hidden ${cardSurface}`}>
            <div className="px-3.5 py-2.5 border-b border-current/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <LineChart className="w-3.5 h-3.5 text-[#1d4ed8] shrink-0" />
                <h2 className="text-xs font-extrabold uppercase tracking-wider truncate">
                  Grafik Kekayaan & Arus Kas
                </h2>
              </div>
              <button
                onClick={() => setShowLineChart(!showLineChart)}
                className={`px-2 py-1 rounded-md border text-[10px] font-bold flex items-center gap-1 transition cursor-pointer shrink-0 ${subSurface}`}
              >
                <span>{showLineChart ? 'Tutup' : 'Buka'}</span>
                {showLineChart ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>

            {showLineChart && (
              <div className="p-3 sm:p-4">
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
            )}
          </div>

          {/* Compact Symmetrical Budget Allocation Card */}
          <div className={`p-3.5 sm:p-4 rounded-xl border space-y-3 ${cardSurface}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <PieChart className="w-3.5 h-3.5 text-[#1d4ed8] shrink-0" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider truncate">
                  Pos Anggaran ({budgets.length})
                </h3>
              </div>
              {onNavigate && (
                <button
                  onClick={() => onNavigate('budgeting')}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer shrink-0 ${subSurface}`}
                >
                  <span>Kelola</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              )}
            </div>

            {budgets.length === 0 ? (
              <div className={`p-4 rounded-lg border text-center text-xs opacity-75 ${subSurface}`}>
                Belum ada pos anggaran terdeteksi pada bulan {currentMonthSheet}.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {budgets.slice(0, 6).map((b) => {
                  const capacity = b.totalSaldo > 0 ? b.totalSaldo : b.budgeting || b.targetBulanan || 0;
                  const spent = b.actualSpend || 0;
                  const remaining = b.sisa !== undefined ? b.sisa : capacity - spent;
                  const pct = capacity > 0 ? Math.min(100, Math.round((spent / capacity) * 100)) : 0;
                  const isOver = remaining < 0 || pct >= 95;

                  return (
                    <div key={b.id} className={`p-2.5 rounded-lg border flex flex-col justify-between gap-1.5 ${subSurface}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate">{b.nama}</span>
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                            isOver
                              ? isDark
                                ? 'bg-rose-950/60 border-rose-800 text-rose-300'
                                : 'bg-[#ffe4e6] border-[#fda4af] text-[#9f1239]'
                              : isDark
                              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                              : 'bg-[#d1fae5] border-[#6ee7b7] text-[#065f46]'
                          }`}
                        >
                          {pct}%
                        </span>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-current/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isOver ? 'bg-[#be123c]' : pct > 75 ? 'bg-[#d97706]' : 'bg-[#047857]'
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
        </div>

        {/* RIGHT COLUMN (5 COLS STICKY): Symmetrical Net Worth Card & Clean Accordions */}
        <div className="lg:col-span-5 lg:sticky lg:top-16 space-y-3.5 min-w-0">
          {/* Primary Net Worth & Cashflow Card */}
          <div className={`p-3.5 sm:p-4 rounded-xl border space-y-3 ${cardSurface}`}>
            {/* Header & Quick Utilities */}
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
                  className={`px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${subSurface}`}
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
                    className={`p-1.5 rounded-lg border transition cursor-pointer ${subSurface}`}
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
                  className={`p-1.5 rounded-lg border transition cursor-pointer ${subSurface}`}
                  title={hideBalance ? 'Tampilkan Saldo' : 'Sembunyikan Saldo'}
                >
                  {hideBalance ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Hero Balance */}
            <div className="flex items-baseline justify-between gap-2 flex-wrap">
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight font-mono tabular-nums">
                {displayMoney(totalAset)}
              </h2>
              {momGrowth && (
                <span
                  className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                    momGrowth.diff >= 0
                      ? isDark
                        ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                        : 'bg-[#d1fae5] border-[#6ee7b7] text-[#065f46]'
                      : isDark
                      ? 'bg-rose-950/60 border-rose-800 text-rose-300'
                      : 'bg-[#ffe4e6] border-[#fda4af] text-[#9f1239]'
                  }`}
                >
                  <ArrowUpRight className="w-3 h-3" />
                  {momGrowth.pct >= 0 ? `+${momGrowth.pct}%` : `${momGrowth.pct}%`} MoM
                </span>
              )}
            </div>

            {/* 100% SYMMETRICAL 2x2 GRID: Kas & Darurat, Investasi, Pemasukan, Pengeluaran */}
            <div className="grid grid-cols-2 gap-2.5 items-stretch">
              {/* Box 1: Kas Cair & Darurat */}
              <div
                onClick={() => onNavigate?.('accounts')}
                className={`p-2.5 rounded-lg border flex flex-col justify-between gap-1 cursor-pointer transition hover:border-blue-500/40 ${subSurface}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase opacity-65 truncate">
                    Kas & Darurat
                  </span>
                  <span className="text-[10px] font-mono font-bold opacity-60 shrink-0">
                    {wealthRatios.liquidPct}%
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-black font-mono tabular-nums truncate">
                  {displayMoney(cashStandbyDanaDarurat)}
                </p>
              </div>

              {/* Box 2: Portofolio Investasi */}
              <div
                onClick={() => onNavigate?.('portfolio')}
                className={`p-2.5 rounded-lg border flex flex-col justify-between gap-1 cursor-pointer transition hover:border-blue-500/40 ${subSurface}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase opacity-65 truncate">
                    Investasi
                  </span>
                  <span className="text-[10px] font-mono font-bold text-[#1d4ed8] dark:text-blue-400 shrink-0">
                    {wealthRatios.investedPct}%
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-black font-mono tabular-nums text-[#1d4ed8] dark:text-blue-400 truncate">
                  {displayMoney(totalInvestment)}
                </p>
              </div>

              {/* Box 3: Pemasukan */}
              <div
                onClick={() => onNavigate?.('cashflow')}
                className={`p-2.5 rounded-lg border flex flex-col justify-between gap-1 cursor-pointer transition hover:border-emerald-500/40 ${subSurface}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase opacity-65 truncate">
                    Pemasukan
                  </span>
                  <span className="text-[10px] font-mono font-bold text-[#047857] dark:text-emerald-400 shrink-0">
                    +{saveRatio}%
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-black font-mono tabular-nums text-[#047857] dark:text-emerald-400 truncate">
                  {displayMoney(totalPemasukan)}
                </p>
              </div>

              {/* Box 4: Pengeluaran */}
              <div
                onClick={() => onNavigate?.('cashflow')}
                className={`p-2.5 rounded-lg border flex flex-col justify-between gap-1 cursor-pointer transition hover:border-rose-500/40 ${subSurface}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase opacity-65 truncate">
                    Pengeluaran
                  </span>
                  <span className="text-[10px] font-mono font-bold text-[#be123c] dark:text-rose-400 shrink-0">
                    {spendRatio}%
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-black font-mono tabular-nums text-[#be123c] dark:text-rose-400 truncate">
                  {displayMoney(totalPengeluaran)}
                </p>
              </div>
            </div>

            {/* Net Free Cashflow Line */}
            <div className="pt-2 border-t border-current/10 flex items-center justify-between gap-2 text-xs">
              <span className="font-bold opacity-75 truncate">Sisa Kas Bersih (Free Cashflow)</span>
              <span
                className={`font-mono font-black tabular-nums shrink-0 ${
                  sisaSaldoIncome >= 0
                    ? 'text-[#047857] dark:text-emerald-400'
                    : 'text-[#be123c] dark:text-rose-400'
                }`}
              >
                {displayMoney(sisaSaldoIncome)}
              </span>
            </div>
          </div>

          {/* SYMMETRICAL ACCORDIONS: Accounts, Assets & Recent Mutations */}
          <div className={`rounded-xl border divide-y divide-current/10 overflow-hidden ${cardSurface}`}>
            {/* Accordion 1: Saldo Rekening & Dompet */}
            <div>
              <button
                onClick={() => setOpenAccordion(openAccordion === 'accounts' ? null : 'accounts')}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-current/[0.02]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Landmark className="w-3.5 h-3.5 text-[#1d4ed8] shrink-0" />
                  <span className="text-xs font-extrabold truncate">
                    Saldo Rekening ({accounts.length})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-mono font-bold tabular-nums opacity-75">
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
                <div className="px-3.5 pb-3 pt-1 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
                    {accounts.map((acc) => (
                      <div
                        key={acc.nama}
                        className={`h-9 px-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs ${subSurface}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Building2 className="w-3.5 h-3.5 opacity-60 shrink-0" />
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
                      className="w-full pt-0.5 text-[11px] font-bold text-[#1d4ed8] dark:text-blue-400 hover:underline text-right cursor-pointer"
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
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-current/[0.02]"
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
                <div className="px-3.5 pb-3 pt-1 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
                    {emergencyFund && (
                      <div
                        className={`h-9 px-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs ${subSurface}`}
                      >
                        <span className="font-bold truncate">
                          Dana Darurat ({emergencyFund.persentase}%)
                        </span>
                        <span className="font-mono font-extrabold tabular-nums shrink-0">
                          {displayMoney(emergencyFund.current)}
                        </span>
                      </div>
                    )}
                    {assets.map((asset) => (
                      <div
                        key={asset.nama}
                        className={`h-9 px-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs ${subSurface}`}
                      >
                        <span className="font-bold truncate">{asset.nama}</span>
                        <span className="font-mono font-extrabold tabular-nums shrink-0">
                          {displayMoney(asset.nilaiAkhirBulan)}
                        </span>
                      </div>
                    ))}
                  </div>
                  {onNavigate && (
                    <div className="flex items-center justify-between pt-0.5">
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
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-current/[0.02]"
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
                <div className="px-3.5 pb-3 pt-1 space-y-1.5">
                  {recentTxs.length === 0 ? (
                    <p className="text-xs opacity-65 py-2 text-center">Belum ada transaksi tercatat.</p>
                  ) : (
                    recentTxs.map((tx) => (
                      <div
                        key={tx.id}
                        className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs ${subSurface}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {getCategoryIcon(tx.kategori)}
                          <div className="min-w-0">
                            <p className="font-bold truncate">{tx.catatan || tx.kategori}</p>
                            <p className="text-[10px] opacity-65 truncate">
                              {tx.kategori} • {tx.akun}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`font-mono font-extrabold tabular-nums shrink-0 ${
                            tx.tipe === 'Income'
                              ? 'text-[#047857] dark:text-emerald-400'
                              : 'text-[#be123c] dark:text-rose-400'
                          }`}
                        >
                          {tx.tipe === 'Income' ? '+' : '-'}
                          {displayMoney(tx.jumlah)}
                        </span>
                      </div>
                    ))
                  )}
                  {onNavigate && (
                    <button
                      onClick={() => onNavigate('cashflow')}
                      className="w-full pt-0.5 text-[11px] font-bold text-[#1d4ed8] dark:text-blue-400 hover:underline text-right cursor-pointer"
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
