import React, { useState } from 'react';
import { GlassContainer } from './GlassContainer';
import { GlassButton } from './GlassButton';
import { BankLogo } from './BankLogo';
import { ConfirmationModal } from './ConfirmationModal';
import { GlassSettings, AccountBalance, Transaction } from '../types';
import { AVAILABLE_ACCOUNTS } from '../data/initialData';
import { formatRupiah } from '../lib/sheetsApi';
import { triggerHaptic } from '../lib/haptics';
import {
  Landmark,
  CreditCard,
  Banknote,
  ShieldCheck,
  ArrowRightLeft,
  PieChart,
  CheckCircle2,
  AlertCircle,
  TrendingDown,
  TrendingUp,
  Plus,
  Pencil,
  Trash2,
  X,
  Wallet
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
  totalInvestment,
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

  const isLight = settings.themeMode === 'light' || settings.themeMode === 'beige';
  const isDark = !isLight;

  // Total All Assets synchronized exactly with Home Net Worth (totalAset)
  const totalAllAssets = typeof totalNetWorth === 'number' && totalNetWorth > 0
    ? totalNetWorth
    : accounts.reduce((sum, a) => sum + a.totalSaldo, 0);

  const totalLiquidCash = accounts
    .filter((a) => !a.nama.toLowerCase().includes('investasi'))
    .reduce((sum, a) => sum + a.totalSaldo, 0);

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
      setTransferSuccess(`Berhasil memindahkan ${formatRupiah(numericAmount)} dari ${fromAcc} ke ${toAcc} & tersingkron ke Google Sheet!`);
      setAmount('');
      setNote('');
      setTimeout(() => setTransferSuccess(null), 5000);
    } catch (err: any) {
      setTransferError(`Gagal transfer: ${err?.message || 'Periksa izin Google Sheets.'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getAccountIcon = (nama: string) => {
    const n = nama.toLowerCase();
    if (n.includes('cash') || n.includes('tunai')) return <Banknote className="w-5 h-5 text-emerald-400" />;
    if (n.includes('savings') || n.includes('darurat'))
      return <ShieldCheck className="w-5 h-5 text-amber-400" />;
    if (n.includes('jago') || n.includes('blu') || n.includes('allo') || n.includes('gopay') || n.includes('ovo') || n.includes('wallet'))
      return <CreditCard className="w-5 h-5 text-purple-400" />;
    return <Landmark className="w-5 h-5 text-blue-400" />;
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
    <div className="space-y-6">
      {/* Top Banner KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <GlassContainer settings={settings} className="p-4 sm:p-5">
          <span className={`text-[10px] font-bold uppercase tracking-wider block mb-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Total Kas Likuid Siap Pakai
          </span>
          <h3 className={`text-xl sm:text-2xl font-black font-mono ${isLight ? 'text-slate-900' : 'text-white'}`}>{formatRupiah(totalLiquidCash)}</h3>
          <p className={`text-[11px] mt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Rekening Bank, Kantong Budget, & E-Wallet</p>
        </GlassContainer>

        <GlassContainer settings={settings} className="p-4 sm:p-5">
          <span className={`text-[10px] font-bold uppercase tracking-wider block mb-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Total Kekayaan Seluruh Rekening
          </span>
          <h3 className={`text-xl sm:text-2xl font-black font-mono ${isLight ? 'text-slate-900' : 'text-white'}`}>{formatRupiah(totalAllAssets)}</h3>
          <p className={`text-[11px] mt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Termasuk Saldo Portofolio Investasi</p>
        </GlassContainer>

        <GlassContainer settings={settings} className="p-4 sm:p-5">
          <span className={`text-[10px] font-bold uppercase tracking-wider block mb-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Jumlah Rekening & Wallet
          </span>
          <h3 className={`text-xl sm:text-2xl font-black font-mono ${isLight ? 'text-slate-900' : 'text-white'}`}>{accounts.length} Akun</h3>
          <p className={`text-[11px] mt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Tersinkronisasi dengan Google Sheet</p>
        </GlassContainer>
      </div>

      {/* Grid of Accounts & Balances */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <h3 className={`text-base sm:text-lg font-bold tracking-tight flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
            Daftar Saldo Per Rekening & Wallet
          </h3>

          <button
            onClick={handleOpenAdd}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold text-xs self-start sm:self-auto transition-all active:scale-95 shadow-sm cursor-pointer ${
              isLight
                ? 'bg-slate-900 hover:bg-slate-800 text-white'
                : 'bg-white hover:bg-slate-100 text-slate-900'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Rekening / Wallet</span>
          </button>
        </div>

        {pageError && (
          <div className="mb-3 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{pageError}</span>
            </div>
            <button onClick={() => setPageError(null)} className="font-bold opacity-75 hover:opacity-100 cursor-pointer">
              Tutup
            </button>
          </div>
        )}

        {accounts.length > 0 ? (
          <GlassContainer settings={settings} className="px-4 sm:px-5 py-1 divide-y divide-current/10">
            {accounts.map((acc) => {
              const isInvestasi = acc.nama.toLowerCase().includes('investasi');
              const percentOfLiquid =
                totalLiquidCash > 0 ? ((acc.totalSaldo / totalLiquidCash) * 100).toFixed(1) : '0';

              return (
                <div
                  key={acc.nama}
                  className="py-3 sm:py-3.5 flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BankLogo name={acc.nama} size="lg" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4
                          className={`font-bold text-xs sm:text-sm truncate ${
                            isLight ? 'text-slate-900' : 'text-white'
                          }`}
                          title={acc.nama}
                        >
                          {acc.nama}
                        </h4>
                        {!isInvestasi && (
                          <span
                            className={`text-[10px] font-mono font-bold opacity-65 shrink-0 ${
                              isLight ? 'text-sky-700' : 'text-sky-300'
                            }`}
                          >
                            {percentOfLiquid}%
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] sm:text-[11px] font-mono block truncate ${
                          isLight ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      >
                        {isInvestasi ? 'Aset Investasi' : 'Operasional'} • Awal: {formatRupiah(acc.saldoAwal ?? 0)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span
                      className={`text-xs sm:text-base font-black font-mono tabular-nums ${
                        isLight ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {formatRupiah(acc.totalSaldo)}
                    </span>

                    <div className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => handleOpenEdit(acc)}
                        className={`p-1 rounded-md transition cursor-pointer ${
                          isLight
                            ? 'hover:bg-slate-200 text-slate-500 hover:text-slate-800'
                            : 'hover:bg-white/15 text-slate-400 hover:text-white'
                        }`}
                        title="Edit Rekening / Wallet"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => handleDelete(acc.nama)}
                        className={`p-1 rounded-md transition cursor-pointer ${
                          isLight
                            ? 'hover:bg-rose-100 text-slate-500 hover:text-rose-600'
                            : 'hover:bg-rose-500/20 text-slate-400 hover:text-rose-400'
                        }`}
                        title="Hapus Rekening / Wallet"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </GlassContainer>
        ) : (
          <div className={`p-8 rounded-2xl border text-center space-y-3 ${
            isLight ? 'bg-white border-slate-200 text-slate-600' : 'bg-white/[0.03] border-white/10 text-slate-400'
          }`}>
            <Landmark className="w-8 h-8 mx-auto text-slate-400" />
            <h4 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>Belum Ada Rekening Terdaftar</h4>
            <p className="text-xs max-w-sm mx-auto">
              Daftarkan rekening bank, dompet digital, atau pos kas tunai untuk melacak saldo dan mutasi secara akurat.
            </p>
            <button
              onClick={handleOpenAdd}
              className={`px-4 py-2 rounded-xl text-xs font-semibold shadow-xs transition active:scale-95 cursor-pointer inline-flex items-center gap-1.5 ${
                isLight ? 'bg-slate-900 hover:bg-slate-800 text-white' : 'bg-white hover:bg-slate-100 text-slate-900'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Rekening Pertama</span>
            </button>
          </div>
        )}
      </div>

      {/* Internal Transfer Card */}
      <GlassContainer settings={settings} className="p-5">
        <div className={`flex items-center gap-2 mb-3 pb-3 border-b ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
          <ArrowRightLeft className={`w-4 h-4 ${isLight ? 'text-slate-700' : 'text-slate-300'}`} />
          <h4 className={`text-sm font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
            Transfer Internal Antar Rekening & Kantong
          </h4>
        </div>

        {transferSuccess && (
          <div className={`mb-4 p-3 rounded-xl border text-xs flex items-center gap-2 ${
            isLight ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-emerald-500/20 border-emerald-400/30 text-emerald-300'
          }`}>
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{transferSuccess}</span>
          </div>
        )}

        {transferError && (
          <div className={`mb-4 p-3 rounded-xl border text-xs flex items-center gap-2 ${
            isLight ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-rose-500/15 border-rose-400/30 text-rose-300'
          }`}>
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{transferError}</span>
          </div>
        )}

        <form onSubmit={handleExecuteTransfer} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={`block mb-1 font-medium ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Dari Rekening Sumber:</label>
              <select
                value={fromAcc}
                onChange={(e) => setFromAcc(e.target.value)}
                className={`w-full p-2.5 rounded-xl border outline-none cursor-pointer transition ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900 focus:border-slate-800'
                    : 'bg-white/5 border-white/15 text-white focus:border-slate-400'
                }`}
              >
                {accounts.map((a) => (
                  <option key={a.nama} value={a.nama} className={isLight ? "bg-white text-slate-900" : "bg-slate-900 text-white"}>
                    {a.nama} ({formatRupiah(a.totalSaldo)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={`block mb-1 font-medium ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Ke Rekening Tujuan:</label>
              <select
                value={toAcc}
                onChange={(e) => setToAcc(e.target.value)}
                className={`w-full p-2.5 rounded-xl border outline-none cursor-pointer transition ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900 focus:border-slate-800'
                    : 'bg-white/5 border-white/15 text-white focus:border-slate-400'
                }`}
              >
                {accounts.map((a) => (
                  <option key={a.nama} value={a.nama} className={isLight ? "bg-white text-slate-900" : "bg-slate-900 text-white"}>
                    {a.nama}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={`block mb-1 font-medium ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Nominal Transfer (Rp):</label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Contoh: 150000"
                className={`w-full p-2.5 rounded-xl border outline-none transition ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-slate-800'
                    : 'bg-white/5 border-white/15 text-white placeholder:text-slate-500 focus:border-slate-400'
                }`}
                required
              />
            </div>

            <div>
              <label className={`block mb-1 font-medium ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Catatan (Opsional):</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Misal: Top up kantong transport"
                className={`w-full p-2.5 rounded-xl border outline-none transition ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-slate-800'
                    : 'bg-white/5 border-white/15 text-white placeholder:text-slate-500 focus:border-slate-400'
                }`}
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className={`px-4 py-2 rounded-xl font-bold text-xs shadow-sm transition active:scale-95 disabled:opacity-50 cursor-pointer ${
                isLight
                  ? 'bg-slate-900 hover:bg-slate-800 text-white'
                  : 'bg-white hover:bg-slate-100 text-slate-900'
              }`}
            >
              {isSubmitting ? 'Memproses Transfer...' : 'Eksekusi Transfer'}
            </button>
          </div>
        </form>
      </GlassContainer>

      {/* Add Account Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl bg-[#0e1224] border border-white/20 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-400" />
                Tambah Rekening / Wallet Baru
              </h4>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAdd} className="space-y-3.5 text-xs">
              {modalError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="text-slate-300 block mb-1 font-medium">Nama Rekening / E-Wallet:</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Contoh: Seabank / GoPay / ShopeePay / Mandiri"
                  className="w-full p-2.5 rounded-xl bg-white/5 border border-white/15 text-white focus:border-sky-400 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-medium">Saldo Awal (Rp):</label>
                <input
                  type="number"
                  value={formSaldoAwal}
                  onChange={(e) => setFormSaldoAwal(e.target.value)}
                  placeholder="0"
                  className="w-full p-2.5 rounded-xl bg-white/5 border border-white/15 text-white focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-medium">Total Saldo Saat Ini (Rp):</label>
                <input
                  type="number"
                  value={formTotalSaldo}
                  onChange={(e) => setFormTotalSaldo(e.target.value)}
                  placeholder="0"
                  className="w-full p-2.5 rounded-xl bg-white/5 border border-white/15 text-white focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  disabled={isAccountSaving}
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isAccountSaving}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-xs shadow-md transition active:scale-95 disabled:opacity-50"
                >
                  {isAccountSaving ? 'Menyimpan ke Sheet...' : 'Simpan Rekening'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Account Modal */}
      {editingAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl bg-[#0e1224] border border-white/20 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Pencil className="w-4 h-4 text-sky-400" />
                Edit Rekening / Wallet ({editingAccount.nama})
              </h4>
              <button
                onClick={() => setEditingAccount(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5 text-xs">
              {modalError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="text-slate-300 block mb-1 font-medium">Nama Rekening / Wallet:</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-white/5 border border-white/15 text-white focus:border-sky-400 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-medium">Saldo Awal (Rp):</label>
                <input
                  type="number"
                  value={formSaldoAwal}
                  onChange={(e) => setFormSaldoAwal(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-white/5 border border-white/15 text-white focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-medium">Total Saldo Saat Ini (Rp):</label>
                <input
                  type="number"
                  value={formTotalSaldo}
                  onChange={(e) => setFormTotalSaldo(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-white/5 border border-white/15 text-white focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="flex justify-between items-center pt-3 border-t border-white/10">
                <button
                  type="button"
                  disabled={isAccountSaving}
                  onClick={() => handleDelete(editingAccount.nama)}
                  className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs transition disabled:opacity-50"
                >
                  Hapus Rekening
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isAccountSaving}
                    onClick={() => setEditingAccount(null)}
                    className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isAccountSaving}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition active:scale-95 disabled:opacity-50"
                  >
                    {isAccountSaving ? 'Menyimpan...' : 'Perbarui Rekening'}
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
