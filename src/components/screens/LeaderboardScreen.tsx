import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { INITIAL_LEADERBOARD } from '../../data/mockData';
import { ArrowLeft, Crown, ShieldCheck, Trophy } from 'lucide-react';

export const LeaderboardScreen: React.FC = () => {
  const { setCurrentScreen, currentUser, selectedExam } = useApp();
  const [activeTab, setActiveTab] = useState<'overall' | 'test-wise'>('overall');

  const hasEntries = INITIAL_LEADERBOARD.length > 0;
  const fullList = hasEntries
    ? [
        ...INITIAL_LEADERBOARD,
        ...(currentUser && currentUser.testsAttempted > 0
          ? [
              {
                rank: INITIAL_LEADERBOARD.length + 1,
                studentName: `${currentUser.name} (You)`,
                avatar: '🎯',
                score: currentUser.averageScore,
                maxMarks: 300,
                percentage: Math.round((currentUser.averageScore / 300) * 100 * 10) / 10,
                exam: selectedExam.toUpperCase(),
                isCurrentUser: true,
              },
            ]
          : []),
      ]
    : [];

  const top3 = fullList.slice(0, 3);
  const remaining = fullList.slice(3);

  return (
    <div className="flex-1 flex flex-col justify-between bg-[#F6F7F9] text-slate-800 overflow-y-auto">
      {/* Top Header */}
      <div className="p-4 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => setCurrentScreen('main')}
          className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="text-center flex-1 px-3">
          <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">
            Rankings
          </span>
          <h1 className="text-sm font-bold text-slate-900">Leaderboard</h1>
        </div>

        <div className="w-8" />
      </div>

      <div className="flex-1 p-4 space-y-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('overall')}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              activeTab === 'overall' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Overall Rankings
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('test-wise')}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              activeTab === 'test-wise' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Test-Wise Rankings
          </button>
        </div>

        {!hasEntries ? (
          <div className="bg-white border border-slate-200/80 rounded-2xl p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <Trophy className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">No rankings yet</h2>
              <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                Attempt mock tests from the Test Series to build real performance stats. Demo rankings have been cleared.
              </p>
            </div>
            {currentUser && currentUser.testsAttempted > 0 && (
              <div className="pt-3 border-t border-slate-100 text-xs text-slate-700 font-medium tabular-nums">
                Your Tests: <span className="font-bold">{currentUser.testsAttempted}</span> · Avg Score:{' '}
                <span className="font-bold">{currentUser.averageScore}</span> · Accuracy:{' '}
                <span className="font-bold text-emerald-700">{currentUser.accuracy}%</span>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-sm">
              <div className="text-center mb-4">
                <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wide">
                  Top Performers
                </span>
              </div>
              <div className="flex items-end justify-center gap-3 pt-2">
                {top3[1] && (
                  <div className="flex-1 flex flex-col items-center">
                    <span className="text-xl mb-1">{top3[1].avatar}</span>
                    <span className="text-[11px] font-bold text-slate-200 truncate max-w-[80px]">
                      {top3[1].studentName.split(' ')[0]}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{top3[1].percentage}%</span>
                    <div className="w-full bg-slate-800 rounded-t-xl h-20 mt-2 border-t-2 border-slate-300 flex flex-col items-center justify-center">
                      <span className="text-lg font-black text-slate-300">2</span>
                    </div>
                  </div>
                )}
                {top3[0] && (
                  <div className="flex-1 flex flex-col items-center -mt-4">
                    <Crown className="w-5 h-5 text-amber-400 fill-amber-400 mb-0.5" />
                    <span className="text-2xl mb-1">{top3[0].avatar}</span>
                    <span className="text-xs font-bold text-amber-300 truncate max-w-[90px]">
                      {top3[0].studentName.split(' ')[0]}
                    </span>
                    <span className="text-[10px] text-emerald-400 font-mono font-bold">{top3[0].percentage}%</span>
                    <div className="w-full bg-slate-800 rounded-t-xl h-28 mt-2 border-t-2 border-amber-400 flex flex-col items-center justify-center">
                      <span className="text-2xl font-black text-amber-400">1</span>
                    </div>
                  </div>
                )}
                {top3[2] && (
                  <div className="flex-1 flex flex-col items-center">
                    <span className="text-xl mb-1">{top3[2].avatar}</span>
                    <span className="text-[11px] font-bold text-slate-200 truncate max-w-[80px]">
                      {top3[2].studentName.split(' ')[0]}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{top3[2].percentage}%</span>
                    <div className="w-full bg-slate-800 rounded-t-xl h-16 mt-2 border-t-2 border-amber-600 flex flex-col items-center justify-center">
                      <span className="text-lg font-black text-amber-500">3</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              {remaining.map(item => (
                <div
                  key={`${item.rank}-${item.studentName}`}
                  className={`p-3 rounded-2xl border flex items-center justify-between ${
                    item.isCurrentUser ? 'bg-emerald-50 border-emerald-500' : 'bg-white border-slate-200/90'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 text-center font-bold text-xs text-slate-500">#{item.rank}</span>
                    <span className="text-lg">{item.avatar}</span>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">{item.studentName}</h4>
                      <span className="text-[10px] text-slate-400 font-medium">{item.exam}</span>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-xs font-bold block text-slate-900">
                      {item.score} / {item.maxMarks}
                    </span>
                    <span className="text-[10px] text-emerald-600 font-semibold">{item.percentage}%</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="p-3 bg-slate-100 rounded-2xl flex items-center gap-2 text-slate-500 text-[11px]">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>PrepVault privacy policy protects all contact and sensitive details.</span>
        </div>
      </div>
    </div>
  );
};
