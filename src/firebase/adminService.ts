import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  orderBy,
  serverTimestamp,
  writeBatch,
  Timestamp,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import { db, auth, OperationType, handleFirestoreError } from './config';
import {
  AdminRole,
  AdminUser,
  Announcement,
  AuditLog,
  BatchCohortGroup,
  BatchNotice,
  BatchXpConfig,
  BatchXpMember,
  CourseChapter,
  CourseEnrollment,
  CourseItem,
  CourseTeacher,
  CustomRoleDefinition,
  EnrollmentOrder,
  StudentNotice,
  ExamType,
  LeaderboardEntry,
  LiveLectureMessage,
  LiveLecturePoll,
  LiveLecturePollOption,
  LiveLecturePollVote,
  LiveLectureStatus,
  ManagedCourse,
  ManagedExamSchedule,
  ManagedQuestion,
  ManagedSubject,
  ManagedTest,
  ManagedTopic,
  PyqQuestion,
  RoleAccent,
  StaffCategory,
  StaffMember,
  SubjectType,
  TestResult,
  TestTabsConfig,
  User,
  XpLevel,
} from '../types';
import { SAMPLE_TESTS, TOPICS_DATA, XP_LEVEL_TIERS } from '../data/mockData';
import { EXAM_SCHEDULES } from '../data/examSchedules';
import { toCourseSubjectId } from '../utils/courseMeta';
import { sanitizeBannerValue, sanitizeQuestionImageUrl } from '../utils/banners';
import { DEFAULT_TEST_TABS_CONFIG } from '../utils/testTabs';
import {
  computeNextBatchCode,
  computeNextQuestionCode,
  generateStaffCode,
  isValidPhoneE164,
  normalizePhoneE164,
} from '../utils/identifiers';
import {
  DEFAULT_BATCH_XP_CONFIG,
  getEffectiveExamLevels,
  resolveLevelWithMaintenance,
  sortXpLevels,
} from '../utils/xpHub';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'nirajsoni9336ns@gmail.com';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export function sanitizeId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  if (cleaned.length >= 1 && ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}_${Date.now()}`;
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

function formatTimestamp(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return null;
}

export function isCurrentUserBootstrappedAdmin(): boolean {
  const user = auth.currentUser;
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL
  );
}

/**
 * Checks whether the currently signed-in Firebase Auth user is an authorized active admin,
 * returning their RBAC role and exam scope.
 */
export async function checkIsAdmin(uid: string): Promise<{
  isAdmin: boolean;
  role: AdminRole | null;
  customRoleId?: string;
  customRole?: CustomRoleDefinition | null;
  assignedExams: ExamType[];
  title?: string;
  isActive: boolean;
}> {
  if (isCurrentUserBootstrappedAdmin()) {
    return {
      isAdmin: true,
      role: 'super_admin',
      assignedExams: [],
      title: 'Platform Owner',
      isActive: true,
    };
  }
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !uid || !ID_PATTERN.test(uid)) {
    return { isAdmin: false, role: null, assignedExams: [], isActive: false };
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    if (snap.exists()) {
      const data = snap.data() as AdminUser;
      const isActive = data.isActive !== false;
      const assignedExams = Array.isArray(data.assignedExams) ? data.assignedExams : [];
      const role = data.role || 'admin';
      const customRoleId = typeof data.customRoleId === 'string' ? data.customRoleId.trim() : '';

      if (!isActive) {
        return { isAdmin: false, role: null, assignedExams: [], isActive: false };
      }

      if (role === 'custom') {
        if (!customRoleId || !ID_PATTERN.test(customRoleId)) {
          return { isAdmin: false, role: null, assignedExams: [], isActive: false };
        }
        const roleSnap = await getDoc(doc(db, 'customRoles', customRoleId));
        if (!roleSnap.exists()) {
          return { isAdmin: false, role: null, assignedExams: [], isActive: false };
        }
        const rData = roleSnap.data();
        const customRole: CustomRoleDefinition = {
          ...(rData as Omit<CustomRoleDefinition, 'createdAt' | 'updatedAt'>),
          createdAt: formatTimestamp(rData.createdAt),
          updatedAt: formatTimestamp(rData.updatedAt),
        };
        if (customRole.requiresExamScope && assignedExams.length === 0) {
          return { isAdmin: false, role: null, assignedExams: [], isActive: false };
        }
        return {
          isAdmin: true,
          role: 'custom',
          customRoleId,
          customRole,
          assignedExams,
          title: data.title || customRole.name,
          isActive: true,
        };
      }

      const missingRequiredScope =
        (role === 'exam_admin' || role === 'exam_editor') && assignedExams.length === 0;
      if (missingRequiredScope) {
        return { isAdmin: false, role: null, assignedExams: [], isActive: false };
      }
      return {
        isAdmin: true,
        role,
        assignedExams,
        title: data.title || '',
        isActive: true,
      };
    }
    return { isAdmin: false, role: null, assignedExams: [], isActive: false };
  } catch (error) {
    console.debug('Admin check returned false:', error);
    return { isAdmin: false, role: null, assignedExams: [], isActive: false };
  }
}

/**
 * Write an immutable audit log entry when an admin mutates a resource.
 */
export async function writeAuditLog(
  action: string,
  resourceType: string,
  resourceId: string,
  summary: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.uid || !user.email) return;
  const logId = generateSafeId('log');
  const path = `auditLogs/${logId}`;
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      id: logId,
      actorUid: user.uid.slice(0, 128),
      actorEmail: user.email.slice(0, 150),
      action: action.slice(0, 60),
      resourceType: resourceType.slice(0, 60),
      resourceId: resourceId.slice(0, 128),
      summary: summary.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.debug('Failed to write audit log:', path, error);
  }
}

// ============================================================================
// STUDENT / USER MANAGEMENT (Admin-only)
// ============================================================================

export async function adminFetchUsers(maxRows = 100): Promise<User[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map(d => d.data() as User);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminFetchUserResults(userId: string): Promise<TestResult[]> {
  const path = `users/${userId}/testResults`;
  try {
    const q = query(collection(db, 'users', userId, 'testResults'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map(d => d.data() as TestResult);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminUpdateUser(
  userId: string,
  updates: Partial<Pick<User, 'name' | 'selectedExam' | 'classGrade' | 'streakDays' | 'xp' | 'level' | 'rankTitle' | 'streakFreezes' | 'phoneNumber' | 'adminUserCode' | 'registrationCompleted'>>
): Promise<void> {
  const path = `users/${userId}`;
  try {
    const cleanPayload: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (updates.name !== undefined) cleanPayload.name = updates.name.trim().slice(0, 100);
    if (updates.selectedExam !== undefined) cleanPayload.selectedExam = updates.selectedExam;
    if (updates.classGrade !== undefined) cleanPayload.classGrade = updates.classGrade.trim().slice(0, 50);
    if (updates.streakDays !== undefined) cleanPayload.streakDays = Math.max(0, Math.min(10000, Number(updates.streakDays) || 0));
    if (updates.xp !== undefined) cleanPayload.xp = Math.max(0, Math.min(10000000, Number(updates.xp) || 0));
    if (updates.level !== undefined) cleanPayload.level = Math.max(1, Math.min(500, Number(updates.level) || 1));
    if (updates.rankTitle !== undefined) cleanPayload.rankTitle = updates.rankTitle.trim().slice(0, 100);
    if (updates.streakFreezes !== undefined) cleanPayload.streakFreezes = Math.max(0, Math.min(100, Number(updates.streakFreezes) || 0));
    if (updates.phoneNumber !== undefined) {
      const trimmedPhone = updates.phoneNumber.trim();
      cleanPayload.phoneNumber = trimmedPhone
        ? normalizePhoneE164(trimmedPhone).slice(0, 20)
        : '';
    }
    if (updates.adminUserCode !== undefined) {
      cleanPayload.adminUserCode = updates.adminUserCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
    }
    if (updates.registrationCompleted !== undefined) {
      cleanPayload.registrationCompleted = Boolean(updates.registrationCompleted);
    }

    await updateDoc(doc(db, 'users', userId), cleanPayload);
    await writeAuditLog('update_user', 'user', userId, `Updated student profile fields (${Object.keys(cleanPayload).filter(k => k !== 'updatedAt').join(', ')})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteUser(userId: string, userName: string): Promise<void> {
  const path = `users/${userId}`;
  try {
    await deleteDoc(doc(db, 'users', userId));
    await writeAuditLog('delete_user', 'user', userId, `Deleted student profile: ${userName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// TEST SERIES MANAGEMENT
// ============================================================================

export async function fetchPublishedTests(maxRows = 50): Promise<ManagedTest[]> {
  const path = 'tests';
  try {
    const q = query(collection(db, 'tests'), where('isPublished', '==', true), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<ManagedTest, 'createdAt' | 'updatedAt'>),
        createdAt: formatTimestamp(data.createdAt),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    console.debug('fetchPublishedTests fallback:', error);
    return [];
  }
}

export async function adminFetchAllTests(
  maxRows = 100,
  examScope?: ExamType[]
): Promise<ManagedTest[]> {
  const path = 'tests';
  try {
    const q = examScope && examScope.length > 0
      ? query(collection(db, 'tests'), where('examId', 'in', examScope.slice(0, 7)), limit(maxRows))
      : query(collection(db, 'tests'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<ManagedTest, 'createdAt' | 'updatedAt'>),
        createdAt: formatTimestamp(data.createdAt),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminCreateTest(
  input: Omit<ManagedTest, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  explicitId?: string
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Must be signed in as admin.');
  const testId = explicitId ? sanitizeId(explicitId, 'test') : generateSafeId('test');
  const path = `tests/${testId}`;
  try {
    const safeInstructions = input.instructions
      .map(s => s.trim().slice(0, 400))
      .filter(Boolean)
      .slice(0, 15);
    const payload: Record<string, unknown> = {
      id: testId,
      title: input.title.trim().slice(0, 160),
      examId: input.examId,
      category: input.category,
      totalQuestions: Math.max(0, Math.min(300, Number(input.totalQuestions) || 0)),
      durationMinutes: Math.max(1, Math.min(360, Number(input.durationMinutes) || 45)),
      totalMarks: Math.max(0, Math.min(2000, Number(input.totalMarks) || 0)),
      positiveMarks: Math.max(0, Math.min(20, Number(input.positiveMarks) || 0)),
      negativeMarks: Math.max(0, Math.min(10, Number(input.negativeMarks) || 0)),
      difficulty: input.difficulty,
      isNew: Boolean(input.isNew),
      isPublished: Boolean(input.isPublished),
      instructions: safeInstructions,
      createdBy: uid.slice(0, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.subject) {
      payload.subject = input.subject.trim().slice(0, 60);
    }
    if (input.chapter !== undefined) {
      payload.chapter = input.chapter.trim().slice(0, 120);
    }
    if (input.bannerUrl !== undefined) {
      payload.bannerUrl = sanitizeBannerValue(input.bannerUrl);
    }
    if (input.courseId) {
      payload.courseId = input.courseId.trim().slice(0, 128);
    }
    if (input.xpReward !== undefined) {
      payload.xpReward = Math.max(0, Math.min(5000, Math.round(Number(input.xpReward) || 0)));
    }
    await setDoc(doc(db, 'tests', testId), payload);
    await writeAuditLog('create_test', 'test', testId, `Created test "${payload.title}" (${input.examId})`);
    return testId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function adminUpdateTest(
  testId: string,
  updates: Partial<Omit<ManagedTest, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const path = `tests/${testId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 160);
    if (updates.examId !== undefined) payload.examId = updates.examId;
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.subject !== undefined) payload.subject = updates.subject.trim().slice(0, 60);
    if (updates.chapter !== undefined) payload.chapter = updates.chapter.trim().slice(0, 120);
    if (updates.bannerUrl !== undefined) payload.bannerUrl = sanitizeBannerValue(updates.bannerUrl);
    if (updates.courseId !== undefined) payload.courseId = updates.courseId.trim().slice(0, 128);
    if (updates.totalQuestions !== undefined) payload.totalQuestions = Math.max(0, Math.min(300, Number(updates.totalQuestions) || 0));
    if (updates.durationMinutes !== undefined) payload.durationMinutes = Math.max(1, Math.min(360, Number(updates.durationMinutes) || 45));
    if (updates.totalMarks !== undefined) payload.totalMarks = Math.max(0, Math.min(2000, Number(updates.totalMarks) || 0));
    if (updates.positiveMarks !== undefined) payload.positiveMarks = Math.max(0, Math.min(20, Number(updates.positiveMarks) || 0));
    if (updates.negativeMarks !== undefined) payload.negativeMarks = Math.max(0, Math.min(10, Number(updates.negativeMarks) || 0));
    if (updates.difficulty !== undefined) payload.difficulty = updates.difficulty;
    if (updates.isNew !== undefined) payload.isNew = Boolean(updates.isNew);
    if (updates.isPublished !== undefined) payload.isPublished = Boolean(updates.isPublished);
    if (updates.xpReward !== undefined) payload.xpReward = Math.max(0, Math.min(5000, Math.round(Number(updates.xpReward) || 0)));
    if (updates.instructions !== undefined) {
      payload.instructions = updates.instructions.map(s => s.trim().slice(0, 400)).filter(Boolean).slice(0, 15);
    }
    await updateDoc(doc(db, 'tests', testId), payload);
    await writeAuditLog('update_test', 'test', testId, `Updated test ${testId}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteTest(testId: string, title: string): Promise<void> {
  const path = `tests/${testId}`;
  try {
    await deleteDoc(doc(db, 'tests', testId));
    await writeAuditLog('delete_test', 'test', testId, `Deleted test "${title}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// QUESTION BANK (Subcollection of /tests/{testId}/questions)
// ============================================================================

export async function fetchQuestionsForTest(testId: string, maxRows = 100): Promise<ManagedQuestion[]> {
  const path = `tests/${testId}/questions`;
  try {
    const q = query(collection(db, 'tests', testId, 'questions'), orderBy('questionNumber', 'asc'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<ManagedQuestion, 'updatedAt'>),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminSaveQuestion(
  testId: string,
  input: Omit<ManagedQuestion, 'id' | 'testId' | 'updatedAt'>,
  questionId?: string
): Promise<string> {
  const qId = questionId ? sanitizeId(questionId, 'q') : generateSafeId('q');
  const path = `tests/${testId}/questions/${qId}`;
  try {
    const safeOptions = (input.options || [])
      .map(o => ({ id: o.id.trim().slice(0, 16), text: o.text.trim().slice(0, 500) }))
      .filter(o => o.id && o.text)
      .slice(0, 6);

    const payload: Record<string, unknown> = {
      id: qId,
      testId,
      questionNumber: Math.max(1, Math.min(500, Number(input.questionNumber) || 1)),
      questionText: input.questionText.trim().slice(0, 2000),
      questionType: input.questionType,
      correctAnswerText: input.correctAnswerText.trim().slice(0, 200),
      explanation: input.explanation.trim().slice(0, 2000),
      marks: Math.max(0, Math.min(20, Number(input.marks) || 0)),
      negativeMarks: Math.max(0, Math.min(10, Number(input.negativeMarks) || 0)),
      subject: input.subject,
      topic: input.topic.trim().slice(0, 120),
      difficulty: input.difficulty,
      updatedAt: serverTimestamp(),
    };
    if (input.questionType !== 'numerical') {
      payload.options = safeOptions;
    } else if (input.numericalTolerance !== undefined) {
      payload.numericalTolerance = Math.max(0, Math.min(100, Number(input.numericalTolerance) || 0));
    }

    if (questionId) {
      const updatePayload = { ...payload };
      delete updatePayload.id;
      delete updatePayload.testId;
      await updateDoc(doc(db, 'tests', testId, 'questions', qId), updatePayload);
      await writeAuditLog('update_question', 'question', qId, `Updated Q${payload.questionNumber} in test ${testId}`);
    } else {
      await setDoc(doc(db, 'tests', testId, 'questions', qId), payload);
      await writeAuditLog('create_question', 'question', qId, `Added Q${payload.questionNumber} to test ${testId}`);
    }
    return qId;
  } catch (error) {
    handleFirestoreError(error, questionId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminDeleteQuestion(testId: string, questionId: string): Promise<void> {
  const path = `tests/${testId}/questions/${questionId}`;
  try {
    await deleteDoc(doc(db, 'tests', testId, 'questions', questionId));
    await writeAuditLog('delete_question', 'question', questionId, `Deleted question from test ${testId}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminBatchSaveQuestions(
  testId: string,
  questions: Omit<ManagedQuestion, 'id' | 'testId' | 'updatedAt'>[]
): Promise<number> {
  if (!questions.length) return 0;
  const path = `tests/${testId}/questions`;
  try {
    const chunkSize = 40;
    let savedCount = 0;
    for (let i = 0; i < questions.length; i += chunkSize) {
      const slice = questions.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      slice.forEach((input, idx) => {
        const qNum = Number(input.questionNumber) || i + idx + 1;
        const qId = `q_${qNum}_${Date.now().toString(36)}_${idx}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
        const safeOptions = (input.options || [])
          .map(o => ({ id: o.id.trim().slice(0, 16), text: o.text.trim().slice(0, 500) }))
          .filter(o => o.id && o.text)
          .slice(0, 6);

        const payload: Record<string, unknown> = {
          id: qId,
          testId,
          questionNumber: Math.max(1, Math.min(500, qNum)),
          questionText: input.questionText.trim().slice(0, 2000),
          questionType: input.questionType,
          correctAnswerText: input.correctAnswerText.trim().slice(0, 200) || (input.questionType === 'numerical' ? '0' : 'a'),
          explanation: (input.explanation || '').trim().slice(0, 2000),
          marks: Math.max(0, Math.min(20, Number(input.marks) || 0)),
          negativeMarks: Math.max(0, Math.min(10, Number(input.negativeMarks) || 0)),
          subject: input.subject,
          topic: (input.topic || 'General').trim().slice(0, 120),
          difficulty: input.difficulty,
          updatedAt: serverTimestamp(),
        };
        if (input.questionType !== 'numerical') {
          payload.options = safeOptions;
        } else if (input.numericalTolerance !== undefined) {
          payload.numericalTolerance = Math.max(0, Math.min(100, Number(input.numericalTolerance) || 0));
        }
        batch.set(doc(db, 'tests', testId, 'questions', qId), payload);
        savedCount += 1;
      });
      await batch.commit();
    }
    await writeAuditLog('import_questions', 'question', testId, `Imported ${savedCount} questions into test ${testId}`);
    return savedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function fetchPublicQuestionsForTest(testId: string, maxRows = 100): Promise<ManagedQuestion[]> {
  try {
    const q = query(collection(db, 'tests', testId, 'questions'), orderBy('questionNumber', 'asc'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<ManagedQuestion, 'updatedAt'>),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    console.debug('fetchPublicQuestionsForTest fallback:', error);
    return [];
  }
}

// ============================================================================
// COURSES & TEST SERIES MANAGEMENT (Strictly Admin-Only Writes)
// ============================================================================

export async function fetchPublishedCourses(maxRows = 50): Promise<ManagedCourse[]> {
  try {
    const q = query(collection(db, 'courses'), where('isPublished', '==', true), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<ManagedCourse, 'createdAt' | 'updatedAt'>),
        createdAt: formatTimestamp(data.createdAt),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    console.debug('fetchPublishedCourses fallback:', error);
    return [];
  }
}

export async function adminFetchAllCourses(
  maxRows = 100,
  examScope?: ExamType[]
): Promise<ManagedCourse[]> {
  const path = 'courses';
  try {
    const q = examScope && examScope.length > 0
      ? query(collection(db, 'courses'), where('examId', 'in', examScope.slice(0, 7)), limit(maxRows))
      : query(collection(db, 'courses'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<ManagedCourse, 'createdAt' | 'updatedAt'>),
        createdAt: formatTimestamp(data.createdAt),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export function sanitizeCourseTeachers(raw?: CourseTeacher[]): CourseTeacher[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 15)
    .map((t, idx) => {
      const safePhoto = (t.photoUrl || '').trim().slice(0, 500);
      const clean: CourseTeacher = {
        id: (t.id || `t_${idx + 1}`).trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `t_${idx + 1}`,
        name: (t.name || '').trim().slice(0, 100),
        subject: (t.subject || '').trim().slice(0, 80),
      };
      if (t.roleTitle && t.roleTitle.trim()) clean.roleTitle = t.roleTitle.trim().slice(0, 80);
      if (t.experience && t.experience.trim()) clean.experience = t.experience.trim().slice(0, 60);
      if (t.bio && t.bio.trim()) clean.bio = t.bio.trim().slice(0, 300);
      if (safePhoto && isSafeHttpUrl(safePhoto)) clean.photoUrl = safePhoto;
      if (t.scheduleNote && t.scheduleNote.trim()) clean.scheduleNote = t.scheduleNote.trim().slice(0, 100);
      if (t.staffCode && t.staffCode.trim()) {
        clean.staffCode = t.staffCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
      }
      return clean;
    })
    .filter(t => t.name.length >= 1 && t.subject.length >= 1);
}

export async function adminSaveCourse(
  input: Omit<ManagedCourse, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Must be signed in as admin.');
  const id = existingId ? sanitizeId(existingId, 'course') : generateSafeId('course');
  const path = `courses/${id}`;
  try {
    const safeHighlights = (input.highlights || [])
      .map(s => s.trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, 12);
    const price = input.isFree ? 0 : Math.max(0, Math.min(500000, Math.round(Number(input.price) || 0)));
    const originalPrice = input.isFree
      ? 0
      : Math.max(price, Math.min(500000, Math.round(Number(input.originalPrice) || price)));
    const batchTag = (input.batchTag || '').trim().slice(0, 40);
    const teacherSubtitle = (input.teacherSubtitle || '').trim().slice(0, 100);
    const upiId = (input.upiId || '').trim().slice(0, 100);
    const couponCode = (input.couponCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
    const couponDiscountPercent = couponCode
      ? Math.max(0, Math.min(90, Math.round(Number(input.couponDiscountPercent) || 0)))
      : 0;
    const enrollmentsEnabled = input.enrollmentsEnabled !== false;

    const isValidExamSlugLocal = (v: unknown): v is ExamType =>
      typeof v === 'string' && /^[a-z0-9][a-z0-9_-]{1,39}$/.test(v);
    const rawExamIds = Array.isArray(input.examIds) && input.examIds.length > 0
      ? input.examIds
      : [input.examId];
    const safeExamIds = Array.from(
      new Set(rawExamIds.filter(isValidExamSlugLocal))
    ).slice(0, 15);
    const primaryExamId: ExamType = safeExamIds[0] || (isValidExamSlugLocal(input.examId) ? input.examId : 'jee-main');
    const finalExamIds: ExamType[] = safeExamIds.length > 0 ? safeExamIds : [primaryExamId];

    const classLevel = (input.classLevel || 'All').trim().slice(0, 40) || 'All';
    let finalBatchCode = (input.batchCode || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 32);
    let finalBatchOrder =
      typeof input.batchOrder === 'number' && Number.isFinite(input.batchOrder)
        ? Math.max(1, Math.min(99999, Math.round(input.batchOrder)))
        : undefined;

    if (!existingId && !finalBatchCode) {
      const existingSnap = await getDocs(query(collection(db, 'courses'), limit(500)));
      const existingList = existingSnap.docs.map(d => d.data() as ManagedCourse);
      const next = computeNextBatchCode(primaryExamId, classLevel, existingList);
      finalBatchCode = next.batchCode;
      finalBatchOrder = next.batchOrder;
    }

    const courseFields: Record<string, unknown> = {
      title: input.title.trim().slice(0, 140),
      description: (input.description || '').trim().slice(0, 600),
      courseType: input.courseType,
      examId: primaryExamId,
      examIds: finalExamIds,
      classLevel,
      price,
      originalPrice,
      isFree: Boolean(input.isFree),
      durationLabel: (input.durationLabel || '').trim().slice(0, 60),
      batchTag,
      teacherSubtitle,
      bannerUrl: sanitizeBannerValue(input.bannerUrl),
      upiId,
      couponCode,
      couponDiscountPercent,
      enrollmentsEnabled,
      highlights: safeHighlights,
      isPublished: Boolean(input.isPublished),
      updatedAt: serverTimestamp(),
    };
    if (input.exploreDescription !== undefined) {
      courseFields.exploreDescription = input.exploreDescription.trim().slice(0, 4000);
    }
    if (Array.isArray(input.teachers)) {
      courseFields.teachers = sanitizeCourseTeachers(input.teachers);
    }
    if (finalBatchCode) {
      courseFields.batchCode = finalBatchCode;
    }
    if (finalBatchOrder !== undefined) {
      courseFields.batchOrder = finalBatchOrder;
    }

    if (Array.isArray(input.subjects)) {
      courseFields.subjects = Array.from(
        new Set(input.subjects.map(s => toCourseSubjectId(s)).filter(Boolean))
      ).slice(0, 20);
    }

    if (existingId) {
      await updateDoc(doc(db, 'courses', id), courseFields);
      await writeAuditLog('update_course', 'course', id, `Updated course "${courseFields.title}"${finalBatchCode ? ` [${finalBatchCode}]` : ''}`);
    } else {
      await setDoc(doc(db, 'courses', id), {
        id,
        ...courseFields,
        createdBy: uid.slice(0, 128),
        createdAt: serverTimestamp(),
      });
      await writeAuditLog('create_course', 'course', id, `Created course "${courseFields.title}"${finalBatchCode ? ` [${finalBatchCode}]` : ''} (${finalExamIds.join(', ')})`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminUpdateCourseTeachers(
  courseId: string,
  teachers: CourseTeacher[],
  teacherSubtitle?: string,
  courseTitle = courseId
): Promise<CourseTeacher[]> {
  const path = `courses/${courseId}`;
  const cleanTeachers = sanitizeCourseTeachers(teachers);
  const payload: Record<string, unknown> = {
    teachers: cleanTeachers,
    updatedAt: serverTimestamp(),
  };
  if (teacherSubtitle !== undefined) {
    payload.teacherSubtitle = teacherSubtitle.trim().slice(0, 100);
  }
  try {
    await updateDoc(doc(db, 'courses', courseId), payload);
    await writeAuditLog(
      'update_course_teachers',
      'course',
      courseId,
      `Updated faculty list (${cleanTeachers.length} teachers) for "${courseTitle}"`
    );
    return cleanTeachers;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function adminUpdateCourseSubjects(
  courseId: string,
  subjects: string[],
  courseTitle = courseId
): Promise<string[]> {
  const path = `courses/${courseId}`;
  const cleanSubjects = Array.from(
    new Set(subjects.map(s => toCourseSubjectId(s)).filter(Boolean))
  ).slice(0, 20);
  try {
    await updateDoc(doc(db, 'courses', courseId), {
      subjects: cleanSubjects,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'update_course_subjects',
      'course',
      courseId,
      `Updated subjects (${cleanSubjects.length}) for "${courseTitle}"`
    );
    return cleanSubjects;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function adminDeleteCourse(courseId: string, title: string): Promise<void> {
  const path = `courses/${courseId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId));
    await writeAuditLog('delete_course', 'course', courseId, `Deleted course "${title}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// COURSE CHAPTERS & CONTENT ITEMS (Lectures, Notes, Resources, Practice Qs)
// ============================================================================

export function isSafeHttpUrl(raw?: string): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function fetchCourseChapters(courseId: string, maxRows = 150): Promise<CourseChapter[]> {
  if (!courseId || !ID_PATTERN.test(courseId)) return [];
  try {
    const q = query(
      collection(db, 'courses', courseId, 'chapters'),
      where('isPublished', '==', true),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map(d => {
        const data = d.data();
        return {
          ...(data as Omit<CourseChapter, 'updatedAt'>),
          updatedAt: formatTimestamp(data.updatedAt),
        };
      })
      .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0) || a.title.localeCompare(b.title));
  } catch (error) {
    console.debug('fetchCourseChapters fallback:', error);
    return [];
  }
}

export async function fetchCourseItems(courseId: string, maxRows = 300): Promise<CourseItem[]> {
  if (!courseId || !ID_PATTERN.test(courseId)) return [];
  try {
    const q = query(
      collection(db, 'courses', courseId, 'items'),
      where('isPublished', '==', true),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map(d => {
        const data = d.data();
        return {
          ...(data as Omit<CourseItem, 'updatedAt'>),
          updatedAt: formatTimestamp(data.updatedAt),
        };
      })
      .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0) || a.title.localeCompare(b.title));
  } catch (error) {
    console.debug('fetchCourseItems fallback:', error);
    return [];
  }
}

export async function adminFetchCourseChapters(courseId: string, maxRows = 200): Promise<CourseChapter[]> {
  const path = `courses/${courseId}/chapters`;
  if (!courseId || !ID_PATTERN.test(courseId)) return [];
  try {
    const q = query(collection(db, 'courses', courseId, 'chapters'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => {
        const data = d.data();
        return {
          ...(data as Omit<CourseChapter, 'updatedAt'>),
          updatedAt: formatTimestamp(data.updatedAt),
        };
      })
      .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0) || a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminFetchCourseItems(courseId: string, maxRows = 400): Promise<CourseItem[]> {
  const path = `courses/${courseId}/items`;
  if (!courseId || !ID_PATTERN.test(courseId)) return [];
  try {
    const q = query(collection(db, 'courses', courseId, 'items'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => {
        const data = d.data();
        return {
          ...(data as Omit<CourseItem, 'updatedAt'>),
          updatedAt: formatTimestamp(data.updatedAt),
        };
      })
      .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0) || a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminSaveCourseChapter(
  courseId: string,
  input: Omit<CourseChapter, 'id' | 'courseId' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const chapterId = existingId ? sanitizeId(existingId, 'ch') : generateSafeId('ch');
  const path = `courses/${courseId}/chapters/${chapterId}`;
  try {
    const cleanPayload = {
      subject: input.subject,
      title: input.title.trim().slice(0, 140),
      orderIndex: Math.max(1, Math.min(500, Math.round(Number(input.orderIndex) || 1))),
      summary: (input.summary || '').trim().slice(0, 400),
      isFreePreview: Boolean(input.isFreePreview),
      isPublished: Boolean(input.isPublished),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'courses', courseId, 'chapters', chapterId), cleanPayload);
      await writeAuditLog('update_chapter', 'chapter', chapterId, `Updated chapter "${cleanPayload.title}" in course ${courseId}`);
    } else {
      await setDoc(doc(db, 'courses', courseId, 'chapters', chapterId), {
        id: chapterId,
        courseId,
        ...cleanPayload,
      });
      await writeAuditLog('create_chapter', 'chapter', chapterId, `Created chapter "${cleanPayload.title}" in course ${courseId}`);
    }
    return chapterId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminToggleChapterFreePreview(
  courseId: string,
  chapterId: string,
  nextValue: boolean,
  title: string
): Promise<void> {
  const path = `courses/${courseId}/chapters/${chapterId}`;
  try {
    await updateDoc(doc(db, 'courses', courseId, 'chapters', chapterId), {
      isFreePreview: Boolean(nextValue),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'toggle_chapter_preview',
      'chapter',
      chapterId,
      `${nextValue ? 'Unlocked preview' : 'Locked behind purchase'} for chapter "${title}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function adminDeleteCourseChapter(
  courseId: string,
  chapterId: string,
  title: string
): Promise<void> {
  const path = `courses/${courseId}/chapters/${chapterId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId, 'chapters', chapterId));
    await writeAuditLog('delete_chapter', 'chapter', chapterId, `Deleted chapter "${title}" from course ${courseId}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminSaveCourseItem(
  courseId: string,
  input: Omit<CourseItem, 'id' | 'courseId' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const itemId = existingId ? sanitizeId(existingId, 'item') : generateSafeId('item');
  const path = `courses/${courseId}/items/${itemId}`;
  try {
    const cleanUrl = (input.url || '').trim().slice(0, 600);
    if (cleanUrl && !isSafeHttpUrl(cleanUrl)) {
      throw new Error('URL must start with https:// or http://');
    }

    const payload: Record<string, unknown> = {
      chapterId: input.chapterId.trim().slice(0, 128),
      subject: input.subject,
      itemType: input.itemType,
      title: input.title.trim().slice(0, 160),
      orderIndex: Math.max(1, Math.min(500, Math.round(Number(input.orderIndex) || 1))),
      isFreePreview: Boolean(input.isFreePreview),
      isPublished: Boolean(input.isPublished),
      updatedAt: serverTimestamp(),
    };

    if (input.body !== undefined) {
      payload.body = input.body.trim().slice(0, 4000);
    }
    if (cleanUrl) {
      payload.url = cleanUrl;
    } else if (existingId) {
      payload.url = '';
    }
    if (input.durationLabel !== undefined) {
      payload.durationLabel = input.durationLabel.trim().slice(0, 40);
    }
    if (input.resourceKind !== undefined) {
      payload.resourceKind = input.resourceKind;
    }
    if (input.itemType === 'lecture') {
      const isLive = Boolean(input.isLive);
      payload.isLive = isLive;
      if (isLive) {
        const status: LiveLectureStatus =
          input.liveStatus === 'live' || input.liveStatus === 'ended' ? input.liveStatus : 'scheduled';
        payload.liveStatus = status;
        const broadcastMode =
          input.broadcastMode === 'external' || (input.broadcastMode === undefined && cleanUrl)
            ? 'external'
            : 'native';
        payload.broadcastMode = broadcastMode;
        payload.scheduledAt = (input.scheduledAt || '').trim().slice(0, 40);
        payload.teacherName = (input.teacherName || '').trim().slice(0, 100);
        const cleanRecUrl = (input.recordingUrl || '').trim().slice(0, 600);
        if (cleanRecUrl && !isSafeHttpUrl(cleanRecUrl)) {
          throw new Error('Recording URL must start with https:// or http://');
        }
        if (cleanRecUrl) {
          payload.recordingUrl = cleanRecUrl;
        } else if (existingId) {
          payload.recordingUrl = '';
        }
      } else if (existingId) {
        payload.liveStatus = 'ended';
        payload.broadcastMode = 'native';
        payload.scheduledAt = '';
        payload.teacherName = (input.teacherName || '').trim().slice(0, 100);
        payload.recordingUrl = '';
      }
    }
    if (input.itemType === 'question') {
      payload.options = (input.options || [])
        .map(o => ({ id: o.id.trim().slice(0, 16), text: o.text.trim().slice(0, 500) }))
        .filter(o => o.id && o.text)
        .slice(0, 6);
      payload.correctAnswerText = (input.correctAnswerText || 'a').trim().slice(0, 200);
      payload.marks = Math.max(0, Math.min(20, Number(input.marks ?? 4)));
      payload.negativeMarks = Math.max(0, Math.min(10, Number(input.negativeMarks ?? 1)));
      const safeImg = sanitizeQuestionImageUrl(input.imageUrl);
      if (safeImg) {
        payload.imageUrl = safeImg;
      } else if (existingId) {
        payload.imageUrl = '';
      }
    }

    if (existingId) {
      await updateDoc(doc(db, 'courses', courseId, 'items', itemId), payload);
      await writeAuditLog('update_course_item', 'courseItem', itemId, `Updated ${input.itemType} "${payload.title}" in course ${courseId}`);
    } else {
      await setDoc(doc(db, 'courses', courseId, 'items', itemId), {
        id: itemId,
        courseId,
        ...payload,
      });
      await writeAuditLog('create_course_item', 'courseItem', itemId, `Added ${input.itemType} "${payload.title}" in course ${courseId}`);
    }
    return itemId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminBulkUploadCourseQuestions(
  courseId: string,
  chapterId: string,
  subject: string,
  rows: Array<{
    questionText: string;
    questionType?: 'single' | 'numerical';
    options?: { id: string; text: string }[];
    correctAnswerText: string;
    explanation?: string;
    imageUrl?: string;
    videoSolutionUrl?: string;
    marks?: number;
    negativeMarks?: number;
  }>,
  startOrderIndex = 1,
  isFreePreview = false
): Promise<number> {
  const valid = rows.filter(
    r => (r.questionText || '').trim().length >= 2 && (r.correctAnswerText || '').trim().length >= 1
  );
  if (valid.length === 0) throw new Error('No valid practice questions found to upload.');

  const baseIdx = Math.max(1, Math.round(Number(startOrderIndex) || 1));
  let count = 0;

  for (let i = 0; i < valid.length; i += 250) {
    const chunk = valid.slice(i, i + 250);
    const batch = writeBatch(db);
    chunk.forEach((row, offset) => {
      const itemId = generateSafeId(`q${i + offset}`);
      const cleanUrl = (row.videoSolutionUrl || '').trim().slice(0, 600);
      const safeUrl = isSafeHttpUrl(cleanUrl) ? cleanUrl : '';
      const qType = row.questionType === 'numerical' ? 'numerical' : 'single';
      const cleanOpts =
        qType === 'single'
          ? (row.options || [])
              .filter(o => o && o.text && o.text.trim())
              .slice(0, 6)
              .map((o, idx) => ({
                id: String(o.id || String.fromCharCode(97 + idx)).trim().slice(0, 16),
                text: String(o.text).trim().slice(0, 500),
              }))
          : [];
      const orderIndex = Math.min(500, baseIdx + i + offset);
      const payload: Record<string, unknown> = {
        id: itemId,
        courseId,
        chapterId: chapterId.trim().slice(0, 128),
        subject,
        itemType: 'question',
        title: row.questionText.trim().slice(0, 160),
        orderIndex,
        body: (row.explanation || '').trim().slice(0, 4000),
        options: cleanOpts,
        correctAnswerText: (row.correctAnswerText || 'a').trim().slice(0, 200),
        marks: Math.max(0, Math.min(20, Number(row.marks ?? 4))),
        negativeMarks: Math.max(0, Math.min(10, Number(row.negativeMarks ?? 1))),
        isFreePreview: Boolean(isFreePreview),
        isPublished: true,
        updatedAt: serverTimestamp(),
      };
      if (safeUrl) payload.url = safeUrl;
      const safeImg = sanitizeQuestionImageUrl(row.imageUrl);
      if (safeImg) payload.imageUrl = safeImg;
      batch.set(doc(db, 'courses', courseId, 'items', itemId), payload);
      count += 1;
    });
    await batch.commit();
  }

  await writeAuditLog(
    'bulk_upload_course_questions',
    'course',
    courseId,
    `Bulk uploaded ${count} practice questions to chapter ${chapterId}`
  );
  return count;
}

export async function adminToggleItemFreePreview(
  courseId: string,
  itemId: string,
  nextValue: boolean,
  title: string
): Promise<void> {
  const path = `courses/${courseId}/items/${itemId}`;
  try {
    await updateDoc(doc(db, 'courses', courseId, 'items', itemId), {
      isFreePreview: Boolean(nextValue),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'toggle_item_preview',
      'courseItem',
      itemId,
      `${nextValue ? 'Unlocked free preview' : 'Locked behind purchase'} for "${title}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function adminDeleteCourseItem(
  courseId: string,
  itemId: string,
  title: string
): Promise<void> {
  const path = `courses/${courseId}/items/${itemId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId, 'items', itemId));
    await writeAuditLog('delete_course_item', 'courseItem', itemId, `Deleted item "${title}" from course ${courseId}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// LIVE LECTURES (Real-time status sync + student/teacher chat)
// ============================================================================

export function subscribeCourseItems(
  courseId: string,
  onUpdate: (items: CourseItem[]) => void,
  maxRows = 300,
  options?: { previewOnly?: boolean }
): Unsubscribe {
  if (!courseId || !ID_PATTERN.test(courseId)) {
    onUpdate([]);
    return () => {};
  }
  const constraints = options?.previewOnly
    ? [where('isPublished', '==', true), where('isFreePreview', '==', true), limit(maxRows)]
    : [where('isPublished', '==', true), limit(maxRows)];
  const q = query(collection(db, 'courses', courseId, 'items'), ...constraints);
  return onSnapshot(
    q,
    snap => {
      const list = snap.docs
        .map(d => {
          const data = d.data();
          return {
            ...(data as Omit<CourseItem, 'updatedAt'>),
            updatedAt: formatTimestamp(data.updatedAt),
          };
        })
        .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0) || a.title.localeCompare(b.title));
      onUpdate(list);
    },
    error => {
      console.debug('subscribeCourseItems fallback:', error);
      onUpdate([]);
    }
  );
}

export async function adminSetLectureLiveStatus(
  courseId: string,
  itemId: string,
  liveStatus: LiveLectureStatus,
  title: string
): Promise<void> {
  const path = `courses/${courseId}/items/${itemId}`;
  try {
    await updateDoc(doc(db, 'courses', courseId, 'items', itemId), {
      isLive: true,
      liveStatus,
      updatedAt: serverTimestamp(),
    });
    const actionLabel = liveStatus === 'live' ? 'Started live class' : liveStatus === 'ended' ? 'Ended live class' : 'Scheduled live class';
    await writeAuditLog(`live_${liveStatus}`, 'courseItem', itemId, `${actionLabel}: "${title}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export function subscribeLiveMessages(
  courseId: string,
  itemId: string,
  onUpdate: (messages: LiveLectureMessage[]) => void,
  onError?: (err: Error) => void,
  maxRows = 120
): Unsubscribe {
  if (!courseId || !itemId || !ID_PATTERN.test(courseId) || !ID_PATTERN.test(itemId)) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'courses', courseId, 'items', itemId, 'liveMessages'),
    orderBy('createdAt', 'asc'),
    limit(maxRows)
  );
  return onSnapshot(
    q,
    snap => {
      const list: LiveLectureMessage[] = snap.docs.map(d => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          courseId: String(data.courseId || courseId),
          itemId: String(data.itemId || itemId),
          senderUid: String(data.senderUid || ''),
          senderName: String(data.senderName || 'Student'),
          senderRole: data.senderRole === 'teacher' ? 'teacher' : 'student',
          text: String(data.text || ''),
          isPinned: Boolean(data.isPinned),
          isDoubt: Boolean(data.isDoubt),
          answerText: typeof data.answerText === 'string' ? data.answerText : undefined,
          answeredBy: typeof data.answeredBy === 'string' ? data.answeredBy : undefined,
          createdAt: formatTimestamp(data.createdAt),
        };
      });
      onUpdate(list);
    },
    error => {
      console.debug('subscribeLiveMessages error:', error);
      onError?.(error instanceof Error ? error : new Error('Failed to load live chat.'));
    }
  );
}

export async function sendLiveMessage(
  courseId: string,
  itemId: string,
  text: string,
  senderName: string,
  asTeacher: boolean,
  isDoubt = false
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to send messages in live chat.');
  const cleanText = text.trim().slice(0, 400);
  if (!cleanText) throw new Error('Message cannot be empty.');
  const msgId = generateSafeId('msg');
  const path = `courses/${courseId}/items/${itemId}/liveMessages/${msgId}`;
  try {
    await setDoc(doc(db, 'courses', courseId, 'items', itemId, 'liveMessages', msgId), {
      id: msgId,
      courseId,
      itemId,
      senderUid: user.uid,
      senderName: (senderName.trim() || user.displayName || 'Student').slice(0, 100),
      senderRole: asTeacher ? 'teacher' : 'student',
      text: cleanText,
      isPinned: false,
      isDoubt: Boolean(isDoubt),
      createdAt: serverTimestamp(),
    });
    return msgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function adminAnswerLiveDoubt(
  courseId: string,
  itemId: string,
  messageId: string,
  answerText: string,
  answeredBy: string
): Promise<void> {
  const path = `courses/${courseId}/items/${itemId}/liveMessages/${messageId}`;
  const cleanAns = answerText.trim().slice(0, 500);
  if (!cleanAns) throw new Error('Reply cannot be empty.');
  try {
    await updateDoc(doc(db, 'courses', courseId, 'items', itemId, 'liveMessages', messageId), {
      isDoubt: true,
      answerText: cleanAns,
      answeredBy: (answeredBy.trim() || 'Teacher').slice(0, 100),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function adminTogglePinLiveMessage(
  courseId: string,
  itemId: string,
  messageId: string,
  isPinned: boolean
): Promise<void> {
  const path = `courses/${courseId}/items/${itemId}/liveMessages/${messageId}`;
  try {
    await updateDoc(doc(db, 'courses', courseId, 'items', itemId, 'liveMessages', messageId), {
      isPinned,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function deleteLiveMessage(
  courseId: string,
  itemId: string,
  messageId: string
): Promise<void> {
  const path = `courses/${courseId}/items/${itemId}/liveMessages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId, 'items', itemId, 'liveMessages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ============================================================================
// PW-STYLE LIVE POLLS (Real-time classroom polls & student voting)
// ============================================================================

export function subscribeLivePolls(
  courseId: string,
  itemId: string,
  onUpdate: (polls: LiveLecturePoll[]) => void,
  onError?: (err: Error) => void,
  maxRows = 25
): Unsubscribe {
  if (!courseId || !itemId || !ID_PATTERN.test(courseId) || !ID_PATTERN.test(itemId)) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'courses', courseId, 'items', itemId, 'livePolls'),
    orderBy('createdAt', 'desc'),
    limit(maxRows)
  );
  return onSnapshot(
    q,
    snap => {
      const list: LiveLecturePoll[] = snap.docs.map(d => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          courseId: String(data.courseId || courseId),
          itemId: String(data.itemId || itemId),
          question: String(data.question || ''),
          options: Array.isArray(data.options)
            ? (data.options as LiveLecturePollOption[]).slice(0, 4)
            : [],
          isActive: Boolean(data.isActive),
          correctOptionId: typeof data.correctOptionId === 'string' ? data.correctOptionId : undefined,
          createdBy: String(data.createdBy || ''),
          createdAt: formatTimestamp(data.createdAt),
        };
      });
      onUpdate(list);
    },
    error => {
      console.debug('subscribeLivePolls error:', error);
      onError?.(error instanceof Error ? error : new Error('Failed to load live polls.'));
    }
  );
}

export async function adminCreateLivePoll(
  courseId: string,
  itemId: string,
  question: string,
  options: LiveLecturePollOption[],
  correctOptionId?: string
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Must be signed in as admin.');
  const cleanOpts = options
    .map(o => ({ id: o.id.trim().slice(0, 16), text: o.text.trim().slice(0, 120) }))
    .filter(o => o.id && o.text)
    .slice(0, 4);
  if (cleanOpts.length < 2) throw new Error('Add at least 2 poll options.');
  const pollId = generateSafeId('poll');
  const path = `courses/${courseId}/items/${itemId}/livePolls/${pollId}`;
  try {
    await setDoc(doc(db, 'courses', courseId, 'items', itemId, 'livePolls', pollId), {
      id: pollId,
      courseId,
      itemId,
      question: question.trim().slice(0, 240) || 'Choose the correct option',
      options: cleanOpts,
      isActive: true,
      correctOptionId: (correctOptionId || '').trim().slice(0, 16),
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
    return pollId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function adminUpdateLivePoll(
  courseId: string,
  itemId: string,
  pollId: string,
  updates: { isActive?: boolean; correctOptionId?: string }
): Promise<void> {
  const path = `courses/${courseId}/items/${itemId}/livePolls/${pollId}`;
  try {
    const clean: Record<string, unknown> = {};
    if (typeof updates.isActive === 'boolean') clean.isActive = updates.isActive;
    if (typeof updates.correctOptionId === 'string') {
      clean.correctOptionId = updates.correctOptionId.trim().slice(0, 16);
    }
    await updateDoc(doc(db, 'courses', courseId, 'items', itemId, 'livePolls', pollId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function adminDeleteLivePoll(
  courseId: string,
  itemId: string,
  pollId: string
): Promise<void> {
  const path = `courses/${courseId}/items/${itemId}/livePolls/${pollId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId, 'items', itemId, 'livePolls', pollId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export function subscribePollVotes(
  courseId: string,
  itemId: string,
  pollId: string,
  onUpdate: (votes: LiveLecturePollVote[]) => void
): Unsubscribe {
  if (!courseId || !itemId || !pollId) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'courses', courseId, 'items', itemId, 'livePolls', pollId, 'votes'),
    limit(500)
  );
  return onSnapshot(
    q,
    snap => {
      onUpdate(
        snap.docs.map(d => {
          const data = d.data();
          return {
            voterUid: String(data.voterUid || d.id),
            optionId: String(data.optionId || ''),
            votedAt: formatTimestamp(data.votedAt),
          };
        })
      );
    },
    error => {
      console.debug('subscribePollVotes error:', error);
    }
  );
}

export async function castPollVote(
  courseId: string,
  itemId: string,
  pollId: string,
  optionId: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in to vote in live polls.');
  const path = `courses/${courseId}/items/${itemId}/livePolls/${pollId}/votes/${uid}`;
  try {
    await setDoc(doc(db, 'courses', courseId, 'items', itemId, 'livePolls', pollId, 'votes', uid), {
      voterUid: uid,
      optionId: optionId.trim().slice(0, 16),
      votedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

// ============================================================================
// ADMIN LIVE CLASSES HUB & ENROLLMENT ORDERS
// ============================================================================

export async function adminFetchAllLiveLectures(
  courses: ManagedCourse[]
): Promise<{ item: CourseItem; course: ManagedCourse; chapterTitle: string }[]> {
  if (!courses.length) return [];
  const rows = await Promise.all(
    courses.slice(0, 40).map(async course => {
      const [chs, its] = await Promise.all([
        adminFetchCourseChapters(course.id).catch(() => []),
        adminFetchCourseItems(course.id).catch(() => []),
      ]);
      const chMap = new Map(chs.map(c => [c.id, c.title]));
      return its
        .filter(i => i.itemType === 'lecture' && i.isLive)
        .map(item => ({
          item,
          course,
          chapterTitle: chMap.get(item.chapterId) || course.title,
        }));
    })
  );
  return rows.flat().sort((a, b) => {
    const rank = (s?: LiveLectureStatus) => (s === 'live' ? 0 : s === 'scheduled' ? 1 : 2);
    const rDiff = rank(a.item.liveStatus) - rank(b.item.liveStatus);
    if (rDiff !== 0) return rDiff;
    const tA = a.item.scheduledAt ? new Date(a.item.scheduledAt).getTime() : 0;
    const tB = b.item.scheduledAt ? new Date(b.item.scheduledAt).getTime() : 0;
    return tA - tB;
  });
}

export async function createOrderRecord(
  input: Omit<EnrollmentOrder, 'id' | 'createdAt'>
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Must be signed in to record enrollment.');
  const orderId = generateSafeId('ord');
  const path = `orders/${orderId}`;
  try {
    const payload: Record<string, unknown> = {
      id: orderId,
      courseId: input.courseId,
      userId: input.userId,
      studentName: (input.studentName || 'Student').trim().slice(0, 100),
      courseTitle: input.courseTitle.trim().slice(0, 160),
      examId: input.examId,
      originalPrice: Math.max(0, Math.min(500000, Math.round(Number(input.originalPrice) || 0))),
      discountApplied: Math.max(0, Math.min(500000, Math.round(Number(input.discountApplied) || 0))),
      pricePaid: Math.max(0, Math.min(500000, Math.round(Number(input.pricePaid) || 0))),
      paymentMethod: input.paymentMethod,
      status: input.status,
      createdAt: serverTimestamp(),
    };
    if (input.studentEmail) {
      payload.studentEmail = input.studentEmail.trim().slice(0, 150);
    }
    if (input.couponCode) {
      payload.couponCode = input.couponCode.trim().toUpperCase().slice(0, 32);
    }
    if (input.paymentId) {
      payload.paymentId = input.paymentId.trim().slice(0, 120);
    }
    if (input.gatewayOrderId) {
      payload.gatewayOrderId = input.gatewayOrderId.trim().slice(0, 120);
    }
    if (input.utrNumber) {
      payload.utrNumber = input.utrNumber.trim().slice(0, 64);
    }
    await setDoc(doc(db, 'orders', orderId), payload);
    return orderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function adminFetchOrders(maxRows = 200): Promise<EnrollmentOrder[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      const rawStatus = String(data.status || 'active');
      const status: EnrollmentOrder['status'] =
        rawStatus === 'revoked' ? 'revoked' : rawStatus === 'pending' ? 'pending' : 'active';
      return {
        id: String(data.id || d.id),
        courseId: String(data.courseId || ''),
        userId: String(data.userId || ''),
        studentName: String(data.studentName || 'Student'),
        studentEmail: typeof data.studentEmail === 'string' ? data.studentEmail : undefined,
        courseTitle: String(data.courseTitle || 'Course'),
        examId: (data.examId || 'other') as ExamType,
        originalPrice: Number(data.originalPrice) || 0,
        discountApplied: Number(data.discountApplied) || 0,
        pricePaid: Number(data.pricePaid) || 0,
        couponCode: typeof data.couponCode === 'string' ? data.couponCode : undefined,
        paymentMethod: (data.paymentMethod || 'manual') as EnrollmentOrder['paymentMethod'],
        paymentId: typeof data.paymentId === 'string' ? data.paymentId : undefined,
        gatewayOrderId: typeof data.gatewayOrderId === 'string' ? data.gatewayOrderId : undefined,
        utrNumber: typeof data.utrNumber === 'string' ? data.utrNumber : undefined,
        status,
        createdAt: formatTimestamp(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminUpdateOrderStatus(
  order: EnrollmentOrder,
  status: 'active' | 'revoked'
): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    await updateDoc(doc(db, 'orders', order.id), { status });
    if (status === 'revoked') {
      await deleteDoc(doc(db, 'users', order.userId, 'enrollments', order.courseId)).catch(() => {});
    } else {
      const enrollment: Record<string, unknown> = {
        courseId: order.courseId,
        userId: order.userId,
        courseTitle: order.courseTitle,
        examId: order.examId,
        pricePaid: order.pricePaid,
        originalPrice: order.originalPrice,
        discountApplied: order.discountApplied,
        status: 'active',
        paymentMethod: order.paymentMethod,
        enrolledAt: new Date().toISOString(),
      };
      if (order.couponCode) enrollment.couponCode = order.couponCode;
      if (order.paymentId) enrollment.paymentId = order.paymentId;
      if (order.gatewayOrderId) enrollment.gatewayOrderId = order.gatewayOrderId;
      if (order.utrNumber) enrollment.utrNumber = order.utrNumber;
      await setDoc(doc(db, 'users', order.userId, 'enrollments', order.courseId), enrollment);
    }
    await writeAuditLog(
      status === 'revoked'
        ? 'revoke_enrollment'
        : order.status === 'pending'
          ? 'approve_payment'
          : 'restore_enrollment',
      'order',
      order.id,
      `${
        status === 'revoked' ? 'Revoked' : order.status === 'pending' ? 'Approved' : 'Restored'
      } access for ${order.studentName} on "${order.courseTitle}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function adminManualGrantEnrollment(
  student: User,
  course: ManagedCourse,
  pricePaid: number,
  paymentMethod: EnrollmentOrder['paymentMethod'] = 'manual'
): Promise<void> {
  const cleanPaid = Math.max(0, Math.min(500000, Math.round(Number(pricePaid) || 0)));
  const originalPrice = course.isFree ? 0 : Math.max(cleanPaid, course.originalPrice || course.price || 0);
  const discountApplied = Math.max(0, originalPrice - cleanPaid);
  const enrollment: CourseEnrollment = {
    courseId: course.id,
    userId: student.id,
    courseTitle: course.title.slice(0, 160),
    examId: course.examId,
    pricePaid: cleanPaid,
    originalPrice,
    discountApplied,
    status: 'active',
    paymentMethod: course.isFree && cleanPaid === 0 ? 'free' : paymentMethod,
    enrolledAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'users', student.id, 'enrollments', course.id), enrollment);
  await createOrderRecord({
    courseId: course.id,
    userId: student.id,
    studentName: student.name || 'Student',
    studentEmail: student.email,
    courseTitle: course.title,
    examId: course.examId,
    originalPrice,
    discountApplied,
    pricePaid: cleanPaid,
    paymentMethod: enrollment.paymentMethod,
    status: 'active',
  });
  await writeAuditLog(
    'grant_enrollment',
    'course',
    course.id,
    `Granted "${course.title}" to ${student.name || student.email}`
  );
}

// ============================================================================
// PRACTICE TOPICS MANAGEMENT
// ============================================================================

export async function fetchActiveTopics(maxRows = 100): Promise<ManagedTopic[]> {
  try {
    const q = query(collection(db, 'topics'), where('isActive', '==', true), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<ManagedTopic, 'updatedAt'>),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    console.debug('fetchActiveTopics fallback:', error);
    return [];
  }
}

export async function adminFetchAllTopics(
  maxRows = 150,
  examScope?: ExamType[]
): Promise<ManagedTopic[]> {
  const path = 'topics';
  try {
    const q = examScope && examScope.length > 0
      ? query(collection(db, 'topics'), where('examId', 'in', examScope.slice(0, 7)), limit(maxRows))
      : query(collection(db, 'topics'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<ManagedTopic, 'updatedAt'>),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminSaveTopic(
  input: Omit<ManagedTopic, 'id' | 'updatedAt'>,
  topicId?: string
): Promise<string> {
  const id = topicId ? sanitizeId(topicId, 'topic') : generateSafeId('topic');
  const path = `topics/${id}`;
  try {
    const payload: Record<string, unknown> = {
      name: input.name.trim().slice(0, 120),
      subject: input.subject,
      examId: input.examId,
      questionCount: Math.max(0, Math.min(5000, Number(input.questionCount) || 0)),
      masteryPercentage: Math.max(0, Math.min(100, Number(input.masteryPercentage ?? 0))),
      isActive: Boolean(input.isActive),
      updatedAt: serverTimestamp(),
    };
    if (topicId) {
      await updateDoc(doc(db, 'topics', id), payload);
      await writeAuditLog('update_topic', 'topic', id, `Updated topic "${payload.name}"`);
    } else {
      await setDoc(doc(db, 'topics', id), { id, ...payload });
      await writeAuditLog('create_topic', 'topic', id, `Created topic "${payload.name}"`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, topicId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminDeleteTopic(topicId: string, name: string): Promise<void> {
  const path = `topics/${topicId}`;
  try {
    await deleteDoc(doc(db, 'topics', topicId));
    await writeAuditLog('delete_topic', 'topic', topicId, `Deleted topic "${name}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// EXAM SCHEDULES MANAGEMENT (Drives Home Countdown Timer)
// ============================================================================

export async function fetchActiveExamSchedules(): Promise<ManagedExamSchedule[]> {
  try {
    const q = query(collection(db, 'examSchedules'), where('isActive', '==', true), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<ManagedExamSchedule, 'updatedAt'>),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    console.debug('fetchActiveExamSchedules fallback:', error);
    return [];
  }
}

export async function adminFetchExamSchedules(
  examScope?: ExamType[]
): Promise<ManagedExamSchedule[]> {
  const path = 'examSchedules';
  try {
    const q = examScope && examScope.length > 0
      ? query(collection(db, 'examSchedules'), where('examId', 'in', examScope.slice(0, 7)), limit(20))
      : query(collection(db, 'examSchedules'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<ManagedExamSchedule, 'updatedAt'>),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminSaveExamSchedule(
  schedule: Omit<ManagedExamSchedule, 'updatedAt'>
): Promise<void> {
  const path = `examSchedules/${schedule.examId}`;
  try {
    const payload: Record<string, unknown> = {
      examId: schedule.examId,
      examFullName: schedule.examFullName.trim().slice(0, 140),
      conductingBody: schedule.conductingBody.trim().slice(0, 120),
      prepCycleStartDate: schedule.prepCycleStartDate.trim().slice(0, 40),
      recommendedDailyQuestions: Math.max(1, Math.min(500, Number(schedule.recommendedDailyQuestions) || 30)),
      criticalFocusSummary: schedule.criticalFocusSummary.trim().slice(0, 240),
      primarySessionName: schedule.primarySessionName.trim().slice(0, 100),
      primaryTargetDate: schedule.primaryTargetDate.trim().slice(0, 40),
      isActive: Boolean(schedule.isActive),
      updatedAt: serverTimestamp(),
    };
    if (schedule.secondarySessionName !== undefined) {
      payload.secondarySessionName = schedule.secondarySessionName.trim().slice(0, 100);
    }
    if (schedule.secondaryTargetDate !== undefined) {
      payload.secondaryTargetDate = schedule.secondaryTargetDate.trim().slice(0, 40);
    }
    await setDoc(doc(db, 'examSchedules', schedule.examId), payload);
    await writeAuditLog('save_schedule', 'examSchedule', schedule.examId, `Updated countdown schedule for ${schedule.examFullName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// ANNOUNCEMENTS
// ============================================================================

export async function fetchActiveAnnouncements(maxRows = 10): Promise<Announcement[]> {
  try {
    const q = query(collection(db, 'announcements'), where('isActive', '==', true), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<Announcement, 'createdAt' | 'updatedAt'>),
        createdAt: formatTimestamp(data.createdAt),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    console.debug('fetchActiveAnnouncements fallback:', error);
    return [];
  }
}

export async function adminFetchAnnouncements(
  maxRows = 50,
  examScope?: ExamType[]
): Promise<Announcement[]> {
  const path = 'announcements';
  try {
    const q = examScope && examScope.length > 0
      ? query(collection(db, 'announcements'), where('targetExam', 'in', examScope.slice(0, 7)), limit(maxRows))
      : query(collection(db, 'announcements'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<Announcement, 'createdAt' | 'updatedAt'>),
        createdAt: formatTimestamp(data.createdAt),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminSaveAnnouncement(
  input: Omit<Announcement, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Must be signed in as admin.');
  const id = existingId ? sanitizeId(existingId, 'ann') : generateSafeId('ann');
  const path = `announcements/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'announcements', id), {
        title: input.title.trim().slice(0, 120),
        message: input.message.trim().slice(0, 400),
        targetExam: input.targetExam,
        priority: input.priority,
        isActive: Boolean(input.isActive),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog('update_announcement', 'announcement', id, `Updated announcement "${input.title.trim()}"`);
    } else {
      await setDoc(doc(db, 'announcements', id), {
        id,
        title: input.title.trim().slice(0, 120),
        message: input.message.trim().slice(0, 400),
        targetExam: input.targetExam,
        priority: input.priority,
        isActive: Boolean(input.isActive),
        createdBy: uid.slice(0, 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog('create_announcement', 'announcement', id, `Published announcement "${input.title.trim()}"`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminDeleteAnnouncement(id: string, title: string): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
    await writeAuditLog('delete_announcement', 'announcement', id, `Deleted announcement "${title}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// BATCH-ONLY NOTICES (/courses/{courseId}/notices/{noticeId})
// ============================================================================

export async function fetchBatchNotices(courseId: string, maxRows = 30): Promise<BatchNotice[]> {
  if (!courseId || !ID_PATTERN.test(courseId)) return [];
  try {
    const q = query(
      collection(db, 'courses', courseId, 'notices'),
      orderBy('createdAt', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        courseId: String(data.courseId || courseId),
        title: String(data.title || ''),
        message: String(data.message || ''),
        priority: (data.priority === 'urgent' || data.priority === 'important' ? data.priority : 'info') as BatchNotice['priority'],
        isActive: data.isActive !== false,
        createdBy: String(data.createdBy || ''),
        createdAt: formatTimestamp(data.createdAt),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    console.debug('fetchBatchNotices restricted or empty:', error);
    return [];
  }
}

export async function adminSaveBatchNotice(
  courseId: string,
  input: Pick<BatchNotice, 'title' | 'message' | 'priority' | 'isActive'>,
  existingId?: string
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Must be signed in as admin.');
  const safeCourseId = sanitizeId(courseId, 'course');
  const id = existingId ? sanitizeId(existingId, 'bn') : generateSafeId('bn');
  const path = `courses/${safeCourseId}/notices/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'courses', safeCourseId, 'notices', id), {
        title: input.title.trim().slice(0, 120),
        message: input.message.trim().slice(0, 600),
        priority: input.priority,
        isActive: Boolean(input.isActive),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog('update_batch_notice', 'course', safeCourseId, `Updated batch notice "${input.title.trim()}"`);
    } else {
      await setDoc(doc(db, 'courses', safeCourseId, 'notices', id), {
        id,
        courseId: safeCourseId,
        title: input.title.trim().slice(0, 120),
        message: input.message.trim().slice(0, 600),
        priority: input.priority,
        isActive: Boolean(input.isActive),
        createdBy: uid.slice(0, 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog('create_batch_notice', 'course', safeCourseId, `Posted batch notice "${input.title.trim()}"`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminDeleteBatchNotice(courseId: string, noticeId: string, title: string): Promise<void> {
  const path = `courses/${courseId}/notices/${noticeId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId, 'notices', noticeId));
    await writeAuditLog('delete_batch_notice', 'course', courseId, `Deleted batch notice "${title}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// DIRECT PERSONAL NOTICES (/users/{userId}/notices/{noticeId})
// ============================================================================

export async function adminFetchStudentNotices(userId: string, maxRows = 40): Promise<StudentNotice[]> {
  if (!userId || !ID_PATTERN.test(userId)) return [];
  const path = `users/${userId}/notices`;
  try {
    const q = query(
      collection(db, 'users', userId, 'notices'),
      orderBy('createdAt', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        userId: String(data.userId || userId),
        title: String(data.title || ''),
        message: String(data.message || ''),
        priority: (data.priority === 'urgent' || data.priority === 'important' ? data.priority : 'info') as StudentNotice['priority'],
        isRead: Boolean(data.isRead),
        isActive: data.isActive !== false,
        createdBy: String(data.createdBy || ''),
        createdAt: formatTimestamp(data.createdAt),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminSaveStudentNotice(
  userId: string,
  input: Pick<StudentNotice, 'title' | 'message' | 'priority' | 'isActive'>,
  existingId?: string
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Must be signed in as admin.');
  const safeUserId = sanitizeId(userId, 'user');
  const id = existingId ? sanitizeId(existingId, 'sn') : generateSafeId('sn');
  const path = `users/${safeUserId}/notices/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'users', safeUserId, 'notices', id), {
        title: input.title.trim().slice(0, 120),
        message: input.message.trim().slice(0, 600),
        priority: input.priority,
        isActive: Boolean(input.isActive),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog('update_student_notice', 'user', safeUserId, `Updated direct notice "${input.title.trim()}"`);
    } else {
      await setDoc(doc(db, 'users', safeUserId, 'notices', id), {
        id,
        userId: safeUserId,
        title: input.title.trim().slice(0, 120),
        message: input.message.trim().slice(0, 600),
        priority: input.priority,
        isRead: false,
        isActive: Boolean(input.isActive),
        createdBy: uid.slice(0, 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog('create_student_notice', 'user', safeUserId, `Sent direct notice "${input.title.trim()}"`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminDeleteStudentNotice(userId: string, noticeId: string, title: string): Promise<void> {
  const path = `users/${userId}/notices/${noticeId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'notices', noticeId));
    await writeAuditLog('delete_student_notice', 'user', userId, `Deleted direct notice "${title}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// ADMINS & AUDIT LOGS
// ============================================================================

export async function adminFetchAdmins(): Promise<AdminUser[]> {
  const path = 'admins';
  try {
    const q = query(collection(db, 'admins'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<AdminUser, 'createdAt' | 'updatedAt'>),
        customRoleId: typeof data.customRoleId === 'string' ? data.customRoleId : '',
        assignedExams: Array.isArray(data.assignedExams) ? data.assignedExams : [],
        title: typeof data.title === 'string' ? data.title : '',
        isActive: data.isActive !== false,
        createdAt: formatTimestamp(data.createdAt),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminGrantAdmin(input: {
  uid: string;
  email: string;
  name: string;
  role: AdminRole;
  customRoleId?: string;
  requiresExamScope?: boolean;
  assignedExams?: ExamType[];
  title?: string;
  isActive?: boolean;
}): Promise<void> {
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) throw new Error('Must be signed in as super admin.');
  const safeUid = input.uid.trim();
  if (!ID_PATTERN.test(safeUid)) {
    throw new Error('Admin UID can only contain letters, numbers, hyphens, and underscores.');
  }
  const safeExams = Array.from(new Set((input.assignedExams || []).slice(0, 7)));
  const needsScope =
    input.role === 'exam_admin' ||
    input.role === 'exam_editor' ||
    (input.role === 'custom' && input.requiresExamScope === true);
  if (needsScope && safeExams.length === 0) {
    throw new Error('Please assign at least one exam for this exam-scoped role.');
  }
  const safeCustomRoleId = input.role === 'custom' ? (input.customRoleId || '').trim() : '';
  if (input.role === 'custom' && (!safeCustomRoleId || !ID_PATTERN.test(safeCustomRoleId))) {
    throw new Error('Please select a valid custom role.');
  }
  const path = `admins/${safeUid}`;
  try {
    await setDoc(doc(db, 'admins', safeUid), {
      uid: safeUid,
      email: input.email.trim().slice(0, 150),
      name: input.name.trim().slice(0, 100),
      role: input.role,
      customRoleId: safeCustomRoleId,
      assignedExams: safeExams,
      title: (input.title || '').trim().slice(0, 80),
      isActive: input.isActive !== false,
      addedBy: actorUid.slice(0, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const roleLabel = input.role === 'custom' ? `custom:${safeCustomRoleId}` : input.role;
    const scopeSummary = safeExams.length > 0 ? ` [${safeExams.join(', ')}]` : ' [All Exams]';
    await writeAuditLog('grant_admin', 'admin', safeUid, `Granted ${roleLabel}${scopeSummary} to ${input.email}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminUpdateAdmin(input: {
  uid: string;
  email: string;
  name: string;
  role: AdminRole;
  customRoleId?: string;
  requiresExamScope?: boolean;
  assignedExams?: ExamType[];
  title?: string;
  isActive?: boolean;
}): Promise<void> {
  const safeUid = input.uid.trim();
  if (!ID_PATTERN.test(safeUid)) {
    throw new Error('Invalid Admin UID.');
  }
  const safeExams = Array.from(new Set((input.assignedExams || []).slice(0, 7)));
  const needsScope =
    input.role === 'exam_admin' ||
    input.role === 'exam_editor' ||
    (input.role === 'custom' && input.requiresExamScope === true);
  if (needsScope && safeExams.length === 0) {
    throw new Error('Please assign at least one exam for this exam-scoped role.');
  }
  const safeCustomRoleId = input.role === 'custom' ? (input.customRoleId || '').trim() : '';
  if (input.role === 'custom' && (!safeCustomRoleId || !ID_PATTERN.test(safeCustomRoleId))) {
    throw new Error('Please select a valid custom role.');
  }
  const path = `admins/${safeUid}`;
  try {
    await updateDoc(doc(db, 'admins', safeUid), {
      email: input.email.trim().slice(0, 150),
      name: input.name.trim().slice(0, 100),
      role: input.role,
      customRoleId: safeCustomRoleId,
      assignedExams: safeExams,
      title: (input.title || '').trim().slice(0, 80),
      isActive: input.isActive !== false,
      updatedAt: serverTimestamp(),
    });
    const roleLabel = input.role === 'custom' ? `custom:${safeCustomRoleId}` : input.role;
    const scopeSummary = safeExams.length > 0 ? ` [${safeExams.join(', ')}]` : ' [All Exams]';
    await writeAuditLog(
      'update_admin',
      'admin',
      safeUid,
      `Updated ${input.email} to ${roleLabel}${scopeSummary} (${input.isActive !== false ? 'active' : 'suspended'})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminRevokeAdmin(adminUid: string, email: string): Promise<void> {
  const path = `admins/${adminUid}`;
  try {
    await deleteDoc(doc(db, 'admins', adminUid));
    await writeAuditLog('revoke_admin', 'admin', adminUid, `Revoked admin role from ${email}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// TEACHERS & STAFF DIRECTORY (Email + Phone, Global Admin Only)
// ============================================================================

export async function adminFetchStaffMembers(maxRows = 200): Promise<StaffMember[]> {
  const path = 'staffMembers';
  try {
    const q = query(collection(db, 'staffMembers'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => {
        const data = d.data();
        return {
          id: d.id,
          staffCode: typeof data.staffCode === 'string' ? data.staffCode : '',
          category: (data.category === 'teacher' ? 'teacher' : 'staff') as StaffCategory,
          name: typeof data.name === 'string' ? data.name : '',
          email: typeof data.email === 'string' ? data.email : '',
          phoneNumber: typeof data.phoneNumber === 'string' ? data.phoneNumber : '',
          designation: typeof data.designation === 'string' ? data.designation : '',
          subjects: Array.isArray(data.subjects) ? data.subjects : [],
          assignedExams: Array.isArray(data.assignedExams) ? data.assignedExams : [],
          isActive: data.isActive !== false,
          addedBy: typeof data.addedBy === 'string' ? data.addedBy : '',
          createdAt: formatTimestamp(data.createdAt),
          updatedAt: formatTimestamp(data.updatedAt),
        } as StaffMember;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminSaveStaffMember(
  input: {
    category: StaffCategory;
    name: string;
    email: string;
    phoneNumber: string;
    designation?: string;
    subjects?: string[];
    assignedExams?: ExamType[];
    isActive?: boolean;
    staffCode?: string;
  },
  existingId?: string
): Promise<string> {
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) throw new Error('Must be signed in as global admin.');

  const cleanName = input.name.trim().slice(0, 100);
  if (!cleanName) throw new Error('Full name is required.');

  const cleanEmail = input.email.trim().toLowerCase().slice(0, 150);
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }

  const normalizedPhone = normalizePhoneE164(input.phoneNumber.trim());
  if (!isValidPhoneE164(normalizedPhone)) {
    throw new Error('Please enter a valid 10-digit mobile number (or E.164 format with country code).');
  }

  const isValidExamSlugLocal = (v: unknown): v is ExamType =>
    typeof v === 'string' && /^[a-z0-9][a-z0-9_-]{1,39}$/.test(v);
  const cleanExams = Array.from(
    new Set((input.assignedExams || []).filter(isValidExamSlugLocal))
  ).slice(0, 15);
  const cleanSubjects = Array.from(
    new Set((input.subjects || []).map(s => s.trim().slice(0, 40)).filter(Boolean))
  ).slice(0, 10);

  const memberId = existingId ? sanitizeId(existingId, 'staff') : generateSafeId(input.category === 'teacher' ? 'tch' : 'stf');
  const path = `staffMembers/${memberId}`;

  try {
    const basePayload = {
      category: input.category,
      name: cleanName,
      email: cleanEmail,
      phoneNumber: normalizedPhone.slice(0, 20),
      designation: (input.designation || '').trim().slice(0, 80),
      subjects: cleanSubjects,
      assignedExams: cleanExams,
      isActive: input.isActive !== false,
      updatedAt: serverTimestamp(),
    };

    if (existingId) {
      await updateDoc(doc(db, 'staffMembers', memberId), basePayload);
      await writeAuditLog(
        'update_staff',
        'staff',
        memberId,
        `Updated ${input.category} "${cleanName}" (${cleanEmail} / ${normalizedPhone})`
      );
    } else {
      const staffCode = (input.staffCode || '').trim().toUpperCase() || generateStaffCode(input.category);
      await setDoc(doc(db, 'staffMembers', memberId), {
        id: memberId,
        staffCode: staffCode.slice(0, 32),
        ...basePayload,
        addedBy: actorUid.slice(0, 128),
        createdAt: serverTimestamp(),
      });
      await writeAuditLog(
        'create_staff',
        'staff',
        memberId,
        `Added ${input.category} "${cleanName}" [${staffCode}] (${cleanEmail} / ${normalizedPhone})`
      );
    }
    return memberId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminDeleteStaffMember(memberId: string, name: string, category: StaffCategory): Promise<void> {
  const path = `staffMembers/${memberId}`;
  try {
    await deleteDoc(doc(db, 'staffMembers', memberId));
    await writeAuditLog('delete_staff', 'staff', memberId, `Removed ${category} "${name}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminFetchAuditLogs(maxRows = 50): Promise<AuditLog[]> {
  const path = 'auditLogs';
  try {
    const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<AuditLog, 'createdAt'>),
        createdAt: formatTimestamp(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

// ============================================================================
// EXPLICIT ONE-CLICK STARTER DATA SEEDING (Guarded, <= 10 docs per action)
// ============================================================================

export async function adminSeedStarterTests(): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Must be signed in as admin.');
  const batch = writeBatch(db);
  const subset = SAMPLE_TESTS.slice(0, 6);
  subset.forEach(t => {
    const safeId = sanitizeId(t.id, 'test');
    const ref = doc(db, 'tests', safeId);
    batch.set(ref, {
      id: safeId,
      title: t.title.slice(0, 160),
      examId: t.examId,
      category: t.category,
      subject: t.subject || '',
      totalQuestions: t.totalQuestions,
      durationMinutes: t.durationMinutes,
      totalMarks: t.totalMarks,
      positiveMarks: t.positiveMarks,
      negativeMarks: t.negativeMarks,
      difficulty: t.difficulty,
      isNew: Boolean(t.isNew),
      isPublished: true,
      xpReward: t.xpReward ?? 100,
      instructions: (t.instructions || []).slice(0, 15).map(s => s.slice(0, 400)),
      createdBy: uid.slice(0, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
    await writeAuditLog('seed_tests', 'test', 'starter_batch', `Seeded ${subset.length} starter mock tests`);
    return subset.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'tests');
    throw error;
  }
}

export async function adminSeedStarterTopics(): Promise<number> {
  const subset = TOPICS_DATA.slice(0, 10);
  if (subset.length === 0) return 0;
  const batch = writeBatch(db);
  subset.forEach(topic => {
    const safeId = sanitizeId(topic.id, 'topic');
    const ref = doc(db, 'topics', safeId);
    batch.set(ref, {
      id: safeId,
      name: topic.name.slice(0, 120),
      subject: topic.subject as SubjectType,
      examId: topic.examId as ExamType,
      questionCount: topic.questionCount,
      masteryPercentage: topic.masteryPercentage ?? 0,
      isActive: true,
      updatedAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
    await writeAuditLog('seed_topics', 'topic', 'starter_batch', `Seeded ${subset.length} starter practice topics`);
    return subset.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'topics');
    throw error;
  }
}

export async function adminSeedExamSchedules(): Promise<number> {
  const batch = writeBatch(db);
  const keys = Object.keys(EXAM_SCHEDULES) as (keyof typeof EXAM_SCHEDULES)[];
  keys.forEach(examId => {
    const cfg = EXAM_SCHEDULES[examId];
    const primary = cfg.sessions.find(s => s.isPrimary) || cfg.sessions[0];
    const secondary = cfg.sessions.find(s => s.id !== primary?.id);
    const ref = doc(db, 'examSchedules', examId);
    batch.set(ref, {
      examId,
      examFullName: cfg.examFullName.slice(0, 140),
      conductingBody: cfg.conductingBody.slice(0, 120),
      prepCycleStartDate: cfg.prepCycleStartDate.slice(0, 40),
      recommendedDailyQuestions: cfg.recommendedDailyQuestions,
      criticalFocusSummary: cfg.criticalFocusSummary.slice(0, 240),
      primarySessionName: (primary?.name || 'Main Examination').slice(0, 100),
      primaryTargetDate: (primary?.targetDate || '2027-01-24T09:00:00').slice(0, 40),
      secondarySessionName: (secondary?.name || '').slice(0, 100),
      secondaryTargetDate: (secondary?.targetDate || '').slice(0, 40),
      isActive: true,
      updatedAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
    await writeAuditLog('seed_schedules', 'examSchedule', 'all_exams', `Seeded ${keys.length} official exam schedules`);
    return keys.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'examSchedules');
    throw error;
  }
}

// ============================================================================
// XP HUB LEVELS MANAGEMENT (Global + Exam-Specific with Maintenance XP)
// ============================================================================

function mapXpLevelDoc(id: string, data: Record<string, unknown>): XpLevel {
  const rawExam = typeof data.examId === 'string' ? data.examId : 'global';
  const validExam =
    rawExam === 'global' ||
    rawExam === 'jee-main' ||
    rawExam === 'jee-advanced' ||
    rawExam === 'neet' ||
    rawExam === 'cuet' ||
    rawExam === 'ssc' ||
    rawExam === 'banking' ||
    rawExam === 'other'
      ? (rawExam as ExamType | 'global')
      : 'global';

  return {
    id,
    level: Number(data.level || 1),
    title: String(data.title || 'Aspirant'),
    minXp: Number(data.minXp || 0),
    maxXp: Number(data.maxXp || 100),
    maintainXp: Number(data.maintainXp ?? 0),
    examId: validExam,
    badge: String(data.badge || '⚡'),
    isActive: Boolean(data.isActive),
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

export async function fetchActiveXpLevels(maxRows = 150): Promise<XpLevel[]> {
  try {
    const q = query(collection(db, 'xpLevels'), where('isActive', '==', true), limit(maxRows));
    const snap = await getDocs(q);
    const items = snap.docs.map(d => mapXpLevelDoc(d.id, d.data() as Record<string, unknown>));
    return sortXpLevels(items);
  } catch (error) {
    console.debug('fetchActiveXpLevels fallback:', error);
    return [];
  }
}

export async function adminFetchAllXpLevels(
  maxRows = 150,
  examScope?: ExamType[]
): Promise<XpLevel[]> {
  const path = 'xpLevels';
  try {
    const q =
      examScope && examScope.length > 0
        ? query(
            collection(db, 'xpLevels'),
            where('examId', 'in', examScope.slice(0, 7)),
            limit(maxRows)
          )
        : query(collection(db, 'xpLevels'), limit(maxRows));
    const snap = await getDocs(q);
    const items = snap.docs.map(d => mapXpLevelDoc(d.id, d.data() as Record<string, unknown>));
    return sortXpLevels(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminSaveXpLevel(
  input: Omit<XpLevel, 'id' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const levelId = existingId ? sanitizeId(existingId, 'lvl') : generateSafeId('lvl');
  const path = `xpLevels/${levelId}`;
  const safeLevel = Math.max(1, Math.min(500, Math.round(Number(input.level) || 1)));
  const safeTitle = input.title.trim().slice(0, 80);
  const safeMinXp = Math.max(0, Math.min(10000000, Math.round(Number(input.minXp) || 0)));
  const safeMaxXp = Math.max(
    safeMinXp + 1,
    Math.min(10000000, Math.round(Number(input.maxXp) || safeMinXp + 500))
  );
  const safeMaintainXp = Math.max(0, Math.min(10000000, Math.round(Number(input.maintainXp ?? 0))));
  const safeExamId: ExamType | 'global' = input.examId || 'global';
  const safeBadge = (input.badge.trim() || '⚡').slice(0, 16);

  if (safeTitle.length < 2) {
    throw new Error('Level title must be at least 2 characters.');
  }

  try {
    if (existingId) {
      await updateDoc(doc(db, 'xpLevels', levelId), {
        level: safeLevel,
        title: safeTitle,
        minXp: safeMinXp,
        maxXp: safeMaxXp,
        maintainXp: safeMaintainXp,
        examId: safeExamId,
        badge: safeBadge,
        isActive: Boolean(input.isActive),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        'update_xp_level',
        'xpLevel',
        levelId,
        `Updated ${safeExamId} Lvl ${safeLevel}: ${safeTitle} (maintain ${safeMaintainXp} XP)`
      );
    } else {
      await setDoc(doc(db, 'xpLevels', levelId), {
        id: levelId,
        level: safeLevel,
        title: safeTitle,
        minXp: safeMinXp,
        maxXp: safeMaxXp,
        maintainXp: safeMaintainXp,
        examId: safeExamId,
        badge: safeBadge,
        isActive: Boolean(input.isActive),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        'create_xp_level',
        'xpLevel',
        levelId,
        `Added ${safeExamId} Lvl ${safeLevel}: ${safeTitle} (maintain ${safeMaintainXp} XP)`
      );
    }
    return levelId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminDeleteXpLevel(levelId: string, label: string): Promise<void> {
  const path = `xpLevels/${levelId}`;
  try {
    await deleteDoc(doc(db, 'xpLevels', levelId));
    await writeAuditLog('delete_xp_level', 'xpLevel', levelId, `Deleted XP level: ${label}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function adminSeedStarterXpLevels(
  examId: ExamType | 'global' = 'global'
): Promise<number> {
  const batch = writeBatch(db);
  XP_LEVEL_TIERS.forEach((t, idx) => {
    const safeId = examId === 'global' ? `lvl-${t.level}` : `lvl-${examId}-${t.level}`;
    const ref = doc(db, 'xpLevels', safeId);
    batch.set(ref, {
      id: safeId,
      level: t.level,
      title: t.title.slice(0, 80),
      minXp: t.minXp,
      maxXp: t.maxXp,
      maintainXp: idx === 0 ? 0 : Math.round(t.minXp * 0.8),
      examId,
      badge: t.badge.slice(0, 16),
      isActive: true,
      updatedAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
    await writeAuditLog(
      'seed_xp_levels',
      'xpLevel',
      examId,
      `Loaded ${XP_LEVEL_TIERS.length} starter XP levels for ${examId}`
    );
    return XP_LEVEL_TIERS.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'xpLevels');
    throw error;
  }
}

// ============================================================================
// EXAM LEADERBOARDS (PII-Free Public Ranking by Exam)
// ============================================================================

function mapLeaderboardDoc(id: string, data: Record<string, unknown>): LeaderboardEntry {
  return {
    userId: String(data.userId || id),
    displayName: String(data.displayName || 'Student'),
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : '',
    examId: (data.examId as ExamType) || 'jee-main',
    xp: Math.max(0, Number(data.xp || 0)),
    level: Math.max(1, Number(data.level || 1)),
    rankTitle: String(data.rankTitle || 'Aspirant'),
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

export async function syncUserLeaderboardEntry(
  user: User,
  level: number,
  rankTitle: string,
  onlyUpdateIdentityIfExists = false
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== user.id) return;
  const safeUid = sanitizeId(user.id, 'u');
  const ref = doc(db, 'leaderboards', safeUid);
  try {
    const safeName = (user.name || 'Student').trim().slice(0, 80) || 'Student';
    const safeAvatar = (user.avatarUrl || '').trim().slice(0, 500);
    const safeXp = Math.max(0, Math.min(10000000, Math.round(Number(user.xp || 0))));
    const safeLevel = Math.max(1, Math.min(500, Math.round(Number(level || user.level || 1))));
    const safeTitle = (rankTitle || user.rankTitle || 'Aspirant').trim().slice(0, 80) || 'Aspirant';

    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        userId: user.id,
        displayName: safeName,
        avatarUrl: safeAvatar,
        examId: user.selectedExam || 'jee-main',
        xp: safeXp,
        level: safeLevel,
        rankTitle: safeTitle,
        updatedAt: serverTimestamp(),
      });
    } else if (onlyUpdateIdentityIfExists) {
      await updateDoc(ref, {
        displayName: safeName,
        avatarUrl: safeAvatar,
        examId: user.selectedExam || 'jee-main',
        xp: safeXp,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: safeName,
        avatarUrl: safeAvatar,
        examId: user.selectedExam || 'jee-main',
        xp: safeXp,
        level: safeLevel,
        rankTitle: safeTitle,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.debug('syncUserLeaderboardEntry skipped:', error);
  }
}

export async function fetchExamLeaderboard(
  examId: ExamType,
  maxRows = 100
): Promise<LeaderboardEntry[]> {
  try {
    const q = query(
      collection(db, 'leaderboards'),
      where('examId', '==', examId),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map(d => mapLeaderboardDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.xp - a.xp || b.level - a.level || a.displayName.localeCompare(b.displayName));
  } catch (error) {
    console.debug('fetchExamLeaderboard error:', error);
    return [];
  }
}

export function subscribeExamLeaderboard(
  examId: ExamType,
  onData: (rows: LeaderboardEntry[]) => void,
  maxRows = 100
): Unsubscribe {
  const q = query(
    collection(db, 'leaderboards'),
    where('examId', '==', examId),
    limit(maxRows)
  );
  return onSnapshot(
    q,
    snap => {
      const rows = snap.docs
        .map(d => mapLeaderboardDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.xp - a.xp || b.level - a.level || a.displayName.localeCompare(b.displayName));
      onData(rows);
    },
    error => {
      console.debug('subscribeExamLeaderboard error:', error);
    }
  );
}

export async function adminUpdateLeaderboardEntry(entry: {
  userId: string;
  displayName: string;
  avatarUrl?: string;
  examId: ExamType;
  xp: number;
  level: number;
  rankTitle: string;
  syncToUserDoc?: boolean;
}): Promise<void> {
  const safeUid = sanitizeId(entry.userId, 'u');
  const path = `leaderboards/${safeUid}`;
  const safeXp = Math.max(0, Math.min(10000000, Math.round(Number(entry.xp || 0))));
  const safeLevel = Math.max(1, Math.min(500, Math.round(Number(entry.level || 1))));
  const safeTitle = (entry.rankTitle.trim() || 'Aspirant').slice(0, 80);
  const safeName = (entry.displayName.trim() || 'Student').slice(0, 80);

  try {
    const ref = doc(db, 'leaderboards', safeUid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        displayName: safeName,
        avatarUrl: (entry.avatarUrl || '').trim().slice(0, 500),
        examId: entry.examId,
        xp: safeXp,
        level: safeLevel,
        rankTitle: safeTitle,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: entry.userId,
        displayName: safeName,
        avatarUrl: (entry.avatarUrl || '').trim().slice(0, 500),
        examId: entry.examId,
        xp: safeXp,
        level: safeLevel,
        rankTitle: safeTitle,
        updatedAt: serverTimestamp(),
      });
    }

    if (entry.syncToUserDoc) {
      await updateDoc(doc(db, 'users', safeUid), {
        xp: safeXp,
        level: safeLevel,
        rankTitle: safeTitle,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    }

    await writeAuditLog(
      'update_leaderboard',
      'leaderboard',
      safeUid,
      `Updated ${entry.examId} leaderboard for ${safeName}: Lvl ${safeLevel}, ${safeXp} XP`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function adminSeedLeaderboardFromUsers(
  users: User[],
  allXpLevels: XpLevel[],
  targetExam?: ExamType
): Promise<number> {
  const filtered = targetExam
    ? users.filter(u => u.selectedExam === targetExam)
    : users;
  if (filtered.length === 0) return 0;

  let written = 0;
  for (let i = 0; i < filtered.length; i += 350) {
    const chunk = filtered.slice(i, i + 350);
    const batch = writeBatch(db);
    chunk.forEach(u => {
      const effective = getEffectiveExamLevels(allXpLevels, u.selectedExam || 'jee-main');
      const info = resolveLevelWithMaintenance(u.xp || 0, effective);
      const ref = doc(db, 'leaderboards', sanitizeId(u.id, 'u'));
      batch.set(
        ref,
        {
          userId: u.id,
          displayName: (u.name || 'Student').trim().slice(0, 80) || 'Student',
          avatarUrl: (u.avatarUrl || '').trim().slice(0, 500),
          examId: u.selectedExam || 'jee-main',
          xp: Math.max(0, Math.min(10000000, Math.round(Number(u.xp || 0)))),
          level: Math.max(1, Math.min(500, Math.round(Number(u.level || info.currentTier.level || 1)))),
          rankTitle: (u.rankTitle || info.currentTier.title || 'Aspirant').trim().slice(0, 80),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      written += 1;
    });
    await batch.commit();
  }

  await writeAuditLog(
    'sync_leaderboard',
    'leaderboard',
    targetExam || 'all',
    `Synced ${written} student profiles into exam leaderboard`
  );
  return written;
}

// ============================================================================
// BATCH-SPECIFIC XP HUB & 30-STUDENT COHORT LEAGUES
// ============================================================================

export async function fetchBatchXpConfig(courseId: string): Promise<BatchXpConfig> {
  const safeCourseId = sanitizeId(courseId, 'course');
  try {
    const snap = await getDoc(doc(db, 'courses', safeCourseId, 'xpConfig', 'settings'));
    if (!snap.exists()) {
      return { courseId: safeCourseId, ...DEFAULT_BATCH_XP_CONFIG };
    }
    const d = snap.data();
    return {
      courseId: safeCourseId,
      isEnabled: d.isEnabled !== false,
      groupSize: Math.max(5, Math.min(100, Number(d.groupSize || 30))),
      promoteTopCount: Math.max(1, Math.min(100, Number(d.promoteTopCount || 10))),
      safeEndRank: Math.max(1, Math.min(100, Number(d.safeEndRank || 20))),
      cycleLabel: String(d.cycleLabel || DEFAULT_BATCH_XP_CONFIG.cycleLabel),
      updatedAt: formatTimestamp(d.updatedAt),
    };
  } catch (error) {
    console.debug('fetchBatchXpConfig fallback:', error);
    return { courseId: safeCourseId, ...DEFAULT_BATCH_XP_CONFIG };
  }
}

export async function adminSaveBatchXpConfig(
  config: Omit<BatchXpConfig, 'updatedAt'>
): Promise<void> {
  const safeCourseId = sanitizeId(config.courseId, 'course');
  const safeSize = Math.max(5, Math.min(100, Math.round(Number(config.groupSize || 30))));
  const safePromote = Math.max(1, Math.min(safeSize, Math.round(Number(config.promoteTopCount || 10))));
  const safeEnd = Math.max(safePromote, Math.min(safeSize, Math.round(Number(config.safeEndRank || 20))));
  const safeLabel = (config.cycleLabel.trim() || DEFAULT_BATCH_XP_CONFIG.cycleLabel).slice(0, 60);
  const path = `courses/${safeCourseId}/xpConfig/settings`;

  try {
    await setDoc(doc(db, 'courses', safeCourseId, 'xpConfig', 'settings'), {
      courseId: safeCourseId,
      isEnabled: Boolean(config.isEnabled),
      groupSize: safeSize,
      promoteTopCount: safePromote,
      safeEndRank: safeEnd,
      cycleLabel: safeLabel,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'save_batch_xp_config',
      'batchXpConfig',
      safeCourseId,
      `Set league rules: ${safeSize}/group, top ${safePromote} promote, ${safePromote + 1}-${safeEnd} stay`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function fetchBatchXpLevels(
  courseId: string,
  includeInactive = false
): Promise<XpLevel[]> {
  const safeCourseId = sanitizeId(courseId, 'course');
  try {
    const colRef = collection(db, 'courses', safeCourseId, 'xpLevels');
    const q = includeInactive
      ? query(colRef, limit(100))
      : query(colRef, where('isActive', '==', true), limit(100));
    const snap = await getDocs(q);
    return sortXpLevels(
      snap.docs.map(d => mapXpLevelDoc(d.id, d.data() as Record<string, unknown>))
    );
  } catch (error) {
    console.debug('fetchBatchXpLevels fallback:', error);
    return [];
  }
}

export async function adminSaveBatchXpLevel(
  courseId: string,
  input: Omit<XpLevel, 'id' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const safeCourseId = sanitizeId(courseId, 'course');
  const levelId = existingId ? sanitizeId(existingId, 'blvl') : generateSafeId('blvl');
  const path = `courses/${safeCourseId}/xpLevels/${levelId}`;
  const safeLevel = Math.max(1, Math.min(500, Math.round(Number(input.level) || 1)));
  const safeTitle = input.title.trim().slice(0, 80);
  const safeMinXp = Math.max(0, Math.min(10000000, Math.round(Number(input.minXp) || 0)));
  const safeMaxXp = Math.max(
    safeMinXp + 1,
    Math.min(10000000, Math.round(Number(input.maxXp) || safeMinXp + 500))
  );
  const safeMaintainXp = Math.max(0, Math.min(10000000, Math.round(Number(input.maintainXp ?? 0))));
  const safeBadge = (input.badge.trim() || '🏆').slice(0, 16);

  if (safeTitle.length < 2) {
    throw new Error('Level title must be at least 2 characters.');
  }

  try {
    const payload = {
      level: safeLevel,
      title: safeTitle,
      minXp: safeMinXp,
      maxXp: safeMaxXp,
      maintainXp: safeMaintainXp,
      examId: input.examId || 'global',
      badge: safeBadge,
      isActive: Boolean(input.isActive),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, 'courses', safeCourseId, 'xpLevels', levelId), payload);
    } else {
      await setDoc(doc(db, 'courses', safeCourseId, 'xpLevels', levelId), {
        id: levelId,
        ...payload,
      });
    }
    await writeAuditLog(
      existingId ? 'update_batch_xp_level' : 'create_batch_xp_level',
      'batchXpLevel',
      `${safeCourseId}:${levelId}`,
      `${existingId ? 'Updated' : 'Created'} batch level ${safeLevel}: ${safeTitle}`
    );
    return levelId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminDeleteBatchXpLevel(
  courseId: string,
  levelId: string,
  label: string
): Promise<void> {
  const safeCourseId = sanitizeId(courseId, 'course');
  const safeLevelId = sanitizeId(levelId, 'blvl');
  const path = `courses/${safeCourseId}/xpLevels/${safeLevelId}`;
  try {
    await deleteDoc(doc(db, 'courses', safeCourseId, 'xpLevels', safeLevelId));
    await writeAuditLog(
      'delete_batch_xp_level',
      'batchXpLevel',
      `${safeCourseId}:${safeLevelId}`,
      `Deleted batch XP level: ${label}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

function mapBatchXpMemberDoc(
  courseId: string,
  id: string,
  data: Record<string, unknown>
): BatchXpMember {
  const rawOutcome = data.lastOutcome;
  const lastOutcome =
    rawOutcome === 'promoted' ||
    rawOutcome === 'stayed' ||
    rawOutcome === 'demoted' ||
    rawOutcome === 'new'
      ? rawOutcome
      : undefined;

  return {
    userId: String(data.userId || id),
    courseId: String(data.courseId || courseId),
    displayName: String(data.displayName || 'Student'),
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : '',
    xp: Math.max(0, Number(data.xp || 0)),
    level: Math.max(1, Number(data.level || 1)),
    groupNumber: Math.max(1, Number(data.groupNumber || 1)),
    lastOutcome,
    lastRank: typeof data.lastRank === 'number' ? data.lastRank : undefined,
    updatedAt: formatTimestamp(data.updatedAt),
  };
}

export async function fetchBatchXpMembers(
  courseId: string,
  maxRows = 300
): Promise<BatchXpMember[]> {
  const safeCourseId = sanitizeId(courseId, 'course');
  try {
    const q = query(collection(db, 'courses', safeCourseId, 'xpMembers'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => mapBatchXpMemberDoc(safeCourseId, d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.groupNumber - b.groupNumber || b.xp - a.xp || a.displayName.localeCompare(b.displayName));
  } catch (error) {
    console.debug('fetchBatchXpMembers error:', error);
    return [];
  }
}

export function subscribeBatchXpMembers(
  courseId: string,
  onData: (members: BatchXpMember[]) => void,
  maxRows = 300
): Unsubscribe {
  const safeCourseId = sanitizeId(courseId, 'course');
  const q = query(collection(db, 'courses', safeCourseId, 'xpMembers'), limit(maxRows));
  return onSnapshot(
    q,
    snap => {
      const list = snap.docs
        .map(d => mapBatchXpMemberDoc(safeCourseId, d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => a.groupNumber - b.groupNumber || b.xp - a.xp || a.displayName.localeCompare(b.displayName));
      onData(list);
    },
    error => {
      console.debug('subscribeBatchXpMembers error:', error);
    }
  );
}

export async function upsertStudentBatchXpMember(
  courseId: string,
  user: User,
  xp: number,
  groupSize = 30
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== user.id) return;
  const safeCourseId = sanitizeId(courseId, 'course');
  const safeUid = sanitizeId(user.id, 'u');
  const ref = doc(db, 'courses', safeCourseId, 'xpMembers', safeUid);
  const safeName = (user.name || 'Student').trim().slice(0, 80) || 'Student';
  const safeAvatar = (user.avatarUrl || '').trim().slice(0, 500);
  const safeXp = Math.max(0, Math.min(10000000, Math.round(Number(xp || 0))));

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const existingList = await fetchBatchXpMembers(safeCourseId, 300);
      const groupNumber = Math.max(1, Math.floor(existingList.length / Math.max(5, groupSize)) + 1);
      await setDoc(ref, {
        userId: user.id,
        courseId: safeCourseId,
        displayName: safeName,
        avatarUrl: safeAvatar,
        xp: safeXp,
        level: 1,
        groupNumber,
        lastOutcome: 'new',
        updatedAt: serverTimestamp(),
      });
    } else {
      // Strictly update only owner-permitted fields so admin-managed level/group remain intact
      await updateDoc(ref, {
        displayName: safeName,
        avatarUrl: safeAvatar,
        xp: safeXp,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.debug('upsertStudentBatchXpMember skipped:', error);
  }
}

export async function adminUpsertBatchXpMember(
  courseId: string,
  member: {
    userId: string;
    displayName: string;
    avatarUrl?: string;
    xp: number;
    level: number;
    groupNumber: number;
    lastOutcome?: BatchXpMember['lastOutcome'];
    lastRank?: number;
  }
): Promise<void> {
  const safeCourseId = sanitizeId(courseId, 'course');
  const safeUid = sanitizeId(member.userId, 'm');
  const path = `courses/${safeCourseId}/xpMembers/${safeUid}`;
  const ref = doc(db, 'courses', safeCourseId, 'xpMembers', safeUid);
  const safeName = (member.displayName.trim() || 'Student').slice(0, 80);
  const safeXp = Math.max(0, Math.min(10000000, Math.round(Number(member.xp || 0))));
  const safeLevel = Math.max(1, Math.min(500, Math.round(Number(member.level || 1))));
  const safeGroup = Math.max(1, Math.min(1000, Math.round(Number(member.groupNumber || 1))));

  try {
    const snap = await getDoc(ref);
    const payload: Record<string, unknown> = {
      displayName: safeName,
      avatarUrl: (member.avatarUrl || '').trim().slice(0, 500),
      xp: safeXp,
      level: safeLevel,
      groupNumber: safeGroup,
      updatedAt: serverTimestamp(),
    };
    if (member.lastOutcome) {
      payload.lastOutcome = member.lastOutcome;
    }
    if (typeof member.lastRank === 'number' && member.lastRank >= 1 && member.lastRank <= 100) {
      payload.lastRank = Math.round(member.lastRank);
    }

    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        userId: safeUid,
        courseId: safeCourseId,
        lastOutcome: member.lastOutcome || 'new',
        ...payload,
      });
    }
    await writeAuditLog(
      'upsert_batch_xp_member',
      'batchXpMember',
      `${safeCourseId}:${safeUid}`,
      `Updated ${safeName}: Group ${safeGroup}, Lvl ${safeLevel}, ${safeXp} XP`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function adminDeleteBatchXpMember(
  courseId: string,
  userId: string,
  displayName: string
): Promise<void> {
  const safeCourseId = sanitizeId(courseId, 'course');
  const safeUid = sanitizeId(userId, 'm');
  const path = `courses/${safeCourseId}/xpMembers/${safeUid}`;
  try {
    await deleteDoc(doc(db, 'courses', safeCourseId, 'xpMembers', safeUid));
    await writeAuditLog(
      'delete_batch_xp_member',
      'batchXpMember',
      `${safeCourseId}:${safeUid}`,
      `Removed ${displayName} from batch XP league`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function adminSettleBatchCohortCycle(
  courseId: string,
  groups: BatchCohortGroup[]
): Promise<{ promoted: number; stayed: number; demoted: number }> {
  const safeCourseId = sanitizeId(courseId, 'course');
  let promoted = 0;
  let stayed = 0;
  let demoted = 0;

  const flat = groups.flatMap(g =>
    g.members.map(m => ({ ...m, groupNumber: g.groupNumber }))
  );

  for (let i = 0; i < flat.length; i += 350) {
    const chunk = flat.slice(i, i + 350);
    const batch = writeBatch(db);
    chunk.forEach(m => {
      const outcome =
        m.zone === 'promote' ? 'promoted' : m.zone === 'demote' ? 'demoted' : 'stayed';
      if (outcome === 'promoted') promoted += 1;
      else if (outcome === 'demoted') demoted += 1;
      else stayed += 1;

      const ref = doc(db, 'courses', safeCourseId, 'xpMembers', sanitizeId(m.userId, 'm'));
      batch.update(ref, {
        level: Math.max(1, Math.min(500, m.projectedLevel)),
        groupNumber: Math.max(1, Math.min(1000, m.groupNumber)),
        lastOutcome: outcome,
        lastRank: Math.max(1, Math.min(100, m.rankInGroup)),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  }

  await writeAuditLog(
    'settle_batch_cohort',
    'batchXpConfig',
    safeCourseId,
    `Settled cohort cycle: ${promoted} promoted, ${stayed} stayed, ${demoted} demoted`
  );
  return { promoted, stayed, demoted };
}

export async function adminSeedBatchXpMembersFromUsers(
  courseId: string,
  users: User[],
  groupSize = 30
): Promise<number> {
  const safeCourseId = sanitizeId(courseId, 'course');
  if (users.length === 0) return 0;
  const sorted = [...users].sort((a, b) => (b.xp || 0) - (a.xp || 0));
  const safeSize = Math.max(5, Math.min(100, groupSize));

  let count = 0;
  for (let i = 0; i < sorted.length; i += 350) {
    const chunk = sorted.slice(i, i + 350);
    const batch = writeBatch(db);
    chunk.forEach((u, offsetIdx) => {
      const globalIdx = i + offsetIdx;
      const gn = Math.floor(globalIdx / safeSize) + 1;
      const ref = doc(db, 'courses', safeCourseId, 'xpMembers', sanitizeId(u.id, 'u'));
      batch.set(
        ref,
        {
          userId: sanitizeId(u.id, 'u'),
          courseId: safeCourseId,
          displayName: (u.name || 'Student').trim().slice(0, 80) || 'Student',
          avatarUrl: (u.avatarUrl || '').trim().slice(0, 500),
          xp: Math.max(0, Math.min(10000000, Math.round(Number(u.xp || 0)))),
          level: Math.max(1, Math.min(500, Math.round(Number(u.level || 1)))),
          groupNumber: gn,
          lastOutcome: 'new',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      count += 1;
    });
    await batch.commit();
  }

  await writeAuditLog(
    'sync_batch_xp_members',
    'batchXpConfig',
    safeCourseId,
    `Synced ${count} students into ${Math.ceil(count / safeSize)} cohort group(s)`
  );
  return count;
}

// ============================================================================
// OWNER-CREATED CUSTOM RBAC ROLES (/customRoles)
// ============================================================================

const VALID_ROLE_ACCENTS: RoleAccent[] = [
  'emerald',
  'indigo',
  'amber',
  'sky',
  'rose',
  'violet',
  'teal',
  'orange',
  'slate',
];

const VALID_ADMIN_TABS = new Set([
  'overview',
  'live_classes',
  'courses',
  'course_content',
  'tests',
  'pdf_import',
  'questions',
  'topics',
  'pyqs',
  'orders',
  'students',
  'schedules',
  'announcements',
  'banners',
  'blogs',
  'xp_levels',
  'access',
]);

export async function fetchCustomRoles(): Promise<CustomRoleDefinition[]> {
  const path = 'customRoles';
  try {
    const q = query(collection(db, 'customRoles'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => {
        const data = d.data();
        return {
          ...(data as Omit<CustomRoleDefinition, 'createdAt' | 'updatedAt'>),
          createdAt: formatTimestamp(data.createdAt),
          updatedAt: formatTimestamp(data.updatedAt),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    console.debug('fetchCustomRoles fallback:', error);
    return [];
  }
}

export async function adminSaveCustomRole(
  input: Omit<CustomRoleDefinition, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Must be signed in as owner/super admin.');
  const safeName = input.name.trim().slice(0, 80);
  if (safeName.length < 2) throw new Error('Role name must be at least 2 characters.');
  const safeShort = (input.shortLabel || safeName.slice(0, 12)).trim().slice(0, 24);
  const safeTabs = Array.from(
    new Set((input.allowedTabs || []).filter(t => VALID_ADMIN_TABS.has(t)))
  ).slice(0, 17);
  if (safeTabs.length === 0) throw new Error('Select at least one allowed admin section.');
  const safeAccent: RoleAccent = VALID_ROLE_ACCENTS.includes(input.accent) ? input.accent : 'violet';
  const id = existingId ? sanitizeId(existingId, 'role') : sanitizeId(`role-${safeName}`, 'role');
  const path = `customRoles/${id}`;

  const fields = {
    name: safeName,
    shortLabel: safeShort || 'Custom',
    description: (input.description || '').trim().slice(0, 300),
    accent: safeAccent,
    allowedTabs: safeTabs,
    requiresExamScope: Boolean(input.requiresExamScope),
    canEditContent: input.isReadOnly ? false : Boolean(input.canEditContent),
    canDeleteContent: input.isReadOnly ? false : Boolean(input.canDeleteContent),
    canManageOrders: input.isReadOnly ? false : Boolean(input.canManageOrders),
    canManageStudents: Boolean(input.canManageStudents),
    canManageXpLevels: input.isReadOnly ? false : Boolean(input.canManageXpLevels),
    canManageSchedules: input.isReadOnly ? false : Boolean(input.canManageSchedules),
    canManageAnnouncements: input.isReadOnly ? false : Boolean(input.canManageAnnouncements),
    canHostLive: input.isReadOnly ? false : Boolean(input.canHostLive),
    canEndLiveClasses: input.isReadOnly ? false : Boolean(input.canEndLiveClasses),
    canManageTeachers: input.isReadOnly ? false : Boolean(input.canManageTeachers),
    canManageBlogs: input.isReadOnly ? false : Boolean(input.canManageBlogs),
    canManageBanners: input.isReadOnly ? false : Boolean(input.canManageBanners),
    isReadOnly: Boolean(input.isReadOnly),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, 'customRoles', id), fields);
      await writeAuditLog('update_custom_role', 'customRole', id, `Updated custom role "${safeName}"`);
    } else {
      await setDoc(doc(db, 'customRoles', id), {
        id,
        ...fields,
        createdBy: uid.slice(0, 128),
        createdAt: serverTimestamp(),
      });
      await writeAuditLog('create_custom_role', 'customRole', id, `Created custom role "${safeName}"`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminDeleteCustomRole(roleId: string, name: string): Promise<void> {
  const safeId = sanitizeId(roleId, 'role');
  const path = `customRoles/${safeId}`;
  try {
    await deleteDoc(doc(db, 'customRoles', safeId));
    await writeAuditLog('delete_custom_role', 'customRole', safeId, `Deleted custom role "${name}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// ADMIN-MANAGED TEST SUBJECTS (/testSubjects)
// ============================================================================

export function toSubjectSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'general';
}

export async function fetchActiveTestSubjects(maxRows = 120): Promise<ManagedSubject[]> {
  try {
    const q = query(collection(db, 'testSubjects'), where('isActive', '==', true), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => {
        const data = d.data();
        return {
          ...(data as Omit<ManagedSubject, 'updatedAt'>),
          updatedAt: formatTimestamp(data.updatedAt),
        };
      })
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name));
  } catch (error) {
    console.debug('fetchActiveTestSubjects fallback:', error);
    return [];
  }
}

export async function adminFetchAllTestSubjects(maxRows = 120): Promise<ManagedSubject[]> {
  const path = 'testSubjects';
  try {
    const q = query(collection(db, 'testSubjects'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => {
        const data = d.data();
        return {
          ...(data as Omit<ManagedSubject, 'updatedAt'>),
          updatedAt: formatTimestamp(data.updatedAt),
        };
      })
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function adminSaveTestSubject(
  input: Omit<ManagedSubject, 'id' | 'slug' | 'updatedAt'> & { slug?: string },
  existingId?: string
): Promise<string> {
  const safeName = input.name.trim().slice(0, 60);
  if (!safeName) throw new Error('Subject name is required.');
  const slug = toSubjectSlug(input.slug || safeName);
  const examId = input.examId || 'all';
  const id = existingId
    ? sanitizeId(existingId, 'subj')
    : sanitizeId(examId === 'all' ? `subj-${slug}` : `subj-${examId}-${slug}`, 'subj');
  const path = `testSubjects/${id}`;
  const payload = {
    id,
    name: safeName,
    slug,
    examId,
    icon: (input.icon || '📘').trim().slice(0, 16),
    order: Math.max(0, Math.min(500, Math.round(Number(input.order) || 1))),
    isActive: input.isActive !== false,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'testSubjects', id), payload, { merge: true });
    await writeAuditLog(
      existingId ? 'update_test_subject' : 'create_test_subject',
      'testSubject',
      id,
      `${existingId ? 'Updated' : 'Added'} test subject "${safeName}" (${examId})`
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminDeleteTestSubject(id: string, name: string): Promise<void> {
  const safeId = sanitizeId(id, 'subj');
  const path = `testSubjects/${safeId}`;
  try {
    await deleteDoc(doc(db, 'testSubjects', safeId));
    await writeAuditLog('delete_test_subject', 'testSubject', safeId, `Deleted test subject "${name}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminSeedDefaultTestSubjects(): Promise<number> {
  const defaults: Array<{ name: string; slug: string; icon: string; order: number }> = [
    { name: 'Physics', slug: 'physics', icon: '⚛️', order: 1 },
    { name: 'Chemistry', slug: 'chemistry', icon: '🧪', order: 2 },
    { name: 'Mathematics', slug: 'mathematics', icon: '📐', order: 3 },
    { name: 'Biology', slug: 'biology', icon: '🧬', order: 4 },
    { name: 'English', slug: 'english', icon: '📖', order: 5 },
    { name: 'Reasoning', slug: 'reasoning', icon: '🧩', order: 6 },
    { name: 'General Awareness', slug: 'general-awareness', icon: '🌍', order: 7 },
  ];
  const batch = writeBatch(db);
  defaults.forEach(item => {
    const id = `subj-${item.slug}`;
    batch.set(doc(db, 'testSubjects', id), {
      id,
      name: item.name,
      slug: item.slug,
      examId: 'all',
      icon: item.icon,
      order: item.order,
      isActive: true,
      updatedAt: serverTimestamp(),
    });
  });
  await batch.commit();
  await writeAuditLog('seed_test_subjects', 'testSubject', 'defaults', `Loaded ${defaults.length} default test subjects`);
  return defaults.length;
}

// ============================================================================
// PREVIOUS YEAR QUESTIONS (PYQ BANK: /pyqs)
// ============================================================================

export async function fetchActivePyqs(examId?: ExamType, maxRows = 300): Promise<PyqQuestion[]> {
  try {
    const q = examId
      ? query(
          collection(db, 'pyqs'),
          where('isActive', '==', true),
          where('examId', '==', examId),
          limit(maxRows)
        )
      : query(collection(db, 'pyqs'), where('isActive', '==', true), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => {
        const data = d.data();
        return {
          ...(data as Omit<PyqQuestion, 'createdAt' | 'updatedAt'>),
          createdAt: formatTimestamp(data.createdAt),
          updatedAt: formatTimestamp(data.updatedAt),
        };
      })
      .sort((a, b) => b.year - a.year || a.subject.localeCompare(b.subject) || a.chapter.localeCompare(b.chapter));
  } catch (error) {
    console.debug('fetchActivePyqs fallback:', error);
    return [];
  }
}

export async function adminFetchAllPyqs(examScope?: ExamType[], maxRows = 400): Promise<PyqQuestion[]> {
  const path = 'pyqs';
  try {
    const q =
      examScope && examScope.length > 0
        ? query(collection(db, 'pyqs'), where('examId', 'in', examScope.slice(0, 7)), limit(maxRows))
        : query(collection(db, 'pyqs'), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => {
        const data = d.data();
        return {
          ...(data as Omit<PyqQuestion, 'createdAt' | 'updatedAt'>),
          createdAt: formatTimestamp(data.createdAt),
          updatedAt: formatTimestamp(data.updatedAt),
        };
      })
      .sort((a, b) => b.year - a.year || a.subject.localeCompare(b.subject) || a.chapter.localeCompare(b.chapter));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

function sanitizePyqPayload(
  input: Omit<PyqQuestion, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  id: string,
  uid: string
) {
  const questionType = input.questionType === 'numerical' ? 'numerical' : 'single';
  const cleanOptions =
    questionType === 'single'
      ? (input.options || [])
          .filter(o => o && o.id && o.text && o.text.trim())
          .slice(0, 6)
          .map((o, idx) => ({
            id: String(o.id || String.fromCharCode(97 + idx)).trim().slice(0, 16),
            text: String(o.text).trim().slice(0, 500),
          }))
      : [];
  const rawYear = Math.round(Number(input.year) || new Date().getFullYear());
  const safeYear = Math.max(1990, Math.min(2035, rawYear));
  const rawVideo = (input.videoSolutionUrl || '').trim().slice(0, 500);
  const safeVideo =
    /^video:\/\/[a-zA-Z0-9_-]{4,128}$/.test(rawVideo) || isSafeHttpUrl(rawVideo)
      ? rawVideo
      : '';
  const safeSetKind: 'pyq' | 'dpp' = input.setKind === 'dpp' ? 'dpp' : 'pyq';
  const safeClassLevel = (input.classLevel || 'All').trim().slice(0, 40) || 'All';
  const safeQuestionCode = (input.questionCode || '').trim().toUpperCase().slice(0, 40);
  const rawOrder = Number(input.questionOrder);
  const safeOrder =
    Number.isFinite(rawOrder) && rawOrder >= 1
      ? Math.min(99999, Math.round(rawOrder))
      : undefined;
  return {
    id,
    ...(safeQuestionCode ? { questionCode: safeQuestionCode } : {}),
    setKind: safeSetKind,
    classLevel: safeClassLevel,
    ...(safeOrder ? { questionOrder: safeOrder } : {}),
    examId: input.examId,
    subject: (input.subject || 'General').trim().slice(0, 60) || 'General',
    chapter: (input.chapter || 'General').trim().slice(0, 120) || 'General',
    year: safeYear,
    shift: (input.shift || '').trim().slice(0, 60),
    questionText: (input.questionText || '').trim().slice(0, 2000),
    questionType,
    options: cleanOptions,
    correctAnswerText: (input.correctAnswerText || '').trim().slice(0, 200),
    explanation: (input.explanation || '').trim().slice(0, 2000),
    imageUrl: sanitizeQuestionImageUrl(input.imageUrl),
    videoSolutionUrl: safeVideo,
    difficulty: (['Easy', 'Moderate', 'Hard'].includes(input.difficulty) ? input.difficulty : 'Moderate') as 'Easy' | 'Moderate' | 'Hard',
    isActive: input.isActive !== false,
    createdBy: uid.slice(0, 128),
  };
}

export async function adminSavePyq(
  input: Omit<PyqQuestion, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
  existingPool?: Pick<PyqQuestion, 'examId' | 'subject' | 'classLevel' | 'questionCode' | 'questionOrder'>[]
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Must be signed in as admin.');
  const id = existingId ? sanitizeId(existingId, 'pyq') : generateSafeId('pyq');
  const path = `pyqs/${id}`;
  let prepared = input;
  if (!input.questionCode && !existingId) {
    const pool = existingPool || (await adminFetchAllPyqs([input.examId], 400).catch(() => []));
    const next = computeNextQuestionCode(input.examId, input.subject, input.classLevel || 'All', pool);
    prepared = { ...input, questionCode: next.questionCode, questionOrder: next.questionOrder };
  }
  const clean = sanitizePyqPayload(prepared, id, uid);
  if (clean.questionText.length < 2) throw new Error('Question text must be at least 2 characters.');
  if (!clean.correctAnswerText) throw new Error('Correct answer is required.');

  try {
    if (existingId) {
      const { id: _id, createdBy: _cb, ...updateFields } = clean;
      await updateDoc(doc(db, 'pyqs', id), {
        ...updateFields,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog('update_pyq', 'pyq', id, `Updated ${clean.setKind.toUpperCase()} (${clean.questionCode || clean.examId} · ${clean.subject})`);
    } else {
      await setDoc(doc(db, 'pyqs', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog('create_pyq', 'pyq', id, `Added ${clean.setKind.toUpperCase()} (${clean.questionCode || clean.examId} · ${clean.subject})`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminBulkUploadPyqs(
  items: Array<Omit<PyqQuestion, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>>,
  existingPool?: Pick<PyqQuestion, 'examId' | 'subject' | 'classLevel' | 'questionCode' | 'questionOrder'>[]
): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Must be signed in as admin.');
  const valid = items.filter(it => (it.questionText || '').trim().length >= 2 && (it.correctAnswerText || '').trim().length >= 1);
  if (valid.length === 0) throw new Error('No valid PYQ/DPP rows found to upload.');

  const tracker: Pick<PyqQuestion, 'examId' | 'subject' | 'classLevel' | 'questionCode' | 'questionOrder'>[] = [
    ...(existingPool || (await adminFetchAllPyqs(undefined, 500).catch(() => []))),
  ];

  const enriched = valid.map(it => {
    const classLevel = (it.classLevel || 'All').trim() || 'All';
    if (it.questionCode && it.questionCode.trim()) {
      const code = it.questionCode.trim().toUpperCase().slice(0, 40);
      tracker.push({
        examId: it.examId,
        subject: it.subject,
        classLevel,
        questionCode: code,
        questionOrder: it.questionOrder,
      });
      return { ...it, classLevel, questionCode: code };
    }
    const next = computeNextQuestionCode(it.examId, it.subject, classLevel, tracker);
    tracker.push({
      examId: it.examId,
      subject: it.subject,
      classLevel,
      questionCode: next.questionCode,
      questionOrder: next.questionOrder,
    });
    return {
      ...it,
      classLevel,
      questionCode: next.questionCode,
      questionOrder: next.questionOrder,
    };
  });

  let count = 0;
  for (let i = 0; i < enriched.length; i += 250) {
    const chunk = enriched.slice(i, i + 250);
    const batch = writeBatch(db);
    chunk.forEach((it, offset) => {
      const id = generateSafeId(`pyq${i + offset}`);
      const clean = sanitizePyqPayload(it, id, uid);
      batch.set(doc(db, 'pyqs', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    });
    await batch.commit();
  }
  await writeAuditLog('bulk_upload_pyq', 'pyq', 'bulk', `Bulk uploaded ${count} PYQ/DPP questions`);
  return count;
}

export async function adminDeletePyq(pyqId: string, label = pyqId): Promise<void> {
  const safeId = sanitizeId(pyqId, 'pyq');
  const path = `pyqs/${safeId}`;
  try {
    await deleteDoc(doc(db, 'pyqs', safeId));
    await writeAuditLog('delete_pyq', 'pyq', safeId, `Deleted PYQ "${label.slice(0, 60)}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// APP CONFIG: STUDENT TEST SECTION TABS (/appConfig/testTabs)
// ============================================================================

export async function fetchTestTabsConfig(): Promise<TestTabsConfig> {
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'testTabs'));
    if (!snap.exists()) {
      return { ...DEFAULT_TEST_TABS_CONFIG };
    }
    const data = snap.data();
    return {
      ...DEFAULT_TEST_TABS_CONFIG,
      id: 'testTabs',
      fullLabel: typeof data.fullLabel === 'string' && data.fullLabel.trim().length >= 2 ? data.fullLabel.trim().slice(0, 40) : DEFAULT_TEST_TABS_CONFIG.fullLabel,
      fullEnabled: typeof data.fullEnabled === 'boolean' ? data.fullEnabled : DEFAULT_TEST_TABS_CONFIG.fullEnabled,
      fullOrder: typeof data.fullOrder === 'number' ? data.fullOrder : DEFAULT_TEST_TABS_CONFIG.fullOrder,
      partLabel: typeof data.partLabel === 'string' && data.partLabel.trim().length >= 2 ? data.partLabel.trim().slice(0, 40) : DEFAULT_TEST_TABS_CONFIG.partLabel,
      partEnabled: typeof data.partEnabled === 'boolean' ? data.partEnabled : DEFAULT_TEST_TABS_CONFIG.partEnabled,
      partOrder: typeof data.partOrder === 'number' ? data.partOrder : DEFAULT_TEST_TABS_CONFIG.partOrder,
      subjectLabel: typeof data.subjectLabel === 'string' && data.subjectLabel.trim().length >= 2 ? data.subjectLabel.trim().slice(0, 40) : DEFAULT_TEST_TABS_CONFIG.subjectLabel,
      subjectEnabled: typeof data.subjectEnabled === 'boolean' ? data.subjectEnabled : DEFAULT_TEST_TABS_CONFIG.subjectEnabled,
      subjectOrder: typeof data.subjectOrder === 'number' ? data.subjectOrder : DEFAULT_TEST_TABS_CONFIG.subjectOrder,
      chapterLabel: typeof data.chapterLabel === 'string' && data.chapterLabel.trim().length >= 2 ? data.chapterLabel.trim().slice(0, 40) : DEFAULT_TEST_TABS_CONFIG.chapterLabel,
      chapterEnabled: typeof data.chapterEnabled === 'boolean' ? data.chapterEnabled : DEFAULT_TEST_TABS_CONFIG.chapterEnabled,
      chapterOrder: typeof data.chapterOrder === 'number' ? data.chapterOrder : DEFAULT_TEST_TABS_CONFIG.chapterOrder,
      updatedAt: formatTimestamp(data.updatedAt),
    };
  } catch (error) {
    console.debug('fetchTestTabsConfig fallback:', error);
    return { ...DEFAULT_TEST_TABS_CONFIG };
  }
}

export async function adminSaveTestTabsConfig(
  input: Omit<TestTabsConfig, 'updatedAt'>
): Promise<void> {
  const path = 'appConfig/testTabs';
  const clampOrder = (n: number, fallback: number) =>
    Math.max(1, Math.min(4, Math.round(Number(n) || fallback)));
  const cleanLabel = (val: string, fallback: string) => {
    const trimmed = (val || '').trim().slice(0, 40);
    if (trimmed.length < 2) return fallback;
    return trimmed;
  };
  const payload = {
    id: 'testTabs',
    fullLabel: cleanLabel(input.fullLabel, DEFAULT_TEST_TABS_CONFIG.fullLabel),
    fullEnabled: Boolean(input.fullEnabled),
    fullOrder: clampOrder(input.fullOrder, 1),
    partLabel: cleanLabel(input.partLabel, DEFAULT_TEST_TABS_CONFIG.partLabel),
    partEnabled: Boolean(input.partEnabled),
    partOrder: clampOrder(input.partOrder, 2),
    subjectLabel: cleanLabel(input.subjectLabel, DEFAULT_TEST_TABS_CONFIG.subjectLabel),
    subjectEnabled: Boolean(input.subjectEnabled),
    subjectOrder: clampOrder(input.subjectOrder, 3),
    chapterLabel: cleanLabel(input.chapterLabel, DEFAULT_TEST_TABS_CONFIG.chapterLabel),
    chapterEnabled: Boolean(input.chapterEnabled),
    chapterOrder: clampOrder(input.chapterOrder, 4),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'appConfig', 'testTabs'), payload);
    await writeAuditLog('update_test_tabs', 'appConfig', 'testTabs', 'Updated Test section tab labels, visibility, and order');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}




