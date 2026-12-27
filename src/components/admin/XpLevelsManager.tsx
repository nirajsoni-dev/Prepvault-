import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BatchXpConfig,
  BatchXpMember,
  ExamType,
  LeaderboardEntry,
  ManagedCourse,
  User,
  XpLevel,
} from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import {
  adminDeleteBatchXpLevel,
  adminDeleteBatchXpMember,
  adminDeleteXpLevel,
  adminSaveBatchXpConfig,
  adminSaveBatchXpLevel,
  adminSaveXpLevel,
  adminSeedBatchXpMembersFromUsers,
  adminSeedLeaderboardFromUsers,
  adminSeedStarterXpLevels,
  adminSettleBatchCohortCycle,
  adminUpdateLeaderboardEntry,
  adminUpsertBatchXpMember,
  fetchBatchXpConfig,
  fetchBatchXpLevels,
  fetchBatchXpMembers,
  fetchExamLeaderboard,
} from '../../firebase/adminService';
import {
  DEFAULT_BATCH_XP_CONFIG,
  getEffectiveExamLevels,
  partitionIntoCohorts,
  resolveLevelWithMaintenance,
} from '../../utils/xpHub';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit2,
  Layers,
  Plus,
  RefreshCw,
  Settings2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';

const BADGE_PRESETS = ['🌱', '⚡', '🥉', '🥈', '🥇', '👑', '🔥', '🚀', '💎', '🏆', '🎯', '🌟'];

type ManagerTab = 'levels' | 'leaderboard' | 'batch_leagues';

interface XpLevelsManagerProps {
  levels: XpLevel[];
  courses: ManagedCourse[];
  users: User[];
  loading: boolean;
  allowedExamIds?: ExamType[];
  isGlobalRole?: boolean;
  onRefresh: () => Promise<void>;
  onSeedLevels: (examId?: ExamType | 'global') => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (cfg: {
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  }) => void;
}

function getExamLabel(examId: ExamType | 'global'): string {
  if (examId === 'global') return 'Global Default';
  return EXAMS_LIST.find(e => e.id === examId)?.shortName || examId.toUpperCase();
}

