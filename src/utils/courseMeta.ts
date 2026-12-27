import { CourseChapter, ExamType, ManagedCourse } from '../types';
import { EXAMS_LIST } from '../data/mockData';

export const KNOWN_SUBJECT_LABELS: Record<string, string> = {
  physics: 'Physics',
  chemistry: 'Chemistry',
  mathematics: 'Mathematics',
  biology: 'Biology',
  botany: 'Botany',
  zoology: 'Zoology',
  english: 'English',
  hindi: 'Hindi',
  reasoning: 'Reasoning',
  'general-awareness': 'General Awareness',
  'current-affairs': 'Current Affairs',
  'computer-science': 'Computer Science',
  'static-gk': 'Static GK',
  economics: 'Economics',
  history: 'History',
  geography: 'Geography',
  polity: 'Polity',
  quant: 'Quantitative Aptitude',
};

export const QUICK_SUBJECT_SUGGESTIONS: string[] = [
  'Physics',
  'Chemistry',
  'Mathematics',
  'Biology',
  'Botany',
  'Zoology',
  'English',
  'Hindi',
  'Reasoning',
  'General Awareness',
  'Current Affairs',
  'Computer Science',
  'Static GK',
  'Economics',
  'History',
  'Geography',
  'Polity',
];

export function toCourseSubjectId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return cleaned;
}

export function getCourseSubjectLabel(subjectId?: string): string {
  if (!subjectId) return 'General';
  const key = subjectId.trim().toLowerCase();
  if (KNOWN_SUBJECT_LABELS[key]) return KNOWN_SUBJECT_LABELS[key];
  return key
    .split(/[-_]+/)
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function getCourseExamIds(course: Pick<ManagedCourse, 'examId' | 'examIds'>): ExamType[] {
  if (Array.isArray(course.examIds) && course.examIds.length > 0) {
    return Array.from(new Set(course.examIds));
  }
  return [course.examId];
}

export function courseMatchesExam(
  course: Pick<ManagedCourse, 'examId' | 'examIds'>,
  examFilter: 'all' | ExamType
): boolean {
  if (examFilter === 'all') return true;
  return getCourseExamIds(course).includes(examFilter);
}

export function formatCourseExamsLabel(course: Pick<ManagedCourse, 'examId' | 'examIds'>): string {
  const ids = getCourseExamIds(course);
  return ids
    .map(id => EXAMS_LIST.find(e => e.id === id)?.shortName || id.toUpperCase())
    .join(' · ');
}

export function getDefaultSubjectsForExams(examIds: ExamType[]): string[] {
  const set = new Set<string>();
  examIds.forEach(examId => {
    const info = EXAMS_LIST.find(e => e.id === examId);
    info?.subjects.forEach(sub => set.add(sub));
  });
  return Array.from(set);
}

/**
 * Resolves the authoritative subject ID list for a course batch.
 * - If course.subjects is explicitly set by Admin (even if shortened), respect it.
 * - Otherwise (legacy course docs), derive from all target exams + any existing chapter subjects.
 */
export function getCourseSubjects(
  course: Pick<ManagedCourse, 'examId' | 'examIds' | 'subjects'> | null | undefined,
  chapters: Pick<CourseChapter, 'subject'>[] = []
): string[] {
  if (!course) return ['physics', 'chemistry', 'mathematics'];
  if (Array.isArray(course.subjects)) {
    return Array.from(new Set(course.subjects.map(s => toCourseSubjectId(s)).filter(Boolean)));
  }
  const defaults = getDefaultSubjectsForExams(getCourseExamIds(course));
  const chapterSubs = chapters.map(c => toCourseSubjectId(c.subject)).filter(Boolean);
  return Array.from(new Set([...defaults, ...chapterSubs]));
}
