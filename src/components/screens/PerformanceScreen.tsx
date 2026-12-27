import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { StreakSystemModal } from '../modals/StreakSystemModal';
import {
  ArrowLeft,
  ChevronRight,
  Flame,
  TrendingUp,
} from 'lucide-react';

interface PerformanceScreenProps {
  onBack?: () => void;
}

export const PerformanceScreen: React.FC<PerformanceScreenProps> = ({ onBack }) => {
  const { results, currentUser, viewResultFromHistory } = useApp();
  const [chartTab, setChartTab] = useState<'score' | 'accuracy'>('score');
  const [showStreakModal, setShowStreakModal] = useState(false);

  const totalTests = results.length || (currentUser?.testsAttempted ?? 0);
  const scores = results.map(r => r.score);
  const bestScore = scores.length > 0 ? Math.max(...scores) : 0;
  const avgScore =
    scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : (currentUser?.averageScore ?? 0);
  const avgAccuracy =
    results.length > 0
      ? Math.round(results.reduce((acc, r) => acc + r.accuracy, 0) / results.length)
      : (currentUser?.accuracy ?? 0);
  const totalQs = results.reduce((sum, r) => sum + r.correctCount + r.incorrectCount, 0);
  const currentStreak = currentUser?.streakDays ?? 0;

  const historyData = results
    .slice(0, 6)
    .reverse()
    .map((r, i) => ({
      name: `Test ${i + 1}`,
      score: r.score,
      max: Math.max(1, r.maxMarks),
      accuracy: r.accuracy,
    }));

  const subjectMap: Record<string, { subject: string; correct: number; attempted: number }> = {};
  results.forEach(r => {
    Object.values(r.subjectBreakdown || {}).forEach(sb => {
      const label = sb.subject.charAt(0).toUpperCase() + sb.subject.slice(1).replace('-', ' ');
      if (!subjectMap[label]) {
        subjectMap[label] = { subject: label, correct: 0, attempted: 0 };
      }
      subjectMap[label].correct += sb.correct || 0;
      subjectMap[label].attempted += sb.attempted || 0;
    });
  });

  const subjectsData = Object.values(subjectMap).map(item => {
    const accuracy = item.attempted > 0 ? Math.round((item.correct / item.attempted) * 100) : 0;
    return {
      subject: item.subject,
      accuracy,
      strong: accuracy >= 75,
      questions: item.attempted,
    };
  });

  return (
    <div className="flex-1 px-4 sm:px-6 lg:px-10 py-5 lg:py-8 space-y-6">
      <header className="space-y-2">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>
        )}
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Analytics
          </h1>
          <p className="text-sm text-slate-500">
            Track score trends, accuracy progression, and subject readiness
          </p>
        </div>
      </header>

      {/* Full-width KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80">
          <span className="text-xs text-slate-500 font-medium block">Total tests</span>
          <span className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1 block">
            {totalTests}
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80">
          <span className="text-xs text-slate-500 font-medium block">Average score</span>
          <span className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1 block">
            {avgScore}
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80">
          <span className="text-xs text-slate-500 font-medium block">Best score</span>
          <span className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-1 block">
            {bestScore}
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80">
          <span className="text-xs text-slate-500 font-medium block">Accuracy</span>
          <span className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1 block">
            {avgAccuracy}%
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80">
          <span className="text-xs text-slate-500 font-medium block">Qs solved</span>
          <span className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1 block">
            {totalQs}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowStreakModal(true)}
          className="bg-white hover:border-slate-300 p-4 rounded-2xl border border-slate-200/80 text-left transition-colors cursor-pointer"
        >
          <span className="text-xs text-slate-500 font-medium block">Streak</span>
          <span className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1 flex items-center gap-1.5">
            {currentStreak}d
            <Flame className="w-4 h-4 text-amber-500 fill-amber-500" />
          </span>
        </button>
      </div>

      {/* Main Split: Trend Chart + Subject Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 bg-white rounded-2xl p-6 border border-slate-200/80 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                Progress history
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Recent completed mock tests</p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setChartTab('score')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  chartTab === 'score' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Score
              </button>
              <button
                type="button"
                onClick={() => setChartTab('accuracy')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  chartTab === 'accuracy' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Accuracy
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-[210px] flex items-end justify-between gap-3 sm:gap-5 pt-4 border-b border-slate-100 pb-3">
            {historyData.length === 0 ? (
              <div className="w-full h-40 flex items-center justify-center text-xs text-slate-500 text-center px-4">
                Complete your first test to see score and accuracy trends here.
              </div>
            ) : (
              historyData.map((item, idx) => {
                const val = chartTab === 'score' ? item.score : item.accuracy;
                const maxVal = chartTab === 'score' ? Math.max(40, item.max) : 100;
                const heightPct = Math.max(6, Math.min(100, Math.round((val / maxVal) * 100)));

                return (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                    <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums">
                      {val}
                      {chartTab === 'accuracy' ? '%' : ''}
                    </span>
                    <div className="w-full max-w-[40px] h-40 bg-slate-100 rounded-xl overflow-hidden flex items-end">
                      <div
                        className={`w-full rounded-xl transition-all duration-300 ${
                          chartTab === 'score' ? 'bg-emerald-600' : 'bg-slate-900'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 truncate w-full text-center">
                      {item.name}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white rounded-2xl p-6 border border-slate-200/80 flex flex-col">
          <h2 className="font-display text-base font-bold text-slate-900">Subject accuracy</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">Above 75% indicates strong readiness</p>

          <div className="divide-y divide-slate-100 flex-1">
            {subjectsData.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No subject-wise data yet. Attempt a mock test to unlock breakdown insights.
              </p>
            ) : (
              subjectsData.map(sub => (
                <div key={sub.subject} className="py-4 first:pt-0 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-slate-900">{sub.subject}</span>
                    <span className="text-xs font-mono tabular-nums text-slate-600">
                      <strong className={sub.strong ? 'text-emerald-700' : 'text-amber-700'}>
                        {sub.accuracy}%
                      </strong>
                      {' · '}
                      {sub.strong ? 'Strong' : 'Needs focus'}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        sub.strong ? 'bg-emerald-600' : 'bg-amber-500'
                      }`}
                      style={{ width: `${sub.accuracy}%` }}
                    />
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums block">
                    {sub.questions} questions evaluated
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Recent Test History */}
      <section className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h2 className="font-display text-base font-bold text-slate-900">Recent attempts</h2>
        </div>

        {results.length === 0 ? (
          <p className="text-sm text-slate-500 py-10 text-center">
            No completed tests yet. Complete a mock test to track your history here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {results.slice(0, 6).map(res => (
              <button
                key={res.attemptId}
                type="button"
                onClick={() => viewResultFromHistory(res.attemptId)}
                className="w-full px-6 py-4 hover:bg-slate-50 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 truncate">{res.testTitle}</h3>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {res.completedAt} · {res.accuracy}% accuracy
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                    {res.score}/{res.maxMarks}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {showStreakModal && (
        <StreakSystemModal onClose={() => setShowStreakModal(false)} />
      )}
    </div>
  );
};
