import React, { useState, useId, useEffect } from 'react';
import { Landmark, Wallet, TrendingUp, Banknote } from 'lucide-react';

interface BankLogoProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

interface BankBrandMeta {
  domain?: string;
  customPngUrl?: string;
  customSvg?: 'bca';
  shortLabel: string;
  bgColor: string;
  textColor: string;
  type: 'bank' | 'wallet' | 'invest' | 'cash';
}

interface BrandRule {
  match: (fullLower: string, primaryLower: string, tokens: string[]) => boolean;
  meta: BankBrandMeta;
}

function hasWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(text);
}

/**
 * Extracts the primary brand segment from compound pocket names like:
 * "Jago-Listrik" -> "jago"
 * "Blu BCA - Savings" -> "blu bca"
 * "Mandiri (Operasional)" -> "mandiri"
 */
function extractPrimaryBrandSegment(rawName: string): string {
  const trimmed = (rawName || '').trim();
  if (!trimmed) return '';
  const split = trimmed.split(/\s*[-–—:|/(]\s*/)[0]?.trim() || trimmed;
  return split.toLowerCase();
}

const BRAND_RULES: BrandRule[] = [
  // Blu by BCA Digital (must be evaluated before generic BCA)
  {
    match: (n) => hasWord(n, 'blu') || n.includes('blu bca') || n.includes('blubca') || n.includes('bca digital'),
    meta: {
      shortLabel: 'blu',
      bgColor: 'bg-[#00b5cc]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Bank BCA — crisp inline vector SVG badge
  {
    match: (n) => hasWord(n, 'bca') || n.includes('bank bca'),
    meta: {
      customSvg: 'bca',
      shortLabel: 'BCA',
      bgColor: 'bg-[#005baa]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Bank Jago (matches Jago-Listrik, Jago-Transport, Jago-Entertainment, Bank Jago, Jago Syariah)
  {
    match: (n) => n.includes('jago'),
    meta: {
      domain: 'jago.com',
      shortLabel: 'Jago',
      bgColor: 'bg-[#f59e0b]',
      textColor: 'text-slate-950',
      type: 'bank'
    }
  },
  // SeaBank
  {
    match: (n) => n.includes('seabank') || n.includes('sea bank'),
    meta: {
      shortLabel: 'Sea',
      bgColor: 'bg-[#f97316]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Allo Bank
  {
    match: (n) => hasWord(n, 'allo') || n.includes('allobank') || n.includes('allo bank'),
    meta: {
      shortLabel: 'allo',
      bgColor: 'bg-[#1e3a8a]',
      textColor: 'text-amber-300',
      type: 'bank'
    }
  },
  // Krom Bank
  {
    match: (n) => hasWord(n, 'krom') || n.includes('krombank'),
    meta: {
      domain: 'krom.id',
      shortLabel: 'KROM',
      bgColor: 'bg-[#18181b]',
      textColor: 'text-lime-400',
      type: 'bank'
    }
  },
  // Superbank
  {
    match: (n) => n.includes('superbank') || n.includes('super bank'),
    meta: {
      domain: 'superbank.id',
      shortLabel: 'SB',
      bgColor: 'bg-[#10b981]',
      textColor: 'text-slate-950',
      type: 'bank'
    }
  },
  // Bank Saqu
  {
    match: (n) => hasWord(n, 'saqu') || n.includes('banksaqu'),
    meta: {
      domain: 'banksaqu.co.id',
      shortLabel: 'SAQU',
      bgColor: 'bg-[#14b8a6]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Jenius / BTPN / SMBC
  {
    match: (n) => n.includes('jenius') || hasWord(n, 'btpn') || hasWord(n, 'smbc'),
    meta: {
      domain: 'jenius.com',
      shortLabel: 'JEN',
      bgColor: 'bg-[#00a9e0]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Bank Neo Commerce (BNC / Neobank)
  {
    match: (n) => n.includes('neobank') || hasWord(n, 'neo') || hasWord(n, 'bnc'),
    meta: {
      domain: 'bankneocommerce.co.id',
      shortLabel: 'NEO',
      bgColor: 'bg-[#eab308]',
      textColor: 'text-slate-950',
      type: 'bank'
    }
  },
  // LINE Bank / Hana Bank
  {
    match: (n) => n.includes('line bank') || n.includes('linebank') || hasWord(n, 'hana'),
    meta: {
      domain: 'linebank.co.id',
      shortLabel: 'LINE',
      bgColor: 'bg-[#06c755]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Bank Aladin Syariah
  {
    match: (n) => n.includes('aladin'),
    meta: {
      domain: 'aladinbank.id',
      shortLabel: 'ALD',
      bgColor: 'bg-[#0ea5e9]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Hibank
  {
    match: (n) => n.includes('hibank'),
    meta: {
      domain: 'hibank.co.id',
      shortLabel: 'hi',
      bgColor: 'bg-[#f97316]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Bank Mandiri / Livin
  {
    match: (n) => n.includes('mandiri') || n.includes('livin'),
    meta: {
      domain: 'bankmandiri.co.id',
      shortLabel: 'MDR',
      bgColor: 'bg-[#003d79]',
      textColor: 'text-amber-400',
      type: 'bank'
    }
  },
  // Bank BRI / BRImo
  {
    match: (n) => hasWord(n, 'bri') || n.includes('brimo') || n.includes('brizzi'),
    meta: {
      domain: 'bri.co.id',
      shortLabel: 'BRI',
      bgColor: 'bg-[#00529c]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Bank BNI / Wondr
  {
    match: (n) => hasWord(n, 'bni') || n.includes('wondr') || n.includes('tapcash'),
    meta: {
      domain: 'bni.co.id',
      shortLabel: 'BNI',
      bgColor: 'bg-[#006677]',
      textColor: 'text-orange-400',
      type: 'bank'
    }
  },
  // Bank Syariah Indonesia (BSI / Byond)
  {
    match: (n) => hasWord(n, 'bsi') || n.includes('byond') || n.includes('bank syariah'),
    meta: {
      domain: 'bankbsi.co.id',
      shortLabel: 'BSI',
      bgColor: 'bg-[#00a39d]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Bank BTN
  {
    match: (n) => hasWord(n, 'btn'),
    meta: {
      domain: 'btn.co.id',
      shortLabel: 'BTN',
      bgColor: 'bg-[#0055a5]',
      textColor: 'text-amber-300',
      type: 'bank'
    }
  },
  // CIMB Niaga / OCTO
  {
    match: (n) => n.includes('cimb') || hasWord(n, 'octo'),
    meta: {
      domain: 'cimbniaga.co.id',
      shortLabel: 'CIMB',
      bgColor: 'bg-[#b91c1c]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Permata Bank
  {
    match: (n) => n.includes('permata'),
    meta: {
      domain: 'permatabank.com',
      shortLabel: 'PMT',
      bgColor: 'bg-[#15803d]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Bank Danamon
  {
    match: (n) => n.includes('danamon'),
    meta: {
      domain: 'danamon.co.id',
      shortLabel: 'DNM',
      bgColor: 'bg-[#f59e0b]',
      textColor: 'text-slate-950',
      type: 'bank'
    }
  },
  // OCBC / Nyala
  {
    match: (n) => n.includes('ocbc') || hasWord(n, 'nyala'),
    meta: {
      domain: 'ocbc.id',
      shortLabel: 'OCBC',
      bgColor: 'bg-[#dc2626]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Maybank
  {
    match: (n) => n.includes('maybank'),
    meta: {
      domain: 'maybank.co.id',
      shortLabel: 'MBB',
      bgColor: 'bg-[#facc15]',
      textColor: 'text-slate-950',
      type: 'bank'
    }
  },
  // Panin Bank
  {
    match: (n) => n.includes('panin'),
    meta: {
      domain: 'panin.co.id',
      shortLabel: 'PAN',
      bgColor: 'bg-[#0284c7]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Bank Mega
  {
    match: (n) => hasWord(n, 'mega') || n.includes('bank mega') || n.includes('m-smile'),
    meta: {
      domain: 'bankmega.com',
      shortLabel: 'MEGA',
      bgColor: 'bg-[#ea580c]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // DBS / Digibank
  {
    match: (n) => hasWord(n, 'dbs') || n.includes('digibank'),
    meta: {
      domain: 'dbs.id',
      shortLabel: 'DBS',
      bgColor: 'bg-[#e11d48]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // UOB / TMRW
  {
    match: (n) => hasWord(n, 'uob') || hasWord(n, 'tmrw'),
    meta: {
      domain: 'uob.co.id',
      shortLabel: 'UOB',
      bgColor: 'bg-[#1e3a8a]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // HSBC
  {
    match: (n) => hasWord(n, 'hsbc'),
    meta: {
      domain: 'hsbc.co.id',
      shortLabel: 'HSBC',
      bgColor: 'bg-[#dc2626]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Standard Chartered
  {
    match: (n) => n.includes('standard chartered') || hasWord(n, 'stanchart'),
    meta: {
      domain: 'sc.com',
      shortLabel: 'SCB',
      bgColor: 'bg-[#0f766e]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Bank Muamalat
  {
    match: (n) => n.includes('muamalat'),
    meta: {
      domain: 'bankmuamalat.co.id',
      shortLabel: 'BMI',
      bgColor: 'bg-[#7e22ce]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Bank Sinarmas
  {
    match: (n) => n.includes('sinarmas'),
    meta: {
      domain: 'banksinarmas.com',
      shortLabel: 'BSIM',
      bgColor: 'bg-[#dc2626]',
      textColor: 'text-white',
      type: 'bank'
    }
  },
  // Bank BJB / DKI / Jateng / Jatim
  {
    match: (n) => hasWord(n, 'bjb'),
    meta: {
      domain: 'bankbjb.co.id',
      shortLabel: 'BJB',
      bgColor: 'bg-[#0369a1]',
      textColor: 'text-amber-300',
      type: 'bank'
    }
  },
  {
    match: (n) => n.includes('bank dki') || hasWord(n, 'jakone'),
    meta: {
      domain: 'bankdki.co.id',
      shortLabel: 'DKI',
      bgColor: 'bg-[#dc2626]',
      textColor: 'text-white',
      type: 'bank'
    }
  },

  // --- E-WALLETS & GLOBAL PAYMENT APPS ---
  {
    match: (n) => n.includes('gopay') || n.includes('gojek'),
    meta: {
      domain: 'gopay.co.id',
      shortLabel: 'GP',
      bgColor: 'bg-[#00aed6]',
      textColor: 'text-white',
      type: 'wallet'
    }
  },
  {
    match: (n) => hasWord(n, 'ovo'),
    meta: {
      domain: 'ovo.id',
      shortLabel: 'OVO',
      bgColor: 'bg-[#4c3494]',
      textColor: 'text-white',
      type: 'wallet'
    }
  },
  // DANA e-wallet (strictly exclude "Dana Darurat" so emergency fund doesn't get DANA e-wallet logo)
  {
    match: (n) => hasWord(n, 'dana') && !n.includes('dana darurat'),
    meta: {
      domain: 'dana.id',
      shortLabel: 'DANA',
      bgColor: 'bg-[#118eea]',
      textColor: 'text-white',
      type: 'wallet'
    }
  },
  {
    match: (n) => n.includes('shopee') || hasWord(n, 'spay'),
    meta: {
      domain: 'shopeepay.co.id',
      shortLabel: 'SPay',
      bgColor: 'bg-[#ee4d2d]',
      textColor: 'text-white',
      type: 'wallet'
    }
  },
  {
    match: (n) => n.includes('linkaja'),
    meta: {
      domain: 'linkaja.id',
      shortLabel: 'Link',
      bgColor: 'bg-[#e11d48]',
      textColor: 'text-white',
      type: 'wallet'
    }
  },
  {
    match: (n) => n.includes('isaku') || n.includes('i.saku'),
    meta: {
      domain: 'isaku.id',
      shortLabel: 'iSK',
      bgColor: 'bg-[#2563eb]',
      textColor: 'text-white',
      type: 'wallet'
    }
  },
  {
    match: (n) => n.includes('astrapay'),
    meta: {
      domain: 'astrapay.com',
      shortLabel: 'APay',
      bgColor: 'bg-[#1d4ed8]',
      textColor: 'text-white',
      type: 'wallet'
    }
  },
  {
    match: (n) => hasWord(n, 'flip'),
    meta: {
      domain: 'flip.id',
      shortLabel: 'Flip',
      bgColor: 'bg-[#fd6542]',
      textColor: 'text-white',
      type: 'wallet'
    }
  },
  {
    match: (n) => n.includes('paypal'),
    meta: {
      domain: 'paypal.com',
      shortLabel: 'PP',
      bgColor: 'bg-[#003087]',
      textColor: 'text-white',
      type: 'wallet'
    }
  },
  {
    match: (n) => hasWord(n, 'wise') || n.includes('transferwise'),
    meta: {
      domain: 'wise.com',
      shortLabel: 'WISE',
      bgColor: 'bg-[#9fe870]',
      textColor: 'text-slate-950',
      type: 'wallet'
    }
  },
  {
    match: (n) => n.includes('revolut'),
    meta: {
      domain: 'revolut.com',
      shortLabel: 'REV',
      bgColor: 'bg-[#18181b]',
      textColor: 'text-white',
      type: 'wallet'
    }
  },
  {
    match: (n) => n.includes('flazz') || n.includes('e-money') || n.includes('emoney'),
    meta: {
      shortLabel: 'CARD',
      bgColor: 'bg-[#0284c7]',
      textColor: 'text-white',
      type: 'wallet'
    }
  },

  // --- INVESTMENT, BROKERS, GOLD & CRYPTO ---
  {
    match: (n) => n.includes('pluang'),
    meta: {
      domain: 'pluang.com',
      shortLabel: 'PLG',
      bgColor: 'bg-[#1d4ed8]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('bibit'),
    meta: {
      domain: 'bibit.id',
      shortLabel: 'BBT',
      bgColor: 'bg-[#16a34a]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('stockbit'),
    meta: {
      domain: 'stockbit.com',
      shortLabel: 'STB',
      bgColor: 'bg-[#0f172a]',
      textColor: 'text-emerald-400',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('ajaib'),
    meta: {
      domain: 'ajaib.co.id',
      shortLabel: 'AJB',
      bgColor: 'bg-[#2563eb]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('bareksa'),
    meta: {
      domain: 'bareksa.com',
      shortLabel: 'BRK',
      bgColor: 'bg-[#15803d]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => hasWord(n, 'ipot') || n.includes('indopremier'),
    meta: {
      domain: 'indopremier.com',
      shortLabel: 'IPOT',
      bgColor: 'bg-[#7c3aed]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('mirae'),
    meta: {
      domain: 'miraeasset.co.id',
      shortLabel: 'MRA',
      bgColor: 'bg-[#ea580c]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('gotrade'),
    meta: {
      domain: 'heygotrade.com',
      shortLabel: 'GTR',
      bgColor: 'bg-[#16a34a]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('nanovest'),
    meta: {
      domain: 'nanovest.io',
      shortLabel: 'NANO',
      bgColor: 'bg-[#2563eb]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('binance'),
    meta: {
      domain: 'binance.com',
      shortLabel: 'BNB',
      bgColor: 'bg-[#f0b90b]',
      textColor: 'text-slate-950',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('pintu'),
    meta: {
      domain: 'pintu.co.id',
      shortLabel: 'PNT',
      bgColor: 'bg-[#18181b]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('indodax'),
    meta: {
      domain: 'indodax.com',
      shortLabel: 'IDX',
      bgColor: 'bg-[#0284c7]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('tokocrypto'),
    meta: {
      domain: 'tokocrypto.com',
      shortLabel: 'TKO',
      bgColor: 'bg-[#16a34a]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => hasWord(n, 'reku'),
    meta: {
      domain: 'reku.id',
      shortLabel: 'REKU',
      bgColor: 'bg-[#1d4ed8]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('bybit'),
    meta: {
      domain: 'bybit.com',
      shortLabel: 'BYB',
      bgColor: 'bg-[#18181b]',
      textColor: 'text-amber-400',
      type: 'invest'
    }
  },
  {
    match: (n) => hasWord(n, 'okx'),
    meta: {
      domain: 'okx.com',
      shortLabel: 'OKX',
      bgColor: 'bg-[#0f172a]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('coinbase'),
    meta: {
      domain: 'coinbase.com',
      shortLabel: 'CB',
      bgColor: 'bg-[#0052ff]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('pegadaian'),
    meta: {
      domain: 'pegadaian.co.id',
      shortLabel: 'PGD',
      bgColor: 'bg-[#00ab4e]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  {
    match: (n) => n.includes('treasury') || n.includes('antam') || n.includes('emas') || n.includes('gold'),
    meta: {
      shortLabel: 'AU',
      bgColor: 'bg-[#d97706]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  // Generic Investasi / Portfolio
  {
    match: (n) => n.includes('invest') || n.includes('saham') || n.includes('reksadana') || n.includes('crypto') || n.includes('kripto') || n.includes('valas'),
    meta: {
      domain: 'pluang.com',
      shortLabel: 'INV',
      bgColor: 'bg-[#2563eb]',
      textColor: 'text-white',
      type: 'invest'
    }
  },
  // Cash / Tunai
  {
    match: (n) => hasWord(n, 'cash') || n.includes('tunai') || n.includes('dompet'),
    meta: {
      shortLabel: 'CASH',
      bgColor: 'bg-[#059669]',
      textColor: 'text-white',
      type: 'cash'
    }
  }
];

const FALLBACK_PALETTE = [
  { bg: 'bg-[#2563eb]', text: 'text-white' },
  { bg: 'bg-[#0f766e]', text: 'text-white' },
  { bg: 'bg-[#4f46e5]', text: 'text-white' },
  { bg: 'bg-[#0284c7]', text: 'text-white' },
  { bg: 'bg-[#7c3aed]', text: 'text-white' },
  { bg: 'bg-[#d97706]', text: 'text-white' },
  { bg: 'bg-[#059669]', text: 'text-white' },
  { bg: 'bg-[#e11d48]', text: 'text-white' }
];

function resolveBankBrand(rawName: string): BankBrandMeta {
  const fullLower = (rawName || '').toLowerCase().trim();
  const primaryLower = extractPrimaryBrandSegment(rawName);
  const tokens = fullLower.split(/[^a-z0-9]+/).filter(Boolean);

  for (const rule of BRAND_RULES) {
    if (rule.match(fullLower, primaryLower, tokens)) {
      return rule.meta;
    }
  }

  // Smart deterministic fallback monogram derived from the primary brand segment (ignoring "Bank" prefix)
  const cleanBrand = primaryLower.replace(/^bank\s+/i, '').trim() || fullLower || 'bk';
  const brandWords = cleanBrand.split(/\s+/).filter(Boolean);
  let shortLabel = 'BK';
  if (brandWords.length >= 2) {
    shortLabel = (brandWords[0][0] + brandWords[1][0]).toUpperCase();
  } else if (brandWords.length === 1) {
    shortLabel = brandWords[0].slice(0, 3).toUpperCase();
  }

  let hash = 0;
  for (let i = 0; i < cleanBrand.length; i++) {
    hash = (hash * 31 + cleanBrand.charCodeAt(i)) >>> 0;
  }
  const palette = FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];

  return {
    shortLabel,
    bgColor: palette.bg,
    textColor: palette.text,
    type: 'bank'
  };
}

export const BankLogo: React.FC<BankLogoProps> = ({
  name,
  size = 'sm',
  className = ''
}) => {
  const [imgError, setImgError] = useState(false);
  const svgUid = useId();
  const brand = resolveBankBrand(name);

  // Reset image error state whenever the wallet name updates (e.g. synced from Google Sheets)
  useEffect(() => {
    setImgError(false);
  }, [name]);

  const sizeClasses =
    size === 'lg'
      ? 'w-8 h-8 rounded-lg text-[10px]'
      : size === 'md'
      ? 'w-7 h-7 rounded-lg text-[9px]'
      : 'w-6 h-6 rounded-md text-[8px]';

  if (brand.customSvg === 'bca') {
    const gradId = `bca-grad-${svgUid}`;
    return (
      <div
        className={`${sizeClasses} overflow-hidden shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] ${className}`}
        title={name}
        aria-label={name}
      >
        <svg
          viewBox="0 0 40 40"
          className="w-full h-full block"
          shapeRendering="geometricPrecision"
          role="img"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0068C2" />
              <stop offset="100%" stopColor="#00448A" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          {/* Stylized crisp BCA twin-petal floral emblem */}
          <g fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" opacity="0.95">
            <path d="M12.5 14.5C14.8 9.2 19.6 9.2 20 13.8C20.4 9.2 25.2 9.2 27.5 14.5" />
            <path d="M15.8 14.5C17.2 12.6 18.8 12.6 20 14.2C21.2 12.6 22.8 12.6 24.2 14.5" />
          </g>
          {/* Crisp italic bold BCA wordmark */}
          <text
            x="20"
            y="30.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
            fontSize="14"
            fontWeight="900"
            fontStyle="italic"
            letterSpacing="-0.4"
          >
            BCA
          </text>
        </svg>
      </div>
    );
  }

  const pngUrl =
    brand.customPngUrl ||
    (brand.domain
      ? `https://www.google.com/s2/favicons?domain=${brand.domain}&sz=128`
      : undefined);

  if (pngUrl && !imgError) {
    return (
      <img
        src={pngUrl}
        alt={name}
        title={name}
        className={`${sizeClasses} object-contain shrink-0 ${className}`}
        loading="lazy"
        onLoad={(e) => {
          // Google s2/favicons returns a 16x16 generic globe when no real icon exists
          if (e.currentTarget.naturalWidth <= 16) {
            setImgError(true);
          }
        }}
        onError={() => setImgError(true)}
      />
    );
  }

  return (
    <div
      className={`${sizeClasses} ${brand.bgColor} ${brand.textColor} font-extrabold tracking-tight flex items-center justify-center shrink-0 ${className}`}
      title={name}
    >
      {brand.type === 'cash' ? (
        <Banknote className="w-4 h-4" />
      ) : brand.shortLabel ? (
        <span>{brand.shortLabel}</span>
      ) : brand.type === 'invest' ? (
        <TrendingUp className="w-3.5 h-3.5" />
      ) : brand.type === 'wallet' ? (
        <Wallet className="w-3.5 h-3.5" />
      ) : (
        <Landmark className="w-3.5 h-3.5" />
      )}
    </div>
  );
};
