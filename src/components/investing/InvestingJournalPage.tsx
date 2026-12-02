'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { TradeRecord, ActiveAssetSummary, GlassSettings } from '../../types';
import { formatRupiah, savePersistedSheetLink } from '../../lib/sheetsApi';
import { DetailedEquityChart } from './DetailedEquityChart';
import { AssetPerformanceHeatmap } from './AssetPerformanceHeatmap';
import { ActiveAssetsSummaryTable } from './ActiveAssetsSummaryTable';
import { TradeLedgerTable } from './TradeLedgerTable';
import { AddEditTradeModal } from './AddEditTradeModal';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  RefreshCw,
  PlusCircle,
  FileSpreadsheet,
  Layers,
  PieChart,
  Link2,
  Check,
  X
} from 'lucide-react';

interface InvestingJournalPageProps {
  trades: TradeRecord[];
  activeSummaries?: ActiveAssetSummary[];
  isDark?: boolean;
  sheetConnected?: boolean;
  spreadsheetTitle?: string;
  tabTitle?: string;
  isSyncing?: boolean;
  onRefreshFromSheet?: () => Promise<void>;
  onAddTrade: (trade: TradeRecord) => Promise<void>;
  onEditTrade: (trade: TradeRecord) => Promise<void>;
  onDeleteTrade: (trade: TradeRecord) => Promise<void>;
  onCreateInvestingTab?: () => Promise<void>;
  onOpenProjectManager?: () => void;
  currentSpreadsheetId?: string;
  onConnectSpreadsheet?: (spreadsheetIdOrUrl: string, title?: string) => Promise<void>;
  onAutoDiscoverProject?: () => Promise<boolean>;
  settings?: GlassSettings;
}

