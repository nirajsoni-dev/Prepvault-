import {
  collection,
  deleteDoc,
  doc,
  getDoc,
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
import { BlogCategory, BlogPost, ExamType } from '../types';
import { sanitizeBannerValue } from '../utils/banners';
import { sanitizeId, writeAuditLog } from './adminService';

export const BLOG_CATEGORIES: BlogCategory[] = [
  'Exam Updates',
  'Study Strategy',
  'Notifications',
  'Guides',
  'Results',
  'General',
];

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

export function estimateReadMinutes(body: string, highlights: string[] = []): number {
  const text = `${body} ${highlights.join(' ')}`.trim();
  const words = text ? text.split(/\s+/).length : 0;
  return Math.max(1, Math.min(60, Math.ceil(words / 180)));
}

export function toBlogSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 110);
  return cleaned.length >= 2 ? cleaned : `post-${Date.now()}`;
}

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

export function formatBlogDate(iso?: string | null): string {
  if (!iso) return 'Draft';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function normalizeBlogDoc(id: string, data: Record<string, unknown>): BlogPost {
  const categoryRaw = typeof data.category === 'string' ? data.category : 'General';
  const category: BlogCategory = BLOG_CATEGORIES.includes(categoryRaw as BlogCategory)
    ? (categoryRaw as BlogCategory)
    : 'General';
  const examRaw = typeof data.targetExam === 'string' ? data.targetExam : 'all';
  const targetExam: ExamType | 'all' = VALID_EXAMS.includes(examRaw as ExamType | 'all')
    ? (examRaw as ExamType | 'all')
    : 'all';

  return {
    id,
    slug: typeof data.slug === 'string' && data.slug.length >= 2 ? data.slug : id,
    title: typeof data.title === 'string' ? data.title : 'Untitled post',
    subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
    category,
    targetExam,
    coverBanner: typeof data.coverBanner === 'string' ? data.coverBanner : '',
    authorName: typeof data.authorName === 'string' ? data.authorName : 'Editorial Team',
    readMinutes: typeof data.readMinutes === 'number' && data.readMinutes >= 1 ? Math.round(data.readMinutes) : 2,
    highlights: Array.isArray(data.highlights)
      ? data.highlights.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 5)
      : [],
    body: typeof data.body === 'string' ? data.body : '',
    importantDate: typeof data.importantDate === 'string' ? data.importantDate : '',
    referenceLabel: typeof data.referenceLabel === 'string' ? data.referenceLabel : '',
    referenceUrl: typeof data.referenceUrl === 'string' ? data.referenceUrl : '',
    tags: Array.isArray(data.tags)
      ? data.tags.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 6)
      : [],
    isPublished: Boolean(data.isPublished),
    isPinned: Boolean(data.isPinned),
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
    createdAt: formatTs(data.createdAt),
    updatedAt: formatTs(data.updatedAt),
  };
}

function sortBlogPosts(posts: BlogPost[]): BlogPost[] {
  return [...posts].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    const ta = a.updatedAt || a.createdAt || '';
    const tb = b.updatedAt || b.createdAt || '';
    return tb.localeCompare(ta);
  });
}

/**
 * Public reader query: fetches ONLY published blog posts (safe for signed-in and signed-out visitors).
 */
