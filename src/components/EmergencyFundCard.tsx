import React, { useState } from 'react';
import { GlassSettings, EmergencyFund } from '../types';
import { formatRupiah } from '../lib/sheetsApi';
import { Calculator, ChevronDown, ChevronUp } from 'lucide-react';

interface EmergencyFundCardProps {
  fund: EmergencyFund;
  settings: GlassSettings;
  monthlyExpenseBaseline?: number;
}

export const EmergencyFundCard: React.FC<EmergencyFundCardProps> = ({
  fund,
  settings,
  monthlyExpenseBaseline = 2000000
}) => {
  const [monthlyContribution, setMonthlyContribution] = useState<number>(500000);
  const [showSim, setShowSim] = useState<boolean>(false);

  const isDark = settings.themeMode === 'dark';

  const percent =
    fund.persentase !== undefined && fund.persentase > 0
      ? fund.persentase
      : fund.target > 0
      ? Math.min(100, Number(((fund.current / fund.target) * 100).toFixed(1)))
      : 0;
  const shortfall =
    fund.kekurangan !== undefined && fund.kekurangan !== 0
      ? Math.abs(fund.kekurangan)
      : Math.max(0, fund.target - fund.current);
  const runwayMonths = monthlyExpenseBaseline > 0 ? (fund.current / monthlyExpenseBaseline).toFixed(1) : '0';
  const monthsToTarget = monthlyContribution > 0 ? Math.ceil(shortfall / monthlyContribution) : 0;

  return (
    <div className="py-2 space-y-5 border-t border-slate-200 dark:border-white/10 pt-6">
      {/* Header (Containerless) */}
      <div className="flex items-baseline justify-between gap-3 pb-3 border-b border-slate-200 dark:border-white/10">
        <div>
          <div className="flex items-baseline gap-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              Dana Darurat
            </h3>
            <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
              • {percent}% Tercapai
            </span>
          </div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            {fund.accountName || 'Seabank'}
          </p>
        </div>
      </div>

      {/* Containerless 3-Column Metrics Strip Separated by Hairlines */}
      <div className="py-1 pb-5 border-b border-slate-200 dark:border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-y-4 sm:gap-y-0 sm:divide-x divide-slate-200 dark:divide-white/10">
        {/* Dana Tersedia Saat Ini */}
        <div className="sm:pr-6 min-w-0">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1 truncate">
            Dana Tersedia Saat Ini
          </span>
          <h4
            className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white font-mono tracking-tight tabular-nums truncate"
            title={formatRupiah(fund.current)}
          >
            {formatRupiah(fund.current)}
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block truncate">
            Runway: <strong className="text-slate-800 dark:text-slate-200 font-semibold">{runwayMonths} Bulan</strong>
          </span>
        </div>

        {/* Target Ideal (6 Bulan) */}
        <div className="pt-3 sm:pt-0 sm:px-6 border-t sm:border-t-0 border-slate-200 dark:border-white/10 min-w-0">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1 truncate">
            Target Ideal (6 Bulan)
          </span>
          <h4
            className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white font-mono tracking-tight tabular-nums truncate"
            title={formatRupiah(fund.target)}
          >
            {formatRupiah(fund.target)}
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block truncate">
            Standar aman 6x pengeluaran
          </span>
        </div>

        {/* Kekurangan Dana */}
        <div className="pt-3 sm:pt-0 sm:pl-6 border-t sm:border-t-0 border-slate-200 dark:border-white/10 min-w-0">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1 truncate">
            Kekurangan Dana
          </span>
          <div
            className={`text-xl sm:text-2xl font-extrabold font-mono tracking-tight tabular-nums truncate ${
              shortfall > 0
                ? 'text-[#9f1239] dark:text-rose-400'
                : 'text-[#065f46] dark:text-emerald-400'
            }`}
            title={shortfall > 0 ? `-${formatRupiah(shortfall)}` : formatRupiah(0)}
          >
            {shortfall > 0 ? `-${formatRupiah(shortfall)}` : formatRupiah(0)}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block truncate">
            {shortfall > 0 ? 'Isi bertahap dari sisa gaji' : 'Target dana darurat terpenuhi'}
          </span>
        </div>
      </div>

      {/* Symmetrical Progress Section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="font-semibold text-slate-600 dark:text-slate-400 truncate">
            Progres Dana Darurat
          </span>
          <span className="font-mono font-bold text-slate-900 dark:text-slate-200 text-right tabular-nums shrink-0">
            {percent}% dari {formatRupiah(fund.target)}
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-slate-900 dark:bg-sky-400 transition-all duration-500"
            style={{ width: `${percent > 0 ? Math.max(3, percent) : 0}%` }}
          />
        </div>
      </div>

      {/* Kalkulator Target Moved to Bottom */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowSim(!showSim)}
          className={`w-full py-3 px-4 rounded-2xl backdrop-blur-2xl border flex items-center justify-between gap-3 text-xs font-bold transition-all cursor-pointer ${
            isDark
              ? 'bg-gradient-to-r from-white/[0.10] via-white/[0.06] to-white/[0.03] hover:from-white/[0.14] hover:to-white/[0.07] border-white/15 text-white'
              : 'bg-gradient-to-r from-white/80 via-white/60 to-slate-100/70 hover:from-white/95 hover:to-white/80 border-slate-200/90 text-slate-900 shadow-2xs'
          }`}
        >
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 opacity-75 shrink-0" />
            <span>{showSim ? 'Tutup Kalkulator Target' : 'Kalkulator Target'}</span>
          </div>
          {showSim ? (
            <ChevronUp className="w-4 h-4 opacity-60 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 opacity-60 shrink-0" />
          )}
        </button>

        {showSim && (
          <div className="mt-3 pt-4 border-t border-slate-200 dark:border-white/10 space-y-3 animate-in fade-in duration-150">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="w-full sm:w-1/2">
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1.5">
                  Alokasi Tabungan Bulanan:{' '}
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {formatRupiah(monthlyContribution)}/bln
                  </strong>
                </label>
                <input
                  type="range"
                  min="200000"
                  max="2000000"
                  step="100000"
                  value={monthlyContribution}
                  onChange={(e) => setMonthlyContribution(Number(e.target.value))}
                  className="w-full accent-slate-900 dark:accent-sky-400 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-lg cursor-pointer"
                />
              </div>
              <div className="w-full sm:w-1/2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Dengan menabung <strong className="font-mono text-slate-900 dark:text-white">{formatRupiah(monthlyContribution)}</strong> per bulan, target {formatRupiah(fund.target)} tercapai dalam{' '}
                <strong className="text-slate-900 dark:text-white font-bold">{monthsToTarget} bulan</strong> (~{(monthsToTarget / 12).toFixed(1)} tahun).
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
