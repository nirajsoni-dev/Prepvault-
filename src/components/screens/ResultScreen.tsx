import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EmailScorecardModal } from '../modals/EmailScorecardModal';
import { 
  Trophy, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  MinusCircle, 
  Target, 
  Award, 
  ArrowRight, 
  Home, 
  RotateCcw,
  Sparkles,
  TrendingUp,
  Share2,
  Mail
} from 'lucide-react';

export const ResultScreen: React.FC = () => {
  const { getActiveResult, viewSolutions, setCurrentScreen, setActiveTab, startTest } = useApp();
  const [showEmailModal, setShowEmailModal] = useState(false);

  const result = getActiveResult();

  if (!result) {
    return (
      <div className="flex-1 p-6 flex flex-col items-center justify-center text-center">
        <p className="text-sm text-slate-600 mb-4">No test result available.</p>
        <button 
          onClick={() => { setCurrentScreen('main'); setActiveTab('home'); }} 
          className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  // Format time taken
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  const isGoodScore = result.percentage >= 60;

  return (
    <div className="flex-1 flex flex-col justify-between p-4 pb-8 bg-slate-50 text-slate-800 overflow-y-auto space-y-4">
      
      {/* Top Header */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">
            Examination Result
          </span>
          <h1 className="text-base font-bold text-slate-900 line-clamp-1">{result.testTitle}</h1>
        </div>
        <span className="text-[11px] text-slate-500 font-medium">{result.completedAt}</span>
      </div>

      {/* Hero Score Card */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-850 to-slate-900 text-white rounded-3xl p-5 shadow-xl shadow-slate-900/10 relative overflow-hidden">
        {/* Glow */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/20 rounded-full blur-2xl" />

        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-amber-400 mb-3 shadow-inner">
            <Trophy className="w-7 h-7" />
          </div>

          <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
            {isGoodScore ? '🎉 Excellent Attempt!' : 'Good Effort! Keep Improving'}
          </span>

          <div className="my-2 flex items-baseline gap-1.5">
            <span className="text-4xl font-black text-white tracking-tight tabular-nums">
              {result.score}
            </span>
            <span className="text-sm font-semibold text-slate-400">
              / {result.maxMarks} Marks
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
            <span>Score: <strong className="text-emerald-400">{result.percentage}%</strong></span>
            <span>·</span>
            <span>Accuracy: <strong className="text-teal-300">{result.accuracy}%</strong></span>
            <span>·</span>
            <span>Percentile: <strong className="text-amber-400">{result.percentileEstimate}%ile</strong></span>
          </div>
        </div>
      </div>

      {/* 4 Summary Stats Grid */}
      <div className="grid grid-cols-4 gap-2">
        <div className="bg-white p-2.5 rounded-2xl border border-slate-200/80 text-center">
          <div className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-1">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <span className="text-[10px] text-slate-500 block font-medium">Correct</span>
          <span className="text-sm font-bold text-emerald-600 tabular-nums">
            {result.correctCount}
          </span>
        </div>

        <div className="bg-white p-2.5 rounded-2xl border border-slate-200/80 text-center">
          <div className="w-6 h-6 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-1">
            <XCircle className="w-4 h-4" />
          </div>
          <span className="text-[10px] text-slate-500 block font-medium">Incorrect</span>
          <span className="text-sm font-bold text-rose-600 tabular-nums">
            {result.incorrectCount}
          </span>
        </div>

        <div className="bg-white p-2.5 rounded-2xl border border-slate-200/80 text-center">
          <div className="w-6 h-6 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-1">
            <MinusCircle className="w-4 h-4" />
          </div>
          <span className="text-[10px] text-slate-500 block font-medium">Unattempted</span>
          <span className="text-sm font-bold text-slate-600 tabular-nums">
            {result.unattemptedCount}
          </span>
        </div>

        <div className="bg-white p-2.5 rounded-2xl border border-slate-200/80 text-center">
          <div className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-1">
            <Clock className="w-4 h-4" />
          </div>
          <span className="text-[10px] text-slate-500 block font-medium">Time Taken</span>
          <span className="text-xs font-bold text-slate-800 tabular-nums">
            {formatTime(result.timeTakenSeconds)}
          </span>
        </div>
      </div>

      {/* Subject-Wise Performance Breakdown */}
      <div className="bg-white rounded-3xl p-4 border border-slate-200/90 shadow-2xs space-y-3">
        <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
          <Target className="w-4 h-4 text-emerald-600" />
          <span>Subject-Wise Analysis</span>
        </h3>

        <div className="space-y-2.5">
          {Object.entries(result.subjectBreakdown).map(([subject, data]) => {
            const pct = data.maxScore > 0 ? Math.max(0, Math.round((data.score / data.maxScore) * 100)) : 0;
            return (
              <div key={subject} className="p-3 bg-slate-50 rounded-2xl border border-slate-100 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 capitalize">{subject}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{data.score}/{data.maxScore} M</span>
                    <span className="text-emerald-600 font-bold">({data.accuracy}% Acc)</span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-emerald-500 rounded-full transition-all duration-500" 
                    style={{ width: `${Math.min(100, Math.max(5, pct))}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
                  <span>✓ {data.correct} Correct</span>
                  <span>✗ {data.incorrect} Incorrect</span>
                  <span>— {data.unattempted} Left</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom CTA Action Buttons conforming to Requirement 11 */}
      <div className="space-y-2 pt-2">
        <button
          onClick={() => setShowEmailModal(true)}
          className="w-full py-2.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
        >
          <Mail className="w-4 h-4 text-red-600" />
          <span>Email Scorecard to Mentor / Parent via Gmail</span>
        </button>

        <button
          onClick={() => viewSolutions(result.attemptId)}
          className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 active:scale-[0.99] transition-all cursor-pointer"
        >
          <span>View Step-by-Step Solutions</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={() => startTest(result.testId)}
            className="flex-1 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retake Test</span>
          </button>

          <button
            onClick={() => {
              setCurrentScreen('main');
              setActiveTab('home');
            }}
            className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </button>
        </div>
      </div>

      {/* Email Scorecard Modal */}
      {showEmailModal && (
        <EmailScorecardModal
          isOpen={showEmailModal}
          onClose={() => setShowEmailModal(false)}
          result={result}
        />
      )}
    </div>
  );
};
