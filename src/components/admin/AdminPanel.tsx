import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  AdminUser,
  Announcement,
  AuditLog,
  ManagedCourse,
  ManagedExamSchedule,
  ManagedTest,
  ManagedTopic,
  User,
} from '../../types';
import {
  adminFetchAdmins,
  adminFetchAllCourses,
  adminFetchAllTests,
  adminFetchAllTopics,
  adminFetchAnnouncements,
  adminFetchAuditLogs,
  adminFetchExamSchedules,
  adminFetchUsers,
  adminSeedExamSchedules,
  adminSeedStarterTests,
  adminSeedStarterTopics,
  BOOTSTRAPPED_ADMIN_EMAIL,
} from '../../firebase/adminService';
import { auth } from '../../firebase/config';
import { AdminOverview } from './AdminOverview';
import { StudentsManager } from './StudentsManager';
import { CoursesManager } from './CoursesManager';
import { CourseContentManager } from './CourseContentManager';
import { TestsManager } from './TestsManager';
import { PdfToTestConverter } from './PdfToTestConverter';
import { QuestionsManager } from './QuestionsManager';
import { TopicsManager } from './TopicsManager';
import { SchedulesManager } from './SchedulesManager';
import { AnnouncementsManager } from './AnnouncementsManager';
import { AccessAndLogsManager } from './AccessAndLogsManager';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  FileText,
  FileUp,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  Menu,
  RefreshCw,
  Shield,
  Users,
  X,
} from 'lucide-react';

type AdminTab =
  | 'overview'
  | 'students'
  | 'courses'
  | 'course_content'
  | 'tests'
  | 'pdf_import'
  | 'questions'
  | 'topics'
  | 'schedules'
  | 'announcements'
  | 'access';

const NAV_ITEMS: { id: AdminTab; label: string; icon: React.ElementType }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'courses', label: 'Courses & Series', icon: GraduationCap },
  { id: 'course_content', label: 'Course Content', icon: FolderOpen },
  { id: 'tests', label: 'Mock Tests', icon: FileText },
  { id: 'pdf_import', label: 'PDF to Test', icon: FileUp },
  { id: 'questions', label: 'Question Bank', icon: ListChecks },
  { id: 'topics', label: 'Practice Topics', icon: BookOpen },
  { id: 'schedules', label: 'Exam Schedules', icon: Calendar },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'access', label: 'Access & Logs', icon: Shield },
];

