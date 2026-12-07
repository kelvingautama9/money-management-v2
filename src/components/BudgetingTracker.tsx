import React, { useState } from 'react';
import { ConfirmationModal } from './ConfirmationModal';
import { GlassSettings, BudgetCategory, SpendingBreakdownItem } from '../types';
import { formatRupiah } from '../lib/sheetsApi';
import { getAccountStyle, getCategoryStyle } from '../lib/sheetStyles';
import { triggerHaptic } from '../lib/haptics';
import {
  AlertCircle,
  Pencil,
  Trash2,
  X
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
  const totalKapasitasSaldo = budgets.reduce(
    (sum, b) => sum + (b.totalSaldo || (b.saldoAwal || 0) + (b.budgeting || b.targetBulanan || 0)),
    0
  );
  const totalActualSpend = budgets.reduce((sum, b) => sum + (b.actualSpend || 0), 0);
  const totalSisaSaldo = budgets.reduce(
    (sum, b) => sum + (b.sisa !== undefined ? b.sisa : (b.totalSaldo || 0) - (b.actualSpend || 0)),
    0
  );
  const overallMonthlyPct =
    totalBudgetingBulanan > 0 ? Number(((totalActualSpend / totalBudgetingBulanan) * 100).toFixed(1)) : 0;

  const handleOpenEdit = (b: BudgetCategory) => {
    triggerHaptic('light');
    setModalError(null);
    setEditingBudget(b);
    setFormNama(b.nama);
    setFormPlafon((b.budgeting || b.targetBulanan || 0).toString());
    setFormAkun(b.akunTerkait);
    setFormSaldoAwal((b.saldoAwal || 0).toString());
  };

  const handleOpenAdd = () => {
    triggerHaptic('light');
    setModalError(null);
    setFormNama('');
    setFormPlafon('500000');
    setFormAkun('Bank BCA');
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
        akunTerkait: formAkun.trim() || editingBudget.akunTerkait,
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
      akunTerkait: formAkun.trim() || 'Bank BCA'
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
    <div className="space-y-8 pb-6">
      {/* 1. HEADER */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-current/10">
        <div>
          <h1 className={`text-lg sm:text-xl font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
            Dompet & Pos Anggaran
          </h1>
          <p className={`text-xs font-medium mt-1 uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            {currentMonth}
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs transition cursor-pointer shrink-0"
        >
          + Tambah Pos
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

      {/* 2. SPACIOUS SUMMARY STRIP (Generous Breathing Room, Separated by Clean Vertical Dividers) */}
      <div className="py-2 pb-7 border-b border-current/10 grid grid-cols-2 sm:grid-cols-4 gap-y-5 sm:gap-y-0 sm:divide-x divide-current/10">
        {/* Total Kuota Bulanan */}
        <div className="pr-4 sm:pr-6 min-w-0">
          <span
            className={`text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider block mb-1.5 truncate ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Kuota Bulanan
          </span>
          <span
            className={`text-base sm:text-xl font-mono font-extrabold tracking-tight truncate block tabular-nums ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            {formatRupiah(totalBudgetingBulanan)}
          </span>
          <span className={`text-[11px] mt-1 block truncate ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
            {budgets.length} pos aktif
          </span>
        </div>

        {/* Saldo Awal Lalu */}
        <div className="pl-4 sm:px-6 border-l sm:border-l-0 border-current/10 min-w-0">
          <span
            className={`text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider block mb-1.5 truncate ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Saldo Awal Lalu
          </span>
          <span
            className={`text-base sm:text-xl font-mono font-extrabold tracking-tight truncate block tabular-nums ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            {formatRupiah(totalSaldoAwal)}
          </span>
          <span className={`text-[11px] mt-1 block truncate ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
            Kapasitas {formatRupiah(totalKapasitasSaldo)}
          </span>
        </div>

        {/* Total Terpakai */}
        <div className="pr-4 sm:px-6 pt-4 sm:pt-0 border-t sm:border-t-0 border-current/10 min-w-0">
          <span
            className={`text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider block mb-1.5 truncate ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Total Terpakai
          </span>
          <span
            className={`text-base sm:text-xl font-mono font-extrabold tracking-tight truncate block tabular-nums ${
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
          <span
            className={`text-[11px] mt-1 block truncate font-medium ${
              overallMonthlyPct > 100
                ? isLight
                  ? 'text-rose-600'
                  : 'text-rose-400'
                : isLight
                ? 'text-slate-400'
                : 'text-slate-500'
            }`}
          >
            {overallMonthlyPct}% dari kuota bulanan
          </span>
        </div>

        {/* Sisa Saldo */}
        <div className="pl-4 sm:pl-6 pt-4 sm:pt-0 border-t border-l sm:border-t-0 sm:border-l-0 border-current/10 min-w-0">
          <span
            className={`text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider block mb-1.5 truncate ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Sisa Kapasitas
          </span>
          <span
            className={`text-base sm:text-xl font-mono font-extrabold tracking-tight truncate block tabular-nums ${
              totalSisaSaldo < 0
                ? isLight
                  ? 'text-rose-700'
                  : 'text-rose-400'
                : isLight
                ? 'text-emerald-700'
                : 'text-emerald-400'
            }`}
          >
            {formatRupiah(totalSisaSaldo)}
          </span>
          <span className={`text-[11px] mt-1 block truncate ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
            Dana tersisa bulan ini
          </span>
        </div>
      </div>

      {/* 3. SPACIOUS 2-COLUMN EDITORIAL GRID FOR BUDGET ITEMS (Zero Box Containers, Easy on the Eye) */}
      {budgets.length > 0 ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Rincian Pos Anggaran
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-2">
            {budgets.map((b) => {
              const monthlyBudget = b.budgeting || b.targetBulanan || 0;
              const saldoAwal = b.saldoAwal || 0;
              const totalSaldo = b.totalSaldo || saldoAwal + monthlyBudget;
              const actualSpend = b.actualSpend || 0;
              const sisa = b.sisa !== undefined ? b.sisa : totalSaldo - actualSpend;

              const monthlySpendPct =
                monthlyBudget > 0 ? Number(((actualSpend / monthlyBudget) * 100).toFixed(1)) : 0;
              const isOverMonthly = actualSpend > monthlyBudget && monthlyBudget > 0;
              const monthlyDiff = actualSpend - monthlyBudget;

              return (
                <div
                  key={b.id}
                  className="py-5 border-b border-current/10 flex flex-col justify-between transition-colors"
                >
                  {/* Top Row: Pos Title & Wallet on Left | Spend & Actions on Right */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <h3 className={`text-sm sm:text-[15px] font-bold tracking-tight truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {b.nama}
                      </h3>
                      <span className={`text-xs block mt-0.5 font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {b.akunTerkait || 'Bank BCA'}
                      </span>
                    </div>

                    <div className="flex items-start gap-2.5 shrink-0">
                      <div className="text-right font-mono tabular-nums">
                        <span
                          className={`text-sm sm:text-base font-extrabold tracking-tight block leading-tight ${
                            isOverMonthly
                              ? isLight
                                ? 'text-rose-700'
                                : 'text-rose-400'
                              : isLight
                              ? 'text-slate-900'
                              : 'text-white'
                          }`}
                        >
                          {formatRupiah(actualSpend)}
                        </span>
                        <span className={`text-[11px] block mt-0.5 ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
                          dari {formatRupiah(monthlyBudget)}
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0 -mr-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(b)}
                          className="p-1.5 rounded-lg hover:bg-current/10 text-slate-400 hover:text-current transition cursor-pointer"
                          title="Edit Pos Budget"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(b.id, b.nama)}
                          className="p-1.5 rounded-lg hover:bg-rose-500/15 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                          title="Hapus Pos Budget"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Middle Row: Progress Bar with Generous Vertical Breathing Room */}
                  <div className={`w-full h-2 rounded-full overflow-hidden my-3.5 ${isLight ? 'bg-slate-200/80' : 'bg-white/10'}`}>
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isOverMonthly
                          ? 'bg-rose-600'
                          : monthlySpendPct >= 80
                          ? 'bg-amber-500'
                          : isLight
                          ? 'bg-slate-900'
                          : 'bg-sky-400'
                      }`}
                      style={{ width: `${Math.min(100, monthlySpendPct)}%` }}
                    />
                  </div>

                  {/* Bottom Row: Quiet Metadata & Status */}
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className={`flex items-center gap-1.5 flex-wrap ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      <span>{monthlySpendPct}% terpakai</span>
                      <span aria-hidden="true">·</span>
                      <span>Kapasitas {formatRupiah(totalSaldo)}</span>
                    </div>

                    <div className="font-mono font-bold tabular-nums shrink-0">
                      {isOverMonthly ? (
                        <span className={isLight ? 'text-rose-700' : 'text-rose-400'}>
                          Over +{formatRupiah(monthlyDiff)}
                        </span>
                      ) : (
                        <span className={isLight ? 'text-emerald-700' : 'text-emerald-400'}>
                          Sisa {formatRupiah(sisa)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="py-12 text-center space-y-3 border-b border-current/10">
          <p className={`text-sm font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
            Belum ada pos anggaran di periode {currentMonth}
          </p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Klik tombol Tambah Pos di atas untuk membuat alokasi anggaran bulanan baru.
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="mt-1 px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs transition cursor-pointer"
          >
            + Tambah Pos Pertama
          </button>
        </div>
      )}

      {/* 4. JENIS SPENDING & SUMBER WALLET (100% Identik dengan Tabel L7:O12 di Google Sheet) */}
      {spendingBreakdown.length > 0 && (
        <div className="pt-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Jenis Spending & Sumber Wallet
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b border-current/15 text-[11px] uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  <th className="py-2.5 pr-3 font-bold">Jenis Spending</th>
                  <th className="py-2.5 px-3 font-bold text-right">Total Spend</th>
                  <th className="py-2.5 px-3 font-bold text-right">Persentase Kas</th>
                  <th className="py-2.5 pl-3 font-bold text-right">Sumber Wallet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-current/10">
                {spendingBreakdown.map((item) => (
                  <tr key={item.jenis} className="transition-colors hover:bg-current/[0.02]">
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-md text-[11px] font-bold ${getCategoryStyle(
                          item.jenis
                        )}`}
                      >
                        {item.jenis}
                      </span>
                    </td>
                    <td className={`py-2.5 px-3 text-right font-mono font-extrabold tabular-nums ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {formatRupiah(item.totalSpend)}
                    </td>
                    <td className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                      {item.persentaseKas}%
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-md text-[11px] font-bold ${getAccountStyle(
                          item.sumberWallet
                        )}`}
                      >
                        {item.sumberWallet || '-'}
                      </span>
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
                Edit Pos Anggaran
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
                  Nama Pos Anggaran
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
                  Rekening / Dompet Terkait
                </label>
                <input
                  type="text"
                  value={formAkun}
                  onChange={(e) => setFormAkun(e.target.value)}
                  placeholder="Contoh: Bank BCA, Allo Bank, Jago-Transport"
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-medium"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Kuota Bulanan (Rp)
                  </label>
                  <input
                    type="number"
                    value={formPlafon}
                    onChange={(e) => setFormPlafon(e.target.value)}
                    placeholder="300000"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                    required
                  />
                </div>

                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Saldo Awal Lalu (Rp)
                  </label>
                  <input
                    type="number"
                    value={formSaldoAwal}
                    onChange={(e) => setFormSaldoAwal(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-between items-center pt-3.5 border-t border-current/10">
                <button
                  type="button"
                  onClick={() => handleDelete(editingBudget.id, editingBudget.nama)}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  Hapus Pos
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
                Tambah Pos Anggaran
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
                  Nama Pos Anggaran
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
                  Rekening / Dompet Terkait
                </label>
                <input
                  type="text"
                  value={formAkun}
                  onChange={(e) => setFormAkun(e.target.value)}
                  placeholder="Contoh: Bank BCA, Allo Bank, Seabank"
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-medium"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Kuota Bulanan (Rp)
                  </label>
                  <input
                    type="number"
                    value={formPlafon}
                    onChange={(e) => setFormPlafon(e.target.value)}
                    placeholder="500000"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                    required
                  />
                </div>

                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Saldo Awal Lalu (Rp)
                  </label>
                  <input
                    type="number"
                    value={formSaldoAwal}
                    onChange={(e) => setFormSaldoAwal(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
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
