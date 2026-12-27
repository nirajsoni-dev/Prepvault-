import React, { useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { 
  ArrowLeft, 
  CheckCircle2, 
  XCircle, 
  ChevronRight, 
  Flame, 
  Zap
} from 'lucide-react';

const PRACTICE_MAX_XP = 40;

export const PracticeSessionScreen: React.FC = () => {
  const {
    activePracticeTopic,
    setCurrentScreen,
    setActiveTab,
    incrementChallengeProgress,
    awardTimeBasedXp,
  } = useApp();

  const startTimeRef = useRef<number>(Date.now());
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<string | null>(null);
  const [isAnswerChecked, setIsAnswerChecked] = useState(false);
  const [streak, setStreak] = useState(0);

  // Dynamic question set based on practice topic
  const practiceQuestions = [
    {
      id: 'pq-1',
      question: `Which of the following represents the foundational concept in ${activePracticeTopic?.name || 'this topic'}?`,
      options: [
        { id: 'A', text: 'Conservation of energy and fundamental invariance' },
        { id: 'B', text: 'Arbitrary variation without equilibrium constraints' },
        { id: 'C', text: 'Purely empirical parameters without dimensional consistency' },
        { id: 'D', text: 'Static friction independent of normal reaction force' },
      ],
      correctAnswer: 'A',
      explanation: 'In physical sciences and mathematics, the conservation laws and fundamental symmetry principles govern all consistent equations and formulations.',
    },
    {
      id: 'pq-2',
      question: 'Under standard conditions, if the independent variable is doubled while other constraints remain constant, the outcome scales according to:',
      options: [
        { id: 'A', text: 'Linear proportionality (Direct Factor of 2)' },
        { id: 'B', text: 'Inverse square dependency' },
        { id: 'C', text: 'Logarithmic attenuation' },
        { id: 'D', text: 'Zero variation' },
      ],
      correctAnswer: 'A',
      explanation: 'Direct first-order relationships yield exact doubling when the driver parameter is scaled by a factor of 2.',
    },
  ];

  const q = practiceQuestions[currentIdx] || practiceQuestions[0];
  const isCorrect = selectedOpt === q.correctAnswer;

  const handleCheckAnswer = () => {
    if (!selectedOpt) return;
    setIsAnswerChecked(true);
    // Increment daily streak challenge progress
    incrementChallengeProgress('practice', 1);
    if (selectedOpt === q.correctAnswer) {
      setStreak(prev => prev + 1);
      incrementChallengeProgress('accuracy', 1);
    } else {
      setStreak(0);
    }
  };

  const finishPracticeWithXp = (completed: boolean) => {
    const elapsedSec = Math.round((Date.now() - startTimeRef.current) / 1000);
    const expectedSec = Math.max(60, practiceQuestions.length * 90);
    if (completed) {
      awardTimeBasedXp(PRACTICE_MAX_XP, expectedSec, expectedSec, `Completed ${activePracticeTopic?.name || 'Practice'}`);
    } else {
      awardTimeBasedXp(PRACTICE_MAX_XP, elapsedSec, expectedSec, `Practice session · ${activePracticeTopic?.name || 'Topic'}`);
    }
    setCurrentScreen('main');
    setActiveTab('practice');
  };

  const handleNext = () => {
    setSelectedOpt(null);
    setIsAnswerChecked(false);
    if (currentIdx < practiceQuestions.length - 1) {
      setCurrentIdx(prev => prev + 1);
    } else {
      finishPracticeWithXp(true);
    }
  };

  return (
    <div className="flex-1 flex flex-col justify-between bg-slate-50 text-slate-800">
      {/* Top Header */}
      <div className="p-4 bg-white border-b border-slate-200 flex items-center justify-between">
        <button
          onClick={() => finishPracticeWithXp(false)}
          className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
          aria-label="Exit practice session"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="text-center flex-1 px-3">
          <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">
            Practice Mode
          </span>
          <h2 className="text-xs font-bold text-slate-900 line-clamp-1">
            {activePracticeTopic?.name || 'Topic Practice'}
          </h2>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
            <Zap className="w-3 h-3 fill-amber-500 text-amber-500" />
            Up to {PRACTICE_MAX_XP} XP
          </span>
          <div className="flex items-center gap-1 font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
            <Flame className="w-3.5 h-3.5 fill-amber-500" />
            <span>{streak}</span>
          </div>
        </div>
      </div>

      {/* Main Question Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Question {currentIdx + 1} of {practiceQuestions.length}</span>
          <span className="capitalize font-semibold text-emerald-700">{activePracticeTopic?.subject}</span>
        </div>

        {/* Question Text */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <p className="text-sm font-semibold text-slate-900 leading-relaxed">
            {q.question}
          </p>
        </div>

        {/* Options */}
        <div className="space-y-2.5">
          {q.options.map(opt => {
            const isSelected = selectedOpt === opt.id;
            const showCorrect = isAnswerChecked && opt.id === q.correctAnswer;
            const showWrong = isAnswerChecked && isSelected && !isCorrect;

            let style = 'bg-white border-slate-200 hover:border-slate-300 text-slate-800';
            if (showCorrect) {
              style = 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500 text-slate-900';
            } else if (showWrong) {
              style = 'bg-rose-50 border-rose-400 ring-1 ring-rose-400 text-slate-900';
            } else if (isSelected) {
              style = 'bg-emerald-50/70 border-emerald-400 text-slate-900';
            }

            return (
              <button
                key={opt.id}
                disabled={isAnswerChecked}
                onClick={() => setSelectedOpt(opt.id)}
                className={`w-full p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-all ${style}`}
              >
                <div className={`w-6 h-6 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 ${
                  showCorrect ? 'bg-emerald-600 text-white' :
                  showWrong ? 'bg-rose-600 text-white' :
                  isSelected ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                }`}>
                  {opt.id}
                </div>
                <span className="text-xs font-medium pt-0.5 leading-relaxed">{opt.text}</span>
              </button>
            );
          })}
        </div>

        {/* Instant Explanation Box */}
        {isAnswerChecked && (
          <div className={`p-4 rounded-2xl border space-y-2 animate-in fade-in duration-200 ${
            isCorrect ? 'bg-emerald-50/80 border-emerald-200' : 'bg-rose-50/80 border-rose-200'
          }`}>
            <div className="flex items-center gap-1.5 font-bold text-xs">
              {isCorrect ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-800">Correct Answer! Keep it up!</span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4 text-rose-600" />
                  <span className="text-rose-800">Incorrect. Check the explanation below:</span>
                </>
              )}
            </div>
            <p className="text-xs text-slate-700 leading-relaxed font-normal">
              {q.explanation}
            </p>
          </div>
        )}
      </div>

      {/* Sticky Bottom Actions */}
      <div className="p-4 bg-white border-t border-slate-200 shrink-0">
        {!isAnswerChecked ? (
          <button
            onClick={handleCheckAnswer}
            disabled={!selectedOpt}
            className={`w-full py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all ${
              selectedOpt
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            Check Answer
          </button>
        ) : (
          <button
            onClick={handleNext}
            className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2"
          >
            <span>{currentIdx < practiceQuestions.length - 1 ? 'Next Question' : 'Complete Topic'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
