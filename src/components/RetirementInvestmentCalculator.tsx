import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { GlassSettings } from '../types';
import { triggerHaptic } from '../lib/haptics';
import {
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Download,
  RotateCcw,
  RefreshCw
} from 'lucide-react';

interface RetirementInvestmentCalculatorProps {
  settings: GlassSettings;
  currentNetWorth?: number;
  currentInvestment?: number;
  currentMonthlyExpense?: number;
  currentMonthlySavings?: number;
  onBack?: () => void;
  isOpen?: boolean;
  onClose?: () => void;
}

const formatRupiah = (val: number): string => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(Math.round(val));
};

const formatCommas = (val: number | string): string => {
  if (val === '' || val === null || val === undefined) return '';
  const clean = String(val).replace(/[^0-9]/g, '');
  if (clean === '') return '';
  const num = Number(clean);
  if (isNaN(num)) return '';
  return new Intl.NumberFormat('en-US').format(Math.round(num));
};

export const RetirementInvestmentCalculator: React.FC<RetirementInvestmentCalculatorProps> = ({
  settings,
  currentNetWorth = 0,
  currentInvestment = 0,
  currentMonthlyExpense = 0,
  currentMonthlySavings = 0,
  isOpen
}) => {
  if (isOpen === false) return null;

  const isDark = settings?.themeMode === 'dark';

  const [activeTab, setActiveTab] = useState<'overview' | 'timeline'>('overview');
  const [timelineMode, setTimelineMode] = useState<'5year' | 'yearly'>('5year');
  const [copied, setCopied] = useState<boolean>(false);

  // Core Numeric Parameters
  const initialExpenseVal = currentMonthlyExpense > 0 ? Math.round(currentMonthlyExpense) : 4000000;
  const initialFundVal =
    currentInvestment > 0
      ? Math.round(currentInvestment)
      : currentNetWorth > 0
      ? Math.round(currentNetWorth)
      : 50000000;
  const initialContribVal = currentMonthlySavings > 0 ? Math.round(currentMonthlySavings) : 2000000;

  const [monthlyExpense, setMonthlyExpense] = useState<number>(initialExpenseVal);
  const [monthlyExpenseInput, setMonthlyExpenseInput] = useState<string>(() =>
    formatCommas(initialExpenseVal)
  );

  const [currentAge, setCurrentAge] = useState<number>(25);
  const [currentAgeInput, setCurrentAgeInput] = useState<string>('25');

  const [retirementAge, setRetirementAge] = useState<number>(60);
  const [retirementAgeInput, setRetirementAgeInput] = useState<string>('60');

  const [inflationRate, setInflationRate] = useState<number>(4);

  const [initialFund, setInitialFund] = useState<number>(initialFundVal);
  const [initialFundInput, setInitialFundInput] = useState<string>(() =>
    formatCommas(initialFundVal)
  );

  const [monthlyContribution, setMonthlyContribution] = useState<number>(initialContribVal);
  const [monthlyContributionInput, setMonthlyContributionInput] = useState<string>(() =>
    formatCommas(initialContribVal)
  );

  const [expectedReturnRate, setExpectedReturnRate] = useState<number>(8);

  // Guard against mobile virtual keyboard opening on scroll or range slider release
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const isTouchScrollingOrSlidingRef = useRef<boolean>(false);
  const lastScrollOrSlideTimeRef = useRef<number>(0);

  const blurActiveTextInput = useCallback(() => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      const el = document.activeElement as HTMLInputElement;
      if (el.tagName === 'INPUT' && el.type !== 'range') {
        el.blur();
      }
    }
  }, []);

  const markSliderOrScrollActivity = useCallback(() => {
    isTouchScrollingOrSlidingRef.current = true;
    lastScrollOrSlideTimeRef.current = Date.now();
    blurActiveTextInput();
  }, [blurActiveTextInput]);

  useEffect(() => {
    const handleWindowScroll = () => {
      lastScrollOrSlideTimeRef.current = Date.now();
      blurActiveTextInput();
    };
    window.addEventListener('scroll', handleWindowScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener('scroll', handleWindowScroll, { capture: true } as any);
    };
  }, [blurActiveTextInput]);

  const handleContainerTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length > 0) {
      touchStartPosRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY
      };
      isTouchScrollingOrSlidingRef.current = false;
    }
  };

  const handleContainerTouchMove = (e: React.TouchEvent) => {
    if (!touchStartPosRef.current || e.touches.length === 0) return;
    const dx = Math.abs(e.touches[0].clientX - touchStartPosRef.current.x);
    const dy = Math.abs(e.touches[0].clientY - touchStartPosRef.current.y);
    if (dx > 6 || dy > 6) {
      markSliderOrScrollActivity();
    }
  };

  const handleContainerTouchEnd = () => {
    if (isTouchScrollingOrSlidingRef.current) {
      lastScrollOrSlideTimeRef.current = Date.now();
      blurActiveTextInput();
    }
    touchStartPosRef.current = null;
  };

  const handleTextInputFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    if (
      isTouchScrollingOrSlidingRef.current ||
      Date.now() - lastScrollOrSlideTimeRef.current < 380
    ) {
      e.currentTarget.blur();
    }
  };

  const handleSyncRealPortfolio = () => {
    triggerHaptic('success');
    const syncedVal =
      currentInvestment > 0
        ? Math.round(currentInvestment)
        : currentNetWorth > 0
        ? Math.round(currentNetWorth)
        : initialFund;
    setInitialFund(syncedVal);
    setInitialFundInput(formatCommas(syncedVal));
  };

  const handleReset = () => {
    triggerHaptic('light');
    const expVal = currentMonthlyExpense > 0 ? Math.round(currentMonthlyExpense) : 4000000;
    const fundVal = currentInvestment > 0 ? Math.round(currentInvestment) : 50000000;
    const contribVal = currentMonthlySavings > 0 ? Math.round(currentMonthlySavings) : 2000000;

    setMonthlyExpense(expVal);
    setMonthlyExpenseInput(formatCommas(expVal));
    setCurrentAge(25);
    setCurrentAgeInput('25');
    setRetirementAge(60);
    setRetirementAgeInput('60');
    setInflationRate(4);
    setInitialFund(fundVal);
    setInitialFundInput(formatCommas(fundVal));
    setMonthlyContribution(contribVal);
    setMonthlyContributionInput(formatCommas(contribVal));
    setExpectedReturnRate(8);
  };

  // Mathematical Formulas (4% Rule, Inflation & Annuity Compounding)
  const calculations = useMemo(() => {
    const safeCurrentAge = Math.max(1, currentAge);
    const safeRetirementAge = Math.max(safeCurrentAge + 1, retirementAge);
    const yearsToRetire = Math.max(1, safeRetirementAge - safeCurrentAge);
    const monthsToRetire = yearsToRetire * 12;

    const futureMonthlyExpense = monthlyExpense * Math.pow(1 + inflationRate / 100, yearsToRetire);
    const futureAnnualExpense = futureMonthlyExpense * 12;

    // 4% Rule: Annual Expense at Retirement * 25
    const retirementFundNeeded = futureAnnualExpense * 25;

    const monthlyRate = expectedReturnRate / 100 / 12;
    const futureInitialFund = initialFund * Math.pow(1 + monthlyRate, monthsToRetire);

    let futureContributions = 0;
    if (monthlyRate > 0) {
      futureContributions =
        monthlyContribution *
        ((Math.pow(1 + monthlyRate, monthsToRetire) - 1) / monthlyRate) *
        (1 + monthlyRate);
    } else {
      futureContributions = monthlyContribution * monthsToRetire;
    }

    const totalAccumulated = futureInitialFund + futureContributions;
    const totalPrincipal = initialFund + monthlyContribution * monthsToRetire;
    const totalInterest = Math.max(0, totalAccumulated - totalPrincipal);

    const principalPct = totalAccumulated > 0 ? Math.round((totalPrincipal / totalAccumulated) * 100) : 0;
    const interestPct = totalAccumulated > 0 ? Math.max(0, 100 - principalPct) : 0;

    const difference = totalAccumulated - retirementFundNeeded;
    const isTargetAchieved = difference >= 0;
    const coverageRatio =
      retirementFundNeeded > 0
        ? Math.min(999, Math.round((totalAccumulated / retirementFundNeeded) * 100))
        : 100;

    let additionalMonthlyNeeded = 0;
    if (!isTargetAchieved && difference < 0) {
      const deficit = Math.abs(difference);
      if (monthlyRate > 0) {
        additionalMonthlyNeeded =
          deficit /
          (((Math.pow(1 + monthlyRate, monthsToRetire) - 1) / monthlyRate) * (1 + monthlyRate));
      } else {
        additionalMonthlyNeeded = deficit / monthsToRetire;
      }
    }

    const safeMonthlyWithdrawalAtRetirement = (totalAccumulated * 0.04) / 12;

    return {
      yearsToRetire,
      monthsToRetire,
      monthlyExpenseAtRetirement: futureMonthlyExpense,
      annualExpenseAtRetirement: futureAnnualExpense,
      retirementFundNeeded,
      totalAccumulated,
      totalPrincipal,
      totalInterest,
      principalPct,
      interestPct,
      difference,
      isTargetAchieved,
      coverageRatio,
      additionalMonthlyNeeded,
      safeMonthlyWithdrawalAtRetirement
    };
  }, [
    monthlyExpense,
    currentAge,
    retirementAge,
    inflationRate,
    initialFund,
    monthlyContribution,
    expectedReturnRate
  ]);

  // Timeline Projection Milestones
  const timelineMilestones = useMemo(() => {
    const points: Array<{
      year: number;
      age: number;
      total: number;
      pokok: number;
      bunga: number;
      pctOfTarget: number;
    }> = [];

    const years = calculations.yearsToRetire;
    const monthlyRate = expectedReturnRate / 100 / 12;

    for (let y = 1; y <= years; y++) {
      const shouldInclude =
        timelineMode === 'yearly' ? true : y === 1 || y % 5 === 0 || y === years;

      if (shouldInclude) {
        const m = y * 12;
        const lump = initialFund * Math.pow(1 + monthlyRate, m);
        let cont = 0;
        if (monthlyRate > 0) {
          cont =
            monthlyContribution *
            ((Math.pow(1 + monthlyRate, m) - 1) / monthlyRate) *
            (1 + monthlyRate);
        } else {
          cont = monthlyContribution * m;
        }
        const tot = lump + cont;
        const pok = initialFund + monthlyContribution * m;
        const bng = Math.max(0, tot - pok);
        const pct =
          calculations.retirementFundNeeded > 0
            ? Math.round((tot / calculations.retirementFundNeeded) * 100)
            : 0;

        points.push({
          year: y,
          age: currentAge + y,
          total: tot,
          pokok: pok,
          bunga: bng,
          pctOfTarget: pct
        });
      }
    }
    return points;
  }, [
    calculations.yearsToRetire,
    calculations.retirementFundNeeded,
    initialFund,
    monthlyContribution,
    expectedReturnRate,
    currentAge,
    timelineMode
  ]);

  const handleCopySummary = () => {
    const text = `SIMULASI DANA PENSIUN & INVESTASI (ATURAN 4%)
Usia: ${currentAge} thn -> Pensiun: ${retirementAge} thn (${calculations.yearsToRetire} thn)
Pengeluaran Saat Ini: ${formatRupiah(monthlyExpense)}/bln (Inflasi ${inflationRate}%/thn)
Target Dana Pensiun (4% Rule): ${formatRupiah(calculations.retirementFundNeeded)}
Proyeksi Akumulasi: ${formatRupiah(calculations.totalAccumulated)}
Passive Income Aman: ${formatRupiah(calculations.safeMonthlyWithdrawalAtRetirement)}/bln
Status: ${calculations.isTargetAchieved ? 'SURPLUS' : 'DEFISIT'} (${calculations.coverageRatio}%)`;

    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      triggerHaptic('success');
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleDownload = () => {
    const text = `LAPORAN SIMULASI DANA PENSIUN (ATURAN 4%)
Tanggal: ${new Date().toLocaleDateString('id-ID')}
Target Usia Pensiun: ${retirementAge} Tahun (Horizon ${calculations.yearsToRetire} Tahun)
--------------------------------------------------
Pengeluaran Saat Ini: ${formatRupiah(monthlyExpense)} / bulan
Asumsi Inflasi: ${inflationRate}% / tahun
Pengeluaran Saat Pensiun: ${formatRupiah(calculations.monthlyExpenseAtRetirement)} / bulan
Kebutuhan Dana Pensiun (4% Rule): ${formatRupiah(calculations.retirementFundNeeded)}

Modal Awal: ${formatRupiah(initialFund)}
Investasi Bulanan: ${formatRupiah(monthlyContribution)} / bulan
Target Return: ${expectedReturnRate}% / tahun
Total Akumulasi Saat Pensiun: ${formatRupiah(calculations.totalAccumulated)}
- Modal Pokok: ${formatRupiah(calculations.totalPrincipal)} (${calculations.principalPct}%)
- Bunga Majemuk: ${formatRupiah(calculations.totalInterest)} (${calculations.interestPct}%)

Status: ${calculations.isTargetAchieved ? 'SURPLUS' : 'DEFISIT'} (${calculations.isTargetAchieved ? '+' : '-'}${formatRupiah(Math.abs(calculations.difference))})
Passive Income Bulanan Aman: ${formatRupiah(calculations.safeMonthlyWithdrawalAtRetirement)} / bulan
`;

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Simulasi-Pensiun-${retirementAge}Thn.txt`;
    a.click();
    URL.revokeObjectURL(url);
    triggerHaptic('success');
  };

  return (
    <div
      className="w-full max-w-6xl mx-auto px-2 sm:px-4 py-2"
      onTouchStart={handleContainerTouchStart}
      onTouchMove={handleContainerTouchMove}
      onTouchEnd={handleContainerTouchEnd}
    >
      {/* CLEAN 2-COLUMN MINIMALIST LAYOUT (NO HEADER BANNER, NO LOGO, NO PRESETS, NO EXCESSIVE CONTAINERS) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* ================= LEFT COLUMN: PARAMETER INPUT (5 COLS) ================= */}
        <div className="lg:col-span-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-current/10">
            <span className="text-xs font-extrabold uppercase tracking-wider opacity-75">
              Parameter Simulasi
            </span>

            <div className="flex items-center gap-3">
              {currentInvestment > 0 && (
                <button
                  type="button"
                  onClick={handleSyncRealPortfolio}
                  className="text-[11px] font-bold text-[#2563eb] dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                  title="Terapkan nilai portofolio saat ini ke modal awal"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Pakai Portofolio</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleReset}
                className="text-[11px] font-bold opacity-65 hover:opacity-100 flex items-center gap-1 cursor-pointer"
                title="Reset parameter"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Un-boxed Parameter List Separated Only by Thin Divider Lines */}
          <div className="divide-y divide-current/10 border-b border-current/10">
            {/* 1. Pengeluaran Bulanan & Inflasi */}
            <div className="py-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">Pengeluaran Bulanan</span>
                <span className="font-mono text-[11px] opacity-65">
                  {formatRupiah(monthlyExpense * 12)} / thn
                </span>
              </div>

              <div className="flex items-center border-b border-current/20 focus-within:border-[#2563eb] pb-1.5 transition">
                <span className="text-sm font-bold opacity-60 mr-2 select-none">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={monthlyExpenseInput}
                  onFocus={handleTextInputFocus}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^0-9]/g, '');
                    if (digits === '') {
                      setMonthlyExpenseInput('');
                      setMonthlyExpense(0);
                    } else {
                      const num = Number(digits);
                      setMonthlyExpense(num);
                      setMonthlyExpenseInput(formatCommas(num));
                    }
                  }}
                  className="w-full bg-transparent font-mono font-black text-lg outline-none"
                  placeholder="0"
                />
              </div>

              <div
                className="pt-2 space-y-1.5"
                onTouchStart={markSliderOrScrollActivity}
                onPointerDown={markSliderOrScrollActivity}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="opacity-75 font-medium">Asumsi Inflasi Tahunan</span>
                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                    {inflationRate}% / thn
                  </span>
                </div>
                <div className="py-1">
                  <input
                    type="range"
                    min="1"
                    max="10"
                    step="0.5"
                    value={inflationRate}
                    onTouchStart={markSliderOrScrollActivity}
                    onTouchEnd={markSliderOrScrollActivity}
                    onChange={(e) => {
                      markSliderOrScrollActivity();
                      setInflationRate(Number(e.target.value));
                    }}
                    className="w-full accent-[#2563eb] h-1.5 rounded-lg cursor-pointer bg-current/15"
                  />
                </div>
              </div>
            </div>

            {/* 2. Horizon Waktu & Usia (Clean 2-Col Without Nested Boxes) */}
            <div className="py-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">Usia & Target Pensiun</span>
                <span className="font-mono text-[11px] font-bold text-[#2563eb] dark:text-blue-400">
                  Horizon {calculations.yearsToRetire} Tahun ({calculations.monthsToRetire} Bln)
                </span>
              </div>

              <div className="grid grid-cols-2 divide-x divide-current/10 pt-1">
                <div className="pr-4 space-y-2">
                  <span className="text-[11px] opacity-70 block">Usia Sekarang</span>
                  <div className="flex items-baseline gap-1">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={currentAgeInput}
                      onFocus={handleTextInputFocus}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
                        setCurrentAgeInput(digits);
                        if (digits !== '') {
                          setCurrentAge(Number(digits));
                        }
                      }}
                      onBlur={() => {
                        const parsed = Number(currentAgeInput);
                        const validAge = !currentAgeInput || isNaN(parsed) || parsed < 1 ? 25 : Math.min(85, parsed);
                        setCurrentAge(validAge);
                        setCurrentAgeInput(String(validAge));
                        if (retirementAge <= validAge) {
                          const nextRetire = validAge + 1;
                          setRetirementAge(nextRetire);
                          setRetirementAgeInput(String(nextRetire));
                        }
                      }}
                      placeholder="25"
                      className="w-12 bg-transparent font-mono font-black text-xl outline-none border-b border-current/20 focus:border-[#2563eb]"
                    />
                    <span className="text-xs opacity-65">thn</span>
                  </div>
                  <div
                    className="py-1"
                    onTouchStart={markSliderOrScrollActivity}
                    onPointerDown={markSliderOrScrollActivity}
                  >
                    <input
                      type="range"
                      min="17"
                      max="70"
                      value={currentAge}
                      onTouchStart={markSliderOrScrollActivity}
                      onTouchEnd={markSliderOrScrollActivity}
                      onChange={(e) => {
                        markSliderOrScrollActivity();
                        const val = Number(e.target.value);
                        setCurrentAge(val);
                        setCurrentAgeInput(String(val));
                        if (retirementAge <= val) {
                          setRetirementAge(val + 1);
                          setRetirementAgeInput(String(val + 1));
                        }
                      }}
                      className="w-full accent-[#2563eb] h-1.5 rounded-lg cursor-pointer bg-current/15"
                    />
                  </div>
                </div>

                <div className="pl-4 space-y-2">
                  <span className="text-[11px] opacity-70 block">Target Pensiun</span>
                  <div className="flex items-baseline gap-1">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={retirementAgeInput}
                      onFocus={handleTextInputFocus}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
                        setRetirementAgeInput(digits);
                        if (digits !== '') {
                          setRetirementAge(Number(digits));
                        }
                      }}
                      onBlur={() => {
                        const parsed = Number(retirementAgeInput);
                        const minRetire = Math.max(1, currentAge) + 1;
                        const validRetire =
                          !retirementAgeInput || isNaN(parsed) || parsed < minRetire
                            ? Math.max(minRetire, 60)
                            : Math.min(95, parsed);
                        setRetirementAge(validRetire);
                        setRetirementAgeInput(String(validRetire));
                      }}
                      placeholder="60"
                      className="w-12 bg-transparent font-mono font-black text-xl outline-none border-b border-current/20 focus:border-[#2563eb]"
                    />
                    <span className="text-xs opacity-65">thn</span>
                  </div>
                  <div
                    className="py-1"
                    onTouchStart={markSliderOrScrollActivity}
                    onPointerDown={markSliderOrScrollActivity}
                  >
                    <input
                      type="range"
                      min={Math.max(1, currentAge) + 1}
                      max="80"
                      value={Math.max(Math.max(1, currentAge) + 1, retirementAge)}
                      onTouchStart={markSliderOrScrollActivity}
                      onTouchEnd={markSliderOrScrollActivity}
                      onChange={(e) => {
                        markSliderOrScrollActivity();
                        const val = Number(e.target.value);
                        setRetirementAge(val);
                        setRetirementAgeInput(String(val));
                      }}
                      className="w-full accent-[#2563eb] h-1.5 rounded-lg cursor-pointer bg-current/15"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Modal Investasi Awal */}
            <div className="py-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">Modal Investasi Awal Saat Ini</span>
              </div>
              <div className="flex items-center border-b border-current/20 focus-within:border-[#2563eb] pb-1.5 transition">
                <span className="text-sm font-bold opacity-60 mr-2 select-none">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={initialFundInput}
                  onFocus={handleTextInputFocus}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^0-9]/g, '');
                    if (digits === '') {
                      setInitialFundInput('');
                      setInitialFund(0);
                    } else {
                      const num = Number(digits);
                      setInitialFund(num);
                      setInitialFundInput(formatCommas(num));
                    }
                  }}
                  className="w-full bg-transparent font-mono font-black text-lg outline-none"
                  placeholder="0"
                />
              </div>
            </div>

            {/* 4. Investasi Rutin Bulanan & Return Tahunan */}
            <div className="py-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">Investasi Rutin per Bulan</span>
                <span className="font-mono text-[11px] opacity-65">
                  {formatRupiah(monthlyContribution * 12)} / thn
                </span>
              </div>

              <div className="flex items-center border-b border-current/20 focus-within:border-[#2563eb] pb-1.5 transition">
                <span className="text-sm font-bold opacity-60 mr-2 select-none">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={monthlyContributionInput}
                  onFocus={handleTextInputFocus}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^0-9]/g, '');
                    if (digits === '') {
                      setMonthlyContributionInput('');
                      setMonthlyContribution(0);
                    } else {
                      const num = Number(digits);
                      setMonthlyContribution(num);
                      setMonthlyContributionInput(formatCommas(num));
                    }
                  }}
                  className="w-full bg-transparent font-mono font-black text-lg outline-none"
                  placeholder="0"
                />
              </div>

              <div
                className="pt-2 space-y-1.5"
                onTouchStart={markSliderOrScrollActivity}
                onPointerDown={markSliderOrScrollActivity}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="opacity-75 font-medium">Target Return Portofolio</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {expectedReturnRate}% / thn
                  </span>
                </div>
                <div className="py-1">
                  <input
                    type="range"
                    min="4"
                    max="18"
                    step="0.5"
                    value={expectedReturnRate}
                    onTouchStart={markSliderOrScrollActivity}
                    onTouchEnd={markSliderOrScrollActivity}
                    onChange={(e) => {
                      markSliderOrScrollActivity();
                      setExpectedReturnRate(Number(e.target.value));
                    }}
                    className="w-full accent-emerald-500 h-1.5 rounded-lg cursor-pointer bg-current/15"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ================= RIGHT COLUMN: HASIL PROYEKSI & DANA PENSIUN (7 COLS, MINIMAL CONTAINER) ================= */}
        <div className="lg:col-span-7 space-y-5 min-w-0">
          {/* Top Minimalist Tab Bar: Flush Underline without Wrapping Collision */}
          <div className="flex items-center gap-6 border-b border-current/10">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setActiveTab('overview');
              }}
              className={`pb-2.5 -mb-px text-xs sm:text-[13px] font-extrabold transition-colors cursor-pointer border-b-2 ${
                activeTab === 'overview'
                  ? 'border-[#2563eb] text-[#2563eb] dark:text-blue-400 dark:border-blue-400'
                  : 'border-transparent opacity-55 hover:opacity-100'
              }`}
            >
              Ringkasan Proyeksi
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setActiveTab('timeline');
              }}
              className={`pb-2.5 -mb-px text-xs sm:text-[13px] font-extrabold transition-colors cursor-pointer border-b-2 ${
                activeTab === 'timeline'
                  ? 'border-[#2563eb] text-[#2563eb] dark:text-blue-400 dark:border-blue-400'
                  : 'border-transparent opacity-55 hover:opacity-100'
              }`}
            >
              Timeline Tahunan ({timelineMilestones.length})
            </button>
          </div>

          {/* 1. HERO TARGET DANA PENSIUN (Un-boxed, Clean Hierarchical Typography) */}
          <div className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider opacity-65">
                  Kebutuhan Dana Pensiun (Aturan 4%)
                </span>
              </div>

              <div
                className={`text-3xl sm:text-4xl font-mono font-black tracking-tight tabular-nums leading-tight ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                {formatRupiah(calculations.retirementFundNeeded)}
              </div>

              <div
                className={`text-xs font-mono font-bold inline-flex items-center gap-1.5 pt-0.5 ${
                  calculations.isTargetAchieved
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {calculations.isTargetAchieved ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Cakupan {calculations.coverageRatio}% (Surplus)</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span>Cakupan {calculations.coverageRatio}% (Defisit)</span>
                  </>
                )}
              </div>
            </div>

            {/* Clean Left-Right Aligned Supporting Metadata Rows */}
            <div className="pt-2.5 border-t border-current/10 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="opacity-65">Status Selisih Target:</span>
                <span
                  className={`font-mono font-bold tabular-nums text-right ${
                    calculations.isTargetAchieved
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {calculations.isTargetAchieved
                    ? `Surplus +${formatRupiah(calculations.difference)}`
                    : `Kurang -${formatRupiah(Math.abs(calculations.difference))}`}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="opacity-65">Pengeluaran Usia {retirementAge}:</span>
                <strong className="font-mono font-bold tabular-nums text-right">
                  {formatRupiah(calculations.annualExpenseAtRetirement)}/thn
                </strong>
              </div>
            </div>
          </div>

          {/* 2. PRIMARY COMPARISON ROW (Symmetrical Dividers on Both Mobile & Desktop) */}
          <div className="border-y border-current/10 grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-current/10">
            <div className="py-4 sm:pr-5">
              <span className="text-[11px] font-bold uppercase tracking-wider opacity-65 block">
                Proyeksi Akumulasi Portofolio
              </span>
              <span className="text-2xl font-mono font-black tracking-tight tabular-nums block mt-1">
                {formatRupiah(calculations.totalAccumulated)}
              </span>
              <span className="text-[11px] opacity-65 block mt-1">
                Estimasi total aset pada usia {retirementAge} tahun
              </span>
            </div>

            <div className="py-4 sm:pl-5">
              <span className="text-[11px] font-bold uppercase tracking-wider opacity-65 block">
                Passive Income Bulanan Aman
              </span>
              <span className="text-2xl font-mono font-black tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400 block mt-1">
                {formatRupiah(calculations.safeMonthlyWithdrawalAtRetirement)}
              </span>
              <span className="text-[11px] opacity-65 block mt-1">
                Penarikan rutin 4% per tahun tanpa menggerus pokok
              </span>
            </div>
          </div>

          {/* 3. TAB CONTENT: OVERVIEW vs TIMELINE (No Heavy Card Containers) */}
          {activeTab === 'overview' ? (
            <div className="space-y-5">
              {/* Komposisi Modal Pokok vs Bunga Majemuk */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold">Struktur Komposisi Aset</span>
                  <span className="font-mono text-[11px] opacity-75 tabular-nums">
                    Pokok {calculations.principalPct}% • Bunga Majemuk {calculations.interestPct}%
                  </span>
                </div>

                <div className="w-full h-2 rounded-full bg-current/10 overflow-hidden flex">
                  <div
                    style={{ width: `${Math.max(4, calculations.principalPct)}%` }}
                    className="h-full bg-[#2563eb] transition-all duration-300"
                  />
                  <div
                    style={{ width: `${Math.max(4, calculations.interestPct)}%` }}
                    className="h-full bg-emerald-500 transition-all duration-300"
                  />
                </div>

                <div className="space-y-1.5 pt-0.5 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#2563eb] shrink-0" />
                      <span className="opacity-75">Modal Pokok:</span>
                    </div>
                    <strong className="font-mono font-bold tabular-nums">
                      {formatRupiah(calculations.totalPrincipal)}
                    </strong>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      <span className="opacity-75">Bunga Majemuk:</span>
                    </div>
                    <strong className="font-mono font-bold tabular-nums">
                      {formatRupiah(calculations.totalInterest)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* 3 Supporting Metrics Row Separated by Thin Divider Lines */}
              <div className="border-y border-current/10 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-current/10 text-xs">
                <div className="py-2.5 sm:py-3.5 sm:pr-4 flex items-center justify-between sm:block">
                  <span className="text-[11px] opacity-65 block">Pengeluaran Saat Pensiun</span>
                  <span className="font-mono font-extrabold text-sm block sm:mt-0.5 tabular-nums">
                    {formatRupiah(calculations.monthlyExpenseAtRetirement)}/bln
                  </span>
                </div>

                <div className="py-2.5 sm:py-3.5 sm:px-4 flex items-center justify-between sm:block">
                  <span className="text-[11px] opacity-65 block">Compounding Multiplier</span>
                  <span className="font-mono font-extrabold text-sm block sm:mt-0.5 tabular-nums">
                    {(calculations.totalAccumulated / Math.max(1, calculations.totalPrincipal)).toFixed(1)}x Lipat
                  </span>
                </div>

                <div className="py-2.5 sm:py-3.5 sm:pl-4 flex items-center justify-between sm:block">
                  <span className="text-[11px] opacity-65 block">Frekuensi Investasi</span>
                  <span className="font-mono font-extrabold text-sm block sm:mt-0.5 tabular-nums">
                    {calculations.monthsToRetire} Bulan
                  </span>
                </div>
              </div>

              {/* Actionable Deficit Note if Not Achieved */}
              {!calculations.isTargetAchieved && (
                <div className="text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between gap-2 py-1">
                  <span>Rekomendasi tambahan investasi rutin untuk menutup defisit:</span>
                  <strong className="font-mono tabular-nums shrink-0">
                    +{formatRupiah(calculations.additionalMonthlyNeeded)} / bln
                  </strong>
                </div>
              )}
            </div>
          ) : (
            /* TIMELINE MILESTONES (Clean Divider List With Compact Mode Switcher & Tabular Row Alignment) */
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-current/10 text-[11px]">
                <span className="font-bold uppercase tracking-wider opacity-60">
                  Interval Timeline ({timelineMilestones.length})
                </span>
                <div className="inline-flex items-center gap-2.5 font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setTimelineMode('5year');
                    }}
                    className={`cursor-pointer transition-colors ${
                      timelineMode === '5year'
                        ? 'text-[#2563eb] dark:text-blue-400 underline underline-offset-4 decoration-2'
                        : 'opacity-50 hover:opacity-85'
                    }`}
                  >
                    Per 5 Tahun
                  </button>
                  <span className="opacity-25">/</span>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setTimelineMode('yearly');
                    }}
                    className={`cursor-pointer transition-colors ${
                      timelineMode === 'yearly'
                        ? 'text-[#2563eb] dark:text-blue-400 underline underline-offset-4 decoration-2'
                        : 'opacity-50 hover:opacity-85'
                    }`}
                  >
                    Per Tahun
                  </button>
                </div>
              </div>

              <div className="divide-y divide-current/10 border-b border-current/10 max-h-80 overflow-y-auto pr-1">
                {timelineMilestones.map((m) => {
                  const isAchieved = m.pctOfTarget >= 100;
                  return (
                    <div
                      key={m.year}
                      className="py-3 space-y-1 text-xs"
                    >
                      {/* Baris 1: Tahun & Usia di kiri, Total Akumulasi sejajar di kanan */}
                      <div className="flex items-baseline justify-between gap-3">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-extrabold text-xs sm:text-[13px]">
                            Tahun ke-{m.year}
                          </span>
                          <span className="text-[11px] opacity-60">
                            (Usia {m.age} thn)
                          </span>
                        </div>
                        <span className="font-mono font-black text-sm tabular-nums text-right shrink-0">
                          {formatRupiah(m.total)}
                        </span>
                      </div>

                      {/* Baris 2: Pokok di kiri, Persentase Target di kanan */}
                      <div className="flex items-center justify-between gap-3 text-[11px]">
                        <div className="flex items-center">
                          <span className="w-12 opacity-60">Pokok:</span>
                          <span className="font-mono font-semibold opacity-85 tabular-nums">
                            {formatRupiah(m.pokok)}
                          </span>
                        </div>
                        <span
                          className={`font-mono font-bold tabular-nums text-right shrink-0 ${
                            isAchieved
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'opacity-60'
                          }`}
                        >
                          {m.pctOfTarget}% target
                        </span>
                      </div>

                      {/* Baris 3: Bunga sejajar lurus tepat di bawah angka Pokok */}
                      <div className="flex items-center justify-between gap-3 text-[11px]">
                        <div className="flex items-center">
                          <span className="w-12 opacity-60">Bunga:</span>
                          <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {formatRupiah(m.bunga)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Minimalist Action Links (No Outer Box Container) */}
          <div className="flex items-center justify-end gap-4 pt-1 text-xs">
            <button
              type="button"
              onClick={handleCopySummary}
              className="font-bold opacity-75 hover:opacity-100 flex items-center gap-1.5 transition cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Ringkasan Tersalin' : 'Salin Ringkasan'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="font-bold text-[#2563eb] dark:text-blue-400 hover:underline flex items-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Rencana (.txt)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
