import React, { useState, useRef } from 'react';
import {
  Transaction,
  BudgetCategory,
  AccountBalance,
  EmergencyFund,
  InvestmentAsset,
  InvestmentHistory,
  GlassSettings
} from '../types';
import { formatRupiah } from '../lib/sheetsApi';
import { triggerHaptic } from '../lib/haptics';
import {
  FileDown,
  X,
  Loader2
} from 'lucide-react';
import jsPDF from 'jspdf';

export interface UnifiedMonthlyReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSheetName: string;
  totalAset: number;
  totalIncome: number;
  totalExpense: number;
  sisaSaldoIncome: number;
  cashStandbyDanaDarurat?: number;
  totalInvestment: number;
  transactions?: Transaction[];
  budgets?: BudgetCategory[];
  accounts?: AccountBalance[];
  assets?: InvestmentAsset[];
  history?: InvestmentHistory[];
  emergencyFund?: EmergencyFund;
  settings?: GlassSettings;
}

export const UnifiedMonthlyReportModal: React.FC<UnifiedMonthlyReportModalProps> = ({
  isOpen,
  onClose,
  currentSheetName,
  totalAset,
  totalIncome,
  totalExpense,
  cashStandbyDanaDarurat = 0,
  totalInvestment,
  transactions = [],
  accounts = [],
  assets = [],
  history = []
}) => {
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  if (!isOpen) return null;

  const safeTransactions = Array.isArray(transactions) ? transactions : [];
  const safeAccounts = Array.isArray(accounts) ? accounts : [];
  const safeAssets = Array.isArray(assets) ? assets : [];
  const safeHistory = Array.isArray(history) ? history : [];

  // 1. Arus Kas Metrics
  const netSavings = totalIncome - totalExpense;
  const isSurplus = netSavings >= 0;
  const savingsRate = totalIncome > 0 ? ((netSavings / totalIncome) * 100).toFixed(1) : '0.0';
  const spendRate = totalIncome > 0 ? ((totalExpense / totalIncome) * 100).toFixed(1) : '0.0';

  // 2. Pengeluaran Terbesar (Group by Category)
  const expenseByCategory: Record<string, number> = {};
  safeTransactions
    .filter((t) => t.tipe === 'Expense')
    .forEach((t) => {
      const cat = t.kategori?.trim() || 'Lain-lain';
      expenseByCategory[cat] = (expenseByCategory[cat] || 0) + Number(t.jumlah || 0);
    });

  const sortedCategories = Object.entries(expenseByCategory)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  // Top 5 individual expenses
  const topIndividualExpenses = safeTransactions
    .filter((t) => t.tipe === 'Expense')
    .sort((a, b) => b.jumlah - a.jumlah)
    .slice(0, 5);

  // 3. Portofolio Investasi
  const activeAssetsSorted = [...safeAssets]
    .filter((a) => (a.nilaiAkhirBulan || 0) > 0 || (a.depositWd || 0) > 0)
    .sort((a, b) => (b.nilaiAkhirBulan || 0) - (a.nilaiAkhirBulan || 0));

  const totalModalInvestasi = activeAssetsSorted.reduce(
    (sum, a) => sum + Math.max(0, Number(a.depositWd) || 0),
    0
  );
  const floatingDiff = totalModalInvestasi > 0 ? totalInvestment - totalModalInvestasi : 0;
  const floatingPct =
    totalModalInvestasi > 0 ? Number(((floatingDiff / totalModalInvestasi) * 100).toFixed(2)) : 0;
  const isFloatingPositive = floatingDiff >= 0;

  const latestMonthHistory = safeHistory.length > 0 ? safeHistory[safeHistory.length - 1] : null;
  const prevMonthHistory = safeHistory.length > 1 ? safeHistory[safeHistory.length - 2] : null;

  let momGrowthNominal = 0;
  let momGrowthPct = 0;
  if (latestMonthHistory && prevMonthHistory && prevMonthHistory.totalNetWorth > 0) {
    momGrowthNominal = latestMonthHistory.totalNetWorth - prevMonthHistory.totalNetWorth;
    momGrowthPct = (momGrowthNominal / prevMonthHistory.totalNetWorth) * 100;
  } else if (latestMonthHistory && latestMonthHistory.netProfitMoM !== undefined) {
    momGrowthNominal = latestMonthHistory.netProfitMoM;
  }

  // 4. Cadangan Kas Likuid & Dana Darurat
  const liquidCash =
    cashStandbyDanaDarurat > 0
      ? cashStandbyDanaDarurat
      : safeAccounts
          .filter(
            (a) =>
              !a.nama.toLowerCase().includes('investasi') &&
              !a.nama.toLowerCase().includes('rdn')
          )
          .reduce((sum, a) => sum + Math.max(0, a.totalSaldo), 0);

  const monthsRunway = totalExpense > 0 ? (liquidCash / totalExpense).toFixed(1) : '∞';

  const formattedDate = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(new Date());

  // Native Vector A4 PDF Generator (Immune to oklch/html2canvas failures, razor-sharp A4 layout)
  const handleExportPdf = async () => {
    triggerHaptic('medium');
    setIsExportingPdf(true);
    setExportError(null);

    try {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const pageW = 210;
      const pageH = 297;
      const marginX = 16;
      const contentW = pageW - marginX * 2;
      const rightX = pageW - marginX;
      let y = 18;

      const cDark = [15, 23, 42] as const;
      const cMuted = [100, 116, 139] as const;
      const cSubtle = [71, 85, 105] as const;
      const cBorder = [226, 232, 240] as const;
      const cRed = [185, 28, 28] as const;
      const cGreen = [4, 120, 87] as const;

      const drawLine = (yPos: number, thickness = 0.25, color: readonly [number, number, number] = cBorder) => {
        pdf.setDrawColor(color[0], color[1], color[2]);
        pdf.setLineWidth(thickness);
        pdf.line(marginX, yPos, rightX, yPos);
      };

      const checkPageBreak = (neededHeight: number) => {
        if (y + neededHeight > pageH - 18) {
          pdf.addPage();
          y = 18;
        }
      };

      // --- HEADER ---
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(15);
      pdf.setTextColor(...cDark);
      pdf.text('LAPORAN FINANSIAL BULANAN', marginX, y);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.text(`${currentSheetName.toUpperCase()} 2026`, rightX, y, { align: 'right' });

      y += 5;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(...cMuted);
      pdf.text('Ringkasan Arus Kas & Pertumbuhan Aset', marginX, y);
      pdf.text(formattedDate, rightX, y, { align: 'right' });

      y += 4.5;
      drawLine(y, 0.6, cDark);
      y += 8;

      // --- SECTION 1: ARUS KAS BULANAN ---
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.5);
      pdf.setTextColor(...cDark);
      pdf.text('1. ARUS KAS BULANAN', marginX, y);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(...cSubtle);
      pdf.text(`Rasio Tabungan: ${savingsRate}%`, rightX, y, { align: 'right' });

      y += 3;
      drawLine(y, 0.3, cDark);
      y += 5.5;

      const cashflowRows: Array<{
        label: string;
        note: string;
        value: string;
        color: readonly [number, number, number];
        bold?: boolean;
      }> = [
        {
          label: 'Total Pemasukan',
          note: 'Arus kas masuk berjalan',
          value: formatRupiah(totalIncome),
          color: cDark
        },
        {
          label: 'Total Pengeluaran',
          note: `${spendRate}% dari total pemasukan`,
          value: `-${formatRupiah(totalExpense)}`,
          color: cRed
        },
        {
          label: isSurplus ? 'Surplus Bersih' : 'Defisit Bersih',
          note: isSurplus ? 'Tabungan bersih berjalan' : 'Pengeluaran melebihi pemasukan',
          value: `${isSurplus ? '+' : ''}${formatRupiah(netSavings)}`,
          color: isSurplus ? cGreen : cRed,
          bold: true
        }
      ];

      cashflowRows.forEach((row, idx) => {
        pdf.setFont('helvetica', row.bold ? 'bold' : 'normal');
        pdf.setFontSize(9);
        pdf.setTextColor(...cDark);
        pdf.text(row.label, marginX, y);

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(...cMuted);
        pdf.text(row.note, marginX + 52, y);

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9.5);
        pdf.setTextColor(...row.color);
        pdf.text(row.value, rightX, y, { align: 'right' });

        y += 3.5;
        if (idx < cashflowRows.length - 1) {
          drawLine(y, 0.15, cBorder);
          y += 5;
        }
      });

      drawLine(y, 0.3, cBorder);
      y += 9;

      // --- SECTION 2: PENGELUARAN TERBESAR ---
      checkPageBreak(55);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.5);
      pdf.setTextColor(...cDark);
      pdf.text('2. PENGELUARAN TERBESAR', marginX, y);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(...cMuted);
      pdf.text(`${sortedCategories.length} Kategori Utama`, rightX, y, { align: 'right' });

      y += 3;
      drawLine(y, 0.3, cDark);
      y += 5.5;

      // Sub-header A: Beban Berdasarkan Kategori
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(...cSubtle);
      pdf.text('KATEGORI PENGELUARAN', marginX, y);
      pdf.text('PORSI', marginX + 115, y, { align: 'right' });
      pdf.text('NOMINAL', rightX, y, { align: 'right' });
      y += 2.5;
      drawLine(y, 0.2, cBorder);
      y += 4.5;

      if (sortedCategories.length > 0) {
        sortedCategories.forEach(([cat, amount]) => {
          const pct = totalExpense > 0 ? (amount / totalExpense) * 100 : 0;
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(8.5);
          pdf.setTextColor(...cDark);
          pdf.text(cat, marginX, y);

          pdf.setTextColor(...cMuted);
          pdf.text(`${pct.toFixed(1)}%`, marginX + 115, y, { align: 'right' });

          pdf.setFont('helvetica', 'bold');
          pdf.setTextColor(...cRed);
          pdf.text(formatRupiah(amount), rightX, y, { align: 'right' });

          y += 3;
          drawLine(y, 0.15, cBorder);
          y += 4.2;
        });
      } else {
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(8.5);
        pdf.setTextColor(...cMuted);
        pdf.text('Belum ada data pengeluaran pada periode ini.', marginX, y);
        y += 6;
      }

      y += 2;
      // Sub-header B: Rincian Transaksi Pengeluaran Terbesar
      checkPageBreak(35);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(...cSubtle);
      pdf.text('TRANSAKSI PENGELUARAN TERBESAR', marginX, y);
      pdf.text('KATEGORI / AKUN', marginX + 115, y, { align: 'right' });
      pdf.text('NOMINAL', rightX, y, { align: 'right' });
      y += 2.5;
      drawLine(y, 0.2, cBorder);
      y += 4.5;

      if (topIndividualExpenses.length > 0) {
        topIndividualExpenses.forEach((tx) => {
          const rawTitle = (tx.catatan || tx.kategori || '-').trim();
          const titleLines = pdf.splitTextToSize(rawTitle, 75);
          const displayTitle = Array.isArray(titleLines) ? titleLines[0] : rawTitle;
          const metaLabel = `${tx.kategori || '-'} · ${tx.akun || '-'}`;

          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(8.5);
          pdf.setTextColor(...cDark);
          pdf.text(displayTitle, marginX, y);

          pdf.setFontSize(8);
          pdf.setTextColor(...cMuted);
          pdf.text(metaLabel, marginX + 115, y, { align: 'right' });

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(8.5);
          pdf.setTextColor(...cRed);
          pdf.text(`-${formatRupiah(tx.jumlah)}`, rightX, y, { align: 'right' });

          y += 3;
          drawLine(y, 0.15, cBorder);
          y += 4.2;
        });
      } else {
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(8.5);
        pdf.setTextColor(...cMuted);
        pdf.text('Tidak ada transaksi mutasi pengeluaran.', marginX, y);
        y += 6;
      }

      y += 5;

      // --- SECTION 3: PORTOFOLIO INVESTASI ---
      checkPageBreak(60);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.5);
      pdf.setTextColor(...cDark);
      pdf.text('3. PORTOFOLIO INVESTASI', marginX, y);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(...cMuted);
      pdf.text('Ringkasan Valuasi & Alokasi Aset', rightX, y, { align: 'right' });

      y += 3;
      drawLine(y, 0.3, cDark);
      y += 5.5;

      const portfolioSummaryRows: Array<{
        label: string;
        value: string;
        color: readonly [number, number, number];
      }> = [
        {
          label: 'Total Kekayaan Bersih (Net Worth)',
          value: formatRupiah(totalAset),
          color: cDark
        },
        {
          label: 'Valuasi Portofolio Investasi',
          value: formatRupiah(totalInvestment),
          color: cDark
        }
      ];

      if (totalModalInvestasi > 0) {
        portfolioSummaryRows.push(
          {
            label: 'Modal Diinvestasikan',
            value: formatRupiah(totalModalInvestasi),
            color: cSubtle
          },
          {
            label: 'Floating Profit / Rugi',
            value: `Rp ${isFloatingPositive ? '+' : '-'}${Math.abs(Math.round(floatingDiff)).toLocaleString('id-ID')} (${isFloatingPositive ? '+' : ''}${floatingPct}%)`,
            color: isFloatingPositive ? cGreen : cRed
          }
        );
      }

      if (momGrowthNominal !== 0) {
        portfolioSummaryRows.push({
          label: 'Pertumbuhan Bulanan (MoM)',
          value: `${momGrowthNominal > 0 ? '+' : ''}${formatRupiah(momGrowthNominal)}${
            momGrowthPct !== 0 ? ` (${momGrowthPct > 0 ? '+' : ''}${momGrowthPct.toFixed(1)}%)` : ''
          }`,
          color: momGrowthNominal >= 0 ? cGreen : cRed
        });
      }

      portfolioSummaryRows.forEach((row) => {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8.5);
        pdf.setTextColor(...cDark);
        pdf.text(row.label, marginX, y);

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.setTextColor(...row.color);
        pdf.text(row.value, rightX, y, { align: 'right' });

        y += 3;
        drawLine(y, 0.15, cBorder);
        y += 4.2;
      });

      y += 2;
      if (activeAssetsSorted.length > 0) {
        checkPageBreak(25);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8);
        pdf.setTextColor(...cSubtle);
        pdf.text('ASET / BROKER', marginX, y);
        pdf.text('MODAL', marginX + 88, y, { align: 'right' });
        pdf.text('VALUASI', marginX + 142, y, { align: 'right' });
        pdf.text('PORSI', rightX, y, { align: 'right' });
        y += 2.5;
        drawLine(y, 0.2, cBorder);
        y += 4.5;

        activeAssetsSorted.forEach((asset) => {
          checkPageBreak(10);
          const val = Number(asset.nilaiAkhirBulan) || 0;
          const modal = Number(asset.depositWd) || 0;
          const pct = totalInvestment > 0 ? (val / totalInvestment) * 100 : 0;

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(8.5);
          pdf.setTextColor(...cDark);
          pdf.text(asset.nama, marginX, y);

          pdf.setFont('helvetica', 'normal');
          pdf.setTextColor(...cSubtle);
          pdf.text(modal > 0 ? formatRupiah(modal) : '-', marginX + 88, y, { align: 'right' });

          pdf.setFont('helvetica', 'bold');
          pdf.setTextColor(...cDark);
          pdf.text(formatRupiah(val), marginX + 142, y, { align: 'right' });

          pdf.setFont('helvetica', 'normal');
          pdf.setTextColor(...cMuted);
          pdf.text(`${pct.toFixed(1)}%`, rightX, y, { align: 'right' });

          y += 3;
          drawLine(y, 0.15, cBorder);
          y += 4.2;
        });
      }

      y += 4;

      // --- SECTION 4: LIKUIDITAS & KETAHANAN KAS ---
      checkPageBreak(25);
      drawLine(y, 0.4, cDark);
      y += 5.5;

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      pdf.setTextColor(...cDark);
      pdf.text(`Cadangan Kas Likuid: ${formatRupiah(liquidCash)}`, marginX, y);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      const evalColor = isSurplus ? cGreen : cRed;
      pdf.setTextColor(evalColor[0], evalColor[1], evalColor[2]);
      pdf.text(
        `Status Evaluasi: ${isSurplus ? 'ARUS KAS SEHAT' : 'DEFISIT TERDETEKSI'}`,
        rightX,
        y,
        { align: 'right' }
      );

      y += 4.5;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(...cMuted);
      pdf.text(
        `Estimasi ketahanan dana operasional sekitar ${monthsRunway} bulan berdasarkan pengeluaran berjalan.`,
        marginX,
        y
      );

      y += 3.5;
      drawLine(y, 0.4, cDark);

      // --- FOOTER ---
      const footerY = pageH - 12;
      drawLine(footerY - 4, 0.2, cBorder);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(...cMuted);
      pdf.text(`Laporan Audit Finansial & Investasi · Periode ${currentSheetName} 2026`, marginX, footerY);
      pdf.text(`Dicetak pada ${formattedDate}`, rightX, footerY, { align: 'right' });

      const fileName = `Laporan-Audit-${currentSheetName.toUpperCase()}-2026.pdf`;
      const pdfBlob = pdf.output('blob');
      const blobUrl = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

      triggerHaptic('success');
    } catch (err: any) {
      console.error('Gagal mengunduh file PDF:', err);
      setExportError('Terjadi kendala saat membuat file PDF. Silakan coba kembali.');
      triggerHaptic('error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
      <div className="relative w-full max-w-[820px] my-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col max-h-[94vh] overflow-hidden">
        {/* Top Action Bar */}
        <div className="px-4 py-3 bg-slate-100/90 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight truncate">
              Laporan Finansial Bulanan
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Periode {currentSheetName} 2026 · Format Audit A4
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {isExportingPdf ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Mengunduh...</span>
                </>
              ) : (
                <>
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Unduh PDF</span>
                </>
              )}
            </button>

            <button
              onClick={() => {
                triggerHaptic('light');
                onClose();
              }}
              className="p-1.5 rounded-lg hover:bg-slate-200/80 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Error banner if any */}
        {exportError && (
          <div className="mx-4 mt-3 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs flex items-center justify-between">
            <span>{exportError}</span>
            <button
              onClick={() => setExportError(null)}
              className="text-rose-600 dark:text-rose-300 font-semibold underline ml-3 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Scrollable A4 Preview Canvas */}
        <div className="p-2.5 sm:p-6 overflow-y-auto bg-slate-100 dark:bg-slate-950 flex justify-center">
          <div
            id="unified-monthly-report-sheet"
            ref={reportRef}
            className="w-full max-w-[740px] bg-white text-slate-900 px-4 py-5 sm:px-10 sm:py-9 shadow-sm border border-slate-200/90 space-y-6 font-sans"
          >
            {/* Document Header */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b-2 border-slate-900 pb-3.5">
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950 uppercase">
                  Laporan Finansial Bulanan
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  Ringkasan Arus Kas & Pertumbuhan Aset
                </p>
              </div>

              <div className="sm:text-right flex sm:flex-col items-center sm:items-end justify-between text-xs">
                <span className="font-mono font-bold text-slate-900 uppercase">
                  {currentSheetName} 2026
                </span>
                <span className="text-[11px] text-slate-500 mt-0.5">
                  {formattedDate}
                </span>
              </div>
            </div>

            {/* 1. ARUS KAS BULANAN (Containerless Audit Table - Zero Truncation) */}
            <section>
              <div className="flex items-baseline justify-between border-b border-slate-900 pb-1.5 mb-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  1. Arus Kas Bulanan
                </h2>
                <span className="text-xs text-slate-600 tabular-nums">
                  Rasio Tabungan:{' '}
                  <strong className={isSurplus ? 'text-slate-950 font-bold' : 'text-red-700 font-bold'}>
                    {savingsRate}%
                  </strong>
                </span>
              </div>

              <div className="divide-y divide-slate-200 border-b border-slate-200 text-xs sm:text-sm">
                <div className="py-2.5 flex items-baseline justify-between gap-4">
                  <div>
                    <span className="font-semibold text-slate-900 block sm:inline">Total Pemasukan</span>
                    <span className="text-[11px] text-slate-500 block sm:inline sm:ml-2">
                      Arus kas masuk berjalan
                    </span>
                  </div>
                  <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                    {formatRupiah(totalIncome)}
                  </span>
                </div>

                <div className="py-2.5 flex items-baseline justify-between gap-4">
                  <div>
                    <span className="font-semibold text-slate-900 block sm:inline">Total Pengeluaran</span>
                    <span className="text-[11px] text-slate-500 block sm:inline sm:ml-2">
                      {spendRate}% dari pemasukan
                    </span>
                  </div>
                  <span className="font-mono font-bold text-red-700 tabular-nums shrink-0">
                    -{formatRupiah(totalExpense)}
                  </span>
                </div>

                <div className="py-2.5 flex items-baseline justify-between gap-4 bg-slate-50/70 -mx-2 px-2">
                  <div>
                    <span className="font-bold text-slate-950 block sm:inline">
                      {isSurplus ? 'Surplus Bersih' : 'Defisit Bersih'}
                    </span>
                    <span className="text-[11px] text-slate-500 block sm:inline sm:ml-2">
                      {isSurplus ? 'Tabungan bersih berjalan' : 'Pengeluaran melebihi pemasukan'}
                    </span>
                  </div>
                  <span
                    className={`font-mono font-extrabold tabular-nums shrink-0 ${
                      isSurplus ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {isSurplus ? '+' : ''}
                    {formatRupiah(netSavings)}
                  </span>
                </div>
              </div>
            </section>

            {/* 2. PENGELUARAN TERBESAR (Containerless Ledger Lists - No Card-in-Card) */}
            <section>
              <div className="flex items-baseline justify-between border-b border-slate-900 pb-1.5 mb-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  2. Pengeluaran Terbesar
                </h2>
                <span className="text-[11px] text-slate-500">
                  {sortedCategories.length} Kategori Utama
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Beban Berdasarkan Kategori */}
                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1.5 mb-1">
                    <span>Beban Berdasarkan Kategori</span>
                    <span>Nominal (Porsi)</span>
                  </div>

                  {sortedCategories.length > 0 ? (
                    <div className="divide-y divide-slate-100 border-b border-slate-200">
                      {sortedCategories.map(([cat, amount]) => {
                        const pct = totalExpense > 0 ? (amount / totalExpense) * 100 : 0;
                        return (
                          <div key={cat} className="py-2 space-y-1">
                            <div className="flex items-baseline justify-between gap-3 text-xs">
                              <span className="font-medium text-slate-800 break-words">
                                {cat}
                              </span>
                              <span className="font-mono tabular-nums shrink-0">
                                <strong className="font-bold text-red-700">{formatRupiah(amount)}</strong>{' '}
                                <span className="text-slate-500 text-[11px]">({pct.toFixed(0)}%)</span>
                              </span>
                            </div>
                            <div className="w-full h-1 bg-slate-100 overflow-hidden">
                              <div
                                className="h-full bg-slate-800"
                                style={{ width: `${Math.min(100, Math.max(3, pct))}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 py-3 border-b border-slate-200">
                      Belum ada data pengeluaran di periode ini.
                    </p>
                  )}
                </div>

                {/* Transaksi Nilai Terbesar */}
                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1.5 mb-1">
                    <span>Transaksi Nilai Terbesar</span>
                    <span>Nominal</span>
                  </div>

                  {topIndividualExpenses.length > 0 ? (
                    <div className="divide-y divide-slate-100 border-b border-slate-200">
                      {topIndividualExpenses.map((tx, idx) => (
                        <div
                          key={tx.id || idx}
                          className="py-2 flex items-baseline justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-900 break-words block">
                              {tx.catatan || tx.kategori}
                            </span>
                            <span className="text-[11px] text-slate-500 block mt-0.5">
                              {tx.kategori} · {tx.akun}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-red-700 tabular-nums shrink-0">
                            -{formatRupiah(tx.jumlah)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 py-3 border-b border-slate-200">
                      Tidak ada transaksi mutasi.
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* 3. PORTOFOLIO INVESTASI (Audit Table Format - Zero Truncation) */}
            <section>
              <div className="flex items-baseline justify-between border-b border-slate-900 pb-1.5 mb-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  3. Portofolio Investasi
                </h2>
                <span className="text-[11px] text-slate-500">
                  Valuasi & Alokasi Aset
                </span>
              </div>

              {/* Ringkasan Portofolio */}
              <div className="divide-y divide-slate-200 border-b border-slate-200 text-xs sm:text-sm mb-4">
                <div className="py-2 flex items-baseline justify-between gap-4">
                  <span className="font-medium text-slate-700">Total Kekayaan Bersih (Net Worth)</span>
                  <span className="font-mono font-bold text-slate-950 tabular-nums shrink-0">
                    {formatRupiah(totalAset)}
                  </span>
                </div>

                <div className="py-2 flex items-baseline justify-between gap-4">
                  <span className="font-medium text-slate-700">Nilai Portofolio Investasi</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                    {formatRupiah(totalInvestment)}
                  </span>
                </div>

                {totalModalInvestasi > 0 && (
                  <>
                    <div className="py-2 flex items-baseline justify-between gap-4">
                      <span className="font-medium text-slate-700">Modal Diinvestasikan</span>
                      <span className="font-mono font-semibold text-slate-800 tabular-nums shrink-0">
                        {formatRupiah(totalModalInvestasi)}
                      </span>
                    </div>
                    <div className="py-2 flex items-baseline justify-between gap-4">
                      <span className="font-medium text-slate-700">Floating Profit / Rugi</span>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          isFloatingPositive ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        Rp {isFloatingPositive ? '+' : '-'}
                        {Math.abs(Math.round(floatingDiff)).toLocaleString('id-ID')} (
                        {isFloatingPositive ? `+${floatingPct}%` : `${floatingPct}%`})
                      </span>
                    </div>
                  </>
                )}

                {momGrowthNominal !== 0 && (
                  <div className="py-2 flex items-baseline justify-between gap-4">
                    <span className="font-medium text-slate-700">Pertumbuhan Bulanan (MoM)</span>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        momGrowthNominal > 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {momGrowthNominal > 0 ? '+' : ''}
                      {formatRupiah(momGrowthNominal)}
                      {momGrowthPct !== 0 && ` (${momGrowthPct > 0 ? '+' : ''}${momGrowthPct.toFixed(1)}%)`}
                    </span>
                  </div>
                )}
              </div>

              {/* Tabel Rincian Alokasi Aset */}
              {activeAssetsSorted.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-1.5 pr-2">Aset / Broker</th>
                        <th className="py-1.5 px-2 text-right">Modal</th>
                        <th className="py-1.5 px-2 text-right">Valuasi</th>
                        <th className="py-1.5 pl-2 text-right">Porsi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 border-b border-slate-200 tabular-nums">
                      {activeAssetsSorted.map((asset) => {
                        const val = Number(asset.nilaiAkhirBulan) || 0;
                        const modal = Number(asset.depositWd) || 0;
                        const pct = totalInvestment > 0 ? (val / totalInvestment) * 100 : 0;
                        return (
                          <tr key={asset.nama}>
                            <td className="py-2 pr-2 font-semibold text-slate-900">
                              {asset.nama}
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-slate-600 whitespace-nowrap">
                              {modal > 0 ? formatRupiah(modal) : '-'}
                            </td>
                            <td className="py-2 px-2 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                              {formatRupiah(val)}
                            </td>
                            <td className="py-2 pl-2 text-right font-mono text-slate-600 whitespace-nowrap">
                              {pct.toFixed(1)}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-500 py-2 border-b border-slate-200">
                  Belum ada aset investasi aktif terdaftar.
                </p>
              )}
            </section>

            {/* 4. RINGKASAN LIKUIDITAS & EVALUASI AUDIT */}
            <section className="pt-1">
              <div className="border-y-2 border-slate-900 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-950 tabular-nums">
                    Cadangan Kas Likuid: <span className="font-mono">{formatRupiah(liquidCash)}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Estimasi ketahanan dana operasional sekitar <strong>{monthsRunway} bulan</strong> pengeluaran.
                  </p>
                </div>

                <div className="sm:text-right flex sm:flex-col items-baseline sm:items-end justify-between gap-2 shrink-0">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                    Status Evaluasi
                  </span>
                  <span
                    className={`text-xs font-extrabold uppercase tracking-wider ${
                      isSurplus ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {isSurplus ? 'Arus Kas Sehat' : 'Defisit Terdeteksi'}
                  </span>
                </div>
              </div>
            </section>

            {/* Document Footer */}
            <div className="pt-1 flex items-center justify-between text-[10px] text-slate-500">
              <span>Laporan Audit Finansial & Investasi · {currentSheetName} 2026</span>
              <span>Dokumen Standar A4</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
