'use client';

import React, { useState } from 'react';
import { TradeRecord } from '../../types';
import { formatRupiah } from '../../lib/sheetsApi';
import { RefreshCw, X } from 'lucide-react';

interface DeleteConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  trade: TradeRecord | null;
  isDark?: boolean;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  trade,
  isDark = true
}) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen || !trade) return null;

  const handleDelete = async () => {
    setIsDeleting(true);
    setErrorMsg(null);
    try {
      await onConfirm();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghapus baris dari Google Sheets');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-md animate-in fade-in duration-150"
      onClick={() => !isDeleting && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm rounded-2xl border p-5 backdrop-blur-2xl transition-all ${
          isDark
            ? 'bg-[#131822]/85 border-white/15 text-[#f8fafc] shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)]'
            : 'bg-white/85 border-white/70 text-slate-900 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.18)]'
        }`}
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-current/10">
          <h3 className="text-sm sm:text-base font-bold tracking-tight">
            Hapus Transaksi Investasi
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-current/10 opacity-65 hover:opacity-100 transition cursor-pointer shrink-0"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className={`text-xs mt-3 leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
          Tindakan ini akan menghapus baris transaksi dari Google Sheets dan memperbarui rekalkulasi portofolio.
        </p>

        {/* Trade Details Preview */}
        <div className="mt-3.5 py-2.5 border-y border-current/10 text-left text-xs font-mono space-y-1.5">
          <div className="flex justify-between">
            <span className="opacity-65">Instrumen</span>
            <strong>{trade.asset} ({trade.type})</strong>
          </div>
          <div className="flex justify-between">
            <span className="opacity-65">Modal</span>
            <span>{formatRupiah(trade.nominalIdr)}</span>
          </div>
          <div className="flex justify-between">
            <span className="opacity-65">Tanggal Entry</span>
            <span>{trade.entryDate}</span>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-3 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-medium">
            {errorMsg}
          </div>
        )}

        <div className="mt-4 pt-3 border-t border-current/10 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2 rounded-xl text-xs font-bold border border-current/15 hover:bg-current/5 transition cursor-pointer"
          >
            Batal
          </button>

          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition shadow-xs disabled:opacity-50 cursor-pointer"
          >
            {isDeleting ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Menghapus...</span>
              </>
            ) : (
              <span>Hapus</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
