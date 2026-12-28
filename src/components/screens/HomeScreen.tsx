import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Logo } from '../common/Logo';
import { EXAMS_LIST } from '../../data/mockData';
import { BatchNotice, SubjectType, Test } from '../../types';
import { fetchBatchNotices } from '../../firebase/adminService';
import { formatBlogDate } from '../../firebase/blogService';
import { getBannerPreset, isSafeImageBannerUrl } from '../../utils/banners';
import {
  Archive,
  ChevronRight,
  Play,
  Clock,
  Atom,
  FlaskConical,
  Calculator,
  Dna,
  Languages,
  BrainCircuit,
  ArrowRight,
  Mail,
  Newspaper,
  Trophy,
  Flame,
  BarChart3,
  Zap,
  X,
} from 'lucide-react';
import { ExamSelectionModal } from './ExamSelectionModal';
import { ExamCountdownTimer } from '../home/ExamCountdownTimer';
import { StreakProgressCard } from '../home/StreakProgressCard';
import { StreakSystemModal } from '../modals/StreakSystemModal';
import { DailyStreakChallengesCard } from '../home/DailyStreakChallengesCard';
import { WeeklyGoalsPlanner } from '../home/WeeklyGoalsPlanner';
import { StreakRewardsModal } from '../modals/StreakRewardsModal';
import { HomeBannerSlider } from '../home/HomeBannerSlider';

