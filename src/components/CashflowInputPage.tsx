import React, { useState, useMemo } from 'react';
import { ConfirmationModal } from './ConfirmationModal';
import { BankLogo } from './BankLogo';
import {
  Transaction,
  GlassSettings,
  TransactionType
} from '../types';
import {
  AVAILABLE_CATEGORIES,
  AVAILABLE_ACCOUNTS
} from '../data/initialData';
import { formatRupiah } from '../lib/sheetsApi';
import {
  SHEET_MONTHS,
  normalizeMonthTitleCase
} from '../lib/sheetStyles';
import { triggerHaptic } from '../lib/haptics';
import {
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  CheckCircle2,
  Wallet,
  Send,
  RefreshCw,
  Search,
  Download,
  Trash2,
  Edit2,
  X,
  ArrowLeft,
  ArrowRight,
  AlertCircle
} from 'lucide-react';

interface CashflowInputPageProps {
  settings: GlassSettings;
  onAddTransaction: (tx: Omit<Transaction, 'id'>, autoSync: boolean) => Promise<void>;
  transactions: Transaction[];
  onEditTransaction?: (tx: Transaction) => Promise<void>;
  onDeleteTransaction?: (id: string) => Promise<void>;
  onSyncGoogleSheet?: () => void;
  isSyncing?: boolean;
  isGoogleConnected: boolean;
  onNavigateToJournal?: () => void;
  currentSheetName?: string;
  onSelectMonth?: (month: string) => void;
  availableSheets?: string[];
}

