import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  BatchNotice,
  CourseChapter,
  CourseItem,
  CourseSection,
  CourseSectionFolder,
  CourseSectionItem,
  ManagedCourse,
  PyqQuestion,
} from '../../types';
import {
  fetchBatchNotices,
  fetchCourseChapters,
  isSafeHttpUrl,
  subscribeCourseItems,
} from '../../firebase/adminService';
import {
  fetchCourseSectionFolders,
  fetchCourseSectionItems,
  fetchCourseSections,
  fetchDppSheetQuestions,
} from '../../firebase/courseSectionService';
import {
  getCourseSectionIcon,
  getCourseSectionTint,
} from '../../utils/courseSections';
import { VideoSolutionPlayer } from '../common/VideoSolutionPlayer';
import { QuestionPdfModal } from '../common/QuestionPdfModal';
import { QuestionPdfOptions } from '../../utils/questionPdfGenerator';
import {
  formatCourseExamsLabel,
  getCourseExamIds,
  getCourseSubjectLabel,
  getCourseSubjects,
} from '../../utils/courseMeta';
import { getBannerPreset, isSafeImageBannerUrl } from '../../utils/banners';
import { BannerImage } from '../common/BannerImage';
import { buildQuestionCode, getBatchDisplayCode } from '../../utils/identifiers';
import { getRoleDefinition } from '../../utils/rbac';
import { formatScheduledDate, getSafeVideoEmbed } from '../../utils/lectureVideo';
import { LecturePlayerModal } from '../course/LecturePlayerModal';
import { CheckoutConfirmPayload, CourseCheckoutModal } from '../course/CourseCheckoutModal';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Folder,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  Layers,
  Loader2,
  Lock,
  Play,
  Radio,
  RotateCcw,
  Users,
  Video,
  XCircle,
  Zap,
} from 'lucide-react';

type CourseSectionId = 'subjects' | 'tests' | 'resources' | 'notices' | `custom:${string}`;
type ChapterContentTab = 'lecture' | 'note' | 'question';

const COURSE_TYPE_LABEL: Record<ManagedCourse['courseType'], string> = {
  'test-series': 'Test Series',
  'full-course': 'Full Course',
  'crash-course': 'Crash Course',
  revision: 'Revision Pack',
  other: 'Program',
};

const WATCHED_STORAGE_KEY = 'prepvault_watched_lectures';

