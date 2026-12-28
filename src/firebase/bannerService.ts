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
import { auth, db, handleFirestoreError, OperationType } from './config';
import { BannerLinkType, ExamType, HomeBanner } from '../types';
import { sanitizeBannerValue } from '../utils/banners';
import { sanitizeId, writeAuditLog } from './adminService';

export const MAX_ACTIVE_HOME_BANNERS = 6;

const VALID_EXAMS: Array<ExamType | 'all'> = [
  'all',
  'jee-main',
  'jee-advanced',
  'neet',
  'cuet',
  'ssc',
  'banking',
  'other',
];

function formatTs(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return null;
}

function normalizeBannerDoc(id: string, data: Record<string, unknown>): HomeBanner {
  const linkRaw = typeof data.linkType === 'string' ? data.linkType : 'none';
  const linkType: BannerLinkType =
    linkRaw === 'course' || linkRaw === 'blog' ? linkRaw : 'none';
  const examRaw = typeof data.targetExam === 'string' ? data.targetExam : 'all';
  const targetExam: ExamType | 'all' = VALID_EXAMS.includes(examRaw as ExamType | 'all')
    ? (examRaw as ExamType | 'all')
    : 'all';

  return {
    id,
    title: typeof data.title === 'string' ? data.title : 'Important Update',
    subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
    bannerMedia: typeof data.bannerMedia === 'string' ? data.bannerMedia : '',
    ctaLabel: typeof data.ctaLabel === 'string' ? data.ctaLabel : '',
    linkType,
    linkTargetId: linkType === 'none'
      ? ''
      : typeof data.linkTargetId === 'string' ? data.linkTargetId : '',
    linkTargetTitle: typeof data.linkTargetTitle === 'string' ? data.linkTargetTitle : '',
    targetExam,
    orderIndex: typeof data.orderIndex === 'number' && Number.isFinite(data.orderIndex)
      ? Math.max(1, Math.min(60, Math.round(data.orderIndex)))
      : 1,
    isActive: Boolean(data.isActive),
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
    createdAt: formatTs(data.createdAt),
    updatedAt: formatTs(data.updatedAt),
  };
}

function sortBanners(list: HomeBanner[]): HomeBanner[] {
  return [...list].sort((a, b) => {
    if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
    return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
  });
}

/**
 * Public front-page slider fetch: returns ONLY active banners sorted by orderIndex.
 */
export async function fetchActiveHomeBanners(maxRows = 24): Promise<HomeBanner[]> {
  try {
    const q = query(
      collection(db, 'homeBanners'),
      where('isActive', '==', true),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return sortBanners(
      snap.docs.map(d => normalizeBannerDoc(d.id, d.data() as Record<string, unknown>))
    );
  } catch (error) {
    console.debug('fetchActiveHomeBanners fallback:', error);
    return [];
  }
}

export async function adminFetchAllHomeBanners(
  maxRows = 40,
  allowedExamIds?: ExamType[]
): Promise<HomeBanner[]> {
  const path = 'homeBanners';
  try {
    if (allowedExamIds && allowedExamIds.length > 0) {
      const chunks = await Promise.all(
        allowedExamIds.slice(0, 10).map(async examId => {
          const q = query(
            collection(db, 'homeBanners'),
            where('targetExam', '==', examId),
            limit(maxRows)
          );
          const snap = await getDocs(q);
          return snap.docs.map(d => normalizeBannerDoc(d.id, d.data() as Record<string, unknown>));
        })
      );
      const map = new Map<string, HomeBanner>();
      chunks.flat().forEach(b => map.set(b.id, b));
      return sortBanners(Array.from(map.values()));
    }
    const q = query(collection(db, 'homeBanners'), limit(maxRows));
    const snap = await getDocs(q);
    return sortBanners(
      snap.docs.map(d => normalizeBannerDoc(d.id, d.data() as Record<string, unknown>))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export interface SaveHomeBannerInput {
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
}

export async function adminSaveHomeBanner(
  input: SaveHomeBannerInput,
  existingId?: string
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Must be signed in as an authorized admin to manage banners.');

  const title = input.title.trim().slice(0, 100);
  if (title.length < 2) throw new Error('Banner headline must be at least 2 characters.');

  const linkType: BannerLinkType =
    input.linkType === 'course' || input.linkType === 'blog' ? input.linkType : 'none';
  const linkTargetId = linkType === 'none' ? '' : sanitizeId(input.linkTargetId || '', 'ref');
  if (linkType !== 'none' && !input.linkTargetId.trim()) {
    throw new Error(`Please select a ${linkType === 'course' ? 'course' : 'blog post'} to link.`);
  }

  const targetExam: ExamType | 'all' = VALID_EXAMS.includes(input.targetExam)
    ? input.targetExam
    : 'all';

  const orderIndex = Math.max(1, Math.min(60, Math.round(Number(input.orderIndex) || 1)));
  const id = existingId
    ? sanitizeId(existingId, 'banner')
    : sanitizeId(`banner-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, 'banner');
  const path = `homeBanners/${id}`;

  const fields = {
    title,
    subtitle: (input.subtitle || '').trim().slice(0, 180),
    bannerMedia: sanitizeBannerValue(input.bannerMedia),
    ctaLabel: (input.ctaLabel || '').trim().slice(0, 32),
    linkType,
    linkTargetId,
    linkTargetTitle: linkType === 'none' ? '' : (input.linkTargetTitle || '').trim().slice(0, 140),
    targetExam,
    orderIndex,
    isActive: Boolean(input.isActive),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, 'homeBanners', id), fields);
      await writeAuditLog(
        'update_home_banner',
        'homeBanner',
        id,
        `Updated home banner "${title}"`
      );
    } else {
      await setDoc(doc(db, 'homeBanners', id), {
        id,
        ...fields,
        createdBy: uid.slice(0, 128),
        createdAt: serverTimestamp(),
      });
      await writeAuditLog(
        'create_home_banner',
        'homeBanner',
        id,
        `Created home banner "${title}"`
      );
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminToggleHomeBannerActive(
  bannerId: string,
  nextActive: boolean,
  title: string
): Promise<void> {
  const safeId = sanitizeId(bannerId, 'banner');
  const path = `homeBanners/${safeId}`;
  try {
    await updateDoc(doc(db, 'homeBanners', safeId), {
      isActive: nextActive,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      nextActive ? 'activate_home_banner' : 'deactivate_home_banner',
      'homeBanner',
      safeId,
      `${nextActive ? 'Activated' : 'Deactivated'} home banner "${title}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function adminDeleteHomeBanner(bannerId: string, title: string): Promise<void> {
  const safeId = sanitizeId(bannerId, 'banner');
  const path = `homeBanners/${safeId}`;
  try {
    await deleteDoc(doc(db, 'homeBanners', safeId));
    await writeAuditLog('delete_home_banner', 'homeBanner', safeId, `Deleted home banner "${title}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}
