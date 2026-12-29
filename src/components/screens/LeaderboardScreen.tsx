import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EXAMS_LIST } from '../../data/mockData';
import {
  BatchXpConfig,
  BatchXpMember,
  LeaderboardEntry,
} from '../../types';
import {
  fetchBatchXpConfig,
  subscribeBatchXpMembers,
  subscribeExamLeaderboard,
  upsertStudentBatchXpMember,
} from '../../firebase/adminService';
import {
  DEFAULT_BATCH_XP_CONFIG,
  getEffectiveExamLevels,
  partitionIntoCohorts,
  resolveLevelWithMaintenance,
} from '../../utils/xpHub';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Crown,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';

export const LeaderboardScreen: React.FC = () => {
  const {
    setCurrentScreen,
    currentUser,
    selectedExam,
    xpLevels,
    courses,
    enrollments,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'exam' | 'batch'>('exam');

  // === Exam Leaderboard ===
  const [examRows, setExamRows] = useState<LeaderboardEntry[]>([]);
  const [examLoading, setExamLoading] = useState(true);

  const examMeta = EXAMS_LIST.find(e => e.id === selectedExam);
  const effectiveLevels = useMemo(
    () => getEffectiveExamLevels(xpLevels, selectedExam),
    [xpLevels, selectedExam]
  );

  useEffect(() => {
    setExamLoading(true);
    const unsubscribe = subscribeExamLeaderboard(
      selectedExam,
      rows => {
        setExamRows(rows);
        setExamLoading(false);
      },
      100
    );
    const fallbackTimer = setTimeout(() => setExamLoading(false), 3500);
    return () => {
      clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, [selectedExam]);

  const top3 = examRows.slice(0, 3);
  const remaining = examRows.slice(3);

  // === Batch 30-Student League ===
  const enrolledIdSet = useMemo(
    () =>
      new Set(
        enrollments
          .filter(e => !e.status || e.status === 'active')
          .map(e => e.courseId)
      ),
    [enrollments]
  );

  const orderedCourses = useMemo(
    () =>
      [...courses].sort((a, b) => {
        const ae = enrolledIdSet.has(a.id) ? 0 : 1;
        const be = enrolledIdSet.has(b.id) ? 0 : 1;
        return ae - be || a.title.localeCompare(b.title);
      }),
    [courses, enrolledIdSet]
  );

  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [batchConfig, setBatchConfig] = useState<BatchXpConfig>({
    courseId: '',
    ...DEFAULT_BATCH_XP_CONFIG,
  });
  const [batchMembers, setBatchMembers] = useState<BatchXpMember[]>([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [selectedGroupNum, setSelectedGroupNum] = useState<number>(1);

  useEffect(() => {
    if (!selectedBatchId && orderedCourses.length > 0) {
      setSelectedBatchId(orderedCourses[0].id);
    }
  }, [orderedCourses, selectedBatchId]);

  useEffect(() => {
    if (activeTab !== 'batch' || !selectedBatchId) return;
    let cancelled = false;
    setBatchLoading(true);

    const unsubscribe = subscribeBatchXpMembers(
      selectedBatchId,
      mems => {
        if (!cancelled) {
          setBatchMembers(mems);
          setBatchLoading(false);
        }
      },
      300
    );

    const syncMeta = async () => {
      try {
        const cfg = await fetchBatchXpConfig(selectedBatchId);
        if (!cancelled) setBatchConfig(cfg);
        if (currentUser && enrolledIdSet.has(selectedBatchId)) {
          await upsertStudentBatchXpMember(
            selectedBatchId,
            currentUser,
            currentUser.xp ?? 0,
            cfg.groupSize
          );
        }
      } catch {
        // Ignore transient config errors; live member listener remains active
      } finally {
        if (!cancelled) setBatchLoading(false);
      }
    };
    syncMeta();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [activeTab, selectedBatchId, currentUser?.id, currentUser?.xp, enrolledIdSet]);

  const cohortGroups = useMemo(
    () => partitionIntoCohorts(batchMembers, batchConfig, true),
    [batchMembers, batchConfig]
  );

  useEffect(() => {
    if (cohortGroups.length > 0) {
      // Jump to current user's group if present, else first group
      const userGroup = currentUser
        ? cohortGroups.find(g => g.members.some(m => m.userId === currentUser.id))
        : undefined;
      if (userGroup) {
        setSelectedGroupNum(userGroup.groupNumber);
      } else if (!cohortGroups.some(g => g.groupNumber === selectedGroupNum)) {
        setSelectedGroupNum(cohortGroups[0].groupNumber);
      }
    }
  }, [cohortGroups, currentUser]);

  const activeGroup =
    cohortGroups.find(g => g.groupNumber === selectedGroupNum) || cohortGroups[0];

  const getBadgeForLevel = (levelNum: number, xp: number): string => {
    const match =
      effectiveLevels.find(l => l.level === levelNum) ||
      resolveLevelWithMaintenance(xp, effectiveLevels).currentTier;
    return match.badge || '⚡';
  };

  return (
    <div className="flex-1 flex flex-col justify-between bg-[#F6F7F9] text-slate-800 overflow-y-auto">
      {/* Top Header */}
      <div className="p-4 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => setCurrentScreen('main')}
          className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="text-center flex-1 px-3">
          <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">
            {activeTab === 'exam'
              ? examMeta?.shortName || selectedExam.toUpperCase()
              : `${batchConfig.groupSize}-Student Groups`}
          </span>
          <h1 className="text-sm font-bold text-slate-900">Leaderboard</h1>
        </div>

        <div className="w-8" />
      </div>

      <div className="flex-1 p-4 space-y-4">
        {/* Main Switcher */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('exam')}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
              activeTab === 'exam' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Trophy className="w-3.5 h-3.5 text-amber-500" />
            Exam Leaderboard
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('batch')}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
              activeTab === 'batch' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-indigo-600" />
            Batch Leagues
          </button>
        </div>

        {/* ================================================================ */}
        {/* EXAM LEADERBOARD                                                 */}
        {/* ================================================================ */}
        {activeTab === 'exam' && (
          <>
            {examLoading ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
                Loading {examMeta?.shortName || selectedExam.toUpperCase()} rankings...
              </div>
            ) : examRows.length === 0 ? (
              <div className="bg-white border border-slate-200/80 rounded-2xl p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <Trophy className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-slate-900">
                    No rankings for {examMeta?.shortName || selectedExam.toUpperCase()} yet
                  </h2>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                    Attempt mock tests or daily drills to earn XP and climb your exam leaderboard.
                  </p>
                </div>
                {currentUser && (
                  <div className="pt-3 border-t border-slate-100 text-xs text-slate-700 font-medium tabular-nums">
                    Your XP: <span className="font-bold text-amber-700">{(currentUser.xp ?? 0).toLocaleString()}</span> · Level:{' '}
                    <span className="font-bold">{currentUser.level ?? 1}</span>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Top 3 Podium */}
                <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-sm">
                  <div className="text-center mb-4">
                    <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wide">
                      {examMeta?.shortName || selectedExam.toUpperCase()} Top Performers
                    </span>
                  </div>
                  <div className="flex items-end justify-center gap-3 pt-2">
                    {top3[1] && (
                      <div className="flex-1 flex flex-col items-center">
                        <span className="text-xl mb-1">{getBadgeForLevel(top3[1].level, top3[1].xp)}</span>
                        <span className="text-[11px] font-bold text-slate-200 truncate max-w-[80px]">
                          {top3[1].displayName.split(' ')[0]}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                          {top3[1].xp.toLocaleString()} XP
                        </span>
                        <div className="w-full bg-slate-800 rounded-t-xl h-20 mt-2 border-t-2 border-slate-300 flex flex-col items-center justify-center">
                          <span className="text-lg font-black text-slate-300">2</span>
                          <span className="text-[9px] text-slate-400 font-semibold">Lvl {top3[1].level}</span>
                        </div>
                      </div>
                    )}
                    {top3[0] && (
                      <div className="flex-1 flex flex-col items-center -mt-4">
                        <Crown className="w-5 h-5 text-amber-400 fill-amber-400 mb-0.5" />
                        <span className="text-2xl mb-1">{getBadgeForLevel(top3[0].level, top3[0].xp)}</span>
                        <span className="text-xs font-bold text-amber-300 truncate max-w-[90px]">
                          {top3[0].displayName.split(' ')[0]}
                        </span>
                        <span className="text-[10px] text-emerald-400 font-mono font-bold tabular-nums">
                          {top3[0].xp.toLocaleString()} XP
                        </span>
                        <div className="w-full bg-slate-800 rounded-t-xl h-28 mt-2 border-t-2 border-amber-400 flex flex-col items-center justify-center">
                          <span className="text-2xl font-black text-amber-400">1</span>
                          <span className="text-[10px] text-amber-200 font-semibold">Lvl {top3[0].level}</span>
                        </div>
                      </div>
                    )}
                    {top3[2] && (
                      <div className="flex-1 flex flex-col items-center">
                        <span className="text-xl mb-1">{getBadgeForLevel(top3[2].level, top3[2].xp)}</span>
                        <span className="text-[11px] font-bold text-slate-200 truncate max-w-[80px]">
                          {top3[2].displayName.split(' ')[0]}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                          {top3[2].xp.toLocaleString()} XP
                        </span>
                        <div className="w-full bg-slate-800 rounded-t-xl h-16 mt-2 border-t-2 border-amber-600 flex flex-col items-center justify-center">
                          <span className="text-lg font-black text-amber-500">3</span>
                          <span className="text-[9px] text-slate-400 font-semibold">Lvl {top3[2].level}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Full Exam Rankings List */}
                <div className="space-y-2">
                  {(remaining.length > 0 ? remaining : examRows).map((item, idx) => {
                    const rank = remaining.length > 0 ? idx + 4 : idx + 1;
                    const isMe = currentUser?.id === item.userId;
                    const tierMatch =
                      effectiveLevels.find(l => l.level === item.level) ||
                      resolveLevelWithMaintenance(item.xp, effectiveLevels).currentTier;
                    const reqMaintain = Math.max(0, Number(tierMatch.maintainXp ?? 0));
                    const isSafe = item.xp >= reqMaintain;
                    return (
                      <div
                        key={item.userId}
                        className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                          isMe ? 'bg-emerald-50 border-emerald-500' : 'bg-white border-slate-200/90'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-6 text-center font-bold text-xs text-slate-500 tabular-nums">
                            #{rank}
                          </span>
                          <span className="text-lg shrink-0">{tierMatch.badge}</span>
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-slate-900 truncate">
                              {item.displayName} {isMe ? '(You)' : ''}
                            </h4>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              <span className="text-[10px] text-slate-500 font-medium">
                                Lvl {item.level} · {item.rankTitle}
                              </span>
                              {reqMaintain > 0 && (
                                <span
                                  className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.2 rounded ${
                                    isSafe
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-rose-100 text-rose-700'
                                  }`}
                                >
                                  {isSafe ? (
                                    <>
                                      <CheckCircle2 className="w-2.5 h-2.5" />
                                      Maintained
                                    </>
                                  ) : (
                                    <>
                                      <ShieldAlert className="w-2.5 h-2.5" />
                                      At Risk
                                    </>
                                  )}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="text-right tabular-nums shrink-0">
                          <span className="text-xs font-black block text-amber-700">
                            {item.xp.toLocaleString()} XP
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}

        {/* ================================================================ */}
        {/* BATCH 30-STUDENT COHORT LEAGUES                                  */}
        {/* ================================================================ */}
        {activeTab === 'batch' && (
          <div className="space-y-3.5">
            {orderedCourses.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
                <Users className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-900">No batches available yet</p>
                <p className="text-xs text-slate-500">
                  Once batches are published, 30-student cohort leagues appear here.
                </p>
              </div>
            ) : (
              <>
                <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                  <select
                    value={selectedBatchId}
                    onChange={e => setSelectedBatchId(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-slate-50"
                  >
                    {orderedCourses.map(c => (
                      <option key={c.id} value={c.id}>
                        {enrolledIdSet.has(c.id) ? '✓ ' : ''}
                        {c.title}
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold text-center">
                    <div className="py-1.5 px-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <ArrowUp className="w-3 h-3 mx-auto mb-0.5" />
                      1–{batchConfig.promoteTopCount} Next Lvl
                    </div>
                    <div className="py-1.5 px-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                      <ArrowRight className="w-3 h-3 mx-auto mb-0.5" />
                      {batchConfig.promoteTopCount + 1}–{batchConfig.safeEndRank} Same Lvl
                    </div>
                    <div className="py-1.5 px-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200">
                      <ArrowDown className="w-3 h-3 mx-auto mb-0.5" />
                      {batchConfig.safeEndRank + 1}–{batchConfig.groupSize} Down Lvl
                    </div>
                  </div>
                </div>

                {/* Group Selector Pills */}
                {cohortGroups.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {cohortGroups.map(g => (
                      <button
                        key={g.groupNumber}
                        type="button"
                        onClick={() => setSelectedGroupNum(g.groupNumber)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border shrink-0 cursor-pointer tabular-nums ${
                          selectedGroupNum === g.groupNumber
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        Group {g.groupNumber} ({g.members.length}/{batchConfig.groupSize})
                      </button>
                    ))}
                  </div>
                )}

                {batchLoading ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                    Loading batch cohort league...
                  </div>
                ) : !activeGroup || activeGroup.members.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
                    <Users className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-900">No students in this cohort yet</p>
                    <p className="text-xs text-slate-500">
                      Enrolled batch students appear automatically in groups of {batchConfig.groupSize}.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {activeGroup.members.map(m => {
                      const isMe = currentUser?.id === m.userId;
                      const zoneStyle =
                        m.zone === 'promote'
                          ? 'border-l-4 border-l-emerald-500'
                          : m.zone === 'demote'
                            ? 'border-l-4 border-l-rose-400'
                            : 'border-l-4 border-l-slate-300';
                      const zonePill =
                        m.zone === 'promote'
                          ? 'bg-emerald-100 text-emerald-800'
                          : m.zone === 'demote'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-100 text-slate-600';
                      return (
                        <div
                          key={m.userId}
                          className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${zoneStyle} ${
                            isMe ? 'bg-emerald-50 border-emerald-400' : 'bg-white border-slate-200/90'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-7 text-center font-black text-xs text-slate-600 tabular-nums">
                              #{m.rankInGroup}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">
                                {m.displayName} {isMe ? '(You)' : ''}
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                <span className="text-[10px] font-semibold text-slate-600">
                                  Lvl {m.level}
                                </span>
                                <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${zonePill}`}>
                                  {m.zone === 'promote'
                                    ? `↑ Lvl ${m.projectedLevel}`
                                    : m.zone === 'demote'
                                      ? `↓ Lvl ${m.projectedLevel}`
                                      : '→ Same Lvl'}
                                </span>
                                {m.lastOutcome && m.lastOutcome !== 'new' && (
                                  <span className="text-[9px] text-slate-400 capitalize">
                                    Last: {m.lastOutcome}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <span className="text-xs font-black text-amber-700 tabular-nums shrink-0">
                            {m.xp.toLocaleString()} XP
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <div className="p-3 bg-slate-100 rounded-2xl flex items-center gap-2 text-slate-500 text-[11px]">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Only display names, XP, and level are shown. Contact details stay strictly private.</span>
        </div>
      </div>
    </div>
  );
};
