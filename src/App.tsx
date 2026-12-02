import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { User } from 'firebase/auth';
import {
  INITIAL_TRANSACTIONS,
  INITIAL_BUDGETS,
  INITIAL_INVESTMENT_ASSETS,
  INITIAL_INVESTMENT_HISTORY,
  DEFAULT_GLASS_SETTINGS
} from './data/initialData';
import {
  Transaction,
  BudgetCategory,
  AccountBalance,
  EmergencyFund,
  InvestmentAsset,
  InvestmentHistory,
  GlassSettings,
  SheetSummary,
  ThemeMode,
  TradeRecord,
  ActiveAssetSummary
} from './types';
import { motion, AnimatePresence } from 'motion/react';
import {
  initAuth,
  googleSignIn,
  logout,
  getAccessToken,
  setCachedAccessToken,
  getPersistedUser,
  savePersistedUser,
  PersistedUser
} from './lib/firebase';
import {
  extractSpreadsheetId,
  fetchSheetValues,
  appendRowToSheet,
  updateRowInSheet,
  clearRowInSheet,
  parseCurrencyToNumber,
  formatRupiah,
  getSpreadsheetSheetTitles,
  formatSheetRange,
  parseSheetGridData,
  syncRenameAccountInSheet,
  syncAddAccountToSheet,
  syncAssetToSheet,
  syncBudgetToSheet,
  reconcileBudgetMetrics,
  findSpreadsheetByName,
  listUserSpreadsheets,
  batchFetchAllMonthTabs,
  savePersistedSheetLink,
  getPersistedSheetLink
} from './lib/sheetsApi';
import { triggerHaptic } from './lib/haptics';

// Components
import { LoginPage } from './components/LoginPage';
import { ActivePage } from './components/NavigationTabBar';
import { LiquidSidebar } from './components/LiquidSidebar';
import { LiquidHeader } from './components/LiquidHeader';
import { CashflowInputPage } from './components/CashflowInputPage';
import { AccountsPage } from './components/AccountsPage';
import { ExecutiveSummary } from './components/ExecutiveSummary';
import { BudgetingTracker } from './components/BudgetingTracker';
import { EmergencyFundCard } from './components/EmergencyFundCard';
import { InvestmentPortfolio } from './components/InvestmentPortfolio';
import { GlassSettingsModal } from './components/GlassSettingsModal';
import { ApiKeyModal } from './components/ApiKeyModal';
import { UnifiedMonthlyReportModal } from './components/UnifiedMonthlyReportModal';
import { SmartAnalysisModal } from './components/SmartAnalysisModal';
import { GlassMenuPopup } from './components/GlassMenuPopup';
import { ProjectSyncManagerModal } from './components/ProjectSyncManagerModal';
import { RetirementInvestmentCalculator } from './components/RetirementInvestmentCalculator';
import { InvestingJournalPage } from './components/investing/InvestingJournalPage';
import {
  fetchInvestingSheetTrades,
  appendInvestingTrade,
  updateInvestingTrade,
  deleteInvestingTrade,
  ensureInvestingTabExists,
  activeSummariesToInvestmentAssets,
  syncActiveAssetToInvestingSheet,
  deleteActiveAssetFromInvestingSheet
} from './lib/investingSheetsService';
import {
  DEFAULT_MONTH_SHEETS,
  INITIAL_TRANSACTIONS_BY_MONTH,
  INITIAL_SUMMARY_BY_MONTH
} from './data/initialData';

// Icons
import {
  ShieldCheck,
  LogOut
} from 'lucide-react';

