'use client';

import React, { useState, useMemo } from 'react';
import { TradeRecord } from '../../types';

interface AssetPerformanceHeatmapProps {
  trades: TradeRecord[];
  isDark?: boolean;
  selectedAssetFilter?: string | null;
  onSelectAsset?: (asset: string | null) => void;
}

export type HeatmapScope = 'all' | 'floating' | 'realized';

export const AssetPerformanceHeatmap: React.FC<AssetPerformanceHeatmapProps> = ({
  trades = [],
  isDark = true,
  selectedAssetFilter = null,
  onSelectAsset
}) => {
  const [scope, setScope] = useState<HeatmapScope>('all');
  const [metricDisplay, setMetricDisplay] = useState<'percent' | 'nominal'>('percent');

  // Filter trades by scope
  const filteredTrades = useMemo(() => {
    if (scope === 'floating') return trades.filter((t) => t.status === 'Floating');
    if (scope === 'realized') return trades.filter((t) => t.status === 'Realized');
    return trades;
  }, [trades, scope]);

  // Aggregate by Ticker Asset
  const assetGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        asset: string;
        totalNominal: number;
        totalLaba: number;
        tradesCount: number;
        floatingCount: number;
        realizedCount: number;
      }
    >();

    filteredTrades.forEach((t) => {
      const asset = t.asset.toUpperCase();
      const existing = map.get(asset) || {
        asset,
        totalNominal: 0,
        totalLaba: 0,
        tradesCount: 0,
        floatingCount: 0,
        realizedCount: 0
      };

      existing.totalNominal += t.nominalIdr;
      existing.totalLaba += t.labaBersih;
      existing.tradesCount += 1;
      if (t.status === 'Floating') existing.floatingCount += 1;
      if (t.status === 'Realized') existing.realizedCount += 1;

      map.set(asset, existing);
    });

    const totalPortfolioNominal = Array.from(map.values()).reduce((sum, g) => sum + g.totalNominal, 0);

    const list = Array.from(map.values()).map((g) => {
      const roiPercent = g.totalNominal > 0 ? (g.totalLaba / g.totalNominal) * 100 : 0;
      const allocationPercent = totalPortfolioNominal > 0 ? (g.totalNominal / totalPortfolioNominal) * 100 : 0;

      return {
        ...g,
        roiPercent: Number(roiPercent.toFixed(2)),
        allocationPercent: Number(allocationPercent.toFixed(1))
      };
    });

    return list.sort((a, b) => b.roiPercent - a.roiPercent);
  }, [filteredTrades]);

  // Top Performer & Underperformer calculation
  const summaryStats = useMemo(() => {
    if (assetGroups.length === 0) return null;
    const sortedByRoi = [...assetGroups].sort((a, b) => b.roiPercent - a.roiPercent);
    const topPerformer = sortedByRoi[0];
    const underperformer = sortedByRoi[sortedByRoi.length - 1];
    const positiveCount = assetGroups.filter((g) => g.roiPercent >= 0).length;
    const positivePct = assetGroups.length > 0 ? Math.round((positiveCount / assetGroups.length) * 100) : 50;

    return {
      topPerformer,
      underperformer,
      positivePct
    };
  }, [assetGroups]);

  // Condensed format helper (e.g. "+Rp 2,24 Jt", "-Rp 1,4 Jt", "+Rp 431 Rb")
  const formatCondensed = (val: number, showPlus: boolean = true) => {
    const absVal = Math.abs(val);
    const sign = val >= 0 ? (showPlus ? '+' : '') : '-';
    if (absVal >= 1_000_000) {
      const jt = (absVal / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 2 });
      return `${sign}Rp ${jt} Jt`;
    }
    if (absVal >= 1_000) {
      const rb = Math.round(absVal / 1_000);
      return `${sign}Rp ${rb} Rb`;
    }
    return `${sign}Rp ${absVal}`;
  };

  return (
    <div className="w-full pt-1 pb-5 border-b border-current/10 space-y-4">
      {/* Uncontained Header (No decorative icon box, no outer card wrapper) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-current/10">
        <div className="space-y-1">
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
              Alokasi & Kinerja Aset
            </h3>
            {selectedAssetFilter && (
              <button
                onClick={() => onSelectAsset && onSelectAsset(null)}
                className="text-xs font-bold text-[#2563eb] dark:text-sky-400 hover:underline cursor-pointer"
              >
                Reset Filter ({selectedAssetFilter}) ×
              </button>
            )}
          </div>

          {summaryStats ? (
            <div className="flex items-center gap-2 flex-wrap text-xs font-mono tabular-nums opacity-75">
              {summaryStats.topPerformer && (
                <span>
                  Best:{' '}
                  <strong
                    className={
                      summaryStats.topPerformer.roiPercent >= 0
                        ? isDark
                          ? 'text-emerald-400'
                          : 'text-[#065f46]'
                        : isDark
                        ? 'text-rose-400'
                        : 'text-[#9f1239]'
                    }
                  >
                    {summaryStats.topPerformer.asset} (
                    {summaryStats.topPerformer.roiPercent >= 0 ? '+' : ''}
                    {summaryStats.topPerformer.roiPercent}%)
                  </strong>
                </span>
              )}
              {summaryStats.underperformer && summaryStats.underperformer.roiPercent < 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Worst:{' '}
                    <strong className={isDark ? 'text-rose-400' : 'text-[#9f1239]'}>
                      {summaryStats.underperformer.asset} ({summaryStats.underperformer.roiPercent}%)
                    </strong>
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                Win Rate: <strong>{summaryStats.positivePct}%</strong>
              </span>
            </div>
          ) : (
            <p className="text-xs opacity-65">
              Klik aset untuk memfilter transaksi di bawah
            </p>
          )}
        </div>

        {/* Functional Filter Controls */}
        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
          <div
            className={`p-0.5 rounded-lg border flex items-center text-xs font-semibold ${
              isDark ? 'bg-[#131822] border-white/10' : 'bg-black/[0.04] border-black/10'
            }`}
          >
            <button
              onClick={() => setScope('all')}
              className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                scope === 'all'
                  ? 'bg-[#1d4ed8] text-white'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua
            </button>
            <button
              onClick={() => setScope('floating')}
              className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                scope === 'floating'
                  ? 'bg-[#1d4ed8] text-white'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Floating
            </button>
            <button
              onClick={() => setScope('realized')}
              className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                scope === 'realized'
                  ? 'bg-[#1d4ed8] text-white'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Realized
            </button>
          </div>

          <button
            onClick={() => setMetricDisplay(metricDisplay === 'percent' ? 'nominal' : 'percent')}
            className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-bold transition cursor-pointer ${
              isDark
                ? 'bg-[#131822] border-white/10 text-slate-300 hover:bg-white/10'
                : 'bg-black/[0.04] border-black/10 text-slate-700 hover:bg-black/[0.08]'
            }`}
            title="Ganti tampilan utama (% ROI vs Nominal PnL)"
          >
            {metricDisplay === 'percent' ? '% ROI' : 'Rp PnL'}
          </button>
        </div>
      </div>

      {/* Compact Editorial Multi-Column Hairline List (Zero AI-Slop Colored Box Containers) */}
      {assetGroups.length === 0 ? (
        <div className="py-6 text-center text-xs opacity-65">
          Belum ada data kinerja aset pada filter ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8">
          {assetGroups.map((group) => {
            const isSelected = selectedAssetFilter === group.asset;
            const isProfit = group.roiPercent >= 0;
            const statusParts: string[] = [];
            if (group.floatingCount > 0) statusParts.push(`${group.floatingCount} Open`);
            if (group.realizedCount > 0) statusParts.push(`${group.realizedCount} Closed`);
            const positionLabel =
              statusParts.length > 0 ? statusParts.join(', ') : `${group.tradesCount} Posisi`;

            return (
              <div
                key={group.asset}
                onClick={() => onSelectAsset && onSelectAsset(isSelected ? null : group.asset)}
                className={`py-2.5 border-b border-current/10 flex items-center justify-between gap-3 cursor-pointer select-none transition-colors ${
                  isSelected
                    ? isDark
                      ? 'bg-sky-500/15 px-2.5 -mx-2.5 rounded-lg'
                      : 'bg-blue-500/10 px-2.5 -mx-2.5 rounded-lg'
                    : 'hover:bg-current/[0.02]'
                }`}
              >
                {/* Left: Ticker + Allocation & Position Metadata */}
                <div className="min-w-0">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xs sm:text-[13px] font-extrabold tracking-tight font-mono">
                      {group.asset}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums opacity-60">
                      · {group.allocationPercent}%
                    </span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums opacity-55 block mt-0.5 truncate">
                    {positionLabel} · Entry {formatCondensed(group.totalNominal, false)}
                  </span>
                </div>

                {/* Right: Primary & Secondary Return (Tabular Nums) */}
                <div className="text-right shrink-0 font-mono tabular-nums">
                  {metricDisplay === 'percent' ? (
                    <>
                      <span
                        className={`text-xs sm:text-sm font-black block ${
                          isProfit
                            ? isDark
                              ? 'text-emerald-400'
                              : 'text-[#065f46]'
                            : isDark
                            ? 'text-rose-400'
                            : 'text-[#9f1239]'
                        }`}
                      >
                        {isProfit ? `+${group.roiPercent}%` : `${group.roiPercent}%`}
                      </span>
                      <span className="text-[11px] opacity-65 block mt-0.5">
                        {formatCondensed(group.totalLaba)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span
                        className={`text-xs sm:text-sm font-black block ${
                          isProfit
                            ? isDark
                              ? 'text-emerald-400'
                              : 'text-[#065f46]'
                            : isDark
                            ? 'text-rose-400'
                            : 'text-[#9f1239]'
                        }`}
                      >
                        {formatCondensed(group.totalLaba)}
                      </span>
                      <span className="text-[11px] opacity-65 block mt-0.5">
                        {isProfit ? `+${group.roiPercent}%` : `${group.roiPercent}%`}
                      </span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
