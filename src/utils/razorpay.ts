import { auth } from '../firebase/config';
import { apiUrl } from './apiBase';

export interface PaymentGatewayConfig {
  configured: boolean;
  provider: 'razorpay';
  keyId?: string;
}

export interface CreatedRazorpayOrder {
  orderId: string;
  amount: number;
  currency: 'INR';
  keyId: string;
}

export interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: { color?: string };
  handler: (response: RazorpaySuccessResponse) => void;
  modal?: {
    ondismiss?: () => void;
  };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => {
      open: () => void;
      on: (event: string, cb: (res: { error?: { description?: string } }) => void) => void;
    };
  }
}

let scriptPromise: Promise<boolean> | null = null;

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => {
        scriptPromise = null;
        resolve(false);
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });
  return scriptPromise;
}

export async function fetchPaymentConfig(): Promise<PaymentGatewayConfig> {
  try {
    const res = await fetch(apiUrl('/api/payments/config'), { method: 'GET' });
    if (!res.ok) return { configured: false, provider: 'razorpay' };
    const data = (await res.json()) as Partial<PaymentGatewayConfig>;
    return {
      configured: Boolean(data.configured),
      provider: 'razorpay',
      keyId: typeof data.keyId === 'string' ? data.keyId : undefined,
    };
  } catch {
    return { configured: false, provider: 'razorpay' };
  }
}

async function getBearerHeader(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to complete payment.');
  }
  const token = await user.getIdToken();
  return `Bearer ${token}`;
}

export async function createPaymentOrder(input: {
  courseId: string;
  courseTitle: string;
  amountInr: number;
}): Promise<CreatedRazorpayOrder> {
  const authHeader = await getBearerHeader();
  const res = await fetch(apiUrl('/api/payments/create-order'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify(input),
  });
  const payload = (await res.json().catch(() => ({}))) as Partial<CreatedRazorpayOrder> & { error?: string };
  if (!res.ok || !payload.orderId || !payload.keyId) {
    throw new Error(payload.error || 'Could not initialize payment order.');
  }
  return {
    orderId: payload.orderId,
    amount: Number(payload.amount || Math.round(input.amountInr * 100)),
    currency: 'INR',
    keyId: payload.keyId,
  };
}

export async function verifyPaymentSignature(response: RazorpaySuccessResponse): Promise<{
  verified: boolean;
  orderId: string;
  paymentId: string;
}> {
  const authHeader = await getBearerHeader();
  const res = await fetch(apiUrl('/api/payments/verify'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify(response),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    verified?: boolean;
    orderId?: string;
    paymentId?: string;
    error?: string;
  };
  if (!res.ok || !payload.verified || !payload.paymentId) {
    throw new Error(payload.error || 'Payment verification failed.');
  }
  return {
    verified: true,
    orderId: payload.orderId || response.razorpay_order_id,
    paymentId: payload.paymentId,
  };
}

export async function openRazorpayCheckout(params: {
  order: CreatedRazorpayOrder;
  courseTitle: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
}): Promise<RazorpaySuccessResponse> {
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    throw new Error('Could not load Razorpay checkout. Please check your internet connection.');
  }

  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: params.order.keyId,
      amount: params.order.amount,
      currency: params.order.currency,
      name: 'PrepVault',
      description: params.courseTitle,
      order_id: params.order.orderId,
      prefill: {
        name: params.userName || undefined,
        email: params.userEmail || undefined,
        contact: params.userPhone || undefined,
      },
      theme: { color: '#4f46e5' },
      handler: (response) => resolve(response),
      modal: {
        ondismiss: () => reject(new Error('Payment cancelled before completion.')),
      },
    });
    rzp.on('payment.failed', (failure) => {
      reject(new Error(failure?.error?.description || 'Payment failed. Please try again.'));
    });
    rzp.open();
  });
}
