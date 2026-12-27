import React, { useMemo, useState } from 'react';
import { CourseType, ExamType, ManagedCourse, ManagedTest } from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import { adminDeleteCourse, adminSaveCourse } from '../../firebase/adminService';
import {
  Edit2,
  Eye,
  EyeOff,
  FileUp,
  FolderOpen,
  GraduationCap,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';

interface CoursesManagerProps {
  courses: ManagedCourse[];
  tests: ManagedTest[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onOpenContentForCourse: (courseId: string) => void;
  onOpenPdfForCourse: (courseId: string) => void;
  onOpenNewTestForCourse: (courseId: string) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

const COURSE_TYPES: { id: CourseType; label: string }[] = [
  { id: 'test-series', label: 'Test Series' },
  { id: 'full-course', label: 'Full Course' },
  { id: 'crash-course', label: 'Crash Course' },
  { id: 'revision', label: 'Revision Batch' },
  { id: 'other', label: 'Other Course' },
];

const DEFAULT_FORM = {
  title: '',
  description: '',
  courseType: 'test-series' as CourseType,
  examId: 'jee-main' as ExamType,
  isFree: true,
  price: 0,
  durationLabel: 'Till Exam',
  highlightsText: 'Full-length CBT mock tests\nDetailed step-by-step solutions\nAll-India rank & accuracy analytics',
  isPublished: true,
};

export const CoursesManager: React.FC<CoursesManagerProps> = ({
  courses,
  tests,
  loading,
  onRefresh,
  onOpenContentForCourse,
  onOpenPdfForCourse,
  onOpenNewTestForCourse,
  onToast,
  onConfirm,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ManagedCourse | null>(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter(c => {
      const matchType = typeFilter === 'all' || c.courseType === typeFilter;
      const matchQ =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.examId.toLowerCase().includes(q);
      return matchType && matchQ;
    });
  }, [courses, search, typeFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(DEFAULT_FORM);
    setShowModal(true);
  };

  const openEdit = (course: ManagedCourse) => {
    setEditing(course);
    setForm({
      title: course.title,
      description: course.description,
      courseType: course.courseType,
      examId: course.examId,
      isFree: course.isFree,
      price: course.price,
      durationLabel: course.durationLabel,
      highlightsText: (course.highlights || []).join('\n'),
      isPublished: course.isPublished,
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 2) {
      onToast('Course title must be at least 2 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      const highlights = form.highlightsText
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean)
        .slice(0, 12);
      await adminSaveCourse(
        {
          title: form.title,
          description: form.description,
          courseType: form.courseType,
          examId: form.examId,
          isFree: form.isFree,
          price: form.isFree ? 0 : Number(form.price) || 0,
          durationLabel: form.durationLabel,
          highlights,
          isPublished: form.isPublished,
        },
        editing?.id
      );
      onToast(editing ? `Updated "${form.title}"` : `Created course "${form.title}"`);
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save course.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (course: ManagedCourse) => {
    try {
      await adminSaveCourse(
        {
          title: course.title,
          description: course.description,
          courseType: course.courseType,
          examId: course.examId,
          price: course.price,
          isFree: course.isFree,
          durationLabel: course.durationLabel,
          highlights: course.highlights || [],
          isPublished: !course.isPublished,
        },
        course.id
      );
      onToast(course.isPublished ? `Moved "${course.title}" to drafts` : `Published "${course.title}"`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleDelete = (course: ManagedCourse) => {
    onConfirm({
      title: 'Delete course',
      message: `Remove "${course.title}" from Firestore? Linked tests will remain in Test Series.`,
      confirmLabel: 'Delete course',
      onConfirm: async () => {
        try {
          await adminDeleteCourse(course.id, course.title);
          onToast(`Deleted "${course.title}"`);
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete course.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search courses & test series..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>

          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-800"
          >
            <option value="all">All types</option>
            {COURSE_TYPES.map(ct => (
              <option key={ct.id} value={ct.id}>{ct.label}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New course
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-16 px-6 animate-pulse flex items-center gap-4">
                <div className="h-4 w-56 bg-slate-200 rounded" />
                <div className="h-4 w-24 bg-slate-100 rounded ml-auto" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <GraduationCap className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-800">
              {courses.length === 0 ? 'No courses created yet' : 'No courses match your search'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Create a Test Series, Full Course, Crash Course, or Revision Batch. Only admins can create or modify courses; students see published courses read-only.
            </p>
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Create first course
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Course</th>
                  <th className="py-2.5 px-4">Type · Exam</th>
                  <th className="py-2.5 px-4 text-right">Tests</th>
                  <th className="py-2.5 px-4 text-right">Pricing</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(c => {
                  const linkedCount = tests.filter(t => t.courseId === c.id).length;
                  const typeLabel = COURSE_TYPES.find(ct => ct.id === c.courseType)?.label || c.courseType;
                  const examLabel = EXAMS_LIST.find(e => e.id === c.examId)?.shortName || c.examId;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900">{c.title}</div>
                        <div className="text-xs text-slate-500 max-w-md truncate">
                          {c.description || c.durationLabel}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {typeLabel} · {examLabel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                        {linkedCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                        {c.isFree ? 'Free' : `₹${c.price.toLocaleString()}`}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        <span className={c.isPublished ? 'text-emerald-700' : 'text-amber-700'}>
                          {c.isPublished ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenContentForCourse(c.id)}
                          className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-md cursor-pointer"
                          title="Manage chapters, lectures, notes & resource folders"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenPdfForCourse(c.id)}
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md ml-1 cursor-pointer"
                          title="Import test PDF into this course"
                        >
                          <FileUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenNewTestForCourse(c.id)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md ml-1 cursor-pointer"
                          title="Add manual test to this course"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePublish(c)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md ml-1 cursor-pointer"
                          title={c.isPublished ? 'Unpublish' : 'Publish'}
                        >
                          {c.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md ml-1 cursor-pointer"
                          title="Edit course"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md ml-1 cursor-pointer"
                          title="Delete course"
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

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? 'Edit course' : 'Create course or test series'}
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
                <label className="block text-xs font-medium text-slate-700 mb-1">Course title</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. JEE Main 2027 Rank Booster Test Series"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Course type</label>
                  <select
                    value={form.courseType}
                    onChange={e => setForm({ ...form, courseType: e.target.value as CourseType })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {COURSE_TYPES.map(ct => (
                      <option key={ct.id} value={ct.id}>{ct.label}</option>
                    ))}
                  </select>
                </div>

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
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={form.description}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                  placeholder="What does this test series or course include?"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Validity / duration</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.durationLabel}
                    onChange={e => setForm({ ...form, durationLabel: e.target.value })}
                    placeholder="e.g. 6 Months / Till Exam"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Price (INR)</label>
                  <input
                    type="number"
                    min={0}
                    max={500000}
                    disabled={form.isFree}
                    value={form.isFree ? 0 : form.price}
                    onChange={e => setForm({ ...form, price: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-50 disabled:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Key highlights (one per line, up to 12)
                </label>
                <textarea
                  rows={3}
                  value={form.highlightsText}
                  onChange={e => setForm({ ...form, highlightsText: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isFree}
                    onChange={e => setForm({ ...form, isFree: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  Free course
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isPublished}
                    onChange={e => setForm({ ...form, isPublished: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  Published (students can view)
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
                  {saving ? 'Saving...' : editing ? 'Save changes' : 'Create course'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
