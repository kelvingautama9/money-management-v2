'use client';

import React, { useState, useMemo } from 'react';
import { TradeRecord, TradeStatus } from '../../types';
import { formatRupiah } from '../../lib/sheetsApi';
import {
  Search,
  Download,
  Edit2,
  Trash2,
  ChevronDown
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

export const TradeLedgerTable: React.FC<TradeLedgerTableProps> = ({
  trades = [],
  isDark = true,
  sheetTitle = 'INVESTMENT',
  sheetConnected = false,
  selectedAssetFilter = null,
  onClearAssetFilter,
  onOpenEditModal,
  onOpenDeleteModal
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TradeStatus>('ALL');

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

  // Export to CSV
  const handleExportCSV = () => {
    if (trades.length === 0) return;
    const headers = [
      'Type',
      'Asset',
      'Nominal (IDR)',
      'Kurs IDR-USD',
      'Jumlah',
      'Entry Date',
      'Exit Date',
      'Entry Price',
      'Exit Price',
      'PnL (%)',
      'Spread 0.5%',
      'Laba Bersih',
      'Status',
      'Nilai Aset'
    ];

    const rows = filteredRows.map((t) => [
      t.type,
      t.asset,
      t.nominalIdr,
      t.kurs > 1 ? t.kurs : '',
      t.jumlah,
      t.entryDate,
      t.exitDate || '',
      t.entryPrice,
      t.exitPrice || '',
      `${t.pnlPercent}%`,
      t.spreadCost,
      t.labaBersih,
      t.status,
      t.status === 'Floating' ? t.nilaiAset : ''
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Jurnal_${sheetTitle}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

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

  return (
    <div className="w-full pt-1 pb-4 space-y-4">
      {/* Uncontained Table Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 pb-3 border-b border-current/10">
        <div className="flex items-baseline gap-2.5 flex-wrap">
          <h2 className="text-sm sm:text-base font-extrabold tracking-tight">
            Rekap Transaksi Tab {sheetTitle}
          </h2>
          <span className="text-xs font-mono tabular-nums opacity-60">
            · {trades.length} baris transaksi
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

        {/* Controls: Search, Status Dropdown, Download CSV */}
        <div className="flex items-center gap-2 flex-wrap self-start lg:self-auto">
          {/* Search Input */}
          <div className="relative min-w-[180px] sm:min-w-[210px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari aset (NVDA, GOLD)..."
              className={`w-full pl-8 pr-3 py-1.5 rounded-lg text-xs border font-medium outline-none transition ${
                isDark
                  ? 'bg-[#131822] border-white/10 text-white placeholder-slate-500 focus:border-sky-500'
                  : 'bg-white/70 border-black/15 text-slate-900 placeholder-slate-400 focus:border-blue-600'
              }`}
            />
          </div>

          {/* Status Dropdown */}
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className={`border text-xs rounded-lg px-3 py-1.5 outline-none font-semibold cursor-pointer appearance-none pr-7 ${
                isDark
                  ? 'bg-[#131822] border-white/10 text-slate-200'
                  : 'bg-white/70 border-black/15 text-slate-700'
              }`}
            >
              <option value="ALL">Semua Status</option>
              <option value="Floating">Floating Saja</option>
              <option value="Realized">Realized Saja</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
          </div>

          {/* Download CSV Button */}
          <button
            onClick={handleExportCSV}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              isDark
                ? 'bg-[#131822] border-white/10 text-slate-300 hover:text-white hover:bg-white/10'
                : 'bg-white/70 border-black/15 text-slate-700 hover:text-slate-900 hover:bg-black/5'
            }`}
            title="Unduh seluruh rekap CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Uncontained Table Canvas */}
      <div className="overflow-x-auto no-scrollbar">
        <table className="w-full text-left text-xs whitespace-nowrap font-mono tabular-nums">
          <thead className="border-b border-current/10 uppercase tracking-wider text-[11px] opacity-60">
            <tr>
              <th className="py-2.5 pr-3 font-bold">Type</th>
              <th className="py-2.5 px-3 font-bold">Asset</th>
              <th className="py-2.5 px-3 font-bold text-right">Nominal (IDR)</th>
              <th className="py-2.5 px-3 font-bold text-center">Kurs IDR-USD</th>
              <th className="py-2.5 px-3 font-bold text-right">Jumlah</th>
              <th className="py-2.5 px-3 font-bold">Entry Date</th>
              <th className="py-2.5 px-3 font-bold">Exit Date</th>
              <th className="py-2.5 px-3 font-bold text-right">Entry Price</th>
              <th className="py-2.5 px-3 font-bold text-right">Exit Price</th>
              <th className="py-2.5 px-3 font-bold text-right">PnL (%)</th>
              <th className="py-2.5 px-3 font-bold text-right">Spread 0.5%</th>
              <th className="py-2.5 px-3 font-bold text-right">Laba Bersih</th>
              <th className="py-2.5 px-3 font-bold text-center">Status</th>
              <th className="py-2.5 px-3 font-bold text-right">Nilai Aset</th>
              <th className="py-2.5 pl-3 font-bold text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-current/10">
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={15} className="py-8 text-center opacity-60 font-sans text-xs">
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

                    {/* Asset */}
                    <td className="py-3 px-3 font-extrabold text-xs sm:text-[13px] tracking-tight">
                      {t.asset}
                    </td>

                    {/* Nominal (IDR) */}
                    <td className="py-3 px-3 text-right font-semibold">
                      {formatRupiah(t.nominalIdr)}
                    </td>

                    {/* Kurs */}
                    <td className="py-3 px-3 text-center opacity-65">
                      {t.kurs > 1 ? t.kurs.toLocaleString('id-ID') : '—'}
                    </td>

                    {/* Jumlah */}
                    <td className="py-3 px-3 text-right opacity-85">
                      {t.jumlah.toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 6 })}
                    </td>

                    {/* Entry Date */}
                    <td className="py-3 px-3 opacity-80">
                      {t.entryDate || '—'}
                    </td>

                    {/* Exit Date */}
                    <td className="py-3 px-3 opacity-80">
                      {t.exitDate || '—'}
                    </td>

                    {/* Entry Price */}
                    <td className="py-3 px-3 text-right opacity-85">
                      {formatPrice(t, t.entryPrice)}
                    </td>

                    {/* Exit Price */}
                    <td className="py-3 px-3 text-right opacity-85">
                      {formatPrice(t, t.exitPrice)}
                    </td>

                    {/* PnL (%) */}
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

                    {/* Spread 0.5% */}
                    <td className={`py-3 px-3 text-right ${isDark ? 'text-rose-400' : 'text-[#9f1239]'}`}>
                      {formatRupiah(t.spreadCost)}
                    </td>

                    {/* Laba Bersih */}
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

                    {/* Status (Clean Unboxed Typography) */}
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

                    {/* Nilai Aset */}
                    <td className="py-3 px-3 text-right font-bold">
                      {t.nilaiAset > 0 ? formatRupiah(t.nilaiAset) : '—'}
                    </td>

                    {/* Actions */}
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
                  </tr>
                );
              })
            )}
          </tbody>
          {filteredRows.length > 0 && (
            <tfoot className="border-t border-current/20 font-mono tabular-nums text-xs font-bold">
              <tr>
                <td colSpan={2} className="pt-3.5 pb-1 pr-3 uppercase tracking-wider text-[11px] opacity-75">
                  Total Rekap ({filteredRows.length} Posisi)
                </td>
                <td className="pt-3.5 pb-1 px-3 text-right">
                  {formatRupiah(tableTotals.nominalIdr)}
                </td>
                <td colSpan={7} className="pt-3.5 pb-1 px-3 text-right text-[11px] font-normal opacity-65">
                  Modal Aktif (Floating): {formatRupiah(tableTotals.modalFloating)}
                </td>
                <td className={`pt-3.5 pb-1 px-3 text-right ${isDark ? 'text-rose-400' : 'text-[#9f1239]'}`}>
                  {formatRupiah(tableTotals.spreadCost)}
                </td>
                <td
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
                <td className="pt-3.5 pb-1 px-3 text-center text-[10px] opacity-65">
                  TOTAL
                </td>
                <td className="pt-3.5 pb-1 px-3 text-right font-black text-[#2563eb] dark:text-sky-400">
                  {formatRupiah(tableTotals.nilaiAsetFloating)}
                </td>
                <td className="pt-3.5 pb-1 pl-3" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};
