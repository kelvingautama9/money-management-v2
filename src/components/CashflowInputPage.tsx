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
import { FrostedGlassSelect } from './ui/FrostedGlassSelect';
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
  availableAccounts?: string[];
}

export const CashflowInputPage: React.FC<CashflowInputPageProps> = ({
  settings,
  onAddTransaction,
  transactions,
  onEditTransaction,
  onDeleteTransaction,
  onSyncGoogleSheet,
  isSyncing = false,
  isGoogleConnected,
  currentSheetName = 'September',
  availableAccounts
}) => {
  // Multi-Step Popup Input Berkala State
  const [isInputPopupOpen, setIsInputPopupOpen] = useState<boolean>(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [wizardError, setWizardError] = useState<string | null>(null);

  const accountOptions = useMemo(() => {
    if (availableAccounts && availableAccounts.length > 0) {
      return Array.from(new Set(availableAccounts.filter(Boolean)));
    }
    return Array.from(new Set(AVAILABLE_ACCOUNTS.filter(Boolean)));
  }, [availableAccounts]);

  // Form state inside Popup
  const [selectedType, setSelectedType] = useState<TransactionType>('Expense');
  const [selectedCategory, setSelectedCategory] = useState<string>('Jajan');
  const [selectedAccount, setSelectedAccount] = useState<string>('Bank BCA');
  const [bulan, setBulan] = useState<string>(currentSheetName);
  const [nominal, setNominal] = useState<string>('');
  const [catatan, setCatatan] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Ledger Filter & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterKategori, setFilterKategori] = useState<string>('all');
  const [filterAkun] = useState<string>('all');
  const [sortOrder] = useState<'sheet' | 'newest'>('newest');

  // Edit & Delete Modals
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editNominalStr, setEditNominalStr] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);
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
    const indexed = transactions.map((tx, idx) => ({
      tx,
      rowPos: typeof tx.rowIndex === 'number' && tx.rowIndex > 0 ? tx.rowIndex : idx + 1
    }));

    const list = indexed.filter(({ tx }) => {
      const matchSearch =
        (tx.catatan || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (tx.kategori || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (tx.akun || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchType = filterType === 'all' || tx.tipe === filterType;
      const matchKat = filterKategori === 'all' || tx.kategori === filterKategori;
      const matchAkun = filterAkun === 'all' || tx.akun === filterAkun;

      return matchSearch && matchType && matchKat && matchAkun;
    });

    return list
      .sort((a, b) => (sortOrder === 'sheet' ? a.rowPos - b.rowPos : b.rowPos - a.rowPos))
      .map((item) => item.tx);
  }, [transactions, searchQuery, filterType, filterKategori, filterAkun, sortOrder]);

  const quickAmounts = [10000, 25000, 50000, 100000, 250000, 500000, 1000000, 2000000];

  const handleAddQuickAmount = (val: number) => {
    triggerHaptic('light');
    const current = parseFloat(nominal.replace(/[^0-9.-]/g, '')) || 0;
    setNominal((current + val).toString());
    setWizardError(null);
  };

  const categoryFilterOptions = useMemo(() => {
    const set = new Set<string>(AVAILABLE_CATEGORIES);
    transactions.forEach((tx) => {
      const k = (tx.kategori || '').trim();
      if (k) set.add(k);
    });
    return Array.from(set);
  }, [transactions]);

  const handleSelectCategory = (kat: string) => {
    triggerHaptic('selection');
    setSelectedCategory(kat);

    const pickAccount = (keywords: string[]) => {
      for (const kw of keywords) {
        const match = accountOptions.find((a) => a.toLowerCase().includes(kw));
        if (match) return match;
      }
      return undefined;
    };

    const katLower = kat.toLowerCase();
    if (katLower.includes('listrik')) {
      const target = pickAccount(['listrik', 'pln', 'jago', 'allo']);
      if (target) setSelectedAccount(target);
    } else if (katLower.includes('transport')) {
      const target = pickAccount(['transport', 'jago']);
      if (target) setSelectedAccount(target);
    } else if (katLower.includes('entertainment') || katLower.includes('hiburan')) {
      const target = pickAccount(['entertainment', 'hiburan', 'jago']);
      if (target) setSelectedAccount(target);
    } else if (katLower.includes('invest')) {
      const target = pickAccount(['invest', 'pluang', 'bibit', 'stockbit']);
      if (target) setSelectedAccount(target);
    } else if (katLower.includes('darurat')) {
      const target = pickAccount(['darurat', 'seabank', 'savings']);
      if (target) setSelectedAccount(target);
    } else if (katLower.includes('social')) {
      const target = pickAccount(['social']);
      if (target) setSelectedAccount(target);
    } else if (katLower.includes('dating') || katLower.includes('date')) {
      const target = pickAccount(['date', 'dating']);
      if (target) setSelectedAccount(target);
    } else if (katLower.includes('salary') || katLower.includes('gaji')) {
      const target = pickAccount(['bank bca', 'bca']) || accountOptions[0];
      if (target) setSelectedAccount(target);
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
      setWizardError(null);
      setErrorMessage(null);
      await onAddTransaction(
        {
          bulan: normalizeMonthTitleCase(bulan),
          kategori: selectedCategory,
          akun: selectedAccount,
          tipe: selectedType,
          jumlah: numericNominal,
          catatan: catatan.trim() || `${selectedCategory} (${selectedAccount})`
        },
        true
      );

      triggerHaptic('success');
      setSuccessMessage(
        `Tersimpan & tersingkron ke Google Sheet: ${formatRupiah(numericNominal)} (${selectedCategory} • ${selectedAccount})`
      );

      setNominal('');
      setCatatan('');
      setWizardStep(1);
      setIsInputPopupOpen(false);
      setTimeout(() => setSuccessMessage(null), 4500);
    } catch (err: any) {
      triggerHaptic('error');
      setWizardError(err?.message || 'Gagal menyimpan mutasi ke Google Sheets.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx || !onEditTransaction) return;
    const parsedJumlah = parseFloat(editNominalStr.replace(/[^0-9.-]/g, ''));
    if (editNominalStr.trim() === '' || isNaN(parsedJumlah) || parsedJumlah < 0) {
      triggerHaptic('warning');
      setEditError('Mohon masukkan nominal transaksi yang valid.');
      return;
    }
    try {
      setIsSubmitting(true);
      setEditError(null);
      setErrorMessage(null);
      const updatedTx: Transaction = {
        ...editingTx,
        jumlah: parsedJumlah
      };
      await onEditTransaction(updatedTx);
      triggerHaptic('success');
      setEditingTx(null);
      setEditNominalStr('');
      setSuccessMessage(`Transaksi "${updatedTx.catatan || updatedTx.kategori}" berhasil diperbarui di Google Sheet!`);
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      triggerHaptic('error');
      setEditError(err?.message || 'Gagal memperbarui transaksi di Google Sheets.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTx || !onDeleteTransaction) return;
    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      await onDeleteTransaction(deletingTx.id);
      triggerHaptic('success');
      setSuccessMessage(`Transaksi "${deletingTx.catatan || deletingTx.kategori}" berhasil dihapus dari Google Sheet.`);
      setDeletingTx(null);
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      triggerHaptic('error');
      setDeletingTx(null);
      setErrorMessage(err?.message || 'Gagal menghapus transaksi dari Google Sheets.');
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
      {/* 1. URUTAN PERTAMA: FOKUS INPUT TRANSAKSI & MUTASI */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-current/10">
        <div>
          <h1 className={`text-base sm:text-lg font-extrabold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
            Input Transaksi & Mutasi
          </h1>
          <p className={`text-xs font-bold uppercase tracking-wider mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            {currentSheetName}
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

      {errorMessage && (
        <div className="py-2.5 px-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span className="font-semibold">{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            className="opacity-75 hover:opacity-100 px-2 py-0.5 text-xs font-bold cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 2. URUTAN KEDUA: PEMASUKAN, PENGELUARAN, ARUS KAS BERSIH (Compact 3-Col Mobile & Desktop Strip) */}
      <div className="py-3 border-b border-current/10 grid grid-cols-3 divide-x divide-current/10">
        {/* Pemasukan */}
        <div className="pr-2.5 sm:pr-5 min-w-0">
          <span
            className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider block mb-0.5 truncate ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Pemasukan
          </span>
          <span
            className={`text-xs sm:text-base lg:text-lg font-mono font-extrabold tracking-tight truncate block tabular-nums ${
              isDark ? 'text-emerald-400' : 'text-emerald-700'
            }`}
          >
            {formatRupiah(totalIncome)}
          </span>
        </div>

        {/* Pengeluaran */}
        <div className="px-2.5 sm:px-5 min-w-0">
          <span
            className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider block mb-0.5 truncate ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Pengeluaran
          </span>
          <span
            className={`text-xs sm:text-base lg:text-lg font-mono font-extrabold tracking-tight truncate block tabular-nums ${
              isDark ? 'text-rose-400' : 'text-rose-700'
            }`}
          >
            {formatRupiah(totalExpense)}
          </span>
        </div>

        {/* Arus Kas Bersih */}
        <div className="pl-2.5 sm:pl-5 min-w-0">
          <span
            className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider block mb-0.5 truncate ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Arus Kas Bersih
          </span>
          <span
            className={`text-xs sm:text-base lg:text-lg font-mono font-extrabold tracking-tight truncate block tabular-nums ${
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

      {/* 3. URUTAN KETIGA: RIWAYAT MUTASI (Clean Minimalism Tanpa Container) */}
      <div className="space-y-3.5">
        {/* Header Toolbar: Riwayat Mutasi */}
        <div className="flex items-center justify-between gap-2">
          <h2 className={`text-sm sm:text-base font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
            Riwayat Mutasi
          </h2>
        </div>

        {/* Filter & Search Bar: 1 Horizontal Row on Mobile & Desktop */}
        <div className="flex items-center gap-1.5 sm:gap-2 w-full flex-nowrap">
          {/* Search */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-7 sm:pl-9 pr-2.5 sm:pr-3 rounded-xl text-xs liquid-glass-input outline-none"
            />
          </div>

          {/* Filter Tipe */}
          <FrostedGlassSelect
            value={filterType}
            isDark={isDark}
            onChange={(val) => setFilterType(val)}
            className="w-[82px] sm:w-[136px] h-9 shrink-0 rounded-xl text-xs"
          >
            <option value="all">Tipe</option>
            <option value="Expense">Pengeluaran</option>
            <option value="Income">Pemasukan</option>
            <option value="Transfer Keluar">Transfer Out</option>
            <option value="Transfer Masuk">Transfer In</option>
          </FrostedGlassSelect>

          {/* Filter Kategori */}
          <FrostedGlassSelect
            value={filterKategori}
            isDark={isDark}
            onChange={(val) => setFilterKategori(val)}
            className="w-[98px] sm:w-[152px] h-9 shrink-0 rounded-xl text-xs"
          >
            <option value="all">Kategori</option>
            {categoryFilterOptions.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </FrostedGlassSelect>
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
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className={`text-xs sm:text-[13px] font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                          {tx.tipe === 'Transfer Keluar'
                            ? tx.kategori && tx.kategori !== 'Transfer Internal'
                              ? `Transfer Out (${tx.kategori})`
                              : 'Transfer Out'
                            : tx.tipe === 'Transfer Masuk'
                            ? tx.kategori && tx.kategori !== 'Transfer Internal'
                              ? `Transfer In (${tx.kategori})`
                              : 'Transfer In'
                            : tx.kategori || getTypeLabel(tx.tipe)}
                        </span>
                        <span className={`text-xs font-medium ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                          · {tx.akun}
                        </span>
                      </div>
                      <span
                        className={`text-[11px] block mt-0.5 truncate ${
                          isLight ? 'text-slate-500' : 'text-slate-400'
                        }`}
                        title={tx.catatan || getTypeLabel(tx.tipe)}
                      >
                        {tx.catatan || getTypeLabel(tx.tipe)}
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
                            setEditError(null);
                            setEditingTx(tx);
                            setEditNominalStr(tx.jumlah !== undefined && tx.jumlah !== null ? String(tx.jumlah) : '');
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

      {/* POPUP INPUT BERKALA (MODERN FROSTED GLASS, ZERO AI SLOP) */}
      {isInputPopupOpen && (
        <div className="fixed inset-0 z-[9999] w-screen h-[100dvh] flex items-center justify-center p-3 sm:p-4 bg-slate-950/35 backdrop-blur-md animate-in fade-in duration-150">
          <div
            className={`w-full max-w-md rounded-2xl border p-5 relative flex flex-col max-h-[88dvh] overflow-y-auto backdrop-blur-2xl ${
              isDark
                ? 'bg-[#131822]/85 border-white/15 text-[#f8fafc] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)]'
                : 'bg-white/85 border-white/70 text-slate-900 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.18)]'
            }`}
          >
            {/* Popup Header + Tombol X (Cancel) di Pojok Kanan */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-current/10">
              <div className="flex items-baseline gap-2">
                <h3 className="text-sm sm:text-base font-bold tracking-tight">
                  {wizardStep === 1 && 'Pilih Tipe Mutasi'}
                  {wizardStep === 2 && 'Pilih Kategori & Rekening'}
                  {wizardStep === 3 && 'Nominal Mutasi & Catatan'}
                  {wizardStep === 4 && 'Crosscheck & Simpan Mutasi'}
                </h3>
                <span className="text-xs font-mono opacity-50">
                  {wizardStep}/4
                </span>
              </div>

              <button
                type="button"
                onClick={handleCloseWizard}
                className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-current/10 opacity-65 hover:opacity-100 transition cursor-pointer shrink-0"
                title="Batal & Tutup"
                aria-label="Tutup popup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Subtle Hairline Progress Track */}
            <div className="w-full h-0.5 bg-current/10 overflow-hidden">
              <div
                className="h-full bg-[#1d4ed8] transition-all duration-200"
                style={{ width: `${(wizardStep / 4) * 100}%` }}
              />
            </div>

            {/* Error Alert inside Popup */}
            {wizardError && (
              <div className="mt-3 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/25 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="font-medium">{wizardError}</span>
              </div>
            )}

            {/* STEP 1: PILIH TIPE MUTASI (PENGELUARAN - PEMASUKAN - TRANSFER OUT - TRANSFER IN) */}
            {wizardStep === 1 && (
              <div className="py-2">
                <div className="divide-y divide-current/10">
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
                        className={`w-full py-3.5 px-2 flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                          isSelected ? 'bg-current/[0.04]' : 'hover:bg-current/[0.02]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <IconComp className={`w-4 h-4 shrink-0 ${opt.accentClass}`} />
                          <div className="min-w-0">
                            <span className="text-xs sm:text-sm font-bold block">{opt.label}</span>
                            <span className="text-[11px] opacity-60 block truncate">{opt.subtitle}</span>
                          </div>
                        </div>

                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition ${
                            isSelected
                              ? 'border-[#1d4ed8] bg-[#1d4ed8]'
                              : 'border-current/25'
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
                  <label className="text-xs font-bold opacity-75 block mb-2">
                    Kategori Pos ({getTypeLabel(selectedType)})
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {AVAILABLE_CATEGORIES.map((kat) => {
                      const isSel = selectedCategory === kat;
                      return (
                        <button
                          key={kat}
                          type="button"
                          onClick={() => handleSelectCategory(kat)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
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
                <div className="pt-3 border-t border-current/10">
                  <label className="text-xs font-bold opacity-75 block mb-2">
                    Rekening / Dompet
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                    {accountOptions.map((acc) => {
                      const isSel = selectedAccount === acc;
                      return (
                        <button
                          key={acc}
                          type="button"
                          onClick={() => {
                            triggerHaptic('selection');
                            setSelectedAccount(acc);
                          }}
                          className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer ${
                            isSel
                              ? 'border-[#1d4ed8] bg-[#1d4ed8]/10 text-[#1d4ed8] dark:text-blue-300 font-bold'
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
                <div className="pt-3 border-t border-current/10 flex items-center justify-between gap-3">
                  <label className="text-xs font-semibold opacity-75">
                    Periode Bulan
                  </label>
                  <FrostedGlassSelect
                    value={normalizeMonthTitleCase(bulan)}
                    isDark={isDark}
                    onChange={(val) => setBulan(val)}
                    className="px-3 py-1.5 rounded-lg text-xs"
                  >
                    {SHEET_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </FrostedGlassSelect>
                </div>
              </div>
            )}

            {/* STEP 3: NOMINAL MUTASI & CATATAN (Tanpa Template Chip Angka) */}
            {wizardStep === 3 && (
              <div className="py-4 space-y-5">
                <div className="flex items-center justify-between text-xs opacity-75 pb-2.5 border-b border-current/10">
                  <span>{getTypeLabel(selectedType)} • <strong>{selectedCategory}</strong></span>
                  <span>Akun: <strong>{selectedAccount}</strong></span>
                </div>

                {/* Input Nominal */}
                <div className="text-center py-3">
                  <label className="text-xs font-semibold opacity-65 block mb-2">
                    Nominal Mutasi (Rp)
                  </label>
                  <div className="inline-flex items-baseline justify-center w-full">
                    <span className="text-xl font-bold opacity-55 mr-2">Rp</span>
                    <input
                      type="number"
                      autoFocus
                      placeholder="0"
                      value={nominal}
                      onChange={(e) => {
                        const cleaned = e.target.value.replace(/^0+(?=\d)/, '');
                        setNominal(cleaned);
                        setWizardError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleNextStep();
                        }
                      }}
                      className="w-52 sm:w-64 text-center py-1 bg-transparent border-b-2 border-current/20 focus:border-[#1d4ed8] text-3xl sm:text-4xl font-mono font-black outline-none tracking-tight transition [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                  </div>
                  {numericNominal > 0 && (
                    <span className="text-xs font-mono font-bold text-[#1d4ed8] dark:text-blue-400 block mt-2">
                      {formatRupiah(numericNominal)}
                    </span>
                  )}
                </div>

                {/* Input Catatan */}
                <div className="pt-3 border-t border-current/10">
                  <label className="text-xs font-semibold block mb-1.5 opacity-80">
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
                <div className="divide-y divide-current/10 border-b border-current/10 text-xs">
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="opacity-65">Tipe Mutasi</span>
                    <span className="font-bold">{getTypeLabel(selectedType)}</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="opacity-65">Kategori Pos</span>
                    <span className="font-bold">{selectedCategory}</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="opacity-65">Rekening / Dompet</span>
                    <div className="flex items-center gap-2 font-bold">
                      <BankLogo name={selectedAccount} size="sm" />
                      <span>{selectedAccount}</span>
                    </div>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="opacity-65">Periode</span>
                    <span className="font-bold">{normalizeMonthTitleCase(bulan)}</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="opacity-65">Nominal Mutasi</span>
                    <span className="text-base font-mono font-black text-[#1d4ed8] dark:text-blue-400">
                      {formatRupiah(numericNominal)}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="opacity-65">Catatan</span>
                    <span className="font-semibold text-right truncate max-w-[240px]">
                      {catatan.trim() || `${selectedCategory} (${selectedAccount})`}
                    </span>
                  </div>
                </div>

                <div className="pt-1 text-[11px] opacity-75 space-y-1">
                  <p>
                    Data akan langsung ditulis ke Google Sheets tab <strong>{normalizeMonthTitleCase(bulan)}</strong>.
                  </p>
                  {!isGoogleConnected && (
                    <p className="text-amber-600 dark:text-amber-400 font-medium">
                      Saat klik Save, jendela login Google akan muncul sekali untuk mengaktifkan izin tulis Google Sheets.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Popup Footer: Tombol Back & Next / Save di Setiap Step (Clean Typography, Tanpa Panah Dekoratif) */}
            <div className="pt-3 mt-auto border-t border-current/10 flex items-center justify-between gap-2">
              {wizardStep > 1 ? (
                <button
                  type="button"
                  onClick={handlePrevStep}
                  className="px-4 py-2 rounded-xl border border-current/20 text-xs font-bold hover:bg-current/5 transition cursor-pointer"
                >
                  Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCloseWizard}
                  className="px-4 py-2 rounded-xl border border-current/20 text-xs font-bold opacity-75 hover:opacity-100 transition cursor-pointer"
                >
                  Batal
                </button>
              )}

              {wizardStep < 4 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="px-5 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-bold transition cursor-pointer shadow-xs"
                >
                  Next
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSubmitWizard()}
                  disabled={isSubmitting || numericNominal <= 0}
                  className="px-5 py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{isSubmitting ? 'Menyimpan...' : 'Save'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Transaction Modal */}
      {editingTx && (
        <div className="fixed inset-0 z-[9999] w-screen h-[100dvh] flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-md animate-in fade-in duration-150">
          <div
            className={`w-full max-w-md rounded-2xl border p-5 relative backdrop-blur-2xl ${
              isDark
                ? 'bg-[#131822]/85 border-white/15 text-[#f8fafc] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)]'
                : 'bg-white/85 border-white/70 text-slate-900 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.18)]'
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
              {editError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="font-medium">{editError}</span>
                </div>
              )}
              <div>
                <label className="text-[11px] opacity-70 font-bold block mb-1">
                  Nominal (Rp)
                </label>
                <input
                  type="number"
                  required
                  placeholder="0"
                  value={editNominalStr}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const cleaned = raw.replace(/^0+(?=\d)/, '');
                    setEditNominalStr(cleaned);
                    setEditingTx({ ...editingTx, jumlah: parseFloat(cleaned) || 0 });
                  }}
                  className="w-full px-3 py-2 rounded-xl text-xs liquid-glass-input font-mono font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] opacity-70 font-bold block mb-1">
                    Tipe
                  </label>
                  <FrostedGlassSelect
                    value={editingTx.tipe}
                    isDark={isDark}
                    onChange={(val) => setEditingTx({ ...editingTx, tipe: val as TransactionType })}
                    className="w-full px-3 py-2 rounded-xl text-xs"
                  >
                    <option value="Expense">Pengeluaran</option>
                    <option value="Income">Pemasukan</option>
                    <option value="Transfer Keluar">Transfer Keluar</option>
                    <option value="Transfer Masuk">Transfer Masuk</option>
                  </FrostedGlassSelect>
                </div>
                <div>
                  <label className="text-[11px] opacity-70 font-bold block mb-1">
                    Kategori
                  </label>
                  <FrostedGlassSelect
                    value={editingTx.kategori}
                    isDark={isDark}
                    onChange={(val) => setEditingTx({ ...editingTx, kategori: val })}
                    className="w-full px-3 py-2 rounded-xl text-xs"
                  >
                    {Array.from(
                      new Set([
                        ...AVAILABLE_CATEGORIES,
                        ...(editingTx.kategori ? [editingTx.kategori] : [])
                      ])
                    ).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </FrostedGlassSelect>
                </div>
              </div>

              <div>
                <label className="text-[11px] opacity-70 font-bold block mb-1">
                  Rekening / Dompet
                </label>
                <FrostedGlassSelect
                  value={editingTx.akun}
                  isDark={isDark}
                  onChange={(val) => setEditingTx({ ...editingTx, akun: val })}
                  className="w-full px-3 py-2 rounded-xl text-xs"
                >
                  {accountOptions.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </FrostedGlassSelect>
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
          confirmLabel={isSubmitting ? 'Menghapus...' : 'Hapus'}
          cancelLabel="Batal"
          variant="danger"
          settings={settings}
          onConfirm={handleConfirmDelete}
          onCancel={() => !isSubmitting && setDeletingTx(null)}
        />
      )}
    </div>
  );
};
