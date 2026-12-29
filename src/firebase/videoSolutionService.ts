import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './config';
import { sanitizeId, writeAuditLog } from './adminService';

export const VIDEO_PREFIX = 'video://';
export const MAX_UPLOADED_VIDEO_BYTES = 650 * 1024; // 650 KB binary (~867 KB base64, safely under 1 MB doc limit)
const MAX_VIDEO_DATA_URL_LENGTH = 900000;
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/ogg']);

const videoMemoryCache = new Map<string, string>();
const inflightVideoRequests = new Map<string, Promise<string | null>>();

export function isUploadedVideoRef(raw?: string): boolean {
  if (!raw) return false;
  return /^video:\/\/[a-zA-Z0-9_-]{4,128}$/.test(raw.trim());
}

export function extractUploadedVideoId(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!isUploadedVideoRef(trimmed)) return null;
  return trimmed.slice(VIDEO_PREFIX.length);
}

export function sanitizeVideoSolutionUrl(raw?: string): string {
  const trimmed = (raw || '').trim().slice(0, 500);
  if (!trimmed) return '';
  if (isUploadedVideoRef(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.toString().slice(0, 500)
      : '';
  } catch {
    return '';
  }
}

export function hasValidVideoSolution(raw?: string): boolean {
  return Boolean(sanitizeVideoSolutionUrl(raw));
}

export function getCachedVideoDataUrl(videoId: string): string | null {
  return videoMemoryCache.get(videoId) || null;
}

export async function fetchUploadedVideoDataUrl(videoId: string): Promise<string | null> {
  const safeId = videoId.trim();
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(safeId)) return null;

  const cached = videoMemoryCache.get(safeId);
  if (cached) return cached;

  const existing = inflightVideoRequests.get(safeId);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const snap = await getDoc(doc(db, 'uploadedVideos', safeId));
      if (!snap.exists()) return null;
      const data = snap.data() as Record<string, unknown>;
      const dataUrl = typeof data.dataUrl === 'string' ? data.dataUrl : '';
      if (!/^data:video\/(mp4|webm|ogg);base64,.+/.test(dataUrl)) return null;
      videoMemoryCache.set(safeId, dataUrl);
      return dataUrl;
    } catch (err) {
      console.debug('fetchUploadedVideoDataUrl error:', err);
      return null;
    } finally {
      inflightVideoRequests.delete(safeId);
    }
  })();

  inflightVideoRequests.set(safeId, promise);
  return promise;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected video file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read video file from device.'));
    reader.readAsDataURL(file);
  });
}

export interface UploadedVideoResult {
  id: string;
  uri: string;
  sizeBytes: number;
  mimeType: string;
  fileName: string;
}

export async function uploadVideoSolutionFromFile(file: File): Promise<UploadedVideoResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in as an admin before uploading video solutions.');
  }
  const normalizedMime = (file.type || '').toLowerCase();
  if (!ALLOWED_VIDEO_MIMES.has(normalizedMime)) {
    throw new Error('Please select an MP4, WebM, or OGG video clip.');
  }
  if (file.size < 100) {
    throw new Error('The selected video file appears to be empty.');
  }
  if (file.size > MAX_UPLOADED_VIDEO_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(
      `This video is ${mb} MB. Direct upload supports short clips up to 650 KB. For longer videos, upload to YouTube (Unlisted) or Google Drive and paste the link above.`
    );
  }

  const dataUrl = await readFileAsDataUrl(file);
  if (dataUrl.length > MAX_VIDEO_DATA_URL_LENGTH || !/^data:video\/(mp4|webm|ogg);base64,.+/.test(dataUrl)) {
    throw new Error('Encoded video exceeded the safe size limit. Please paste a YouTube or Google Drive link instead.');
  }

  const id = sanitizeId(
    `vid-pyq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    'vid'
  );
  const path = `uploadedVideos/${id}`;
  const cleanName = (file.name || 'solution.mp4').trim().slice(0, 140);

  try {
    await setDoc(doc(db, 'uploadedVideos', id), {
      id,
      dataUrl,
      mimeType: normalizedMime,
      sizeBytes: file.size,
      fileName: cleanName,
      createdBy: uid.slice(0, 128),
      createdAt: serverTimestamp(),
    });

    videoMemoryCache.set(id, dataUrl);

    await writeAuditLog(
      'upload_pyq_video',
      'uploadedVideos',
      id,
      `Uploaded PYQ video solution "${cleanName}" (${Math.max(1, Math.round(file.size / 1024))} KB)`
    );

    return {
      id,
      uri: `${VIDEO_PREFIX}${id}`,
      sizeBytes: file.size,
      mimeType: normalizedMime,
      fileName: cleanName,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}
