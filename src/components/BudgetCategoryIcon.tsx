import React, { useId } from 'react';

interface BudgetCategoryIconProps {
  name: string;
  isDark?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

type CategoryKind =
  | 'electric'
  | 'transport'
  | 'entertainment'
  | 'social'
  | 'food'
  | 'shopping'
  | 'health'
  | 'bill'
  | 'family'
  | 'default';

function detectCategoryKind(rawName: string): CategoryKind {
  const n = (rawName || '').toLowerCase();
  if (/(listrik|pln|rumah|token|electric|power|air|pdam|wifi|internet)/.test(n)) {
    return 'electric';
  }
  if (/(transport|bensin|mobil|motor|ojek|grab|gojek|parkir|tol|commute|kendaraan)/.test(n)) {
    return 'transport';
  }
  if (/(entertain|hiburan|game|gaming|nonton|bioskop|netflix|spotify|hobi|hobby|musik)/.test(n)) {
    return 'entertainment';
  }
  if (/(social|sosial|love|date|dating|pacar|couple|charity|sedekah|donasi|hadiah|gift|teman|nongkrong)/.test(n)) {
    return 'social';
  }
  if (/(makan|jajan|food|drink|kopi|coffee|minum|kuliner|resto|snack|bulanan)/.test(n)) {
    return 'food';
  }
  if (/(belanja|shop|shopping|care|personal|skincare|baju|fashion|outfit)/.test(n)) {
    return 'shopping';
  }
  if (/(sehat|kesehatan|health|obat|dokter|gym|fitness|olahraga|medis)/.test(n)) {
    return 'health';
  }
  if (/(cicilan|paylat|kredit|tagihan|bill|pajak|utang|pinjam)/.test(n)) {
    return 'bill';
  }
  if (/(family|keluarga|orang tua|ortu|anak|istri|suami)/.test(n)) {
    return 'family';
  }
  return 'default';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { box: string; svg: string }> = {
  sm: { box: 'w-9 h-9 rounded-xl', svg: 'w-5 h-5' },
  md: { box: 'w-10 h-10 rounded-xl', svg: 'w-6 h-6' },
  lg: { box: 'w-11 h-11 rounded-2xl', svg: 'w-6 h-6' }
};

export const BudgetCategoryIcon: React.FC<BudgetCategoryIconProps> = ({
  name,
  isDark = false,
  size = 'md'
}) => {
  const uid = useId().replace(/:/g, '');
  const kind = detectCategoryKind(name);
  const dims = SIZE_CLASSES[size];

  const tileClasses: Record<CategoryKind, string> = {
    electric: isDark
      ? 'bg-gradient-to-br from-amber-500/20 via-yellow-500/15 to-orange-500/20 ring-1 ring-amber-400/25'
      : 'bg-gradient-to-br from-amber-50 via-yellow-50 to-orange-100/80 ring-1 ring-amber-200/70',
    transport: isDark
      ? 'bg-gradient-to-br from-sky-500/20 via-blue-500/15 to-indigo-500/20 ring-1 ring-sky-400/25'
      : 'bg-gradient-to-br from-sky-50 via-blue-50 to-indigo-100/80 ring-1 ring-sky-200/75',
    entertainment: isDark
      ? 'bg-gradient-to-br from-violet-500/20 via-purple-500/15 to-fuchsia-500/20 ring-1 ring-violet-400/25'
      : 'bg-gradient-to-br from-violet-50 via-purple-50 to-fuchsia-100/75 ring-1 ring-violet-200/75',
    social: isDark
      ? 'bg-gradient-to-br from-rose-500/20 via-pink-500/15 to-red-500/20 ring-1 ring-rose-400/25'
      : 'bg-gradient-to-br from-rose-50 via-pink-50 to-red-100/70 ring-1 ring-rose-200/75',
    food: isDark
      ? 'bg-gradient-to-br from-orange-500/20 via-amber-500/15 to-red-500/20 ring-1 ring-orange-400/25'
      : 'bg-gradient-to-br from-orange-50 via-amber-50 to-red-100/70 ring-1 ring-orange-200/75',
    shopping: isDark
      ? 'bg-gradient-to-br from-teal-500/20 via-emerald-500/15 to-cyan-500/20 ring-1 ring-teal-400/25'
      : 'bg-gradient-to-br from-teal-50 via-emerald-50 to-cyan-100/75 ring-1 ring-teal-200/75',
    health: isDark
      ? 'bg-gradient-to-br from-emerald-500/20 via-green-500/15 to-teal-500/20 ring-1 ring-emerald-400/25'
      : 'bg-gradient-to-br from-emerald-50 via-green-50 to-teal-100/75 ring-1 ring-emerald-200/75',
    bill: isDark
      ? 'bg-gradient-to-br from-cyan-500/20 via-blue-500/15 to-indigo-500/20 ring-1 ring-cyan-400/25'
      : 'bg-gradient-to-br from-cyan-50 via-sky-50 to-blue-100/75 ring-1 ring-cyan-200/75',
    family: isDark
      ? 'bg-gradient-to-br from-pink-500/20 via-amber-500/15 to-orange-500/20 ring-1 ring-pink-400/25'
      : 'bg-gradient-to-br from-pink-50 via-rose-50 to-amber-100/70 ring-1 ring-pink-200/75',
    default: isDark
      ? 'bg-gradient-to-br from-indigo-500/20 via-blue-500/15 to-cyan-500/20 ring-1 ring-indigo-400/25'
      : 'bg-gradient-to-br from-indigo-50 via-blue-50 to-cyan-100/75 ring-1 ring-indigo-200/75'
  };

  const renderGraphic = () => {
    switch (kind) {
      case 'electric':
        return (
          <svg viewBox="0 0 32 32" fill="none" className={dims.svg} aria-hidden="true">
            <defs>
              <linearGradient id={`el-main-${uid}`} x1="8" y1="3" x2="24" y2="29" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FDE047" />
                <stop offset="52%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#EA580C" />
              </linearGradient>
              <linearGradient id={`el-hi-${uid}`} x1="12" y1="5" x2="18" y2="17" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF9C3" />
                <stop offset="100%" stopColor="#FACC15" stopOpacity="0.2" />
              </linearGradient>
            </defs>
            {/* Subtle energy sparks */}
            <circle cx="25.5" cy="8.5" r="1.5" fill="#F59E0B" opacity="0.85" />
            <circle cx="6.5" cy="22.5" r="1.2" fill="#FBBF24" opacity="0.8" />
            {/* Main glossy lightning bolt */}
            <path
              d="M17.8 3.2C18.3 2.5 19.4 3 19.2 3.9L17.4 12.6H23.7C24.6 12.6 25.1 13.7 24.5 14.4L14.2 28.6C13.7 29.3 12.6 28.8 12.8 27.9L14.7 18.8H8.5C7.6 18.8 7.1 17.7 7.7 17L17.8 3.2Z"
              fill={`url(#el-main-${uid})`}
            />
            {/* Inner bright highlight facet */}
            <path
              d="M17.5 6.4L10.9 16.4H15.8C16.4 16.4 16.9 17 16.7 17.6L15.4 23.6L21.3 14.9H16.2C15.6 14.9 15.1 14.3 15.3 13.7L17.5 6.4Z"
              fill={`url(#el-hi-${uid})`}
            />
          </svg>
        );

      case 'transport':
        return (
          <svg viewBox="0 0 32 32" fill="none" className={dims.svg} aria-hidden="true">
            <defs>
              <linearGradient id={`tr-body-${uid}`} x1="4" y1="11" x2="28" y2="24" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="55%" stopColor="#2563EB" />
                <stop offset="100%" stopColor="#1D4ED8" />
              </linearGradient>
              <linearGradient id={`tr-glass-${uid}`} x1="10" y1="8" x2="22" y2="15" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#E0F2FE" />
                <stop offset="100%" stopColor="#93C5FD" />
              </linearGradient>
            </defs>
            {/* Ground shadow */}
            <ellipse cx="16" cy="26.5" rx="11.5" ry="1.6" fill="#1E3A8A" opacity="0.16" />
            {/* Side mirrors */}
            <rect x="4.5" y="13.2" width="2.8" height="2" rx="1" fill="#1D4ED8" />
            <rect x="24.7" y="13.2" width="2.8" height="2" rx="1" fill="#1D4ED8" />
            {/* Roof & Cabin */}
            <path
              d="M8.4 14.5L10.4 9.2C10.9 7.9 12.1 7 13.6 7H18.4C19.9 7 21.1 7.9 21.6 9.2L23.6 14.5H8.4Z"
              fill={`url(#tr-body-${uid})`}
            />
            {/* Glossy Windshield */}
            <path
              d="M10.5 14L11.9 10.1C12.2 9.4 12.8 9 13.5 9H18.5C19.2 9 19.8 9.4 20.1 10.1L21.5 14H10.5Z"
              fill={`url(#tr-glass-${uid})`}
            />
            {/* Car Main Chassis */}
            <rect x="4.5" y="14" width="23" height="8.5" rx="3.4" fill={`url(#tr-body-${uid})`} />
            {/* Top glossy streak */}
            <rect x="7" y="15.2" width="18" height="1.4" rx="0.7" fill="#BAE6FD" opacity="0.45" />
            {/* Glowing Headlights */}
            <rect x="6.3" y="17.3" width="3.6" height="2.4" rx="1.2" fill="#FDE047" />
            <rect x="22.1" y="17.3" width="3.6" height="2.4" rx="1.2" fill="#FDE047" />
            {/* Front Grille */}
            <rect x="12.2" y="17.6" width="7.6" height="2.1" rx="1" fill="#1E3A8A" opacity="0.6" />
            {/* Tires */}
            <rect x="6.8" y="21.5" width="4.4" height="4.2" rx="1.8" fill="#0F172A" />
            <rect x="20.8" y="21.5" width="4.4" height="4.2" rx="1.8" fill="#0F172A" />
            <circle cx="9" cy="23.6" r="1" fill="#94A3B8" />
            <circle cx="23" cy="23.6" r="1" fill="#94A3B8" />
          </svg>
        );

      case 'entertainment':
        return (
          <svg viewBox="0 0 32 32" fill="none" className={dims.svg} aria-hidden="true">
            <defs>
              <linearGradient id={`en-pad-${uid}`} x1="5" y1="8" x2="27" y2="25" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#A78BFA" />
                <stop offset="48%" stopColor="#7C3AED" />
                <stop offset="100%" stopColor="#4338CA" />
              </linearGradient>
              <linearGradient id={`en-shine-${uid}`} x1="16" y1="9" x2="16" y2="16" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Shoulder triggers */}
            <rect x="7" y="7.5" width="5.5" height="2.8" rx="1.4" fill="#4F46E5" />
            <rect x="19.5" y="7.5" width="5.5" height="2.8" rx="1.4" fill="#4F46E5" />
            {/* Ergonomic Controller Shell */}
            <path
              d="M9.6 9.5H22.4C25.5 9.5 28 11.9 28.4 15L29 20.6C29.3 23.2 27.2 25.4 24.6 25.2C23.1 25.1 21.8 24.2 21.1 22.9L19.9 20.7C19.5 20 18.8 19.6 18 19.6H14C13.2 19.6 12.5 20 12.1 20.7L10.9 22.9C10.2 24.2 8.9 25.1 7.4 25.2C4.8 25.4 2.7 23.2 3 20.6L3.6 15C4 11.9 6.5 9.5 9.6 9.5Z"
              fill={`url(#en-pad-${uid})`}
            />
            {/* Top gloss highlight */}
            <path
              d="M10.2 10.7H21.8C24.2 10.7 26.2 12.4 26.7 14.8H5.3C5.8 12.4 7.8 10.7 10.2 10.7Z"
              fill={`url(#en-shine-${uid})`}
            />
            {/* Crisp D-Pad */}
            <rect x="9.1" y="13.2" width="2.2" height="6.2" rx="0.9" fill="#F8FAFC" />
            <rect x="7.1" y="15.2" width="6.2" height="2.2" rx="0.9" fill="#F8FAFC" />
            {/* Colorful ABXY Buttons */}
            <circle cx="22.1" cy="13.8" r="1.4" fill="#FBBF24" />
            <circle cx="24.5" cy="16.2" r="1.4" fill="#FB7185" />
            <circle cx="22.1" cy="18.6" r="1.4" fill="#34D399" />
            <circle cx="19.7" cy="16.2" r="1.4" fill="#38BDF8" />
            {/* Center LED indicator */}
            <rect x="14.5" y="15.6" width="3" height="1.4" rx="0.7" fill="#C4B5FD" />
          </svg>
        );

      case 'social':
        return (
          <svg viewBox="0 0 32 32" fill="none" className={dims.svg} aria-hidden="true">
            <defs>
              <linearGradient id={`so-heart-${uid}`} x1="6" y1="5" x2="26" y2="28" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FB7185" />
                <stop offset="50%" stopColor="#F43F5E" />
                <stop offset="100%" stopColor="#BE123C" />
              </linearGradient>
              <linearGradient id={`so-gloss-${uid}`} x1="9" y1="8" x2="15" y2="16" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFE4E6" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#FFE4E6" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Plush 3D Heart */}
            <path
              d="M16 27.6C15.4 27.6 14.8 27.4 14.4 27C8.2 21.7 4 17.7 4 12.4C4 8.2 7.3 5 11.3 5C13.4 5 15.1 6 16 7.4C16.9 6 18.6 5 20.7 5C24.7 5 28 8.2 28 12.4C28 17.7 23.8 21.7 17.6 27C17.2 27.4 16.6 27.6 16 27.6Z"
              fill={`url(#so-heart-${uid})`}
            />
            {/* Soft Specular Highlight */}
            <path
              d="M10.8 7.8C8.6 7.9 6.9 9.7 6.9 12C6.9 13.4 7.4 14.7 8.4 15.9"
              stroke={`url(#so-gloss-${uid})`}
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            {/* Little warm sparkle */}
            <circle cx="24.2" cy="7.2" r="1.4" fill="#FDA4AF" />
          </svg>
        );

      case 'food':
        return (
          <svg viewBox="0 0 32 32" fill="none" className={dims.svg} aria-hidden="true">
            <defs>
              <linearGradient id={`fd-bun-${uid}`} x1="16" y1="6" x2="16" y2="15" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FDE047" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>
            </defs>
            {/* Top Bun */}
            <path d="M5.5 15C5.5 9.8 10.2 6.5 16 6.5C21.8 6.5 26.5 9.8 26.5 15H5.5Z" fill={`url(#fd-bun-${uid})`} />
            {/* Sesame seeds */}
            <circle cx="12.5" cy="10.2" r="0.9" fill="#FEF9C3" />
            <circle cx="16.2" cy="9.2" r="0.9" fill="#FEF9C3" />
            <circle cx="19.8" cy="10.5" r="0.9" fill="#FEF9C3" />
            {/* Fresh Lettuce */}
            <path d="M4.5 16.2C6.5 15 8.5 17.4 10.5 16.2C12.5 15 14.5 17.4 16.5 16.2C18.5 15 20.5 17.4 22.5 16.2C24.5 15 26 17 27.5 16.2" stroke="#22C55E" strokeWidth="2.6" strokeLinecap="round" />
            {/* Savory Patty */}
            <rect x="5" y="18.2" width="22" height="4" rx="2" fill="#9A3412" />
            {/* Melted Cheese */}
            <path d="M11 18.2H21L18.2 21.5L14.5 19.6L11 21.2V18.2Z" fill="#FACC15" />
            {/* Bottom Bun */}
            <path d="M6 22.8H26V23.8C26 25.3 24.8 26.5 23.3 26.5H8.7C7.2 26.5 6 25.3 6 23.8V22.8Z" fill="#EA580C" />
          </svg>
        );

      case 'shopping':
        return (
          <svg viewBox="0 0 32 32" fill="none" className={dims.svg} aria-hidden="true">
            <defs>
              <linearGradient id={`sh-bag-${uid}`} x1="7" y1="10" x2="25" y2="28" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#2DD4BF" />
                <stop offset="100%" stopColor="#0D9488" />
              </linearGradient>
            </defs>
            <path d="M11.5 11.5V9.2C11.5 6.8 13.5 5 16 5C18.5 5 20.5 6.8 20.5 9.2V11.5" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M6.8 11.2H25.2L26.6 24.5C26.8 26.4 25.3 28 23.4 28H8.6C6.7 28 5.2 26.4 5.4 24.5L6.8 11.2Z" fill={`url(#sh-bag-${uid})`} />
            <circle cx="12" cy="14.6" r="1.3" fill="#CCFBF1" />
            <circle cx="20" cy="14.6" r="1.3" fill="#CCFBF1" />
            <path d="M12 14.6C12 17 13.8 18.6 16 18.6C18.2 18.6 20 17 20 14.6" stroke="#FEF08A" strokeWidth="2" strokeLinecap="round" />
          </svg>
        );

      case 'health':
        return (
          <svg viewBox="0 0 32 32" fill="none" className={dims.svg} aria-hidden="true">
            <defs>
              <linearGradient id={`he-sh-${uid}`} x1="6" y1="4" x2="26" y2="28" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#34D399" />
                <stop offset="100%" stopColor="#059669" />
              </linearGradient>
            </defs>
            <path d="M16 4L26 8V15.5C26 21.8 21.7 26.7 16 28.5C10.3 26.7 6 21.8 6 15.5V8L16 4Z" fill={`url(#he-sh-${uid})`} />
            <rect x="14.1" y="10.5" width="3.8" height="11" rx="1.4" fill="#FFFFFF" />
            <rect x="10.5" y="14.1" width="11" height="3.8" rx="1.4" fill="#FFFFFF" />
          </svg>
        );

      case 'bill':
        return (
          <svg viewBox="0 0 32 32" fill="none" className={dims.svg} aria-hidden="true">
            <defs>
              <linearGradient id={`bl-cd-${uid}`} x1="4" y1="7" x2="28" y2="25" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="100%" stopColor="#2563EB" />
              </linearGradient>
            </defs>
            <rect x="3.5" y="7" width="25" height="18" rx="4" fill={`url(#bl-cd-${uid})`} />
            <rect x="3.5" y="11.2" width="25" height="3.4" fill="#1E3A8A" opacity="0.55" />
            <rect x="7" y="17.2" width="5.5" height="4" rx="1.2" fill="#FDE047" />
            <rect x="15.5" y="18.4" width="9" height="1.8" rx="0.9" fill="#BAE6FD" />
          </svg>
        );

      case 'family':
        return (
          <svg viewBox="0 0 32 32" fill="none" className={dims.svg} aria-hidden="true">
            <defs>
              <linearGradient id={`fm-roof-${uid}`} x1="6" y1="5" x2="26" y2="17" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FB7185" />
                <stop offset="100%" stopColor="#E11D48" />
              </linearGradient>
              <linearGradient id={`fm-wall-${uid}`} x1="8" y1="14" x2="24" y2="27" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FDE68A" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>
            </defs>
            <path d="M7.5 14.5H24.5V25C24.5 26.2 23.5 27.2 22.3 27.2H9.7C8.5 27.2 7.5 26.2 7.5 25V14.5Z" fill={`url(#fm-wall-${uid})`} />
            <path d="M4.2 15.5L14.6 6.2C15.4 5.5 16.6 5.5 17.4 6.2L27.8 15.5C28.5 16.1 28 17.3 27.1 17.3H4.9C4 17.3 3.5 16.1 4.2 15.5Z" fill={`url(#fm-roof-${uid})`} />
            <path d="M13 27.2V20.5C13 19.4 13.9 18.5 15 18.5H17C18.1 18.5 19 19.4 19 20.5V27.2H13Z" fill="#FFFBEB" />
          </svg>
        );

      default:
        return (
          <svg viewBox="0 0 32 32" fill="none" className={dims.svg} aria-hidden="true">
            <defs>
              <linearGradient id={`df-coin-${uid}`} x1="6" y1="6" x2="26" y2="26" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#60A5FA" />
                <stop offset="50%" stopColor="#6366F1" />
                <stop offset="100%" stopColor="#4F46E5" />
              </linearGradient>
            </defs>
            <circle cx="16" cy="16" r="11.5" fill={`url(#df-coin-${uid})`} />
            <circle cx="16" cy="16" r="8.2" stroke="#E0E7FF" strokeWidth="1.6" strokeDasharray="3 2.5" opacity="0.7" />
            <path d="M16 10.5L17.8 14.2L21.8 14.8L18.9 17.6L19.6 21.6L16 19.7L12.4 21.6L13.1 17.6L10.2 14.8L14.2 14.2L16 10.5Z" fill="#FDE047" />
          </svg>
        );
    }
  };

  return (
    <div className={`${dims.box} ${tileClasses[kind]} flex items-center justify-center shrink-0 shadow-2xs`}>
      {renderGraphic()}
    </div>
  );
};
