import React, { useState, useMemo } from 'react';
import { GlassContainer } from './GlassContainer';
import { GlassSettings, InvestmentAsset, InvestmentHistory, Transaction, BudgetCategory, AccountBalance, EmergencyFund } from '../types';
import { formatRupiah } from '../lib/sheetsApi';
import { triggerHaptic } from '../lib/haptics';
import { getMonthlyInvestmentMetrics } from '../lib/investmentUtils';
import { parseMonthTab } from '../lib/dateUtils';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import {
  TrendingUp,
  Coins,
  DollarSign,
  LineChart,
  Award,
  Sparkles,
  Plus,
  Pencil,
  Trash2,
  X,
  Check,
  Building2,
  Activity,
  Calculator,
  FileDown,
  Printer,
  ShieldCheck,
  ChevronRight,
  PieChart as PieChartIcon,
  RefreshCw,
  FileSpreadsheet,
  AlertCircle
} from 'lucide-react';
import { UnifiedMonthlyReportModal } from './UnifiedMonthlyReportModal';
import { ConfirmationModal } from './ConfirmationModal';

interface InvestmentPortfolioProps {
  assets: InvestmentAsset[];
  history: InvestmentHistory[];
  settings: GlassSettings;
  totalProfit2026?: number;
  currentSheetName?: string;
  cashStandby?: number;
  transactions?: Transaction[];
  totalAset?: number;
  totalIncome?: number;
  totalExpense?: number;
  sisaSaldoIncome?: number;
  budgets?: BudgetCategory[];
  accounts?: AccountBalance[];
  emergencyFund?: EmergencyFund;
  sheetConnected?: boolean;
  spreadsheetTitle?: string;
  currentSpreadsheetId?: string;
  tabTitle?: string;
  isSyncing?: boolean;
  lastSynced?: Date | null;
  onRefresh?: () => void;
  onAutoDiscoverProject?: () => void;
  onConnectSpreadsheet?: (idOrUrl: string) => void;
  onAddAsset?: (asset: InvestmentAsset) => Promise<void> | void;
  onEditAsset?: (oldName: string, asset: InvestmentAsset) => Promise<void> | void;
  onDeleteAsset?: (name: string) => Promise<void> | void;
  onOpenSmartAnalysis?: () => void;
  onOpenCalculator?: () => void;
}

