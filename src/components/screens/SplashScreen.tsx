import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Logo } from '../common/Logo';

export const SplashScreen: React.FC = () => {
  const { setCurrentScreen, currentUser, isAuthReady } = useApp();
  const [minTimeDone, setMinTimeDone] = useState(false);
  const [progressStarted, setProgressStarted] = useState(false);

  // Trigger smooth 3-second progress bar animation and 3-second splash hold
  useEffect(() => {
    const raf = requestAnimationFrame(() => setProgressStarted(true));
    const timer = setTimeout(() => {
      setMinTimeDone(true);
    }, 3000);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, []);

  // Once 3 seconds have passed and auth check finishes, route user appropriately
  useEffect(() => {
    if (!minTimeDone) return;
    if (!isAuthReady) {
      // Fallback cap so splash never hangs indefinitely offline
      const fallback = setTimeout(() => {
        setCurrentScreen(currentUser ? 'main' : 'login');
      }, 2000);
      return () => clearTimeout(fallback);
    }

    if (currentUser) {
      setCurrentScreen('main');
    } else {
      setCurrentScreen('login');
    }
  }, [minTimeDone, isAuthReady, currentUser, setCurrentScreen]);

  return (
    <div className="min-h-screen w-full bg-[#F6F7F9] text-slate-900 flex flex-col justify-between p-6 lg:p-10">
      <div className="h-8" />

      <div className="flex flex-col items-center text-center space-y-5 my-auto max-w-md mx-auto">
        <Logo size="xl" />
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          Focused mock tests, chapter practice, and clear performance analytics for JEE, NEET, CUET, SSC, and Banking.
        </p>
      </div>

      <div className="w-full max-w-xs mx-auto space-y-2 pb-2">
        <div className="w-full h-1 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-600 rounded-full transition-all ease-linear"
            style={{
              width: progressStarted ? '100%' : '0%',
              transitionDuration: '3000ms',
            }}
          />
        </div>
        <p className="text-center text-xs text-slate-500">Preparing workspace</p>
      </div>
    </div>
  );
};
