import React, { useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { VideoSolutionPlayer } from '../common/VideoSolutionPlayer';
import { BannerImage } from '../common/BannerImage';
import { getQuestionDisplayCode } from '../../utils/identifiers';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  FileText,
  Flame,
  PlayCircle,
  X,
  XCircle,
  Zap,
  ZoomIn,
} from 'lucide-react';

const PRACTICE_MAX_XP = 40;

interface SessionQuestion {
  id: string;
  questionCode?: string;
  setKind?: 'pyq' | 'dpp';
  question: string;
  questionType: 'single' | 'numerical';
  options: { id: string; text: string }[];
  correctAnswer: string;
  explanation: string;
  imageUrl?: string;
  videoSolutionUrl?: string;
  metaBadge?: string;
}

export const PracticeSessionScreen: React.FC = () => {
  const {
    activePracticeTopic,
    activePracticePyqs,
    clearActivePracticePyqs,
    setCurrentScreen,
    setActiveTab,
    incrementChallengeProgress,
    awardTimeBasedXp,
  } = useApp();

  const startTimeRef = useRef<number>(Date.now());
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<string | null>(null);
  const [numericalAnswer, setNumericalAnswer] = useState('');
  const [isAnswerChecked, setIsAnswerChecked] = useState(false);
  const [solutionTab, setSolutionTab] = useState<'text' | 'video'>('text');
  const [streak, setStreak] = useState(0);
  const [zoomedImageSrc, setZoomedImageSrc] = useState<string | null>(null);

  const isPyqMode = Boolean(activePracticePyqs && activePracticePyqs.questions.length > 0);

  const practiceQuestions: SessionQuestion[] = useMemo(() => {
    if (activePracticePyqs && activePracticePyqs.questions.length > 0) {
      return activePracticePyqs.questions.map((pq, idx) => ({
        id: pq.id,
        questionCode: getQuestionDisplayCode(pq, idx + 1),
        setKind: pq.setKind === 'dpp' ? 'dpp' : 'pyq',
        question: pq.questionText,
        questionType: pq.questionType === 'numerical' ? 'numerical' : 'single',
        options: (pq.options || []).map(opt => ({
          id: opt.id.toUpperCase(),
          text: opt.text,
        })),
        correctAnswer: (pq.correctAnswerText || '').trim(),
        explanation:
          pq.explanation?.trim() || 'No detailed text explanation provided for this question yet.',
        imageUrl: (pq.imageUrl || '').trim(),
        videoSolutionUrl: (pq.videoSolutionUrl || '').trim(),
        metaBadge: [pq.year, pq.shift, pq.chapter].filter(Boolean).join(' · '),
      }));
    }

    return [
      {
        id: 'pq-1',
        question: `Which of the following represents the foundational concept in ${activePracticeTopic?.name || 'this topic'}?`,
        questionType: 'single',
        options: [
          { id: 'A', text: 'Conservation of energy and fundamental invariance' },
          { id: 'B', text: 'Arbitrary variation without equilibrium constraints' },
          { id: 'C', text: 'Purely empirical parameters without dimensional consistency' },
          { id: 'D', text: 'Static friction independent of normal reaction force' },
        ],
        correctAnswer: 'A',
        explanation:
          'In physical sciences and mathematics, the conservation laws and fundamental symmetry principles govern all consistent equations and formulations.',
      },
      {
        id: 'pq-2',
        question:
          'Under standard conditions, if the independent variable is doubled while other constraints remain constant, the outcome scales according to:',
        questionType: 'single',
        options: [
          { id: 'A', text: 'Linear proportionality (Direct Factor of 2)' },
          { id: 'B', text: 'Inverse square dependency' },
          { id: 'C', text: 'Logarithmic attenuation' },
          { id: 'D', text: 'Zero variation' },
        ],
        correctAnswer: 'A',
        explanation:
          'Direct first-order relationships yield exact doubling when the driver parameter is scaled by a factor of 2.',
      },
    ];
  }, [activePracticePyqs, activePracticeTopic?.name]);

  const q = practiceQuestions[currentIdx] || practiceQuestions[0];
  const userAnswer = q.questionType === 'numerical' ? numericalAnswer.trim() : (selectedOpt || '');
  const isCorrect =
    userAnswer.length > 0 &&
    userAnswer.toLowerCase() === q.correctAnswer.trim().toLowerCase();

  const headerTitle = isPyqMode
    ? activePracticePyqs?.title || 'PYQ Practice'
    : activePracticeTopic?.name || 'Topic Practice';
  const headerSubject = isPyqMode
    ? activePracticePyqs?.subject || ''
    : activePracticeTopic?.subject || '';

  const handleCheckAnswer = () => {
    if (!userAnswer) return;
    setSolutionTab('text');
    setIsAnswerChecked(true);
    incrementChallengeProgress('practice', 1);
    if (isCorrect) {
      setStreak(prev => prev + 1);
      incrementChallengeProgress('accuracy', 1);
    } else {
      setStreak(0);
    }
  };

  const finishPracticeWithXp = (completed: boolean) => {
    const elapsedSec = Math.round((Date.now() - startTimeRef.current) / 1000);
    const expectedSec = Math.max(60, practiceQuestions.length * 90);
    const label = isPyqMode
      ? `${activePracticePyqs?.title || 'PYQ'} (${activePracticePyqs?.year || 'Archive'})`
      : activePracticeTopic?.name || 'Practice';
    if (completed) {
      awardTimeBasedXp(PRACTICE_MAX_XP, expectedSec, expectedSec, `Completed ${label}`);
    } else {
      awardTimeBasedXp(PRACTICE_MAX_XP, elapsedSec, expectedSec, `Practice session · ${label}`);
    }
    const returnToBatch = isPyqMode && activePracticePyqs?.returnScreen === 'course_detail';
    if (isPyqMode) {
      clearActivePracticePyqs();
    }
    if (returnToBatch) {
      setCurrentScreen('course_detail');
    } else {
      setCurrentScreen('main');
      setActiveTab('practice');
    }
  };

  const handleNext = () => {
    setSelectedOpt(null);
    setNumericalAnswer('');
    setIsAnswerChecked(false);
    setSolutionTab('text');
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
          type="button"
          onClick={() => finishPracticeWithXp(false)}
          className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
          aria-label="Exit practice session"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="text-center flex-1 px-3">
          <span
            className={`text-[10px] font-bold uppercase tracking-wider block ${
              isPyqMode ? 'text-indigo-700' : 'text-emerald-700'
            }`}
          >
            {isPyqMode
              ? activePracticePyqs?.questions.every(pq => pq.setKind === 'dpp')
                ? 'DPP Quiz Mode'
                : 'PYQ Quiz Mode'
              : 'Quiz Mode'}
          </span>
          <h2 className="text-xs font-bold text-slate-900 line-clamp-1">{headerTitle}</h2>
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
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Question {currentIdx + 1} of {practiceQuestions.length}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {q.questionCode && (
              <span className="font-mono font-bold text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md text-[10px]">
                {q.questionCode}
              </span>
            )}
            {q.setKind && (
              <span
                className={`font-bold uppercase px-1.5 py-0.5 rounded-md text-[10px] border ${
                  q.setKind === 'dpp'
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {q.setKind}
              </span>
            )}
            {q.metaBadge && (
              <span className="font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md text-[11px]">
                {q.metaBadge}
              </span>
            )}
            <span className="capitalize font-semibold text-emerald-700">{headerSubject}</span>
          </div>
        </div>

        {/* Question Text & Optional Diagram */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          <p className="text-sm font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
            {q.question}
          </p>
          {q.imageUrl && (
            <button
              type="button"
              onClick={() => setZoomedImageSrc(q.imageUrl || null)}
              className="group relative w-full rounded-xl border border-slate-200 bg-white p-2 flex items-center justify-center overflow-hidden cursor-zoom-in"
              title="Tap to zoom diagram"
            >
              <BannerImage
                src={q.imageUrl}
                alt={`Diagram for Question ${currentIdx + 1}`}
                className="max-h-56 w-auto object-contain rounded"
              />
              <span className="absolute bottom-2 right-2 px-2 py-1 rounded-md bg-slate-900/75 text-white text-[10px] font-semibold inline-flex items-center gap-1 opacity-90 group-hover:opacity-100">
                <ZoomIn className="w-3 h-3" />
                Zoom
              </span>
            </button>
          )}
        </div>

        {/* Options or Numerical Input */}
        {q.questionType === 'numerical' ? (
          <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Enter your numerical answer
            </label>
            <input
              type="text"
              disabled={isAnswerChecked}
              value={numericalAnswer}
              onChange={e => setNumericalAnswer(e.target.value)}
              placeholder="e.g. 42 or 3.14"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono text-sm focus:outline-none focus:border-emerald-500 disabled:bg-slate-50"
            />
            {isAnswerChecked && (
              <p className="text-xs font-semibold text-slate-700">
                Correct answer:{' '}
                <span className="font-mono text-emerald-700">{q.correctAnswer}</span>
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {q.options.map(opt => {
              const isSelected = selectedOpt === opt.id;
              const showCorrect =
                isAnswerChecked && opt.id.toLowerCase() === q.correctAnswer.toLowerCase();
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
                  type="button"
                  disabled={isAnswerChecked}
                  onClick={() => setSelectedOpt(opt.id)}
                  className={`w-full p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-all cursor-pointer disabled:cursor-default ${style}`}
                >
                  <div
                    className={`w-6 h-6 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 ${
                      showCorrect
                        ? 'bg-emerald-600 text-white'
                        : showWrong
                        ? 'bg-rose-600 text-white'
                        : isSelected
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {opt.id}
                  </div>
                  <span className="text-xs font-medium pt-0.5 leading-relaxed">{opt.text}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Instant Text + Video Solution Box */}
        {isAnswerChecked && (
          <div
            className={`p-4 rounded-2xl border space-y-3 animate-in fade-in duration-200 ${
              isCorrect
                ? 'bg-emerald-50/80 border-emerald-200'
                : 'bg-rose-50/80 border-rose-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-xs">
                {isCorrect ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-800">Correct Answer! Keep it up!</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-rose-600" />
                    <span className="text-rose-800">Incorrect. Check the solution below:</span>
                  </>
                )}
              </div>

              {q.videoSolutionUrl && (
                <div className="inline-flex items-center p-0.5 rounded-lg bg-white/90 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setSolutionTab('text')}
                    className={`h-7 px-2.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                      solutionTab === 'text'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileText className="w-3 h-3" />
                    <span>Text Solution</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSolutionTab('video')}
                    className={`h-7 px-2.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                      solutionTab === 'video'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <PlayCircle className="w-3 h-3" />
                    <span>Video Solution</span>
                  </button>
                </div>
              )}
            </div>

            {solutionTab === 'video' && q.videoSolutionUrl ? (
              <div className="space-y-2.5">
                <VideoSolutionPlayer
                  src={q.videoSolutionUrl}
                  title={`Video solution — ${headerTitle}`}
                />
                {q.explanation && (
                  <p className="text-[11px] text-slate-600 leading-relaxed pt-1 border-t border-slate-200/70">
                    <span className="font-semibold text-slate-800">Quick note: </span>
                    {q.explanation}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-700 leading-relaxed font-normal whitespace-pre-line">
                  {q.explanation}
                </p>
                {q.videoSolutionUrl && (
                  <button
                    type="button"
                    onClick={() => setSolutionTab('video')}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    <span>Watch Video Solution</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sticky Bottom Actions */}
      <div className="p-4 bg-white border-t border-slate-200 shrink-0">
        {!isAnswerChecked ? (
          <button
            type="button"
            onClick={handleCheckAnswer}
            disabled={!userAnswer}
            className={`w-full py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all ${
              userAnswer
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 cursor-pointer'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            Check Answer
          </button>
        ) : (
          <button
            type="button"
            onClick={handleNext}
            className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>
              {currentIdx < practiceQuestions.length - 1
                ? 'Next Question'
                : isPyqMode
                ? 'Complete PYQ Set'
                : 'Complete Topic'}
            </span>
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Fullscreen Diagram Zoom Lightbox */}
      {zoomedImageSrc && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setZoomedImageSrc(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedImageSrc(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            aria-label="Close diagram zoom"
          >
            <X className="w-5 h-5" />
          </button>
          <div
            className="bg-white rounded-2xl p-3 max-w-full max-h-[85vh] overflow-auto"
            onClick={e => e.stopPropagation()}
          >
            <BannerImage
              src={zoomedImageSrc}
              alt="Question diagram enlarged"
              className="max-w-full max-h-[80vh] object-contain mx-auto"
            />
          </div>
        </div>
      )}
    </div>
  );
};
