import React, { useEffect, useMemo, useState } from 'react';
import {
  ExamType,
  ManagedCourse,
  ManagedSubject,
  ManagedTest,
  TestTabItemConfig,
  TestTabsConfig,
} from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import {
  adminCreateTest,
  adminDeleteTest,
  adminDeleteTestSubject,
  adminSaveTestSubject,
  adminSaveTestTabsConfig,
  adminSeedDefaultTestSubjects,
  adminUpdateTest,
  fetchTestTabsConfig,
  toSubjectSlug,
} from '../../firebase/adminService';
import {
  DEFAULT_TEST_TABS_CONFIG,
  TAB_ID_TO_CATEGORY,
  testTabListToConfig,
  testTabsConfigToList,
} from '../../utils/testTabs';
import { getBannerPreset, isSafeImageBannerUrl } from '../../utils/banners';
import { BannerPicker } from './BannerPicker';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Edit2,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  ListChecks,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';

interface TestsManagerProps {
  tests: ManagedTest[];
  courses: ManagedCourse[];
  subjects?: ManagedSubject[];
  loading: boolean;
  allowedExamIds?: ExamType[];
  canDelete?: boolean;
  isReadOnly?: boolean;
  openCreateNonce?: number;
  defaultCourseId?: string;
  onRefresh: () => Promise<void>;
  onRefreshSubjects?: () => Promise<void>;
  onRefreshTestTabs?: () => Promise<void>;
  onSeedTests: () => void;
  onOpenQuestions: (testId: string) => void;
  onOpenPdf: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

const FALLBACK_SUBJECTS = [
  'Physics',
  'Chemistry',
  'Mathematics',
  'Biology',
  'English',
  'Reasoning',
  'General Awareness',
];

const DEFAULT_FORM = {
  title: '',
  examId: 'jee-main' as ExamType,
  category: 'Full Test' as ManagedTest['category'],
  courseId: '',
  subject: '',
  chapter: '',
  bannerUrl: '',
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
  subjects = [],
  loading,
  allowedExamIds,
  canDelete = true,
  isReadOnly = false,
  openCreateNonce,
  defaultCourseId,
  onRefresh,
  onRefreshSubjects,
  onRefreshTestTabs,
  onSeedTests,
  onOpenQuestions,
  onOpenPdf,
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
  const [examFilter, setExamFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ManagedTest['category']>('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingTest, setEditingTest] = useState<ManagedTest | null>(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);

  // Manage Test Section Tabs state (/appConfig/testTabs)
  const [showTabsPanel, setShowTabsPanel] = useState(false);
  const [tabsConfig, setTabsConfig] = useState<TestTabsConfig>(DEFAULT_TEST_TABS_CONFIG);
  const [tabsDraft, setTabsDraft] = useState<TestTabItemConfig[]>(() => testTabsConfigToList(DEFAULT_TEST_TABS_CONFIG));
  const [savingTabs, setSavingTabs] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchTestTabsConfig()
      .then(cfg => {
        if (!cancelled) {
          setTabsConfig(cfg);
          setTabsDraft(testTabsConfigToList(cfg));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const orderedTabs = useMemo(() => testTabsConfigToList(tabsConfig), [tabsConfig]);

  const moveTabDraft = (idx: number, dir: -1 | 1) => {
    setTabsDraft(prev => {
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[nextIdx];
      copy[nextIdx] = temp;
      return copy.map((item, i) => ({ ...item, order: i + 1 }));
    });
  };

  const handleSaveTabsConfig = async () => {
    const enabledCount = tabsDraft.filter(t => t.enabled).length;
    if (enabledCount === 0) {
      onToast('Keep at least one tab enabled.', 'error');
      return;
    }
    const invalidLabel = tabsDraft.find(t => t.label.trim().length < 2);
    if (invalidLabel) {
      onToast('Each tab label must be at least 2 characters.', 'error');
      return;
    }
    setSavingTabs(true);
    try {
      const payload = testTabListToConfig(tabsDraft);
      await adminSaveTestTabsConfig(payload);
      setTabsConfig({ ...payload });
      setTabsDraft(testTabsConfigToList(payload));
      onToast('Updated Test section tabs');
      if (onRefreshTestTabs) {
        await onRefreshTestTabs();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save tab settings.', 'error');
    } finally {
      setSavingTabs(false);
    }
  };

  const handleResetTabsDraft = () => {
    setTabsDraft(testTabsConfigToList(DEFAULT_TEST_TABS_CONFIG));
  };

  // Manage Test Subjects panel state
  const [showSubjectsPanel, setShowSubjectsPanel] = useState(false);
  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjExam, setNewSubjExam] = useState<'all' | ExamType>('all');
  const [newSubjIcon, setNewSubjIcon] = useState('📘');
  const [savingSubj, setSavingSubj] = useState(false);
  const [seedingSubj, setSeedingSubj] = useState(false);

  const chapterSuggestions = useMemo(() => {
    const set = new Set<string>();
    tests.forEach(t => {
      if (t.chapter && t.chapter.trim()) set.add(t.chapter.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [tests]);

  const subjectFilterOptions = useMemo(() => {
    const set = new Set<string>();
    subjects.filter(s => s.isActive).forEach(s => set.add(s.name.trim()));
    tests.forEach(t => {
      if (t.subject && t.subject.trim()) set.add(t.subject.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [subjects, tests]);

  const subjectOptionsForForm = useMemo(() => {
    const names = new Set<string>();
    subjects
      .filter(s => s.isActive && (s.examId === 'all' || s.examId === form.examId))
      .forEach(s => names.add(s.name));
    if (names.size === 0) {
      FALLBACK_SUBJECTS.forEach(n => names.add(n));
    }
    if (form.subject && !names.has(form.subject)) {
      names.add(form.subject);
    }
    return Array.from(names);
  }, [subjects, form.examId, form.subject]);

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSubjName.trim();
    if (!trimmed) {
      onToast('Enter a subject name.', 'error');
      return;
    }
    setSavingSubj(true);
    try {
      await adminSaveTestSubject({
        name: trimmed,
        slug: toSubjectSlug(trimmed),
        examId: newSubjExam,
        icon: newSubjIcon.trim() || '📘',
        order: subjects.length + 1,
        isActive: true,
      });
      setNewSubjName('');
      onToast(`Added subject "${trimmed}"`);
      if (onRefreshSubjects) {
        await onRefreshSubjects();
      } else {
        await onRefresh();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add subject.', 'error');
    } finally {
      setSavingSubj(false);
    }
  };

  const handleDeleteSubject = (subj: ManagedSubject) => {
    onConfirm({
      title: 'Delete test subject',
      message: `Remove "${subj.name}" from test subject filters? Existing tests will keep their saved label.`,
      confirmLabel: 'Delete subject',
      onConfirm: async () => {
        try {
          await adminDeleteTestSubject(subj.id, subj.name);
          onToast(`Deleted subject "${subj.name}"`);
          if (onRefreshSubjects) {
            await onRefreshSubjects();
          } else {
            await onRefresh();
          }
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete subject.', 'error');
        }
      },
    });
  };

  const handleSeedSubjects = async () => {
    setSeedingSubj(true);
    try {
      const count = await adminSeedDefaultTestSubjects();
      onToast(`Loaded ${count} default subjects`);
      if (onRefreshSubjects) {
        await onRefreshSubjects();
      } else {
        await onRefresh();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to seed default subjects.', 'error');
    } finally {
      setSeedingSubj(false);
    }
  };

  React.useEffect(() => {
    if (openCreateNonce && openCreateNonce > 0) {
      openCreate();
    }
  }, [openCreateNonce]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 };
    tests.forEach(t => {
      if (examFilter !== 'all' && t.examId !== examFilter) return;
      counts.all += 1;
      counts[t.category] = (counts[t.category] || 0) + 1;
    });
    return counts;
  }, [tests, examFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tests.filter(t => {
      const matchExam = examFilter === 'all' || t.examId === examFilter;
      const matchCategory = categoryFilter === 'all' || t.category === categoryFilter;
      const matchSubject =
        subjectFilter === 'all' ||
        (t.subject && t.subject.trim().toLowerCase() === subjectFilter.toLowerCase());
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'published' && t.isPublished) ||
        (statusFilter === 'draft' && !t.isPublished);
      const matchQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.subject || '').toLowerCase().includes(q) ||
        (t.chapter || '').toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q);
      return matchExam && matchCategory && matchSubject && matchStatus && matchQ;
    });
  }, [tests, search, examFilter, categoryFilter, subjectFilter, statusFilter]);

  const openCreate = () => {
    setEditingTest(null);
    setForm({
      ...DEFAULT_FORM,
      examId: examFilter !== 'all' ? (examFilter as ExamType) : availableExams[0]?.id || DEFAULT_FORM.examId,
      category: categoryFilter !== 'all' ? categoryFilter : DEFAULT_FORM.category,
      subject: subjectFilter !== 'all' ? subjectFilter : '',
      courseId: defaultCourseId || '',
    });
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
      chapter: test.chapter || '',
      bannerUrl: test.bannerUrl || '',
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
        chapter: form.chapter.trim(),
        bannerUrl: form.bannerUrl,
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
      {/* Category / Test Section Tabs Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
            categoryFilter === 'all'
              ? 'bg-slate-900 border-slate-900 text-white'
              : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
          }`}
        >
          <span>All Tests</span>
          <span className={`text-[10px] font-mono tabular-nums ${categoryFilter === 'all' ? 'text-slate-300' : 'text-slate-400'}`}>
            {categoryCounts.all || 0}
          </span>
        </button>
        {orderedTabs.map(tab => {
          const cat = TAB_ID_TO_CATEGORY[tab.id];
          const active = categoryFilter === cat;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                active
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
              } ${!tab.enabled ? 'opacity-60 border-dashed' : ''}`}
            >
              <span>{tab.label}</span>
              <span className={`text-[10px] font-mono tabular-nums ${active ? 'text-emerald-100' : 'text-slate-400'}`}>
                {categoryCounts[cat] || 0}
              </span>
              {!tab.enabled && <span className="text-[9px] uppercase font-bold text-amber-600 bg-amber-50 px-1 rounded">Hidden</span>}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setCategoryFilter('Practice Test')}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
            categoryFilter === 'Practice Test'
              ? 'bg-indigo-600 border-indigo-600 text-white'
              : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
          }`}
        >
          <span>Practice Test</span>
          <span className={`text-[10px] font-mono tabular-nums ${categoryFilter === 'Practice Test' ? 'text-indigo-100' : 'text-slate-400'}`}>
            {categoryCounts['Practice Test'] || 0}
          </span>
        </button>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 flex-wrap">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search title, subject, chapter..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>

          <select
            value={examFilter}
            onChange={e => setExamFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
          >
            <option value="all">{allowedExamIds && allowedExamIds.length > 0 ? 'All assigned exams' : 'All exams'}</option>
            {availableExams.map(ex => (
              <option key={ex.id} value={ex.id}>{ex.shortName}</option>
            ))}
          </select>

          {subjectFilterOptions.length > 0 && (
            <select
              value={subjectFilter}
              onChange={e => setSubjectFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
            >
              <option value="all">All subjects</option>
              {subjectFilterOptions.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          )}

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

        {!isReadOnly && (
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
        )}
      </div>

      {/* Collapsible Manage Test Section Tabs Panel */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTabsPanel(prev => !prev)}
          className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <SlidersHorizontal className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="text-xs font-bold text-slate-900">Manage Test Section Tabs</span>
            <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md tabular-nums">
              {tabsDraft.filter(t => t.enabled).length}/4 active
            </span>
            <span className="hidden sm:inline text-[11px] text-slate-500 truncate">
              Rename, reorder, or hide Mock (Full Syllabus), Part, Subject &amp; Chapter tabs
            </span>
          </div>
          {showTabsPanel ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {showTabsPanel && (
          <div className="border-t border-slate-100 p-5 space-y-3">
            <div className="space-y-2">
              {tabsDraft.map((tab, idx) => (
                <div
                  key={tab.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/60"
                >
                  <div className="flex items-center gap-2 sm:w-36 shrink-0">
                    <span className="text-[11px] font-mono font-bold text-slate-400 w-5">{idx + 1}.</span>
                    <span className="text-xs font-semibold text-slate-700">
                      {TAB_ID_TO_CATEGORY[tab.id]}
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={40}
                    disabled={isReadOnly}
                    value={tab.label}
                    onChange={e =>
                      setTabsDraft(prev =>
                        prev.map(it => (it.id === tab.id ? { ...it, label: e.target.value } : it))
                      )
                    }
                    className="flex-1 min-w-0 h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:border-indigo-500"
                    placeholder="Tab label"
                  />
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={isReadOnly}
                        checked={tab.enabled}
                        onChange={e =>
                          setTabsDraft(prev =>
                            prev.map(it => (it.id === tab.id ? { ...it, enabled: e.target.checked } : it))
                          )
                        }
                        className="w-4 h-4 rounded text-emerald-600"
                      />
                      <span>Show</span>
                    </label>
                    {!isReadOnly && (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveTabDraft(idx, -1)}
                          className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === tabsDraft.length - 1}
                          onClick={() => moveTabDraft(idx, 1)}
                          className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {!isReadOnly && (
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleResetTabsDraft}
                  className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Reset defaults
                </button>
                <button
                  type="button"
                  disabled={savingTabs}
                  onClick={handleSaveTabsConfig}
                  className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  {savingTabs ? 'Saving...' : 'Save tab settings'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Collapsible Manage Test Subjects Panel */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSubjectsPanel(prev => !prev)}
          className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="text-xs font-bold text-slate-900">Manage Test Subjects</span>
            <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md tabular-nums">
              {subjects.length}
            </span>
            <span className="hidden sm:inline text-[11px] text-slate-500 truncate">
              Controls subject-wise filter chips in the student Tests section
            </span>
          </div>
          {showSubjectsPanel ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {showSubjectsPanel && (
          <div className="border-t border-slate-100 p-5 space-y-4">
            {!isReadOnly && (
              <form onSubmit={handleAddSubject} className="flex flex-col sm:flex-row sm:items-end gap-2.5">
                <div className="w-16 shrink-0">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Icon</label>
                  <input
                    type="text"
                    maxLength={8}
                    value={newSubjIcon}
                    onChange={e => setNewSubjIcon(e.target.value)}
                    className="w-full h-9 px-2 text-center border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Subject Name</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={newSubjName}
                    onChange={e => setNewSubjName(e.target.value)}
                    placeholder="e.g. Organic Chemistry, Polity, Botany..."
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="sm:w-44 shrink-0">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Exam Scope</label>
                  <select
                    value={newSubjExam}
                    onChange={e => setNewSubjExam(e.target.value as 'all' | ExamType)}
                    className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white text-xs"
                  >
                    <option value="all">All Exams</option>
                    {availableExams.map(ex => (
                      <option key={ex.id} value={ex.id}>{ex.shortName}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={savingSubj || !newSubjName.trim()}
                  className="h-9 px-4 bg-slate-900 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {savingSubj ? 'Adding...' : 'Add Subject'}
                </button>
                <button
                  type="button"
                  disabled={seedingSubj}
                  onClick={handleSeedSubjects}
                  className="h-9 px-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {seedingSubj ? 'Loading...' : 'Load Default 7'}
                </button>
              </form>
            )}

            {subjects.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No custom subjects configured yet. Add subjects above or click &ldquo;Load Default 7&rdquo; to populate Physics, Chemistry, Mathematics, Biology, English, Reasoning, and General Awareness.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {subjects.map(subj => {
                  const examLabel =
                    subj.examId === 'all'
                      ? 'All'
                      : EXAMS_LIST.find(e => e.id === subj.examId)?.shortName || subj.examId;
                  return (
                    <div
                      key={subj.id}
                      className="inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                    >
                      <span>{subj.icon || '📘'}</span>
                      <span className="font-semibold text-slate-800">{subj.name}</span>
                      <span className="text-[10px] font-medium text-slate-500 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                        {examLabel}
                      </span>
                      {!isReadOnly && canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteSubject(subj)}
                          className="p-0.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                          title={`Delete ${subj.name}`}
                          aria-label={`Delete ${subj.name}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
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
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-11 h-7 rounded-md overflow-hidden shrink-0 border border-slate-200/80 ${getBannerPreset(t.bannerUrl).gradientClass}`}>
                            {isSafeImageBannerUrl(t.bannerUrl) ? (
                              <img
                                src={t.bannerUrl}
                                alt=""
                                className="w-full h-full object-cover"
                                onError={e => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 truncate">{t.title}</div>
                            <div className="text-xs text-slate-500 font-mono">
                              {t.difficulty} · +{t.positiveMarks}/-{t.negativeMarks}
                              {t.subject ? ` · ${t.subject}` : ''}
                              {t.chapter ? ` · ${t.chapter}` : ''}
                              {t.isNew ? ' · Marked new' : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {examLabel} · {t.category === 'Full Test' ? 'Full Syllabus' : t.category}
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
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(t)}
                            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors ml-1 cursor-pointer"
                            title="Delete test"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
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

              <BannerPicker
                value={form.bannerUrl}
                onChange={val => setForm(prev => ({ ...prev, bannerUrl: val }))}
                label="Test Series Banner"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Attach to course / test series</label>
                  <select
                    value={form.courseId}
                    onChange={e => setForm({ ...form, courseId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-xs"
                  >
                    <option value="">Standalone test (no course)</option>
                    {courses.map(c => (
                      <option key={c.id} value={c.id}>{c.title}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                  <select
                    value={form.subject}
                    onChange={e => setForm({ ...form, subject: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-xs"
                  >
                    <option value="">All / Multi-subject</option>
                    {subjectOptionsForForm.map(subjName => (
                      <option key={subjName} value={subjName}>{subjName}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Chapter {form.category === 'Chapter Test' ? '(recommended)' : '(optional)'}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    list="test-chapter-suggestions"
                    value={form.chapter}
                    onChange={e => setForm({ ...form, chapter: e.target.value })}
                    placeholder="e.g. Electrostatics"
                    className={`w-full px-3 py-2 border rounded-lg text-xs focus:outline-none focus:border-emerald-500 ${
                      form.category === 'Chapter Test' ? 'border-emerald-300 bg-emerald-50/30' : 'border-slate-200'
                    }`}
                  />
                  <datalist id="test-chapter-suggestions">
                    {chapterSuggestions.map(ch => (
                      <option key={ch} value={ch} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Target exam</label>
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

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Test Tab / Category</label>
                  <select
                    value={form.category}
                    onChange={e => setForm({ ...form, category: e.target.value as ManagedTest['category'] })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Full Test">Mock Test (Full Syllabus)</option>
                    <option value="Part Test">Part Test</option>
                    <option value="Subject Test">Subject Wise Test</option>
                    <option value="Chapter Test">Chapter Wise Test</option>
                    <option value="Practice Test">Practice Test</option>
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
