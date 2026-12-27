import React, { useEffect, useMemo, useState } from 'react';
import { ManagedCourse, PaymentMethod } from '../../types';
import { useApp } from '../../context/AppContext';
import { formatCourseExamsLabel } from '../../utils/courseMeta';
import {
  createPaymentOrder,
  fetchPaymentConfig,
  openRazorpayCheckout,
  PaymentGatewayConfig,
  verifyPaymentSignature,
} from '../../utils/razorpay';
import {
  AlertCircle,
  Check,
  Copy,
  CreditCard,
  Loader2,
  ShieldCheck,
  Smartphone,
  Tag,
  X,
} from 'lucide-react';

export interface CheckoutConfirmPayload {
  paymentMethod: PaymentMethod;
  status: 'active' | 'pending';
  couponCode?: string;
  discountApplied: number;
  originalPrice: number;
  pricePaid: number;
  paymentId?: string;
  gatewayOrderId?: string;
  utrNumber?: string;
}

interface CourseCheckoutModalProps {
  course: ManagedCourse;
  busy: boolean;
  onConfirm: (payload: CheckoutConfirmPayload) => Promise<void>;
  onClose: () => void;
}

export const CourseCheckoutModal: React.FC<CourseCheckoutModalProps> = ({
  course,
  busy,
  onConfirm,
  onClose,
}) => {
  const { currentUser } = useApp();
  const hasUpiOption = Boolean(course.upiId && course.upiId.trim().length >= 5);

  const [selectedTab, setSelectedTab] = useState<'razorpay' | 'upi'>('razorpay');
  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig | null>(null);
  const [checkingGateway, setCheckingGateway] = useState(true);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  const [copiedUpi, setCopiedUpi] = useState(false);
  const [utrInput, setUtrInput] = useState('');
  const [processingPayment, setProcessingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setCheckingGateway(true);
    fetchPaymentConfig()
      .then(cfg => {
        if (!cancelled) {
          setGatewayConfig(cfg);
          if (!cfg.configured && hasUpiOption) {
            setSelectedTab('upi');
          }
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingGateway(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hasUpiOption]);

  const mrp = Math.max(course.price, course.originalPrice || course.price);
  const batchDiscount = Math.max(0, mrp - course.price);
  const couponPercent =
    appliedCoupon && course.couponCode && course.couponDiscountPercent
      ? Math.max(0, Math.min(90, course.couponDiscountPercent))
      : 0;
  const couponDiscount = Math.round((course.price * couponPercent) / 100);
  const finalPayable = Math.max(0, course.price - couponDiscount);
  const totalDiscount = batchDiscount + couponDiscount;

  const examLabel = useMemo(() => formatCourseExamsLabel(course), [course]);

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    setCouponError(null);
    if (!code) return;
    if (
      course.couponCode &&
      course.couponDiscountPercent &&
      code === course.couponCode.trim().toUpperCase()
    ) {
      setAppliedCoupon(code);
      setCouponError(null);
    } else {
      setAppliedCoupon(null);
      setCouponError('Invalid coupon code for this batch.');
    }
  };

  const handleCopyUpi = async () => {
    if (!course.upiId) return;
    try {
      await navigator.clipboard.writeText(course.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleRazorpayPay = async () => {
    setPaymentError(null);
    if (finalPayable <= 0) {
      await onConfirm({
        paymentMethod: 'free',
        status: 'active',
        couponCode: appliedCoupon || undefined,
        discountApplied: totalDiscount,
        originalPrice: mrp,
        pricePaid: 0,
      });
      return;
    }

    setProcessingPayment(true);
    try {
      const order = await createPaymentOrder({
        courseId: course.id,
        courseTitle: course.title,
        amountInr: finalPayable,
      });
      const rzpResponse = await openRazorpayCheckout({
        order,
        courseTitle: course.title,
        userName: currentUser?.name,
        userEmail: currentUser?.email && !currentUser.email.endsWith('@users.prepvault.app')
          ? currentUser.email
          : undefined,
        userPhone: currentUser?.phoneNumber,
      });
      const verified = await verifyPaymentSignature(rzpResponse);
      await onConfirm({
        paymentMethod: 'razorpay',
        status: 'active',
        couponCode: appliedCoupon || undefined,
        discountApplied: totalDiscount,
        originalPrice: mrp,
        pricePaid: finalPayable,
        paymentId: verified.paymentId,
        gatewayOrderId: verified.orderId,
      });
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Payment could not be completed.');
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleUpiSubmit = async () => {
    setPaymentError(null);
    const cleanUtr = utrInput.trim().replace(/\s+/g, '');
    if (cleanUtr.length < 8) {
      setPaymentError('Please enter your valid UPI Transaction / UTR number (minimum 8 characters).');
      return;
    }
    setProcessingPayment(true);
    try {
      await onConfirm({
        paymentMethod: 'upi',
        status: 'pending',
        couponCode: appliedCoupon || undefined,
        discountApplied: totalDiscount,
        originalPrice: mrp,
        pricePaid: finalPayable,
        utrNumber: cleanUtr,
      });
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Could not submit payment reference.');
    } finally {
      setProcessingPayment(false);
    }
  };

  const isBusy = busy || processingPayment;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xl max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Complete Batch Enrollment
            </h3>
            <p className="text-[11px] text-slate-500">
              Secure checkout · encrypted payment verification
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
            aria-label="Close checkout"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Batch summary */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/70 space-y-1">
            <div className="text-[11px] font-medium text-slate-500">
              {examLabel}
              {course.durationLabel ? ` · ${course.durationLabel}` : ''}
              {course.batchTag ? ` · ${course.batchTag}` : ''}
            </div>
            <div className="text-sm font-bold text-slate-900 leading-snug">{course.title}</div>
            {course.teacherSubtitle && (
              <div className="text-xs text-slate-500">{course.teacherSubtitle}</div>
            )}
          </div>

          {/* Coupon code */}
          {course.couponCode && (course.couponDiscountPercent || 0) > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-emerald-600" />
                Apply coupon code
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={32}
                  value={couponInput}
                  onChange={e => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter code"
                  className="flex-1 h-10 px-3 text-xs font-mono uppercase bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  className="h-10 px-4 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                >
                  Apply
                </button>
              </div>
              {appliedCoupon && (
                <div className="flex items-center justify-between text-xs text-emerald-700 font-medium">
                  <span>
                    Coupon {appliedCoupon} applied ({couponPercent}% extra off)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedCoupon(null);
                      setCouponInput('');
                    }}
                    className="text-slate-500 hover:text-slate-800 underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
              {couponError && <p className="text-xs text-rose-600">{couponError}</p>}
            </div>
          )}

          {/* Price breakdown */}
          <div className="border-y border-slate-100 py-3 space-y-2 text-xs tabular-nums">
            <div className="flex items-center justify-between text-slate-600">
              <span>Batch MRP</span>
              <span className="font-mono">₹{mrp.toLocaleString('en-IN')}</span>
            </div>
            {batchDiscount > 0 && (
              <div className="flex items-center justify-between text-emerald-700">
                <span>Batch Discount</span>
                <span className="font-mono">-₹{batchDiscount.toLocaleString('en-IN')}</span>
              </div>
            )}
            {couponDiscount > 0 && (
              <div className="flex items-center justify-between text-emerald-700">
                <span>Coupon ({appliedCoupon})</span>
                <span className="font-mono">-₹{couponDiscount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-sm font-bold text-slate-900">
              <span>Total Payable</span>
              <span className="font-mono text-base">₹{finalPayable.toLocaleString('en-IN')}</span>
            </div>
          </div>

          {/* Payment method selector */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">Choose payment method</p>
            <div className={`grid gap-2 ${hasUpiOption ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <button
                type="button"
                onClick={() => {
                  setSelectedTab('razorpay');
                  setPaymentError(null);
                }}
                className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                  selectedTab === 'razorpay'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>Online Pay (UPI / Card)</span>
              </button>

              {hasUpiOption && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTab('upi');
                    setPaymentError(null);
                  }}
                  className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                    selectedTab === 'upi'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Direct UPI Transfer</span>
                </button>
              )}
            </div>
          </div>

          {/* Razorpay section */}
          {selectedTab === 'razorpay' && (
            <div className="space-y-3">
              {checkingGateway ? (
                <div className="flex items-center gap-2 text-xs text-slate-500 p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Checking payment gateway status...</span>
                </div>
              ) : gatewayConfig?.configured ? (
                <div className="flex items-start gap-2 text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                  <span>
                    Pay securely via Razorpay using UPI, Credit/Debit Card, Netbanking, or Wallet. Batch unlocks automatically after payment verification.
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    Online payment gateway is awaiting setup. Add <code className="font-mono font-semibold">RAZORPAY_KEY_ID</code> and <code className="font-mono font-semibold">RAZORPAY_KEY_SECRET</code> in server environment secrets to accept instant online payments
                    {hasUpiOption ? ', or use Direct UPI Transfer.' : '.'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Direct UPI UTR section */}
          {selectedTab === 'upi' && hasUpiOption && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500">Official UPI ID</div>
                  <div className="text-xs font-mono font-semibold text-slate-900 truncate">
                    {course.upiId}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copiedUpi ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedUpi ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  UPI Transaction / UTR Number
                </label>
                <input
                  type="text"
                  maxLength={64}
                  value={utrInput}
                  onChange={e => setUtrInput(e.target.value)}
                  placeholder="Enter 12-digit UTR after paying ₹..."
                  className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                />
                <p className="text-[11px] text-slate-500">
                  Your order will be marked pending and unlocked once admin verifies your UPI transaction.
                </p>
              </div>
            </div>
          )}

          {paymentError && (
            <div className="flex items-start gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl p-3">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{paymentError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={
              isBusy ||
              course.enrollmentsEnabled === false ||
              (selectedTab === 'razorpay' && finalPayable > 0 && !gatewayConfig?.configured)
            }
            onClick={selectedTab === 'razorpay' ? handleRazorpayPay : handleUpiSubmit}
            className="w-full h-11 bg-slate-900 hover:bg-emerald-600 text-white text-sm font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-55 inline-flex items-center justify-center gap-2"
          >
            {isBusy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{selectedTab === 'razorpay' ? 'Processing payment...' : 'Submitting UTR...'}</span>
              </>
            ) : course.enrollmentsEnabled === false ? (
              'Enrollments Paused'
            ) : finalPayable <= 0 ? (
              'Complete Free Enrollment'
            ) : selectedTab === 'razorpay' ? (
              `Pay ₹${finalPayable.toLocaleString('en-IN')} Securely`
            ) : (
              `Submit UTR · ₹${finalPayable.toLocaleString('en-IN')}`
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
