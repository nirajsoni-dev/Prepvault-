import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EXAMS_LIST } from '../../data/mockData';
import { CourseChapter, CourseItem, ManagedCourse, SubjectType } from '../../types';
import { fetchCourseChapters, fetchCourseItems, isSafeHttpUrl } from '../../firebase/adminService';
import {
  ArrowLeft,
  Bell,
  BookOpen,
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
  Play,
  RotateCcw,
  Video,
  XCircle,
  Zap,
} from 'lucide-react';

type CourseSectionId = 'subjects' | 'tests' | 'resources' | 'notices';
type ChapterContentTab = 'lecture' | 'note' | 'question';

const COURSE_TYPE_LABEL: Record<ManagedCourse['courseType'], string> = {
  'test-series': 'Test Series',
  'full-course': 'Full Course',
  'crash-course': 'Crash Course',
  revision: 'Revision Pack',
  other: 'Program',
};

const SUBJECT_LABELS: Record<SubjectType, string> = {
  physics: 'Physics',
  chemistry: 'Chemistry',
  mathematics: 'Mathematics',
  biology: 'Biology',
  english: 'English',
  reasoning: 'Reasoning',
  'general-awareness': 'General Awareness',
};

function getSafeVideoEmbed(raw?: string): { kind: 'iframe' | 'video' | 'none'; src: string } {
  if (!raw || !isSafeHttpUrl(raw)) return { kind: 'none', src: '' };
  try {
    const parsed = new URL(raw.trim());
    const host = parsed.hostname.toLowerCase();

    // Direct video files
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(parsed.pathname)) {
      return { kind: 'video', src: parsed.toString() };
    }

    // YouTube
    if (host.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${v}` };
      }
      const match = parsed.pathname.match(/^\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{6,20})/);
      if (match) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${match[1]}` };
      }
    }
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${id}` };
      }
    }

    // Vimeo
    if (host.includes('vimeo.com')) {
      const match = parsed.pathname.match(/(\d{6,14})/);
      if (match) {
        return { kind: 'iframe', src: `https://player.vimeo.com/video/${match[1]}` };
      }
    }

    return { kind: 'none', src: '' };
  } catch {
    return { kind: 'none', src: '' };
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
  } = useApp();

  const [selectedSection, setSelectedSection] = useState<CourseSectionId | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<SubjectType | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<CourseChapter | null>(null);
  const [chapterTab, setChapterTab] = useState<ChapterContentTab>('lecture');
  const [playingLectureId, setPlayingLectureId] = useState<string | null>(null);

  // Interactive chapter practice state
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [checkedQuestions, setCheckedQuestions] = useState<Record<string, boolean>>({});

  // Firestore course content state
  const [chapters, setChapters] = useState<CourseChapter[]>([]);
  const [items, setItems] = useState<CourseItem[]>([]);
  const [loadingContent, setLoadingContent] = useState(false);

  const course = courses.find(c => c.id === activeCourseId);
  const isEnrolled = course ? enrollments.some(e => e.courseId === course.id) : false;

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!course?.id) {
        setChapters([]);
        setItems([]);
        return;
      }
      setLoadingContent(true);
      const [ch, it] = await Promise.all([
        fetchCourseChapters(course.id),
        fetchCourseItems(course.id),
      ]);
      if (!cancelled) {
        setChapters(ch);
        setItems(it);
        setLoadingContent(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [course?.id]);

  // Reset nested selection when switching course
  useEffect(() => {
    setSelectedSection(null);
    setSelectedSubject(null);
    setSelectedChapter(null);
    setPlayingLectureId(null);
    setSelectedAnswers({});
    setCheckedQuestions({});
  }, [activeCourseId]);

  const examInfo = useMemo(
    () => (course ? EXAMS_LIST.find(e => e.id === course.examId) : undefined),
    [course]
  );

  const linkedTests = useMemo(() => {
    if (!course) return [];
    return tests.filter(t => t.courseId === course.id);
  }, [course, tests]);

  const courseSubjects = useMemo(() => {
    if (!course) return [];
    const examSubjects = examInfo?.subjects || [];
    const chapterSubjects = chapters.map(c => c.subject);
    const merged = Array.from(new Set([...examSubjects, ...chapterSubjects]));
    return merged.map(sub => {
      const subChapters = chapters.filter(c => c.subject === sub);
      const subResources = items.filter(
        i => i.subject === sub && (i.itemType === 'resource' || (i.itemType === 'note' && isSafeHttpUrl(i.url)))
      );
      return {
        subject: sub,
        label: SUBJECT_LABELS[sub] || sub,
        chapters: subChapters,
        resourceCount: subResources.length,
      };
    });
  }, [course, examInfo, chapters, items]);

  const courseNotices = useMemo(() => {
    if (!course) return [];
    return announcements.filter(
      a => a.isActive && (a.targetExam === 'all' || a.targetExam === course.examId)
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

  const goBackToCourses = () => {
    setCurrentScreen('main');
    setActiveTab('courses');
  };

  const handleBack = () => {
    if (selectedChapter) {
      setSelectedChapter(null);
      setPlayingLectureId(null);
      return;
    }
    if (selectedSubject) {
      setSelectedSubject(null);
      return;
    }
    if (selectedSection) {
      setSelectedSection(null);
      return;
    }
    goBackToCourses();
  };

  const openChapter = (ch: CourseChapter) => {
    setSelectedChapter(ch);
    setPlayingLectureId(null);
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
      subtitle: 'Exam alerts, updates & announcements',
      count: courseNotices.length,
      icon: Bell,
      tint: 'bg-amber-50 text-amber-600',
    },
  ];

  // Dynamic breadcrumb / header title
  let headerEyebrow = `${examInfo?.shortName || course.examId} · ${COURSE_TYPE_LABEL[course.courseType] || 'Program'}`;
  let headerTitle = course.title;
  if (selectedSection === 'subjects') {
    if (selectedChapter) {
      headerEyebrow = `${SUBJECT_LABELS[selectedChapter.subject]} · Chapter ${selectedChapter.orderIndex}`;
      headerTitle = selectedChapter.title;
    } else if (selectedSubject) {
      headerEyebrow = `${course.title} · Subjects`;
      headerTitle = SUBJECT_LABELS[selectedSubject];
    } else {
      headerEyebrow = course.title;
      headerTitle = 'Subjects';
    }
  } else if (selectedSection === 'resources') {
    if (selectedChapter) {
      headerEyebrow = `Resources · ${SUBJECT_LABELS[selectedChapter.subject]}`;
      headerTitle = selectedChapter.title;
    } else if (selectedSubject) {
      headerEyebrow = `${course.title} · Resource Folders`;
      headerTitle = SUBJECT_LABELS[selectedSubject];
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
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block truncate">
            {headerEyebrow}
          </span>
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
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-3">
              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-bold text-slate-900 leading-snug">
                  {course.title}
                </h2>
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
            </div>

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
                  No chapters added for {SUBJECT_LABELS[selectedSubject]} yet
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
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => openChapter(ch)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 text-left transition-colors cursor-pointer group"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                          {ch.orderIndex}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                            {ch.title}
                          </div>
                          {ch.summary && (
                            <p className="text-xs text-slate-500 line-clamp-1">{ch.summary}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-500 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Video className="w-3 h-3 text-rose-500" />
                              {lecCount} Lectures
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <FileText className="w-3 h-3 text-sky-600" />
                              {noteCount} Notes
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <HelpCircle className="w-3 h-3 text-emerald-600" />
                              {qCount} Practice Qs
                            </span>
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

        {/* CHAPTER DETAIL: Lectures | Notes | Practice Questions */}
        {selectedSection === 'subjects' && selectedChapter && (
          <div className="space-y-4">
            {selectedChapter.summary && (
              <p className="text-xs text-slate-600 bg-white border border-slate-200/80 rounded-2xl px-4 py-3 leading-relaxed">
                {selectedChapter.summary}
              </p>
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
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center space-y-1.5">
                    <Video className="w-6 h-6 text-slate-400 mx-auto" />
                    <p className="text-sm font-semibold text-slate-900">No lectures uploaded yet</p>
                    <p className="text-xs text-slate-500">
                      Video lectures added for this chapter from the Admin Panel will play right here.
                    </p>
                  </div>
                ) : (
                  chapterLectures.map(lec => {
                    const embed = getSafeVideoEmbed(lec.url);
                    const isPlaying = playingLectureId === lec.id;
                    const safeUrl = isSafeHttpUrl(lec.url) ? lec.url : '';
                    return (
                      <div key={lec.id} className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
                        <div className="p-4 sm:p-5 flex items-start justify-between gap-4">
                          <div className="min-w-0 space-y-1">
                            <div className="text-[11px] font-mono text-slate-500">
                              Lecture {lec.orderIndex}
                              {lec.durationLabel ? ` · ${lec.durationLabel}` : ''}
                            </div>
                            <h3 className="text-sm font-bold text-slate-900">{lec.title}</h3>
                            {lec.body && (
                              <p className="text-xs text-slate-600 leading-relaxed">{lec.body}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {embed.kind !== 'none' && (
                              <button
                                type="button"
                                onClick={() => setPlayingLectureId(isPlaying ? null : lec.id)}
                                className="px-3 py-2 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Play className="w-3 h-3 fill-current" />
                                {isPlaying ? 'Hide' : 'Watch'}
                              </button>
                            )}
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Open
                              </a>
                            )}
                          </div>
                        </div>

                        {isPlaying && embed.kind === 'iframe' && (
                          <div className="aspect-video w-full bg-slate-950 border-t border-slate-200">
                            <iframe
                              src={embed.src}
                              title={lec.title}
                              className="w-full h-full"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          </div>
                        )}
                        {isPlaying && embed.kind === 'video' && (
                          <div className="w-full bg-slate-950 border-t border-slate-200">
                            <video controls src={embed.src} className="w-full max-h-[380px]" />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Notes Tab */}
            {chapterTab === 'note' && (
              <div className="space-y-3">
                {chapterNotes.length === 0 ? (
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center space-y-1.5">
                    <FileText className="w-6 h-6 text-slate-400 mx-auto" />
                    <p className="text-sm font-semibold text-slate-900">No notes added yet</p>
                    <p className="text-xs text-slate-500">
                      Chapter notes and downloadable PDF links added in the Admin Panel will appear here.
                    </p>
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
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center space-y-1.5">
                    <HelpCircle className="w-6 h-6 text-slate-400 mx-auto" />
                    <p className="text-sm font-semibold text-slate-900">No practice questions added yet</p>
                    <p className="text-xs text-slate-500">
                      Add chapter-wise MCQs from the Admin Panel under Course Content → Practice Qs.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 tabular-nums">
                        Checked: {practiceStats.checked}/{practiceStats.total} · Correct: {practiceStats.correct}
                      </span>
                      {practiceStats.checked > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAnswers({});
                            setCheckedQuestions({});
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reset
                        </button>
                      )}
                    </div>

                    {chapterQuestions.map((q, idx) => {
                      const picked = selectedAnswers[q.id];
                      const isChecked = Boolean(checkedQuestions[q.id]);
                      const correctId = (q.correctAnswerText || 'a').toLowerCase();
                      const isRight = isChecked && (picked || '').toLowerCase() === correctId;

                      return (
                        <div key={q.id} className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-3.5">
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm font-semibold text-slate-900 leading-relaxed">
                              <span className="font-mono text-slate-400 mr-2">Q{idx + 1}.</span>
                              {q.title}
                            </p>
                            <span className="text-[11px] font-mono text-slate-500 shrink-0 tabular-nums">
                              +{q.marks ?? 4} / -{q.negativeMarks ?? 1}
                            </span>
                          </div>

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
                              className={`rounded-xl p-3 text-xs space-y-1 ${
                                isRight ? 'bg-emerald-50 text-emerald-950' : 'bg-rose-50 text-rose-950'
                              }`}
                            >
                              <div className="font-bold">
                                {isRight
                                  ? 'Correct answer!'
                                  : `Incorrect · Correct option is ${correctId.toUpperCase()}`}
                              </div>
                              {q.body && <p className="text-slate-700 leading-relaxed">{q.body}</p>}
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
                  No chapter folders in {SUBJECT_LABELS[selectedSubject]} yet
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
              <div className="p-10 text-center space-y-1.5">
                <FileText className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-900">Folder is empty</p>
                <p className="text-xs text-slate-500">
                  Add PDFs, formula sheets, slides, or links for this chapter from Admin Panel → Course Content → Resources.
                </p>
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
                      onClick={() => startTest(t.id)}
                      className={`px-4 py-2.5 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                        activeAttempt
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-slate-900 hover:bg-emerald-600 text-white'
                      }`}
                    >
                      <span>{pastResult ? 'Retake' : activeAttempt ? 'Resume' : 'Start Test'}</span>
                      <Play className="w-3 h-3 fill-current" />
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
          <div className="space-y-3">
            {courseNotices.length === 0 ? (
              <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center space-y-1.5">
                <Bell className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-900">No notices right now</p>
                <p className="text-xs text-slate-500">
                  Important updates and announcements for {examInfo?.shortName || course.examId} will show up here.
                </p>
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
        )}
      </div>
    </div>
  );
};
