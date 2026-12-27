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
  ActiveAssetSummary,
  SpendingBreakdownItem,
  PortfolioLogData
} from './types';
import { motion, AnimatePresence } from 'motion/react';
import {
  initAuth,
  googleSignIn,
  logout,
  getAccessToken,
  hasValidAccessToken,
  ensureGoogleWriteToken,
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
  resolveTransactionRowIndex,
  parseCurrencyToNumber,
  formatRupiah,
  getSpreadsheetSheetTitles,
  formatSheetRange,
  parseSheetGridData,
  extractDynamicAccountNames,
  fetchColumnCDropdownAccounts,
  normalizeAccountKey,
  syncRenameAccountInSheet,
  syncAddAccountToSheet,
  syncDeleteAccountFromSheet,
  syncAssetToSheet,
  deleteAssetFromSheet,
  syncBudgetToSheet,
  syncAddBudgetToSheet,
  syncDeleteBudgetFromSheet,
  reconcileBudgetMetrics,
  findSpreadsheetByName,
  listUserSpreadsheets,
  batchFetchAllMonthTabs,
  createNextMonthSheetTab,
  isOpeningOrCarryOverTransaction,
  isValidWalletName,
  savePersistedSheetLink,
  getPersistedSheetLink,
  fetchPortfolioLogFromSheet,
  savePortfolioLogClosingRow,
  SheetsApiError
} from './lib/sheetsApi';
import { parseMonthTab, isUtilitySheetTab, getMonthlyTabsSorted } from './lib/dateUtils';
import { triggerHaptic } from './lib/haptics';

