import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import {
  CourseSection,
  CourseSectionAccent,
  CourseSectionFolder,
  CourseSectionIconKey,
  CourseSectionItem,
  CourseSectionItemType,
  DppSheetQuestion,
  ExamType,
} from '../types';
import { isSafeHttpUrl, sanitizeId, writeAuditLog } from './adminService';
import { sanitizeQuestionImageUrl } from '../utils/banners';
import { buildQuestionCode } from '../utils/identifiers';

const VALID_ICON_KEYS: CourseSectionIconKey[] = [
  'folder',
  'book',
  'video',
  'file',
  'link',
  'calendar',
  'sparkles',
  'message',
  'award',
  'help',
];

const VALID_ACCENTS: CourseSectionAccent[] = [
  'indigo',
  'emerald',
  'sky',
  'amber',
  'rose',
  'slate',
];

const VALID_ITEM_TYPES: CourseSectionItemType[] = ['note', 'video', 'resource', 'link', 'dpp'];

function toIso(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return null;
}

function mapSection(docId: string, courseId: string, data: Record<string, unknown>): CourseSection {
  const iconRaw = String(data.iconKey || 'folder') as CourseSectionIconKey;
  const accentRaw = String(data.accentColor || 'indigo') as CourseSectionAccent;
  return {
    id: String(data.id || docId),
    courseId: String(data.courseId || courseId),
    title: String(data.title || 'Section'),
    subtitle: String(data.subtitle || ''),
    iconKey: VALID_ICON_KEYS.includes(iconRaw) ? iconRaw : 'folder',
    accentColor: VALID_ACCENTS.includes(accentRaw) ? accentRaw : 'indigo',
    orderIndex: typeof data.orderIndex === 'number' ? data.orderIndex : 1,
    isFreePreview: Boolean(data.isFreePreview),
    isPublished: data.isPublished !== false,
    updatedAt: toIso(data.updatedAt),
  };
}

function mapSectionFolder(
  docId: string,
  courseId: string,
  data: Record<string, unknown>
): CourseSectionFolder {
  return {
    id: String(data.id || docId),
    courseId: String(data.courseId || courseId),
    sectionId: String(data.sectionId || ''),
    parentFolderId: typeof data.parentFolderId === 'string' && data.parentFolderId ? data.parentFolderId : '',
    title: String(data.title || 'Folder'),
    description: typeof data.description === 'string' ? data.description : '',
    orderIndex: typeof data.orderIndex === 'number' ? data.orderIndex : 1,
    isFreePreview: Boolean(data.isFreePreview),
    isPublished: data.isPublished !== false,
    updatedAt: toIso(data.updatedAt),
  };
}

function mapSectionItem(
  docId: string,
  courseId: string,
  data: Record<string, unknown>
): CourseSectionItem {
  const typeRaw = String(data.itemType || 'resource') as CourseSectionItemType;
  return {
    id: String(data.id || docId),
    courseId: String(data.courseId || courseId),
    sectionId: String(data.sectionId || ''),
    folderId: typeof data.folderId === 'string' && data.folderId ? data.folderId : '',
    itemType: VALID_ITEM_TYPES.includes(typeRaw) ? typeRaw : 'resource',
    title: String(data.title || ''),
    body: typeof data.body === 'string' ? data.body : undefined,
    url: typeof data.url === 'string' ? data.url : undefined,
    durationLabel: typeof data.durationLabel === 'string' ? data.durationLabel : undefined,
    orderIndex: typeof data.orderIndex === 'number' ? data.orderIndex : 1,
    isFreePreview: Boolean(data.isFreePreview),
    isPublished: data.isPublished !== false,
    updatedAt: toIso(data.updatedAt),
  };
}

// ============================================================================
// STUDENT READ HELPERS (respects Firestore rules strictly)
// ============================================================================

