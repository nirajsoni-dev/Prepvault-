import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { 
  User, 
  ExamInfo,
  ExamType, 
  CustomExamCategory,
  AppScreen, 
  MainTab, 
  Test, 
  TestAttempt, 
  TestResult, 
  AnswerState, 
  QuestionAnswerStatus,
  SubjectType,
  Topic,
  DailyChallenge,
  ChallengeCategory,
  AdminRole,
  AdminScope,
  Announcement,
  BlogPost,
  HomeBanner,
  ManagedCourse,
  ManagedExamSchedule,
  ManagedQuestion,
  ManagedSubject,
  ManagedTest,
  PyqQuestion,
  Question,
  CourseEnrollment,
  WeeklyTask,
  PaymentMethod,
  StudentNotice,
  TestTabsConfig,
  XpLevel
} from '../types';
import { 
  SAMPLE_TESTS, 
  EXAMS_LIST, 
  TOPICS_DATA, 
  INITIAL_LEADERBOARD, 
  INITIAL_DAILY_CHALLENGES, 
  XP_LEVEL_TIERS 
} from '../data/mockData';
import {
  auth,
  googleProvider,
  signInWithPopup,
  fbSignOut,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  type ConfirmationResult,
} from '../firebase/config';
import { onAuthStateChanged } from 'firebase/auth';
import { 
  syncUserProfileToFirestore, 
  fetchUserProfileFromFirestore, 
  saveTestResultToFirestore, 
  fetchTestResultsFromFirestore, 
  saveDailyChallengesToFirestore, 
  fetchDailyChallengesFromFirestore,
  enrollCourseInFirestore,
  fetchEnrollmentsFromFirestore,
  saveWeeklyTaskToFirestore,
  updateWeeklyTaskInFirestore,
  deleteWeeklyTaskFromFirestore,
  fetchWeeklyTasksFromFirestore,
  checkUsernameAvailable,
  reserveUsernameHandle,
  fetchStudentNoticesFromFirestore,
  markStudentNoticeRead
} from '../firebase/firestoreService';
import {
  checkIsAdmin,
  createOrderRecord,
  fetchActiveAnnouncements,
  fetchActiveExamSchedules,
  fetchActivePyqs,
  fetchActiveTestSubjects,
  fetchActiveTopics,
  fetchActiveXpLevels,
  fetchPublicQuestionsForTest,
  fetchPublishedCourses,
  fetchPublishedTests,
  fetchTestTabsConfig,
  syncUserLeaderboardEntry,
  upsertStudentBatchXpMember,
} from '../firebase/adminService';
import { fetchPublishedBlogPosts } from '../firebase/blogService';
import { fetchActiveHomeBanners } from '../firebase/bannerService';
import { fetchCustomExamCategories, mergeExamsList } from '../firebase/academicCatalogService';
import { DEFAULT_TEST_TABS_CONFIG } from '../utils/testTabs';
import {
  generateAdminUserCode,
  isValidPhoneE164,
  normalizePhoneE164,
} from '../utils/identifiers';
import {
  BUILTIN_DEFAULT_XP_LEVELS,
  getEffectiveExamLevels,
  resolveLevelWithMaintenance,
} from '../utils/xpHub';

const DEFAULT_XP_LEVELS: XpLevel[] = BUILTIN_DEFAULT_XP_LEVELS;

function resolveTierForXp(xp: number, levels: XpLevel[], examId?: ExamType): XpLevel {
  const effective = examId
    ? getEffectiveExamLevels(levels, examId)
    : (levels.length > 0 ? levels : DEFAULT_XP_LEVELS);
  return resolveLevelWithMaintenance(xp, effective).currentTier;
}

const SYNTHETIC_USERNAME_DOMAIN = 'users.prepvault.app';

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@/, '');
}

function identifierToAuthEmail(identifier: string): { email: string; username?: string } {
  const trimmed = identifier.trim();
  if (trimmed.includes('@')) {
    return { email: trimmed.toLowerCase() };
  }
  const username = normalizeUsername(trimmed);
  return { email: `${username}@${SYNTHETIC_USERNAME_DOMAIN}`, username };
}

function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Phone OTP sign-in is disabled in Firebase Console. Enable it under Authentication → Sign-in method → Phone.';
    case 'auth/unauthorized-domain':
      return `This domain (${typeof window !== 'undefined' ? window.location.hostname : 'current domain'}) is not authorized for Firebase sign-in. Add it in Firebase Console → first-display-vvxch → Authentication → Settings → Authorized domains.`;
    case 'auth/billing-not-enabled':
      return 'Real SMS OTP requires Blaze billing in Firebase Console. For testing without billing, add test phone numbers under Authentication → Sign-in method → Phone → Phone numbers for testing.';
    case 'auth/quota-exceeded':
      return 'Daily SMS OTP quota has been exceeded for this Firebase project. Please try again later or check Firebase Console quota.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect username/email or password. Please try again.';
    case 'auth/email-already-in-use':
      return 'This username or email is already registered. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid username (3–32 chars: letters, numbers, _, ., -) or email address.';
    case 'auth/invalid-phone-number':
    case 'auth/missing-phone-number':
      return 'Invalid mobile number format. Enter a valid number with country code (e.g. +919876543210).';
    case 'auth/invalid-verification-code':
    case 'auth/missing-verification-code':
      return 'Invalid OTP code. Please check the 6-digit code and try again.';
    case 'auth/code-expired':
    case 'auth/session-expired':
      return 'OTP has expired. Please request a new OTP.';
    case 'auth/too-many-requests':
      return 'Too many OTP requests from this device or number. Please wait a few minutes and try again.';
    case 'auth/captcha-check-failed':
    case 'auth/invalid-recaptcha-token':
    case 'auth/missing-recaptcha-token':
      return 'reCAPTCHA verification failed. Please retry using the "Verify with checkbox" option below.';
    case 'auth/recaptcha-not-enabled':
      return 'reCAPTCHA is not enabled for Phone Auth in Firebase Console.';
    case 'auth/invalid-app-credential':
    case 'auth/missing-app-credential':
    case 'auth/app-not-authorized':
      return 'Firebase app verification failed (auth/invalid-app-credential). Make sure Phone Auth is enabled, this domain is in Authorized domains, and retry with checkbox reCAPTCHA.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Auth. Please check your internet connection (or ad-blocker blocking Google reCAPTCHA) and try again.';
    case 'auth/web-storage-unsupported':
      return 'Browser storage is blocked. Allow cookies/storage for this site or open outside restricted mode.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in window was closed before completing login.';
    case 'auth/internal-error':
      return 'Firebase Auth returned an internal error. Verify Phone sign-in is enabled and this domain is authorized in Firebase Console.';
    default: {
      const base = err instanceof Error ? err.message : 'Authentication failed. Please try again.';
      return code ? `${base} (${code})` : base;
    }
  }
}

