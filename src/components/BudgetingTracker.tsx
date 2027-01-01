import React, { useState } from 'react';
import { ConfirmationModal } from './ConfirmationModal';
import { BudgetCategoryIcon } from './BudgetCategoryIcon';
import { GlassSettings, BudgetCategory, SpendingBreakdownItem } from '../types';
import { formatRupiah } from '../lib/sheetsApi';
import { triggerHaptic } from '../lib/haptics';
import { FormattedNumberInput } from './ui/FormattedNumberInput';
import {
  AlertCircle,
  Pencil,
  Trash2,
  X,
  Plus
} from 'lucide-react';

interface BudgetingTrackerProps {
  budgets: BudgetCategory[];
  spendingBreakdown?: SpendingBreakdownItem[];
  settings: GlassSettings;
  currentSheetName?: string;
  onEditBudget?: (id: string, updated: Partial<BudgetCategory>) => Promise<void> | void;
  onAddBudget?: (newBudget: BudgetCategory) => Promise<void> | void;
  onDeleteBudget?: (id: string) => Promise<void> | void;
  onQuickSpend?: (budgetId: string) => void;
  onOpenApiKeyModal?: () => void;
}

export const BudgetingTracker: React.FC<BudgetingTrackerProps> = ({
  budgets,
  spendingBreakdown = [],
  settings,
  currentSheetName = 'SEPTEMBER',
  onEditBudget,
  onAddBudget,
  onDeleteBudget
}) => {
  const [editingBudget, setEditingBudget] = useState<BudgetCategory | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [deletingBudget, setDeletingBudget] = useState<{ id: string; name: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  // Form state
  const [formNama, setFormNama] = useState('');
  const [formPlafon, setFormPlafon] = useState('');
  const [formAkun, setFormAkun] = useState('');
  const [formSaldoAwal, setFormSaldoAwal] = useState('');

  const currentMonth = currentSheetName || 'SEPTEMBER';
  const isDark = settings.themeMode === 'dark';
  const isLight = !isDark;

  // Aggregates for summary
  const totalBudgetingBulanan = budgets.reduce((sum, b) => sum + (b.budgeting || b.targetBulanan || 0), 0);
  const totalSaldoAwal = budgets.reduce((sum, b) => sum + (b.saldoAwal || 0), 0);
  const totalActualSpend = budgets.reduce((sum, b) => sum + (b.actualSpend || 0), 0);
  const totalSisaSaldo = budgets.reduce(
    (sum, b) => sum + (b.sisa !== undefined ? b.sisa : (b.totalSaldo || 0) - (b.actualSpend || 0)),
    0
  );
  const overallMonthlyPct =
    totalBudgetingBulanan > 0 ? Number(((totalActualSpend / totalBudgetingBulanan) * 100).toFixed(1)) : 0;

  const isBeige = settings.themeMode === 'beige';
  const cardSurface = isDark
    ? 'bg-[#131822] border-[#263042]'
    : isBeige
    ? 'bg-[#fdfbf7] border-[#dfd7c6]'
    : 'bg-white border-slate-200/90';
  const subtleDivider = isDark
    ? 'border-[#263042]'
    : isBeige
    ? 'border-[#e8e0d0]'
    : 'border-slate-200/80';
  const matrixGapBg = isDark
    ? 'bg-[#263042]'
    : isBeige
    ? 'bg-[#e8e0d0]'
    : 'bg-slate-200/80';
  const cellBg = isDark
    ? 'bg-[#131822]'
    : isBeige
    ? 'bg-[#fdfbf7]'
    : 'bg-white';

  const handleOpenEdit = (b: BudgetCategory) => {
    triggerHaptic('light');
    setModalError(null);
    setEditingBudget(b);
    setFormNama(b.nama);
    setFormPlafon((b.budgeting || b.targetBulanan || 0).toString());
    setFormAkun(b.akunTerkait || '');
    setFormSaldoAwal((b.saldoAwal || 0).toString());
  };

  const handleOpenAdd = () => {
    triggerHaptic('light');
    setModalError(null);
    setFormNama('');
    setFormPlafon('500000');
    setFormAkun('');
    setFormSaldoAwal('0');
    setIsAddModalOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBudget) return;
    setModalError(null);

    const plafon = parseFloat(formPlafon.replace(/[^0-9.-]/g, '')) || 0;
    const saldoAwal = parseFloat(formSaldoAwal.replace(/[^0-9.-]/g, '')) || 0;
    const totalSaldo = saldoAwal + plafon;
    const actualSpend = editingBudget.actualSpend || 0;
    const sisa = totalSaldo - actualSpend;

    try {
      setIsSaving(true);
      await onEditBudget?.(editingBudget.id, {
        nama: formNama.trim() || editingBudget.nama,
        budgeting: plafon,
        targetBulanan: plafon,
        akunTerkait: formAkun.trim(),
        saldoAwal,
        totalSaldo,
        sisa,
        keterangan:
          sisa > 0
            ? `Sisa: ${formatRupiah(sisa)}`
            : sisa < 0
            ? `Defisit: ${formatRupiah(Math.abs(sisa))}`
            : 'Anggaran Terserap'
      });

      triggerHaptic('success');
      setEditingBudget(null);
    } catch (err: any) {
      triggerHaptic('error');
      setModalError(err?.message || 'Gagal memperbarui pos budget di Google Sheets.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const plafon = parseFloat(formPlafon.replace(/[^0-9.-]/g, '')) || 0;
    const saldoAwal = parseFloat(formSaldoAwal.replace(/[^0-9.-]/g, '')) || 0;
    const cleanNama = formNama.trim();
    if (!cleanNama) {
      setModalError('Masukkan nama pos budgeting.');
      return;
    }

    const totalSaldo = saldoAwal + plafon;
    const newCategory: BudgetCategory = {
      id: `budget_${Date.now()}`,
      nama: cleanNama,
      saldoAwal,
      budgeting: plafon,
      targetBulanan: plafon,
      totalSaldo,
      actualSpend: 0,
      sisa: totalSaldo,
      keterangan: `Sisa: ${formatRupiah(totalSaldo)}`,
      akunTerkait: formAkun.trim()
    };

    try {
      setIsSaving(true);
      await onAddBudget?.(newCategory);
      triggerHaptic('success');
      setIsAddModalOpen(false);
    } catch (err: any) {
      triggerHaptic('error');
      setModalError(err?.message || 'Gagal menambah pos budget ke Google Sheets.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (id: string, name: string) => {
    triggerHaptic('light');
    setPageError(null);
    setDeletingBudget({ id, name });
  };

  const handleConfirmDelete = async () => {
    if (!deletingBudget) return;
    try {
      setIsSaving(true);
      setPageError(null);
      await onDeleteBudget?.(deletingBudget.id);
      triggerHaptic('warning');
      setDeletingBudget(null);
      setEditingBudget(null);
    } catch (err: any) {
      triggerHaptic('error');
      setDeletingBudget(null);
      setPageError(err?.message || 'Gagal menghapus pos budget di Google Sheets.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-6">
      {/* 1. CLEAN HEADER */}
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className={`text-lg sm:text-xl font-extrabold tracking-tight truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
            Budgeting
          </h1>
          <p className={`text-[11px] font-semibold mt-0.5 uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            {currentMonth}
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs transition active:scale-95 cursor-pointer shrink-0 shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Budget</span>
        </button>
      </div>

      {/* Sync Error Notice (if any) */}
      {pageError && (
        <div className="py-2.5 px-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span className="font-semibold">{pageError}</span>
          </div>
          <button
            type="button"
            onClick={() => setPageError(null)}
            className="opacity-75 hover:opacity-100 px-2 py-0.5 text-xs font-bold cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 2. CLEAN 2x2 (MOBILE) -> 4-COLUMN (DESKTOP) HAIRLINE SUMMARY MATRIX */}
      <div className={`rounded-2xl border overflow-hidden grid grid-cols-2 lg:grid-cols-4 gap-px ${subtleDivider} ${matrixGapBg}`}>
        {/* Kuota Bulanan */}
        <div className={`px-3.5 py-3.5 sm:px-5 sm:py-4 flex flex-col justify-between gap-2 min-w-0 ${cellBg}`}>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 shrink-0" />
            <span className={`text-[11px] font-semibold truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Kuota Bulanan
            </span>
          </div>
          <span
            className={`text-[15px] sm:text-lg lg:text-xl font-mono font-extrabold tracking-tight truncate block tabular-nums ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            {formatRupiah(totalBudgetingBulanan)}
          </span>
        </div>

        {/* Saldo Awal Lalu */}
        <div className={`px-3.5 py-3.5 sm:px-5 sm:py-4 flex flex-col justify-between gap-2 min-w-0 ${cellBg}`}>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
            <span className={`text-[11px] font-semibold truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Saldo Awal Lalu
            </span>
          </div>
          <span
            className={`text-[15px] sm:text-lg lg:text-xl font-mono font-extrabold tracking-tight truncate block tabular-nums ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            {formatRupiah(totalSaldoAwal)}
          </span>
        </div>

        {/* Total Terpakai */}
        <div className={`px-3.5 py-3.5 sm:px-5 sm:py-4 flex flex-col justify-between gap-2 min-w-0 ${cellBg}`}>
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                overallMonthlyPct > 100 ? 'bg-rose-500' : 'bg-amber-500'
              }`}
            />
            <span className={`text-[11px] font-semibold truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Total Terpakai
            </span>
          </div>
          <span
            className={`text-[15px] sm:text-lg lg:text-xl font-mono font-extrabold tracking-tight truncate block tabular-nums ${
              overallMonthlyPct > 100
                ? isLight
                  ? 'text-rose-700'
                  : 'text-rose-400'
                : isLight
                ? 'text-slate-900'
                : 'text-white'
            }`}
          >
            {formatRupiah(totalActualSpend)}
          </span>
        </div>

        {/* Sisa Kapasitas */}
        <div className={`px-3.5 py-3.5 sm:px-5 sm:py-4 flex flex-col justify-between gap-2 min-w-0 ${cellBg}`}>
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                totalSisaSaldo < 0 ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
            />
            <span className={`text-[11px] font-semibold truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Sisa Kapasitas
            </span>
          </div>
          <span
            className={`text-[15px] sm:text-lg lg:text-xl font-mono font-extrabold tracking-tight truncate block tabular-nums ${
              totalSisaSaldo < 0
                ? isLight
                  ? 'text-rose-700'
                  : 'text-rose-400'
                : isLight
                ? 'text-emerald-600'
                : 'text-emerald-400'
            }`}
          >
            {formatRupiah(totalSisaSaldo)}
          </span>
        </div>
      </div>

      {/* 3. MODERN RESPONSIVE BUDGETING CARDS GRID */}
      {budgets.length > 0 ? (
        <div className="space-y-3">
          <h2 className={`text-xs font-extrabold uppercase tracking-wider px-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Rincian Budgeting
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
            {budgets.map((b) => {
              const monthlyBudget = b.budgeting || b.targetBulanan || 0;
              const saldoAwal = b.saldoAwal || 0;
              const totalSaldo = b.totalSaldo || saldoAwal + monthlyBudget;
              const actualSpend = b.actualSpend || 0;
              const sisa = b.sisa !== undefined ? b.sisa : totalSaldo - actualSpend;

              const monthlySpendPct =
                monthlyBudget > 0 ? Number(((actualSpend / monthlyBudget) * 100).toFixed(1)) : 0;
              const isOverMonthly = actualSpend > monthlyBudget && monthlyBudget > 0;
              const isNegativeSisa = sisa < 0;
              const monthlyDiff = actualSpend - monthlyBudget;

              return (
                <div
                  key={b.id}
                  className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors ${cardSurface}`}
                >
                  {/* Row 1: Colorful Category Icon + Budget Name on Left | Clean Actions on Right */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <BudgetCategoryIcon name={b.nama} isDark={isDark} size="md" />
                      <h3
                        className={`text-sm sm:text-[15px] font-extrabold tracking-tight truncate min-w-0 ${
                          isLight ? 'text-slate-900' : 'text-white'
                        }`}
                        title={b.nama}
                      >
                        {b.nama}
                      </h3>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0 -mr-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(b)}
                        className="p-1.5 rounded-lg hover:bg-current/10 text-slate-400 hover:text-current transition cursor-pointer"
                        title="Edit Budgeting"
                        aria-label={`Edit ${b.nama}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(b.id, b.nama)}
                        className="p-1.5 rounded-lg hover:bg-rose-500/15 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                        title="Hapus Budgeting"
                        aria-label={`Hapus ${b.nama}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Row 2: Hero Sisa (Left) & Compact Spend / Kuota (Right) */}
                  <div className="space-y-2.5">
                    <div className="flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <span
                          className={`text-[10px] font-semibold uppercase tracking-wider block ${
                            isLight ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          {isOverMonthly ? 'Melebihi Kuota' : 'Sisa'}
                        </span>
                        <span
                          className={`text-base sm:text-lg font-mono font-extrabold tabular-nums tracking-tight block mt-0.5 truncate ${
                            isOverMonthly || isNegativeSisa
                              ? isLight
                                ? 'text-rose-600'
                                : 'text-rose-400'
                              : isLight
                              ? 'text-emerald-600'
                              : 'text-emerald-400'
                          }`}
                        >
                          {isOverMonthly
                            ? `+${formatRupiah(monthlyDiff)}`
                            : formatRupiah(sisa)}
                        </span>
                      </div>

                      <div className="text-right font-mono tabular-nums shrink-0">
                        <span
                          className={`text-[10px] font-sans font-semibold uppercase tracking-wider block ${
                            isLight ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          Terpakai
                        </span>
                        <div className="text-xs sm:text-[13px] mt-0.5 whitespace-nowrap">
                          <span
                            className={`font-extrabold ${
                              isOverMonthly
                                ? isLight
                                  ? 'text-rose-600'
                                  : 'text-rose-400'
                                : isLight
                                ? 'text-slate-900'
                                : 'text-white'
                            }`}
                          >
                            {formatRupiah(actualSpend)}
                          </span>
                          <span className={`ml-1 font-medium ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
                            / {formatRupiah(monthlyBudget)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Slim Progress Indicator */}
                    <div
                      className={`w-full h-1.5 rounded-full overflow-hidden ${
                        isLight ? 'bg-slate-200/80' : 'bg-white/10'
                      }`}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isOverMonthly
                            ? 'bg-rose-500'
                            : monthlySpendPct >= 80
                            ? 'bg-amber-500'
                            : 'bg-blue-600 dark:bg-sky-400'
                        }`}
                        style={{ width: `${Math.min(100, monthlySpendPct)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className={`rounded-2xl border py-12 px-4 text-center space-y-3 ${cardSurface}`}>
          <p className={`text-sm font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
            Belum ada budgeting di periode {currentMonth}
          </p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Klik tombol Tambah Budget di atas untuk membuat alokasi bulanan baru.
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Budget Pertama</span>
          </button>
        </div>
      )}

      {/* 4. JENIS SPENDING & SUMBER WALLET (100% Identik dengan Tabel L7:O12 di Google Sheet) */}
      {spendingBreakdown.length > 0 && (
        <div className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
          <div className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between ${subtleDivider}`}>
            <h2 className={`text-xs font-extrabold uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
              Jenis Spending
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b text-[10px] uppercase tracking-wider ${subtleDivider} ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  <th className="w-[34%] py-2.5 pl-4 sm:pl-5 pr-3 font-bold">Kategori</th>
                  <th className="w-[26%] py-2.5 px-3 font-bold">Wallet</th>
                  <th className="w-[25%] py-2.5 px-3 font-bold text-right">Spend</th>
                  <th className="w-[15%] py-2.5 pl-3 pr-4 sm:pr-5 font-bold text-right">Rasio</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-white/10' : 'divide-slate-200/70'}`}>
                {spendingBreakdown.map((item) => (
                  <tr key={item.jenis} className="transition-colors hover:bg-current/[0.02]">
                    <td className={`py-3 pl-4 sm:pl-5 pr-3 font-bold truncate ${isLight ? 'text-slate-900' : 'text-white'}`} title={item.jenis}>
                      {item.jenis}
                    </td>
                    <td className={`py-3 px-3 font-medium truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`} title={item.sumberWallet}>
                      {item.sumberWallet || '-'}
                    </td>
                    <td className={`py-3 px-3 text-right font-mono font-extrabold tabular-nums whitespace-nowrap ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {formatRupiah(item.totalSpend)}
                    </td>
                    <td className={`py-3 pl-3 pr-4 sm:pr-5 text-right font-mono font-bold tabular-nums whitespace-nowrap ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {item.persentaseKas}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Budget Modal (Frosted Glass Minimalism) */}
      {editingBudget && (
        <div
          className="fixed inset-0 z-[9999] w-screen h-[100dvh] flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-md animate-in fade-in duration-150"
          onClick={() => !isSaving && setEditingBudget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-5 relative backdrop-blur-2xl transition-all ${
              isDark
                ? 'bg-[#131822]/85 border-white/15 text-[#f8fafc] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)]'
                : 'bg-white/85 border-white/70 text-slate-900 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.18)]'
            }`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-current/10">
              <h4 className="text-sm sm:text-base font-bold tracking-tight">
                Edit Budgeting
              </h4>
              <button
                type="button"
                onClick={() => setEditingBudget(null)}
                className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-current/10 opacity-65 hover:opacity-100 transition cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5 text-xs">
              {modalError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="block mb-1 font-bold text-[11px] opacity-75">
                  Nama Budgeting
                </label>
                <input
                  type="text"
                  value={formNama}
                  onChange={(e) => setFormNama(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-medium"
                  required
                />
              </div>

              <div>
                <label className="block mb-1 font-bold text-[11px] opacity-75">
                  Rekening / Dompet Terkait (Opsional)
                </label>
                <input
                  type="text"
                  value={formAkun}
                  onChange={(e) => setFormAkun(e.target.value)}
                  placeholder="Opsional (misal: Allo Bank, Jago-Transport)"
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Kuota Bulanan (Rp)
                  </label>
                  <FormattedNumberInput
                    value={formPlafon}
                    onValueChange={(val) => setFormPlafon(val)}
                    placeholder="300.000"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold tabular-nums"
                    required
                  />
                </div>

                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Saldo Awal Lalu (Rp)
                  </label>
                  <FormattedNumberInput
                    value={formSaldoAwal}
                    onValueChange={(val) => setFormSaldoAwal(val)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-between items-center pt-3.5 border-t border-current/10">
                <button
                  type="button"
                  onClick={() => handleDelete(editingBudget.id, editingBudget.nama)}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  Hapus Budget
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingBudget(null)}
                    className="px-4 py-2 rounded-xl border border-current/15 text-xs font-bold hover:bg-current/5 transition cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
                  >
                    {isSaving ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Budget Modal (Frosted Glass Minimalism) */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-[9999] w-screen h-[100dvh] flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-md animate-in fade-in duration-150"
          onClick={() => !isSaving && setIsAddModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-5 relative backdrop-blur-2xl transition-all ${
              isDark
                ? 'bg-[#131822]/85 border-white/15 text-[#f8fafc] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)]'
                : 'bg-white/85 border-white/70 text-slate-900 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.18)]'
            }`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-current/10">
              <h4 className="text-sm sm:text-base font-bold tracking-tight">
                Tambah Budgeting
              </h4>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-current/10 opacity-65 hover:opacity-100 transition cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAdd} className="mt-4 space-y-3.5 text-xs">
              {modalError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="block mb-1 font-bold text-[11px] opacity-75">
                  Nama Budgeting
                </label>
                <input
                  type="text"
                  value={formNama}
                  onChange={(e) => setFormNama(e.target.value)}
                  placeholder="Contoh: Belanja Bulanan, Listrik, Transport"
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-medium"
                  required
                />
              </div>

              <div>
                <label className="block mb-1 font-bold text-[11px] opacity-75">
                  Rekening / Dompet Terkait (Opsional)
                </label>
                <input
                  type="text"
                  value={formAkun}
                  onChange={(e) => setFormAkun(e.target.value)}
                  placeholder="Opsional (misal: Allo Bank, Seabank)"
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Kuota Bulanan (Rp)
                  </label>
                  <FormattedNumberInput
                    value={formPlafon}
                    onValueChange={(val) => setFormPlafon(val)}
                    placeholder="500.000"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold tabular-nums"
                    required
                  />
                </div>

                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Saldo Awal Lalu (Rp)
                  </label>
                  <FormattedNumberInput
                    value={formSaldoAwal}
                    onValueChange={(val) => setFormSaldoAwal(val)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3.5 border-t border-current/10">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-current/15 text-xs font-bold hover:bg-current/5 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Budget Confirmation Modal */}
      {deletingBudget && (
        <ConfirmationModal
          isOpen={Boolean(deletingBudget)}
          title="Hapus Pos Anggaran"
          message={`Yakin ingin menghapus pos anggaran "${deletingBudget.name}" dari Google Sheet?`}
          confirmLabel={isSaving ? 'Menghapus...' : 'Hapus'}
          cancelLabel="Batal"
          variant="danger"
          settings={settings}
          onConfirm={handleConfirmDelete}
          onCancel={() => !isSaving && setDeletingBudget(null)}
        />
      )}
    </div>
  );
};