export const HomeScreen: React.FC = () => {
  const {
    currentUser,
    selectedExam,
    startTest,
    resumeTest,
    getLastUnfinishedTest,
    getRecommendedTests,
    getLatestTests,
    setActiveTab,
    setCurrentScreen,
    startPracticeTopic,
    announcements,
    homeBanners,
    blogPosts,
    openBlog,
    openCourseDetail,
    studentNotices,
    markStudentNoticeAsRead,
    enrollments,
    courses,
    topics,
    pyqs,
    openPracticePyq,
  } = useApp();

  const [dismissedAnnIds, setDismissedAnnIds] = useState<string[]>([]);
  const [batchFeed, setBatchFeed] = useState<Array<BatchNotice & { courseTitle: string }>>([]);

  const activeEnrolledCourseIds = useMemo(
    () => enrollments.filter(e => e.status !== 'revoked' && e.status !== 'pending').map(e => e.courseId),
    [enrollments]
  );

  useEffect(() => {
    let cancelled = false;
    if (activeEnrolledCourseIds.length === 0) {
      setBatchFeed([]);
      return;
    }
    Promise.all(
      activeEnrolledCourseIds.slice(0, 6).map(async cId => {
        const list = await fetchBatchNotices(cId, 5);
        const title = courses.find(c => c.id === cId)?.title || 'Enrolled Batch';
        return list.filter(n => n.isActive).map(n => ({ ...n, courseTitle: title }));
      })
    ).then(chunks => {
      if (!cancelled) {
        const merged = chunks.flat().sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setBatchFeed(merged.slice(0, 3));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeEnrolledCourseIds.join(','), courses.length]);

  const unreadPersonalNotices = studentNotices.filter(n => !n.isRead);
  const visibleBatchNotices = batchFeed.filter(n => !dismissedAnnIds.includes(n.id));
  const visibleAnnouncements = announcements.filter(
    a => a.isActive && !dismissedAnnIds.includes(a.id) && (a.targetExam === 'all' || a.targetExam === selectedExam)
  );
  const visibleHomeBanners = useMemo(
    () =>
      homeBanners
        .filter(b => b.isActive && (b.targetExam === 'all' || b.targetExam === selectedExam))
        .slice(0, 6),
    [homeBanners, selectedExam]
  );

  const [showExamModal, setShowExamModal] = useState(false);
  const [showStreakModal, setShowStreakModal] = useState(false);
  const [showRewardsModal, setShowRewardsModal] = useState(false);

  const activeExamInfo = EXAMS_LIST.find(e => e.id === selectedExam) || EXAMS_LIST[0];
  const unfinishedTest = getLastUnfinishedTest();
  const recommendedTests = getRecommendedTests();
  const latestTests = getLatestTests();

  const examPyqCards = useMemo(() => {
    const scoped = pyqs.filter(q => q.isActive && q.examId === selectedExam);
    const groups = new Map<string, { subject: string; year: number; count: number; chapters: Set<string> }>();
    scoped.forEach(q => {
      const key = `${q.subject.trim().toLowerCase()}__${q.year}`;
      const existing = groups.get(key);
      if (existing) {
        existing.count += 1;
        existing.chapters.add(q.chapter);
      } else {
        groups.set(key, {
          subject: q.subject.trim(),
          year: q.year,
          count: 1,
          chapters: new Set([q.chapter]),
        });
      }
    });
    return Array.from(groups.values())
      .sort((a, b) => b.year - a.year || b.count - a.count)
      .slice(0, 6);
  }, [pyqs, selectedExam]);

  const quickSubjects: { id: SubjectType; name: string; icon: React.ElementType; tint: string }[] = [
    { id: 'physics', name: 'Physics', icon: Atom, tint: 'text-indigo-600 bg-indigo-50' },
    { id: 'chemistry', name: 'Chemistry', icon: FlaskConical, tint: 'text-amber-600 bg-amber-50' },
    { id: 'mathematics', name: 'Mathematics', icon: Calculator, tint: 'text-sky-600 bg-sky-50' },
    { id: 'biology', name: 'Biology', icon: Dna, tint: 'text-emerald-600 bg-emerald-50' },
    { id: 'english', name: 'English', icon: Languages, tint: 'text-violet-600 bg-violet-50' },
    { id: 'reasoning', name: 'Reasoning', icon: BrainCircuit, tint: 'text-rose-600 bg-rose-50' },
  ];

  const handleQuickPractice = (subject: SubjectType) => {
    const topic = topics.find(t => t.subject === subject) || topics[0];
    if (topic) {
      startPracticeTopic(topic);
    } else {
      setActiveTab('practice');
    }
  };

  const firstName = (currentUser?.name || 'Student').split(' ')[0];

  return (
    <div className="flex-1 px-4 sm:px-6 lg:px-10 py-5 lg:py-8 space-y-6 lg:space-y-8">
      {/* Mobile-only compact brand header */}
      <div className="flex lg:hidden items-center justify-between gap-3">
        <Logo size="sm" />
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCurrentScreen('gmail')}
            className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 text-slate-600 hover:text-slate-900 flex items-center justify-center cursor-pointer"
            aria-label="Exam notices"
          >
            <Mail className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowExamModal(true)}
            className="h-10 px-3 bg-white border border-slate-200/80 rounded-xl text-xs font-semibold text-slate-800 flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <span>{activeExamInfo.shortName}</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </button>
        </div>
      </div>

      {/* Greeting Row */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-500">
            {activeExamInfo.name} · {(currentUser?.xp ?? 0).toLocaleString()} XP
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Welcome back, {firstName}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setCurrentScreen('analytics')}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
          >
            <BarChart3 className="w-3.5 h-3.5 text-emerald-400" />
            View Analytics
          </button>
          <button
            type="button"
            onClick={() => setShowRewardsModal(true)}
            className="hidden sm:inline-flex px-4 py-2 bg-white border border-slate-200/80 hover:border-slate-300 rounded-xl text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap cursor-pointer items-center gap-1.5"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-600" />
            Rewards &amp; XP
          </button>
          <button
            type="button"
            onClick={() => setShowExamModal(true)}
            className="hidden lg:inline-flex px-4 py-2 bg-white border border-slate-200/80 hover:border-slate-300 rounded-xl text-xs font-semibold text-slate-800 transition-colors whitespace-nowrap cursor-pointer items-center gap-1.5"
          >
            <span>{activeExamInfo.shortName}</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </button>
        </div>
      </header>

      {/* Rectangular Front-Page Slider (1–6 Admin-Managed Banners) */}
      {visibleHomeBanners.length > 0 && (
        <HomeBannerSlider
          banners={visibleHomeBanners}
          onOpenCourse={openCourseDetail}
          onOpenBlog={postId => openBlog(postId)}
        />
      )}

      {/* Direct Personal Notices (Strictly private to this student) */}
      {unreadPersonalNotices.slice(0, 2).map(n => (
        <div
          key={n.id}
          className="rounded-2xl px-4 py-3.5 border bg-indigo-50/80 border-indigo-200 text-indigo-950 flex items-start justify-between gap-4"
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="truncate">{n.title}</span>
              <span className="font-medium text-indigo-700 shrink-0">· Personal</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{n.message}</p>
          </div>
          <button
            type="button"
            onClick={() => markStudentNoticeAsRead(n.id)}
            className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 shrink-0 cursor-pointer"
          >
            Mark read
          </button>
        </div>
      ))}

      {/* Enrolled Batch Notices */}
      {visibleBatchNotices.slice(0, 2).map(n => (
        <div
          key={n.id}
          className={`rounded-2xl px-4 py-3.5 border flex items-start justify-between gap-4 ${
            n.priority === 'urgent'
              ? 'bg-rose-50/80 border-rose-200 text-rose-950'
              : n.priority === 'important'
                ? 'bg-amber-50/80 border-amber-200 text-amber-950'
                : 'bg-sky-50/70 border-sky-200 text-slate-900'
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="truncate">{n.title}</span>
              <span className="font-medium text-slate-600 shrink-0">· {n.courseTitle}</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setDismissedAnnIds(prev => [...prev, n.id])}
            className="p-1 text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer"
            aria-label="Dismiss batch notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}

      {/* Targeted Public / Exam Notices */}
      {visibleAnnouncements.slice(0, 2).map(ann => (
        <div
          key={ann.id}
          className={`rounded-2xl px-4 py-3.5 border flex items-start justify-between gap-4 ${
            ann.priority === 'urgent'
              ? 'bg-rose-50/80 border-rose-200 text-rose-950'
              : ann.priority === 'important'
              ? 'bg-amber-50/80 border-amber-200 text-amber-950'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className="truncate">{ann.title}</span>
              <span className="font-normal text-slate-500 shrink-0">
                · {ann.targetExam === 'all' ? 'All Students' : EXAMS_LIST.find(e => e.id === ann.targetExam)?.shortName || ann.targetExam}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{ann.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setDismissedAnnIds(prev => [...prev, ann.id])}
            className="p-1 text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer"
            aria-label="Dismiss announcement"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}

      {/* Primary Hero Split: Countdown (Focal Anchor) + Streak Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 flex flex-col">
          <ExamCountdownTimer />
        </div>
        <div className="lg:col-span-5 flex flex-col">
          <StreakProgressCard />
        </div>
      </div>

      {/* Full-Width 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setCurrentScreen('analytics')}
          className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl p-4 text-left transition-colors cursor-pointer"
        >
          <span className="text-xs text-slate-500 font-medium block">Tests Attempted</span>
          <span className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1 block">
            {currentUser?.testsAttempted ?? 0}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentScreen('analytics')}
          className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl p-4 text-left transition-colors cursor-pointer"
        >
          <span className="text-xs text-slate-500 font-medium block">Average Score</span>
          <span className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1 block">
            {currentUser?.averageScore ?? 0}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentScreen('analytics')}
          className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl p-4 text-left transition-colors cursor-pointer"
        >
          <span className="text-xs text-slate-500 font-medium block">Accuracy</span>
          <span className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-1 block">
            {currentUser?.accuracy ?? 0}%
          </span>
        </button>

        <button
          type="button"
          onClick={() => setShowStreakModal(true)}
          className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl p-4 text-left transition-colors cursor-pointer"
        >
          <span className="text-xs text-slate-500 font-medium block">Study Streak</span>
          <span className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1 flex items-center gap-1.5">
            {currentUser?.streakDays ?? 0} {(currentUser?.streakDays ?? 0) === 1 ? 'day' : 'days'}
            <Flame className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0" />
          </span>
        </button>
      </div>

      {/* Front-Page Student Custom Daily Goals & 1-Week Task Planner */}
      <WeeklyGoalsPlanner />

      {/* Continue Unfinished Test */}
      {unfinishedTest && (
        <section className="bg-white border border-emerald-500/40 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-emerald-700">In progress</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {Math.floor(unfinishedTest.attempt.timeRemainingSeconds / 60)}m left
              </span>
            </div>
            <h3 className="font-display text-base font-bold text-slate-900 truncate">
              {unfinishedTest.test.title}
            </h3>
            <p className="text-xs text-slate-500 tabular-nums">
              {unfinishedTest.test.totalQuestions} questions · {unfinishedTest.test.totalMarks} marks · {unfinishedTest.test.difficulty}
            </p>
          </div>

          <button
            type="button"
            onClick={() => resumeTest(unfinishedTest.test.id)}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Resume Test
          </button>
        </section>
      )}

      {/* Quick Practice by Subject */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900">Quick practice</h2>
          <button
            type="button"
            onClick={() => setActiveTab('practice')}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
          >
            All topics
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {quickSubjects.map(sub => {
            const Icon = sub.icon;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => handleQuickPractice(sub.id)}
                className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl p-4 text-left transition-all duration-150 hover:-translate-y-0.5 cursor-pointer group"
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-3 ${sub.tint}`}>
                  <Icon className="w-[18px] h-[18px]" />
                </div>
                <span className="block text-sm font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors">
                  {sub.name}
                </span>
                <span className="text-xs text-slate-500">Practice set</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Previous Year Questions (PYQ) Archive */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4 text-indigo-600" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              Previous Year Questions (PYQ)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => openPracticePyq({ mode: 'pyq' })}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            Open PYQ Archive
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {examPyqCards.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-2xl px-5 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-slate-800">
                No {activeExamInfo.shortName} PYQs uploaded yet
              </p>
              <p className="text-xs text-slate-500">
                Subject, chapter &amp; year-wise PYQs added in the Admin Panel appear right here and inside Practice.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openPracticePyq({ mode: 'pyq' })}
              className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              Browse Archive
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {examPyqCards.map(card => (
              <button
                key={`${card.subject}-${card.year}`}
                type="button"
                onClick={() =>
                  openPracticePyq({
                    mode: 'pyq',
                    subject: card.subject,
                    year: card.year,
                  })
                }
                className="bg-white border border-slate-200/80 hover:border-indigo-300 rounded-2xl p-4 text-left transition-all hover:-translate-y-0.5 cursor-pointer group flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-indigo-700">
                    <span className="font-mono">{card.year}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-500 font-medium truncate">{activeExamInfo.shortName}</span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-slate-900 group-hover:text-indigo-700 transition-colors truncate">
                    {card.subject}
                  </h3>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {card.count} {card.count === 1 ? 'question' : 'questions'} · {card.chapters.size} {card.chapters.size === 1 ? 'chapter' : 'chapters'}
                  </p>
                </div>
                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                  <Play className="w-3.5 h-3.5 fill-current" />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Recommended Tests + Daily Challenges Split on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Recommended for {activeExamInfo.shortName}
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('tests')}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
            >
              See all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {recommendedTests.length > 0 ? (
              recommendedTests.slice(0, 3).map(test => (
                <TestCard key={test.id} test={test} onStart={() => startTest(test.id)} />
              ))
            ) : (
              <div className="bg-white border border-slate-200/80 rounded-2xl p-6 text-center space-y-1.5">
                <p className="text-sm font-semibold text-slate-800">
                  No tests published for {activeExamInfo.shortName} yet
                </p>
                <p className="text-xs text-slate-500">
                  Tests added for {activeExamInfo.shortName} will appear here automatically.
                </p>
              </div>
            )}
          </div>

          {latestTests.length > 0 && (
            <div className="pt-4 space-y-3">
              <h2 className="font-display text-lg font-bold text-slate-900">Recently added</h2>
              <div className="space-y-3">
                {latestTests.slice(0, 2).map(test => (
                  <TestCard key={test.id} test={test} onStart={() => startTest(test.id)} />
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-slate-900">Daily goals</h2>
          <DailyStreakChallengesCard />
        </section>
      </div>

      {/* Latest Information & Blog Preview */}
      {blogPosts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Newspaper className="w-4 h-4 text-emerald-600" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                Information &amp; Blog
              </h2>
            </div>
            <button
              type="button"
              onClick={() => openBlog()}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              Open Blog
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {blogPosts.slice(0, 3).map(post => {
              const preset = getBannerPreset(post.coverBanner);
              const safeImg = isSafeImageBannerUrl(post.coverBanner);
              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => openBlog(post.id)}
                  className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl overflow-hidden text-left flex flex-col transition-colors group cursor-pointer"
                >
                  <div className={`relative aspect-[16/9] w-full overflow-hidden ${preset.gradientClass}`}>
                    {safeImg && (
                      <img
                        src={post.coverBanner}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        onError={e => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col gap-1.5">
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                      <span className="font-semibold text-emerald-700">{post.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatBlogDate(post.updatedAt || post.createdAt)}</span>
                    </div>
                    <h3 className="font-display text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug line-clamp-2">
                      {post.title}
                    </h3>
                    {post.subtitle && (
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                        {post.subtitle}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Modals */}
      {showExamModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl max-h-[85vh] flex flex-col">
            <ExamSelectionModal onClose={() => setShowExamModal(false)} />
          </div>
        </div>
      )}

      {showStreakModal && (
        <StreakSystemModal onClose={() => setShowStreakModal(false)} />
      )}

      {showRewardsModal && (
        <StreakRewardsModal onClose={() => setShowRewardsModal(false)} />
      )}
    </div>
  );
};

export const TestCard: React.FC<{ test: Test; onStart: () => void }> = ({ test, onStart }) => {
  const { results, attempts } = useApp();

  const pastResult = results.find(r => r.testId === test.id);
  const activeAttempt = Object.values(attempts).find(a => a.testId === test.id && !a.isCompleted);

  const categoryLabel = test.category === 'Full Test' ? 'Full Syllabus' : test.category;

  return (
    <div className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl overflow-hidden transition-colors">
      {test.bannerUrl && (
        <div className={`relative h-20 w-full overflow-hidden ${getBannerPreset(test.bannerUrl).gradientClass}`}>
          {isSafeImageBannerUrl(test.bannerUrl) && (
            <img
              src={test.bannerUrl}
              alt={test.title}
              className="w-full h-full object-cover"
              onError={e => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent pointer-events-none" />
          {(test.subject || test.chapter) && (
            <span className="absolute bottom-2 left-4 text-[10px] font-semibold text-white bg-slate-950/60 backdrop-blur-xs px-2 py-0.5 rounded-md max-w-[calc(100%-2rem)] truncate">
              {[test.subject, test.chapter].filter(Boolean).join(' · ')}
            </span>
          )}
        </div>
      )}

      <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-emerald-700">{categoryLabel}</span>
            {test.subject && !test.bannerUrl && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-700">{test.subject}</span>
              </>
            )}
            {test.chapter && !test.bannerUrl && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-600">{test.chapter}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{test.difficulty}</span>
            {test.isNew && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-700">New</span>
              </>
            )}
          </div>

          <h3 className="font-display text-base font-semibold text-slate-900 leading-snug">
            {test.title}
          </h3>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
            <span>{test.totalQuestions} questions</span>
            <span aria-hidden="true">·</span>
            <span>{test.durationMinutes} min</span>
            <span aria-hidden="true">·</span>
            <span>{test.totalMarks} marks</span>
            {pastResult ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-slate-800">
                  Best {pastResult.score}/{pastResult.maxMarks} ({pastResult.percentage}%)
                </span>
              </>
            ) : activeAttempt ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-700">In progress</span>
              </>
            ) : null}
          </div>

          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 pt-0.5 tabular-nums">
            <Zap className="w-3 h-3 fill-amber-500 text-amber-500" />
            <span>Up to {test.xpReward ?? 100} XP</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onStart}
          className={`px-4 py-2.5 text-xs font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
            activeAttempt
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : 'bg-slate-900 hover:bg-emerald-600 text-white'
          }`}
        >
          <span>{pastResult ? 'Retake' : activeAttempt ? 'Resume' : 'Start Test'}</span>
          <Play className="w-3 h-3 fill-current" />
        </button>
      </div>
    </div>
  );
};
