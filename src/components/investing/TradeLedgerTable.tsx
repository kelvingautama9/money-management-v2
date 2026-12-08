'use client';

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { TradeRecord, TradeStatus } from '../../types';
import { formatRupiah } from '../../lib/sheetsApi';
import { FrostedGlassSelect } from '../ui/FrostedGlassSelect';
import { triggerHaptic } from '../../lib/haptics';
import {
  Search,
  Edit2,
  Trash2,
  ChevronDown,
  Check
} from 'lucide-react';

interface TradeLedgerTableProps {
  trades: TradeRecord[];
  isDark?: boolean;
  sheetTitle?: string;
  sheetConnected?: boolean;
  selectedAssetFilter?: string | null;
  onClearAssetFilter?: () => void;
  onOpenAddModal: () => void;
  onOpenEditModal: (trade: TradeRecord) => void;
  onOpenDeleteModal: (trade: TradeRecord) => void;
}

type ColumnKey =
  | 'type'
  | 'asset'
  | 'nominalIdr'
  | 'kurs'
  | 'jumlah'
  | 'entryDate'
  | 'exitDate'
  | 'entryPrice'
  | 'exitPrice'
  | 'pnlPercent'
  | 'spreadCost'
  | 'labaBersih'
  | 'status'
  | 'nilaiAset'
  | 'aksi';

interface ColumnDef {
  key: ColumnKey;
  label: string;
}

const ALL_COLUMNS: ColumnDef[] = [
  { key: 'type', label: 'Type' },
  { key: 'asset', label: 'Asset' },
  { key: 'nominalIdr', label: 'Nominal (IDR)' },
  { key: 'kurs', label: 'Kurs IDR-USD' },
  { key: 'jumlah', label: 'Jumlah' },
  { key: 'entryDate', label: 'Entry Date' },
  { key: 'exitDate', label: 'Exit Date' },
  { key: 'entryPrice', label: 'Entry Price' },
  { key: 'exitPrice', label: 'Exit Price' },
  { key: 'pnlPercent', label: 'PnL (%)' },
  { key: 'spreadCost', label: 'Spread 0.5%' },
  { key: 'labaBersih', label: 'Laba Bersih' },
  { key: 'status', label: 'Status' },
  { key: 'nilaiAset', label: 'Nilai Aset' },
  { key: 'aksi', label: 'Aksi' }
];

const DEFAULT_VISIBLE_COLUMNS: Record<ColumnKey, boolean> = {
  type: true,
  asset: true,
  nominalIdr: true,
  kurs: true,
  jumlah: true,
  entryDate: true,
  exitDate: true,
  entryPrice: true,
  exitPrice: true,
  pnlPercent: true,
  spreadCost: true,
  labaBersih: true,
  status: true,
  nilaiAset: true,
  aksi: true
};

const COMPACT_VISIBLE_COLUMNS: Record<ColumnKey, boolean> = {
  type: true,
  asset: true,
  nominalIdr: true,
  kurs: false,
  jumlah: false,
  entryDate: false,
  exitDate: false,
  entryPrice: true,
  exitPrice: true,
  pnlPercent: true,
  spreadCost: false,
  labaBersih: true,
  status: true,
  nilaiAset: true,
  aksi: true
};

const STORAGE_KEY = 'fintracker_trade_ledger_visible_columns_v1';