// Components
import { LoginPage } from './components/LoginPage';
import { ActivePage } from './components/NavigationTabBar';
import { LiquidSidebar } from './components/LiquidSidebar';
import { LiquidHeader } from './components/LiquidHeader';
import { CashflowInputPage } from './components/CashflowInputPage';
import { AccountsPage } from './components/AccountsPage';
import { ExecutiveSummary } from './components/ExecutiveSummary';
import { AnnualSummaryPage } from './components/AnnualSummaryPage';
import { NewMonthModal } from './components/NewMonthModal';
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
  resolveInvestingTradeRowIndex,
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
  AlertCircle,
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
  const [isNewMonthModalOpen, setIsNewMonthModalOpen] = useState(false);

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
  const [hasWriteToken, setHasWriteToken] = useState<boolean>(() => hasValidAccessToken());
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
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Discard corrupted cache if it accidentally stored INVESTMENT journal rows (numeric akun like "10000000" or BUY/SELL)
          const hasCorruptedRows = parsed.some(
            (tx: any) =>
              !isValidWalletName(tx?.akun) ||
              String(tx?.bulan || '').toUpperCase() === 'BUY' ||
              String(tx?.bulan || '').toUpperCase() === 'SELL'
          );
          if (!hasCorruptedRows) return parsed;
          try {
            localStorage.removeItem(`kelvin_financial_txs_${active}`);
          } catch (e) {}
        }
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

  const [portfolioLog, setPortfolioLog] = useState<PortfolioLogData | null>(() => {
    const persisted = getPersistedUser();
    const savedLink = getPersistedSheetLink();
    if ((!persisted || persisted.isDevMode) && !savedLink.id) return null;
    try {
      const saved = localStorage.getItem('kelvin_financial_portfolio_log');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.history)) return parsed;
      }
    } catch (e) {}
    return null;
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
    const defaultAccounts = [
      'Bank BCA',
      'Seabank',
      'Blu BCA - Savings',
      'Investasi',
      'Allo Bank',
      'Jago-Transport',
      'Jago-Entertainment',
      'Blu BCA - Date',
      'Blu BCA - Social',
      'Cash'
    ];
    try {
      const saved = localStorage.getItem('kelvin_financial_accounts_list');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const sanitized = parsed.filter((a: unknown) => isValidWalletName(a));
          if (sanitized.length !== parsed.length) {
            try {
              if (sanitized.length > 0) {
                localStorage.setItem('kelvin_financial_accounts_list', JSON.stringify(sanitized));
              } else {
                localStorage.removeItem('kelvin_financial_accounts_list');
              }
            } catch (e) {}
          }
          if (sanitized.length > 0) return sanitized;
        }
      }
    } catch (e) {}
    return defaultAccounts;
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
        if (parsed && typeof parsed === 'object') {
          // Sanitize any corrupted summary entries that contain numeric wallet names from wrong-tab fallback
          const cleaned: Record<string, SheetSummary> = {};
          for (const [k, v] of Object.entries(parsed)) {
            if (!v || typeof v !== 'object') continue;
            const s = v as SheetSummary;
            const names = Array.isArray(s.accountNames) ? s.accountNames.filter((n) => isValidWalletName(n)) : undefined;
            cleaned[k] = {
              ...s,
              ...(names ? { accountNames: names } : {})
            };
          }
          return cleaned;
        }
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
  const [addPositionTrigger, setAddPositionTrigger] = useState<number>(0);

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
          setHasWriteToken(true);
        } else {
          setHasWriteToken(hasValidAccessToken());
        }
      },
      () => {
        setHasWriteToken(false);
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

           let activeTabToLoad = sheetName;
           if (!titles.includes(sheetName)) {
             const caseMatch = titles.find((t) => t.toLowerCase() === sheetName.toLowerCase());
             const currParsed = parseMonthTab(sheetName);
             const sortMatch = currParsed.isValidMonth
               ? titles.find((t) => {
                   if (isUtilitySheetTab(t)) return false;
                   const p = parseMonthTab(t);
                   return p.isValidMonth && p.sortKey === currParsed.sortKey;
                 })
               : undefined;
             const sortedMonthly = getMonthlyTabsSorted(titles);
             const latestMonthly = sortedMonthly.length > 0 ? sortedMonthly[sortedMonthly.length - 1].rawName : undefined;
             const target = caseMatch || sortMatch || latestMonthly || titles[0];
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

           // Batch fetch all detected month tabs and prune stale pre-rename/nonexistent tab summaries
           const batchData = await batchFetchAllMonthTabs(cleanId, titles, token);
           if (batchData && Object.keys(batchData).length > 0) {
             setSheetSummaries((prev) => {
               const updated: Record<string, SheetSummary> = {};
               Object.entries(batchData).forEach(([tabKey, parsed]) => {
                 if (parsed.summary) {
                   const existingDropdown =
                     prev[tabKey]?.dropdownAccounts ||
                     prev[tabKey.toUpperCase()]?.dropdownAccounts ||
                     prev[tabKey.toLowerCase()]?.dropdownAccounts;
                   const mergedSummary =
                     existingDropdown && !parsed.summary.dropdownAccounts
                       ? { ...parsed.summary, dropdownAccounts: existingDropdown }
                       : parsed.summary;
                   updated[tabKey] = mergedSummary;
                   updated[tabKey.toUpperCase()] = mergedSummary;
                   updated[tabKey.toLowerCase()] = mergedSummary;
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
             if (currentTabParsed && (currentTabParsed.transactions.length > 0 || currentTabParsed.summary?.hasRealActivity)) {
               setTransactions(currentTabParsed.transactions);
               const syncedAccs = extractDynamicAccountNames(
                 currentTabParsed.summary,
                 currentTabParsed.transactions
               );
               if (syncedAccs.length > 0) {
                 setCustomAccountsList(syncedAccs);
                 try {
                   localStorage.setItem('kelvin_financial_accounts_list', JSON.stringify(syncedAccs));
                 } catch (e) {}
               }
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

    // Dynamically sync mobile status bar & system navigation bar color to match the frosted glass header
    root.style.colorScheme = dark ? 'dark' : 'light';
    let metaColorScheme = document.querySelector('meta[name="color-scheme"]');
    if (!metaColorScheme) {
      metaColorScheme = document.createElement('meta');
      metaColorScheme.setAttribute('name', 'color-scheme');
      document.head.appendChild(metaColorScheme);
    }
    metaColorScheme.setAttribute('content', dark ? 'dark' : 'light');

    const themeColorValue =
      theme === 'dark' ? '#090d16' : theme === 'beige' ? '#f4efe6' : '#f8fafc';
    let metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (!metaThemeColor) {
      metaThemeColor = document.createElement('meta');
      metaThemeColor.setAttribute('name', 'theme-color');
      document.head.appendChild(metaThemeColor);
    }
    metaThemeColor.setAttribute('content', themeColorValue);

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
  // 1. Total Income (pure monthly income — excluding Saldo Awal / Saldo Bulan Lalu / Carry-Over rows)
  const totalPemasukan = useMemo(() => {
    if (isZeroState) return 0;
    return transactions
      .filter((t) => t.tipe === 'Income' && !isOpeningOrCarryOverTransaction(t))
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

  // 4. Dynamic Account Names & Balances (Always reads latest wallet names from Google Sheets)
  const effectiveAccountNames: string[] = useMemo(() => {
    if (isZeroState) return [];
    return extractDynamicAccountNames(activeSummary, transactions, customAccountsList);
  }, [isZeroState, activeSummary, transactions, customAccountsList]);

  const accounts: AccountBalance[] = useMemo(() => {
    if (isZeroState) {
      return [];
    }
    const accountNames = effectiveAccountNames;

    return accountNames.map((accName) => {
      const cleanAcc = normalizeAccountKey(accName);

      // 1. Exact & normalized lookup in activeSummary.accountBalances (zero cross-pocket collision)
      let sheetBalance: number | undefined = undefined;
      if (activeSummary?.accountBalances) {
        const balances = activeSummary.accountBalances;
        if (typeof balances[accName] === 'number') {
          sheetBalance = balances[accName];
        } else if (typeof balances[accName.toLowerCase()] === 'number') {
          sheetBalance = balances[accName.toLowerCase()];
        } else if (cleanAcc && typeof balances[cleanAcc] === 'number') {
          sheetBalance = balances[cleanAcc];
        } else if (cleanAcc) {
          for (const [k, v] of Object.entries(balances)) {
            if (typeof v === 'number' && normalizeAccountKey(k) === cleanAcc) {
              sheetBalance = v;
              break;
            }
          }
        }
      }

      // Check if sheet has precalculated spend percent for this wallet (Col J)
      let sheetSpendPct: number | undefined = undefined;
      if (activeSummary?.accountSpendPercents) {
        const pcts = activeSummary.accountSpendPercents;
        if (typeof pcts[accName] === 'number') {
          sheetSpendPct = pcts[accName];
        } else if (typeof pcts[accName.toLowerCase()] === 'number') {
          sheetSpendPct = pcts[accName.toLowerCase()];
        } else if (cleanAcc && typeof pcts[cleanAcc] === 'number') {
          sheetSpendPct = pcts[cleanAcc];
        } else if (cleanAcc) {
          for (const [k, v] of Object.entries(pcts)) {
            if (typeof v === 'number' && normalizeAccountKey(k) === cleanAcc) {
              sheetSpendPct = v;
              break;
            }
          }
        }
      }

      const matchesAccount = (txAkun: string) => {
        const cleanTx = normalizeAccountKey(txAkun);
        return cleanTx !== '' && cleanTx === cleanAcc;
      };

      const startingRow = transactions.find(
        (t) =>
          matchesAccount(t.akun) &&
          (t.tipe === 'Saldo Bulan Lalu' || t.kategori.toLowerCase().includes('saldo awal'))
      );
      const startingBalance = startingRow ? startingRow.jumlah : 0;

      if (sheetBalance !== undefined) {
        const totalSaldo = sheetBalance; // CAN BE NEGATIVE (e.g. BCA minus)
        const accExpenses = transactions
          .filter((t) => matchesAccount(t.akun) && t.tipe === 'Expense')
          .reduce((sum, t) => sum + t.jumlah, 0);
        const spendPercent =
          sheetSpendPct !== undefined
            ? sheetSpendPct
            : totalSaldo > 0 && accExpenses > 0
            ? Number(((accExpenses / (totalSaldo + accExpenses)) * 100).toFixed(1))
            : 0;
        return {
          nama: accName,
          saldoAwal: startingBalance,
          totalSaldo,
          spendBulanIniPercent: spendPercent
        };
      }

      // 2. Otherwise calculate dynamically from month transactions
      const accIncome = transactions
        .filter((t) => matchesAccount(t.akun) && t.tipe === 'Income')
        .reduce((sum, t) => sum + t.jumlah, 0);

      const accTransfersIn = transactions
        .filter((t) => matchesAccount(t.akun) && t.tipe === 'Transfer Masuk')
        .reduce((sum, t) => sum + t.jumlah, 0);

      const accTransfersOut = transactions
        .filter((t) => matchesAccount(t.akun) && t.tipe === 'Transfer Keluar')
        .reduce((sum, t) => sum + t.jumlah, 0);

      const accExpenses = transactions
        .filter((t) => matchesAccount(t.akun) && t.tipe === 'Expense')
        .reduce((sum, t) => sum + t.jumlah, 0);

      // Clean, deterministic balance: starting + inflows - outflows
      const totalSaldo = startingBalance + accIncome + accTransfersIn - accTransfersOut - accExpenses;

      const totalInflow = startingBalance + accIncome + accTransfersIn;
      const spendPercent =
        totalInflow > 0 && accExpenses > 0
          ? Number(((accExpenses / totalInflow) * 100).toFixed(1))
          : 0;

      return {
        nama: accName,
        saldoAwal: startingBalance,
        totalSaldo, // Preserve actual balance (including negative)
        spendBulanIniPercent: spendPercent
      };
    });
  }, [transactions, activeSummary, sheetName, user, effectiveAccountNames, isZeroState]);

  // 5. Emergency Fund Metrics (derived from active month summary H19:J21 or accounts)
  const emergencyFund: EmergencyFund = useMemo(() => {
    if (isZeroState) {
      return {
        current: 0,
        target: 0,
        kekurangan: 0,
        persentase: 0
      };
    }
    const efAcc =
      accounts.find((a) => a.nama.toLowerCase().includes('seabank')) ||
      accounts.find(
        (a) =>
          a.nama.toLowerCase().includes('blu bca - savings') ||
          a.nama.toLowerCase().includes('dana darurat')
      );
    const efSavings = efAcc ? Math.max(0, efAcc.totalSaldo) : 0;

    if (activeSummary?.emergencyFund && activeSummary.emergencyFund.current !== undefined) {
      const tgt = activeSummary.emergencyFund.target || 12000000;
      const rawKekurangan = activeSummary.emergencyFund.kekurangan;
      const rawAccountName = (activeSummary.emergencyFund.accountName || '').trim();
      const isPollutedByTargetLabel =
        /\d+\s*x\s*\d+/i.test(rawAccountName) || rawAccountName.toLowerCase().includes('juta');

      let curr = activeSummary.emergencyFund.current;
      // Repair previously cached state where "Target Dana Darurat (6x2Juta)" overwrote current = target
      if (
        (curr === tgt || isPollutedByTargetLabel) &&
        rawKekurangan !== undefined &&
        rawKekurangan !== 0
      ) {
        curr = Math.max(0, tgt - Math.abs(rawKekurangan));
      } else if (curr === tgt && isPollutedByTargetLabel && efSavings > 0 && efSavings < tgt) {
        curr = efSavings;
      }

      const kekurangan =
        rawKekurangan !== undefined && rawKekurangan !== 0
          ? rawKekurangan
          : curr - tgt;

      const rawPct = activeSummary.emergencyFund.persentase;
      const persentase =
        rawPct !== undefined && rawPct > 0 && !(rawPct >= 100 && curr < tgt)
          ? rawPct
          : tgt > 0
          ? Math.round((curr / tgt) * 100)
          : 0;

      const cleanAccountName =
        rawAccountName && !isPollutedByTargetLabel
          ? rawAccountName
          : efAcc?.nama || 'SEABANK';

      return {
        current: curr,
        target: tgt,
        kekurangan,
        persentase,
        accountName: cleanAccountName
      };
    }

    const target = 12000000;
    return {
      current: efSavings,
      target,
      kekurangan: efSavings - target,
      persentase: target > 0 ? Math.round((efSavings / target) * 100) : 0,
      accountName: efAcc?.nama || 'SEABANK'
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

  // Current investment portfolio value from active summary, PORTOFOLIO LOG, or account
  const totalInvestment = useMemo(() => {
    if (isZeroState) return 0;
    if (activeSummary?.totalInvestment && activeSummary.totalInvestment > 0) {
      return activeSummary.totalInvestment;
    }
    if (portfolioLog && portfolioLog.history.length > 0) {
      const activeParsed = parseMonthTab(sheetName, 2026);
      if (activeParsed.isValidMonth) {
        const exactLog = portfolioLog.history.find(
          (h) => (h.year || 2026) * 100 + (h.month || 99) === activeParsed.sortKey
        );
        if (exactLog && exactLog.totalNetWorth > 0) {
          return exactLog.totalNetWorth;
        }
      }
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
  }, [accounts, activeSummary, sheetName, portfolioLog, history, assets, isZeroState]);

  // Total Net Worth (Kekayaan Bersih): Sum of all accounts and investments, reacts directly to selected tab
  const totalAset = useMemo(() => {
    if (isZeroState) return 0;
    if (activeSummary?.totalAset !== undefined && activeSummary.totalAset !== 0) {
      return activeSummary.totalAset;
    }
    return cashStandbyDanaDarurat + totalInvestment;
  }, [activeSummary, cashStandbyDanaDarurat, totalInvestment, isZeroState]);

  const sisaSaldoIncome = totalPemasukan - totalPengeluaran;

  // Format active sheet name for header display (e.g. "Januari 2027" or "Desember 2026")
  const formattedSheetMonth = useMemo(() => {
    if (!sheetName) return 'September 2026';
    const parsed = parseMonthTab(sheetName);
    if (parsed.isValidMonth) return parsed.fullLabel;
    if (/\d{4}/.test(sheetName)) return sheetName;
    return `${sheetName} 2026`;
  }, [sheetName]);

  // Effective Investment History:
  // Primary Single Source of Truth = Master tab "PORTOFOLIO LOG" (Option A).
  // Falls back to legacy monthly-tab H31:S45 summaries only if PORTOFOLIO LOG does not exist yet.
  const effectiveHistory: InvestmentHistory[] = useMemo(() => {
    if (isZeroState) return [];

    if (portfolioLog && portfolioLog.history.length > 0) {
      return portfolioLog.history;
    }

    const selectedParsed = parseMonthTab(sheetName);
    const monthMap = new Map<number, InvestmentHistory & { _synthesized?: boolean }>();

    const resolveRecordYear = (recBulan: string, contextTabName?: string): number => {
      const direct = parseMonthTab(recBulan, 2026);
      if (direct.hasExplicitYear) return direct.year;
      if (contextTabName) {
        const ctx = parseMonthTab(contextTabName, 2026);
        if (ctx.isValidMonth && ctx.year > 2026 && direct.isValidMonth && direct.month <= ctx.month) {
          return ctx.year;
        }
      }
      return 2026;
    };

    const mergeRecord = (rec: InvestmentHistory, contextTabName?: string) => {
      const resolvedYear = resolveRecordYear(rec.bulan, contextTabName);
      const parsed = parseMonthTab(rec.bulan, resolvedYear);
      if (!parsed.isValidMonth) return;

      const sortKey = parsed.sortKey;
      const displayLabel = parsed.year !== 2026 ? parsed.fullLabel : parsed.monthLabel;
      const existing = monthMap.get(sortKey);
      const recHasBrokerDetail =
        (rec.pluang || 0) !== 0 ||
        (rec.valasBca || 0) !== 0 ||
        (rec.usdtBinance || 0) !== 0 ||
        (rec.stockbit || 0) !== 0 ||
        (rec.pluangDepositWd || 0) !== 0 ||
        (rec.valasBcaDepositWd || 0) !== 0 ||
        (rec.usdtBinanceDepositWd || 0) !== 0 ||
        (rec.stockbitDepositWd || 0) !== 0;

      if (!existing) {
        monthMap.set(sortKey, {
          ...rec,
          bulan: displayLabel
        });
        return;
      }

      const existingNet = Number(existing.totalNetWorth) || 0;
      const recNet = Number(rec.totalNetWorth) || 0;
      const existingHasBrokerDetail =
        (existing.pluang || 0) !== 0 ||
        (existing.valasBca || 0) !== 0 ||
        (existing.usdtBinance || 0) !== 0 ||
        (existing.stockbit || 0) !== 0 ||
        (existing.pluangDepositWd || 0) !== 0 ||
        (existing.valasBcaDepositWd || 0) !== 0 ||
        (existing.usdtBinanceDepositWd || 0) !== 0 ||
        (existing.stockbitDepositWd || 0) !== 0;

      if (recNet > 0 && (existingNet === 0 || recHasBrokerDetail || existing._synthesized)) {
        monthMap.set(sortKey, {
          ...rec,
          bulan: displayLabel,
          _synthesized: false
        });
      } else if (existingNet === 0 && recHasBrokerDetail && !existingHasBrokerDetail) {
        monthMap.set(sortKey, {
          ...rec,
          bulan: displayLabel,
          _synthesized: false
        });
      }
    };

    // 1. Seed from fallback history, then all cached sheetSummaries, then activeSummary
    if (Array.isArray(history)) {
      history.forEach((rec) => mergeRecord(rec));
    }
    for (const [tabKey, sum] of Object.entries(sheetSummaries)) {
      if (isUtilitySheetTab(tabKey)) continue;
      if (sum?.investmentHistory && Array.isArray(sum.investmentHistory)) {
        sum.investmentHistory.forEach((rec) => mergeRecord(rec, tabKey));
      }
    }
    if (activeSummary?.investmentHistory && Array.isArray(activeSummary.investmentHistory)) {
      activeSummary.investmentHistory.forEach((rec) => mergeRecord(rec, sheetName));
    }

    // 2. Reconcile with monthly tab summaries across all years (e.g. APRIL..DESEMBER 2026 + JANUARI 2027)
    const candidateTabs = Array.from(
      new Set([...(availableSheets || []), ...Object.keys(sheetSummaries || {}), sheetName])
    ).filter((t) => t && !isUtilitySheetTab(t));

    candidateTabs.forEach((tab) => {
      const parsed = parseMonthTab(tab);
      if (!parsed.isValidMonth) return;
      const sortKey = parsed.sortKey;
      const displayLabel = parsed.year !== 2026 ? parsed.fullLabel : parsed.monthLabel;

      const sum =
        sheetSummaries?.[tab] ||
        sheetSummaries?.[tab.toUpperCase()] ||
        sheetSummaries?.[tab.toLowerCase()];
      const isCurrentTab = selectedParsed.isValidMonth && sortKey === selectedParsed.sortKey;
      let tabInvest = 0;
      if (sum) {
        tabInvest =
          Number(sum.totalInvestment) ||
          Number(sum.accountBalances?.['Investasi']) ||
          Number(sum.accountBalances?.['investasi']) ||
          0;
      }
      if (tabInvest === 0 && isCurrentTab && totalInvestment > 0) {
        tabInvest = totalInvestment;
      }

      if (tabInvest > 0) {
        const existing = monthMap.get(sortKey);
        if (!existing) {
          if (!sum || sum.hasRealActivity !== false) {
            monthMap.set(sortKey, {
              bulan: displayLabel,
              pluang: 0,
              pluangDepositWd: 0,
              valasBca: 0,
              valasBcaDepositWd: 0,
              usdtBinance: 0,
              usdtBinanceDepositWd: 0,
              stockbit: 0,
              stockbitDepositWd: 0,
              totalNetWorth: tabInvest,
              netProfitMoM: 0,
              pnlPercent: 0,
              dca: 0,
              isClosed: !isCurrentTab,
              _synthesized: true
            });
          }
        } else if ((Number(existing.totalNetWorth) || 0) === 0) {
          monthMap.set(sortKey, {
            ...existing,
            totalNetWorth: tabInvest
          });
        }
      }
    });

    // 3. Sort chronologically across years (e.g. 202604..202612..202701) and resolve MoM metrics
    const sortedEntries = Array.from(monthMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([sortKey, item]) => ({ sortKey, item }));

    let runningPrevNetWorth = 0;
    const reconciledList: Array<{ sortKey: number; record: InvestmentHistory }> = sortedEntries.map(
      ({ sortKey, item }) => {
        let netWorth = Number(item.totalNetWorth) || 0;
        const dca = Number(item.dca) || 0;
        if (netWorth === 0 && runningPrevNetWorth > 0) {
          netWorth = runningPrevNetWorth + dca;
        }
        let netProfitMoM = Number(item.netProfitMoM) || 0;
        let pnlPercent = Number(item.pnlPercent) || 0;
        if (item._synthesized && runningPrevNetWorth > 0 && netProfitMoM === 0 && item.isClosed) {
          netProfitMoM = netWorth - runningPrevNetWorth - dca;
          pnlPercent = Number(((netProfitMoM / runningPrevNetWorth) * 100).toFixed(2));
        }
        if (netWorth > 0) {
          runningPrevNetWorth = netWorth;
        }
        const { _synthesized, ...cleanRecord } = item;
        return {
          sortKey,
          record: {
            ...cleanRecord,
            totalNetWorth: netWorth,
            netProfitMoM,
            pnlPercent
          }
        };
      }
    );

    // 4. Slice chronologically up to the currently selected month tab (e.g. JANUARI 2027 -> April 2026..Januari 2027)
    if (selectedParsed.isValidMonth) {
      const upToSelected = reconciledList
        .filter((entry) => entry.sortKey <= selectedParsed.sortKey)
        .map((entry) => entry.record);
      if (upToSelected.length > 0) {
        return upToSelected;
      }
    }

    return reconciledList.map((entry) => entry.record);
  }, [portfolioLog, activeSummary, sheetSummaries, availableSheets, sheetName, totalInvestment, history, isZeroState]);

  // Pure Organic Investment Realized Profit 2026 (Synchronized with effectiveHistory up to the active selected tab)
  const totalProfit2026 = useMemo(() => {
    if (isZeroState) return 0;
    const closedMonthsProfit = effectiveHistory
      .filter((h) => !h.bulan.toLowerCase().includes('est') && h.netProfitMoM !== undefined)
      .reduce((sum, h) => sum + (h.netProfitMoM || 0), 0);
    if (closedMonthsProfit !== 0) {
      return closedMonthsProfit;
    }
    if (activeSummary?.totalProfit2026 !== undefined && activeSummary.totalProfit2026 !== 0) {
      return activeSummary.totalProfit2026;
    }
    return 0;
  }, [activeSummary, effectiveHistory, isZeroState]);

  // Jenis Spending & Sumber Wallet Breakdown (100% identical to Google Sheet table L7:O12)
  const spendingBreakdown: SpendingBreakdownItem[] = useMemo(() => {
    if (isZeroState) return [];
    if (activeSummary?.spendingBreakdown && activeSummary.spendingBreakdown.length > 0) {
      return activeSummary.spendingBreakdown;
    }
    // Dynamic fallback matching L7:O12 structure from active month transactions
    const totalOut = transactions
      .filter((t) => t.tipe === 'Expense')
      .reduce((s, t) => s + t.jumlah, 0);
    const findWalletByHint = (keywords: string[], fallback: string) => {
      for (const kw of keywords) {
        const hit = effectiveAccountNames.find((a) => a.toLowerCase().includes(kw));
        if (hit) return hit;
      }
      return effectiveAccountNames[0] || fallback;
    };
    const definitions: Array<{ jenis: string; match: (cat: string) => boolean; defaultWallet: string }> = [
      {
        jenis: 'Uang Bulanan',
        match: (c) => c === 'uang bulanan' || c.includes('uang bulanan') || c.includes('belanja'),
        defaultWallet: findWalletByHint(['bank bca', 'bca'], 'Bank BCA')
      },
      {
        jenis: 'Jajan',
        match: (c) => c === 'jajan' || c.includes('jajan') || c.includes('makan'),
        defaultWallet: findWalletByHint(['jajan', 'bank bca', 'bca'], 'Bank BCA')
      },
      {
        jenis: 'Transport',
        match: (c) => c.includes('transport') || c.includes('bensin'),
        defaultWallet: findWalletByHint(['transport', 'jago'], 'Jago-Transport')
      },
      {
        jenis: 'Listrik',
        match: (c) => c.includes('listrik'),
        defaultWallet: findWalletByHint(['listrik', 'pln', 'jago'], 'Bank BCA')
      },
      {
        jenis: 'Entertainment',
        match: (c) => c.includes('entertainment') || c.includes('hiburan'),
        defaultWallet: findWalletByHint(['entertainment', 'hiburan', 'jago'], 'Jago-Entertainment')
      }
    ];
    return definitions.map((def) => {
      const matchedTxs = transactions.filter(
        (t) => t.tipe === 'Expense' && def.match((t.kategori || '').toLowerCase())
      );
      const spend = matchedTxs.reduce((s, t) => s + t.jumlah, 0);
      const wallet = matchedTxs[0]?.akun || def.defaultWallet;
      const pct = totalOut > 0 ? Number(((spend / totalOut) * 100).toFixed(2)) : 0;
      return {
        jenis: def.jenis,
        totalSpend: spend,
        persentaseKas: pct,
        sumberWallet: wallet
      };
    });
  }, [activeSummary, transactions, isZeroState, effectiveAccountNames]);

  const activeTransactions = useMemo(() => (isZeroState ? [] : transactions), [isZeroState, transactions]);
  const activeAssets = useMemo(() => (isZeroState ? [] : assets), [isZeroState, assets]);
  const activeHistory = useMemo(() => (isZeroState ? [] : effectiveHistory), [isZeroState, effectiveHistory]);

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
        setHasWriteToken(Boolean(res.accessToken));
        setSyncNotice(`Tersambung sebagai ${res.user.email} dengan akses tulis Google Sheets.`);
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
    setHasWriteToken(false);
    setTransactions([]);
    setSheetSummaries({});
    setAssets([]);
    setHistory([]);
    setPortfolioLog(null);
    try {
      localStorage.removeItem('kelvin_financial_portfolio_log');
    } catch (e) {}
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
        // Fetch A1:T500 + Column C dropdown Data Validation in parallel
        const safeRange = formatSheetRange(cleanTarget, 'A1:T500');
        const [rows, dropdownAccounts] = await Promise.all([
          fetchSheetValues(cleanId, safeRange, token),
          fetchColumnCDropdownAccounts(cleanId, cleanTarget, token)
        ]);
        if (rows && rows.length > 0) {
          const { transactions: parsedRows, summary } = parseSheetGridData(rows, cleanTarget);
          if (parsedRows.length === 0 && !summary.hasRealActivity) {
            // Likely a stale/renamed tab name; discover fresh remote tab names instead of wiping state
            await handleRefreshSpreadsheetTabs(cleanId);
            return;
          }
          if (dropdownAccounts.length > 0) {
            summary.dropdownAccounts = dropdownAccounts;
          }

          setTransactions(parsedRows);
          markSyncedNow();
          try {
            localStorage.setItem(`kelvin_financial_txs_${cleanTarget}`, JSON.stringify(parsedRows));
          } catch (e) {}

          const syncedAccounts = extractDynamicAccountNames(summary, parsedRows);
          if (syncedAccounts.length > 0) {
            setCustomAccountsList(syncedAccounts);
            try {
              localStorage.setItem('kelvin_financial_accounts_list', JSON.stringify(syncedAccounts));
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
        } else {
          // Tab name may have been renamed in Google Sheets (e.g. AGUSTUS -> AGUSTUS 2026); rediscover real tabs
          await handleRefreshSpreadsheetTabs(cleanId);
          return;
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

  // --- MASTER PORTOFOLIO LOG SYNC & FORMULA-SAFE CLOSING SAVE ---
  const handleRefreshPortfolioLog = useCallback(
    async (customSpreadsheetId?: string, knownTitles?: string[]) => {
      const targetId = customSpreadsheetId || spreadsheetId;
      const cleanId = extractSpreadsheetId(targetId);
      if (!cleanId || cleanId.startsWith('1x_SheetsID')) return null;
      const token = await getAccessToken();
      try {
        const logData = await fetchPortfolioLogFromSheet(
          cleanId,
          token,
          knownTitles || availableSheets
        );
        if (logData) {
          setPortfolioLog(logData);
          if (logData.history.length > 0) {
            setHistory(logData.history);
          }
          try {
            localStorage.setItem('kelvin_financial_portfolio_log', JSON.stringify(logData));
          } catch (e) {}
          return logData;
        }
      } catch (err) {
        console.warn('Sync tab PORTOFOLIO LOG skipped:', err);
      }
      return null;
    },
    [spreadsheetId, availableSheets]
  );

  const handleSavePortfolioClosing = useCallback(
    async (payload: {
      sheetRow: number | null;
      monthLabel: string;
      year: number;
      pluang: number;
      pluangDepositWd: number;
      valasBca: number;
      valasBcaDepositWd: number;
      usdtBinance: number;
      usdtBinanceDepositWd: number;
      stockbit: number;
      stockbitDepositWd: number;
    }) => {
      const cleanId = extractSpreadsheetId(spreadsheetId);
      if (!cleanId || cleanId.startsWith('1x_SheetsID')) {
        throw new Error('Google Sheet belum terhubung.');
      }

      const tokenResult = await ensureGoogleWriteToken();
      const token = tokenResult?.accessToken;
      if (!token) {
        throw new Error('Izin tulis Google Sheets (OAuth) diperlukan untuk menyimpan closing ke PORTOFOLIO LOG.');
      }
      setHasWriteToken(true);

      const targetTab = portfolioLog?.tabName || 'PORTOFOLIO LOG';
      await savePortfolioLogClosingRow(cleanId, targetTab, payload.sheetRow, payload, token);

      // Re-fetch PORTOFOLIO LOG immediately so Google Sheet's auto-calculated K, L, M & O2:Q4 formulas update in UI
      await handleRefreshPortfolioLog(cleanId);
      markSyncedNow();
      setSyncNotice(`Closing ${payload.monthLabel} ${payload.year} berhasil disimpan ke ${targetTab}.`);
    },
    [spreadsheetId, portfolioLog, handleRefreshPortfolioLog, markSyncedNow]
  );

  // Direct connect to a specific spreadsheet ID or URL (Persists in localStorage & cookies, no Google Login required)
  const handleConnectDirectSpreadsheet = useCallback(async (idOrUrl: string, title: string = 'INVESTMENT') => {
    const cleanId = extractSpreadsheetId(idOrUrl);
    if (!cleanId) {
      setSyncNotice('Gagal: Masukkan ID atau link Google Spreadsheet yang valid.');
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

  // --- Centralized Sheet-First Write Executor with Auto OAuth & 401 Retry ---
  const resolveTargetSheetTab = useCallback(
    (requestedMonth?: string): string => {
      const cleanReq = (requestedMonth || '').trim();
      if (!cleanReq) return sheetName;
      const exact = availableSheets.find((t) => t.toLowerCase() === cleanReq.toLowerCase());
      return exact || sheetName;
    },
    [availableSheets, sheetName]
  );

  const executeSheetWrite = useCallback(
    async <T,>(operation: (token: string, cleanId: string) => Promise<T>): Promise<T> => {
      if (isDevMode) {
        throw new Error(
          'Mode Developer (0000) hanya untuk pratinjau. Keluar dari Dev Mode dan hubungkan Google Sheet Anda untuk menyimpan data.'
        );
      }
      const cleanId = extractSpreadsheetId(spreadsheetId);
      if (!cleanId || cleanId.startsWith('1x_SheetsID')) {
        throw new Error(
          'Google Spreadsheet belum terhubung. Buka menu Link Sheet terlebih dahulu untuk menautkan spreadsheet Anda.'
        );
      }

      const authResult = await ensureGoogleWriteToken(false);
      if (authResult.user) {
        const loggedUser: PersistedUser = {
          uid: authResult.user.uid,
          email: authResult.user.email,
          displayName: authResult.user.displayName,
          photoURL: authResult.user.photoURL,
          isDevMode: false
        };
        setUser(loggedUser);
        savePersistedUser(loggedUser);
      }
      setHasWriteToken(true);

      try {
        return await operation(authResult.accessToken, cleanId);
      } catch (err: any) {
        if (err instanceof SheetsApiError && err.isAuthError) {
          setHasWriteToken(false);
          const retryAuth = await ensureGoogleWriteToken(true);
          if (retryAuth.user) {
            const loggedUser: PersistedUser = {
              uid: retryAuth.user.uid,
              email: retryAuth.user.email,
              displayName: retryAuth.user.displayName,
              photoURL: retryAuth.user.photoURL,
              isDevMode: false
            };
            setUser(loggedUser);
            savePersistedUser(loggedUser);
          }
          setHasWriteToken(true);
          return await operation(retryAuth.accessToken, cleanId);
        }
        throw err;
      }
    },
    [isDevMode, spreadsheetId]
  );

  const handleCreateNewMonth = async (params: {
    sourceTab: string;
    newTabTitle: string;
    monthLabel: string;
    cleanTransactions: boolean;
  }) => {
    const { createdTitle } = await executeSheetWrite((token, cleanId) =>
      createNextMonthSheetTab(
        cleanId,
        params.sourceTab,
        params.newTabTitle,
        params.monthLabel,
        token,
        {
          cleanTransactions: params.cleanTransactions,
          carryOverAccounts: accounts
        }
      )
    );

    const token = await getAccessToken();
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (cleanId && !cleanId.startsWith('1x_SheetsID')) {
      try {
        const titles = await getSpreadsheetSheetTitles(cleanId, token);
        if (titles && titles.length > 0) {
          setAvailableSheets(titles);
          try {
            localStorage.setItem('kelvin_financial_available_sheets', JSON.stringify(titles));
          } catch (e) {}
        } else {
          setAvailableSheets((prev) => Array.from(new Set([...prev, createdTitle])));
        }
      } catch {
        setAvailableSheets((prev) => Array.from(new Set([...prev, createdTitle])));
      }
    } else {
      setAvailableSheets((prev) => Array.from(new Set([...prev, createdTitle])));
    }

    setSyncNotice(
      params.cleanTransactions
        ? `Tab "${createdTitle}" berhasil dibuat dengan saldo carry-over otomatis.`
        : `Tab "${createdTitle}" berhasil diduplikasi dari "${params.sourceTab}".`
    );
    triggerHaptic('success');
    await handleSelectMonth(createdTitle);
    setActivePage('summary');
  };

  const handleAddInvestingTrade = async (trade: TradeRecord) => {
    try {
      const { res, cleanId } = await executeSheetWrite(async (token, id) => {
        const appendRes = await appendInvestingTrade(id, investingTabTitle, trade, token);
        return { res: appendRes, cleanId: id };
      });

      const savedTrade: TradeRecord = {
        ...trade,
        rowIndex: res.rowIndex || trade.rowIndex
      };

      setInvestingTrades((prev) => {
        const next = [savedTrade, ...prev];
        try {
          localStorage.setItem('kelvin_financial_investing_trades', JSON.stringify(next));
        } catch (e) {}
        return next;
      });
      markSyncedNow();
      setSyncNotice(`Trade ${savedTrade.asset} berhasil disimpan ke Google Sheet tab ${investingTabTitle}.`);
      triggerHaptic('success');
      await handleRefreshInvestingTrades(cleanId, true);
    } catch (e: any) {
      console.error('Failed to append trade to sheet:', e);
      setSyncNotice(`Gagal menyimpan trade ke Google Sheet: ${e?.message || 'Periksa koneksi & izin Editor.'}`);
      throw e;
    }
  };

  const handleEditInvestingTrade = async (trade: TradeRecord) => {
    try {
      const previousTrade = investingTrades.find((t) => t.id === trade.id) || trade;
      const { resolvedRow, cleanId } = await executeSheetWrite(async (token, id) => {
        const rowIdx = await resolveInvestingTradeRowIndex(id, investingTabTitle, previousTrade, token);
        if (!rowIdx) {
          throw new Error(`Baris trade ${trade.asset} tidak ditemukan di tab ${investingTabTitle}. Silakan Refresh.`);
        }
        await updateInvestingTrade(id, investingTabTitle, rowIdx, trade, token);
        return { resolvedRow: rowIdx, cleanId: id };
      });

      setInvestingTrades((prev) => {
        const next = prev.map((t) => (t.id === trade.id ? { ...trade, rowIndex: resolvedRow } : t));
        try {
          localStorage.setItem('kelvin_financial_investing_trades', JSON.stringify(next));
        } catch (e) {}
        return next;
      });
      markSyncedNow();
      setSyncNotice(`Trade ${trade.asset} (baris ${resolvedRow}) berhasil diperbarui di Google Sheet.`);
      triggerHaptic('success');
      await handleRefreshInvestingTrades(cleanId, true);
    } catch (e: any) {
      console.error('Failed to update trade in sheet:', e);
      setSyncNotice(`Gagal memperbarui trade di Google Sheet: ${e?.message || 'Periksa izin Editor.'}`);
      throw e;
    }
  };

  const handleDeleteInvestingTrade = async (trade: TradeRecord) => {
    try {
      const { resolvedRow, cleanId } = await executeSheetWrite(async (token, id) => {
        const rowIdx = await resolveInvestingTradeRowIndex(id, investingTabTitle, trade, token);
        if (!rowIdx) {
          throw new Error(`Baris trade ${trade.asset} tidak ditemukan di tab ${investingTabTitle}. Silakan Refresh.`);
        }
        await deleteInvestingTrade(id, investingTabTitle, rowIdx, investingSheetId, token);
        return { resolvedRow: rowIdx, cleanId: id };
      });

      setInvestingTrades((prev) => {
        const next = prev.filter((t) => t.id !== trade.id);
        try {
          localStorage.setItem('kelvin_financial_investing_trades', JSON.stringify(next));
        } catch (e) {}
        return next;
      });
      markSyncedNow();
      setSyncNotice(`Trade ${trade.asset} (baris ${resolvedRow}) berhasil dihapus dari Google Sheet.`);
      triggerHaptic('warning');
      await handleRefreshInvestingTrades(cleanId, true);
    } catch (e: any) {
      console.error('Failed to delete trade in sheet:', e);
      setSyncNotice(`Gagal menghapus trade di Google Sheet: ${e?.message || 'Periksa izin Editor.'}`);
      throw e;
    }
  };

  const handleCreateInvestingTab = async () => {
    try {
      setIsInvestingSyncing(true);
      const { tabInfo, cleanId } = await executeSheetWrite(async (token, id) => {
        const info = await ensureInvestingTabExists(id, token, investingTabTitle || 'INVESTMENT');
        for (const t of investingTrades) {
          await appendInvestingTrade(id, info.title, t, token);
        }
        return { tabInfo: info, cleanId: id };
      });
      setInvestingTabTitle(tabInfo.title);
      setInvestingSheetId(tabInfo.sheetId);
      setHasInvestingTab(true);
      setSyncNotice(`Tab ${tabInfo.title} berhasil dibuat & tersingkron di Google Sheet.`);
      await handleRefreshInvestingTrades(cleanId, false);
    } catch (e: any) {
      console.error('Failed to create investing tab:', e);
      setSyncNotice(`Gagal membuat tab investasi di Google Sheet: ${e?.message || 'Periksa izin Editor.'}`);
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

    // Initial load of investing trades & master PORTOFOLIO LOG
    handleRefreshInvestingTrades(cleanId, true);
    handleRefreshPortfolioLog(cleanId);

    const runSilentBackgroundRefresh = async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      try {
        const token = await getAccessToken();
        // 1. Refresh Investing Journal Tab & Master PORTOFOLIO LOG silently
        await Promise.all([
          handleRefreshInvestingTrades(cleanId, true),
          handleRefreshPortfolioLog(cleanId)
        ]);

        // 2. Refresh Active Monthly Sheet silently (including Column C dropdown validation)
        if (sheetName && !sheetName.toUpperCase().includes('INVEST')) {
          const safeRange = formatSheetRange(sheetName, 'A1:T500');
          const [rows, dropdownAccounts] = await Promise.all([
            fetchSheetValues(cleanId, safeRange, token),
            fetchColumnCDropdownAccounts(cleanId, sheetName, token)
          ]);
          if (rows && rows.length > 0) {
            const { transactions: parsedRows, summary } = parseSheetGridData(rows, sheetName);
            if (dropdownAccounts.length > 0) {
              summary.dropdownAccounts = dropdownAccounts;
            }
            setTransactions(parsedRows);
            try {
              localStorage.setItem(`kelvin_financial_txs_${sheetName}`, JSON.stringify(parsedRows));
            } catch (e) {}

            const syncedAccounts = extractDynamicAccountNames(summary, parsedRows);
            if (syncedAccounts.length > 0) {
              setCustomAccountsList(syncedAccounts);
              try {
                localStorage.setItem('kelvin_financial_accounts_list', JSON.stringify(syncedAccounts));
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

    // Immediate silent sync on mount/tab change so manual Google Sheet edits reflect right away
    runSilentBackgroundRefresh();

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
    let resolvedSheetName = overrideSheet || sheetName;
    const cleanId = extractSpreadsheetId(activeSpreadsheetId);
    if (!cleanId || cleanId.startsWith('1x_SheetsID')) {
      setIsProjectManagerOpen(true);
      return;
    }

    const token = await getAccessToken();

    try {
      setIsSyncing(true);

      // 1. Fetch remote tab sheet titles to eliminate stale tabs, follow renamed tabs (e.g. DESEMBER -> DESEMBER 2026), and show all real ones!
      try {
        const remoteTitles = await getSpreadsheetSheetTitles(cleanId, token);
        if (remoteTitles && remoteTitles.length > 0) {
          setAvailableSheets(remoteTitles);
          try {
            localStorage.setItem('kelvin_financial_available_sheets', JSON.stringify(remoteTitles));
          } catch (e) {}

           if (!remoteTitles.includes(resolvedSheetName)) {
             const caseMatch = remoteTitles.find(
               (t) => t.toLowerCase() === resolvedSheetName.toLowerCase()
             );
             const currParsed = parseMonthTab(resolvedSheetName);
             const sortMatch = currParsed.isValidMonth
               ? remoteTitles.find((t) => {
                   if (isUtilitySheetTab(t)) return false;
                   const p = parseMonthTab(t);
                   return p.isValidMonth && p.sortKey === currParsed.sortKey;
                 })
               : undefined;
             const sortedMonthly = getMonthlyTabsSorted(remoteTitles);
             const latestMonthly =
               sortedMonthly.length > 0 ? sortedMonthly[sortedMonthly.length - 1].rawName : undefined;
             const targetTab = caseMatch || sortMatch || latestMonthly || remoteTitles[0];
             if (targetTab) {
               resolvedSheetName = targetTab;
               setSheetName(targetTab);
               try {
                 localStorage.setItem('kelvin_financial_sheet_name', targetTab);
               } catch (e) {}
             }
           }

           // Batch fetch all detected month tabs and prune stale pre-rename/ghost summaries cleanly
           batchFetchAllMonthTabs(cleanId, remoteTitles, token)
             .then((batchData) => {
               if (batchData && Object.keys(batchData).length > 0) {
                 setSheetSummaries((prev) => {
                   const updated: Record<string, SheetSummary> = {};
                   Object.entries(batchData).forEach(([tabKey, parsed]) => {
                     if (parsed.summary) {
                       const existingDropdown =
                         prev[tabKey]?.dropdownAccounts ||
                         prev[tabKey.toUpperCase()]?.dropdownAccounts ||
                         prev[tabKey.toLowerCase()]?.dropdownAccounts;
                       const mergedSummary =
                         existingDropdown && !parsed.summary.dropdownAccounts
                           ? { ...parsed.summary, dropdownAccounts: existingDropdown }
                           : parsed.summary;
                       updated[tabKey] = mergedSummary;
                       updated[tabKey.toUpperCase()] = mergedSummary;
                       updated[tabKey.toLowerCase()] = mergedSummary;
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

      // 2. Fetch grid data A1:T500 + Column C dropdown Data Validation in parallel
      const safeRange = formatSheetRange(resolvedSheetName, 'A1:T500');
      const [rows, dropdownAccounts] = await Promise.all([
        fetchSheetValues(cleanId, safeRange, token),
        fetchColumnCDropdownAccounts(cleanId, resolvedSheetName, token)
      ]);
      if (rows && rows.length > 0) {
        const { transactions: parsedRows, summary } = parseSheetGridData(rows, resolvedSheetName);
        if (dropdownAccounts.length > 0) {
          summary.dropdownAccounts = dropdownAccounts;
        }

        setTransactions(parsedRows);
        markSyncedNow();
        try {
          localStorage.setItem(`kelvin_financial_txs_${resolvedSheetName}`, JSON.stringify(parsedRows));
        } catch (e) {}

        const syncedAccounts = extractDynamicAccountNames(summary, parsedRows);
        if (syncedAccounts.length > 0) {
          setCustomAccountsList(syncedAccounts);
          try {
            localStorage.setItem('kelvin_financial_accounts_list', JSON.stringify(syncedAccounts));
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
              [resolvedSheetName]: summary,
              [resolvedSheetName.toUpperCase()]: summary,
              [resolvedSheetName.toLowerCase()]: summary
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

        // Also refresh tab INVESTING and master PORTOFOLIO LOG to ensure real-time consistency across the whole project
        handleRefreshInvestingTrades(cleanId, true).catch((e) => console.warn('Sync tab investing error:', e));
        handleRefreshPortfolioLog(cleanId).catch((e) => console.warn('Sync tab PORTOFOLIO LOG error:', e));
        markSyncedNow();
      }
    } catch (err: any) {
      console.error('Sync error:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePushAllToSheet = async () => {
    const newest = transactions[0];
    if (!newest) {
      setSyncNotice('Tidak ada transaksi untuk dikirim ke Google Sheets.');
      return;
    }

    try {
      setIsSyncing(true);
      await executeSheetWrite((token, cleanId) =>
        appendRowToSheet(cleanId, sheetName, newest, token)
      );
      markSyncedNow();
      setSyncNotice(`Transaksi terbaru berhasil ditambahkan ke Google Sheets tab ${sheetName}!`);
      await handleSyncFromSheets();
    } catch (err: any) {
      console.error('Push error:', err);
      setSyncNotice(`Gagal mengirim data ke Google Sheet: ${err?.message || 'Periksa izin akun Google Anda.'}`);
    } finally {
      setIsSyncing(false);
    }
  };

  // --- Add Transaction (Strict Sheet-First: zero phantom local-only writes) ---
  const handleAddTransaction = async (newTx: Omit<Transaction, 'id'>, _autoSync: boolean = true) => {
    const targetTab = resolveTargetSheetTab(newTx.bulan);
    const payloadTx: Omit<Transaction, 'id'> = {
      ...newTx,
      bulan: newTx.bulan || targetTab
    };

    try {
      const appendRes = await executeSheetWrite((token, cleanId) =>
        appendRowToSheet(cleanId, targetTab, payloadTx, token)
      );

      const createdTx: Transaction = {
        ...payloadTx,
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        rowIndex: appendRes?.rowIndex
      };

      if (targetTab.toLowerCase() === sheetName.toLowerCase()) {
        setTransactions((prev) => {
          const maxRow = prev.reduce(
            (max, item, idx) => Math.max(max, typeof item.rowIndex === 'number' ? item.rowIndex : idx + 2),
            1
          );
          const txWithRow: Transaction = {
            ...createdTx,
            rowIndex:
              createdTx.rowIndex && createdTx.rowIndex > maxRow
                ? createdTx.rowIndex
                : maxRow + 1
          };
          const next = [...prev, txWithRow];
          try {
            localStorage.setItem(`kelvin_financial_txs_${sheetName}`, JSON.stringify(next));
          } catch (e) {}
          return next;
        });
      }

      markSyncedNow();
      setSyncNotice(
        `Transaksi ${formatRupiah(createdTx.jumlah)} [${createdTx.kategori}] tersimpan & tersingkron ke Google Sheet tab ${targetTab}${appendRes?.rowIndex ? ` (baris #${appendRes.rowIndex})` : ''}.`
      );

      // Re-pull active tab so Google Sheet formula summaries (saldo rekening, budget, total aset) stay 100% synced
      if (targetTab.toLowerCase() === sheetName.toLowerCase()) {
        await handleSyncFromSheets(undefined, targetTab);
      }
    } catch (e: any) {
      console.error('Google sheets append error:', e);
      setSyncNotice(`Gagal simpan ke Google Sheet: ${e?.message || 'Pastikan akun Google memiliki izin Editor.'}`);
      throw e;
    }
  };

  // --- Edit Transaction (Strict Sheet-First with exact row resolution) ---
  const handleEditTransaction = async (updatedTx: Transaction) => {
    const previousTx = transactions.find((t) => t.id === updatedTx.id) || updatedTx;
    const targetTab = resolveTargetSheetTab(previousTx.bulan || sheetName);

    try {
      const exactRowIndex = await executeSheetWrite(async (token, cleanId) => {
        const resolvedRow = await resolveTransactionRowIndex(cleanId, targetTab, previousTx, token);
        await updateRowInSheet(cleanId, targetTab, resolvedRow, { ...updatedTx, rowIndex: resolvedRow }, token);
        return resolvedRow;
      });

      const finalTx: Transaction = { ...updatedTx, rowIndex: exactRowIndex };
      setTransactions((prev) => {
        const next = prev.map((t) => (t.id === updatedTx.id ? finalTx : t));
        try {
          localStorage.setItem(`kelvin_financial_txs_${sheetName}`, JSON.stringify(next));
        } catch (e) {}
        return next;
      });

      markSyncedNow();
      setSyncNotice(`Baris #${exactRowIndex} di Google Sheet tab ${targetTab} berhasil diperbarui.`);
      await handleSyncFromSheets(undefined, targetTab);
    } catch (e: any) {
      console.error('Failed to update remote row:', e);
      setSyncNotice(`Gagal memperbarui mutasi di Google Sheet: ${e?.message || 'Periksa izin Editor.'}`);
      throw e;
    }
  };

  // --- Delete Transaction (Strict Sheet-First with exact row resolution) ---
  const handleDeleteTransaction = async (id: string) => {
    const target = transactions.find((t) => t.id === id);
    if (!target) return;
    const targetTab = resolveTargetSheetTab(target.bulan || sheetName);

    try {
      const exactRowIndex = await executeSheetWrite(async (token, cleanId) => {
        const resolvedRow = await resolveTransactionRowIndex(cleanId, targetTab, target, token);
        await clearRowInSheet(cleanId, targetTab, resolvedRow, token);
        return resolvedRow;
      });

      setTransactions((prev) => {
        const next = prev.filter((t) => t.id !== id);
        try {
          localStorage.setItem(`kelvin_financial_txs_${sheetName}`, JSON.stringify(next));
        } catch (e) {}
        return next;
      });

      markSyncedNow();
      setSyncNotice(`Baris #${exactRowIndex} di Google Sheet tab ${targetTab} berhasil dihapus.`);
      await handleSyncFromSheets(undefined, targetTab);
    } catch (e: any) {
      console.error('Failed to clear remote row:', e);
      setSyncNotice(`Gagal menghapus mutasi di Google Sheet: ${e?.message || 'Periksa izin Editor.'}`);
      throw e;
    }
  };

  // --- Budget CRUD Handlers (Strict Sheet-First) ---
  const handleAddBudget = async (newBudget: BudgetCategory) => {
    try {
      const res = await executeSheetWrite((token, cleanId) =>
        syncAddBudgetToSheet(cleanId, sheetName, newBudget, token)
      );

      const syncedBudget: BudgetCategory = {
        ...newBudget,
        sheetCell: res.cell,
        sheetRow: res.row
      };

      setCustomBudgets((prev) => {
        const next = [...prev, syncedBudget];
        try {
          localStorage.setItem('kelvin_financial_custom_budgets', JSON.stringify(next));
        } catch (e) {}
        return next;
      });

      markSyncedNow();
      setSyncNotice(`Pos budget "${newBudget.nama}" berhasil ditambahkan & tersingkron ke Google Sheet tab ${sheetName} (${res.cell || 'OK'}).`);
      await handleSyncFromSheets();
    } catch (err: any) {
      console.error('Add budget sync error:', err);
      setSyncNotice(`Gagal menambah pos budget ke Google Sheet: ${err?.message || 'Periksa izin Editor.'}`);
      throw err;
    }
  };

  const handleEditBudget = async (id: string, updated: Partial<BudgetCategory>) => {
    const existing = customBudgets.find((b) => b.id === id);
    const oldName = existing?.nama || '';
    const newName = updated.nama || oldName;

    try {
      const syncRes = await executeSheetWrite((token, cleanId) =>
        syncBudgetToSheet(
          cleanId,
          sheetName,
          oldName,
          newName,
          updated.budgeting ?? updated.targetBulanan ?? existing?.budgeting ?? existing?.targetBulanan,
          existing?.sheetCell,
          token,
          updated.saldoAwal
        )
      );

      setCustomBudgets((prev) => {
        const next = prev.map((b) =>
          b.id === id
            ? { ...b, ...updated, sheetCell: syncRes.cell || b.sheetCell }
            : b
        );
        try {
          localStorage.setItem('kelvin_financial_custom_budgets', JSON.stringify(next));
        } catch (e) {}
        return next;
      });

      markSyncedNow();
      setSyncNotice(`Pos budget "${newName}" berhasil tersingkron ke Google Sheet tab ${sheetName} (${syncRes.cell || 'OK'}).`);
      await handleSyncFromSheets();
    } catch (err: any) {
      console.error('Sync budget edit error:', err);
      setSyncNotice(`Gagal memperbarui pos budget di Google Sheet: ${err?.message || 'Periksa izin Editor.'}`);
      throw err;
    }
  };

  const handleDeleteBudget = async (id: string) => {
    const existing = customBudgets.find((b) => b.id === id);
    if (!existing) return;

    try {
      await executeSheetWrite((token, cleanId) =>
        syncDeleteBudgetFromSheet(cleanId, sheetName, existing.nama, existing.sheetCell, token)
      );

      setCustomBudgets((prev) => {
        const next = prev.filter((b) => b.id !== id);
        try {
          localStorage.setItem('kelvin_financial_custom_budgets', JSON.stringify(next));
        } catch (e) {}
        return next;
      });

      markSyncedNow();
      setSyncNotice(`Pos budget "${existing.nama}" berhasil dihapus dari Google Sheet tab ${sheetName}.`);
      await handleSyncFromSheets();
    } catch (err: any) {
      console.error('Delete budget sync error:', err);
      setSyncNotice(`Gagal menghapus pos budget di Google Sheet: ${err?.message || 'Periksa izin Editor.'}`);
      throw err;
    }
  };

  // --- Asset CRUD Handlers (Strict Sheet-First) ---
  const handleAddAsset = async (newAsset: InvestmentAsset) => {
    try {
      const cleanId = await executeSheetWrite(async (token, id) => {
        if (hasInvestingTab) {
          await syncActiveAssetToInvestingSheet(id, investingTabTitle, '', newAsset, token);
        } else {
          await syncAssetToSheet(id, sheetName, '', newAsset, token);
        }
        return id;
      });

      setAssets((prev) => {
        const next = [...prev, newAsset];
        try {
          localStorage.setItem('kelvin_financial_custom_assets', JSON.stringify(next));
        } catch (e) {}
        return next;
      });

      markSyncedNow();
      if (hasInvestingTab) {
        setSyncNotice(`Aset investasi "${newAsset.nama}" berhasil tersingkron ke Google Sheet (${investingTabTitle} kolom P~T).`);
        await handleRefreshInvestingTrades(cleanId, true);
      } else {
        setSyncNotice(`Aset investasi "${newAsset.nama}" berhasil tersingkron ke Google Sheet tab ${sheetName}.`);
        await handleSyncFromSheets();
      }
    } catch (err: any) {
      console.error('Gagal sinkron aset baru ke Google Sheets:', err);
      setSyncNotice(`Gagal menambah aset ke Google Sheet: ${err?.message || 'Periksa izin Editor.'}`);
      throw err;
    }
  };

  const handleEditAsset = async (oldName: string, updatedAsset: InvestmentAsset) => {
    try {
      const cleanId = await executeSheetWrite(async (token, id) => {
        if (hasInvestingTab) {
          await syncActiveAssetToInvestingSheet(id, investingTabTitle, oldName, updatedAsset, token);
        } else {
          await syncAssetToSheet(id, sheetName, oldName, updatedAsset, token);
        }
        return id;
      });

      setAssets((prev) => {
        const next = prev.map((a) => (a.nama === oldName ? updatedAsset : a));
        try {
          localStorage.setItem('kelvin_financial_custom_assets', JSON.stringify(next));
        } catch (e) {}
        return next;
      });

      if (oldName !== updatedAsset.nama) {
        setTransactions((prev) => {
          const updatedTxs = prev.map((t) => (t.akun === oldName ? { ...t, akun: updatedAsset.nama } : t));
          try {
            localStorage.setItem(`kelvin_financial_txs_${sheetName}`, JSON.stringify(updatedTxs));
          } catch (e) {}
          return updatedTxs;
        });
      }

      markSyncedNow();
      setSyncNotice(`Perubahan aset "${updatedAsset.nama}" (${formatRupiah(updatedAsset.nilaiAkhirBulan)}) berhasil tersingkron ke Google Sheets.`);
      if (hasInvestingTab) {
        await handleRefreshInvestingTrades(cleanId, true);
      } else {
        await handleSyncFromSheets();
      }
    } catch (err: any) {
      console.error('Gagal sinkron edit aset ke Google Sheets:', err);
      setSyncNotice(`Gagal memperbarui aset di Google Sheet: ${err?.message || 'Periksa izin Editor.'}`);
      throw err;
    }
  };

  const handleDeleteAsset = async (name: string) => {
    try {
      const cleanId = await executeSheetWrite(async (token, id) => {
        if (hasInvestingTab) {
          await deleteActiveAssetFromInvestingSheet(id, investingTabTitle, name, token);
        } else {
          await deleteAssetFromSheet(id, sheetName, name, token);
        }
        return id;
      });

      setAssets((prev) => {
        const next = prev.filter((a) => a.nama !== name);
        try {
          localStorage.setItem('kelvin_financial_custom_assets', JSON.stringify(next));
        } catch (e) {}
        return next;
      });

      markSyncedNow();
      setSyncNotice(`Aset "${name}" berhasil dihapus dari Google Sheets.`);
      if (hasInvestingTab) {
        await handleRefreshInvestingTrades(cleanId, true);
      } else {
        await handleSyncFromSheets();
      }
    } catch (err: any) {
      console.error('Gagal menghapus aset dari Google Sheets:', err);
      setSyncNotice(`Gagal menghapus aset di Google Sheet: ${err?.message || 'Periksa izin Editor.'}`);
      throw err;
    }
  };

  // --- Account CRUD Handlers (Strict Sheet-First) ---
  const handleAddAccount = async (account: AccountBalance) => {
    const cleanName = account.nama.trim();
    if (customAccountsList.some((a) => a.toLowerCase() === cleanName.toLowerCase())) {
      throw new Error(`Rekening/wallet "${cleanName}" sudah terdaftar.`);
    }

    try {
      await executeSheetWrite((token, cleanId) =>
        syncAddAccountToSheet(cleanId, sheetName, cleanName, account.saldoAwal ?? account.totalSaldo ?? 0, token)
      );

      setCustomAccountsList((prev) => {
        const next = [...prev, cleanName];
        try {
          localStorage.setItem('kelvin_financial_accounts_list', JSON.stringify(next));
        } catch (e) {}
        return next;
      });

      markSyncedNow();
      setSyncNotice(`Rekening/dompet "${cleanName}" berhasil ditambahkan & tersingkron ke Google Sheet tab ${sheetName}.`);
      await handleSyncFromSheets();
    } catch (err: any) {
      console.error('Gagal sinkron akun baru ke Google Sheets:', err);
      setSyncNotice(`Gagal menambah rekening ke Google Sheet: ${err?.message || 'Periksa izin Editor.'}`);
      throw err;
    }
  };

  const handleEditAccount = async (oldName: string, updated: AccountBalance) => {
    const cleanNewName = updated.nama.trim();
    try {
      const updatedCells = await executeSheetWrite((token, cleanId) =>
        syncRenameAccountInSheet(cleanId, sheetName, oldName, cleanNewName, token, updated.saldoAwal)
      );

      setCustomAccountsList((prev) => {
        const next = prev.map((a) => (a === oldName ? cleanNewName : a));
        try {
          localStorage.setItem('kelvin_financial_accounts_list', JSON.stringify(next));
        } catch (e) {}
        return next;
      });

      if (oldName !== cleanNewName) {
        setTransactions((prev) => {
          const updatedTxs = prev.map((t) => (t.akun === oldName ? { ...t, akun: cleanNewName } : t));
          try {
            localStorage.setItem(`kelvin_financial_txs_${sheetName}`, JSON.stringify(updatedTxs));
          } catch (e) {}
          return updatedTxs;
        });
      }

      markSyncedNow();
      setSyncNotice(`Rekening "${oldName}" ➔ "${cleanNewName}" berhasil tersingkron ke Google Sheets (${updatedCells} sel diperbarui).`);
      await handleSyncFromSheets();
    } catch (err: any) {
      console.error('Gagal sinkron edit akun ke Google Sheets:', err);
      setSyncNotice(`Gagal memperbarui rekening di Google Sheet: ${err?.message || 'Periksa izin Editor.'}`);
      throw err;
    }
  };

  const handleDeleteAccount = async (name: string) => {
    try {
      await executeSheetWrite((token, cleanId) =>
        syncDeleteAccountFromSheet(cleanId, sheetName, name, token)
      );

      setCustomAccountsList((prev) => {
        const next = prev.filter((a) => a !== name);
        try {
          localStorage.setItem('kelvin_financial_accounts_list', JSON.stringify(next));
        } catch (e) {}
        return next;
      });

      markSyncedNow();
      setSyncNotice(`Rekening "${name}" berhasil dihapus & disinkronkan dengan Google Sheets.`);
      await handleSyncFromSheets();
    } catch (err: any) {
      console.error('Gagal menghapus akun dari Google Sheets:', err);
      setSyncNotice(`Gagal menghapus rekening di Google Sheet: ${err?.message || 'Periksa izin Editor.'}`);
      throw err;
    }
  };

  // --- Internal Account Transfer (Atomic single OAuth session, 2 sequential rows + re-sync) ---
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

    try {
      await executeSheetWrite(async (token, cleanId) => {
        await appendRowToSheet(cleanId, sheetName, txOut, token);
        await appendRowToSheet(cleanId, sheetName, txIn, token);
      });

      markSyncedNow();
      setSyncNotice(`Transfer ${formatRupiah(amount)} dari ${fromAccount} ke ${toAccount} tersingkron ke Google Sheet tab ${sheetName}.`);
      await handleSyncFromSheets();
    } catch (err: any) {
      console.error('Internal transfer sync error:', err);
      setSyncNotice(`Gagal mencatat transfer internal ke Google Sheet: ${err?.message || 'Periksa izin Editor.'}`);
      throw err;
    }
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
              onOpenNewMonth={() => setIsNewMonthModalOpen(true)}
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
                onOpenAddPosition={() => setAddPositionTrigger((n) => n + 1)}
                onOpenReport={() => setIsReportModalOpen(true)}
                settings={glassSettings}
                onToggleTheme={handleToggleTheme}
                currentSheetName={sheetName}
                availableSheets={availableSheets}
                onSelectMonth={handleSelectMonth}
                user={user}
                isSyncing={activePage === 'investing' ? isInvestingSyncing || isSyncing : isSyncing}
                onSyncNow={
                  activePage === 'investing'
                    ? () => handleRefreshInvestingTrades(undefined, false)
                    : handleSyncFromSheets
                }
                txCountsByMonth={txCountsByMonth}
                lastAutoSyncTime={lastAutoSyncTime}
              />

              {/* Main Content Area */}
              <main className="flex-1 w-full max-w-[1240px] mx-auto px-3 sm:px-5 pt-4 pb-16 space-y-4">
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
                {syncNotice && (() => {
                  const isErrorNotice =
                    syncNotice.startsWith('Gagal') ||
                    syncNotice.includes('Akses ditolak') ||
                    syncNotice.includes('Izin tulis');
                  return (
                    <div
                      className={`px-3.5 py-2 rounded-lg border flex items-center justify-between gap-3 text-xs ${
                        isErrorNotice
                          ? isDark
                            ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                          : isDark
                          ? 'bg-[#111827] border-[#1e293b] text-[#f8fafc]'
                          : glassSettings.themeMode === 'beige'
                          ? 'bg-[#faf7f2] border-[#d6d0c4] text-[#1c1917]'
                          : 'bg-white border-[#cbd5e1] text-[#0f172a]'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-medium min-w-0">
                        {isErrorNotice ? (
                          <AlertCircle className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-rose-400' : 'text-rose-600'}`} />
                        ) : (
                          <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
                        )}
                        <span className="line-clamp-2 font-semibold">{syncNotice}</span>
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
                  );
                })()}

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
                      spendingBreakdown={spendingBreakdown}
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

                  {/* PAGE 1B: REKAP LAPORAN (Tahunan & Bulanan Detail + Audit Pemasukan) */}
                  {activePage === 'annual' && (
                    <AnnualSummaryPage
                      settings={glassSettings}
                      availableSheets={availableSheets}
                      sheetSummaries={isZeroState ? {} : sheetSummaries}
                      currentMonthSheet={sheetName}
                      liveTotalAset={totalAset}
                      liveKasCair={cashStandbyDanaDarurat}
                      liveInvestasi={totalInvestment}
                      livePemasukan={totalPemasukan}
                      livePengeluaran={totalPengeluaran}
                      liveTransactions={activeTransactions}
                      history={activeHistory}
                      onSelectMonthTab={handleSelectMonth}
                      onSelectMonthAndGoSummary={async (tabName) => {
                        await handleSelectMonth(tabName);
                        setActivePage('summary');
                      }}
                      onSelectMonthAndGoCashflow={async (tabName) => {
                        await handleSelectMonth(tabName);
                        setActivePage('cashflow');
                      }}
                      onOpenNewMonth={() => setIsNewMonthModalOpen(true)}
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
                      isGoogleConnected={hasWriteToken}
                      currentSheetName={sheetName}
                      onSelectMonth={handleSelectMonth}
                      availableSheets={availableSheets}
                      availableAccounts={effectiveAccountNames}
                    />
                  )}

                  {/* PAGE 3: BUDGETING ENVELOPES */}
                  {activePage === 'budgeting' && (
                    <BudgetingTracker
                      budgets={budgets}
                      spendingBreakdown={spendingBreakdown}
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
                        onRefresh={() => {
                          handleRefreshInvestingTrades(undefined, false);
                          handleRefreshPortfolioLog();
                        }}
                        onAutoDiscoverProject={handleAutoDiscoverInvestmentSpreadsheet}
                        onConnectSpreadsheet={(idOrUrl) => handleConnectDirectSpreadsheet(idOrUrl, 'INVESTMENT')}
                        onAddAsset={handleAddAsset}
                        onEditAsset={handleEditAsset}
                        onDeleteAsset={handleDeleteAsset}
                        portfolioLog={portfolioLog}
                        onSaveClosing={handleSavePortfolioClosing}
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
                      openAddPositionTrigger={addPositionTrigger}
                      settings={glassSettings}
                    />
                  )}
                </div>
              </main>

              {/* Smooth Progressive Bottom Blur + Gradient Veil — Mirrors the top status bar gradient so scrolled content fades smoothly into the visible Android navigation bar */}
              <div
                aria-hidden="true"
                className="frosted-bottom-veil fixed bottom-0 left-0 right-0 z-30 pointer-events-none h-14 sm:h-16"
              />
              <div
                aria-hidden="true"
                style={{
                  background:
                    glassSettings.themeMode === 'dark'
                      ? 'linear-gradient(to top, rgba(9, 13, 22, 0.98) 0%, rgba(9, 13, 22, 0.86) 36%, rgba(9, 13, 22, 0.42) 72%, rgba(9, 13, 22, 0) 100%)'
                      : glassSettings.themeMode === 'beige'
                      ? 'linear-gradient(to top, rgba(244, 239, 230, 0.98) 0%, rgba(244, 239, 230, 0.86) 36%, rgba(244, 239, 230, 0.42) 72%, rgba(244, 239, 230, 0) 100%)'
                      : 'linear-gradient(to top, rgba(248, 250, 252, 0.98) 0%, rgba(248, 250, 252, 0.86) 36%, rgba(248, 250, 252, 0.42) 72%, rgba(248, 250, 252, 0) 100%)'
                }}
                className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none h-14 sm:h-16 transition-colors duration-150"
              />
              <div
                aria-hidden="true"
                style={{
                  backgroundColor:
                    glassSettings.themeMode === 'dark'
                      ? '#090d16'
                      : glassSettings.themeMode === 'beige'
                      ? '#f4efe6'
                      : '#f8fafc'
                }}
                className="fixed bottom-0 left-0 right-0 z-30 h-2 transition-colors duration-150"
              />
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
        isGoogleConnected={hasWriteToken}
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
        hasWriteToken={hasWriteToken}
        spreadsheetId={spreadsheetId}
        sheetName={sheetName}
        onSaveProjectConfig={handleSaveProjectConfig}
        onLogin={handleGoogleLogin}
        onSyncNow={handleSyncFromSheets}
        isSyncing={isSyncing}
        settings={glassSettings}
      />

      {/* New Month Tab Creation & Balance Carry-Over Modal */}
      <NewMonthModal
        isOpen={isNewMonthModalOpen}
        onClose={() => setIsNewMonthModalOpen(false)}
        settings={glassSettings}
        availableSheets={availableSheets}
        currentSheetName={sheetName}
        accounts={accounts}
        isGoogleConnected={hasWriteToken}
        onCreateMonth={handleCreateNewMonth}
      />
    </motion.div>
  )}
</AnimatePresence>
  );
}
