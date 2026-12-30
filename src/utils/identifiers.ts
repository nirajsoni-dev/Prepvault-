import { BuiltinExamType, ExamType, ManagedCourse, PyqQuestion } from '../types';

export const BATCH_CLASS_OPTIONS = [
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'Dropper',
  'Graduate',
  'Foundation',
  'All',
] as const;

export type BatchClassLevel = (typeof BATCH_CLASS_OPTIONS)[number];

export const STUDENT_CLASS_OPTIONS = [
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'Dropper / Target',
  'Graduate',
] as const;

const EXAM_CODE_MAP: Record<BuiltinExamType, string> = {
  'jee-main': 'JEEM',
  'jee-advanced': 'JEEA',
  neet: 'NEET',
  cuet: 'CUET',
  ssc: 'SSC',
  banking: 'BANK',
  other: 'GEN',
};

const CLASS_CODE_MAP: Record<string, string> = {
  'class 9': '09',
  '9': '09',
  'class 10': '10',
  '10': '10',
  'class 11': '11',
  '11': '11',
  'class 12': '12',
  '12': '12',
  dropper: 'DR',
  'dropper / target': 'DR',
  target: 'DR',
  graduate: 'GR',
  foundation: 'FD',
  all: 'ALL',
};

const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomToken(length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  }
  return out;
}

/** Generates a collision-resistant internal unique Admin User ID, e.g. PVU-26-7K4M2 */
export function generateAdminUserCode(): string {
  const yy = String(new Date().getFullYear()).slice(-2);
  return `PVU-${yy}-${randomToken(5)}`;
}

/** Generates a unique Teacher or Staff ID, e.g. PVT-26-4H8K or PVS-26-9M2P */
export function generateStaffCode(category: 'teacher' | 'staff'): string {
  const prefix = category === 'teacher' ? 'PVT' : 'PVS';
  const yy = String(new Date().getFullYear()).slice(-2);
  return `${prefix}-${yy}-${randomToken(4)}`;
}

export function getExamCodePrefix(examId: ExamType): string {
  if (examId in EXAM_CODE_MAP) return EXAM_CODE_MAP[examId as BuiltinExamType];
  const cleaned = String(examId || '')
    .replace(/^exm[_-]/i, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6);
  return cleaned || 'GEN';
}

export function getClassCodePrefix(classLevel?: string): string {
  const key = (classLevel || 'All').trim().toLowerCase();
  if (CLASS_CODE_MAP[key]) return CLASS_CODE_MAP[key];
  const cleaned = key.replace(/[^a-z0-9]/g, '').toUpperCase().slice(0, 4);
  return cleaned || 'ALL';
}

export function buildBatchCode(examId: ExamType, classLevel: string | undefined, orderNumber: number): string {
  const examCode = getExamCodePrefix(examId);
  const classCode = getClassCodePrefix(classLevel);
  const safeOrder = Math.max(1, Math.min(99999, Math.round(Number(orderNumber) || 1)));
  return `${examCode}-${classCode}-${String(safeOrder).padStart(3, '0')}`;
}

/** Computes the next strictly unique batch order & code for EXAM + CLASS */
export function computeNextBatchCode(
  examId: ExamType,
  classLevel: string | undefined,
  existingCourses: Pick<ManagedCourse, 'examId' | 'classLevel' | 'batchCode' | 'batchOrder'>[]
): { batchCode: string; batchOrder: number } {
  const prefix = `${getExamCodePrefix(examId)}-${getClassCodePrefix(classLevel)}-`;
  const usedCodes = new Set<string>();
  let maxOrder = 0;

  existingCourses.forEach(c => {
    const code = (c.batchCode || '').trim().toUpperCase();
    if (code) {
      usedCodes.add(code);
      if (code.startsWith(prefix)) {
        const suffix = Number(code.slice(prefix.length));
        if (Number.isFinite(suffix) && suffix > maxOrder) {
          maxOrder = suffix;
        }
      }
    }
    if (c.examId === examId && getClassCodePrefix(c.classLevel) === getClassCodePrefix(classLevel)) {
      if (typeof c.batchOrder === 'number' && c.batchOrder > maxOrder) {
        maxOrder = c.batchOrder;
      }
    }
  });

  let nextOrder = maxOrder + 1;
  let candidate = buildBatchCode(examId, classLevel, nextOrder);
  while (usedCodes.has(candidate) && nextOrder < 99999) {
    nextOrder += 1;
    candidate = buildBatchCode(examId, classLevel, nextOrder);
  }
  return { batchCode: candidate, batchOrder: nextOrder };
}

/** Returns persisted batchCode or a clean deterministic fallback for legacy batches */
export function getBatchDisplayCode(
  course: Pick<ManagedCourse, 'id' | 'examId' | 'classLevel' | 'batchCode' | 'batchOrder'>,
  fallbackOrder = 1
): string {
  if (course.batchCode && course.batchCode.trim()) {
    return course.batchCode.trim().toUpperCase();
  }
  return buildBatchCode(course.examId, course.classLevel, course.batchOrder || fallbackOrder);
}