export const TradeLedgerTable: React.FC<TradeLedgerTableProps> = ({
  trades = [],
  isDark = true,
  sheetConnected = false,
  selectedAssetFilter = null,
  onClearAssetFilter,
  onOpenEditModal,
  onOpenDeleteModal
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TradeStatus>('ALL');
  const [isColumnMenuOpen, setIsColumnMenuOpen] = useState(false);
  const columnTriggerRef = useRef<HTMLButtonElement>(null);
  const columnMenuRef = useRef<HTMLDivElement>(null);
  const [columnMenuStyle, setColumnMenuStyle] = useState<React.CSSProperties>({});

  const [visibleColumns, setVisibleColumns] = useState<Record<ColumnKey, boolean>>(() => {
    if (typeof window === 'undefined') return DEFAULT_VISIBLE_COLUMNS;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return { ...DEFAULT_VISIBLE_COLUMNS, ...parsed };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_VISIBLE_COLUMNS;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(visibleColumns));
    } catch {
      // ignore storage errors
    }
  }, [visibleColumns]);

  const updateColumnMenuPosition = useCallback(() => {
    if (!columnTriggerRef.current || typeof window === 'undefined') return;
    const rect = columnTriggerRef.current.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const menuWidth = 220;
    const estimatedHeight = 310;
    const spaceBelow = viewportHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight;

    // Align with right edge of trigger if needed, and strictly clamp inside [8, viewportWidth - menuWidth - 8]
    const preferredLeft = rect.right - menuWidth;
    const clampedLeft = Math.max(8, Math.min(preferredLeft, viewportWidth - menuWidth - 8));

    setColumnMenuStyle({
      position: 'fixed',
      left: `${clampedLeft}px`,
      width: `${menuWidth}px`,
      ...(openUpward
        ? { bottom: `${viewportHeight - rect.top + 6}px` }
        : { top: `${rect.bottom + 6}px` }),
      zIndex: 10050
    });
  }, []);

  useEffect(() => {
    if (!isColumnMenuOpen) return;
    updateColumnMenuPosition();

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        columnTriggerRef.current &&
        !columnTriggerRef.current.contains(target) &&
        columnMenuRef.current &&
        !columnMenuRef.current.contains(target)
      ) {
        setIsColumnMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsColumnMenuOpen(false);
    };

    const handleScrollOrResize = (e: Event) => {
      if (columnMenuRef.current && e.target instanceof Node && columnMenuRef.current.contains(e.target)) {
        return;
      }
      updateColumnMenuPosition();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isColumnMenuOpen, updateColumnMenuPosition]);

  const toggleColumn = (key: ColumnKey) => {
    triggerHaptic('selection');
    setVisibleColumns((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      const anyVisible = Object.values(next).some(Boolean);
      if (!anyVisible) {
        next.asset = true;
      }
      return next;
    });
  };

  const activeColCount = useMemo(
    () => ALL_COLUMNS.filter((c) => visibleColumns[c.key]).length,
    [visibleColumns]
  );

  // Filtered rows
  const filteredRows = useMemo(() => {
    return trades.filter((t) => {
      if (selectedAssetFilter && t.asset.toUpperCase() !== selectedAssetFilter.toUpperCase()) {
        return false;
      }
      if (statusFilter !== 'ALL' && t.status !== statusFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesAsset = t.asset.toLowerCase().includes(q);
        const matchesType = t.type.toLowerCase().includes(q);
        const matchesDate = (t.entryDate || '').includes(q) || (t.exitDate || '').includes(q);
        const matchesStatus = t.status.toLowerCase().includes(q);
        return matchesAsset || matchesType || matchesDate || matchesStatus;
      }
      return true;
    });
  }, [trades, selectedAssetFilter, statusFilter, searchQuery]);

  const formatPrice = (trade: TradeRecord, price: number | undefined) => {
    if (price === undefined || price === null || price === 0) return '—';
    const assetUpper = (trade.asset || '').toUpperCase();
    const isIdrDenominated =
      trade.kurs <= 1 ||
      ((assetUpper === 'GOLD' || assetUpper === 'EMAS' || assetUpper === 'ANTAM') && price >= 100000);
    if (isIdrDenominated) {
      return formatRupiah(price);
    }
    return `$${price.toLocaleString('id-ID', {
      minimumFractionDigits: price < 10 ? 2 : 1,
      maximumFractionDigits: price < 1 ? 6 : 2
    })}`;
  };

  const tableTotals = useMemo(() => {
    return filteredRows.reduce(
      (acc, t) => {
        acc.nominalIdr += t.nominalIdr || 0;
        acc.spreadCost += t.spreadCost || 0;
        acc.labaBersih += t.labaBersih || 0;
        if (t.status === 'Floating') {
          acc.nilaiAsetFloating += t.nilaiAset || 0;
          acc.modalFloating += t.nominalIdr || 0;
        }
        return acc;
      },
      { nominalIdr: 0, spreadCost: 0, labaBersih: 0, nilaiAsetFloating: 0, modalFloating: 0 }
    );
  }, [filteredRows]);

  // Exact same frosted glass surface as FrostedGlassSelect
  const triggerSurface = isDark
    ? 'bg-slate-800/80 hover:bg-slate-800/90 backdrop-blur-md backdrop-saturate-150 border-slate-700/80 text-slate-100'
    : 'bg-slate-200/80 hover:bg-slate-200/90 backdrop-blur-md backdrop-saturate-150 border-slate-300/85 text-slate-900';

  const menuSurface = isDark
    ? 'bg-slate-900/88 backdrop-blur-lg backdrop-saturate-150 border-slate-700/85 text-slate-100 shadow-[0_16px_36px_-6px_rgba(0,0,0,0.65)]'
    : 'bg-slate-200/88 backdrop-blur-lg backdrop-saturate-150 border-slate-300/90 text-slate-900 shadow-[0_14px_32px_-6px_rgba(15,23,42,0.18)]';

  return (
    <div className="w-full pt-1 pb-4 space-y-4">
      {/* Uncontained Table Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2.5 pb-3 border-b border-current/10">
        <div className="flex items-baseline gap-2 flex-wrap">
          <h2 className="text-sm sm:text-base font-extrabold tracking-tight">
            Rekap Investment
          </h2>
          <span className="text-xs font-mono tabular-nums opacity-60">
            · {trades.length} transaksi
          </span>
          {selectedAssetFilter && (
            <button
              onClick={onClearAssetFilter}
              className="text-xs font-bold text-[#2563eb] dark:text-sky-400 hover:underline cursor-pointer"
              title="Hapus filter aset"
            >
              Filter: {selectedAssetFilter} ×
            </button>
          )}
        </div>

        {/* Controls: Single 1-Line Row on Mobile & Desktop (Compact Search + Status Dropdown + Kolom Dropdown) */}
        <div className="flex items-center gap-1.5 sm:gap-2 w-full lg:w-auto flex-nowrap">
          {/* Compact Search Input */}
          <div className="relative flex-1 min-w-0 max-w-[140px] sm:max-w-[180px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-55 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari aset..."
              className={`w-full pl-7 pr-2.5 py-1.5 rounded-lg text-xs border font-semibold outline-none transition ${
                isDark
                  ? 'bg-slate-800/80 border-slate-700/80 text-slate-100 placeholder-slate-400 focus:border-sky-500'
                  : 'bg-slate-200/80 border-slate-300/85 text-slate-900 placeholder-slate-500 focus:border-blue-600'
              }`}
            />
          </div>

          {/* Status Dropdown */}
          <FrostedGlassSelect
            value={statusFilter}
            isDark={isDark}
            onChange={(val) => setStatusFilter(val as any)}
            className="w-[96px] sm:w-[112px] shrink-0"
          >
            <option value="ALL">Status</option>
            <option value="Floating">Floating</option>
            <option value="Realized">Realized</option>
          </FrostedGlassSelect>

          {/* Custom Column Visibility Dropdown (Matches FrostedGlassSelect 100%) */}
          <button
            ref={columnTriggerRef}
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setIsColumnMenuOpen((prev) => !prev);
            }}
            className={`w-[98px] sm:w-[114px] shrink-0 inline-flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold outline-none transition cursor-pointer select-none ${triggerSurface}`}
            title="Sembunyikan atau tampilkan kolom tabel secara custom"
          >
            <span className="truncate text-left">
              Kolom ({activeColCount})
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 opacity-65 transition-transform duration-150 ${
                isColumnMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isColumnMenuOpen &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                ref={columnMenuRef}
                style={columnMenuStyle}
                className={`rounded-xl border p-1.5 transition-all duration-150 ${menuSurface}`}
              >
                <div className="flex items-center justify-between px-2 py-1.5 mb-1 border-b border-current/10">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-70">
                    Pilih Kolom ({activeColCount}/{ALL_COLUMNS.length})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        setVisibleColumns(COMPACT_VISIBLE_COLUMNS);
                      }}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md transition cursor-pointer ${
                        isDark
                          ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                          : 'bg-slate-300/80 hover:bg-slate-300 text-slate-800'
                      }`}
                    >
                      Ringkas
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        setVisibleColumns(DEFAULT_VISIBLE_COLUMNS);
                      }}
                      className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#2563eb] text-white hover:bg-[#1d4ed8] transition cursor-pointer"
                    >
                      Semua
                    </button>
                  </div>
                </div>

                <div className="max-h-64 overflow-y-auto space-y-0.5 pr-0.5">
                  {ALL_COLUMNS.map((col) => {
                    const checked = visibleColumns[col.key];
                    return (
                      <button
                        key={col.key}
                        type="button"
                        onClick={() => toggleColumn(col.key)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#2563eb] text-white font-bold'
                            : isDark
                            ? 'text-slate-100 hover:bg-slate-700/65 font-semibold opacity-75'
                            : 'text-slate-800 hover:bg-slate-300/70 font-semibold opacity-75'
                        }`}
                      >
                        <span className="truncate">{col.label}</span>
                        {checked && <Check className="w-3.5 h-3.5 shrink-0 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>,
              document.body
            )}
        </div>
      </div>

      {/* Uncontained Table Canvas */}
      <div className="overflow-x-auto no-scrollbar">
        <table className="w-full text-left text-xs whitespace-nowrap font-mono tabular-nums">
          <thead className="border-b border-current/10 uppercase tracking-wider text-[11px] opacity-60">
            <tr>
              {visibleColumns.type && <th className="py-2.5 pr-3 font-bold">Type</th>}
              {visibleColumns.asset && <th className="py-2.5 px-3 font-bold">Asset</th>}
              {visibleColumns.nominalIdr && (
                <th className="py-2.5 px-3 font-bold text-right">Nominal (IDR)</th>
              )}
              {visibleColumns.kurs && (
                <th className="py-2.5 px-3 font-bold text-center">Kurs IDR-USD</th>
              )}
              {visibleColumns.jumlah && (
                <th className="py-2.5 px-3 font-bold text-right">Jumlah</th>
              )}
              {visibleColumns.entryDate && <th className="py-2.5 px-3 font-bold">Entry Date</th>}
              {visibleColumns.exitDate && <th className="py-2.5 px-3 font-bold">Exit Date</th>}
              {visibleColumns.entryPrice && (
                <th className="py-2.5 px-3 font-bold text-right">Entry Price</th>
              )}
              {visibleColumns.exitPrice && (
                <th className="py-2.5 px-3 font-bold text-right">Exit Price</th>
              )}
              {visibleColumns.pnlPercent && (
                <th className="py-2.5 px-3 font-bold text-right">PnL (%)</th>
              )}
              {visibleColumns.spreadCost && (
                <th className="py-2.5 px-3 font-bold text-right">Spread 0.5%</th>
              )}
              {visibleColumns.labaBersih && (
                <th className="py-2.5 px-3 font-bold text-right">Laba Bersih</th>
              )}
              {visibleColumns.status && (
                <th className="py-2.5 px-3 font-bold text-center">Status</th>
              )}
              {visibleColumns.nilaiAset && (
                <th className="py-2.5 px-3 font-bold text-right">Nilai Aset</th>
              )}
              {visibleColumns.aksi && <th className="py-2.5 pl-3 font-bold text-center">Aksi</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-current/10">
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={Math.max(1, activeColCount)} className="py-8 text-center opacity-60 font-sans text-xs">
                  {sheetConnected
                    ? 'Tidak ada data transaksi yang sesuai filter atau pencarian.'
                    : 'Google Sheets belum terhubung (0 transaksi).'}
                </td>
              </tr>
            ) : (
              filteredRows.map((t) => {
                const isProfit = t.labaBersih >= 0;
                const isRealized = t.status === 'Realized';

                return (
                  <tr
                    key={t.id}
                    className="transition-colors hover:bg-current/[0.02]"
                  >
                    {/* Type */}
                    {visibleColumns.type && (
                      <td className="py-3 pr-3">
                        <span
                          className={`text-[11px] font-extrabold ${
                            t.type === 'BUY'
                              ? isDark
                                ? 'text-emerald-400'
                                : 'text-[#065f46]'
                              : isDark
                              ? 'text-rose-400'
                              : 'text-[#9f1239]'
                          }`}
                        >
                          {t.type}
                        </span>
                      </td>
                    )}

                    {/* Asset */}
                    {visibleColumns.asset && (
                      <td className="py-3 px-3 font-extrabold text-xs sm:text-[13px] tracking-tight">
                        {t.asset}
                      </td>
                    )}

                    {/* Nominal (IDR) */}
                    {visibleColumns.nominalIdr && (
                      <td className="py-3 px-3 text-right font-semibold">
                        {formatRupiah(t.nominalIdr)}
                      </td>
                    )}

                    {/* Kurs */}
                    {visibleColumns.kurs && (
                      <td className="py-3 px-3 text-center opacity-65">
                        {t.kurs > 1 ? t.kurs.toLocaleString('id-ID') : '—'}
                      </td>
                    )}

                    {/* Jumlah */}
                    {visibleColumns.jumlah && (
                      <td className="py-3 px-3 text-right opacity-85">
                        {t.jumlah.toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 6 })}
                      </td>
                    )}

                    {/* Entry Date */}
                    {visibleColumns.entryDate && (
                      <td className="py-3 px-3 opacity-80">
                        {t.entryDate || '—'}
                      </td>
                    )}

                    {/* Exit Date */}
                    {visibleColumns.exitDate && (
                      <td className="py-3 px-3 opacity-80">
                        {t.exitDate || '—'}
                      </td>
                    )}

                    {/* Entry Price */}
                    {visibleColumns.entryPrice && (
                      <td className="py-3 px-3 text-right opacity-85">
                        {formatPrice(t, t.entryPrice)}
                      </td>
                    )}

                    {/* Exit Price */}
                    {visibleColumns.exitPrice && (
                      <td className="py-3 px-3 text-right opacity-85">
                        {formatPrice(t, t.exitPrice)}
                      </td>
                    )}

                    {/* PnL (%) */}
                    {visibleColumns.pnlPercent && (
                      <td
                        className={`py-3 px-3 text-right font-bold ${
                          isProfit
                            ? isDark
                              ? 'text-emerald-400'
                              : 'text-[#065f46]'
                            : isDark
                            ? 'text-rose-400'
                            : 'text-[#9f1239]'
                        }`}
                      >
                        {t.pnlPercent >= 0 ? `+${t.pnlPercent}%` : `${t.pnlPercent}%`}
                      </td>
                    )}

                    {/* Spread 0.5% */}
                    {visibleColumns.spreadCost && (
                      <td className={`py-3 px-3 text-right ${isDark ? 'text-rose-400' : 'text-[#9f1239]'}`}>
                        {formatRupiah(t.spreadCost)}
                      </td>
                    )}

                    {/* Laba Bersih */}
                    {visibleColumns.labaBersih && (
                      <td
                        className={`py-3 px-3 text-right font-black ${
                          isProfit
                            ? isDark
                              ? 'text-emerald-400'
                              : 'text-[#065f46]'
                            : isDark
                            ? 'text-rose-400'
                            : 'text-[#9f1239]'
                        }`}
                      >
                        {isProfit ? `+${formatRupiah(t.labaBersih)}` : formatRupiah(t.labaBersih)}
                      </td>
                    )}

                    {/* Status (Clean Unboxed Typography) */}
                    {visibleColumns.status && (
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`text-[11px] font-bold ${
                            isRealized
                              ? isDark
                                ? 'text-blue-400'
                                : 'text-[#1d4ed8]'
                              : isDark
                              ? 'text-sky-400'
                              : 'text-[#0284c7]'
                          }`}
                        >
                          {isRealized ? 'Realized' : 'Floating'}
                        </span>
                      </td>
                    )}

                    {/* Nilai Aset */}
                    {visibleColumns.nilaiAset && (
                      <td className="py-3 px-3 text-right font-bold">
                        {t.nilaiAset > 0 ? formatRupiah(t.nilaiAset) : '—'}
                      </td>
                    )}

                    {/* Actions */}
                    {visibleColumns.aksi && (
                      <td className="py-3 pl-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => onOpenEditModal(t)}
                            className="p-1.5 rounded-lg hover:bg-current/10 opacity-65 hover:opacity-100 transition cursor-pointer"
                            title="Edit baris di Google Sheet"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onOpenDeleteModal(t)}
                            className="p-1.5 rounded-lg hover:bg-rose-500/15 opacity-65 hover:opacity-100 hover:text-rose-500 transition cursor-pointer"
                            title="Hapus baris dari Google Sheet"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
          {filteredRows.length > 0 && (
            <tfoot className="border-t border-current/20 font-mono tabular-nums text-xs font-bold">
              <tr>
                {ALL_COLUMNS.filter((c) => visibleColumns[c.key]).map((col, idx) => {
                  if (idx === 0) {
                    return (
                      <td
                        key={col.key}
                        className="pt-3.5 pb-1 pr-3 uppercase tracking-wider text-[11px] opacity-75"
                      >
                        Total ({filteredRows.length} Posisi)
                      </td>
                    );
                  }
                  if (col.key === 'nominalIdr') {
                    return (
                      <td key={col.key} className="pt-3.5 pb-1 px-3 text-right">
                        {formatRupiah(tableTotals.nominalIdr)}
                      </td>
                    );
                  }
                  if (col.key === 'spreadCost') {
                    return (
                      <td
                        key={col.key}
                        className={`pt-3.5 pb-1 px-3 text-right ${
                          isDark ? 'text-rose-400' : 'text-[#9f1239]'
                        }`}
                      >
                        {formatRupiah(tableTotals.spreadCost)}
                      </td>
                    );
                  }
                  if (col.key === 'labaBersih') {
                    return (
                      <td
                        key={col.key}
                        className={`pt-3.5 pb-1 px-3 text-right font-black ${
                          tableTotals.labaBersih >= 0
                            ? isDark
                              ? 'text-emerald-400'
                              : 'text-[#065f46]'
                            : isDark
                            ? 'text-rose-400'
                            : 'text-[#9f1239]'
                        }`}
                      >
                        {tableTotals.labaBersih >= 0
                          ? `+${formatRupiah(tableTotals.labaBersih)}`
                          : formatRupiah(tableTotals.labaBersih)}
                      </td>
                    );
                  }
                  if (col.key === 'status') {
                    return (
                      <td key={col.key} className="pt-3.5 pb-1 px-3 text-center text-[10px] opacity-65">
                        TOTAL
                      </td>
                    );
                  }
                  if (col.key === 'nilaiAset') {
                    return (
                      <td
                        key={col.key}
                        className="pt-3.5 pb-1 px-3 text-right font-black text-[#2563eb] dark:text-sky-400"
                      >
                        {formatRupiah(tableTotals.nilaiAsetFloating)}
                      </td>
                    );
                  }
                  return <td key={col.key} className="pt-3.5 pb-1 px-3" />;
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};
