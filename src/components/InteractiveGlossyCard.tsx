import React from 'react';

interface InteractiveGlossyCardProps {
  children: React.ReactNode;
  accentColor?: 'emerald' | 'rose' | 'sky';
  className?: string;
  contentClassName?: string;
  onClick?: () => void;
  isDark?: boolean;
}

export const InteractiveGlossyCard: React.FC<InteractiveGlossyCardProps> = ({
  children,
  className = '',
  contentClassName = '',
  onClick,
  isDark = false
}) => {
  return (
    <div
      onClick={onClick}
      className={`relative rounded-xl border transition-colors duration-150 ${
        isDark
          ? 'bg-[#131822] border-[#263042] hover:border-[#384761] text-[#f8fafc]'
          : 'bg-white border-[#dfd7c6] hover:border-[#c7bca8] text-[#1c1917] shadow-2xs'
      } ${onClick ? 'cursor-pointer active:scale-[0.995]' : ''} ${className}`}
    >
      <div className={`relative z-10 w-full h-full flex flex-col justify-between ${contentClassName}`}>
        {children}
      </div>
    </div>
  );
};
