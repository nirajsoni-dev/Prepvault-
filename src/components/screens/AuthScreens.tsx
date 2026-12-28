import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Logo } from '../common/Logo';
import { EXAMS_LIST } from '../../data/mockData';
import { ExamType } from '../../types';
import { STUDENT_CLASS_OPTIONS, isValidPhoneE164, normalizePhoneE164 } from '../../utils/identifiers';
import authStudyEditorial from '../../assets/images/auth_study_editorial.jpg';
import {
  Mail,
  Lock,
  User as UserIcon,
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  Eye,
  EyeOff,
  AlertCircle,
  Smartphone,
  AtSign,
  KeyRound,
  Copy,
  Check,
  ShieldCheck,
} from 'lucide-react';

type LoginMethodTab = 'otp' | 'password';

export const AuthScreens: React.FC = () => {
  const {
    currentScreen,
    setCurrentScreen,
    selectedExam,
    signInWithGoogle,
    loginWithUsernameOrEmail,
    signupWithUsernameOrEmail,
    completePhoneRegistration,
    cancelPendingPhoneSignup,
    pendingPhoneSignup,
    sendPasswordReset,
    sendMobileOtp,
    verifyMobileOtp,
    resetMobileOtp,
    clearAuthError,
    isSyncingWithFirebase,
    firebaseAuthError,
  } = useApp();

  const [loginTab, setLoginTab] = useState<LoginMethodTab>('password');

  // Username / Email + Password state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Mobile OTP state
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpDisplayName, setOtpDisplayName] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [useVisibleRecaptcha, setUseVisibleRecaptcha] = useState(false);
  const [suggestVisibleRecaptcha, setSuggestVisibleRecaptcha] = useState(false);

  // Signup state
  const [fullName, setFullName] = useState('');
  const [signupUsername, setSignupUsername] = useState('');
  const [signupCountryCode, setSignupCountryCode] = useState('+91');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [targetExam, setTargetExam] = useState<ExamType>(selectedExam || 'jee-main');
  const [classGrade, setClassGrade] = useState<string>('Class 12');
  const [showSignupPassword, setShowSignupPassword] = useState(false);

  // Forgot password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer(prev => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  useEffect(() => {
    return () => {
      resetMobileOtp();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const normalizePhoneForCountry = (raw: string, code: string): string => {
    let digits = raw.replace(/\D/g, '');
    const codeDigits = code.replace(/\D/g, '');
    // Strip accidental duplicated country code when user pastes e.g. +919876543210 or 919876543210
    if (codeDigits && digits.startsWith(codeDigits) && digits.length > 10) {
      digits = digits.slice(codeDigits.length);
    }
    // Strip leading trunk 0 for national format like 09876543210
    if (code === '+91' && digits.length === 11 && digits.startsWith('0')) {
      digits = digits.slice(1);
    }
    return digits;
  };

  const switchScreen = (next: 'login' | 'signup' | 'forgot_password') => {
    setErrorMsg(null);
    setSuggestVisibleRecaptcha(false);
    clearAuthError();
    if (next !== 'login') {
      resetMobileOtp();
      setOtpSent(false);
    }
    setCurrentScreen(next);
  };

  const handlePasswordLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginIdentifier.trim()) {
      setErrorMsg('Please enter your username or email.');
      return;
    }
    if (!loginPassword) {
      setErrorMsg('Please enter your password.');
      return;
    }
    setErrorMsg(null);
    try {
      await loginWithUsernameOrEmail(loginIdentifier, loginPassword);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    }
  };

  const handleSendOtp = async (e?: React.FormEvent, forceVisible?: boolean) => {
    e?.preventDefault();
    const digits = normalizePhoneForCountry(phoneDigits, countryCode);
    setPhoneDigits(digits);
    if (countryCode === '+91' && digits.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (digits.length < 7 || digits.length > 12) {
      setErrorMsg('Please enter a valid mobile number.');
      return;
    }
    setErrorMsg(null);
    clearAuthError();
    const visible = forceVisible ?? useVisibleRecaptcha;
    const containerId = visible ? 'recaptcha-visible-slot' : 'recaptcha-container';
    const fullE164 = `${countryCode}${digits}`;
    try {
      await sendMobileOtp(fullE164, containerId, { visible });
      setOtpSent(true);
      setOtpCode('');
      setSuggestVisibleRecaptcha(false);
      setResendTimer(45);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const shouldOfferVisible =
        !visible &&
        (code === 'auth/captcha-check-failed' ||
          code === 'auth/invalid-app-credential' ||
          code === 'auth/missing-app-credential' ||
          code === 'auth/invalid-recaptcha-token' ||
          code === 'auth/missing-recaptcha-token' ||
          code === 'auth/internal-error' ||
          code === 'auth/network-request-failed');
      if (shouldOfferVisible) {
        setSuggestVisibleRecaptcha(true);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Could not send OTP.');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otpCode.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setErrorMsg('Enter the 6-digit OTP sent to your phone.');
      return;
    }
    setErrorMsg(null);
    try {
      await verifyMobileOtp(cleanOtp, otpDisplayName.trim() || undefined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OTP verification failed.');
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    const cleanHandle = signupUsername.trim().toLowerCase().replace(/^@/, '');
    if (!/^[a-z0-9_.-]{3,32}$/.test(cleanHandle)) {
      setErrorMsg('Username must be 3–32 characters using letters, numbers, _, ., or -.');
      return;
    }
    if (signupEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signupEmail.trim())) {
      setErrorMsg('Please enter a valid email address or leave email blank.');
      return;
    }

    if (pendingPhoneSignup) {
      setErrorMsg(null);
      try {
        await completePhoneRegistration({
          fullName,
          username: cleanHandle,
          email: signupEmail.trim() || undefined,
          exam: targetExam,
          classGrade,
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not complete registration.');
      }
      return;
    }

    const normalizedPhone = normalizePhoneE164(signupPhone, signupCountryCode);
    if (signupCountryCode === '+91' && normalizePhoneForCountry(signupPhone, signupCountryCode).length !== 10) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!isValidPhoneE164(normalizedPhone)) {
      setErrorMsg('Please enter a valid mobile number.');
      return;
    }
    if (signupPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (signupPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setErrorMsg(null);
    try {
      await signupWithUsernameOrEmail({
        fullName,
        username: cleanHandle,
        email: signupEmail.trim() || undefined,
        phoneNumber: normalizedPhone,
        password: signupPassword,
        exam: targetExam,
        classGrade,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create account.');
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim() || !resetEmail.includes('@')) {
      setErrorMsg('Please enter the email address linked to your account.');
      return;
    }
    setErrorMsg(null);
    try {
      await sendPasswordReset(resetEmail);
      setResetSent(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send reset email.');
    }
  };

  const displayError = errorMsg || firebaseAuthError;

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Left Form Panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-6 sm:px-10 lg:px-14 py-8 min-h-screen bg-[#F6F7F9]">
        <div className="flex items-center justify-between">
          <Logo size="md" />
        </div>

        {/* Invisible reCAPTCHA mount target for Firebase Phone OTP */}
        <div id="recaptcha-container" />

        <div className="w-full max-w-sm mx-auto my-auto py-8">
          {displayError && (
            <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-rose-800 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-2 min-w-0 flex-1">
                <p className="leading-relaxed">{displayError}</p>
                {displayError.includes('not authorized') && typeof window !== 'undefined' && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(window.location.hostname).then(() => {
                        setCopiedDomain(true);
                        setTimeout(() => setCopiedDomain(false), 2000);
                      }).catch(() => {});
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-rose-200 hover:border-rose-300 rounded-lg text-[11px] font-mono font-semibold text-rose-900 cursor-pointer max-w-full"
                  >
                    {copiedDomain ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    )}
                    <span className="truncate">{copiedDomain ? 'Copied domain!' : window.location.hostname}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* LOGIN */}
          {currentScreen === 'login' && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                  Welcome back
                </h1>
                <p className="text-sm text-slate-500">
                  Sign in with Google, mobile OTP, or username & password.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  signInWithGoogle();
                }}
                disabled={isSyncingWithFirebase}
                className="w-full py-3 px-4 bg-white hover:bg-slate-50 text-slate-800 font-semibold rounded-xl text-xs flex items-center justify-center gap-2.5 border border-slate-200 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isSyncingWithFirebase ? (
                  <span className="inline-block w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                )}
                <span>{isSyncingWithFirebase ? 'Connecting...' : 'Continue with Google'}</span>
              </button>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center text-xs text-slate-400">
                  <span className="bg-[#F6F7F9] px-3">or sign in with</span>
                </div>
              </div>

              {/* Method switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/70 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setLoginTab('otp');
                    setErrorMsg(null);
                    clearAuthError();
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    loginTab === 'otp'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Mobile OTP
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginTab('password');
                    setErrorMsg(null);
                    setSuggestVisibleRecaptcha(false);
                    resetMobileOtp();
                    clearAuthError();
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    loginTab === 'password'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Username / Password
                </button>
              </div>

              {/* MOBILE OTP TAB */}
              {loginTab === 'otp' && (
                <div className="space-y-4">
                  {/* Visible checkbox reCAPTCHA target when fallback is enabled */}
                  <div
                    id="recaptcha-visible-slot"
                    className={useVisibleRecaptcha ? 'flex justify-center min-h-[78px]' : 'hidden'}
                  />

                  {!otpSent ? (
                    <form onSubmit={e => handleSendOtp(e)} className="space-y-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-slate-700">
                          Mobile number
                        </label>
                        <div className="flex gap-2">
                          <select
                            value={countryCode}
                            onChange={e => setCountryCode(e.target.value)}
                            aria-label="Country code"
                            className="w-20 px-2.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-xl text-slate-900 focus:border-emerald-500 focus:outline-none"
                          >
                            <option value="+91">+91</option>
                            <option value="+1">+1</option>
                            <option value="+44">+44</option>
                            <option value="+971">+971</option>
                          </select>
                          <div className="relative flex-1">
                            <Smartphone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="tel"
                              inputMode="numeric"
                              value={phoneDigits}
                              onChange={e => {
                                const cleaned = normalizePhoneForCountry(e.target.value, countryCode);
                                setPhoneDigits(cleaned.slice(0, countryCode === '+91' ? 10 : 12));
                              }}
                              placeholder={countryCode === '+91' ? '9876543210' : 'Mobile number'}
                              className="w-full pl-10 pr-4 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-xl focus:border-emerald-500 focus:outline-none text-slate-900"
                              required
                            />
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          We will send a 6-digit verification code via SMS.
                        </p>
                      </div>

                      {suggestVisibleRecaptcha && !useVisibleRecaptcha && (
                        <button
                          type="button"
                          onClick={() => {
                            setUseVisibleRecaptcha(true);
                            setSuggestVisibleRecaptcha(false);
                            requestAnimationFrame(() => {
                              requestAnimationFrame(() => {
                                handleSendOtp(undefined, true);
                              });
                            });
                          }}
                          disabled={isSyncingWithFirebase}
                          className="w-full py-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-semibold rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-60"
                        >
                          Verify with checkbox reCAPTCHA &amp; send OTP
                        </button>
                      )}

                      <button
                        type="submit"
                        disabled={isSyncingWithFirebase}
                        className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {isSyncingWithFirebase ? 'Sending OTP...' : 'Send OTP'}
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <button
                          type="button"
                          onClick={() => {
                            resetMobileOtp();
                            setUseVisibleRecaptcha(prev => !prev);
                            setSuggestVisibleRecaptcha(false);
                            setErrorMsg(null);
                            clearAuthError();
                          }}
                          className="hover:text-slate-800 underline underline-offset-2 cursor-pointer"
                        >
                          {useVisibleRecaptcha ? 'Switch to invisible check' : 'Trouble? Use checkbox check'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyOtp} className="space-y-4">
                      <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-900">
                        <span className="font-mono font-semibold">
                          OTP sent to {countryCode} {phoneDigits}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            resetMobileOtp();
                            setOtpSent(false);
                            setOtpCode('');
                            setErrorMsg(null);
                            clearAuthError();
                          }}
                          className="text-emerald-700 font-semibold hover:underline cursor-pointer"
                        >
                          Change
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-slate-700">
                          6-digit OTP
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={otpCode}
                          onChange={e => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="• • • • • •"
                          className="w-full px-4 py-2.5 text-center tracking-[0.45em] font-mono text-lg font-bold bg-white border border-slate-200 rounded-xl focus:border-emerald-500 focus:outline-none text-slate-900"
                          required
                        />
                      </div>

                      <p className="text-[11px] text-slate-500">
                        Existing users go straight to Home. New numbers continue to Create Account.
                      </p>

                      <button
                        type="submit"
                        disabled={isSyncingWithFirebase}
                        className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {isSyncingWithFirebase ? 'Verifying...' : 'Verify OTP'}
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <div className="text-center text-xs text-slate-500">
                        {resendTimer > 0 ? (
                          <span>Resend OTP in <strong className="font-mono text-slate-800">{resendTimer}s</strong></span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSendOtp(undefined)}
                            disabled={isSyncingWithFirebase}
                            className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                          >
                            Resend OTP
                          </button>
                        )}
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* USERNAME / EMAIL + PASSWORD TAB */}
              {loginTab === 'password' && (
                <form onSubmit={handlePasswordLoginSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Username or email
                    </label>
                    <div className="relative">
                      <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        autoCapitalize="none"
                        autoCorrect="off"
                        value={loginIdentifier}
                        onChange={e => setLoginIdentifier(e.target.value)}
                        placeholder="rahul_jee or student@example.com"
                        className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:border-emerald-500 focus:outline-none text-slate-900"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700">Password</label>
                      <button
                        type="button"
                        onClick={() => switchScreen('forgot_password')}
                        className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
                      >
                        Forgot?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showLoginPassword ? 'text' : 'password'}
                        value={loginPassword}
                        onChange={e => setLoginPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:border-emerald-500 focus:outline-none text-slate-900"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword(!showLoginPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label="Toggle password visibility"
                      >
                        {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSyncingWithFirebase}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isSyncingWithFirebase ? 'Signing in...' : 'Sign in'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              <p className="text-center text-xs text-slate-500">
                New to PrepVault?{' '}
                <button
                  type="button"
                  onClick={() => switchScreen('signup')}
                  className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  Create account
                </button>
              </p>
            </div>
          )}

          {/* SIGNUP */}
          {currentScreen === 'signup' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                  {pendingPhoneSignup ? 'Complete account' : 'Create account'}
                </h1>
                <p className="text-sm text-slate-500">
                  {pendingPhoneSignup
                    ? 'This mobile number is new. Fill in your details to finish setting up your profile.'
                    : 'Register with your mobile number and start preparing right away.'}
                </p>
              </div>

              {pendingPhoneSignup ? (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2 text-emerald-900">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-emerald-700">Mobile verified via OTP</p>
                      <p className="text-xs font-mono font-bold truncate">{pendingPhoneSignup.phoneNumber}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      cancelPendingPhoneSignup();
                    }}
                    className="text-[11px] font-semibold text-emerald-700 hover:underline shrink-0 cursor-pointer"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => signInWithGoogle()}
                  disabled={isSyncingWithFirebase}
                  className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-800 font-semibold rounded-xl text-xs flex items-center justify-center gap-2.5 border border-slate-200 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <span>{isSyncingWithFirebase ? 'Connecting...' : 'Sign up with Google'}</span>
                </button>
              )}

              <form onSubmit={handleSignupSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full name *</label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={e => setFullName(e.target.value)}
                      placeholder="Aryan Sharma"
                      className="w-full pl-10 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 focus:border-emerald-500 focus:outline-none"
                      required
                    />
                  </div>
                </div>

                {!pendingPhoneSignup && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile number *</label>
                    <div className="flex gap-2">
                      <select
                        value={signupCountryCode}
                        onChange={e => setSignupCountryCode(e.target.value)}
                        aria-label="Country code"
                        className="w-20 px-2.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-xl text-slate-900 focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="+91">+91</option>
                        <option value="+1">+1</option>
                        <option value="+44">+44</option>
                        <option value="+971">+971</option>
                      </select>
                      <div className="relative flex-1">
                        <Smartphone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="tel"
                          inputMode="numeric"
                          value={signupPhone}
                          onChange={e => {
                            const cleaned = normalizePhoneForCountry(e.target.value, signupCountryCode);
                            setSignupPhone(cleaned.slice(0, signupCountryCode === '+91' ? 10 : 12));
                          }}
                          placeholder={signupCountryCode === '+91' ? '9876543210' : 'Mobile number'}
                          className="w-full pl-10 pr-3 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-xl text-slate-900 focus:border-emerald-500 focus:outline-none"
                          required
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Username * <span className="font-normal text-slate-400">(lowercase, unique)</span>
                  </label>
                  <div className="relative">
                    <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      autoCapitalize="none"
                      autoCorrect="off"
                      value={signupUsername}
                      onChange={e => setSignupUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32))}
                      placeholder="aryan_jee26"
                      className="w-full pl-10 pr-3 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-xl text-slate-900 focus:border-emerald-500 focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email <span className="font-normal text-slate-400">(optional, for password reset)</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={signupEmail}
                      onChange={e => setSignupEmail(e.target.value)}
                      placeholder="student@example.com"
                      className="w-full pl-10 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Target exam</label>
                    <div className="relative">
                      <GraduationCap className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={targetExam}
                        onChange={e => setTargetExam(e.target.value as ExamType)}
                        className="w-full pl-9 pr-2 py-2.5 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:border-emerald-500 focus:outline-none"
                      >
                        {EXAMS_LIST.map(exam => (
                          <option key={exam.id} value={exam.id}>
                            {exam.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Class</label>
                    <select
                      value={classGrade}
                      onChange={e => setClassGrade(e.target.value)}
                      className="w-full px-3 py-2.5 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:border-emerald-500 focus:outline-none"
                    >
                      {STUDENT_CLASS_OPTIONS.map(cls => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {!pendingPhoneSignup && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Password *</label>
                      <div className="relative">
                        <input
                          type={showSignupPassword ? 'text' : 'password'}
                          value={signupPassword}
                          onChange={e => setSignupPassword(e.target.value)}
                          placeholder="Min 6 chars"
                          className="w-full px-3 pr-9 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 focus:border-emerald-500 focus:outline-none"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignupPassword(!showSignupPassword)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          aria-label="Toggle password"
                        >
                          {showSignupPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm *</label>
                      <input
                        type={showSignupPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                        placeholder="Re-type"
                        className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 focus:border-emerald-500 focus:outline-none"
                        required
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSyncingWithFirebase}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSyncingWithFirebase
                    ? (pendingPhoneSignup ? 'Saving profile...' : 'Creating account...')
                    : (pendingPhoneSignup ? 'Complete registration' : 'Create account')}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {!pendingPhoneSignup ? (
                <p className="text-center text-xs text-slate-500">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchScreen('login')}
                    className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                  >
                    Sign in
                  </button>
                </p>
              ) : (
                <p className="text-center text-xs text-slate-500">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      cancelPendingPhoneSignup();
                    }}
                    className="font-semibold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                  >
                    Sign in with a different number
                  </button>
                </p>
              )}
            </div>
          )}

          {/* FORGOT PASSWORD */}
          {currentScreen === 'forgot_password' && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                  Reset password
                </h1>
                <p className="text-sm text-slate-500">
                  Enter your registered email to receive a password reset link.
                </p>
              </div>

              {resetSent ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                  <h2 className="font-display text-base font-bold text-slate-900">Reset email sent</h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Check <strong className="text-slate-800">{resetEmail}</strong> (and spam folder) to reset your password.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setResetSent(false);
                      switchScreen('login');
                    }}
                    className="w-full py-2.5 bg-slate-900 text-white text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    Back to sign in
                  </button>
                </div>
              ) : (
                <form onSubmit={handleResetSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">Email</label>
                    <input
                      type="email"
                      value={resetEmail}
                      onChange={e => setResetEmail(e.target.value)}
                      placeholder="student@example.com"
                      className="w-full px-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 focus:border-emerald-500 focus:outline-none"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSyncingWithFirebase}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm cursor-pointer disabled:opacity-60"
                  >
                    {isSyncingWithFirebase ? 'Sending...' : 'Send reset link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchScreen('login')}
                    className="w-full py-2 text-xs text-slate-500 hover:text-slate-900 font-medium cursor-pointer"
                  >
                    Back to sign in
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        <p className="text-xs text-slate-400">
          PrepVault · Practice, measure, improve.
        </p>
      </div>

      {/* Right Editorial Photography Panel (Desktop) */}
      <div className="hidden lg:block lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-slate-900">
        {!imgFailed && (
          <img
            src={authStudyEditorial}
            alt="Calm sunlit study desk with grid notebook and pen"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
        <div className="absolute bottom-12 left-12 right-12 max-w-lg text-white space-y-3">
          <h2 className="font-display text-3xl xl:text-4xl font-bold tracking-tight leading-tight text-balance">
            Built for calm, disciplined exam preparation.
          </h2>
          <p className="text-sm text-slate-200 leading-relaxed">
            Full-length CBT mock tests, structured courses, chapter-wise drills, and clear accuracy trends across every subject.
          </p>
        </div>
      </div>
    </div>
  );
};
