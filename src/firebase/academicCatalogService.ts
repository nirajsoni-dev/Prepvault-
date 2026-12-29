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
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { CustomClassLevel, CustomExamCategory } from '../types';
import { sanitizeId, writeAuditLog } from './adminService';

function toIso(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return null;
}

function mapClassDoc(docId: string, data: Record<string, unknown>): CustomClassLevel {
  return {
    id: String(data.id || docId),
    name: String(data.name || ''),
    code: String(data.code || 'CL').toUpperCase().slice(0, 8),
    order: typeof data.order === 'number' ? data.order : 1,
    isActive: data.isActive !== false,
    updatedAt: toIso(data.updatedAt),
  };
}

function mapExamCategoryDoc(docId: string, data: Record<string, unknown>): CustomExamCategory {
  return {
    id: String(data.id || docId),
    name: String(data.name || ''),
    shortName: String(data.shortName || data.name || ''),
    code: String(data.code || 'EX').toUpperCase().slice(0, 8),
    order: typeof data.order === 'number' ? data.order : 1,
    isActive: data.isActive !== false,
    updatedAt: toIso(data.updatedAt),
  };
}

// ============================================================================
// PUBLIC / STUDENT READ HELPERS (Admin-managed, NO hardcoded extra classes)
// ============================================================================

export async function fetchCustomClassLevels(max = 100): Promise<CustomClassLevel[]> {
  try {
    const snap = await getDocs(query(collection(db, 'academicClasses'), limit(Math.min(max, 200))));
    return snap.docs
      .map(d => mapClassDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  } catch (error) {
    console.debug('fetchCustomClassLevels fallback:', error);
    return [];
  }
}

export async function fetchCustomExamCategories(max = 100): Promise<CustomExamCategory[]> {
  try {
    const snap = await getDocs(query(collection(db, 'academicExamCategories'), limit(Math.min(max, 200))));
    return snap.docs
      .map(d => mapExamCategoryDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  } catch (error) {
    console.debug('fetchCustomExamCategories fallback:', error);
    return [];
  }
}

// ============================================================================
// ADMIN CRUD HELPERS
// ============================================================================

export async function adminSaveCustomClassLevel(
  input: Omit<CustomClassLevel, 'id' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const cleanName = input.name.trim().slice(0, 40);
  if (!cleanName) throw new Error('Class name is required (e.g. Class 9, Class 6).');
  const cleanCode =
    (input.code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8) ||
    cleanName.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4) ||
    'CL';
  const order = Math.max(1, Math.min(500, Math.round(Number(input.order) || 1)));
  const id = existingId ? sanitizeId(existingId, 'cls') : sanitizeId(`cls_${cleanName}`, 'cls');
  const path = `academicClasses/${id}`;

  const fields = {
    name: cleanName,
    code: cleanCode,
    order,
    isActive: input.isActive !== false,
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, path), fields);
      await writeAuditLog('update_class', 'config', id, `Updated class "${cleanName}" (${cleanCode})`);
    } else {
      await setDoc(doc(db, path), { id, ...fields });
      await writeAuditLog('create_class', 'config', id, `Added class "${cleanName}" (${cleanCode})`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminDeleteCustomClassLevel(classId: string, name: string): Promise<void> {
  const path = `academicClasses/${sanitizeId(classId, 'cls')}`;
  try {
    await deleteDoc(doc(db, path));
    await writeAuditLog('delete_class', 'config', classId, `Deleted class "${name}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function adminSaveCustomExamCategory(
  input: Omit<CustomExamCategory, 'id' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const cleanName = input.name.trim().slice(0, 60);
  if (!cleanName) throw new Error('Exam category name is required.');
  const cleanShort = (input.shortName || cleanName).trim().slice(0, 24) || cleanName.slice(0, 24);
  const cleanCode =
    (input.code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8) ||
    cleanShort.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4) ||
    'EX';
  const order = Math.max(1, Math.min(500, Math.round(Number(input.order) || 1)));
  const id = existingId ? sanitizeId(existingId, 'exam') : sanitizeId(`exm_${cleanShort}`, 'exam');
  const path = `academicExamCategories/${id}`;

  const fields = {
    name: cleanName,
    shortName: cleanShort,
    code: cleanCode,
    order,
    isActive: input.isActive !== false,
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, path), fields);
      await writeAuditLog('update_exam_category', 'config', id, `Updated exam category "${cleanName}"`);
    } else {
      await setDoc(doc(db, path), { id, ...fields });
      await writeAuditLog('create_exam_category', 'config', id, `Added exam category "${cleanName}"`);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminDeleteCustomExamCategory(categoryId: string, name: string): Promise<void> {
  const path = `academicExamCategories/${sanitizeId(categoryId, 'exam')}`;
  try {
    await deleteDoc(doc(db, path));
    await writeAuditLog('delete_exam_category', 'config', categoryId, `Deleted exam category "${name}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}
