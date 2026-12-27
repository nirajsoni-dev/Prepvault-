import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { DiagramVisualizer } from '../common/DiagramVisualizer';
import { SubjectType } from '../../types';
import { 
  Clock, 
  Grid, 
  Bookmark, 
  CheckCircle2, 
  RotateCcw, 
  ChevronLeft, 
  ChevronRight, 
  AlertCircle,
  X,
  Send,
  Flag,
  LogOut,
  Zap
} from 'lucide-react';

export const TestInterfaceScreen: React.FC = () => {
  const { 
    getActiveTest, 
    getActiveAttempt, 
    saveAnswer, 
    clearAnswer, 
    toggleMarkForReview, 
    submitActiveTest,
    skipActiveTest,
    setCurrentScreen 
  } = useApp();

  const test = getActiveTest();
  const attempt = getActiveAttempt();

  const [currentIdx, setCurrentIdx] = useState(0);
  const [showPalette, setShowPalette] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number>(() => {
    return attempt?.timeRemainingSeconds || (test ? test.durationMinutes * 60 : 1800);
  });

  // Subjects in current test
  const uniqueSubjects: SubjectType[] = test 
    ? Array.from(new Set(test.questions.map(q => q.subject)))
    : [];
  
  const currentQuestion = test?.questions[currentIdx];
  const activeSubject = currentQuestion?.subject;

  // Countdown timer effect
  useEffect(() => {
    if (!test || !attempt) return;

    const interval = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          // Auto submit when timer reaches zero
          submitActiveTest();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [test, attempt, submitActiveTest]);

  if (!test || !attempt || !currentQuestion) {
    return (
      <div className="flex-1 p-6 flex flex-col items-center justify-center text-center">
        <p className="text-sm text-slate-600 mb-4">No active test session.</p>
        <button 
          onClick={() => setCurrentScreen('main')} 
          className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  const currentAnswerState = attempt.answers[currentQuestion.id] || {
    questionId: currentQuestion.id,
    status: 'unanswered',
    timeSpentSeconds: 0,
  };

  // Format time HH:MM:SS
  const formatTimer = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) {
      return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Handle option selection for Single Correct
  const handleSelectSingleOption = (optId: string) => {
    const isCurrentlyReview = currentAnswerState.status === 'marked_review' || currentAnswerState.status === 'answered_marked_review';
    saveAnswer(currentQuestion.id, {
      selectedOption: optId,
      status: isCurrentlyReview ? 'answered_marked_review' : 'answered',
    });
  };

  // Handle option selection for Multiple Correct
  const handleToggleMultipleOption = (optId: string) => {
    const currentList = currentAnswerState.selectedOptions || [];
    let updated: string[];
    if (currentList.includes(optId)) {
      updated = currentList.filter(id => id !== optId);
    } else {
      updated = [...currentList, optId];
    }
    const hasAny = updated.length > 0;
    const isCurrentlyReview = currentAnswerState.status === 'marked_review' || currentAnswerState.status === 'answered_marked_review';
    
    saveAnswer(currentQuestion.id, {
      selectedOptions: updated,
      status: hasAny 
        ? (isCurrentlyReview ? 'answered_marked_review' : 'answered')
        : (isCurrentlyReview ? 'marked_review' : 'unanswered'),
    });
  };

  // Handle numerical value input
  const handleNumericalInput = (val: string) => {
    const isCurrentlyReview = currentAnswerState.status === 'marked_review' || currentAnswerState.status === 'answered_marked_review';
    const hasVal = val.trim() !== '';
    saveAnswer(currentQuestion.id, {
      numericalValue: val,
      status: hasVal 
        ? (isCurrentlyReview ? 'answered_marked_review' : 'answered')
        : (isCurrentlyReview ? 'marked_review' : 'unanswered'),
    });
  };

  // Status counters for summary & palette
  let answeredCount = 0;
  let unansweredCount = 0;
  let markedReviewCount = 0;
  let answeredMarkedCount = 0;

  test.questions.forEach(q => {
    const ans = attempt.answers[q.id];
    if (!ans || ans.status === 'unvisited' || ans.status === 'unanswered') {
      unansweredCount++;
    } else if (ans.status === 'answered') {
      answeredCount++;
    } else if (ans.status === 'marked_review') {
      markedReviewCount++;
    } else if (ans.status === 'answered_marked_review') {
      answeredMarkedCount++;
    }
  });

  const isLowTime = timeLeft < 300; // less than 5 minutes

  // Switch subject / jump to first question of subject
  const handleSwitchSubject = (subj: SubjectType) => {
    const idx = test.questions.findIndex(q => q.subject === subj);
    if (idx !== -1) {
      setCurrentIdx(idx);
    }
  };

  return (
    <div className="flex-1 flex flex-col justify-between bg-slate-50 text-slate-800 relative select-none">
      
      {/* 1. TOP EXAMINATION APP BAR */}
      <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between border-b border-slate-800 shrink-0 z-20">
        <div>
          <span className="text-[10px] font-semibold text-emerald-400 uppercase tracking-wider block">
            {test.category}
          </span>
          <h2 className="text-xs font-bold text-slate-200 line-clamp-1 max-w-[170px]">
            {test.title}
          </h2>
        </div>

        {/* Live Countdown Clock */}
        <div className="flex items-center gap-2">
          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full font-mono text-xs font-bold shadow-xs ${
            isLowTime 
              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/50 animate-pulse' 
              : 'bg-slate-800 text-emerald-400 border border-slate-700'
          }`}>
            <Clock className="w-3.5 h-3.5" />
            <span>{formatTimer(timeLeft)}</span>
          </div>

          {/* Question Palette Trigger */}
          <button
            onClick={() => setShowPalette(true)}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors relative cursor-pointer"
            aria-label="Open Question Palette"
          >
            <Grid className="w-4 h-4" />
            <span className="sr-only">Palette</span>
          </button>

          {/* Early Exit Trigger */}
          <button
            onClick={() => setShowExitModal(true)}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors cursor-pointer"
            aria-label="Exit test"
            title="Exit test"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. SUBJECT SELECTION TABS (Physics, Chemistry, Maths) */}
      {uniqueSubjects.length > 1 && (
        <div className="bg-white px-3 py-2 border-b border-slate-200/80 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {uniqueSubjects.map((subj) => {
            const isCurrentSubj = activeSubject === subj;
            const countInSubj = test.questions.filter(q => q.subject === subj).length;
            return (
              <button
                key={subj}
                onClick={() => handleSwitchSubject(subj)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize whitespace-nowrap transition-all ${
                  isCurrentSubj
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                {subj} ({countInSubj})
              </button>
            );
          })}
        </div>
      )}

      {/* 3. QUESTION NUMBER & METADATA BAR */}
      <div className="px-4 py-2 bg-slate-100/90 border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white font-bold text-xs flex items-center justify-center">
            {currentIdx + 1}
          </span>
          <span className="text-xs font-bold text-slate-800">
            Question {currentIdx + 1} of {test.totalQuestions}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
            +{currentQuestion.marks}
          </span>
          <span className="text-rose-600 font-bold bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
            -{currentQuestion.negativeMarks}
          </span>
          <span className="text-[11px] font-medium text-slate-500 capitalize">
            {currentQuestion.questionType === 'single' ? 'Single Choice' :
             currentQuestion.questionType === 'multiple' ? 'Multiple Choice' : 'Numerical'}
          </span>
        </div>
      </div>

      {/* 4. QUESTION TEXT & OPTIONS CONTAINER */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Question Text */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs">
          <p className="text-sm font-medium text-slate-900 leading-relaxed whitespace-pre-line">
            {currentQuestion.questionText}
          </p>

          {/* Inline SVG Diagram if question has one */}
          {currentQuestion.svgDiagramType && (
            <DiagramVisualizer type={currentQuestion.svgDiagramType} />
          )}
        </div>

        {/* 1. SINGLE CORRECT OPTIONS */}
        {currentQuestion.questionType === 'single' && currentQuestion.options && (
          <div className="space-y-2.5">
            {currentQuestion.options.map((option) => {
              const isSelected = currentAnswerState.selectedOption === option.id;
              return (
                <div
                  key={option.id}
                  onClick={() => handleSelectSingleOption(option.id)}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                    isSelected
                      ? 'bg-emerald-50/90 border-emerald-500 ring-1 ring-emerald-500 text-slate-900 shadow-2xs'
                      : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {option.id}
                  </div>
                  <span className="text-xs font-medium pt-1 leading-relaxed">
                    {option.text}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* 2. MULTIPLE CORRECT OPTIONS */}
        {currentQuestion.questionType === 'multiple' && currentQuestion.options && (
          <div className="space-y-2.5">
            <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-md inline-block">
              One or more options may be correct
            </span>
            {currentQuestion.options.map((option) => {
              const isSelected = (currentAnswerState.selectedOptions || []).includes(option.id);
              return (
                <div
                  key={option.id}
                  onClick={() => handleToggleMultipleOption(option.id)}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                    isSelected
                      ? 'bg-emerald-50/90 border-emerald-500 ring-1 ring-emerald-500 text-slate-900 shadow-2xs'
                      : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-md flex items-center justify-center font-bold text-xs shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-emerald-600 text-white'
                        : 'border-2 border-slate-300 text-slate-600'
                    }`}
                  >
                    {isSelected ? '✓' : option.id}
                  </div>
                  <span className="text-xs font-medium pt-0.5 leading-relaxed">
                    {option.text}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* 3. NUMERICAL ANSWER INPUT */}
        {currentQuestion.questionType === 'numerical' && (
          <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-3">
            <span className="text-xs font-bold text-slate-800 block">
              Enter your numerical answer:
            </span>
            <input
              type="number"
              step="any"
              value={currentAnswerState.numericalValue || ''}
              onChange={(e) => handleNumericalInput(e.target.value)}
              placeholder="e.g. 10 or 3.14"
              className="w-full text-lg font-mono font-bold px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/40 text-slate-900"
            />
            <p className="text-[11px] text-slate-500">
              For integer responses, enter the whole number. Decimal answers should match specified tolerance.
            </p>
          </div>
        )}
      </div>

      {/* 5. ACTION BUTTONS STRIP */}
      <div className="p-3 bg-white border-t border-slate-200 space-y-2 shrink-0">
        {/* Secondary utilities row */}
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => clearAnswer(currentQuestion.id)}
            className="flex-1 py-2 px-3 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear Answer</span>
          </button>

          <button
            onClick={() => toggleMarkForReview(currentQuestion.id)}
            className={`flex-1 py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              currentAnswerState.status === 'marked_review' || currentAnswerState.status === 'answered_marked_review'
                ? 'bg-purple-100 border-purple-300 text-purple-800'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5 fill-current" />
            <span>Mark for Review</span>
          </button>
        </div>

        {/* Primary Navigation row */}
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => setCurrentIdx(prev => Math.max(0, prev - 1))}
            disabled={currentIdx === 0}
            className={`py-2.5 px-4 rounded-xl border text-xs font-bold flex items-center gap-1 transition-all ${
              currentIdx === 0
                ? 'border-slate-200 text-slate-300 cursor-not-allowed'
                : 'border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>

          <button
            onClick={() => setShowSubmitModal(true)}
            className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
          >
            Submit Test
          </button>

          {currentIdx < test.questions.length - 1 ? (
            <button
              onClick={() => setCurrentIdx(prev => Math.min(test.questions.length - 1, prev + 1))}
              className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1 shadow-sm transition-all"
            >
              <span>Save & Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={() => setShowSubmitModal(true)}
              className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1 shadow-sm transition-all"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Final Submit</span>
            </button>
          )}
        </div>
      </div>

      {/* 6. QUESTION PALETTE DRAWER (Full Overlay) */}
      {showPalette && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center">
          <div className="w-full max-w-[430px] bg-white rounded-t-3xl p-5 max-h-[80vh] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-200">
            {/* Drawer Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Question Palette</h3>
                <span className="text-xs text-slate-500">Tap a question number to jump directly</span>
              </div>
              <button
                onClick={() => setShowPalette(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Status Legend Pills */}
            <div className="grid grid-cols-2 gap-2 py-3 border-b border-slate-100 text-[11px] font-medium">
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-md bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {answeredCount}
                </span>
                <span className="text-slate-600">Answered ({answeredCount})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-md bg-slate-200 text-slate-600 text-[10px] font-bold flex items-center justify-center">
                  {unansweredCount}
                </span>
                <span className="text-slate-600">Unanswered ({unansweredCount})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-md bg-purple-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {markedReviewCount}
                </span>
                <span className="text-slate-600">Review ({markedReviewCount})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-md bg-purple-600 text-white text-[10px] font-bold flex items-center justify-center relative">
                  {answeredMarkedCount}
                  <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-emerald-400 rounded-full" />
                </span>
                <span className="text-slate-600">Answered & Marked ({answeredMarkedCount})</span>
              </div>
            </div>

            {/* Questions Grid */}
            <div className="flex-1 overflow-y-auto py-4">
              <div className="grid grid-cols-5 gap-2.5">
                {test.questions.map((q, idx) => {
                  const ans = attempt.answers[q.id];
                  const status = ans?.status || 'unvisited';
                  const isCurrent = idx === currentIdx;

                  let badgeStyle = 'bg-slate-100 text-slate-700 border-slate-200';
                  if (status === 'answered') {
                    badgeStyle = 'bg-emerald-500 text-white border-emerald-600';
                  } else if (status === 'marked_review') {
                    badgeStyle = 'bg-purple-600 text-white border-purple-700';
                  } else if (status === 'answered_marked_review') {
                    badgeStyle = 'bg-purple-600 text-white border-purple-700 relative';
                  }

                  return (
                    <button
                      key={q.id}
                      onClick={() => {
                        setCurrentIdx(idx);
                        setShowPalette(false);
                      }}
                      className={`h-11 rounded-xl font-bold text-xs border flex items-center justify-center transition-all ${badgeStyle} ${
                        isCurrent ? 'ring-2 ring-slate-900 ring-offset-2' : ''
                      }`}
                    >
                      {idx + 1}
                      {status === 'answered_marked_review' && (
                        <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-400 ring-1 ring-white" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom palette close button */}
            <button
              onClick={() => setShowPalette(false)}
              className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-xs font-semibold"
            >
              Continue Test
            </button>
          </div>
        </div>
      )}

      {/* 7. SUBMIT CONFIRMATION MODAL */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-white rounded-3xl p-5 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="text-base font-bold text-slate-900">Are you sure you want to submit?</h3>
              <p className="text-xs text-slate-500 mt-1">Please review your examination summary before final submission.</p>
            </div>

            {/* Summary Count List */}
            <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">Answered Questions:</span>
                <span className="font-bold text-emerald-600 tabular-nums">{answeredCount + answeredMarkedCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">Unanswered Questions:</span>
                <span className="font-bold text-rose-500 tabular-nums">{unansweredCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">Marked for Review:</span>
                <span className="font-bold text-purple-600 tabular-nums">{markedReviewCount + answeredMarkedCount}</span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                <span className="text-slate-600 font-medium">Time Remaining:</span>
                <span className="font-mono font-bold text-slate-800">{formatTimer(timeLeft)}</span>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                onClick={() => {
                  setShowSubmitModal(false);
                  submitActiveTest();
                }}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20"
              >
                Yes, Submit Examination
              </button>

              <button
                onClick={() => setShowSubmitModal(false)}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Continue Test
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 8. EARLY EXIT / SKIP CONFIRMATION MODAL */}
      {showExitModal && (() => {
        const totalExpectedSec = Math.max(60, test.durationMinutes * 60);
        const elapsedSec = Math.max(0, totalExpectedSec - timeLeft);
        const maxXp = test.xpReward ?? 100;
        const estimatedXp = elapsedSec < 10 ? 0 : Math.max(1, Math.round(maxXp * Math.min(1, elapsedSec / totalExpectedSec)));
        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-xs bg-white rounded-3xl p-5 shadow-2xl space-y-4">
              <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
                <Zap className="w-6 h-6" />
              </div>

              <div className="text-center">
                <h3 className="text-base font-bold text-slate-900">Exit test early?</h3>
                <p className="text-xs text-slate-500 mt-1">
                  You will receive XP based on the time you spent on this test.
                </p>
              </div>

              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-2 text-xs tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-medium">Time spent</span>
                  <span className="font-mono font-bold text-slate-900">{formatTimer(elapsedSec)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-medium">Full test reward</span>
                  <span className="font-mono font-semibold text-slate-700">Up to {maxXp} XP</span>
                </div>
                <div className="flex items-center justify-between pt-1.5 border-t border-slate-200">
                  <span className="text-slate-800 font-semibold">XP you will earn</span>
                  <span className="font-mono font-bold text-amber-700">+{estimatedXp} XP</span>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowExitModal(false);
                    skipActiveTest(elapsedSec);
                  }}
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Exit &amp; Claim +{estimatedXp} XP
                </button>
                <button
                  type="button"
                  onClick={() => setShowExitModal(false)}
                  className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Continue Test
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
