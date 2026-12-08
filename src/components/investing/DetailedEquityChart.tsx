'use client';

import React, { useState, useMemo } from 'react';
import { TradeRecord } from '../../types';
import { formatRupiah } from '../../lib/sheetsApi';
import {
  ComposedChart,
  Line,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine
} from 'recharts';

interface DetailedEquityChartProps {
  trades: TradeRecord[];
  isDark?: boolean;
  sheetConnected?: boolean;
}

export const DetailedEquityChart: React.FC<DetailedEquityChartProps> = ({
  trades = [],
  isDark = true,
  sheetConnected = true
}) => {
  const [chartType, setChartType] = useState<'line' | 'bar'>('line');

  // Chronological curve of realized trades sorted by exit date, culminating in the current floating accumulator
  const lineChartData = useMemo(() => {
    const realizedTrades = trades
      .filter((t) => t.status === 'Realized')
      .sort((a, b) => (a.exitDate || a.entryDate).localeCompare(b.exitDate || b.entryDate));

    let cumulativeProfit = 0;
    const points: Array<{
      date: string;
      label: string;
      cummulativePnl: number;
      tradePnl: number;
      asset: string;
      isFloating?: boolean;
      isLast?: boolean;
    }> = [];

    realizedTrades.forEach((t) => {
      cumulativeProfit += t.labaBersih;
      let dateLabel = t.exitDate || t.entryDate;
      try {
        const d = new Date(dateLabel);
        if (!isNaN(d.getTime())) {
          dateLabel = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
        }
      } catch (e) {}

      points.push({
        date: dateLabel,
        label: `${t.asset} (${dateLabel})`,
        cummulativePnl: cumulativeProfit,
        tradePnl: t.labaBersih,
        asset: t.asset
      });
    });

    const floatingTrades = trades.filter((t) => t.status === 'Floating');
    const totalFloatingProfit = floatingTrades.reduce((acc, t) => acc + t.labaBersih, 0);
    const finalTotalWithFloating = cumulativeProfit + totalFloatingProfit;

    points.push({
      date: 'Saat Ini',
      label: 'Saat Ini (Floating Aktif)',
      cummulativePnl: finalTotalWithFloating,
      tradePnl: totalFloatingProfit,
      asset: 'FLOATING',
      isFloating: true,
      isLast: true
    });

    return points;
  }, [trades]);

  // High, Low, Last trade metrics for the sub-stats row
  const chartMetrics = useMemo(() => {
    if (!sheetConnected || trades.length === 0) {
      return {
        high: 0,
        low: 0,
        totalRealized: 0,
        totalFloating: 0,
        totalLaba: 0,
        netRoi: 0,
        lastTrade: null,
        peakDate: ''
      };
    }

    const values = lineChartData.map((p) => p.cummulativePnl);
    const high = values.length > 0 ? Math.max(...values) : 0;
    const low = values.length > 0 ? Math.min(...values) : 0;

    const realizedTrades = trades.filter((t) => t.status === 'Realized');
    const floatingTrades = trades.filter((t) => t.status === 'Floating');

    const totalRealized = realizedTrades.reduce((s, t) => s + t.labaBersih, 0);
    const totalFloating = floatingTrades.reduce((s, t) => s + t.labaBersih, 0);
    const totalLaba = totalRealized + totalFloating;

    const lastTrade = trades.length > 0 ? trades[trades.length - 1] : null;

    const totalModalFloating = floatingTrades.reduce((s, t) => s + t.nominalIdr, 0);
    const netRoi = totalModalFloating > 0 ? (totalLaba / totalModalFloating) * 100 : 0;

    let peakDate = '';
    let maxVal = -Infinity;
    lineChartData.forEach((p) => {
      if (p.cummulativePnl > maxVal) {
        maxVal = p.cummulativePnl;
        peakDate = p.date;
      }
    });

    return {
      high,
      low,
      totalRealized,
      totalFloating,
      totalLaba,
      netRoi: Number(netRoi.toFixed(2)),
      lastTrade,
      peakDate
    };
  }, [trades, lineChartData, sheetConnected]);

  // Bar Chart Data (Individual Trades)
  const barChartData = useMemo(() => {
    return trades.map((t, idx) => ({
      id: t.id,
      index: idx + 1,
      asset: t.asset,
      pnl: t.labaBersih,
      pnlPercent: t.pnlPercent,
      nominal: t.nominalIdr,
      status: t.status
    }));
  }, [trades]);

  const formatYAxis = (val: number) => {
    const absVal = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (absVal >= 1_000_000) {
      const jt = (absVal / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 });
      return `${sign}Rp ${jt} Jt`;
    }
    if (absVal >= 1_000) {
      const rb = Math.round(absVal / 1_000);
      return `${sign}Rp ${rb} Rb`;
    }
    return `${sign}Rp ${absVal}`;
  };

  const CustomLineTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div
          className={`p-3 rounded-xl text-xs shadow-lg border font-mono tabular-nums ${
            isDark
              ? 'bg-[#131822] border-white/15 text-white'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          <div className="flex items-center justify-between gap-3 mb-1.5 pb-1 border-b border-current/10">
            <span className="font-bold">{data.label}</span>
            {data.isFloating && (
              <span className="text-[10px] font-bold text-sky-500">Floating Aktif</span>
            )}
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-4">
              <span className="opacity-70">Kumulatif Laba:</span>
              <strong className={data.cummulativePnl >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                {data.cummulativePnl >= 0 ? `+${formatRupiah(data.cummulativePnl)}` : formatRupiah(data.cummulativePnl)}
              </strong>
            </div>
            {data.asset !== 'FLOATING' && (
              <div className="flex items-center justify-between gap-4 text-[11px]">
                <span className="opacity-70">Laba Posisi Ini:</span>
                <span className={data.tradePnl >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                  {data.tradePnl >= 0 ? `+${formatRupiah(data.tradePnl)}` : formatRupiah(data.tradePnl)}
                </span>
              </div>
            )}
          </div>
        </div>
      );
    }
    return null;
  };

  const CustomBarTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div
          className={`p-3 rounded-xl text-xs shadow-lg border font-mono tabular-nums ${
            isDark
              ? 'bg-[#131822] border-white/15 text-white'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          <div className="flex items-center justify-between gap-3 mb-1.5 pb-1 border-b border-current/10">
            <span className="font-bold">
              #{data.index} {data.asset}
            </span>
            <span className="text-[10px] font-bold opacity-75">{data.status}</span>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-4">
              <span className="opacity-70">Laba Bersih:</span>
              <strong className={data.pnl >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                {data.pnl >= 0 ? `+${formatRupiah(data.pnl)}` : formatRupiah(data.pnl)}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-4 text-[11px]">
              <span className="opacity-70">Return:</span>
              <span className={data.pnlPercent >= 0 ? 'text-emerald-500 font-bold' : 'text-rose-500 font-bold'}>
                {data.pnlPercent >= 0 ? `+${data.pnlPercent}%` : `${data.pnlPercent}%`}
              </span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="w-full pt-1 pb-5 border-b border-current/10 space-y-4">
      {/* Uncontained Top Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-baseline gap-1.5 flex-wrap">
            <span>Laba Bersih</span>
            <span className="text-[10px] font-semibold normal-case tracking-normal text-slate-500 dark:text-slate-400">
              (Realized + Floating)
            </span>
          </h2>

          {/* Big Number + Clean Unboxed Net ROI Text (Zero Container Badge) */}
          <div className="flex flex-wrap items-baseline gap-3">
            <span
              className={`text-3xl sm:text-4xl font-black font-mono tabular-nums tracking-tight leading-none ${
                chartMetrics.totalLaba >= 0
                  ? isDark
                    ? 'text-emerald-400'
                    : 'text-[#047857]'
                  : isDark
                  ? 'text-rose-400'
                  : 'text-[#be123c]'
              }`}
            >
              {chartMetrics.totalLaba >= 0
                ? `+${formatRupiah(chartMetrics.totalLaba)}`
                : formatRupiah(chartMetrics.totalLaba)}
            </span>

            <span
              className={`text-xs sm:text-sm font-mono font-extrabold tabular-nums ${
                chartMetrics.netRoi >= 0
                  ? isDark
                    ? 'text-emerald-400'
                    : 'text-[#047857]'
                  : isDark
                  ? 'text-rose-400'
                  : 'text-[#be123c]'
              }`}
            >
              {chartMetrics.netRoi >= 0 ? `+${chartMetrics.netRoi}%` : `${chartMetrics.netRoi}%`}{' '}
              <span className="text-[11px] font-medium opacity-65">Net ROI</span>
            </span>
          </div>
        </div>

        {/* Clean Compact Segmented View Toggle */}
        <div
          className={`p-0.5 rounded-lg border inline-flex items-center gap-0.5 self-start sm:self-auto ${
            isDark ? 'bg-[#131822] border-white/10' : 'bg-black/[0.04] border-black/10'
          }`}
        >
          <button
            onClick={() => setChartType('line')}
            className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              chartType === 'line'
                ? 'bg-[#1d4ed8] text-white'
                : isDark
                ? 'text-slate-400 hover:text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kurva Akumulasi
          </button>
          <button
            onClick={() => setChartType('bar')}
            className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              chartType === 'bar'
                ? 'bg-[#1d4ed8] text-white'
                : isDark
                ? 'text-slate-400 hover:text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hasil Per Transaksi
          </button>
        </div>
      </div>

      {/* Sub-stats Strip — Symmetrical 4-Item Grid (2x2 on Mobile, 4-Col on Desktop) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 pt-2.5 pb-1 border-t border-current/10 font-mono tabular-nums">
        <div className="flex flex-col">
          <span className="text-[10px] font-sans font-semibold text-slate-500 dark:text-slate-400">
            Realized
          </span>
          <strong
            className={`text-[11px] sm:text-xs font-extrabold mt-0.5 ${
              isDark ? 'text-emerald-400' : 'text-[#047857]'
            }`}
          >
            {formatRupiah(chartMetrics.totalRealized)}
          </strong>
        </div>

        <div className="flex flex-col">
          <span className="text-[10px] font-sans font-semibold text-slate-500 dark:text-slate-400">
            Floating
          </span>
          <strong
            className={`text-[11px] sm:text-xs font-extrabold mt-0.5 ${
              chartMetrics.totalFloating >= 0
                ? isDark
                  ? 'text-emerald-400'
                  : 'text-[#047857]'
                : isDark
                ? 'text-rose-400'
                : 'text-[#be123c]'
            }`}
          >
            {formatRupiah(chartMetrics.totalFloating)}
          </strong>
        </div>

        <div className="flex flex-col">
          <span className="text-[10px] font-sans font-semibold text-slate-500 dark:text-slate-400">
            High
          </span>
          <strong className="text-[11px] sm:text-xs font-extrabold text-[#2563eb] dark:text-sky-400 mt-0.5">
            {formatYAxis(chartMetrics.high)}
          </strong>
        </div>

        <div className="flex flex-col">
          <span className="text-[10px] font-sans font-semibold text-slate-500 dark:text-slate-400">
            Low
          </span>
          <strong className="text-[11px] sm:text-xs font-extrabold text-slate-800 dark:text-slate-200 mt-0.5">
            {formatYAxis(chartMetrics.low)}
          </strong>
        </div>
      </div>

      {/* Symmetric Uncontained Chart Canvas */}
      <div className="h-60 sm:h-72 w-full">
        {chartType === 'line' ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={lineChartData}
              margin={{ top: 14, right: 16, left: 4, bottom: 6 }}
            >
              <CartesianGrid
                strokeDasharray="4 8"
                stroke={isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.07)'}
                vertical={false}
              />

              {chartMetrics.peakDate && (
                <ReferenceLine
                  x={chartMetrics.peakDate}
                  stroke={isDark ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.2)'}
                  strokeDasharray="3 3"
                />
              )}

              <ReferenceLine y={0} stroke={isDark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.18)'} />

              <XAxis
                dataKey="date"
                stroke={isDark ? '#64748b' : '#94a3b8'}
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                width={68}
                stroke={isDark ? '#64748b' : '#94a3b8'}
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={formatYAxis}
              />

              <Tooltip content={<CustomLineTooltip />} />

              <Line
                type="monotone"
                dataKey="cummulativePnl"
                stroke={isDark ? '#38bdf8' : '#2563eb'}
                strokeWidth={2.5}
                dot={(props: any) => {
                  const { cx, cy, payload } = props;
                  if (payload.isLast) {
                    return (
                      <circle
                        key={cx}
                        cx={cx}
                        cy={cy}
                        r={4.5}
                        fill="#2563eb"
                        stroke="#ffffff"
                        strokeWidth={2}
                      />
                    );
                  }
                  return (
                    <circle
                      key={cx}
                      cx={cx}
                      cy={cy}
                      r={3}
                      fill={isDark ? '#38bdf8' : '#2563eb'}
                      stroke={isDark ? '#0f172a' : '#ffffff'}
                      strokeWidth={1.5}
                    />
                  );
                }}
                activeDot={{ r: 5.5, fill: '#2563eb', stroke: '#ffffff', strokeWidth: 2 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={barChartData}
              margin={{ top: 14, right: 16, left: 4, bottom: 6 }}
            >
              <CartesianGrid
                strokeDasharray="4 8"
                stroke={isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.07)'}
                vertical={false}
              />

              <ReferenceLine y={0} stroke={isDark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.18)'} />

              <XAxis
                dataKey="asset"
                stroke={isDark ? '#64748b' : '#94a3b8'}
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                width={68}
                stroke={isDark ? '#64748b' : '#94a3b8'}
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={formatYAxis}
              />

              <Tooltip content={<CustomBarTooltip />} />

              <Bar dataKey="pnl" radius={[4, 4, 0, 0]}>
                {barChartData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={entry.pnl >= 0 ? '#059669' : '#e11d48'}
                  />
                ))}
              </Bar>
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
};
