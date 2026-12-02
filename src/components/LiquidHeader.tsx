import React from 'react';
import { ActivePage } from './NavigationTabBar';
import { GlassSettings, PersistedUser } from '../types';
import { User } from 'firebase/auth';
import { triggerHaptic } from '../lib/haptics';
import {
  Menu,
  RefreshCw,
  Plus,
  FolderSync,
  FileText
} from 'lucide-react';

interface LiquidHeaderProps {
  activePage: ActivePage;
  onSelectPage?: (page: ActivePage) => void;
  onOpenMobileSidebar: () => void;
  onToggleDesktopSidebar?: () => void;
  onOpenMenuPopup: () => void;
  onOpenProjectManager: () => void;
  onOpenCalculator: () => void;
  onOpenReport?: () => void;
  onNavigateToCashflow: () => void;
  settings: GlassSettings;
  onToggleTheme: () => void;
  currentSheetName: string;
  availableSheets?: string[];
  onSelectMonth?: (sheetName: string) => void;
  user?: User | PersistedUser | null;
  isSyncing: boolean;
  onSyncNow?: () => Promise<void>;
  txCountsByMonth?: Record<string, number>;
  lastAutoSyncTime?: string;
}

const PAGE_TITLES: Record<ActivePage, string> = {
  summary: 'Financial Workbench',
  cashflow: 'Mutasi & Kas',
  budgeting: 'Pos Anggaran',
  portfolio: 'Portofolio & Aset',
  accounts: 'Saldo Rekening',
  calculator: 'Kalkulator Pensiun (4% Rule)',
  investing: 'Investment Diary'
};

export const LiquidHeader: React.FC<LiquidHeaderProps> = ({
  activePage,
  onSelectPage,
  onOpenMobileSidebar,
  onToggleDesktopSidebar,
  onOpenProjectManager,
  onOpenReport,
  onNavigateToCashflow,
  settings,
  currentSheetName,
  isSyncing,
  onSyncNow,
  lastAutoSyncTime
}) => {
  const theme = settings.themeMode || 'beige';
  const isDark = theme === 'dark';
  const title = PAGE_TITLES[activePage] || 'Financial Workbench';

  const headerSurface =
    theme === 'dark'
      ? 'bg-[#131822] border-[#263042] text-[#f8fafc]'
      : theme === 'light'
      ? 'bg-white border-[#cbd5e1] text-[#0f172a]'
      : 'bg-white border-[#dfd7c6] text-[#1c1917]';

  const navLinks: Array<{ id: ActivePage; label: string }> = [
    { id: 'summary', label: 'Ringkasan' },
    { id: 'cashflow', label: 'Mutasi' },
    { id: 'budgeting', label: 'Anggaran' },
    { id: 'accounts', label: 'Rekening' },
    { id: 'portfolio', label: 'Portofolio' },
    { id: 'investing', label: 'Jurnal Trading' }
  ];

  return (
    <header
      className={`sticky top-0 z-30 w-full h-12 px-3 sm:px-5 border-b flex items-center justify-between gap-3 transition-colors duration-150 ${headerSurface}`}
    >
      {/* Left: Hamburger Toggle + Crisp Title (Exact match to "≡ Investment Diary" in image_3e791d10.png) */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          onClick={() => {
            triggerHaptic('light');
            if (typeof window !== 'undefined' && window.innerWidth >= 1024 && onToggleDesktopSidebar) {
              onToggleDesktopSidebar();
            } else {
              onOpenMobileSidebar();
            }
          }}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition cursor-pointer shrink-0 ${
            isDark
              ? 'hover:bg-[#1a2130] text-slate-200'
              : 'hover:bg-stone-100 text-[#1c1917]'
          }`}
          title="Toggle Sidebar Menu"
        >
          <Menu className="w-4 h-4" />
        </button>

        <h1 className="text-sm font-extrabold tracking-tight truncate">
          {title}
        </h1>

        <span
          className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
            isDark
              ? 'bg-[#1a2130] border-[#2e3a4f] text-slate-300'
              : 'bg-[#faf7f2] border-[#e6dfd1] text-stone-700'
          }`}
        >
          {activePage === 'investing' ? 'INVESTMENT' : currentSheetName}
        </span>
      </div>

      {/* Center: Quick Multi-Page Horizontal Links (Desktop) */}
      {onSelectPage && (
        <nav className="hidden xl:flex items-center gap-1">
          {navLinks.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  triggerHaptic('selection');
                  onSelectPage(item.id);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                  active
                    ? isDark
                      ? 'bg-[#1e2738] text-white'
                      : 'bg-[#f5f0e6] text-[#1c1917]'
                    : isDark
                    ? 'text-slate-400 hover:text-slate-200'
                    : 'text-stone-600 hover:text-stone-950'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}

      {/* Right: Auto-Refresh 30s Indicator + Link Sheet + Export PDF + Quick Add */}
      <div className="flex items-center gap-1.5 shrink-0">
        {onSyncNow && (
          <button
            onClick={() => {
              triggerHaptic('light');
              onSyncNow();
            }}
            disabled={isSyncing}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
              isDark
                ? 'bg-[#1a2130] hover:bg-[#222b3d] border-[#2e3a4f] text-slate-200'
                : 'bg-[#faf7f2] hover:bg-stone-100 border-[#dfd7c6] text-[#1c1917]'
            }`}
            title="Auto-Refresh aktif setiap 30 detik. Klik untuk refresh manual."
          >
            <RefreshCw className={`w-3 h-3 text-[#2563eb] ${isSyncing ? 'animate-spin' : ''}`} />
            <span className="hidden md:inline font-mono">
              {isSyncing ? 'Sync...' : lastAutoSyncTime ? `30s • ${lastAutoSyncTime}` : '30s Auto'}
            </span>
          </button>
        )}

        <button
          onClick={() => {
            triggerHaptic('light');
            onOpenProjectManager();
          }}
          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
            isDark
              ? 'bg-[#1a2130] hover:bg-[#222b3d] border-[#2e3a4f] text-slate-200'
              : 'bg-white hover:bg-stone-100 border-[#dfd7c6] text-[#1c1917]'
          }`}
          title="Ganti Link Google Sheet"
        >
          <FolderSync className="w-3 h-3 text-[#d97706]" />
          <span className="hidden sm:inline">Link Sheet</span>
        </button>

        {onOpenReport && (
          <button
            onClick={() => {
              triggerHaptic('light');
              onOpenReport();
            }}
            className={`hidden sm:flex px-2.5 py-1 rounded-lg border text-[11px] font-bold items-center gap-1 transition cursor-pointer ${
              isDark
                ? 'bg-[#1a2130] hover:bg-[#222b3d] border-[#2e3a4f] text-slate-200'
                : 'bg-white hover:bg-stone-100 border-[#dfd7c6] text-[#1c1917]'
            }`}
            title="Ekspor Laporan PDF"
          >
            <FileText className="w-3 h-3" />
            <span>PDF</span>
          </button>
        )}

        <button
          onClick={() => {
            triggerHaptic('medium');
            onNavigateToCashflow();
          }}
          className="px-2.5 py-1 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-[11px] font-bold flex items-center gap-1 transition cursor-pointer shadow-2xs"
          title="Catat Mutasi Baru"
        >
          <Plus className="w-3.5 h-3.5 text-white" />
          <span>Catat</span>
        </button>
      </div>
    </header>
  );
};
