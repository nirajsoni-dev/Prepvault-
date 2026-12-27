import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { 
  User, 
  ExamType, 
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
  Announcement,
  ManagedCourse,
  ManagedExamSchedule,
  ManagedQuestion,
  ManagedTest,
  Question,
  CourseEnrollment,
  WeeklyTask
} from '../types';
import { 
  SAMPLE_TESTS, 
  EXAMS_LIST, 
  TOPICS_DATA, 
  INITIAL_LEADERBOARD, 
  INITIAL_DAILY_CHALLENGES, 
  XP_LEVEL_TIERS 
} from '../data/mockData';
import { auth, googleProvider, signInWithPopup, fbSignOut } from '../firebase/config';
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
  fetchWeeklyTasksFromFirestore
} from '../firebase/firestoreService';
import {
  checkIsAdmin,
  fetchActiveAnnouncements,
  fetchActiveExamSchedules,
  fetchActiveTopics,
  fetchPublicQuestionsForTest,
  fetchPublishedCourses,
  fetchPublishedTests
} from '../firebase/adminService';

interface AppContextType {
  currentUser: User | null;
  currentScreen: AppScreen;
  activeTab: MainTab;
  selectedExam: ExamType;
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
  isAuthReady: boolean;
  isAdmin: boolean;
  adminRole: AdminRole | null;
  topics: Topic[];
  courses: ManagedCourse[];
  enrollments: CourseEnrollment[];
  weeklyTasks: WeeklyTask[];
  announcements: Announcement[];
  cloudExamSchedules: Record<string, ManagedExamSchedule>;
  refreshCloudCatalog: () => Promise<void>;
  enrollInCourse: (course: ManagedCourse, paymentMethod: 'free' | 'upi' | 'card' | 'demo') => Promise<CourseEnrollment>;
  addWeeklyTask: (title: string, dateStr: string, reminderTime?: string) => WeeklyTask;
  toggleWeeklyTask: (taskId: string) => void;
  deleteWeeklyTask: (taskId: string) => void;
  markWeeklyTaskReminded: (taskId: string) => void;
  awardTimeBasedXp: (maxXp: number, timeSpentSeconds: number, totalExpectedSeconds: number, reason: string) => number;
  skipActiveTest: (timeSpentSeconds: number) => number;
  signInWithGoogle: (stayOnCurrentScreen?: boolean) => Promise<void>;
  claimDailyChallenge: (challengeId: string) => { xp: number; bonus?: string } | null;
  claimDailyChest: () => { xp: number; bonus: string } | null;
  incrementChallengeProgress: (category: ChallengeCategory, amount?: number) => void;
  simulateCompleteChallenge: (challengeId: string) => void;
  resetDailyChallenges: () => void;
  getUserLevelInfo: () => {
    currentTier: typeof XP_LEVEL_TIERS[0];
    nextTier?: typeof XP_LEVEL_TIERS[0];
    progressPercent: number;
    xpToNext: number;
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
  const [cloudExamSchedules, setCloudExamSchedules] = useState<Record<string, ManagedExamSchedule>>({});
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminRole, setAdminRole] = useState<AdminRole | null>(null);
  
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
      const [cloudTests, cloudCourses, cloudTopics, cloudSchedules, cloudAnnouncements] = await Promise.all([
        fetchPublishedTests(50),
        fetchPublishedCourses(50),
        fetchActiveTopics(100),
        fetchActiveExamSchedules(),
        fetchActiveAnnouncements(10),
      ]);

      setCourses(cloudCourses);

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

      if (cloudSchedules.length > 0) {
        const schedMap: Record<string, ManagedExamSchedule> = {};
        cloudSchedules.forEach(s => {
          schedMap[s.examId] = s;
        });
        setCloudExamSchedules(schedMap);
      }

