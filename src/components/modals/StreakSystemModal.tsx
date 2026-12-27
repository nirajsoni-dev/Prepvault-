import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { StreakFireAnimation } from '../common/StreakFireAnimation';
import { 
  X, 
  Flame, 
  ShieldCheck, 
  Trophy, 
  Calendar, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles, 
  ArrowRight,
  Zap,
  Clock
} from 'lucide-react';

interface StreakSystemModalProps {
  onClose: () => void;
}

export const StreakSystemModal: React.FC<StreakSystemModalProps> = ({ onClose }) => {
  const { currentUser, setActiveTab, setCurrentScreen } = useApp();
  const realStreak = currentUser?.streakDays ?? 0;
  
  // Interactive preview state so the student can visualize different streak levels
  const [previewDays, setPreviewDays] = useState<number>(realStreak);

  const isFireActive = previewDays >= 2;

  const milestones = [
    {
      days: 3,
      name: 'Spark Starter',
      reward: 'Consistency Badge + Accuracy Diagnostic',
      reached: previewDays >= 3,
      icon: Zap,
      color: 'text-amber-500 bg-amber-50 border-amber-200',
    },
    {
      days: 7,
      name: 'Blazing Flame',
      reward: '+1 Free Streak Freeze Shield & Pro Mock Paper',
      reached: previewDays >= 7,
      icon: Flame,
      color: 'text-orange-500 bg-orange-50 border-orange-200',
    },
    {
      days: 14,
      name: 'Inferno Master',
      reward: 'Advanced Speed-Accuracy Heatmap + Rank Booster',
      reached: previewDays >= 14,
      icon: ShieldCheck,
      color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    },
    {
      days: 30,
      name: 'Supernova Legend',
      reward: 'All-India Rank Predictor Pro + Diamond Hall of Fame',
      reached: previewDays >= 30,
      icon: Trophy,
      color: 'text-purple-600 bg-purple-50 border-purple-200',
    },
  ];

  const handleStartPractice = () => {
    onClose();
    setActiveTab('practice');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between shrink-0 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/15 rounded-full blur-2xl pointer-events-none" />
          
          <div className="flex items-center gap-2.5 relative z-10">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center">
              <Flame className="w-4 h-4 text-amber-400 fill-amber-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Daily Streak System</h3>
              <p className="text-[11px] text-slate-400">Consistency in Exam Prep</p>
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

        {/* Scrollable Content */}
        <div className="p-4 overflow-y-auto space-y-4 text-slate-700 text-xs">
          
          {/* Flame Visual Showcase */}
          <div className="bg-gradient-to-b from-slate-900 to-slate-850 rounded-2xl p-4 text-white text-center relative overflow-hidden border border-slate-800">
            <div className="flex justify-center my-1">
              <StreakFireAnimation streakDays={previewDays} size="lg" />
            </div>

            <div className="mt-2">
              <div className="flex items-center justify-center gap-1.5">
                <span className="text-2xl font-black tracking-tight tabular-nums text-amber-400">
                  {previewDays}
                </span>
                <span className="text-base font-bold text-slate-200">
                  {previewDays === 1 ? 'Day Streak' : 'Days Streak'}
                </span>
              </div>

              <p className="text-[11px] text-slate-300 mt-1 max-w-xs mx-auto">
                {isFireActive ? (
                  <span className="text-amber-300 font-medium">
                    🔥 Your fire is blazing! Practice every day before 11:59 PM to keep it lit.
                  </span>
                ) : (
                  <span className="text-slate-400">
                    Solve 1 test or topic today and tomorrow to ignite your flame!
                  </span>
                )}
              </p>
            </div>

            {/* Interactive Preview Switcher */}
            <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between text-[11px]">
              <span className="text-slate-400 font-medium">Test fire state:</span>
              <div className="flex gap-1">
                <button
                  onClick={() => setPreviewDays(1)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all ${
                    previewDays === 1 ? 'bg-amber-400 text-slate-950 shadow-xs' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  1 Day (Kindling)
                </button>
                <button
                  onClick={() => setPreviewDays(6)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all ${
                    previewDays === 6 ? 'bg-amber-400 text-slate-950 shadow-xs' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  6 Days (Blazing)
                </button>
                <button
                  onClick={() => setPreviewDays(14)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all ${
                    previewDays === 14 ? 'bg-amber-400 text-slate-950 shadow-xs' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  14 Days (Inferno)
                </button>
              </div>
            </div>
          </div>

          {/* 3 Core Rules */}
          <div className="space-y-2">
            <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>How to Maintain Your Streak</span>
            </h4>

            <div className="space-y-2 text-[11px]">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-lg bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center shrink-0 mt-0.5 text-[10px]">
                  1
                </div>
                <div>
                  <span className="font-bold text-slate-900 block">Complete 1 Daily Activity</span>
                  <p className="text-slate-500 mt-0.5">
                    Submit at least 1 Full/Subject Mock Test OR complete 1 Chapter Practice Quiz before 11:59 PM IST.
                  </p>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-lg bg-amber-100 text-amber-700 font-bold flex items-center justify-center shrink-0 mt-0.5 text-[10px]">
                  2
                </div>
                <div>
                  <span className="font-bold text-slate-900 block">Consecutive Days Ignite Fire</span>
                  <p className="text-slate-500 mt-0.5">
                    Hitting 2 consecutive days triggers the animated Streak Fire on your home screen and national rankings.
                  </p>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-lg bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 mt-0.5 text-[10px]">
                  3
                </div>
                <div>
                  <span className="font-bold text-slate-900 block">Streak Freeze Protection</span>
                  <p className="text-slate-500 mt-0.5">
                    Have a school exam or feeling unwell? Each student receives 1 free Streak Freeze Shield every 14 days.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Milestone Rewards Table */}
          <div className="space-y-2">
            <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-500" />
              <span>Milestone Rewards</span>
            </h4>

            <div className="space-y-1.5">
              {milestones.map((m) => {
                const Icon = m.icon;
                return (
                  <div
                    key={m.days}
                    className={`p-2.5 rounded-xl border flex items-center justify-between transition-colors ${
                      m.reached ? 'bg-amber-50/60 border-amber-300' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${m.color}`}>
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 text-xs">{m.days} Days</span>
                          <span className="text-[10px] text-slate-500">· {m.name}</span>
                        </div>
                        <span className="text-[10px] text-slate-600 block">{m.reward}</span>
                      </div>
                    </div>

                    {m.reached ? (
                      <span className="text-[10px] font-bold text-emerald-600 bg-emerald-100/80 px-2 py-0.5 rounded-md shrink-0">
                        Unlocked
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-slate-400 shrink-0">
                        {m.days - previewDays > 0 ? `${m.days - previewDays}d left` : 'Locked'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center gap-2 shrink-0">
          <button
            onClick={handleStartPractice}
            className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm transition-transform active:scale-95 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Practice To Extend</span>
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