interface AppContextType {
  currentUser: User | null;
  currentScreen: AppScreen;
  activeTab: MainTab;
  selectedExam: ExamType;
  availableExams: ExamInfo[];
  customExamCategories: CustomExamCategory[];
  tests: Test[];
  attempts: Record<string, TestAttempt>;
  results: TestResult[];
  activeTestId: string | null;
  activeAttemptId: string | null;
  activeResultId: string | null;
  activePracticeTopic: Topic | null;
  activeCourseId: string | null;
  openCourseDetail: (courseId: string) => void;
  leaderboardTab: 'overall' | 'test-wise';
  dailyChallenges: DailyChallenge[];
  isFirebaseConnected: boolean;
  isSyncingWithFirebase: boolean;
  firebaseAuthError: string | null;
  pendingPhoneSignup: { uid: string; phoneNumber: string } | null;
  isAuthReady: boolean;
  isAdmin: boolean;
  adminRole: AdminRole | null;
  adminScope: AdminScope;
  topics: Topic[];
  testSubjects: ManagedSubject[];
  testTabsConfig: TestTabsConfig;
  pyqs: PyqQuestion[];
  practicePyqFilter: { mode?: 'topics' | 'pyq'; subject?: string; chapter?: string; year?: number } | null;
  setPracticePyqFilter: (filter: { mode?: 'topics' | 'pyq'; subject?: string; chapter?: string; year?: number } | null) => void;
  openPracticePyq: (filter?: { mode?: 'topics' | 'pyq'; subject?: string; chapter?: string; year?: number }) => void;
  activePracticePyqs: { title: string; subject: string; chapter?: string; year?: number; questions: PyqQuestion[]; returnScreen?: 'main' | 'course_detail' } | null;
  startPyqPracticeSession: (payload: { title: string; subject: string; chapter?: string; year?: number; questions: PyqQuestion[]; returnScreen?: 'main' | 'course_detail' }) => void;
  clearActivePracticePyqs: () => void;
  courses: ManagedCourse[];
  enrollments: CourseEnrollment[];
  weeklyTasks: WeeklyTask[];
  announcements: Announcement[];
  homeBanners: HomeBanner[];
  blogPosts: BlogPost[];
  activeBlogPostId: string | null;
  setActiveBlogPostId: (postId: string | null) => void;
  openBlog: (postId?: string) => void;
  studentNotices: StudentNotice[];
  markStudentNoticeAsRead: (noticeId: string) => void;
  cloudExamSchedules: Record<string, ManagedExamSchedule>;
  refreshCloudCatalog: () => Promise<void>;
  enrollInCourse: (
    course: ManagedCourse,
    paymentMethod: PaymentMethod,
    options?: {
      couponCode?: string;
      discountApplied?: number;
      pricePaid?: number;
      originalPrice?: number;
      status?: 'active' | 'pending';
      paymentId?: string;
      gatewayOrderId?: string;
      utrNumber?: string;
    }
  ) => Promise<CourseEnrollment>;
  addWeeklyTask: (title: string, dateStr: string, reminderTime?: string) => WeeklyTask;
  toggleWeeklyTask: (taskId: string) => void;
  deleteWeeklyTask: (taskId: string) => void;
  markWeeklyTaskReminded: (taskId: string) => void;
  awardTimeBasedXp: (maxXp: number, timeSpentSeconds: number, totalExpectedSeconds: number, reason: string) => number;
  skipActiveTest: (timeSpentSeconds: number) => number;
  signInWithGoogle: (stayOnCurrentScreen?: boolean) => Promise<void>;
  loginWithUsernameOrEmail: (identifier: string, password: string) => Promise<void>;
  signupWithUsernameOrEmail: (input: {
    fullName: string;
    username: string;
    email?: string;
    phoneNumber: string;
    password: string;
    exam: ExamType;
    classGrade?: string;
  }) => Promise<void>;
  completePhoneRegistration: (input: {
    fullName: string;
    username: string;
    email?: string;
    exam: ExamType;
    classGrade?: string;
  }) => Promise<void>;
  cancelPendingPhoneSignup: () => void;
  sendPasswordReset: (identifier: string) => Promise<void>;
  sendMobileOtp: (
    phoneE164: string,
    recaptchaContainerId: string,
    options?: { visible?: boolean }
  ) => Promise<void>;
  verifyMobileOtp: (code: string, displayName?: string) => Promise<'home' | 'signup'>;
  resetMobileOtp: () => void;
  clearAuthError: () => void;
  claimDailyChallenge: (challengeId: string) => { xp: number; bonus?: string } | null;
  claimDailyChest: () => { xp: number; bonus: string } | null;
  incrementChallengeProgress: (category: ChallengeCategory, amount?: number) => void;
  simulateCompleteChallenge: (challengeId: string) => void;
  resetDailyChallenges: () => void;
  xpLevels: XpLevel[];
  getUserLevelInfo: () => {
    currentTier: XpLevel;
    nextTier?: XpLevel;
    progressPercent: number;
    xpToNext: number;
    maintainXp: number;
    isMaintaining: boolean;
    maintainDeficit: number;
  };
  latestRewardNotification: { title: string; xp: number; bonus?: string } | null;
  dismissRewardNotification: () => void;
  setCurrentScreen: (screen: AppScreen) => void;
  setActiveTab: (tab: MainTab) => void;
  setSelectedExam: (exam: ExamType) => void;
  login: (email: string, name?: string) => void;
  signup: (name: string, email: string, exam: ExamType) => void;
  logout: () => void;
  updateUser: (updates: Partial<User>) => void;
  updateProfile: (updates: Partial<User>) => void;
  startTest: (testId: string) => void;
  beginTestInterface: () => void;
  resumeTest: (testId: string) => void;
  saveAnswer: (questionId: string, answer: Partial<AnswerState>) => void;
  clearAnswer: (questionId: string) => void;
  toggleMarkForReview: (questionId: string) => void;
  submitActiveTest: () => TestResult;
  viewSolutions: (resultId: string) => void;
  viewResultFromHistory: (resultId: string) => void;
  startPracticeTopic: (topic: Topic) => void;
  getActiveTest: () => Test | undefined;
  getActiveAttempt: () => TestAttempt | undefined;
  getActiveResult: () => TestResult | undefined;
  getLastUnfinishedTest: () => { test: Test; attempt: TestAttempt } | null;
  getRecommendedTests: () => Test[];
  getLatestTests: () => Test[];
  getFilteredTests: (filter: 'All' | 'New' | 'Attempted' | 'Unattempted') => Test[];
}

