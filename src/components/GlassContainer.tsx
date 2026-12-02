import React from 'react';
import { GlassSettings } from '../types';

interface GlassContainerProps {
  children: React.ReactNode;
  className?: string;
  settings: GlassSettings;
  id?: string;
  enableTilt?: boolean;
}

export const GlassContainer: React.FC<GlassContainerProps> = ({
  children,
  className = '',
  settings,
  id
}) => {
  const theme = settings?.themeMode || 'beige';

  const surfaceClass =
    theme === 'dark'
      ? 'bg-[#131822] border-[#263042] text-[#f8fafc]'
      : theme === 'light'
      ? 'bg-white border-[#cbd5e1] text-[#0f172a]'
      : 'bg-white border-[#dfd7c6] text-[#1c1917]';

  return (
    <div
      id={id}
      className={`rounded-xl border shadow-2xs relative overflow-hidden transition-colors duration-150 ${surfaceClass} ${className}`}
    >
      <div className="relative z-10">{children}</div>
    </div>
  );
};
