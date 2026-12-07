import React from 'react';
import { TransactionType } from '../types';

export const SHEET_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

export function normalizeMonthTitleCase(month?: string): string {
  if (!month) return 'September';
  const clean = month.trim();
  const lower = clean.toLowerCase();
  const map: Record<string, string> = {
    januari: 'Januari',
    februari: 'Februari',
    maret: 'Maret',
    april: 'April',
    mei: 'Mei',
    juni: 'Juni',
    juli: 'Juli',
    agustus: 'Agustus',
    september: 'September',
    oktober: 'Oktober',
    november: 'November',
    desember: 'Desember'
  };
  return map[lower] || (clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase());
}

/**
 * Exact Google Sheet Chip Styling definitions
 */
export interface SheetChipStyle {
  bg: string;
  text: string;
  border?: string;
  rawBg: string;
  rawText: string;
}

// 1. KATEGORI (Column B - Synced 100% with Google Sheet dropdown & chip colors)
export const CATEGORY_STYLES: Record<string, SheetChipStyle> = {
  'Uang Bulanan': {
    bg: 'bg-[#bae6fd] text-[#0c4a6e] border border-[#7dd3fc]',
    text: '#0c4a6e',
    rawBg: '#bae6fd',
    rawText: '#0c4a6e'
  },
  'Transport': {
    bg: 'bg-[#c7d2fe] text-[#1e1b4b] border border-[#a5b4fc]',
    text: '#1e1b4b',
    rawBg: '#c7d2fe',
    rawText: '#1e1b4b'
  },
  'Listrik': {
    bg: 'bg-[#fde68a] text-[#78350f] border border-[#fcd34d]',
    text: '#78350f',
    rawBg: '#fde68a',
    rawText: '#78350f'
  },
  'Investment': {
    bg: 'bg-[#93c5fd] text-[#1e3a8a] border border-[#60a5fa]',
    text: '#1e3a8a',
    rawBg: '#93c5fd',
    rawText: '#1e3a8a'
  },
  'Salary': {
    bg: 'bg-[#6ee7b7] text-[#064e3b] border border-[#34d399]',
    text: '#064e3b',
    rawBg: '#6ee7b7',
    rawText: '#064e3b'
  },
  'Jajan': {
    bg: 'bg-[#475551] text-[#ffffff] border border-[#37423f]',
    text: '#ffffff',
    rawBg: '#475551',
    rawText: '#ffffff'
  },
  'Entertainment': {
    bg: 'bg-[#526d7a] text-[#ffffff] border border-[#425964]',
    text: '#ffffff',
    rawBg: '#526d7a',
    rawText: '#ffffff'
  },
  'Saldo Awal': {
    bg: 'bg-[#e5e7eb] text-[#1f2937] border border-[#d1d5db]',
    text: '#1f2937',
    rawBg: '#e5e7eb',
    rawText: '#1f2937'
  },
  'Transfer Internal': {
    bg: 'bg-[#e5e7eb] text-[#1f2937] border border-[#d1d5db]',
    text: '#1f2937',
    rawBg: '#e5e7eb',
    rawText: '#1f2937'
  },
  'Dana Darurat': {
    bg: 'bg-[#d8b4fe] text-[#4c1d95] border border-[#c084fc]',
    text: '#4c1d95',
    rawBg: '#d8b4fe',
    rawText: '#4c1d95'
  },
  'Social': {
    bg: 'bg-[#f472b6] text-[#1f2937] border border-[#ec4899]',
    text: '#1f2937',
    rawBg: '#f472b6',
    rawText: '#1f2937'
  },
  'Personal Care': {
    bg: 'bg-[#fecaca] text-[#7f1d1d] border border-[#fca5a5]',
    text: '#7f1d1d',
    rawBg: '#fecaca',
    rawText: '#7f1d1d'
  },
  'Cicilan/Paylatter': {
    bg: 'bg-[#a60c0c] text-[#ffffff] border border-[#7f1d1d]',
    text: '#ffffff',
    rawBg: '#a60c0c',
    rawText: '#ffffff'
  },
  'Family': {
    bg: 'bg-[#bae6fd] text-[#0c4a6e] border border-[#7dd3fc]',
    text: '#0c4a6e',
    rawBg: '#bae6fd',
    rawText: '#0c4a6e'
  },
  // Legacy fallbacks for historical rows
  'Dating': {
    bg: 'bg-[#334155] text-[#ffffff] border border-[#475569]',
    text: '#ffffff',
    rawBg: '#334155',
    rawText: '#ffffff'
  },
  'Lain-lain': {
    bg: 'bg-[#e2e8f0] text-[#334155] border border-[#cbd5e1]',
    text: '#334155',
    rawBg: '#e2e8f0',
    rawText: '#334155'
  }
};

