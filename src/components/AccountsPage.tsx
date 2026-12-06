import React, { useState, useMemo } from 'react';
import { BankLogo } from './BankLogo';
import { ConfirmationModal } from './ConfirmationModal';
import { GlassSettings, AccountBalance, Transaction } from '../types';
import { formatRupiah } from '../lib/sheetsApi';
import { triggerHaptic } from '../lib/haptics';
import { FrostedGlassSelect } from './ui/FrostedGlassSelect';
import {
  CheckCircle2,
  AlertCircle,
  Pencil,
  Trash2,
  X
} from 'lucide-react';

interface AccountsPageProps {
  accounts: AccountBalance[];
  settings: GlassSettings;
  onTransfer: (fromAccount: string, toAccount: string, amount: number, note: string) => Promise<void>;
  transactions: Transaction[];
  totalNetWorth?: number;
  totalInvestment?: number;
  onAddAccount?: (account: AccountBalance) => Promise<void> | void;
  onEditAccount?: (oldName: string, updated: AccountBalance) => Promise<void> | void;
  onDeleteAccount?: (name: string) => Promise<void> | void;
}

export const AccountsPage: React.FC<AccountsPageProps> = ({
  accounts,
  settings,
  onTransfer,
  transactions,
  totalNetWorth,
  onAddAccount,
  onEditAccount,
  onDeleteAccount
}) => {
  const [fromAcc, setFromAcc] = useState('Bank BCA');
  const [toAcc, setToAcc] = useState('Jago-Transport');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [transferSuccess, setTransferSuccess] = useState<string | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountBalance | null>(null);
  const [deletingAccountName, setDeletingAccountName] = useState<string | null>(null);
  const [isAccountSaving, setIsAccountSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  // Form states
  const [formName, setFormName] = useState('');
  const [formSaldoAwal, setFormSaldoAwal] = useState('');
  const [formTotalSaldo, setFormTotalSaldo] = useState('');

  const isDark = settings.themeMode === 'dark';
  const isLight = !isDark;

  // Total All Assets synchronized with Home Net Worth (totalAset)
  const totalAllAssets =
    typeof totalNetWorth === 'number' && totalNetWorth > 0
      ? totalNetWorth
      : accounts.reduce((sum, a) => sum + a.totalSaldo, 0);

  const totalLiquidCash = accounts
    .filter((a) => !a.nama.toLowerCase().includes('investasi'))
    .reduce((sum, a) => sum + a.totalSaldo, 0);

  // Compute concise, useful monthly activity per account from real transactions
  const accountActivityMap = useMemo(() => {
    const map: Record<string, { inflow: number; outflow: number; count: number }> = {};
    transactions.forEach((tx) => {
      if (tx.tipe === 'Saldo Bulan Lalu') return;
      const key = (tx.akun || '').trim().toLowerCase();
      if (!key) return;
      if (!map[key]) {
        map[key] = { inflow: 0, outflow: 0, count: 0 };
      }
      map[key].count += 1;
      if (tx.tipe === 'Income' || tx.tipe === 'Transfer Masuk') {
        map[key].inflow += Number(tx.jumlah) || 0;
      } else if (tx.tipe === 'Expense' || tx.tipe === 'Transfer Keluar') {
        map[key].outflow += Number(tx.jumlah) || 0;
      }
    });
    return map;
  }, [transactions]);

  const handleExecuteTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferError(null);
    const numericAmount = parseFloat(amount.replace(/[^0-9.-]/g, ''));
    if (isNaN(numericAmount) || numericAmount <= 0) {
      setTransferError('Masukkan nominal transfer yang valid.');
      return;
    }
    if (fromAcc === toAcc) {
      setTransferError('Rekening sumber dan rekening tujuan tidak boleh sama.');
      return;
    }

    try {
      setIsSubmitting(true);
      await onTransfer(fromAcc, toAcc, numericAmount, note || `Transfer internal dari ${fromAcc} ke ${toAcc}`);
      setTransferSuccess(`Berhasil memindahkan ${formatRupiah(numericAmount)} dari ${fromAcc} ke ${toAcc}.`);
      setAmount('');
      setNote('');
      setTimeout(() => setTransferSuccess(null), 5000);
    } catch (err: any) {
      setTransferError(`Gagal transfer: ${err?.message || 'Periksa izin Google Sheets.'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenAdd = () => {
    triggerHaptic('light');
    setModalError(null);
    setFormName('');
    setFormSaldoAwal('0');
    setFormTotalSaldo('0');
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (acc: AccountBalance) => {
    triggerHaptic('light');
    setModalError(null);
    setEditingAccount(acc);
    setFormName(acc.nama);
    setFormSaldoAwal((acc.saldoAwal ?? 0).toString());
    setFormTotalSaldo(acc.totalSaldo.toString());
  };

  const handleSaveAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const cleanName = formName.trim();
    const cleanSaldoAwal = parseFloat(formSaldoAwal.replace(/[^0-9.-]/g, '')) || 0;
    const cleanTotal = parseFloat(formTotalSaldo.replace(/[^0-9.-]/g, '')) || cleanSaldoAwal;
    if (!cleanName) {
      setModalError('Masukkan nama rekening atau wallet.');
      return;
    }

    const newAcc: AccountBalance = {
      nama: cleanName,
      saldoAwal: cleanSaldoAwal,
      totalSaldo: cleanTotal
    };

    try {
      setIsAccountSaving(true);
      await onAddAccount?.(newAcc);
      triggerHaptic('success');
      setIsAddModalOpen(false);
    } catch (err: any) {
      triggerHaptic('error');
      setModalError(err?.message || 'Gagal menambah rekening ke Google Sheets.');
    } finally {
      setIsAccountSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;
    setModalError(null);
    const cleanName = formName.trim();
    const cleanSaldoAwal = parseFloat(formSaldoAwal.replace(/[^0-9.-]/g, '')) || 0;
    const cleanTotal = parseFloat(formTotalSaldo.replace(/[^0-9.-]/g, '')) || cleanSaldoAwal;
    if (!cleanName) {
      setModalError('Masukkan nama rekening atau wallet.');
      return;
    }

    const updated: AccountBalance = {
      ...editingAccount,
      nama: cleanName,
      saldoAwal: cleanSaldoAwal,
      totalSaldo: cleanTotal
    };

    try {
      setIsAccountSaving(true);
      await onEditAccount?.(editingAccount.nama, updated);
      triggerHaptic('success');
      setEditingAccount(null);
    } catch (err: any) {
      triggerHaptic('error');
      setModalError(err?.message || 'Gagal memperbarui rekening di Google Sheets.');
    } finally {
      setIsAccountSaving(false);
    }
  };

  const handleDelete = (name: string) => {
    triggerHaptic('light');
    setPageError(null);
    setDeletingAccountName(name);
  };

  const handleConfirmDeleteAccount = async () => {
    if (!deletingAccountName) return;
    try {
      setIsAccountSaving(true);
      setPageError(null);
      await onDeleteAccount?.(deletingAccountName);
      triggerHaptic('warning');
      setDeletingAccountName(null);
      setEditingAccount(null);
    } catch (err: any) {
      triggerHaptic('error');
      setDeletingAccountName(null);
      setPageError(err?.message || 'Gagal menghapus rekening dari Google Sheets.');
    } finally {
      setIsAccountSaving(false);
    }
  };

  return (
    <div className="space-y-8 pb-6">
      {/* 1. HEADER & ACTION */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-current/10">
        <div>
          <h1 className={`text-lg sm:text-xl font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
            Saldo Rekening & Wallet
          </h1>
          <p className={`text-xs font-medium mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            {accounts.length} rekening terhubung
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs transition cursor-pointer shrink-0"
        >
          + Tambah Rekening
        </button>
      </div>

      {/* Sync Error Notice */}
      {pageError && (
        <div className="py-2.5 px-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span className="font-semibold">{pageError}</span>
          </div>
          <button
            type="button"
            onClick={() => setPageError(null)}
            className="font-bold opacity-75 hover:opacity-100 cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 2. CONTAINERLESS SUMMARY STRIP (Separated Only by Clean Vertical Hairlines) */}
      <div className="py-2 pb-7 border-b border-current/10 grid grid-cols-2 sm:grid-cols-3 gap-y-5 sm:gap-y-0 sm:divide-x divide-current/10">
        {/* Kas Likuid Siap Pakai */}
        <div className="pr-4 sm:pr-6 min-w-0">
          <span
            className={`text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider block mb-1.5 truncate ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Kas Likuid Siap Pakai
          </span>
          <span
            className={`text-base sm:text-2xl font-mono font-extrabold tracking-tight truncate block tabular-nums ${
              isLight ? 'text-emerald-700' : 'text-emerald-400'
            }`}
          >
            {formatRupiah(totalLiquidCash)}
          </span>
        </div>

        {/* Total Seluruh Rekening */}
        <div className="pl-4 sm:px-6 border-l sm:border-l-0 border-current/10 min-w-0">
          <span
            className={`text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider block mb-1.5 truncate ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Total Seluruh Rekening
          </span>
          <span
            className={`text-base sm:text-2xl font-mono font-extrabold tracking-tight truncate block tabular-nums ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            {formatRupiah(totalAllAssets)}
          </span>
        </div>

        {/* Rekening Aktif */}
        <div className="col-span-2 sm:col-span-1 pt-4 sm:pt-0 sm:pl-6 border-t sm:border-t-0 border-current/10 min-w-0">
          <span
            className={`text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider block mb-1.5 truncate ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Rekening & Wallet Aktif
          </span>
          <span
            className={`text-base sm:text-2xl font-mono font-extrabold tracking-tight truncate block tabular-nums ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            {accounts.filter((a) => a.totalSaldo > 0).length} / {accounts.length} Akun
          </span>
        </div>
      </div>

      {/* 3. DAFTAR SALDO PER REKENING (Containerless 2-Column Editorial Grid, Zero Clutter Text) */}
      {accounts.length > 0 ? (
        <div className="space-y-3">
          <h2 className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Rincian Saldo Rekening
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12">
            {accounts.map((acc) => {
              const isInvestasi = acc.nama.toLowerCase().includes('investasi');
              const sharePct =
                !isInvestasi && totalLiquidCash > 0
                  ? Number(((acc.totalSaldo / totalLiquidCash) * 100).toFixed(1))
                  : totalAllAssets > 0
                  ? Number(((acc.totalSaldo / totalAllAssets) * 100).toFixed(1))
                  : 0;

              const act = accountActivityMap[acc.nama.trim().toLowerCase()];

              // Useful, concise subtitle instead of redundant "Operasional / Aset Investasi • Awal: Rp..."
              let usefulSubtitle = `${sharePct}% porsi saldo`;
              if (act) {
                if (act.outflow > 0 && act.inflow > 0) {
                  usefulSubtitle = `Masuk ${formatRupiah(act.inflow)} · Keluar ${formatRupiah(act.outflow)}`;
                } else if (act.outflow > 0) {
                  usefulSubtitle = `Keluar ${formatRupiah(act.outflow)} bulan ini`;
                } else if (act.inflow > 0) {
                  usefulSubtitle = `Masuk ${formatRupiah(act.inflow)} bulan ini`;
                }
              }

              return (
                <div
                  key={acc.nama}
                  className="py-4 border-b border-current/10 flex items-center justify-between gap-3 group transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <BankLogo name={acc.nama} size="lg" />
                    <div className="min-w-0 flex-1">
                      <h3
                        className={`font-bold text-sm sm:text-[15px] tracking-tight truncate ${
                          isLight ? 'text-slate-900' : 'text-white'
                        }`}
                        title={acc.nama}
                      >
                        {acc.nama}
                      </h3>
                      <span
                        className={`text-xs block mt-0.5 truncate ${
                          isLight ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      >
                        {usefulSubtitle}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span
                      className={`text-sm sm:text-base font-extrabold font-mono tabular-nums ${
                        acc.totalSaldo > 0
                          ? isLight
                            ? 'text-slate-900'
                            : 'text-white'
                          : isLight
                          ? 'text-slate-400'
                          : 'text-slate-500'
                      }`}
                    >
                      {formatRupiah(acc.totalSaldo)}
                    </span>

                    <div className="flex items-center gap-0.5 shrink-0 -mr-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(acc)}
                        className="p-1.5 rounded-lg hover:bg-current/10 text-slate-400 hover:text-current transition cursor-pointer"
                        title="Edit Rekening / Wallet"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(acc.nama)}
                        className="p-1.5 rounded-lg hover:bg-rose-500/15 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                        title="Hapus Rekening / Wallet"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
            Belum ada rekening terdaftar
          </p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Tambahkan rekening bank atau dompet digital Anda untuk mulai melacak saldo secara otomatis.
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="mt-1 px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-bold transition cursor-pointer"
          >
            + Tambah Rekening Pertama
          </button>
        </div>
      )}

      {/* 4. TRANSFER INTERNAL ANTAR REKENING (Containerless Section with Clean Top Hairline) */}
      <div className="pt-4 space-y-4">
        <div>
          <h2 className={`text-sm sm:text-base font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
            Transfer Internal Antar Rekening
          </h2>
          <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Pindahkan saldo antar bank atau kantong wallet tanpa mengubah total pemasukan/pengeluaran
          </p>
        </div>

        {transferSuccess && (
          <div className="py-2.5 px-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            <span className="font-semibold">{transferSuccess}</span>
          </div>
        )}

        {transferError && (
          <div className="py-2.5 px-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span className="font-semibold">{transferError}</span>
          </div>
        )}

        <form onSubmit={handleExecuteTransfer} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block mb-1 font-bold text-[11px] opacity-75">
                Dari Rekening Sumber
              </label>
              <FrostedGlassSelect
                value={fromAcc}
                onChange={(val) => setFromAcc(val)}
                className="w-full px-3 py-2.5 rounded-xl text-xs"
              >
                {accounts.map((a) => (
                  <option key={a.nama} value={a.nama}>
                    {a.nama} ({formatRupiah(a.totalSaldo)})
                  </option>
                ))}
              </FrostedGlassSelect>
            </div>

            <div>
              <label className="block mb-1 font-bold text-[11px] opacity-75">
                Ke Rekening Tujuan
              </label>
              <FrostedGlassSelect
                value={toAcc}
                onChange={(val) => setToAcc(val)}
                className="w-full px-3 py-2.5 rounded-xl text-xs"
              >
                {accounts.map((a) => (
                  <option key={a.nama} value={a.nama}>
                    {a.nama}
                  </option>
                ))}
              </FrostedGlassSelect>
            </div>

            <div>
              <label className="block mb-1 font-bold text-[11px] opacity-75">
                Nominal Transfer (Rp)
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Contoh: 150000"
                className="w-full px-3 py-2.5 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                required
              />
            </div>

            <div>
              <label className="block mb-1 font-bold text-[11px] opacity-75">
                Catatan (Opsional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Misal: Top up transport"
                className="w-full px-3 py-2.5 rounded-xl text-xs liquid-glass-input"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs transition disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Memproses Transfer...' : 'Transfer Saldo'}
            </button>
          </div>
        </form>
      </div>

      {/* Add Account Modal (Frosted Glass Minimalism) */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-[9999] w-screen h-[100dvh] flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-md animate-in fade-in duration-150"
          onClick={() => !isAccountSaving && setIsAddModalOpen(false)}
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
                Tambah Rekening / Wallet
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
                  Nama Rekening / Wallet
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Contoh: Seabank, GoPay, Mandiri"
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-medium"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Saldo Awal (Rp)
                  </label>
                  <input
                    type="number"
                    value={formSaldoAwal}
                    onChange={(e) => setFormSaldoAwal(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Total Saldo Saat Ini (Rp)
                  </label>
                  <input
                    type="number"
                    value={formTotalSaldo}
                    onChange={(e) => setFormTotalSaldo(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3.5 border-t border-current/10">
                <button
                  type="button"
                  disabled={isAccountSaving}
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-current/15 text-xs font-bold hover:bg-current/5 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isAccountSaving}
                  className="px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  {isAccountSaving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Account Modal (Frosted Glass Minimalism) */}
      {editingAccount && (
        <div
          className="fixed inset-0 z-[9999] w-screen h-[100dvh] flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-md animate-in fade-in duration-150"
          onClick={() => !isAccountSaving && setEditingAccount(null)}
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
                Edit Rekening ({editingAccount.nama})
              </h4>
              <button
                type="button"
                onClick={() => setEditingAccount(null)}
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
                  Nama Rekening / Wallet
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-medium"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Saldo Awal (Rp)
                  </label>
                  <input
                    type="number"
                    value={formSaldoAwal}
                    onChange={(e) => setFormSaldoAwal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block mb-1 font-bold text-[11px] opacity-75">
                    Total Saldo Saat Ini (Rp)
                  </label>
                  <input
                    type="number"
                    value={formTotalSaldo}
                    onChange={(e) => setFormTotalSaldo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-between items-center pt-3.5 border-t border-current/10">
                <button
                  type="button"
                  disabled={isAccountSaving}
                  onClick={() => handleDelete(editingAccount.nama)}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer disabled:opacity-50"
                >
                  Hapus Rekening
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isAccountSaving}
                    onClick={() => setEditingAccount(null)}
                    className="px-4 py-2 rounded-xl border border-current/15 text-xs font-bold hover:bg-current/5 transition cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isAccountSaving}
                    className="px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
                  >
                    {isAccountSaving ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      {deletingAccountName && (
        <ConfirmationModal
          isOpen={Boolean(deletingAccountName)}
          title="Hapus Rekening / Wallet"
          message={`Yakin ingin menghapus rekening/wallet "${deletingAccountName}" dan menyinkronkannya ke Google Sheets?`}
          confirmLabel={isAccountSaving ? 'Menghapus...' : 'Hapus'}
          cancelLabel="Batal"
          variant="danger"
          settings={settings}
          onConfirm={handleConfirmDeleteAccount}
          onCancel={() => !isAccountSaving && setDeletingAccountName(null)}
        />
      )}
    </div>
  );
};
