import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EXAMS_LIST } from '../../data/mockData';
import { ExamType, ManagedCourse } from '../../types';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  CreditCard,
  GraduationCap,
  Lock,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';

const COURSE_TYPE_LABEL: Record<ManagedCourse['courseType'], string> = {
  'test-series': 'Test Series',
  'full-course': 'Full Course',
  'crash-course': 'Crash Course',
  revision: 'Revision Pack',
  other: 'Program',
};

export const MyCoursesScreen: React.FC = () => {
  const { courses, enrollments, tests, enrollInCourse, openCourseDetail } = useApp();
  const [segment, setSegment] = useState<'my' | 'all'>('all');
  const [examFilter, setExamFilter] = useState<'all' | ExamType>('all');
  const [checkoutCourse, setCheckoutCourse] = useState<ManagedCourse | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'demo'>('upi');
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const enrolledIds = useMemo(
    () => new Set(enrollments.map(e => e.courseId)),
    [enrollments]
  );

  const myCoursesList = useMemo(() => {
    return courses.filter(c => enrolledIds.has(c.id));
  }, [courses, enrolledIds]);

  const filteredAllCourses = useMemo(() => {
    return courses.filter(c => examFilter === 'all' || c.examId === examFilter);
  }, [courses, examFilter]);

  const filteredMyCourses = useMemo(() => {
    return myCoursesList.filter(c => examFilter === 'all' || c.examId === examFilter);
  }, [myCoursesList, examFilter]);

  const testsByCourse = useMemo(() => {
    const map: Record<string, typeof tests> = {};
    tests.forEach(t => {
      if (t.courseId) {
        if (!map[t.courseId]) map[t.courseId] = [];
        map[t.courseId].push(t);
      }
    });
    return map;
  }, [tests]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3200);
  };

  const handleEnrollClick = async (course: ManagedCourse) => {
    if (enrolledIds.has(course.id)) {
      openCourseDetail(course.id);
      return;
    }
    if (course.isFree || course.price <= 0) {
      setEnrollingId(course.id);
      try {
        await enrollInCourse(course, 'free');
        showToast(`Enrolled in "${course.title}"`);
        setSegment('my');
        openCourseDetail(course.id);
      } finally {
        setEnrollingId(null);
      }
    } else {
      setPaymentMethod('upi');
      setCheckoutCourse(course);
    }
  };

  const handleConfirmPurchase = async () => {
    if (!checkoutCourse) return;
    setEnrollingId(checkoutCourse.id);
    try {
      await enrollInCourse(checkoutCourse, paymentMethod);
      showToast(`Unlocked "${checkoutCourse.title}" (demo checkout)`);
      const targetId = checkoutCourse.id;
      setCheckoutCourse(null);
      setSegment('my');
      openCourseDetail(targetId);
    } finally {
      setEnrollingId(null);
    }
  };

  const displayedList = segment === 'my' ? filteredMyCourses : filteredAllCourses;

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
            Learning Library
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-0.5">
            Course
          </h1>
        </div>

        {/* Segmented Control */}
        <div className="inline-flex p-1 bg-slate-200/70 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSegment('my')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer tabular-nums ${
              segment === 'my'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Enrolled ({myCoursesList.length})
          </button>
          <button
            type="button"
            onClick={() => setSegment('all')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer tabular-nums ${
              segment === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Courses ({courses.length})
          </button>
        </div>
      </div>

      {/* Exam Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={() => setExamFilter('all')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
            examFilter === 'all'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
          }`}
        >
          All Exams
        </button>
        {EXAMS_LIST.map(ex => (
          <button
            key={ex.id}
            type="button"
            onClick={() => setExamFilter(ex.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
              examFilter === ex.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            {ex.shortName}
          </button>
        ))}
      </div>

      {/* Toast Feedback */}
      {feedback && (
        <div className="flex items-center gap-2 px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-sm font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Course Grid */}
      {displayedList.length === 0 ? (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto text-slate-500">
            <GraduationCap className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            {segment === 'my'
              ? 'No enrolled courses yet'
              : courses.length === 0
              ? 'No courses published yet'
              : 'No courses for this exam yet'}
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {segment === 'my'
              ? 'Browse All Courses & Test Series to enroll in free or paid programs tailored to your exam.'
              : courses.length === 0
              ? 'Courses and test series created from the Admin Panel will appear here automatically for all exams.'
              : 'Try selecting All Exams to explore courses across other competitive exams.'}
          </p>
          {segment === 'my' && courses.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSegment('all');
                setExamFilter('all');
              }}
              className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 cursor-pointer"
            >
              Explore All Courses
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayedList.map(course => {
            const isEnrolled = enrolledIds.has(course.id);
            const examLabel = EXAMS_LIST.find(e => e.id === course.examId)?.shortName || course.examId;
            const linkedTests = testsByCourse[course.id] || [];

            return (
              <div
                key={course.id}
                onClick={isEnrolled ? () => openCourseDetail(course.id) : undefined}
                role={isEnrolled ? 'button' : undefined}
                tabIndex={isEnrolled ? 0 : undefined}
                onKeyDown={
                  isEnrolled
                    ? e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openCourseDetail(course.id);
                        }
                      }
                    : undefined
                }
                className={`bg-white border border-slate-200/80 rounded-2xl p-5 flex flex-col justify-between transition-colors hover:border-slate-300 ${
                  isEnrolled ? 'cursor-pointer' : ''
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        {examLabel} · {COURSE_TYPE_LABEL[course.courseType] || 'Program'}
                      </div>
                      <h3 className="font-display text-lg font-bold text-slate-900 leading-snug">
                        {course.title}
                      </h3>
                    </div>

                    <div className="text-right shrink-0">
                      {isEnrolled ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Enrolled
                        </span>
                      ) : course.isFree || course.price <= 0 ? (
                        <span className="text-sm font-bold text-emerald-700">Free</span>
                      ) : (
                        <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                          ₹{course.price}
                        </span>
                      )}
                    </div>
                  </div>

                  {course.description && (
                    <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
                      {course.description}
                    </p>
                  )}

                  <div className="flex items-center gap-4 text-xs text-slate-500 font-medium tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                      {linkedTests.length} {linkedTests.length === 1 ? 'Test' : 'Tests'}
                    </span>
                    {course.durationLabel && (
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {course.durationLabel}
                      </span>
                    )}
                  </div>

                  {course.highlights && course.highlights.length > 0 && (
                    <ul className="pt-1 space-y-1">
                      {course.highlights.slice(0, 3).map((hl, idx) => (
                        <li key={idx} className="text-xs text-slate-600 flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
                          <span className="truncate">{hl}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Action Footer */}
                <div className="mt-5 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={enrollingId === course.id}
                    onClick={e => {
                      e.stopPropagation();
                      handleEnrollClick(course);
                    }}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 ${
                      isEnrolled
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                        : course.isFree || course.price <= 0
                        ? 'bg-slate-900 text-white hover:bg-slate-800'
                        : 'bg-indigo-600 text-white hover:bg-indigo-700'
                    }`}
                  >
                    {isEnrolled ? (
                      <>
                        Open Course
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    ) : course.isFree || course.price <= 0 ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        {enrollingId === course.id ? 'Enrolling...' : 'Enroll Free'}
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        Buy Now · ₹{course.price}
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Checkout Modal (Clearly labeled Demo / Instant Enrollment) */}
      {checkoutCourse && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Complete Enrollment
                </h3>
                <p className="text-[11px] text-slate-500">
                  Demo checkout — instant access, no real charge
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutCourse(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                aria-label="Close checkout"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/70 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {EXAMS_LIST.find(e => e.id === checkoutCourse.examId)?.shortName || checkoutCourse.examId}
                  </div>
                  <div className="text-sm font-bold text-slate-900 truncate">
                    {checkoutCourse.title}
                  </div>
                </div>
                <div className="font-mono text-lg font-bold text-slate-900 tabular-nums shrink-0">
                  ₹{checkoutCourse.price}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">Select method</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'upi' as const, label: 'UPI', icon: Smartphone },
                    { id: 'card' as const, label: 'Card', icon: CreditCard },
                    { id: 'demo' as const, label: 'Demo Pass', icon: ShieldCheck },
                  ].map(opt => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaymentMethod(opt.id)}
                        className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                          paymentMethod === opt.id
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-start gap-2 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  Payment gateway is in preview mode. Confirming immediately unlocks this course in <strong>My Courses</strong> for your account.
                </span>
              </div>

              <button
                type="button"
                disabled={enrollingId === checkoutCourse.id}
                onClick={handleConfirmPurchase}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
              >
                {enrollingId === checkoutCourse.id
                  ? 'Unlocking...'
                  : `Confirm & Unlock (₹${checkoutCourse.price} Demo)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
