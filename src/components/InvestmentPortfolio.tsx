import React, { useState, useMemo } from 'react';
import { GlassContainer } from './GlassContainer';
import { GlassSettings, InvestmentAsset, InvestmentHistory, Transaction, BudgetCategory, AccountBalance, EmergencyFund } from '../types';
import { formatRupiah } from '../lib/sheetsApi';
import { triggerHaptic } from '../lib/haptics';
import { getMonthlyInvestmentMetrics } from '../lib/investmentUtils';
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

  // Dynamic month-synchronized investment metrics (handles DCA, closing returns, and broker balances)
  const monthlyMetrics = useMemo(() => {
    if (!sheetConnected) {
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
  }, [sheetConnected, currentSheetName, assets, history, transactions]);

  const activeAssets = monthlyMetrics.assets;
  const totalCurrentInvestment = monthlyMetrics.totalCurrentInvestment;
  const totalDCA = monthlyMetrics.totalDCA;
  const isPendingValuation = monthlyMetrics.isPendingValuation;
  const isClosed = monthlyMetrics.isClosed;
  const pureProfit = monthlyMetrics.pureProfit;
  const purePnl = monthlyMetrics.purePnl;
  const prevNetWorth = monthlyMetrics.prevNetWorth;
  const displayProfit2026 = sheetConnected ? totalProfit2026 : 0;

  const pieData = useMemo(() => {
    if (!sheetConnected) return [];
    return activeAssets.map((a) => ({
      name: a.nama,
      value: a.nilaiAkhirBulan,
      color: a.warna
    }));
  }, [sheetConnected, activeAssets]);

  const chartData = useMemo(() => {
    if (!sheetConnected) return [];
    return history.map((h, i) => {
      const isSelectedMonth =
        h.bulan.toLowerCase().replace(/[^a-z]/g, '') === currentSheetName.toLowerCase().replace(/[^a-z]/g, '') ||
        currentSheetName.toLowerCase().includes(h.bulan.toLowerCase().replace(/[^a-z]/g, ''));
      const isPending = !h.isClosed && h.bulan.toLowerCase().includes('september');
      return {
        bulan: h.bulan,
        netWorth: isSelectedMonth ? totalCurrentInvestment : h.totalNetWorth,
        profit: isSelectedMonth ? (isPendingValuation ? 0 : pureProfit) : h.netProfitMoM,
        pnl: isSelectedMonth ? (isPendingValuation ? 0 : purePnl) : h.pnlPercent,
        isPending
      };
    });
  }, [sheetConnected, history, currentSheetName, totalCurrentInvestment, isPendingValuation, pureProfit, purePnl]);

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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center">
                <LineChart className="w-4 h-4 text-slate-200" />
              </div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Portofolio Multi-Aset & Rekap PnL
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Monitoring performa investasi, alokasi broker, dan valuasi aset
            </p>
          </div>

          {/* Action Buttons: Ekspor Laporan Bulanan (PDF) + Add Broker (Focused on Real Active Assets) */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Single Consolidated Action Button: Ekspor Laporan Bulanan (PDF) */}
            <button
              id="btn-export-pdf-invest-portfolio"
              onClick={() => {
                triggerHaptic('medium');
                setIsAuditModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-sm border border-slate-700 transition-all active:scale-95 cursor-pointer"
              title="Ekspor Laporan Bulanan (PDF) Portofolio & Keuangan"
            >
              <FileDown className="w-3.5 h-3.5 text-slate-300" />
              <span>Ekspor Laporan (PDF)</span>
            </button>

            {/* Add Asset / Broker Button */}
            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xs transition-all active:scale-95 cursor-pointer"
              title="Tambah Portofolio Broker / Wallet Baru"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-400" />
              <span>Tambah Broker</span>
            </button>
          </div>
        </div>

        {/* Google Sheets Sync Bar */}
        {sheetConnected ? (
          <div className="mt-4 p-3 rounded-xl bg-slate-100/90 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
              <span className="text-slate-600 dark:text-slate-300 truncate">
                File: <strong className="text-slate-900 dark:text-white font-medium">{spreadsheetTitle || 'INVESTMENT'}</strong> • Tab: <strong className="text-slate-900 dark:text-white font-medium">{tabTitle || 'INVESTMENT'}</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
              <button
                onClick={() => onRefresh && onRefresh()}
                disabled={isSyncing}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 text-xs font-medium transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Sinkron...' : 'Sync'}</span>
              </button>
              <button
                onClick={() => setShowChangeSheet(!showChangeSheet)}
                className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 text-xs font-medium transition cursor-pointer"
              >
                {showChangeSheet ? 'Tutup' : 'Ganti File'}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 p-3.5 rounded-xl bg-slate-100/90 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              <span className="text-slate-700 dark:text-slate-300 font-medium">
                Google Sheet Portofolio belum terhubung
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Link / ID Google Sheet..."
                value={inputSheetId}
                onChange={(e) => setInputSheetId(e.target.value)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 focus:outline-none w-48 font-mono"
              />
              <button
                onClick={() => {
                  if (inputSheetId.trim() && onConnectSpreadsheet) {
                    onConnectSpreadsheet(inputSheetId.trim());
                    setInputSheetId('');
                  }
                }}
                className="px-3 py-1 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold transition cursor-pointer shrink-0"
              >
                Hubungkan
              </button>
              {onAutoDiscoverProject && (
                <button
                  onClick={() => onAutoDiscoverProject()}
                  disabled={isSyncing}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-300 text-xs font-medium hover:bg-slate-200 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                >
                  Cari File
                </button>
              )}
            </div>
          </div>
        )}

        {/* Change Sheet Collapsible Dropdown */}
        {showChangeSheet && (
          <div className="mt-2 p-3 rounded-xl bg-slate-100/90 dark:bg-slate-900/90 border border-slate-200 dark:border-white/15 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 text-xs">
            <input
              type="text"
              placeholder="Tempel ID atau Link Google Spreadsheet baru..."
              value={inputSheetId}
              onChange={(e) => setInputSheetId(e.target.value)}
              className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 focus:outline-none font-mono"
            />
            <button
              onClick={() => {
                if (inputSheetId.trim() && onConnectSpreadsheet) {
                  onConnectSpreadsheet(inputSheetId.trim());
                  setInputSheetId('');
                  setShowChangeSheet(false);
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold text-xs transition cursor-pointer"
            >
              Simpan & Hubungkan
            </button>
          </div>
        )}

        {/* Total Valuasi Portofolio Hero Banner */}
        <div className="my-5 p-4 sm:p-5 rounded-2xl bg-slate-100/90 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                Valuasi Portofolio • {currentSheetName}
              </span>
              <div className="flex flex-wrap items-baseline gap-2 sm:gap-3">
                <span className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
                  {formatRupiah(totalCurrentInvestment)}
                </span>
                {totalDCA > 0 && (
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    +{formatRupiah(totalDCA)} DCA
                  </span>
                )}
                {pureProfit !== 0 && (
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                    pureProfit >= 0
                      ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                      : 'text-rose-600 dark:text-rose-400 bg-rose-500/10'
                  }`}>
                    {pureProfit >= 0 ? `+${formatRupiah(pureProfit)}` : formatRupiah(pureProfit)} ({purePnl >= 0 ? `+${purePnl}%` : `${purePnl}%`}) Return
                  </span>
                )}
              </div>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400">
              <span>{activeAssets.length} Broker Aktif</span>
            </div>
          </div>
        </div>

        {/* Compact Broker & Asset Cards (Optimized 2-column mobile grid) */}
        <div className="space-y-2 mb-6">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-900 dark:text-slate-300">Daftar Broker & Aset Investasi ({currentSheetName})</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">Alokasi Total: 100%</span>
          </div>

          {activeAssets.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
              {activeAssets.map((asset) => {
                const allocationPct = totalCurrentInvestment > 0
                  ? ((asset.nilaiAkhirBulan / totalCurrentInvestment) * 100).toFixed(1)
                  : '0';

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

                    <div className="my-1">
                      <span className="text-xs sm:text-base font-bold text-slate-900 dark:text-white font-mono block tracking-tight truncate">
                        {formatRupiah(asset.nilaiAkhirBulan)}
                      </span>
                    </div>

                    <div className="pt-1.5 border-t border-slate-200 dark:border-white/5 flex items-center justify-between text-[10px]">
                      <span className="text-slate-500 dark:text-slate-400">Porsi</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {allocationPct}%
                      </span>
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

        {/* Combined Analytics: Tren Net Worth & Alokasi Portofolio in 1 Single View */}
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Tren Net Worth (7 cols on lg) */}
          <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-slate-100/90 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 flex flex-col justify-between">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <LineChart className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-200">
                    Tren Pertumbuhan Portofolio (2026)
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Pertumbuhan nilai valuasi bersih historis MoM
                </p>
              </div>
              <div className="flex items-center gap-1 text-[11px] text-slate-700 dark:text-slate-300 bg-slate-200/80 dark:bg-white/10 px-2.5 py-0.5 rounded-lg border border-slate-300 dark:border-white/10 shrink-0">
                <span>Realized YTD: <strong>{formatRupiah(displayProfit2026)}</strong></span>
              </div>
            </div>

            <div className="h-60 sm:h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="netWorthGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#475569" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#475569" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="bulan" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`}
                    domain={['dataMin - 1000000', 'dataMax + 1000000']}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload as any;
                        return (
                          <div className="p-3 rounded-xl bg-slate-900/95 border border-white/20 backdrop-blur-md text-xs shadow-xl text-white">
                            <p className="font-bold mb-1">{data.bulan}</p>
                            <p className="text-slate-300 font-mono">Net Worth: {formatRupiah(data.netWorth)}</p>
                            {data.isPending ? (
                              <p className="text-slate-400 font-medium mt-0.5">
                                MoM Profit: Rp 0 (Bulan Berjalan)
                              </p>
                            ) : (
                              <p className={`font-mono mt-0.5 ${data.profit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                MoM Profit: {data.profit >= 0 ? `+${formatRupiah(data.profit)}` : formatRupiah(data.profit)} ({data.pnl >= 0 ? `+${data.pnl}%` : `${data.pnl}%`})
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
                    stroke="#38bdf8"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#netWorthGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Right: Alokasi Portofolio (5 cols on lg) */}
          <div className="lg:col-span-5 p-4 sm:p-5 rounded-2xl bg-slate-100/90 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <PieChartIcon className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-200">
                    Alokasi Aset • {currentSheetName}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Porsi instrumen & broker aktif
                </p>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-white/10 text-slate-800 dark:text-slate-300 border border-slate-300 dark:border-white/15">
                Total: {formatRupiah(totalCurrentInvestment)}
              </span>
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
                        <Cell key={`cell-${index}`} fill={entry.color} stroke="rgba(0,0,0,0.4)" strokeWidth={2} />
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
                        <span className="w-2.5 h-2.5 rounded-md shrink-0" style={{ backgroundColor: asset.warna }} />
                        <span className="text-slate-700 dark:text-slate-300 font-medium truncate text-[11px]" title={asset.nama}>
                          {asset.nama}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[11px] font-semibold text-slate-900 dark:text-slate-200">
                          {formatRupiah(asset.nilaiAkhirBulan)}
                        </span>
                        <span className="text-[10px] font-bold text-sky-400 bg-sky-500/10 px-1 py-0.2 rounded border border-sky-500/20">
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

      {/* Add Asset Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl bg-[#0e1224] border border-white/20 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-400" />
                Tambah Portofolio / Broker Baru
              </h4>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAdd} className="space-y-3.5 text-xs">
              {modalError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="text-slate-300 block mb-1 font-medium">Nama Broker / Aset:</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Contoh: Bibit (Reksadana) / Stockbit / Emas"
                  className="w-full p-2.5 rounded-xl bg-white/5 border border-white/15 text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-medium">Nilai Akhir Bulan (Rp):</label>
                <input
                  type="number"
                  value={formValue}
                  onChange={(e) => setFormValue(e.target.value)}
                  placeholder="0"
                  className="w-full p-2.5 rounded-xl bg-white/5 border border-white/15 text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-medium">Deposit / WD Bulan Ini (Rp):</label>
                <input
                  type="number"
                  value={formDeposit}
                  onChange={(e) => setFormDeposit(e.target.value)}
                  placeholder="0"
                  className="w-full p-2.5 rounded-xl bg-white/5 border border-white/15 text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-medium">Warna Label Grafik:</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={formColor}
                    onChange={(e) => setFormColor(e.target.value)}
                    className="w-10 h-8 rounded bg-transparent cursor-pointer"
                  />
                  <span className="text-slate-400 font-mono text-[11px]">{formColor}</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isAssetSaving}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-xs shadow-md transition active:scale-95 disabled:opacity-50"
                >
                  {isAssetSaving ? 'Menyimpan ke Sheet...' : 'Simpan Aset Baru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Asset Modal */}
      {editingAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl bg-[#0e1224] border border-white/20 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Pencil className="w-4 h-4 text-sky-400" />
                Edit Aset / Broker ({editingAsset.nama})
              </h4>
              <button
                onClick={() => setEditingAsset(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5 text-xs">
              {modalError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="text-slate-300 block mb-1 font-medium">Nama Broker / Aset:</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-white/5 border border-white/15 text-white focus:border-sky-400 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-medium">Nilai Akhir Bulan (Rp):</label>
                <input
                  type="number"
                  value={formValue}
                  onChange={(e) => setFormValue(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-white/5 border border-white/15 text-white focus:border-sky-400 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-medium">Deposit / WD Bulan Ini (Rp):</label>
                <input
                  type="number"
                  value={formDeposit}
                  onChange={(e) => setFormDeposit(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-white/5 border border-white/15 text-white focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-medium">Warna Label Grafik:</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={formColor}
                    onChange={(e) => setFormColor(e.target.value)}
                    className="w-10 h-8 rounded bg-transparent cursor-pointer"
                  />
                  <span className="text-slate-400 font-mono text-[11px]">{formColor}</span>
                </div>
              </div>

              <div className="flex justify-between items-center pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => handleDelete(editingAsset.nama)}
                  className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs transition"
                >
                  Hapus Aset
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingAsset(null)}
                    className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isAssetSaving}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition active:scale-95 disabled:opacity-50"
                  >
                    {isAssetSaving ? 'Menyimpan...' : 'Perbarui Aset'}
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

      {/* Secondary Drawer / Card: Simulasi Jangka Panjang (Kalkulator Pensiun & FIRE) */}
      {onOpenCalculator && (
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-100/90 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-white/10 border border-slate-300 dark:border-white/15 flex items-center justify-center text-slate-800 dark:text-slate-200 shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-slate-900 dark:text-white text-sm block">
                Simulasi Jangka Panjang (Kalkulator Pensiun & FIRE)
              </span>
              <p className="text-slate-600 dark:text-slate-400 text-xs mt-0.5">
                Proyeksikan akumulasi aset pensiun dan target kebebasan finansial jangka panjang (10–25 tahun).
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              triggerHaptic('medium');
              onOpenCalculator();
            }}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white/10 dark:hover:bg-white/20 border border-slate-700 dark:border-white/15 text-white font-bold flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer shrink-0"
          >
            <span>Buka Kalkulator Simulasi</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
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
