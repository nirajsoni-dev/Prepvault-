import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class PaymentApiError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'PaymentApiError';
    this.statusCode = statusCode;
  }
}

export function isPaymentApiError(err: unknown): err is PaymentApiError {
  return err instanceof PaymentApiError || (
    typeof err === 'object' &&
    err !== null &&
    'statusCode' in err &&
    typeof (err as { statusCode?: unknown }).statusCode === 'number'
  );
}

interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  phoneNumber?: string;
}

let cachedFirebaseApiKey: string | null = null;

function getFirebaseWebApiKey(): string {
  if (cachedFirebaseApiKey) return cachedFirebaseApiKey;
  if (process.env.FIREBASE_WEB_API_KEY?.trim()) {
    cachedFirebaseApiKey = process.env.FIREBASE_WEB_API_KEY.trim();
    return cachedFirebaseApiKey;
  }
  const candidates = [
    path.resolve(__dirname, '../firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const configPath of candidates) {
    try {
      if (fs.existsSync(configPath)) {
        const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
        if (parsed.apiKey && parsed.apiKey.trim()) {
          cachedFirebaseApiKey = parsed.apiKey.trim();
          return cachedFirebaseApiKey;
        }
      }
    } catch {
      // continue checking fallback paths
    }
  }
  throw new PaymentApiError(500, 'Firebase configuration is missing on the server.');
}

function getRazorpayCredentials(): { keyId: string; keySecret: string } | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
}

export function getPaymentConfig(): { configured: boolean; provider: 'razorpay'; keyId?: string } {
  const creds = getRazorpayCredentials();
  if (!creds) {
    return { configured: false, provider: 'razorpay' };
  }
  return {
    configured: true,
    provider: 'razorpay',
    keyId: creds.keyId,
  };
}

export async function verifyFirebaseIdToken(authHeader?: string): Promise<VerifiedFirebaseUser> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new PaymentApiError(401, 'Authentication required. Please sign in and try again.');
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length < 20) {
    throw new PaymentApiError(401, 'Invalid authentication token. Please sign in again.');
  }

  const apiKey = getFirebaseWebApiKey();
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });

  if (!res.ok) {
    throw new PaymentApiError(401, 'Session expired or invalid. Please sign in again.');
  }

  const data = (await res.json()) as {
    users?: Array<{ localId?: string; email?: string; phoneNumber?: string; disabled?: boolean }>;
  };
  const user = data.users?.[0];
  if (!user || !user.localId || user.disabled) {
    throw new PaymentApiError(401, 'User account could not be verified.');
  }

  return {
    uid: user.localId,
    email: user.email,
    phoneNumber: user.phoneNumber,
  };
}

function sanitizeId(raw: unknown, label: string, maxLen = 120): string {
  if (typeof raw !== 'string') {
    throw new PaymentApiError(400, `${label} is required.`);
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen || !/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
    throw new PaymentApiError(400, `Invalid ${label}.`);
  }
  return trimmed;
}

export interface CreateOrderBody {
  courseId?: unknown;
  courseTitle?: unknown;
  amountInr?: unknown;
}

export async function createRazorpayOrder(
  body: CreateOrderBody,
  authHeader?: string
): Promise<{ orderId: string; amount: number; currency: 'INR'; keyId: string }> {
  const user = await verifyFirebaseIdToken(authHeader);

  const creds = getRazorpayCredentials();
  if (!creds) {
    throw new PaymentApiError(
      503,
      'Online payment gateway is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server environment secrets.'
    );
  }

  const courseId = sanitizeId(body?.courseId, 'course ID', 120);
  const rawTitle = typeof body?.courseTitle === 'string' ? body.courseTitle.trim().slice(0, 120) : 'Batch Enrollment';
  const amountInr = Number(body?.amountInr);

  if (!Number.isFinite(amountInr) || amountInr < 1 || amountInr > 500000) {
    throw new PaymentApiError(400, 'Amount must be between ₹1 and ₹5,00,000.');
  }

  const amountPaise = Math.round(amountInr * 100);
  const receipt = `pv_${courseId.slice(0, 12)}_${Date.now().toString(36)}`.slice(0, 40);
  const basicAuth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');

  const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${basicAuth}`,
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        courseId,
        courseTitle: rawTitle,
        userId: user.uid,
      },
    }),
  });

  const payload = (await rzpRes.json().catch(() => ({}))) as {
    id?: string;
    amount?: number;
    currency?: string;
    error?: { description?: string; reason?: string };
  };

  if (!rzpRes.ok || !payload.id) {
    const errMsg = payload?.error?.description || 'Unable to create Razorpay order. Please check gateway configuration.';
    throw new PaymentApiError(502, errMsg);
  }

  return {
    orderId: payload.id,
    amount: typeof payload.amount === 'number' ? payload.amount : amountPaise,
    currency: 'INR',
    keyId: creds.keyId,
  };
}

export interface VerifyPaymentBody {
  razorpay_order_id?: unknown;
  razorpay_payment_id?: unknown;
  razorpay_signature?: unknown;
}

export async function verifyRazorpayPayment(
  body: VerifyPaymentBody,
  authHeader?: string
): Promise<{ verified: true; orderId: string; paymentId: string }> {
  await verifyFirebaseIdToken(authHeader);

  const creds = getRazorpayCredentials();
  if (!creds) {
    throw new PaymentApiError(
      503,
      'Online payment gateway is not configured on the server.'
    );
  }

  const orderId = sanitizeId(body?.razorpay_order_id, 'order ID', 120);
  const paymentId = sanitizeId(body?.razorpay_payment_id, 'payment ID', 120);
  const signature = typeof body?.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

  if (!signature || !/^[a-f0-9]{64}$/i.test(signature)) {
    throw new PaymentApiError(400, 'Invalid payment signature format.');
  }

  const expectedHex = crypto
    .createHmac('sha256', creds.keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = Buffer.from(signature, 'hex');

  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    throw new PaymentApiError(400, 'Payment signature verification failed. Please contact support if money was deducted.');
  }

  return {
    verified: true,
    orderId,
    paymentId,
  };
}
