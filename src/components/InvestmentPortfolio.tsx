import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { GlassContainer } from './GlassContainer';
import {
  GlassSettings,
  InvestmentAsset,
  InvestmentHistory,
  PortfolioLogData,
  Transaction,
  BudgetCategory,
  AccountBalance,
  EmergencyFund
} from '../types';
import { formatRupiah } from '../lib/sheetsApi';
import { triggerHaptic } from '../lib/haptics';
import { FormattedNumberInput } from './ui/FormattedNumberInput';
import {
  getMonthlyInvestmentMetrics,
  computePortfolioAnalytics,
  getHistorySortKey,
  getHistoryNetDeposit
} from '../lib/investmentUtils';
import { MONTH_FULL_NAMES, parseMonthTab } from '../lib/dateUtils';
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
  ChevronDown,
  PieChart as PieChartIcon,
  RefreshCw,
  FileSpreadsheet,
  AlertCircle
} from 'lucide-react';
import { UnifiedMonthlyReportModal } from './UnifiedMonthlyReportModal';
import { ConfirmationModal } from './ConfirmationModal';
import { FrostedGlassSelect } from './ui/FrostedGlassSelect';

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
  portfolioLog?: PortfolioLogData | null;
  onSaveClosing?: (payload: {
    sheetRow: number | null;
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
  }) => Promise<void> | void;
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
  portfolioLog,
  onSaveClosing,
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
  const [showPerformanceTable, setShowPerformanceTable] = useState<boolean>(false);

  // Closing Log Modal state (Formula-safe input into PORTOFOLIO LOG C:J)
  const [isClosingModalOpen, setIsClosingModalOpen] = useState(false);
  const [closingYear, setClosingYear] = useState<number>(2026);
  const [closingMonth, setClosingMonth] = useState<number>(12);
  const [closingPluang, setClosingPluang] = useState('');
  const [closingPluangFlow, setClosingPluangFlow] = useState('');
  const [closingValas, setClosingValas] = useState('');
  const [closingValasFlow, setClosingValasFlow] = useState('');
  const [closingBinance, setClosingBinance] = useState('');
  const [closingBinanceFlow, setClosingBinanceFlow] = useState('');
  const [closingStockbit, setClosingStockbit] = useState('');
  const [closingStockbitFlow, setClosingStockbitFlow] = useState('');
  const [isClosingSaving, setIsClosingSaving] = useState(false);
  const [closingError, setClosingError] = useState<string | null>(null);

  const availableHistoryYears = useMemo(() => {
    const yrs = new Set<number>();
    history.forEach((h) => {
      const yr = h.year || parseMonthTab(h.bulan, 2026).year;
      if (yr >= 2020 && yr <= 2100) yrs.add(yr);
    });
    const activeParsed = parseMonthTab(currentSheetName, 2026);
    if (activeParsed.isValidMonth) {
      yrs.add(activeParsed.year);
    }
    return Array.from(yrs).sort((a, b) => a - b);
  }, [history, currentSheetName]);

  // All selectable years for Closing Modal (includes pre-created PORTOFOLIO LOG slot years like 2026, 2027, 2028)
  const closingModalYears = useMemo(() => {
    const yrs = new Set<number>(availableHistoryYears);
    (portfolioLog?.allSlots || []).forEach((s) => yrs.add(s.year));
    if (yrs.size === 0) {
      yrs.add(2026);
      yrs.add(2027);
    }
    return Array.from(yrs).sort((a, b) => a - b);
  }, [availableHistoryYears, portfolioLog]);

  useEffect(() => {
    if (
      selectedHistoryYear !== 'all' &&
      availableHistoryYears.length > 0 &&
      !availableHistoryYears.includes(selectedHistoryYear)
    ) {
      setSelectedHistoryYear('all');
    }
  }, [availableHistoryYears, selectedHistoryYear]);

  const analytics = useMemo(
    () =>
      computePortfolioAnalytics(
        history,
        selectedHistoryYear,
        currentSheetName,
        portfolioLog?.allSlots || []
      ),
    [history, selectedHistoryYear, currentSheetName, portfolioLog]
  );

  const filteredHistory = analytics.filteredHistory;

  const periodLabel = useMemo(() => {
    if (selectedHistoryYear !== 'all') return String(selectedHistoryYear);
    const dataYears = Array.from(
      new Set(history.map((h) => h.year || parseMonthTab(h.bulan, 2026).year))
    ).sort((a, b) => a - b);
    if (dataYears.length > 1) {
      return `${dataYears[0]}–${dataYears[dataYears.length - 1]}`;
    }
    return String(dataYears[0] || availableHistoryYears[0] || parseMonthTab(currentSheetName).year || 2026);
  }, [selectedHistoryYear, history, availableHistoryYears, currentSheetName]);

  const displayProfit2026 = useMemo(() => {
    if (!hasSheetData) return 0;
    if (filteredHistory.length > 0) return analytics.totalProfit;
    return selectedHistoryYear === 'all' ? totalProfit2026 : 0;
  }, [hasSheetData, filteredHistory.length, analytics.totalProfit, selectedHistoryYear, totalProfit2026]);

  const brokerColLabels = useMemo(() => {
    const raw = portfolioLog?.brokerHeaders || [];
    const shorten = (s: string | undefined, fallback: string) => {
      if (!s) return fallback;
      const lower = s.toLowerCase();
      if (lower.includes('pluang')) return 'Pluang';
      if (lower.includes('valas') || lower.includes('bca')) return 'USD-Valas BCA';
      if (lower.includes('binance') || lower.includes('btc')) return 'BTC-Binance';
      if (lower.includes('stockbit')) return 'Stockbit';
      return s.length > 16 ? s.slice(0, 16) : s;
    };
    return {
      pluang: shorten(raw[0], 'Pluang'),
      valasBca: shorten(raw[1], 'USD-Valas BCA'),
      usdtBinance: shorten(raw[2], 'BTC-Binance'),
      stockbit: shorten(raw[3], 'Stockbit'),
      full: [
        raw[0] || 'PLUANG - SAHAM US',
        raw[1] || 'USD-VALAS BCA',
        raw[2] || 'BTC/USD-BINANCE',
        raw[3] || 'STOCKBIT - SAHAM INDO'
      ]
    };
  }, [portfolioLog]);

  const populateClosingFormForPeriod = (yr: number, mo: number) => {
    const targetKey = yr * 100 + mo;
    const existing = history.find((h) => getHistorySortKey(h) === targetKey);
    if (existing) {
      setClosingPluang(existing.pluang ? String(existing.pluang) : '0');
      setClosingPluangFlow(existing.pluangDepositWd ? String(existing.pluangDepositWd) : '');
      setClosingValas(existing.valasBca ? String(existing.valasBca) : '0');
      setClosingValasFlow(existing.valasBcaDepositWd ? String(existing.valasBcaDepositWd) : '');
      setClosingBinance(existing.usdtBinance ? String(existing.usdtBinance) : '0');
      setClosingBinanceFlow(existing.usdtBinanceDepositWd ? String(existing.usdtBinanceDepositWd) : '');
      setClosingStockbit(existing.stockbit ? String(existing.stockbit) : '0');
      setClosingStockbitFlow(existing.stockbitDepositWd ? String(existing.stockbitDepositWd) : '');
    } else {
      setClosingPluang('');
      setClosingPluangFlow('');
      setClosingValas('');
      setClosingValasFlow('');
      setClosingBinance('');
      setClosingBinanceFlow('');
      setClosingStockbit('');
      setClosingStockbitFlow('');
    }
  };

  const handleOpenClosingModal = (presetYear?: number, presetMonth?: number) => {
    triggerHaptic('light');
    setClosingError(null);
    let targetYr = presetYear;
    let targetMo = presetMonth;
    if (!targetYr || !targetMo) {
      if (analytics.missingClosingGap) {
        targetYr = analytics.missingClosingGap.year;
        targetMo = analytics.missingClosingGap.month;
      } else {
        const parsed = parseMonthTab(currentSheetName, 2026);
        targetYr = parsed.isValidMonth ? parsed.year : 2027;
        targetMo = parsed.isValidMonth ? parsed.month : 1;
      }
    }
    setClosingYear(targetYr);
    setClosingMonth(targetMo);
    populateClosingFormForPeriod(targetYr, targetMo);
    setIsClosingModalOpen(true);
  };

  // Live preview inside Closing Modal (compares against prior closed month across years!)
  const closingPreview = useMemo(() => {
    const parseNum = (v: string) => {
      const n = parseFloat(v.replace(/[^0-9.-]/g, ''));
      return isNaN(n) ? 0 : n;
    };
    const pluang = parseNum(closingPluang);
    const pluangFlow = parseNum(closingPluangFlow);
    const valas = parseNum(closingValas);
    const valasFlow = parseNum(closingValasFlow);
    const binance = parseNum(closingBinance);
    const binanceFlow = parseNum(closingBinanceFlow);
    const stockbit = parseNum(closingStockbit);
    const stockbitFlow = parseNum(closingStockbitFlow);

    const netWorth = pluang + valas + binance + stockbit;
    const netDeposit = pluangFlow + valasFlow + binanceFlow + stockbitFlow;

    const targetKey = closingYear * 100 + closingMonth;
    const priorClosed = [...history]
      .filter((h) => getHistorySortKey(h) < targetKey && (Number(h.totalNetWorth) || 0) > 0)
      .sort((a, b) => getHistorySortKey(a) - getHistorySortKey(b));
    const prevRow = priorClosed.length > 0 ? priorClosed[priorClosed.length - 1] : null;
    const prevNW = prevRow?.totalNetWorth || 0;

    const estProfit = prevNW > 0 && netWorth > 0 ? netWorth - prevNW - netDeposit : 0;
    const denom = prevNW + netDeposit;
    const estPnl = prevNW > 0 && netWorth > 0 && denom > 0 ? Number(((estProfit / denom) * 100).toFixed(2)) : 0;

    const matchedSlot = (portfolioLog?.allSlots || []).find((s) => s.sortKey === targetKey);
    const existingRecord = history.find((h) => getHistorySortKey(h) === targetKey);
    const sheetRow = matchedSlot?.sheetRow || existingRecord?.sheetRow || null;

    return {
      pluang,
      pluangFlow,
      valas,
      valasFlow,
      binance,
      binanceFlow,
      stockbit,
      stockbitFlow,
      netWorth,
      netDeposit,
      prevNW,
      prevLabel: prevRow?.bulan || null,
      estProfit,
      estPnl,
      sheetRow
    };
  }, [
    closingPluang,
    closingPluangFlow,
    closingValas,
    closingValasFlow,
    closingBinance,
    closingBinanceFlow,
    closingStockbit,
    closingStockbitFlow,
    closingYear,
    closingMonth,
    history,
    portfolioLog
  ]);

  const handleSubmitClosing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveClosing) return;
    setClosingError(null);
    if (closingPreview.netWorth <= 0) {
      setClosingError('Masukkan minimal satu nilai akhir bulan broker yang lebih besar dari 0.');
      return;
    }
    try {
      setIsClosingSaving(true);
      await onSaveClosing({
        sheetRow: closingPreview.sheetRow,
        monthLabel: MONTH_FULL_NAMES[closingMonth],
        year: closingYear,
        pluang: closingPreview.pluang,
        pluangDepositWd: closingPreview.pluangFlow,
        valasBca: closingPreview.valas,
        valasBcaDepositWd: closingPreview.valasFlow,
        usdtBinance: closingPreview.binance,
        usdtBinanceDepositWd: closingPreview.binanceFlow,
        stockbit: closingPreview.stockbit,
        stockbitDepositWd: closingPreview.stockbitFlow
      });
      triggerHaptic('success');
      setIsClosingModalOpen(false);
    } catch (err: any) {
      triggerHaptic('error');
      setClosingError(err?.message || 'Gagal menyimpan data closing ke PORTOFOLIO LOG.');
    } finally {
      setIsClosingSaving(false);
    }
  };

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
    const dataYears = new Set(
      filteredHistory.map((h) => h.year || parseMonthTab(h.bulan, 2026).year)
    );
    const spansMultipleYears = dataYears.size > 1 && selectedHistoryYear === 'all';
    return filteredHistory.map((h) => {
      const hParsed = parseMonthTab(h.bulan, h.year || 2026);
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
        ? spansMultipleYears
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
        isPending,
        isBaseline: Boolean(h.isBaseline)
      };
    });
  }, [
    hasSheetData,
    filteredHistory,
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

        {/* Combined Analytics: Tren Pertumbuhan Portofolio & Alokasi Aset (Positioned right after Valuasi) */}
        <div className="pt-1 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Tren Pertumbuhan Portofolio (7 cols on lg, Containerless & Centered) */}
          <div className="lg:col-span-7 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3 mb-4 pb-2.5 border-b border-slate-200/80 dark:border-white/10 flex-wrap">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-200 block">
                    Tren Pertumbuhan Portofolio ({periodLabel})
                  </span>
                  {availableHistoryYears.length > 1 && (
                    <div className="min-w-[112px]">
                      <FrostedGlassSelect
                        value={String(selectedHistoryYear)}
                        isDark={isDark}
                        onChange={(val) => {
                          triggerHaptic('selection');
                          setSelectedHistoryYear(val === 'all' ? 'all' : Number(val));
                        }}
                        className="w-full text-[11px] font-semibold"
                      >
                        <option value="all">Semua Tahun</option>
                        {availableHistoryYears.map((yr) => (
                          <option key={yr} value={String(yr)}>
                            Tahun {yr}
                          </option>
                        ))}
                      </FrostedGlassSelect>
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
              {chartData.length > 0 ? (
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
              ) : (
                <div className="text-center px-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Belum ada data closing tercatat untuk tahun {periodLabel}.
                  </p>
                  {analytics.startingCapital > 0 && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      Saldo penutupan terakhir ({analytics.startingLabel}): {formatRupiah(analytics.startingCapital)}
                    </p>
                  )}
                </div>
              )}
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

      {/* Uncontained Spacious Section: Aset Investasi (Outside main GlassContainer for airy breathing room) */}
      <section className="pt-1 space-y-3">
        <div className="flex items-center justify-between px-1">
          <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
            Aset Investasi
          </h4>
        </div>

        {activeAssets.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-3.5">
            {activeAssets.map((asset) => {
              const allocationPct = totalCurrentInvestment > 0
                ? ((asset.nilaiAkhirBulan / totalCurrentInvestment) * 100).toFixed(1)
                : '0';
              const initialCapital = Number(asset.depositWd) || 0;
              const assetFloatingDiff = initialCapital > 0 ? asset.nilaiAkhirBulan - initialCapital : 0;
              const assetFloatingPct =
                initialCapital > 0 ? Number(((assetFloatingDiff / initialCapital) * 100).toFixed(2)) : 0;
              const isAssetProfit = assetFloatingDiff >= 0;
              const isBeige = settings.themeMode === 'beige';

              return (
                <div
                  key={asset.nama}
                  className={`p-3.5 sm:p-4 rounded-2xl border relative group transition-all flex flex-col justify-between ${
                    isDark
                      ? 'bg-[#131822] border-[#263042] hover:border-slate-500/70'
                      : isBeige
                      ? 'bg-[#fdfbf7] border-[#dfd7c6] hover:border-[#bfb49d]'
                      : 'bg-white border-slate-200/90 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5 mb-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="shrink-0">
                        {getAssetIcon(asset.nama)}
                      </div>
                      <span className="text-xs sm:text-[13px] font-extrabold text-slate-900 dark:text-white truncate" title={asset.nama}>
                        {asset.nama}
                      </span>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => handleOpenEdit(asset)}
                        className="p-1 rounded-lg hover:bg-current/10 text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                        title="Edit Aset / Broker"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => handleDelete(asset.nama)}
                        className="p-1 rounded-lg hover:bg-rose-500/15 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                        title="Hapus Aset / Broker"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <div className="my-1.5 space-y-0.5">
                    <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white font-mono block tracking-tight tabular-nums truncate">
                      {formatRupiah(asset.nilaiAkhirBulan)}
                    </span>
                    {initialCapital > 0 && (
                      <span
                        className={`text-[11px] font-mono font-bold block tabular-nums truncate ${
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

                  <div className="pt-2 mt-1 border-t border-slate-200/80 dark:border-white/10 space-y-1 text-[11px]">
                    {initialCapital > 0 && (
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-slate-500 dark:text-slate-400">Modal</span>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums truncate">
                          {formatRupiah(initialCapital)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-1.5">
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
          <div
            className={`p-6 rounded-2xl border text-center space-y-2 ${
              isDark
                ? 'bg-[#131822] border-[#263042]'
                : settings.themeMode === 'beige'
                ? 'bg-[#fdfbf7] border-[#dfd7c6]'
                : 'bg-white border-slate-200/90'
            }`}
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {sheetConnected
                ? `Belum ada broker atau aset terdaftar untuk periode ${currentSheetName}.`
                : 'Google Sheet portofolio belum terhubung.'}
            </p>
            {sheetConnected && (
              <button
                onClick={handleOpenAdd}
                className="px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 text-white" />
                <span>Tambah Broker Pertama</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Containerless Full-Width Section: Performa Investasi Bulanan (Single Source of Truth: PORTOFOLIO LOG) */}
      {hasSheetData && (history.length > 0 || Boolean(portfolioLog)) && (
        <section className="pt-2 space-y-4">
          {/* Header Row with Period Filter + Primary Action + Hide/Show Table Toggle */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
            <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight">
              Performa Investasi Bulanan
            </h4>

            <div className="flex items-center gap-2 flex-wrap">
              {availableHistoryYears.length > 0 && (
                <div className="min-w-[122px]">
                  <FrostedGlassSelect
                    value={String(selectedHistoryYear)}
                    isDark={isDark}
                    onChange={(val) => {
                      triggerHaptic('selection');
                      setSelectedHistoryYear(val === 'all' ? 'all' : Number(val));
                    }}
                    className="w-full text-xs font-semibold"
                  >
                    <option value="all">Semua Tahun</option>
                    {availableHistoryYears.map((yr) => (
                      <option key={yr} value={String(yr)}>
                        Tahun {yr}
                      </option>
                    ))}
                  </FrostedGlassSelect>
                </div>
              )}

              {onSaveClosing && (
                <button
                  type="button"
                  onClick={() => handleOpenClosingModal()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs transition active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Catat Closing</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setShowPerformanceTable((prev) => !prev);
                }}
                aria-expanded={showPerformanceTable}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition active:scale-95 whitespace-nowrap shrink-0 cursor-pointer ${
                  showPerformanceTable
                    ? isDark
                      ? 'bg-white/10 border-white/20 text-white'
                      : 'bg-slate-900 border-slate-900 text-white'
                    : isDark
                    ? 'bg-[#131822] border-[#263042] text-slate-200 hover:bg-white/5'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{showPerformanceTable ? 'Sembunyikan' : 'Lihat Tabel'}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-300 ease-out ${
                    showPerformanceTable ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Clean 3-Column Financial Summary Matrix */}
          <div
            className={`rounded-xl border overflow-hidden grid grid-cols-2 sm:grid-cols-3 gap-px ${
              isDark
                ? 'border-[#263042] bg-[#263042]'
                : settings.themeMode === 'beige'
                ? 'border-[#dfd7c6] bg-[#e8e0d0]'
                : 'border-slate-200/90 bg-slate-200/80'
            }`}
          >
            {/* 1. Total Profit */}
            <div
              className={`px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col justify-between gap-1.5 min-w-0 ${
                isDark
                  ? 'bg-[#131822]'
                  : settings.themeMode === 'beige'
                  ? 'bg-[#fdfbf7]'
                  : 'bg-white'
              }`}
            >
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                Total Profit ({periodLabel})
              </span>
              <span
                className={`text-[15px] sm:text-lg font-mono font-extrabold tabular-nums tracking-tight truncate ${
                  displayProfit2026 > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : displayProfit2026 < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {displayProfit2026 > 0
                  ? `+${formatRupiah(displayProfit2026)}`
                  : displayProfit2026 < 0
                  ? `-${formatRupiah(Math.abs(displayProfit2026))}`
                  : 'Rp 0'}
              </span>
            </div>

            {/* 2. Total Return */}
            <div
              className={`px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col justify-between gap-1.5 min-w-0 ${
                isDark
                  ? 'bg-[#131822]'
                  : settings.themeMode === 'beige'
                  ? 'bg-[#fdfbf7]'
                  : 'bg-white'
              }`}
            >
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                Total Return ({periodLabel})
              </span>
              <span
                className={`text-[15px] sm:text-lg font-mono font-extrabold tabular-nums tracking-tight truncate ${
                  analytics.twrPercent > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : analytics.twrPercent < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {analytics.twrPercent > 0 ? `+${analytics.twrPercent}%` : `${analytics.twrPercent}%`}
              </span>
            </div>

            {/* 3. Nilai Akhir Portofolio */}
            <div
              className={`col-span-2 sm:col-span-1 px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col justify-between gap-1.5 min-w-0 ${
                isDark
                  ? 'bg-[#131822]'
                  : settings.themeMode === 'beige'
                  ? 'bg-[#fdfbf7]'
                  : 'bg-white'
              }`}
            >
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                Nilai Akhir Portofolio
              </span>
              <span className="text-[15px] sm:text-lg font-mono font-extrabold tabular-nums tracking-tight text-slate-900 dark:text-white truncate">
                {formatRupiah(analytics.endingNetWorth || analytics.startingCapital)}
              </span>
            </div>
          </div>

          {/* Smooth Animated Collapsible Monthly Performance Table List */}
          <AnimatePresence initial={false}>
            {showPerformanceTable && (
              <motion.div
                key="monthly-performance-table"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div className="space-y-4 pt-1">
          {/* Monthly Performance Table or Empty State for Selected Year */}
          {filteredHistory.length > 0 ? (
            <div className="overflow-x-auto pb-1">
              <table className="w-full min-w-[780px] text-left border-collapse font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-slate-300/80 dark:border-white/15 text-[11px] font-sans uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pl-1 pr-3 font-extrabold text-left whitespace-nowrap">Bulan</th>
                    {analytics.visibleBrokers.pluang && (
                      <th className="py-2.5 px-3 font-extrabold text-right whitespace-nowrap">
                        {brokerColLabels.pluang}
                      </th>
                    )}
                    {analytics.visibleBrokers.valasBca && (
                      <th className="py-2.5 px-3 font-extrabold text-right whitespace-nowrap">
                        {brokerColLabels.valasBca}
                      </th>
                    )}
                    {analytics.visibleBrokers.usdtBinance && (
                      <th className="py-2.5 px-3 font-extrabold text-right whitespace-nowrap">
                        {brokerColLabels.usdtBinance}
                      </th>
                    )}
                    {analytics.visibleBrokers.stockbit && (
                      <th className="py-2.5 px-3 font-extrabold text-right whitespace-nowrap">
                        {brokerColLabels.stockbit}
                      </th>
                    )}
                    <th className="py-2.5 px-3 font-extrabold text-right whitespace-nowrap">Net Worth</th>
                    <th className="py-2.5 pl-3 pr-1 font-extrabold text-right whitespace-nowrap">
                      Profit (MoM)
                    </th>
                    {onSaveClosing && <th className="py-2.5 w-8" aria-label="Aksi" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/10 text-xs">
                  {filteredHistory.map((h) => {
                    const hParsed = parseMonthTab(h.bulan, h.year || 2026);
                    const rowYear = h.year || hParsed.year;
                    const rowMonth = h.month || hParsed.month;
                    const displayBulan =
                      selectedHistoryYear === 'all' && availableHistoryYears.length > 1
                        ? hParsed.isValidMonth
                          ? `${hParsed.monthLabel} '${String(rowYear).slice(-2)}`
                          : h.bulan
                        : hParsed.isValidMonth
                        ? hParsed.monthLabel
                        : h.bulan;

                    const renderBrokerCell = (val?: number, flow?: number) => {
                      if (h.isBaseline && !val && !flow) {
                        return (
                          <span className="text-slate-400 dark:text-slate-500 font-normal block">
                            —
                          </span>
                        );
                      }
                      const numVal = Number(val) || 0;
                      const numFlow = Number(flow) || 0;
                      return (
                        <>
                          <span
                            className={`font-bold block ${
                              numVal === 0
                                ? 'text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {formatRupiah(numVal)}
                          </span>
                          {!numFlow ? (
                            <span className="text-[11px] text-slate-400 dark:text-slate-500 block mt-0.5">
                              Rp 0
                            </span>
                          ) : (
                            <span
                              className={`text-[11px] font-bold block mt-0.5 ${
                                numFlow > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {numFlow > 0
                                ? `+${formatRupiah(numFlow)}`
                                : `-${formatRupiah(Math.abs(numFlow))}`}
                            </span>
                          )}
                        </>
                      );
                    };

                    const profitPos = (h.netProfitMoM || 0) >= 0;

                    return (
                      <tr
                        key={`${h.bulan}-${rowYear}-${rowMonth}`}
                        className="group hover:bg-slate-200/40 dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="py-3 pl-1 pr-3 font-sans font-bold text-xs sm:text-[13px] text-slate-900 dark:text-white whitespace-nowrap align-middle">
                          <span>{displayBulan}</span>
                          {h.isBaseline && (
                            <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400">
                              Modal awal
                            </span>
                          )}
                        </td>
                        {analytics.visibleBrokers.pluang && (
                          <td className="py-3 px-3 text-right whitespace-nowrap align-middle">
                            {renderBrokerCell(h.pluang, h.pluangDepositWd)}
                          </td>
                        )}
                        {analytics.visibleBrokers.valasBca && (
                          <td className="py-3 px-3 text-right whitespace-nowrap align-middle">
                            {renderBrokerCell(h.valasBca, h.valasBcaDepositWd)}
                          </td>
                        )}
                        {analytics.visibleBrokers.usdtBinance && (
                          <td className="py-3 px-3 text-right whitespace-nowrap align-middle">
                            {renderBrokerCell(h.usdtBinance, h.usdtBinanceDepositWd)}
                          </td>
                        )}
                        {analytics.visibleBrokers.stockbit && (
                          <td className="py-3 px-3 text-right whitespace-nowrap align-middle">
                            {renderBrokerCell(h.stockbit, h.stockbitDepositWd)}
                          </td>
                        )}
                        <td className="py-3 px-3 text-right whitespace-nowrap align-middle">
                          <span className="font-extrabold text-slate-900 dark:text-white block">
                            {formatRupiah(h.totalNetWorth || 0)}
                          </span>
                          {!h.isBaseline && getHistoryNetDeposit(h) !== 0 && (
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                              {getHistoryNetDeposit(h) > 0
                                ? `Setor: +${formatRupiah(getHistoryNetDeposit(h))}`
                                : `Tarik: -${formatRupiah(Math.abs(getHistoryNetDeposit(h)))}`}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pl-3 pr-1 text-right whitespace-nowrap align-middle">
                          {h.isBaseline ? (
                            <span className="text-[11px] font-sans font-medium text-slate-400 dark:text-slate-500">
                              Saldo Awal
                            </span>
                          ) : (
                            <>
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
                            </>
                          )}
                        </td>
                        {onSaveClosing && (
                          <td className="py-3 pl-1 pr-1 text-right align-middle">
                            <button
                              type="button"
                              onClick={() => handleOpenClosingModal(rowYear, rowMonth)}
                              className="p-1.5 rounded-md opacity-40 group-hover:opacity-100 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                              title={`Edit Closing ${h.bulan}`}
                              aria-label={`Edit Closing ${h.bulan}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300/90 dark:border-white/15 text-xs font-extrabold bg-slate-100/60 dark:bg-white/[0.02]">
                    <td className="py-3 pl-1 pr-3 font-sans uppercase tracking-wider text-[11px] text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      Ringkasan {periodLabel}
                    </td>
                    {analytics.visibleBrokers.pluang && <td className="py-3 px-3" />}
                    {analytics.visibleBrokers.valasBca && <td className="py-3 px-3" />}
                    {analytics.visibleBrokers.usdtBinance && <td className="py-3 px-3" />}
                    {analytics.visibleBrokers.stockbit && <td className="py-3 px-3" />}
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span className="text-slate-900 dark:text-white block">
                        {formatRupiah(analytics.endingNetWorth)}
                      </span>
                      <span className="text-[10px] font-sans font-semibold text-slate-500 dark:text-slate-400 block mt-0.5">
                        Penutupan Akhir
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-1 text-right whitespace-nowrap">
                      <span
                        className={`block ${
                          analytics.totalProfit >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {analytics.totalProfit > 0
                          ? `+${formatRupiah(analytics.totalProfit)}`
                          : analytics.totalProfit < 0
                          ? `-${formatRupiah(Math.abs(analytics.totalProfit))}`
                          : 'Rp 0'}
                      </span>
                      <span
                        className={`text-[11px] font-semibold block mt-0.5 ${
                          analytics.twrPercent >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        Return {analytics.twrPercent > 0 ? `+${analytics.twrPercent}%` : `${analytics.twrPercent}%`}
                      </span>
                    </td>
                    {onSaveClosing && <td className="py-3" />}
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div className="py-10 px-4 rounded-xl border border-slate-200 dark:border-white/10 text-center space-y-2.5">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Belum ada closing bulanan tercatat untuk tahun {periodLabel}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {analytics.startingCapital > 0
                  ? `Saldo penutupan terakhir (${analytics.startingLabel}: ${formatRupiah(
                      analytics.startingCapital
                    )}) otomatis menjadi patokan Profit bulan pertama ${periodLabel}.`
                  : `Catat nilai akhir bulan & setor/tarik dana per broker di akhir bulan ke tab ${
                      portfolioLog?.tabName || 'PORTOFOLIO LOG'
                    }.`}
              </p>
              {onSaveClosing && (
                <button
                  type="button"
                  onClick={() =>
                    handleOpenClosingModal(
                      typeof selectedHistoryYear === 'number' ? selectedHistoryYear : 2027,
                      1
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs transition cursor-pointer mt-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    Catat Closing Januari {typeof selectedHistoryYear === 'number' ? selectedHistoryYear : 2027}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Actionable Closing Gap Alert positioned right below the table near the latest closing row */}
          {analytics.missingClosingGap && (
            <div
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
                isDark
                  ? 'bg-amber-500/10 border-amber-500/25 text-amber-200'
                  : 'bg-amber-50/90 border-amber-200 text-amber-900'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    Closing {analytics.missingClosingGap.label} belum tercatat di{' '}
                    {portfolioLog?.tabName || 'PORTOFOLIO LOG'}
                  </p>
                  <p className="opacity-85 mt-0.5">
                    Lengkapi penutupan {analytics.missingClosingGap.label} agar perhitungan profit bulanan lintas tahun tetap akurat.
                  </p>
                </div>
              </div>
              {onSaveClosing && (
                <button
                  type="button"
                  onClick={() =>
                    handleOpenClosingModal(
                      analytics.missingClosingGap!.year,
                      analytics.missingClosingGap!.month
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                >
                  Catat {analytics.missingClosingGap.label}
                </button>
              )}
            </div>
          )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}

      {/* Formula-Safe Monthly Closing Modal (Writes strictly C:J in PORTOFOLIO LOG) */}
      {isClosingModalOpen && (
        <div
          className="fixed inset-0 z-[9999] w-screen h-[100dvh] flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-md animate-in fade-in duration-150"
          onClick={() => !isClosingSaving && setIsClosingModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border p-5 relative backdrop-blur-2xl transition-all ${
              isDark
                ? 'bg-[#131822]/92 border-white/15 text-[#f8fafc] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)]'
                : 'bg-white/95 border-slate-200 text-slate-900 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.18)]'
            }`}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-current/10">
              <div>
                <h4 className="text-sm sm:text-base font-bold tracking-tight">
                  Catat Closing Investasi Bulanan
                </h4>
                <p className="text-[11px] opacity-70 mt-0.5">
                  {portfolioLog?.tabName || 'PORTOFOLIO LOG'}
                  {closingPreview.sheetRow ? ` · Baris ${closingPreview.sheetRow}` : ' · Baris baru'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsClosingModalOpen(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-current/10 opacity-65 hover:opacity-100 transition cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitClosing} className="mt-4 space-y-4 text-xs">
              {closingError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{closingError}</span>
                </div>
              )}

              {/* Period Picker (Month + Year) */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">Bulan</label>
                  <select
                    value={closingMonth}
                    onChange={(e) => {
                      const nextMo = parseInt(e.target.value, 10);
                      setClosingMonth(nextMo);
                      populateClosingFormForPeriod(closingYear, nextMo);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-semibold"
                  >
                    {MONTH_FULL_NAMES.slice(1).map((mLabel, idx) => (
                      <option key={mLabel} value={idx + 1} className="text-slate-900 bg-white">
                        {mLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">Tahun</label>
                  <select
                    value={closingYear}
                    onChange={(e) => {
                      const nextYr = parseInt(e.target.value, 10);
                      setClosingYear(nextYr);
                      populateClosingFormForPeriod(nextYr, closingMonth);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                  >
                    {closingModalYears.map((yr) => (
                      <option key={yr} value={yr} className="text-slate-900 bg-white">
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 4 Broker Inputs (Nilai Akhir + Deposit/WD) */}
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-12 gap-2 text-[10px] font-bold uppercase tracking-wider opacity-60 px-0.5">
                  <span className="col-span-4">Broker</span>
                  <span className="col-span-4">Nilai Akhir (Rp)</span>
                  <span className="col-span-4">Deposit / WD (Rp)</span>
                </div>

                {[
                  {
                    label: brokerColLabels.pluang,
                    val: closingPluang,
                    setVal: setClosingPluang,
                    flow: closingPluangFlow,
                    setFlow: setClosingPluangFlow
                  },
                  {
                    label: brokerColLabels.valasBca,
                    val: closingValas,
                    setVal: setClosingValas,
                    flow: closingValasFlow,
                    setFlow: setClosingValasFlow
                  },
                  {
                    label: brokerColLabels.usdtBinance,
                    val: closingBinance,
                    setVal: setClosingBinance,
                    flow: closingBinanceFlow,
                    setFlow: setClosingBinanceFlow
                  },
                  {
                    label: brokerColLabels.stockbit,
                    val: closingStockbit,
                    setVal: setClosingStockbit,
                    flow: closingStockbitFlow,
                    setFlow: setClosingStockbitFlow
                  }
                ].map((b) => (
                  <div key={b.label} className="grid grid-cols-12 gap-2 items-center">
                    <span className="col-span-4 font-bold truncate" title={b.label}>
                      {b.label}
                    </span>
                    <FormattedNumberInput
                      value={b.val}
                      onValueChange={(val) => b.setVal(val)}
                      placeholder="0"
                      className="col-span-4 px-2.5 py-2 rounded-lg text-xs liquid-glass-input font-mono font-bold tabular-nums"
                    />
                    <FormattedNumberInput
                      allowNegative
                      value={b.flow}
                      onValueChange={(val) => b.setFlow(val)}
                      placeholder="0 (negatif jika WD)"
                      className="col-span-4 px-2.5 py-2 rounded-lg text-xs liquid-glass-input font-mono font-bold tabular-nums"
                    />
                  </div>
                ))}
              </div>

              {/* Live Preview Box */}
              <div
                className={`p-3 rounded-xl border space-y-1.5 font-mono tabular-nums ${
                  isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-sans opacity-70">Estimasi Net Worth Akhir</span>
                  <span className="font-extrabold">{formatRupiah(closingPreview.netWorth)}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-sans opacity-70">Net Deposit / WD</span>
                  <span className="font-bold">
                    {closingPreview.netDeposit > 0
                      ? `+${formatRupiah(closingPreview.netDeposit)}`
                      : closingPreview.netDeposit < 0
                      ? `-${formatRupiah(Math.abs(closingPreview.netDeposit))}`
                      : 'Rp 0'}
                  </span>
                </div>
                {closingPreview.prevNW > 0 && (
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-current/10">
                    <span className="font-sans opacity-70">
                      Est. Profit MoM (vs {closingPreview.prevLabel})
                    </span>
                    <span
                      className={`font-extrabold ${
                        closingPreview.estProfit >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {closingPreview.estProfit > 0
                        ? `+${formatRupiah(closingPreview.estProfit)}`
                        : closingPreview.estProfit < 0
                        ? `-${formatRupiah(Math.abs(closingPreview.estProfit))}`
                        : 'Rp 0'}{' '}
                      ({closingPreview.estPnl > 0 ? `+${closingPreview.estPnl}%` : `${closingPreview.estPnl}%`})
                    </span>
                  </div>
                )}
              </div>

              <p className="text-[11px] opacity-65 leading-relaxed">
                Aman untuk rumus: sistem hanya menulis ke kolom input C–J. Rumus Net Worth (K), Net Profit (L), PnL% (M), dan ringkasan tahunan di Google Sheet tetap utuh.
              </p>

              <div className="flex justify-end gap-2 pt-3 border-t border-current/10">
                <button
                  type="button"
                  onClick={() => setIsClosingModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-current/15 text-xs font-bold hover:bg-current/5 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isClosingSaving}
                  className="px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  {isClosingSaving ? 'Menyimpan...' : 'Simpan ke PORTOFOLIO LOG'}
                </button>
              </div>
            </form>
          </div>
        </div>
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
                  <FormattedNumberInput
                    value={formValue}
                    onValueChange={(val) => setFormValue(val)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold tabular-nums"
                    required
                  />
                </div>

                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Deposit / WD Bulan Ini (Rp)
                  </label>
                  <FormattedNumberInput
                    allowNegative
                    value={formDeposit}
                    onValueChange={(val) => setFormDeposit(val)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold tabular-nums"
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
                  <FormattedNumberInput
                    value={formValue}
                    onValueChange={(val) => setFormValue(val)}
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold tabular-nums"
                    required
                  />
                </div>

                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Deposit / WD Bulan Ini (Rp)
                  </label>
                  <FormattedNumberInput
                    allowNegative
                    value={formDeposit}
                    onValueChange={(val) => setFormDeposit(val)}
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold tabular-nums"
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
        totalAset={
          totalAset ??
          ((totalCurrentInvestment || analytics.endingNetWorth) + cashStandby)
        }
        totalIncome={totalIncome ?? 0}
        totalExpense={totalExpense ?? 0}
        sisaSaldoIncome={sisaSaldoIncome ?? 0}
        cashStandbyDanaDarurat={cashStandby}
        totalInvestment={
          totalCurrentInvestment > 0
            ? totalCurrentInvestment
            : analytics.endingNetWorth > 0
            ? analytics.endingNetWorth
            : activeAssets.reduce((s, a) => s + (a.nilaiAkhirBulan || 0), 0)
        }
        transactions={transactions}
        budgets={budgets}
        accounts={accounts}
        assets={activeAssets}
        history={history}
        portfolioLog={portfolioLog}
        emergencyFund={emergencyFund}
        settings={settings}
      />
    </div>
  );
};