export const CashflowInputPage: React.FC<CashflowInputPageProps> = ({
  settings,
  onAddTransaction,
  transactions,
  onEditTransaction,
  onDeleteTransaction,
  onSyncGoogleSheet,
  isSyncing = false,
  currentSheetName = 'September'
}) => {
  // Multi-Step Popup Input Berkala State
  const [isInputPopupOpen, setIsInputPopupOpen] = useState<boolean>(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [wizardError, setWizardError] = useState<string | null>(null);

  // Form state inside Popup
  const [selectedType, setSelectedType] = useState<TransactionType>('Expense');
  const [selectedCategory, setSelectedCategory] = useState<string>('Jajan');
  const [selectedAccount, setSelectedAccount] = useState<string>('Bank BCA');
  const [bulan, setBulan] = useState<string>(currentSheetName);
  const [nominal, setNominal] = useState<string>('');
  const [catatan, setCatatan] = useState<string>('');
  const [autoSyncToSheets, setAutoSyncToSheets] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Ledger Filter & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterKategori, setFilterKategori] = useState<string>('all');
  const [filterAkun] = useState<string>('all');
  const [sortOrder] = useState<'sheet' | 'newest'>('sheet');

  // Edit & Delete Modals
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);

  React.useEffect(() => {
    if (currentSheetName) {
      setBulan(currentSheetName);
    }
  }, [currentSheetName]);

  const isLight = settings.themeMode === 'light' || settings.themeMode === 'beige';
  const isDark = !isLight;

  // Macro Metrics for Cashflow
  const totalIncome = useMemo(() => {
    return transactions
      .filter((t) => t.tipe === 'Income')
      .reduce((sum, t) => sum + t.jumlah, 0);
  }, [transactions]);

  const totalExpense = useMemo(() => {
    return transactions
      .filter((t) => t.tipe === 'Expense')
      .reduce((sum, t) => sum + t.jumlah, 0);
  }, [transactions]);

  const totalTransfers = useMemo(() => {
    return transactions
      .filter((t) => t.tipe === 'Transfer Keluar' || t.tipe === 'Transfer Masuk')
      .reduce((sum, t) => sum + t.jumlah, 0);
  }, [transactions]);

  const freeCashflow = totalIncome - totalExpense;

  // Filtered transactions for the ledger view
  const filteredTransactions = useMemo(() => {
    const list = transactions.filter((tx) => {
      const matchSearch =
        (tx.catatan || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (tx.kategori || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (tx.akun || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchType = filterType === 'all' || tx.tipe === filterType;
      const matchKat = filterKategori === 'all' || tx.kategori === filterKategori;
      const matchAkun = filterAkun === 'all' || tx.akun === filterAkun;

      return matchSearch && matchType && matchKat && matchAkun;
    });

    return list.sort((a, b) => {
      if (sortOrder === 'sheet') {
        const rowA = a.rowIndex ?? 999999;
        const rowB = b.rowIndex ?? 999999;
        return rowA - rowB;
      } else {
        const rowA = a.rowIndex ?? 0;
        const rowB = b.rowIndex ?? 0;
        return rowB - rowA;
      }
    });
  }, [transactions, searchQuery, filterType, filterKategori, filterAkun, sortOrder]);

  const quickAmounts = [10000, 25000, 50000, 100000, 250000, 500000, 1000000, 2000000];

  const handleAddQuickAmount = (val: number) => {
    triggerHaptic('light');
    const current = parseFloat(nominal.replace(/[^0-9.-]/g, '')) || 0;
    setNominal((current + val).toString());
    setWizardError(null);
  };

  const handleSelectCategory = (kat: string) => {
    triggerHaptic('selection');
    setSelectedCategory(kat);
    if (kat === 'Listrik') setSelectedAccount('Allo Bank');
    else if (kat === 'Transport') setSelectedAccount('Jago-Transport');
    else if (kat === 'Entertainment') setSelectedAccount('Jago-Entertainment');
    else if (kat === 'Dating') setSelectedAccount('Blu BCA - Date');
    else if (kat === 'Salary') {
      setSelectedAccount('Bank BCA');
      setSelectedType('Income');
    }
  };

  const handleOpenWizard = (initialType?: TransactionType) => {
    triggerHaptic('medium');
    if (initialType) {
      setSelectedType(initialType);
      if (initialType === 'Income') {
        setSelectedCategory('Salary');
        setSelectedAccount('Bank BCA');
      } else if (initialType === 'Transfer Keluar' || initialType === 'Transfer Masuk') {
        setSelectedCategory('Transfer Internal');
      }
    }
    setBulan(currentSheetName);
    setWizardStep(1);
    setWizardError(null);
    setIsInputPopupOpen(true);
  };

  const handleCloseWizard = () => {
    triggerHaptic('light');
    setIsInputPopupOpen(false);
    setWizardError(null);
  };

  const numericNominal = parseFloat(nominal.replace(/[^0-9.-]/g, '')) || 0;

  const handleNextStep = () => {
    triggerHaptic('selection');
    setWizardError(null);
    if (wizardStep === 1) {
      setWizardStep(2);
    } else if (wizardStep === 2) {
      if (!selectedCategory || !selectedAccount) {
        setWizardError('Pilih kategori dan rekening terlebih dahulu.');
        return;
      }
      setWizardStep(3);
    } else if (wizardStep === 3) {
      if (isNaN(numericNominal) || numericNominal <= 0) {
        triggerHaptic('warning');
        setWizardError('Mohon masukkan nominal mutasi lebih dari Rp 0 sebelum lanjut.');
        return;
      }
      setWizardStep(4);
    }
  };

  const handlePrevStep = () => {
    triggerHaptic('selection');
    setWizardError(null);
    if (wizardStep === 2) setWizardStep(1);
    else if (wizardStep === 3) setWizardStep(2);
    else if (wizardStep === 4) setWizardStep(3);
  };

  const handleSubmitWizard = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isNaN(numericNominal) || numericNominal <= 0) {
      triggerHaptic('warning');
      setWizardError('Mohon masukkan nominal angka yang valid.');
      setWizardStep(3);
      return;
    }

    try {
      setIsSubmitting(true);
      await onAddTransaction(
        {
          bulan: normalizeMonthTitleCase(bulan),
          kategori: selectedCategory,
          akun: selectedAccount,
          tipe: selectedType,
          jumlah: numericNominal,
          catatan: catatan.trim() || `${selectedCategory} (${selectedAccount})`
        },
        autoSyncToSheets
      );

      triggerHaptic('success');
      setSuccessMessage(
        `Sukses mencatat ${formatRupiah(numericNominal)} ke "${selectedCategory}" (${selectedAccount})!`
      );

      setNominal('');
      setCatatan('');
      setWizardStep(1);
      setIsInputPopupOpen(false);
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      triggerHaptic('error');
      setWizardError(`Gagal menyimpan: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx || !onEditTransaction) return;
    try {
      setIsSubmitting(true);
      await onEditTransaction(editingTx);
      triggerHaptic('success');
      setEditingTx(null);
      setSuccessMessage(`Transaksi "${editingTx.catatan}" berhasil diperbarui!`);
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch (err: any) {
      setSuccessMessage(`Gagal memperbarui transaksi: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTx || !onDeleteTransaction) return;
    try {
      setIsSubmitting(true);
      await onDeleteTransaction(deletingTx.id);
      triggerHaptic('success');
      setSuccessMessage(`Transaksi "${deletingTx.catatan}" berhasil dihapus.`);
      setDeletingTx(null);
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch (err: any) {
      setSuccessMessage(`Gagal menghapus transaksi: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportCSV = () => {
    if (transactions.length === 0) return;
    triggerHaptic('medium');
    const headers = ['Row', 'Bulan', 'Kategori', 'Akun', 'Tipe', 'Nominal (Rp)', 'Catatan'];
    const rows = transactions.map((t) => [
      t.rowIndex || '-',
      t.bulan,
      `"${t.kategori.replace(/"/g, '""')}"`,
      `"${t.akun.replace(/"/g, '""')}"`,
      t.tipe,
      t.jumlah,
      `"${(t.catatan || '').replace(/"/g, '""')}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `mutasi_${currentSheetName.toLowerCase()}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const typeOptions: Array<{
    id: TransactionType;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    accentClass: string;
    selectedClass: string;
  }> = [
    {
      id: 'Expense',
      label: 'Pengeluaran',
      subtitle: 'Belanja, tagihan, makan, transport & kebutuhan',
      icon: ArrowUpRight,
      accentClass: 'text-rose-600 dark:text-rose-400',
      selectedClass: 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300'
    },
    {
      id: 'Income',
      label: 'Pemasukan',
      subtitle: 'Gaji, bonus, dividen, atau pemasukan dana baru',
      icon: ArrowDownLeft,
      accentClass: 'text-emerald-600 dark:text-emerald-400',
      selectedClass: 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    },
    {
      id: 'Transfer Keluar',
      label: 'Transfer Out',
      subtitle: 'Pindah dana keluar ke rekening atau dompet lain',
      icon: ArrowRightLeft,
      accentClass: 'text-amber-600 dark:text-amber-400',
      selectedClass: 'border-amber-500 bg-amber-500/10 text-amber-800 dark:text-amber-300'
    },
    {
      id: 'Transfer Masuk',
      label: 'Transfer In',
      subtitle: 'Terima pindahan dana masuk dari rekening lain',
      icon: ArrowRightLeft,
      accentClass: 'text-sky-600 dark:text-sky-400',
      selectedClass: 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
    }
  ];

  const getTypeLabel = (t: TransactionType) => {
    if (t === 'Expense') return 'Pengeluaran';
    if (t === 'Income') return 'Pemasukan';
    if (t === 'Transfer Keluar') return 'Transfer Out';
    if (t === 'Transfer Masuk') return 'Transfer In';
    return t;
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-2 sm:px-4 py-2 space-y-6">
      {/* 1. URUTAN PERTAMA: FOKUS INPUT TRANSAKSI & MUTASI (Minimalist Action Header) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-current/10">
        <div>
          <h1 className={`text-base sm:text-lg font-extrabold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
            Input Transaksi & Mutasi
          </h1>
          <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Periode Aktif: <strong className={isLight ? 'text-slate-800' : 'text-slate-200'}>{currentSheetName}</strong> • {transactions.length} baris tercatat
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleOpenWizard()}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4 text-white" />
            <span>Tambah Transaksi</span>
          </button>
        </div>
      </div>

      {/* Top Banner Alert */}
      {successMessage && (
        <div className="py-2.5 px-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="font-semibold">{successMessage}</span>
          </div>
          <button
            onClick={() => setSuccessMessage(null)}
            className="opacity-75 hover:opacity-100 px-2 py-0.5 text-xs font-bold cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 2. URUTAN KEDUA (DI BAWAH INPUT TRANSAKSI): PEMASUKAN, PENGELUARAN, MUTASI INTERNAL, ARUS KAS BERSIH (Tanpa Box Container) */}
      <div className="py-3.5 border-b border-current/10 grid grid-cols-2 sm:grid-cols-4 gap-y-4 gap-x-4 sm:gap-x-0 sm:divide-x divide-current/10">
        {/* Pemasukan */}
        <div className="sm:pr-4">
          <div className="flex items-center gap-1.5 mb-1">
            <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Pemasukan
            </span>
          </div>
          <span className={`text-sm sm:text-base font-mono font-black truncate block tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
            {formatRupiah(totalIncome)}
          </span>
        </div>

        {/* Pengeluaran */}
        <div className="sm:px-4">
          <div className="flex items-center gap-1.5 mb-1">
            <ArrowUpRight className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Pengeluaran
            </span>
          </div>
          <span className={`text-sm sm:text-base font-mono font-black truncate block tabular-nums ${isDark ? 'text-rose-400' : 'text-rose-700'}`}>
            {formatRupiah(totalExpense)}
          </span>
        </div>

        {/* Mutasi Internal */}
        <div className="sm:px-4">
          <div className="flex items-center gap-1.5 mb-1">
            <ArrowRightLeft className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
            <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Mutasi Internal
            </span>
          </div>
          <span className={`text-sm sm:text-base font-mono font-black truncate block tabular-nums ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
            {formatRupiah(totalTransfers)}
          </span>
        </div>

        {/* Arus Kas Bersih */}
        <div className="sm:pl-4">
          <div className="flex items-center gap-1.5 mb-1">
            <Wallet className={`w-3.5 h-3.5 shrink-0 ${freeCashflow >= 0 ? 'text-blue-500' : 'text-rose-500'}`} />
            <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Arus Kas Bersih
            </span>
          </div>
          <span
            className={`text-sm sm:text-base font-mono font-black truncate block tabular-nums ${
              freeCashflow >= 0
                ? isDark
                  ? 'text-white'
                  : 'text-slate-900'
                : isDark
                ? 'text-rose-400'
                : 'text-rose-700'
            }`}
          >
            {formatRupiah(freeCashflow)}
          </span>
        </div>
      </div>

      {/* 3. URUTAN KETIGA: DAFTAR MUTASI & RIWAYAT TRANSAKSI (Clean Minimalism Tanpa Container, Isi Tetap Sama) */}
      <div className="space-y-4">
        {/* Header Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className={`text-sm sm:text-base font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Riwayat Mutasi Transaksi
            </h2>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Total {transactions.length} baris tercatat pada periode {currentSheetName}
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={handleExportCSV}
              className={`py-1.5 text-xs font-bold flex items-center gap-1.5 transition hover:underline cursor-pointer ${
                isLight ? 'text-slate-700 hover:text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
              title="Unduh data mutasi sebagai CSV"
            >
              <Download className="w-3.5 h-3.5 text-blue-500" />
              <span>Export CSV</span>
            </button>

            {onSyncGoogleSheet && (
              <button
                onClick={() => {
                  triggerHaptic('light');
                  onSyncGoogleSheet();
                }}
                disabled={isSyncing}
                className={`py-1.5 text-xs font-bold flex items-center gap-1.5 transition hover:underline disabled:opacity-50 cursor-pointer ${
                  isLight ? 'text-blue-700 hover:text-blue-900' : 'text-blue-400 hover:text-blue-300'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Sync Sheet</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          {/* Search */}
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari keterangan, kategori, atau akun..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl text-xs liquid-glass-input"
            />
          </div>

          {/* Filter Tipe */}
          <div>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input cursor-pointer"
            >
              <option value="all">Semua Tipe</option>
              <option value="Expense">Pengeluaran</option>
              <option value="Income">Pemasukan</option>
              <option value="Transfer Keluar">Transfer Keluar</option>
              <option value="Transfer Masuk">Transfer Masuk</option>
            </select>
          </div>

          {/* Filter Kategori */}
          <div>
            <select
              value={filterKategori}
              onChange={(e) => setFilterKategori(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input cursor-pointer"
            >
              <option value="all">Semua Kategori</option>
              {AVAILABLE_CATEGORIES.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Transaction List (No Outer Container, No Per-Item Box Container, Separated by Clean Divider Lines) */}
        <div className="divide-y divide-current/10 border-t border-b border-current/10">
          {filteredTransactions.length === 0 ? (
            <div className="py-10 text-center space-y-2.5">
              <p className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                {transactions.length === 0
                  ? `Belum ada catatan mutasi di periode ${currentSheetName}`
                  : 'Tidak ada transaksi yang cocok dengan filter'}
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {transactions.length === 0
                  ? 'Klik tombol Tambah Transaksi di atas untuk mulai mencatat pengeluaran, pemasukan, atau transfer.'
                  : 'Coba ubah kata kunci pencarian atau reset filter di atas.'}
              </p>
              {transactions.length === 0 && (
                <button
                  onClick={() => handleOpenWizard()}
                  className="mt-1 px-4 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs transition cursor-pointer"
                >
                  + Tambah Transaksi
                </button>
              )}
            </div>
          ) : (
            filteredTransactions.map((tx) => {
              const isIncome = tx.tipe === 'Income' || tx.tipe === 'Transfer Masuk';
              const isExpense = tx.tipe === 'Expense' || tx.tipe === 'Transfer Keluar';

              return (
                <div
                  key={tx.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors hover:bg-current/[0.02]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        tx.tipe === 'Income'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : tx.tipe === 'Expense'
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {tx.tipe === 'Income' ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : tx.tipe === 'Expense' ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : (
                        <ArrowRightLeft className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-xs font-bold truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
                          {tx.catatan || tx.kategori}
                        </span>
                        <span className={`text-[11px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                          · {tx.kategori}
                        </span>
                        <span className={`text-[11px] font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                          · {tx.akun}
                        </span>
                        {tx.rowIndex && (
                          <span className="text-[10px] font-mono text-slate-400">
                            #{tx.rowIndex}
                          </span>
                        )}
                      </div>
                      <span className={`text-[10px] block mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {tx.bulan} • {tx.tipe}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 self-end sm:self-center shrink-0">
                    <span
                      className={`font-mono font-black text-xs sm:text-sm tracking-tight tabular-nums ${
                        isIncome
                          ? isLight
                            ? 'text-emerald-700'
                            : 'text-emerald-400'
                          : isLight
                          ? 'text-rose-700'
                          : 'text-rose-400'
                      }`}
                    >
                      {isExpense ? '-' : '+'} {formatRupiah(tx.jumlah)}
                    </span>

                    <div className="flex items-center gap-1 shrink-0">
                      {onEditTransaction && (
                        <button
                          onClick={() => {
                            triggerHaptic('light');
                            setEditingTx(tx);
                          }}
                          className="p-1.5 rounded-lg hover:bg-current/10 text-slate-400 hover:text-current transition cursor-pointer"
                          title="Edit transaksi"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onDeleteTransaction && (
                        <button
                          onClick={() => {
                            triggerHaptic('light');
                            setDeletingTx(tx);
                          }}
                          className="p-1.5 rounded-lg hover:bg-rose-500/15 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                          title="Hapus transaksi"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* POPUP INPUT BERKALA (4-STEP WIZARD MODAL) */}
      {isInputPopupOpen && (
        <div className="fixed inset-0 z-[9999] w-screen h-[100dvh] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div
            className={`w-full max-w-lg rounded-2xl border p-5 shadow-2xl relative flex flex-col max-h-[90dvh] overflow-y-auto ${
              isDark
                ? 'bg-[#131822] border-[#263042] text-[#f8fafc]'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            {/* Popup Header + Tombol X (Cancel) di Pojok Kanan */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-current/10">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 block">
                  Langkah {wizardStep} dari 4
                </span>
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
                  {wizardStep === 1 && 'Pilih Tipe Mutasi'}
                  {wizardStep === 2 && 'Pilih Kategori & Rekening'}
                  {wizardStep === 3 && 'Nominal Mutasi & Catatan'}
                  {wizardStep === 4 && 'Crosscheck & Simpan Mutasi'}
                </h3>
              </div>

              <button
                type="button"
                onClick={handleCloseWizard}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-current/10 opacity-70 hover:opacity-100 transition cursor-pointer shrink-0"
                title="Batal & Tutup"
                aria-label="Tutup popup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Step Progress Bar (4 Steps) */}
            <div className="grid grid-cols-4 gap-1.5 pt-3 pb-2">
              {[1, 2, 3, 4].map((stepNum) => {
                const isActive = wizardStep === stepNum;
                const isPassed = wizardStep > stepNum;
                return (
                  <button
                    key={stepNum}
                    type="button"
                    onClick={() => {
                      if (stepNum < wizardStep) {
                        setWizardError(null);
                        setWizardStep(stepNum as 1 | 2 | 3 | 4);
                      } else if (stepNum === 4 && numericNominal > 0) {
                        setWizardError(null);
                        setWizardStep(4);
                      } else if (stepNum <= 3) {
                        setWizardError(null);
                        setWizardStep(stepNum as 1 | 2 | 3);
                      }
                    }}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#1d4ed8]'
                        : isPassed
                        ? 'bg-emerald-500'
                        : 'bg-current/15'
                    }`}
                    title={`Langkah ${stepNum}`}
                  />
                );
              })}
            </div>

            {/* Error Alert inside Popup */}
            {wizardError && (
              <div className="mt-2 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="font-medium">{wizardError}</span>
              </div>
            )}

            {/* STEP 1: PILIH TIPE MUTASI (PENGELUARAN - PEMASUKAN - TRANSFER OUT - TRANSFER IN) */}
            {wizardStep === 1 && (
              <div className="py-4 space-y-2.5">
                <p className="text-xs opacity-70">
                  Pilih jenis transaksi/mutasi yang ingin Anda catat pada periode <strong>{bulan}</strong>:
                </p>

                <div className="divide-y divide-current/10 border-t border-b border-current/10">
                  {typeOptions.map((opt) => {
                    const IconComp = opt.icon;
                    const isSelected = selectedType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('selection');
                          setSelectedType(opt.id);
                          if (opt.id === 'Income') {
                            setSelectedCategory('Salary');
                            setSelectedAccount('Bank BCA');
                          } else if (opt.id === 'Transfer Keluar' || opt.id === 'Transfer Masuk') {
                            setSelectedCategory('Transfer Internal');
                          } else if (selectedCategory === 'Salary' || selectedCategory === 'Transfer Internal') {
                            setSelectedCategory('Jajan');
                          }
                        }}
                        className={`w-full py-3 px-2.5 flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                          isSelected ? 'bg-blue-500/10' : 'hover:bg-current/[0.03]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <IconComp className={`w-4 h-4 shrink-0 ${opt.accentClass}`} />
                          <div className="min-w-0">
                            <span className="text-xs sm:text-sm font-bold block">{opt.label}</span>
                            <span className="text-[11px] opacity-65 block truncate">{opt.subtitle}</span>
                          </div>
                        </div>

                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'border-[#1d4ed8] bg-[#1d4ed8]'
                              : 'border-current/30'
                          }`}
                        >
                          {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 2: PILIH KATEGORI & REKENING / DOMPET */}
            {wizardStep === 2 && (
              <div className="py-4 space-y-4">
                {/* Kategori Pos */}
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider opacity-75 block mb-2">
                    1. Pilih Kategori Pos ({ getTypeLabel(selectedType) })
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {AVAILABLE_CATEGORIES.map((kat) => {
                      const isSel = selectedCategory === kat;
                      return (
                        <button
                          key={kat}
                          type="button"
                          onClick={() => handleSelectCategory(kat)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                            isSel
                              ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                              : 'border-current/15 hover:bg-current/5 opacity-85'
                          }`}
                        >
                          {kat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Rekening / Dompet */}
                <div className="pt-2 border-t border-current/10">
                  <label className="text-[11px] font-bold uppercase tracking-wider opacity-75 block mb-2">
                    2. Pilih Rekening / Dompet
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                    {AVAILABLE_ACCOUNTS.map((acc) => {
                      const isSel = selectedAccount === acc;
                      return (
                        <button
                          key={acc}
                          type="button"
                          onClick={() => {
                            triggerHaptic('selection');
                            setSelectedAccount(acc);
                          }}
                          className={`px-3 py-2 rounded-lg border text-xs font-bold flex items-center justify-between gap-2 transition cursor-pointer ${
                            isSel
                              ? 'border-[#1d4ed8] bg-blue-500/10 text-[#1d4ed8] dark:text-blue-300'
                              : 'border-current/15 hover:bg-current/5'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <BankLogo name={acc} size="sm" />
                            <span className="truncate">{acc}</span>
                          </div>
                          {isSel && <div className="w-2 h-2 rounded-full bg-[#1d4ed8] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Periode Bulan */}
                <div className="pt-2 border-t border-current/10 flex items-center justify-between gap-3">
                  <label className="text-xs font-bold opacity-75">
                    Periode Tab Bulan:
                  </label>
                  <select
                    value={normalizeMonthTitleCase(bulan)}
                    onChange={(e) => setBulan(e.target.value)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold border border-current/20 bg-transparent cursor-pointer"
                  >
                    {SHEET_MONTHS.map((m) => (
                      <option key={m} value={m} className="bg-slate-900 text-white">
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* STEP 3: NOMINAL MUTASI & CATATAN */}
            {wizardStep === 3 && (
              <div className="py-4 space-y-4">
                <div className="flex items-center justify-between text-xs opacity-75 pb-2 border-b border-current/10">
                  <span>{getTypeLabel(selectedType)} • <strong>{selectedCategory}</strong></span>
                  <span>Akun: <strong>{selectedAccount}</strong></span>
                </div>

                {/* Input Nominal */}
                <div className="text-center py-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider opacity-70 block mb-1">
                    Nominal Mutasi (Rp)
                  </label>
                  <div className="inline-flex items-center justify-center w-full">
                    <span className="text-xl font-bold opacity-60 mr-2">Rp</span>
                    <input
                      type="number"
                      autoFocus
                      placeholder="0"
                      value={nominal}
                      onChange={(e) => {
                        setNominal(e.target.value);
                        setWizardError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleNextStep();
                        }
                      }}
                      className="w-52 sm:w-64 text-center py-1.5 bg-transparent border-b-2 border-current/20 focus:border-[#1d4ed8] text-3xl sm:text-4xl font-mono font-black outline-none tracking-tight transition"
                    />
                  </div>
                  {numericNominal > 0 && (
                    <span className="text-xs font-mono font-bold text-[#1d4ed8] dark:text-blue-400 block mt-1.5">
                      {formatRupiah(numericNominal)}
                    </span>
                  )}

                  {/* Quick Amount Chips */}
                  <div className="flex items-center justify-center gap-1.5 flex-wrap mt-3">
                    {quickAmounts.map((amt) => (
                      <button
                        type="button"
                        key={amt}
                        onClick={() => handleAddQuickAmount(amt)}
                        className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold border border-current/15 hover:bg-current/5 transition active:scale-95 cursor-pointer"
                      >
                        +{amt >= 1000000 ? `${amt / 1000000}Jt` : `${amt / 1000}K`}
                      </button>
                    ))}
                    {numericNominal > 0 && (
                      <button
                        type="button"
                        onClick={() => setNominal('')}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {/* Input Catatan */}
                <div className="pt-2 border-t border-current/10">
                  <label className="text-xs font-bold block mb-1.5 opacity-80">
                    Catatan / Keterangan Mutasi
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Makan siang, bayar listrik, bensin, gaji..."
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleNextStep();
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs border border-current/20 bg-transparent outline-none focus:border-[#1d4ed8]"
                  />
                </div>
              </div>
            )}

            {/* STEP 4: CROSSCHECK DATA & SAVE */}
            {wizardStep === 4 && (
              <div className="py-4 space-y-4">
                <p className="text-xs opacity-75">
                  Periksa kembali rincian mutasi di bawah ini. Klik <strong>Back</strong> jika ada data yang ingin direvisi:
                </p>

                <div className="divide-y divide-current/10 border-t border-b border-current/10 text-xs">
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="opacity-70">Tipe Mutasi</span>
                    <span className="font-bold">{getTypeLabel(selectedType)}</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="opacity-70">Kategori Pos</span>
                    <span className="font-bold">{selectedCategory}</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="opacity-70">Rekening / Dompet</span>
                    <div className="flex items-center gap-2 font-bold">
                      <BankLogo name={selectedAccount} size="sm" />
                      <span>{selectedAccount}</span>
                    </div>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="opacity-70">Periode Tab</span>
                    <span className="font-bold">{normalizeMonthTitleCase(bulan)}</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="opacity-70">Nominal Mutasi</span>
                    <span className="text-base font-mono font-black text-[#1d4ed8] dark:text-blue-400">
                      {formatRupiah(numericNominal)}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="opacity-70">Catatan</span>
                    <span className="font-semibold text-right truncate max-w-[240px]">
                      {catatan.trim() || `${selectedCategory} (${selectedAccount})`}
                    </span>
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer select-none text-xs pt-1">
                  <input
                    type="checkbox"
                    checked={autoSyncToSheets}
                    onChange={(e) => setAutoSyncToSheets(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#1d4ed8] cursor-pointer"
                  />
                  <span className="opacity-85">Auto-sync baris ke Google Sheets</span>
                </label>
              </div>
            )}

            {/* Popup Footer: Tombol Back & Next / Save di Setiap Step */}
            <div className="pt-3 mt-auto border-t border-current/10 flex items-center justify-between gap-2">
              {wizardStep > 1 ? (
                <button
                  type="button"
                  onClick={handlePrevStep}
                  className="px-3.5 py-2 rounded-xl border border-current/20 text-xs font-bold flex items-center gap-1.5 hover:bg-current/5 transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCloseWizard}
                  className="px-3.5 py-2 rounded-xl border border-current/20 text-xs font-bold opacity-75 hover:opacity-100 transition cursor-pointer"
                >
                  Batal
                </button>
              )}

              {wizardStep < 4 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="px-5 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
                >
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSubmitWizard()}
                  disabled={isSubmitting || numericNominal <= 0}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{isSubmitting ? 'Menyimpan...' : 'Save Transaksi'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Transaction Modal */}
      {editingTx && (
        <div className="fixed inset-0 z-[9999] w-screen h-[100dvh] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div
            className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl relative ${
              isDark
                ? 'bg-[#131822] border-[#263042] text-white'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-current/10">
              <h3 className="text-sm font-bold">Edit Transaksi</h3>
              <button
                onClick={() => setEditingTx(null)}
                className="p-1 rounded-lg hover:bg-current/10 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3">
              <div>
                <label className="text-[11px] opacity-70 font-bold block mb-1">
                  Nominal (Rp)
                </label>
                <input
                  type="number"
                  required
                  value={editingTx.jumlah}
                  onChange={(e) => setEditingTx({ ...editingTx, jumlah: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] opacity-70 font-bold block mb-1">
                    Tipe
                  </label>
                  <select
                    value={editingTx.tipe}
                    onChange={(e) => setEditingTx({ ...editingTx, tipe: e.target.value as TransactionType })}
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input cursor-pointer"
                  >
                    <option value="Expense">Pengeluaran</option>
                    <option value="Income">Pemasukan</option>
                    <option value="Transfer Keluar">Transfer Keluar</option>
                    <option value="Transfer Masuk">Transfer Masuk</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] opacity-70 font-bold block mb-1">
                    Kategori
                  </label>
                  <select
                    value={editingTx.kategori}
                    onChange={(e) => setEditingTx({ ...editingTx, kategori: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input cursor-pointer"
                  >
                    {AVAILABLE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] opacity-70 font-bold block mb-1">
                  Rekening / Dompet
                </label>
                <select
                  value={editingTx.akun}
                  onChange={(e) => setEditingTx({ ...editingTx, akun: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input cursor-pointer"
                >
                  {AVAILABLE_ACCOUNTS.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] opacity-70 font-bold block mb-1">
                  Catatan
                </label>
                <input
                  type="text"
                  value={editingTx.catatan || ''}
                  onChange={(e) => setEditingTx({ ...editingTx, catatan: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTx(null)}
                  className="px-3 py-1.5 rounded-xl border border-current/15 text-xs font-semibold hover:bg-current/5 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-1.5 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs shadow-sm transition disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingTx && (
        <ConfirmationModal
          isOpen={Boolean(deletingTx)}
          title="Hapus Transaksi"
          message={`Yakin ingin menghapus catatan mutasi "${deletingTx.catatan || deletingTx.kategori}" sebesar ${formatRupiah(deletingTx.jumlah)}?`}
          confirmLabel="Hapus"
          cancelLabel="Batal"
          variant="danger"
          settings={settings}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeletingTx(null)}
        />
      )}
    </div>
  );
};
