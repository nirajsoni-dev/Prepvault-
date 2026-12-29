import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CourseChapter,
  CourseItem,
  CourseItemType,
  LiveBroadcastMode,
  LiveLectureStatus,
  ManagedCourse,
  ResourceKind,
} from '../../types';
import {
  adminBulkUploadCourseQuestions,
  adminDeleteCourseChapter,
  adminDeleteCourseItem,
  adminFetchCourseChapters,
  adminFetchCourseItems,
  adminSaveCourseChapter,
  adminSaveCourseItem,
  adminSetLectureLiveStatus,
  adminToggleChapterFreePreview,
  adminToggleItemFreePreview,
  adminUpdateCourseSubjects,
} from '../../firebase/adminService';
import { parseBulkQuestionsInput } from '../../utils/bulkQuestionParser';
import { auth } from '../../firebase/config';
import {
  QUICK_SUBJECT_SUGGESTIONS,
  formatCourseExamsLabel,
  getCourseSubjectLabel,
  getCourseSubjects,
  toCourseSubjectId,
} from '../../utils/courseMeta';
import { formatScheduledDate } from '../../utils/lectureVideo';
import { LecturePlayerModal } from '../course/LecturePlayerModal';
import { CourseSectionsPanel } from './CourseSectionsPanel';
import { QuestionImagePicker } from './QuestionImagePicker';
import {
  BookOpen,
  Edit2,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  FolderPlus,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Play,
  Plus,
  Radio,
  Square,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';

interface CourseContentManagerProps {
  courses: ManagedCourse[];
  defaultCourseId?: string;
  canEndLiveClasses?: boolean;
  onRefreshCourses?: () => Promise<void> | void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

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
  canEndLiveClasses = false,
  onRefreshCourses,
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

  const [subjects, setSubjects] = useState<string[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [activeItemTab, setActiveItemTab] = useState<CourseItemType>('lecture');
  const [managerView, setManagerView] = useState<'subjects' | 'sections'>('subjects');
  const [showAddSubjectBar, setShowAddSubjectBar] = useState(false);
  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [savingSubjects, setSavingSubjects] = useState(false);

  useEffect(() => {
    setSubjects(getCourseSubjects(selectedCourse, chapters));
  }, [selectedCourse, chapters]);

  // Chapter modal state
  const [showChapterModal, setShowChapterModal] = useState(false);
  const [editingChapter, setEditingChapter] = useState<CourseChapter | null>(null);
  const [chapterForm, setChapterForm] = useState({
    title: '',
    orderIndex: 1,
    summary: '',
    isPublished: true,
    isFreePreview: false,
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
    imageUrl: '',
    durationLabel: '',
    resourceKind: 'pdf' as ResourceKind,
    optA: '',
    optB: '',
    optC: '',
    optD: '',
    correctAnswerText: 'a',
    marks: 4,
    negativeMarks: 1,
    isLive: false,
    liveStatus: 'scheduled' as LiveLectureStatus,
    broadcastMode: 'native' as LiveBroadcastMode,
    scheduledAt: '',
    teacherName: '',
    recordingUrl: '',
    isPublished: true,
    isFreePreview: false,
  });
  const [savingItem, setSavingItem] = useState(false);
  const [previewLecture, setPreviewLecture] = useState<CourseItem | null>(null);
  const [togglingLiveId, setTogglingLiveId] = useState<string | null>(null);
  const [togglingPreviewId, setTogglingPreviewId] = useState<string | null>(null);

  // Bulk Practice Qs upload state
  const [showBulkQModal, setShowBulkQModal] = useState(false);
  const [bulkQMode, setBulkQMode] = useState<'pipe' | 'json'>('pipe');
  const [bulkQText, setBulkQText] = useState('');
  const [bulkQFreePreview, setBulkQFreePreview] = useState(false);
  const [uploadingBulkQ, setUploadingBulkQ] = useState(false);

  useEffect(() => {
    if (defaultCourseId) {
      setSelectedCourseId(defaultCourseId);
    } else if (!selectedCourseId && courses[0]?.id) {
      setSelectedCourseId(courses[0].id);
    }
  }, [defaultCourseId, courses, selectedCourseId]);

  useEffect(() => {
    if (subjects.length === 0) {
      if (selectedSubject !== '') setSelectedSubject('');
    } else if (!subjects.includes(selectedSubject)) {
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

  const bulkQParsed = useMemo(
    () => parseBulkQuestionsInput(bulkQText, bulkQMode),
    [bulkQText, bulkQMode]
  );

  const handleBulkUploadChapterQs = async () => {
    if (!selectedCourseId || !selectedChapter) return;
    if (bulkQParsed.error) {
      onToast(bulkQParsed.error, 'error');
      return;
    }
    if (bulkQParsed.items.length === 0) {
      onToast('Paste at least one valid question first.', 'error');
      return;
    }
    setUploadingBulkQ(true);
    try {
      const count = await adminBulkUploadCourseQuestions(
        selectedCourseId,
        selectedChapter.id,
        selectedChapter.subject,
        bulkQParsed.items,
        chapterItems.length + 1,
        bulkQFreePreview
      );
      setBulkQText('');
      setShowBulkQModal(false);
      onToast(`Uploaded ${count} practice questions to "${selectedChapter.title}"`);
      await loadCourseContent(selectedCourseId);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Bulk upload failed.', 'error');
    } finally {
      setUploadingBulkQ(false);
    }
  };

  const handleAddSubject = async (rawName: string) => {
    if (!selectedCourse) return;
    const slug = toCourseSubjectId(rawName);
    if (!slug) {
      onToast('Enter a valid subject name.', 'error');
      return;
    }
    if (subjects.includes(slug)) {
      setSelectedSubject(slug);
      setNewSubjectInput('');
      setShowAddSubjectBar(false);
      onToast(`${getCourseSubjectLabel(slug)} is already in this batch.`);
      return;
    }
    if (subjects.length >= 20) {
      onToast('A batch can have up to 20 subjects.', 'error');
      return;
    }
    const next = [...subjects, slug];
    setSavingSubjects(true);
    try {
      await adminUpdateCourseSubjects(selectedCourse.id, next, selectedCourse.title);
      setSubjects(next);
      setSelectedSubject(slug);
      setNewSubjectInput('');
      setShowAddSubjectBar(false);
      onToast(`Added subject "${getCourseSubjectLabel(slug)}"`);
      await onRefreshCourses?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add subject.', 'error');
    } finally {
      setSavingSubjects(false);
    }
  };

  const handleDeleteSubject = (sub: string) => {
    if (!selectedCourse) return;
    const chCount = chapters.filter(c => c.subject === sub).length;
    const label = getCourseSubjectLabel(sub);
    const warning =
      chCount > 0
        ? ` This subject has ${chCount} ${chCount === 1 ? 'chapter' : 'chapters'}. Removing it hides it from the batch subject list (chapters stay saved in Firestore if you re-add "${label}" later).`
        : '';
    onConfirm({
      title: `Remove "${label}" subject`,
      message: `Remove "${label}" from "${selectedCourse.title}"?${warning}`,
      confirmLabel: 'Remove subject',
      onConfirm: async () => {
        const next = subjects.filter(s => s !== sub);
        setSavingSubjects(true);
        try {
          await adminUpdateCourseSubjects(selectedCourse.id, next, selectedCourse.title);
          setSubjects(next);
          if (selectedSubject === sub) {
            setSelectedSubject(next[0] || '');
          }
          onToast(`Removed subject "${label}"`);
          await onRefreshCourses?.();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to remove subject.', 'error');
        } finally {
          setSavingSubjects(false);
        }
      },
    });
  };

  const openNewChapter = () => {
    if (!selectedSubject) {
      setShowAddSubjectBar(true);
      onToast('Add a subject first before creating chapters.', 'error');
      return;
    }
    setEditingChapter(null);
    setChapterForm({
      title: '',
      orderIndex: subjectChapters.length + 1,
      summary: '',
      isPublished: true,
      isFreePreview: false,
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
      isFreePreview: Boolean(ch.isFreePreview),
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
          isFreePreview: chapterForm.isFreePreview,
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
      message: `Remove "${ch.title}" from ${getCourseSubjectLabel(ch.subject)}? Any lectures, notes, questions, or resources inside this chapter should also be removed if no longer needed.`,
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
      imageUrl: '',
      durationLabel: '',
      resourceKind: 'pdf',
      optA: '',
      optB: '',
      optC: '',
      optD: '',
      correctAnswerText: 'a',
      marks: 4,
      negativeMarks: 1,
      isLive: false,
      liveStatus: 'scheduled',
      broadcastMode: 'native',
      scheduledAt: '',
      teacherName: auth.currentUser?.displayName || '',
      recordingUrl: '',
      isPublished: true,
      isFreePreview: false,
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
      imageUrl: item.imageUrl || '',
      durationLabel: item.durationLabel || '',
      resourceKind: item.resourceKind || 'pdf',
      optA: getOpt('a'),
      optB: getOpt('b'),
      optC: getOpt('c'),
      optD: getOpt('d'),
      correctAnswerText: item.correctAnswerText || 'a',
      marks: item.marks ?? 4,
      negativeMarks: item.negativeMarks ?? 1,
      isLive: Boolean(item.isLive),
      liveStatus: item.liveStatus || 'scheduled',
      broadcastMode: item.broadcastMode || (item.url ? 'external' : 'native'),
      scheduledAt: item.scheduledAt || '',
      teacherName: item.teacherName || '',
      recordingUrl: item.recordingUrl || '',
      isPublished: item.isPublished,
      isFreePreview: Boolean(item.isFreePreview),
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
          durationLabel: activeItemTab === 'lecture' ? itemForm.durationLabel : undefined,
          resourceKind: activeItemTab === 'resource' ? itemForm.resourceKind : undefined,
          options,
          correctAnswerText: activeItemTab === 'question' ? itemForm.correctAnswerText : undefined,
          marks: activeItemTab === 'question' ? Number(itemForm.marks) : undefined,
          negativeMarks: activeItemTab === 'question' ? Number(itemForm.negativeMarks) : undefined,
          isLive: activeItemTab === 'lecture' ? itemForm.isLive : undefined,
          liveStatus: activeItemTab === 'lecture' && itemForm.isLive ? itemForm.liveStatus : undefined,
          broadcastMode: activeItemTab === 'lecture' && itemForm.isLive ? itemForm.broadcastMode : undefined,
          scheduledAt: activeItemTab === 'lecture' && itemForm.isLive ? itemForm.scheduledAt : undefined,
          teacherName: activeItemTab === 'lecture' ? itemForm.teacherName : undefined,
          recordingUrl: activeItemTab === 'lecture' && itemForm.isLive ? itemForm.recordingUrl : undefined,
          url: activeItemTab === 'lecture' && itemForm.isLive && itemForm.broadcastMode === 'native' ? '' : itemForm.url,
          imageUrl: activeItemTab === 'question' ? itemForm.imageUrl : undefined,
          isPublished: itemForm.isPublished,
          isFreePreview: itemForm.isFreePreview,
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

  const handleToggleChapterPreview = async (ch: CourseChapter) => {
    const next = !ch.isFreePreview;
    setTogglingPreviewId(`ch_${ch.id}`);
    try {
      await adminToggleChapterFreePreview(selectedCourseId, ch.id, next, ch.title);
      setChapters(prev => prev.map(row => (row.id === ch.id ? { ...row, isFreePreview: next } : row)));
      onToast(next ? `"${ch.title}" marked as Free Preview` : `"${ch.title}" locked for paid students only`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to toggle preview.', 'error');
    } finally {
      setTogglingPreviewId(null);
    }
  };

  const handleToggleItemPreview = async (item: CourseItem) => {
    const next = !item.isFreePreview;
    setTogglingPreviewId(`it_${item.id}`);
    try {
      await adminToggleItemFreePreview(selectedCourseId, item.id, next, item.title);
      setItems(prev => prev.map(row => (row.id === item.id ? { ...row, isFreePreview: next } : row)));
      onToast(next ? `"${item.title}" unlocked as Free Preview` : `"${item.title}" locked for buyers only`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to toggle preview.', 'error');
    } finally {
      setTogglingPreviewId(null);
    }
  };

  const handleToggleLiveStatus = async (item: CourseItem, next: LiveLectureStatus) => {
    if (next === 'ended' && !canEndLiveClasses) {
      onToast('Only Admin or roles with "End live classes" permission can close a class.', 'error');
      return;
    }
    setTogglingLiveId(item.id);
    try {
      await adminSetLectureLiveStatus(selectedCourseId, item.id, next, item.title);
      onToast(next === 'live' ? `"${item.title}" is now LIVE` : `Ended live class "${item.title}"`);
      await loadCourseContent(selectedCourseId);
      if (previewLecture?.id === item.id) {
        setPreviewLecture(prev => (prev ? { ...prev, isLive: true, liveStatus: next } : null));
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update live status.', 'error');
    } finally {
      setTogglingLiveId(null);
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
                  {c.title} ({formatCourseExamsLabel(c)})
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs text-slate-500 tabular-nums">
            <span className="font-semibold text-slate-800">{subjects.length}</span> subjects ·{' '}
            <span className="font-semibold text-slate-800">{chapters.length}</span> chapters ·{' '}
            <span className="font-semibold text-slate-800">{items.length}</span> content items
          </div>
        </div>

        {/* Mode Switcher: Subjects & Chapters vs Custom Sections */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setManagerView('subjects')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              managerView === 'subjects'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Subjects &amp; Chapters
          </button>
          <button
            type="button"
            onClick={() => setManagerView('sections')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              managerView === 'sections'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderPlus className="w-3.5 h-3.5" />
            Custom Sections
          </button>
        </div>

        {managerView === 'subjects' && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {subjects.map(sub => {
              const count = chapters.filter(c => c.subject === sub).length;
              const active = selectedSubject === sub;
              const label = getCourseSubjectLabel(sub);
              return (
                <div
                  key={sub}
                  className={`inline-flex items-center rounded-lg border transition-colors shrink-0 ${
                    active
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSubject(sub)}
                    className="pl-3 pr-1.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    {label}{' '}
                    <span className={active ? 'text-slate-300' : 'text-slate-400'}>({count})</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingSubjects}
                    onClick={() => handleDeleteSubject(sub)}
                    title={`Remove ${label}`}
                    aria-label={`Remove ${label}`}
                    className={`pr-2 pl-1 py-2 rounded-r-lg cursor-pointer transition-colors disabled:opacity-50 ${
                      active
                        ? 'text-slate-300 hover:text-rose-300'
                        : 'text-slate-400 hover:text-rose-600'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => setShowAddSubjectBar(prev => !prev)}
              className="px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap border border-dashed border-emerald-400 text-emerald-700 bg-emerald-50/70 hover:bg-emerald-100 inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Subject
            </button>
          </div>

          {showAddSubjectBar && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
              <form
                onSubmit={e => {
                  e.preventDefault();
                  handleAddSubject(newSubjectInput);
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  maxLength={50}
                  value={newSubjectInput}
                  onChange={e => setNewSubjectInput(e.target.value)}
                  placeholder="Type subject name (e.g. Hindi, Botany, Computer Science)"
                  className="flex-1 h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingSubjects || !newSubjectInput.trim()}
                    className="h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    {savingSubjects ? 'Saving...' : 'Save Subject'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddSubjectBar(false);
                      setNewSubjectInput('');
                    }}
                    className="h-9 px-3 border border-slate-200 bg-white text-slate-600 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 font-medium mr-1">Quick add:</span>
                {QUICK_SUBJECT_SUGGESTIONS.filter(label => !subjects.includes(toCourseSubjectId(label)))
                  .slice(0, 8)
                  .map(label => (
                    <button
                      key={label}
                      type="button"
                      disabled={savingSubjects}
                      onClick={() => handleAddSubject(label)}
                      className="px-2 py-1 bg-white border border-slate-200 hover:border-emerald-400 hover:text-emerald-700 rounded-md text-[11px] font-medium text-slate-700 cursor-pointer disabled:opacity-50"
                    >
                      + {label}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
        )}
      </div>

      {managerView === 'sections' && selectedCourse ? (
        <CourseSectionsPanel
          course={selectedCourse}
          onToast={onToast}
          onConfirm={onConfirm}
        />
      ) : (
      <>
      {/* Main Split: Chapters (Left) | Chapter Content (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Chapters List */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 truncate">
                {selectedSubject ? `${getCourseSubjectLabel(selectedSubject)} Chapters` : 'Chapters'}
              </h3>
              <p className="text-[11px] text-slate-500">Shown inside Subject &amp; Resource folders</p>
            </div>
            <button
              type="button"
              disabled={!selectedSubject}
              onClick={openNewChapter}
              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>

          {!selectedSubject ? (
            <div className="p-6 text-center space-y-2.5">
              <BookOpen className="w-6 h-6 text-slate-300 mx-auto" />
              <p className="text-xs font-medium text-slate-700">No subjects in this batch</p>
              <p className="text-[11px] text-slate-500">
                Add your first subject above to start organizing chapters, lectures, and notes.
              </p>
              <button
                type="button"
                onClick={() => setShowAddSubjectBar(true)}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add First Subject
              </button>
            </div>
          ) : loading ? (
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
                Add your first {getCourseSubjectLabel(selectedSubject)} chapter to organize lectures, notes, questions, and resource files.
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
                      <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5 tabular-nums">
                        <span>{itemCount} items</span>
                        <span>·</span>
                        <span className={ch.isPublished ? 'text-emerald-700' : 'text-amber-700'}>
                          {ch.isPublished ? 'Published' : 'Draft'}
                        </span>
                        {ch.isFreePreview && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">
                            <Eye className="w-2.5 h-2.5" />
                            Preview
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={togglingPreviewId === `ch_${ch.id}`}
                        onClick={() => handleToggleChapterPreview(ch)}
                        className={`p-1.5 rounded-md cursor-pointer disabled:opacity-50 ${
                          ch.isFreePreview
                            ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                            : 'text-slate-400 hover:text-emerald-700 hover:bg-slate-100'
                        }`}
                        title={ch.isFreePreview ? 'Visible before purchase (click to lock)' : 'Locked before purchase (click to allow Free Preview)'}
                      >
                        {ch.isFreePreview ? <Eye className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      </button>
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
                    {getCourseSubjectLabel(selectedChapter.subject)} · Chapter {selectedChapter.orderIndex}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 truncate">{selectedChapter.title}</h3>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activeItemTab === 'question' && (
                    <button
                      type="button"
                      onClick={() => {
                        setBulkQText('');
                        setBulkQFreePreview(Boolean(selectedChapter.isFreePreview));
                        setShowBulkQModal(true);
                      }}
                      className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Bulk Upload
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openNewItem}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add {activeItemTab === 'lecture' ? 'Lecture' : activeItemTab === 'note' ? 'Note' : activeItemTab === 'question' ? 'Question' : 'Resource'}
                  </button>
                </div>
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
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono text-slate-400">#{item.orderIndex}</span>
                          <span className="font-semibold text-slate-900 truncate">{item.title}</span>
                          {!item.isPublished && (
                            <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                              Draft
                            </span>
                          )}
                          {item.isFreePreview ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                              <Eye className="w-2.5 h-2.5" />
                              Free Preview
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                              <Lock className="w-2.5 h-2.5" />
                              Paid Only
                            </span>
                          )}
                        </div>

                        {item.itemType === 'lecture' && (
                          <div className="space-y-1.5">
                            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                              {item.isLive && item.liveStatus === 'live' && (
                                <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-pulse" />
                                  Live Now
                                </span>
                              )}
                              {item.isLive && item.liveStatus === 'scheduled' && (
                                <span className="font-semibold text-amber-700">
                                  Scheduled{item.scheduledAt ? ` · ${formatScheduledDate(item.scheduledAt)}` : ''}
                                </span>
                              )}
                              {item.isLive && item.liveStatus === 'ended' && (
                                <span className="font-medium text-slate-600">
                                  Ended{item.recordingUrl ? ' · Replay ready' : ''}
                                </span>
                              )}
                              {item.teacherName && <span>· {item.teacherName}</span>}
                              {item.durationLabel && <span>· {item.durationLabel}</span>}
                              {item.url && (
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-emerald-700 hover:underline truncate max-w-xs"
                                >
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                  Stream / Video link
                                </a>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <button
                                type="button"
                                onClick={() => setPreviewLecture(item)}
                                className={`px-2.5 py-1 text-white rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                  item.isLive && item.liveStatus !== 'live' && !(item.broadcastMode === 'external' && item.url)
                                    ? 'bg-rose-600 hover:bg-rose-700'
                                    : 'bg-slate-900 hover:bg-emerald-600'
                                }`}
                              >
                                {item.isLive && !(item.broadcastMode === 'external' && item.url) ? (
                                  <Radio className="w-3 h-3" />
                                ) : (
                                  <Play className="w-3 h-3 fill-current" />
                                )}
                                {item.isLive
                                  ? item.broadcastMode === 'external' && item.url
                                    ? item.liveStatus === 'live'
                                      ? 'Host / Join Live'
                                      : 'Open Player'
                                    : item.liveStatus === 'live'
                                    ? 'Resume Live Studio'
                                    : 'Go Live in Studio'
                                  : 'Open Player'}
                              </button>
                              {item.isLive && item.liveStatus !== 'live' && item.broadcastMode === 'external' && item.url && (
                                <button
                                  type="button"
                                  disabled={togglingLiveId === item.id}
                                  onClick={() => handleToggleLiveStatus(item, 'live')}
                                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Radio className="w-3 h-3" />
                                  Go Live
                                </button>
                              )}
                              {item.isLive && item.liveStatus === 'live' && (
                                canEndLiveClasses ? (
                                  <button
                                    type="button"
                                    disabled={togglingLiveId === item.id}
                                    onClick={() => handleToggleLiveStatus(item, 'ended')}
                                    className="px-2.5 py-1 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 border border-slate-200 disabled:opacity-60 text-slate-700 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Square className="w-2.5 h-2.5 fill-current" />
                                    End Live
                                  </button>
                                ) : (
                                  <span
                                    className="px-2 py-1 bg-slate-100 border border-slate-200 text-slate-500 rounded-md text-[10px] font-medium inline-flex items-center gap-1"
                                    title="Only Admin or roles with End Live permission can close this class"
                                  >
                                    <Lock className="w-2.5 h-2.5" />
                                    Admin only to end
                                  </span>
                                )
                              )}
                            </div>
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
                            {item.imageUrl && (
                              <span className="inline-flex items-center gap-0.5 text-emerald-700 font-semibold">
                                · <ImageIcon className="w-3 h-3" /> Image
                              </span>
                            )}
                            {item.url && (
                              <span className="inline-flex items-center gap-0.5 text-indigo-700 font-semibold">
                                · <Video className="w-3 h-3" /> Video
                              </span>
                            )}
                          </div>
                        )}

                        {item.body && (
                          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">{item.body}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={togglingPreviewId === `it_${item.id}`}
                          onClick={() => handleToggleItemPreview(item)}
                          className={`px-2 py-1 rounded-md text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 border ${
                            item.isFreePreview
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-white border-slate-200 text-slate-600 hover:text-emerald-700 hover:border-emerald-300'
                          }`}
                          title={item.isFreePreview ? 'Click to lock behind purchase' : 'Click to allow Free Preview before purchase'}
                        >
                          {item.isFreePreview ? <Eye className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                          <span className="hidden sm:inline">{item.isFreePreview ? 'Preview' : 'Locked'}</span>
                        </button>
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
                {editingChapter ? 'Edit chapter' : `Add ${getCourseSubjectLabel(selectedSubject)} chapter`}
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

              <div className="space-y-2.5">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chapterForm.isPublished}
                    onChange={e => setChapterForm({ ...chapterForm, isPublished: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  Published (visible to students)
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chapterForm.isFreePreview}
                    onChange={e => setChapterForm({ ...chapterForm, isFreePreview: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 mt-0.5 shrink-0"
                  />
                  <span>
                    <span className="font-semibold text-emerald-900 block">
                      Mark as Free Preview Chapter
                    </span>
                    <span className="text-[11px] text-emerald-700">
                      Allows students to see this chapter badge before purchase (individual items still need Free Preview enabled to unlock).
                    </span>
                  </span>
                </label>
              </div>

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

              {activeItemTab === 'lecture' && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={itemForm.isLive}
                        disabled={!canEndLiveClasses && Boolean(editingItem?.isLive && editingItem?.liveStatus !== 'ended')}
                        onChange={e => setItemForm({ ...itemForm, isLive: e.target.checked })}
                        className="w-4 h-4 rounded text-rose-600 disabled:opacity-50"
                      />
                      <Radio className="w-3.5 h-3.5 text-rose-600" />
                      <span>Schedule / Host as Live Broadcast</span>
                    </label>
                  </div>

                  {itemForm.isLive && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setItemForm(prev => ({ ...prev, broadcastMode: 'native', url: '' }))}
                        className={`px-3 py-2 rounded-lg border text-left text-[11px] cursor-pointer ${
                          itemForm.broadcastMode === 'native'
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <div className="font-bold">Own Live Studio</div>
                        <div className={itemForm.broadcastMode === 'native' ? 'text-slate-300' : 'text-slate-500'}>
                          Camera, Screen &amp; Board
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setItemForm(prev => ({ ...prev, broadcastMode: 'external' }))}
                        className={`px-3 py-2 rounded-lg border text-left text-[11px] cursor-pointer ${
                          itemForm.broadcastMode === 'external'
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <div className="font-bold">External Stream</div>
                        <div className={itemForm.broadcastMode === 'external' ? 'text-slate-300' : 'text-slate-500'}>
                          YouTube Live / MP4
                        </div>
                      </button>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Teacher / Faculty name (optional)</label>
                    <input
                      type="text"
                      maxLength={100}
                      value={itemForm.teacherName}
                      onChange={e => setItemForm({ ...itemForm, teacherName: e.target.value })}
                      placeholder="e.g. Niraj Sir"
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  {itemForm.isLive && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Live status</label>
                          <select
                            value={itemForm.liveStatus}
                            onChange={e => setItemForm({ ...itemForm, liveStatus: e.target.value as LiveLectureStatus })}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                          >
                            <option value="scheduled">Scheduled (Upcoming)</option>
                            <option value="live">Live Now</option>
                            <option
                              value="ended"
                              disabled={!canEndLiveClasses && editingItem?.liveStatus !== 'ended'}
                            >
                              Ended{!canEndLiveClasses && editingItem?.liveStatus !== 'ended' ? ' (Admin only)' : ''}
                            </option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Scheduled date &amp; time</label>
                          <input
                            type="datetime-local"
                            value={itemForm.scheduledAt}
                            onChange={e => setItemForm({ ...itemForm, scheduledAt: e.target.value })}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Recording / Replay URL (optional, shown after class ends)</label>
                        <input
                          type="url"
                          maxLength={600}
                          value={itemForm.recordingUrl}
                          onChange={e => setItemForm({ ...itemForm, recordingUrl: e.target.value })}
                          placeholder="https://youtube.com/watch?v=..."
                          className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </>
                  )}
                </div>
              )}

              {!(activeItemTab === 'lecture' && itemForm.isLive && itemForm.broadcastMode === 'native') && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {activeItemTab === 'lecture'
                      ? itemForm.isLive
                        ? 'External Live Stream URL (YouTube Live or direct MP4/WebM)'
                        : 'Video URL (YouTube, Vimeo, or direct MP4)'
                      : activeItemTab === 'note'
                      ? 'PDF / External Link (optional)'
                      : activeItemTab === 'question'
                      ? 'Video Solution URL (optional — YouTube, Vimeo, Drive, MP4)'
                      : 'Resource URL (Google Drive PDF, link, etc.)'}
                  </label>
                  <input
                    type="url"
                    maxLength={600}
                    value={itemForm.url}
                    onChange={e => setItemForm({ ...itemForm, url: e.target.value })}
                    placeholder={
                      activeItemTab === 'question'
                        ? 'https://youtu.be/... (shown in Quiz Mode & Practice PDF)'
                        : 'https://...'
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              {activeItemTab === 'question' && (
                <>
                  <QuestionImagePicker
                    value={itemForm.imageUrl}
                    onChange={next => setItemForm(prev => ({ ...prev, imageUrl: next }))}
                    compact
                  />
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

              <div className="space-y-2.5">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={itemForm.isPublished}
                    onChange={e => setItemForm({ ...itemForm, isPublished: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  Published (visible to students)
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={itemForm.isFreePreview}
                    onChange={e => setItemForm({ ...itemForm, isFreePreview: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 mt-0.5 shrink-0"
                  />
                  <span>
                    <span className="font-semibold text-emerald-900 block">
                      Free Preview (visible before buying course)
                    </span>
                    <span className="text-[11px] text-emerald-700">
                      When off, this item is strictly locked and inaccessible until the student buys the batch.
                    </span>
                  </span>
                </label>
              </div>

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
      {previewLecture && selectedChapter && (
        <LecturePlayerModal
          courseId={selectedCourseId}
          chapterTitle={selectedChapter.title}
          lecture={items.find(i => i.id === previewLecture.id) || previewLecture}
          playlist={items.filter(i => i.chapterId === previewLecture.chapterId && i.itemType === 'lecture')}
          chapterNotes={items.filter(i => i.chapterId === previewLecture.chapterId && i.itemType === 'note')}
          isAdmin={true}
          canEndLiveClasses={canEndLiveClasses}
          viewerName={auth.currentUser?.displayName || previewLecture.teacherName || 'Teacher'}
          watchedIds={[]}
          onToggleWatched={() => {}}
          onSelectLecture={lec => setPreviewLecture(lec)}
          onClose={() => setPreviewLecture(null)}
          onStatusChanged={() => {
            loadCourseContent(selectedCourseId);
          }}
        />
      )}
      {showBulkQModal && selectedChapter && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 truncate">
                  Bulk Upload Practice Qs · {selectedChapter.title}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Students get both Quiz Mode and Auto 2-Column Watermarked PDF with Answer Key &amp; QR Video Solutions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkQModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setBulkQMode('pipe')}
                    className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                      bulkQMode === 'pipe'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    Pipe Lines
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkQMode('json')}
                    className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                      bulkQMode === 'json'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    JSON Array
                  </button>
                </div>
                {bulkQParsed.items.length > 0 && (
                  <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                    Ready: {bulkQParsed.items.length} Qs
                    {bulkQParsed.items.some(i => i.videoSolutionUrl)
                      ? ` · ${bulkQParsed.items.filter(i => i.videoSolutionUrl).length} video links`
                      : ''}
                  </span>
                )}
              </div>

              <p className="text-[11px] text-slate-500 font-mono leading-relaxed">
                {bulkQMode === 'pipe'
                  ? 'question | optA | optB | optC | optD | correct(a/b/c/d) | explanation | videoUrl(optional) | imageUrl(optional)'
                  : '[{"questionText":"...","options":["A","B","C","D"],"correctAnswerText":"a","explanation":"...","videoSolutionUrl":"https://...","imageUrl":"https://..."}]'}
              </p>

              <textarea
                rows={8}
                value={bulkQText}
                onChange={e => setBulkQText(e.target.value)}
                placeholder={
                  bulkQMode === 'pipe'
                    ? 'SI unit of work is?|Newton|Joule|Watt|Pascal|b|Work = Force x displacement (N.m = Joule).|https://youtu.be/example'
                    : '[{"questionText":"SI unit of work is?","options":["Newton","Joule","Watt","Pascal"],"correctAnswerText":"b","explanation":"Work is measured in Joules."}]'
                }
                className="w-full p-3 border border-slate-200 rounded-lg font-mono text-[11px] focus:outline-none focus:border-emerald-500"
              />

              {bulkQParsed.error && (
                <p className="text-[11px] font-semibold text-rose-600">{bulkQParsed.error}</p>
              )}

              <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkQFreePreview}
                  onChange={e => setBulkQFreePreview(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600"
                />
                Mark uploaded questions as Free Preview (visible before buying batch)
              </label>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkQModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={uploadingBulkQ || bulkQParsed.items.length === 0}
                  onClick={handleBulkUploadChapterQs}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {uploadingBulkQ ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  {uploadingBulkQ
                    ? 'Uploading...'
                    : `Upload ${bulkQParsed.items.length || ''} Questions`.trim()}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};
