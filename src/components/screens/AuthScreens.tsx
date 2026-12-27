import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Logo } from '../common/Logo';
import { EXAMS_LIST } from '../../data/mockData';
import { ExamType } from '../../types';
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
} from 'lucide-react';

export const AuthScreens: React.FC = () => {
  const {
    currentScreen,
    setCurrentScreen,
    login,
    signup,
    selectedExam,
    signInWithGoogle,
    isSyncingWithFirebase,
    firebaseAuthError,
  } = useApp();

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [fullName, setFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [targetExam, setTargetExam] = useState<ExamType>(selectedExam || 'jee-main');
  const [showSignupPassword] = useState(false);

  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim()) {
      setErrorMsg('Please enter your email');
      return;
    }
    if (!loginPassword) {
      setErrorMsg('Please enter your password');
      return;
    }
    setErrorMsg(null);
    login(loginEmail);
  };

  const handleSignupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setErrorMsg('Please enter your full name');
      return;
    }
    if (!signupEmail.trim() || !signupEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address');
      return;
    }
    if (signupPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters');
      return;
    }
    if (signupPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match');
      return;
    }
    setErrorMsg(null);
    signup(fullName, signupEmail, targetExam);
  };

  const handleResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim() || !resetEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address');
      return;
    }
    setErrorMsg(null);
    setResetSent(true);
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Left Form Panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-6 sm:px-10 lg:px-14 py-8 min-h-screen bg-[#F6F7F9]">
        <div className="flex items-center justify-between">
          <Logo size="md" />
        </div>

        <div className="w-full max-w-sm mx-auto my-auto py-8">
          {(errorMsg || firebaseAuthError) && (
            <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-rose-800 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg || firebaseAuthError}</span>
            </div>
          )}

          {/* LOGIN */}
          {currentScreen === 'login' && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                  Welcome back
                </h1>
                <p className="text-sm text-slate-500">
                  Sign in to access your synced mock tests and progress.
                </p>
              </div>

              <button
                type="button"
                onClick={() => signInWithGoogle()}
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
                  <span className="bg-[#F6F7F9] px-3">or email</span>
                </div>
              </div>

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Email</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={loginEmail}
                      onChange={e => setLoginEmail(e.target.value)}
                      placeholder="student@example.com"
                      className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:border-emerald-500 text-slate-900"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">Password</label>
                    <button
                      type="button"
                      onClick={() => { setErrorMsg(null); setCurrentScreen('forgot_password'); }}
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
                      className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:border-emerald-500 text-slate-900"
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
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  Sign in
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <p className="text-center text-xs text-slate-500">
                New to PrepVault?{' '}
                <button
                  type="button"
                  onClick={() => { setErrorMsg(null); setCurrentScreen('signup'); }}
                  className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  Create account
                </button>
              </p>
            </div>
          )}

          {/* SIGNUP */}
          {currentScreen === 'signup' && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                  Create account
                </h1>
                <p className="text-sm text-slate-500">
                  Choose your target exam and begin practicing.
                </p>
              </div>

              <button
                type="button"
                onClick={() => signInWithGoogle()}
                disabled={isSyncingWithFirebase}
                className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-800 font-semibold rounded-xl text-xs flex items-center justify-center gap-2.5 border border-slate-200 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <span>{isSyncingWithFirebase ? 'Connecting...' : 'Sign up with Google'}</span>
              </button>

              <form onSubmit={handleSignupSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full name</label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={e => setFullName(e.target.value)}
                      placeholder="Aryan Sharma"
                      className="w-full pl-10 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={signupEmail}
                      onChange={e => setSignupEmail(e.target.value)}
                      placeholder="student@example.com"
                      className="w-full pl-10 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Target exam</label>
                  <div className="relative">
                    <GraduationCap className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={targetExam}
                      onChange={e => setTargetExam(e.target.value as ExamType)}
                      className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900"
                    >
                      {EXAMS_LIST.map(exam => (
                        <option key={exam.id} value={exam.id}>
                          {exam.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                    <input
                      type={showSignupPassword ? 'text' : 'password'}
                      value={signupPassword}
                      onChange={e => setSignupPassword(e.target.value)}
                      placeholder="Min 6 chars"
                      className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm</label>
                    <input
                      type={showSignupPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      placeholder="Re-type"
                      className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  Create account
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <p className="text-center text-xs text-slate-500">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => { setErrorMsg(null); setCurrentScreen('login'); }}
                  className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </p>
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
                  Enter your email to receive recovery instructions.
                </p>
              </div>

              {resetSent ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                  <h2 className="font-display text-base font-bold text-slate-900">Instructions sent</h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Check <strong className="text-slate-800">{resetEmail}</strong> to finish resetting your password.
                  </p>
                  <button
                    type="button"
                    onClick={() => { setResetSent(false); setCurrentScreen('login'); }}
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
                      className="w-full px-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm cursor-pointer"
                  >
                    Send instructions
                  </button>
                  <button
                    type="button"
                    onClick={() => { setErrorMsg(null); setCurrentScreen('login'); }}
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
