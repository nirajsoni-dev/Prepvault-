import React from 'react';

interface StreakFireAnimationProps {
  streakDays: number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showEmbers?: boolean;
  className?: string;
  forceActive?: boolean;
}

export const StreakFireAnimation: React.FC<StreakFireAnimationProps> = ({
  streakDays,
  size = 'md',
  showEmbers = true,
  className = '',
  forceActive = false,
}) => {
  const isMultipleDays = forceActive || streakDays >= 2;

  // Size dimensions configuration
  const sizeConfig = {
    sm: {
      width: 28,
      height: 34,
      container: 'w-7 h-8',
      haloSize: 'w-8 h-8',
    },
    md: {
      width: 48,
      height: 58,
      container: 'w-12 h-14',
      haloSize: 'w-16 h-16',
    },
    lg: {
      width: 72,
      height: 88,
      container: 'w-18 h-22',
      haloSize: 'w-24 h-24',
    },
    xl: {
      width: 96,
      height: 116,
      container: 'w-24 h-28',
      haloSize: 'w-32 h-32',
    },
  };

  const currentSize = sizeConfig[size];

  if (!isMultipleDays) {
    // Dormant/Kindling state for 0 or 1 day
    return (
      <div className={`relative flex items-center justify-center ${currentSize.container} ${className}`}>
        <svg
          viewBox="0 0 48 58"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full opacity-65 transition-opacity"
        >
          <path
            d="M24 3C24 3 29 11 29 18C29 20.5 28 23 26.5 25C29.5 22.5 32 18.5 32 13C37 19 39 27 39 33C39 44 32.28 53 24 53C15.72 53 9 44 9 33C9 23 15 15 24 3Z"
            fill="url(#dormant_flame)"
          />
          <path
            d="M24 24C24 24 28 29 28 35C28 40.5 24 45 24 45C24 45 20 40.5 20 35C20 29 24 24 24 24Z"
            fill="#FDE68A"
            opacity="0.8"
          />
          <defs>
            <linearGradient id="dormant_flame" x1="24" y1="3" x2="24" y2="53" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F59E0B" />
              <stop offset="0.6" stopColor="#D97706" />
              <stop offset="1" stopColor="#94A3B8" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    );
  }

  // Active Blazing Streak Fire State (for 2+ consecutive days)
  return (
    <div className={`relative flex items-center justify-center select-none ${currentSize.container} ${className}`}>
      {/* Dynamic Warm Ambient Halo */}
      <div
        className={`absolute rounded-full pointer-events-none bg-gradient-to-t from-amber-500/35 via-orange-500/25 to-transparent blur-lg animate-flame-halo ${currentSize.haloSize}`}
      />

      {/* Floating Ember Particles */}
      {showEmbers && size !== 'sm' && (
        <div className="absolute inset-0 pointer-events-none overflow-visible">
          {/* Ember 1: Left drift */}
          <span
            className="absolute bottom-3 left-3 w-1.5 h-1.5 rounded-full bg-amber-300 shadow-[0_0_6px_#f59e0b] animate-ember-1 pointer-events-none"
          />
          {/* Ember 2: Right drift */}
          <span
            className="absolute bottom-4 right-3 w-1 h-1 rounded-full bg-orange-300 shadow-[0_0_5px_#f97316] animate-ember-2 pointer-events-none"
          />
          {/* Ember 3: Center high drift */}
          <span
            className="absolute bottom-2 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-yellow-200 shadow-[0_0_6px_#fef08a] animate-ember-3 pointer-events-none"
          />
        </div>
      )}

      {/* Multi-Layer Animated SVG Flame */}
      <svg
        viewBox="0 0 48 58"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full relative z-10 filter drop-shadow-[0_2px_10px_rgba(245,158,11,0.5)]"
      >
        <defs>
          {/* Outer Layer Gradient */}
          <linearGradient id="fire_outer" x1="24" y1="2" x2="24" y2="55" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F59E0B" />
            <stop offset="0.35" stopColor="#F97316" />
            <stop offset="0.75" stopColor="#EF4444" />
            <stop offset="1" stopColor="#DC2626" />
          </linearGradient>

          {/* Middle Tongue Gradient */}
          <linearGradient id="fire_middle" x1="24" y1="14" x2="24" y2="52" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FDE047" />
            <stop offset="0.45" stopColor="#FBBF24" />
            <stop offset="1" stopColor="#EA580C" />
          </linearGradient>

          {/* White-Hot Core Gradient */}
          <linearGradient id="fire_core" x1="24" y1="26" x2="24" y2="50" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFFFFF" />
            <stop offset="0.4" stopColor="#FEF08A" />
            <stop offset="1" stopColor="#F59E0B" />
          </linearGradient>

          {/* Glow filter */}
          <filter id="flameGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="1.5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* 1. Outer Dancing Flame Silhouette */}
        <g className="animate-flame-outer">
          <path
            d="M24 2C24 2 28.5 9.5 29.5 16C30 19.5 28.8 22.5 27 25C30.5 22 34 18 34 12C39.5 18 41.5 26.5 41.5 32.5C41.5 44 33.6 54 24 54C14.4 54 6.5 44 6.5 32.5C6.5 21.5 13 14 21.5 6C22.2 4.8 24 2 24 2Z"
            fill="url(#fire_outer)"
          />
        </g>

        {/* 2. Middle Vibrant Yellow-Orange Flame */}
        <g className="animate-flame-inner">
          <path
            d="M24 15C24 15 27.5 21 28 26C28.5 29.5 27 32 25.5 33.5C27.5 31.5 29.5 28 30 24C33.5 28.5 34.5 33.5 34.5 37.5C34.5 45 29.8 49.5 24 49.5C18.2 49.5 13.5 45 13.5 37.5C13.5 30 18.5 24.5 23 17.5C23.5 16.5 24 15 24 15Z"
            fill="url(#fire_middle)"
          />
        </g>

        {/* 3. Intense White-Hot Inner Core */}
        <g className="animate-flame-core">
          <path
            d="M24 27C24 27 26.5 31 26.5 35C26.5 38.5 25.5 41 24.5 42C25.5 40.5 26.5 38 26.5 36C27.8 38.5 27.5 41.5 26.5 43.5C25.5 45 24 45.5 24 45.5C24 45.5 22.5 45 21.5 43.5C20.5 41.5 20.2 38.5 21.5 36C21.5 38 22.5 40.5 23.5 42C22.5 41 21.5 38.5 21.5 35C21.5 31 24 27 24 27Z"
            fill="url(#fire_core)"
            filter="url(#flameGlow)"
          />
        </g>
      </svg>
    </div>
  );
};