export async function fetchPublishedBlogPosts(maxRows = 60): Promise<BlogPost[]> {
  try {
    const q = query(
      collection(db, 'blogPosts'),
      where('isPublished', '==', true),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return sortBlogPosts(
      snap.docs.map(d => normalizeBlogDoc(d.id, d.data() as Record<string, unknown>))
    );
  } catch (error) {
    console.debug('fetchPublishedBlogPosts fallback:', error);
    return [];
  }
}

export async function fetchBlogPostById(postId: string): Promise<BlogPost | null> {
  const safeId = sanitizeId(postId, 'post');
  try {
    const snap = await getDoc(doc(db, 'blogPosts', safeId));
    if (!snap.exists()) return null;
    return normalizeBlogDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    console.debug('fetchBlogPostById fallback:', error);
    return null;
  }
}

export async function adminFetchAllBlogPosts(
  maxRows = 120,
  allowedExamIds?: ExamType[]
): Promise<BlogPost[]> {
  const path = 'blogPosts';
  try {
    if (allowedExamIds && allowedExamIds.length > 0) {
      const chunks = await Promise.all(
        allowedExamIds.slice(0, 10).map(async examId => {
          const q = query(
            collection(db, 'blogPosts'),
            where('targetExam', '==', examId),
            limit(maxRows)
          );
          const snap = await getDocs(q);
          return snap.docs.map(d => normalizeBlogDoc(d.id, d.data() as Record<string, unknown>));
        })
      );
      const map = new Map<string, BlogPost>();
      chunks.flat().forEach(p => map.set(p.id, p));
      return sortBlogPosts(Array.from(map.values()));
    }
    const q = query(collection(db, 'blogPosts'), limit(maxRows));
    const snap = await getDocs(q);
    return sortBlogPosts(
      snap.docs.map(d => normalizeBlogDoc(d.id, d.data() as Record<string, unknown>))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export interface SaveBlogPostInput {
  title: string;
  subtitle: string;
  category: BlogCategory;
  targetExam: ExamType | 'all';
  coverBanner: string;
  authorName: string;
  highlights: string[];
  body: string;
  importantDate?: string;
  referenceLabel?: string;
  referenceUrl?: string;
  tags: string[];
  isPublished: boolean;
  isPinned: boolean;
}

export async function adminSaveBlogPost(
  input: SaveBlogPostInput,
  existingId?: string
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Must be signed in as an authorized admin to save blog posts.');

  const title = input.title.trim().slice(0, 140);
  if (title.length < 4) throw new Error('Title must be at least 4 characters.');

  const body = input.body.trim().slice(0, 20000);
  if (body.length < 10) throw new Error('Article body must be at least 10 characters.');

  const authorName = (input.authorName || auth.currentUser?.displayName || 'Editorial Team')
    .trim()
    .slice(0, 80);
  if (authorName.length < 2) throw new Error('Author name must be at least 2 characters.');

  const category: BlogCategory = BLOG_CATEGORIES.includes(input.category)
    ? input.category
    : 'General';
  const targetExam: ExamType | 'all' = VALID_EXAMS.includes(input.targetExam)
    ? input.targetExam
    : 'all';

  const highlights = (input.highlights || [])
    .map(h => h.trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 5);

  const tags = Array.from(
    new Set(
      (input.tags || [])
        .map(t => t.trim().slice(0, 30))
        .filter(Boolean)
    )
  ).slice(0, 6);

  const rawRefUrl = (input.referenceUrl || '').trim().slice(0, 500);
  if (rawRefUrl && !isSafeHttpUrl(rawRefUrl)) {
    throw new Error('Reference URL must start with https:// or http://');
  }

  const slug = toBlogSlug(title);
  const id = existingId
    ? sanitizeId(existingId, 'post')
    : sanitizeId(`${slug.slice(0, 60)}-${Date.now().toString(36)}`, 'post');
  const path = `blogPosts/${id}`;

  const fields = {
    slug,
    title,
    subtitle: (input.subtitle || '').trim().slice(0, 240),
    category,
    targetExam,
    coverBanner: sanitizeBannerValue(input.coverBanner),
    authorName,
    readMinutes: estimateReadMinutes(body, highlights),
    highlights,
    body,
    importantDate: (input.importantDate || '').trim().slice(0, 60),
    referenceLabel: (input.referenceLabel || '').trim().slice(0, 100),
    referenceUrl: rawRefUrl,
    tags,
    isPublished: Boolean(input.isPublished),
    isPinned: Boolean(input.isPinned),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, 'blogPosts', id), fields);
      await writeAuditLog(
        'update_blog_post',
        'blogPost',
        id,
        `Updated blog post "${title}" (${fields.isPublished ? 'Published' : 'Draft'})`
      );
    } else {
      await setDoc(doc(db, 'blogPosts', id), {
        id,
        ...fields,
        createdBy: uid.slice(0, 128),
        createdAt: serverTimestamp(),
      });
      await writeAuditLog(
        'create_blog_post',
        'blogPost',
        id,
        `Created blog post "${title}" (${fields.isPublished ? 'Published' : 'Draft'})`
      );
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    throw error;
  }
}

export async function adminToggleBlogPublish(
  postId: string,
  nextPublished: boolean,
  title: string
): Promise<void> {
  const safeId = sanitizeId(postId, 'post');
  const path = `blogPosts/${safeId}`;
  try {
    await updateDoc(doc(db, 'blogPosts', safeId), {
      isPublished: nextPublished,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      nextPublished ? 'publish_blog_post' : 'unpublish_blog_post',
      'blogPost',
      safeId,
      `${nextPublished ? 'Published' : 'Moved to draft'} blog post "${title}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function adminToggleBlogPin(
  postId: string,
  nextPinned: boolean,
  title: string
): Promise<void> {
  const safeId = sanitizeId(postId, 'post');
  const path = `blogPosts/${safeId}`;
  try {
    await updateDoc(doc(db, 'blogPosts', safeId), {
      isPinned: nextPinned,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      nextPinned ? 'pin_blog_post' : 'unpin_blog_post',
      'blogPost',
      safeId,
      `${nextPinned ? 'Pinned' : 'Unpinned'} blog post "${title}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function adminDeleteBlogPost(postId: string, title: string): Promise<void> {
  const safeId = sanitizeId(postId, 'post');
  const path = `blogPosts/${safeId}`;
  try {
    await deleteDoc(doc(db, 'blogPosts', safeId));
    await writeAuditLog('delete_blog_post', 'blogPost', safeId, `Deleted blog post "${title}"`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}
