import React from 'react';
import { useApp } from '../../context/AppContext';
import { XP_LEVEL_TIERS } from '../../data/mockData';
import { 
  X, 
  Sparkles, 
  Trophy, 
  ShieldCheck, 
  Flame, 
  Zap, 
  Target, 
  CheckCircle2, 
  ArrowRight,
  Gift,
  HelpCircle,
  Clock,
  RotateCcw
} from 'lucide-react';

interface StreakRewardsModalProps {
  onClose: () => void;
}

export const StreakRewardsModal: React.FC<StreakRewardsModalProps> = ({ onClose }) => {
  const { 
    currentUser, 
    dailyChallenges, 
    getUserLevelInfo, 
    resetDailyChallenges, 
    setActiveTab, 
    setCurrentScreen 
  } = useApp();

  const { currentTier, nextTier, progressPercent, xpToNext } = getUserLevelInfo();
  const currentXp = currentUser?.xp ?? 0;
  const streakFreezes = currentUser?.streakFreezes ?? 0;

  const completedCount = dailyChallenges.filter(c => c.isCompleted).length;
  const claimedCount = dailyChallenges.filter(c => c.isClaimed).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="p-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between shrink-0 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/15 rounded-full blur-2xl pointer-events-none" />

          <div className="flex items-center gap-2.5 relative z-10">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Daily Streak & XP Hub</h3>
              <p className="text-[11px] text-slate-300">Level Progression & Daily Tasks</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors cursor-pointer relative z-10"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 overflow-y-auto space-y-4 text-slate-700 text-xs">
          
          {/* Student Level Banner */}
          <div className="bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-amber-50 rounded-2xl p-4 border border-amber-200/80">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{currentTier.badge}</span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-slate-900 text-sm">
                      Level {currentTier.level}: {currentTier.title}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 font-medium">
                    National Competitor Tier
                  </span>
                </div>
              </div>

              <div className="text-right">
                <span className="text-lg font-black text-amber-700 tabular-nums">
                  {currentXp.toLocaleString()}
                </span>
                <span className="text-[10px] text-amber-900 font-bold block uppercase tracking-wider">
                  Total XP
                </span>
              </div>
            </div>

            {/* Level progress bar */}
            <div className="space-y-1 mt-3">
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600">
                <span>{nextTier ? `Progress to Level ${nextTier.level}` : 'Max Level Reached'}</span>
                <span>{nextTier ? `${xpToNext} XP needed` : 'Master'}</span>
              </div>
              <div className="w-full h-2 bg-amber-200/50 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Vault Shields Inventory */}
            <div className="mt-3 pt-2.5 border-t border-amber-200/60 flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-1.5 text-slate-700">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span className="font-semibold">Streak Freeze Shields:</span>
              </div>
              <span className="font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                {streakFreezes} Available
              </span>
            </div>
          </div>

          {/* Today's Streak Challenges Quick Status */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
                <span>Today's Daily Tasks Status</span>
              </h4>
              <span className="text-[10px] text-slate-500 font-semibold">
                {completedCount}/3 Ready · {claimedCount}/3 Claimed
              </span>
            </div>

            <div className="space-y-1.5">
              {dailyChallenges.map((ch) => (
                <div 
                  key={ch.id}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs">
                      {ch.category === 'practice' && '⚡'}
                      {ch.category === 'accuracy' && '🎯'}
                      {ch.category === 'test' && '🔥'}
                      {ch.category === 'revision' && '💡'}
                    </span>
                    <div>
                      <span className="font-bold text-slate-900 block leading-tight text-[11px]">
                        {ch.title}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {ch.currentProgress}/{ch.targetProgress} {ch.unit}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-black text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                      +{ch.xpReward} XP
                    </span>
                    {ch.isClaimed ? (
                      <span className="text-[10px] font-bold text-slate-400">Claimed</span>
                    ) : ch.isCompleted ? (
                      <span className="text-[10px] font-bold text-emerald-600 bg-emerald-100 px-1.5 py-0.5 rounded">
                        Ready
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-slate-400">In Progress</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* XP Level Ladder / Tiers */}
          <div className="space-y-2">
            <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-500" />
              <span>Rank & Level Roadmap</span>
            </h4>

            <div className="space-y-1.5">
              {XP_LEVEL_TIERS.map((tier) => {
                const isCurrent = tier.level === currentTier.level;
                const isPast = tier.level < currentTier.level;

                return (
                  <div
                    key={tier.level}
                    className={`p-2.5 rounded-xl border flex items-center justify-between transition-colors ${
                      isCurrent 
                        ? 'bg-amber-50/80 border-amber-400 ring-1 ring-amber-300' 
                        : isPast 
                        ? 'bg-slate-50/60 border-slate-200 opacity-75' 
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-lg">{tier.badge}</span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className={`font-bold text-xs ${isCurrent ? 'text-amber-900' : 'text-slate-800'}`}>
                            Level {tier.level}: {tier.title}
                          </span>
                          {isCurrent && (
                            <span className="text-[9px] font-bold text-amber-800 bg-amber-200/80 px-1.5 py-0.2 rounded">
                              Current
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500 block">
                          {tier.minXp.toLocaleString()} - {tier.maxXp.toLocaleString()} XP
                        </span>
                      </div>
                    </div>

                    {isPast ? (
                      <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Achieved
                      </span>
                    ) : isCurrent ? (
                      <span className="text-[10px] font-black text-amber-700 tabular-nums">
                        Active
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-slate-400">
                        {tier.minXp - currentXp > 0 ? `${tier.minXp - currentXp} XP left` : 'Upcoming'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Reset & Test Helper Pill */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Tasks reset daily at 11:59 PM</span>
            <button
              onClick={resetDailyChallenges}
              className="text-[10px] font-semibold text-slate-400 hover:text-amber-600 underline flex items-center gap-1 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Reset Challenge Demo State</span>
            </button>
          </div>

        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center gap-2 shrink-0">
          <button
            onClick={() => {
              onClose();
              setActiveTab('practice');
            }}
            className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm transition-transform active:scale-95 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Go to Practice Drills</span>
          </button>

          <button
            onClick={onClose}
            className="py-2.5 px-4 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
