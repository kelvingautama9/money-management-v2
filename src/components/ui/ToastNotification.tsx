import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle } from 'lucide-react';

export interface ToastNotificationProps {
  message: string | null;
  toastKey?: number;
  isDark?: boolean;
  themeMode?: 'dark' | 'light' | 'beige';
  onDismiss: () => void;
}

export const ToastNotification: React.FC<ToastNotificationProps> = ({
  message,
  toastKey = 0,
  isDark = false,
  themeMode = 'light',
  onDismiss
}) => {
  const [renderedMessage, setRenderedMessage] = useState<string | null>(message);
  const [isVisible, setIsVisible] = useState<boolean>(false);

  useEffect(() => {
    if (!message) {
      setIsVisible(false);
      const cleanup = window.setTimeout(() => setRenderedMessage(null), 280);
      return () => window.clearTimeout(cleanup);
    }

    setRenderedMessage(message);

    // Next animation frame so CSS transition smoothly animates from hidden -> visible
    const enterRaf = window.requestAnimationFrame(() => {
      setIsVisible(true);
    });

    const isError =
      message.startsWith('Gagal') ||
      message.includes('Akses ditolak') ||
      message.includes('Izin tulis');

    const durationMs = isError ? 4500 : 2500;

    let clearTimer: number | undefined;
    const hideTimer = window.setTimeout(() => {
      setIsVisible(false);
      clearTimer = window.setTimeout(() => {
        onDismiss();
      }, 280);
    }, durationMs);

    return () => {
      window.cancelAnimationFrame(enterRaf);
      window.clearTimeout(hideTimer);
      if (clearTimer !== undefined) {
        window.clearTimeout(clearTimer);
      }
    };
  }, [message, toastKey, onDismiss]);

  if (!renderedMessage) return null;

  const isError =
    renderedMessage.startsWith('Gagal') ||
    renderedMessage.includes('Akses ditolak') ||
    renderedMessage.includes('Izin tulis');

  const surfaceClass = isError
    ? isDark
      ? 'bg-[#2a1219]/92 border-rose-500/40 text-rose-100 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.6)]'
      : 'bg-rose-50/95 border-rose-200/90 text-rose-900 shadow-[0_12px_32px_-8px_rgba(225,29,72,0.18)]'
    : isDark
    ? 'bg-[#111827]/92 border-white/15 text-slate-50 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.65)]'
    : themeMode === 'beige'
    ? 'bg-[#faf7f2]/95 border-[#d6d0c4]/90 text-[#1c1917] shadow-[0_12px_32px_-8px_rgba(28,25,23,0.15)]'
    : 'bg-white/95 border-slate-200/90 text-slate-900 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.14)]';

  const handleManualDismiss = () => {
    setIsVisible(false);
    window.setTimeout(() => onDismiss(), 240);
  };

  const toastNode = (
    <div
      className="fixed top-4 sm:top-5 left-1/2 -translate-x-1/2 z-[10050] pointer-events-none px-4 w-full max-w-md flex justify-center"
      role="status"
      aria-live="polite"
    >
      <div
        onClick={handleManualDismiss}
        className={`pointer-events-auto cursor-pointer backdrop-blur-xl border rounded-2xl px-4 py-2.5 flex items-center gap-2.5 transition-all duration-300 ease-out select-none max-w-full ${surfaceClass} ${
          isVisible
            ? 'opacity-100 translate-y-0 scale-100'
            : 'opacity-0 -translate-y-3 scale-95'
        }`}
      >
        {isError ? (
          <AlertCircle
            className={`w-4 h-4 shrink-0 ${isDark ? 'text-rose-400' : 'text-rose-600'}`}
          />
        ) : (
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}
          />
        )}
        <span className="text-xs sm:text-[13px] font-semibold tracking-tight leading-snug">
          {renderedMessage}
        </span>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(toastNode, document.body);
};