export const InvestmentPortfolio: React.FC<InvestmentPortfolioProps> = ({
  assets,
  history,
  settings,
  totalProfit2026 = 1148790,
  currentSheetName = 'September',
  cashStandby = 0,
  transactions = [],
  totalAset,
  totalIncome,
  totalExpense,
  sisaSaldoIncome,
  budgets = [],
  accounts = [],
  emergencyFund,
  sheetConnected = false,
  spreadsheetTitle = 'INVESTMENT',
  currentSpreadsheetId = '',
  tabTitle = 'INVESTMENT',
  isSyncing = false,
  lastSynced = null,
  onRefresh,
  onAutoDiscoverProject,
  onConnectSpreadsheet,
  onAddAsset,
  onEditAsset,
  onDeleteAsset,
  onOpenSmartAnalysis,
  onOpenCalculator
}) => {
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [inputSheetId, setInputSheetId] = useState('');
  const [showChangeSheet, setShowChangeSheet] = useState(false);

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<InvestmentAsset | null>(null);
  const [deletingAssetName, setDeletingAssetName] = useState<string | null>(null);
  const [isAssetSaving, setIsAssetSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  // Form states
  const [formName, setFormName] = useState('');
  const [formValue, setFormValue] = useState('');
  const [formDeposit, setFormDeposit] = useState('');
  const [formColor, setFormColor] = useState('#38bdf8');

  const isDark = settings.themeMode === 'dark';
  const isLight = !isDark;

  const hasSheetData = sheetConnected || history.length > 0 || assets.length > 0;

  // Dynamic month-synchronized investment metrics (handles DCA, closing returns, and broker balances)
  const monthlyMetrics = useMemo(() => {
    if (!hasSheetData) {
      return {
        assets: [],
        totalCurrentInvestment: 0,
        totalDCA: 0,
        isPendingValuation: false,
        isClosed: false,
        pureProfit: 0,
        purePnl: 0,
        prevNetWorth: 0
      };
    }
    return getMonthlyInvestmentMetrics(currentSheetName, assets, history, transactions);
  }, [hasSheetData, currentSheetName, assets, history, transactions]);

  const activeAssets = monthlyMetrics.assets;
  const totalCurrentInvestment = monthlyMetrics.totalCurrentInvestment;
  const totalDCA = monthlyMetrics.totalDCA;
  const isPendingValuation = monthlyMetrics.isPendingValuation;
  const isClosed = monthlyMetrics.isClosed;
  const pureProfit = monthlyMetrics.pureProfit;
  const purePnl = monthlyMetrics.purePnl;
  const prevNetWorth = monthlyMetrics.prevNetWorth;
  const [selectedHistoryYear, setSelectedHistoryYear] = useState<'all' | number>('all');

  const availableHistoryYears = useMemo(() => {
    const yrs = new Set<number>();
    history.forEach((h) => {
      const p = parseMonthTab(h.bulan);
      if (p.isValidMonth) yrs.add(p.year);
    });
    return Array.from(yrs).sort((a, b) => a - b);
  }, [history]);

  const filteredHistory = useMemo(() => {
    if (selectedHistoryYear === 'all') return history;
    const subset = history.filter((h) => parseMonthTab(h.bulan).year === selectedHistoryYear);
    return subset.length > 0 ? subset : history;
  }, [history, selectedHistoryYear]);

  const periodLabel = useMemo(() => {
    if (selectedHistoryYear !== 'all') return String(selectedHistoryYear);
    if (availableHistoryYears.length > 1) {
      return `${availableHistoryYears[0]}–${availableHistoryYears[availableHistoryYears.length - 1]}`;
    }
    return String(availableHistoryYears[0] || parseMonthTab(currentSheetName).year || 2026);
  }, [selectedHistoryYear, availableHistoryYears, currentSheetName]);

  const displayProfit2026 = useMemo(() => {
    if (!hasSheetData) return 0;
    if (selectedHistoryYear === 'all') return totalProfit2026;
    return filteredHistory
      .filter((h) => !h.bulan.toLowerCase().includes('est') && h.netProfitMoM !== undefined)
      .reduce((sum, h) => sum + (h.netProfitMoM || 0), 0);
  }, [hasSheetData, selectedHistoryYear, totalProfit2026, filteredHistory]);

  const pieData = useMemo(() => {
    if (!hasSheetData) return [];
    return activeAssets.map((a) => ({
      name: a.nama,
      value: a.nilaiAkhirBulan,
      color: a.warna
    }));
  }, [hasSheetData, activeAssets]);

  const chartData = useMemo(() => {
    if (!hasSheetData) return [];
    const currParsed = parseMonthTab(currentSheetName);
    const spansMultipleYears = availableHistoryYears.length > 1 && selectedHistoryYear === 'all';
    return filteredHistory.map((h) => {
      const hParsed = parseMonthTab(h.bulan);
      const isSelectedMonth =
        hParsed.isValidMonth && currParsed.isValidMonth
          ? hParsed.sortKey === currParsed.sortKey
          : h.bulan.toLowerCase() === currentSheetName.toLowerCase();
      const isPending = !h.isClosed && (h.netProfitMoM || 0) === 0;
      const resolvedNetWorth =
        h.totalNetWorth > 0
          ? h.totalNetWorth
          : isSelectedMonth && totalCurrentInvestment > 0
          ? totalCurrentInvestment
          : 0;
      const resolvedProfit =
        (h.netProfitMoM || 0) !== 0 || h.isClosed
          ? h.netProfitMoM
          : isSelectedMonth && !isPendingValuation
          ? pureProfit
          : 0;
      const resolvedPnl =
        (h.pnlPercent || 0) !== 0 || h.isClosed
          ? h.pnlPercent
          : isSelectedMonth && !isPendingValuation
          ? purePnl
          : 0;
      const shortLabel = hParsed.isValidMonth
        ? spansMultipleYears && hParsed.year !== availableHistoryYears[0]
          ? hParsed.shortWithYear
          : filteredHistory.length > 6
          ? hParsed.shortLabel
          : hParsed.monthLabel
        : h.bulan.slice(0, 3);
      return {
        bulan: h.bulan,
        shortBulan: shortLabel,
        netWorth: resolvedNetWorth,
        profit: resolvedProfit,
        pnl: resolvedPnl,
        isPending
      };
    });
  }, [
    hasSheetData,
    filteredHistory,
    availableHistoryYears,
    selectedHistoryYear,
    currentSheetName,
    totalCurrentInvestment,
    isPendingValuation,
    pureProfit,
    purePnl
  ]);

  const getAssetIcon = (nama: string) => {
    const n = nama.toLowerCase();
    if (n.includes('pluang') || n.includes('saham') || n.includes('reksadana'))
      return <TrendingUp className="w-4 h-4 text-sky-400" />;
    if (n.includes('valas') || n.includes('usd') || n.includes('bca'))
      return <DollarSign className="w-4 h-4 text-emerald-400" />;
    if (n.includes('usdt') || n.includes('binance') || n.includes('kripto'))
      return <Coins className="w-4 h-4 text-amber-400" />;
    return <Building2 className="w-4 h-4 text-purple-400" />;
  };

  const handleOpenAdd = () => {
    triggerHaptic('light');
    setModalError(null);
    setFormName('');
    setFormValue('');
    setFormDeposit('0');
    setFormColor('#38bdf8');
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (asset: InvestmentAsset) => {
    triggerHaptic('light');
    setModalError(null);
    setEditingAsset(asset);
    setFormName(asset.nama);
    setFormValue(asset.nilaiAkhirBulan.toString());
    setFormDeposit(asset.depositWd.toString());
    setFormColor(asset.warna || '#38bdf8');
  };

  const handleSaveAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const cleanName = formName.trim();
    const cleanVal = parseFloat(formValue.replace(/[^0-9.-]/g, '')) || 0;
    const cleanDep = parseFloat(formDeposit.replace(/[^0-9.-]/g, '')) || 0;
    if (!cleanName) {
      setModalError('Masukkan nama aset atau broker.');
      return;
    }

    const newAsset: InvestmentAsset = {
      nama: cleanName,
      nilaiAkhirBulan: cleanVal,
      depositWd: cleanDep,
      alokasiPercent: 0,
      warna: formColor
    };

    try {
      setIsAssetSaving(true);
      await onAddAsset?.(newAsset);
      triggerHaptic('success');
      setIsAddModalOpen(false);
    } catch (err: any) {
      triggerHaptic('error');
      setModalError(err?.message || 'Gagal menyimpan aset baru ke Google Sheets.');
    } finally {
      setIsAssetSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAsset) return;
    setModalError(null);
    const cleanName = formName.trim();
    const cleanVal = parseFloat(formValue.replace(/[^0-9.-]/g, '')) || 0;
    const cleanDep = parseFloat(formDeposit.replace(/[^0-9.-]/g, '')) || 0;
    if (!cleanName) {
      setModalError('Masukkan nama aset atau broker.');
      return;
    }

    const updatedAsset: InvestmentAsset = {
      ...editingAsset,
      nama: cleanName,
      nilaiAkhirBulan: cleanVal,
      depositWd: cleanDep,
      warna: formColor
    };

    try {
      setIsAssetSaving(true);
      await onEditAsset?.(editingAsset.nama, updatedAsset);
      triggerHaptic('success');
      setEditingAsset(null);
    } catch (err: any) {
      triggerHaptic('error');
      setModalError(err?.message || 'Gagal memperbarui aset di Google Sheets.');
    } finally {
      setIsAssetSaving(false);
    }
  };

  const handleDelete = (name: string) => {
    triggerHaptic('light');
    setPageError(null);
    setDeletingAssetName(name);
  };

  const handleConfirmDeleteAsset = async () => {
    if (!deletingAssetName) return;
    try {
      setIsAssetSaving(true);
      setPageError(null);
      await onDeleteAsset?.(deletingAssetName);
      triggerHaptic('warning');
      setDeletingAssetName(null);
      setEditingAsset(null);
    } catch (err: any) {
      triggerHaptic('error');
      setDeletingAssetName(null);
      setPageError(err?.message || 'Gagal menghapus aset dari Google Sheets.');
    } finally {
      setIsAssetSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {pageError && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{pageError}</span>
          </div>
          <button onClick={() => setPageError(null)} className="font-bold opacity-75 hover:opacity-100 cursor-pointer">
            Tutup
          </button>
        </div>
      )}
      <GlassContainer settings={settings} className="p-5 sm:p-6">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-white/10">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            Portofolio Investasi
          </h3>

          {/* Action Buttons: Compact iOS Frosted Glass PDF Button + Add Broker */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              id="btn-export-pdf-invest-portfolio"
              type="button"
              onClick={() => {
                triggerHaptic('medium');
                setIsAuditModalOpen(true);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs backdrop-blur-xl border transition-all active:scale-95 cursor-pointer ${
                isDark
                  ? 'bg-gradient-to-b from-white/15 to-white/[0.05] hover:from-white/20 hover:to-white/10 border-white/15 text-white shadow-[0_4px_12px_-2px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.2)]'
                  : 'bg-gradient-to-b from-white/85 to-slate-100/65 hover:from-white hover:to-slate-100/85 border-slate-200/90 text-slate-800 shadow-[0_4px_12px_-2px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.95)]'
              }`}
              title="Ekspor Laporan PDF"
            >
              <FileDown className="w-3.5 h-3.5 opacity-80" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={handleOpenAdd}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs transition-all active:scale-95 cursor-pointer shadow-xs"
              title="Tambah Portofolio Broker / Wallet Baru"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Broker</span>
            </button>
          </div>
        </div>

        {/* Total Valuasi Portofolio (Containerless Hero Section with Floating PnL vs Initial Invested Capital) */}
        <div className="py-5 mb-5 border-b border-slate-200 dark:border-white/10">
          <div className="space-y-2">
            <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Valuasi • {currentSheetName}
            </span>
            <span className="text-3xl sm:text-[42px] leading-tight font-extrabold text-slate-900 dark:text-white tracking-tight tabular-nums block">
              {formatRupiah(totalCurrentInvestment)}
            </span>

            {totalDCA > 0 && (
              <div className="pt-0.5 inline-grid grid-cols-[auto_auto_1fr] items-baseline gap-x-2 gap-y-1 text-xs sm:text-sm tabular-nums">
                {(() => {
                  const floatingDiff = totalCurrentInvestment - totalDCA;
                  const floatingPct = Number(((floatingDiff / totalDCA) * 100).toFixed(2));
                  const isPositive = floatingDiff >= 0;
                  const absFormatted = Math.abs(Math.round(floatingDiff)).toLocaleString('id-ID');
                  return (
                    <>
                      <span className="font-semibold text-slate-500 dark:text-slate-400">Floating</span>
                      <span className="font-semibold text-slate-500 dark:text-slate-400">:</span>
                      <span
                        className={`font-mono font-bold ${
                          isPositive
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        Rp {isPositive ? `+${absFormatted}` : `-${absFormatted}`} (
                        {isPositive ? `+${floatingPct}%` : `${floatingPct}%`})
                      </span>
                    </>
                  );
                })()}
                <span className="font-semibold text-slate-500 dark:text-slate-400">Modal</span>
                <span className="font-semibold text-slate-500 dark:text-slate-400">:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  Rp {Math.round(totalDCA).toLocaleString('id-ID')}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Compact Broker & Asset Cards (Optimized 2-column mobile grid) */}
        <div className="space-y-2.5 mb-6">
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-200">Aset Investasi</span>
          </div>

          {activeAssets.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
              {activeAssets.map((asset) => {
                const allocationPct = totalCurrentInvestment > 0
                  ? ((asset.nilaiAkhirBulan / totalCurrentInvestment) * 100).toFixed(1)
                  : '0';
                const initialCapital = Number(asset.depositWd) || 0;
                const assetFloatingDiff = initialCapital > 0 ? asset.nilaiAkhirBulan - initialCapital : 0;
                const assetFloatingPct =
                  initialCapital > 0 ? Number(((assetFloatingDiff / initialCapital) * 100).toFixed(2)) : 0;
                const isAssetProfit = assetFloatingDiff >= 0;

                return (
                  <div
                    key={asset.nama}
                    className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-slate-100/90 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 relative group hover:border-slate-400 dark:hover:border-white/20 transition-all flex flex-col justify-between"
                  >
                    <div className="flex items-start justify-between gap-1 mb-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div className="shrink-0 scale-90 sm:scale-100">
                          {getAssetIcon(asset.nama)}
                        </div>
                        <span className="text-[11px] sm:text-xs font-bold text-slate-900 dark:text-white truncate" title={asset.nama}>
                          {asset.nama}
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => handleOpenEdit(asset)}
                          className="p-1 rounded-md bg-slate-200 dark:bg-white/5 hover:bg-slate-300 dark:hover:bg-white/15 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
                          title="Edit Aset / Broker"
                        >
                          <Pencil className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                        </button>
                        <button
                          onClick={() => handleDelete(asset.nama)}
                          className="p-1 rounded-md bg-slate-200 dark:bg-white/5 hover:bg-red-500/20 text-slate-600 dark:text-slate-400 hover:text-red-500 transition"
                          title="Hapus Aset / Broker"
                        >
                          <Trash2 className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="my-1 space-y-0.5">
                      <span className="text-xs sm:text-base font-bold text-slate-900 dark:text-white font-mono block tracking-tight tabular-nums truncate">
                        {formatRupiah(asset.nilaiAkhirBulan)}
                      </span>
                      {initialCapital > 0 && (
                        <span
                          className={`text-[10px] sm:text-[11px] font-mono font-bold block tabular-nums truncate ${
                            isAssetProfit
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isAssetProfit ? `+${formatRupiah(assetFloatingDiff)}` : formatRupiah(assetFloatingDiff)} (
                          {isAssetProfit ? `+${assetFloatingPct}%` : `${assetFloatingPct}%`})
                        </span>
                      )}
                    </div>

                    <div className="pt-1.5 border-t border-slate-200 dark:border-white/5 space-y-0.5 text-[10px]">
                      {initialCapital > 0 && (
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-slate-500 dark:text-slate-400">Modal</span>
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums truncate">
                            {formatRupiah(initialCapital)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-slate-500 dark:text-slate-400">Porsi</span>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                          {allocationPct}%
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-6 rounded-2xl bg-slate-100/90 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 text-center space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {sheetConnected
                  ? `Belum ada broker atau aset terdaftar untuk periode ${currentSheetName}.`
                  : 'Google Sheet portofolio belum terhubung.'}
              </p>
              {sheetConnected && (
                <button
                  onClick={handleOpenAdd}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-md transition active:scale-95 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 text-white" />
                  <span>Tambah Broker Pertama</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Combined Analytics: Tren Pertumbuhan Portofolio & Alokasi Aset (Containerless, Symmetrical & Spacious) */}
        <div className="mt-6 pt-6 border-t border-slate-200 dark:border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Tren Pertumbuhan Portofolio (7 cols on lg, Containerless & Centered) */}
          <div className="lg:col-span-7 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3 mb-4 pb-2.5 border-b border-slate-200/80 dark:border-white/10 flex-wrap">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-200 block">
                    Tren Pertumbuhan Portofolio ({periodLabel})
                  </span>
                  {availableHistoryYears.length > 1 && (
                    <div className="inline-flex items-center p-0.5 rounded-lg border border-slate-200/90 dark:border-white/15 bg-slate-100/80 dark:bg-white/5">
                      <button
                        type="button"
                        onClick={() => setSelectedHistoryYear('all')}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md transition cursor-pointer ${
                          selectedHistoryYear === 'all'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Semua
                      </button>
                      {availableHistoryYears.map((yr) => (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => setSelectedHistoryYear(yr)}
                          className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded-md transition cursor-pointer ${
                            selectedHistoryYear === yr
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {yr}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Pertumbuhan (MoM)
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[9px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500 block">
                  Realized ({periodLabel})
                </span>
                <span className="text-xs font-mono font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {formatRupiah(displayProfit2026)}
                </span>
              </div>
            </div>

            <div className="h-60 sm:h-64 w-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="netWorthGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="shortBulan"
                    interval={0}
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1', strokeOpacity: 0.4 }}
                  />
                  <YAxis
                    width={42}
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1', strokeOpacity: 0.4 }}
                    tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`}
                    domain={['dataMin - 1000000', 'dataMax + 1000000']}
                  />
                  <Tooltip
                    wrapperStyle={{ pointerEvents: 'none', zIndex: 20 }}
                    cursor={{
                      stroke: isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.22)',
                      strokeDasharray: '3 3'
                    }}
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload as any;
                        return (
                          <div
                            className={`px-3 py-2.5 rounded-xl border backdrop-blur-md text-xs shadow-lg ${
                              isDark
                                ? 'bg-[#131822]/92 border-white/15 text-slate-100 shadow-[0_12px_28px_-6px_rgba(0,0,0,0.65)]'
                                : 'bg-white/94 border-slate-200/95 text-slate-900 shadow-[0_10px_26px_-6px_rgba(15,23,42,0.16)]'
                            }`}
                          >
                            <p className={`font-extrabold mb-1 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              {data.bulan}
                            </p>
                            <p className={`font-mono tabular-nums ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Net Worth: </span>
                              <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                {formatRupiah(data.netWorth)}
                              </span>
                            </p>
                            {data.isPending ? (
                              <p className={`font-medium mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                MoM Profit: Rp 0 (Bulan Berjalan)
                              </p>
                            ) : (
                              <p className="font-mono tabular-nums mt-0.5">
                                <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>MoM Profit: </span>
                                <span
                                  className={`font-bold ${
                                    data.profit >= 0
                                      ? isDark
                                        ? 'text-emerald-400'
                                        : 'text-emerald-600'
                                      : isDark
                                      ? 'text-rose-400'
                                      : 'text-rose-600'
                                  }`}
                                >
                                  {data.profit >= 0 ? `+${formatRupiah(data.profit)}` : formatRupiah(data.profit)} (
                                  {data.pnl >= 0 ? `+${data.pnl}%` : `${data.pnl}%`})
                                </span>
                              </p>
                            )}
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="netWorth"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#netWorthGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Right: Alokasi Portofolio (5 cols on lg, Containerless) */}
          <div className="lg:col-span-5 flex flex-col justify-between pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-200 dark:border-white/10">
            <div className="flex items-start justify-between gap-3 mb-4 pb-2.5 border-b border-slate-200/80 dark:border-white/10">
              <div>
                <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-200 block">
                  Alokasi Aset
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Alokasi Aset Investasi
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[9px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500 block">
                  Total
                </span>
                <span className="text-xs font-mono font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {formatRupiah(totalCurrentInvestment)}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center justify-around gap-4 py-1">
              <div className="h-44 w-44 shrink-0 relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={70}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} stroke="rgba(0,0,0,0.2)" strokeWidth={1.5} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[9px] text-slate-400 uppercase font-semibold">Portofolio</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white font-mono">100%</span>
                </div>
              </div>

              {/* Legend Breakdown */}
              <div className="space-y-2.5 w-full min-w-0">
                {activeAssets.map((asset) => {
                  const allocPct = totalCurrentInvestment > 0
                    ? ((asset.nilaiAkhirBulan / totalCurrentInvestment) * 100).toFixed(1)
                    : '0';
                  return (
                    <div key={asset.nama} className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: asset.warna }} />
                        <span className="text-slate-700 dark:text-slate-300 font-medium truncate text-xs" title={asset.nama}>
                          {asset.nama}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-200">
                          {formatRupiah(asset.nilaiAkhirBulan)}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 w-11 text-right">
                          {allocPct}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </GlassContainer>

      {/* Containerless Full-Width Section: Performa investasi Bulanan (Google Sheet H31:S45, Cols I..S) */}
      {hasSheetData && history.length > 0 && (
        <section className="pt-2 space-y-4">
          <div className="flex items-end justify-between gap-4 px-1 pb-3 border-b border-slate-300/80 dark:border-white/15">
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
                Performa investasi Bulanan
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                history closing bulanan
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block">
                Total Profit ({periodLabel})
              </span>
              <span
                className={`text-sm sm:text-base font-mono font-extrabold tabular-nums ${
                  displayProfit2026 >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {displayProfit2026 >= 0 ? `+${formatRupiah(displayProfit2026)}` : formatRupiah(displayProfit2026)}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <table className="w-full min-w-[780px] table-fixed text-left border-collapse font-mono tabular-nums">
              <colgroup>
                <col className="w-[12%]" />
                <col className="w-[14.5%]" />
                <col className="w-[14.5%]" />
                <col className="w-[14.5%]" />
                <col className="w-[14.5%]" />
                <col className="w-[15%]" />
                <col className="w-[15%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-slate-300/80 dark:border-white/15 text-[11px] font-sans uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-1 pr-3 font-extrabold text-left whitespace-nowrap">Bulan</th>
                  <th className="py-2.5 px-3 font-extrabold text-right whitespace-nowrap">Pluang</th>
                  <th className="py-2.5 px-3 font-extrabold text-right whitespace-nowrap">USD-Valas BCA</th>
                  <th className="py-2.5 px-3 font-extrabold text-right whitespace-nowrap">BTC-Binance</th>
                  <th className="py-2.5 px-3 font-extrabold text-right whitespace-nowrap">Stockbit</th>
                  <th className="py-2.5 px-3 font-extrabold text-right whitespace-nowrap">Net Worth</th>
                  <th className="py-2.5 pl-3 pr-1 font-extrabold text-right whitespace-nowrap">Profit (MoM)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-white/10 text-xs">
                {filteredHistory.map((h) => {
                  const renderFlow = (flow?: number) => {
                    if (!flow) {
                      return (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 block mt-0.5">
                          Rp 0
                        </span>
                      );
                    }
                    const isPos = flow > 0;
                    return (
                      <span
                        className={`text-[11px] font-bold block mt-0.5 ${
                          isPos
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isPos ? `+${formatRupiah(flow)}` : `-${formatRupiah(Math.abs(flow))}`}
                      </span>
                    );
                  };

                  const profitPos = (h.netProfitMoM || 0) >= 0;

                  return (
                    <tr
                      key={h.bulan}
                      className="hover:bg-slate-200/40 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3 pl-1 pr-3 font-sans font-bold text-xs sm:text-[13px] text-slate-900 dark:text-white whitespace-nowrap align-middle">
                        {h.bulan}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap align-middle">
                        <span className="font-bold text-slate-900 dark:text-slate-100 block">
                          {formatRupiah(h.pluang || 0)}
                        </span>
                        {renderFlow(h.pluangDepositWd)}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap align-middle">
                        <span className="font-bold text-slate-900 dark:text-slate-100 block">
                          {formatRupiah(h.valasBca || 0)}
                        </span>
                        {renderFlow(h.valasBcaDepositWd)}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap align-middle">
                        <span className="font-bold text-slate-900 dark:text-slate-100 block">
                          {formatRupiah(h.usdtBinance || 0)}
                        </span>
                        {renderFlow(h.usdtBinanceDepositWd)}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap align-middle">
                        <span className="font-bold text-slate-900 dark:text-slate-100 block">
                          {formatRupiah(h.stockbit || 0)}
                        </span>
                        {renderFlow(h.stockbitDepositWd)}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap align-middle">
                        <span className="font-extrabold text-slate-900 dark:text-white block">
                          {formatRupiah(h.totalNetWorth || 0)}
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-1 text-right whitespace-nowrap align-middle">
                        <span
                          className={`font-bold block ${
                            h.netProfitMoM === 0
                              ? 'text-slate-500 dark:text-slate-400'
                              : profitPos
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {h.netProfitMoM > 0
                            ? `+${formatRupiah(h.netProfitMoM)}`
                            : h.netProfitMoM < 0
                            ? `-${formatRupiah(Math.abs(h.netProfitMoM))}`
                            : 'Rp 0'}
                        </span>
                        <span
                          className={`text-[11px] font-semibold block mt-0.5 ${
                            h.pnlPercent === 0
                              ? 'text-slate-400 dark:text-slate-500'
                              : h.pnlPercent > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {h.pnlPercent > 0 ? `+${h.pnlPercent}%` : `${h.pnlPercent || 0}%`}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add Asset Modal (Frosted Glass Minimalism) */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-[9999] w-screen h-[100dvh] flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-md animate-in fade-in duration-150"
          onClick={() => !isAssetSaving && setIsAddModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-5 relative backdrop-blur-2xl transition-all ${
              isDark
                ? 'bg-[#131822]/85 border-white/15 text-[#f8fafc] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)]'
                : 'bg-white/85 border-white/70 text-slate-900 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.18)]'
            }`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-current/10">
              <h4 className="text-sm sm:text-base font-bold tracking-tight">
                Tambah Portofolio / Broker Baru
              </h4>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-current/10 opacity-65 hover:opacity-100 transition cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAdd} className="mt-4 space-y-3.5 text-xs">
              {modalError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="block mb-1 font-bold text-[11px] opacity-75">
                  Nama Broker / Aset
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Contoh: Bibit (Reksadana), Stockbit, Emas"
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-medium"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Nilai Akhir Bulan (Rp)
                  </label>
                  <input
                    type="number"
                    value={formValue}
                    onChange={(e) => setFormValue(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                    required
                  />
                </div>

                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Deposit / WD Bulan Ini (Rp)
                  </label>
                  <input
                    type="number"
                    value={formDeposit}
                    onChange={(e) => setFormDeposit(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-1 font-bold text-[11px] opacity-75">
                  Warna Label Grafik
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="color"
                    value={formColor}
                    onChange={(e) => setFormColor(e.target.value)}
                    className="w-9 h-7 rounded-lg border border-current/20 bg-transparent cursor-pointer"
                  />
                  <span className="font-mono text-[11px] opacity-70">{formColor}</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3.5 border-t border-current/10">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-current/15 text-xs font-bold hover:bg-current/5 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isAssetSaving}
                  className="px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  {isAssetSaving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Asset Modal (Frosted Glass Minimalism) */}
      {editingAsset && (
        <div
          className="fixed inset-0 z-[9999] w-screen h-[100dvh] flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-md animate-in fade-in duration-150"
          onClick={() => !isAssetSaving && setEditingAsset(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-5 relative backdrop-blur-2xl transition-all ${
              isDark
                ? 'bg-[#131822]/85 border-white/15 text-[#f8fafc] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)]'
                : 'bg-white/85 border-white/70 text-slate-900 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.18)]'
            }`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-current/10">
              <h4 className="text-sm sm:text-base font-bold tracking-tight">
                Edit Aset / Broker ({editingAsset.nama})
              </h4>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-current/10 opacity-65 hover:opacity-100 transition cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5 text-xs">
              {modalError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="block mb-1 font-bold text-[11px] opacity-75">
                  Nama Broker / Aset
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-medium"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Nilai Akhir Bulan (Rp)
                  </label>
                  <input
                    type="number"
                    value={formValue}
                    onChange={(e) => setFormValue(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                    required
                  />
                </div>

                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Deposit / WD Bulan Ini (Rp)
                  </label>
                  <input
                    type="number"
                    value={formDeposit}
                    onChange={(e) => setFormDeposit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-1 font-bold text-[11px] opacity-75">
                  Warna Label Grafik
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="color"
                    value={formColor}
                    onChange={(e) => setFormColor(e.target.value)}
                    className="w-9 h-7 rounded-lg border border-current/20 bg-transparent cursor-pointer"
                  />
                  <span className="font-mono text-[11px] opacity-70">{formColor}</span>
                </div>
              </div>

              <div className="flex justify-between items-center pt-3.5 border-t border-current/10">
                <button
                  type="button"
                  onClick={() => handleDelete(editingAsset.nama)}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  Hapus Aset
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingAsset(null)}
                    className="px-4 py-2 rounded-xl border border-current/15 text-xs font-bold hover:bg-current/5 transition cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isAssetSaving}
                    className="px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
                  >
                    {isAssetSaving ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Asset Confirmation Modal */}
      {deletingAssetName && (
        <ConfirmationModal
          isOpen={Boolean(deletingAssetName)}
          title="Hapus Aset Portofolio"
          message={`Yakin ingin menghapus aset "${deletingAssetName}" dari portofolio dan Google Sheets?`}
          confirmLabel={isAssetSaving ? 'Menghapus...' : 'Hapus'}
          cancelLabel="Batal"
          variant="danger"
          settings={settings}
          onConfirm={handleConfirmDeleteAsset}
          onCancel={() => !isAssetSaving && setDeletingAssetName(null)}
        />
      )}

      {/* Buka Kalkulator Simulasi (iOS Semi-Gradient Transparent Frosted Glass Button) */}
      {onOpenCalculator && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic('medium');
            onOpenCalculator();
          }}
          className={`w-full py-3.5 px-5 rounded-2xl backdrop-blur-2xl border flex items-center justify-between gap-3 transition-all active:scale-[0.99] cursor-pointer ${
            isDark
              ? 'bg-gradient-to-r from-white/[0.12] via-white/[0.07] to-white/[0.04] hover:from-white/[0.16] hover:to-white/[0.08] border-white/15 text-white shadow-[0_8px_24px_-6px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]'
              : 'bg-gradient-to-r from-white/80 via-white/60 to-slate-100/70 hover:from-white/95 hover:to-white/80 border-white/80 text-slate-900 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.95)]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Calculator className="w-4 h-4 opacity-75 shrink-0" />
            <span className="text-xs sm:text-sm font-bold tracking-tight">
              Buka Kalkulator Simulasi
            </span>
          </div>
          <ChevronRight className="w-4 h-4 opacity-60 shrink-0" />
        </button>
      )}

      {/* Unified 1-Page Monthly Report Modal (Ekspor PDF & Cetak) */}
      <UnifiedMonthlyReportModal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        currentSheetName={currentSheetName}
        totalAset={totalAset ?? (activeAssets.reduce((s, a) => s + (a.nilaiAkhirBulan || 0), 0) + cashStandby)}
        totalIncome={totalIncome ?? 0}
        totalExpense={totalExpense ?? 0}
        sisaSaldoIncome={sisaSaldoIncome ?? 0}
        cashStandbyDanaDarurat={cashStandby}
        totalInvestment={activeAssets.reduce((s, a) => s + (a.nilaiAkhirBulan || 0), 0)}
        transactions={transactions}
        budgets={budgets}
        accounts={accounts}
        assets={activeAssets}
        history={history}
        emergencyFund={emergencyFund}
        settings={settings}
      />
    </div>
  );
};
