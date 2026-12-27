import React, { useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { GlassSettings, ThemeMode, PersistedUser } from '../types';
import { ActivePage } from './NavigationTabBar';
import { User } from 'firebase/auth';
import { triggerHaptic } from '../lib/haptics';
import { FrostedGlassSelect } from './ui/FrostedGlassSelect';
import { groupTabsByYear, parseMonthTab } from '../lib/dateUtils';
import {
  LayoutDashboard,
  CalendarRange,
  CalendarPlus,
  PlusCircle,
  PieChart,
  TrendingUp,
  Landmark,
  FileText,
  RefreshCw,
  FolderSync,
  Calculator,
  X,
  CandlestickChart,
  AlertTriangle
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface LiquidSidebarProps {
  activePage: ActivePage;
  onSelectPage: (page: ActivePage) => void;
  settings: GlassSettings;
  txCount: number;
  unmappedCount?: number;
  onOpenReport: () => void;
  onOpenSmartAnalysis: () => void;
  onOpenCalculator: () => void;
  onOpenProjectManager: () => void;
  onOpenSettings: () => void;
  onOpenMenuPopup: () => void;
  onToggleTheme: () => void;
  onSelectTheme?: (mode: ThemeMode) => void;
  user?: User | PersistedUser | null;
  currentSheetName: string;
  availableSheets?: string[];
  onSelectMonth?: (sheetName: string) => void;
  onOpenNewMonth?: () => void;
  isSyncing: boolean;
  onSyncNow?: () => Promise<void>;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const LiquidSidebar: React.FC<LiquidSidebarProps> = ({
  activePage,
  onSelectPage,
  settings,
  unmappedCount = 0,
  onOpenReport,
  onOpenCalculator,
  onOpenProjectManager,
  onSelectTheme,
  currentSheetName,
  availableSheets = [],
  onSelectMonth,
  onOpenNewMonth,
  isSyncing,
  onSyncNow,
  isCollapsed,
  isMobileOpen,
  onCloseMobile
}) => {
  const theme = settings.themeMode || 'beige';
  const isDark = theme === 'dark';
  const drawerScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isMobileOpen && drawerScrollRef.current) {
      drawerScrollRef.current.scrollTop = 0;
    }
  }, [isMobileOpen]);

  // Group real monthly tabs cleanly by year (auto-hides utility tabs like INVESTMENT / Template Spend)
  const yearGroups = useMemo(() => {
    const merged = Array.from(new Set([...(availableSheets || []), ...(currentSheetName ? [currentSheetName] : [])]));
    return groupTabsByYear(merged);
  }, [availableSheets, currentSheetName]);

  const activeParsedTab = useMemo(() => parseMonthTab(currentSheetName), [currentSheetName]);
  const activeYear = activeParsedTab.isValidMonth
    ? activeParsedTab.year
    : yearGroups[yearGroups.length - 1]?.year || 2026;

  const activeYearTabs = useMemo(() => {
    const grp = yearGroups.find((g) => g.year === activeYear);
    return grp ? grp.tabs : [];
  }, [yearGroups, activeYear]);

  const navItems: Array<{
    id: ActivePage;
    label: string;
    sublabel: string;
    icon: React.ElementType;
  }> = [
    {
      id: 'summary',
      label: 'Summary',
      sublabel: 'Net Worth & Rasio Kas',
      icon: LayoutDashboard
    },
    {
      id: 'annual',
      label: 'Rekap Laporan',
      sublabel: 'Tahunan & Bulanan',
      icon: CalendarRange
    },
    {
      id: 'cashflow',
      label: 'Input Mutasi',
      sublabel: 'Riwayat Transaksi',
      icon: PlusCircle
    },
    {
      id: 'budgeting',
      label: 'Budgeting',
      sublabel: 'Alokasi Dana',
      icon: PieChart
    },
    {
      id: 'accounts',
      label: 'Saldo Rekening',
      sublabel: 'Saldo Semua Wallet',
      icon: Landmark
    },
    {
      id: 'portfolio',
      label: 'Portofolio Aset',
      sublabel: 'Alokasi Aset & Darurat',
      icon: TrendingUp
    },
    {
      id: 'investing',
      label: 'Jurnal Trading',
      sublabel: 'Rekap Investasi',
      icon: CandlestickChart
    }
  ];

  const sidebarSurface =
    theme === 'dark'
      ? 'bg-[#131822] border-[#263042] text-[#f8fafc]'
      : theme === 'light'
      ? 'bg-white border-[#cbd5e1] text-[#0f172a]'
      : 'bg-[#faf7f2] border-[#dfd7c6] text-[#1c1917]';

  const subSurface =
    theme === 'dark'
      ? 'bg-[#1a2130] border-[#2e3a4f]'
      : theme === 'light'
      ? 'bg-[#f1f5f9] border-[#cbd5e1]'
      : 'bg-[#eee8dc] border-[#d8cfb8]';

  const cardItemSurface = (active: boolean) => {
    if (active) {
      return theme === 'dark'
        ? 'bg-[#1e2738] border-[#3b82f6] text-white shadow-2xs'
        : theme === 'light'
        ? 'bg-white border-[#2563eb] text-[#0f172a] shadow-2xs ring-1 ring-[#2563eb]/20'
        : 'bg-white border-[#1c1917] text-[#1c1917] shadow-2xs';
    }
    return theme === 'dark'
      ? 'bg-[#171d29] hover:bg-[#1c2433] border-[#263042] text-[#cbd5e1]'
      : theme === 'light'
      ? 'bg-white hover:bg-[#f8fafc] border-[#cbd5e1] text-[#0f172a]'
      : 'bg-white hover:bg-[#fdfbf7] border-[#dfd7c6] text-[#1c1917]';
  };

  const renderSidebarContent = (inMobileDrawer: boolean = false) => {
    return (
      <div className="w-[256px] h-full flex flex-col justify-between select-none shrink-0">
        {/* TOP SECTION: Month Sync Bar */}
        <div className="p-3 space-y-2.5 border-b border-current/10 shrink-0">
          {inMobileDrawer && (
            <div className="flex justify-end">
              <button
                onClick={onCloseMobile}
                className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer ${
                  isDark
                    ? 'bg-[#1a2130] border-[#2e3a4f] text-slate-300'
                    : 'bg-white border-[#dfd7c6] text-stone-700'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Row 1: Year Switcher (2026 | 2027) + Buka Bulan Baru Shortcut */}
          {(yearGroups.length > 0 || onOpenNewMonth) && (
            <div className="flex items-center justify-between gap-1.5">
              <div className={`flex items-center p-0.5 rounded-lg border flex-1 min-w-0 overflow-x-auto no-scrollbar ${subSurface}`}>
                {yearGroups.map((grp) => {
                  const isYearActive = grp.year === activeYear;
                  return (
                    <button
                      key={grp.year}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        if (!onSelectMonth) return;
                        // Jump to latest available month in the chosen year
                        const targetTab = grp.tabs[grp.tabs.length - 1];
                        if (targetTab) {
                          onSelectMonth(targetTab.rawName);
                        }
                      }}
                      className={`flex-1 py-1 px-2 rounded-md text-[11px] font-extrabold font-mono transition-colors cursor-pointer whitespace-nowrap ${
                        isYearActive
                          ? isDark
                            ? 'bg-[#131822] text-white border border-[#2e3a4f] shadow-2xs'
                            : 'bg-white text-[#1c1917] border border-[#dfd7c6] shadow-2xs'
                          : isDark
                          ? 'text-slate-400 hover:text-slate-200'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {grp.year}
                    </button>
                  );
                })}
              </div>

              {onOpenNewMonth && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    onOpenNewMonth();
                    if (inMobileDrawer) onCloseMobile();
                  }}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-blue-950/50 hover:bg-blue-900/60 border-blue-800/60 text-blue-300'
                      : 'bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-700'
                  }`}
                  title="Buka Tab Bulan Baru di Google Sheet"
                >
                  <CalendarPlus className="w-3 h-3" />
                  <span>Bulan</span>
                </button>
              )}
            </div>
          )}

          {/* Row 2: Clean Month Selector (Filtered to Active Year) + Sync + PDF */}
          <div className="flex items-center gap-1.5">
            <div className="flex-1 min-w-0">
              {activeYearTabs.length > 0 && onSelectMonth ? (
                <FrostedGlassSelect
                  value={currentSheetName}
                  isDark={isDark}
                  onChange={(val) => {
                    triggerHaptic('light');
                    onSelectMonth(val);
                  }}
                  className="w-full text-[11px]"
                >
                  {activeYearTabs.map((t) => (
                    <option key={t.rawName} value={t.rawName}>
                      {t.monthLabel}
                    </option>
                  ))}
                </FrostedGlassSelect>
              ) : (
                <div
                  className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg border truncate ${
                    isDark
                      ? 'bg-[#1a2130] border-[#2e3a4f] text-slate-200'
                      : 'bg-white border-[#dfd7c6] text-[#1c1917]'
                  }`}
                >
                  {activeParsedTab.isValidMonth ? activeParsedTab.monthLabel : currentSheetName}
                </div>
              )}
            </div>

            {onSyncNow && (
              <button
                onClick={() => {
                  triggerHaptic('light');
                  onSyncNow();
                }}
                disabled={isSyncing}
                className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'bg-[#1a2130] hover:bg-[#232c3d] border-[#2e3a4f] text-slate-200'
                    : 'bg-white hover:bg-stone-100 border-[#dfd7c6] text-[#1c1917]'
                }`}
                title="Sinkronisasi Sekarang"
              >
                <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin text-blue-500' : ''}`} />
                <span>Sync</span>
              </button>
            )}

            <button
              onClick={() => {
                triggerHaptic('light');
                onOpenReport();
                if (inMobileDrawer) onCloseMobile();
              }}
              className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                isDark
                  ? 'bg-[#1a2130] hover:bg-[#232c3d] border-[#2e3a4f] text-slate-200'
                  : 'bg-white hover:bg-stone-100 border-[#dfd7c6] text-[#1c1917]'
              }`}
              title="Ekspor Laporan PDF"
            >
              <FileText className="w-3 h-3" />
              <span>.PDF</span>
            </button>
          </div>
        </div>

        {/* CENTER SECTION: Clean Navigation List (Matching reference sidebar: active item boxed, inactive items clean divider rows) */}
        <div
          ref={inMobileDrawer ? drawerScrollRef : undefined}
          className="flex-1 overflow-y-auto overscroll-contain touch-pan-y px-3 py-2.5 divide-y divide-current/10"
        >
          {navItems.map((item) => {
            const isActive = activePage === item.id;
            const Icon = item.icon;
            return (
              <div key={item.id} className="py-1 first:pt-0 last:pb-0">
                <button
                  onClick={() => {
                    triggerHaptic('selection');
                    onSelectPage(item.id);
                    if (inMobileDrawer) onCloseMobile();
                  }}
                  className={`w-full px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer flex items-start gap-2.5 ${
                    isActive
                      ? isDark
                        ? 'bg-[#1e2738] border border-[#3b82f6] text-white shadow-2xs'
                        : 'bg-[#eff6ff]/70 border border-[#2563eb] text-[#0f172a] shadow-2xs'
                      : isDark
                      ? 'hover:bg-[#1a2130]/70 border border-transparent text-[#cbd5e1]'
                      : 'hover:bg-stone-100/70 border border-transparent text-[#1c1917]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isActive
                        ? 'text-[#2563eb]'
                        : isDark
                        ? 'text-slate-400'
                        : 'text-stone-600'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold tracking-tight truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] opacity-65 truncate mt-0.5">
                      {item.sublabel}
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        {/* BOTTOM SECTION: Portfolio Tools, Data Reconciliation Alert & Theme Switcher */}
        <div className="p-3 border-t border-current/10 space-y-2 shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider opacity-65 block px-0.5">
            ALAT BANTU
          </span>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => {
                triggerHaptic('light');
                onOpenCalculator();
                if (inMobileDrawer) onCloseMobile();
              }}
              className={`py-1.5 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                isDark
                  ? 'bg-[#171d29] hover:bg-[#1e2636] border-[#263042] text-slate-200'
                  : 'bg-white hover:bg-stone-50 border-[#dfd7c6] text-[#1c1917]'
              }`}
            >
              <Calculator className="w-3.5 h-3.5 text-[#2563eb] shrink-0" />
              <span className="truncate">Kalkulator</span>
            </button>

            <button
              onClick={() => {
                triggerHaptic('light');
                onOpenProjectManager();
                if (inMobileDrawer) onCloseMobile();
              }}
              className={`py-1.5 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                isDark
                  ? 'bg-[#171d29] hover:bg-[#1e2636] border-[#263042] text-slate-200'
                  : 'bg-white hover:bg-stone-50 border-[#dfd7c6] text-[#1c1917]'
              }`}
            >
              <FolderSync className="w-3.5 h-3.5 text-[#d97706] shrink-0" />
              <span className="truncate">Link Sheet</span>
            </button>
          </div>

          <PWAInstallButton
            variant="sidebar"
            isDark={isDark}
            onAfterClick={() => {
              if (inMobileDrawer) onCloseMobile();
            }}
          />

          {/* Data Hygiene / Reconciliation Alert Box */}
          {unmappedCount > 0 && (
            <button
              onClick={() => {
                onSelectPage('cashflow');
                if (inMobileDrawer) onCloseMobile();
              }}
              className={`w-full py-1.5 px-2.5 rounded-lg border text-left flex items-center justify-between transition-colors cursor-pointer ${
                isDark
                  ? 'bg-amber-950/40 border-amber-700/60 text-amber-300'
                  : 'bg-[#fef3c7] border-[#f59e0b]/50 text-[#92400e]'
              }`}
            >
              <span className="flex items-center gap-1.5 text-[11px] font-bold truncate">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Periksa Rekonsiliasi</span>
              </span>
              <span className="px-1.5 py-0.2 rounded text-[10px] font-mono font-bold bg-amber-500/20 border border-amber-500/30">
                {unmappedCount}
              </span>
            </button>
          )}

          {/* Strict 3-Theme Inline Switcher: Beige | Light | Dark */}
          {onSelectTheme && (
            <div className={`grid grid-cols-3 p-1 rounded-lg border ${subSurface}`}>
              {(
                [
                  { id: 'beige', label: 'Beige' },
                  { id: 'light', label: 'Light' },
                  { id: 'dark', label: 'Dark' }
                ] as { id: ThemeMode; label: string }[]
              ).map((th) => {
                const active = theme === th.id;
                return (
                  <button
                    key={th.id}
                    onClick={() => {
                      triggerHaptic('light');
                      onSelectTheme(th.id);
                    }}
                    className={`py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                      active
                        ? isDark
                          ? 'bg-[#131822] text-white border border-[#2e3a4f] shadow-2xs'
                          : 'bg-white text-[#1c1917] border border-[#dfd7c6] shadow-2xs'
                        : isDark
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {th.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  const mobileDrawerPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div
            className={`lg:hidden fixed inset-0 z-[9999] transition-opacity duration-250 ease-out ${
              isMobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`}
          >
            <div
              onClick={onCloseMobile}
              className="fixed inset-0 bg-black/50"
            />
            <aside
              className={`fixed top-0 bottom-0 left-0 w-[256px] max-w-[85vw] h-full z-10 border-r shadow-xl transform-gpu transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform after:content-[''] after:absolute after:top-full after:left-0 after:right-0 after:h-32 after:bg-inherit ${sidebarSurface} ${
                isMobileOpen ? 'translate-x-0' : '-translate-x-full'
              }`}
            >
              {renderSidebarContent(true)}
            </aside>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {/* Desktop Layout Spacer (keeps main content aligned without sticky scroll-jitter on 144Hz fast scroll) */}
      <div
        aria-hidden={isCollapsed}
        className={`hidden lg:block shrink-0 transition-[width] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isCollapsed ? 'w-0' : 'w-[256px]'
        }`}
      />

      {/* DOCKED FULL-HEIGHT DESKTOP LEFT SIDEBAR - Rock-solid GPU-pinned position so fast scrolling never lifts the sidebar */}
      <aside
        aria-hidden={isCollapsed}
        className={`hidden lg:block fixed top-0 left-0 bottom-0 overflow-hidden transform-gpu transition-[width,border-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] z-40 ${sidebarSurface} ${
          isCollapsed ? 'w-0 border-r-0 pointer-events-none' : 'w-[256px] border-r'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {mobileDrawerPortal}
    </>
  );
};