const DEFAULT_USER: User = {
  id: 'usr_guest',
  name: 'Student',
  email: 'student@prepvault.app',
  selectedExam: 'jee-main',
  classGrade: 'Class 12',
  avatarUrl: '',
  streakDays: 0,
  testsAttempted: 0,
  averageScore: 0,
  accuracy: 0,
  joinedDate: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
  xp: 0,
  level: 1,
  rankTitle: 'Aspirant',
  streakFreezes: 0,
  claimedDailyChest: false,
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Navigation & User State
  const [currentScreen, setCurrentScreen] = useState<AppScreen>('splash');
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('prepvault_user');
    if (!saved) return null;
    try {
      const parsed = JSON.parse(saved) as User;
      if (!parsed || !parsed.id || parsed.id === 'usr_guest') {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const [selectedExam, setSelectedExamState] = useState<ExamType>(() => {
    return currentUser?.selectedExam || 'jee-main';
  });

  // Tests & Attempts State
  const [tests, setTests] = useState<Test[]>(SAMPLE_TESTS);
  const [topics, setTopics] = useState<Topic[]>(TOPICS_DATA);
  const [courses, setCourses] = useState<ManagedCourse[]>([]);
  const [enrollments, setEnrollments] = useState<CourseEnrollment[]>(() => {
    const saved = localStorage.getItem('prepvault_enrollments');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return [];
  });
  const [weeklyTasks, setWeeklyTasks] = useState<WeeklyTask[]>(() => {
    const saved = localStorage.getItem('prepvault_weekly_tasks');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return [];
  });
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [homeBanners, setHomeBanners] = useState<HomeBanner[]>([]);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [activeBlogPostId, setActiveBlogPostId] = useState<string | null>(null);
  const [studentNotices, setStudentNotices] = useState<StudentNotice[]>([]);
  const [xpLevels, setXpLevels] = useState<XpLevel[]>(DEFAULT_XP_LEVELS);
  const [cloudExamSchedules, setCloudExamSchedules] = useState<Record<string, ManagedExamSchedule>>({});
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminRole, setAdminRole] = useState<AdminRole | null>(null);
  const [adminScope, setAdminScope] = useState<AdminScope>({
    role: null,
    assignedExams: [],
    isActive: false,
  });
  const otpConfirmationRef = React.useRef<ConfirmationResult | null>(null);
  const recaptchaRef = React.useRef<RecaptchaVerifier | null>(null);
  
  const [attempts, setAttempts] = useState<Record<string, TestAttempt>>(() => {
    const saved = localStorage.getItem('prepvault_attempts');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return {};
  });

  const [results, setResults] = useState<TestResult[]>(() => {
    const saved = localStorage.getItem('prepvault_results');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return [];
  });

  const [activeTestId, setActiveTestId] = useState<string | null>(null);
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);
  const [activeResultId, setActiveResultId] = useState<string | null>(null);
  const [activePracticeTopic, setActivePracticeTopic] = useState<Topic | null>(null);
  const [testSubjects, setTestSubjects] = useState<ManagedSubject[]>([]);
  const [testTabsConfig, setTestTabsConfig] = useState<TestTabsConfig>(DEFAULT_TEST_TABS_CONFIG);
  const [customExamCategories, setCustomExamCategories] = useState<CustomExamCategory[]>([]);
  const availableExams = React.useMemo(
    () => mergeExamsList(customExamCategories),
    [customExamCategories]
  );
  const [pyqs, setPyqs] = useState<PyqQuestion[]>([]);
  const [practicePyqFilter, setPracticePyqFilter] = useState<{
    mode?: 'topics' | 'pyq';
    subject?: string;
    chapter?: string;
    year?: number;
  } | null>(null);
  const [activePracticePyqs, setActivePracticePyqs] = useState<{
    title: string;
    subject: string;
    chapter?: string;
    year?: number;
    questions: PyqQuestion[];
    returnScreen?: 'main' | 'course_detail';
  } | null>(null);
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [leaderboardTab] = useState<'overall' | 'test-wise'>('overall');

  // Daily Streak Challenges State
  const [dailyChallenges, setDailyChallenges] = useState<DailyChallenge[]>(() => {
    const saved = localStorage.getItem('prepvault_daily_challenges');
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as DailyChallenge[];
        const legacyDemoIds = new Set(['ch-practice-speed', 'ch-accuracy-master', 'ch-mock-attempt']);
        const filtered = Array.isArray(parsed) ? parsed.filter(c => !legacyDemoIds.has(c.id)) : [];
        return filtered;
      } catch (e) {
        console.error(e);
      }
    }
    return INITIAL_DAILY_CHALLENGES;
  });

  const [latestRewardNotification, setLatestRewardNotification] = useState<{
    title: string;
    xp: number;
    bonus?: string;
  } | null>(null);

  const [isFirebaseConnected, setIsFirebaseConnected] = useState(false);
  const [isSyncingWithFirebase, setIsSyncingWithFirebase] = useState(false);
  const [firebaseAuthError, setFirebaseAuthError] = useState<string | null>(null);
  const [pendingPhoneSignup, setPendingPhoneSignup] = useState<{ uid: string; phoneNumber: string } | null>(null);

  const dismissRewardNotification = () => setLatestRewardNotification(null);

  const mapManagedQuestionToQuestion = (mq: ManagedQuestion): Question => {
    let correctAnswer: string | string[] | number = mq.correctAnswerText;
    if (mq.questionType === 'numerical') {
      const parsed = parseFloat(mq.correctAnswerText);
      correctAnswer = Number.isFinite(parsed) ? parsed : 0;
    } else if (mq.questionType === 'multiple') {
      correctAnswer = mq.correctAnswerText
        .split(',')
        .map(s => s.trim().toLowerCase())
        .filter(Boolean);
    } else {
      correctAnswer = mq.correctAnswerText.trim().toLowerCase();
    }

    return {
      id: mq.id,
      testId: mq.testId,
      questionNumber: mq.questionNumber,
      questionText: mq.questionText,
      options: mq.options,
      correctAnswer,
      numericalTolerance: mq.numericalTolerance,
      explanation: mq.explanation || '',
      questionType: mq.questionType,
      marks: mq.marks,
      negativeMarks: mq.negativeMarks,
      subject: mq.subject,
      topic: mq.topic || 'General',
      difficulty: mq.difficulty,
    };
  };

  const refreshCloudCatalog = async () => {
    try {
      // Wave 1: essential front-page data first so cold WebChannel streams open cleanly
      const [
        cloudCourses,
        cloudSchedules,
        cloudAnnouncements,
        cloudTestTabs,
        cloudHomeBanners,
        cloudExamCategories,
      ] = await Promise.all([
        fetchPublishedCourses(50),
        fetchActiveExamSchedules(),
        fetchActiveAnnouncements(10),
        fetchTestTabsConfig(),
        fetchActiveHomeBanners(24),
        fetchCustomExamCategories(100),
      ]);

      setCourses(cloudCourses);
      setTestTabsConfig(cloudTestTabs);
      setHomeBanners(cloudHomeBanners);
      setCustomExamCategories(cloudExamCategories);
      if (cloudSchedules.length > 0) {
        const schedMap: Record<string, ManagedExamSchedule> = {};
        cloudSchedules.forEach(s => {
          schedMap[s.examId] = s;
        });
        setCloudExamSchedules(schedMap);
      }
      setAnnouncements(cloudAnnouncements);

      // Wave 2: secondary catalog data after connection is warm
      const [
        cloudTests,
        cloudTopics,
        cloudXpLevels,
        cloudSubjects,
        cloudPyqs,
        cloudBlogPosts,
      ] = await Promise.all([
        fetchPublishedTests(50),
        fetchActiveTopics(100),
        fetchActiveXpLevels(100),
        fetchActiveTestSubjects(120),
        fetchActivePyqs(undefined, 300),
        fetchPublishedBlogPosts(24),
      ]);

      setTestSubjects(cloudSubjects);
      setPyqs(cloudPyqs);
      setBlogPosts(cloudBlogPosts);
      if (cloudXpLevels.length > 0) {
        setXpLevels(cloudXpLevels);
      }

      if (cloudTests.length > 0) {
        const mergedMap = new Map<string, Test>();
        SAMPLE_TESTS.forEach(t => mergedMap.set(t.id, t));
        cloudTests.forEach((ct: ManagedTest) => {
          const existing = mergedMap.get(ct.id);
          mergedMap.set(ct.id, {
            id: ct.id,
            courseId: ct.courseId || undefined,
            title: ct.title,
            examId: ct.examId,
            category: ct.category,
            subject: ct.subject || undefined,
            chapter: ct.chapter || undefined,
            bannerUrl: ct.bannerUrl || undefined,
            totalQuestions: ct.totalQuestions,
            durationMinutes: ct.durationMinutes,
            totalMarks: ct.totalMarks,
            positiveMarks: ct.positiveMarks,
            negativeMarks: ct.negativeMarks,
            difficulty: ct.difficulty,
            isNew: ct.isNew,
            xpReward: ct.xpReward ?? 100,
            instructions: ct.instructions,
            questions: existing?.questions || SAMPLE_TESTS[0].questions.slice(0, 5),
            createdAt: ct.createdAt || new Date().toISOString(),
          });
        });
        setTests(Array.from(mergedMap.values()));
      }

      if (cloudTopics.length > 0) {
        const topicMap = new Map<string, Topic>();
        TOPICS_DATA.forEach(t => topicMap.set(t.id, t));
        cloudTopics.forEach(ct => {
          topicMap.set(ct.id, {
            id: ct.id,
            name: ct.name,
            subject: ct.subject,
            examId: ct.examId,
            questionCount: ct.questionCount,
            masteryPercentage: ct.masteryPercentage ?? 0,
          });
        });
        setTopics(Array.from(topicMap.values()));
      }
    } catch (err) {
      console.debug('Cloud catalog refresh error:', err);
    }
  };

  const openBlog = (postId?: string) => {
    const cleanId = postId && /^[a-zA-Z0-9_-]+$/.test(postId) ? postId : null;
    setActiveBlogPostId(cleanId);
    setCurrentScreen('blog');
    window.history.replaceState(
      null,
      '',
      cleanId ? `${window.location.pathname}#blog/${cleanId}` : `${window.location.pathname}#blog`
    );
  };

  // Load published cloud catalog once on mount & handle #admin / #blog deep links + online recovery
  useEffect(() => {
    refreshCloudCatalog();
    const applyHashRoute = () => {
      const hash = window.location.hash || '';
      if (hash === '#admin' || window.location.search.includes('admin=1')) {
        setCurrentScreen('admin');
      } else if (hash === '#blog') {
        setActiveBlogPostId(null);
        setCurrentScreen('blog');
      } else if (hash.startsWith('#blog/')) {
        const rawId = hash.slice(6).trim();
        setActiveBlogPostId(/^[a-zA-Z0-9_-]+$/.test(rawId) ? rawId : null);
        setCurrentScreen('blog');
      }
    };
    const handleOnline = () => {
      refreshCloudCatalog();
    };
    applyHashRoute();
    window.addEventListener('hashchange', applyHashRoute);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('hashchange', applyHashRoute);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        setIsFirebaseConnected(true);
        setIsSyncingWithFirebase(true);
        try {
          // Verify admin role against RBAC rules
          const roleRes = await checkIsAdmin(fbUser.uid);
          setIsAdmin(roleRes.isAdmin);
          setAdminRole(roleRes.role);
          setAdminScope({
            role: roleRes.role,
            customRoleId: roleRes.customRoleId,
            customRole: roleRes.customRole || null,
            assignedExams: roleRes.assignedExams,
            title: roleRes.title,
            isActive: roleRes.isActive,
          });

          // Fetch existing user doc from Firestore
          const providerId = fbUser.providerData?.[0]?.providerId || '';
          const isPhoneOnlyUser = providerId === 'phone' || (!fbUser.email && Boolean(fbUser.phoneNumber));
          const cloudProfile = await fetchUserProfileFromFirestore(fbUser.uid);
          const isIncompletePhoneProfile =
            isPhoneOnlyUser &&
            (!cloudProfile || cloudProfile.registrationCompleted === false);

          if (cloudProfile && !isIncompletePhoneProfile) {
            setPendingPhoneSignup(null);
            setCurrentUser(cloudProfile);
          } else if (isIncompletePhoneProfile) {
            // New mobile-OTP user: do NOT create a placeholder doc — transfer to Create Account
            setPendingPhoneSignup({
              uid: fbUser.uid,
              phoneNumber: fbUser.phoneNumber || cloudProfile?.phoneNumber || '',
            });
            setCurrentUser(null);
            setCurrentScreen('signup');
            return;
          } else {
            // First time Google / Email Firebase login: initialize Firestore profile with unique internal Admin ID
            const derivedProvider: User['authProvider'] =
              providerId === 'phone' ? 'phone' : providerId === 'password' ? 'password' : 'google';
            const fallbackName =
              fbUser.displayName ||
              (fbUser.phoneNumber ? `Student ${fbUser.phoneNumber.slice(-4)}` : '') ||
              fbUser.email?.split('@')[0] ||
              'Student Aspirant';
            const newProfile: User = {
              id: fbUser.uid,
              adminUserCode: generateAdminUserCode(),
              registrationCompleted: true,
              name: fallbackName,
              email: fbUser.email || '',
              phoneNumber: fbUser.phoneNumber || undefined,
              authProvider: derivedProvider,
              selectedExam: selectedExam || 'jee-main',
              classGrade: 'Class 12',
              avatarUrl: fbUser.photoURL || '',
              streakDays: 0,
              testsAttempted: 0,
              averageScore: 0,
              accuracy: 0,
              joinedDate: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
              xp: 0,
              level: 1,
              rankTitle: 'Aspirant',
              streakFreezes: 0,
              claimedDailyChest: false,
            };
            await syncUserProfileToFirestore(newProfile);
            setCurrentUser(newProfile);
          }

          // Fetch user's saved test results, challenges, enrollments, weekly tasks, and personal notices from Firestore
          const [cloudResults, cloudChallenges, cloudEnrollments, cloudTasks, cloudPersonalNotices] = await Promise.all([
            fetchTestResultsFromFirestore(fbUser.uid),
            fetchDailyChallengesFromFirestore(fbUser.uid),
            fetchEnrollmentsFromFirestore(fbUser.uid),
            fetchWeeklyTasksFromFirestore(fbUser.uid),
            fetchStudentNoticesFromFirestore(fbUser.uid),
          ]);
          if (cloudResults && cloudResults.length > 0) {
            setResults(cloudResults);
          }
          if (cloudChallenges && cloudChallenges.length > 0) {
            setDailyChallenges(cloudChallenges);
          }
          if (cloudEnrollments && cloudEnrollments.length > 0) {
            setEnrollments(cloudEnrollments);
          }
          if (cloudTasks && cloudTasks.length > 0) {
            setWeeklyTasks(cloudTasks);
          }
          setStudentNotices(cloudPersonalNotices || []);
        } catch (err) {
          console.debug('Firebase initial sync error:', err);
        } finally {
          setIsSyncingWithFirebase(false);
          setIsAuthReady(true);
        }
      } else {
        setIsFirebaseConnected(false);
        setIsAdmin(false);
        setAdminRole(null);
        setAdminScope({ role: null, assignedExams: [], isActive: false });
        setPendingPhoneSignup(null);
        setStudentNotices([]);
        setIsAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  // Persistence effects
  const lastLeaderboardSyncRef = React.useRef<string>('');
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('prepvault_user', JSON.stringify(currentUser));
      // Sync with Firestore if logged in with Firebase
      if (auth.currentUser && auth.currentUser.uid === currentUser.id) {
        syncUserProfileToFirestore(currentUser).catch(err => console.debug('Firestore user sync error:', err));
        const syncKey = `${currentUser.id}|${currentUser.selectedExam}|${currentUser.name}|${currentUser.avatarUrl || ''}|${currentUser.xp ?? 0}`;
        if (lastLeaderboardSyncRef.current !== syncKey) {
          const prevKey = lastLeaderboardSyncRef.current;
          lastLeaderboardSyncRef.current = syncKey;
          const tier = resolveTierForXp(currentUser.xp ?? 0, xpLevels, currentUser.selectedExam);
          // On initial mount sync preserve admin-overridden level/title; on XP change update level naturally
          const prevXpPart = prevKey ? prevKey.split('|')[4] : '';
          const xpUnchanged = Boolean(prevKey) && prevXpPart === String(currentUser.xp ?? 0);
          syncUserLeaderboardEntry(currentUser, tier.level, tier.title, !prevKey || xpUnchanged).catch(() => {});
          // Also auto-update enrolled batch XP league docs whenever XP actually changes
          if (prevKey && !xpUnchanged) {
            const activeEnrolledIds = Array.from(
              new Set(
                enrollments
                  .filter(e => !e.status || e.status === 'active')
                  .map(e => e.courseId)
                  .filter(Boolean)
              )
            ).slice(0, 12);
            activeEnrolledIds.forEach(courseId => {
              upsertStudentBatchXpMember(courseId, currentUser, currentUser.xp ?? 0).catch(() => {});
            });
          }
        }
      }
    } else {
      localStorage.removeItem('prepvault_user');
      lastLeaderboardSyncRef.current = '';
    }
  }, [currentUser, xpLevels, enrollments]);

  useEffect(() => {
    localStorage.setItem('prepvault_attempts', JSON.stringify(attempts));
  }, [attempts]);

  useEffect(() => {
    localStorage.setItem('prepvault_results', JSON.stringify(results));
  }, [results]);

  useEffect(() => {
    localStorage.setItem('prepvault_daily_challenges', JSON.stringify(dailyChallenges));
    if (currentUser && auth.currentUser && auth.currentUser.uid === currentUser.id) {
      saveDailyChallengesToFirestore(currentUser.id, dailyChallenges).catch(err => console.debug('Firestore challenges sync error:', err));
    }
  }, [dailyChallenges, currentUser]);

  useEffect(() => {
    localStorage.setItem('prepvault_enrollments', JSON.stringify(enrollments));
  }, [enrollments]);

  useEffect(() => {
    localStorage.setItem('prepvault_weekly_tasks', JSON.stringify(weeklyTasks));
  }, [weeklyTasks]);

  const signInWithGoogle = async (stayOnCurrentScreen = false) => {
    setFirebaseAuthError(null);
    setIsSyncingWithFirebase(true);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      const fbUser = res.user;
      let profile = await fetchUserProfileFromFirestore(fbUser.uid);
      if (!profile) {
        profile = {
          id: fbUser.uid,
          adminUserCode: generateAdminUserCode(),
          registrationCompleted: true,
          name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Student Aspirant',
          email: fbUser.email || '',
          authProvider: 'google',
          selectedExam: selectedExam || 'jee-main',
          classGrade: 'Class 12',
          avatarUrl: fbUser.photoURL || '',
          streakDays: 0,
          testsAttempted: 0,
          averageScore: 0,
          accuracy: 0,
          joinedDate: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          xp: 0,
          level: 1,
          rankTitle: 'Aspirant',
          streakFreezes: 0,
          claimedDailyChest: false,
        };
        await syncUserProfileToFirestore(profile);
      }
      setPendingPhoneSignup(null);
      setCurrentUser(profile);
      const [cloudResults, cloudEnrollments, cloudTasks] = await Promise.all([
        fetchTestResultsFromFirestore(fbUser.uid),
        fetchEnrollmentsFromFirestore(fbUser.uid),
        fetchWeeklyTasksFromFirestore(fbUser.uid),
      ]);
      if (cloudResults && cloudResults.length > 0) {
        setResults(cloudResults);
      }
      if (cloudEnrollments && cloudEnrollments.length > 0) {
        setEnrollments(cloudEnrollments);
      }
      if (cloudTasks && cloudTasks.length > 0) {
        setWeeklyTasks(cloudTasks);
      }
      if (!stayOnCurrentScreen) {
        setCurrentScreen('main');
        setActiveTab('home');
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/unauthorized-domain' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/popup-blocked'
      ) {
        console.warn('Google sign in blocked/cancelled:', code);
      } else {
        console.error('Google sign in error:', err);
      }
      setFirebaseAuthError(formatFirebaseAuthError(err));
    } finally {
      setIsSyncingWithFirebase(false);
    }
  };

  const clearAuthError = () => setFirebaseAuthError(null);

  const hydrateUserSession = async (fbUser: NonNullable<typeof auth.currentUser>, fallbackOverrides?: Partial<User>) => {
    let profile = await fetchUserProfileFromFirestore(fbUser.uid);
    if (!profile) {
      const providerId = fbUser.providerData?.[0]?.providerId || '';
      const authProvider: User['authProvider'] =
        fallbackOverrides?.authProvider ||
        (providerId === 'phone' ? 'phone' : providerId === 'password' ? 'password' : 'google');
      profile = {
        id: fbUser.uid,
        adminUserCode: fallbackOverrides?.adminUserCode || generateAdminUserCode(),
        registrationCompleted: fallbackOverrides?.registrationCompleted ?? true,
        name:
          fallbackOverrides?.name ||
          fbUser.displayName ||
          (fbUser.phoneNumber ? `Student ${fbUser.phoneNumber.slice(-4)}` : '') ||
          fbUser.email?.split('@')[0] ||
          'Student Aspirant',
        email: fallbackOverrides?.email ?? fbUser.email ?? '',
        phoneNumber: fallbackOverrides?.phoneNumber ?? fbUser.phoneNumber ?? undefined,
        username: fallbackOverrides?.username,
        authProvider,
        selectedExam: fallbackOverrides?.selectedExam || selectedExam || 'jee-main',
        classGrade: fallbackOverrides?.classGrade || 'Class 12',
        avatarUrl: fbUser.photoURL || '',
        streakDays: 0,
        testsAttempted: 0,
        averageScore: 0,
        accuracy: 0,
        joinedDate: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        xp: 0,
        level: 1,
        rankTitle: 'Aspirant',
        streakFreezes: 0,
        claimedDailyChest: false,
      };
      await syncUserProfileToFirestore(profile);
    } else if (fallbackOverrides?.registrationCompleted && profile.registrationCompleted === false) {
      profile = {
        ...profile,
        ...fallbackOverrides,
        id: fbUser.uid,
        adminUserCode: profile.adminUserCode || fallbackOverrides.adminUserCode || generateAdminUserCode(),
        registrationCompleted: true,
      };
      await syncUserProfileToFirestore(profile);
    }
    setPendingPhoneSignup(null);
    setCurrentUser(profile);
    if (profile.selectedExam) {
      setSelectedExamState(profile.selectedExam);
    }
    const [cloudResults, cloudEnrollments, cloudTasks, cloudPersonalNotices] = await Promise.all([
      fetchTestResultsFromFirestore(fbUser.uid),
      fetchEnrollmentsFromFirestore(fbUser.uid),
      fetchWeeklyTasksFromFirestore(fbUser.uid),
      fetchStudentNoticesFromFirestore(fbUser.uid),
    ]);
    if (cloudResults && cloudResults.length > 0) setResults(cloudResults);
    if (cloudEnrollments && cloudEnrollments.length > 0) setEnrollments(cloudEnrollments);
    if (cloudTasks && cloudTasks.length > 0) setWeeklyTasks(cloudTasks);
    setStudentNotices(cloudPersonalNotices || []);
  };

  const loginWithUsernameOrEmail = async (identifier: string, password: string) => {
    setFirebaseAuthError(null);
    const { email, username } = identifierToAuthEmail(identifier);
    if (!email || !password) {
      const msg = 'Please enter your username/email and password.';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }
    setIsSyncingWithFirebase(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      await hydrateUserSession(cred.user, {
        username,
        authProvider: 'password',
      });
      setCurrentScreen('main');
      setActiveTab('home');
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      setFirebaseAuthError(msg);
      throw new Error(msg);
    } finally {
      setIsSyncingWithFirebase(false);
    }
  };

  const signupWithUsernameOrEmail = async (input: {
    fullName: string;
    username: string;
    email?: string;
    phoneNumber: string;
    password: string;
    exam: ExamType;
    classGrade?: string;
  }) => {
    setFirebaseAuthError(null);
    const cleanName = input.fullName.trim();
    const cleanUsername = normalizeUsername(input.username);
    const cleanEmail = input.email?.trim().toLowerCase() || '';
    const normalizedPhone = normalizePhoneE164(input.phoneNumber.trim());

    if (!cleanName) {
      const msg = 'Please enter your full name.';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }
    if (!isValidPhoneE164(normalizedPhone)) {
      const msg = 'Please enter a valid 10-digit mobile number.';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }
    if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUsername)) {
      const msg = 'Username must be 3–32 characters (letters, numbers, _, ., - only).';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }
    if (input.password.length < 6) {
      const msg = 'Password must be at least 6 characters.';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }

    setIsSyncingWithFirebase(true);
    try {
      const available = await checkUsernameAvailable(cleanUsername);
      if (!available) {
        const msg = 'That username is already taken. Please choose another.';
        setFirebaseAuthError(msg);
        throw new Error(msg);
      }

      const authEmail = cleanEmail && cleanEmail.includes('@')
        ? cleanEmail
        : `${cleanUsername}@${SYNTHETIC_USERNAME_DOMAIN}`;

      const cred = await createUserWithEmailAndPassword(auth, authEmail, input.password);
      await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
      await reserveUsernameHandle(cleanUsername, cred.user.uid).catch(err =>
        console.debug('Username reservation skipped:', err)
      );
      setSelectedExamState(input.exam);
      await hydrateUserSession(cred.user, {
        adminUserCode: generateAdminUserCode(),
        registrationCompleted: true,
        name: cleanName,
        email: cleanEmail || authEmail,
        phoneNumber: normalizedPhone,
        username: cleanUsername,
        authProvider: 'password',
        selectedExam: input.exam,
        classGrade: input.classGrade || 'Class 12',
      });
      setCurrentScreen('main');
      setActiveTab('home');
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      setFirebaseAuthError(msg);
      throw new Error(msg);
    } finally {
      setIsSyncingWithFirebase(false);
    }
  };

  const completePhoneRegistration = async (input: {
    fullName: string;
    username: string;
    email?: string;
    exam: ExamType;
    classGrade?: string;
  }) => {
    setFirebaseAuthError(null);
    const fbUser = auth.currentUser;
    if (!fbUser) {
      const msg = 'Your OTP session expired. Please verify your mobile number again.';
      setFirebaseAuthError(msg);
      setPendingPhoneSignup(null);
      setCurrentScreen('login');
      throw new Error(msg);
    }

    const cleanName = input.fullName.trim();
    const cleanUsername = normalizeUsername(input.username);
    const cleanEmail = input.email?.trim().toLowerCase() || '';
    const verifiedPhone = fbUser.phoneNumber || pendingPhoneSignup?.phoneNumber || '';

    if (!cleanName) {
      const msg = 'Please enter your full name.';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }
    if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUsername)) {
      const msg = 'Username must be 3–32 characters (letters, numbers, _, ., - only).';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const msg = 'Please enter a valid email address or leave email blank.';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }

    setIsSyncingWithFirebase(true);
    try {
      const available = await checkUsernameAvailable(cleanUsername);
      if (!available) {
        const msg = 'That username is already taken. Please choose another.';
        setFirebaseAuthError(msg);
        throw new Error(msg);
      }

      await updateProfile(fbUser, { displayName: cleanName }).catch(() => {});
      await reserveUsernameHandle(cleanUsername, fbUser.uid).catch(err =>
        console.debug('Username reservation skipped:', err)
      );
      setSelectedExamState(input.exam);
      await hydrateUserSession(fbUser, {
        adminUserCode: generateAdminUserCode(),
        registrationCompleted: true,
        name: cleanName,
        email: cleanEmail,
        phoneNumber: verifiedPhone || undefined,
        username: cleanUsername,
        authProvider: 'phone',
        selectedExam: input.exam,
        classGrade: input.classGrade || 'Class 12',
      });
      setPendingPhoneSignup(null);
      setCurrentScreen('main');
      setActiveTab('home');
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      setFirebaseAuthError(msg);
      throw new Error(msg);
    } finally {
      setIsSyncingWithFirebase(false);
    }
  };

  const cancelPendingPhoneSignup = () => {
    setPendingPhoneSignup(null);
    fbSignOut(auth).catch(() => {});
    setCurrentUser(null);
    setCurrentScreen('login');
  };

  const sendPasswordReset = async (identifier: string) => {
    setFirebaseAuthError(null);
    const trimmed = identifier.trim();
    if (!trimmed.includes('@')) {
      const msg = 'Password reset emails require a registered email address (not a username-only account).';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }
    setIsSyncingWithFirebase(true);
    try {
      await sendPasswordResetEmail(auth, trimmed.toLowerCase());
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      setFirebaseAuthError(msg);
      throw new Error(msg);
    } finally {
      setIsSyncingWithFirebase(false);
    }
  };

  const cleanupRecaptcha = (containerId?: string) => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // ignore cleanup failure
      }
      recaptchaRef.current = null;
    }
    if (typeof document !== 'undefined' && containerId) {
      const host = document.getElementById(containerId);
      if (host) host.innerHTML = '';
    }
  };

  const resetMobileOtp = () => {
    otpConfirmationRef.current = null;
    cleanupRecaptcha('recaptcha-container');
    cleanupRecaptcha('recaptcha-visible-slot');
  };

  const sendMobileOtp = async (
    phoneE164: string,
    recaptchaContainerId: string,
    options?: { visible?: boolean }
  ) => {
    setFirebaseAuthError(null);
    const cleanPhone = phoneE164.replace(/[^\d+]/g, '');
    if (!/^\+[1-9]\d{7,14}$/.test(cleanPhone)) {
      const msg = 'Please enter a valid mobile number with country code (e.g. +919876543210).';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }
    if (typeof document === 'undefined') {
      const msg = 'Mobile OTP verification is only available inside the browser.';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }
    const host = document.getElementById(recaptchaContainerId);
    if (!host) {
      const msg = 'Security check container is missing. Please reload the page and try again.';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }

    setIsSyncingWithFirebase(true);
    try {
      // Always mount reCAPTCHA onto a freshly created child node to prevent
      // "reCAPTCHA has already been rendered in this element" on retry/resend.
      cleanupRecaptcha('recaptcha-container');
      cleanupRecaptcha('recaptcha-visible-slot');
      host.innerHTML = '';
      const mountNode = document.createElement('div');
      mountNode.id = `pv-recaptcha-${Date.now()}`;
      host.appendChild(mountNode);

      const useVisible = Boolean(options?.visible);
      const verifier = new RecaptchaVerifier(auth, mountNode, {
        size: useVisible ? 'normal' : 'invisible',
        'expired-callback': () => {
          cleanupRecaptcha(recaptchaContainerId);
          setFirebaseAuthError('Security check expired. Please tap Send OTP again.');
        },
        'error-callback': () => {
          cleanupRecaptcha(recaptchaContainerId);
          setFirebaseAuthError('Could not load Google reCAPTCHA. Check your connection or ad-blocker and try again.');
        },
      });
      recaptchaRef.current = verifier;
      await verifier.render();

      const confirmation = await signInWithPhoneNumber(auth, cleanPhone, verifier);
      otpConfirmationRef.current = confirmation;
    } catch (err) {
      cleanupRecaptcha(recaptchaContainerId);
      const code = (err as { code?: string })?.code || '';
      const msg = formatFirebaseAuthError(err);
      setFirebaseAuthError(msg);
      const wrapped = new Error(msg) as Error & { code?: string };
      if (code) wrapped.code = code;
      throw wrapped;
    } finally {
      setIsSyncingWithFirebase(false);
    }
  };

  const verifyMobileOtp = async (code: string, displayName?: string): Promise<'home' | 'signup'> => {
    setFirebaseAuthError(null);
    const confirmation = otpConfirmationRef.current;
    if (!confirmation) {
      const msg = 'Please request an OTP first.';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }
    const cleanCode = code.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      const msg = 'Please enter the 6-digit OTP sent to your mobile number.';
      setFirebaseAuthError(msg);
      throw new Error(msg);
    }
    setIsSyncingWithFirebase(true);
    try {
      const trimmedName = displayName?.trim() || '';
      const cred = await confirmation.confirm(cleanCode);
      if (trimmedName) {
        await updateProfile(cred.user, { displayName: trimmedName }).catch(() => {});
      }
      resetMobileOtp();

      // Check whether this mobile number belongs to an existing registered user
      const existingProfile = await fetchUserProfileFromFirestore(cred.user.uid);
      const isExistingRegistered =
        Boolean(existingProfile) &&
        existingProfile?.registrationCompleted !== false &&
        !/^Student\s+\d{4}$/.test((existingProfile?.name || '').trim());

      if (!isExistingRegistered) {
        // New user (or incomplete registration): transfer directly to Create Account screen
        setPendingPhoneSignup({
          uid: cred.user.uid,
          phoneNumber: cred.user.phoneNumber || existingProfile?.phoneNumber || '',
        });
        setCurrentUser(null);
        setCurrentScreen('signup');
        return 'signup';
      }

      // Existing registered user: hydrate and transfer directly to Home
      await hydrateUserSession(cred.user, {
        phoneNumber: cred.user.phoneNumber || existingProfile?.phoneNumber,
        authProvider: 'phone',
      });
      setPendingPhoneSignup(null);
      setCurrentScreen('main');
      setActiveTab('home');
      return 'home';
    } catch (err) {
      const codeStr = (err as { code?: string })?.code || '';
      const msg = formatFirebaseAuthError(err);
      setFirebaseAuthError(msg);
      const wrapped = new Error(msg) as Error & { code?: string };
      if (codeStr) wrapped.code = codeStr;
      throw wrapped;
    } finally {
      setIsSyncingWithFirebase(false);
    }
  };

  const markStudentNoticeAsRead = (noticeId: string) => {
    setStudentNotices(prev => prev.map(n => (n.id === noticeId ? { ...n, isRead: true } : n)));
    if (currentUser && auth.currentUser && auth.currentUser.uid === currentUser.id) {
      markStudentNoticeRead(currentUser.id, noticeId).catch(() => {});
    }
  };

  const setSelectedExam = (exam: ExamType) => {
    setSelectedExamState(exam);
    if (currentUser) {
      setCurrentUser({ ...currentUser, selectedExam: exam });
    }
  };

  const login = (email: string, name?: string) => {
    const user: User = {
      id: 'usr_' + Date.now().toString(36),
      name: name || (email.split('@')[0].charAt(0).toUpperCase() + email.split('@')[0].slice(1)),
      email,
      selectedExam: selectedExam || 'jee-main',
      classGrade: 'Class 12',
      streakDays: 0,
      testsAttempted: 0,
      averageScore: 0,
      accuracy: 0,
      joinedDate: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
      xp: 0,
      level: 1,
      rankTitle: 'Aspirant',
      streakFreezes: 0,
      claimedDailyChest: false,
    };
    setCurrentUser(user);
    setCurrentScreen('main');
    setActiveTab('home');
  };

  const signup = (name: string, email: string, exam: ExamType) => {
    const user: User = {
      id: 'usr_' + Date.now().toString(36),
      name,
      email,
      selectedExam: exam,
      classGrade: 'Class 12',
      streakDays: 0,
      testsAttempted: 0,
      averageScore: 0,
      accuracy: 0,
      joinedDate: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
      xp: 0,
      level: 1,
      rankTitle: 'Aspirant',
      streakFreezes: 0,
      claimedDailyChest: false,
    };
    setSelectedExamState(exam);
    setCurrentUser(user);
    setCurrentScreen('main');
    setActiveTab('home');
  };

  const logout = () => {
    fbSignOut(auth).catch(err => console.debug('Sign out error:', err));
    otpConfirmationRef.current = null;
    setPendingPhoneSignup(null);
    setCurrentUser(null);
    setStudentNotices([]);
    setCurrentScreen('login');
  };

  const updateUser = (updates: Partial<User>) => {
    if (currentUser) {
      setCurrentUser({ ...currentUser, ...updates });
    }
  };

  // Test Lifecycle
  const startTest = (testId: string) => {
    const test = tests.find(t => t.id === testId);
    if (!test) return;

    setActiveTestId(testId);

    // Check if attempt already exists and is not completed
    const existingAttempt = Object.values(attempts).find(
      a => a.testId === testId && !a.isCompleted
    );

    let resolvedAttemptId: string;
    if (existingAttempt) {
      resolvedAttemptId = existingAttempt.id;
      setActiveAttemptId(existingAttempt.id);
    } else {
      const attemptId = 'att_' + Date.now();
      resolvedAttemptId = attemptId;
      const initialAnswers: Record<string, AnswerState> = {};
      test.questions.forEach(q => {
        initialAnswers[q.id] = {
          questionId: q.id,
          status: 'unvisited',
          timeSpentSeconds: 0,
        };
      });

      const newAttempt: TestAttempt = {
        id: attemptId,
        testId,
        userId: currentUser?.id || 'guest',
        startedAt: new Date().toISOString(),
        isCompleted: false,
        answers: initialAnswers,
        currentQuestionIndex: 0,
        timeRemainingSeconds: test.durationMinutes * 60,
      };

      setAttempts(prev => ({ ...prev, [attemptId]: newAttempt }));
      setActiveAttemptId(attemptId);
    }

    // Always show instructions first before entering examination interface
    setCurrentScreen('test_instructions');

    // Hydrate real Firestore questions (e.g. PDF-converted or admin-added) in the background
    fetchPublicQuestionsForTest(testId, 150)
      .then(cloudQs => {
        if (cloudQs.length === 0) return;
        const mapped = cloudQs.map(mapManagedQuestionToQuestion);
        setTests(prev =>
          prev.map(t => (t.id === testId ? { ...t, questions: mapped, totalQuestions: mapped.length } : t))
        );
        setAttempts(prev => {
          const att = prev[resolvedAttemptId];
          if (!att) return prev;
          const nextAnswers: Record<string, AnswerState> = { ...att.answers };
          mapped.forEach(q => {
            if (!nextAnswers[q.id]) {
              nextAnswers[q.id] = {
                questionId: q.id,
                status: 'unvisited',
                timeSpentSeconds: 0,
              };
            }
          });
          return {
            ...prev,
            [resolvedAttemptId]: {
              ...att,
              answers: nextAnswers,
            },
          };
        });
      })
      .catch(err => console.debug('Question hydration skipped:', err));
  };

  const beginTestInterface = () => {
    setCurrentScreen('test_interface');
  };

  const resumeTest = (testId: string) => {
    startTest(testId);
    setCurrentScreen('test_interface');
  };

  const saveAnswer = (questionId: string, answerUpdates: Partial<AnswerState>) => {
    if (!activeAttemptId) return;

    setAttempts(prev => {
      const attempt = prev[activeAttemptId];
      if (!attempt) return prev;

      const currentAnswer = attempt.answers[questionId] || {
        questionId,
        status: 'unanswered',
        timeSpentSeconds: 0,
      };

      const updatedAnswer: AnswerState = {
        ...currentAnswer,
        ...answerUpdates,
      };

      return {
        ...prev,
        [activeAttemptId]: {
          ...attempt,
          answers: {
            ...attempt.answers,
            [questionId]: updatedAnswer,
          },
        },
      };
    });
  };

  const clearAnswer = (questionId: string) => {
    if (!activeAttemptId) return;
    saveAnswer(questionId, {
      selectedOption: undefined,
      selectedOptions: undefined,
      numericalValue: undefined,
      status: 'unanswered',
    });
  };

  const toggleMarkForReview = (questionId: string) => {
    if (!activeAttemptId) return;
    const attempt = attempts[activeAttemptId];
    if (!attempt) return;
    const current = attempt.answers[questionId];
    if (!current) return;

    const hasAnswer = Boolean(
      current.selectedOption || 
      (current.selectedOptions && current.selectedOptions.length > 0) || 
      (current.numericalValue && current.numericalValue.trim() !== '')
    );

    let newStatus: QuestionAnswerStatus;
    if (current.status === 'marked_review') {
      newStatus = 'unanswered';
    } else if (current.status === 'answered_marked_review') {
      newStatus = 'answered';
    } else if (hasAnswer) {
      newStatus = 'answered_marked_review';
    } else {
      newStatus = 'marked_review';
    }

    saveAnswer(questionId, { status: newStatus });
  };

  const submitActiveTest = (): TestResult => {
    const test = getActiveTest();
    const attempt = getActiveAttempt();

    if (!test || !attempt) {
      throw new Error("Cannot submit test: No active test or attempt found.");
    }

    let totalScore = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let unattemptedCount = 0;
    let markedReviewCount = 0;

    const subjectBreakdown: Record<string, any> = {};

    test.questions.forEach(q => {
      const ans = attempt.answers[q.id];
      const subject = q.subject;

      if (!subjectBreakdown[subject]) {
        subjectBreakdown[subject] = {
          subject,
          totalQuestions: 0,
          attempted: 0,
          correct: 0,
          incorrect: 0,
          unattempted: 0,
          score: 0,
          maxScore: 0,
          accuracy: 0,
        };
      }

      const sData = subjectBreakdown[subject];
      sData.totalQuestions += 1;
      sData.maxScore += q.marks;

      if (!ans || (!ans.selectedOption && (!ans.selectedOptions || ans.selectedOptions.length === 0) && (!ans.numericalValue || ans.numericalValue.trim() === ''))) {
        unattemptedCount += 1;
        sData.unattempted += 1;
        return;
      }

      sData.attempted += 1;
      if (ans.status === 'marked_review' || ans.status === 'answered_marked_review') {
        markedReviewCount += 1;
      }

      let isCorrect = false;

      if (q.questionType === 'single') {
        isCorrect = ans.selectedOption === q.correctAnswer;
      } else if (q.questionType === 'multiple') {
        const correctSet = Array.isArray(q.correctAnswer) ? [...q.correctAnswer].sort() : [q.correctAnswer];
        const studentSet = ans.selectedOptions ? [...ans.selectedOptions].sort() : [];
        isCorrect = JSON.stringify(correctSet) === JSON.stringify(studentSet);
      } else if (q.questionType === 'numerical') {
        const numVal = parseFloat(ans.numericalValue || '0');
        const correctNum = typeof q.correctAnswer === 'number' ? q.correctAnswer : parseFloat(q.correctAnswer as string);
        const tolerance = q.numericalTolerance || 0;
        isCorrect = Math.abs(numVal - correctNum) <= tolerance;
      }

      if (isCorrect) {
        totalScore += q.marks;
        correctCount += 1;
        sData.correct += 1;
        sData.score += q.marks;
      } else {
        totalScore -= q.negativeMarks;
        incorrectCount += 1;
        sData.incorrect += 1;
        sData.score -= q.negativeMarks;
      }
    });

    // Compute subject accuracies
    Object.keys(subjectBreakdown).forEach(sub => {
      const s = subjectBreakdown[sub];
      s.accuracy = s.attempted > 0 ? Math.round((s.correct / s.attempted) * 100) : 0;
    });

    const maxMarks = test.totalMarks || (test.questions.length * test.positiveMarks);
    const attemptedCount = correctCount + incorrectCount;
    const accuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;
    const percentage = Math.max(0, Math.round((totalScore / maxMarks) * 100));
    const timeTaken = (test.durationMinutes * 60) - (attempt.timeRemainingSeconds || 0);

    const result: TestResult = {
      attemptId: attempt.id,
      testId: test.id,
      testTitle: test.title,
      examId: test.examId,
      score: totalScore,
      maxMarks,
      percentage,
      accuracy,
      correctCount,
      incorrectCount,
      unattemptedCount,
      markedReviewCount,
      timeTakenSeconds: Math.max(15, timeTaken),
      totalTimeSeconds: test.durationMinutes * 60,
      completedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      subjectBreakdown,
      rankEstimate: Math.max(1, Math.round((100 - percentage) * 15 + 1)),
      percentileEstimate: Math.min(99.9, Math.max(10, percentage + 5.5)),
    };

    // Mark attempt completed
    setAttempts(prev => ({
      ...prev,
      [attempt.id]: {
        ...prev[attempt.id],
        isCompleted: true,
        submittedAt: new Date().toISOString(),
      },
    }));

    // Save result
    setResults(prev => [result, ...prev]);
    setActiveResultId(result.attemptId);

    // Update user stats with full admin-configured XP reward
    if (currentUser) {
      const prevAttempted = currentUser.testsAttempted ?? 0;
      const newTestsAttempted = prevAttempted + 1;
      const allPrevScores = results.map(r => r.score);
      const newAvgScore = Math.round(([...allPrevScores, totalScore].reduce((a, b) => a + b, 0)) / (allPrevScores.length + 1));
      const newAccuracy = prevAttempted === 0
        ? accuracy
        : Math.round(((currentUser.accuracy ?? 0) * prevAttempted + accuracy) / newTestsAttempted);

      const addedXp = Math.max(0, test.xpReward ?? 100);
      const newXp = (currentUser.xp ?? 0) + addedXp;
      const currentTier = resolveTierForXp(newXp, xpLevels, selectedExam);

      setCurrentUser({
        ...currentUser,
        testsAttempted: newTestsAttempted,
        averageScore: newAvgScore,
        accuracy: newAccuracy,
        streakDays: (currentUser.streakDays ?? 0) + 1,
        xp: newXp,
        level: currentTier.level,
        rankTitle: currentTier.title,
      });

      if (addedXp > 0) {
        setLatestRewardNotification({
          title: `Completed ${test.title}`,
          xp: addedXp,
        });
      }
    }

    // Auto-progress daily streak challenges
    incrementChallengeProgress('test', 1);
    if (accuracy >= 75) {
      incrementChallengeProgress('accuracy', 1);
    }

    // Persist completed test result to Firebase Firestore
    if (currentUser && auth.currentUser && auth.currentUser.uid === currentUser.id) {
      saveTestResultToFirestore(currentUser.id, result).catch(err => {
        console.debug('Firestore result save error:', err);
      });
    }

    setCurrentScreen('result');
    return result;
  };

  // Streak Challenge & XP Systems
  const incrementChallengeProgress = (category: ChallengeCategory, amount = 1) => {
    setDailyChallenges(prev =>
      prev.map(ch => {
        if (ch.category !== category || ch.isCompleted) return ch;
        const newProgress = Math.min(ch.targetProgress, ch.currentProgress + amount);
        const isCompleted = newProgress >= ch.targetProgress;
        return {
          ...ch,
          currentProgress: newProgress,
          isCompleted,
        };
      })
    );
  };

  const claimDailyChallenge = (challengeId: string) => {
    const target = dailyChallenges.find(c => c.id === challengeId);
    if (!target || !target.isCompleted || target.isClaimed) return null;

    setDailyChallenges(prev =>
      prev.map(c => c.id === challengeId ? { ...c, isClaimed: true } : c)
    );

    const xpReward = target.xpReward;
    const bonus = target.bonusReward;

    if (currentUser) {
      const newXp = (currentUser.xp ?? 0) + xpReward;
      const currentTier = resolveTierForXp(newXp, xpLevels, selectedExam);
      const newFreezes = bonus?.includes('Streak Freeze Shield')
        ? (currentUser.streakFreezes ?? 0) + 1
        : (currentUser.streakFreezes ?? 0);

      setCurrentUser({
        ...currentUser,
        xp: newXp,
        level: currentTier.level,
        rankTitle: currentTier.title,
        streakFreezes: newFreezes,
      });
    }

    setLatestRewardNotification({
      title: target.title,
      xp: xpReward,
      bonus,
    });

    return { xp: xpReward, bonus };
  };

  const claimDailyChest = () => {
    const allCompleted = dailyChallenges.every(c => c.isCompleted);
    if (!allCompleted || currentUser?.claimedDailyChest) return null;

    const bonusXp = 200;
    const bonusItem = '🛡️ Free Streak Freeze Shield + 200 XP';

    if (currentUser) {
      const newXp = (currentUser.xp ?? 0) + bonusXp;
      const currentTier = resolveTierForXp(newXp, xpLevels, selectedExam);
      setCurrentUser({
        ...currentUser,
        xp: newXp,
        level: currentTier.level,
        rankTitle: currentTier.title,
        streakFreezes: (currentUser.streakFreezes ?? 0) + 1,
        claimedDailyChest: true,
      });
    }

    setLatestRewardNotification({
      title: 'Daily Streak Master Chest',
      xp: bonusXp,
      bonus: bonusItem,
    });

    return { xp: bonusXp, bonus: bonusItem };
  };

  const awardTimeBasedXp = (
    maxXp: number,
    timeSpentSeconds: number,
    totalExpectedSeconds: number,
    reason: string
  ): number => {
    if (!currentUser || maxXp <= 0 || timeSpentSeconds < 10) {
      return 0;
    }
    const ratio = Math.min(1, Math.max(0, timeSpentSeconds / Math.max(1, totalExpectedSeconds)));
    const earned = Math.max(1, Math.round(maxXp * ratio));
    const newXp = (currentUser.xp ?? 0) + earned;
    const currentTier = resolveTierForXp(newXp, xpLevels, selectedExam);

    setCurrentUser(prev =>
      prev
        ? {
            ...prev,
            xp: (prev.xp ?? 0) + earned,
            level: currentTier.level,
            rankTitle: currentTier.title,
          }
        : prev
    );

    setLatestRewardNotification({
      title: reason,
      xp: earned,
      bonus: `${Math.round(ratio * 100)}% time spent`,
    });

    return earned;
  };

  const skipActiveTest = (timeSpentSeconds: number): number => {
    const test = getActiveTest();
    const attempt = getActiveAttempt();
    let earned = 0;
    if (test) {
      const maxXp = test.xpReward ?? 100;
      const expectedSec = Math.max(60, test.durationMinutes * 60);
      earned = awardTimeBasedXp(maxXp, timeSpentSeconds, expectedSec, `Early exit · ${test.title}`);
    }
    if (attempt) {
      setAttempts(prev => {
        const next = { ...prev };
        delete next[attempt.id];
        return next;
      });
    }
    setActiveAttemptId(null);
    setActiveTestId(null);
    setCurrentScreen('main');
    setActiveTab('home');
    return earned;
  };

  const enrollInCourse = async (
    course: ManagedCourse,
    paymentMethod: PaymentMethod,
    options?: {
      couponCode?: string;
      discountApplied?: number;
      pricePaid?: number;
      originalPrice?: number;
      status?: 'active' | 'pending';
      paymentId?: string;
      gatewayOrderId?: string;
      utrNumber?: string;
    }
  ): Promise<CourseEnrollment> => {
    const userId = currentUser?.id || 'usr_guest';
    const isCourseFree = course.isFree || course.price <= 0;
    const baseMrp = isCourseFree ? 0 : Math.max(course.price, course.originalPrice || course.price);
    const computedPaid = isCourseFree
      ? 0
      : Math.max(0, Math.round(options?.pricePaid ?? course.price));
    const originalPrice = isCourseFree ? 0 : Math.max(baseMrp, options?.originalPrice ?? baseMrp);
    const discountApplied = Math.max(0, Math.round(options?.discountApplied ?? originalPrice - computedPaid));
    const cleanCoupon = options?.couponCode?.trim().toUpperCase().slice(0, 32) || undefined;
    const resolvedStatus: 'active' | 'pending' = isCourseFree ? 'active' : options?.status || 'active';

    const enrollment: CourseEnrollment = {
      courseId: course.id,
      userId,
      courseTitle: course.title,
      examId: course.examId,
      pricePaid: computedPaid,
      originalPrice,
      discountApplied,
      couponCode: cleanCoupon,
      status: resolvedStatus,
      paymentMethod: isCourseFree ? 'free' : paymentMethod,
      paymentId: options?.paymentId?.trim().slice(0, 120) || undefined,
      gatewayOrderId: options?.gatewayOrderId?.trim().slice(0, 120) || undefined,
      utrNumber: options?.utrNumber?.trim().slice(0, 64) || undefined,
      enrolledAt: new Date().toISOString(),
    };
    setEnrollments(prev => {
      const filtered = prev.filter(e => e.courseId !== course.id);
      return [enrollment, ...filtered];
    });
    if (auth.currentUser && auth.currentUser.uid === userId) {
      await enrollCourseInFirestore(userId, enrollment).catch(err =>
        console.debug('Enrollment sync error:', err)
      );
      await createOrderRecord({
        courseId: course.id,
        userId,
        studentName: currentUser?.name || auth.currentUser.displayName || 'Student',
        studentEmail: currentUser?.email || auth.currentUser.email || undefined,
        courseTitle: course.title,
        examId: course.examId,
        originalPrice,
        discountApplied,
        pricePaid: computedPaid,
        couponCode: cleanCoupon,
        paymentMethod: enrollment.paymentMethod,
        paymentId: enrollment.paymentId,
        gatewayOrderId: enrollment.gatewayOrderId,
        utrNumber: enrollment.utrNumber,
        status: resolvedStatus,
      }).catch(err => console.debug('Order sync error:', err));
    }
    return enrollment;
  };

  const addWeeklyTask = (title: string, dateStr: string, reminderTime?: string): WeeklyTask => {
    const userId = currentUser?.id || 'usr_guest';
    const taskId = `task_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const task: WeeklyTask = {
      id: taskId,
      userId,
      title: title.trim().slice(0, 140),
      dateStr: dateStr.slice(0, 12),
      reminderTime: reminderTime?.trim() ? reminderTime.trim().slice(0, 10) : undefined,
      isCompleted: false,
      reminded: false,
      createdAt: new Date().toISOString(),
    };
    setWeeklyTasks(prev => [task, ...prev]);
    if (auth.currentUser && auth.currentUser.uid === userId) {
      saveWeeklyTaskToFirestore(userId, task).catch(err =>
        console.debug('Weekly task save error:', err)
      );
    }
    return task;
  };

  const toggleWeeklyTask = (taskId: string) => {
    let nextCompleted = false;
    setWeeklyTasks(prev =>
      prev.map(t => {
        if (t.id !== taskId) return t;
        nextCompleted = !t.isCompleted;
        return { ...t, isCompleted: nextCompleted };
      })
    );
    if (currentUser && auth.currentUser && auth.currentUser.uid === currentUser.id) {
      updateWeeklyTaskInFirestore(currentUser.id, taskId, { isCompleted: nextCompleted }).catch(err =>
        console.debug('Weekly task toggle error:', err)
      );
    }
  };

  const deleteWeeklyTask = (taskId: string) => {
    setWeeklyTasks(prev => prev.filter(t => t.id !== taskId));
    if (currentUser && auth.currentUser && auth.currentUser.uid === currentUser.id) {
      deleteWeeklyTaskFromFirestore(currentUser.id, taskId).catch(err =>
        console.debug('Weekly task delete error:', err)
      );
    }
  };

  const markWeeklyTaskReminded = (taskId: string) => {
    setWeeklyTasks(prev => prev.map(t => (t.id === taskId ? { ...t, reminded: true } : t)));
    if (currentUser && auth.currentUser && auth.currentUser.uid === currentUser.id) {
      updateWeeklyTaskInFirestore(currentUser.id, taskId, { reminded: true }).catch(err =>
        console.debug('Weekly task remind update error:', err)
      );
    }
  };

  const simulateCompleteChallenge = (challengeId: string) => {
    setDailyChallenges(prev =>
      prev.map(c => c.id === challengeId ? { ...c, currentProgress: c.targetProgress, isCompleted: true } : c)
    );
  };

  const resetDailyChallenges = () => {
    setDailyChallenges(INITIAL_DAILY_CHALLENGES);
    if (currentUser) {
      setCurrentUser({ ...currentUser, claimedDailyChest: false });
    }
  };

  const getUserLevelInfo = () => {
    const currentXp = currentUser?.xp ?? 0;
    const effective = getEffectiveExamLevels(xpLevels, selectedExam);
    return resolveLevelWithMaintenance(currentXp, effective);
  };

  const viewSolutions = (resultId: string) => {
    setActiveResultId(resultId);
    setCurrentScreen('solutions');
  };

  const viewResultFromHistory = (resultId: string) => {
    setActiveResultId(resultId);
    setCurrentScreen('result');
  };

  const startPracticeTopic = (topic: Topic) => {
    setActivePracticePyqs(null);
    setActivePracticeTopic(topic);
    setCurrentScreen('practice_session');
  };

  const openPracticePyq = (filter?: { mode?: 'topics' | 'pyq'; subject?: string; chapter?: string; year?: number }) => {
    setPracticePyqFilter({ mode: 'pyq', ...(filter || {}) });
    setActiveTab('practice');
    setCurrentScreen('main');
  };

  const startPyqPracticeSession = (payload: {
    title: string;
    subject: string;
    chapter?: string;
    year?: number;
    questions: PyqQuestion[];
    returnScreen?: 'main' | 'course_detail';
  }) => {
    setActivePracticeTopic(null);
    setActivePracticePyqs(payload);
    setCurrentScreen('practice_session');
  };

  const clearActivePracticePyqs = () => setActivePracticePyqs(null);

  const openCourseDetail = (courseId: string) => {
    setActiveCourseId(courseId);
    setCurrentScreen('course_detail');
  };

  const getActiveTest = () => {
    return tests.find(t => t.id === activeTestId);
  };

  const getActiveAttempt = () => {
    if (!activeAttemptId) return undefined;
    return attempts[activeAttemptId];
  };

  const getActiveResult = () => {
    if (!activeResultId) return results[0];
    return results.find(r => r.attemptId === activeResultId) || results[0];
  };

  const getLastUnfinishedTest = () => {
    const unfinishedAttempts = Object.values(attempts).filter(a => !a.isCompleted);
    if (unfinishedAttempts.length === 0) return null;
    
    // Sort latest started
    unfinishedAttempts.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
    const latestAttempt = unfinishedAttempts[0];
    const test = tests.find(t => t.id === latestAttempt.testId);
    if (!test) return null;

    return { test, attempt: latestAttempt };
  };

  const getRecommendedTests = () => {
    // Strictly show only tests created for the student's selected exam
    return tests.filter(t => t.examId === selectedExam);
  };

  const getLatestTests = () => {
    // Strictly show only recently added tests for the student's selected exam
    return tests
      .filter(t => t.examId === selectedExam)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  };

  const getFilteredTests = (filter: 'All' | 'New' | 'Attempted' | 'Unattempted') => {
    const examTests = tests.filter(t => t.examId === selectedExam);
    const attemptedTestIds = new Set(results.map(r => r.testId));

    switch (filter) {
      case 'New':
        return examTests.filter(t => t.isNew);
      case 'Attempted':
        return examTests.filter(t => attemptedTestIds.has(t.id));
      case 'Unattempted':
        return examTests.filter(t => !attemptedTestIds.has(t.id));
      case 'All':
      default:
        return examTests;
    }
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        currentScreen,
        activeTab,
        selectedExam,
        tests,
        attempts,
        results,
        activeTestId,
        activeAttemptId,
        activeResultId,
        activePracticeTopic,
        activeCourseId,
        openCourseDetail,
        leaderboardTab,
        dailyChallenges,
        isFirebaseConnected,
        isSyncingWithFirebase,
        firebaseAuthError,
        pendingPhoneSignup,
        isAuthReady,
        isAdmin,
        adminRole,
        adminScope,
        topics,
        testSubjects,
        testTabsConfig,
        availableExams,
        customExamCategories,
        pyqs,
        practicePyqFilter,
        setPracticePyqFilter,
        openPracticePyq,
        activePracticePyqs,
        startPyqPracticeSession,
        clearActivePracticePyqs,
        courses,
        enrollments,
        weeklyTasks,
        announcements,
        homeBanners,
        blogPosts,
        activeBlogPostId,
        setActiveBlogPostId,
        openBlog,
        studentNotices,
        markStudentNoticeAsRead,
        cloudExamSchedules,
        refreshCloudCatalog,
        enrollInCourse,
        addWeeklyTask,
        toggleWeeklyTask,
        deleteWeeklyTask,
        markWeeklyTaskReminded,
        awardTimeBasedXp,
        skipActiveTest,
        signInWithGoogle,
        loginWithUsernameOrEmail,
        signupWithUsernameOrEmail,
        completePhoneRegistration,
        cancelPendingPhoneSignup,
        sendPasswordReset,
        sendMobileOtp,
        verifyMobileOtp,
        resetMobileOtp,
        clearAuthError,
        claimDailyChallenge,
        claimDailyChest,
        incrementChallengeProgress,
        simulateCompleteChallenge,
        resetDailyChallenges,
        xpLevels,
        getUserLevelInfo,
        latestRewardNotification,
        dismissRewardNotification,
        setCurrentScreen,
        setActiveTab,
        setSelectedExam,
        login,
        signup,
        logout,
        updateUser,
        updateProfile: updateUser,
        startTest,
        beginTestInterface,
        resumeTest,
        saveAnswer,
        clearAnswer,
        toggleMarkForReview,
        submitActiveTest,
        viewSolutions,
        viewResultFromHistory,
        startPracticeTopic,
        getActiveTest,
        getActiveAttempt,
        getActiveResult,
        getLastUnfinishedTest,
        getRecommendedTests,
        getLatestTests,
        getFilteredTests,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
