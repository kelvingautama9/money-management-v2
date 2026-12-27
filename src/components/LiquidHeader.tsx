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

  const topGradientStyle: React.CSSProperties =
    theme === 'dark'
      ? {
          background:
            'linear-gradient(to bottom, rgba(9, 13, 22, 0.88) 0%, rgba(9, 13, 22, 0.34) 30%, rgba(9, 13, 22, 0.08) 62%, rgba(9, 13, 22, 0) 100%)'
        }
      : theme === 'beige'
      ? {
          background:
            'linear-gradient(to bottom, rgba(244, 239, 230, 0.88) 0%, rgba(244, 239, 230, 0.34) 30%, rgba(244, 239, 230, 0.08) 62%, rgba(244, 239, 230, 0) 100%)'
        }
      : {
          background:
            'linear-gradient(to bottom, rgba(248, 250, 252, 0.88) 0%, rgba(248, 250, 252, 0.34) 30%, rgba(248, 250, 252, 0.08) 62%, rgba(248, 250, 252, 0) 100%)'
        };

  return (
    <header className="sticky top-0 z-30 w-full transition-colors duration-150">
      {/* Hidden 100% Procedural SVG Water-Droplet Refraction Filter (Zero feImage = immune to Chromium high-DPI partial-box clipping) */}
      <svg
        aria-hidden="true"
        className="fixed w-0 h-0 pointer-events-none overflow-hidden"
        focusable="false"
      >
        <defs>
          <filter
            id="liquid-glass-refract"
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation="2.2"
              edgeMode="duplicate"
              result="softBg"
            />
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.014 0.028"
              numOctaves="1"
              seed="7"
              result="lensWave"
            />
            <feDisplacementMap
              in="softBg"
              in2="lensWave"
              scale="14"
              xChannelSelector="R"
              yChannelSelector="G"
              result="refracted"
            />
            <feColorMatrix in="refracted" type="saturate" values="1.55" />
          </filter>
        </defs>
      </svg>

      {/* Smooth Progressive Top Blur + Gradient Veil — Dissolves scrolling content softly into the status bar while keeping full uniform liquid refraction on the capsule */}
      <div
        aria-hidden="true"
        className="progressive-top-blur pointer-events-none absolute inset-x-0 top-0 h-[56px]"
      />
      <div
        aria-hidden="true"
        style={topGradientStyle}
        className="pointer-events-none absolute inset-x-0 top-0 h-[56px] transition-colors duration-150"
      />

      <div className="relative z-10 w-full h-12 px-3 sm:px-5 flex items-center justify-between gap-3">
        {/* Left: Hamburger Toggle + Clean Active Sheet Text */}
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
            className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 focus:outline-none ${
              isDark
                ? 'hover:bg-white/10 text-slate-100'
                : 'hover:bg-slate-900/5 text-[#0f172a]'
            }`}
            title="Toggle Sidebar Menu"
            aria-label="Toggle Sidebar Menu"
          >
            <Menu className="w-[18px] h-[18px]" />
          </button>

          <span
            className={`text-xs font-extrabold tracking-wide uppercase truncate ${
              isDark ? 'text-slate-100' : 'text-[#0f172a]'
            }`}
          >
            {isInvestingPage ? 'INVESTMENT' : activePage === 'annual' ? 'REKAP LAPORAN' : currentSheetName}
          </span>
        </div>

        {/* Right: Minimal Refresh Icon + Liquid Glass Capsule '+' Action Button */}
        <div className="flex items-center gap-2 shrink-0">
          {onSyncNow && (
            <button
              onClick={() => {
                triggerHaptic('light');
                onSyncNow();
              }}
              disabled={isSyncing}
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#2563eb] dark:text-blue-400 hover:bg-blue-500/10 transition cursor-pointer disabled:opacity-40"
              title="Refresh sinkronisasi Google Sheet (Otomatis tiap 30 detik)"
              aria-label="Refresh sinkronisasi"
            >
              <RefreshCw className={`w-[17px] h-[17px] ${isSyncing ? 'animate-spin' : ''}`} />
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
            className={`liquid-glass-btn rounded-full flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
              isInvestingPage
                ? 'h-9 px-4 gap-1.5 text-[11px] font-bold'
                : 'w-[62px] h-[34px] sm:w-[68px] sm:h-[36px]'
            } ${isDark ? 'text-white' : 'text-[#0f172a]'}`}
            title={isInvestingPage ? 'Tambah Posisi Baru' : 'Catat Mutasi Baru'}
            aria-label={isInvestingPage ? 'Tambah Posisi Baru' : 'Catat Mutasi Baru'}
          >
            <span aria-hidden="true" className="liquid-glass-rim" />
            <Plus
              className={`relative z-10 drop-shadow-[0_1px_1px_rgba(255,255,255,0.45)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] ${
                isInvestingPage ? 'w-3.5 h-3.5' : 'w-[19px] h-[19px]'
              }`}
              strokeWidth={2.25}
            />
            {isInvestingPage && <span className="relative z-10">Posisi</span>}
          </button>
        </div>
      </div>
    </header>
  );
};