// 2. AKUN (Column C)
export const ACCOUNT_STYLES: Record<string, SheetChipStyle> = {
  'Bank BCA': {
    bg: 'bg-[#0f172a] text-[#ffffff] border border-[#1e293b]',
    text: '#ffffff',
    rawBg: '#0f172a',
    rawText: '#ffffff'
  },
  'Seabank': {
    bg: 'bg-[#1e293b] text-[#f1f5f9] border border-[#334155]',
    text: '#f1f5f9',
    rawBg: '#1e293b',
    rawText: '#f1f5f9'
  },
  'Investasi': {
    bg: 'bg-[#0284c7] text-[#ffffff] border border-[#0369a1]',
    text: '#ffffff',
    rawBg: '#0284c7',
    rawText: '#ffffff'
  },
  'Blu BCA - Savings': {
    bg: 'bg-[#1e3a8a] text-[#ffffff] border border-[#172554]',
    text: '#ffffff',
    rawBg: '#1e3a8a',
    rawText: '#ffffff'
  },
  'Allo Bank': {
    bg: 'bg-[#334155] text-[#ffffff] border border-[#475569]',
    text: '#ffffff',
    rawBg: '#334155',
    rawText: '#ffffff'
  },
  'Jago-Transport': {
    bg: 'bg-[#0f172a] text-[#f8fafc] border border-[#1e293b]',
    text: '#f8fafc',
    rawBg: '#0f172a',
    rawText: '#f8fafc'
  },
  'Jago-Entertainment': {
    bg: 'bg-[#334155] text-[#ffffff] border border-[#475569]',
    text: '#ffffff',
    rawBg: '#334155',
    rawText: '#ffffff'
  },
  'Blu BCA - Date': {
    bg: 'bg-[#1e293b] text-[#f1f5f9] border border-[#334155]',
    text: '#f1f5f9',
    rawBg: '#1e293b',
    rawText: '#f1f5f9'
  },
  'Blu BCA - Social': {
    bg: 'bg-[#3b82f6] text-[#ffffff] border border-[#2563eb]',
    text: '#ffffff',
    rawBg: '#3b82f6',
    rawText: '#ffffff'
  },
  'Cash': {
    bg: 'bg-[#e2e8f0] text-[#0f172a] border border-[#cbd5e1]',
    text: '#0f172a',
    rawBg: '#e2e8f0',
    rawText: '#0f172a'
  }
};

// 3. TIPE (Column D)
export const TYPE_STYLES: Record<string, SheetChipStyle> = {
  'Income': {
    bg: 'bg-[#0f172a] text-[#ffffff] border border-[#1e293b]',
    text: '#ffffff',
    rawBg: '#0f172a',
    rawText: '#ffffff'
  },
  'Expense': {
    bg: 'bg-[#991b1b] text-[#ffffff] border border-[#7f1d1d]',
    text: '#ffffff',
    rawBg: '#991b1b',
    rawText: '#ffffff'
  },
  'Saldo Bulan Lalu': {
    bg: 'bg-[#e2e8f0] text-[#1e293b] border border-[#cbd5e1]',
    text: '#1e293b',
    rawBg: '#e2e8f0',
    rawText: '#1e293b'
  },
  'Transfer Keluar': {
    bg: 'bg-[#fee2e2] text-[#991b1b] border border-[#fca5a5]',
    text: '#991b1b',
    rawBg: '#fee2e2',
    rawText: '#991b1b'
  },
  'Transfer Masuk': {
    bg: 'bg-[#f1f5f9] text-[#0f172a] border border-[#cbd5e1]',
    text: '#0f172a',
    rawBg: '#f1f5f9',
    rawText: '#0f172a'
  }
};

// 4. CONDITIONAL FORMATTING CELL JUMLAH (Column E)
export function getAmountCellStyle(tipe?: string): { className: string; inlineStyle?: React.CSSProperties } {
  if (tipe === 'Expense') {
    return {
      className: 'font-mono font-bold text-center px-3 py-1 rounded-md text-white',
      inlineStyle: {
        backgroundColor: '#991b1b', // Dark red for spending
        color: '#ffffff',
        border: '1px solid #7f1d1d',
        boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.25)'
      }
    };
  }

  if (tipe === 'Income') {
    return {
      className: 'font-mono font-bold text-center px-3 py-1 rounded-md',
      inlineStyle: {
        backgroundColor: '#0f172a',
        color: '#ffffff',
        border: '1px solid #1e293b',
        boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.1)'
      }
    };
  }

  if (tipe === 'Transfer Keluar') {
    return {
      className: 'font-mono font-semibold text-center px-3 py-1 rounded-md text-[#991b1b] bg-red-500/10 border border-red-500/20'
    };
  }

  if (tipe === 'Transfer Masuk') {
    return {
      className: 'font-mono font-semibold text-center px-3 py-1 rounded-md text-[#0f172a] dark:text-[#f8fafc] bg-slate-500/10 border border-slate-500/20'
    };
  }

  return {
    className: 'font-mono font-medium text-center px-3 py-1 text-slate-300'
  };
}

export function getCategoryStyle(kat?: string): SheetChipStyle {
  const clean = (kat || '').trim();
  if (!clean) return CATEGORY_STYLES['Lain-lain'];
  if (CATEGORY_STYLES[clean]) return CATEGORY_STYLES[clean];
  const lower = clean.toLowerCase();
  const matchedKey = Object.keys(CATEGORY_STYLES).find((k) => k.toLowerCase() === lower);
  if (matchedKey) return CATEGORY_STYLES[matchedKey];
  return {
    bg: 'bg-slate-700 text-slate-200 border border-slate-600',
    text: '#e2e8f0',
    rawBg: '#334155',
    rawText: '#f8fafc'
  };
}

export function getAccountStyle(acc?: string): SheetChipStyle {
  if (!acc) return ACCOUNT_STYLES['Bank BCA'];
  return (
    ACCOUNT_STYLES[acc] || {
      bg: 'bg-slate-700 text-slate-200 border border-slate-600',
      text: '#e2e8f0',
      rawBg: '#334155',
      rawText: '#f8fafc'
    }
  );
}

export function getTypeStyle(type?: string): SheetChipStyle {
  if (!type) return TYPE_STYLES['Expense'];
  return (
    TYPE_STYLES[type] || {
      bg: 'bg-slate-700 text-slate-200 border border-slate-600',
      text: '#e2e8f0',
      rawBg: '#334155',
      rawText: '#f8fafc'
    }
  );
}
