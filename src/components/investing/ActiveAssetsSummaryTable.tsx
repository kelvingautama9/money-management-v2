'use client';

import React from 'react';
import { ActiveAssetSummary, TradeRecord } from '../../types';
import { formatRupiah } from '../../lib/sheetsApi';

interface ActiveAssetsSummaryTableProps {
  summaries?: ActiveAssetSummary[];
  trades?: TradeRecord[];
  isDark?: boolean;
  selectedAssetFilter?: string | null;
  onSelectAsset?: (asset: string | null) => void;
}

export const ActiveAssetsSummaryTable: React.FC<ActiveAssetsSummaryTableProps> = ({
  summaries = [],
  trades = [],
  isDark = true,
  selectedAssetFilter = null,
  onSelectAsset
}) => {
  // Compute active summaries from floating trades if summaries array is empty
  const activeItems = React.useMemo(() => {
    if (summaries && summaries.length > 0) return summaries;

    const floatingTrades = trades.filter((t) => t.status === 'Floating');
    const assetMap = new Map<
      string,
      {
        totalNominal: number;
        totalUnits: number;
        weightedEntryPriceSum: number;
        latestPrice: number;
        totalValue: number;
      }
    >();

    floatingTrades.forEach((t) => {
      const asset = t.asset.toUpperCase();
      const units = t.jumlah > 0 ? t.jumlah : 1;
      const existing = assetMap.get(asset) || {
        totalNominal: 0,
        totalUnits: 0,
        weightedEntryPriceSum: 0,
        latestPrice: 0,
        totalValue: 0
      };
      existing.totalNominal += t.nominalIdr;
      existing.totalUnits += units;
      existing.weightedEntryPriceSum += t.entryPrice * units;
      if (t.exitPrice > 0) {
        existing.latestPrice = t.exitPrice;
      } else if (existing.latestPrice === 0) {
        existing.latestPrice = t.entryPrice;
      }
      existing.totalValue += t.nilaiAset || t.nominalIdr + t.labaBersih;
      assetMap.set(asset, existing);
    });

    return Array.from(assetMap.entries()).map(([asset, data]) => {
      const avgBuy = data.totalUnits > 0 ? data.weightedEntryPriceSum / data.totalUnits : 0;
      const priceNow = data.latestPrice || avgBuy;
      const pnlPercent = avgBuy > 0 ? ((priceNow - avgBuy) / avgBuy) * 100 : 0;

      return {
        asset,
        avgBuy: Number(avgBuy.toFixed(2)),
        priceNow: Number(priceNow.toFixed(2)),
        pnlPercent: Number(pnlPercent.toFixed(2)),
        valueTotalIdr: Math.round(data.totalValue)
      };
    });
  }, [summaries, trades]);

  const grandTotalValue = React.useMemo(() => {
    return activeItems.reduce((acc, item) => acc + (Number(item.valueTotalIdr) || 0), 0);
  }, [activeItems]);

  const formatPrice = (asset: string, price: number) => {
    if (!price || price === 0) return '—';
    const up = asset.toUpperCase();
    if (up === 'GOLD' || up.includes('EMAS') || price >= 100000) {
      return formatRupiah(price);
    }
    return `$${price.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}`;
  };

  return (
    <div className="w-full pt-1 pb-5 border-b border-current/10 space-y-3.5">
      {/* Uncontained Header (No decorative clock logo, no outer box) */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-2.5 border-b border-current/10">
        <div className="flex items-baseline gap-2.5 flex-wrap">
          <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
            Ringkasan Aset Portofolio Aktif (Floating)
          </h3>
          <span className="text-xs font-mono opacity-60">
            · {activeItems.length} Aset Terbuka
          </span>
        </div>

        {selectedAssetFilter && (
          <button
            onClick={() => onSelectAsset && onSelectAsset(null)}
            className="text-xs font-bold text-[#2563eb] dark:text-sky-400 hover:underline cursor-pointer self-start sm:self-auto"
          >
            Reset Filter: {selectedAssetFilter} ×
          </button>
        )}
      </div>

      {/* Uncontained Table with Unboxed Asset Tickers */}
      <div className="overflow-x-auto no-scrollbar">
        <table className="w-full text-left text-xs whitespace-nowrap font-mono tabular-nums">
          <thead className="border-b border-current/10 uppercase tracking-wider text-[11px] opacity-60">
            <tr>
              <th className="py-2.5 pr-4 font-bold">Asset</th>
              <th className="py-2.5 px-4 font-bold text-right">Average Buy</th>
              <th className="py-2.5 px-4 font-bold text-right">Price Now</th>
              <th className="py-2.5 px-4 font-bold text-right">PnL (%)</th>
              <th className="py-2.5 pl-4 font-bold text-right">Value Total (IDR)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-current/10">
            {activeItems.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center opacity-60 font-sans text-xs">
                  Tidak ada posisi floating aktif saat ini. Seluruh posisi telah ditutup (Realized).
                </td>
              </tr>
            ) : (
              activeItems.map((item) => {
                const isSelected = selectedAssetFilter === item.asset;
                const isProfit = item.pnlPercent >= 0;

                return (
                  <tr
                    key={item.asset}
                    onClick={() => onSelectAsset && onSelectAsset(isSelected ? null : item.asset)}
                    className={`transition-colors cursor-pointer ${
                      isSelected
                        ? isDark
                          ? 'bg-sky-500/15'
                          : 'bg-blue-500/10'
                        : 'hover:bg-current/[0.02]'
                    }`}
                    title={`Klik untuk memfilter transaksi ${item.asset}`}
                  >
                    {/* Unboxed Asset Name (No Pill/Badge Container) */}
                    <td className="py-3 pr-4 font-extrabold text-xs sm:text-[13px] tracking-tight">
                      <span>{item.asset}</span>
                      {isSelected && (
                        <span className="ml-2 text-[10px] text-[#2563eb] dark:text-sky-400 font-semibold">
                          (Terpilih)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right opacity-80">
                      {formatPrice(item.asset, item.avgBuy)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold">
                      {formatPrice(item.asset, item.priceNow)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-extrabold ${
                        isProfit
                          ? isDark
                            ? 'text-emerald-400'
                            : 'text-[#065f46]'
                          : isDark
                          ? 'text-rose-400'
                          : 'text-[#9f1239]'
                      }`}
                    >
                      {isProfit ? `+${item.pnlPercent}%` : `${item.pnlPercent}%`}
                    </td>
                    <td className="py-3 pl-4 text-right font-extrabold text-xs sm:text-sm">
                      {formatRupiah(item.valueTotalIdr)}
                    </td>
                  </tr>
                );
              })
            )}

            {/* Grand Total Row (Clean Hairline Border, No Heavy Box) */}
            <tr className="border-t border-current/20">
              <td
                colSpan={4}
                className="pt-3.5 pb-1 pr-4 font-extrabold uppercase tracking-wider text-[11px] opacity-75"
              >
                Grand Total Nilai Aset Aktif
              </td>
              <td
                className={`pt-3.5 pb-1 pl-4 text-right font-black text-sm sm:text-base font-mono tabular-nums ${
                  isDark ? 'text-emerald-400' : 'text-[#065f46]'
                }`}
              >
                {formatRupiah(grandTotalValue)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
