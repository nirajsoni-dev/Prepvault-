import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { Check, ChevronRight, Clock, Gift, Trophy } from 'lucide-react';
import { StreakRewardsModal } from '../modals/StreakRewardsModal';

export const DailyStreakChallengesCard: React.FC = () => {
  const {
    dailyChallenges,
    claimDailyChallenge,
    claimDailyChest,
    currentUser,
    getUserLevelInfo,
    setActiveTab,
    setCurrentScreen,
  } = useApp();

  const [showRewardsModal, setShowRewardsModal] = useState(false);
  const [timeLeftStr, setTimeLeftStr] = useState('');

  const { currentTier, nextTier, progressPercent, xpToNext } = getUserLevelInfo();

  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date();
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      const diffMs = midnight.getTime() - now.getTime();

      if (diffMs > 0) {
        const hours = Math.floor(diffMs / (1000 * 60 * 60));
        const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
        setTimeLeftStr(`${hours}h ${minutes}m`);
      } else {
        setTimeLeftStr('Soon');
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 60000);
    return () => clearInterval(interval);
  }, []);

  const completedCount = dailyChallenges.filter(c => c.isCompleted).length;
  const totalCount = dailyChallenges.length;
  const allCompleted = completedCount === totalCount && totalCount > 0;
  const claimedChest = currentUser?.claimedDailyChest;

  const handleAction = (challenge: typeof dailyChallenges[0]) => {
    if (challenge.isCompleted && !challenge.isClaimed) {
      claimDailyChallenge(challenge.id);
      return;
    }

    if (challenge.actionDestination.type === 'tab') {
      if (challenge.actionDestination.target === 'performance') {
        setCurrentScreen('analytics');
      } else {
        setActiveTab(challenge.actionDestination.target as 'home' | 'tests' | 'practice' | 'courses' | 'profile');
      }
    } else if (challenge.actionDestination.type === 'screen') {
      setCurrentScreen(challenge.actionDestination.target as 'leaderboard' | 'gmail');
    }
  };

  return (
    <>
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
        {/* Header Summary */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-900 tabular-nums">
              {completedCount} of {totalCount} completed
            </p>
            <p className="text-xs text-slate-500 mt-0.5 inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              Resets in {timeLeftStr || '6h 40m'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowRewardsModal(true)}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5" />
            XP Hub
          </button>
        </div>

        {/* All Completed Bonus Banner */}
        {allCompleted && (
          <div className="px-5 py-3.5 bg-amber-50/80 border-b border-amber-200/70 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Gift className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="text-xs font-semibold text-amber-950 truncate">
                Daily bonus chest unlocked
              </span>
            </div>
            {!claimedChest ? (
              <button
                type="button"
                onClick={claimDailyChest}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Claim +200 XP
              </button>
            ) : (
              <span className="text-xs font-medium text-amber-800 inline-flex items-center gap-1 shrink-0">
                <Check className="w-3.5 h-3.5" /> Claimed
              </span>
            )}
          </div>
        )}

        {/* Task Rows separated by hairline dividers (no nested cards) */}
        <div className="divide-y divide-slate-100">
          {dailyChallenges.length === 0 ? (
            <div className="px-5 py-7 text-center space-y-1">
              <p className="text-xs font-semibold text-slate-700">No active system challenges</p>
              <p className="text-[11px] text-slate-500">
                Use the 1-Week Goals Planner above to create your own daily tasks and reminders.
              </p>
            </div>
          ) : (
            dailyChallenges.map(task => {
              const isReadyToClaim = task.isCompleted && !task.isClaimed;
              const pct = Math.min(100, Math.round((task.currentProgress / task.targetProgress) * 100));

              return (
                <div key={task.id} className="px-5 py-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-slate-900 leading-snug">
                        {task.title}
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        +{task.xpReward} XP · {task.currentProgress}/{task.targetProgress} {task.unit}
                      </p>
                    </div>

                    {task.isClaimed ? (
                      <span className="text-xs font-medium text-emerald-700 inline-flex items-center gap-1 shrink-0 pt-0.5">
                        <Check className="w-3.5 h-3.5" /> Done
                      </span>
                    ) : isReadyToClaim ? (
                      <button
                        type="button"
                        onClick={() => claimDailyChallenge(task.id)}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Claim
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAction(task)}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        <span>{task.actionLabel}</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        task.isCompleted ? 'bg-emerald-500' : 'bg-slate-900'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* XP Level Footer */}
        <button
          type="button"
          onClick={() => setShowRewardsModal(true)}
          className="w-full px-5 py-3.5 bg-slate-50/70 hover:bg-slate-100/70 border-t border-slate-100 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-semibold text-slate-800 truncate">
                Level {currentTier.level} · {currentTier.title}
              </span>
              <span className="text-slate-500 tabular-nums shrink-0">
                {nextTier ? `${xpToNext} XP left` : 'Max'}
              </span>
            </div>
            <div className="w-full h-1 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </div>

      {showRewardsModal && (
        <StreakRewardsModal onClose={() => setShowRewardsModal(false)} />
      )}
    </>
  );
};
