'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { TradeRecord, ActiveAssetSummary, GlassSettings } from '../../types';
import { formatRupiah } from '../../lib/sheetsApi';
import { DetailedEquityChart } from './DetailedEquityChart';
import { AssetPerformanceHeatmap } from './AssetPerformanceHeatmap';
import { ActiveAssetsSummaryTable } from './ActiveAssetsSummaryTable';
import { TradeLedgerTable } from './TradeLedgerTable';
import { AddEditTradeModal } from './AddEditTradeModal';
import { DeleteConfirmModal } from './DeleteConfirmModal';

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
  openAddPositionTrigger?: number;
  settings?: GlassSettings;
}

export const InvestingJournalPage: React.FC<InvestingJournalPageProps> = ({
  trades = [],
  activeSummaries = [],
  isDark = false,
  sheetConnected = false,
  tabTitle = 'INVESTMENT',
  onAddTrade,
  onEditTrade,
  onDeleteTrade,
  openAddPositionTrigger = 0,
  settings
}) => {
  const theme = settings?.themeMode || (isDark ? 'dark' : 'beige');
  const darkTheme = theme === 'dark';

  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<TradeRecord | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingTrade, setDeletingTrade] = useState<TradeRecord | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<string | null>(null);

  // Open "+ Posisi" modal when triggered from the top LiquidHeader button
  useEffect(() => {
    if (openAddPositionTrigger > 0) {
      setEditingTrade(null);
      setIsAddEditOpen(true);
    }
  }, [openAddPositionTrigger]);

  const cardSurface =
    theme === 'dark'
      ? 'bg-[#131822] border-[#263042] text-[#f8fafc]'
      : theme === 'light'
      ? 'bg-white border-[#cbd5e1] text-[#0f172a]'
      : 'bg-white border-[#dfd7c6] text-[#1c1917]';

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
    const summaryNilaiSekarang = displaySummaries.reduce(
      (sum, s: any) => sum + (s.totalNilaiSekarang || s.valueTotalIdr || 0),
      0
    );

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
    const profitFactor =
      totalLossPnl > 0 ? (totalWinPnl / totalLossPnl).toFixed(2) : totalWinPnl > 0 ? 'MAX' : '0.00';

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
    <div className="space-y-6 w-full max-w-full min-w-0 pb-10">
      {/* 1. UNCONTAINED HERO: PERTUMBUHAN LABA BERSIH (REALIZED + FLOATING) */}
      <DetailedEquityChart
        trades={displayTrades}
        isDark={darkTheme}
        sheetConnected={sheetConnected}
      />

      {/* 2. 4 COMPACT PRIMARY KPI SUMMARY CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 w-full items-stretch">
        {/* Card 1: Total Nilai Aset Aktif */}
        <div className={`p-3 sm:p-3.5 rounded-xl border flex flex-col justify-between ${cardSurface}`}>
          <div>
            <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider opacity-60 block truncate">
              Nilai Aset Aktif
            </span>
            <span className="text-[15px] sm:text-lg lg:text-xl font-black font-mono tabular-nums tracking-tight block mt-1 whitespace-nowrap">
              {formatRupiah(metrics.totalNilaiAsetAktif)}
            </span>
            <span className="text-[10px] sm:text-[11px] opacity-65 block mt-0.5 truncate">
              {sheetConnected ? `${metrics.floatingCount} Posisi Terbuka` : '0 Posisi Terbuka'}
            </span>
          </div>

          <div className="pt-2 mt-2 border-t border-current/10 text-[10px] sm:text-[11px] font-mono tabular-nums flex items-baseline justify-between gap-1.5">
            <span className="opacity-65 whitespace-nowrap">Floating PnL</span>
            <span
              className={`font-bold whitespace-nowrap ${
                metrics.labaFloating >= 0
                  ? 'text-[#047857] dark:text-emerald-400'
                  : 'text-[#be123c] dark:text-rose-400'
              }`}
            >
              {metrics.labaFloating >= 0
                ? `+${formatRupiah(metrics.labaFloating)}`
                : `-${formatRupiah(Math.abs(metrics.labaFloating))}`}
            </span>
          </div>
        </div>

        {/* Card 2: Total Modal Masuk Aktif */}
        <div className={`p-3 sm:p-3.5 rounded-xl border flex flex-col justify-between ${cardSurface}`}>
          <div>
            <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider opacity-60 block truncate">
              Modal Masuk Aktif
            </span>
            <span className="text-[15px] sm:text-lg lg:text-xl font-black font-mono tabular-nums tracking-tight block mt-1 whitespace-nowrap">
              {formatRupiah(metrics.totalModalMasukFloating)}
            </span>
            <span className="text-[10px] sm:text-[11px] opacity-65 block mt-0.5 truncate">
              Modal Floating Bekerja
            </span>
          </div>

          <div className="pt-2 mt-2 border-t border-current/10 text-[10px] sm:text-[11px] font-mono tabular-nums flex items-baseline justify-between gap-1.5">
            <span className="opacity-65 whitespace-nowrap">Realized ({metrics.realizedCount})</span>
            <span className="font-bold whitespace-nowrap">
              {sheetConnected ? formatRupiah(metrics.totalModalRealized) : 'Rp 0'}
            </span>
          </div>
        </div>

        {/* Card 3: Total Laba Bersih Portofolio */}
        <div className={`p-3 sm:p-3.5 rounded-xl border flex flex-col justify-between ${cardSurface}`}>
          <div>
            <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider opacity-60 block truncate">
              Total Laba Bersih
            </span>
            <span
              className={`text-[15px] sm:text-lg lg:text-xl font-black font-mono tabular-nums tracking-tight block mt-1 whitespace-nowrap ${
                metrics.totalLabaBersih >= 0
                  ? 'text-[#047857] dark:text-emerald-400'
                  : 'text-[#be123c] dark:text-rose-400'
              }`}
            >
              {metrics.totalLabaBersih >= 0
                ? `+${formatRupiah(metrics.totalLabaBersih)}`
                : `-${formatRupiah(Math.abs(metrics.totalLabaBersih))}`}
            </span>
            <span className="text-[10px] sm:text-[11px] opacity-65 block mt-0.5 truncate font-mono tabular-nums">
              Realized: {formatRupiah(metrics.labaRealized)}
            </span>
          </div>

          <div className="pt-2 mt-2 border-t border-current/10 text-[10px] sm:text-[11px] font-mono tabular-nums flex items-baseline justify-between gap-1.5">
            <span className="opacity-65 whitespace-nowrap">Profit Factor</span>
            <span className="text-[#047857] dark:text-emerald-400 font-bold whitespace-nowrap">
              {metrics.profitFactor}x
            </span>
          </div>
        </div>

        {/* Card 4: Net ROI Portofolio & Win Rate */}
        <div className={`p-3 sm:p-3.5 rounded-xl border flex flex-col justify-between ${cardSurface}`}>
          <div>
            <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider opacity-60 block truncate">
              Net ROI & Win Rate
            </span>
            <div className="flex items-baseline justify-between gap-1.5 mt-1">
              <span
                className={`text-[15px] sm:text-lg lg:text-xl font-black font-mono tabular-nums tracking-tight whitespace-nowrap ${
                  metrics.netRoi >= 0
                    ? 'text-[#047857] dark:text-emerald-400'
                    : 'text-[#be123c] dark:text-rose-400'
                }`}
              >
                {metrics.netRoi >= 0 ? `+${metrics.netRoi}%` : `${metrics.netRoi}%`}
              </span>
              <span className="text-[10px] sm:text-[11px] font-mono font-bold text-[#047857] dark:text-emerald-400 whitespace-nowrap">
                Win Rate {metrics.winRate}%
              </span>
            </div>
            <span className="text-[10px] sm:text-[11px] opacity-65 block mt-0.5 truncate font-mono tabular-nums">
              {metrics.realizedCount} Realized · {metrics.floatingCount} Floating
            </span>
          </div>

          <div className="pt-2 mt-2 border-t border-current/10 text-[10px] sm:text-[11px] font-mono tabular-nums flex items-baseline justify-between gap-1.5">
            <span className="opacity-65 whitespace-nowrap">ROI Floating</span>
            <span
              className={`font-bold whitespace-nowrap ${
                metrics.floatingRoi >= 0
                  ? 'text-[#047857] dark:text-emerald-400'
                  : 'text-[#be123c] dark:text-rose-400'
              }`}
            >
              {metrics.floatingRoi >= 0 ? `+${metrics.floatingRoi}%` : `${metrics.floatingRoi}%`}
            </span>
          </div>
        </div>
      </div>

      {/* 3. SEBARAN ALOKASI & KINERJA ASET (UNCONTAINED COMPACT LIST) */}
      <AssetPerformanceHeatmap
        trades={displayTrades}
        isDark={darkTheme}
        selectedAssetFilter={selectedAsset}
        onSelectAsset={setSelectedAsset}
      />

      {/* 4. RINGKASAN ASET PORTOFOLIO AKTIF (FLOATING) (UNCONTAINED CLEAN TABLE) */}
      <ActiveAssetsSummaryTable
        summaries={displaySummaries}
        trades={displayTrades}
        isDark={darkTheme}
        selectedAssetFilter={selectedAsset}
        onSelectAsset={setSelectedAsset}
      />

      {/* 5. TRADE LEDGER TABLE & CRUD */}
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
