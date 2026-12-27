import React, { useMemo, useState } from 'react';
import { ExamType, ManagedTopic, SubjectType } from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import { adminDeleteTopic, adminSaveTopic } from '../../firebase/adminService';
import { BookOpen, Edit2, Plus, Search, Trash2, X } from 'lucide-react';

interface TopicsManagerProps {
  topics: ManagedTopic[];
  loading: boolean;
  allowedExamIds?: ExamType[];
  canDelete?: boolean;
  onRefresh: () => Promise<void>;
  onSeedTopics: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

const SUBJECTS: SubjectType[] = [
  'physics',
  'chemistry',
  'mathematics',
  'biology',
  'english',
  'reasoning',
  'general-awareness',
];

export const TopicsManager: React.FC<TopicsManagerProps> = ({
  topics,
  loading,
  allowedExamIds,
  canDelete = true,
  onRefresh,
  onSeedTopics,
  onToast,
  onConfirm,
}) => {
  const availableExams = useMemo(
    () => (allowedExamIds && allowedExamIds.length > 0
      ? EXAMS_LIST.filter(ex => allowedExamIds.includes(ex.id))
      : EXAMS_LIST),
    [allowedExamIds]
  );
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ManagedTopic | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    subject: 'physics' as SubjectType,
    examId: 'jee-main' as ExamType,
    questionCount: 50,
    masteryPercentage: 60,
    isActive: true,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return topics.filter(t => {
      const matchSub = subjectFilter === 'all' || t.subject === subjectFilter;
      const matchQ = !q || t.name.toLowerCase().includes(q) || t.examId.toLowerCase().includes(q);
      return matchSub && matchQ;
    });
  }, [topics, search, subjectFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      subject: 'physics',
      examId: availableExams[0]?.id || 'jee-main',
      questionCount: 50,
      masteryPercentage: 60,
      isActive: true,
    });
    setShowModal(true);
  };

  const openEdit = (t: ManagedTopic) => {
    setEditing(t);
    setForm({
      name: t.name,
      subject: t.subject,
      examId: t.examId,
      questionCount: t.questionCount,
      masteryPercentage: t.masteryPercentage ?? 0,
      isActive: t.isActive,
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminSaveTopic(
        {
          name: form.name,
          subject: form.subject,
          examId: form.examId,
          questionCount: Number(form.questionCount),
          masteryPercentage: Number(form.masteryPercentage),
          isActive: form.isActive,
        },
        editing?.id
      );
      onToast(editing ? `Updated "${form.name}"` : `Added "${form.name}"`);
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save topic.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (t: ManagedTopic) => {
    onConfirm({
      title: 'Delete practice topic',
      message: `Remove "${t.name}" from Practice Vault?`,
      confirmLabel: 'Delete topic',
      onConfirm: async () => {
        try {
          await adminDeleteTopic(t.id, t.name);
          onToast(`Deleted "${t.name}"`);
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete topic.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search practice topics..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>
          <select
            value={subjectFilter}
            onChange={e => setSubjectFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg capitalize"
          >
            <option value="all">All subjects</option>
            {SUBJECTS.map(s => (
              <option key={s} value={s} className="capitalize">{s}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New topic
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-12 px-6 animate-pulse flex items-center gap-4">
                <div className="h-3.5 w-48 bg-slate-200 rounded" />
                <div className="h-3.5 w-24 bg-slate-100 rounded ml-auto" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <BookOpen className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-800">
              {topics.length === 0 ? 'No practice topics in Firestore yet' : 'No matching topics'}
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={openCreate}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Create topic
              </button>
              {topics.length === 0 && (
                <button
                  type="button"
                  onClick={onSeedTopics}
                  className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Seed 10 starter topics
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Topic</th>
                  <th className="py-2.5 px-4">Subject · Exam</th>
                  <th className="py-2.5 px-4 text-right">Questions</th>
                  <th className="py-2.5 px-4 text-right">Mastery</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(t => (
                  <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-5 font-medium text-slate-900">{t.name}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 capitalize whitespace-nowrap">
                      {t.subject} · {EXAMS_LIST.find(e => e.id === t.examId)?.shortName || t.examId}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-800 tabular-nums">
                      {t.questionCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-800 tabular-nums">
                      {t.masteryPercentage ?? 0}%
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium whitespace-nowrap">
                      <span className={t.isActive ? 'text-emerald-700' : 'text-slate-500'}>
                        {t.isActive ? 'Active' : 'Hidden'}
                      </span>
                    </td>
                    <td className="py-2.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                        title="Edit topic"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(t)}
                          className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md ml-1 cursor-pointer"
                          title="Delete topic"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? 'Edit topic' : 'New topic'}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Topic name</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                  <select
                    value={form.subject}
                    onChange={e => setForm({ ...form, subject: e.target.value as SubjectType })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white capitalize"
                  >
                    {SUBJECTS.map(s => (
                      <option key={s} value={s} className="capitalize">{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Exam</label>
                  <select
                    value={form.examId}
                    onChange={e => setForm({ ...form, examId: e.target.value as ExamType })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {availableExams.map(ex => (
                      <option key={ex.id} value={ex.id}>{ex.shortName}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Question count</label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    value={form.questionCount}
                    onChange={e => setForm({ ...form, questionCount: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Avg mastery %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.masteryPercentage}
                    onChange={e => setForm({ ...form, masteryPercentage: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={e => setForm({ ...form, isActive: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600"
                />
                Visible in Practice Vault
              </label>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save topic'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
