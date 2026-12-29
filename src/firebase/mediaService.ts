import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './config';
import { MEDIA_PREFIX } from '../utils/banners';
import { sanitizeId, writeAuditLog } from './adminService';

export type MediaPurpose = 'course' | 'slider' | 'blog' | 'test' | 'question' | 'general';

const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024; // 15 MB raw input limit
const TARGET_MAX_BINARY_BYTES = 320 * 1024; // ~320 KB compressed binary limit
const MAX_DATA_URL_LENGTH = 550000; // safely below 600,000 rule bound & 1 MB Firestore limit
const CACHE_PREFIX = 'pv_media_v1_';

const memoryCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string | null>>();

function readSessionCache(mediaId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.sessionStorage.getItem(CACHE_PREFIX + mediaId);
    if (val && /^data:image\/(jpeg|webp|png);base64,.+/.test(val)) {
      return val;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeSessionCache(mediaId: string, dataUrl: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(CACHE_PREFIX + mediaId, dataUrl);
  } catch {
    // sessionStorage full or unavailable — memoryCache still works
  }
}

export function getCachedMediaDataUrl(mediaId: string): string | null {
  const fromMem = memoryCache.get(mediaId);
  if (fromMem) return fromMem;
  const fromSession = readSessionCache(mediaId);
  if (fromSession) {
    memoryCache.set(mediaId, fromSession);
    return fromSession;
  }
  return null;
}

export async function fetchUploadedMediaDataUrl(mediaId: string): Promise<string | null> {
  const safeId = mediaId.trim();
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(safeId)) return null;

  const cached = getCachedMediaDataUrl(safeId);
  if (cached) return cached;

  const existingPromise = inflightRequests.get(safeId);
  if (existingPromise) return existingPromise;

  const promise = (async () => {
    try {
      const snap = await getDoc(doc(db, 'uploadedMedia', safeId));
      if (!snap.exists()) return null;
      const data = snap.data() as Record<string, unknown>;
      const dataUrl = typeof data.dataUrl === 'string' ? data.dataUrl : '';
      if (!/^data:image\/(jpeg|webp|png);base64,.+/.test(dataUrl)) return null;
      memoryCache.set(safeId, dataUrl);
      writeSessionCache(safeId, dataUrl);
      return dataUrl;
    } catch (err) {
      console.debug('fetchUploadedMediaDataUrl error:', err);
      return null;
    } finally {
      inflightRequests.delete(safeId);
    }
  })();

  inflightRequests.set(safeId, promise);
  return promise;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file. Try another JPG, PNG, or WebP image.'));
    };
    img.src = objectUrl;
  });
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64Len = dataUrl.length - commaIdx - 1;
  return Math.floor((base64Len * 3) / 4);
}

interface CompressedImage {
  dataUrl: string;
  mimeType: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
  sizeBytes: number;
}

async function compressGalleryImage(file: File, purpose: MediaPurpose): Promise<CompressedImage> {
  const img = await loadImageElement(file);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) {
    throw new Error('Selected image has invalid dimensions.');
  }

  const maxInitialWidth = purpose === 'slider' ? 1280 : purpose === 'blog' ? 1200 : 1080;
  const maxInitialHeight = purpose === 'slider' ? 720 : 800;

  const dimensionSteps = [1, 0.85, 0.7, 0.55, 0.42];
  const qualitySteps = [0.84, 0.74, 0.64, 0.52, 0.42];
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');

  // Prefer WebP when browser actually supports encoding it, fallback to JPEG
  const probeWebp = document.createElement('canvas').toDataURL('image/webp');
  const preferredMime: 'image/webp' | 'image/jpeg' = probeWebp.startsWith('data:image/webp')
    ? 'image/webp'
    : 'image/jpeg';

  let best: CompressedImage | null = null;

  for (const scaleStep of dimensionSteps) {
    const ratio = Math.min(
      1,
      (maxInitialWidth * scaleStep) / naturalW,
      (maxInitialHeight * scaleStep) / naturalH
    );
    const targetW = Math.max(120, Math.round(naturalW * ratio));
    const targetH = Math.max(80, Math.round(naturalH * ratio));
    canvas.width = targetW;
    canvas.height = targetH;
    // White background for question diagrams so transparent PNGs stay readable; dark slate for banners
    ctx.fillStyle = purpose === 'question' ? '#ffffff' : '#0f172a';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const quality of qualitySteps) {
      const dataUrl = canvas.toDataURL(preferredMime, quality);
      const sizeBytes = estimateBase64Bytes(dataUrl);
      const candidate: CompressedImage = {
        dataUrl,
        mimeType: preferredMime,
        width: targetW,
        height: targetH,
        sizeBytes,
      };
      best = candidate;
      if (sizeBytes <= TARGET_MAX_BINARY_BYTES && dataUrl.length <= MAX_DATA_URL_LENGTH) {
        return candidate;
      }
    }
  }

  if (best && best.sizeBytes <= 450000 && best.dataUrl.length <= MAX_DATA_URL_LENGTH) {
    return best;
  }

  throw new Error('Image is still too large after compression. Please pick a smaller image.');
}

export interface UploadedBannerResult {
  id: string;
  uri: string;
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export async function uploadBannerImageFromFile(
  file: File,
  purpose: MediaPurpose = 'general'
): Promise<UploadedBannerResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in as an admin before uploading banner images.');
  }
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Please choose an image smaller than 15 MB.');
  }

  const compressed = await compressGalleryImage(file, purpose);
  const id = sanitizeId(
    `img-${purpose}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    'img'
  );
  const path = `uploadedMedia/${id}`;

  try {
    await setDoc(doc(db, 'uploadedMedia', id), {
      id,
      dataUrl: compressed.dataUrl,
      mimeType: compressed.mimeType,
      width: compressed.width,
      height: compressed.height,
      sizeBytes: compressed.sizeBytes,
      purpose,
      createdBy: uid.slice(0, 128),
      createdAt: serverTimestamp(),
    });

    // Warm cache immediately so the preview renders with zero extra Firestore read
    memoryCache.set(id, compressed.dataUrl);
    writeSessionCache(id, compressed.dataUrl);

    await writeAuditLog(
      'upload_banner_media',
      'uploadedMedia',
      id,
      `Uploaded ${purpose} banner (${Math.round(compressed.sizeBytes / 1024)} KB)`
    );

    return {
      id,
      uri: `${MEDIA_PREFIX}${id}`,
      dataUrl: compressed.dataUrl,
      width: compressed.width,
      height: compressed.height,
      sizeBytes: compressed.sizeBytes,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}