export async function fetchCourseSections(courseId: string, max = 50): Promise<CourseSection[]> {
  if (!courseId) return [];
  const path = `courses/${courseId}/sections`;
  try {
    const q = query(
      collection(db, path),
      where('isPublished', '==', true),
      limit(Math.min(max, 100))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map(d => mapSection(d.id, courseId, d.data() as Record<string, unknown>))
      .sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function fetchCourseSectionFolders(
  courseId: string,
  options?: { sectionId?: string; max?: number }
): Promise<CourseSectionFolder[]> {
  if (!courseId) return [];
  const path = `courses/${courseId}/sectionFolders`;
  const max = Math.min(options?.max ?? 200, 300);
  try {
    const constraints = [where('isPublished', '==', true)];
    if (options?.sectionId) {
      constraints.push(where('sectionId', '==', options.sectionId));
    }
    const q = query(collection(db, path), ...constraints, limit(max));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => mapSectionFolder(d.id, courseId, d.data() as Record<string, unknown>))
      .sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function fetchCourseSectionItems(
  courseId: string,
  options?: { sectionId?: string; previewOnly?: boolean; max?: number }
): Promise<CourseSectionItem[]> {
  if (!courseId) return [];
  const path = `courses/${courseId}/sectionItems`;
  const max = Math.min(options?.max ?? 200, 300);
  try {
    const constraints = [where('isPublished', '==', true)];
    if (options?.sectionId) {
      constraints.push(where('sectionId', '==', options.sectionId));
    }
    if (options?.previewOnly) {
      constraints.push(where('isFreePreview', '==', true));
    }
    const q = query(collection(db, path), ...constraints, limit(max));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => mapSectionItem(d.id, courseId, d.data() as Record<string, unknown>))
      .sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

// ============================================================================
// ADMIN CRUD HELPERS
// ============================================================================

export async function adminFetchCourseSections(courseId: string): Promise<CourseSection[]> {
  if (!courseId) return [];
  const path = `courses/${courseId}/sections`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map(d => mapSection(d.id, courseId, d.data() as Record<string, unknown>))
      .sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    throw error;
  }
}

export async function adminSaveCourseSection(
  courseId: string,
  input: Omit<CourseSection, 'id' | 'courseId' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const safeCourseId = sanitizeId(courseId, 'course');
  const id = existingId
    ? sanitizeId(existingId, 'sec')
    : sanitizeId(`sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, 'sec');
  const path = `courses/${safeCourseId}/sections/${id}`;

  const cleanTitle = input.title.trim().slice(0, 100);
  if (cleanTitle.length < 2) {
    throw new Error('Section title must be at least 2 characters.');
  }
  const cleanSubtitle = (input.subtitle || '').trim().slice(0, 200);
  const iconKey: CourseSectionIconKey = VALID_ICON_KEYS.includes(input.iconKey)
    ? input.iconKey
    : 'folder';
  const accentColor: CourseSectionAccent = VALID_ACCENTS.includes(input.accentColor)
    ? input.accentColor
    : 'indigo';
  const orderIndex = Math.max(1, Math.min(100, Math.round(Number(input.orderIndex) || 1)));

  const fields = {
    title: cleanTitle,
    subtitle: cleanSubtitle,
    iconKey,
    accentColor,
    orderIndex,
    isFreePreview: Boolean(input.isFreePreview),
    isPublished: Boolean(input.isPublished),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, path), fields);
      await writeAuditLog(
        'update_course_section',
        'course',
        safeCourseId,
        `Updated custom section "${cleanTitle}"`
      );
    } else {
      await setDoc(doc(db, path), {
        id,
        courseId: safeCourseId,
        ...fields,
      });
      await writeAuditLog(
        'create_course_section',
        'course',
        safeCourseId,
        `Added custom section "${cleanTitle}"`
      );
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminToggleCourseSectionFreePreview(
  courseId: string,
  sectionId: string,
  isFreePreview: boolean,
  title: string
): Promise<void> {
  const path = `courses/${courseId}/sections/${sectionId}`;
  try {
    await updateDoc(doc(db, path), {
      isFreePreview,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'toggle_section_preview',
      'course',
      courseId,
      `${isFreePreview ? 'Enabled' : 'Disabled'} Free Preview for section "${title}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function adminDeleteCourseSection(
  courseId: string,
  sectionId: string,
  title: string
): Promise<void> {
  const path = `courses/${courseId}/sections/${sectionId}`;
  try {
    await deleteDoc(doc(db, path));
    await writeAuditLog(
      'delete_course_section',
      'course',
      courseId,
      `Deleted custom section "${title}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ============================================================================
// SECTION FOLDERS (supports nested folders inside any custom section)
// ============================================================================

export async function adminFetchCourseSectionFolders(
  courseId: string,
  sectionId?: string
): Promise<CourseSectionFolder[]> {
  if (!courseId) return [];
  const path = `courses/${courseId}/sectionFolders`;
  try {
    const q = sectionId
      ? query(collection(db, path), where('sectionId', '==', sectionId), limit(250))
      : query(collection(db, path), limit(300));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => mapSectionFolder(d.id, courseId, d.data() as Record<string, unknown>))
      .sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    throw error;
  }
}

export async function adminSaveCourseSectionFolder(
  courseId: string,
  input: Omit<CourseSectionFolder, 'id' | 'courseId' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const safeCourseId = sanitizeId(courseId, 'course');
  const safeSectionId = sanitizeId(input.sectionId, 'sec');
  const id = existingId
    ? sanitizeId(existingId, 'fld')
    : sanitizeId(`fld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, 'fld');
  const path = `courses/${safeCourseId}/sectionFolders/${id}`;

  const cleanTitle = input.title.trim().slice(0, 120);
  if (!cleanTitle) {
    throw new Error('Folder name is required.');
  }
  const parentFolderId = (input.parentFolderId || '').trim()
    ? sanitizeId(input.parentFolderId!.trim(), 'fld')
    : '';
  const safeParent = parentFolderId && parentFolderId !== id ? parentFolderId : '';
  const orderIndex = Math.max(1, Math.min(500, Math.round(Number(input.orderIndex) || 1)));

  const fields: Record<string, unknown> = {
    parentFolderId: safeParent,
    title: cleanTitle,
    description: (input.description || '').trim().slice(0, 300),
    orderIndex,
    isFreePreview: Boolean(input.isFreePreview),
    isPublished: Boolean(input.isPublished),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, path), fields);
      await writeAuditLog(
        'update_section_folder',
        'course',
        safeCourseId,
        `Updated folder "${cleanTitle}"`
      );
    } else {
      await setDoc(doc(db, path), {
        id,
        courseId: safeCourseId,
        sectionId: safeSectionId,
        ...fields,
      });
      await writeAuditLog(
        'create_section_folder',
        'course',
        safeCourseId,
        `Created folder "${cleanTitle}"`
      );
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminToggleCourseSectionFolderFreePreview(
  courseId: string,
  folderId: string,
  isFreePreview: boolean,
  title: string
): Promise<void> {
  const path = `courses/${courseId}/sectionFolders/${folderId}`;
  try {
    await updateDoc(doc(db, path), {
      isFreePreview,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'toggle_folder_preview',
      'course',
      courseId,
      `${isFreePreview ? 'Enabled' : 'Disabled'} Free Preview for folder "${title}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function adminDeleteCourseSectionFolder(
  courseId: string,
  folderId: string,
  title: string
): Promise<void> {
  const path = `courses/${courseId}/sectionFolders/${folderId}`;
  try {
    await deleteDoc(doc(db, path));
    await writeAuditLog(
      'delete_section_folder',
      'course',
      courseId,
      `Deleted folder "${title}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function adminFetchCourseSectionItems(
  courseId: string,
  sectionId?: string
): Promise<CourseSectionItem[]> {
  if (!courseId) return [];
  const path = `courses/${courseId}/sectionItems`;
  try {
    const q = sectionId
      ? query(collection(db, path), where('sectionId', '==', sectionId), limit(250))
      : query(collection(db, path), limit(300));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => mapSectionItem(d.id, courseId, d.data() as Record<string, unknown>))
      .sort((a, b) => a.orderIndex - b.orderIndex || a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    throw error;
  }
}

export async function adminSaveCourseSectionItem(
  courseId: string,
  input: Omit<CourseSectionItem, 'id' | 'courseId' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const safeCourseId = sanitizeId(courseId, 'course');
  const safeSectionId = sanitizeId(input.sectionId, 'sec');
  const id = existingId
    ? sanitizeId(existingId, 'sitem')
    : sanitizeId(`sitem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, 'sitem');
  const path = `courses/${safeCourseId}/sectionItems/${id}`;

  const cleanTitle = input.title.trim().slice(0, 160);
  if (cleanTitle.length < 1) {
    throw new Error('Item title is required.');
  }
  const cleanUrl = (input.url || '').trim().slice(0, 600);
  if (cleanUrl && !isSafeHttpUrl(cleanUrl)) {
    throw new Error('Link URL must start with https:// or http://');
  }
  const itemType: CourseSectionItemType = VALID_ITEM_TYPES.includes(input.itemType)
    ? input.itemType
    : 'resource';
  const orderIndex = Math.max(1, Math.min(500, Math.round(Number(input.orderIndex) || 1)));

  const cleanFolderId = (input.folderId || '').trim()
    ? sanitizeId(input.folderId!.trim(), 'fld')
    : '';
  const fields: Record<string, unknown> = {
    folderId: cleanFolderId,
    itemType,
    title: cleanTitle,
    body: (input.body || '').trim().slice(0, 4000),
    url: cleanUrl,
    durationLabel: (input.durationLabel || '').trim().slice(0, 40),
    orderIndex,
    isFreePreview: Boolean(input.isFreePreview),
    isPublished: Boolean(input.isPublished),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, path), fields);
      await writeAuditLog(
        'update_section_item',
        'course',
        safeCourseId,
        `Updated section item "${cleanTitle}"`
      );
    } else {
      await setDoc(doc(db, path), {
        id,
        courseId: safeCourseId,
        sectionId: safeSectionId,
        ...fields,
      });
      await writeAuditLog(
        'create_section_item',
        'course',
        safeCourseId,
        `Added section item "${cleanTitle}"`
      );
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminToggleCourseSectionItemFreePreview(
  courseId: string,
  itemId: string,
  isFreePreview: boolean,
  title: string
): Promise<void> {
  const path = `courses/${courseId}/sectionItems/${itemId}`;
  try {
    await updateDoc(doc(db, path), {
      isFreePreview,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'toggle_section_item_preview',
      'course',
      courseId,
      `${isFreePreview ? 'Enabled' : 'Disabled'} Free Preview for "${title}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function adminDeleteCourseSectionItem(
  courseId: string,
  itemId: string,
  title: string
): Promise<void> {
  const path = `courses/${courseId}/sectionItems/${itemId}`;
  try {
    await deleteDoc(doc(db, path));
    await writeAuditLog(
      'delete_section_item',
      'course',
      courseId,
      `Deleted section item "${title}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

// ============================================================================
// DPP SHEET QUESTIONS (inside custom course section item of type 'dpp')
// ============================================================================

function mapDppQuestionDoc(
  docId: string,
  courseId: string,
  itemId: string,
  data: Record<string, unknown>
): DppSheetQuestion {
  const qType: 'single' | 'numerical' = data.questionType === 'numerical' ? 'numerical' : 'single';
  const diffRaw = String(data.difficulty || 'Moderate');
  const difficulty: 'Easy' | 'Moderate' | 'Hard' =
    diffRaw === 'Easy' || diffRaw === 'Hard' ? diffRaw : 'Moderate';
  return {
    id: String(data.id || docId),
    courseId: String(data.courseId || courseId),
    itemId: String(data.itemId || itemId),
    questionCode: typeof data.questionCode === 'string' ? data.questionCode : undefined,
    questionOrder: typeof data.questionOrder === 'number' ? data.questionOrder : 1,
    questionText: String(data.questionText || ''),
    questionType: qType,
    options: Array.isArray(data.options)
      ? (data.options as { id: string; text: string }[])
      : [],
    correctAnswerText: String(data.correctAnswerText || 'a'),
    explanation: typeof data.explanation === 'string' ? data.explanation : '',
    imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
    videoSolutionUrl: typeof data.videoSolutionUrl === 'string' ? data.videoSolutionUrl : '',
    difficulty,
    shift: typeof data.shift === 'string' ? data.shift : undefined,
    year: typeof data.year === 'number' ? data.year : undefined,
    updatedAt: toIso(data.updatedAt),
  };
}

export async function fetchDppSheetQuestions(
  courseId: string,
  itemId: string,
  max = 250
): Promise<DppSheetQuestion[]> {
  if (!courseId || !itemId) return [];
  const path = `courses/${courseId}/sectionItems/${itemId}/questions`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(Math.min(max, 300))));
    return snap.docs
      .map(d => mapDppQuestionDoc(d.id, courseId, itemId, d.data() as Record<string, unknown>))
      .sort((a, b) => a.questionOrder - b.questionOrder || a.id.localeCompare(b.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export interface DppBulkQuestionInput {
  questionText: string;
  questionType: 'single' | 'numerical';
  options?: { id: string; text: string }[];
  correctAnswerText: string;
  explanation?: string;
  imageUrl?: string;
  videoSolutionUrl?: string;
  difficulty?: 'Easy' | 'Moderate' | 'Hard';
  shift?: string;
  year?: number;
}

export async function adminBulkUploadDppSheetQuestions(
  courseId: string,
  itemId: string,
  meta: { examId: ExamType; subject: string; classLevel?: string; startOrder?: number },
  rows: DppBulkQuestionInput[]
): Promise<number> {
  const safeCourseId = sanitizeId(courseId, 'course');
  const safeItemId = sanitizeId(itemId, 'sitem');
  const valid = rows.filter(
    r => (r.questionText || '').trim().length >= 2 && (r.correctAnswerText || '').trim().length >= 1
  );
  if (valid.length === 0) throw new Error('No valid questions found to upload.');

  const baseOrder = Math.max(1, Math.round(Number(meta.startOrder) || 1));
  let count = 0;

  for (let i = 0; i < valid.length; i += 250) {
    const chunk = valid.slice(i, i + 250);
    const batch = writeBatch(db);
    chunk.forEach((row, offset) => {
      const orderNum = Math.min(99999, baseOrder + i + offset);
      const qId = sanitizeId(`dq_${orderNum}_${Date.now().toString(36)}_${offset}`, 'dq');
      const qType: 'single' | 'numerical' = row.questionType === 'numerical' ? 'numerical' : 'single';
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
      const rawVideo = (row.videoSolutionUrl || '').trim().slice(0, 500);
      const safeVideo =
        /^video:\/\/[a-zA-Z0-9_-]{4,128}$/.test(rawVideo) || isSafeHttpUrl(rawVideo) ? rawVideo : '';
      const qCode = buildQuestionCode(meta.examId, meta.subject, meta.classLevel || 'All', orderNum);
      const docRef = doc(db, 'courses', safeCourseId, 'sectionItems', safeItemId, 'questions', qId);
      const payload: Record<string, unknown> = {
        id: qId,
        courseId: safeCourseId,
        itemId: safeItemId,
        questionCode: qCode,
        questionOrder: orderNum,
        questionText: row.questionText.trim().slice(0, 2000),
        questionType: qType,
        options: cleanOpts,
        correctAnswerText: row.correctAnswerText.trim().slice(0, 200),
        explanation: (row.explanation || '').trim().slice(0, 2000),
        imageUrl: sanitizeQuestionImageUrl(row.imageUrl),
        videoSolutionUrl: safeVideo,
        difficulty:
          row.difficulty === 'Easy' || row.difficulty === 'Hard' ? row.difficulty : 'Moderate',
        updatedAt: serverTimestamp(),
      };
      if (row.shift && row.shift.trim()) {
        payload.shift = row.shift.trim().slice(0, 60);
      }
      if (typeof row.year === 'number' && row.year >= 1990 && row.year <= 2035) {
        payload.year = Math.round(row.year);
      }
      batch.set(docRef, payload);
      count += 1;
    });
    await batch.commit();
  }

  await writeAuditLog(
    'bulk_upload_dpp_questions',
    'course',
    safeCourseId,
    `Bulk uploaded ${count} questions to DPP sheet (${safeItemId})`
  );
  return count;
}

export async function adminDeleteDppSheetQuestion(
  courseId: string,
  itemId: string,
  questionId: string
): Promise<void> {
  const path = `courses/${courseId}/sectionItems/${itemId}/questions/${questionId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function adminClearDppSheetQuestions(
  courseId: string,
  itemId: string,
  questions: DppSheetQuestion[]
): Promise<void> {
  if (questions.length === 0) return;
  for (let i = 0; i < questions.length; i += 250) {
    const chunk = questions.slice(i, i + 250);
    const batch = writeBatch(db);
    chunk.forEach(q => {
      batch.delete(doc(db, 'courses', courseId, 'sectionItems', itemId, 'questions', q.id));
    });
    await batch.commit();
  }
  await writeAuditLog(
    'clear_dpp_questions',
    'course',
    courseId,
    `Cleared ${questions.length} questions from DPP sheet (${itemId})`
  );
}

export async function adminUpdateDppSheetQuestionImage(
  courseId: string,
  itemId: string,
  questionId: string,
  imageUrl: string
): Promise<void> {
  const path = `courses/${courseId}/sectionItems/${itemId}/questions/${questionId}`;
  const safeImg = sanitizeQuestionImageUrl(imageUrl);
  try {
    await updateDoc(doc(db, path), {
      imageUrl: safeImg,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}
