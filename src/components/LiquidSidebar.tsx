import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { GlassSettings, ThemeMode, PersistedUser } from '../types';
import { ActivePage } from './NavigationTabBar';
import { User } from 'firebase/auth';
import { triggerHaptic } from '../lib/haptics';
import {
  LayoutDashboard,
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
  txCount,
  unmappedCount = 0,
  onOpenReport,
  onOpenCalculator,
  onOpenProjectManager,
  onSelectTheme,
  user,
  currentSheetName,
  availableSheets = [],
  onSelectMonth,
  isSyncing,
  onSyncNow,
  isCollapsed,
  isMobileOpen,
  onCloseMobile
}) => {
  const theme = settings.themeMode || 'beige';
  const isDark = theme === 'dark';
  const [navGroup, setNavGroup] = useState<'all' | 'cashflow' | 'invest'>('all');
  const drawerScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isMobileOpen) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      if (drawerScrollRef.current) {
        drawerScrollRef.current.scrollTop = 0;
      }
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [isMobileOpen]);

  const navItems: Array<{
    id: ActivePage;
    label: string;
    sublabel: string;
    group: 'cashflow' | 'invest';
    icon: React.ElementType;
    badge?: string;
    metricTag: string;
  }> = [
    {
      id: 'summary',
      label: 'Ringkasan Eksekutif',
      sublabel: 'Net Worth & Rasio Kas',
      group: 'cashflow',
      icon: LayoutDashboard,
      metricTag: 'HOME'
    },
    {
      id: 'cashflow',
      label: 'Mutasi & Kas',
      sublabel: 'Input Cepat & Riwayat',
      group: 'cashflow',
      icon: PlusCircle,
      badge: txCount > 0 ? `${txCount} tx` : undefined,
      metricTag: 'MUTASI'
    },
    {
      id: 'budgeting',
      label: 'Pos Anggaran',
      sublabel: 'Alokasi & Sisa Plafon',
      group: 'cashflow',
      icon: PieChart,
      metricTag: 'BUDGET'
    },
    {
      id: 'accounts',
      label: 'Saldo Rekening',
      sublabel: 'Bank, E-Wallet & Transfer',
      group: 'cashflow',
      icon: Landmark,
      metricTag: 'AKUN'
    },
    {
      id: 'portfolio',
      label: 'Portofolio Aset',
      sublabel: 'Alokasi Aset & Darurat',
      group: 'invest',
      icon: TrendingUp,
      metricTag: 'ASET'
    },
    {
      id: 'investing',
      label: 'Jurnal Trading',
      sublabel: 'Tab INVESTMENT (30s)',
      group: 'invest',
      icon: CandlestickChart,
      metricTag: 'TRADE'
    },
    {
      id: 'calculator',
      label: 'Kalkulator Pensiun',
      sublabel: 'Simulasi 4% Rule & FIRE',
      group: 'invest',
      icon: Calculator,
      metricTag: 'FIRE'
    }
  ];

  const filteredNavItems = navItems.filter((item) => {
    if (navGroup === 'all') return true;
    return item.group === navGroup;
  });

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
        {/* TOP SECTION: Group Segmented Toggle + Primary CTA + Month Sync Bar */}
        <div className="p-3 space-y-2.5 border-b border-current/10 shrink-0">
          {/* Segmented Filter Pill (Single unified toggle is in Header ≡, no duplicate < button here) */}
          <div className="flex items-center gap-1.5">
            <div className={`flex-1 grid grid-cols-3 p-1 rounded-lg border ${subSurface}`}>
              {[
                { id: 'all', label: 'Semua' },
                { id: 'cashflow', label: 'Arus Kas' },
                { id: 'invest', label: 'Investasi' }
              ].map((tab) => {
                const active = navGroup === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setNavGroup(tab.id as any)}
                    className={`py-1 px-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer text-center truncate ${
                      active
                        ? isDark
                          ? 'bg-[#131822] text-white shadow-2xs border border-[#2e3a4f]'
                          : 'bg-white text-[#1c1917] shadow-2xs border border-[#dfd7c6]'
                        : isDark
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {inMobileDrawer && (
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
            )}
          </div>

          {/* Primary Action Button */}
          <button
            onClick={() => {
              triggerHaptic('medium');
              onSelectPage(activePage === 'investing' ? 'investing' : 'cashflow');
              if (inMobileDrawer) onCloseMobile();
            }}
            className="w-full py-2 px-3 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5 text-white shrink-0" />
            <span>+ Catat Mutasi / Transaksi</span>
          </button>

          {/* Month Selector & Sync Toolbar */}
          <div className="flex items-center gap-1.5">
            <div className="flex-1 min-w-0">
              {availableSheets.length > 0 && onSelectMonth ? (
                <select
                  value={currentSheetName}
                  onChange={(e) => {
                    triggerHaptic('light');
                    onSelectMonth(e.target.value);
                  }}
                  className={`w-full text-[11px] font-bold rounded-lg px-2 py-1.5 border outline-none cursor-pointer truncate ${
                    isDark
                      ? 'bg-[#1a2130] border-[#2e3a4f] text-slate-100'
                      : 'bg-white border-[#dfd7c6] text-[#1c1917]'
                  }`}
                >
                  {availableSheets.map((sh) => (
                    <option key={sh} value={sh}>
                      Tab: {sh}
                    </option>
                  ))}
                </select>
              ) : (
                <div
                  className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg border truncate ${
                    isDark
                      ? 'bg-[#1a2130] border-[#2e3a4f] text-slate-200'
                      : 'bg-white border-[#dfd7c6] text-[#1c1917]'
                  }`}
                >
                  Tab: {currentSheetName}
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

        {/* CENTER SECTION: Multi-Page Navigation Cards */}
        <div
          ref={inMobileDrawer ? drawerScrollRef : undefined}
          className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1.5"
        >
          <div className="flex items-center justify-between px-1 pb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-65">
              MENU MULTI-PAGE ({filteredNavItems.length})
            </span>
            <span className="text-[10px] font-mono opacity-60">
              {txCount} baris
            </span>
          </div>

          {filteredNavItems.map((item) => {
            const isActive = activePage === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => {
                  triggerHaptic('selection');
                  onSelectPage(item.id);
                  if (inMobileDrawer) onCloseMobile();
                }}
                className={`w-full p-2.5 rounded-lg border text-left transition-colors cursor-pointer flex flex-col gap-0.5 ${cardItemSurface(
                  isActive
                )}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive
                          ? 'text-[#2563eb]'
                          : isDark
                          ? 'text-slate-400'
                          : 'text-stone-600'
                      }`}
                    />
                    <span className="text-xs font-extrabold tracking-tight truncate">
                      {item.label}
                    </span>
                  </div>

                  <span
                    className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                      isActive
                        ? isDark
                          ? 'bg-blue-950/60 border-blue-700 text-blue-300'
                          : 'bg-[#dbeafe] border-[#93c5fd] text-[#1e40af]'
                        : item.badge
                        ? isDark
                          ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                          : 'bg-[#d1fae5] border-[#6ee7b7] text-[#065f46]'
                        : isDark
                        ? 'bg-[#1a2130] border-[#2e3a4f] text-slate-400'
                        : 'bg-[#faf7f2] border-[#e6dfd1] text-stone-600'
                    }`}
                  >
                    {item.badge || item.metricTag}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] opacity-70 pl-5.5">
                  <span className="truncate">{item.sublabel}</span>
                  {isActive && (
                    <span className="text-[10px] font-mono font-bold text-[#2563eb] shrink-0">
                      Aktif
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* BOTTOM SECTION: Portfolio Tools, Data Reconciliation Alert, Theme Switcher & Sheet Footer */}
        <div className="p-3 border-t border-current/10 space-y-2 shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider opacity-65 block px-0.5">
            PERALATAN & TEMA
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

          {/* Bottom Sheet Status Strip */}
          <div className="pt-1.5 border-t border-current/10 flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  user ? 'bg-[#10b981]' : 'bg-amber-500'
                }`}
              />
              <span className="font-bold truncate">
                Sheet: {activePage === 'investing' ? 'INVESTMENT' : currentSheetName}
              </span>
            </div>
            <span className="font-mono opacity-65 shrink-0">{txCount} baris</span>
          </div>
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
              className={`fixed top-0 left-0 bottom-0 w-[256px] max-w-[85vw] h-[100dvh] z-10 border-r shadow-xl transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${sidebarSurface} ${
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
      {/* DOCKED FULL-HEIGHT DESKTOP LEFT SIDEBAR - Smooth GPU-friendly width collapse without inner text reflow */}
      <aside
        aria-hidden={isCollapsed}
        className={`hidden lg:block shrink-0 sticky top-0 h-screen overflow-hidden transition-[width,border-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] z-30 ${sidebarSurface} ${
          isCollapsed ? 'w-0 border-r-0' : 'w-[256px] border-r'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {mobileDrawerPortal}
    </>
  );
};