const SUBJECT_CODE_MAP: Record<string, string> = {
  physics: 'PHY',
  chemistry: 'CHE',
  mathematics: 'MAT',
  maths: 'MAT',
  math: 'MAT',
  biology: 'BIO',
  botany: 'BOT',
  zoology: 'ZOO',
  english: 'ENG',
  reasoning: 'RSN',
  'general awareness': 'GA',
  'quantitative aptitude': 'QUA',
  quant: 'QUA',
  'general knowledge': 'GK',
  'current affairs': 'CA',
  history: 'HIS',
  geography: 'GEO',
  polity: 'POL',
  economics: 'ECO',
  computer: 'CMP',
};

export function getSubjectCodePrefix(subject?: string): string {
  const key = (subject || 'General').trim().toLowerCase();
  if (SUBJECT_CODE_MAP[key]) return SUBJECT_CODE_MAP[key];
  for (const [k, v] of Object.entries(SUBJECT_CODE_MAP)) {
    if (key.startsWith(k) || key.includes(k)) return v;
  }
  const cleaned = key.replace(/[^a-z0-9]/g, '').toUpperCase().slice(0, 3);
  return cleaned || 'GEN';
}

/** Builds a unique human-readable Question ID, e.g. JEEM-PHY-12-001 */
export function buildQuestionCode(
  examId: ExamType,
  subject: string | undefined,
  classLevel: string | undefined,
  orderNumber: number
): string {
  const examCode = getExamCodePrefix(examId);
  const subjCode = getSubjectCodePrefix(subject);
  const classCode = getClassCodePrefix(classLevel);
  const safeOrder = Math.max(1, Math.min(99999, Math.round(Number(orderNumber) || 1)));
  return `${examCode}-${subjCode}-${classCode}-${String(safeOrder).padStart(3, '0')}`;
}

/** Computes the next strictly unique Question ID & serial number for EXAM + SUBJECT + CLASS */
export function computeNextQuestionCode(
  examId: ExamType,
  subject: string | undefined,
  classLevel: string | undefined,
  existingQuestions: Pick<PyqQuestion, 'examId' | 'subject' | 'classLevel' | 'questionCode' | 'questionOrder'>[]
): { questionCode: string; questionOrder: number } {
  const examCode = getExamCodePrefix(examId);
  const subjCode = getSubjectCodePrefix(subject);
  const classCode = getClassCodePrefix(classLevel);
  const prefix = `${examCode}-${subjCode}-${classCode}-`;
  const usedCodes = new Set<string>();
  let maxOrder = 0;

  existingQuestions.forEach(q => {
    const code = (q.questionCode || '').trim().toUpperCase();
    if (code) {
      usedCodes.add(code);
      if (code.startsWith(prefix)) {
        const suffix = Number(code.slice(prefix.length));
        if (Number.isFinite(suffix) && suffix > maxOrder) {
          maxOrder = suffix;
        }
      }
    }
    if (
      q.examId === examId &&
      getSubjectCodePrefix(q.subject) === subjCode &&
      getClassCodePrefix(q.classLevel) === classCode
    ) {
      if (typeof q.questionOrder === 'number' && q.questionOrder > maxOrder) {
        maxOrder = q.questionOrder;
      }
    }
  });

  let nextOrder = maxOrder + 1;
  let candidate = buildQuestionCode(examId, subject, classLevel, nextOrder);
  while (usedCodes.has(candidate) && nextOrder < 99999) {
    nextOrder += 1;
    candidate = buildQuestionCode(examId, subject, classLevel, nextOrder);
  }
  return { questionCode: candidate, questionOrder: nextOrder };
}

/** Returns persisted questionCode or a clean deterministic fallback for legacy questions */
export function getQuestionDisplayCode(
  question: Pick<PyqQuestion, 'examId' | 'subject' | 'classLevel' | 'questionCode' | 'questionOrder'>,
  fallbackOrder = 1
): string {
  if (question.questionCode && question.questionCode.trim()) {
    return question.questionCode.trim().toUpperCase();
  }
  return buildQuestionCode(
    question.examId,
    question.subject,
    question.classLevel || 'All',
    question.questionOrder || fallbackOrder
  );
}

/** Normalize phone number to E.164 format (+91XXXXXXXXXX etc.) */
export function normalizePhoneE164(raw: string, countryCode = '+91'): string {
  let digits = (raw || '').replace(/\D/g, '');
  const ccDigits = countryCode.replace(/\D/g, '');
  if (raw.trim().startsWith('+') && digits.length >= 9 && digits.length <= 15) {
    return `+${digits}`;
  }
  if (ccDigits && digits.startsWith(ccDigits) && digits.length > 10) {
    digits = digits.slice(ccDigits.length);
  }
  if (countryCode === '+91' && digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return `${countryCode}${digits}`;
}

export function isValidPhoneE164(phone: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(phone.trim());
}
