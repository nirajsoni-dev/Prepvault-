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
  BatchNotice,
  CourseChapter,
  CourseEnrollment,
  CourseItem,
  EnrollmentOrder,
  StudentNotice,
  ExamType,
  LiveLectureMessage,
  LiveLecturePoll,
  LiveLecturePollOption,
  LiveLecturePollVote,
  LiveLectureStatus,
  ManagedCourse,
  ManagedExamSchedule,
  ManagedQuestion,
  ManagedTest,
  ManagedTopic,
  SubjectType,
  TestResult,
  User,
} from '../types';
import { SAMPLE_TESTS, TOPICS_DATA } from '../data/mockData';
import { EXAM_SCHEDULES } from '../data/examSchedules';
import { toCourseSubjectId } from '../utils/courseMeta';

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
 * Checks whether the currently signed-in Firebase Auth user is an authorized admin.
 */
export async function checkIsAdmin(uid: string): Promise<{ isAdmin: boolean; role: AdminRole | null }> {
  if (isCurrentUserBootstrappedAdmin()) {
    return { isAdmin: true, role: 'super_admin' };
  }
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !uid || !ID_PATTERN.test(uid)) {
    return { isAdmin: false, role: null };
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    if (snap.exists()) {
      const data = snap.data() as AdminUser;
      return { isAdmin: true, role: data.role || 'admin' };
    }
    return { isAdmin: false, role: null };
  } catch (error) {
    console.debug('Admin check returned false:', error);
    return { isAdmin: false, role: null };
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
  updates: Partial<Pick<User, 'name' | 'selectedExam' | 'classGrade' | 'streakDays' | 'xp' | 'level' | 'rankTitle' | 'streakFreezes'>>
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

export async function adminFetchAllTests(maxRows = 100): Promise<ManagedTest[]> {
  const path = 'tests';
  try {
    const q = query(collection(db, 'tests'), limit(maxRows));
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
      payload.subject = input.subject.slice(0, 40);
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
    if (updates.subject !== undefined) payload.subject = updates.subject.slice(0, 40);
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

export async function adminFetchAllCourses(maxRows = 100): Promise<ManagedCourse[]> {
  const path = 'courses';
  try {
    const q = query(collection(db, 'courses'), limit(maxRows));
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

    const validExams: ExamType[] = ['jee-main', 'jee-advanced', 'neet', 'cuet', 'ssc', 'banking', 'other'];
    const rawExamIds = Array.isArray(input.examIds) && input.examIds.length > 0
      ? input.examIds
      : [input.examId];
    const safeExamIds = Array.from(
      new Set(rawExamIds.filter((ex): ex is ExamType => validExams.includes(ex)))
    ).slice(0, 7);
    const primaryExamId: ExamType = safeExamIds[0] || input.examId || 'jee-main';
    const finalExamIds: ExamType[] = safeExamIds.length > 0 ? safeExamIds : [primaryExamId];

    const courseFields: Record<string, unknown> = {
      title: input.title.trim().slice(0, 140),
      description: (input.description || '').trim().slice(0, 600),
      courseType: input.courseType,
      examId: primaryExamId,
      examIds: finalExamIds,
      price,
      originalPrice,
      isFree: Boolean(input.isFree),
      durationLabel: (input.durationLabel || '').trim().slice(0, 60),
      batchTag,
      teacherSubtitle,
      upiId,
      couponCode,
      couponDiscountPercent,
      enrollmentsEnabled,
      highlights: safeHighlights,
      isPublished: Boolean(input.isPublished),
      updatedAt: serverTimestamp(),
    };

    if (Array.isArray(input.subjects)) {
      courseFields.subjects = Array.from(
        new Set(input.subjects.map(s => toCourseSubjectId(s)).filter(Boolean))
      ).slice(0, 20);
    }

    if (existingId) {
      await updateDoc(doc(db, 'courses', id), courseFields);
      await writeAuditLog('update_course', 'course', id, `Updated course "${courseFields.title}"`);
    } else {
      await setDoc(doc(db, 'courses', id), {
        id,
        ...courseFields,
        createdBy: uid.slice(0, 128),
        createdAt: serverTimestamp(),
      });
      await writeAuditLog('create_course', 'course', id, `Created course "${courseFields.title}" (${finalExamIds.join(', ')})`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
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
  maxRows = 300
): Unsubscribe {
  if (!courseId || !ID_PATTERN.test(courseId)) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'courses', courseId, 'items'),
    where('isPublished', '==', true),
    limit(maxRows)
  );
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

export async function adminFetchAllTopics(maxRows = 150): Promise<ManagedTopic[]> {
  const path = 'topics';
  try {
    const q = query(collection(db, 'topics'), limit(maxRows));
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

export async function adminFetchExamSchedules(): Promise<ManagedExamSchedule[]> {
  const path = 'examSchedules';
  try {
    const q = query(collection(db, 'examSchedules'), limit(20));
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

export async function adminFetchAnnouncements(maxRows = 50): Promise<Announcement[]> {
  const path = 'announcements';
  try {
    const q = query(collection(db, 'announcements'), limit(maxRows));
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
    const q = query(collection(db, 'admins'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        ...(data as Omit<AdminUser, 'createdAt'>),
        createdAt: formatTimestamp(data.createdAt),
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
}): Promise<void> {
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) throw new Error('Must be signed in as admin.');
  const safeUid = input.uid.trim();
  if (!ID_PATTERN.test(safeUid)) {
    throw new Error('Admin UID can only contain letters, numbers, hyphens, and underscores.');
  }
  const path = `admins/${safeUid}`;
  try {
    await setDoc(doc(db, 'admins', safeUid), {
      uid: safeUid,
      email: input.email.trim().slice(0, 150),
      name: input.name.trim().slice(0, 100),
      role: input.role,
      addedBy: actorUid.slice(0, 128),
      createdAt: serverTimestamp(),
    });
    await writeAuditLog('grant_admin', 'admin', safeUid, `Granted ${input.role} role to ${input.email}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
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
  const keys = Object.keys(EXAM_SCHEDULES) as ExamType[];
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
