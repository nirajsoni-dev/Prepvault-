import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { DiagramVisualizer } from '../common/DiagramVisualizer';
import { 
  ArrowLeft, 
  ChevronLeft, 
  ChevronRight, 
  CheckCircle2, 
  XCircle, 
  MinusCircle, 
  BookOpen,
  Grid,
  X,
  HelpCircle
} from 'lucide-react';

export const SolutionsScreen: React.FC = () => {
  const { getActiveResult, tests, attempts, setCurrentScreen } = useApp();
  const result = getActiveResult();

  const [currentIdx, setCurrentIdx] = useState(0);
  const [filter, setFilter] = useState<'all' | 'correct' | 'incorrect' | 'unattempted'>('all');
  const [showPalette, setShowPalette] = useState(false);

  if (!result) {
    return (
      <div className="flex-1 p-6 flex flex-col items-center justify-center text-center">
        <p className="text-sm text-slate-600 mb-4">No solution data found.</p>
        <button 
          onClick={() => setCurrentScreen('main')} 
          className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold"
        >
          Back to Tests
        </button>
      </div>
    );
  }

  const test = tests.find(t => t.id === result.testId);
  const attempt = attempts[result.attemptId];

  if (!test) {
    return (
      <div className="flex-1 p-6 flex flex-col items-center justify-center text-center">
        <p className="text-sm text-slate-600 mb-4">Test details unavailable.</p>
        <button 
          onClick={() => setCurrentScreen('main')} 
          className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold"
        >
          Return Home
        </button>
      </div>
    );
  }

  // Determine correctness for each question
  const questionStatuses = test.questions.map(q => {
    const ans = attempt?.answers[q.id];
    let status: 'correct' | 'incorrect' | 'unattempted' = 'unattempted';

    if (ans && (ans.selectedOption || (ans.selectedOptions && ans.selectedOptions.length > 0) || (ans.numericalValue && ans.numericalValue.trim() !== ''))) {
      if (q.questionType === 'single') {
        status = ans.selectedOption === q.correctAnswer ? 'correct' : 'incorrect';
      } else if (q.questionType === 'multiple') {
        const correctSet = Array.isArray(q.correctAnswer) ? [...q.correctAnswer].sort() : [q.correctAnswer];
        const studentSet = ans.selectedOptions ? [...ans.selectedOptions].sort() : [];
        status = JSON.stringify(correctSet) === JSON.stringify(studentSet) ? 'correct' : 'incorrect';
      } else if (q.questionType === 'numerical') {
        const numVal = parseFloat(ans.numericalValue || '0');
        const correctNum = typeof q.correctAnswer === 'number' ? q.correctAnswer : parseFloat(q.correctAnswer as string);
        const tolerance = q.numericalTolerance || 0;
        status = Math.abs(numVal - correctNum) <= tolerance ? 'correct' : 'incorrect';
      }
    }
    return { question: q, status, ans };
  });

  const filteredItems = questionStatuses.filter(item => {
    if (filter === 'all') return true;
    return item.status === filter;
  });

  // Safe fallback if filtered array is empty
  const activeItem = filteredItems[currentIdx] || filteredItems[0] || questionStatuses[0];
  const qData = activeItem?.question;
  const currentStatus = activeItem?.status;
  const studentAns = activeItem?.ans;

  return (
    <div className="flex-1 flex flex-col justify-between bg-slate-50 text-slate-800 relative select-none">
      
      {/* 1. TOP SOLUTIONS APP BAR */}
      <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentScreen('result')}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block">
              Solution & Key
            </span>
            <h2 className="text-xs font-bold text-slate-200 line-clamp-1 max-w-[180px]">
              {test.title}
            </h2>
          </div>
        </div>

        <button
          onClick={() => setShowPalette(true)}
          className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1 text-xs"
        >
          <Grid className="w-4 h-4" />
          <span className="text-[10px] font-semibold">Q-List</span>
        </button>
      </div>

      {/* 2. FILTER SEGMENTED CONTROLS */}
      <div className="bg-white px-3 py-2 border-b border-slate-200 flex items-center gap-1 overflow-x-auto shrink-0">
        {(['all', 'correct', 'incorrect', 'unattempted'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => {
              setFilter(tab);
              setCurrentIdx(0);
            }}
            className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize whitespace-nowrap transition-all ${
              filter === tab
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:text-slate-800'
            }`}
          >
            {tab} ({questionStatuses.filter(q => tab === 'all' ? true : q.status === tab).length})
          </button>
        ))}
      </div>

      {/* 3. QUESTION STATUS HEADER */}
      {qData && (
        <div className="px-4 py-2 bg-slate-100/90 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-slate-800 text-white font-bold text-xs flex items-center justify-center">
              {qData.questionNumber}
            </span>
            <span className="text-xs font-bold text-slate-800">
              Question {qData.questionNumber} of {test.totalQuestions}
            </span>
          </div>

          <div>
            {currentStatus === 'correct' && (
              <span className="flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>✓ Correct (+{qData.marks})</span>
              </span>
            )}
            {currentStatus === 'incorrect' && (
              <span className="flex items-center gap-1 text-xs font-bold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-md border border-rose-200">
                <XCircle className="w-3.5 h-3.5 text-rose-600" />
                <span>✗ Incorrect (-{qData.negativeMarks})</span>
              </span>
            )}
            {currentStatus === 'unattempted' && (
              <span className="flex items-center gap-1 text-xs font-bold text-slate-600 bg-slate-200/80 px-2.5 py-0.5 rounded-md">
                <MinusCircle className="w-3.5 h-3.5 text-slate-500" />
                <span>— Unattempted</span>
              </span>
            )}
          </div>
        </div>
      )}

      {/* 4. QUESTION & DETAILED EXPLANATION BODY */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {qData ? (
          <>
            {/* Question Text Card */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
              <span className="text-[10px] font-bold uppercase text-emerald-700 block mb-1">
                {qData.subject} · {qData.topic}
              </span>
              <p className="text-sm font-medium text-slate-900 leading-relaxed whitespace-pre-line">
                {qData.questionText}
              </p>

              {qData.svgDiagramType && (
                <DiagramVisualizer type={qData.svgDiagramType} />
              )}
            </div>

            {/* Answer Options Card */}
            {qData.options && (
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 block">Options:</span>
                {qData.options.map(opt => {
                  const isCorrectAnswer = qData.questionType === 'multiple' 
                    ? (Array.isArray(qData.correctAnswer) && qData.correctAnswer.includes(opt.id))
                    : opt.id === qData.correctAnswer;

                  const isStudentPicked = qData.questionType === 'multiple'
                    ? (studentAns?.selectedOptions || []).includes(opt.id)
                    : studentAns?.selectedOption === opt.id;

                  let borderStyle = 'border-slate-200 bg-white';
                  if (isCorrectAnswer) {
                    borderStyle = 'border-emerald-500 bg-emerald-50/80 ring-1 ring-emerald-500';
                  } else if (isStudentPicked && !isCorrectAnswer) {
                    borderStyle = 'border-rose-400 bg-rose-50/80 ring-1 ring-rose-400';
                  }

                  return (
                    <div
                      key={opt.id}
                      className={`p-3 rounded-2xl border ${borderStyle} flex items-start justify-between gap-3 text-xs`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span className={`w-6 h-6 rounded-lg font-bold flex items-center justify-center shrink-0 ${
                          isCorrectAnswer 
                            ? 'bg-emerald-600 text-white' 
                            : isStudentPicked 
                            ? 'bg-rose-600 text-white' 
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {opt.id}
                        </span>
                        <span className="font-medium pt-0.5">{opt.text}</span>
                      </div>

                      <div className="shrink-0 pt-0.5">
                        {isCorrectAnswer && (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                            Correct Key
                          </span>
                        )}
                        {isStudentPicked && !isCorrectAnswer && (
                          <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                            Your Choice
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Numerical Answer Review */}
            {qData.questionType === 'numerical' && (
              <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Your Response:</span>
                  <span className="font-mono font-bold text-slate-900">
                    {studentAns?.numericalValue || 'Not Answered'}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-emerald-700 font-semibold">Official Correct Value:</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {qData.correctAnswer} (±{qData.numericalTolerance || 0})
                  </span>
                </div>
              </div>
            )}

            {/* Comprehensive Step-by-Step Solution */}
            <div className="bg-emerald-50/70 rounded-2xl p-4 border border-emerald-200/80 space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
                <BookOpen className="w-4 h-4" />
                <span>Step-by-Step Explanation & Derivation</span>
              </div>
              <p className="text-xs text-slate-800 leading-relaxed font-normal whitespace-pre-line">
                {qData.explanation}
              </p>
            </div>
          </>
        ) : (
          <div className="p-8 text-center text-xs text-slate-500">
            No questions in this filter category.
          </div>
        )}
      </div>

      {/* 5. BOTTOM NAVIGATION CONTROLS */}
      <div className="p-3 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
        <button
          onClick={() => setCurrentIdx(prev => Math.max(0, prev - 1))}
          disabled={currentIdx === 0}
          className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition-all ${
            currentIdx === 0
              ? 'border-slate-200 text-slate-300 cursor-not-allowed'
              : 'border-slate-300 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Previous</span>
        </button>

        <span className="text-xs font-bold text-slate-600">
          {currentIdx + 1} / {filteredItems.length}
        </span>

        <button
          onClick={() => setCurrentIdx(prev => Math.min(filteredItems.length - 1, prev + 1))}
          disabled={currentIdx >= filteredItems.length - 1}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all ${
            currentIdx >= filteredItems.length - 1
              ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
              : 'bg-slate-900 hover:bg-slate-800 text-white'
          }`}
        >
          <span>Next</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* 6. QUESTION LIST PALETTE MODAL */}
      {showPalette && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center">
          <div className="w-full max-w-[430px] bg-white rounded-t-3xl p-5 max-h-[80vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Questions Review List</h3>
              <button
                onClick={() => setShowPalette(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4">
              <div className="grid grid-cols-5 gap-2.5">
                {questionStatuses.map((item, idx) => {
                  let badge = 'bg-slate-100 text-slate-600 border-slate-200';
                  if (item.status === 'correct') {
                    badge = 'bg-emerald-500 text-white border-emerald-600';
                  } else if (item.status === 'incorrect') {
                    badge = 'bg-rose-500 text-white border-rose-600';
                  }

                  return (
                    <button
                      key={item.question.id}
                      onClick={() => {
                        setFilter('all');
                        setCurrentIdx(idx);
                        setShowPalette(false);
                      }}
                      className={`h-11 rounded-xl font-bold text-xs border flex items-center justify-center ${badge}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => setShowPalette(false)}
              className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-xs font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
