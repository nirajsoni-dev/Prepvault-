import {
  BatchCohortGroup,
  BatchXpConfig,
  BatchXpMember,
  CohortZone,
  ExamType,
  RankedBatchMember,
  XpLevel,
} from '../types';
import { XP_LEVEL_TIERS } from '../data/mockData';

export const DEFAULT_BATCH_XP_CONFIG: Omit<BatchXpConfig, 'courseId' | 'updatedAt'> = {
  isEnabled: true,
  groupSize: 30,
  promoteTopCount: 10,
  safeEndRank: 20,
  cycleLabel: 'Weekly Cohort League',
};

export const BUILTIN_DEFAULT_XP_LEVELS: XpLevel[] = XP_LEVEL_TIERS.map((t, idx) => ({
  id: `lvl-${t.level}`,
  level: t.level,
  title: t.title,
  minXp: t.minXp,
  maxXp: t.maxXp,
  maintainXp: idx === 0 ? 0 : Math.round(t.minXp * 0.8),
  examId: 'global',
  badge: t.badge,
  isActive: true,
}));

export function sortXpLevels(levels: XpLevel[]): XpLevel[] {
  return [...levels].sort((a, b) => a.minXp - b.minXp || a.level - b.level);
}

/**
 * Resolves the effective XP level ladder for a specific exam:
 * 1) Active levels explicitly scoped to `examId`, if any exist.
 * 2) Otherwise active `global` (or legacy unscoped) levels.
 * 3) Otherwise built-in starter defaults.
 */
export function getEffectiveExamLevels(
  allLevels: XpLevel[],
  examId: ExamType,
  includeInactive = false
): XpLevel[] {
  const pool = includeInactive ? allLevels : allLevels.filter(l => l.isActive);
  const examSpecific = pool.filter(l => l.examId === examId);
  if (examSpecific.length > 0) return sortXpLevels(examSpecific);
  const globalLevels = pool.filter(l => !l.examId || l.examId === 'global');
  if (globalLevels.length > 0) return sortXpLevels(globalLevels);
  return BUILTIN_DEFAULT_XP_LEVELS;
}

export interface LevelMaintenanceInfo {
  currentTier: XpLevel;
  nextTier?: XpLevel;
  progressPercent: number;
  xpToNext: number;
  maintainXp: number;
  isMaintaining: boolean;
  maintainDeficit: number;
}

export function resolveLevelWithMaintenance(
  xp: number,
  levels: XpLevel[]
): LevelMaintenanceInfo {
  const sorted = sortXpLevels(levels.length > 0 ? levels : BUILTIN_DEFAULT_XP_LEVELS);
  let currentIdx = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (xp >= sorted[i].minXp) {
      currentIdx = i;
    }
  }
  const currentTier = sorted[currentIdx] || sorted[0];
  const nextTier = sorted[currentIdx + 1];
  const maintainXp = Math.max(0, Number(currentTier.maintainXp ?? 0));
  const isMaintaining = xp >= maintainXp;
  const maintainDeficit = Math.max(0, maintainXp - xp);

  if (!nextTier) {
    return {
      currentTier,
      nextTier: undefined,
      progressPercent: 100,
      xpToNext: 0,
      maintainXp,
      isMaintaining,
      maintainDeficit,
    };
  }

  const span = Math.max(1, nextTier.minXp - currentTier.minXp);
  const progressPercent = Math.min(100, Math.max(0, Math.round(((xp - currentTier.minXp) / span) * 100)));
  const xpToNext = Math.max(0, nextTier.minXp - xp);

  return {
    currentTier,
    nextTier,
    progressPercent,
    xpToNext,
    maintainXp,
    isMaintaining,
    maintainDeficit,
  };
}

export function getCohortZoneForRank(
  rankInGroup: number,
  config: Pick<BatchXpConfig, 'promoteTopCount' | 'safeEndRank'>
): CohortZone {
  if (rankInGroup <= config.promoteTopCount) return 'promote';
  if (rankInGroup <= config.safeEndRank) return 'safe';
  return 'demote';
}

/**
 * Splits batch members into cohorts of `groupSize` (default 30 students each).
 * If members already have explicit `groupNumber >= 1`, respects group buckets;
 * otherwise buckets sequentially after sorting by XP desc.
 * Within each group:
 *   Rank 1..promoteTopCount (default 10)  -> next level (level + 1)
 *   Rank promoteTopCount+1..safeEndRank (default 11..20) -> same level
 *   Rank > safeEndRank (default 21..30) -> down level (max(1, level - 1))
 */
export function partitionIntoCohorts(
  members: BatchXpMember[],
  config: Pick<BatchXpConfig, 'groupSize' | 'promoteTopCount' | 'safeEndRank'>,
  useExplicitGroups = true
): BatchCohortGroup[] {
  const safeSize = Math.max(5, Math.min(100, Math.round(config.groupSize || 30)));
  const safePromote = Math.max(1, Math.min(safeSize, Math.round(config.promoteTopCount || 10)));
  const safeEnd = Math.max(safePromote, Math.min(safeSize, Math.round(config.safeEndRank || 20)));

  const sortedAll = [...members].sort((a, b) => b.xp - a.xp || a.displayName.localeCompare(b.displayName));

  const groupMap = new Map<number, BatchXpMember[]>();

  if (useExplicitGroups && sortedAll.some(m => (m.groupNumber || 0) >= 1)) {
    const grouped = new Map<number, BatchXpMember[]>();
    sortedAll.forEach(m => {
      const gn = Math.max(1, Math.round(m.groupNumber || 1));
      if (!grouped.has(gn)) grouped.set(gn, []);
      grouped.get(gn)!.push(m);
    });
    // Ensure no group exceeds groupSize visually by overflowing extras into next available bucket
    let nextFreeGroup = Math.max(1, ...Array.from(grouped.keys())) + 1;
    Array.from(grouped.keys())
      .sort((a, b) => a - b)
      .forEach(gn => {
        const list = grouped.get(gn)!;
        if (list.length <= safeSize) {
          groupMap.set(gn, list);
        } else {
          groupMap.set(gn, list.slice(0, safeSize));
          let overflow = list.slice(safeSize);
          while (overflow.length > 0) {
            groupMap.set(nextFreeGroup, overflow.slice(0, safeSize));
            overflow = overflow.slice(safeSize);
            nextFreeGroup += 1;
          }
        }
      });
  } else {
    sortedAll.forEach((m, idx) => {
      const gn = Math.floor(idx / safeSize) + 1;
      if (!groupMap.has(gn)) groupMap.set(gn, []);
      groupMap.get(gn)!.push(m);
    });
  }

  return Array.from(groupMap.keys())
    .sort((a, b) => a - b)
    .map(groupNumber => {
      const groupMembers = [...(groupMap.get(groupNumber) || [])].sort(
        (a, b) => b.xp - a.xp || a.displayName.localeCompare(b.displayName)
      );
      const ranked: RankedBatchMember[] = groupMembers.map((m, idx) => {
        const rankInGroup = idx + 1;
        const zone = getCohortZoneForRank(rankInGroup, {
          promoteTopCount: safePromote,
          safeEndRank: safeEnd,
        });
        const baseLevel = Math.max(1, Math.round(m.level || 1));
        const projectedLevel =
          zone === 'promote'
            ? baseLevel + 1
            : zone === 'demote'
              ? Math.max(1, baseLevel - 1)
              : baseLevel;
        return {
          ...m,
          groupNumber,
          level: baseLevel,
          rankInGroup,
          zone,
          projectedLevel,
        };
      });
      return { groupNumber, members: ranked };
    });
}
