/**
 * PrepVault Data Structures
 * Designed for modularity and future backend database connection
 */

export type ExamType = 
  | 'jee-main' 
  | 'jee-advanced' 
  | 'neet' 
  | 'cuet' 
  | 'ssc' 
  | 'banking' 
  | 'other';

export interface ExamInfo {
  id: ExamType;
  name: string;
  shortName: string;
  tagline: string;
  subjects: SubjectType[];
  color: string;
}

export type SubjectType = 
  | 'physics' 
  | 'chemistry' 
  | 'mathematics' 
  | 'biology' 
  | 'english' 
  | 'reasoning' 
  | 'general-awareness';

export interface Topic {
  id: string;
  name: string;
  subject: SubjectType;
  examId: ExamType;
  questionCount: number;
  masteryPercentage?: number;
}

export type QuestionType = 'single' | 'multiple' | 'numerical';

export interface QuestionOption {
  id: string;
  text: string;
  image?: string;
}

export interface Question {
  id: string;
  testId: string;
  questionNumber: number;
  questionText: string;
  questionImage?: string;
  svgDiagramType?: 'circuit' | 'lens' | 'cell' | 'organic' | 'graph' | 'projectile';
  options?: QuestionOption[];
  correctAnswer: string | string[] | number; // option id(s) or numerical value
  numericalTolerance?: number; // e.g. ±0.1
  explanation: string;
  questionType: QuestionType;
  marks: number;
  negativeMarks: number;
  subject: SubjectType;
  topic: string;
  difficulty: 'Easy' | 'Moderate' | 'Hard';
}

export interface TestSeries {
  id: string;
  title: string;
  examId: ExamType;
  description: string;
  testsCount: number;
  featured?: boolean;
}

export interface Test {
  id: string;
  seriesId?: string;
  courseId?: string;
  title: string;
  examId: ExamType;
  category: 'Full Test' | 'Practice Test' | 'Subject Test' | 'Chapter Test';
  subject?: SubjectType;
  totalQuestions: number;
  durationMinutes: number;
  totalMarks: number;
  positiveMarks: number;
  negativeMarks: number;
  difficulty: 'Easy' | 'Moderate' | 'Hard';
  isNew?: boolean;
  xpReward?: number;
  instructions: string[];
  questions: Question[];
  createdAt: string;
}

export type QuestionAnswerStatus = 
  | 'unvisited' 
  | 'unanswered' 
  | 'answered' 
  | 'marked_review' 
  | 'answered_marked_review';

export interface AnswerState {
  questionId: string;
  selectedOption?: string; // for single
  selectedOptions?: string[]; // for multiple
  numericalValue?: string; // for numerical
  status: QuestionAnswerStatus;
  timeSpentSeconds: number;
}

export interface TestAttempt {
  id: string;
  testId: string;
  userId: string;
  startedAt: string;
  submittedAt?: string;
  isCompleted: boolean;
  answers: Record<string, AnswerState>; // questionId -> AnswerState
  currentQuestionIndex: number;
  timeRemainingSeconds: number;
}

export interface SubjectPerformance {
  subject: SubjectType;
  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  score: number;
  maxScore: number;
  accuracy: number;
}

export interface TestResult {
  attemptId: string;
  testId: string;
  testTitle: string;
  examId: ExamType;
  score: number;
  maxMarks: number;
  percentage: number;
  accuracy: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  markedReviewCount: number;
  timeTakenSeconds: number;
  totalTimeSeconds: number;
  completedAt: string;
  subjectBreakdown: Record<string, SubjectPerformance>;
  rankEstimate?: number;
  percentileEstimate?: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  selectedExam: ExamType;
  classGrade: string; // 'Class 11' | 'Class 12' | 'Dropper / Target' | 'Graduate'
  avatarUrl?: string;
  streakDays: number;
  testsAttempted: number;
  averageScore: number;
  accuracy: number;
  joinedDate: string;
  xp?: number;
  level?: number;
  rankTitle?: string;
  streakFreezes?: number;
  claimedDailyChest?: boolean;
}

export type ChallengeCategory = 'practice' | 'test' | 'accuracy' | 'revision';

export interface DailyChallenge {
  id: string;
  title: string;
  description: string;
  category: ChallengeCategory;
  iconType: 'zap' | 'target' | 'book' | 'flame' | 'sparkles';
  xpReward: number;
  bonusReward?: string; // e.g. "Streak Shield", "Accuracy Badge", "Double XP"
  currentProgress: number;
  targetProgress: number;
  unit: string;
  isCompleted: boolean;
  isClaimed: boolean;
  actionLabel: string;
  actionDestination: {
    type: 'tab' | 'screen';
    target: string;
  };
}

