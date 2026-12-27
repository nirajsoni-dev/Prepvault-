import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showTagline?: boolean;
  inverted?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ 
  size = 'md', 
  showTagline = false,
  inverted = false 
}) => {
  const iconSizes = {
    sm: 'w-7 h-7',
    md: 'w-9 h-9',
    lg: 'w-12 h-12',
    xl: 'w-16 h-16',
  };

  const textSizes = {
    sm: 'text-base',
    md: 'text-xl',
    lg: 'text-2xl',
    xl: 'text-3xl',
  };

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`${iconSizes[size]} relative shrink-0 flex items-center justify-center rounded-xl ${
          inverted ? 'bg-white/10' : 'bg-slate-900'
        } p-1.5`}
      >
        <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
          <path
            d="M24 5L9 11V22.5C9 32.4 15.4 41.4 24 44C32.6 41.4 39 32.4 39 22.5V11L24 5Z"
            fill="none"
            stroke="#10B981"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M25.5 13L18.5 24H24L22.5 34L29.5 23H24L25.5 13Z"
            fill="#10B981"
          />
        </svg>
      </div>

      <div className="flex flex-col leading-none">
        <span
          className={`font-display font-bold tracking-tight whitespace-nowrap ${textSizes[size]} ${
            inverted ? 'text-white' : 'text-slate-900'
          }`}
        >
          Prep<span className="text-emerald-600">Vault</span>
        </span>
        {showTagline && (
          <span className={`text-[11px] font-medium mt-1 ${inverted ? 'text-slate-300' : 'text-slate-500'}`}>
            Practice · Improve · Achieve
          </span>
        )}
      </div>
    </div>
  );
};
