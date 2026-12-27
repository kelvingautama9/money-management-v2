import { Transaction, BudgetCategory, AccountBalance, EmergencyFund, InvestmentAsset, InvestmentHistory, GlassSettings } from '../types';

export const INITIAL_TRANSACTIONS: Transaction[] = [];
export const INITIAL_TRANSACTIONS_AGUSTUS: Transaction[] = [];
export const INITIAL_TRANSACTIONS_JULI: Transaction[] = [];
export const INITIAL_TRANSACTIONS_JUNI: Transaction[] = [];
export const INITIAL_TRANSACTIONS_MEI: Transaction[] = [];
export const INITIAL_TRANSACTIONS_APRIL: Transaction[] = [];

export const DEFAULT_MONTH_SHEETS = [
  'APRIL 2026',
  'MEI 2026',
  'JUNI 2026',
  'JULI 2026',
  'AGUSTUS 2026',
  'SEPTEMBER 2026',
  'OKTOBER 2026',
  'NOVEMBER 2026',
  'DESEMBER 2026',
  'JANUARI 2027'
];

export const INITIAL_TRANSACTIONS_BY_MONTH: Record<string, Transaction[]> = {};

export const INITIAL_SUMMARY_BY_MONTH: Record<string, { totalAset: number; cashStandby: number; totalInvestment: number }> = {};

export const INITIAL_BUDGETS: BudgetCategory[] = [];

export const INITIAL_EMERGENCY_FUND: EmergencyFund = {
  current: 0,
  target: 0,
  kekurangan: 0,
  persentase: 0
};

export const INITIAL_INVESTMENT_ASSETS: InvestmentAsset[] = [];

export const INITIAL_INVESTMENT_ASSETS_BY_MONTH: Record<string, InvestmentAsset[]> = {};

export const INITIAL_INVESTMENT_HISTORY: InvestmentHistory[] = [];

/**
 * Calculates investment DCA (Dollar Cost Averaging / top up deposit)
 * from monthly transaction records dynamically.
 */
export function calculateMonthlyDCA(transactions: Transaction[] = [], monthName = ''): number {
  const cleanMonth = (monthName || '').trim().toLowerCase();

  // Filter transactions for this month if specified
  const filtered = cleanMonth
    ? transactions.filter((t) => {
        const txMonth = (t.bulan || '').toLowerCase().trim();
        return txMonth.includes(cleanMonth) || cleanMonth.includes(txMonth);
      })
    : transactions;

  if (!filtered || filtered.length === 0) {
    const key = (monthName || '').toUpperCase().replace(/[^A-Z]/g, '');
    const preset = INITIAL_INVESTMENT_ASSETS_BY_MONTH[key];
    if (preset) {
      return preset.reduce((sum, a) => sum + (Number(a.depositWd) || 0), 0);
    }
    return 0;
  }

  // Sum transactions that deposit / transfer funds into investments
  // CRITICAL RULE: In double-entry internal transfers (e.g., Bank BCA -> Investasi),
  // NEVER count 'Transfer Keluar' to avoid double-counting the same deposit amount!
  // Only count inbound capital allocation ('Transfer Masuk' into Investasi / broker accounts,
  // or explicit 'Expense' targeting investment).
  const dcaTotal = filtered
    .filter((t) => {
      const acc = (t.akun || '').toLowerCase();
      const kat = (t.kategori || '').toLowerCase();
      const cat = (t.catatan || '').toLowerCase();
      const tipe = t.tipe;

      // Ignore baseline initial balance records
      if (tipe === 'Saldo Bulan Lalu') return false;

      // STRICT CHECK: Never count Transfer Keluar as DCA (it represents money exiting a bank account)
      if (tipe === 'Transfer Keluar') return false;

      const isInvestTarget =
        acc.includes('investasi') ||
        acc.includes('pluang') ||
        acc.includes('bibit') ||
        acc.includes('ajaib') ||
        acc.includes('binance') ||
        acc.includes('crypto') ||
        kat.includes('investasi') ||
        kat.includes('investment') ||
        cat.includes('investasi') ||
        cat.includes('pluang') ||
        cat.includes('bibit') ||
        cat.includes('binance');

      const isTopUpOrDeposit =
        tipe === 'Transfer Masuk' ||
        tipe === 'Expense' ||
        cat.includes('top up') ||
        cat.includes('dca') ||
        cat.includes('setoran');

      return isInvestTarget && isTopUpOrDeposit;
    })
    .reduce((sum, t) => sum + (Number(t.jumlah) || 0), 0);

  // If filtered transactions returned 0, check if there is a preset defined for this month
  if (dcaTotal === 0 && cleanMonth) {
    const key = cleanMonth.toUpperCase().replace(/[^A-Z]/g, '');
    const preset = INITIAL_INVESTMENT_ASSETS_BY_MONTH[key];
    if (preset) {
      return preset.reduce((sum, a) => sum + (Number(a.depositWd) || 0), 0);
    }
  }

  return dcaTotal;
}

export const DEFAULT_GLASS_SETTINGS: GlassSettings = {
  blur: 0,
  translucency: 100,
  darkTint: 0,
  specularIntensity: 0,
  tilt3d: false,
  activePreset: 'ios26',
  themeMode: 'beige'
};

export const AVAILABLE_CATEGORIES = [
  'Uang Bulanan',
  'Transport',
  'Listrik',
  'Investment',
  'Salary',
  'Jajan',
  'Entertainment',
  'Saldo Awal',
  'Transfer Internal',
  'Dana Darurat',
  'Social',
  'Personal Care',
  'Cicilan/Paylatter',
  'Family'
];

export const AVAILABLE_ACCOUNTS = [
  'Bank BCA',
  'Seabank',
  'Blu BCA - Savings',
  'Blu BCA - Date',
  'Blu BCA - Social',
  'Allo Bank',
  'Jago-Transport',
  'Jago-Entertainment',
  'Investasi',
  'Cash'
];
