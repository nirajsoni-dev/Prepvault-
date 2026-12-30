import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {
  EXAM_SCHEDULES,
  calculateExamCountdown,
  CountdownTimeRemaining,
  ExamSession,
} from '../../data/examSchedules';
import {
  Clock,
  Calendar,
  Target,
  Settings2,
  X,
  Play,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';

export const ExamCountdownTimer: React.FC = () => {
  const { selectedExam, setActiveTab, startTest, getRecommendedTests, cloudExamSchedules } = useApp();

  const [selectedSessionId, setSelectedSessionId] = useState<string>(() => {
    return localStorage.getItem(`prepvault_session_${selectedExam}`) || '';
  });

  const [customTargetDate, setCustomTargetDate] = useState<string | null>(() => {
    return localStorage.getItem(`prepvault_custom_date_${selectedExam}`) || null;
  });

  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showMilestonesModal, setShowMilestonesModal] = useState(false);
  const [simulatedDaysOffset, setSimulatedDaysOffset] = useState<number | null>(null);

  const currentSchedule = useMemo(() => {
    const base = EXAM_SCHEDULES[selectedExam as keyof typeof EXAM_SCHEDULES] || EXAM_SCHEDULES['other'];
    const cloud = cloudExamSchedules?.[selectedExam];
    if (!cloud) return base;
    const sessions: ExamSession[] = [
      {
        id: 'session-1',
        name: cloud.primarySessionName,
        targetDate: cloud.primaryTargetDate,
        isPrimary: true,
        notes: base.sessions[0]?.notes,
      },
    ];
    if (cloud.secondarySessionName && cloud.secondaryTargetDate) {
      sessions.push({
        id: 'session-2',
        name: cloud.secondarySessionName,
        targetDate: cloud.secondaryTargetDate,
        notes: base.sessions[1]?.notes,
      });
    }
    return {
      ...base,
      examFullName: cloud.examFullName || base.examFullName,
      conductingBody: cloud.conductingBody || base.conductingBody,
      prepCycleStartDate: cloud.prepCycleStartDate || base.prepCycleStartDate,
      recommendedDailyQuestions: cloud.recommendedDailyQuestions || base.recommendedDailyQuestions,
      criticalFocusSummary: cloud.criticalFocusSummary || base.criticalFocusSummary,
      sessions,
    };
  }, [selectedExam, cloudExamSchedules]);

  const activeSession: ExamSession = useMemo(() => {
    if (selectedSessionId) {
      const match = currentSchedule.sessions.find(s => s.id === selectedSessionId);
      if (match) return match;
    }
    return currentSchedule.sessions.find(s => s.isPrimary) || currentSchedule.sessions[0];
  }, [currentSchedule, selectedSessionId]);

  const effectiveTargetDate = useMemo(() => {
    if (simulatedDaysOffset !== null) {
      const simDate = new Date();
      simDate.setDate(simDate.getDate() + simulatedDaysOffset);
      simDate.setHours(9, 0, 0, 0);
      return simDate.toISOString();
    }
    if (customTargetDate) return customTargetDate;
    return activeSession.targetDate;
  }, [activeSession, customTargetDate, simulatedDaysOffset]);

  const [countdown, setCountdown] = useState<CountdownTimeRemaining>(() =>
    calculateExamCountdown(effectiveTargetDate, currentSchedule.prepCycleStartDate)
  );

  useEffect(() => {
    const update = () => {
      setCountdown(calculateExamCountdown(effectiveTargetDate, currentSchedule.prepCycleStartDate));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [effectiveTargetDate, currentSchedule.prepCycleStartDate]);

  useEffect(() => {
    const saved = localStorage.getItem(`prepvault_session_${selectedExam}`);
    if (saved && currentSchedule.sessions.some(s => s.id === saved)) {
      setSelectedSessionId(saved);
    } else {
      setSelectedSessionId('');
    }
    setCustomTargetDate(localStorage.getItem(`prepvault_custom_date_${selectedExam}`) || null);
    setSimulatedDaysOffset(null);
  }, [selectedExam, currentSchedule]);

  const handleSelectSession = (sessionId: string) => {
    setSelectedSessionId(sessionId);
    setCustomTargetDate(null);
    setSimulatedDaysOffset(null);
    localStorage.setItem(`prepvault_session_${selectedExam}`, sessionId);
    localStorage.removeItem(`prepvault_custom_date_${selectedExam}`);
  };

  const handleSetCustomDate = (dateVal: string) => {
    if (!dateVal) return;
    const isoString = new Date(`${dateVal}T09:00:00`).toISOString();
    setCustomTargetDate(isoString);
    setSimulatedDaysOffset(null);
    localStorage.setItem(`prepvault_custom_date_${selectedExam}`, isoString);
  };

  const handleResetToOfficial = () => {
    setSelectedSessionId('');
    setCustomTargetDate(null);
    setSimulatedDaysOffset(null);
    localStorage.removeItem(`prepvault_session_${selectedExam}`);
    localStorage.removeItem(`prepvault_custom_date_${selectedExam}`);
  };

  const handleLaunchTargetMock = () => {
    const recommended = getRecommendedTests();
    if (recommended.length > 0) {
      startTest(recommended[0].id);
    } else {
      setActiveTab('tests');
    }
  };

  const formattedTargetDate = useMemo(() => {
    try {
      return new Date(effectiveTargetDate).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return 'Jan 2027';
    }
  }, [effectiveTargetDate]);

  const accentBar =
    countdown.urgencyLevel === 'critical'
      ? 'bg-rose-500'
      : countdown.urgencyLevel === 'high'
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  return (
    <>
      {/* Single dominant dark focal anchor */}
      <div className="h-full rounded-3xl bg-slate-900 text-white p-6 flex flex-col justify-between gap-6">
        {/* Top Metadata Line */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-400">
              {currentSchedule.examFullName.split('(')[0].trim()} · {formattedTargetDate}
            </p>
            <h2 className="font-display text-lg font-semibold text-white mt-0.5 truncate">
              {customTargetDate ? 'Custom target date' : activeSession.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowConfigModal(true)}
            className="p-2 rounded-xl bg-white/8 hover:bg-white/15 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
            aria-label="Configure target exam date"
          >
            <Settings2 className="w-4 h-4" />
          </button>
        </div>

        {/* Countdown Numerals */}
        <div className="grid grid-cols-4 gap-3 sm:gap-4 py-1">
          <div>
            <div className="font-display text-3xl sm:text-4xl font-bold tracking-tight tabular-nums text-white">
              {countdown.days}
            </div>
            <div className="text-xs text-slate-400 mt-1">Days</div>
          </div>
          <div>
            <div className="font-display text-3xl sm:text-4xl font-bold tracking-tight tabular-nums text-slate-200">
              {String(countdown.hours).padStart(2, '0')}
            </div>
            <div className="text-xs text-slate-400 mt-1">Hours</div>
          </div>
          <div>
            <div className="font-display text-3xl sm:text-4xl font-bold tracking-tight tabular-nums text-slate-300">
              {String(countdown.minutes).padStart(2, '0')}
            </div>
            <div className="text-xs text-slate-400 mt-1">Minutes</div>
          </div>
          <div>
            <div className="font-display text-3xl sm:text-4xl font-bold tracking-tight tabular-nums text-emerald-400">
              {String(countdown.seconds).padStart(2, '0')}
            </div>
            <div className="text-xs text-slate-400 mt-1">Seconds</div>
          </div>
        </div>

        {/* Progress Track & Focus Note */}
        <div className="space-y-2.5 pt-4 border-t border-white/10">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-300 tabular-nums">
            <span>{countdown.sundaysRemaining} Sundays left · {currentSchedule.recommendedDailyQuestions} Qs/day pace</span>
            <span className="font-semibold text-white">{countdown.percentElapsed}% elapsed</span>
          </div>
          <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${accentBar}`}
              style={{ width: `${countdown.percentElapsed}%` }}
            />
          </div>
          <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
            {currentSchedule.criticalFocusSummary}
          </p>
        </div>

        {/* Primary Action Row */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleLaunchTargetMock}
            className="flex-1 sm:flex-none px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Start Daily Mock
          </button>

          <button
            type="button"
            onClick={() => setShowMilestonesModal(true)}
            className="px-4 py-2.5 bg-white/10 hover:bg-white/15 text-slate-200 font-medium text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5" />
            Roadmap
          </button>
        </div>
      </div>

      {/* Config Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">Target exam timeline</h3>
                <p className="text-xs text-slate-500 mt-0.5">{currentSchedule.examFullName.split('(')[0]}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 block">Exam session</label>
              {currentSchedule.sessions.map(session => {
                const isSelected =
                  !customTargetDate &&
                  (selectedSessionId === session.id || (!selectedSessionId && session.isPrimary));
                const sessionDate = new Date(session.targetDate).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                });

                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => handleSelectSession(session.id)}
                    className={`w-full p-3.5 rounded-2xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-emerald-50/70 border-emerald-500'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        {session.name}
                        {session.isPrimary && <span className="text-slate-500 font-normal"> · Primary</span>}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {sessionDate}
                      </div>
                    </div>
                    {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-2">
              <label className="text-xs font-semibold text-slate-700 block">Custom date</label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  defaultValue={customTargetDate ? customTargetDate.split('T')[0] : ''}
                  onChange={e => handleSetCustomDate(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 text-slate-900"
                />
                {(customTargetDate || selectedSessionId || simulatedDaysOffset !== null) && (
                  <button
                    type="button"
                    onClick={handleResetToOfficial}
                    className="p-2 text-slate-500 hover:text-slate-900 bg-slate-100 rounded-xl cursor-pointer"
                    title="Reset to official schedule"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <span className="text-xs text-slate-500 block">Preview countdown state</span>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
                {[
                  { label: 'Live', value: null },
                  { label: '45 days', value: 45 },
                  { label: '14 days', value: 14 },
                ].map(opt => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setSimulatedDaysOffset(opt.value)}
                    className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      simulatedDaysOffset === opt.value
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowConfigModal(false)}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Milestones Modal */}
      {showMilestonesModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-slate-200 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <Target className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">Preparation roadmap</h3>
                  <p className="text-xs text-slate-500">{currentSchedule.conductingBody}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMilestonesModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 py-2">
              {currentSchedule.milestones.map((milestone, idx) => {
                const milestoneDate = new Date(milestone.targetDate);
                const isPassed = milestoneDate.getTime() < Date.now();
                const dateDisplay = milestoneDate.toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                });

                return (
                  <div key={idx} className="py-3.5 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-slate-900">{milestone.title}</h4>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{milestone.description}</p>
                    </div>
                    <span
                      className={`text-xs font-mono tabular-nums shrink-0 ${
                        isPassed ? 'text-emerald-700 font-medium' : 'text-slate-500'
                      }`}
                    >
                      {dateDisplay}
                    </span>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowMilestonesModal(false)}
              className="mt-4 w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
