import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EXAMS_LIST } from '../../data/mockData';
import { ExamType, ManagedCourse } from '../../types';
import { courseMatchesExam, formatCourseExamsLabel } from '../../utils/courseMeta';
import { getBannerPreset, isSafeImageBannerUrl } from '../../utils/banners';
import { getBatchDisplayCode } from '../../utils/identifiers';
import { CheckoutConfirmPayload, CourseCheckoutModal } from '../course/CourseCheckoutModal';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  Radio,
  Tag,
} from 'lucide-react';

const COURSE_TYPE_LABEL: Record<ManagedCourse['courseType'], string> = {
  'test-series': 'Test Series',
  'full-course': 'Full Batch',
  'crash-course': 'Crash Course',
  revision: 'Revision Pack',
  other: 'Program',
};

function getDiscountPct(course: ManagedCourse): number {
  if (course.isFree || course.price <= 0) return 0;
  const mrp = course.originalPrice || 0;
  if (mrp <= course.price) return 0;
  return Math.round(((mrp - course.price) / mrp) * 100);
}

export const MyCoursesScreen: React.FC = () => {
  const { courses, enrollments, tests, enrollInCourse, openCourseDetail } = useApp();
  const [segment, setSegment] = useState<'my' | 'all'>('all');
  const [examFilter, setExamFilter] = useState<'all' | ExamType>('all');
  const [checkoutCourse, setCheckoutCourse] = useState<ManagedCourse | null>(null);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const enrolledIds = useMemo(
    () => new Set(enrollments.filter(e => e.status !== 'revoked' && e.status !== 'pending').map(e => e.courseId)),
    [enrollments]
  );

  const pendingIds = useMemo(
    () => new Set(enrollments.filter(e => e.status === 'pending').map(e => e.courseId)),
    [enrollments]
  );

  const myCoursesList = useMemo(() => {
    return courses.filter(c => enrolledIds.has(c.id));
  }, [courses, enrolledIds]);

  const filteredAllCourses = useMemo(() => {
    return courses.filter(c => examFilter === 'all' || courseMatchesExam(c, examFilter));
  }, [courses, examFilter]);

  const filteredMyCourses = useMemo(() => {
    return myCoursesList.filter(c => examFilter === 'all' || courseMatchesExam(c, examFilter));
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
    if (pendingIds.has(course.id)) {
      showToast(`Payment verification pending for "${course.title}". Admin will unlock access shortly.`);
      return;
    }
    if (course.enrollmentsEnabled === false) {
      showToast(`Enrollments for "${course.title}" are currently paused.`);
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
      setCheckoutCourse(course);
    }
  };

  const handleConfirmPurchase = async (payload: CheckoutConfirmPayload) => {
    if (!checkoutCourse) return;
    setEnrollingId(checkoutCourse.id);
    try {
      await enrollInCourse(checkoutCourse, payload.paymentMethod, {
        couponCode: payload.couponCode,
        discountApplied: payload.discountApplied,
        originalPrice: payload.originalPrice,
        pricePaid: payload.pricePaid,
        status: payload.status,
        paymentId: payload.paymentId,
        gatewayOrderId: payload.gatewayOrderId,
        utrNumber: payload.utrNumber,
      });
      const targetId = checkoutCourse.id;
      const title = checkoutCourse.title;
      setCheckoutCourse(null);
      if (payload.status === 'pending') {
        showToast(`UTR submitted for "${title}". Batch unlocks once admin verifies payment.`);
      } else {
        showToast(`Unlocked "${title}"`);
        setSegment('my');
        openCourseDetail(targetId);
      }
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
          <p className="text-xs font-medium text-slate-500">Batches &amp; Test Series</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-0.5">
            Courses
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
            My Batches ({myCoursesList.length})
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
            Explore All ({courses.length})
          </button>
        </div>
      </div>

      {/* Exam Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={() => setExamFilter('all')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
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
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
              examFilter === ex.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            {ex.shortName}
          </button>
        ))}
      </div>

      {/* Feedback */}
      {feedback && (
        <div className="flex items-center gap-2 px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-sm font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* PW-Style Batch Cards Grid */}
      {displayedList.length === 0 ? (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto text-slate-500">
            <GraduationCap className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            {segment === 'my'
              ? 'No enrolled batches yet'
              : courses.length === 0
              ? 'No batches published yet'
              : 'No batches for this exam yet'}
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {segment === 'my'
              ? 'Explore live batches and test series tailored to your target exam.'
              : courses.length === 0
              ? 'Courses and live batches published from the Admin Panel appear here automatically.'
              : 'Switch to All Exams to browse batches across other exams.'}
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
              Explore All Batches
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayedList.map((course, idx) => {
            const isEnrolled = enrolledIds.has(course.id);
            const isPending = pendingIds.has(course.id);
            const examLabel = formatCourseExamsLabel(course);
            const displayBatchCode = getBatchDisplayCode(course, idx + 1);
            const linkedTests = testsByCourse[course.id] || [];
            const isFree = course.isFree || course.price <= 0;
            const discountPct = getDiscountPct(course);
            const paused = !isEnrolled && !isPending && course.enrollmentsEnabled === false;

            return (
              <div
                key={course.id}
                className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden flex flex-col justify-between transition-colors hover:border-slate-300"
              >
                {/* Batch Banner Header */}
                <div className={`relative overflow-hidden px-5 py-4 text-white ${getBannerPreset(course.bannerUrl).gradientClass}`}>
                  {isSafeImageBannerUrl(course.bannerUrl) && (
                    <img
                      src={course.bannerUrl}
                      alt={course.title}
                      className="absolute inset-0 w-full h-full object-cover"
                      onError={e => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/55 to-slate-950/35 pointer-events-none" />
                  <div className="relative space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-200 font-medium">
                      <span className="truncate flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-white/15 border border-white/20 font-mono text-[10px] font-bold text-white shrink-0">
                          {displayBatchCode}
                        </span>
                        <span className="truncate">
                          {examLabel} · {COURSE_TYPE_LABEL[course.courseType] || 'Program'}
                          {course.classLevel && course.classLevel !== 'All' ? ` · ${course.classLevel}` : ''}
                          {course.batchTag ? ` · ${course.batchTag}` : ''}
                        </span>
                      </span>
                      {isEnrolled ? (
                        <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Enrolled
                        </span>
                      ) : isPending ? (
                        <span className="inline-flex items-center gap-1 text-amber-300 font-semibold shrink-0">
                          <Clock className="w-3.5 h-3.5" />
                          Pending Verify
                        </span>
                      ) : null}
                    </div>
                    <h3 className="font-display text-lg font-bold text-white leading-snug">
                      {course.title}
                    </h3>
                    {course.teacherSubtitle && (
                      <p className="text-xs text-slate-200 truncate">{course.teacherSubtitle}</p>
                    )}
                  </div>
                </div>

                {/* Body */}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    {course.description && (
                      <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
                        {course.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 font-medium tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                        {linkedTests.length} {linkedTests.length === 1 ? 'Test' : 'Tests'}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 text-slate-400" />
                        Live &amp; Recorded
                      </span>
                      {(course.teachers?.length || 0) > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                          <GraduationCap className="w-3.5 h-3.5 text-indigo-500" />
                          {course.teachers?.length} {course.teachers?.length === 1 ? 'Teacher' : 'Teachers'}
                        </span>
                      )}
                      {course.durationLabel && (
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {course.durationLabel}
                        </span>
                      )}
                    </div>

                    {course.highlights && course.highlights.length > 0 && (
                      <ul className="space-y-1.5 pt-1">
                        {course.highlights.slice(0, 3).map((hl, idx) => (
                          <li key={idx} className="text-xs text-slate-700 flex items-start gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span className="leading-snug">{hl}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {!isEnrolled && !isFree && course.couponCode && (course.couponDiscountPercent || 0) > 0 && (
                      <div className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5" />
                        <span>
                          Use code <span className="font-mono font-bold">{course.couponCode}</span> for extra {course.couponDiscountPercent}% off
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Price & Actions Footer */}
                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="flex items-baseline gap-2 tabular-nums">
                        {isFree ? (
                          <span className="font-display text-xl font-bold text-emerald-700">Free</span>
                        ) : (
                          <>
                            <span className="font-mono text-xl font-bold text-slate-900">
                              ₹{course.price.toLocaleString('en-IN')}
                            </span>
                            {discountPct > 0 && course.originalPrice && (
                              <span className="font-mono text-xs text-slate-400 line-through">
                                ₹{course.originalPrice.toLocaleString('en-IN')}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                      {discountPct > 0 && (
                        <span className="text-xs font-bold text-emerald-700 tabular-nums">
                          {discountPct}% off
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => openCourseDetail(course.id)}
                        className="h-10 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        Explore
                      </button>

                      <button
                        type="button"
                        disabled={enrollingId === course.id || paused || isPending}
                        onClick={() => handleEnrollClick(course)}
                        className={`h-10 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                          isEnrolled
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : isPending
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'bg-slate-900 hover:bg-emerald-600 text-white'
                        }`}
                      >
                        {isEnrolled ? (
                          <>
                            Let&apos;s Study
                            <ArrowRight className="w-3.5 h-3.5" />
                          </>
                        ) : isPending ? (
                          'Verification Pending'
                        ) : paused ? (
                          'Paused'
                        ) : isFree ? (
                          enrollingId === course.id ? 'Joining...' : 'Enroll Free'
                        ) : (
                          'Buy Now'
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {checkoutCourse && (
        <CourseCheckoutModal
          course={checkoutCourse}
          busy={enrollingId === checkoutCourse.id}
          onConfirm={handleConfirmPurchase}
          onClose={() => setCheckoutCourse(null)}
        />
      )}
    </div>
  );
};