export interface LeaderboardEntry {
  rank: number;
  studentName: string;
  avatar: string;
  score: number;
  maxMarks: number;
  percentage: number;
  exam: string;
  testTitle?: string;
  isCurrentUser?: boolean;
}

export type AppScreen = 
  | 'splash' 
  | 'login' 
  | 'signup' 
  | 'forgot_password' 
  | 'main' 
  | 'exam_select' 
  | 'exam_selection' 
  | 'test_instructions' 
  | 'test_interface' 
  | 'result' 
  | 'solutions' 
  | 'practice_session' 
  | 'leaderboard'
  | 'analytics'
  | 'course_detail'
  | 'gmail'
  | 'admin';

export type MainTab = 
  | 'home' 
  | 'tests' 
  | 'practice' 
  | 'courses' 
  | 'profile';

export type AdminRole = 'super_admin' | 'admin' | 'editor';

export interface AdminUser {
  uid: string;
  email: string;
  name: string;
  role: AdminRole;
  addedBy: string;
  createdAt?: string | null;
}

export interface ManagedTest {
  id: string;
  title: string;
  examId: ExamType;
  category: 'Full Test' | 'Practice Test' | 'Subject Test' | 'Chapter Test';
  courseId?: string;
  subject?: SubjectType | '';
  totalQuestions: number;
  durationMinutes: number;
  totalMarks: number;
  positiveMarks: number;
  negativeMarks: number;
  difficulty: 'Easy' | 'Moderate' | 'Hard';
  isNew: boolean;
  isPublished: boolean;
  xpReward?: number;
  instructions: string[];
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ManagedQuestion {
  id: string;
  testId: string;
  questionNumber: number;
  questionText: string;
  questionType: QuestionType;
  options?: { id: string; text: string }[];
  correctAnswerText: string;
  numericalTolerance?: number;
  explanation: string;
  marks: number;
  negativeMarks: number;
  subject: SubjectType;
  topic: string;
  difficulty: 'Easy' | 'Moderate' | 'Hard';
  updatedAt?: string | null;
}

export interface ManagedTopic {
  id: string;
  name: string;
  subject: SubjectType;
  examId: ExamType;
  questionCount: number;
  masteryPercentage?: number;
  isActive: boolean;
  updatedAt?: string | null;
}

export interface ManagedExamSchedule {
  examId: ExamType;
  examFullName: string;
  conductingBody: string;
  prepCycleStartDate: string;
  recommendedDailyQuestions: number;
  criticalFocusSummary: string;
  primarySessionName: string;
  primaryTargetDate: string;
  secondarySessionName?: string;
  secondaryTargetDate?: string;
  isActive: boolean;
  updatedAt?: string | null;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  targetExam: ExamType | 'all';
  priority: 'info' | 'important' | 'urgent';
  isActive: boolean;
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  createdAt?: string | null;
}

export type CourseType = 'test-series' | 'full-course' | 'crash-course' | 'revision' | 'other';

export interface ManagedCourse {
  id: string;
  title: string;
  description: string;
  courseType: CourseType;
  examId: ExamType;
  price: number;
  isFree: boolean;
  durationLabel: string;
  highlights: string[];
  isPublished: boolean;
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface CourseEnrollment {
  courseId: string;
  userId: string;
  courseTitle: string;
  examId: ExamType;
  pricePaid: number;
  paymentMethod: 'free' | 'upi' | 'card' | 'demo';
  enrolledAt: string;
}

export interface WeeklyTask {
  id: string;
  userId: string;
  title: string;
  dateStr: string; // YYYY-MM-DD
  reminderTime?: string; // HH:MM
  isCompleted: boolean;
  reminded?: boolean;
  createdAt: string;
}

export type CourseItemType = 'lecture' | 'note' | 'resource' | 'question';

export type ResourceKind = 'pdf' | 'slides' | 'sheet' | 'link' | 'other';

export interface CourseChapter {
  id: string;
  courseId: string;
  subject: SubjectType;
  title: string;
  orderIndex: number;
  summary: string;
  isPublished: boolean;
  updatedAt?: string | null;
}

export interface CourseItem {
  id: string;
  courseId: string;
  chapterId: string;
  subject: SubjectType;
  itemType: CourseItemType;
  title: string;
  orderIndex: number;
  body?: string;
  url?: string;
  durationLabel?: string;
  resourceKind?: ResourceKind;
  options?: { id: string; text: string }[];
  correctAnswerText?: string;
  marks?: number;
  negativeMarks?: number;
  isPublished: boolean;
  updatedAt?: string | null;
}

