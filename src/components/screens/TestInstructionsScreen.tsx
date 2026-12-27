import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { 
  Clock, 
  HelpCircle, 
  Award, 
  CheckCircle, 
  AlertTriangle, 
  ArrowLeft, 
  Play,
  ShieldAlert,
  Info
} from 'lucide-react';

export const TestInstructionsScreen: React.FC = () => {
  const { getActiveTest, beginTestInterface, setCurrentScreen } = useApp();
  const [hasAgreed, setHasAgreed] = useState(true);

  const test = getActiveTest();

  if (!test) {
    return (
      <div className="flex-1 p-6 flex flex-col items-center justify-center text-center">
        <p className="text-sm text-slate-600 mb-4">No test selected.</p>
        <button 
          onClick={() => setCurrentScreen('main')} 
          className="px-4 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-xl"
        >
          Back to Tests
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col justify-between bg-slate-50 text-slate-800">
      {/* Sticky Top Header */}
      <div className="p-4 bg-white border-b border-slate-200 flex items-center justify-between">
        <button
          onClick={() => setCurrentScreen('main')}
          className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="text-center flex-1 px-3">
          <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Test Instructions</span>
          <h2 className="text-sm font-bold text-slate-900 line-clamp-1">{test.title}</h2>
        </div>
        <div className="w-8" />
      </div>

      {/* Scrollable Instructions Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        
        {/* Test Summary Pill Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] text-slate-500 font-medium block">Questions</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums">{test.totalQuestions} Questions</span>
            </div>
          </div>

          <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] text-slate-500 font-medium block">Duration</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums">{test.durationMinutes} Minutes</span>
            </div>
          </div>

          <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] text-slate-500 font-medium block">Max Marks</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums">{test.totalMarks} Marks</span>
            </div>
          </div>

          <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] text-slate-500 font-medium block">Marking</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums">+{test.positiveMarks} / -{test.negativeMarks}</span>
            </div>
          </div>
        </div>

        {/* Marking Scheme Breakdown */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2.5">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
            <Info className="w-4 h-4 text-emerald-600" />
            <span>Marking Scheme</span>
          </h3>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between p-2 rounded-xl bg-emerald-50/70 border border-emerald-100">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-semibold text-slate-800">Correct Answer</span>
              </div>
              <span className="font-bold text-emerald-700">+{test.positiveMarks} Marks</span>
            </div>

            <div className="flex items-center justify-between p-2 rounded-xl bg-rose-50/70 border border-rose-100">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                <span className="font-semibold text-slate-800">Incorrect Answer</span>
              </div>
              <span className="font-bold text-rose-600">-{test.negativeMarks} Mark</span>
            </div>

            <div className="flex items-center justify-between p-2 rounded-xl bg-slate-100/70 border border-slate-200">
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full border-2 border-slate-400 flex items-center justify-center text-[10px] text-slate-600 font-bold shrink-0">0</span>
                <span className="font-semibold text-slate-800">Unanswered Question</span>
              </div>
              <span className="font-bold text-slate-500">0 Marks</span>
            </div>
          </div>
        </div>

        {/* Important Examination Guidelines */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
            Important Guidelines & Navigation
          </h3>

          <ul className="space-y-2 text-xs text-slate-600">
            {test.instructions.map((inst, index) => (
              <li key={index} className="flex items-start gap-2">
                <span className="font-bold text-emerald-600 shrink-0">{index + 1}.</span>
                <span>{inst}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Question Palette Color Legend */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2.5">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
            Question Palette Legend
          </h3>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-emerald-500 text-white font-bold flex items-center justify-center text-[10px]">1</span>
              <span className="text-slate-700">Answered</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-[10px]">2</span>
              <span className="text-slate-700">Unanswered</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-purple-600 text-white font-bold flex items-center justify-center text-[10px]">3</span>
              <span className="text-slate-700">Marked for Review</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-purple-600 text-white font-bold flex items-center justify-center text-[10px] relative">
                4
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-1 ring-white" />
              </span>
              <span className="text-slate-700">Answered & Marked</span>
            </div>
          </div>
        </div>

        {/* Declaration Checkbox */}
        <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-100/90 border border-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={hasAgreed}
            onChange={(e) => setHasAgreed(e.target.checked)}
            className="mt-0.5 w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
          />
          <span className="text-xs text-slate-700 leading-snug">
            I have read and understood all instructions. I will abide by the examination rules and submit on time.
          </span>
        </label>
      </div>

      {/* Sticky Bottom CTA */}
      <div className="p-4 bg-white border-t border-slate-200 shrink-0">
        <button
          onClick={beginTestInterface}
          disabled={!hasAgreed}
          className={`w-full py-3 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 shadow-md transition-all ${
            hasAgreed 
              ? 'bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] cursor-pointer shadow-emerald-600/20' 
              : 'bg-slate-300 cursor-not-allowed text-slate-500'
          }`}
        >
          <Play className="w-4 h-4 fill-white" />
          I am Ready to Begin Test
        </button>
      </div>
    </div>
  );
};