export const AdminPanel: React.FC = () => {
  const {
    isAuthReady,
    isAdmin,
    adminRole,
    isFirebaseConnected,
    signInWithGoogle,
    firebaseAuthError,
    setCurrentScreen,
    refreshCloudCatalog,
  } = useApp();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [users, setUsers] = useState<User[]>([]);
  const [courses, setCourses] = useState<ManagedCourse[]>([]);
  const [tests, setTests] = useState<ManagedTest[]>([]);
  const [topics, setTopics] = useState<ManagedTopic[]>([]);
  const [schedules, setSchedules] = useState<ManagedExamSchedule[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [seedingKey, setSeedingKey] = useState<string | null>(null);
  const [selectedQuestionTestId, setSelectedQuestionTestId] = useState('');
  const [selectedCourseForAction, setSelectedCourseForAction] = useState('');

  const [newTestNonce, setNewTestNonce] = useState(0);
  const [newAnnNonce, setNewAnnNonce] = useState(0);

  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast(prev => (prev?.msg === msg ? null : prev));
    }, 3500);
  }, []);

  const loadAllData = useCallback(async () => {
    if (!isAdmin || !auth.currentUser) return;
    setLoading(true);
    try {
      const [uList, cList, tList, topList, sList, aList, admList, logList] = await Promise.all([
        adminFetchUsers(100),
        adminFetchAllCourses(100),
        adminFetchAllTests(100),
        adminFetchAllTopics(150),
        adminFetchExamSchedules(),
        adminFetchAnnouncements(50),
        adminFetchAdmins(),
        adminFetchAuditLogs(50),
      ]);
      setUsers(uList);
      setCourses(cList);
      setTests(tList);
      setTopics(topList);
      setSchedules(sList);
      setAnnouncements(aList);
      setAdmins(admList);
      setAuditLogs(logList);
      if (tList.length > 0 && !selectedQuestionTestId) {
        setSelectedQuestionTestId(tList[0].id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load admin data from Firestore.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, selectedQuestionTestId, showToast]);

  useEffect(() => {
    if (isAuthReady && isAdmin) {
      loadAllData();
    }
  }, [isAuthReady, isAdmin, loadAllData]);

  const handleBackToApp = async () => {
    await refreshCloudCatalog();
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', window.location.pathname);
    }
    setCurrentScreen('main');
  };

  const handleSeedTests = async () => {
    setSeedingKey('tests');
    try {
      const count = await adminSeedStarterTests();
      showToast(`Seeded ${count} starter mock tests`);
      await loadAllData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to seed tests.', 'error');
    } finally {
      setSeedingKey(null);
    }
  };

  const handleSeedTopics = async () => {
    setSeedingKey('topics');
    try {
      const count = await adminSeedStarterTopics();
      showToast(`Seeded ${count} starter practice topics`);
      await loadAllData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to seed topics.', 'error');
    } finally {
      setSeedingKey(null);
    }
  };

  const handleSeedSchedules = async () => {
    setSeedingKey('schedules');
    try {
      const count = await adminSeedExamSchedules();
      showToast(`Synced ${count} exam schedules to Firestore`);
      await loadAllData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to seed schedules.', 'error');
    } finally {
      setSeedingKey(null);
    }
  };

  // Auth Readiness Loading Gate
  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600">Checking administrator session...</div>
      </div>
    );
  }

  // Strict RBAC Access Gate
  if (!isFirebaseConnected || !isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 space-y-6">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">PrepVault Admin</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isFirebaseConnected
                ? `Signed in as ${auth.currentUser?.email || 'another account'}, which does not have administrator access.`
                : `Sign in with a verified Google administrator account (${BOOTSTRAPPED_ADMIN_EMAIL} or an authorized admin) to manage live Firestore data.`}
            </p>
          </div>

          {firebaseAuthError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {firebaseAuthError}
            </p>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={async () => {
                await signInWithGoogle(true);
              }}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Sign in with Google
            </button>
            <button
              type="button"
              onClick={handleBackToApp}
              className="w-full py-2.5 px-4 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to student app
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeNav = NAV_ITEMS.find(n => n.id === activeTab) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-6 border-b border-slate-200 flex items-center justify-between shrink-0">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            PrepVault
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'pdf_import' || item.id === 'tests') {
                    setSelectedCourseForAction('');
                  }
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3 shrink-0">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {auth.currentUser?.displayName || 'Administrator'}
            </div>
            <div className="text-xs text-slate-500 truncate">
              {auth.currentUser?.email} · {adminRole === 'super_admin' ? 'Owner' : adminRole || 'Admin'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleBackToApp}
            className="w-full py-2 px-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Student app
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, concise action buttons on right */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 whitespace-nowrap">Admin</span>
              <span className="text-slate-300">/</span>
              <h1 className="font-semibold text-slate-900 whitespace-nowrap truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadAllData}
              disabled={loading}
              className="px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 overflow-y-auto p-6 lg:p-8">
          <div className="max-w-6xl mx-auto">
            {activeTab === 'overview' && (
              <AdminOverview
                users={users}
                coursesCount={courses.length}
                tests={tests}
                topics={topics}
                schedules={schedules}
                announcements={announcements}
                auditLogs={auditLogs}
                loading={loading}
                seedingKey={seedingKey}
                onNavigate={tab => setActiveTab(tab as AdminTab)}
                onSeedTests={handleSeedTests}
                onSeedTopics={handleSeedTopics}
                onSeedSchedules={handleSeedSchedules}
                onOpenNewTest={() => {
                  setSelectedCourseForAction('');
                  setActiveTab('tests');
                  setNewTestNonce(n => n + 1);
                }}
                onOpenNewAnnouncement={() => {
                  setActiveTab('announcements');
                  setNewAnnNonce(n => n + 1);
                }}
                onOpenCourses={() => setActiveTab('courses')}
                onOpenPdf={() => {
                  setSelectedCourseForAction('');
                  setActiveTab('pdf_import');
                }}
              />
            )}

            {activeTab === 'students' && (
              <StudentsManager
                users={users}
                loading={loading}
                onRefresh={loadAllData}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'courses' && (
              <CoursesManager
                courses={courses}
                tests={tests}
                loading={loading}
                onRefresh={loadAllData}
                onOpenContentForCourse={courseId => {
                  setSelectedCourseForAction(courseId);
                  setActiveTab('course_content');
                }}
                onOpenPdfForCourse={courseId => {
                  setSelectedCourseForAction(courseId);
                  setActiveTab('pdf_import');
                }}
                onOpenNewTestForCourse={courseId => {
                  setSelectedCourseForAction(courseId);
                  setActiveTab('tests');
                  setNewTestNonce(n => n + 1);
                }}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'course_content' && (
              <CourseContentManager
                courses={courses}
                defaultCourseId={selectedCourseForAction}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'tests' && (
              <TestsManager
                tests={tests}
                courses={courses}
                loading={loading}
                openCreateNonce={newTestNonce}
                defaultCourseId={selectedCourseForAction}
                onRefresh={loadAllData}
                onSeedTests={handleSeedTests}
                onOpenQuestions={testId => {
                  setSelectedQuestionTestId(testId);
                  setActiveTab('questions');
                }}
                onOpenPdf={() => {
                  setSelectedCourseForAction('');
                  setActiveTab('pdf_import');
                }}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'pdf_import' && (
              <PdfToTestConverter
                courses={courses}
                defaultCourseId={selectedCourseForAction}
                onSaved={async newTestId => {
                  await loadAllData();
                  setSelectedQuestionTestId(newTestId);
                  setSelectedCourseForAction('');
                  setActiveTab('questions');
                }}
                onToast={showToast}
              />
            )}

            {activeTab === 'questions' && (
              <QuestionsManager
                tests={tests}
                selectedTestId={selectedQuestionTestId}
                onSelectTest={setSelectedQuestionTestId}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'topics' && (
              <TopicsManager
                topics={topics}
                loading={loading}
                onRefresh={loadAllData}
                onSeedTopics={handleSeedTopics}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'schedules' && (
              <SchedulesManager
                schedules={schedules}
                loading={loading}
                onRefresh={loadAllData}
                onSeedSchedules={handleSeedSchedules}
                onToast={showToast}
              />
            )}

            {activeTab === 'announcements' && (
              <AnnouncementsManager
                announcements={announcements}
                loading={loading}
                openCreateNonce={newAnnNonce}
                onRefresh={loadAllData}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'access' && (
              <AccessAndLogsManager
                admins={admins}
                auditLogs={auditLogs}
                loading={loading}
                onRefresh={loadAllData}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}
          </div>
        </main>
      </div>

      {/* Confirmation Modal (Replaces window.confirm) */}
      {confirmState && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-900">{confirmState.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{confirmState.message}</p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await confirmState.onConfirm();
                  } finally {
                    setConfirmBusy(false);
                    setConfirmState(null);
                  }
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {confirmBusy ? 'Working...' : confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg border text-xs font-medium shadow-sm ${
            toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
};
