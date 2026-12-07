import React, { useState } from 'react';
import { LiquidOtpInput } from './LiquidOtpInput';
import {
  FileSpreadsheet,
  Sun,
  Moon,
  Palette,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
  Code,
  Link2
} from 'lucide-react';
import { GlassSettings, ThemeMode } from '../types';
import { extractSpreadsheetId, savePersistedSheetLink } from '../lib/sheetsApi';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginPageProps {
  onLoginWithGoogle: () => Promise<void>;
  onConnectDirectLink?: (spreadsheetUrlOrId: string, sheetName?: string) => Promise<void>;
  onVerifyPin?: (pin: string) => Promise<boolean | void>;
  isLoggingIn: boolean;
  loginError?: string | null;
  spreadsheetId: string;
  sheetName: string;
  onUpdateSpreadsheetConfig: (id: string, name: string) => void;
  settings: GlassSettings;
  onSelectTheme: (mode: ThemeMode) => void;
  onSuccessfulAuthTransition: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLoginWithGoogle,
  onConnectDirectLink,
  onVerifyPin,
  isLoggingIn,
  loginError,
  spreadsheetId,
  sheetName,
  onUpdateSpreadsheetConfig,
  settings,
  onSelectTheme,
  onSuccessfulAuthTransition
}) => {
  const [authMode, setAuthMode] = useState<'link' | 'google' | 'pin'>('link');
  const [directLinkInput, setDirectLinkInput] = useState<string>(
    spreadsheetId && !spreadsheetId.startsWith('1x_SheetsID') ? spreadsheetId : ''
  );
  const [tempSheetName, setTempSheetName] = useState<string>(sheetName || 'SEPTEMBER');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [isConnectingLink, setIsConnectingLink] = useState<boolean>(false);

  const [pinCode, setPinCode] = useState<string>('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [isVerifyingPin, setIsVerifyingPin] = useState<boolean>(false);

  const theme = settings.themeMode || 'beige';
  const isDark = theme === 'dark';
  const isLight = !isDark;

  const handleConnectSheetLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = extractSpreadsheetId(directLinkInput);
    if (!cleanId || cleanId.length < 15) {
      setLinkError('Masukkan URL atau ID Google Spreadsheet yang valid.');
      return;
    }

    setIsConnectingLink(true);
    setLinkError(null);
    try {
      savePersistedSheetLink(cleanId, 'INVESTMENT');
      onUpdateSpreadsheetConfig(cleanId, tempSheetName || 'SEPTEMBER');
      if (onConnectDirectLink) {
        await onConnectDirectLink(cleanId, tempSheetName || 'SEPTEMBER');
      } else {
        onSuccessfulAuthTransition();
      }
    } catch (err: any) {
      setLinkError(err?.message || 'Gagal menghubungkan link Google Sheet');
    } finally {
      setIsConnectingLink(false);
    }
  };

  const handlePinComplete = async (code: string) => {
    setIsVerifyingPin(true);
    setPinError(null);
    try {
      if (code !== '0000') {
        setPinError('Kode Dev Mode salah. Gunakan kode 0000.');
        setIsVerifyingPin(false);
        return;
      }
      if (onVerifyPin) {
        const res = await onVerifyPin('0000');
        if (res !== false) {
          onSuccessfulAuthTransition();
        } else {
          setPinError('Gagal memverifikasi Dev Mode.');
        }
      } else {
        onSuccessfulAuthTransition();
      }
    } catch (err: any) {
      setPinError(err?.message || 'Verifikasi gagal');
    } finally {
      setIsVerifyingPin(false);
    }
  };

  const bgClass =
    theme === 'dark'
      ? 'bg-[#0b0e14] text-[#f8fafc]'
      : theme === 'light'
      ? 'bg-[#eef2f6] text-[#0f172a]'
      : 'bg-[#f5f0e6] text-[#1c1917]';

  const cardClass =
    theme === 'dark'
      ? 'bg-[#131822] border-[#263042] text-[#f8fafc]'
      : theme === 'light'
      ? 'bg-white border-[#cbd5e1] text-[#0f172a]'
      : 'bg-white border-[#dfd7c6] text-[#1c1917]';

  return (
    <div className={`min-h-screen w-full relative flex items-center justify-center p-4 sm:p-6 transition-colors duration-150 ${bgClass}`}>
      {/* Top PWA Install & 3-Theme Switcher */}
      <div className="absolute top-4 left-4 z-30">
        <PWAInstallButton variant="login" isDark={isDark} />
      </div>
      <div
        className={`absolute top-4 right-4 z-30 flex items-center gap-1 p-1 rounded-xl border shadow-2xs ${cardClass}`}
      >
        {(
          [
            { id: 'beige', label: 'Beige', icon: Palette },
            { id: 'light', label: 'Light', icon: Sun },
            { id: 'dark', label: 'Dark', icon: Moon }
          ] as { id: ThemeMode; label: string; icon: any }[]
        ).map((th) => {
          const Icon = th.icon;
          const active = theme === th.id;
          return (
            <button
              key={th.id}
              onClick={() => onSelectTheme(th.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                active
                  ? 'bg-[#1d4ed8] text-white'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{th.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Clean Workbench Auth Card */}
      <div className="w-full max-w-md relative z-20">
        <div className={`rounded-2xl border p-6 sm:p-7 shadow-lg ${cardClass}`}>
          <div className="text-center space-y-1.5 mb-5">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#1d4ed8] text-white mb-1">
              <FileSpreadsheet className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              Financial & Investment Workbench
            </h1>
            <p className="text-xs opacity-75">
              Hubungkan langsung dengan Link Google Sheet Anda (Auto-Refresh 30 Detik)
            </p>
          </div>

          {/* 3-Tab Switcher: Link Google Sheet (No Login) | Google OAuth | Dev Mode */}
          <div
            className={`grid grid-cols-3 p-1 rounded-xl mb-5 border ${
              isDark ? 'bg-[#1a2130] border-[#2e3a4f]' : 'bg-[#faf7f2] border-[#dfd7c6]'
            }`}
          >
            <button
              type="button"
              onClick={() => setAuthMode('link')}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                authMode === 'link'
                  ? isDark
                    ? 'bg-[#131822] text-white border border-[#2e3a4f] shadow-2xs'
                    : 'bg-white text-[#1c1917] border border-[#dfd7c6] shadow-2xs'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 text-[#1d4ed8]" />
              <span>Link Sheet</span>
            </button>

            <button
              type="button"
              onClick={() => setAuthMode('google')}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                authMode === 'google'
                  ? isDark
                    ? 'bg-[#131822] text-white border border-[#2e3a4f] shadow-2xs'
                    : 'bg-white text-[#1c1917] border border-[#dfd7c6] shadow-2xs'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              <span>Login Google</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthMode('pin');
                setPinError(null);
              }}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                authMode === 'pin'
                  ? isDark
                    ? 'bg-[#131822] text-white border border-[#2e3a4f] shadow-2xs'
                    : 'bg-white text-[#1c1917] border border-[#dfd7c6] shadow-2xs'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              <Code className="w-3.5 h-3.5" />
              <span>Dev (0000)</span>
            </button>
          </div>

          {authMode === 'link' ? (
            <form onSubmit={handleConnectSheetLink} className="space-y-3.5">
              <div
                className={`p-3 rounded-xl border text-xs leading-relaxed ${
                  isDark
                    ? 'bg-[#1a2130] border-[#2e3a4f] text-slate-200'
                    : 'bg-[#faf7f2] border-[#e6dfd1] text-[#1c1917]'
                }`}
              >
                <p className="font-bold mb-0.5">Tanpa Perlu Login Google:</p>
                <p className="opacity-80">
                  Cukup tempel link Google Sheet Anda di bawah. Link akan otomatis tersimpan di <strong>Local Cache & Cookies</strong> dan me-refresh data setiap <strong>30 detik</strong>.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Link URL atau ID Google Spreadsheet:
                </label>
                <input
                  type="text"
                  required
                  value={directLinkInput}
                  onChange={(e) => setDirectLinkInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/.../edit"
                  className={`w-full px-3 py-2 rounded-xl text-xs font-mono border outline-none ${
                    isDark
                      ? 'bg-[#0b0e14] border-[#2e3a4f] text-white focus:border-blue-500'
                      : 'bg-white border-[#cbd5e1] text-[#0f172a] focus:border-blue-600'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Tab Bulan Default (Opsional):
                </label>
                <input
                  type="text"
                  value={tempSheetName}
                  onChange={(e) => setTempSheetName(e.target.value)}
                  placeholder="SEPTEMBER"
                  className={`w-full px-3 py-2 rounded-xl text-xs font-bold border outline-none ${
                    isDark
                      ? 'bg-[#0b0e14] border-[#2e3a4f] text-white focus:border-blue-500'
                      : 'bg-white border-[#cbd5e1] text-[#0f172a] focus:border-blue-600'
                  }`}
                />
              </div>

              {linkError && (
                <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                  {linkError}
                </p>
              )}

              <button
                type="submit"
                disabled={isConnectingLink}
                className="w-full py-2.5 px-4 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-2xs"
              >
                {isConnectingLink ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Menghubungkan Spreadsheet...</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-4 h-4" />
                    <span>Hubungkan & Simpan Link Otomatis</span>
                    <ArrowRight className="w-4 h-4 ml-auto" />
                  </>
                )}
              </button>
            </form>
          ) : authMode === 'google' ? (
            <div className="space-y-3.5">
              <p className="text-xs opacity-80 leading-relaxed">
                Gunakan Login Google apabila spreadsheet Anda bersifat privat (terkunci) atau membutuhkan akses tulis OAuth penuh.
              </p>

              <button
                onClick={onLoginWithGoogle}
                disabled={isLoggingIn}
                className="w-full py-2.5 px-4 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {isLoggingIn ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Menghubungkan Akun Google...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk dengan Akun Google</span>
                    <ArrowRight className="w-4 h-4 ml-auto" />
                  </>
                )}
              </button>

              {loginError && (
                <div className="text-xs text-rose-600 dark:text-rose-400 font-medium bg-rose-500/10 p-3 rounded-xl border border-rose-500/25">
                  {loginError}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="text-center space-y-1">
                <h3 className="text-xs font-extrabold">Masukkan Kode Dev: 0000</h3>
                <p className="text-[11px] opacity-75">
                  Semua angka diset <strong>Rp 0</strong> untuk pratinjau antarmuka.
                </p>
              </div>

              <LiquidOtpInput
                length={4}
                value={pinCode}
                onChange={setPinCode}
                onComplete={handlePinComplete}
                isLightMode={isLight}
                disabled={isVerifyingPin}
                error={pinError}
              />

              <button
                onClick={() => handlePinComplete(pinCode || '0000')}
                disabled={isVerifyingPin}
                className="w-full py-2.5 px-4 rounded-xl bg-[#1c1917] hover:bg-black text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Masuk Dev Mode (0000)</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
