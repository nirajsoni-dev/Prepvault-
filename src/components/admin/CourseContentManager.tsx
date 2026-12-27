import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CourseChapter,
  CourseItem,
  CourseItemType,
  ManagedCourse,
  ResourceKind,
  SubjectType,
} from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import {
  adminDeleteCourseChapter,
  adminDeleteCourseItem,
  adminFetchCourseChapters,
  adminFetchCourseItems,
  adminSaveCourseChapter,
  adminSaveCourseItem,
} from '../../firebase/adminService';
import {
  BookOpen,
  Edit2,
  ExternalLink,
  FileText,
  FolderOpen,
  HelpCircle,
  Layers,
  Plus,
  Trash2,
  Video,
  X,
} from 'lucide-react';

interface CourseContentManagerProps {
  courses: ManagedCourse[];
  defaultCourseId?: string;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

const SUBJECT_LABELS: Record<SubjectType, string> = {
  physics: 'Physics',
  chemistry: 'Chemistry',
  mathematics: 'Mathematics',
  biology: 'Biology',
  english: 'English',
  reasoning: 'Reasoning',
  'general-awareness': 'General Awareness',
};

const ITEM_TABS: { id: CourseItemType; label: string; icon: React.ElementType }[] = [
  { id: 'lecture', label: 'Lectures', icon: Video },
  { id: 'note', label: 'Notes', icon: FileText },
  { id: 'question', label: 'Practice Qs', icon: HelpCircle },
  { id: 'resource', label: 'Resources', icon: FolderOpen },
];

const RESOURCE_KINDS: { id: ResourceKind; label: string }[] = [
  { id: 'pdf', label: 'PDF Document' },
  { id: 'slides', label: 'Slides / PPT' },
  { id: 'sheet', label: 'Formula / DPP Sheet' },
  { id: 'link', label: 'External Link' },
  { id: 'other', label: 'Other File' },
];

export const CourseContentManager: React.FC<CourseContentManagerProps> = ({
  courses,
  defaultCourseId,
  onToast,
  onConfirm,
}) => {
  const [selectedCourseId, setSelectedCourseId] = useState<string>(defaultCourseId || courses[0]?.id || '');
  const [chapters, setChapters] = useState<CourseChapter[]>([]);
  const [items, setItems] = useState<CourseItem[]>([]);
  const [loading, setLoading] = useState(false);

  const selectedCourse = useMemo(
    () => courses.find(c => c.id === selectedCourseId) || null,
    [courses, selectedCourseId]
  );

  const subjects = useMemo<SubjectType[]>(() => {
    if (!selectedCourse) return ['physics', 'chemistry', 'mathematics'];
    const exam = EXAMS_LIST.find(e => e.id === selectedCourse.examId);
    const list = exam?.subjects && exam.subjects.length > 0
      ? exam.subjects
      : (['physics', 'chemistry', 'mathematics'] as SubjectType[]);
    const extra = chapters.map(c => c.subject);
    return Array.from(new Set([...list, ...extra]));
  }, [selectedCourse, chapters]);

  const [selectedSubject, setSelectedSubject] = useState<SubjectType>('physics');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [activeItemTab, setActiveItemTab] = useState<CourseItemType>('lecture');

  // Chapter modal state
  const [showChapterModal, setShowChapterModal] = useState(false);
  const [editingChapter, setEditingChapter] = useState<CourseChapter | null>(null);
  const [chapterForm, setChapterForm] = useState({
    title: '',
    orderIndex: 1,
    summary: '',
    isPublished: true,
  });
  const [savingChapter, setSavingChapter] = useState(false);

  // Item modal state
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<CourseItem | null>(null);
  const [itemForm, setItemForm] = useState({
    title: '',
    orderIndex: 1,
    body: '',
    url: '',
    durationLabel: '',
    resourceKind: 'pdf' as ResourceKind,
    optA: '',
    optB: '',
    optC: '',
    optD: '',
    correctAnswerText: 'a',
    marks: 4,
    negativeMarks: 1,
    isPublished: true,
  });
  const [savingItem, setSavingItem] = useState(false);

  useEffect(() => {
    if (defaultCourseId) {
      setSelectedCourseId(defaultCourseId);
    } else if (!selectedCourseId && courses[0]?.id) {
      setSelectedCourseId(courses[0].id);
    }
  }, [defaultCourseId, courses, selectedCourseId]);

  useEffect(() => {
    if (subjects.length > 0 && !subjects.includes(selectedSubject)) {
      setSelectedSubject(subjects[0]);
    }
  }, [subjects, selectedSubject]);

  const loadCourseContent = useCallback(async (courseId: string) => {
    if (!courseId) {
      setChapters([]);
      setItems([]);
      return;
    }
    setLoading(true);
    try {
      const [ch, it] = await Promise.all([
        adminFetchCourseChapters(courseId),
        adminFetchCourseItems(courseId),
      ]);
      setChapters(ch);
      setItems(it);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load course content.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadCourseContent(selectedCourseId);
  }, [selectedCourseId, loadCourseContent]);

  const subjectChapters = useMemo(
    () => chapters.filter(c => c.subject === selectedSubject),
    [chapters, selectedSubject]
  );

  useEffect(() => {
    if (subjectChapters.length === 0) {
      setSelectedChapterId('');
    } else if (!subjectChapters.some(c => c.id === selectedChapterId)) {
      setSelectedChapterId(subjectChapters[0].id);
    }
  }, [subjectChapters, selectedChapterId]);

  const selectedChapter = useMemo(
    () => subjectChapters.find(c => c.id === selectedChapterId) || null,
    [subjectChapters, selectedChapterId]
  );

  const chapterItems = useMemo(
    () => items.filter(i => i.chapterId === selectedChapterId && i.itemType === activeItemTab),
    [items, selectedChapterId, activeItemTab]
  );

  const openNewChapter = () => {
    setEditingChapter(null);
    setChapterForm({
      title: '',
      orderIndex: subjectChapters.length + 1,
      summary: '',
      isPublished: true,
    });
    setShowChapterModal(true);
  };

  const openEditChapter = (ch: CourseChapter) => {
    setEditingChapter(ch);
    setChapterForm({
      title: ch.title,
      orderIndex: ch.orderIndex,
      summary: ch.summary || '',
      isPublished: ch.isPublished,
    });
    setShowChapterModal(true);
  };

  const handleSaveChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    if (chapterForm.title.trim().length < 2) {
      onToast('Chapter title must be at least 2 characters.', 'error');
      return;
    }
    setSavingChapter(true);
    try {
      const savedId = await adminSaveCourseChapter(
        selectedCourseId,
        {
          subject: selectedSubject,
          title: chapterForm.title,
          orderIndex: Number(chapterForm.orderIndex) || 1,
          summary: chapterForm.summary,
          isPublished: chapterForm.isPublished,
        },
        editingChapter?.id
      );
      onToast(editingChapter ? `Updated chapter "${chapterForm.title}"` : `Added chapter "${chapterForm.title}"`);
      setShowChapterModal(false);
      await loadCourseContent(selectedCourseId);
      setSelectedChapterId(savedId);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save chapter.', 'error');
    } finally {
      setSavingChapter(false);
    }
  };

  const handleDeleteChapter = (ch: CourseChapter) => {
    onConfirm({
      title: 'Delete chapter',
      message: `Remove "${ch.title}" from ${SUBJECT_LABELS[ch.subject]}? Any lectures, notes, questions, or resources inside this chapter should also be removed if no longer needed.`,
      confirmLabel: 'Delete chapter',
      onConfirm: async () => {
        try {
          await adminDeleteCourseChapter(selectedCourseId, ch.id, ch.title);
          onToast(`Deleted chapter "${ch.title}"`);
          await loadCourseContent(selectedCourseId);
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete chapter.', 'error');
        }
      },
    });
  };

  const openNewItem = () => {
    if (!selectedChapter) return;
    setEditingItem(null);
    setItemForm({
      title: '',
      orderIndex: chapterItems.length + 1,
      body: '',
      url: '',
      durationLabel: '',
      resourceKind: 'pdf',
      optA: '',
      optB: '',
      optC: '',
      optD: '',
      correctAnswerText: 'a',
      marks: 4,
      negativeMarks: 1,
      isPublished: true,
    });
    setShowItemModal(true);
  };

  const openEditItem = (item: CourseItem) => {
    setEditingItem(item);
    const getOpt = (id: string) => item.options?.find(o => o.id === id)?.text || '';
    setItemForm({
      title: item.title,
      orderIndex: item.orderIndex,
      body: item.body || '',
      url: item.url || '',
      durationLabel: item.durationLabel || '',
      resourceKind: item.resourceKind || 'pdf',
      optA: getOpt('a'),
      optB: getOpt('b'),
      optC: getOpt('c'),
      optD: getOpt('d'),
      correctAnswerText: item.correctAnswerText || 'a',
      marks: item.marks ?? 4,
      negativeMarks: item.negativeMarks ?? 1,
      isPublished: item.isPublished,
    });
    setShowItemModal(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !selectedChapter) return;
    if (itemForm.title.trim().length < 1) {
      onToast('Please enter a title / question.', 'error');
      return;
    }

    setSavingItem(true);
    try {
      const options = activeItemTab === 'question'
        ? [
            { id: 'a', text: itemForm.optA.trim() },
            { id: 'b', text: itemForm.optB.trim() },
            { id: 'c', text: itemForm.optC.trim() },
            { id: 'd', text: itemForm.optD.trim() },
          ].filter(o => o.text)
        : undefined;

      if (activeItemTab === 'question' && (!options || options.length < 2)) {
        onToast('Add at least 2 answer options for a practice question.', 'error');
        setSavingItem(false);
        return;
      }

      await adminSaveCourseItem(
        selectedCourseId,
        {
          chapterId: selectedChapter.id,
          subject: selectedChapter.subject,
          itemType: activeItemTab,
          title: itemForm.title,
          orderIndex: Number(itemForm.orderIndex) || 1,
          body: itemForm.body,
          url: itemForm.url,
          durationLabel: activeItemTab === 'lecture' ? itemForm.durationLabel : undefined,
          resourceKind: activeItemTab === 'resource' ? itemForm.resourceKind : undefined,
          options,
          correctAnswerText: activeItemTab === 'question' ? itemForm.correctAnswerText : undefined,
          marks: activeItemTab === 'question' ? Number(itemForm.marks) : undefined,
          negativeMarks: activeItemTab === 'question' ? Number(itemForm.negativeMarks) : undefined,
          isPublished: itemForm.isPublished,
        },
        editingItem?.id
      );

      onToast(editingItem ? 'Content item updated' : 'Content item added');
      setShowItemModal(false);
      await loadCourseContent(selectedCourseId);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save item.', 'error');
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteItem = (item: CourseItem) => {
    onConfirm({
      title: `Delete ${item.itemType}`,
      message: `Remove "${item.title}" from "${selectedChapter?.title || 'this chapter'}"?`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await adminDeleteCourseItem(selectedCourseId, item.id, item.title);
          onToast('Item deleted');
          await loadCourseContent(selectedCourseId);
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete item.', 'error');
        }
      },
    });
  };

  if (courses.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
        <Layers className="w-7 h-7 text-slate-400 mx-auto" />
        <h3 className="text-sm font-semibold text-slate-900">Create a course first</h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Add a course in &ldquo;Courses &amp; Series&rdquo; first, then organize its Subjects, Chapters, Lectures, Notes, Practice Questions, and Resource Folders here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Course Picker & Subject Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <label className="text-xs font-medium text-slate-500 block">Select Course</label>
            <select
              value={selectedCourseId}
              onChange={e => setSelectedCourseId(e.target.value)}
              className="px-3 py-2 text-sm font-semibold bg-white border border-slate-200 rounded-lg text-slate-900 min-w-[260px] focus:outline-none focus:border-emerald-500"
            >
              {courses.map(c => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.examId.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs text-slate-500 tabular-nums">
            <span className="font-semibold text-slate-800">{chapters.length}</span> chapters ·{' '}
            <span className="font-semibold text-slate-800">{items.length}</span> content items
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {subjects.map(sub => {
            const count = chapters.filter(c => c.subject === sub).length;
            const active = selectedSubject === sub;
            return (
              <button
                key={sub}
                type="button"
                onClick={() => setSelectedSubject(sub)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {SUBJECT_LABELS[sub] || sub}{' '}
                <span className={active ? 'text-slate-300' : 'text-slate-400'}>({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Chapters (Left) | Chapter Content (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Chapters List */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 truncate">
                {SUBJECT_LABELS[selectedSubject]} Chapters
              </h3>
              <p className="text-[11px] text-slate-500">Shown inside Subject &amp; Resource folders</p>
            </div>
            <button
              type="button"
              onClick={openNewChapter}
              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>

          {loading ? (
            <div className="p-4 space-y-2.5">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : subjectChapters.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <BookOpen className="w-6 h-6 text-slate-300 mx-auto" />
              <p className="text-xs font-medium text-slate-700">No chapters yet</p>
              <p className="text-[11px] text-slate-500">
                Add your first {SUBJECT_LABELS[selectedSubject]} chapter to organize lectures, notes, questions, and resource files.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {subjectChapters.map(ch => {
                const isSelected = ch.id === selectedChapterId;
                const itemCount = items.filter(i => i.chapterId === ch.id).length;
                return (
                  <div
                    key={ch.id}
                    className={`px-4 py-3 flex items-center justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedChapterId(ch.id)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-mono text-slate-400">#{ch.orderIndex}</span>
                        <span className="text-sm font-semibold text-slate-900 truncate">{ch.title}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2 tabular-nums">
                        <span>{itemCount} items</span>
                        <span>·</span>
                        <span className={ch.isPublished ? 'text-emerald-700' : 'text-amber-700'}>
                          {ch.isPublished ? 'Published' : 'Draft'}
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditChapter(ch)}
                        className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
                        title="Edit chapter"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteChapter(ch)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer"
                        title="Delete chapter"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Chapter Content Items */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {!selectedChapter ? (
            <div className="p-12 text-center space-y-2">
              <FolderOpen className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-800">Select or add a chapter</p>
              <p className="text-xs text-slate-500">
                Choose a chapter on the left to manage its Lectures, Notes, Practice Questions, and Resource Folder files.
              </p>
            </div>
          ) : (
            <>
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                    {SUBJECT_LABELS[selectedChapter.subject]} · Chapter {selectedChapter.orderIndex}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 truncate">{selectedChapter.title}</h3>
                </div>

                <button
                  type="button"
                  onClick={openNewItem}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add {activeItemTab === 'lecture' ? 'Lecture' : activeItemTab === 'note' ? 'Note' : activeItemTab === 'question' ? 'Question' : 'Resource'}
                </button>
              </div>

              {/* Content Type Tabs */}
              <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 flex items-center gap-1.5 overflow-x-auto">
                {ITEM_TABS.map(tab => {
                  const Icon = tab.icon;
                  const count = items.filter(i => i.chapterId === selectedChapter.id && i.itemType === tab.id).length;
                  const active = activeItemTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveItemTab(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? 'bg-white text-slate-900 border border-slate-200 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                      <span className="text-[11px] font-mono text-slate-400">{count}</span>
                    </button>
                  );
                })}
              </div>

              {/* Items List */}
              {chapterItems.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-700">
                    No {activeItemTab === 'question' ? 'practice questions' : `${activeItemTab}s`} added yet
                  </p>
                  <p className="text-xs text-slate-500">
                    Click the Add button above to populate this chapter for students.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {chapterItems.map(item => (
                    <div key={item.id} className="px-5 py-4 flex items-start justify-between gap-4 hover:bg-slate-50/70">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono text-slate-400">#{item.orderIndex}</span>
                          <span className="font-semibold text-slate-900 truncate">{item.title}</span>
                          {!item.isPublished && (
                            <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                              Draft
                            </span>
                          )}
                        </div>

                        {item.itemType === 'lecture' && (
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                            {item.durationLabel && <span>{item.durationLabel}</span>}
                            {item.url && (
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-emerald-700 hover:underline truncate max-w-xs"
                              >
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                Video link
                              </a>
                            )}
                          </div>
                        )}

                        {item.itemType === 'resource' && (
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                            <span className="uppercase font-mono text-[10px] font-semibold text-slate-600">
                              {item.resourceKind || 'file'}
                            </span>
                            {item.url && (
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-sky-700 hover:underline truncate max-w-xs"
                              >
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                Open link
                              </a>
                            )}
                          </div>
                        )}

                        {item.itemType === 'question' && (
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 tabular-nums">
                            <span>{item.options?.length || 0} options</span>
                            <span>·</span>
                            <span className="font-semibold text-emerald-700">
                              Answer: {(item.correctAnswerText || 'a').toUpperCase()}
                            </span>
                            <span>· +{item.marks ?? 4} / -{item.negativeMarks ?? 1}</span>
                          </div>
                        )}

                        {item.body && (
                          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">{item.body}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditItem(item)}
                          className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
                          title="Edit"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Chapter Create/Edit Modal */}
      {showChapterModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingChapter ? 'Edit chapter' : `Add ${SUBJECT_LABELS[selectedSubject]} chapter`}
              </h3>
              <button
                type="button"
                onClick={() => setShowChapterModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveChapter} className="p-5 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Chapter title</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={chapterForm.title}
                  onChange={e => setChapterForm({ ...chapterForm, title: e.target.value })}
                  placeholder="e.g. Electrostatics"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Order number</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={chapterForm.orderIndex}
                  onChange={e => setChapterForm({ ...chapterForm, orderIndex: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Short summary (optional)</label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={chapterForm.summary}
                  onChange={e => setChapterForm({ ...chapterForm, summary: e.target.value })}
                  placeholder="Brief overview of topics covered in this chapter"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={chapterForm.isPublished}
                  onChange={e => setChapterForm({ ...chapterForm, isPublished: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600"
                />
                Published (visible to students)
              </label>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowChapterModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingChapter}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingChapter ? 'Saving...' : editingChapter ? 'Save changes' : 'Add chapter'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Content Item Create/Edit Modal */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingItem ? 'Edit' : 'Add'}{' '}
                {activeItemTab === 'lecture'
                  ? 'Lecture'
                  : activeItemTab === 'note'
                  ? 'Note'
                  : activeItemTab === 'question'
                  ? 'Practice Question'
                  : 'Resource File'}
              </h3>
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="p-5 space-y-4 overflow-y-auto text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {activeItemTab === 'question' ? 'Question text' : 'Title'}
                </label>
                {activeItemTab === 'question' ? (
                  <textarea
                    required
                    rows={3}
                    maxLength={160}
                    value={itemForm.title}
                    onChange={e => setItemForm({ ...itemForm, title: e.target.value })}
                    placeholder="Enter the MCQ question..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                  />
                ) : (
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={itemForm.title}
                    onChange={e => setItemForm({ ...itemForm, title: e.target.value })}
                    placeholder={
                      activeItemTab === 'lecture'
                        ? 'e.g. Lecture 1: Coulomb Law & Electric Field'
                        : activeItemTab === 'note'
                        ? 'e.g. Complete Chapter Short Notes'
                        : 'e.g. Formula Sheet PDF'
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Order number</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={itemForm.orderIndex}
                    onChange={e => setItemForm({ ...itemForm, orderIndex: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>

                {activeItemTab === 'lecture' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Duration (e.g. 42 min)</label>
                    <input
                      type="text"
                      maxLength={40}
                      value={itemForm.durationLabel}
                      onChange={e => setItemForm({ ...itemForm, durationLabel: e.target.value })}
                      placeholder="42 min"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                )}

                {activeItemTab === 'resource' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Resource type</label>
                    <select
                      value={itemForm.resourceKind}
                      onChange={e => setItemForm({ ...itemForm, resourceKind: e.target.value as ResourceKind })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      {RESOURCE_KINDS.map(k => (
                        <option key={k.id} value={k.id}>{k.label}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {activeItemTab !== 'question' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {activeItemTab === 'lecture'
                      ? 'Video URL (YouTube, Vimeo, or direct MP4)'
                      : activeItemTab === 'note'
                      ? 'PDF / External Link (optional)'
                      : 'Resource URL (Google Drive PDF, link, etc.)'}
                  </label>
                  <input
                    type="url"
                    maxLength={600}
                    value={itemForm.url}
                    onChange={e => setItemForm({ ...itemForm, url: e.target.value })}
                    placeholder="https://..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              {activeItemTab === 'question' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Option A</label>
                      <input
                        type="text"
                        required
                        value={itemForm.optA}
                        onChange={e => setItemForm({ ...itemForm, optA: e.target.value })}
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Option B</label>
                      <input
                        type="text"
                        required
                        value={itemForm.optB}
                        onChange={e => setItemForm({ ...itemForm, optB: e.target.value })}
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Option C</label>
                      <input
                        type="text"
                        value={itemForm.optC}
                        onChange={e => setItemForm({ ...itemForm, optC: e.target.value })}
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Option D</label>
                      <input
                        type="text"
                        value={itemForm.optD}
                        onChange={e => setItemForm({ ...itemForm, optD: e.target.value })}
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Correct Option</label>
                      <select
                        value={itemForm.correctAnswerText}
                        onChange={e => setItemForm({ ...itemForm, correctAnswerText: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-xs"
                      >
                        <option value="a">A</option>
                        <option value="b">B</option>
                        <option value="c">C</option>
                        <option value="d">D</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">+ Marks</label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={itemForm.marks}
                        onChange={e => setItemForm({ ...itemForm, marks: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">- Marks</label>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={itemForm.negativeMarks}
                        onChange={e => setItemForm({ ...itemForm, negativeMarks: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-xs"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {activeItemTab === 'note'
                    ? 'Notes text content'
                    : activeItemTab === 'question'
                    ? 'Step-by-step explanation'
                    : 'Description (optional)'}
                </label>
                <textarea
                  rows={activeItemTab === 'note' ? 5 : 3}
                  maxLength={4000}
                  value={itemForm.body}
                  onChange={e => setItemForm({ ...itemForm, body: e.target.value })}
                  placeholder={
                    activeItemTab === 'note'
                      ? 'Write chapter notes, key formulas, or summary points...'
                      : activeItemTab === 'question'
                      ? 'Explain how to reach the correct answer...'
                      : 'Optional summary or instructions...'
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={itemForm.isPublished}
                  onChange={e => setItemForm({ ...itemForm, isPublished: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600"
                />
                Published (visible to students)
              </label>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingItem ? 'Saving...' : editingItem ? 'Save changes' : 'Add item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
