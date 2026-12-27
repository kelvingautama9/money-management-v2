import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { GlassSettings, AccountBalance } from '../types';
import { MONTH_FULL_NAMES, suggestNextMonthTab, getMonthlyTabsSorted } from '../lib/dateUtils';
import { FrostedGlassSelect } from './ui/FrostedGlassSelect';
import { triggerHaptic } from '../lib/haptics';
import { X, CalendarPlus, CheckCircle2, AlertCircle, Sparkles, Loader2 } from 'lucide-react';

interface NewMonthModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: GlassSettings;
  availableSheets: string[];
  currentSheetName: string;
  accounts: AccountBalance[];
  isGoogleConnected: boolean;
  onCreateMonth: (params: {
    sourceTab: string;
    newTabTitle: string;
    monthLabel: string;
    cleanTransactions: boolean;
  }) => Promise<void>;
}

export const NewMonthModal: React.FC<NewMonthModalProps> = ({
  isOpen,
  onClose,
  settings,
  availableSheets,
  currentSheetName,
  accounts,
  isGoogleConnected,
  onCreateMonth
}) => {
  const theme = settings.themeMode || 'beige';
  const isDark = theme === 'dark';

  const suggestion = useMemo(
    () => suggestNextMonthTab(availableSheets, currentSheetName),
    [availableSheets, currentSheetName]
  );

  const [selectedMonth, setSelectedMonth] = useState<number>(suggestion.month);
  const [selectedYear, setSelectedYear] = useState<number>(suggestion.year);
  const [sourceTab, setSourceTab] = useState<string>(suggestion.sourceTab);
  const [cleanTransactions, setCleanTransactions] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedMonth(suggestion.month);
      setSelectedYear(suggestion.year);
      setSourceTab(suggestion.sourceTab);
      setCleanTransactions(true);
      setErrorMsg(null);
    }
  }, [isOpen, suggestion]);

  const sourceOptions = useMemo(() => {
    const monthly = getMonthlyTabsSorted(availableSheets).map((t) => t.rawName).reverse();
    const templates = (availableSheets || []).filter((t) =>
      t.toLowerCase().includes('template')
    );
    return Array.from(new Set([...monthly, ...templates, currentSheetName].filter(Boolean)));
  }, [availableSheets, currentSheetName]);

  const yearOptions = useMemo(() => {
    const base = Math.max(2026, suggestion.year);
    return [base - 1, base, base + 1, base + 2].filter((y) => y >= 2025);
  }, [suggestion.year]);

  if (!isOpen) return null;

  const monthLabel = MONTH_FULL_NAMES[selectedMonth] || 'Januari';
  const newTabTitle = `${monthLabel.toUpperCase()} ${selectedYear}`;
  const alreadyExists = availableSheets.some(
    (s) => s.trim().toLowerCase() === newTabTitle.toLowerCase()
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (alreadyExists) {
      setErrorMsg(`Tab "${newTabTitle}" sudah ada di Google Sheet.`);
      return;
    }
    setErrorMsg(null);
    try {
      setIsSubmitting(true);
      triggerHaptic('medium');
      await onCreateMonth({
        sourceTab,
        newTabTitle,
        monthLabel,
        cleanTransactions
      });
      triggerHaptic('success');
      onClose();
    } catch (err: any) {
      triggerHaptic('error');
      setErrorMsg(err?.message || 'Gagal membuat tab bulan baru. Pastikan Anda login Google dengan izin Editor.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const modalSurface = isDark
    ? 'bg-[#131822]/95 border-[#263042] text-[#f8fafc]'
    : theme === 'light'
    ? 'bg-white/95 border-[#cbd5e1] text-[#0f172a]'
    : 'bg-[#fdfbf7]/95 border-[#dfd7c6] text-[#1c1917]';

  const subSurface = isDark
    ? 'bg-[#1a2130] border-[#2e3a4f]'
    : theme === 'light'
    ? 'bg-[#f8fafc] border-[#e2e8f0]'
    : 'bg-[#f5f0e6] border-[#e2d9c8]';

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div
        onClick={() => !isSubmitting && onClose()}
        className="fixed inset-0 bg-black/50 backdrop-blur-xs"
      />
      <div
        className={`relative z-10 w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden backdrop-blur-xl ${modalSurface}`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-current/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-600/15 text-[#2563eb] dark:text-blue-400 flex items-center justify-center shrink-0">
              <CalendarPlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold tracking-tight truncate">
                Buka Tab Bulan Baru
              </h3>
              <p className="text-[11px] opacity-65 truncate">
                Duplikat langsung di Google Sheet yang sama
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:bg-current/5 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {!isGoogleConnected && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Fitur ini membutuhkan akses tulis Google Sheets (akan meminta login Google jika belum tersambung).
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider opacity-70 block">
                Bulan Baru
              </label>
              <FrostedGlassSelect
                value={String(selectedMonth)}
                isDark={isDark}
                onChange={(val) => {
                  setSelectedMonth(Number(val));
                  setErrorMsg(null);
                }}
                className="w-full text-xs"
              >
                {MONTH_FULL_NAMES.slice(1).map((mName, idx) => (
                  <option key={mName} value={String(idx + 1)}>
                    {mName}
                  </option>
                ))}
              </FrostedGlassSelect>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider opacity-70 block">
                Tahun
              </label>
              <FrostedGlassSelect
                value={String(selectedYear)}
                isDark={isDark}
                onChange={(val) => {
                  setSelectedYear(Number(val));
                  setErrorMsg(null);
                }}
                className="w-full text-xs"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </FrostedGlassSelect>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider opacity-70 block">
              Duplikat Dari Tab Acuan (Rumus & Dropdown)
            </label>
            <FrostedGlassSelect
              value={sourceTab}
              isDark={isDark}
              onChange={(val) => setSourceTab(val)}
              className="w-full text-xs"
            >
              {sourceOptions.map((tab) => (
                <option key={tab} value={tab}>
                  {tab}
                </option>
              ))}
            </FrostedGlassSelect>
          </div>

          {/* Carry-Over Toggle */}
          <label
            className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${subSurface}`}
          >
            <input
              type="checkbox"
              checked={cleanTransactions}
              onChange={(e) => setCleanTransactions(e.target.checked)}
              className="mt-0.5 rounded border-current/30 accent-blue-600 cursor-pointer"
            />
            <div className="text-xs leading-snug">
              <div className="font-bold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                <span>Bersihkan mutasi lama & Carry-Over saldo akhir</span>
              </div>
              <p className="text-[11px] opacity-65 mt-0.5">
                Mutasi bulan sebelumnya dikosongkan otomatis, nama bulan diperbarui ke {monthLabel}, dan saldo akhir ({accounts.length} rekening) dibawa ke baris Saldo Bulan Lalu.
              </p>
            </div>
          </label>

          {/* Preview Result Tab Name */}
          <div className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-xs ${subSurface}`}>
            <span className="opacity-70 font-medium">Nama Tab Baru:</span>
            <span className="font-mono font-extrabold tracking-tight text-[#2563eb] dark:text-blue-400">
              {newTabTitle}
            </span>
          </div>

          {alreadyExists && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Tab "{newTabTitle}" sudah tersedia. Pilih bulan lain.</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-current/15 text-xs font-bold hover:bg-current/5 transition cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting || alreadyExists}
              className="px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Membuat Tab...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Buat {newTabTitle}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
