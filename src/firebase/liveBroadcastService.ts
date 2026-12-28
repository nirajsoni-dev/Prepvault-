import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './config';
import { generateSafeId, writeAuditLog } from './adminService';
import {
  LiveBroadcastPeer,
  LiveBroadcastSession,
  LiveBroadcastSource,
} from '../types';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const RTC_ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

function formatTs(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return null;
}

function mapSessionDoc(
  id: string,
  courseId: string,
  itemId: string,
  data: Record<string, unknown>
): LiveBroadcastSession {
  const src = data.sourceMode;
  const sourceMode: LiveBroadcastSource =
    src === 'screen' || src === 'board' ? src : 'camera';
  return {
    id: String(data.id || id),
    courseId: String(data.courseId || courseId),
    itemId: String(data.itemId || itemId),
    hostUid: String(data.hostUid || ''),
    hostName: String(data.hostName || 'Teacher'),
    sourceMode,
    isActive: Boolean(data.isActive),
    viewerCount: Math.max(0, Number(data.viewerCount) || 0),
    micMuted: Boolean(data.micMuted),
    camOff: Boolean(data.camOff),
    announcement: typeof data.announcement === 'string' ? data.announcement : undefined,
    startedAt: formatTs(data.startedAt),
    endedAt: formatTs(data.endedAt),
    updatedAt: formatTs(data.updatedAt),
  };
}

function mapPeerDoc(viewerUid: string, data: Record<string, unknown>): LiveBroadcastPeer {
  const st = data.status;
  const status: LiveBroadcastPeer['status'] =
    st === 'offered' || st === 'answered' || st === 'connected' ? st : 'joining';
  return {
    viewerUid: String(data.viewerUid || viewerUid),
    viewerName: String(data.viewerName || 'Student'),
    status,
    offerSdp: typeof data.offerSdp === 'string' ? data.offerSdp : undefined,
    answerSdp: typeof data.answerSdp === 'string' ? data.answerSdp : undefined,
    hostCandidatesJson:
      typeof data.hostCandidatesJson === 'string' ? data.hostCandidatesJson : undefined,
    viewerCandidatesJson:
      typeof data.viewerCandidatesJson === 'string' ? data.viewerCandidatesJson : undefined,
    createdAt: formatTs(data.createdAt),
    updatedAt: formatTs(data.updatedAt),
  };
}

/**
 * Creates a brand-new native live broadcast session and flips the lecture item to LIVE.
 */
export async function startNativeLiveSession(
  courseId: string,
  itemId: string,
  lectureTitle: string,
  hostName: string,
  sourceMode: LiveBroadcastSource,
  micMuted: boolean,
  camOff: boolean
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Must be signed in as admin to start broadcast.');
  const sessionId = generateSafeId('live');
  const sessionPath = `courses/${courseId}/items/${itemId}/liveSessions/${sessionId}`;
  try {
    await setDoc(doc(db, 'courses', courseId, 'items', itemId, 'liveSessions', sessionId), {
      id: sessionId,
      courseId,
      itemId,
      hostUid: user.uid,
      hostName: (hostName.trim() || user.displayName || 'Teacher').slice(0, 100),
      sourceMode,
      isActive: true,
      viewerCount: 0,
      micMuted: Boolean(micMuted),
      camOff: Boolean(camOff),
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'courses', courseId, 'items', itemId), {
      isLive: true,
      liveStatus: 'live',
      broadcastMode: 'native',
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'live_broadcast_start',
      'courseItem',
      itemId,
      `Started native live broadcast: "${lectureTitle}" (${sourceMode})`
    );
    return sessionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, sessionPath);
    throw error;
  }
}

export async function updateNativeLiveSession(
  courseId: string,
  itemId: string,
  sessionId: string,
  updates: Partial<Pick<LiveBroadcastSession, 'sourceMode' | 'viewerCount' | 'micMuted' | 'camOff' | 'announcement'>>
): Promise<void> {
  if (!courseId || !itemId || !sessionId) return;
  const path = `courses/${courseId}/items/${itemId}/liveSessions/${sessionId}`;
  try {
    const clean: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.sourceMode !== undefined) clean.sourceMode = updates.sourceMode;
    if (updates.viewerCount !== undefined) {
      clean.viewerCount = Math.max(0, Math.min(5000, Math.round(updates.viewerCount)));
    }
    if (updates.micMuted !== undefined) clean.micMuted = Boolean(updates.micMuted);
    if (updates.camOff !== undefined) clean.camOff = Boolean(updates.camOff);
    if (updates.announcement !== undefined) {
      clean.announcement = updates.announcement.trim().slice(0, 240);
    }
    await updateDoc(
      doc(db, 'courses', courseId, 'items', itemId, 'liveSessions', sessionId),
      clean
    );
  } catch (error) {
    console.debug('updateNativeLiveSession skipped:', path, error);
  }
}