function readWatchedLectureIds(): string[] {
  try {
    const raw = localStorage.getItem(WATCHED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const CourseDetailScreen: React.FC = () => {
  const {
    activeCourseId,
    courses,
    enrollments,
    tests,
    announcements,
    setCurrentScreen,
    setActiveTab,
    startTest,
    results,
    attempts,
    isAdmin,
    adminScope,
    currentUser,
    enrollInCourse,
    startPyqPracticeSession,
  } = useApp();
  const canEndLiveClasses = isAdmin
    ? getRoleDefinition(adminScope.role, adminScope.customRole).canEndLiveClasses
    : false;

  const [selectedSection, setSelectedSection] = useState<CourseSectionId | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<CourseChapter | null>(null);
  const [chapterTab, setChapterTab] = useState<ChapterContentTab>('lecture');
  const [activePlayerLectureId, setActivePlayerLectureId] = useState<string | null>(null);
  const [watchedLectureIds, setWatchedLectureIds] = useState<string[]>(() => readWatchedLectureIds());
  const [showCheckout, setShowCheckout] = useState(false);
  const [enrolling, setEnrolling] = useState(false);

  // Interactive chapter practice state
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [checkedQuestions, setCheckedQuestions] = useState<Record<string, boolean>>({});
  const [dppPdfPayload, setDppPdfPayload] = useState<QuestionPdfOptions | null>(null);

  // Firestore course content state
  const [chapters, setChapters] = useState<CourseChapter[]>([]);
  const [items, setItems] = useState<CourseItem[]>([]);
  const [customSections, setCustomSections] = useState<CourseSection[]>([]);
  const [customSectionFolders, setCustomSectionFolders] = useState<CourseSectionFolder[]>([]);
  const [customSectionItems, setCustomSectionItems] = useState<CourseSectionItem[]>([]);
  const [activeCustomFolderId, setActiveCustomFolderId] = useState('');
  const [loadingDppItemId, setLoadingDppItemId] = useState<string | null>(null);
  const [dppItemError, setDppItemError] = useState<Record<string, string>>({});
  const [batchNotices, setBatchNotices] = useState<BatchNotice[]>([]);
  const [loadingContent, setLoadingContent] = useState(false);

  const course = courses.find(c => c.id === activeCourseId);
  const isEnrolled = course
    ? enrollments.some(e => e.courseId === course.id && e.status !== 'revoked' && e.status !== 'pending')
    : false;
  const isPending = course
    ? enrollments.some(e => e.courseId === course.id && e.status === 'pending')
    : false;
  const isCourseFree = course ? course.isFree || course.price <= 0 : false;
  const hasFullAccess = isEnrolled || isAdmin || isCourseFree;

  useEffect(() => {
    let cancelled = false;
    if (!course?.id) {
      setChapters([]);
      setItems([]);
      setCustomSections([]);
      setCustomSectionFolders([]);
      setCustomSectionItems([]);
      setLoadingContent(false);
      return;
    }

    setLoadingContent(true);
    fetchCourseChapters(course.id)
      .then(ch => {
        if (!cancelled) setChapters(ch);
      })
      .catch(() => {
        if (!cancelled) setChapters([]);
      });

    fetchCourseSections(course.id)
      .then(secList => {
        if (!cancelled) setCustomSections(secList);
      })
      .catch(() => {
        if (!cancelled) setCustomSections([]);
      });

    fetchCourseSectionFolders(course.id)
      .then(fldList => {
        if (!cancelled) setCustomSectionFolders(fldList);
      })
      .catch(() => {
        if (!cancelled) setCustomSectionFolders([]);
      });

    fetchCourseSectionItems(course.id, hasFullAccess ? undefined : { previewOnly: true })
      .then(list => {
        if (!cancelled) setCustomSectionItems(list);
      })
      .catch(() => {
        if (!cancelled) setCustomSectionItems([]);
      });

    if (isEnrolled || isAdmin) {
      fetchBatchNotices(course.id, 30)
        .then(list => {
          if (!cancelled) setBatchNotices(list.filter(n => n.isActive || isAdmin));
        })
        .catch(() => {
          if (!cancelled) setBatchNotices([]);
        });
    } else {
      setBatchNotices([]);
    }

    // Strict server-side & client-side gating: unpurchased users on paid courses
    // only subscribe to explicitly marked Free Preview items.
    const unsubscribe = subscribeCourseItems(
      course.id,
      liveItems => {
        if (!cancelled) {
          setItems(liveItems);
          setLoadingContent(false);
        }
      },
      300,
      hasFullAccess ? undefined : { previewOnly: true }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [course?.id, isEnrolled, isAdmin, hasFullAccess]);

  // Reset nested selection when switching course
  useEffect(() => {
    setSelectedSection(null);
    setSelectedSubject(null);
    setSelectedChapter(null);
    setActiveCustomFolderId('');
    setActivePlayerLectureId(null);
    setSelectedAnswers({});
    setCheckedQuestions({});
  }, [activeCourseId]);

  const toggleWatchedLecture = (lectureId: string) => {
    setWatchedLectureIds(prev => {
      const next = prev.includes(lectureId) ? prev.filter(id => id !== lectureId) : [...prev, lectureId];
      try {
        localStorage.setItem(WATCHED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const examsLabel = useMemo(() => (course ? formatCourseExamsLabel(course) : ''), [course]);

  const linkedTests = useMemo(() => {
    if (!course) return [];
    return tests.filter(t => t.courseId === course.id);
  }, [course, tests]);

  const courseSubjects = useMemo(() => {
    if (!course) return [];
    const merged = getCourseSubjects(course, chapters);
    return merged.map(sub => {
      const subChapters = chapters.filter(c => c.subject === sub);
      const subResources = items.filter(
        i => i.subject === sub && (i.itemType === 'resource' || (i.itemType === 'note' && isSafeHttpUrl(i.url)))
      );
      return {
        subject: sub,
        label: getCourseSubjectLabel(sub),
        chapters: subChapters,
        resourceCount: subResources.length,
      };
    });
  }, [course, chapters, items]);

  const courseNotices = useMemo(() => {
    if (!course) return [];
    const targetExams = getCourseExamIds(course);
    return announcements.filter(
      a => a.isActive && (a.targetExam === 'all' || targetExams.includes(a.targetExam))
    );
  }, [course, announcements]);

  const totalResourcesCount = useMemo(
    () => items.filter(i => i.itemType === 'resource' || (i.itemType === 'note' && isSafeHttpUrl(i.url))).length,
    [items]
  );

  const activeSubjectChapters = useMemo(() => {
    if (!selectedSubject) return [];
    return chapters.filter(c => c.subject === selectedSubject);
  }, [chapters, selectedSubject]);

  const chapterLectures = useMemo(
    () => (selectedChapter ? items.filter(i => i.chapterId === selectedChapter.id && i.itemType === 'lecture') : []),
    [items, selectedChapter]
  );

  const chapterNotes = useMemo(
    () => (selectedChapter ? items.filter(i => i.chapterId === selectedChapter.id && i.itemType === 'note') : []),
    [items, selectedChapter]
  );

  const chapterQuestions = useMemo(
    () => (selectedChapter ? items.filter(i => i.chapterId === selectedChapter.id && i.itemType === 'question') : []),
    [items, selectedChapter]
  );

  // Convert batch chapter questions/DPPs to PyqQuestion format so both Quiz Mode & watermarked Practice Mode PDF share identical IDs & solutions
  const chapterDppQuestions = useMemo<PyqQuestion[]>(() => {
    if (!course || !selectedChapter) return [];
    const examId = course.examId || 'other';
    const currentYear = new Date().getFullYear();
    return chapterQuestions.map((q, idx) => {
      const orderNum = typeof q.orderIndex === 'number' && q.orderIndex >= 1 ? Math.round(q.orderIndex) : idx + 1;
      const subjectName = q.subject || selectedChapter.subject || 'General';
      const hasMcqOptions = Boolean(q.options && q.options.length >= 2);
      return {
        id: q.id,
        questionCode: buildQuestionCode(examId, subjectName, course.classLevel || 'All', orderNum),
        setKind: 'dpp',
        classLevel: course.classLevel || 'All',
        questionOrder: orderNum,
        examId,
        subject: subjectName,
        chapter: selectedChapter.title,
        year: currentYear,
        shift: course.title,
        questionText: q.title,
        questionType: hasMcqOptions ? 'single' : 'numerical',
        options: hasMcqOptions ? q.options : [],
        correctAnswerText: (q.correctAnswerText || 'a').trim(),
        explanation: (q.body || '').trim(),
        videoSolutionUrl: (q.url || '').trim() || undefined,
        difficulty: 'Moderate',
        isActive: true,
        createdBy: 'batch',
      };
    });
  }, [chapterQuestions, course, selectedChapter]);

  const chapterResourceFiles = useMemo(
    () =>
      selectedChapter
        ? items.filter(
            i =>
              i.chapterId === selectedChapter.id &&
              (i.itemType === 'resource' || (i.itemType === 'note' && isSafeHttpUrl(i.url)))
          )
        : [],
    [items, selectedChapter]
  );

  const practiceStats = useMemo(() => {
    let checked = 0;
    let correct = 0;
    chapterQuestions.forEach(q => {
      if (checkedQuestions[q.id]) {
        checked += 1;
        if ((selectedAnswers[q.id] || '').toLowerCase() === (q.correctAnswerText || 'a').toLowerCase()) {
          correct += 1;
        }
      }
    });
    return { checked, correct, total: chapterQuestions.length };
  }, [chapterQuestions, checkedQuestions, selectedAnswers]);

  const liveAndUpcomingLectures = useMemo(() => {
    return items
      .filter(i => i.itemType === 'lecture' && i.isLive && i.liveStatus !== 'ended')
      .sort((a, b) => {
        const aLive = a.liveStatus === 'live' ? 0 : 1;
        const bLive = b.liveStatus === 'live' ? 0 : 1;
        if (aLive !== bLive) return aLive - bLive;
        const aTime = a.scheduledAt ? new Date(a.scheduledAt).getTime() : Number.MAX_SAFE_INTEGER;
        const bTime = b.scheduledAt ? new Date(b.scheduledAt).getTime() : Number.MAX_SAFE_INTEGER;
        return aTime - bTime;
      });
  }, [items]);

  const activePlayerLecture = useMemo(
    () => (activePlayerLectureId ? items.find(i => i.id === activePlayerLectureId) || null : null),
    [items, activePlayerLectureId]
  );

  const activePlayerChapter = useMemo(
    () =>
      activePlayerLecture
        ? chapters.find(c => c.id === activePlayerLecture.chapterId) || null
        : null,
    [chapters, activePlayerLecture]
  );

  const activePlayerPlaylist = useMemo(() => {
    if (!activePlayerLecture) return [];
    return items.filter(
      i => i.chapterId === activePlayerLecture.chapterId && i.itemType === 'lecture'
    );
  }, [items, activePlayerLecture]);

  const activePlayerNotes = useMemo(() => {
    if (!activePlayerLecture) return [];
    return items.filter(
      i => i.chapterId === activePlayerLecture.chapterId && i.itemType === 'note'
    );
  }, [items, activePlayerLecture]);

  const goBackToCourses = () => {
    setCurrentScreen('main');
    setActiveTab('courses');
  };

  const handleBack = () => {
    if (selectedChapter) {
      setSelectedChapter(null);
      setActivePlayerLectureId(null);
      return;
    }
    if (selectedSubject) {
      setSelectedSubject(null);
      return;
    }
    if (activeCustomFolderId) {
      const currentFld = customSectionFolders.find(f => f.id === activeCustomFolderId);
      setActiveCustomFolderId(currentFld?.parentFolderId || '');
      return;
    }
    if (selectedSection) {
      setSelectedSection(null);
      setActiveCustomFolderId('');
      return;
    }
    goBackToCourses();
  };

  const openChapter = (ch: CourseChapter) => {
    setSelectedChapter(ch);
    setActivePlayerLectureId(null);
    setSelectedAnswers({});
    setCheckedQuestions({});
    // Pick the first tab that has content
    const hasLec = items.some(i => i.chapterId === ch.id && i.itemType === 'lecture');
    const hasNote = items.some(i => i.chapterId === ch.id && i.itemType === 'note');
    const hasQ = items.some(i => i.chapterId === ch.id && i.itemType === 'question');
    if (hasLec) setChapterTab('lecture');
    else if (hasNote) setChapterTab('note');
    else if (hasQ) setChapterTab('question');
    else setChapterTab('lecture');
  };

  if (!course) {
    return (
      <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
          <GraduationCap className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold text-slate-900">Course not found</h2>
          <p className="text-xs text-slate-500">Please return to the Course section and select your course again.</p>
        </div>
        <button
          type="button"
          onClick={goBackToCourses}
          className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold cursor-pointer"
        >
          Back to Course
        </button>
      </div>
    );
  }

  const sections: {
    id: CourseSectionId;
    title: string;
    subtitle: string;
    count: number;
    icon: React.ElementType;
    tint: string;
  }[] = [
    {
      id: 'subjects',
      title: 'Subjects',
      subtitle: 'Chapters with lectures, notes & practice questions',
      count: courseSubjects.length,
      icon: Layers,
      tint: 'bg-indigo-50 text-indigo-600',
    },
    {
      id: 'tests',
      title: 'Tests',
      subtitle: 'Mock tests & series included in this course',
      count: linkedTests.length,
      icon: FileText,
      tint: 'bg-emerald-50 text-emerald-600',
    },
    {
      id: 'resources',
      title: 'Resources',
      subtitle: 'Subject & chapter-wise PDF, notes & file folders',
      count: totalResourcesCount,
      icon: FolderOpen,
      tint: 'bg-sky-50 text-sky-600',
    },
    {
      id: 'notices',
      title: 'Notices',
      subtitle: 'Private batch updates & exam announcements',
      count: courseNotices.length + batchNotices.length,
      icon: Bell,
      tint: 'bg-amber-50 text-amber-600',
    },
    ...customSections.map(sec => ({
      id: `custom:${sec.id}` as CourseSectionId,
      title: sec.title,
      subtitle: sec.subtitle || 'Course section',
      count: customSectionItems.filter(it => it.sectionId === sec.id).length,
      icon: getCourseSectionIcon(sec.iconKey),
      tint: getCourseSectionTint(sec.accentColor),
    })),
  ];

  const activeCustomSection = selectedSection?.startsWith('custom:')
    ? customSections.find(sec => `custom:${sec.id}` === selectedSection) || null
    : null;
  const activeCustomSectionFolders = activeCustomSection
    ? customSectionFolders.filter(f => f.sectionId === activeCustomSection.id)
    : [];
  const activeCustomFolderPath = (() => {
    const byId = new Map(activeCustomSectionFolders.map(f => [f.id, f]));
    const chain: CourseSectionFolder[] = [];
    const seen = new Set<string>();
    let cursor = activeCustomFolderId;
    while (cursor && !seen.has(cursor)) {
      seen.add(cursor);
      const node = byId.get(cursor);
      if (!node) break;
      chain.unshift(node);
      cursor = node.parentFolderId || '';
    }
    return chain;
  })();
  const activeCustomFolder =
    activeCustomFolderPath.length > 0
      ? activeCustomFolderPath[activeCustomFolderPath.length - 1]
      : null;
  const visibleCustomFolders = activeCustomSection
    ? activeCustomSectionFolders.filter(f => (f.parentFolderId || '') === activeCustomFolderId)
    : [];
  const activeCustomSectionItems = activeCustomSection
    ? customSectionItems.filter(
        it =>
          it.sectionId === activeCustomSection.id &&
          (it.folderId || '') === activeCustomFolderId
      )
    : [];

  // Dynamic breadcrumb / header title
  let headerEyebrow = `${examsLabel} · ${COURSE_TYPE_LABEL[course.courseType] || 'Program'}`;
  let headerTitle = course.title;
  if (selectedSection === 'subjects') {
    if (selectedChapter) {
      headerEyebrow = `${getCourseSubjectLabel(selectedChapter.subject)} · Chapter ${selectedChapter.orderIndex}`;
      headerTitle = selectedChapter.title;
    } else if (selectedSubject) {
      headerEyebrow = `${course.title} · Subjects`;
      headerTitle = getCourseSubjectLabel(selectedSubject);
    } else {
      headerEyebrow = course.title;
      headerTitle = 'Subjects';
    }
  } else if (selectedSection === 'resources') {
    if (selectedChapter) {
      headerEyebrow = `Resources · ${getCourseSubjectLabel(selectedChapter.subject)}`;
      headerTitle = selectedChapter.title;
    } else if (selectedSubject) {
      headerEyebrow = `${course.title} · Resource Folders`;
      headerTitle = getCourseSubjectLabel(selectedSubject);
    } else {
      headerEyebrow = course.title;
      headerTitle = 'Resources';
    }
  } else if (selectedSection === 'tests') {
    headerEyebrow = course.title;
    headerTitle = 'Tests';
  } else if (selectedSection === 'notices') {
    headerEyebrow = course.title;
    headerTitle = 'Notices';
  } else if (activeCustomSection) {
    headerEyebrow = course.title;
    headerTitle = activeCustomSection.title;
  }

  return (
    <div className="flex-1 flex flex-col bg-[#F6F7F9] min-h-0">
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200/80 px-4 sm:px-6 py-4 flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={handleBack}
          className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          aria-label="Go back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-700 shrink-0">
              {getBatchDisplayCode(course)}
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block truncate">
              {headerEyebrow}
            </span>
          </div>
          <h1 className="font-display text-lg font-bold text-slate-900 truncate leading-snug">
            {headerTitle}
          </h1>
        </div>

        {isEnrolled && (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
            <span className="hidden sm:inline">Enrolled</span>
          </span>
        )}
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {!selectedSection ? (
          <>
            {/* Course Overview Card */}
            <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
              {course.bannerUrl && (
                <div className={`relative h-32 sm:h-40 w-full overflow-hidden ${getBannerPreset(course.bannerUrl).gradientClass}`}>
                  {isSafeImageBannerUrl(course.bannerUrl) && (
                    <BannerImage
                      src={course.bannerUrl}
                      alt={course.title}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent pointer-events-none" />
                  <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between gap-2 text-white">
                    <div className="min-w-0">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-200 block truncate">
                        {examsLabel} · {COURSE_TYPE_LABEL[course.courseType] || 'Program'}
                        {course.batchTag ? ` · ${course.batchTag}` : ''}
                      </span>
                      <h2 className="font-display text-lg sm:text-xl font-bold leading-snug truncate">
                        {course.title}
                      </h2>
                    </div>
                  </div>
                </div>
              )}

              <div className="p-5 space-y-3">
                <div className="space-y-1.5">
                  {!course.bannerUrl && (
                    <h2 className="font-display text-xl font-bold text-slate-900 leading-snug">
                      {course.title}
                    </h2>
                  )}
                  {course.description && (
                    <p className="text-sm text-slate-600 leading-relaxed">{course.description}</p>
                  )}
                </div>

              <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 text-xs text-slate-600 font-medium tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-indigo-600" />
                  {courseSubjects.length} {courseSubjects.length === 1 ? 'Subject' : 'Subjects'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-slate-500" />
                  {chapters.length} {chapters.length === 1 ? 'Chapter' : 'Chapters'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-emerald-600" />
                  {linkedTests.length} {linkedTests.length === 1 ? 'Test' : 'Tests'}
                </span>
                {course.durationLabel && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {course.durationLabel}
                  </span>
                )}
              </div>

              {!isEnrolled && (
                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 tabular-nums">
                    {course.isFree || course.price <= 0 ? (
                      <div className="font-display text-xl font-bold text-emerald-700">Free Batch</div>
                    ) : (
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-xl font-bold text-slate-900">
                          ₹{course.price.toLocaleString('en-IN')}
                        </span>
                        {course.originalPrice && course.originalPrice > course.price && (
                          <>
                            <span className="font-mono text-xs text-slate-400 line-through">
                              ₹{course.originalPrice.toLocaleString('en-IN')}
                            </span>
                            <span className="text-xs font-bold text-emerald-700">
                              {Math.round(((course.originalPrice - course.price) / course.originalPrice) * 100)}% off
                            </span>
                          </>
                        )}
                      </div>
                    )}
                    {course.couponCode && (course.couponDiscountPercent || 0) > 0 && !course.isFree && (
                      <p className="text-[11px] text-emerald-700 font-medium">
                        Extra {course.couponDiscountPercent}% off with code <span className="font-mono font-bold">{course.couponCode}</span>
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={enrolling || isPending || course.enrollmentsEnabled === false}
                    onClick={async () => {
                      if (course.isFree || course.price <= 0) {
                        setEnrolling(true);
                        try {
                          await enrollInCourse(course, 'free');
                        } finally {
                          setEnrolling(false);
                        }
                      } else {
                        setShowCheckout(true);
                      }
                    }}
                    className={`h-10 px-5 rounded-xl text-xs font-bold cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap ${
                      isPending
                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                        : 'bg-slate-900 hover:bg-emerald-600 text-white'
                    }`}
                  >
                    {isPending
                      ? 'Payment Verification Pending'
                      : course.enrollmentsEnabled === false
                        ? 'Enrollments Paused'
                        : course.isFree || course.price <= 0
                          ? enrolling
                            ? 'Enrolling...'
                            : 'Enroll Free'
                          : `Buy Now · ₹${course.price.toLocaleString('en-IN')}`}
                  </button>
                </div>
              )}
              </div>
            </div>

            {/* Detailed Batch Explore Description & Teachers */}
            {(course.exploreDescription || (course.highlights && course.highlights.length > 0)) && (
              <div className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">About this Batch</h3>
                  <span className="text-[11px] font-mono text-slate-500">{getBatchDisplayCode(course)}</span>
                </div>
                {course.exploreDescription && (
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                    {course.exploreDescription}
                  </p>
                )}
                {course.highlights && course.highlights.length > 0 && (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                    {course.highlights.map((hl, idx) => (
                      <li key={idx} className="text-xs text-slate-700 flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span className="leading-snug">{hl}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Faculty / Teachers Section ("Kon kon teacher kya kya padhane wale hai") */}
            {course.teachers && course.teachers.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-indigo-600" />
                    Know Your Teachers ({course.teachers.length})
                  </p>
                  {course.teacherSubtitle && (
                    <span className="text-[11px] text-slate-500 truncate max-w-[200px]">
                      {course.teacherSubtitle}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {course.teachers.map(teacher => {
                    const safePhoto = teacher.photoUrl && isSafeHttpUrl(teacher.photoUrl) ? teacher.photoUrl : '';
                    const initials = teacher.name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map(p => p[0]?.toUpperCase() || '')
                      .join('') || 'T';
                    return (
                      <div
                        key={teacher.id}
                        className="bg-white border border-slate-200/80 rounded-2xl p-4 flex items-start gap-3.5"
                      >
                        {safePhoto ? (
                          <img
                            src={safePhoto}
                            alt={teacher.name}
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                            onError={e => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-700 font-display font-bold text-sm flex items-center justify-center shrink-0">
                            {initials}
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h4 className="text-sm font-bold text-slate-900 leading-snug">{teacher.name}</h4>
                            <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">
                              {teacher.subject}
                            </span>
                          </div>
                          {(teacher.roleTitle || teacher.experience) && (
                            <p className="text-[11px] font-medium text-slate-600">
                              {[teacher.roleTitle, teacher.experience].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          {teacher.scheduleNote && (
                            <p className="text-[11px] text-indigo-700 font-medium inline-flex items-center gap-1">
                              <CalendarClock className="w-3 h-3 shrink-0" />
                              {teacher.scheduleNote}
                            </p>
                          )}
                          {teacher.bio && (
                            <p className="text-xs text-slate-500 leading-relaxed">{teacher.bio}</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Locked Paid-Course Notice */}
            {!hasFullAccess && (
              <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <h4 className="text-xs font-bold text-amber-950">Full Content Locked Until Purchase</h4>
                    <p className="text-[11px] text-amber-900/80 leading-relaxed">
                      {items.length > 0
                        ? `Only ${items.length} admin-selected Free Preview ${items.length === 1 ? 'item is' : 'items are'} unlocked. Buy this batch to unlock all lectures, notes, practice questions, resources & tests.`
                        : 'Buy this batch to unlock all live classes, recorded lectures, notes, practice questions, resources & tests.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isPending || course.enrollmentsEnabled === false}
                  onClick={() => setShowCheckout(true)}
                  className="h-9 px-4 bg-slate-900 hover:bg-emerald-600 disabled:opacity-60 text-white rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isPending ? 'Pending Verify' : `Unlock · ₹${course.price.toLocaleString('en-IN')}`}
                </button>
              </div>
            )}

            {/* Live & Upcoming Classes */}
            {liveAndUpcomingLectures.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 px-1">
                  Live &amp; Upcoming Classes
                </p>

                <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden divide-y divide-slate-100">
                  {liveAndUpcomingLectures.map(lec => {
                    const isLiveNow = lec.liveStatus === 'live';
                    const ch = chapters.find(c => c.id === lec.chapterId);
                    const scheduledText = formatScheduledDate(lec.scheduledAt);
                    return (
                      <div
                        key={lec.id}
                        className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              isLiveNow ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {isLiveNow ? (
                              <Radio className="w-5 h-5" />
                            ) : (
                              <CalendarClock className="w-5 h-5" />
                            )}
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-semibold">
                              {isLiveNow ? (
                                <span className="inline-flex items-center gap-1.5 text-rose-600">
                                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                                  Live Now
                                </span>
                              ) : (
                                <span className="text-slate-600">Scheduled</span>
                              )}
                              {!hasFullAccess && lec.isFreePreview && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                  Free Demo
                                </span>
                              )}
                              {scheduledText && !isLiveNow && (
                                <span className="text-slate-500 font-normal">· {scheduledText}</span>
                              )}
                              {ch && (
                                <span className="text-slate-500 font-normal">
                                  · {getCourseSubjectLabel(ch.subject)}
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-bold text-slate-900 leading-snug truncate">
                              {lec.title}
                            </h3>
                            <p className="text-xs text-slate-500 truncate">
                              {[lec.teacherName, ch?.title, lec.durationLabel].filter(Boolean).join(' · ') ||
                                'Tap to open live classroom'}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (!hasFullAccess && !lec.isFreePreview) {
                              setShowCheckout(true);
                            } else {
                              setActivePlayerLectureId(lec.id);
                            }
                          }}
                          className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            !hasFullAccess && !lec.isFreePreview
                              ? 'bg-amber-600 hover:bg-amber-700 text-white'
                              : isLiveNow
                              ? 'bg-rose-600 hover:bg-rose-700 text-white'
                              : 'bg-slate-900 hover:bg-emerald-600 text-white'
                          }`}
                        >
                          {!hasFullAccess && !lec.isFreePreview ? (
                            <>
                              <Lock className="w-3.5 h-3.5" />
                              Unlock Class
                            </>
                          ) : isLiveNow ? (
                            <>
                              <Radio className="w-3.5 h-3.5" />
                              Join Live
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3 fill-current" />
                              Open Room
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Section Directory */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 px-1">
                Course Sections
              </p>

              <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden divide-y divide-slate-100">
                {sections.map(sec => {
                  const Icon = sec.icon;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => {
                        setSelectedSection(sec.id);
                        setSelectedSubject(null);
                        setSelectedChapter(null);
                      }}
                      className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${sec.tint}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                            {sec.title}
                          </div>
                          <div className="text-xs text-slate-500 truncate mt-0.5">
                            {sec.subtitle}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
                          {sec.count}
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700 transition-colors" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : null}

        {/* ================================================================= */}
        {/* SUBJECTS -> CHAPTERS -> LECTURES / NOTES / PRACTICE QUESTIONS     */}
        {/* ================================================================= */}
        {selectedSection === 'subjects' && !selectedSubject && (
          <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden divide-y divide-slate-100">
            {loadingContent ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className="h-12 bg-slate-100 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : courseSubjects.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No subjects configured for this course yet.
              </div>
            ) : (
              courseSubjects.map(sub => (
                <button
                  key={sub.subject}
                  type="button"
                  onClick={() => {
                    setSelectedSubject(sub.subject);
                    setSelectedChapter(null);
                  }}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 text-left transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                        {sub.label}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {sub.chapters.length} {sub.chapters.length === 1 ? 'chapter' : 'chapters'} · Tap to view chapters
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))
            )}
          </div>
        )}

        {selectedSection === 'subjects' && selectedSubject && !selectedChapter && (
          <div className="space-y-3">
            {activeSubjectChapters.length === 0 ? (
              <div className="bg-white border border-slate-200/80 rounded-2xl p-10 text-center space-y-1.5">
                <BookOpen className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-900">
                  No chapters added for {getCourseSubjectLabel(selectedSubject)} yet
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Add chapters, video lectures, notes, and practice questions from the Admin Panel under Course Content.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden divide-y divide-slate-100">
                {activeSubjectChapters.map(ch => {
                  const lecCount = items.filter(i => i.chapterId === ch.id && i.itemType === 'lecture').length;
                  const noteCount = items.filter(i => i.chapterId === ch.id && i.itemType === 'note').length;
                  const qCount = items.filter(i => i.chapterId === ch.id && i.itemType === 'question').length;
                  const chapterPreviewCount = lecCount + noteCount + qCount;
                  const isChapterLocked = !hasFullAccess && !ch.isFreePreview && chapterPreviewCount === 0;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => (isChapterLocked ? setShowCheckout(true) : openChapter(ch))}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 text-left transition-colors cursor-pointer group"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className={`w-9 h-9 rounded-xl font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums ${
                          isChapterLocked ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {isChapterLocked ? <Lock className="w-4 h-4" /> : ch.orderIndex}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                              {ch.title}
                            </span>
                            {!hasFullAccess && (ch.isFreePreview || chapterPreviewCount > 0) ? (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                Free Preview
                              </span>
                            ) : isChapterLocked ? (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                Locked
                              </span>
                            ) : null}
                          </div>
                          {ch.summary && (
                            <p className="text-xs text-slate-500 line-clamp-1">{ch.summary}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-500 tabular-nums">
                            {isChapterLocked ? (
                              <span className="text-amber-700 font-semibold">Buy batch to unlock chapter content</span>
                            ) : (
                              <>
                                <span className="inline-flex items-center gap-1">
                                  <Video className="w-3 h-3 text-rose-500" />
                                  {lecCount} {hasFullAccess ? 'Lectures' : 'Preview Lectures'}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <FileText className="w-3 h-3 text-sky-600" />
                                  {noteCount} {hasFullAccess ? 'Notes' : 'Preview Notes'}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <HelpCircle className="w-3 h-3 text-emerald-600" />
                                  {qCount} Practice Qs
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      {isChapterLocked ? (
                        <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* CHAPTER DETAIL: Lectures | Notes | Practice Questions */}
        {selectedSection === 'subjects' && selectedChapter && (
          <div className="space-y-4">
            {selectedChapter.summary && (
              <p className="text-xs text-slate-600 bg-white border border-slate-200/80 rounded-2xl px-4 py-3 leading-relaxed">
                {selectedChapter.summary}
              </p>
            )}

            {!hasFullAccess && (
              <div className="bg-amber-50/80 border border-amber-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                <p className="text-[11px] text-amber-900 font-medium">
                  Preview mode: showing only free preview items. Buy this batch to unlock all chapter content.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCheckout(true)}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-emerald-600 text-white rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  Buy Now
                </button>
              </div>
            )}

            {/* Segmented Tab Bar */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-xl">
              {[
                { id: 'lecture' as const, label: 'Lectures', count: chapterLectures.length, icon: Video },
                { id: 'note' as const, label: 'Notes', count: chapterNotes.length, icon: FileText },
                { id: 'question' as const, label: 'Practice', count: chapterQuestions.length, icon: HelpCircle },
              ].map(tab => {
                const Icon = tab.icon;
                const active = chapterTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setChapterTab(tab.id)}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      active ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    <span className="text-[10px] font-mono text-slate-400 tabular-nums">{tab.count}</span>
                  </button>
                );
              })}
            </div>

            {/* Lectures Tab */}
            {chapterTab === 'lecture' && (
              <div className="space-y-3">
                {chapterLectures.length === 0 ? (
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center space-y-2">
                    {hasFullAccess ? (
                      <>
                        <Video className="w-6 h-6 text-slate-400 mx-auto" />
                        <p className="text-sm font-semibold text-slate-900">No lectures uploaded yet</p>
                        <p className="text-xs text-slate-500">
                          Live and recorded lectures added for this chapter from the Admin Panel will appear here.
                        </p>
                      </>
                    ) : (
                      <>
                        <Lock className="w-6 h-6 text-amber-600 mx-auto" />
                        <p className="text-sm font-semibold text-slate-900">Paid Batch Lectures</p>
                        <p className="text-xs text-slate-500">
                          No free preview lectures are set for this chapter. Buy this batch to unlock full access.
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowCheckout(true)}
                          className="mt-2 px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold cursor-pointer"
                        >
                          Buy Batch · ₹{course.price.toLocaleString('en-IN')}
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  chapterLectures.map(lec => {
                    const isLiveLecture = Boolean(lec.isLive);
                    const liveStatus = isLiveLecture ? lec.liveStatus || 'scheduled' : undefined;
                    const isLiveNow = isLiveLecture && liveStatus === 'live';
                    const isScheduled = isLiveLecture && liveStatus === 'scheduled';
                    const isEnded = isLiveLecture && liveStatus === 'ended';
                    const hasReplay = isEnded && isSafeHttpUrl(lec.recordingUrl);
                    const effectiveUrl = hasReplay ? lec.recordingUrl : lec.url;
                    const embed = getSafeVideoEmbed(effectiveUrl, false);
                    const isWatched = watchedLectureIds.includes(lec.id);
                    const scheduledText = formatScheduledDate(lec.scheduledAt);
                    const ctaLabel = isLiveNow
                      ? 'Join Live'
                      : isScheduled
                      ? isAdmin
                        ? 'Enter Early'
                        : 'Waiting Room'
                      : hasReplay
                      ? 'Watch Replay'
                      : 'Watch';

                    return (
                      <button
                        key={lec.id}
                        type="button"
                        onClick={() => setActivePlayerLectureId(lec.id)}
                        className="w-full text-left bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3.5 transition-all cursor-pointer group"
                      >
                        {/* Dark cinema preview thumbnail */}
                        <div className="relative w-full sm:w-36 aspect-video sm:aspect-[16/10] rounded-xl bg-[#0B0F17] overflow-hidden shrink-0 flex items-center justify-center">
                          <div className="absolute inset-0 bg-gradient-to-tr from-[#0B0F17] via-slate-900/90 to-slate-800/70" />
                          <div
                            className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-transform group-hover:scale-105 ${
                              isLiveNow
                                ? 'bg-rose-600 text-white'
                                : isWatched
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white/15 text-white border border-white/25'
                            }`}
                          >
                            {isLiveNow ? (
                              <Radio className="w-4 h-4" />
                            ) : isWatched ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            )}
                          </div>
                          {lec.durationLabel && (
                            <span className="absolute bottom-2 right-2 text-[10px] font-mono font-semibold text-white/90 bg-black/65 px-1.5 py-0.5 rounded">
                              {lec.durationLabel}
                            </span>
                          )}
                          {isLiveNow && (
                            <span className="absolute top-2 left-2 inline-flex items-center gap-1 text-[10px] font-bold text-white bg-rose-600/95 px-1.5 py-0.5 rounded">
                              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                              LIVE
                            </span>
                          )}
                        </div>

                        {/* Metadata */}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-medium text-slate-500">
                            <span className="font-mono">Lecture {lec.orderIndex}</span>
                            {isLiveNow && <span className="font-semibold text-rose-600">· Live Now</span>}
                            {isScheduled && (
                              <span className="font-semibold text-amber-700">
                                · Scheduled{scheduledText ? ` (${scheduledText})` : ''}
                              </span>
                            )}
                            {hasReplay && <span className="font-semibold text-emerald-700">· Replay Ready</span>}
                            {isEnded && !hasReplay && <span className="text-slate-500">· Ended</span>}
                            {embed.kind !== 'none' && <span>· {embed.platformLabel}</span>}
                            {isWatched && <span className="font-semibold text-emerald-700">· Completed</span>}
                          </div>

                          <h3 className="text-sm font-bold text-slate-900 leading-snug group-hover:text-emerald-700 transition-colors">
                            {lec.title}
                          </h3>

                          {(lec.teacherName || lec.body) && (
                            <p className="text-xs text-slate-500 line-clamp-1">
                              {[lec.teacherName, lec.body].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>

                        {/* Single primary CTA */}
                        <div className="sm:shrink-0 flex items-center justify-end">
                          <span
                            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap w-full sm:w-auto transition-colors ${
                              isLiveNow
                                ? 'bg-rose-600 text-white group-hover:bg-rose-700'
                                : 'bg-slate-900 text-white group-hover:bg-emerald-600'
                            }`}
                          >
                            {isLiveNow ? (
                              <Radio className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3 h-3 fill-current" />
                            )}
                            {ctaLabel}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {/* Notes Tab */}
            {chapterTab === 'note' && (
              <div className="space-y-3">
                {chapterNotes.length === 0 ? (
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center space-y-2">
                    {hasFullAccess ? (
                      <>
                        <FileText className="w-6 h-6 text-slate-400 mx-auto" />
                        <p className="text-sm font-semibold text-slate-900">No notes added yet</p>
                        <p className="text-xs text-slate-500">
                          Chapter notes and downloadable PDF links added in the Admin Panel will appear here.
                        </p>
                      </>
                    ) : (
                      <>
                        <Lock className="w-6 h-6 text-amber-600 mx-auto" />
                        <p className="text-sm font-semibold text-slate-900">Notes Locked</p>
                        <p className="text-xs text-slate-500">
                          Buy this batch to unlock all chapter notes and PDF downloads.
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowCheckout(true)}
                          className="mt-2 px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold cursor-pointer"
                        >
                          Buy Batch · ₹{course.price.toLocaleString('en-IN')}
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  chapterNotes.map(note => {
                    const safeUrl = isSafeHttpUrl(note.url) ? note.url : '';
                    return (
                      <div key={note.id} className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <span className="text-[11px] font-mono text-slate-400">Note {note.orderIndex}</span>
                            <h3 className="text-sm font-bold text-slate-900">{note.title}</h3>
                          </div>
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Open PDF / Link
                            </a>
                          )}
                        </div>
                        {note.body && (
                          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                            {note.body}
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Practice Questions Tab */}
            {chapterTab === 'question' && (
              <div className="space-y-4">
                {chapterQuestions.length === 0 ? (
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center space-y-2">
                    {hasFullAccess ? (
                      <>
                        <HelpCircle className="w-6 h-6 text-slate-400 mx-auto" />
                        <p className="text-sm font-semibold text-slate-900">No practice questions added yet</p>
                        <p className="text-xs text-slate-500">
                          Add chapter-wise MCQs from the Admin Panel under Course Content → Practice Qs.
                        </p>
                      </>
                    ) : (
                      <>
                        <Lock className="w-6 h-6 text-amber-600 mx-auto" />
                        <p className="text-sm font-semibold text-slate-900">Practice Questions Locked</p>
                        <p className="text-xs text-slate-500">
                          Buy this batch to unlock all chapter practice MCQs and solutions.
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowCheckout(true)}
                          className="mt-2 px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold cursor-pointer"
                        >
                          Buy Batch · ₹{course.price.toLocaleString('en-IN')}
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Dual Mode Header: Quiz Mode + Auto-Generated Watermarked PDF Practice Mode */}
                    <div className="bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border bg-indigo-50 text-indigo-700 border-indigo-200">
                            DPP
                          </span>
                          <span className="text-xs font-bold text-slate-900 tabular-nums">
                            {chapterQuestions.length} {chapterQuestions.length === 1 ? 'Question' : 'Questions'}
                          </span>
                          <span className="text-[11px] text-slate-400">·</span>
                          <span className="text-xs font-medium text-slate-600 tabular-nums">
                            Checked: {practiceStats.checked}/{practiceStats.total} · Correct: {practiceStats.correct}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Unique Question IDs + Auto PDF with PrepVault watermark, Answer Key &amp; Video Solutions
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            startPyqPracticeSession({
                              title: `${course.title} · ${selectedChapter.title} (DPP)`,
                              subject: selectedChapter.subject,
                              chapter: selectedChapter.title,
                              questions: chapterDppQuestions,
                              returnScreen: 'course_detail',
                            })
                          }
                          className="px-3.5 py-2 bg-slate-900 hover:bg-indigo-600 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          Quiz Mode
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDppPdfPayload({
                              title: `${selectedChapter.title} (${course.title})`,
                              subject: selectedChapter.subject,
                              chapter: selectedChapter.title,
                              year: new Date().getFullYear(),
                              setKind: 'dpp',
                              questions: chapterDppQuestions,
                            })
                          }
                          className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-600 text-emerald-800 hover:text-white border border-emerald-200 hover:border-emerald-600 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Practice Mode
                        </button>
                        {practiceStats.checked > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAnswers({});
                              setCheckedQuestions({});
                            }}
                            className="px-2.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                            title="Reset inline answers"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    {chapterQuestions.map((q, idx) => {
                      const picked = selectedAnswers[q.id];
                      const isChecked = Boolean(checkedQuestions[q.id]);
                      const correctId = (q.correctAnswerText || 'a').toLowerCase();
                      const isRight = isChecked && (picked || '').toLowerCase() === correctId;
                      const qCode = chapterDppQuestions[idx]?.questionCode;

                      return (
                        <div key={q.id} className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              {qCode && (
                                <span className="font-mono text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                                  {qCode}
                                </span>
                              )}
                              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border bg-indigo-50 text-indigo-700 border-indigo-200">
                                DPP
                              </span>
                            </div>
                            <span className="text-[11px] font-mono text-slate-500 shrink-0 tabular-nums">
                              +{q.marks ?? 4} / -{q.negativeMarks ?? 1}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900 leading-relaxed">
                            <span className="font-mono text-slate-400 mr-2">Q{idx + 1}.</span>
                            {q.title}
                          </p>

                          <div className="space-y-2">
                            {(q.options || []).map(opt => {
                              const optId = opt.id.toLowerCase();
                              const isPicked = picked === optId;
                              const isCorrectOpt = optId === correctId;

                              let cls = 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800';
                              if (isChecked) {
                                if (isCorrectOpt) {
                                  cls = 'border-emerald-500 bg-emerald-50 text-emerald-950';
                                } else if (isPicked && !isCorrectOpt) {
                                  cls = 'border-rose-400 bg-rose-50 text-rose-950';
                                } else {
                                  cls = 'border-slate-200 bg-slate-50 text-slate-500';
                                }
                              } else if (isPicked) {
                                cls = 'border-slate-900 bg-slate-900 text-white';
                              }

                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  disabled={isChecked}
                                  onClick={() => setSelectedAnswers(prev => ({ ...prev, [q.id]: optId }))}
                                  className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer disabled:cursor-default ${cls}`}
                                >
                                  <span className="font-mono font-bold uppercase shrink-0">{opt.id}.</span>
                                  <span className="flex-1">{opt.text}</span>
                                  {isChecked && isCorrectOpt && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                                  {isChecked && isPicked && !isCorrectOpt && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>

                          {!isChecked ? (
                            <button
                              type="button"
                              disabled={!picked}
                              onClick={() => setCheckedQuestions(prev => ({ ...prev, [q.id]: true }))}
                              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                            >
                              Check Answer
                            </button>
                          ) : (
                            <div
                              className={`rounded-xl p-3 text-xs space-y-2 ${
                                isRight ? 'bg-emerald-50 text-emerald-950' : 'bg-rose-50 text-rose-950'
                              }`}
                            >
                              <div className="font-bold">
                                {isRight
                                  ? 'Correct answer!'
                                  : `Incorrect · Correct option is ${correctId.toUpperCase()}`}
                              </div>
                              {q.body && <p className="text-slate-700 leading-relaxed">{q.body}</p>}
                              {q.url && isSafeHttpUrl(q.url) && (
                                <div className="pt-1">
                                  <div className="text-[11px] font-bold text-indigo-800 inline-flex items-center gap-1 mb-1.5">
                                    <Video className="w-3.5 h-3.5" />
                                    Video Solution
                                  </div>
                                  <VideoSolutionPlayer
                                    src={q.url}
                                    title={`Q${idx + 1} Video Solution`}
                                    compact
                                  />
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* RESOURCES -> SUBJECT FOLDERS -> CHAPTER FOLDERS -> FILES          */}
        {/* ================================================================= */}
        {selectedSection === 'resources' && !selectedSubject && (
          <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden divide-y divide-slate-100">
            {loadingContent ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className="h-12 bg-slate-100 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : courseSubjects.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No subject resource folders configured yet.
              </div>
            ) : (
              courseSubjects.map(sub => (
                <button
                  key={sub.subject}
                  type="button"
                  onClick={() => {
                    setSelectedSubject(sub.subject);
                    setSelectedChapter(null);
                  }}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 text-left transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                      <Folder className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 group-hover:text-sky-700 transition-colors">
                        {sub.label} Folder
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {sub.chapters.length} chapter {sub.chapters.length === 1 ? 'folder' : 'folders'} · {sub.resourceCount} files
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))
            )}
          </div>
        )}

        {selectedSection === 'resources' && selectedSubject && !selectedChapter && (
          <div className="space-y-3">
            {activeSubjectChapters.length === 0 ? (
              <div className="bg-white border border-slate-200/80 rounded-2xl p-10 text-center space-y-1.5">
                <FolderOpen className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-900">
                  No chapter folders in {getCourseSubjectLabel(selectedSubject)} yet
                </p>
                <p className="text-xs text-slate-500">
                  Chapters added from the Admin Panel automatically appear here as resource folders.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden divide-y divide-slate-100">
                {activeSubjectChapters.map(ch => {
                  const fileCount = items.filter(
                    i =>
                      i.chapterId === ch.id &&
                      (i.itemType === 'resource' || (i.itemType === 'note' && isSafeHttpUrl(i.url)))
                  ).length;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedChapter(ch)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 text-left transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                          <FolderOpen className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 group-hover:text-sky-700 transition-colors truncate">
                            {ch.title}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                            {fileCount} {fileCount === 1 ? 'resource file' : 'resource files'}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {selectedSection === 'resources' && selectedChapter && (
          <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden divide-y divide-slate-100">
            {chapterResourceFiles.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                {hasFullAccess ? (
                  <>
                    <FileText className="w-6 h-6 text-slate-400 mx-auto" />
                    <p className="text-sm font-semibold text-slate-900">Folder is empty</p>
                    <p className="text-xs text-slate-500">
                      Add PDFs, formula sheets, slides, or links for this chapter from Admin Panel → Course Content → Resources.
                    </p>
                  </>
                ) : (
                  <>
                    <Lock className="w-6 h-6 text-amber-600 mx-auto" />
                    <p className="text-sm font-semibold text-slate-900">Resources Locked</p>
                    <p className="text-xs text-slate-500">
                      Buy this batch to unlock all chapter PDFs, DPP sheets, and downloadable files.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowCheckout(true)}
                      className="mt-2 px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Buy Batch · ₹{course.price.toLocaleString('en-IN')}
                    </button>
                  </>
                )}
              </div>
            ) : (
              chapterResourceFiles.map(file => {
                const safeUrl = isSafeHttpUrl(file.url) ? file.url : '';
                return (
                  <div key={file.id} className="px-5 py-4 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 mt-0.5">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-semibold text-slate-900">{file.title}</div>
                        <div className="text-[11px] font-mono uppercase text-slate-500">
                          {file.resourceKind || (file.itemType === 'note' ? 'NOTE PDF' : 'RESOURCE')}
                        </div>
                        {file.body && (
                          <p className="text-xs text-slate-600 leading-relaxed pt-0.5">{file.body}</p>
                        )}
                      </div>
                    </div>
                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open
                      </a>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TESTS                                                             */}
        {/* ================================================================= */}
        {selectedSection === 'tests' && (
          <div className="space-y-3">
            {linkedTests.length === 0 ? (
              <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center space-y-1.5">
                <FileText className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-900">No tests added yet</p>
                <p className="text-xs text-slate-500">
                  Tests assigned to this course from the Admin Panel will appear here automatically.
                </p>
              </div>
            ) : (
              linkedTests.map(t => {
                const pastResult = results.find(r => r.testId === t.id);
                const activeAttempt = Object.values(attempts).find(a => a.testId === t.id && !a.isCompleted);
                return (
                  <div
                    key={t.id}
                    className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs text-slate-500">
                        <span className="font-medium text-emerald-700">{t.category}</span>
                        <span> · {t.difficulty}</span>
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
                        {t.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
                        <span>{t.totalQuestions} questions</span>
                        <span>· {t.durationMinutes} min</span>
                        <span>· {t.totalMarks} marks</span>
                        {pastResult && (
                          <span className="font-semibold text-slate-800">
                            · Best {pastResult.score}/{pastResult.maxMarks}
                          </span>
                        )}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 pt-0.5 tabular-nums">
                        <Zap className="w-3 h-3 fill-amber-500 text-amber-500" />
                        <span>Up to {t.xpReward ?? 100} XP</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => (hasFullAccess ? startTest(t.id) : setShowCheckout(true))}
                      className={`px-4 py-2.5 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                        !hasFullAccess
                          ? 'bg-amber-600 hover:bg-amber-700 text-white'
                          : activeAttempt
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-slate-900 hover:bg-emerald-600 text-white'
                      }`}
                    >
                      {!hasFullAccess ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Unlock Batch</span>
                        </>
                      ) : (
                        <>
                          <span>{pastResult ? 'Retake' : activeAttempt ? 'Resume' : 'Start Test'}</span>
                          <Play className="w-3 h-3 fill-current" />
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* NOTICES                                                           */}
        {/* ================================================================= */}
        {selectedSection === 'notices' && (
          <div className="space-y-5">
            {/* Private Batch Notices */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                Batch-Only Notices
              </h3>
              {!isEnrolled && !isAdmin ? (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-xs text-slate-600">
                  Enroll in this batch to view private batch announcements posted by faculty.
                </div>
              ) : batchNotices.length === 0 ? (
                <div className="bg-white border border-slate-200/80 rounded-2xl p-6 text-center space-y-1">
                  <Bell className="w-5 h-5 text-slate-400 mx-auto" />
                  <p className="text-xs font-semibold text-slate-800">No batch-specific notices yet</p>
                </div>
              ) : (
                batchNotices.map(notice => (
                  <div
                    key={notice.id}
                    className={`rounded-2xl p-4 sm:p-5 border space-y-1.5 ${
                      notice.priority === 'urgent'
                        ? 'bg-rose-50/70 border-rose-200'
                        : notice.priority === 'important'
                          ? 'bg-amber-50/70 border-amber-200'
                          : 'bg-sky-50/60 border-sky-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900">{notice.title}</span>
                      <span className="text-[11px] font-semibold text-indigo-700 shrink-0">
                        Batch Only · {notice.priority}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{notice.message}</p>
                  </div>
                ))
              )}
            </div>

            {/* Matching Exam / Public Notices */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                Exam Announcements ({examsLabel})
              </h3>
              {courseNotices.length === 0 ? (
                <div className="bg-white border border-slate-200/80 rounded-2xl p-6 text-center space-y-1">
                  <Bell className="w-5 h-5 text-slate-400 mx-auto" />
                  <p className="text-xs font-semibold text-slate-800">No exam announcements right now</p>
                </div>
              ) : (
                courseNotices.map(notice => (
                  <div
                    key={notice.id}
                    className={`rounded-2xl p-4 sm:p-5 border space-y-1.5 ${
                      notice.priority === 'urgent'
                        ? 'bg-rose-50/70 border-rose-200'
                        : notice.priority === 'important'
                          ? 'bg-amber-50/70 border-amber-200'
                          : 'bg-white border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900">{notice.title}</span>
                      <span className="text-[11px] font-semibold capitalize text-slate-600 shrink-0">
                        {notice.priority}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{notice.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* CUSTOM ADMIN-CREATED COURSE SECTIONS                              */}
        {/* ================================================================= */}
        {activeCustomSection && (
          <div className="space-y-3">
            {/* Subtitle or Breadcrumb */}
            {(activeCustomSection.subtitle || activeCustomFolderPath.length > 0) && (
              <div className="bg-white border border-slate-200/80 rounded-2xl px-5 py-3.5 space-y-2">
                {activeCustomFolderPath.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setActiveCustomFolderId('')}
                      className="font-semibold text-slate-500 hover:text-emerald-700 cursor-pointer"
                    >
                      {activeCustomSection.title}
                    </button>
                    {activeCustomFolderPath.map((node, idx) => {
                      const isLast = idx === activeCustomFolderPath.length - 1;
                      return (
                        <React.Fragment key={node.id}>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <button
                            type="button"
                            onClick={() => setActiveCustomFolderId(node.id)}
                            className={`font-semibold truncate max-w-[180px] cursor-pointer hover:text-emerald-700 ${
                              isLast ? 'text-slate-900' : 'text-slate-500'
                            }`}
                          >
                            {node.title}
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
                {(activeCustomFolder?.description || (!activeCustomFolder && activeCustomSection.subtitle)) && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {activeCustomFolder?.description || activeCustomSection.subtitle}
                  </p>
                )}
              </div>
            )}

            {/* Subfolders inside this section / folder */}
            {visibleCustomFolders.length > 0 && (
              <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden divide-y divide-slate-100">
                {visibleCustomFolders.map(fld => {
                  const subCount = activeCustomSectionFolders.filter(f => f.parentFolderId === fld.id).length;
                  const directItemCount = customSectionItems.filter(
                    it => it.sectionId === fld.sectionId && (it.folderId || '') === fld.id
                  ).length;
                  return (
                    <button
                      key={fld.id}
                      type="button"
                      onClick={() => setActiveCustomFolderId(fld.id)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 text-left transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                          <Folder className="w-5 h-5 fill-amber-100" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors truncate">
                            {fld.title}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums mt-0.5 truncate">
                            {[
                              subCount > 0 ? `${subCount} folder${subCount === 1 ? '' : 's'}` : '',
                              directItemCount > 0
                                ? `${directItemCount} ${hasFullAccess ? 'item' : 'preview'}${directItemCount === 1 ? '' : 's'}`
                                : !hasFullAccess
                                ? 'Tap to check preview'
                                : 'Open folder',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Items at current level */}
            {activeCustomSectionItems.length === 0 ? (
              visibleCustomFolders.length === 0 && (
                <div className="bg-white border border-slate-200/80 rounded-2xl p-10 text-center space-y-2">
                  {hasFullAccess ? (
                    <>
                      <FolderOpen className="w-6 h-6 text-slate-400 mx-auto" />
                      <p className="text-sm font-semibold text-slate-900">
                        {activeCustomFolder
                          ? `Folder "${activeCustomFolder.title}" is empty`
                          : `No content in ${activeCustomSection.title} yet`}
                      </p>
                      <p className="text-xs text-slate-500">
                        Items added from Admin Panel → Course Content → Custom Sections will appear here.
                      </p>
                    </>
                  ) : (
                    <>
                      <Lock className="w-6 h-6 text-amber-600 mx-auto" />
                      <p className="text-sm font-semibold text-slate-900">
                        {activeCustomFolder ? activeCustomFolder.title : activeCustomSection.title} Locked
                      </p>
                      <p className="text-xs text-slate-500">
                        Buy this batch to unlock all content inside this {activeCustomFolder ? 'folder' : 'section'}.
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowCheckout(true)}
                        className="mt-2 px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold cursor-pointer"
                      >
                        Buy Batch · ₹{course.price.toLocaleString('en-IN')}
                      </button>
                    </>
                  )}
                </div>
              )
            ) : (
              <div className="space-y-3">
                {activeCustomSectionItems.map(item => {
                  const safeUrl = item.url && isSafeHttpUrl(item.url) ? item.url : '';
                  return (
                    <div
                      key={item.id}
                      className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-mono uppercase font-semibold text-slate-500">
                              {item.itemType}
                            </span>
                            {item.durationLabel && (
                              <span className="text-slate-500">· {item.durationLabel}</span>
                            )}
                            {!hasFullAccess && item.isFreePreview && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                Free Preview
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 leading-snug">
                            {item.title}
                          </h3>
                          {item.body && (
                            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line pt-0.5">
                              {item.body}
                            </p>
                          )}
                        </div>

                        {item.itemType === 'dpp' && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={loadingDppItemId === item.id}
                              onClick={async () => {
                                setLoadingDppItemId(item.id);
                                setDppItemError(prev => ({ ...prev, [item.id]: '' }));
                                try {
                                  const qs = await fetchDppSheetQuestions(course.id, item.id);
                                  if (qs.length === 0) {
                                    setDppItemError(prev => ({
                                      ...prev,
                                      [item.id]: 'No questions uploaded in this DPP sheet yet.',
                                    }));
                                    return;
                                  }
                                  const examId = (course.examIds && course.examIds[0]) || course.examId || 'jee-main';
                                  const converted: PyqQuestion[] = qs.map((q, idx) => ({
                                    id: q.id,
                                    questionCode: q.questionCode || buildQuestionCode(examId, course.title, course.classLevel || 'All', idx + 1),
                                    questionOrder: q.questionOrder || idx + 1,
                                    setKind: 'dpp',
                                    classLevel: course.classLevel || 'All',
                                    examId,
                                    subject: course.title,
                                    chapter: item.title,
                                    year: q.year || new Date().getFullYear(),
                                    shift: q.shift || '',
                                    difficulty: q.difficulty || 'Moderate',
                                    questionType: q.questionType || 'single',
                                    questionText: q.questionText,
                                    options: q.options || [],
                                    correctAnswerText: q.correctAnswerText,
                                    explanation: q.explanation || '',
                                    videoSolutionUrl: q.videoSolutionUrl || '',
                                    isActive: true,
                                    createdBy: '',
                                    createdAt: '',
                                    updatedAt: '',
                                  }));
                                  startPyqPracticeSession({
                                    title: `${item.title} (${course.title})`,
                                    subject: course.title,
                                    chapter: item.title,
                                    questions: converted,
                                    returnScreen: 'course_detail',
                                  });
                                } catch (err) {
                                  setDppItemError(prev => ({
                                    ...prev,
                                    [item.id]: err instanceof Error ? err.message : 'Failed to load DPP questions.',
                                  }));
                                } finally {
                                  setLoadingDppItemId(null);
                                }
                              }}
                              className="px-3.5 py-2 bg-slate-900 hover:bg-indigo-600 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                            >
                              {loadingDppItemId === item.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Play className="w-3 h-3 fill-current" />
                              )}
                              Quiz Mode
                            </button>
                            <button
                              type="button"
                              disabled={loadingDppItemId === item.id}
                              onClick={async () => {
                                setLoadingDppItemId(item.id);
                                setDppItemError(prev => ({ ...prev, [item.id]: '' }));
                                try {
                                  const qs = await fetchDppSheetQuestions(course.id, item.id);
                                  if (qs.length === 0) {
                                    setDppItemError(prev => ({
                                      ...prev,
                                      [item.id]: 'No questions uploaded in this DPP sheet yet.',
                                    }));
                                    return;
                                  }
                                  const examId = (course.examIds && course.examIds[0]) || course.examId || 'jee-main';
                                  const converted: PyqQuestion[] = qs.map((q, idx) => ({
                                    id: q.id,
                                    questionCode: q.questionCode || buildQuestionCode(examId, course.title, course.classLevel || 'All', idx + 1),
                                    questionOrder: q.questionOrder || idx + 1,
                                    setKind: 'dpp',
                                    classLevel: course.classLevel || 'All',
                                    examId,
                                    subject: course.title,
                                    chapter: item.title,
                                    year: q.year || new Date().getFullYear(),
                                    shift: q.shift || '',
                                    difficulty: q.difficulty || 'Moderate',
                                    questionType: q.questionType || 'single',
                                    questionText: q.questionText,
                                    options: q.options || [],
                                    correctAnswerText: q.correctAnswerText,
                                    explanation: q.explanation || '',
                                    videoSolutionUrl: q.videoSolutionUrl || '',
                                    isActive: true,
                                    createdBy: '',
                                    createdAt: '',
                                    updatedAt: '',
                                  }));
                                  setDppPdfPayload({
                                    title: item.title,
                                    subject: course.title,
                                    chapter: item.title,
                                    year: new Date().getFullYear(),
                                    setKind: 'dpp',
                                    questions: converted,
                                  });
                                } catch (err) {
                                  setDppItemError(prev => ({
                                    ...prev,
                                    [item.id]: err instanceof Error ? err.message : 'Failed to generate DPP PDF.',
                                  }));
                                } finally {
                                  setLoadingDppItemId(null);
                                }
                              }}
                              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              Practice Mode (PDF)
                            </button>
                          </div>
                        )}

                        {safeUrl && item.itemType !== 'video' && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3.5 py-2 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Open
                          </a>
                        )}
                      </div>

                      {dppItemError[item.id] && (
                        <p className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                          {dppItemError[item.id]}
                        </p>
                      )}

                      {safeUrl && item.itemType === 'video' && (
                        <VideoSolutionPlayer src={safeUrl} title={item.title} />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {activePlayerLecture && (
        <LecturePlayerModal
          courseId={course.id}
          chapterTitle={activePlayerChapter?.title || course.title}
          lecture={activePlayerLecture}
          playlist={activePlayerPlaylist}
          chapterNotes={activePlayerNotes}
          isAdmin={isAdmin}
          canEndLiveClasses={canEndLiveClasses}
          isLocked={!hasFullAccess && !activePlayerLecture.isFreePreview}
          priceLabel={isCourseFree ? 'Free' : `₹${course.price.toLocaleString('en-IN')}`}
          onBuyClick={() => setShowCheckout(true)}
          viewerName={currentUser?.name || 'Student'}
          watchedIds={watchedLectureIds}
          onToggleWatched={toggleWatchedLecture}
          onSelectLecture={lec => setActivePlayerLectureId(lec.id)}
          onClose={() => setActivePlayerLectureId(null)}
        />
      )}
      {showCheckout && (
        <CourseCheckoutModal
          course={course}
          busy={enrolling}
          onConfirm={async (payload: CheckoutConfirmPayload) => {
            setEnrolling(true);
            try {
              await enrollInCourse(course, payload.paymentMethod, {
                couponCode: payload.couponCode,
                discountApplied: payload.discountApplied,
                originalPrice: payload.originalPrice,
                pricePaid: payload.pricePaid,
                status: payload.status,
                paymentId: payload.paymentId,
                gatewayOrderId: payload.gatewayOrderId,
                utrNumber: payload.utrNumber,
              });
              setShowCheckout(false);
            } finally {
              setEnrolling(false);
            }
          }}
          onClose={() => setShowCheckout(false)}
        />
      )}
      <QuestionPdfModal payload={dppPdfPayload} onClose={() => setDppPdfPayload(null)} />
    </div>
  );
};
