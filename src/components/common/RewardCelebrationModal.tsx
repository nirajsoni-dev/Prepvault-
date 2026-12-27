import React, { useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { playRewardSound } from '../../utils/soundEffects';
import { Sparkles, Trophy, ShieldCheck, Check, ArrowRight, X } from 'lucide-react';

export const RewardCelebrationModal: React.FC = () => {
  const { latestRewardNotification, dismissRewardNotification, currentUser, getUserLevelInfo } = useApp();
  const { currentTier } = getUserLevelInfo();

  useEffect(() => {
    if (latestRewardNotification) {
      playRewardSound();
    }
  }, [latestRewardNotification]);

  if (!latestRewardNotification) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-xs bg-white rounded-3xl overflow-hidden shadow-2xl p-5 text-center relative border border-amber-200 animate-in zoom-in-95 duration-200">
        
        {/* Close icon */}
        <button
          onClick={dismissRewardNotification}
          className="absolute top-3 right-3 p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Floating Sparkles & Halo */}
        <div className="w-20 h-20 mx-auto mb-3 relative flex items-center justify-center">
          <div className="absolute inset-0 bg-gradient-to-tr from-amber-400 to-orange-500 rounded-full blur-xl opacity-60 animate-pulse" />
          <div className="relative z-10 w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-400 via-orange-500 to-red-500 flex items-center justify-center shadow-lg shadow-orange-500/30 text-white">
            <Trophy className="w-8 h-8 text-white stroke-[2.2]" />
          </div>
        </div>

        {/* Title */}
        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 block mb-0.5">
          Reward Unlocked!
        </span>
        <h3 className="text-base font-black text-slate-900 leading-tight">
          {latestRewardNotification.title}
        </h3>

        {/* XP Gained Callout */}
        <div className="my-3 py-2 px-3 bg-amber-50 rounded-2xl border border-amber-200/80 inline-flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-500 fill-amber-500" />
          <span className="text-xl font-black text-amber-600 tabular-nums">
            +{latestRewardNotification.xp} XP
          </span>
          <span className="text-[11px] font-bold text-slate-700">Added to Vault</span>
        </div>

        {/* Bonus item if any */}
        {latestRewardNotification.bonus && (
          <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 text-[11px] font-bold text-emerald-800 mb-3 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Bonus: {latestRewardNotification.bonus}</span>
          </div>
        )}

        {/* Current Level Status */}
        <div className="text-[11px] text-slate-500 mb-4 font-medium">
          Total: <strong className="text-slate-800 font-bold">{currentUser?.xp?.toLocaleString()} XP</strong> · {currentTier.badge} Level {currentTier.level} ({currentTier.title})
        </div>

        {/* Action Button */}
        <button
          onClick={dismissRewardNotification}
          className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md shadow-orange-500/20 transition-transform active:scale-95 cursor-pointer"
        >
          <span>Claim & Continue</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
