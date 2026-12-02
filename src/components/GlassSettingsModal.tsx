import React from 'react';
import { GlassSettings, ThemeMode } from '../types';
import { Sliders, X, Sun, Moon, Palette, Check } from 'lucide-react';

interface GlassSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: GlassSettings;
  onUpdateSettings: (newSettings: GlassSettings) => void;
  onOpenApiKeyModal?: () => void;
}

export const GlassSettingsModal: React.FC<GlassSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings
}) => {
  if (!isOpen) return null;

  const currentTheme: ThemeMode = settings.themeMode || 'beige';
  const isDark = currentTheme === 'dark';

  const handleSelectTheme = (mode: ThemeMode) => {
    onUpdateSettings({
      ...settings,
      themeMode: mode,
      blur: 0,
      translucency: 100,
      darkTint: 0,
      specularIntensity: 0
    });
  };

  const themes: { id: ThemeMode; label: string; desc: string; icon: React.ReactNode; sampleBg: string; sampleCard: string }[] = [
    {
      id: 'beige',
      label: 'Beige / Vanilla Light',
      desc: 'Warm Editorial Paper (High Contrast)',
      icon: <Palette className="w-4 h-4 text-amber-700" />,
      sampleBg: 'bg-[#f5f0e6]',
      sampleCard: 'bg-white border-[#dfd7c6] text-[#1c1917]'
    },
    {
      id: 'light',
      label: 'Light White',
      desc: 'Crisp Alabaster & Pure White',
      icon: <Sun className="w-4 h-4 text-amber-500" />,
      sampleBg: 'bg-[#eef2f6]',
      sampleCard: 'bg-white border-[#cbd5e1] text-[#0f172a]'
    },
    {
      id: 'dark',
      label: 'Dark Obsidian',
      desc: 'Deep Slate High-Contrast Dark',
      icon: <Moon className="w-4 h-4 text-blue-400" />,
      sampleBg: 'bg-[#0b0e14]',
      sampleCard: 'bg-[#131822] border-[#263042] text-white'
    }
  ];

  const modalSurface =
    currentTheme === 'dark'
      ? 'bg-[#131822] border-[#263042] text-[#f8fafc]'
      : currentTheme === 'light'
      ? 'bg-white border-[#cbd5e1] text-[#0f172a]'
      : 'bg-white border-[#dfd7c6] text-[#1c1917]';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 animate-in fade-in duration-150">
      <div className={`relative w-full max-w-md rounded-xl border p-4 sm:p-5 shadow-xl ${modalSurface}`}>
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-current/10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#1d4ed8] flex items-center justify-center text-white">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold tracking-tight">
                Pengaturan Tema Visual
              </h3>
              <p className="text-[11px] opacity-70">
                3 Tema Standar Kontras Tinggi (Bebas Blur & Silau)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg border border-current/15 flex items-center justify-center opacity-75 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Theme Cards */}
        <div className="py-4 space-y-2.5">
          {themes.map((th) => {
            const isSelected = currentTheme === th.id;
            return (
              <button
                key={th.id}
                onClick={() => handleSelectTheme(th.id)}
                className={`w-full p-3 rounded-xl border text-left transition flex items-center justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? 'border-[#2563eb] ring-2 ring-[#2563eb]/20'
                    : isDark
                    ? 'border-[#263042] hover:border-[#384761]'
                    : 'border-[#dfd7c6] hover:border-[#b8ad99]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${th.sampleCard}`}>
                    {th.icon}
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-extrabold block truncate">
                      {th.label}
                    </span>
                    <span className="text-[11px] opacity-70 block truncate mt-0.5">
                      {th.desc}
                    </span>
                  </div>
                </div>

                {isSelected && (
                  <span className="w-6 h-6 rounded-full bg-[#2563eb] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-current/10 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-bold transition cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
