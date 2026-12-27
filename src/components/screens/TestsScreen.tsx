import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EXAMS_LIST } from '../../data/mockData';
import { TestTabId } from '../../types';
import { courseMatchesExam } from '../../utils/courseMeta';
import { getBannerPreset, isSafeImageBannerUrl } from '../../utils/banners';
import { TAB_ID_TO_CATEGORY, testTabsConfigToList } from '../../utils/testTabs';
import { TestCard } from './HomeScreen';
import { ExamSelectionModal } from './ExamSelectionModal';
import {
  Search,
  FileText,
  GraduationCap,
  ChevronDown,
  ChevronRight,
  ArrowLeft,
  X,
  BookOpen,
} from 'lucide-react';

const UNCATEGORIZED_SUBJECT_KEY = '__uncategorized__';

export const TestsScreen: React.FC = () => {
  const {
    selectedExam,
    startTest,
    getFilteredTests,
    courses,
    tests,
    testSubjects,
    testTabsConfig,
  } = useApp();

  const [activeTabId, setActiveTabId] = useState<'all' | TestTabId>('all');
  const [activeFilter, setActiveFilter] = useState<'All' | 'New' | 'Attempted' | 'Unattempted'>('All');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedChapter, setSelectedChapter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [showExamModal, setShowExamModal] = useState(false);

  const activeExam = EXAMS_LIST.find(e => e.id === selectedExam) || EXAMS_LIST[0];
  const examCourses = courses.filter(c => courseMatchesExam(c, selectedExam) || selectedExam === 'other');
  const selectedCourse = examCourses.find(c => c.id === selectedCourseId) || null;
  const testsList = getFilteredTests(activeFilter);

  const enabledTabs = useMemo(
    () => testTabsConfigToList(testTabsConfig).filter(t => t.enabled),
    [testTabsConfig]
  );

  const isSubjectTabEnabled = enabledTabs.some(t => t.id === 'subject');

  useEffect(() => {
    if (activeTabId !== 'all' && !enabledTabs.some(t => t.id === activeTabId)) {
      setActiveTabId('all');
      setSelectedSubject('all');
      setSelectedChapter('all');
    }
  }, [activeTabId, enabledTabs]);

  const activeTabLabel =
    activeTabId === 'all'
      ? 'All'
      : enabledTabs.find(t => t.id === activeTabId)?.label || 'All';

  const scopedTestsForCounts = useMemo(
    () => testsList.filter(t => !selectedCourseId || t.courseId === selectedCourseId),
    [testsList, selectedCourseId]
  );

  const tabCounts = useMemo(() => {
    const counts: Record<'all' | TestTabId, number> = {
      all: 0,
      full: 0,
      part: 0,
      subject: 0,
      chapter: 0,
    };
    scopedTestsForCounts.forEach(t => {
      if (t.category === 'Full Test') counts.full += 1;
      else if (t.category === 'Part Test') counts.part += 1;
      else if (t.category === 'Subject Test') counts.subject += 1;
      else if (t.category === 'Chapter Test') counts.chapter += 1;

      if (!isSubjectTabEnabled || t.category !== 'Subject Test') {
        counts.all += 1;
      }
    });
    return counts;
  }, [scopedTestsForCounts, isSubjectTabEnabled]);

  const subjectCards = useMemo(() => {
    const map = new Map<string, { label: string; icon?: string; count: number; totalCount: number }>();

    testSubjects
      .filter(s => s.isActive && (s.examId === 'all' || s.examId === selectedExam))
      .forEach(s => {
        const label = s.name.trim();
        const key = label.toLowerCase();
        if (key && !map.has(key)) {
          map.set(key, { label, icon: s.icon, count: 0, totalCount: 0 });
        }
      });

    // Ensure subjects used in Subject Tests always appear even if not in testSubjects list
    const allExamSubjectTests = tests.filter(
      t =>
        t.category === 'Subject Test' &&
        (t.examId === selectedExam || selectedExam === 'other') &&
        (!selectedCourseId || t.courseId === selectedCourseId)
    );
    allExamSubjectTests.forEach(t => {
      const trimmed = t.subject?.trim();
      const key = trimmed ? trimmed.toLowerCase() : UNCATEGORIZED_SUBJECT_KEY;
      const label = trimmed || 'General';
      const existing = map.get(key);
      if (existing) {
        existing.totalCount += 1;
      } else {
        map.set(key, { label, count: 0, totalCount: 1 });
      }
    });

    // Count matching tests for the current status filter (All/New/Attempted/Unattempted)
    scopedTestsForCounts
      .filter(t => t.category === 'Subject Test')
      .forEach(t => {
        const trimmed = t.subject?.trim();
        const key = trimmed ? trimmed.toLowerCase() : UNCATEGORIZED_SUBJECT_KEY;
        const existing = map.get(key);
        if (existing) {
          existing.count += 1;
        }
      });

    return Array.from(map.entries())
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => {
        if (a.key === UNCATEGORIZED_SUBJECT_KEY) return 1;
        if (b.key === UNCATEGORIZED_SUBJECT_KEY) return -1;
        if (b.count !== a.count) return b.count - a.count;
        return a.label.localeCompare(b.label);
      });
  }, [testSubjects, tests, scopedTestsForCounts, selectedExam, selectedCourseId]);

  const subjectChipsForChapterTab = useMemo(() => {
    const map = new Map<string, { label: string; icon?: string }>();
    testSubjects
      .filter(s => s.isActive && (s.examId === 'all' || s.examId === selectedExam))
      .forEach(s => {
        const key = s.name.trim().toLowerCase();
        if (key && !map.has(key)) {
          map.set(key, { label: s.name.trim(), icon: s.icon });
        }
      });
    tests
      .filter(t => t.category === 'Chapter Test')
      .filter(t => t.examId === selectedExam || selectedExam === 'other')
      .filter(t => !selectedCourseId || t.courseId === selectedCourseId)
      .forEach(t => {
        if (t.subject && t.subject.trim()) {
          const key = t.subject.trim().toLowerCase();
          if (!map.has(key)) {
            map.set(key, { label: t.subject.trim() });
          }
        }
      });
    return Array.from(map.entries()).map(([key, val]) => ({ key, ...val }));
  }, [testSubjects, tests, selectedExam, selectedCourseId]);

  const chapterChips = useMemo(() => {
    if (activeTabId !== 'chapter') return [];
    const map = new Map<string, { label: string; count: number }>();
    tests
      .filter(t => t.category === 'Chapter Test')
      .filter(t => t.examId === selectedExam || selectedExam === 'other')
      .filter(t => !selectedCourseId || t.courseId === selectedCourseId)
      .filter(
        t =>
          selectedSubject === 'all' ||
          (t.subject && t.subject.trim().toLowerCase() === selectedSubject)
      )
      .forEach(t => {
        if (t.chapter && t.chapter.trim()) {
          const label = t.chapter.trim();
          const key = label.toLowerCase();
          const existing = map.get(key);
          if (existing) {
            existing.count += 1;
          } else {
            map.set(key, { label, count: 1 });
          }
        }
      });
    return Array.from(map.entries())
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [tests, selectedExam, selectedCourseId, activeTabId, selectedSubject]);

  useEffect(() => {
    if (activeTabId === 'chapter' && selectedChapter !== 'all' && !chapterChips.some(c => c.key === selectedChapter)) {
      setSelectedChapter('all');
    }
  }, [activeTabId, chapterChips, selectedChapter]);

  useEffect(() => {
    if (activeTabId === 'subject' && selectedSubject !== 'all' && !subjectCards.some(c => c.key === selectedSubject)) {
      setSelectedSubject('all');
    }
  }, [activeTabId, subjectCards, selectedSubject]);

  const activeSubjectCard =
    activeTabId === 'subject' && selectedSubject !== 'all'
      ? subjectCards.find(c => c.key === selectedSubject) || null
      : null;

  const filteredBySearch = testsList.filter(t => {
    const matchesTab =
      activeTabId === 'all'
        ? !isSubjectTabEnabled || t.category !== 'Subject Test'
        : t.category === TAB_ID_TO_CATEGORY[activeTabId];
    const matchesCourse = !selectedCourseId || t.courseId === selectedCourseId;
    const matchesSubject =
      selectedSubject === 'all' ||
      (selectedSubject === UNCATEGORIZED_SUBJECT_KEY
        ? !t.subject?.trim()
        : Boolean(t.subject && t.subject.trim().toLowerCase() === selectedSubject));
    const matchesChapter =
      activeTabId !== 'chapter' ||
      selectedChapter === 'all' ||
      (t.chapter && t.chapter.trim().toLowerCase() === selectedChapter);
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      t.title.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      (t.subject && t.subject.toLowerCase().includes(q)) ||
      (t.chapter && t.chapter.toLowerCase().includes(q));
    return matchesTab && matchesCourse && matchesSubject && matchesChapter && matchesSearch;
  });

  const showSubjectFolderGrid =
    activeTabId === 'subject' && selectedSubject === 'all' && !searchQuery.trim();

  const showChapterSubjectChips =
    activeTabId === 'chapter' && subjectChipsForChapterTab.length > 0;

  const showChapterChips = activeTabId === 'chapter' && chapterChips.length > 0;

  const formatCourseType = (type: string) => {
    switch (type) {
      case 'test-series': return 'Test Series';
      case 'full-course': return 'Full Course';
      case 'crash-course': return 'Crash Course';
      case 'revision': return 'Revision Batch';
      default: return 'Course';
    }
  };

  return (
    <div className="flex-1 px-4 sm:px-6 lg:px-10 py-5 lg:py-8 space-y-6">
      {/* Header */}
      <header className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Test Series
          </h1>
          <p className="text-sm text-slate-500">
            Full-length, part, subject-wise, and chapter-wise mock exams for {activeExam.name}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowExamModal(true)}
          className="px-4 py-2 bg-white border border-slate-200/80 hover:border-slate-300 rounded-xl text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{activeExam.shortName}</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </button>
      </header>

      {/* Published Courses & Test Series (Read-only for students) */}
      {examCourses.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-slate-900 inline-flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-emerald-600" />
              Courses &amp; Test Series
            </h2>
            {selectedCourseId && (
              <button
                type="button"
                onClick={() => setSelectedCourseId(null)}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Show all tests
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {examCourses.map(course => {
              const linkedCount = tests.filter(t => t.courseId === course.id).length;
              const isSelected = selectedCourseId === course.id;
              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => setSelectedCourseId(isSelected ? null : course.id)}
                  className={`text-left rounded-2xl border overflow-hidden transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50/70 border-emerald-500'
                      : 'bg-white border-slate-200/80 hover:border-slate-300'
                  }`}
                >
                  {course.bannerUrl && (
                    <div className={`relative h-16 w-full overflow-hidden ${getBannerPreset(course.bannerUrl).gradientClass}`}>
                      {isSafeImageBannerUrl(course.bannerUrl) && (
                        <img
                          src={course.bannerUrl}
                          alt={course.title}
                          className="w-full h-full object-cover"
                          onError={e => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent pointer-events-none" />
                    </div>
                  )}
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span>{formatCourseType(course.courseType)}</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {course.isFree ? 'Free' : `₹${course.price}`}
                      </span>
                    </div>
                    <h3 className="font-display text-sm font-bold text-slate-900 mt-1.5 line-clamp-2">
                      {course.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-2 tabular-nums">
                      {linkedCount} {linkedCount === 1 ? 'test' : 'tests'}
                      {course.durationLabel ? ` · ${course.durationLabel}` : ''}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Admin-managed Category Tabs */}
      {enabledTabs.length > 0 && (
        <div
          role="tablist"
          aria-label="Test categories"
          className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200/80 no-scrollbar"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTabId === 'all'}
            onClick={() => {
              setActiveTabId('all');
              setSelectedSubject('all');
              setSelectedChapter('all');
            }}
            className={`px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTabId === 'all'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <span>All</span>
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums ${
                activeTabId === 'all'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {tabCounts.all}
            </span>
          </button>

          {enabledTabs.map(tab => {
            const isActive = activeTabId === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveTabId(tab.id);
                  setSelectedSubject('all');
                  setSelectedChapter('all');
                }}
                className={`px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {tabCounts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Search + Segmented Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={
              activeTabId === 'subject'
                ? activeSubjectCard
                  ? `Search ${activeSubjectCard.label} tests...`
                  : `Search ${activeExam.shortName} subject tests...`
                : activeTabId === 'chapter'
                  ? `Search ${activeExam.shortName} chapter tests...`
                  : `Search ${activeExam.shortName} tests...`
            }
            className="w-full pl-10 pr-14 py-2.5 text-sm bg-white border border-slate-200/80 rounded-xl focus:border-emerald-500 text-slate-900 placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/60 rounded-xl shrink-0">
          {(['All', 'New', 'Attempted', 'Unattempted'] as const).map(filter => {
            const isActive = activeFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setActiveFilter(filter)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {filter}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chapter Wise tab: Subject & Chapter filter chips */}
      {(showChapterSubjectChips || showChapterChips) && (
        <div className="space-y-2.5">
          {showChapterSubjectChips && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setSelectedSubject('all');
                  setSelectedChapter('all');
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                  selectedSubject === 'all'
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200/80 text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                All Subjects
              </button>
              {subjectChipsForChapterTab.map(chip => {
                const active = selectedSubject === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => {
                      setSelectedSubject(chip.key);
                      setSelectedChapter('all');
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white border-slate-200/80 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {chip.icon && <span>{chip.icon}</span>}
                    <span>{chip.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {showChapterChips && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 whitespace-nowrap shrink-0 pr-1">
                <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                Chapter:
              </span>
              <button
                type="button"
                onClick={() => setSelectedChapter('all')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                  selectedChapter === 'all'
                    ? 'bg-slate-800 border-slate-800 text-white'
                    : 'bg-white border-slate-200/80 text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                All Chapters
              </button>
              {chapterChips.map(chip => {
                const active = selectedChapter === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setSelectedChapter(chip.key)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white border-slate-200/80 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span>{chip.label}</span>
                    <span
                      className={`text-[10px] font-bold tabular-nums ${
                        active ? 'text-emerald-100' : 'text-slate-400'
                      }`}
                    >
                      {chip.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Subject Wise Tab: Drill-down Subject Folder Grid OR Selected Subject Tests */}
      {showSubjectFolderGrid ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium text-slate-700">
              Select a subject to view its tests
            </span>
            <span className="tabular-nums">
              {subjectCards.length} {subjectCards.length === 1 ? 'subject' : 'subjects'} · {tabCounts.subject}{' '}
              {tabCounts.subject === 1 ? 'test' : 'tests'}
            </span>
          </div>

          {subjectCards.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-3">
              <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
              <h3 className="font-display text-base font-bold text-slate-900">
                No subjects added yet
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                Subject-wise tests for {activeExam.shortName} will appear here once added from the Admin Panel.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {subjectCards.map(card => (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => setSelectedSubject(card.key)}
                  className="group text-left bg-white border border-slate-200/80 hover:border-emerald-500 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-lg shrink-0">
                      {card.icon ? (
                        <span>{card.icon}</span>
                      ) : (
                        <BookOpen className="w-5 h-5 text-emerald-600" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate group-hover:text-emerald-700 transition-colors">
                        {card.label}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {card.count === 0
                          ? card.totalCount > 0
                            ? `0 under "${activeFilter}"`
                            : 'No tests yet'
                          : `${card.count} ${card.count === 1 ? 'subject test' : 'subject tests'}`}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0 transition-colors" />
                </button>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-3">
          {/* Subject Wise selected-subject back header + quick switcher */}
          {activeTabId === 'subject' && selectedSubject !== 'all' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3 bg-white border border-slate-200/80 rounded-2xl px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedSubject('all')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700 cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Subjects</span>
                  </button>
                  <span className="text-slate-300" aria-hidden="true">|</span>
                  <div className="inline-flex items-center gap-2 min-w-0">
                    {activeSubjectCard?.icon && (
                      <span className="text-base shrink-0">{activeSubjectCard.icon}</span>
                    )}
                    <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                      {activeSubjectCard?.label || selectedSubject}
                    </h2>
                  </div>
                </div>
                <span className="text-xs font-semibold text-emerald-700 tabular-nums shrink-0">
                  {filteredBySearch.length} {filteredBySearch.length === 1 ? 'test' : 'tests'}
                </span>
              </div>

              {subjectCards.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {subjectCards.map(card => {
                    const active = selectedSubject === card.key;
                    return (
                      <button
                        key={card.key}
                        type="button"
                        onClick={() => setSelectedSubject(card.key)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1.5 ${
                          active
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-200/80 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {card.icon && <span>{card.icon}</span>}
                        <span>{card.label}</span>
                        <span
                          className={`text-[10px] font-bold tabular-nums ${
                            active ? 'text-emerald-100' : 'text-slate-400'
                          }`}
                        >
                          {card.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Results Header & List */}
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="tabular-nums truncate">
              {selectedCourse ? `${selectedCourse.title} · ` : ''}
              {activeTabId !== 'all' ? `${activeTabLabel} · ` : ''}
              {activeTabId === 'subject' && activeSubjectCard ? `${activeSubjectCard.label} · ` : ''}
              {filteredBySearch.length} {filteredBySearch.length === 1 ? 'test' : 'tests'}
            </span>
            <span className="font-medium text-slate-700 shrink-0">{activeExam.shortName}</span>
          </div>

          {filteredBySearch.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-3">
              <FileText className="w-8 h-8 text-slate-300 mx-auto" />
              <h3 className="font-display text-base font-bold text-slate-900">No tests found</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                {activeTabId === 'subject' && activeSubjectCard
                  ? `No subject tests found in "${activeSubjectCard.label}" under "${activeFilter}" yet.`
                  : selectedCourse
                    ? `No tests are linked to "${selectedCourse.title}" under "${activeTabLabel}" / "${activeFilter}" yet.`
                    : activeTabId !== 'all'
                      ? `No ${activeTabLabel} tests match your current filters. Try switching tabs or resetting filters.`
                      : `No test matches "${activeFilter}". Try adjusting your filter or search query.`}
              </p>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                {activeTabId === 'subject' && selectedSubject !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedSubject('all')}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Back to subjects
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActiveTabId('all');
                    setActiveFilter('All');
                    setSelectedSubject('all');
                    setSelectedChapter('all');
                    setSearchQuery('');
                    setSelectedCourseId(null);
                  }}
                  className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  Reset filters
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {filteredBySearch.map(test => (
                <TestCard key={test.id} test={test} onStart={() => startTest(test.id)} />
              ))}
            </div>
          )}
        </section>
      )}

      {showExamModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl max-h-[85vh] flex flex-col">
            <ExamSelectionModal onClose={() => setShowExamModal(false)} />
          </div>
        </div>
      )}
    </div>
  );
};
