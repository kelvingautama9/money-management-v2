import React from 'react';
import { ActivePage } from './NavigationTabBar';
import { GlassSettings, PersistedUser } from '../types';
import { User } from 'firebase/auth';
import { triggerHaptic } from '../lib/haptics';
import {
  Menu,
  RefreshCw,
  Plus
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
  onOpenAddPosition?: () => void;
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

export const LiquidHeader: React.FC<LiquidHeaderProps> = ({
  activePage,
  onOpenMobileSidebar,
  onToggleDesktopSidebar,
  onNavigateToCashflow,
  onOpenAddPosition,
  settings,
  currentSheetName,
  isSyncing,
  onSyncNow
}) => {
  const theme = settings.themeMode || 'beige';
  const isDark = theme === 'dark';
  const isInvestingPage = activePage === 'investing';

  const headerSurface =
    theme === 'dark'
      ? 'bg-gradient-to-b from-slate-900/80 via-slate-900/65 to-slate-900/45 backdrop-blur-md backdrop-saturate-150 border-slate-700/45 text-[#f8fafc]'
      : theme === 'beige'
      ? 'bg-gradient-to-b from-[#eae3d5]/80 via-[#eae3d5]/65 to-[#eae3d5]/45 backdrop-blur-md backdrop-saturate-150 border-[#dfd7c6]/60 text-[#1c1917]'
      : 'bg-gradient-to-b from-slate-200/80 via-slate-200/65 to-slate-200/45 backdrop-blur-md backdrop-saturate-150 border-slate-300/55 text-[#0f172a]';

  return (
    <header
      className={`sticky top-0 z-30 w-full pt-[env(safe-area-inset-top)] border-b transition-colors duration-150 transform-gpu will-change-transform ${headerSurface}`}
    >
      <div className="w-full h-11 px-3 sm:px-5 flex items-center justify-between gap-3">
      {/* Left: Hamburger Toggle + Clean Active Sheet Text (no container) */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          onClick={() => {
            triggerHaptic('light');
            if (typeof window !== 'undefined' && window.innerWidth >= 1024 && onToggleDesktopSidebar) {
              onToggleDesktopSidebar();
            } else {
              onOpenMobileSidebar();
            }
          }}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition cursor-pointer shrink-0 focus:outline-none ${
            isDark
              ? 'hover:bg-[#1a2130] text-slate-200'
              : 'hover:bg-stone-100 text-[#1c1917]'
          }`}
          title="Toggle Sidebar Menu"
        >
          <Menu className="w-4 h-4" />
        </button>

        <span
          className={`text-xs font-extrabold tracking-wide uppercase truncate ${
            isDark ? 'text-slate-200' : 'text-[#1c1917]'
          }`}
        >
          {isInvestingPage ? 'INVESTMENT' : currentSheetName}
        </span>
      </div>

      {/* Right: Minimal Refresh Icon + Contextual Quick Add (+ Posisi on Investment, + Catat elsewhere) */}
      <div className="flex items-center gap-2 shrink-0">
        {onSyncNow && (
          <button
            onClick={() => {
              triggerHaptic('light');
              onSyncNow();
            }}
            disabled={isSyncing}
            className="p-1.5 text-[#2563eb] dark:text-blue-400 hover:opacity-75 transition cursor-pointer disabled:opacity-40"
            title="Refresh sinkronisasi Google Sheet (Otomatis tiap 30 detik)"
            aria-label="Refresh sinkronisasi"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
          </button>
        )}

        <button
          onClick={() => {
            triggerHaptic('medium');
            if (isInvestingPage && onOpenAddPosition) {
              onOpenAddPosition();
            } else {
              onNavigateToCashflow();
            }
          }}
          className="px-2.5 py-1 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
          title={isInvestingPage ? 'Tambah Posisi Baru' : 'Catat Mutasi Baru'}
        >
          <Plus className="w-3.5 h-3.5 text-white" />
          <span>{isInvestingPage ? 'Posisi' : 'Catat'}</span>
        </button>
      </div>
      </div>
    </header>
  );
};
