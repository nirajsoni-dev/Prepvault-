import React, { useState } from 'react';
import { ExamType, ManagedExamSchedule } from '../../types';
import { EXAM_SCHEDULES } from '../../data/examSchedules';
import { EXAMS_LIST } from '../../data/mockData';
import { adminSaveExamSchedule } from '../../firebase/adminService';
import { Calendar, Edit2, X } from 'lucide-react';

interface SchedulesManagerProps {
  schedules: ManagedExamSchedule[];
  loading: boolean;
  allowedExamIds?: ExamType[];
  onRefresh: () => Promise<void>;
  onSeedSchedules: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export const SchedulesManager: React.FC<SchedulesManagerProps> = ({
  schedules,
  loading,
  allowedExamIds,
  onRefresh,
  onSeedSchedules,
  onToast,
}) => {
  const [editing, setEditing] = useState<Omit<ManagedExamSchedule, 'updatedAt'> | null>(null);
  const [saving, setSaving] = useState(false);

  const scopedExams =
    allowedExamIds && allowedExamIds.length > 0
      ? EXAMS_LIST.filter(ex => allowedExamIds.includes(ex.id))
      : EXAMS_LIST;

  const mergedRows = scopedExams.map(ex => {
    const cloud = schedules.find(s => s.examId === ex.id);
    if (cloud) return { ...cloud, source: 'Firestore' as const };
    const local = EXAM_SCHEDULES[ex.id as keyof typeof EXAM_SCHEDULES] || EXAM_SCHEDULES.other;
    const primary = local.sessions.find(s => s.isPrimary) || local.sessions[0];
    const secondary = local.sessions.find(s => s.id !== primary?.id);
    return {
      examId: ex.id,
      examFullName: local === EXAM_SCHEDULES.other && ex.id !== 'other' ? ex.name : local.examFullName,
      conductingBody: local.conductingBody,
      prepCycleStartDate: local.prepCycleStartDate,
      recommendedDailyQuestions: local.recommendedDailyQuestions,
      criticalFocusSummary: local.criticalFocusSummary,
      primarySessionName: primary?.name || 'Main Attempt',
      primaryTargetDate: primary?.targetDate || '2027-01-24T09:00:00',
      secondarySessionName: secondary?.name || '',
      secondaryTargetDate: secondary?.targetDate || '',
      isActive: true,
      updatedAt: null,
      source: 'Default' as const,
    };
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await adminSaveExamSchedule(editing);
      onToast(`Updated countdown schedule for ${editing.examFullName}`);
      setEditing(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save schedule.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Updates here override the default target dates inside every student&apos;s Home screen countdown timer.
        </p>
        {schedules.length === 0 && (!allowedExamIds || allowedExamIds.length === 0) && (
          <button
            type="button"
            onClick={onSeedSchedules}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sync defaults to Firestore
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-14 px-6 animate-pulse flex items-center gap-4">
                <div className="h-3.5 w-48 bg-slate-200 rounded" />
                <div className="h-3.5 w-32 bg-slate-100 rounded ml-auto" />
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Examination</th>
                  <th className="py-2.5 px-4">Primary D-Day</th>
                  <th className="py-2.5 px-4 text-right">Daily target</th>
                  <th className="py-2.5 px-4">Source</th>
                  <th className="py-2.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mergedRows.map(row => (
                  <tr key={row.examId} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-5">
                      <div className="font-medium text-slate-900">{row.examFullName}</div>
                      <div className="text-xs text-slate-500">{row.conductingBody} · {row.primarySessionName}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                      {row.primaryTargetDate.slice(0, 10)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                      {row.recommendedDailyQuestions} Qs/day
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span className={row.source === 'Firestore' ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                        {row.source}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            examId: row.examId as ExamType,
                            examFullName: row.examFullName,
                            conductingBody: row.conductingBody,
                            prepCycleStartDate: row.prepCycleStartDate,
                            recommendedDailyQuestions: row.recommendedDailyQuestions,
                            criticalFocusSummary: row.criticalFocusSummary,
                            primarySessionName: row.primarySessionName,
                            primaryTargetDate: row.primaryTargetDate,
                            secondarySessionName: row.secondarySessionName || '',
                            secondaryTargetDate: row.secondaryTargetDate || '',
                            isActive: row.isActive,
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" />
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-600" />
                <h3 className="text-base font-semibold text-slate-900">Edit {editing.examId} schedule</h3>
              </div>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full exam title</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={editing.examFullName}
                  onChange={e => setEditing({ ...editing, examFullName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Conducting body</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={editing.conductingBody}
                    onChange={e => setEditing({ ...editing, conductingBody: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Daily target questions</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={editing.recommendedDailyQuestions}
                    onChange={e => setEditing({ ...editing, recommendedDailyQuestions: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Primary session label</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={editing.primarySessionName}
                    onChange={e => setEditing({ ...editing, primarySessionName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Primary target ISO date</label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={editing.primaryTargetDate}
                    onChange={e => setEditing({ ...editing, primaryTargetDate: e.target.value })}
                    placeholder="2027-01-24T09:00:00"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Secondary session (optional)</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={editing.secondarySessionName || ''}
                    onChange={e => setEditing({ ...editing, secondarySessionName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Secondary ISO date</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={editing.secondaryTargetDate || ''}
                    onChange={e => setEditing({ ...editing, secondaryTargetDate: e.target.value })}
                    placeholder="2027-04-06T09:00:00"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Prep cycle start ISO date</label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={editing.prepCycleStartDate}
                  onChange={e => setEditing({ ...editing, prepCycleStartDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Strategic focus summary</label>
                <textarea
                  rows={2}
                  required
                  maxLength={240}
                  value={editing.criticalFocusSummary}
                  onChange={e => setEditing({ ...editing, criticalFocusSummary: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.isActive}
                  onChange={e => setEditing({ ...editing, isActive: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600"
                />
                Active schedule override
              </label>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
