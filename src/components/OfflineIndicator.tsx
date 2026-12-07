import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../lib/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-16 lg:bottom-4 left-1/2 -translate-x-1/2 z-[9990] px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold shadow-lg flex items-center gap-2 border border-amber-400/40">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Mode Offline Aktif — Menampilkan Data Tersimpan</span>
    </div>
  );
};
