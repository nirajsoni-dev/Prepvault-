/**
 * PrepVault Data Structures
 * Designed for modularity and future backend database connection
 */

export type BuiltinExamType =
  | 'jee-main'
  | 'jee-advanced'
  | 'neet'
  | 'cuet'
  | 'ssc'
  | 'banking'
  | 'other';

export type ExamType = BuiltinExamType | (string & {});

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
  category: 'Full Test' | 'Part Test' | 'Practice Test' | 'Subject Test' | 'Chapter Test';
  subject?: SubjectType | string;
  chapter?: string;
  bannerUrl?: string;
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
  adminUserCode?: string;
  registrationCompleted?: boolean;
  name: string;
  email: string;
  phoneNumber?: string;
  username?: string;
  authProvider?: 'google' | 'phone' | 'password';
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

export interface LegacyLeaderboardEntry {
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
  | 'blog'
  | 'admin';

export type MainTab = 
  | 'home' 
  | 'tests' 
  | 'practice' 
  | 'courses' 
  | 'profile';

export type AdminRole =
  | 'super_admin'
  | 'admin'
  | 'exam_admin'
  | 'exam_editor'
  | 'live_host'
  | 'editor'
  | 'test_manager'
  | 'finance_manager'
  | 'community_manager'
  | 'support_agent'
  | 'analyst'
  | 'custom';

export type AdminTab =
  | 'overview'
  | 'live_classes'
  | 'courses'
  | 'course_content'
  | 'orders'
  | 'students'
  | 'tests'
  | 'pdf_import'
  | 'questions'
  | 'topics'
  | 'pyqs'
  | 'schedules'
  | 'announcements'
  | 'banners'
  | 'blogs'
  | 'xp_levels'
  | 'catalog'
  | 'access';

export type RoleAccent = 'emerald' | 'indigo' | 'amber' | 'sky' | 'rose' | 'violet' | 'teal' | 'orange' | 'slate';

export interface CustomRoleDefinition {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  accent: RoleAccent;
  allowedTabs: AdminTab[];
  requiresExamScope: boolean;
  canEditContent: boolean;
  canDeleteContent: boolean;
  canManageOrders: boolean;
  canManageStudents: boolean;
  canManageXpLevels: boolean;
  canManageSchedules: boolean;
  canManageAnnouncements: boolean;
  canHostLive: boolean;
  canEndLiveClasses?: boolean;
  canManageTeachers?: boolean;
  canManageBlogs?: boolean;
  canManageBanners?: boolean;
  isReadOnly: boolean;
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface AdminUser {
  uid: string;
  email: string;
  name: string;
  role: AdminRole;
  customRoleId?: string;
  assignedExams?: ExamType[];
  title?: string;
  isActive?: boolean;
  addedBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface AdminScope {
  role: AdminRole | null;
  customRoleId?: string;
  customRole?: CustomRoleDefinition | null;
  assignedExams: ExamType[];
  title?: string;
  isActive: boolean;
}

export interface ManagedTest {
  id: string;
  title: string;
  examId: ExamType;
  category: 'Full Test' | 'Part Test' | 'Practice Test' | 'Subject Test' | 'Chapter Test';
  courseId?: string;
  subject?: SubjectType | string;
  chapter?: string;
  bannerUrl?: string;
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

export interface BatchNotice {
  id: string;
  courseId: string;
  courseTitle?: string;
  title: string;
  message: string;
  priority: 'info' | 'important' | 'urgent';
  isActive: boolean;
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface StudentNotice {
  id: string;
  userId: string;
  studentName?: string;
  title: string;
  message: string;
  priority: 'info' | 'important' | 'urgent';
  isRead?: boolean;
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

export interface CourseTeacher {
  id: string;
  name: string;
  subject: string;
  roleTitle?: string;
  experience?: string;
  bio?: string;
  photoUrl?: string;
  scheduleNote?: string;
  staffCode?: string;
}

export interface ManagedCourse {
  id: string;
  title: string;
  description: string;
  exploreDescription?: string;
  courseType: CourseType;
  examId: ExamType;
  examIds?: ExamType[];
  subjects?: string[];
  teachers?: CourseTeacher[];
  price: number;
  originalPrice?: number;
  isFree: boolean;
  durationLabel: string;
  classLevel?: string;
  batchCode?: string;
  batchOrder?: number;
  batchTag?: string;
  teacherSubtitle?: string;
  upiId?: string;
  couponCode?: string;
  couponDiscountPercent?: number;
  enrollmentsEnabled?: boolean;
  bannerUrl?: string;
  highlights: string[];
  isPublished: boolean;
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export type PaymentMethod = 'free' | 'razorpay' | 'upi' | 'card' | 'manual' | 'demo';

export interface CourseEnrollment {
  courseId: string;
  userId: string;
  courseTitle: string;
  examId: ExamType;
  pricePaid: number;
  originalPrice?: number;
  discountApplied?: number;
  couponCode?: string;
  paymentId?: string;
  gatewayOrderId?: string;
  utrNumber?: string;
  status?: 'active' | 'pending' | 'revoked';
  paymentMethod: PaymentMethod;
  enrolledAt: string;
}

export interface EnrollmentOrder {
  id: string;
  courseId: string;
  userId: string;
  studentName: string;
  studentEmail?: string;
  courseTitle: string;
  examId: ExamType;
  originalPrice: number;
  discountApplied: number;
  pricePaid: number;
  couponCode?: string;
  paymentId?: string;
  gatewayOrderId?: string;
  utrNumber?: string;
  paymentMethod: PaymentMethod;
  status: 'active' | 'pending' | 'revoked';
  createdAt?: string | null;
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
  subject: string;
  title: string;
  orderIndex: number;
  summary: string;
  isFreePreview?: boolean;
  isPublished: boolean;
  updatedAt?: string | null;
}

export type CourseSectionIconKey =
  | 'folder'
  | 'book'
  | 'video'
  | 'file'
  | 'link'
  | 'calendar'
  | 'sparkles'
  | 'message'
  | 'award'
  | 'help';

export type CourseSectionAccent =
  | 'indigo'
  | 'emerald'
  | 'sky'
  | 'amber'
  | 'rose'
  | 'slate';

export type CourseSectionItemType = 'note' | 'video' | 'resource' | 'link' | 'dpp';

export interface CourseSection {
  id: string;
  courseId: string;
  title: string;
  subtitle: string;
  iconKey: CourseSectionIconKey;
  accentColor: CourseSectionAccent;
  orderIndex: number;
  isFreePreview?: boolean;
  isPublished: boolean;
  updatedAt?: string | null;
}

export interface CourseSectionFolder {
  id: string;
  courseId: string;
  sectionId: string;
  parentFolderId?: string;
  title: string;
  description?: string;
  orderIndex: number;
  isFreePreview?: boolean;
  isPublished: boolean;
  updatedAt?: string | null;
}

export interface CourseSectionItem {
  id: string;
  courseId: string;
  sectionId: string;
  folderId?: string;
  itemType: CourseSectionItemType;
  title: string;
  body?: string;
  url?: string;
  durationLabel?: string;
  orderIndex: number;
  isFreePreview?: boolean;
  isPublished: boolean;
  updatedAt?: string | null;
}

export interface DppSheetQuestion {
  id: string;
  courseId: string;
  itemId: string;
  questionCode?: string;
  questionOrder: number;
  questionText: string;
  questionType: 'single' | 'numerical';
  options?: { id: string; text: string }[];
  correctAnswerText: string;
  explanation: string;
  imageUrl?: string;
  videoSolutionUrl?: string;
  difficulty: 'Easy' | 'Moderate' | 'Hard';
  shift?: string;
  year?: number;
  updatedAt?: string | null;
}

export interface CustomClassLevel {
  id: string;
  name: string;
  code: string;
  order: number;
  isActive: boolean;
  updatedAt?: string | null;
}

export interface CustomExamCategory {
  id: string;
  name: string;
  shortName: string;
  code: string;
  order: number;
  isActive: boolean;
  updatedAt?: string | null;
}

export type LiveLectureStatus = 'scheduled' | 'live' | 'ended';
export type LiveBroadcastMode = 'native' | 'external';
export type LiveBroadcastSource = 'camera' | 'screen' | 'board';

export interface CourseItem {
  id: string;
  courseId: string;
  chapterId: string;
  subject: string;
  itemType: CourseItemType;
  title: string;
  orderIndex: number;
  body?: string;
  url?: string;
  imageUrl?: string;
  durationLabel?: string;
  resourceKind?: ResourceKind;
  options?: { id: string; text: string }[];
  correctAnswerText?: string;
  marks?: number;
  negativeMarks?: number;
  isLive?: boolean;
  liveStatus?: LiveLectureStatus;
  broadcastMode?: LiveBroadcastMode;
  scheduledAt?: string;
  teacherName?: string;
  recordingUrl?: string;
  isFreePreview?: boolean;
  isPublished: boolean;
  updatedAt?: string | null;
}

export interface LiveBroadcastSession {
  id: string;
  courseId: string;
  itemId: string;
  hostUid: string;
  hostName: string;
  sourceMode: LiveBroadcastSource;
  isActive: boolean;
  viewerCount: number;
  micMuted: boolean;
  camOff: boolean;
  announcement?: string;
  startedAt?: string | null;
  endedAt?: string | null;
  updatedAt?: string | null;
}

export interface LiveBroadcastPeer {
  viewerUid: string;
  viewerName: string;
  status: 'joining' | 'offered' | 'answered' | 'connected';
  offerSdp?: string;
  answerSdp?: string;
  hostCandidatesJson?: string;
  viewerCandidatesJson?: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface LiveLectureMessage {
  id: string;
  courseId: string;
  itemId: string;
  senderUid: string;
  senderName: string;
  senderRole: 'student' | 'teacher';
  text: string;
  isPinned?: boolean;
  isDoubt?: boolean;
  answerText?: string;
  answeredBy?: string;
  createdAt?: string | null;
}

export interface LiveLecturePollOption {
  id: string;
  text: string;
}

export interface LiveLecturePoll {
  id: string;
  courseId: string;
  itemId: string;
  question: string;
  options: LiveLecturePollOption[];
  isActive: boolean;
  correctOptionId?: string;
  createdBy: string;
  createdAt?: string | null;
}

export interface LiveLecturePollVote {
  voterUid: string;
  optionId: string;
  votedAt?: string | null;
}

export interface XpLevel {
  id: string;
  level: number;
  title: string;
  minXp: number;
  maxXp: number;
  maintainXp?: number;
  examId?: ExamType | 'global';
  badge: string;
  isActive: boolean;
  updatedAt?: string | null;
}

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  avatarUrl?: string;
  examId: ExamType;
  xp: number;
  level: number;
  rankTitle: string;
  updatedAt?: string | null;
}

export interface BatchXpConfig {
  courseId: string;
  isEnabled: boolean;
  groupSize: number;
  promoteTopCount: number;
  safeEndRank: number;
  cycleLabel: string;
  updatedAt?: string | null;
}

export type CohortOutcome = 'promoted' | 'stayed' | 'demoted' | 'new';
export type CohortZone = 'promote' | 'safe' | 'demote';

export interface BatchXpMember {
  userId: string;
  courseId: string;
  displayName: string;
  avatarUrl?: string;
  xp: number;
  level: number;
  groupNumber: number;
  lastOutcome?: CohortOutcome;
  lastRank?: number;
  updatedAt?: string | null;
}

export interface RankedBatchMember extends BatchXpMember {
  rankInGroup: number;
  zone: CohortZone;
  projectedLevel: number;
}

export interface BatchCohortGroup {
  groupNumber: number;
  members: RankedBatchMember[];
}

export interface ManagedSubject {
  id: string;
  name: string;
  slug: string;
  examId: ExamType | 'all';
  icon: string;
  order: number;
  isActive: boolean;
  updatedAt?: string | null;
}

export interface PyqQuestion {
  id: string;
  questionCode?: string;
  setKind?: 'pyq' | 'dpp';
  classLevel?: string;
  questionOrder?: number;
  examId: ExamType;
  subject: string;
  chapter: string;
  year: number;
  shift?: string;
  questionText: string;
  questionType: 'single' | 'numerical';
  options?: { id: string; text: string }[];
  correctAnswerText: string;
  explanation: string;
  imageUrl?: string;
  videoSolutionUrl?: string;
  difficulty: 'Easy' | 'Moderate' | 'Hard';
  isActive: boolean;
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export type TestTabId = 'full' | 'part' | 'subject' | 'chapter';

export interface TestTabItemConfig {
  id: TestTabId;
  label: string;
  enabled: boolean;
  order: number;
}

export interface TestTabsConfig {
  id: 'testTabs';
  fullLabel: string;
  fullEnabled: boolean;
  fullOrder: number;
  partLabel: string;
  partEnabled: boolean;
  partOrder: number;
  subjectLabel: string;
  subjectEnabled: boolean;
  subjectOrder: number;
  chapterLabel: string;
  chapterEnabled: boolean;
  chapterOrder: number;
  updatedAt?: string | null;
}

export type StaffCategory = 'teacher' | 'staff';

export interface StaffMember {
  id: string;
  staffCode: string;
  category: StaffCategory;
  name: string;
  email: string;
  phoneNumber: string;
  designation?: string;
  subjects?: string[];
  assignedExams?: ExamType[];
  isActive: boolean;
  addedBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export type BlogCategory =
  | 'Exam Updates'
  | 'Study Strategy'
  | 'Notifications'
  | 'Guides'
  | 'Results'
  | 'General';

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: BlogCategory;
  targetExam: ExamType | 'all';
  coverBanner: string;
  authorName: string;
  readMinutes: number;
  highlights: string[];
  body: string;
  importantDate?: string;
  referenceLabel?: string;
  referenceUrl?: string;
  tags: string[];
  isPublished: boolean;
  isPinned: boolean;
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export type BannerLinkType = 'none' | 'course' | 'blog';

export interface HomeBanner {
  id: string;
  title: string;
  subtitle: string;
  bannerMedia: string;
  ctaLabel: string;
  linkType: BannerLinkType;
  linkTargetId: string;
  linkTargetTitle?: string;
  targetExam: ExamType | 'all';
  orderIndex: number;
  isActive: boolean;
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}
