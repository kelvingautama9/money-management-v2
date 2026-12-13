import React, { useState, useId } from 'react';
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

function resolveBankBrand(rawName: string): BankBrandMeta {
  const n = (rawName || '').toLowerCase().trim();

  // Blu by BCA Digital (must check before generic 'bca')
  if (n.includes('blu')) {
    return {
      shortLabel: 'blu',
      bgColor: 'bg-[#00b5cc]',
      textColor: 'text-white',
      type: 'bank'
    };
  }

  // Bank BCA — crisp vector SVG logo (no blurry low-res favicon)
  if (n.includes('bca')) {
    return {
      customSvg: 'bca',
      shortLabel: 'BCA',
      bgColor: 'bg-[#005baa]',
      textColor: 'text-white',
      type: 'bank'
    };
  }

  // SeaBank
  if (n.includes('seabank') || n.includes('sea bank')) {
    return {
      shortLabel: 'Sea',
      bgColor: 'bg-[#f97316]',
      textColor: 'text-white',
      type: 'bank'
    };
  }

  // Allo Bank
  if (n.includes('allo')) {
    return {
      shortLabel: 'allo',
      bgColor: 'bg-[#1e3a8a]',
      textColor: 'text-amber-300',
      type: 'bank'
    };
  }

  // Bank Jago
  if (n.includes('jago')) {
    return {
      domain: 'jago.com',
      shortLabel: 'Jago',
      bgColor: 'bg-[#f59e0b]',
      textColor: 'text-slate-950',
      type: 'bank'
    };
  }

  // Bank Mandiri / Livin
  if (n.includes('mandiri') || n.includes('livin')) {
    return {
      domain: 'bankmandiri.co.id',
      shortLabel: 'MDR',
      bgColor: 'bg-[#003d79]',
      textColor: 'text-amber-400',
      type: 'bank'
    };
  }

  // Bank BRI
  if (n.includes('bri')) {
    return {
      domain: 'bri.co.id',
      shortLabel: 'BRI',
      bgColor: 'bg-[#00529c]',
      textColor: 'text-white',
      type: 'bank'
    };
  }

  // Bank BNI
  if (n.includes('bni') || n.includes('wondr')) {
    return {
      domain: 'bni.co.id',
      shortLabel: 'BNI',
      bgColor: 'bg-[#006677]',
      textColor: 'text-orange-400',
      type: 'bank'
    };
  }

  // Bank Syariah Indonesia (BSI)
  if (n.includes('bsi') || n.includes('syariah')) {
    return {
      domain: 'bankbsi.co.id',
      shortLabel: 'BSI',
      bgColor: 'bg-[#00a39d]',
      textColor: 'text-white',
      type: 'bank'
    };
  }

  // CIMB Niaga
  if (n.includes('cimb')) {
    return {
      domain: 'cimbniaga.co.id',
      shortLabel: 'CIMB',
      bgColor: 'bg-[#b91c1c]',
      textColor: 'text-white',
      type: 'bank'
    };
  }

  // Permata Bank
  if (n.includes('permata')) {
    return {
      domain: 'permatabank.com',
      shortLabel: 'PMT',
      bgColor: 'bg-[#15803d]',
      textColor: 'text-white',
      type: 'bank'
    };
  }

  // Bank Neo Commerce (BNC)
  if (n.includes('neo') || n.includes('bnc')) {
    return {
      domain: 'bankneocommerce.co.id',
      shortLabel: 'NEO',
      bgColor: 'bg-[#eab308]',
      textColor: 'text-slate-950',
      type: 'bank'
    };
  }

  // Superbank
  if (n.includes('superbank')) {
    return {
      domain: 'superbank.id',
      shortLabel: 'SB',
      bgColor: 'bg-[#10b981]',
      textColor: 'text-slate-950',
      type: 'bank'
    };
  }

  // GoPay
  if (n.includes('gopay')) {
    return {
      domain: 'gopay.co.id',
      shortLabel: 'GP',
      bgColor: 'bg-[#00aed6]',
      textColor: 'text-white',
      type: 'wallet'
    };
  }

  // OVO
  if (n.includes('ovo')) {
    return {
      domain: 'ovo.id',
      shortLabel: 'OVO',
      bgColor: 'bg-[#4c3494]',
      textColor: 'text-white',
      type: 'wallet'
    };
  }

  // DANA
  if (n.includes('dana')) {
    return {
      domain: 'dana.id',
      shortLabel: 'DANA',
      bgColor: 'bg-[#118eea]',
      textColor: 'text-white',
      type: 'wallet'
    };
  }

  // ShopeePay
  if (n.includes('shopee')) {
    return {
      domain: 'shopeepay.co.id',
      shortLabel: 'SPay',
      bgColor: 'bg-[#ee4d2d]',
      textColor: 'text-white',
      type: 'wallet'
    };
  }

  // Pluang
  if (n.includes('pluang')) {
    return {
      domain: 'pluang.com',
      shortLabel: 'PLG',
      bgColor: 'bg-[#1d4ed8]',
      textColor: 'text-white',
      type: 'invest'
    };
  }

  // Bibit
  if (n.includes('bibit')) {
    return {
      domain: 'bibit.id',
      shortLabel: 'BBT',
      bgColor: 'bg-[#16a34a]',
      textColor: 'text-white',
      type: 'invest'
    };
  }

  // Stockbit
  if (n.includes('stockbit')) {
    return {
      domain: 'stockbit.com',
      shortLabel: 'STB',
      bgColor: 'bg-[#0f172a]',
      textColor: 'text-emerald-400',
      type: 'invest'
    };
  }

  // Ajaib
  if (n.includes('ajaib')) {
    return {
      domain: 'ajaib.co.id',
      shortLabel: 'AJB',
      bgColor: 'bg-[#2563eb]',
      textColor: 'text-white',
      type: 'invest'
    };
  }

  // Generic Investasi / Portfolio
  if (n.includes('invest')) {
    return {
      domain: 'pluang.com',
      shortLabel: 'INV',
      bgColor: 'bg-[#2563eb]',
      textColor: 'text-white',
      type: 'invest'
    };
  }

  // Cash / Tunai
  if (n.includes('cash') || n.includes('tunai') || n.includes('dompet')) {
    return {
      shortLabel: 'CASH',
      bgColor: 'bg-[#059669]',
      textColor: 'text-white',
      type: 'cash'
    };
  }

  return {
    shortLabel: (rawName || 'BK').slice(0, 3).toUpperCase(),
    bgColor: 'bg-[#2563eb]',
    textColor: 'text-white',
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