      setAnnouncements(cloudAnnouncements);
    } catch (err) {
      console.debug('Cloud catalog refresh error:', err);
    }
  };

  // Load published cloud catalog once on mount
  useEffect(() => {
    refreshCloudCatalog();
    if (window.location.hash === '#admin' || window.location.search.includes('admin=1')) {
      setCurrentScreen('admin');
    }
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

          // Fetch existing user doc from Firestore
          const cloudProfile = await fetchUserProfileFromFirestore(fbUser.uid);
          if (cloudProfile) {
            setCurrentUser(cloudProfile);
          } else {
            // First time Firebase login: initialize Firestore profile at zero
            const newProfile: User = {
              id: fbUser.uid,
              name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Student Aspirant',
              email: fbUser.email || '',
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

          // Fetch user's saved test results, challenges, enrollments, and weekly tasks from Firestore
          const [cloudResults, cloudChallenges, cloudEnrollments, cloudTasks] = await Promise.all([
            fetchTestResultsFromFirestore(fbUser.uid),
            fetchDailyChallengesFromFirestore(fbUser.uid),
            fetchEnrollmentsFromFirestore(fbUser.uid),
            fetchWeeklyTasksFromFirestore(fbUser.uid),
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
        setIsAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  // Persistence effects
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('prepvault_user', JSON.stringify(currentUser));
      // Sync with Firestore if logged in with Firebase
      if (auth.currentUser && auth.currentUser.uid === currentUser.id) {
        syncUserProfileToFirestore(currentUser).catch(err => console.debug('Firestore user sync error:', err));
      }
    } else {
      localStorage.removeItem('prepvault_user');
    }
  }, [currentUser]);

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
          name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Student Aspirant',
          email: fbUser.email || '',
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
      console.error('Google sign in error:', err);
      const message = err instanceof Error ? err.message : 'Google sign-in failed. Please try again.';
      setFirebaseAuthError(message);
    } finally {
      setIsSyncingWithFirebase(false);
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
    setCurrentUser(null);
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
      const currentTier = XP_LEVEL_TIERS.slice().reverse().find(t => newXp >= t.minXp) || XP_LEVEL_TIERS[0];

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
      const currentTier = XP_LEVEL_TIERS.slice().reverse().find(t => newXp >= t.minXp) || XP_LEVEL_TIERS[0];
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
      const currentTier = XP_LEVEL_TIERS.slice().reverse().find(t => newXp >= t.minXp) || XP_LEVEL_TIERS[0];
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
    const currentTier = XP_LEVEL_TIERS.slice().reverse().find(t => newXp >= t.minXp) || XP_LEVEL_TIERS[0];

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
    paymentMethod: 'free' | 'upi' | 'card' | 'demo'
  ): Promise<CourseEnrollment> => {
    const userId = currentUser?.id || 'usr_guest';
    const enrollment: CourseEnrollment = {
      courseId: course.id,
      userId,
      courseTitle: course.title,
      examId: course.examId,
      pricePaid: course.isFree ? 0 : course.price,
      paymentMethod: course.isFree ? 'free' : paymentMethod,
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
    const currentTier = XP_LEVEL_TIERS.slice().reverse().find(t => currentXp >= t.minXp) || XP_LEVEL_TIERS[0];
    const nextTier = XP_LEVEL_TIERS.find(t => t.level === currentTier.level + 1);

    let progressPercent = 100;
    let xpToNext = 0;
    if (nextTier) {
      const range = nextTier.minXp - currentTier.minXp;
      const gained = currentXp - currentTier.minXp;
      progressPercent = Math.min(100, Math.max(0, Math.round((gained / range) * 100)));
      xpToNext = Math.max(0, nextTier.minXp - currentXp);
    }

    return { currentTier, nextTier, progressPercent, xpToNext };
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
    setActivePracticeTopic(topic);
    setCurrentScreen('practice_session');
  };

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
    // Tests for currently selected exam
    const examTests = tests.filter(t => t.examId === selectedExam);
    return examTests.length > 0 ? examTests : tests.slice(0, 3);
  };

  const getLatestTests = () => {
    return [...tests].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  };

  const getFilteredTests = (filter: 'All' | 'New' | 'Attempted' | 'Unattempted') => {
    const examTests = tests.filter(t => t.examId === selectedExam || selectedExam === 'other');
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
        isAuthReady,
        isAdmin,
        adminRole,
        topics,
        courses,
        enrollments,
        weeklyTasks,
        announcements,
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
        claimDailyChallenge,
        claimDailyChest,
        incrementChallengeProgress,
        simulateCompleteChallenge,
        resetDailyChallenges,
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
