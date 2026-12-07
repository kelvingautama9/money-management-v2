import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, PlusSquare, X, Smartphone, Monitor } from 'lucide-react';
import { usePWAInstall } from '../lib/usePWAInstall';
import { triggerHaptic } from '../lib/haptics';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'login';
  isDark?: boolean;
  onAfterClick?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  isDark = false,
  onAfterClick
}) => {
  const { hasNativePrompt, isInstalled, isIOS, installApp } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Hide completely once installed / running in standalone PWA mode
  if (isInstalled) return null;

  const handleClick = async () => {
    triggerHaptic('light');
    if (hasNativePrompt) {
      await installApp();
      onAfterClick?.();
      return;
    }
    setShowGuideModal(true);
  };

  const modalPortal =
    showGuideModal && typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div
              className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl relative ${
                isDark
                  ? 'bg-[#131822] border-[#2e3a4f] text-[#f8fafc]'
                  : 'bg-white border-[#dfd7c6] text-[#1c1917]'
              }`}
            >
              <button
                onClick={() => setShowGuideModal(false)}
                className={`absolute top-3.5 right-3.5 w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer ${
                  isDark
                    ? 'bg-[#1a2130] border-[#2e3a4f] text-slate-300 hover:text-white'
                    : 'bg-stone-100 border-[#dfd7c6] text-stone-700 hover:text-black'
                }`}
                aria-label="Tutup panduan install"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center gap-2.5 mb-3">
                <div className="w-9 h-9 rounded-xl bg-[#1d4ed8] text-white flex items-center justify-center shrink-0">
                  <Download className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold tracking-tight">
                    Install Financial Tracker
                  </h3>
                  <p className="text-[11px] opacity-70">
                    Pasang aplikasi ke Home Screen / Desktop
                  </p>
                </div>
              </div>

              {isIOS ? (
                <div className="space-y-2.5 text-xs leading-relaxed">
                  <p className="opacity-85">
                    Untuk memasang aplikasi di <strong>iPhone / iPad (Safari)</strong>:
                  </p>
                  <div
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${
                      isDark ? 'bg-[#1a2130] border-[#2e3a4f]' : 'bg-[#faf7f2] border-[#e6dfd1]'
                    }`}
                  >
                    <Share className="w-4 h-4 text-[#2563eb] shrink-0" />
                    <span>
                      1. Ketuk tombol <strong>Bagikan (Share)</strong> di bilah bawah Safari.
                    </span>
                  </div>
                  <div
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${
                      isDark ? 'bg-[#1a2130] border-[#2e3a4f]' : 'bg-[#faf7f2] border-[#e6dfd1]'
                    }`}
                  >
                    <PlusSquare className="w-4 h-4 text-[#2563eb] shrink-0" />
                    <span>
                      2. Pilih <strong>&quot;Tambahkan ke Layar Utama&quot; (Add to Home Screen)</strong>.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 text-xs leading-relaxed">
                  <div
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border ${
                      isDark ? 'bg-[#1a2130] border-[#2e3a4f]' : 'bg-[#faf7f2] border-[#e6dfd1]'
                    }`}
                  >
                    <Monitor className="w-4 h-4 text-[#2563eb] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Chrome / Edge Desktop:</p>
                      <p className="opacity-80 mt-0.5">
                        Klik ikon <strong>Install Financial Tracker</strong> di sebelah kanan kolom URL browser (atau buka tab penuh di luar pratinjau).
                      </p>
                    </div>
                  </div>
                  <div
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border ${
                      isDark ? 'bg-[#1a2130] border-[#2e3a4f]' : 'bg-[#faf7f2] border-[#e6dfd1]'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 text-[#2563eb] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Android (Chrome):</p>
                      <p className="opacity-80 mt-0.5">
                        Ketuk menu titik tiga <strong>(⋮)</strong> di pojok kanan atas browser lalu pilih <strong>&quot;Instal aplikasi&quot;</strong> atau <strong>&quot;Tambahkan ke layar utama&quot;</strong>.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <button
                onClick={() => setShowGuideModal(false)}
                className="mt-4 w-full py-2 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-bold transition cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  if (variant === 'sidebar') {
    return (
      <>
        <button
          onClick={handleClick}
          className={`w-full py-1.5 px-2.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            isDark
              ? 'bg-[#171d29] hover:bg-[#1e2636] border-[#3b82f6]/50 text-blue-400'
              : 'bg-[#eff6ff] hover:bg-[#dbeafe] border-[#2563eb]/40 text-[#1d4ed8]'
          }`}
          title="Install Aplikasi ke Perangkat"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Install Apps</span>
        </button>
        {modalPortal}
      </>
    );
  }

  if (variant === 'login') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className={`px-2.5 py-1 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs ${
            isDark
              ? 'bg-[#131822] hover:bg-[#1a2130] border-[#263042] text-blue-400'
              : 'bg-white hover:bg-stone-50 border-[#dfd7c6] text-[#1d4ed8]'
          }`}
          title="Install Aplikasi ke Perangkat"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install App</span>
        </button>
        {modalPortal}
      </>
    );
  }

  return (
    <>
      <button
        onClick={handleClick}
        className={`px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
          isDark
            ? 'bg-[#1a2130] hover:bg-[#232c3d] border-[#2e3a4f] text-blue-400'
            : 'bg-white/80 hover:bg-white border-slate-300 text-[#1d4ed8]'
        }`}
        title="Install Aplikasi PWA ke Perangkat"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Install</span>
      </button>
      {modalPortal}
    </>
  );
};
