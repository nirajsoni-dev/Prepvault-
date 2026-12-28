import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as fbSignOut,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  type ConfirmationResult,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  enableNetwork,
  doc,
  getDocFromServer,
  type Firestore,
  type FirestoreSettings,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// CRITICAL: The app will break without explicitly passing firestoreDatabaseId.
// Force plain XHR long-polling (with Fetch streams disabled) in browser environments so
// proxied/iframe/mobile networks do not stall for 10s on buffered streaming responses.
const browserFirestoreSettings: FirestoreSettings & { useFetchStreams?: boolean } = {
  experimentalForceLongPolling: true,
  experimentalLongPollingOptions: { timeoutSeconds: 15 },
  useFetchStreams: false,
};

let firestoreInstance: Firestore;
if (typeof window !== 'undefined') {
  try {
    firestoreInstance = initializeFirestore(
      app,
      browserFirestoreSettings,
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    firestoreInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
} else {
  firestoreInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}
export const db = firestoreInstance;
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// CRITICAL CONSTRAINT: Test connection to Firestore on initial boot
let connectionCheckInFlight = false;
let onlineListenerBound = false;

function ensureOnlineRecoveryListener() {
  if (onlineListenerBound || typeof window === 'undefined') return;
  onlineListenerBound = true;
  window.addEventListener('online', () => {
    void enableNetwork(db).catch(() => {});
    void testConnection(true);
  });
}

export async function testConnection(isRetry = false) {
  if (!firebaseConfig.projectId || !firebaseConfig.firestoreDatabaseId) {
    console.error('Please check your Firebase configuration.');
    return;
  }
  ensureOnlineRecoveryListener();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    console.warn('Device appears offline. Firestore will reconnect automatically when internet returns.');
    return;
  }
  if (connectionCheckInFlight) return;
  connectionCheckInFlight = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log('Firebase connection successfully verified');
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const code = (error as { code?: string })?.code;
    const isTransientOffline =
      code === 'unavailable' ||
      msg.includes('the client is offline') ||
      msg.includes("Backend didn't respond");
    if (isTransientOffline && !isRetry && typeof window !== 'undefined') {
      window.setTimeout(() => {
        void enableNetwork(db).catch(() => {});
        void testConnection(true);
      }, 2500);
      return;
    }
    if (isTransientOffline) {
      console.warn(
        'Firestore backend is temporarily unreachable; operating offline until connection returns.'
      );
    } else if (code === 'not-found') {
      console.log('Firebase connection successfully verified');
    } else {
      console.debug('Firestore connection check completed:', error);
    }
  } finally {
    connectionCheckInFlight = false;
  }
}

if (typeof window !== 'undefined') {
  ensureOnlineRecoveryListener();
  window.setTimeout(() => {
    void testConnection();
  }, 1500);
} else {
  void testConnection();
}

export {
  signInWithPopup,
  fbSignOut,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
};
export type { ConfirmationResult };