export async function endNativeLiveSession(
  courseId: string,
  itemId: string,
  sessionId: string | null,
  lectureTitle: string
): Promise<void> {
  try {
    if (sessionId && ID_PATTERN.test(sessionId)) {
      await updateDoc(
        doc(db, 'courses', courseId, 'items', itemId, 'liveSessions', sessionId),
        {
          isActive: false,
          viewerCount: 0,
          endedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      ).catch(() => {});
    }
    await updateDoc(doc(db, 'courses', courseId, 'items', itemId), {
      isLive: true,
      liveStatus: 'ended',
      broadcastMode: 'native',
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      'live_broadcast_end',
      'courseItem',
      itemId,
      `Ended native live broadcast: "${lectureTitle}"`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `courses/${courseId}/items/${itemId}`);
    throw error;
  }
}

export function subscribeLatestLiveSession(
  courseId: string,
  itemId: string,
  onUpdate: (session: LiveBroadcastSession | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!courseId || !itemId || !ID_PATTERN.test(courseId) || !ID_PATTERN.test(itemId)) {
    onUpdate(null);
    return () => {};
  }
  const q = query(
    collection(db, 'courses', courseId, 'items', itemId, 'liveSessions'),
    orderBy('startedAt', 'desc'),
    limit(1)
  );
  return onSnapshot(
    q,
    snap => {
      if (snap.empty) {
        onUpdate(null);
        return;
      }
      const d = snap.docs[0];
      onUpdate(mapSessionDoc(d.id, courseId, itemId, d.data() as Record<string, unknown>));
    },
    error => {
      console.debug('subscribeLatestLiveSession error:', error);
      onError?.(error instanceof Error ? error : new Error('Failed to load live broadcast state.'));
    }
  );
}

/**
 * Host subscribes to joining/connected viewer signaling documents.
 */
export function subscribeLivePeers(
  courseId: string,
  itemId: string,
  sessionId: string,
  onUpdate: (peers: LiveBroadcastPeer[]) => void
): Unsubscribe {
  if (!courseId || !itemId || !sessionId) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'courses', courseId, 'items', itemId, 'liveSessions', sessionId, 'peers'),
    limit(60)
  );
  return onSnapshot(
    q,
    snap => {
      onUpdate(
        snap.docs.map(d => mapPeerDoc(d.id, d.data() as Record<string, unknown>))
      );
    },
    error => {
      console.debug('subscribeLivePeers error:', error);
    }
  );
}

/**
 * Viewer creates their private signaling record so the host can send an SDP Offer.
 */
export async function joinLiveSessionAsViewer(
  courseId: string,
  itemId: string,
  sessionId: string,
  viewerName: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to watch the live broadcast.');
  const path = `courses/${courseId}/items/${itemId}/liveSessions/${sessionId}/peers/${user.uid}`;
  try {
    await setDoc(
      doc(db, 'courses', courseId, 'items', itemId, 'liveSessions', sessionId, 'peers', user.uid),
      {
        viewerUid: user.uid,
        viewerName: (viewerName.trim() || user.displayName || 'Student').slice(0, 100),
        status: 'joining',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export function subscribeOwnLivePeer(
  courseId: string,
  itemId: string,
  sessionId: string,
  viewerUid: string,
  onUpdate: (peer: LiveBroadcastPeer | null) => void
): Unsubscribe {
  if (!courseId || !itemId || !sessionId || !viewerUid) {
    onUpdate(null);
    return () => {};
  }
  const ref = doc(
    db,
    'courses',
    courseId,
    'items',
    itemId,
    'liveSessions',
    sessionId,
    'peers',
    viewerUid
  );
  return onSnapshot(
    ref,
    snap => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(mapPeerDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    error => {
      console.debug('subscribeOwnLivePeer error:', error);
    }
  );
}

export async function hostUpdatePeerSignal(
  courseId: string,
  itemId: string,
  sessionId: string,
  viewerUid: string,
  data: { offerSdp?: string; hostCandidatesJson?: string; status?: LiveBroadcastPeer['status'] }
): Promise<void> {
  const path = `courses/${courseId}/items/${itemId}/liveSessions/${sessionId}/peers/${viewerUid}`;
  try {
    const clean: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (data.offerSdp !== undefined) clean.offerSdp = data.offerSdp.slice(0, 24000);
    if (data.hostCandidatesJson !== undefined) {
      clean.hostCandidatesJson = data.hostCandidatesJson.slice(0, 16000);
    }
    if (data.status !== undefined) clean.status = data.status;
    await updateDoc(
      doc(db, 'courses', courseId, 'items', itemId, 'liveSessions', sessionId, 'peers', viewerUid),
      clean
    );
  } catch (error) {
    console.debug('hostUpdatePeerSignal skipped:', path, error);
  }
}

export async function viewerUpdatePeerSignal(
  courseId: string,
  itemId: string,
  sessionId: string,
  viewerUid: string,
  data: { answerSdp?: string; viewerCandidatesJson?: string; status?: LiveBroadcastPeer['status'] }
): Promise<void> {
  const path = `courses/${courseId}/items/${itemId}/liveSessions/${sessionId}/peers/${viewerUid}`;
  try {
    const clean: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (data.answerSdp !== undefined) clean.answerSdp = data.answerSdp.slice(0, 24000);
    if (data.viewerCandidatesJson !== undefined) {
      clean.viewerCandidatesJson = data.viewerCandidatesJson.slice(0, 16000);
    }
    if (data.status !== undefined) clean.status = data.status;
    await updateDoc(
      doc(db, 'courses', courseId, 'items', itemId, 'liveSessions', sessionId, 'peers', viewerUid),
      clean
    );
  } catch (error) {
    console.debug('viewerUpdatePeerSignal skipped:', path, error);
  }
}

export async function leaveLiveSessionPeer(
  courseId: string,
  itemId: string,
  sessionId: string,
  viewerUid: string
): Promise<void> {
  if (!courseId || !itemId || !sessionId || !viewerUid) return;
  try {
    await deleteDoc(
      doc(db, 'courses', courseId, 'items', itemId, 'liveSessions', sessionId, 'peers', viewerUid)
    );
  } catch {
    // Ignore cleanup errors when session has already closed
  }
}
