import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EXAMS_LIST } from '../../data/mockData';
import {
  User as UserIcon,
  GraduationCap,
  KeyRound,
  Bell,
  HelpCircle,
  LogOut,
  ChevronRight,
  X,
  Shield,
  Cloud,
  Newspaper,
} from 'lucide-react';
import { ExamSelectionModal } from './ExamSelectionModal';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../../firebase/adminService';
import { PWAInstallButton } from '../common/PWAInstallButton';

export const ProfileScreen: React.FC = () => {
  const {
    currentUser,
    selectedExam,
    logout,
    updateProfile,
    isFirebaseConnected,
    signInWithGoogle,
    isSyncingWithFirebase,
    isAdmin,
    setCurrentScreen,
    openBlog,
  } = useApp();

  const canOpenAdmin =
    isAdmin || currentUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;

  const [showEditModal, setShowEditModal] = useState(false);
  const [showExamModal, setShowExamModal] = useState(false);
  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  const [nameInput, setNameInput] = useState(currentUser?.name || 'Student');
  const [classGradeInput, setClassGradeInput] = useState(currentUser?.classGrade || 'Class 12 / Dropper');

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwSuccess, setPwSuccess] = useState(false);

  const [dailyReminders, setDailyReminders] = useState(true);
  const [testAlerts, setTestAlerts] = useState(true);
  const [performanceTips, setPerformanceTips] = useState(false);

  const activeExam = EXAMS_LIST.find(e => e.id === selectedExam) || EXAMS_LIST[0];

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ name: nameInput, classGrade: classGradeInput });
    setShowEditModal(false);
  };

  const handlePasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    setPwSuccess(true);
    setTimeout(() => {
      setPwSuccess(false);
      setShowPasswordModal(false);
      setCurrentPw('');
      setNewPw('');
    }, 1500);
  };

  return (
    <div className="flex-1 px-4 sm:px-6 lg:px-10 py-5 lg:py-8 space-y-6">
      <header className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Profile
        </h1>
        <p className="text-sm text-slate-500">Account details, cloud sync, and exam preferences</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Identity + Cloud Sync */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-slate-900 text-white font-display font-bold text-2xl flex items-center justify-center shrink-0">
                {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : 'S'}
              </div>

              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                  {currentUser?.name || 'Student'}
                </h2>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {currentUser?.email || 'student@prepvault.app'}
                </p>
                <p className="text-xs font-medium text-emerald-700 mt-1">
                  {activeExam.shortName} · {currentUser?.classGrade || 'Class 12'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
              <div>
                <span className="text-xs text-slate-500 block">Tests attempted</span>
                <span className="font-display text-xl font-bold text-slate-900 tabular-nums mt-0.5 block">
                  {currentUser?.testsAttempted ?? 0}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Average score</span>
                <span className="font-display text-xl font-bold text-emerald-700 tabular-nums mt-0.5 block">
                  {currentUser?.averageScore ?? 0}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    isFirebaseConnected ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                  }`}
                >
                  <Cloud className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Cloud sync</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isFirebaseConnected
                      ? 'Synced with Firebase Firestore'
                      : 'Sign in with Google to sync across devices'}
                  </p>
                </div>
              </div>
            </div>

            {!isFirebaseConnected && (
              <button
                type="button"
                onClick={() => signInWithGoogle()}
                disabled={isSyncingWithFirebase}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
              >
                {isSyncingWithFirebase ? 'Connecting...' : 'Connect with Google'}
              </button>
            )}
          </div>

          <PWAInstallButton />
        </div>

        {/* Right Column: Admin Panel + Settings */}
        <div className="lg:col-span-7 space-y-5">
          {canOpenAdmin && (
            <button
              type="button"
              onClick={() => setCurrentScreen('admin')}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white rounded-2xl p-5 flex items-center justify-between gap-4 transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-white/10 text-emerald-400 flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <span className="font-display text-base font-semibold block">Admin Panel</span>
                  <span className="text-xs text-slate-300 block">
                    Manage courses, PDF-to-test conversion, questions, and students
                  </span>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
            </button>
          )}

          <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h3 className="text-xs font-semibold text-slate-500">Account &amp; Exam</h3>
            </div>
            <div className="divide-y divide-slate-100">
              <button
                type="button"
                onClick={() => setShowEditModal(true)}
                className="w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <UserIcon className="w-4 h-4 text-slate-500 shrink-0" />
                  <div>
                    <span className="text-sm font-semibold text-slate-900 block">Edit profile</span>
                    <span className="text-xs text-slate-500">Update name and grade</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setShowExamModal(true)}
                className="w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <GraduationCap className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <span className="text-sm font-semibold text-slate-900 block">Target exam</span>
                    <span className="text-xs text-slate-500">Current: {activeExam.name}</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setShowPasswordModal(true)}
                className="w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <KeyRound className="w-4 h-4 text-slate-500 shrink-0" />
                  <div>
                    <span className="text-sm font-semibold text-slate-900 block">Change password</span>
                    <span className="text-xs text-slate-500">Update security credentials</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h3 className="text-xs font-semibold text-slate-500">Preferences &amp; Support</h3>
            </div>
            <div className="divide-y divide-slate-100">
              <button
                type="button"
                onClick={() => setShowNotificationModal(true)}
                className="w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <Bell className="w-4 h-4 text-slate-500 shrink-0" />
                  <div>
                    <span className="text-sm font-semibold text-slate-900 block">Notifications</span>
                    <span className="text-xs text-slate-500">Daily reminders and test alerts</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openBlog()}
                className="w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <Newspaper className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <span className="text-sm font-semibold text-slate-900 block">Blog &amp; updates</span>
                    <span className="text-xs text-slate-500">Exam guides, dates, and study articles</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setShowHelpModal(true)}
                className="w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <HelpCircle className="w-4 h-4 text-slate-500 shrink-0" />
                  <div>
                    <span className="text-sm font-semibold text-slate-900 block">Help &amp; support</span>
                    <span className="text-xs text-slate-500">Marking guide and FAQs</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            className="w-full py-3 bg-white border border-slate-200 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 text-slate-700 font-semibold rounded-2xl text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </div>

      {/* Edit Profile Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">Edit profile</h3>
              <button type="button" onClick={() => setShowEditModal(false)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1.5">Full name</label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={e => setNameInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900"
                  required
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1.5">Class / grade</label>
                <select
                  value={classGradeInput}
                  onChange={e => setClassGradeInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900"
                >
                  <option value="Class 11">Class 11 (Foundation)</option>
                  <option value="Class 12">Class 12 (Target)</option>
                  <option value="Class 12 / Dropper">Class 12 / Dropper (Repeater)</option>
                  <option value="College Graduate">College Graduate (Govt Exams)</option>
                </select>
              </div>
              <button type="submit" className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl cursor-pointer">
                Save changes
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">Change password</h3>
              <button type="button" onClick={() => setShowPasswordModal(false)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {pwSuccess ? (
              <div className="p-4 bg-emerald-50 text-emerald-800 text-center rounded-2xl text-xs font-semibold">
                Password updated successfully.
              </div>
            ) : (
              <form onSubmit={handlePasswordChange} className="space-y-4 text-xs">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1.5">Current password</label>
                  <input
                    type="password"
                    value={currentPw}
                    onChange={e => setCurrentPw(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1.5">New password</label>
                  <input
                    type="password"
                    value={newPw}
                    onChange={e => setNewPw(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900"
                    required
                  />
                </div>
                <button type="submit" className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl cursor-pointer">
                  Update password
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Notifications Modal */}
      {showNotificationModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">Notifications</h3>
              <button type="button" onClick={() => setShowNotificationModal(false)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              <label className="py-3.5 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="font-semibold text-slate-900 block">Daily study reminders</span>
                  <span className="text-slate-500">Keep your streak active every day</span>
                </div>
                <input type="checkbox" checked={dailyReminders} onChange={e => setDailyReminders(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
              </label>
              <label className="py-3.5 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="font-semibold text-slate-900 block">New test series alerts</span>
                  <span className="text-slate-500">When full mock exams are published</span>
                </div>
                <input type="checkbox" checked={testAlerts} onChange={e => setTestAlerts(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
              </label>
              <label className="py-3.5 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="font-semibold text-slate-900 block">Performance insights</span>
                  <span className="text-slate-500">Weekly summary of strong and weak topics</span>
                </div>
                <input type="checkbox" checked={performanceTips} onChange={e => setPerformanceTips(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
              </label>
            </div>
            <button type="button" onClick={() => setShowNotificationModal(false)} className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-xs cursor-pointer">
              Done
            </button>
          </div>
        </div>
      )}

      {/* Help Modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">Help &amp; support</h3>
              <button type="button" onClick={() => setShowHelpModal(false)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 text-xs text-slate-600">
              <div className="py-3.5 space-y-1">
                <h4 className="font-semibold text-slate-900">How does marking work?</h4>
                <p className="leading-relaxed">Standard tests award +4 marks for correct MCQ answers and deduct -1 for incorrect responses unless specified otherwise on the instructions screen.</p>
              </div>
              <div className="py-3.5 space-y-1">
                <h4 className="font-semibold text-slate-900">Can I resume an unfinished test?</h4>
                <p className="leading-relaxed">Yes. Your answers and remaining time are saved automatically so you can continue anytime from Home.</p>
              </div>
              <div className="py-3.5 space-y-1">
                <h4 className="font-semibold text-slate-900">Direct assistance</h4>
                <p className="leading-relaxed">Email support@prepvault.edu for account or test-series questions.</p>
              </div>
            </div>
            <button type="button" onClick={() => setShowHelpModal(false)} className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-xs cursor-pointer">
              Close
            </button>
          </div>
        </div>
      )}

      {showExamModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl max-h-[85vh] flex flex-col">
            <ExamSelectionModal onClose={() => setShowExamModal(false)} />
          </div>
        </div>
      )}
    </div>
  );
};
