import React, { useMemo, useState } from 'react';
import { ExamType, ManagedCourse, ManagedTest, SubjectType } from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import {
  adminCreateTest,
  adminDeleteTest,
  adminUpdateTest,
} from '../../firebase/adminService';
import {
  Edit2,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  ListChecks,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';

interface TestsManagerProps {
  tests: ManagedTest[];
  courses: ManagedCourse[];
  loading: boolean;
  openCreateNonce?: number;
  defaultCourseId?: string;
  onRefresh: () => Promise<void>;
  onSeedTests: () => void;
  onOpenQuestions: (testId: string) => void;
  onOpenPdf: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

const DEFAULT_FORM = {
  title: '',
  examId: 'jee-main' as ExamType,
  category: 'Full Test' as ManagedTest['category'],
  courseId: '',
  subject: '' as SubjectType | '',
  totalQuestions: 15,
  durationMinutes: 45,
  totalMarks: 60,
  positiveMarks: 4,
  negativeMarks: 1,
  difficulty: 'Moderate' as ManagedTest['difficulty'],
  isNew: true,
  isPublished: true,
  xpReward: 100,
  instructionsText: 'Total duration is strictly enforced.\nEach correct answer carries +4 marks.\nIncorrect MCQ answers deduct -1 mark.',
};

export const TestsManager: React.FC<TestsManagerProps> = ({
  tests,
  courses,
  loading,
  openCreateNonce,
  defaultCourseId,
  onRefresh,
  onSeedTests,
  onOpenQuestions,
  onOpenPdf,
  onToast,
  onConfirm,
}) => {
  const [search, setSearch] = useState('');
  const [examFilter, setExamFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingTest, setEditingTest] = useState<ManagedTest | null>(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (openCreateNonce && openCreateNonce > 0) {
      openCreate();
    }
  }, [openCreateNonce]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tests.filter(t => {
      const matchExam = examFilter === 'all' || t.examId === examFilter;
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'published' && t.isPublished) ||
        (statusFilter === 'draft' && !t.isPublished);
      const matchQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q);
      return matchExam && matchStatus && matchQ;
    });
  }, [tests, search, examFilter, statusFilter]);

  const openCreate = () => {
    setEditingTest(null);
    setForm({ ...DEFAULT_FORM, courseId: defaultCourseId || '' });
    setShowModal(true);
  };

  const openEdit = (test: ManagedTest) => {
    setEditingTest(test);
    setForm({
      title: test.title,
      examId: test.examId,
      category: test.category,
      courseId: test.courseId || '',
      subject: test.subject || '',
      totalQuestions: test.totalQuestions,
      durationMinutes: test.durationMinutes,
      totalMarks: test.totalMarks,
      positiveMarks: test.positiveMarks,
      negativeMarks: test.negativeMarks,
      difficulty: test.difficulty,
      isNew: test.isNew,
      isPublished: test.isPublished,
      xpReward: test.xpReward ?? 100,
      instructionsText: (test.instructions || []).join('\n'),
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 2) {
      onToast('Test title must be at least 2 characters.', 'error');
      return;
    }
    setSaving(true);
    const instructions = form.instructionsText
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 15);
    try {
      const payload = {
        title: form.title,
        examId: form.examId,
        category: form.category,
        courseId: form.courseId || '',
        subject: form.subject,
        totalQuestions: Number(form.totalQuestions),
        durationMinutes: Number(form.durationMinutes),
        totalMarks: Number(form.totalMarks),
        positiveMarks: Number(form.positiveMarks),
        negativeMarks: Number(form.negativeMarks),
        difficulty: form.difficulty,
        isNew: form.isNew,
        isPublished: form.isPublished,
        xpReward: Math.max(0, Math.min(5000, Math.round(Number(form.xpReward) || 0))),
        instructions,
      };
      if (editingTest) {
        await adminUpdateTest(editingTest.id, payload);
        onToast(`Updated "${form.title}"`);
      } else {
        await adminCreateTest(payload);
        onToast(`Created "${form.title}"`);
      }
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save test.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (test: ManagedTest) => {
    try {
      await adminUpdateTest(test.id, { isPublished: !test.isPublished });
      onToast(test.isPublished ? `Moved "${test.title}" to drafts` : `Published "${test.title}"`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to toggle status.', 'error');
    }
  };

  const handleDelete = (test: ManagedTest) => {
    onConfirm({
      title: 'Delete mock test',
      message: `Delete "${test.title}"? Students will no longer see this test in the catalog.`,
      confirmLabel: 'Delete test',
      onConfirm: async () => {
        try {
          await adminDeleteTest(test.id, test.title);
          onToast(`Deleted "${test.title}"`);
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete test.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search tests..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>

          <select
            value={examFilter}
            onChange={e => setExamFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-800"
          >
            <option value="all">All exams</option>
            {EXAMS_LIST.map(ex => (
              <option key={ex.id} value={ex.id}>{ex.shortName}</option>
            ))}
          </select>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            {(['all', 'published', 'draft'] as const).map(st => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPdf}
            className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" />
            Import PDF
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New test
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-12 px-6 animate-pulse flex items-center gap-4">
                <div className="h-3.5 w-56 bg-slate-200 rounded" />
                <div className="h-3.5 w-24 bg-slate-100 rounded ml-auto" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <FileText className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-800">
              {tests.length === 0 ? 'No mock tests stored in Firestore yet' : 'No tests match your filters'}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={openCreate}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Create first test
              </button>
              {tests.length === 0 && (
                <button
                  type="button"
                  onClick={onSeedTests}
                  className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Seed 6 starter tests
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Test title</th>
                  <th className="py-2.5 px-4">Exam · Category</th>
                  <th className="py-2.5 px-4 text-right">Format</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(t => {
                  const examLabel = EXAMS_LIST.find(e => e.id === t.examId)?.shortName || t.examId;
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900">{t.title}</div>
                        <div className="text-xs text-slate-500 font-mono">
                          {t.difficulty} · +{t.positiveMarks}/-{t.negativeMarks}
                          {t.isNew ? ' · Marked new' : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {examLabel} · {t.category}
                        {t.courseId && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                            {courses.find(c => c.id === t.courseId)?.title || t.courseId}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        <div>{t.totalQuestions} Qs · {t.durationMinutes}m · {t.totalMarks} marks</div>
                        <div className="text-[11px] text-amber-700 font-semibold">Up to {t.xpReward ?? 100} XP</div>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        <span className={t.isPublished ? 'text-emerald-700' : 'text-amber-700'}>
                          {t.isPublished ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenQuestions(t.id)}
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                          title="Manage questions"
                        >
                          <ListChecks className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePublish(t)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors ml-1 cursor-pointer"
                          title={t.isPublished ? 'Unpublish test' : 'Publish test'}
                        >
                          {t.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors ml-1 cursor-pointer"
                          title="Edit test"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(t)}
                          className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors ml-1 cursor-pointer"
                          title="Delete test"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingTest ? 'Edit mock test' : 'Create mock test'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Test title</label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. JEE Main Full Mock #05"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Attach to course / test series</label>
                <select
                  value={form.courseId}
                  onChange={e => setForm({ ...form, courseId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">Standalone test (no course)</option>
                  {courses.map(c => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Target exam</label>
                  <select
                    value={form.examId}
                    onChange={e => setForm({ ...form, examId: e.target.value as ExamType })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {EXAMS_LIST.map(ex => (
                      <option key={ex.id} value={ex.id}>{ex.shortName}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={e => setForm({ ...form, category: e.target.value as ManagedTest['category'] })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Full Test">Full Test</option>
                    <option value="Practice Test">Practice Test</option>
                    <option value="Subject Test">Subject Test</option>
                    <option value="Chapter Test">Chapter Test</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Difficulty</label>
                  <select
                    value={form.difficulty}
                    onChange={e => setForm({ ...form, difficulty: e.target.value as ManagedTest['difficulty'] })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Questions</label>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={form.totalQuestions}
                    onChange={e => setForm({ ...form, totalQuestions: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Minutes</label>
                  <input
                    type="number"
                    min={1}
                    max={360}
                    value={form.durationMinutes}
                    onChange={e => setForm({ ...form, durationMinutes: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Max marks</label>
                  <input
                    type="number"
                    min={0}
                    max={2000}
                    value={form.totalMarks}
                    onChange={e => setForm({ ...form, totalMarks: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">+ Marks</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step="0.5"
                    value={form.positiveMarks}
                    onChange={e => setForm({ ...form, positiveMarks: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">- Marks</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step="0.25"
                    value={form.negativeMarks}
                    onChange={e => setForm({ ...form, negativeMarks: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-amber-800 mb-1">Max XP</label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    step={5}
                    value={form.xpReward}
                    onChange={e => setForm({ ...form, xpReward: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Instructions (one per line, up to 15)
                </label>
                <textarea
                  rows={4}
                  value={form.instructionsText}
                  onChange={e => setForm({ ...form, instructionsText: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isPublished}
                    onChange={e => setForm({ ...form, isPublished: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  Published (visible to students)
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isNew}
                    onChange={e => setForm({ ...form, isNew: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  Highlight as new
                </label>
              </div>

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
                  {saving ? 'Saving...' : editingTest ? 'Save changes' : 'Create test'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