export const XpLevelsManager: React.FC<XpLevelsManagerProps> = ({
  levels,
  courses,
  users,
  loading,
  allowedExamIds,
  isGlobalRole = false,
  onRefresh,
  onSeedLevels,
  onToast,
  onConfirm,
}) => {
  const isExamRestricted = Boolean(allowedExamIds && allowedExamIds.length > 0);
  const availableExams = useMemo(
    () =>
      isExamRestricted
        ? EXAMS_LIST.filter(e => allowedExamIds!.includes(e.id))
        : EXAMS_LIST,
    [isExamRestricted, allowedExamIds]
  );

  const [tab, setTab] = useState<ManagerTab>('levels');

  // === Tab 1: Exam & Global XP Levels ===
  const [levelScope, setLevelScope] = useState<ExamType | 'global'>(
    isExamRestricted ? (availableExams[0]?.id || 'jee-main') : 'global'
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<XpLevel | null>(null);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [modalExamScope, setModalExamScope] = useState<ExamType | 'global'>('global');
  const [levelNum, setLevelNum] = useState(1);
  const [title, setTitle] = useState('');
  const [minXp, setMinXp] = useState(0);
  const [maxXp, setMaxXp] = useState(500);
  const [maintainXp, setMaintainXp] = useState(0);
  const [badge, setBadge] = useState('⚡');
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (isExamRestricted && levelScope === 'global' && availableExams.length > 0) {
      setLevelScope(availableExams[0].id);
    }
  }, [isExamRestricted, levelScope, availableExams]);

  const scopedLevels = useMemo(() => {
    if (levelScope === 'global') {
      return levels.filter(l => !l.examId || l.examId === 'global');
    }
    return levels.filter(l => l.examId === levelScope);
  }, [levels, levelScope]);

  const openCreateModal = (targetBatchId?: string) => {
    const sourceList = targetBatchId ? batchLevels : scopedLevels;
    const highestLevel = sourceList.reduce((m, l) => Math.max(m, l.level), 0);
    const highestMaxXp = sourceList.reduce((m, l) => Math.max(m, l.maxXp), 0);
    const suggestedMin = highestMaxXp;
    setEditing(null);
    setModalBatchCourseId(targetBatchId || null);
    setModalExamScope(levelScope);
    setLevelNum(highestLevel + 1);
    setTitle('');
    setMinXp(suggestedMin);
    setMaxXp(suggestedMin + 1000);
    setMaintainXp(suggestedMin === 0 ? 0 : Math.round(suggestedMin * 0.8));
    setBadge(BADGE_PRESETS[highestLevel % BADGE_PRESETS.length]);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEditModal = (lvl: XpLevel, targetBatchId?: string) => {
    setEditing(lvl);
    setModalBatchCourseId(targetBatchId || null);
    setModalExamScope(lvl.examId || 'global');
    setLevelNum(lvl.level);
    setTitle(lvl.title);
    setMinXp(lvl.minXp);
    setMaxXp(lvl.maxXp);
    setMaintainXp(Number(lvl.maintainXp ?? 0));
    setBadge(lvl.badge);
    setIsActive(lvl.isActive);
    setModalOpen(true);
  };

  const [modalBatchCourseId, setModalBatchCourseId] = useState<string | null>(null);

  const handleSaveLevel = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      onToast('Level title must be at least 2 characters.', 'error');
      return;
    }
    if (maxXp <= minXp) {
      onToast('Max XP must be greater than Min XP.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload: Omit<XpLevel, 'id' | 'updatedAt'> = {
        level: levelNum,
        title: cleanTitle,
        minXp,
        maxXp,
        maintainXp: Math.max(0, maintainXp),
        examId: modalBatchCourseId ? 'global' : modalExamScope,
        badge: badge.trim() || '⚡',
        isActive,
      };
      if (modalBatchCourseId) {
        await adminSaveBatchXpLevel(modalBatchCourseId, payload, editing?.id);
        onToast(editing ? `Updated Batch Level ${levelNum}` : `Added Batch Level ${levelNum}`);
        await loadBatchLeague(modalBatchCourseId);
      } else {
        await adminSaveXpLevel(payload, editing?.id);
        onToast(
          editing
            ? `Updated ${getExamLabel(modalExamScope)} Level ${levelNum}`
            : `Added ${getExamLabel(modalExamScope)} Level ${levelNum}`
        );
        await onRefresh();
      }
      setModalOpen(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save XP level.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (lvl: XpLevel) => {
    try {
      await adminSaveXpLevel(
        {
          level: lvl.level,
          title: lvl.title,
          minXp: lvl.minXp,
          maxXp: lvl.maxXp,
          maintainXp: lvl.maintainXp ?? 0,
          examId: lvl.examId || 'global',
          badge: lvl.badge,
          isActive: !lvl.isActive,
        },
        lvl.id
      );
      onToast(`Level ${lvl.level} is now ${!lvl.isActive ? 'active' : 'hidden'}`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleDeleteLevel = (lvl: XpLevel) => {
    onConfirm({
      title: `Delete Level ${lvl.level}?`,
      message: `Remove "${lvl.title}" (${getExamLabel(lvl.examId || 'global')}) from the XP Hub?`,
      confirmLabel: 'Delete Level',
      onConfirm: async () => {
        try {
          await adminDeleteXpLevel(lvl.id, `Level ${lvl.level}: ${lvl.title}`);
          onToast(`Deleted Level ${lvl.level}: ${lvl.title}`);
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete level.', 'error');
        }
      },
    });
  };

  const handleSeedScope = async () => {
    setSeeding(true);
    try {
      if (levelScope === 'global') {
        await onSeedLevels('global');
      } else {
        const count = await adminSeedStarterXpLevels(levelScope);
        onToast(`Loaded ${count} starter levels for ${getExamLabel(levelScope)}`);
        await onRefresh();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to seed levels.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  // === Tab 2: Exam Leaderboard ===
  const [lbExam, setLbExam] = useState<ExamType>(availableExams[0]?.id || 'jee-main');
  const [lbEntries, setLbEntries] = useState<LeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbSyncing, setLbSyncing] = useState(false);
  const [lbEditModal, setLbEditModal] = useState<{
    mode: 'edit' | 'create';
    userId: string;
    displayName: string;
    avatarUrl?: string;
    examId: ExamType;
    xp: number;
    level: number;
    rankTitle: string;
    syncToUserDoc: boolean;
  } | null>(null);
  const [lbSaving, setLbSaving] = useState(false);

  const loadExamLeaderboard = useCallback(async (examId: ExamType) => {
    setLbLoading(true);
    try {
      const rows = await fetchExamLeaderboard(examId, 100);
      setLbEntries(rows);
    } catch {
      setLbEntries([]);
    } finally {
      setLbLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'leaderboard') {
      loadExamLeaderboard(lbExam);
    }
  }, [tab, lbExam, loadExamLeaderboard]);

  const effectiveLbLadder = useMemo(
    () => getEffectiveExamLevels(levels, lbExam),
    [levels, lbExam]
  );

  const handleSeedLeaderboard = async () => {
    setLbSyncing(true);
    try {
      const count = await adminSeedLeaderboardFromUsers(users, levels, lbExam);
      if (count === 0) {
        onToast(`No student profiles found for ${getExamLabel(lbExam)}.`, 'error');
      } else {
        onToast(`Synced ${count} student(s) into ${getExamLabel(lbExam)} leaderboard.`);
        await loadExamLeaderboard(lbExam);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to sync leaderboard.', 'error');
    } finally {
      setLbSyncing(false);
    }
  };

  const handleSaveLbEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lbEditModal) return;
    if (!lbEditModal.userId.trim() || !lbEditModal.displayName.trim()) {
      onToast('Student ID and display name are required.', 'error');
      return;
    }
    setLbSaving(true);
    try {
      await adminUpdateLeaderboardEntry({
        userId: lbEditModal.userId.trim(),
        displayName: lbEditModal.displayName.trim(),
        avatarUrl: lbEditModal.avatarUrl,
        examId: lbEditModal.examId,
        xp: lbEditModal.xp,
        level: lbEditModal.level,
        rankTitle: lbEditModal.rankTitle.trim() || 'Aspirant',
        syncToUserDoc: isGlobalRole && lbEditModal.syncToUserDoc,
      });
      onToast(`Updated ${lbEditModal.displayName} (Lvl ${lbEditModal.level})`);
      setLbEditModal(null);
      await loadExamLeaderboard(lbExam);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update leaderboard entry.', 'error');
    } finally {
      setLbSaving(false);
    }
  };

  // === Tab 3: Batch 30-Student Leagues ===
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [batchConfig, setBatchConfig] = useState<BatchXpConfig>({
    courseId: '',
    ...DEFAULT_BATCH_XP_CONFIG,
  });
  const [batchLevels, setBatchLevels] = useState<XpLevel[]>([]);
  const [batchMembers, setBatchMembers] = useState<BatchXpMember[]>([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [showBatchConfig, setShowBatchConfig] = useState(false);
  const [showBatchLevels, setShowBatchLevels] = useState(false);
  const [savingBatchConfig, setSavingBatchConfig] = useState(false);
  const [selectedGroupNumber, setSelectedGroupNumber] = useState<number>(1);
  const [syncingBatchUsers, setSyncingBatchUsers] = useState(false);
  const [settlingCycle, setSettlingCycle] = useState(false);
  const [memberModal, setMemberModal] = useState<{
    userId: string;
    displayName: string;
    xp: number;
    level: number;
    groupNumber: number;
    isEdit: boolean;
  } | null>(null);
  const [savingMember, setSavingMember] = useState(false);

  const visibleCourses = useMemo(() => {
    if (!isExamRestricted) return courses;
    return courses.filter(c => {
      const ids = c.examIds && c.examIds.length > 0 ? c.examIds : [c.examId];
      return ids.some(id => allowedExamIds!.includes(id));
    });
  }, [courses, isExamRestricted, allowedExamIds]);

  useEffect(() => {
    if (!selectedBatchId && visibleCourses.length > 0) {
      setSelectedBatchId(visibleCourses[0].id);
    }
  }, [visibleCourses, selectedBatchId]);

  const loadBatchLeague = useCallback(async (courseId: string) => {
    if (!courseId) return;
    setBatchLoading(true);
    try {
      const [cfg, lvls, mems] = await Promise.all([
        fetchBatchXpConfig(courseId),
        fetchBatchXpLevels(courseId, true),
        fetchBatchXpMembers(courseId, 300),
      ]);
      setBatchConfig(cfg);
      setBatchLevels(lvls);
      setBatchMembers(mems);
    } catch {
      setBatchMembers([]);
    } finally {
      setBatchLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'batch_leagues' && selectedBatchId) {
      loadBatchLeague(selectedBatchId);
    }
  }, [tab, selectedBatchId, loadBatchLeague]);

  const cohortGroups = useMemo(
    () => partitionIntoCohorts(batchMembers, batchConfig, true),
    [batchMembers, batchConfig]
  );

  useEffect(() => {
    if (cohortGroups.length > 0 && !cohortGroups.some(g => g.groupNumber === selectedGroupNumber)) {
      setSelectedGroupNumber(cohortGroups[0].groupNumber);
    }
  }, [cohortGroups, selectedGroupNumber]);

  const activeCohort = cohortGroups.find(g => g.groupNumber === selectedGroupNumber) || cohortGroups[0];

  const handleSaveBatchConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId) return;
    setSavingBatchConfig(true);
    try {
      await adminSaveBatchXpConfig({
        courseId: selectedBatchId,
        isEnabled: batchConfig.isEnabled,
        groupSize: batchConfig.groupSize,
        promoteTopCount: batchConfig.promoteTopCount,
        safeEndRank: batchConfig.safeEndRank,
        cycleLabel: batchConfig.cycleLabel,
      });
      onToast('Saved batch cohort league rules');
      setShowBatchConfig(false);
      await loadBatchLeague(selectedBatchId);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save league rules.', 'error');
    } finally {
      setSavingBatchConfig(false);
    }
  };

  const handleSyncBatchUsers = async () => {
    if (!selectedBatchId || users.length === 0) return;
    setSyncingBatchUsers(true);
    try {
      const count = await adminSeedBatchXpMembersFromUsers(
        selectedBatchId,
        users,
        batchConfig.groupSize
      );
      onToast(`Synced ${count} student(s) into groups of ${batchConfig.groupSize}`);
      await loadBatchLeague(selectedBatchId);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to sync students.', 'error');
    } finally {
      setSyncingBatchUsers(false);
    }
  };

  const handleSettleCycle = () => {
    if (!selectedBatchId || cohortGroups.length === 0) return;
    let promoteCount = 0;
    let stayCount = 0;
    let demoteCount = 0;
    cohortGroups.forEach(g =>
      g.members.forEach(m => {
        if (m.zone === 'promote') promoteCount += 1;
        else if (m.zone === 'demote') demoteCount += 1;
        else stayCount += 1;
      })
    );
    onConfirm({
      title: 'Settle Cohort Cycle?',
      message: `Across ${cohortGroups.length} group(s) (size ${batchConfig.groupSize}): ${promoteCount} students (Top ${batchConfig.promoteTopCount}) move to Level +1, ${stayCount} students (${batchConfig.promoteTopCount + 1}–${batchConfig.safeEndRank}) stay same level, and ${demoteCount} students (${batchConfig.safeEndRank + 1}–${batchConfig.groupSize}) move to Level -1.`,
      confirmLabel: 'Apply Promotions & Demotions',
      onConfirm: async () => {
        setSettlingCycle(true);
        try {
          const res = await adminSettleBatchCohortCycle(selectedBatchId, cohortGroups);
          onToast(`Cycle settled: ${res.promoted} up, ${res.stayed} stayed, ${res.demoted} down`);
          await loadBatchLeague(selectedBatchId);
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to settle cycle.', 'error');
        } finally {
          setSettlingCycle(false);
        }
      },
    });
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId || !memberModal) return;
    setSavingMember(true);
    try {
      await adminUpsertBatchXpMember(selectedBatchId, {
        userId: memberModal.userId.trim() || `stu_${Date.now()}`,
        displayName: memberModal.displayName.trim() || 'Student',
        xp: memberModal.xp,
        level: memberModal.level,
        groupNumber: memberModal.groupNumber,
      });
      onToast(`Saved ${memberModal.displayName} in Group ${memberModal.groupNumber}`);
      setMemberModal(null);
      await loadBatchLeague(selectedBatchId);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save member.', 'error');
    } finally {
      setSavingMember(false);
    }
  };

  const handleDeleteMember = (m: BatchXpMember) => {
    if (!selectedBatchId) return;
    onConfirm({
      title: `Remove ${m.displayName}?`,
      message: 'Remove this student from the batch cohort league?',
      confirmLabel: 'Remove',
      onConfirm: async () => {
        try {
          await adminDeleteBatchXpMember(selectedBatchId, m.userId, m.displayName);
          onToast(`Removed ${m.displayName}`);
          await loadBatchLeague(selectedBatchId);
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to remove student.', 'error');
        }
      },
    });
  };

  const handleDeleteBatchLevel = (lvl: XpLevel) => {
    if (!selectedBatchId) return;
    onConfirm({
      title: `Delete Batch Level ${lvl.level}?`,
      message: `Remove "${lvl.title}" from this batch's XP ladder?`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await adminDeleteBatchXpLevel(selectedBatchId, lvl.id, `Level ${lvl.level}: ${lvl.title}`);
          onToast(`Deleted Batch Level ${lvl.level}`);
          await loadBatchLeague(selectedBatchId);
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete batch level.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Header + 3-Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            XP Hub &amp; Cohort Leagues
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Control exam-specific XP levels with Maintenance XP, update exam leaderboard levels, and run 30-student batch cohort leagues.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('levels')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-all ${
            tab === 'levels' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Trophy className="w-3.5 h-3.5 text-amber-500" />
          Exam XP Levels
        </button>
        <button
          type="button"
          onClick={() => setTab('leaderboard')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-all ${
            tab === 'leaderboard' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Award className="w-3.5 h-3.5 text-emerald-600" />
          Exam Leaderboard
        </button>
        <button
          type="button"
          onClick={() => setTab('batch_leagues')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-all ${
            tab === 'batch_leagues' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-3.5 h-3.5 text-indigo-600" />
          Batch 30-Student Leagues
        </button>
      </div>

      {/* ================================================================ */}
      {/* TAB 1: EXAM & GLOBAL XP LEVELS (with Maintain XP)                */}
      {/* ================================================================ */}
      {tab === 'levels' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200/80 rounded-2xl p-3.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-slate-600">Exam Scope:</span>
              <select
                value={levelScope}
                onChange={e => setLevelScope(e.target.value as ExamType | 'global')}
                className="h-9 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                {!isExamRestricted && <option value="global">Global Default Ladder</option>}
                {availableExams.map(ex => (
                  <option key={ex.id} value={ex.id}>
                    {ex.shortName} ({ex.name})
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-slate-500">
                {scopedLevels.length} level(s)
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {scopedLevels.length === 0 && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeedScope}
                  className="h-9 px-3.5 bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {seeding ? 'Loading...' : `Load Defaults for ${getExamLabel(levelScope)}`}
                </button>
              )}
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="h-9 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-400" />
                Add Level
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
            {loading && scopedLevels.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">Loading XP levels...</div>
            ) : scopedLevels.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
                  <Trophy className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900">
                    No custom levels for {getExamLabel(levelScope)}
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {levelScope === 'global'
                      ? 'Add global default tiers or load the starter 6 levels.'
                      : 'Students in this exam currently inherit the Global Default ladder. Load defaults or add custom levels with exam-specific Maintenance XP.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {scopedLevels.map(lvl => (
                  <div
                    key={lvl.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-2xl shrink-0">
                        {lvl.badge}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            Level {lvl.level}: {lvl.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(lvl)}
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg cursor-pointer transition-colors ${
                              lvl.isActive
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                            }`}
                          >
                            {lvl.isActive ? 'Active' : 'Hidden'}
                          </button>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 tabular-nums">
                            Maintain: {(lvl.maintainXp ?? 0).toLocaleString()} XP
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                          Range: {lvl.minXp.toLocaleString()} – {lvl.maxXp.toLocaleString()} XP
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => openEditModal(lvl)}
                        className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLevel(lvl)}
                        className="h-8 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 2: EXAM LEADERBOARD (Update student level & XP)              */}
      {/* ================================================================ */}
      {tab === 'leaderboard' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200/80 rounded-2xl p-3.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-slate-600">Exam Leaderboard:</span>
              <select
                value={lbExam}
                onChange={e => setLbExam(e.target.value as ExamType)}
                className="h-9 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                {availableExams.map(ex => (
                  <option key={ex.id} value={ex.id}>
                    {ex.shortName} ({ex.name})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => loadExamLeaderboard(lbExam)}
                className="h-9 px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
                title="Refresh leaderboard"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${lbLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {isGlobalRole && users.length > 0 && (
                <button
                  type="button"
                  disabled={lbSyncing}
                  onClick={handleSeedLeaderboard}
                  className="h-9 px-3.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  {lbSyncing ? 'Syncing...' : 'Sync Users'}
                </button>
              )}
              {(isGlobalRole || !isExamRestricted) && (
                <button
                  type="button"
                  onClick={() =>
                    setLbEditModal({
                      mode: 'create',
                      userId: '',
                      displayName: '',
                      examId: lbExam,
                      xp: 0,
                      level: 1,
                      rankTitle: effectiveLbLadder[0]?.title || 'Aspirant',
                      syncToUserDoc: false,
                    })
                  }
                  className="h-9 px-3.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-400" />
                  Add Entry
                </button>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
            {lbLoading ? (
              <div className="p-8 text-center text-xs text-slate-500">Loading {getExamLabel(lbExam)} leaderboard...</div>
            ) : lbEntries.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Award className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-900">
                  No entries on {getExamLabel(lbExam)} leaderboard yet
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Students appear automatically when they sign in, or click Sync Users to import existing student profiles.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4">Rank</th>
                      <th className="py-2.5 px-4">Student</th>
                      <th className="py-2.5 px-4 text-right">XP</th>
                      <th className="py-2.5 px-4">Level</th>
                      <th className="py-2.5 px-4">Maintain Status</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {lbEntries.map((entry, idx) => {
                      const tierMatch =
                        effectiveLbLadder.find(l => l.level === entry.level) ||
                        resolveLevelWithMaintenance(entry.xp, effectiveLbLadder).currentTier;
                      const reqXp = Math.max(0, Number(tierMatch.maintainXp ?? 0));
                      const isSafe = entry.xp >= reqXp;
                      return (
                        <tr key={entry.userId} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-bold text-slate-700 tabular-nums">#{idx + 1}</td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{entry.displayName}</div>
                            <div className="text-[10px] text-slate-400 font-mono truncate max-w-[160px]">
                              {entry.userId}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-amber-700 tabular-nums">
                            {entry.xp.toLocaleString()} XP
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                              <span>{tierMatch.badge}</span>
                              Lvl {entry.level} · {entry.rankTitle}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            {isSafe ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 font-semibold text-[11px] tabular-nums">
                                <CheckCircle2 className="w-3 h-3" />
                                Safe (≥ {reqXp.toLocaleString()})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 font-semibold text-[11px] tabular-nums">
                                <ShieldAlert className="w-3 h-3" />
                                Need {(reqXp - entry.xp).toLocaleString()} XP
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setLbEditModal({
                                  mode: 'edit',
                                  userId: entry.userId,
                                  displayName: entry.displayName,
                                  avatarUrl: entry.avatarUrl,
                                  examId: entry.examId,
                                  xp: entry.xp,
                                  level: entry.level,
                                  rankTitle: entry.rankTitle,
                                  syncToUserDoc: isGlobalRole,
                                })
                              }
                              className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit2 className="w-3 h-3" />
                              Edit Level
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 3: BATCH 30-STUDENT COHORT LEAGUES                           */}
      {/* ================================================================ */}
      {tab === 'batch_leagues' && (
        <div className="space-y-4">
          {visibleCourses.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
              <Layers className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-900">No batches available</p>
              <p className="text-xs text-slate-500">
                Create a batch in Batches &amp; Pricing first to configure its 30-student cohort XP league.
              </p>
            </div>
          ) : (
            <>
              {/* Batch Selector + Actions */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-slate-600">Select Batch:</span>
                    <select
                      value={selectedBatchId}
                      onChange={e => setSelectedBatchId(e.target.value)}
                      className="h-9 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-slate-50 min-w-[200px]"
                    >
                      {visibleCourses.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.title} ({getExamLabel(c.examId)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setShowBatchConfig(v => !v)}
                      className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      Rules ({batchConfig.groupSize}/{batchConfig.promoteTopCount}/{batchConfig.safeEndRank})
                      {showBatchConfig ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowBatchLevels(v => !v)}
                      className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trophy className="w-3.5 h-3.5 text-amber-500" />
                      Batch Levels ({batchLevels.length})
                      {showBatchLevels ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                    {users.length > 0 && (
                      <button
                        type="button"
                        disabled={syncingBatchUsers}
                        onClick={handleSyncBatchUsers}
                        className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                        {syncingBatchUsers ? 'Syncing...' : 'Sync Users'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setMemberModal({
                          userId: `stu_${Date.now()}`,
                          displayName: '',
                          xp: 0,
                          level: 1,
                          groupNumber: selectedGroupNumber || 1,
                          isEdit: false,
                        })
                      }
                      className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-emerald-400" />
                      Add Member
                    </button>
                    <button
                      type="button"
                      disabled={settlingCycle || cohortGroups.length === 0}
                      onClick={handleSettleCycle}
                      className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {settlingCycle ? 'Settling...' : 'Settle Cycle'}
                    </button>
                  </div>
                </div>

                {/* Rule Legend Strip */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold pt-1">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                    Group Size: {batchConfig.groupSize} Students
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 inline-flex items-center gap-1">
                    <ArrowUp className="w-3 h-3" />
                    Rank 1–{batchConfig.promoteTopCount}: Next Level (+1)
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 inline-flex items-center gap-1">
                    <ArrowRight className="w-3 h-3" />
                    Rank {batchConfig.promoteTopCount + 1}–{batchConfig.safeEndRank}: Same Level
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 inline-flex items-center gap-1">
                    <ArrowDown className="w-3 h-3" />
                    Rank {batchConfig.safeEndRank + 1}–{batchConfig.groupSize}: Down Level (-1)
                  </span>
                  <span className="text-slate-500 ml-auto">{batchConfig.cycleLabel}</span>
                </div>

                {/* Collapsible Config Form */}
                {showBatchConfig && (
                  <form
                    onSubmit={handleSaveBatchConfig}
                    className="pt-3 mt-2 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-5 gap-3 items-end"
                  >
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Group Size
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={100}
                        value={batchConfig.groupSize}
                        onChange={e =>
                          setBatchConfig(prev => ({
                            ...prev,
                            groupSize: Math.max(5, Math.min(100, Number(e.target.value) || 30)),
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-emerald-700 mb-1">
                        Promote Top #
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={batchConfig.groupSize}
                        value={batchConfig.promoteTopCount}
                        onChange={e =>
                          setBatchConfig(prev => ({
                            ...prev,
                            promoteTopCount: Math.max(1, Math.min(prev.groupSize, Number(e.target.value) || 10)),
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-emerald-200 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Safe Zone End #
                      </label>
                      <input
                        type="number"
                        min={batchConfig.promoteTopCount}
                        max={batchConfig.groupSize}
                        value={batchConfig.safeEndRank}
                        onChange={e =>
                          setBatchConfig(prev => ({
                            ...prev,
                            safeEndRank: Math.max(prev.promoteTopCount, Math.min(prev.groupSize, Number(e.target.value) || 20)),
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Cycle Label
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={batchConfig.cycleLabel}
                        onChange={e =>
                          setBatchConfig(prev => ({ ...prev, cycleLabel: e.target.value }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingBatchConfig}
                      className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {savingBatchConfig ? 'Saving...' : 'Save Rules'}
                    </button>
                  </form>
                )}

                {/* Collapsible Batch Levels Ladder */}
                {showBatchLevels && (
                  <div className="pt-3 mt-2 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        Custom Level Titles for This Batch
                      </span>
                      <button
                        type="button"
                        onClick={() => openCreateModal(selectedBatchId)}
                        className="h-7 px-2.5 rounded-lg bg-slate-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Add Batch Level
                      </button>
                    </div>
                    {batchLevels.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No custom batch levels yet. Students use Level 1, Level 2, Level 3... automatically.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {batchLevels.map(lvl => (
                          <div
                            key={lvl.id}
                            className="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-lg">{lvl.badge}</span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 truncate">
                                  Lvl {lvl.level}: {lvl.title}
                                </div>
                                <div className="text-[10px] text-slate-500 tabular-nums">
                                  {lvl.minXp}–{lvl.maxXp} XP · Maintain: {lvl.maintainXp ?? 0}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditModal(lvl, selectedBatchId)}
                                className="p-1.5 rounded-lg hover:bg-white text-slate-600 cursor-pointer"
                                title="Edit level"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteBatchLevel(lvl)}
                                className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 cursor-pointer"
                                title="Delete level"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Group Pills */}
              {cohortGroups.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  {cohortGroups.map(g => (
                    <button
                      key={g.groupNumber}
                      type="button"
                      onClick={() => setSelectedGroupNumber(g.groupNumber)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors tabular-nums ${
                        selectedGroupNumber === g.groupNumber
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Group {g.groupNumber} ({g.members.length}/{batchConfig.groupSize})
                    </button>
                  ))}
                </div>
              )}

              {/* Cohort Leaderboard Table */}
              <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
                {batchLoading ? (
                  <div className="p-8 text-center text-xs text-slate-500">Loading cohort groups...</div>
                ) : !activeCohort || activeCohort.members.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <Users className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-900">No students in this batch league yet</p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Enrolled students join automatically when they open Batch Leagues, or use Sync Users / Add Member above.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                          <th className="py-2.5 px-4">Rank</th>
                          <th className="py-2.5 px-4">Student</th>
                          <th className="py-2.5 px-4 text-right">XP</th>
                          <th className="py-2.5 px-4">Current Level</th>
                          <th className="py-2.5 px-4">Projected Outcome</th>
                          <th className="py-2.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {activeCohort.members.map(m => {
                          const zoneBadge =
                            m.zone === 'promote'
                              ? 'bg-emerald-50 text-emerald-700'
                              : m.zone === 'demote'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-slate-100 text-slate-600';
                          const rowAccent =
                            m.zone === 'promote'
                              ? 'border-l-4 border-l-emerald-500'
                              : m.zone === 'demote'
                                ? 'border-l-4 border-l-rose-400'
                                : 'border-l-4 border-l-slate-200';
                          return (
                            <tr key={m.userId} className={`hover:bg-slate-50/70 ${rowAccent}`}>
                              <td className="py-3 px-4 font-black text-slate-800 tabular-nums">
                                #{m.rankInGroup}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-900">{m.displayName}</div>
                                {m.lastOutcome && m.lastOutcome !== 'new' && (
                                  <span className="text-[10px] text-slate-400">
                                    Last cycle: {m.lastOutcome}
                                    {m.lastRank ? ` (#${m.lastRank})` : ''}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right font-bold text-amber-700 tabular-nums">
                                {m.xp.toLocaleString()} XP
                              </td>
                              <td className="py-3 px-4 font-semibold text-slate-800">
                                Lvl {m.level}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold tabular-nums ${zoneBadge}`}
                                >
                                  {m.zone === 'promote' && <ArrowUp className="w-3 h-3" />}
                                  {m.zone === 'safe' && <ArrowRight className="w-3 h-3" />}
                                  {m.zone === 'demote' && <ArrowDown className="w-3 h-3" />}
                                  {m.zone === 'promote'
                                    ? `Promote → Lvl ${m.projectedLevel}`
                                    : m.zone === 'demote'
                                      ? `Demote → Lvl ${m.projectedLevel}`
                                      : `Safe (Stay Lvl ${m.projectedLevel})`}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMemberModal({
                                      userId: m.userId,
                                      displayName: m.displayName,
                                      xp: m.xp,
                                      level: m.level,
                                      groupNumber: m.groupNumber,
                                      isEdit: true,
                                    })
                                  }
                                  className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMember(m)}
                                  className="h-7 px-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-semibold cursor-pointer"
                                  title="Remove member"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 1: Add / Edit XP Level (Global, Exam, or Batch)            */}
      {/* ================================================================ */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editing
                  ? `Edit ${modalBatchCourseId ? 'Batch ' : ''}Level ${editing.level}`
                  : `Add ${modalBatchCourseId ? 'Batch ' : ''}XP Level`}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLevel} className="p-5 space-y-4">
              {!modalBatchCourseId && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Exam Scope
                  </label>
                  <select
                    value={modalExamScope}
                    onChange={e => setModalExamScope(e.target.value as ExamType | 'global')}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-slate-50"
                  >
                    {!isExamRestricted && <option value="global">Global Default Ladder</option>}
                    {availableExams.map(ex => (
                      <option key={ex.id} value={ex.id}>
                        {ex.shortName} ({ex.name})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Level #</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={levelNum}
                    onChange={e => setLevelNum(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Rank Title</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    placeholder="e.g. Grandmaster Aspirant"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Min XP</label>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    required
                    value={minXp}
                    onChange={e => setMinXp(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full h-10 px-2.5 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Max XP</label>
                  <input
                    type="number"
                    min={1}
                    max={10000000}
                    required
                    value={maxXp}
                    onChange={e => setMaxXp(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full h-10 px-2.5 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-indigo-700 mb-1">
                    Maintain XP
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    required
                    value={maintainXp}
                    onChange={e => setMaintainXp(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full h-10 px-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 text-sm tabular-nums"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 -mt-2">
                Maintain XP is the minimum XP a student must hold to stay safe at this level.
              </p>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">Badge Emoji</label>
                <div className="flex flex-wrap gap-1.5">
                  {BADGE_PRESETS.map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setBadge(emoji)}
                      className={`w-9 h-9 rounded-xl border text-lg flex items-center justify-center cursor-pointer ${
                        badge === emoji ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 bg-white'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={e => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded accent-emerald-600"
                />
                Active &amp; visible to students
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 px-4 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Level'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 2: Edit Exam Leaderboard Entry                             */}
      {/* ================================================================ */}
      {lbEditModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                {lbEditModal.mode === 'edit' ? 'Update Student Level & XP' : 'Add Leaderboard Entry'}
              </h3>
              <button
                type="button"
                onClick={() => setLbEditModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveLbEntry} className="p-5 space-y-3.5">
              {lbEditModal.mode === 'create' && users.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pick Existing Student (Optional)
                  </label>
                  <select
                    defaultValue=""
                    onChange={e => {
                      const found = users.find(u => u.id === e.target.value);
                      if (found) {
                        setLbEditModal(prev =>
                          prev
                            ? {
                                ...prev,
                                userId: found.id,
                                displayName: found.name,
                                avatarUrl: found.avatarUrl,
                                xp: found.xp || 0,
                                level: found.level || 1,
                                rankTitle: found.rankTitle || 'Aspirant',
                              }
                            : prev
                        );
                      }
                    }}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs bg-slate-50"
                  >
                    <option value="">-- Choose a student --</option>
                    {users.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({getExamLabel(u.selectedExam)}) — {u.xp || 0} XP
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student Name</label>
                <input
                  type="text"
                  required
                  value={lbEditModal.displayName}
                  onChange={e => setLbEditModal({ ...lbEditModal, displayName: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              {lbEditModal.mode === 'create' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">User ID</label>
                  <input
                    type="text"
                    required
                    value={lbEditModal.userId}
                    onChange={e => setLbEditModal({ ...lbEditModal, userId: e.target.value })}
                    placeholder="uid_or_custom_id"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">XP</label>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    required
                    value={lbEditModal.xp}
                    onChange={e => setLbEditModal({ ...lbEditModal, xp: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Level #</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={lbEditModal.level}
                    onChange={e => {
                      const nextLvl = Math.max(1, Number(e.target.value) || 1);
                      const matched = effectiveLbLadder.find(l => l.level === nextLvl);
                      setLbEditModal({
                        ...lbEditModal,
                        level: nextLvl,
                        rankTitle: matched ? matched.title : lbEditModal.rankTitle,
                      });
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Rank Title</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={lbEditModal.rankTitle}
                  onChange={e => setLbEditModal({ ...lbEditModal, rankTitle: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              {isGlobalRole && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lbEditModal.syncToUserDoc}
                    onChange={e => setLbEditModal({ ...lbEditModal, syncToUserDoc: e.target.checked })}
                    className="w-4 h-4 rounded accent-emerald-600"
                  />
                  Also update student&apos;s profile XP/level
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setLbEditModal(null)}
                  className="h-9 px-4 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={lbSaving}
                  className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {lbSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 3: Add / Edit Batch Cohort Member                          */}
      {/* ================================================================ */}
      {memberModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                {memberModal.isEdit ? 'Edit Batch Cohort Member' : 'Add Member to Batch League'}
              </h3>
              <button
                type="button"
                onClick={() => setMemberModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveMember} className="p-5 space-y-3.5">
              {!memberModal.isEdit && users.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pick Existing Student (Optional)
                  </label>
                  <select
                    defaultValue=""
                    onChange={e => {
                      const found = users.find(u => u.id === e.target.value);
                      if (found) {
                        setMemberModal(prev =>
                          prev
                            ? {
                                ...prev,
                                userId: found.id,
                                displayName: found.name,
                                xp: found.xp || 0,
                                level: found.level || 1,
                              }
                            : prev
                        );
                      }
                    }}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs bg-slate-50"
                  >
                    <option value="">-- Choose a student --</option>
                    {users.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.name} — {u.xp || 0} XP
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  value={memberModal.displayName}
                  onChange={e => setMemberModal({ ...memberModal, displayName: e.target.value })}
                  placeholder="Student name"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">XP</label>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    required
                    value={memberModal.xp}
                    onChange={e => setMemberModal({ ...memberModal, xp: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full h-10 px-2.5 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Level #</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={memberModal.level}
                    onChange={e => setMemberModal({ ...memberModal, level: Math.max(1, Number(e.target.value) || 1) })}
                    className="w-full h-10 px-2.5 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Group #</label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={memberModal.groupNumber}
                    onChange={e => setMemberModal({ ...memberModal, groupNumber: Math.max(1, Number(e.target.value) || 1) })}
                    className="w-full h-10 px-2.5 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMemberModal(null)}
                  className="h-9 px-4 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMember}
                  className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingMember ? 'Saving...' : 'Save Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
