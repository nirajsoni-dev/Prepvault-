import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { StreakFireAnimation } from '../common/StreakFireAnimation';
import { Check, ChevronRight, ShieldCheck } from 'lucide-react';
import { StreakSystemModal } from '../modals/StreakSystemModal';

export const StreakProgressCard: React.FC = () => {
  const { currentUser } = useApp();
  const [showHelperModal, setShowHelperModal] = useState(false);

  const streakDays = currentUser?.streakDays ?? 0;
  const isFireActive = streakDays >= 2;

  const daysOfWeek = [
    { label: 'M', dayNum: 1 },
    { label: 'T', dayNum: 2 },
    { label: 'W', dayNum: 3 },
    { label: 'T', dayNum: 4 },
    { label: 'F', dayNum: 5 },
    { label: 'S', dayNum: 6 },
    { label: 'S', dayNum: 7 },
  ];

  const currentDayInCycle = streakDays > 0 ? ((streakDays - 1) % 7) + 1 : 0;
  const milestoneTarget = 7;
  const progressPercent = Math.min(100, Math.round((streakDays / milestoneTarget) * 100));

  return (
    <>
      <button
        type="button"
        onClick={() => setShowHelperModal(true)}
        className="h-full w-full bg-white border border-slate-200/80 hover:border-slate-300 rounded-3xl p-6 text-left transition-colors flex flex-col justify-between gap-6 cursor-pointer group"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            Consistency · {isFireActive ? 'Active streak' : 'Starting'}
          </span>
          <span className="text-xs font-medium text-slate-500 group-hover:text-slate-900 inline-flex items-center gap-0.5 transition-colors">
            Rules
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>

        {/* Main Flame & Count */}
        <div className="flex items-center gap-4">
          <div className="shrink-0 flex items-center justify-center rounded-2xl bg-slate-900 w-16 h-20 overflow-hidden">
            <StreakFireAnimation streakDays={streakDays} size="md" />
          </div>

          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-4xl font-bold text-slate-900 tracking-tight tabular-nums">
                {streakDays}
              </span>
              <span className="text-sm font-semibold text-slate-600">
                {streakDays === 1 ? 'day' : 'days'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {isFireActive
                ? `Practiced ${streakDays} consecutive days. Keep your momentum going.`
                : 'Complete one mock test or practice set today to ignite your streak.'}
            </p>
          </div>
        </div>

        {/* 7-Day Consistency Grid */}
        <div className="space-y-3 pt-4 border-t border-slate-100">
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {daysOfWeek.map((d, index) => {
              const isCompleted = index < currentDayInCycle;
              const isCurrentDay = currentDayInCycle > 0 ? index === currentDayInCycle - 1 : index === 0;
              const isTargetMilestone = index === 6;

              return (
                <div key={d.dayNum} className="flex flex-col items-center gap-1.5">
                  <span
                    className={`text-[11px] font-medium ${
                      isCurrentDay ? 'text-slate-900 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {d.label}
                  </span>
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs transition-colors ${
                      isCompleted
                        ? 'bg-amber-500 text-white font-semibold'
                        : isCurrentDay
                        ? 'bg-amber-50 border border-amber-400 text-amber-700 font-semibold'
                        : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                    ) : isTargetMilestone ? (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    ) : (
                      <span className="text-[11px] tabular-nums">{d.dayNum}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums pt-1">
            <span>Next milestone: 7-day flame</span>
            <span className="font-semibold text-slate-800">{progressPercent}%</span>
          </div>
        </div>
      </button>

      {showHelperModal && (
        <StreakSystemModal onClose={() => setShowHelperModal(false)} />
      )}
    </>
  );
};
