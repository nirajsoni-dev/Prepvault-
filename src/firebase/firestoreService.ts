import { 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  updateDoc,
  deleteDoc,
  collection, 
  query,
  limit,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth, OperationType, handleFirestoreError } from './config';
import { User, TestResult, DailyChallenge, CourseEnrollment, WeeklyTask, StudentNotice } from '../types';

/**
 * Persist or update user profile document in /users/{userId}
 */
export async function syncUserProfileToFirestore(user: User): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== user.id) return;
  const path = `users/${user.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: user.id,
      name: (user.name || 'Student').slice(0, 100),
      email: (user.email || '').slice(0, 150),
      selectedExam: user.selectedExam,
      classGrade: user.classGrade || 'Class 12',
      streakDays: user.streakDays ?? 0,
      testsAttempted: user.testsAttempted ?? 0,
      averageScore: user.averageScore ?? 0,
      accuracy: user.accuracy ?? 0,
      joinedDate: user.joinedDate || new Date().toISOString(),
      xp: user.xp ?? 0,
      level: user.level ?? 1,
      rankTitle: user.rankTitle || 'Aspirant',
      streakFreezes: user.streakFreezes ?? 0,
      claimedDailyChest: user.claimedDailyChest ?? false,
      updatedAt: new Date().toISOString(),
    };
    if (user.phoneNumber) {
      payload.phoneNumber = user.phoneNumber.trim().slice(0, 20);
    }
    if (user.username) {
      payload.username = user.username.trim().toLowerCase().slice(0, 32);
    }
    if (user.authProvider) {
      payload.authProvider = user.authProvider;
    }
    if (user.adminUserCode) {
      payload.adminUserCode = user.adminUserCode.trim().toUpperCase().slice(0, 32);
    }
    if (typeof user.registrationCompleted === 'boolean') {
      payload.registrationCompleted = user.registrationCompleted;
    }
    await setDoc(doc(db, 'users', user.id), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Fetch user profile document from /users/{userId}
 */
export async function fetchUserProfileFromFirestore(userId: string): Promise<User | null> {
  const path = `users/${userId}`;
  try {
    const snapshot = await getDoc(doc(db, 'users', userId));
    if (!snapshot.exists()) {
      return null;
    }
    return snapshot.data() as User;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

/**
 * Save completed test result to /users/{userId}/testResults/{resultId}
 */
export async function saveTestResultToFirestore(userId: string, result: TestResult): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const resultId = result.attemptId || `res_${Date.now()}`;
  const path = `users/${userId}/testResults/${resultId}`;

  try {
    const payload = {
      attemptId: resultId,
      userId,
      testId: result.testId,
      testTitle: (result.testTitle || '').slice(0, 200),
      examId: result.examId,
      score: result.score,
      maxMarks: result.maxMarks,
      percentage: result.percentage,
      accuracy: result.accuracy,
      correctCount: result.correctCount,
      incorrectCount: result.incorrectCount,
      unattemptedCount: result.unattemptedCount,
      markedReviewCount: result.markedReviewCount || 0,
      timeTakenSeconds: result.timeTakenSeconds,
      totalTimeSeconds: result.totalTimeSeconds,
      completedAt: result.completedAt || new Date().toISOString(),
    };
    await setDoc(doc(db, 'users', userId, 'testResults', resultId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Fetch all test results for the user from /users/{userId}/testResults
 */
export async function fetchTestResultsFromFirestore(userId: string): Promise<TestResult[]> {
  const path = `users/${userId}/testResults`;
  try {
    const querySnapshot = await getDocs(collection(db, 'users', userId, 'testResults'));
    const results: TestResult[] = [];
    querySnapshot.forEach(docSnap => {
      results.push(docSnap.data() as TestResult);
    });
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

/**
 * Save daily challenges progress to /users/{userId}/dailyChallenges/current
 */
export async function saveDailyChallengesToFirestore(userId: string, challenges: DailyChallenge[]): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const path = `users/${userId}/dailyChallenges/current`;
  try {
    const payload = {
      userId,
      challengesJson: JSON.stringify(challenges).slice(0, 9999),
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'users', userId, 'dailyChallenges', 'current'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Fetch daily challenges progress from /users/{userId}/dailyChallenges/current
 */
export async function fetchDailyChallengesFromFirestore(userId: string): Promise<DailyChallenge[] | null> {
  const path = `users/${userId}/dailyChallenges/current`;
  try {
    const docSnap = await getDoc(doc(db, 'users', userId, 'dailyChallenges', 'current'));
    if (!docSnap.exists()) return null;
    const data = docSnap.data();
    if (data?.challengesJson) {
      return JSON.parse(data.challengesJson) as DailyChallenge[];
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

/**
 * Save a student course/test-series enrollment to /users/{userId}/enrollments/{courseId}
 */
export async function enrollCourseInFirestore(
  userId: string,
  enrollment: CourseEnrollment
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const path = `users/${userId}/enrollments/${enrollment.courseId}`;
  try {
    const payload: Record<string, unknown> = {
      courseId: enrollment.courseId,
      userId,
      courseTitle: enrollment.courseTitle.trim().slice(0, 160),
      examId: enrollment.examId,
      pricePaid: Math.max(0, Math.min(500000, Math.round(Number(enrollment.pricePaid) || 0))),
      originalPrice: Math.max(0, Math.min(500000, Math.round(Number(enrollment.originalPrice ?? enrollment.pricePaid) || 0))),
      discountApplied: Math.max(0, Math.min(500000, Math.round(Number(enrollment.discountApplied) || 0))),
      status: enrollment.status || 'active',
      paymentMethod: enrollment.paymentMethod,
      enrolledAt: enrollment.enrolledAt || new Date().toISOString(),
    };
    if (enrollment.couponCode) {
      payload.couponCode = enrollment.couponCode.trim().toUpperCase().slice(0, 32);
    }
    if (enrollment.paymentId) {
      payload.paymentId = enrollment.paymentId.trim().slice(0, 120);
    }
    if (enrollment.gatewayOrderId) {
      payload.gatewayOrderId = enrollment.gatewayOrderId.trim().slice(0, 120);
    }
    if (enrollment.utrNumber) {
      payload.utrNumber = enrollment.utrNumber.trim().slice(0, 64);
    }
    await setDoc(doc(db, 'users', userId, 'enrollments', enrollment.courseId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Fetch student enrollments from /users/{userId}/enrollments (bounded)
 */
export async function fetchEnrollmentsFromFirestore(userId: string): Promise<CourseEnrollment[]> {
  const path = `users/${userId}/enrollments`;
  try {
    const q = query(collection(db, 'users', userId, 'enrollments'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map(d => d.data() as CourseEnrollment);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

/**
 * Create a weekly task in /users/{userId}/weeklyTasks/{taskId}
 */
export async function saveWeeklyTaskToFirestore(userId: string, task: WeeklyTask): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const path = `users/${userId}/weeklyTasks/${task.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: task.id,
      userId,
      title: task.title.trim().slice(0, 140),
      dateStr: task.dateStr.slice(0, 12),
      isCompleted: Boolean(task.isCompleted),
      reminded: Boolean(task.reminded),
      createdAt: task.createdAt || new Date().toISOString(),
    };
    if (task.reminderTime) {
      payload.reminderTime = task.reminderTime.trim().slice(0, 10);
    }
    await setDoc(doc(db, 'users', userId, 'weeklyTasks', task.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Update a weekly task's completion or reminder state
 */
export async function updateWeeklyTaskInFirestore(
  userId: string,
  taskId: string,
  updates: Partial<Pick<WeeklyTask, 'title' | 'dateStr' | 'reminderTime' | 'isCompleted' | 'reminded'>>
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const path = `users/${userId}/weeklyTasks/${taskId}`;
  try {
    const payload: Record<string, unknown> = {};
    if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 140);
    if (updates.dateStr !== undefined) payload.dateStr = updates.dateStr.slice(0, 12);
    if (updates.reminderTime !== undefined) payload.reminderTime = updates.reminderTime.trim().slice(0, 10);
    if (updates.isCompleted !== undefined) payload.isCompleted = Boolean(updates.isCompleted);
    if (updates.reminded !== undefined) payload.reminded = Boolean(updates.reminded);
    await updateDoc(doc(db, 'users', userId, 'weeklyTasks', taskId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Delete a weekly task from /users/{userId}/weeklyTasks/{taskId}
 */
export async function deleteWeeklyTaskFromFirestore(userId: string, taskId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const path = `users/${userId}/weeklyTasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'weeklyTasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Fetch student weekly tasks from /users/{userId}/weeklyTasks (bounded)
 */
export async function fetchWeeklyTasksFromFirestore(userId: string): Promise<WeeklyTask[]> {
  const path = `users/${userId}/weeklyTasks`;
  try {
    const q = query(collection(db, 'users', userId, 'weeklyTasks'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map(d => d.data() as WeeklyTask);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

/**
 * Check whether a lowercase username handle is still available (stores zero PII).
 */
export async function checkUsernameAvailable(username: string): Promise<boolean> {
  const normalized = username.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(normalized)) return false;
  try {
    const snap = await getDoc(doc(db, 'usernames', normalized));
    return !snap.exists();
  } catch {
    return true;
  }
}

/**
 * Reserve a unique lowercase username handle inside /usernames/{username}.
 * Stores only username, userId, and createdAt (no email or phone PII).
 */
export async function reserveUsernameHandle(username: string, userId: string): Promise<void> {
  const normalized = username.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(normalized)) {
    throw new Error('Username must be 3–32 characters using letters, numbers, _, ., or -.');
  }
  const path = `usernames/${normalized}`;
  try {
    await setDoc(doc(db, 'usernames', normalized), {
      username: normalized,
      userId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Fetch private direct notices sent specifically to this student (/users/{userId}/notices).
 */
export async function fetchStudentNoticesFromFirestore(userId: string): Promise<StudentNotice[]> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return [];
  const path = `users/${userId}/notices`;
  try {
    const q = query(
      collection(db, 'users', userId, 'notices'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map(d => {
        const data = d.data();
        const createdRaw = data.createdAt;
        const createdAt =
          createdRaw && typeof createdRaw.toDate === 'function'
            ? createdRaw.toDate().toISOString()
            : typeof createdRaw === 'string'
              ? createdRaw
              : new Date().toISOString();
        return {
          id: String(data.id || d.id),
          userId: String(data.userId || userId),
          title: String(data.title || ''),
          message: String(data.message || ''),
          priority: (data.priority === 'urgent' || data.priority === 'important' ? data.priority : 'info') as StudentNotice['priority'],
          isRead: Boolean(data.isRead),
          isActive: data.isActive !== false,
          createdBy: String(data.createdBy || ''),
          createdAt,
        };
      })
      .filter(n => n.isActive);
  } catch (error) {
    console.debug('fetchStudentNoticesFromFirestore error:', error);
    return [];
  }
}

/**
 * Mark a personal notice as read by its recipient.
 */
export async function markStudentNoticeRead(userId: string, noticeId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const path = `users/${userId}/notices/${noticeId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'notices', noticeId), {
      isRead: true,
    });
  } catch (error) {
    console.debug('markStudentNoticeRead error:', error);
  }
}