export default function App() {
  // --- 3-Theme High-Contrast UI State ---
  const [glassSettings, setGlassSettings] = useState<GlassSettings>(() => {
    try {
      const savedTheme = localStorage.getItem('kelvin_financial_theme_mode') as ThemeMode | null;
      if (savedTheme && ['beige', 'light', 'dark'].includes(savedTheme)) {
        return { ...DEFAULT_GLASS_SETTINGS, themeMode: savedTheme };
      }
    } catch (e) {}
    return DEFAULT_GLASS_SETTINGS;
  });
  const isDark = glassSettings.themeMode === 'dark';
  const [isGlassModalOpen, setIsGlassModalOpen] = useState(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isSmartAnalysisOpen, setIsSmartAnalysisOpen] = useState(false);
  const [isMenuPopupOpen, setIsMenuPopupOpen] = useState(false);
  const [isProjectManagerOpen, setIsProjectManagerOpen] = useState(false);

  // --- Multi-Page Navigation State ---
  const [activePage, setActivePage] = useState<ActivePage>('summary');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kelvin_financial_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const handleToggleSidebarCollapse = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('kelvin_financial_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  }, []);

  // --- Auth & Google Sheets State (Supports Direct Link Mode without Google Login) ---
  const [user, setUser] = useState<User | PersistedUser | null>(() => {
    const persisted = getPersistedUser();
    if (persisted) return persisted;
    const savedLink = getPersistedSheetLink();
    if (savedLink.id && !savedLink.id.startsWith('1x_SheetsID')) {
      const directUser: PersistedUser = {
        uid: 'direct-link-user',
        email: 'Direct Google Sheet Link',
        displayName: 'Google Sheet Link',
        photoURL: null,
        isDevMode: false
      };
      savePersistedUser(directUser);
      return directUser;
    }
    return null;
  });
  const [spreadsheetId, setSpreadsheetId] = useState<string>(() => {
    const savedLink = getPersistedSheetLink();
    return savedLink.id || localStorage.getItem('kelvin_financial_sheet_id') || '1x_SheetsID_KelvinGautama';
  });
  const [sheetName, setSheetName] = useState<string>(() => {
    return localStorage.getItem('kelvin_financial_sheet_name') || 'SEPTEMBER';
  });
  const [spreadsheetTitle, setSpreadsheetTitle] = useState<string>(() => {
    const savedLink = getPersistedSheetLink();
    return savedLink.title || localStorage.getItem('kelvin_financial_spreadsheet_title') || 'INVESTMENT';
  });
  const [availableSheets, setAvailableSheets] = useState<string[]>(() => {
    const persisted = getPersistedUser();
    const savedLink = getPersistedSheetLink();
    if ((!persisted || persisted.isDevMode) && !savedLink.id) {
      return [localStorage.getItem('kelvin_financial_sheet_name') || 'SEPTEMBER'];
    }
    try {
      const saved = localStorage.getItem('kelvin_financial_available_sheets');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return DEFAULT_MONTH_SHEETS;
  });
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSynced, setLastSynced] = useState<Date | null>(() => {
    return getPersistedUser() || getPersistedSheetLink().id ? new Date() : null;
  });
  const [lastAutoSyncTime, setLastAutoSyncTime] = useState<string>(() =>
    new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const markSyncedNow = useCallback(() => {
    const now = new Date();
    setLastSynced(now);
    setLastAutoSyncTime(
      now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    );
  }, []);

  // --- Data State (Zero / Empty when not logged in or in Dev Mode) ---
  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    const persisted = getPersistedUser();
    const savedLink = getPersistedSheetLink();
    if ((!persisted || persisted.isDevMode) && !savedLink.id) return [];
    const active = localStorage.getItem('kelvin_financial_sheet_name') || 'SEPTEMBER';
    try {
      const cached = localStorage.getItem(`kelvin_financial_txs_${active}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return (
      INITIAL_TRANSACTIONS_BY_MONTH[active] ||
      INITIAL_TRANSACTIONS_BY_MONTH[active.toUpperCase()] ||
      INITIAL_TRANSACTIONS
    );
  });
  const [assets, setAssets] = useState<InvestmentAsset[]>(() => {
    const persisted = getPersistedUser();
    const savedLink = getPersistedSheetLink();
    if ((!persisted || persisted.isDevMode) && !savedLink.id) return [];
    try {
      const saved = localStorage.getItem('kelvin_financial_custom_assets');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return INITIAL_INVESTMENT_ASSETS;
  });
  const [history, setHistory] = useState<InvestmentHistory[]>(() => {
    const persisted = getPersistedUser();
    const savedLink = getPersistedSheetLink();
    if ((!persisted || persisted.isDevMode) && !savedLink.id) return [];
    return INITIAL_INVESTMENT_HISTORY;
  });

  const [customBudgets, setCustomBudgets] = useState<BudgetCategory[]>(() => {
    const persisted = getPersistedUser();
    const savedLink = getPersistedSheetLink();
    if ((!persisted || persisted.isDevMode) && !savedLink.id) {
      return INITIAL_BUDGETS.map((b) => ({
        ...b,
        saldoAwal: 0,
        budgeting: 0,
        targetBulanan: 0,
        actualSpend: 0,
        totalSaldo: 0,
        sisa: 0,
        keterangan: '-'
      }));
    }
    try {
      const saved = localStorage.getItem('kelvin_financial_custom_budgets');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((b: BudgetCategory) => {
            const reconciled = reconcileBudgetMetrics(b.nama, {
              saldoAwal: b.saldoAwal,
              budgeting: b.budgeting ?? b.targetBulanan,
              totalSaldo: b.totalSaldo,
              actualSpend: b.actualSpend,
              sisa: b.sisa
            });
            return {
              ...b,
              saldoAwal: reconciled.saldoAwal,
              budgeting: reconciled.budgeting,
              targetBulanan: reconciled.budgeting,
              totalSaldo: reconciled.totalSaldo,
              actualSpend: reconciled.actualSpend,
              sisa: reconciled.sisa,
              keterangan: b.keterangan || (reconciled.sisa > 0 ? `Sisa: ${formatRupiah(reconciled.sisa)}` : 'Anggaran Terserap')
            };
          });
        }
      }
    } catch (e) {}
    return INITIAL_BUDGETS;
  });

  const [customAccountsList, setCustomAccountsList] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('kelvin_financial_accounts_list');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [
      'Bank BCA',
      'Seabank',
      'Blu BCA - Savings',
      'Investasi',
      'Allo Bank',
      'Jago-Transport',
      'Jago-Entertainment',
      'Blu BCA - Date',
      'Cash'
    ];
  });

  // Precalculated summary values from Google Sheets (columns H..N) or monthly defaults
  const [sheetSummaries, setSheetSummaries] = useState<Record<string, SheetSummary>>(() => {
    const persisted = getPersistedUser();
    const savedLink = getPersistedSheetLink();
    if ((!persisted || persisted.isDevMode) && !savedLink.id) return {};
    try {
      const saved = localStorage.getItem('kelvin_financial_sheet_summaries');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {}
    return INITIAL_SUMMARY_BY_MONTH as unknown as Record<string, SheetSummary>;
  });

  // --- JURNAL INVESTING (TAB INVESTING) STATE ---
  const [investingTrades, setInvestingTrades] = useState<TradeRecord[]>([]);
  const [hasInvestingTab, setHasInvestingTab] = useState<boolean>(false);
  const [investingTabTitle, setInvestingTabTitle] = useState<string>('INVESTMENT');
  const [investingSheetId, setInvestingSheetId] = useState<number | undefined>(undefined);
  const [isInvestingSyncing, setIsInvestingSyncing] = useState(false);
  const [investingActiveSummaries, setInvestingActiveSummaries] = useState<ActiveAssetSummary[]>([]);

  const isDevMode = (user as any)?.isDevMode === true;
  const isSheetDisconnected = !spreadsheetId || spreadsheetId.startsWith('1x_SheetsID');
  const isZeroState = !user || isDevMode || isSheetDisconnected;

  const activeSummary = useMemo<SheetSummary | undefined>(() => {
    if (isZeroState) return undefined;
    return (
      sheetSummaries[sheetName] ||
      sheetSummaries[sheetName.toUpperCase()] ||
      sheetSummaries[sheetName.toLowerCase()] ||
      (INITIAL_SUMMARY_BY_MONTH as any)[sheetName.toUpperCase()] ||
      (INITIAL_SUMMARY_BY_MONTH as any)[sheetName]
    );
  }, [sheetSummaries, sheetName, isZeroState]);

  // Initialize Firebase Auth listener (Preserving Direct Link sessions)
  useEffect(() => {
    const unsubscribe = initAuth(
      (authenticatedUser, token) => {
        setUser(authenticatedUser);
        if (token) {
          setCachedAccessToken(token);
        }
      },
      () => {
        const persisted = getPersistedUser();
        const savedLink = getPersistedSheetLink();
        if (!persisted && !savedLink.id) {
          setUser(null);
          setCachedAccessToken(null);
        }
      }
    );
    return () => unsubscribe();
  }, []);

  // Auto-detect real sheet tabs from connected Google Spreadsheet directly (works with or without OAuth token)
  const handleRefreshSpreadsheetTabs = useCallback(async (customSpreadsheetId?: string) => {
    const token = await getAccessToken();
    const cleanId = extractSpreadsheetId(customSpreadsheetId || spreadsheetId);
    if (cleanId && !cleanId.startsWith('1x_SheetsID')) {
      try {
        setIsSyncing(true);
        const titles = await getSpreadsheetSheetTitles(cleanId, token);
        if (titles && titles.length > 0) {
          setAvailableSheets(titles);
          try {
            localStorage.setItem('kelvin_financial_available_sheets', JSON.stringify(titles));
          } catch (e) {}

           const exactMatch = titles.find((t) => t === sheetName);
           let activeTabToLoad = sheetName;
           if (!exactMatch) {
             const caseMatch = titles.find((t) => t.toLowerCase() === sheetName.toLowerCase());
             const nonInvMatch = titles.find((t) => !t.toUpperCase().includes('INVEST'));
             const target = caseMatch || nonInvMatch || titles[0];
             if (target) {
               activeTabToLoad = target;
               setSheetName(target);
               try {
                 localStorage.setItem('kelvin_financial_sheet_name', target);
               } catch (e) {}
             }
           }
           const invMatch =
             titles.find((t) => t.toUpperCase() === 'INVESTMENT') ||
             titles.find((t) => t.toUpperCase() === 'INVESTING') ||
             titles.find((t) => t.toLowerCase().includes('invest'));
           if (invMatch) {
             setHasInvestingTab(true);
             setInvestingTabTitle(invMatch);
           }

           // Batch fetch all detected month tabs so the Line Chart and multi-month summaries have real data for every tab
           const batchData = await batchFetchAllMonthTabs(cleanId, titles, token);
           if (batchData && Object.keys(batchData).length > 0) {
             setSheetSummaries((prev) => {
               const updated = { ...prev };
               Object.entries(batchData).forEach(([tabKey, parsed]) => {
                 if (parsed.summary) {
                   updated[tabKey] = parsed.summary;
                   updated[tabKey.toUpperCase()] = parsed.summary;
                   updated[tabKey.toLowerCase()] = parsed.summary;
                 }
                 if (parsed.transactions && parsed.transactions.length > 0) {
                   try {
                     localStorage.setItem(`kelvin_financial_txs_${tabKey}`, JSON.stringify(parsed.transactions));
                   } catch (e) {}
                 }
               });
               try {
                 localStorage.setItem('kelvin_financial_sheet_summaries', JSON.stringify(updated));
               } catch (e) {}
               return updated;
             });

             const currentTabParsed = batchData[activeTabToLoad];
             if (currentTabParsed && currentTabParsed.transactions.length > 0) {
               setTransactions(currentTabParsed.transactions);
               markSyncedNow();
             }
           }
        }
      } catch (e: any) {
        console.warn('Tab sheets discovery error:', e);
      } finally {
        setIsSyncing(false);
      }
    }
  }, [spreadsheetId, sheetName, markSyncedNow]);

  useEffect(() => {
    if (user && !isDevMode) {
      handleRefreshSpreadsheetTabs();
    }
  }, [user, isDevMode, handleRefreshSpreadsheetTabs]);

  // Update CSS variables & theme classes whenever glassSettings changes (Strictly 3 Themes: beige, light, dark)
  useEffect(() => {
    const root = document.documentElement;
    const rawTheme = glassSettings.themeMode || 'beige';
    const theme: ThemeMode = ['beige', 'light', 'dark'].includes(rawTheme)
      ? rawTheme
      : 'beige';
    const dark = theme === 'dark';

    root.classList.remove('theme-dark', 'theme-light', 'theme-beige', 'dark');
    root.classList.add(`theme-${theme}`);
    if (dark) {
      root.classList.add('dark');
    }

    document.body.classList.remove('theme-dark', 'theme-light', 'theme-beige', 'dark');
    document.body.classList.add(`theme-${theme}`);
    if (dark) {
      document.body.classList.add('dark');
    }
    try {
      localStorage.setItem('kelvin_financial_theme_mode', theme);
    } catch (e) {}
  }, [glassSettings]);

  const handleToggleTheme = () => {
    const themeOrder: ThemeMode[] = ['beige', 'light', 'dark'];
    const current = glassSettings.themeMode || 'beige';
    const nextIdx = (themeOrder.indexOf(current) + 1) % themeOrder.length;
    const nextTheme = themeOrder[nextIdx];
    setGlassSettings((prev) => ({ ...prev, themeMode: nextTheme }));
  };

  const handleSelectTheme = (mode: ThemeMode) => {
    setGlassSettings((prev) => ({ ...prev, themeMode: mode }));
  };

  // --- Financial Computations Engine (Guaranteed 0 / - when logged out or in Dev Mode) ---
  // 1. Total Income
  const totalPemasukan = useMemo(() => {
    if (isZeroState) return 0;
    return transactions
      .filter((t) => t.tipe === 'Income')
      .reduce((sum, t) => sum + t.jumlah, 0);
  }, [transactions, isZeroState]);

  // 2. Total Direct Expenses (pengeluaran murni non-transfer)
  const totalPengeluaran = useMemo(() => {
    if (isZeroState) return 0;
    return transactions
      .filter((t) => t.tipe === 'Expense')
      .reduce((sum, t) => sum + t.jumlah, 0);
  }, [transactions, isZeroState]);

  // 3. Dynamic Budget Status Calculation
  const budgets: BudgetCategory[] = useMemo(() => {
    if (isZeroState) {
      return [];
    }
    return customBudgets.map((initBudget) => {
      const budgetLower = initBudget.nama.toLowerCase();

      // Check if activeSummary from Google Sheet contains this exact budget envelope
      const sheetBudget = activeSummary?.budgets?.find((b) => {
        if (!b.nama) return false;
        const bLower = b.nama.toLowerCase();
        return (
          bLower === budgetLower ||
          (bLower.includes('listrik') && budgetLower.includes('listrik')) ||
          (bLower.includes('entertainment') && budgetLower.includes('entertainment')) ||
          (bLower.includes('transport') && budgetLower.includes('transport')) ||
          (bLower.includes('dating') && budgetLower.includes('dating'))
        );
      });

      const relevantSpend = transactions
        .filter((t) => {
          const catLower = t.kategori.toLowerCase();
          return (
            (catLower === budgetLower ||
              (catLower.includes('listrik') && budgetLower.includes('listrik')) ||
              (catLower.includes('entertainment') && budgetLower.includes('entertainment')) ||
              (catLower.includes('transport') && budgetLower.includes('transport')) ||
              (catLower.includes('dating') && budgetLower.includes('dating'))) &&
            t.tipe === 'Expense'
          );
        })
        .reduce((sum, t) => sum + t.jumlah, 0);

      const rawSaldoAwal = sheetBudget?.saldoAwal ?? initBudget.saldoAwal ?? 0;
      const rawBudgeting = sheetBudget?.budgeting ?? initBudget.budgeting ?? initBudget.targetBulanan ?? 0;
      const rawTotalSaldo = sheetBudget?.totalSaldo ?? (rawSaldoAwal + rawBudgeting);

      // Prefer sheet precalculated actualSpend if valid and not equal to totalSaldo (unless zero spend),
      // otherwise fallback to transaction-summed spend or initial spend
      let rawActualSpend =
        sheetBudget?.actualSpend !== undefined && sheetBudget.actualSpend > 0
          ? sheetBudget.actualSpend
          : relevantSpend > 0
          ? relevantSpend
          : initBudget.actualSpend || 0;

      // Reconcile metrics mathematically and protect against swapped fields
      const reconciled = reconcileBudgetMetrics(initBudget.nama, {
        saldoAwal: rawSaldoAwal,
        budgeting: rawBudgeting,
        totalSaldo: rawTotalSaldo,
        actualSpend: rawActualSpend,
        sisa: sheetBudget?.sisa
      });

      // If relevant transaction spend exists and sheet produced zero or total capacity as spend, use relevantSpend
      if (relevantSpend > 0 && (reconciled.actualSpend === 0 || reconciled.actualSpend === reconciled.totalSaldo)) {
        reconciled.actualSpend = relevantSpend;
        reconciled.sisa = reconciled.totalSaldo - relevantSpend;
      }

      const keterangan =
        sheetBudget?.keterangan ||
        (reconciled.sisa > 0 ? `Sisa: ${formatRupiah(reconciled.sisa)}` : reconciled.sisa < 0 ? `Defisit: ${formatRupiah(Math.abs(reconciled.sisa))}` : 'Anggaran Terserap');

      return {
        ...initBudget,
        saldoAwal: reconciled.saldoAwal,
        budgeting: reconciled.budgeting,
        targetBulanan: reconciled.budgeting,
        totalSaldo: reconciled.totalSaldo,
        actualSpend: reconciled.actualSpend,
        sisa: reconciled.sisa,
        keterangan,
        sheetCell: sheetBudget?.sheetCell ?? initBudget.sheetCell,
        sheetRow: sheetBudget?.sheetRow ?? initBudget.sheetRow,
        sheetCol: sheetBudget?.sheetCol ?? initBudget.sheetCol
      };
    });
  }, [customBudgets, transactions, activeSummary, isZeroState]);

  // 4. Dynamic Account Balances (Calculated from transactions and Google Sheet summary)
  const accounts: AccountBalance[] = useMemo(() => {
    if (isZeroState) {
      return [];
    }
    const accountNames = customAccountsList;

    return accountNames.map((accName) => {
      // 1. Flexible lookup in activeSummary.accountBalances
      let sheetBalance: number | undefined = undefined;
      if (activeSummary?.accountBalances) {
        const balances = activeSummary.accountBalances;
        if (typeof balances[accName] === 'number') {
          sheetBalance = balances[accName];
        } else {
          const cleanAcc = accName.toLowerCase().replace(/[^a-z0-9]/g, '');
          for (const [k, v] of Object.entries(balances)) {
            const cleanK = k.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (
              cleanK === cleanAcc ||
              (cleanAcc.includes('bca') && cleanK.includes('bca') && !cleanAcc.includes('blu') && !cleanK.includes('blu')) ||
              (cleanAcc.includes('seabank') && cleanK.includes('seabank')) ||
              (cleanAcc.includes('investasi') && cleanK.includes('investasi')) ||
              (cleanAcc.includes('allo') && cleanK.includes('allo')) ||
              (cleanAcc.includes('transport') && cleanK.includes('transport')) ||
              (cleanAcc.includes('entertainment') && cleanK.includes('entertainment')) ||
              (cleanAcc.includes('date') && cleanK.includes('date')) ||
              (cleanAcc.includes('cash') && cleanK.includes('cash'))
            ) {
              if (typeof v === 'number') {
                sheetBalance = v;
                break;
              }
            }
          }
        }
      }

      if (sheetBalance !== undefined) {
        const totalSaldo = sheetBalance; // CAN BE NEGATIVE (e.g. BCA minus)
        const accExpenses = transactions
          .filter((t) => t.akun.toLowerCase().includes(accName.toLowerCase()) && t.tipe === 'Expense')
          .reduce((sum, t) => sum + t.jumlah, 0);
        const spendPercent =
          totalSaldo > 0 && accExpenses > 0
            ? Number(((accExpenses / (totalSaldo + accExpenses)) * 100).toFixed(1))
            : 0;
        return {
          nama: accName,
          totalSaldo,
          spendBulanIniPercent: spendPercent
        };
      }

      // 2. Otherwise calculate dynamically from month transactions
      const startingRow = transactions.find(
        (t) =>
          t.akun.toLowerCase() === accName.toLowerCase() &&
          (t.tipe === 'Saldo Bulan Lalu' || t.kategori.toLowerCase().includes('saldo awal'))
      );
      const startingBalance = startingRow ? startingRow.jumlah : 0;

      const accIncome = transactions
        .filter((t) => t.akun.toLowerCase() === accName.toLowerCase() && t.tipe === 'Income')
        .reduce((sum, t) => sum + t.jumlah, 0);

      const accTransfersIn = transactions
        .filter((t) => t.akun.toLowerCase() === accName.toLowerCase() && t.tipe === 'Transfer Masuk')
        .reduce((sum, t) => sum + t.jumlah, 0);

      const accTransfersOut = transactions
        .filter((t) => t.akun.toLowerCase() === accName.toLowerCase() && t.tipe === 'Transfer Keluar')
        .reduce((sum, t) => sum + t.jumlah, 0);

      const accExpenses = transactions
        .filter((t) => t.akun.toLowerCase() === accName.toLowerCase() && t.tipe === 'Expense')
        .reduce((sum, t) => sum + t.jumlah, 0);

      // Clean, deterministic balance: starting + inflows - outflows
      let totalSaldo = startingBalance + accIncome + accTransfersIn - accTransfersOut - accExpenses;

      const totalInflow = startingBalance + accIncome + accTransfersIn;
      const spendPercent =
        totalInflow > 0 && accExpenses > 0
          ? Number(((accExpenses / totalInflow) * 100).toFixed(1))
          : 0;

      return {
        nama: accName,
        totalSaldo, // Preserve actual balance (including negative)
        spendBulanIniPercent: spendPercent
      };
    });
  }, [transactions, activeSummary, sheetName, user, customAccountsList]);

  // 5. Emergency Fund Metrics (derived from active month summary or accounts)
  const emergencyFund: EmergencyFund = useMemo(() => {
    if (isZeroState) {
      return {
        current: 0,
        target: 0,
        kekurangan: 0,
        persentase: 0
      };
    }
    if (activeSummary?.emergencyFund && activeSummary.emergencyFund.current) {
      const curr = activeSummary.emergencyFund.current;
      const tgt = activeSummary.emergencyFund.target || 12000000;
      return {
        current: curr,
        target: tgt,
        kekurangan: curr - tgt,
        persentase: tgt > 0 ? Number(((curr / tgt) * 100).toFixed(1)) : 0
      };
    }
    const bluAcc = accounts.find((a) =>
      a.nama.toLowerCase().includes('blu bca - savings') ||
      a.nama.toLowerCase().includes('dana darurat')
    );
    const bluSavings = bluAcc ? Math.max(0, bluAcc.totalSaldo) : 0;
    const target = 12000000;
    return {
      current: bluSavings,
      target,
      kekurangan: bluSavings - target,
      persentase: target > 0 ? Number(((bluSavings / target) * 100).toFixed(1)) : 0
    };
  }, [activeSummary, accounts, isZeroState]);

  // 6. Aggregate Net Worth & Cash Standby (Synchronized across Summary and Accounts)
  // Total of all non-investment liquid accounts (Cash, Bank BCA, Seabank, Blu, Allo, Jago)
  const cashStandbyDanaDarurat = useMemo(() => {
    if (isZeroState) return 0;
    if (activeSummary?.cashStandbyDanaDarurat !== undefined && activeSummary.cashStandbyDanaDarurat !== 0) {
      return activeSummary.cashStandbyDanaDarurat;
    }
    if ((activeSummary as any)?.cashStandby !== undefined && (activeSummary as any).cashStandby !== 0) {
      return (activeSummary as any).cashStandby;
    }
    return accounts
      .filter((acc) => !acc.nama.toLowerCase().includes('investasi'))
      .reduce((sum, acc) => sum + acc.totalSaldo, 0);
  }, [accounts, activeSummary, isZeroState]);

  // Current investment portfolio value from active summary or account
  const totalInvestment = useMemo(() => {
    if (isZeroState) return 0;
    if (activeSummary?.totalInvestment && activeSummary.totalInvestment > 0) {
      return activeSummary.totalInvestment;
    }
    const historyItem = history.find(
      (h) => h.bulan.toLowerCase().includes(sheetName.toLowerCase()) || sheetName.toLowerCase().includes(h.bulan.toLowerCase())
    );
    if (historyItem) {
      const invTotal = (historyItem.pluang || 0) + (historyItem.valasBca || 0) + (historyItem.usdtBinance || 0);
      if (invTotal > 0) return invTotal;
    }
    const investAcc = accounts.find((acc) => acc.nama.toLowerCase().includes('investasi'));
    if (investAcc && investAcc.totalSaldo > 0) {
      return investAcc.totalSaldo;
    }
    const fromAssets = assets.reduce((sum, a) => sum + a.nilaiAkhirBulan, 0);
    return fromAssets;
  }, [accounts, activeSummary, sheetName, history, assets, isZeroState]);

  // Total Net Worth (Kekayaan Bersih): Sum of all accounts and investments, reacts directly to selected tab
  const totalAset = useMemo(() => {
    if (isZeroState) return 0;
    if (activeSummary?.totalAset !== undefined && activeSummary.totalAset !== 0) {
      return activeSummary.totalAset;
    }
    return cashStandbyDanaDarurat + totalInvestment;
  }, [activeSummary, cashStandbyDanaDarurat, totalInvestment, isZeroState]);

  const sisaSaldoIncome = totalPemasukan - totalPengeluaran;

  // Format active sheet name for header display (e.g. "Sept 2026" or exact sheetName)
  const formattedSheetMonth = useMemo(() => {
    if (!sheetName) return 'September 2026';
    // If sheetName already contains year digits (e.g. "Sept 2026"), avoid appending 2026 again
    if (/\d{4}/.test(sheetName)) {
      return sheetName;
    }
    return `${sheetName} 2026`;
  }, [sheetName]);

  // Pure Organic Investment Realized Profit 2026 (From closed months in history)
  const totalProfit2026 = useMemo(() => {
    // Sum of all closed months in history (April to August = Rp 1.148.790)
    // Never subtracted by running month's DCA to avoid phantom loss
    const closedMonthsProfit = history
      .filter((h) => !h.bulan.toLowerCase().includes('est') && h.netProfitMoM !== undefined)
      .reduce((sum, h) => sum + (h.netProfitMoM || 0), 0);

    if (isZeroState) return 0;
    return closedMonthsProfit;
  }, [history, isZeroState]);

  const activeTransactions = useMemo(() => (isZeroState ? [] : transactions), [isZeroState, transactions]);
  const activeAssets = useMemo(() => (isZeroState ? [] : assets), [isZeroState, assets]);
  const activeHistory = useMemo(() => (isZeroState ? [] : history), [isZeroState, history]);

  // --- Handlers for Google Sheets Sync & Auth ---
  const handleGoogleLogin = async () => {
    try {
      setIsSyncing(true);
      setSyncNotice('Menghubungkan ke Google...');
      const res = await googleSignIn();
      if (res) {
        const loggedUser: PersistedUser = {
          uid: res.user.uid,
          email: res.user.email,
          displayName: res.user.displayName,
          photoURL: res.user.photoURL,
          isDevMode: false
        };
        setUser(loggedUser);
        savePersistedUser(loggedUser);
        setSyncNotice(`Tersambung sebagai ${res.user.email} dengan akses Google Sheets.`);
        triggerHaptic('success');
        setLastSynced(new Date());

        const token = await getAccessToken();
        const cleanId = extractSpreadsheetId(spreadsheetId);
        if (token && cleanId && !cleanId.startsWith('1x_SheetsID')) {
          try {
            const detected = await getSpreadsheetSheetTitles(cleanId, token);
            if (detected && detected.length > 0) {
              setAvailableSheets(detected);
              try {
                localStorage.setItem('kelvin_financial_available_sheets', JSON.stringify(detected));
              } catch (e) {}
              if (!detected.includes(sheetName)) {
                setSheetName(detected[0]);
              }
            }
          } catch (e) {
            console.warn('Tab discovery on login:', e);
          }
          await handleSyncFromSheets();
        }
      }
    } catch (err: any) {
      console.error('Sign-in failure:', err);
      if (
        err?.code === 'auth/popup-closed-by-user' ||
        err?.code === 'auth/cancelled-popup-request'
      ) {
        return;
      }
      setSyncNotice(`Koneksi Google: ${err?.message || 'Silakan coba lagi'}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePinVerify = async (pin: string) => {
    if (pin === '0000') {
      const devUser: PersistedUser = {
        uid: 'dev-mode-user',
        email: 'dev@preview.local',
        displayName: 'Developer Mode',
        photoURL: null,
        isDevMode: true
      };
      savePersistedUser(devUser);
      setUser(devUser);
      setTransactions([]);
      setSheetSummaries({});
      setAssets([]);
      setAvailableSheets([sheetName || 'PREVIEW']);
      triggerHaptic('success');
      setLastSynced(new Date());
      setSyncNotice('Mode Developer aktif (Kode 0000): Semua angka diset Rp 0 untuk inspeksi antarmuka.');
      return true;
    }
    return false;
  };

  const handleGoogleLogout = async () => {
    await logout();
    setUser(null);
    setTransactions([]);
    setSheetSummaries({});
    setAssets([]);
    setHistory([]);
    setCustomBudgets([]);
    setCustomAccountsList([]);
    setInvestingTrades([]);
    setInvestingActiveSummaries([]);
    setAvailableSheets([sheetName || 'SEPTEMBER']);
    setLastSynced(null);
    setSyncNotice('Telah keluar dari akun. Semua data tersimpan telah dinolkan untuk privasi.');
    triggerHaptic('medium');
  };

  const handleSaveProjectConfig = (
    newSpreadsheetId: string,
    newSheetName: string,
    detectedSheets?: string[]
  ) => {
    const cleanId = extractSpreadsheetId(newSpreadsheetId) || newSpreadsheetId;
    setSpreadsheetId(cleanId);
    setSheetName(newSheetName);
    savePersistedSheetLink(cleanId, spreadsheetTitle || 'INVESTMENT');
    try {
      localStorage.setItem('kelvin_financial_sheet_id', cleanId);
      localStorage.setItem('kelvin_financial_sheet_name', newSheetName);
    } catch (e) {
      console.warn('Failed to save spreadsheet config to localStorage:', e);
    }

    if (detectedSheets && detectedSheets.length > 0) {
      setAvailableSheets(detectedSheets);
      try {
        localStorage.setItem('kelvin_financial_available_sheets', JSON.stringify(detectedSheets));
      } catch (e) {}
    }

    // Ensure direct-link user session is active without requiring Google Login
    if ((!user || (user as any)?.isDevMode) && cleanId && !cleanId.startsWith('1x_SheetsID')) {
      const directUser: PersistedUser = {
        uid: 'direct-link-user',
        email: 'Direct Google Sheet Link',
        displayName: 'Google Sheet Link',
        photoURL: null,
        isDevMode: false
      };
      savePersistedUser(directUser);
      setUser(directUser);
    }

    setSyncNotice(`Project aktif dialihkan ke ID: ${cleanId.slice(0, 8)}... (${newSheetName})`);
  };

  // Helper to load offline/cached data for a given month
  const loadFallbackMonthData = (targetMonth: string) => {
    try {
      const cached = localStorage.getItem(`kelvin_financial_txs_${targetMonth}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setTransactions(parsed);
          return;
        }
      }
    } catch (e) {}

    const predefined =
      INITIAL_TRANSACTIONS_BY_MONTH[targetMonth] ||
      INITIAL_TRANSACTIONS_BY_MONTH[targetMonth.toUpperCase()] ||
      INITIAL_TRANSACTIONS_BY_MONTH[targetMonth.toLowerCase()];

    if (predefined) {
      setTransactions(predefined);
    } else {
      setTransactions([
        {
          id: `tx-init-${targetMonth}-1`,
          bulan: targetMonth,
          kategori: 'Salary',
          akun: 'Bank BCA',
          tipe: 'Income',
          jumlah: 5916058,
          catatan: `Gaji MYPAK ${targetMonth}`
        }
      ]);
    }
  };

  // --- Switch Month Sheet (mimicking Google Sheets tab switching, supports Direct Link & OAuth) ---
  const handleSelectMonth = async (targetMonth: string) => {
    const cleanTarget = targetMonth.trim();
    if (!cleanTarget) return;

    setSheetName(cleanTarget);
    try {
      localStorage.setItem('kelvin_financial_sheet_name', cleanTarget);
    } catch (e) {}

    const token = await getAccessToken();
    const cleanId = extractSpreadsheetId(spreadsheetId);

    if (cleanId && !cleanId.startsWith('1x_SheetsID')) {
      try {
        setIsSyncing(true);
        // Fetch A1:N100 to capture both transaction records and summary metrics
        const safeRange = formatSheetRange(cleanTarget, 'A1:N100');
        const rows = await fetchSheetValues(cleanId, safeRange, token);
        if (rows && rows.length > 0) {
          const { transactions: parsedRows, summary } = parseSheetGridData(rows, cleanTarget);

          if (parsedRows.length > 0) {
            setTransactions(parsedRows);
            markSyncedNow();
            try {
              localStorage.setItem(`kelvin_financial_txs_${cleanTarget}`, JSON.stringify(parsedRows));
            } catch (e) {}
          }

          if (
            summary.totalAset ||
            summary.totalInvestment ||
            (summary.accountBalances && Object.keys(summary.accountBalances).length > 0) ||
            (summary.budgets && summary.budgets.length > 0)
          ) {
            setSheetSummaries((prev) => {
              const updated = {
                ...prev,
                [cleanTarget]: summary,
                [cleanTarget.toUpperCase()]: summary,
                [cleanTarget.toLowerCase()]: summary
              };
              try {
                localStorage.setItem('kelvin_financial_sheet_summaries', JSON.stringify(updated));
              } catch (e) {}
              return updated;
            });

            // If Google Sheets has budget categories (Jenis Budgeting), synchronize names & targets to web app
            if (summary.budgets && summary.budgets.length > 0) {
              setCustomBudgets((prevBudgets) => {
                const updatedBudgets = [...prevBudgets];
                summary.budgets!.forEach((sheetBud, idx) => {
                  if (!sheetBud.nama) return;
                  const cleanSheetName = sheetBud.nama.trim();
                  const cleanLower = cleanSheetName.toLowerCase();

                  const matchIdx = updatedBudgets.findIndex((b) => {
                    const bLower = b.nama.toLowerCase();
                    if (bLower === cleanLower) return true;
                    if (cleanLower.includes('dating') && bLower.includes('dating')) return true;
                    if (cleanLower.includes('listrik') && bLower.includes('listrik')) return true;
                    if (cleanLower.includes('entertainment') && bLower.includes('entertainment')) return true;
                    if (cleanLower.includes('transport') && bLower.includes('transport')) return true;
                    return false;
                  });

                  if (matchIdx >= 0) {
                    const rawSaldoAwal = sheetBud.saldoAwal ?? updatedBudgets[matchIdx].saldoAwal ?? 0;
                    const rawBudgeting = sheetBud.budgeting ?? sheetBud.targetBulanan ?? updatedBudgets[matchIdx].budgeting ?? 0;
                    const rawTotalSaldo = sheetBud.totalSaldo ?? (rawSaldoAwal + rawBudgeting);
                    const rawActualSpend = sheetBud.actualSpend ?? updatedBudgets[matchIdx].actualSpend ?? 0;
                    const reconciled = reconcileBudgetMetrics(cleanSheetName, {
                      saldoAwal: rawSaldoAwal,
                      budgeting: rawBudgeting,
                      totalSaldo: rawTotalSaldo,
                      actualSpend: rawActualSpend,
                      sisa: sheetBud.sisa
                    });
                    updatedBudgets[matchIdx] = {
                      ...updatedBudgets[matchIdx],
                      nama: cleanSheetName,
                      targetBulanan: reconciled.budgeting,
                      budgeting: reconciled.budgeting,
                      saldoAwal: reconciled.saldoAwal,
                      totalSaldo: reconciled.totalSaldo,
                      actualSpend: reconciled.actualSpend,
                      sisa: reconciled.sisa,
                      keterangan: sheetBud.keterangan || (reconciled.sisa > 0 ? `Sisa: ${formatRupiah(reconciled.sisa)}` : 'Anggaran Terserap'),
                      sheetCell: sheetBud.sheetCell ?? updatedBudgets[matchIdx].sheetCell,
                      sheetRow: sheetBud.sheetRow ?? updatedBudgets[matchIdx].sheetRow,
                      sheetCol: sheetBud.sheetCol ?? updatedBudgets[matchIdx].sheetCol
                    };
                  } else if (idx < updatedBudgets.length) {
                    const rawSaldoAwal = sheetBud.saldoAwal ?? updatedBudgets[idx].saldoAwal ?? 0;
                    const rawBudgeting = sheetBud.budgeting ?? sheetBud.targetBulanan ?? updatedBudgets[idx].budgeting ?? 0;
                    const rawTotalSaldo = sheetBud.totalSaldo ?? (rawSaldoAwal + rawBudgeting);
                    const rawActualSpend = sheetBud.actualSpend ?? updatedBudgets[idx].actualSpend ?? 0;
                    const reconciled = reconcileBudgetMetrics(cleanSheetName, {
                      saldoAwal: rawSaldoAwal,
                      budgeting: rawBudgeting,
                      totalSaldo: rawTotalSaldo,
                      actualSpend: rawActualSpend,
                      sisa: sheetBud.sisa
                    });
                    updatedBudgets[idx] = {
                      ...updatedBudgets[idx],
                      nama: cleanSheetName,
                      targetBulanan: reconciled.budgeting,
                      budgeting: reconciled.budgeting,
                      saldoAwal: reconciled.saldoAwal,
                      totalSaldo: reconciled.totalSaldo,
                      actualSpend: reconciled.actualSpend,
                      sisa: reconciled.sisa,
                      keterangan: sheetBud.keterangan || (reconciled.sisa > 0 ? `Sisa: ${formatRupiah(reconciled.sisa)}` : 'Anggaran Terserap'),
                      sheetCell: sheetBud.sheetCell ?? updatedBudgets[idx].sheetCell,
                      sheetRow: sheetBud.sheetRow ?? updatedBudgets[idx].sheetRow,
                      sheetCol: sheetBud.sheetCol ?? updatedBudgets[idx].sheetCol
                    };
                  } else {
                    const reconciled = reconcileBudgetMetrics(cleanSheetName, {
                      saldoAwal: sheetBud.saldoAwal || 0,
                      budgeting: sheetBud.budgeting || sheetBud.targetBulanan || 0,
                      totalSaldo: sheetBud.totalSaldo,
                      actualSpend: sheetBud.actualSpend || 0,
                      sisa: sheetBud.sisa
                    });
                    updatedBudgets.push({
                      id: `budget_sheet_${idx}_${Date.now()}`,
                      nama: cleanSheetName,
                      targetBulanan: reconciled.budgeting,
                      budgeting: reconciled.budgeting,
                      saldoAwal: reconciled.saldoAwal,
                      totalSaldo: reconciled.totalSaldo,
                      actualSpend: reconciled.actualSpend,
                      sisa: reconciled.sisa,
                      keterangan: sheetBud.keterangan || (reconciled.sisa > 0 ? `Sisa: ${formatRupiah(reconciled.sisa)}` : 'Anggaran Terserap'),
                      akunTerkait: 'Bank BCA',
                      sheetCell: sheetBud.sheetCell,
                      sheetRow: sheetBud.sheetRow,
                      sheetCol: sheetBud.sheetCol
                    });
                  }
                });

                try {
                  localStorage.setItem('kelvin_financial_custom_budgets', JSON.stringify(updatedBudgets));
                } catch (e) {}
                return updatedBudgets;
              });
            }
          }

          if (parsedRows.length > 0 || summary.totalAset) {
            return;
          }
        }

        loadFallbackMonthData(cleanTarget);
      } catch (err: any) {
        console.warn(`Catatan tab sheet ${cleanTarget}:`, err);
        loadFallbackMonthData(cleanTarget);
      } finally {
        setIsSyncing(false);
      }
    } else {
      loadFallbackMonthData(cleanTarget);
    }
  };

  // --- JURNAL INVESTING (TAB INVESTING) HANDLERS (Supports Direct Link & OAuth) ---
  const handleRefreshInvestingTrades = useCallback(async (customSpreadsheetId?: string, silent: boolean = false) => {
    const targetId = customSpreadsheetId || spreadsheetId;
    const cleanId = extractSpreadsheetId(targetId);
    if (!cleanId || cleanId.startsWith('1x_SheetsID')) return;
    const token = await getAccessToken();

    try {
      if (!silent) setIsInvestingSyncing(true);
      const { tabTitle, sheetId, trades, activeSummaries } = await fetchInvestingSheetTrades(
        cleanId,
        token,
        investingTabTitle
      );
      setHasInvestingTab(true);
      setInvestingTabTitle(tabTitle);
      if (sheetId !== undefined) {
        setInvestingSheetId(sheetId);
      }
      setInvestingTrades(trades);
      setInvestingActiveSummaries(activeSummaries || []);
      markSyncedNow();
      try {
        localStorage.setItem('kelvin_financial_investing_trades', JSON.stringify(trades));
      } catch (e) {}

      // Synchronize active portfolio assets from Google Sheets!
      if (activeSummaries && activeSummaries.length > 0) {
        const mappedAssets = activeSummariesToInvestmentAssets(activeSummaries, trades);
        setAssets(mappedAssets);
        try {
          localStorage.setItem('kelvin_financial_custom_assets', JSON.stringify(mappedAssets));
        } catch (e) {}
      }
    } catch (err: any) {
      setHasInvestingTab(false);
      setInvestingTrades([]);
      setInvestingActiveSummaries([]);
      if (!silent) console.warn('Catatan tab INVESTING:', err);
    } finally {
      if (!silent) setIsInvestingSyncing(false);
    }
  }, [spreadsheetId, investingTabTitle, markSyncedNow]);

  // Direct connect to a specific spreadsheet ID or URL (Persists in localStorage & cookies, no Google Login required)
  const handleConnectDirectSpreadsheet = useCallback(async (idOrUrl: string, title: string = 'INVESTMENT') => {
    const cleanId = extractSpreadsheetId(idOrUrl);
    if (!cleanId) {
      alert('Masukkan ID atau link Google Spreadsheet yang valid.');
      return;
    }
    setSpreadsheetId(cleanId);
    setSpreadsheetTitle(title);
    savePersistedSheetLink(cleanId, title);

    // Ensure session user is active so user immediately enters the connected dashboard without Google login
    if (!user || (user as any)?.isDevMode) {
      const directUser: PersistedUser = {
        uid: 'direct-link-user',
        email: 'Direct Google Sheet Link',
        displayName: 'Google Sheet Link',
        photoURL: null,
        isDevMode: false
      };
      savePersistedUser(directUser);
      setUser(directUser);
    }

    triggerHaptic('success');
    await handleRefreshSpreadsheetTabs(cleanId);
    await handleRefreshInvestingTrades(cleanId, false);
  }, [user, handleRefreshSpreadsheetTabs, handleRefreshInvestingTrades]);

  // Auto-discover "INVESTMENT" spreadsheet from Google Drive
  const handleAutoDiscoverInvestmentSpreadsheet = useCallback(async (): Promise<boolean> => {
    const token = await getAccessToken();
    if (!token) return false;
    try {
      setIsInvestingSyncing(true);
      const files = await listUserSpreadsheets(token);
      if (files && files.length > 0) {
        let matched = files.find((f) => f.name.toUpperCase().trim() === 'INVESTMENT');
        if (!matched) {
          matched = files.find((f) => f.name.toUpperCase().includes('INVESTMENT'));
        }
        if (!matched) {
          matched = files.find((f) => f.name.toUpperCase().includes('INVEST'));
        }

        if (matched) {
          setSpreadsheetId(matched.id);
          setSpreadsheetTitle(matched.name);
          savePersistedSheetLink(matched.id, matched.name);

          await handleRefreshSpreadsheetTabs(matched.id);
          await handleRefreshInvestingTrades(matched.id, false);
          return true;
        }
      }
    } catch (e: any) {
      console.warn('Auto-discovery error:', e);
    } finally {
      setIsInvestingSyncing(false);
    }
    return false;
  }, [handleRefreshSpreadsheetTabs, handleRefreshInvestingTrades]);

  const handleAddInvestingTrade = async (trade: TradeRecord) => {
    const cleanId = extractSpreadsheetId(spreadsheetId);
    const token = await getAccessToken();

    const updated = [trade, ...investingTrades];
    setInvestingTrades(updated);
    try {
      localStorage.setItem('kelvin_financial_investing_trades', JSON.stringify(updated));
    } catch (e) {}

    if (token && cleanId && !cleanId.startsWith('1x_SheetsID')) {
      try {
        const res = await appendInvestingTrade(cleanId, investingTabTitle, trade, token);
        if (res.rowIndex) {
          trade.rowIndex = res.rowIndex;
        }
        triggerHaptic('success');
        await handleRefreshInvestingTrades(cleanId, true);
      } catch (e: any) {
        console.error('Failed to append trade to sheet:', e);
        throw e;
      }
    }
  };

  const handleEditInvestingTrade = async (trade: TradeRecord) => {
    const cleanId = extractSpreadsheetId(spreadsheetId);
    const token = await getAccessToken();

    const updated = investingTrades.map((t) => (t.id === trade.id ? trade : t));
    setInvestingTrades(updated);
    try {
      localStorage.setItem('kelvin_financial_investing_trades', JSON.stringify(updated));
    } catch (e) {}

    if (token && cleanId && !cleanId.startsWith('1x_SheetsID') && trade.rowIndex) {
      try {
        await updateInvestingTrade(cleanId, investingTabTitle, trade.rowIndex, trade, token);
        triggerHaptic('success');
        await handleRefreshInvestingTrades(cleanId, true);
      } catch (e: any) {
        console.error('Failed to update trade in sheet:', e);
        throw e;
      }
    }
  };

  const handleDeleteInvestingTrade = async (trade: TradeRecord) => {
    const cleanId = extractSpreadsheetId(spreadsheetId);
    const token = await getAccessToken();

    const updated = investingTrades.filter((t) => t.id !== trade.id);
    setInvestingTrades(updated);
    try {
      localStorage.setItem('kelvin_financial_investing_trades', JSON.stringify(updated));
    } catch (e) {}

    if (token && cleanId && !cleanId.startsWith('1x_SheetsID') && trade.rowIndex) {
      try {
        await deleteInvestingTrade(cleanId, investingTabTitle, trade.rowIndex, investingSheetId, token);
        triggerHaptic('warning');
        await handleRefreshInvestingTrades(cleanId, true);
      } catch (e: any) {
        console.error('Failed to delete trade in sheet:', e);
        throw e;
      }
    }
  };

  const handleCreateInvestingTab = async () => {
    const cleanId = extractSpreadsheetId(spreadsheetId);
    const token = await getAccessToken();
    if (!token || !cleanId || cleanId.startsWith('1x_SheetsID')) return;

    try {
      setIsInvestingSyncing(true);
      const tabInfo = await ensureInvestingTabExists(cleanId, token, investingTabTitle || 'INVESTMENT');
      setInvestingTabTitle(tabInfo.title);
      setInvestingSheetId(tabInfo.sheetId);
      for (const t of investingTrades) {
        await appendInvestingTrade(cleanId, tabInfo.title, t, token);
      }
      await handleRefreshInvestingTrades(cleanId, false);
    } catch (e: any) {
      console.error('Failed to create investing tab:', e);
      throw e;
    } finally {
      setIsInvestingSyncing(false);
    }
  };

  // Auto-discover "INVESTMENT" Google Spreadsheet from user's Drive if not yet linked
  useEffect(() => {
    if (user && !isDevMode && (spreadsheetId.startsWith('1x_SheetsID') || !spreadsheetId)) {
      handleAutoDiscoverInvestmentSpreadsheet();
    }
  }, [user, isDevMode, spreadsheetId, handleAutoDiscoverInvestmentSpreadsheet]);

  // GLOBAL 30-SECOND AUTO-REFRESH LOOP: Refreshes connected Google Sheet link every 30s and on window focus
  useEffect(() => {
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (!cleanId || cleanId.startsWith('1x_SheetsID') || !user || isDevMode) return;

    // Initial load of investing trades
    handleRefreshInvestingTrades(cleanId, true);

    const runSilentBackgroundRefresh = async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      try {
        const token = await getAccessToken();
        // 1. Refresh Investing Journal Tab silently
        await handleRefreshInvestingTrades(cleanId, true);

        // 2. Refresh Active Monthly Sheet silently
        if (sheetName && !sheetName.toUpperCase().includes('INVEST')) {
          const safeRange = formatSheetRange(sheetName, 'A1:N100');
          const rows = await fetchSheetValues(cleanId, safeRange, token);
          if (rows && rows.length > 0) {
            const { transactions: parsedRows, summary } = parseSheetGridData(rows, sheetName);
            if (parsedRows.length > 0) {
              setTransactions(parsedRows);
              try {
                localStorage.setItem(`kelvin_financial_txs_${sheetName}`, JSON.stringify(parsedRows));
              } catch (e) {}
            }
            if (
              summary.totalAset ||
              summary.totalInvestment ||
              (summary.accountBalances && Object.keys(summary.accountBalances).length > 0) ||
              (summary.budgets && summary.budgets.length > 0)
            ) {
              setSheetSummaries((prev) => {
                const updated = {
                  ...prev,
                  [sheetName]: summary,
                  [sheetName.toUpperCase()]: summary,
                  [sheetName.toLowerCase()]: summary
                };
                try {
                  localStorage.setItem('kelvin_financial_sheet_summaries', JSON.stringify(updated));
                } catch (e) {}
                return updated;
              });
            }
          }
        }
        markSyncedNow();
      } catch (e) {
        // Silent background refresh ignore transient network errors
      }
    };

    // 30-second interval as requested
    const interval = setInterval(runSilentBackgroundRefresh, 30000);

    const onFocus = () => {
      runSilentBackgroundRefresh();
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [spreadsheetId, sheetName, user, isDevMode, handleRefreshInvestingTrades, markSyncedNow]);

  // --- Synchronize Active Month from Google Sheets (Supports Direct Link & OAuth) ---
  const handleSyncFromSheets = async (overrideId?: string, overrideSheet?: string) => {
    const activeSpreadsheetId = overrideId || spreadsheetId;
    const activeSheetName = overrideSheet || sheetName;
    const cleanId = extractSpreadsheetId(activeSpreadsheetId);
    if (!cleanId || cleanId.startsWith('1x_SheetsID')) {
      setIsProjectManagerOpen(true);
      return;
    }

    const token = await getAccessToken();

    try {
      setIsSyncing(true);

      // 1. Fetch remote tab sheet titles to eliminate stale tabs and show all real ones!
      try {
        const remoteTitles = await getSpreadsheetSheetTitles(cleanId, token);
        if (remoteTitles && remoteTitles.length > 0) {
          setAvailableSheets(remoteTitles);
          try {
            localStorage.setItem('kelvin_financial_available_sheets', JSON.stringify(remoteTitles));
          } catch (e) {}

           if (!remoteTitles.includes(activeSheetName)) {
             const caseMatch = remoteTitles.find(
               (t) => t.toLowerCase() === activeSheetName.toLowerCase()
             );
             const targetTab = caseMatch || remoteTitles[0];
             setSheetName(targetTab);
             try {
               localStorage.setItem('kelvin_financial_sheet_name', targetTab);
             } catch (e) {}
           }

           // Batch fetch all detected month tabs so multi-month Line Chart stays synchronized across all tabs
           batchFetchAllMonthTabs(cleanId, remoteTitles, token)
             .then((batchData) => {
               if (batchData && Object.keys(batchData).length > 0) {
                 setSheetSummaries((prev) => {
                   const updated = { ...prev };
                   Object.entries(batchData).forEach(([tabKey, parsed]) => {
                     if (parsed.summary) {
                       updated[tabKey] = parsed.summary;
                       updated[tabKey.toUpperCase()] = parsed.summary;
                       updated[tabKey.toLowerCase()] = parsed.summary;
                     }
                     if (parsed.transactions && parsed.transactions.length > 0) {
                       try {
                         localStorage.setItem(`kelvin_financial_txs_${tabKey}`, JSON.stringify(parsed.transactions));
                       } catch (e) {}
                     }
                   });
                   try {
                     localStorage.setItem('kelvin_financial_sheet_summaries', JSON.stringify(updated));
                   } catch (e) {}
                   return updated;
                 });
               }
             })
             .catch((err) => console.warn('Background batchFetchAllMonthTabs error:', err));
         }
       } catch (e) {
         console.warn('Could not refresh remote sheet titles:', e);
       }

      // 2. Fetch grid data A1:N100 to capture transactions and summary metrics
      const safeRange = formatSheetRange(activeSheetName, 'A1:N100');
      const rows = await fetchSheetValues(cleanId, safeRange, token);
      if (rows && rows.length > 0) {
        const { transactions: parsedRows, summary } = parseSheetGridData(rows, activeSheetName);

        if (parsedRows.length > 0) {
          setTransactions(parsedRows);
          markSyncedNow();
          try {
            localStorage.setItem(`kelvin_financial_txs_${activeSheetName}`, JSON.stringify(parsedRows));
          } catch (e) {}
        }

        if (
          summary.totalAset ||
          summary.totalInvestment ||
          (summary.accountBalances && Object.keys(summary.accountBalances).length > 0) ||
          (summary.budgets && summary.budgets.length > 0)
        ) {
          setSheetSummaries((prev) => {
            const updated = {
              ...prev,
              [activeSheetName]: summary,
              [activeSheetName.toUpperCase()]: summary,
              [activeSheetName.toLowerCase()]: summary
            };
            try {
              localStorage.setItem('kelvin_financial_sheet_summaries', JSON.stringify(updated));
            } catch (e) {}
            return updated;
          });

          // Sync Google Sheet budget categories (names & targets) into web app
          if (summary.budgets && summary.budgets.length > 0) {
            setCustomBudgets((prevBudgets) => {
              const updatedBudgets = [...prevBudgets];
              summary.budgets!.forEach((sheetBud, idx) => {
                if (!sheetBud.nama) return;
                const cleanSheetName = sheetBud.nama.trim();
                const cleanLower = cleanSheetName.toLowerCase();

                const matchIdx = updatedBudgets.findIndex((b) => {
                  const bLower = b.nama.toLowerCase();
                  if (bLower === cleanLower) return true;
                  if (cleanLower.includes('dating') && bLower.includes('dating')) return true;
                  if (cleanLower.includes('listrik') && bLower.includes('listrik')) return true;
                  if (cleanLower.includes('entertainment') && bLower.includes('entertainment')) return true;
                  if (cleanLower.includes('transport') && bLower.includes('transport')) return true;
                  return false;
                });

                if (matchIdx >= 0) {
                  const rawSaldoAwal = sheetBud.saldoAwal ?? updatedBudgets[matchIdx].saldoAwal ?? 0;
                  const rawBudgeting = sheetBud.budgeting ?? sheetBud.targetBulanan ?? updatedBudgets[matchIdx].budgeting ?? 0;
                  const rawTotalSaldo = sheetBud.totalSaldo ?? (rawSaldoAwal + rawBudgeting);
                  const rawActualSpend = sheetBud.actualSpend ?? updatedBudgets[matchIdx].actualSpend ?? 0;
                  const reconciled = reconcileBudgetMetrics(cleanSheetName, {
                    saldoAwal: rawSaldoAwal,
                    budgeting: rawBudgeting,
                    totalSaldo: rawTotalSaldo,
                    actualSpend: rawActualSpend,
                    sisa: sheetBud.sisa
                  });
                  updatedBudgets[matchIdx] = {
                    ...updatedBudgets[matchIdx],
                    nama: cleanSheetName,
                    targetBulanan: reconciled.budgeting,
                    budgeting: reconciled.budgeting,
                    saldoAwal: reconciled.saldoAwal,
                    totalSaldo: reconciled.totalSaldo,
                    actualSpend: reconciled.actualSpend,
                    sisa: reconciled.sisa,
                    keterangan: sheetBud.keterangan || (reconciled.sisa > 0 ? `Sisa: ${formatRupiah(reconciled.sisa)}` : 'Anggaran Terserap'),
                    sheetCell: sheetBud.sheetCell ?? updatedBudgets[matchIdx].sheetCell,
                    sheetRow: sheetBud.sheetRow ?? updatedBudgets[matchIdx].sheetRow,
                    sheetCol: sheetBud.sheetCol ?? updatedBudgets[matchIdx].sheetCol
                  };
                } else if (idx < updatedBudgets.length) {
                  const rawSaldoAwal = sheetBud.saldoAwal ?? updatedBudgets[idx].saldoAwal ?? 0;
                  const rawBudgeting = sheetBud.budgeting ?? sheetBud.targetBulanan ?? updatedBudgets[idx].budgeting ?? 0;
                  const rawTotalSaldo = sheetBud.totalSaldo ?? (rawSaldoAwal + rawBudgeting);
                  const rawActualSpend = sheetBud.actualSpend ?? updatedBudgets[idx].actualSpend ?? 0;
                  const reconciled = reconcileBudgetMetrics(cleanSheetName, {
                    saldoAwal: rawSaldoAwal,
                    budgeting: rawBudgeting,
                    totalSaldo: rawTotalSaldo,
                    actualSpend: rawActualSpend,
                    sisa: sheetBud.sisa
                  });
                  updatedBudgets[idx] = {
                    ...updatedBudgets[idx],
                    nama: cleanSheetName,
                    targetBulanan: reconciled.budgeting,
                    budgeting: reconciled.budgeting,
                    saldoAwal: reconciled.saldoAwal,
                    totalSaldo: reconciled.totalSaldo,
                    actualSpend: reconciled.actualSpend,
                    sisa: reconciled.sisa,
                    keterangan: sheetBud.keterangan || (reconciled.sisa > 0 ? `Sisa: ${formatRupiah(reconciled.sisa)}` : 'Anggaran Terserap'),
                    sheetCell: sheetBud.sheetCell ?? updatedBudgets[idx].sheetCell,
                    sheetRow: sheetBud.sheetRow ?? updatedBudgets[idx].sheetRow,
                    sheetCol: sheetBud.sheetCol ?? updatedBudgets[idx].sheetCol
                  };
                } else {
                  const reconciled = reconcileBudgetMetrics(cleanSheetName, {
                    saldoAwal: sheetBud.saldoAwal || 0,
                    budgeting: sheetBud.budgeting || sheetBud.targetBulanan || 0,
                    totalSaldo: sheetBud.totalSaldo,
                    actualSpend: sheetBud.actualSpend || 0,
                    sisa: sheetBud.sisa
                  });
                  updatedBudgets.push({
                    id: `budget_sheet_${idx}_${Date.now()}`,
                    nama: cleanSheetName,
                    targetBulanan: reconciled.budgeting,
                    budgeting: reconciled.budgeting,
                    saldoAwal: reconciled.saldoAwal,
                    totalSaldo: reconciled.totalSaldo,
                    actualSpend: reconciled.actualSpend,
                    sisa: reconciled.sisa,
                    keterangan: sheetBud.keterangan || (reconciled.sisa > 0 ? `Sisa: ${formatRupiah(reconciled.sisa)}` : 'Anggaran Terserap'),
                    akunTerkait: 'Bank BCA',
                    sheetCell: sheetBud.sheetCell,
                    sheetRow: sheetBud.sheetRow,
                    sheetCol: sheetBud.sheetCol
                  });
                }
              });

              try {
                localStorage.setItem('kelvin_financial_custom_budgets', JSON.stringify(updatedBudgets));
              } catch (e) {}
              return updatedBudgets;
            });
          }
        }

        // Also refresh tab INVESTING to ensure real-time consistency across the whole project
        handleRefreshInvestingTrades(cleanId, true).catch((e) => console.warn('Sync tab investing error:', e));
        markSyncedNow();
      }
    } catch (err: any) {
      console.error('Sync error:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePushAllToSheet = async () => {
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (!cleanId) {
      alert('Masukkan link atau ID Google Spreadsheet terlebih dahulu.');
      return;
    }

    const token = await getAccessToken();
    if (!token) {
      alert('Silakan klik "Sign in with Google" untuk memberikan izin.');
      return;
    }

    try {
      setIsSyncing(true);
      const newest = transactions[0];
      if (newest) {
        await appendRowToSheet(cleanId, sheetName, newest, token);
      }
      setLastSynced(new Date());
      setSyncNotice(`Transaksi terbaru berhasil ditambahkan ke baris Google Sheets tab ${sheetName}!`);
    } catch (err: any) {
      console.error('Push error:', err);
      alert(`Gagal mengirim data ke Sheets: ${err?.message}`);
    } finally {
      setIsSyncing(false);
    }
  };

  // --- Add Transaction (with optional auto-sync to Sheets) ---
  const handleAddTransaction = async (newTx: Omit<Transaction, 'id'>, autoSync: boolean = true) => {
    const createdTx: Transaction = {
      ...newTx,
      bulan: newTx.bulan || sheetName,
      id: `tx-${Date.now()}`
    };

    const nextTxs = [createdTx, ...transactions];
    setTransactions(nextTxs);
    try {
      localStorage.setItem(`kelvin_financial_txs_${sheetName}`, JSON.stringify(nextTxs));
    } catch (e) {}

    // Live Google Sheets synchronization
    if (autoSync) {
      const token = await getAccessToken();
      const cleanId = extractSpreadsheetId(spreadsheetId);
      if (token && cleanId) {
        try {
          const appendRes = await appendRowToSheet(cleanId, sheetName, createdTx, token);
          setLastSynced(new Date());
          if (appendRes && appendRes.rowIndex) {
            createdTx.rowIndex = appendRes.rowIndex;
            const updatedTxs = [createdTx, ...transactions];
            setTransactions(updatedTxs);
            try {
              localStorage.setItem(`kelvin_financial_txs_${sheetName}`, JSON.stringify(updatedTxs));
            } catch (e) {}
          }
          setSyncNotice(
            `Transaksi ${formatRupiah(createdTx.jumlah)} [${createdTx.kategori}] berhasil disimpan & otomatis tertambah ke Google Sheets tab ${sheetName} (baris ${appendRes?.rowIndex || 'baru'}).`
          );
        } catch (e: any) {
          console.warn('Google sheets append error:', e);
          setSyncNotice(`Tersimpan lokal di bulan ${sheetName}. Catatan Google Sheet: ${e.message}`);
          throw e;
        }
      }
    }
  };

  // --- Edit Transaction ---
  const handleEditTransaction = async (updatedTx: Transaction) => {
    const nextTxs = transactions.map((t) => (t.id === updatedTx.id ? updatedTx : t));
    setTransactions(nextTxs);
    try {
      localStorage.setItem(`kelvin_financial_txs_${sheetName}`, JSON.stringify(nextTxs));
    } catch (e) {}

    const token = await getAccessToken();
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (token && cleanId && updatedTx.rowIndex) {
      try {
        await updateRowInSheet(cleanId, sheetName, updatedTx.rowIndex, updatedTx, token);
        setLastSynced(new Date());
        setSyncNotice(`Baris ${updatedTx.rowIndex} di Google Sheets tab ${sheetName} berhasil diperbarui.`);
      } catch (e) {
        console.warn('Failed to update remote row:', e);
      }
    }
  };

  // --- Delete Transaction ---
  const handleDeleteTransaction = async (id: string) => {
    const target = transactions.find((t) => t.id === id);
    const nextTxs = transactions.filter((t) => t.id !== id);
    setTransactions(nextTxs);
    try {
      localStorage.setItem(`kelvin_financial_txs_${sheetName}`, JSON.stringify(nextTxs));
    } catch (e) {}

    const token = await getAccessToken();
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (token && cleanId && target?.rowIndex) {
      try {
        await clearRowInSheet(cleanId, sheetName, target.rowIndex, token);
        setLastSynced(new Date());
        setSyncNotice(`Baris ${target.rowIndex} di Google Sheets tab ${sheetName} telah dikosongkan.`);
      } catch (e) {
        console.warn('Failed to clear remote row:', e);
      }
    }
  };

  // --- Budget CRUD Handlers ---
  const handleAddBudget = (newBudget: BudgetCategory) => {
    const next = [...customBudgets, newBudget];
    setCustomBudgets(next);
    try {
      localStorage.setItem('kelvin_financial_custom_budgets', JSON.stringify(next));
    } catch (e) {}
    setSyncNotice(`Pos budget "${newBudget.nama}" berhasil ditambahkan.`);
  };

  const handleEditBudget = async (id: string, updated: Partial<BudgetCategory>) => {
    const existing = customBudgets.find((b) => b.id === id);
    const oldName = existing?.nama || '';
    const newName = updated.nama || oldName;

    const next = customBudgets.map((b) => (b.id === id ? { ...b, ...updated } : b));
    setCustomBudgets(next);
    try {
      localStorage.setItem('kelvin_financial_custom_budgets', JSON.stringify(next));
    } catch (e) {}
    setSyncNotice(`Pos budget "${newName}" berhasil diperbarui.`);

    // Push updated budget title & target to Google Sheets if connected
    const token = await getAccessToken();
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (token && cleanId && !cleanId.startsWith('1x_SheetsID')) {
      try {
        const syncRes = await syncBudgetToSheet(
          cleanId,
          sheetName,
          oldName,
          newName,
          updated.targetBulanan ?? existing?.targetBulanan,
          existing?.sheetCell,
          token
        );
        if (syncRes.success) {
          setLastSynced(new Date());
          setSyncNotice(`Judul budgeting "${newName}" berhasil tersingkron ke Google Sheet tab ${sheetName} (cell: ${syncRes.cell || 'OK'}).`);
          // Update sheetCell reference in state if newly located
          if (syncRes.cell && existing?.sheetCell !== syncRes.cell) {
            setCustomBudgets((current) =>
              current.map((b) => (b.id === id ? { ...b, sheetCell: syncRes.cell } : b))
            );
          }
        }
      } catch (err: any) {
        console.warn('Sync budget title error:', err);
      }
    }
  };

  const handleDeleteBudget = (id: string) => {
    const next = customBudgets.filter((b) => b.id !== id);
    setCustomBudgets(next);
    try {
      localStorage.setItem('kelvin_financial_custom_budgets', JSON.stringify(next));
    } catch (e) {}
    setSyncNotice(`Pos budget telah dihapus.`);
  };

  // --- Asset CRUD Handlers ---
  const handleAddAsset = async (newAsset: InvestmentAsset) => {
    const next = [...assets, newAsset];
    setAssets(next);
    try {
      localStorage.setItem('kelvin_financial_custom_assets', JSON.stringify(next));
    } catch (e) {}
    setSyncNotice(`Aset "${newAsset.nama}" tersimpan di portofolio.`);

    // Live Google Sheets synchronization for investment assets
    const token = await getAccessToken();
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (token && cleanId && !cleanId.startsWith('1x_SheetsID')) {
      try {
        if (hasInvestingTab) {
          await syncActiveAssetToInvestingSheet(cleanId, investingTabTitle, '', newAsset, token);
          setLastSynced(new Date());
          setSyncNotice(`Aset investasi "${newAsset.nama}" berhasil tersingkron ke Google Sheet (${investingTabTitle} kolom P~T).`);
          await handleRefreshInvestingTrades(cleanId, true);
        } else {
          await syncAssetToSheet(cleanId, sheetName, '', newAsset, token);
          setLastSynced(new Date());
          setSyncNotice(`Aset investasi "${newAsset.nama}" berhasil tersingkron ke Google Sheet tab ${sheetName}.`);
        }
      } catch (err: any) {
        console.warn('Gagal sinkron aset baru ke Google Sheets:', err);
      }
    }
  };

  const handleEditAsset = async (oldName: string, updatedAsset: InvestmentAsset) => {
    const next = assets.map((a) => (a.nama === oldName ? updatedAsset : a));
    setAssets(next);
    try {
      localStorage.setItem('kelvin_financial_custom_assets', JSON.stringify(next));
    } catch (e) {}

    // Update transactions matching old asset name
    if (oldName !== updatedAsset.nama) {
      setTransactions((prev) => {
        const updatedTxs = prev.map((t) => (t.akun === oldName ? { ...t, akun: updatedAsset.nama } : t));
        try {
          localStorage.setItem(`kelvin_financial_txs_${sheetName}`, JSON.stringify(updatedTxs));
        } catch (e) {}
        return updatedTxs;
      });
    }

    setSyncNotice(`Aset "${updatedAsset.nama}" berhasil diperbarui.`);

    // Live Google Sheets synchronization for asset update
    const token = await getAccessToken();
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (token && cleanId && !cleanId.startsWith('1x_SheetsID')) {
      try {
        if (hasInvestingTab) {
          await syncActiveAssetToInvestingSheet(cleanId, investingTabTitle, oldName, updatedAsset, token);
          setLastSynced(new Date());
          setSyncNotice(`Perubahan aset "${updatedAsset.nama}" (${formatRupiah(updatedAsset.nilaiAkhirBulan)}) berhasil tersingkron ke Google Sheets.`);
          await handleRefreshInvestingTrades(cleanId, true);
        } else {
          await syncAssetToSheet(cleanId, sheetName, oldName, updatedAsset, token);
          setLastSynced(new Date());
          setSyncNotice(`Perubahan aset "${updatedAsset.nama}" (${formatRupiah(updatedAsset.nilaiAkhirBulan)}) berhasil tersingkron ke Google Sheets.`);
        }
      } catch (err: any) {
        console.warn('Gagal sinkron edit aset ke Google Sheets:', err);
      }
    }
  };

  const handleDeleteAsset = async (name: string) => {
    const next = assets.filter((a) => a.nama !== name);
    setAssets(next);
    try {
      localStorage.setItem('kelvin_financial_custom_assets', JSON.stringify(next));
    } catch (e) {}
    setSyncNotice(`Aset "${name}" berhasil dihapus dari portofolio.`);

    const token = await getAccessToken();
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (token && cleanId && !cleanId.startsWith('1x_SheetsID') && hasInvestingTab) {
      try {
        await deleteActiveAssetFromInvestingSheet(cleanId, investingTabTitle, name, token);
        setLastSynced(new Date());
        await handleRefreshInvestingTrades(cleanId, true);
      } catch (e) {
        console.warn('Gagal menghapus aset dari Google Sheets:', e);
      }
    }
  };

  // --- Account CRUD Handlers ---
  const handleAddAccount = async (account: AccountBalance) => {
    if (!customAccountsList.includes(account.nama)) {
      const next = [...customAccountsList, account.nama];
      setCustomAccountsList(next);
      try {
        localStorage.setItem('kelvin_financial_accounts_list', JSON.stringify(next));
      } catch (e) {}
      setSyncNotice(`Rekening "${account.nama}" tersimpan.`);

      // Live Google Sheets synchronization for newly added account
      const token = await getAccessToken();
      const cleanId = extractSpreadsheetId(spreadsheetId);
      if (token && cleanId && !cleanId.startsWith('1x_SheetsID')) {
        try {
          await syncAddAccountToSheet(cleanId, sheetName, account.nama, account.totalSaldo || 0, token);
          setLastSynced(new Date());
          setSyncNotice(`Rekening/dompet "${account.nama}" berhasil ditambahkan & tersingkron ke Google Sheet tab ${sheetName}.`);
        } catch (err: any) {
          console.warn('Gagal sinkron akun baru ke Google Sheets:', err);
        }
      }
    }
  };

  const handleEditAccount = async (oldName: string, updated: AccountBalance) => {
    const next = customAccountsList.map((a) => (a === oldName ? updated.nama : a));
    setCustomAccountsList(next);
    try {
      localStorage.setItem('kelvin_financial_accounts_list', JSON.stringify(next));
    } catch (e) {}

    // Update transactions matching old account name so balances and history stay in sync
    if (oldName !== updated.nama) {
      setTransactions((prev) => {
        const updatedTxs = prev.map((t) => (t.akun === oldName ? { ...t, akun: updated.nama } : t));
        try {
          localStorage.setItem(`kelvin_financial_txs_${sheetName}`, JSON.stringify(updatedTxs));
        } catch (e) {}
        return updatedTxs;
      });
    }

    setSyncNotice(`Rekening "${updated.nama}" berhasil diperbarui.`);

    // Live Google Sheets synchronization: rename account across sheet rows
    const token = await getAccessToken();
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (token && cleanId && !cleanId.startsWith('1x_SheetsID')) {
      try {
        const updatedCells = await syncRenameAccountInSheet(cleanId, sheetName, oldName, updated.nama, token);
        setLastSynced(new Date());
        setSyncNotice(`Perubahan nama rekening "${oldName}" ➔ "${updated.nama}" berhasil tersingkron ke Google Sheets (${updatedCells} baris/sel diperbarui).`);
      } catch (err: any) {
        console.warn('Gagal sinkron nama akun ke Google Sheets:', err);
      }
    }
  };

  const handleDeleteAccount = (name: string) => {
    const next = customAccountsList.filter((a) => a !== name);
    setCustomAccountsList(next);
    try {
      localStorage.setItem('kelvin_financial_accounts_list', JSON.stringify(next));
    } catch (e) {}
    setSyncNotice(`Rekening "${name}" berhasil dihapus.`);
  };

  // --- Internal Account Transfer ---
  const handleInternalTransfer = async (
    fromAccount: string,
    toAccount: string,
    amount: number,
    note: string
  ) => {
    const txOut: Omit<Transaction, 'id'> = {
      bulan: sheetName,
      kategori: 'Transfer Internal',
      akun: fromAccount,
      tipe: 'Transfer Keluar',
      jumlah: amount,
      catatan: `Transfer keluar ke ${toAccount}: ${note}`
    };

    const txIn: Omit<Transaction, 'id'> = {
      bulan: sheetName,
      kategori: 'Transfer Internal',
      akun: toAccount,
      tipe: 'Transfer Masuk',
      jumlah: amount,
      catatan: `Transfer masuk dari ${fromAccount}: ${note}`
    };

    await handleAddTransaction(txOut, true);
    await handleAddTransaction(txIn, true);
    setSyncNotice(`Transfer ${formatRupiah(amount)} dari ${fromAccount} ke ${toAccount} sukses dicatat pada rekapan ${sheetName}.`);
  };

  // Monthly transaction counts for tab bar badges
  const txCountsByMonth = useMemo(() => {
    const counts: Record<string, number> = {};
    counts[sheetName] = transactions.length;
    counts[sheetName.toUpperCase()] = transactions.length;

    availableSheets.forEach((sh) => {
      const upper = sh.toUpperCase();
      if (upper === sheetName.toUpperCase()) return;
      try {
        const cached = localStorage.getItem(`kelvin_financial_txs_${sh}`);
        if (cached) {
          const arr = JSON.parse(cached);
          if (Array.isArray(arr)) {
            counts[sh] = arr.length;
            counts[upper] = arr.length;
          }
        } else if (INITIAL_TRANSACTIONS_BY_MONTH[upper]) {
          counts[sh] = INITIAL_TRANSACTIONS_BY_MONTH[upper].length;
          counts[upper] = INITIAL_TRANSACTIONS_BY_MONTH[upper].length;
        }
      } catch (e) {}
    });
    return counts;
  }, [transactions, sheetName, availableSheets]);

  // Compute unmapped expense transactions for sidebar reconciliation check
  const unmappedTxCount = useMemo(() => {
    if (isZeroState) return 0;
    const standardCats = ['makan', 'jajan', 'transport', 'bensin', 'listrik', 'entertainment', 'dating', 'belanja', 'tagihan', 'investasi', 'salary', 'transfer', 'saldo'];
    const budgetNames = budgets.map((b) => b.nama.toLowerCase());
    return transactions.filter((t) => {
      if (t.tipe !== 'Expense') return false;
      const cat = (t.kategori || '').toLowerCase();
      const matchedBudget = budgetNames.some((bn) => cat.includes(bn) || bn.includes(cat));
      const matchedStandard = standardCats.some((sc) => cat.includes(sc));
      return !matchedBudget && !matchedStandard;
    }).length;
  }, [transactions, budgets, isZeroState]);

  return (
    <AnimatePresence mode="wait">
      {!user ? (
        <motion.div
          key="auth-login-gate"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="w-full min-h-screen"
        >
          <LoginPage
            onLoginWithGoogle={handleGoogleLogin}
            onVerifyPin={handlePinVerify}
            isLoggingIn={isSyncing}
            loginError={syncNotice?.includes('Koneksi Google:') ? syncNotice : null}
            spreadsheetId={spreadsheetId}
            sheetName={sheetName}
            onUpdateSpreadsheetConfig={(id, name) => handleSaveProjectConfig(id, name)}
            onConnectDirectLink={async (id, name) => {
              handleSaveProjectConfig(id, name || sheetName);
              await handleConnectDirectSpreadsheet(id, 'INVESTMENT');
            }}
            settings={glassSettings}
            onSelectTheme={handleSelectTheme}
            onSuccessfulAuthTransition={() => {
              if (!user) {
                handlePinVerify('0000');
              }
            }}
          />
        </motion.div>
      ) : (
        <motion.div
          key="authenticated-dashboard"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className={`min-h-screen relative selection:bg-blue-500/30 selection:text-white transition-colors duration-200 ${
            glassSettings.themeMode === 'light'
              ? 'bg-[#f8fafc] text-[#0f172a]'
              : glassSettings.themeMode === 'dark'
              ? 'bg-[#090d16] text-[#f8fafc]'
              : 'bg-[#f4efe6] text-[#1c1917]'
          }`}
        >
          {/* Full-Bleed Docked Workbench Layout (Full-height docked left sidebar + slim docked top header) */}
          <div className="relative z-20 w-full min-h-screen flex min-w-0">
            {/* Docked Left Multi-Page Sidebar */}
            <LiquidSidebar
              activePage={activePage}
              onSelectPage={setActivePage}
              settings={glassSettings}
              txCount={transactions.length}
              unmappedCount={unmappedTxCount}
              onOpenReport={() => setIsReportModalOpen(true)}
              onOpenSmartAnalysis={() => setIsSmartAnalysisOpen(true)}
              onOpenCalculator={() => setActivePage('calculator')}
              onOpenProjectManager={() => setIsProjectManagerOpen(true)}
              onOpenSettings={() => setIsGlassModalOpen(true)}
              onOpenMenuPopup={() => setIsMenuPopupOpen(true)}
              onToggleTheme={handleToggleTheme}
              onSelectTheme={handleSelectTheme}
              user={user}
              currentSheetName={sheetName}
              availableSheets={availableSheets}
              onSelectMonth={handleSelectMonth}
              isSyncing={isSyncing}
              onSyncNow={handleSyncFromSheets}
              isCollapsed={isSidebarCollapsed}
              onToggleCollapse={handleToggleSidebarCollapse}
              isMobileOpen={isMobileSidebarOpen}
              onCloseMobile={() => setIsMobileSidebarOpen(false)}
            />

            {/* Right Column: Slim Docked Header + Scrollable Main Financial Workbench */}
            <div className="flex-1 min-w-0 flex flex-col min-h-screen">
              {/* Slim Docked Top Header */}
              <LiquidHeader
                activePage={activePage}
                onSelectPage={setActivePage}
                onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
                onToggleDesktopSidebar={handleToggleSidebarCollapse}
                onOpenMenuPopup={() => setIsMenuPopupOpen(true)}
                onOpenProjectManager={() => setIsProjectManagerOpen(true)}
                onOpenCalculator={() => setActivePage('calculator')}
                onNavigateToCashflow={() => setActivePage('cashflow')}
                onOpenReport={() => setIsReportModalOpen(true)}
                settings={glassSettings}
                onToggleTheme={handleToggleTheme}
                currentSheetName={sheetName}
                availableSheets={availableSheets}
                onSelectMonth={handleSelectMonth}
                user={user}
                isSyncing={isSyncing}
                onSyncNow={handleSyncFromSheets}
                txCountsByMonth={txCountsByMonth}
                lastAutoSyncTime={lastAutoSyncTime}
              />

              {/* Main Content Area */}
              <main className="flex-1 w-full max-w-[1240px] mx-auto px-3 sm:px-5 py-4 space-y-4">
                {/* Dev Mode Banner with Exit Option */}
                {(user as any)?.isDevMode && (
                  <div className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-slate-200">
                    <div className="flex items-center gap-2.5 text-xs">
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 text-white font-bold text-[10px] uppercase border border-slate-700 shrink-0">
                        DEV MODE (0000)
                      </span>
                      <span className="text-slate-300">
                        Mode pratinjau aktif (Rp 0). Tempel link Google Sheet Anda di menu <strong>Link Sheet</strong> atau keluar untuk menghubungkan data riil.
                      </span>
                    </div>
                    <button
                      onClick={handleGoogleLogout}
                      className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] transition shrink-0 flex items-center gap-1.5 cursor-pointer border border-slate-700"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Keluar Dev Mode</span>
                    </button>
                  </div>
                )}

                {/* Compact Sync Status Notice */}
                {syncNotice && (
                  <div
                    className={`px-3.5 py-2 rounded-lg border flex items-center justify-between gap-3 text-xs ${
                      isDark
                        ? 'bg-[#111827] border-[#1e293b] text-[#f8fafc]'
                        : glassSettings.themeMode === 'beige'
                        ? 'bg-[#faf7f2] border-[#d6d0c4] text-[#1c1917]'
                        : 'bg-white border-[#cbd5e1] text-[#0f172a]'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-medium min-w-0">
                      <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
                      <span className="truncate font-semibold">{syncNotice}</span>
                    </div>
                    <button
                      onClick={() => setSyncNotice(null)}
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md transition shrink-0 cursor-pointer border ${
                        isDark
                          ? 'bg-[#1e293b] text-[#cbd5e1] border-[#334155]'
                          : 'bg-black/5 text-current border-black/10'
                      }`}
                    >
                      Tutup
                    </button>
                  </div>
                )}

                {/* Page Content Container */}
                <div className="w-full">
                  {/* PAGE 1: SUMMARY (Executive Wealth Health Strip + 2-Column Workbench) */}
                  {activePage === 'summary' && (
                    <ExecutiveSummary
                      totalAset={totalAset}
                      cashStandbyDanaDarurat={cashStandbyDanaDarurat}
                      totalInvestment={totalInvestment}
                      totalPemasukan={totalPemasukan}
                      totalPengeluaran={totalPengeluaran}
                      sisaSaldoIncome={sisaSaldoIncome}
                      settings={glassSettings}
                      budgets={budgets}
                      accounts={accounts}
                      transactions={activeTransactions}
                      assets={activeAssets}
                      history={activeHistory}
                      emergencyFund={emergencyFund}
                      onNavigate={setActivePage}
                      onSyncGoogleSheets={handleSyncFromSheets}
                      onOpenProjectManager={() => setIsProjectManagerOpen(true)}
                      onOpenCalculator={() => setActivePage('calculator')}
                      isSyncing={isSyncing}
                      currentMonthSheet={sheetName}
                      availableSheets={availableSheets}
                      onSelectMonthSheet={handleSelectMonth}
                      sheetSummaries={isZeroState ? {} : sheetSummaries}
                    />
                  )}

                  {/* PAGE 2: INPUT CASHFLOW / MUTASI */}
                  {activePage === 'cashflow' && (
                    <CashflowInputPage
                      settings={glassSettings}
                      onAddTransaction={handleAddTransaction}
                      transactions={activeTransactions}
                      onEditTransaction={handleEditTransaction}
                      onDeleteTransaction={handleDeleteTransaction}
                      onSyncGoogleSheet={handleSyncFromSheets}
                      isSyncing={isSyncing}
                      isGoogleConnected={Boolean(user)}
                      currentSheetName={sheetName}
                      onSelectMonth={handleSelectMonth}
                      availableSheets={availableSheets}
                    />
                  )}

                  {/* PAGE 3: BUDGETING ENVELOPES */}
                  {activePage === 'budgeting' && (
                    <BudgetingTracker
                      budgets={budgets}
                      settings={glassSettings}
                      currentSheetName={sheetName}
                      onAddBudget={handleAddBudget}
                      onEditBudget={handleEditBudget}
                      onDeleteBudget={handleDeleteBudget}
                      onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
                    />
                  )}

                  {/* PAGE 4: PORTOFOLIO & INVESTASI */}
                  {activePage === 'portfolio' && (
                    <div className="space-y-5">
                      <InvestmentPortfolio
                        assets={activeAssets}
                        history={activeHistory}
                        settings={glassSettings}
                        totalProfit2026={totalProfit2026}
                        currentSheetName={sheetName}
                        cashStandby={cashStandbyDanaDarurat}
                        transactions={activeTransactions}
                        totalAset={totalAset}
                        totalIncome={totalPemasukan}
                        totalExpense={totalPengeluaran}
                        sisaSaldoIncome={sisaSaldoIncome}
                        budgets={budgets}
                        accounts={accounts}
                        emergencyFund={emergencyFund}
                        sheetConnected={Boolean(user && !isDevMode && spreadsheetId && !spreadsheetId.startsWith('1x_SheetsID') && hasInvestingTab)}
                        spreadsheetTitle={spreadsheetTitle || 'INVESTMENT'}
                        currentSpreadsheetId={spreadsheetId}
                        tabTitle={investingTabTitle}
                        isSyncing={isInvestingSyncing}
                        lastSynced={lastSynced}
                        onRefresh={() => handleRefreshInvestingTrades(undefined, false)}
                        onAutoDiscoverProject={handleAutoDiscoverInvestmentSpreadsheet}
                        onConnectSpreadsheet={(idOrUrl) => handleConnectDirectSpreadsheet(idOrUrl, 'INVESTMENT')}
                        onAddAsset={handleAddAsset}
                        onEditAsset={handleEditAsset}
                        onDeleteAsset={handleDeleteAsset}
                        onOpenSmartAnalysis={() => setIsSmartAnalysisOpen(true)}
                        onOpenCalculator={() => setActivePage('calculator')}
                      />
                      <EmergencyFundCard fund={emergencyFund} settings={glassSettings} />
                    </div>
                  )}

                  {/* PAGE 5: SALDO BY REKENING */}
                  {activePage === 'accounts' && (
                    <AccountsPage
                      accounts={accounts}
                      settings={glassSettings}
                      onTransfer={handleInternalTransfer}
                      transactions={activeTransactions}
                      totalNetWorth={totalAset}
                      totalInvestment={totalInvestment}
                      onAddAccount={handleAddAccount}
                      onEditAccount={handleEditAccount}
                      onDeleteAccount={handleDeleteAccount}
                    />
                  )}

                  {/* UTILITY: KALKULATOR INVESTASI & TARGET DANA PENSIUN */}
                  {activePage === 'calculator' && (
                    <RetirementInvestmentCalculator
                      settings={glassSettings}
                      currentInvestment={totalInvestment}
                      currentNetWorth={totalAset}
                      currentMonthlyExpense={totalPengeluaran}
                      currentMonthlySavings={Math.max(0, sisaSaldoIncome)}
                      onBack={() => setActivePage('portfolio')}
                    />
                  )}

                  {/* PAGE 6: JURNAL TRADING & INVESTASI (TAB INVESTING) */}
                  {activePage === 'investing' && (
                    <InvestingJournalPage
                      trades={investingTrades}
                      activeSummaries={investingActiveSummaries}
                      isDark={isDark}
                      sheetConnected={Boolean(user && !isDevMode && spreadsheetId && !spreadsheetId.startsWith('1x_SheetsID') && hasInvestingTab)}
                      spreadsheetTitle={spreadsheetTitle || 'INVESTMENT'}
                      tabTitle={investingTabTitle}
                      isSyncing={isInvestingSyncing}
                      onRefreshFromSheet={() => handleRefreshInvestingTrades(undefined, false)}
                      onAddTrade={handleAddInvestingTrade}
                      onEditTrade={handleEditInvestingTrade}
                      onDeleteTrade={handleDeleteInvestingTrade}
                      onCreateInvestingTab={handleCreateInvestingTab}
                      onOpenProjectManager={() => setIsProjectManagerOpen(true)}
                      currentSpreadsheetId={spreadsheetId}
                      onConnectSpreadsheet={handleConnectDirectSpreadsheet}
                      onAutoDiscoverProject={handleAutoDiscoverInvestmentSpreadsheet}
                      settings={glassSettings}
                    />
                  )}
                </div>

                {/* Compact Footer */}
                <footer className="pt-4 pb-4 border-t border-black/10 dark:border-white/10 text-center text-[11px] opacity-70 flex flex-col sm:flex-row items-center justify-between gap-2">
                  <p>© 2026 Kelvin Gautama • Financial Workbench</p>
                  <p className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    Google Sheets Connected • Auto-Refresh 30s ({lastAutoSyncTime})
                  </p>
                </footer>
              </main>
            </div>
          </div>

      {/* Glass Inspector Modal */}
      <GlassSettingsModal
        isOpen={isGlassModalOpen}
        onClose={() => setIsGlassModalOpen(false)}
        settings={glassSettings}
        onUpdateSettings={setGlassSettings}
        onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
      />

      {/* 3-in-1 Gemini API Key & Vercel Management Modal */}
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        settings={glassSettings}
      />

      {/* Unified 1-Page Monthly Report Modal (Single High-Impact PDF & Print) */}
      <UnifiedMonthlyReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        currentSheetName={sheetName}
        totalAset={totalAset}
        totalIncome={totalPemasukan}
        totalExpense={totalPengeluaran}
        sisaSaldoIncome={sisaSaldoIncome}
        cashStandbyDanaDarurat={cashStandbyDanaDarurat}
        totalInvestment={totalInvestment}
        transactions={transactions}
        budgets={budgets}
        accounts={accounts}
        assets={assets}
        history={history}
        emergencyFund={emergencyFund}
        settings={glassSettings}
      />

      {/* Smart Investment Analysis Modal */}
      <SmartAnalysisModal
        isOpen={isSmartAnalysisOpen}
        onClose={() => setIsSmartAnalysisOpen(false)}
        assets={assets}
        history={history}
        settings={glassSettings}
        cashStandby={cashStandbyDanaDarurat}
        currentSheetName={sheetName}
        transactions={transactions}
      />

      {/* Semi-Transparent Liquid Glass Popup Menu Container */}
      <GlassMenuPopup
        isOpen={isMenuPopupOpen}
        onClose={() => setIsMenuPopupOpen(false)}
        activePage={activePage}
        onSelectPage={setActivePage}
        settings={glassSettings}
        txCount={transactions.length}
        onOpenReport={() => setIsReportModalOpen(true)}
        onOpenInspector={() => setIsGlassModalOpen(true)}
        onOpenProjectManager={() => setIsProjectManagerOpen(true)}
        onOpenCalculator={() => setActivePage('calculator')}
        onSelectTheme={handleSelectTheme}
        isGoogleConnected={Boolean(user)}
        user={user}
        spreadsheetId={spreadsheetId}
        sheetName={sheetName}
        isSyncing={isSyncing}
        lastSynced={lastSynced}
        onLogin={handleGoogleLogin}
        onLogout={handleGoogleLogout}
        onUpdateSpreadsheetId={(id) => handleSaveProjectConfig(id, sheetName)}
        onUpdateSheetName={(name) => handleSaveProjectConfig(spreadsheetId, name)}
        onSyncNow={handleSyncFromSheets}
        onPushToSheet={handlePushAllToSheet}
        onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
      />

      {/* Google Sheets Project Sync Manager Modal */}
      <ProjectSyncManagerModal
        isOpen={isProjectManagerOpen}
        onClose={() => setIsProjectManagerOpen(false)}
        user={user}
        spreadsheetId={spreadsheetId}
        sheetName={sheetName}
        onSaveProjectConfig={handleSaveProjectConfig}
        onLogin={handleGoogleLogin}
        onSyncNow={handleSyncFromSheets}
        isSyncing={isSyncing}
        settings={glassSettings}
      />
    </motion.div>
  )}
</AnimatePresence>
  );
}
