import React from 'react';
import { useApp } from '../../context/AppContext';
import { EXAMS_LIST } from '../../data/mockData';
import { ExamType } from '../../types';
import { Check, X, ArrowRight } from 'lucide-react';

interface ExamSelectionModalProps {
  onClose?: () => void;
}

export const ExamSelectionModal: React.FC<ExamSelectionModalProps> = ({ onClose }) => {
  const { selectedExam, setSelectedExam, setCurrentScreen } = useApp();

  const handleSelectExam = (examId: ExamType) => {
    setSelectedExam(examId);
    if (onClose) {
      onClose();
    } else {
      setCurrentScreen('main');
    }
  };

  return (
    <div className="flex-1 flex flex-col p-5 bg-slate-50 overflow-y-auto">
      {/* Top Header */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Select Your Target Exam</h2>
          <p className="text-xs text-slate-500 mt-0.5">Customize your tests, questions, and practice subjects</p>
        </div>
        {onClose && (
          <button 
            onClick={onClose}
            className="p-1.5 rounded-full bg-slate-200/70 text-slate-600 hover:bg-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Exam Cards Grid */}
      <div className="py-4 space-y-3 flex-1">
        {EXAMS_LIST.map((exam) => {
          const isSelected = selectedExam === exam.id;
          return (
            <div
              key={exam.id}
              onClick={() => handleSelectExam(exam.id)}
              className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                isSelected
                  ? 'bg-emerald-50/80 border-emerald-500 shadow-sm ring-1 ring-emerald-500'
                  : 'bg-white border-slate-200/90 hover:border-slate-300 shadow-xs'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div 
                  className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                    isSelected ? 'bg-emerald-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {exam.shortName.slice(0, 3).toUpperCase()}
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{exam.name}</h3>
                    {isSelected && (
                      <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{exam.tagline}</p>
                  
                  {/* Clean unboxed subject tags */}
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-1.5 font-medium">
                    {exam.subjects.map((sub, idx) => (
                      <React.Fragment key={sub}>
                        {idx > 0 && <span>·</span>}
                        <span className="capitalize">{sub}</span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              </div>

              <div className="shrink-0">
                {isSelected ? (
                  <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                    <Check className="w-4 h-4 stroke-[2.5]" />
                  </div>
                ) : (
                  <div className="w-7 h-7 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="pt-2">
        <button
          onClick={() => {
            if (onClose) onClose();
            else setCurrentScreen('main');
          }}
          className="w-full py-3 bg-slate-900 text-white font-semibold rounded-xl text-sm hover:bg-slate-800 transition-colors"
        >
          Confirm Target Exam
        </button>
      </div>
    </div>
  );
};
