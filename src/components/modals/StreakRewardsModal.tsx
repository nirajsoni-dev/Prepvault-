import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EXAMS_LIST } from '../../data/mockData';
import {
  BatchXpConfig,
  BatchXpMember,
  XpLevel,
} from '../../types';
import {
  fetchBatchXpConfig,
  fetchBatchXpLevels,
  fetchBatchXpMembers,
  upsertStudentBatchXpMember,
} from '../../firebase/adminService';
import {
  DEFAULT_BATCH_XP_CONFIG,
  getEffectiveExamLevels,
  partitionIntoCohorts,
} from '../../utils/xpHub';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Flame,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';

interface StreakRewardsModalProps {
  onClose: () => void;
}

export const StreakRewardsModal: React.FC<StreakRewardsModalProps> = ({ onClose }) => {
  const {
    currentUser,
    selectedExam,
    dailyChallenges,
    xpLevels,
    courses,
    enrollments,
    getUserLevelInfo,
    resetDailyChallenges,
    setActiveTab,
    setCurrentScreen,
  } = useApp();

  const [hubTab, setHubTab] = useState<'exam' | 'batch'>('exam');

  const {
    currentTier,
    nextTier,
    progressPercent,
    xpToNext,
    maintainXp,
    isMaintaining,
    maintainDeficit,
  } = getUserLevelInfo();
  const currentXp = currentUser?.xp ?? 0;
  const streakFreezes = currentUser?.streakFreezes ?? 0;

  const examMeta = EXAMS_LIST.find(e => e.id === selectedExam);
  const effectiveLevels = useMemo(
    () => getEffectiveExamLevels(xpLevels, selectedExam),
    [xpLevels, selectedExam]
  );

  const completedCount = dailyChallenges.filter(c => c.isCompleted).length;
  const claimedCount = dailyChallenges.filter(c => c.isClaimed).length;

  // === Batch Leagues State ===
  const activeEnrolledCourses = useMemo(() => {
    const enrolledIds = new Set(
      enrollments
        .filter(e => !e.status || e.status === 'active')
        .map(e => e.courseId)
    );
    return courses.filter(c => enrolledIds.has(c.id));
  }, [courses, enrollments]);

  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [batchConfig, setBatchConfig] = useState<BatchXpConfig>({
    courseId: '',
    ...DEFAULT_BATCH_XP_CONFIG,
  });
  const [batchLevels, setBatchLevels] = useState<XpLevel[]>([]);
  const [batchMembers, setBatchMembers] = useState<BatchXpMember[]>([]);
  const [batchLoading, setBatchLoading] = useState(false);

  useEffect(() => {
    if (!selectedBatchId && activeEnrolledCourses.length > 0) {
      setSelectedBatchId(activeEnrolledCourses[0].id);
    }
  }, [activeEnrolledCourses, selectedBatchId]);

  useEffect(() => {
    if (hubTab !== 'batch' || !selectedBatchId) return;
    let cancelled = false;
    const loadBatch = async () => {
      setBatchLoading(true);
      try {
        const cfg = await fetchBatchXpConfig(selectedBatchId);
        if (currentUser && activeEnrolledCourses.some(c => c.id === selectedBatchId)) {
          await upsertStudentBatchXpMember(
            selectedBatchId,
            currentUser,
            currentUser.xp ?? 0,
            cfg.groupSize
          );
        }
        const [lvls, mems] = await Promise.all([
          fetchBatchXpLevels(selectedBatchId, false),
          fetchBatchXpMembers(selectedBatchId, 300),
        ]);
        if (!cancelled) {
          setBatchConfig(cfg);
          setBatchLevels(lvls);
          setBatchMembers(mems);
        }
      } catch {
        if (!cancelled) setBatchMembers([]);
      } finally {
        if (!cancelled) setBatchLoading(false);
      }
    };
    loadBatch();
    return () => {
      cancelled = true;
    };
  }, [hubTab, selectedBatchId, currentUser, activeEnrolledCourses]);

  const cohorts = useMemo(
    () => partitionIntoCohorts(batchMembers, batchConfig, true),
    [batchMembers, batchConfig]
  );

  const myCohortInfo = useMemo(() => {
    if (!currentUser) return null;
    for (const g of cohorts) {
      const me = g.members.find(m => m.userId === currentUser.id);
      if (me) {
        return { group: g, member: me };
      }
    }
    return null;
  }, [cohorts, currentUser]);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white space-y-3 shrink-0 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/15 rounded-full blur-2xl pointer-events-none" />
          <div className="flex items-center justify-between relative z-10">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-amber-300" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">XP Hub &amp; Leagues</h3>
                <p className="text-[11px] text-slate-300">
                  {examMeta?.shortName || selectedExam.toUpperCase()} · Cohort Progress
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Exam / Batch Hub Switcher */}
          <div className="flex items-center gap-1 p-1 bg-white/10 rounded-xl relative z-10">
            <button
              type="button"
              onClick={() => setHubTab('exam')}
              className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                hubTab === 'exam' ? 'bg-white text-slate-900' : 'text-slate-200 hover:text-white'
              }`}
            >
              Exam XP Hub
            </button>
            <button
              type="button"
              onClick={() => setHubTab('batch')}
              className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer inline-flex items-center justify-center gap-1 ${
                hubTab === 'batch' ? 'bg-white text-slate-900' : 'text-slate-200 hover:text-white'
              }`}
            >
              <Users className="w-3 h-3" />
              Batch Leagues ({batchConfig.groupSize})
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 overflow-y-auto space-y-4 text-slate-700 text-xs">
          {hubTab === 'exam' ? (
            <>
              {/* Student Level Banner */}
              <div className="bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-amber-50 rounded-2xl p-4 border border-amber-200/80">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-2xl shrink-0">{currentTier.badge}</span>
                    <div className="min-w-0">
                      <span className="font-black text-slate-900 text-sm block truncate">
                        Level {currentTier.level}: {currentTier.title}
                      </span>
                      <span className="text-[11px] text-slate-600 font-medium">
                        {examMeta?.shortName || selectedExam.toUpperCase()} Ladder
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0 pl-2">
                    <span className="text-lg font-black text-amber-700 tabular-nums">
                      {currentXp.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-amber-900 font-bold block uppercase tracking-wider">
                      Total XP
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="space-y-1 mt-3">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600">
                    <span>{nextTier ? `Progress to Level ${nextTier.level}` : 'Max Level Reached'}</span>
                    <span>{nextTier ? `${xpToNext.toLocaleString()} XP needed` : 'Master'}</span>
                  </div>
                  <div className="w-full h-2 bg-amber-200/50 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full transition-all duration-500"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Maintain XP Status Banner */}
                <div
                  className={`mt-3 p-2.5 rounded-xl border flex items-center justify-between gap-2 text-[11px] font-semibold ${
                    isMaintaining
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    {isMaintaining ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    )}
                    <span className="truncate">
                      {isMaintaining
                        ? `Level ${currentTier.level} Maintained`
                        : `Need ${maintainDeficit.toLocaleString()} more XP to maintain`}
                    </span>
                  </span>
                  <span className="tabular-nums shrink-0 opacity-90">
                    Min: {maintainXp.toLocaleString()} XP
                  </span>
                </div>

                {/* Vault Shields Inventory */}
                <div className="mt-2.5 pt-2.5 border-t border-amber-200/60 flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-1.5 text-slate-700">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span className="font-semibold">Streak Freeze Shields:</span>
                  </div>
                  <span className="font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                    {streakFreezes} Available
                  </span>
                </div>
              </div>

              {/* Today's Daily Tasks */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
                    <span>Today&apos;s Daily Tasks</span>
                  </h4>
                  <span className="text-[10px] text-slate-500 font-semibold">
                    {completedCount}/3 Ready · {claimedCount}/3 Claimed
                  </span>
                </div>

                <div className="space-y-1.5">
                  {dailyChallenges.map(ch => (
                    <div
                      key={ch.id}
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs shrink-0">
                          {ch.category === 'practice' && '⚡'}
                          {ch.category === 'accuracy' && '🎯'}
                          {ch.category === 'test' && '🔥'}
                          {ch.category === 'revision' && '💡'}
                        </span>
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 block leading-tight text-[11px] truncate">
                            {ch.title}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {ch.currentProgress}/{ch.targetProgress} {ch.unit}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-black text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                          +{ch.xpReward} XP
                        </span>
                        {ch.isClaimed ? (
                          <span className="text-[10px] font-bold text-slate-400">Claimed</span>
                        ) : ch.isCompleted ? (
                          <span className="text-[10px] font-bold text-emerald-600 bg-emerald-100 px-1.5 py-0.5 rounded">
                            Ready
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium text-slate-400">Active</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Exam-Specific XP Level Ladder */}
              <div className="space-y-2">
                <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-500" />
                  <span>{examMeta?.shortName || selectedExam.toUpperCase()} Level Roadmap</span>
                </h4>

                <div className="space-y-1.5">
                  {effectiveLevels.map(tier => {
                    const isCurrent = tier.id === currentTier.id;
                    const isPast = tier.minXp < currentTier.minXp;
                    const reqMaintain = Math.max(0, Number(tier.maintainXp ?? 0));

                    return (
                      <div
                        key={tier.id}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                          isCurrent
                            ? 'bg-amber-50/80 border-amber-400 ring-1 ring-amber-300'
                            : isPast
                              ? 'bg-slate-50/60 border-slate-200 opacity-75'
                              : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-lg shrink-0">{tier.badge}</span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`font-bold text-xs truncate ${
                                  isCurrent ? 'text-amber-900' : 'text-slate-800'
                                }`}
                              >
                                Level {tier.level}: {tier.title}
                              </span>
                              {isCurrent && (
                                <span className="text-[9px] font-bold text-amber-800 bg-amber-200/80 px-1.5 rounded">
                                  Current
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-500 block tabular-nums">
                              {tier.minXp.toLocaleString()}–{tier.maxXp.toLocaleString()} XP · Maintain: {reqMaintain.toLocaleString()} XP
                            </span>
                          </div>
                        </div>

                        {isPast ? (
                          <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1 shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Done
                          </span>
                        ) : isCurrent ? (
                          <span className="text-[10px] font-black text-amber-700 shrink-0">Active</span>
                        ) : (
                          <span className="text-[10px] font-medium text-slate-400 shrink-0 tabular-nums">
                            {tier.minXp - currentXp > 0
                              ? `${(tier.minXp - currentXp).toLocaleString()} left`
                              : 'Next'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>Tasks reset daily at 11:59 PM</span>
                <button
                  type="button"
                  onClick={resetDailyChallenges}
                  className="text-[10px] font-semibold text-slate-400 hover:text-amber-600 underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Reset</span>
                </button>
              </div>
            </>
          ) : (
            /* BATCH 30-STUDENT COHORT LEAGUES TAB */
            <div className="space-y-3.5">
              {activeEnrolledCourses.length === 0 ? (
                <div className="py-8 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                    <Users className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-bold text-sm text-slate-900">No Enrolled Batches Yet</h4>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Enroll in a batch to compete in a {batchConfig.groupSize}-student cohort league where Top 10 move up a level!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setActiveTab('courses');
                    }}
                    className="h-9 px-4 bg-slate-900 text-white text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    Explore Batches
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                      Select Batch
                    </label>
                    <select
                      value={selectedBatchId}
                      onChange={e => setSelectedBatchId(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-slate-50"
                    >
                      {activeEnrolledCourses.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Cohort Rules Banner */}
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="text-[11px] font-bold text-slate-800">
                      {batchConfig.cycleLabel} · Groups of {batchConfig.groupSize}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold text-center">
                      <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <ArrowUp className="w-3 h-3 mx-auto mb-0.5" />
                        1–{batchConfig.promoteTopCount}: Level +1
                      </div>
                      <div className="p-1.5 rounded-lg bg-white text-slate-600 border border-slate-200">
                        <ArrowRight className="w-3 h-3 mx-auto mb-0.5" />
                        {batchConfig.promoteTopCount + 1}–{batchConfig.safeEndRank}: Same
                      </div>
                      <div className="p-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200">
                        <ArrowDown className="w-3 h-3 mx-auto mb-0.5" />
                        {batchConfig.safeEndRank + 1}–{batchConfig.groupSize}: Level -1
                      </div>
                    </div>
                  </div>

                  {batchLoading ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      Loading your cohort group...
                    </div>
                  ) : myCohortInfo ? (
                    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[10px] font-bold text-indigo-700 uppercase">
                            Group {myCohortInfo.group.groupNumber} ({myCohortInfo.group.members.length}/{batchConfig.groupSize})
                          </div>
                          <div className="text-base font-black text-slate-900 tabular-nums">
                            Rank #{myCohortInfo.member.rankInGroup} · Batch Level {myCohortInfo.member.level}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-sm font-black text-amber-700 tabular-nums">
                            {myCohortInfo.member.xp.toLocaleString()} XP
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg ${
                            myCohortInfo.member.zone === 'promote'
                              ? 'bg-emerald-100 text-emerald-800'
                              : myCohortInfo.member.zone === 'demote'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {myCohortInfo.member.zone === 'promote' && (
                            <>
                              <ArrowUp className="w-3 h-3" />
                              Promotion Zone → Level {myCohortInfo.member.projectedLevel}
                            </>
                          )}
                          {myCohortInfo.member.zone === 'safe' && (
                            <>
                              <ArrowRight className="w-3 h-3" />
                              Safe Zone (Stay Level {myCohortInfo.member.level})
                            </>
                          )}
                          {myCohortInfo.member.zone === 'demote' && (
                            <>
                              <ArrowDown className="w-3 h-3" />
                              Demotion Zone → Level {myCohortInfo.member.projectedLevel}
                            </>
                          )}
                        </span>
                        {myCohortInfo.member.lastOutcome &&
                          myCohortInfo.member.lastOutcome !== 'new' && (
                            <span className="text-[10px] text-slate-500 capitalize">
                              Last: {myCohortInfo.member.lastOutcome}
                            </span>
                          )}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                      Earn XP in tests or practice drills to appear in Group 1!
                    </div>
                  )}

                  {myCohortInfo && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-slate-900 text-xs">
                          Top Standings · Group {myCohortInfo.group.groupNumber}
                        </h4>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            setCurrentScreen('leaderboard');
                          }}
                          className="text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer"
                        >
                          Full League →
                        </button>
                      </div>
                      {myCohortInfo.group.members.slice(0, 8).map(m => (
                        <div
                          key={m.userId}
                          className={`px-3 py-2 rounded-xl border flex items-center justify-between ${
                            m.userId === currentUser?.id
                              ? 'bg-emerald-50 border-emerald-400'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-6 text-[11px] font-black text-slate-500 tabular-nums">
                              #{m.rankInGroup}
                            </span>
                            <div className="min-w-0">
                              <span className="font-bold text-slate-900 text-[11px] block truncate">
                                {m.displayName} {m.userId === currentUser?.id ? '(You)' : ''}
                              </span>
                              <span className="text-[10px] text-slate-500">Lvl {m.level}</span>
                            </div>
                          </div>
                          <span className="text-[11px] font-bold text-amber-700 tabular-nums shrink-0">
                            {m.xp.toLocaleString()} XP
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {batchLevels.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <h4 className="font-bold text-slate-900 text-xs">Batch Levels</h4>
                      <div className="space-y-1">
                        {batchLevels.map(lvl => (
                          <div
                            key={lvl.id}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between text-[11px]"
                          >
                            <span className="font-semibold text-slate-800">
                              {lvl.badge} Lvl {lvl.level}: {lvl.title}
                            </span>
                            <span className="text-[10px] text-slate-500 tabular-nums">
                              Maintain: {(lvl.maintainXp ?? 0).toLocaleString()} XP
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              setCurrentScreen('leaderboard');
            }}
            className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span>Leaderboard</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              setActiveTab('practice');
            }}
            className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Practice</span>
          </button>
        </div>
      </div>
    </div>
  );
};
