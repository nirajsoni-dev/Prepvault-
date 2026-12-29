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
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import {
  CourseSection,
  CourseSectionAccent,
  CourseSectionFolder,
  CourseSectionIconKey,
  CourseSectionItem,
  CourseSectionItemType,
} from '../types';
import { isSafeHttpUrl, sanitizeId, writeAuditLog } from './adminService';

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

const VALID_ITEM_TYPES: CourseSectionItemType[] = ['note', 'video', 'resource', 'link'];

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