export const InvestingJournalPage: React.FC<InvestingJournalPageProps> = ({
  trades = [],
  activeSummaries = [],
  isDark = false,
  sheetConnected = false,
  spreadsheetTitle = 'INVESTMENT',
  tabTitle = 'INVESTMENT',
  isSyncing = false,
  onRefreshFromSheet,
  onAddTrade,
  onEditTrade,
  onDeleteTrade,
  currentSpreadsheetId = '',
  onConnectSpreadsheet,
  onAutoDiscoverProject,
  settings
}) => {
  const theme = settings?.themeMode || (isDark ? 'dark' : 'beige');
  const darkTheme = theme === 'dark';

  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<TradeRecord | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingTrade, setDeletingTrade] = useState<TradeRecord | null>(null);

  // Direct link connection & inline link changer state
  const [manualInputUrl, setManualInputUrl] = useState('');
  const [isEditingLink, setIsEditingLink] = useState(false);
  const [isConnectingManual, setIsConnectingManual] = useState(false);
  const [isSearchingDrive, setIsSearchingDrive] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<string>(() => {
    return new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  });

  // Update timestamp whenever syncing finishes
  useEffect(() => {
    if (!isSyncing && sheetConnected) {
      setLastSyncTime(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }
  }, [isSyncing, sheetConnected, trades.length]);

  const [selectedAsset, setSelectedAsset] = useState<string | null>(null);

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

  const handleConnectDirect = async () => {
    const trimmed = manualInputUrl.trim();
    if (!trimmed || !onConnectSpreadsheet) return;
    try {
      setIsConnectingManual(true);
      setConnectError(null);
      savePersistedSheetLink(trimmed, 'INVESTMENT');
      await onConnectSpreadsheet(trimmed, 'INVESTMENT');
      setManualInputUrl('');
      setIsEditingLink(false);
      setLastSyncTime(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (e: any) {
      setConnectError(e?.message || 'Gagal menghubungkan link spreadsheet. Pastikan akses link dibuka.');
    } finally {
      setIsConnectingManual(false);
    }
  };

  const handleTriggerAutoDiscover = async () => {
    if (!onAutoDiscoverProject) return;
    try {
      setIsSearchingDrive(true);
      setConnectError(null);
      const found = await onAutoDiscoverProject();
      if (!found) {
        setConnectError('File "INVESTMENT" belum ditemukan otomatis. Tempel link Google Sheet Anda pada kotak input.');
      } else {
        setLastSyncTime(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }
    } catch (e: any) {
      setConnectError(e?.message || 'Gagal mencari file di Drive');
    } finally {
      setIsSearchingDrive(false);
    }
  };

  const displayTrades = sheetConnected ? trades : [];
  const displaySummaries = sheetConnected ? activeSummaries : [];

  const metrics = useMemo(() => {
    if (!sheetConnected) {
      return {
        totalModalMasukFloating: 0,
        totalModalRealized: 0,
        totalModalKeseluruhan: 0,
        totalNilaiAsetAktif: 0,
        labaRealized: 0,
        labaFloating: 0,
        totalLabaBersih: 0,
        netRoi: 0,
        floatingRoi: 0,
        realizedRoi: 0,
        totalTradesCount: 0,
        floatingCount: 0,
        realizedCount: 0,
        winCount: 0,
        lossCount: 0,
        winRate: '0.0',
        profitFactor: '0.00'
      };
    }

    const floatingTrades = displayTrades.filter((t) => t.status === 'Floating');
    const realizedTrades = displayTrades.filter((t) => t.status === 'Realized');

    const tradeModalFloating = floatingTrades.reduce((sum, t) => sum + t.nominalIdr, 0);
    const totalModalRealized = realizedTrades.reduce((sum, t) => sum + t.nominalIdr, 0);

    const summaryModalAktif = displaySummaries.reduce((sum, s: any) => sum + (s.totalModal || 0), 0);
    const summaryNilaiSekarang = displaySummaries.reduce((sum, s: any) => sum + (s.totalNilaiSekarang || s.valueTotalIdr || 0), 0);

    const totalModalMasukFloating = tradeModalFloating > 0 ? tradeModalFloating : summaryModalAktif;
    const tradeNilaiAsetAktif = floatingTrades.reduce((sum, t) => sum + t.nilaiAset, 0);
    const totalNilaiAsetAktif = tradeNilaiAsetAktif > 0 ? tradeNilaiAsetAktif : summaryNilaiSekarang;

    const labaRealized = realizedTrades.reduce((sum, t) => sum + t.labaBersih, 0);
    const labaFloating =
      floatingTrades.length > 0
        ? floatingTrades.reduce((sum, t) => sum + t.labaBersih, 0)
        : summaryNilaiSekarang > 0 && summaryModalAktif > 0
        ? summaryNilaiSekarang - summaryModalAktif
        : 0;
    const totalLabaBersih = labaRealized + labaFloating;
    const totalModalKeseluruhan = totalModalMasukFloating + totalModalRealized;

    const floatingRoi = totalModalMasukFloating > 0 ? (labaFloating / totalModalMasukFloating) * 100 : 0;
    const realizedRoi = totalModalRealized > 0 ? (labaRealized / totalModalRealized) * 100 : 0;
    const netRoi =
      totalModalKeseluruhan > 0
        ? (totalLabaBersih / totalModalKeseluruhan) * 100
        : totalModalMasukFloating > 0
        ? floatingRoi
        : 0;

    const evalPool = realizedTrades.length > 0 ? realizedTrades : displayTrades;
    const wins = evalPool.filter((t) => t.labaBersih > 0);
    const losses = evalPool.filter((t) => t.labaBersih < 0);
    const winRate = evalPool.length > 0 ? ((wins.length / evalPool.length) * 100).toFixed(1) : '0.0';

    const totalWinPnl = wins.reduce((sum, t) => sum + t.labaBersih, 0);
    const totalLossPnl = Math.abs(losses.reduce((sum, t) => sum + t.labaBersih, 0));
    const profitFactor = totalLossPnl > 0 ? (totalWinPnl / totalLossPnl).toFixed(2) : totalWinPnl > 0 ? 'MAX' : '0.00';

    return {
      totalModalMasukFloating,
      totalModalRealized,
      totalModalKeseluruhan,
      totalNilaiAsetAktif,
      labaRealized,
      labaFloating,
      totalLabaBersih,
      netRoi: Number(netRoi.toFixed(2)),
      floatingRoi: Number(floatingRoi.toFixed(2)),
      realizedRoi: Number(realizedRoi.toFixed(2)),
      totalTradesCount: displayTrades.length,
      floatingCount: floatingTrades.length,
      realizedCount: realizedTrades.length,
      winCount: wins.length,
      lossCount: losses.length,
      winRate,
      profitFactor
    };
  }, [displayTrades, displaySummaries, sheetConnected]);

  const handleOpenAdd = () => {
    setEditingTrade(null);
    setIsAddEditOpen(true);
  };

  const handleOpenEdit = (trade: TradeRecord) => {
    setEditingTrade(trade);
    setIsAddEditOpen(true);
  };

  const handleOpenDelete = (trade: TradeRecord) => {
    setDeletingTrade(trade);
    setIsDeleteOpen(true);
  };

  return (
    <div className="space-y-4 w-full max-w-full min-w-0 pb-10">
      {/* 1. COMPACT 1-LINE STATUS BAR (Fixed position in flow, non-intrusive, 30s auto-refresh indicator & quick link updater) */}
      {sheetConnected && !isEditingLink ? (
        <div className={`px-3.5 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${cardSurface}`}>
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="w-2 h-2 rounded-full bg-[#10b981] shrink-0" />
            <span className="font-extrabold tracking-tight truncate">
              Sheet: {spreadsheetTitle} ({tabTitle})
            </span>
            <span
              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                darkTheme
                  ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                  : 'bg-[#d1fae5] border-[#6ee7b7] text-[#065f46]'
              }`}
            >
              Auto-Refresh 30s • {lastSyncTime}
            </span>
            <span className="text-[11px] font-mono opacity-65 hidden sm:inline">
              ({metrics.totalTradesCount} baris)
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onRefreshFromSheet && (
              <button
                onClick={async () => {
                  await onRefreshFromSheet();
                  setLastSyncTime(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
                }}
                disabled={isSyncing}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-50 ${subSurface}`}
                title="Refresh Data Sekarang"
              >
                <RefreshCw className={`w-3 h-3 text-[#2563eb] ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Sync...' : 'Refresh'}</span>
              </button>
            )}

            <button
              onClick={() => {
                setManualInputUrl(currentSpreadsheetId || '');
                setIsEditingLink(true);
              }}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${subSurface}`}
              title="Ganti Link Google Sheet (Tersimpan otomatis di Browser & Cookies)"
            >
              <Link2 className="w-3 h-3 text-[#d97706]" />
              <span>Ganti Link</span>
            </button>

            <button
              onClick={handleOpenAdd}
              className="px-2.5 py-1 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-[11px] font-bold flex items-center gap-1 transition cursor-pointer shadow-2xs"
            >
              <PlusCircle className="w-3 h-3 text-white" />
              <span>+ Posisi</span>
            </button>
          </div>
        </div>
      ) : (
        /* INLINE DIRECT LINK CONNECTION BAR (No Google Login Required - Persists to LocalStorage & Cookies) */
        <div
          className={`p-3.5 rounded-xl border space-y-2.5 text-xs ${
            sheetConnected
              ? cardSurface
              : darkTheme
              ? 'bg-[#1a1318] border-rose-800/60 text-rose-100'
              : 'bg-[#fff1f2] border-[#fda4af] text-[#881337]'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full shrink-0 ${sheetConnected ? 'bg-amber-500' : 'bg-rose-500'}`} />
              <span className="font-extrabold uppercase tracking-wider">
                {isEditingLink
                  ? 'Perbarui Link Google Sheet Project'
                  : 'Hubungkan Link Google Sheet (Tanpa Perlu Login • Tersimpan Otomatis di Cache & Cookies)'}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {onAutoDiscoverProject && (
                <button
                  onClick={handleTriggerAutoDiscover}
                  disabled={isSearchingDrive}
                  className="px-2.5 py-1 rounded-lg bg-[#047857] hover:bg-[#065f46] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-3 h-3" />
                  <span>{isSearchingDrive ? 'Mencari...' : 'Cari Otomatis Drive'}</span>
                </button>
              )}
              {isEditingLink && (
                <button
                  onClick={() => setIsEditingLink(false)}
                  className={`p-1 rounded-lg border cursor-pointer ${subSurface}`}
                  title="Batal"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              placeholder="Tempel link Google Sheet: https://docs.google.com/spreadsheets/d/.../edit"
              value={manualInputUrl}
              onChange={(e) => setManualInputUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConnectDirect();
              }}
              className={`flex-1 px-3 py-1.5 rounded-lg border text-xs font-mono outline-none ${
                darkTheme
                  ? 'bg-[#0b0e14] border-[#2e3a4f] text-white placeholder-slate-500 focus:border-blue-500'
                  : 'bg-white border-[#cbd5e1] text-[#0f172a] placeholder-slate-400 focus:border-blue-600'
              }`}
            />
            <button
              onClick={handleConnectDirect}
              disabled={!manualInputUrl.trim() || isConnectingManual}
              className="px-3.5 py-1.5 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-40"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isConnectingManual ? 'Menyambungkan...' : 'Simpan & Sinkronkan (30s)'}</span>
            </button>
          </div>

          {connectError && (
            <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
              {connectError}
            </p>
          )}
        </div>
      )}

      {/* 2. 4 COMPACT PRIMARY KPI SUMMARY CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 w-full">
        {/* Card 1: Total Nilai Aset Aktif */}
        <div className={`p-3.5 rounded-xl border flex flex-col justify-between ${cardSurface}`}>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-bold uppercase tracking-wider opacity-70">
              Nilai Aset Aktif
            </span>
            <Wallet className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-blue-400" />
          </div>

          <div className="my-0.5">
            <span className="text-lg sm:text-xl font-black font-mono tracking-tight block">
              {formatRupiah(metrics.totalNilaiAsetAktif)}
            </span>
            <span className="text-[11px] opacity-70 block">
              {sheetConnected ? `${metrics.floatingCount} Posisi Terbuka` : '0 Posisi (Terputus)'}
            </span>
          </div>

          <div className="pt-1.5 mt-1 border-t border-current/10 text-[11px] font-mono flex items-center justify-between">
            <span className="opacity-70">Floating PnL:</span>
            <span className={metrics.labaFloating >= 0 ? 'text-[#047857] dark:text-emerald-400 font-bold' : 'text-[#be123c] dark:text-rose-400 font-bold'}>
              {metrics.labaFloating >= 0 ? `+${formatRupiah(metrics.labaFloating)}` : formatRupiah(metrics.labaFloating)}
            </span>
          </div>
        </div>

        {/* Card 2: Total Modal Masuk Aktif */}
        <div className={`p-3.5 rounded-xl border flex flex-col justify-between ${cardSurface}`}>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-bold uppercase tracking-wider opacity-70">
              Modal Masuk Aktif
            </span>
            <Layers className="w-3.5 h-3.5 text-stone-500 dark:text-slate-400" />
          </div>

          <div className="my-0.5">
            <span className="text-lg sm:text-xl font-black font-mono tracking-tight block">
              {formatRupiah(metrics.totalModalMasukFloating)}
            </span>
            <span className="text-[11px] opacity-70 block">
              Modal Floating Bekerja
            </span>
          </div>

          <div className="pt-1.5 mt-1 border-t border-current/10 text-[11px] font-mono flex items-center justify-between">
            <span className="opacity-70">Realized ({metrics.realizedCount}):</span>
            <span className="font-bold">
              {sheetConnected ? formatRupiah(metrics.totalModalRealized) : 'Rp 0'}
            </span>
          </div>
        </div>

        {/* Card 3: Total Laba Bersih Portofolio */}
        <div className={`p-3.5 rounded-xl border flex flex-col justify-between ${cardSurface}`}>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-bold uppercase tracking-wider opacity-70">
              Total Laba Bersih
            </span>
            {metrics.totalLabaBersih >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 text-[#be123c] dark:text-rose-400" />
            )}
          </div>

          <div className="my-0.5">
            <span
              className={`text-lg sm:text-xl font-black font-mono tracking-tight block ${
                metrics.totalLabaBersih >= 0 ? 'text-[#047857] dark:text-emerald-400' : 'text-[#be123c] dark:text-rose-400'
              }`}
            >
              {metrics.totalLabaBersih >= 0 ? `+${formatRupiah(metrics.totalLabaBersih)}` : formatRupiah(metrics.totalLabaBersih)}
            </span>
            <span className="text-[11px] opacity-70 block truncate">
              Realized: {formatRupiah(metrics.labaRealized)}
            </span>
          </div>

          <div className="pt-1.5 mt-1 border-t border-current/10 text-[11px] font-mono flex items-center justify-between">
            <span className="opacity-70">Profit Factor:</span>
            <span className="text-[#047857] dark:text-emerald-400 font-bold">{metrics.profitFactor}x</span>
          </div>
        </div>

        {/* Card 4: Net ROI Portofolio & Win Rate */}
        <div className={`p-3.5 rounded-xl border flex flex-col justify-between ${cardSurface}`}>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-bold uppercase tracking-wider opacity-70">
              Net ROI & Win Rate
            </span>
            <PieChart className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-blue-400" />
          </div>

          <div className="my-0.5 flex items-baseline gap-2 flex-wrap">
            <span
              className={`text-lg sm:text-xl font-black font-mono tracking-tight ${
                metrics.netRoi >= 0 ? 'text-[#047857] dark:text-emerald-400' : 'text-[#be123c] dark:text-rose-400'
              }`}
            >
              {metrics.netRoi >= 0 ? `+${metrics.netRoi}%` : `${metrics.netRoi}%`}
            </span>
            <span
              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                darkTheme
                  ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                  : 'bg-[#d1fae5] border-[#6ee7b7] text-[#065f46]'
              }`}
            >
              WR {metrics.winRate}%
            </span>
          </div>

          <div className="pt-1.5 mt-1 border-t border-current/10 text-[11px] font-mono flex items-center justify-between">
            <span className="opacity-70">
              Float: <strong>{metrics.floatingRoi >= 0 ? `+${metrics.floatingRoi}%` : `${metrics.floatingRoi}%`}</strong>
            </span>
            <span className="opacity-75">
              {metrics.realizedCount}C / {metrics.floatingCount}O
            </span>
          </div>
        </div>
      </div>

      {/* 3. GROWTH CURVE & TRADE DISTRIBUTION */}
      <DetailedEquityChart
        trades={displayTrades}
        isDark={darkTheme}
        sheetConnected={sheetConnected}
      />

      {/* 4. PERFORMANCE HEATMAP */}
      <AssetPerformanceHeatmap
        trades={displayTrades}
        isDark={darkTheme}
        selectedAssetFilter={selectedAsset}
        onSelectAsset={setSelectedAsset}
      />

      {/* 5. ACTIVE ASSETS SUMMARY TABLE (KOLOM P~T GOOGLE SHEET) */}
      <ActiveAssetsSummaryTable
        summaries={displaySummaries}
        trades={displayTrades}
        isDark={darkTheme}
        selectedAssetFilter={selectedAsset}
        onSelectAsset={setSelectedAsset}
      />

      {/* 6. TRADE LEDGER TABLE & CRUD */}
      <TradeLedgerTable
        trades={displayTrades}
        isDark={darkTheme}
        sheetTitle={tabTitle}
        sheetConnected={sheetConnected}
        selectedAssetFilter={selectedAsset}
        onClearAssetFilter={() => setSelectedAsset(null)}
        onOpenAddModal={handleOpenAdd}
        onOpenEditModal={handleOpenEdit}
        onOpenDeleteModal={handleOpenDelete}
      />

      {/* MODALS */}
      <AddEditTradeModal
        isOpen={isAddEditOpen}
        onClose={() => setIsAddEditOpen(false)}
        onSave={async (tradeData) => {
          if (editingTrade) {
            await onEditTrade(tradeData);
          } else {
            await onAddTrade(tradeData);
          }
        }}
        editTrade={editingTrade}
        isDark={darkTheme}
      />

      <DeleteConfirmModal
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={async () => {
          if (deletingTrade) {
            await onDeleteTrade(deletingTrade);
          }
        }}
        trade={deletingTrade}
        isDark={darkTheme}
      />
    </div>
  );
};
