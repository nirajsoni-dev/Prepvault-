import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  AdminTab,
  AdminUser,
  Announcement,
  AuditLog,
  BlogPost,
  CustomClassLevel,
  CustomExamCategory,
  CustomRoleDefinition,
  EnrollmentOrder,
  HomeBanner,
  ManagedCourse,
  ManagedExamSchedule,
  ManagedSubject,
  ManagedTest,
  ManagedTopic,
  PyqQuestion,
  StaffMember,
  User,
  XpLevel,
} from '../../types';
import {
  formatExamShortNames,
  formatScopeBadge,
  getAccessibleExams,
  getAllowedTabsForScope,
  getRoleDefinition,
  isExamRestrictedScope,
} from '../../utils/rbac';
import {
  adminFetchAdmins,
  adminFetchAllCourses,
  adminFetchAllLiveLectures,
  adminFetchAllPyqs,
  adminFetchAllTests,
  adminFetchAllTestSubjects,
  adminFetchAllTopics,
  adminFetchAllXpLevels,
  adminFetchAnnouncements,
  adminFetchAuditLogs,
  adminFetchExamSchedules,
  adminFetchOrders,
  adminFetchStaffMembers,
  adminFetchUsers,
  adminSeedExamSchedules,
  adminSeedStarterTests,
  adminSeedStarterTopics,
  adminSeedStarterXpLevels,
  BOOTSTRAPPED_ADMIN_EMAIL,
  fetchCustomRoles,
  fetchPublishedCourses,
} from '../../firebase/adminService';
import { adminFetchAllBlogPosts, fetchPublishedBlogPosts } from '../../firebase/blogService';
import { adminFetchAllHomeBanners } from '../../firebase/bannerService';
import {
  fetchCustomClassLevels,
  fetchCustomExamCategories,
} from '../../firebase/academicCatalogService';
import { auth } from '../../firebase/config';
import { AdminOverview } from './AdminOverview';
import { LiveClassesManager } from './LiveClassesManager';
import { OrdersManager } from './OrdersManager';
import { StudentsManager } from './StudentsManager';
import { CoursesManager } from './CoursesManager';
import { CourseContentManager } from './CourseContentManager';
import { TestsManager } from './TestsManager';
import { PdfToTestConverter } from './PdfToTestConverter';
import { QuestionsManager } from './QuestionsManager';
import { TopicsManager } from './TopicsManager';
import { PyqManager } from './PyqManager';
import { SchedulesManager } from './SchedulesManager';
import { AnnouncementsManager } from './AnnouncementsManager';
import { HomeBannersManager } from './HomeBannersManager';
import { BlogsManager } from './BlogsManager';
import { XpLevelsManager } from './XpLevelsManager';
import { AcademicCatalogManager } from './AcademicCatalogManager';
import { AccessAndLogsManager } from './AccessAndLogsManager';
import {
  Archive,
  ArrowLeft,
  BookOpen,
  Calendar,
  FileText,
  FileUp,
  FolderOpen,
  GraduationCap,
  Images,
  Layers,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  Menu,
  Newspaper,
  Radio,
  Receipt,
  RefreshCw,
  Shield,
  Trophy,
  Users,
  X,
} from 'lucide-react';



const NAV_GROUPS: {
  label: string;
  items: { id: AdminTab; label: string; icon: React.ElementType }[];
}[] = [
  {
    label: 'Command',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'live_classes', label: 'Live Classes', icon: Radio },
    ],
  },
  {
    label: 'Batches & Content',
    items: [
      { id: 'courses', label: 'Batches & Pricing', icon: GraduationCap },
      { id: 'course_content', label: 'Course Content', icon: FolderOpen },
      { id: 'tests', label: 'Mock Tests', icon: FileText },
      { id: 'pdf_import', label: 'PDF to Test', icon: FileUp },
      { id: 'questions', label: 'Question Bank', icon: ListChecks },
      { id: 'topics', label: 'Practice Topics', icon: BookOpen },
      { id: 'pyqs', label: 'PYQ Bank', icon: Archive },
      { id: 'catalog', label: 'Target Exams & Classes', icon: Layers },
    ],
  },
  {
    label: 'Students & Revenue',
    items: [
      { id: 'orders', label: 'Orders & Revenue', icon: Receipt },
      { id: 'students', label: 'Students', icon: Users },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'schedules', label: 'Exam Schedules', icon: Calendar },
      { id: 'announcements', label: 'Announcements', icon: Megaphone },
      { id: 'banners', label: 'Home Banners', icon: Images },
      { id: 'blogs', label: 'Blog Posts', icon: Newspaper },
      { id: 'xp_levels', label: 'XP Hub Levels', icon: Trophy },
      { id: 'access', label: 'Team, Roles & Logs', icon: Shield },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap(g => g.items);

export const AdminPanel: React.FC = () => {
  const {
    isAuthReady,
    isAdmin,
    adminScope,
    isFirebaseConnected,
    signInWithGoogle,
    firebaseAuthError,
    setCurrentScreen,
    openBlog,
    refreshCloudCatalog,
  } = useApp();

  const roleDef = useMemo(
    () => getRoleDefinition(adminScope.role, adminScope.customRole),
    [adminScope.role, adminScope.customRoleId, adminScope.customRole]
  );
  const allowedTabs = useMemo(
    () => getAllowedTabsForScope(adminScope),
    [adminScope.role, adminScope.customRoleId, adminScope.customRole]
  );
  const assignedExamsKey = adminScope.assignedExams.join(',');
  const isExamRestricted = useMemo(
    () => isExamRestrictedScope(adminScope),
    [adminScope.role, adminScope.customRoleId, adminScope.customRole, assignedExamsKey]
  );
  const allowedExamIds = useMemo(
    () => (isExamRestricted ? getAccessibleExams(adminScope) : undefined),
    [isExamRestricted, adminScope.role, adminScope.customRoleId, adminScope.customRole, assignedExamsKey]
  );
  const visibleNavGroups = useMemo(
    () =>
      NAV_GROUPS.map(g => ({
        ...g,
        items: g.items.filter(item => allowedTabs.includes(item.id)),
      })).filter(g => g.items.length > 0),
    [allowedTabs]
  );
  const visibleNavItems = useMemo(() => visibleNavGroups.flatMap(g => g.items), [visibleNavGroups]);
  const isGlobalRole = adminScope.role === 'super_admin' || adminScope.role === 'admin';

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (isAdmin && !allowedTabs.includes(activeTab) && allowedTabs.length > 0) {
      setActiveTab(allowedTabs[0]);
    }
  }, [isAdmin, activeTab, allowedTabs]);

  const [users, setUsers] = useState<User[]>([]);
  const [courses, setCourses] = useState<ManagedCourse[]>([]);
  const [orders, setOrders] = useState<EnrollmentOrder[]>([]);
  const [liveNowCount, setLiveNowCount] = useState(0);
  const [tests, setTests] = useState<ManagedTest[]>([]);
  const [topics, setTopics] = useState<ManagedTopic[]>([]);
  const [testSubjects, setTestSubjects] = useState<ManagedSubject[]>([]);
  const [pyqs, setPyqs] = useState<PyqQuestion[]>([]);
  const [schedules, setSchedules] = useState<ManagedExamSchedule[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [homeBanners, setHomeBanners] = useState<HomeBanner[]>([]);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [xpLevels, setXpLevels] = useState<XpLevel[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [customRoles, setCustomRoles] = useState<CustomRoleDefinition[]>([]);
  const [customClasses, setCustomClasses] = useState<CustomClassLevel[]>([]);
  const [customExamCategories, setCustomExamCategories] = useState<CustomExamCategory[]>([]);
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
      const role = adminScope.role;
      const scopeArg = isExamRestricted && allowedExamIds && allowedExamIds.length > 0
        ? allowedExamIds
        : undefined;
      const canFetchUsers =
        isGlobalRole ||
        role === 'finance_manager' ||
        role === 'support_agent' ||
        role === 'community_manager' ||
        role === 'analyst' ||
        Boolean(role === 'custom' && (roleDef.canManageStudents || roleDef.canManageOrders || roleDef.canManageAnnouncements));
      const canFetchOrders =
        isGlobalRole ||
        role === 'finance_manager' ||
        role === 'support_agent' ||
        role === 'analyst' ||
        Boolean(role === 'custom' && roleDef.canManageOrders);
      const canFetchBanners = allowedTabs.includes('banners');
      const canFetchCourses =
        allowedTabs.includes('courses') ||
        allowedTabs.includes('course_content') ||
        allowedTabs.includes('live_classes') ||
        allowedTabs.includes('xp_levels') ||
        (allowedTabs.includes('announcements') && role !== 'support_agent');
      const canFetchTests = allowedTabs.includes('tests') || allowedTabs.includes('questions');
      const canFetchTopics = allowedTabs.includes('topics');
      const canFetchSubjects = allowedTabs.includes('tests') || allowedTabs.includes('pyqs');
      const canFetchPyqs = allowedTabs.includes('pyqs');
      const canFetchSchedules = allowedTabs.includes('schedules');
      const canFetchAnnouncements = allowedTabs.includes('announcements');
      const canFetchBlogs = allowedTabs.includes('blogs');
      const canFetchXp = allowedTabs.includes('xp_levels');

      const [uList, cList, tList, topList, sList, aList, admList, logList, oList, xpList, roleList, subjList, pyqList, staffList, blogList, bannerList, clsList, examCatList] = await Promise.all([
        canFetchUsers ? adminFetchUsers(100).catch(() => []) : Promise.resolve([]),
        canFetchCourses
          ? adminFetchAllCourses(100, scopeArg).catch(() => [])
          : canFetchBanners
            ? fetchPublishedCourses(100).catch(() => [])
            : Promise.resolve([]),
        canFetchTests ? adminFetchAllTests(100, scopeArg).catch(() => []) : Promise.resolve([]),
        canFetchTopics ? adminFetchAllTopics(150, scopeArg).catch(() => []) : Promise.resolve([]),
        canFetchSchedules ? adminFetchExamSchedules(scopeArg).catch(() => []) : Promise.resolve([]),
        canFetchAnnouncements ? adminFetchAnnouncements(50, scopeArg).catch(() => []) : Promise.resolve([]),
        isGlobalRole ? adminFetchAdmins().catch(() => []) : Promise.resolve([]),
        isGlobalRole ? adminFetchAuditLogs(50).catch(() => []) : Promise.resolve([]),
        canFetchOrders ? adminFetchOrders(200).catch(() => []) : Promise.resolve([]),
        canFetchXp ? adminFetchAllXpLevels(150, scopeArg).catch(() => []) : Promise.resolve([]),
        isGlobalRole ? fetchCustomRoles().catch(() => []) : Promise.resolve([]),
        canFetchSubjects ? adminFetchAllTestSubjects(120).catch(() => []) : Promise.resolve([]),
        canFetchPyqs ? adminFetchAllPyqs(scopeArg, 400).catch(() => []) : Promise.resolve([]),
        isGlobalRole ? adminFetchStaffMembers(200).catch(() => []) : Promise.resolve([]),
        canFetchBlogs
          ? adminFetchAllBlogPosts(120, scopeArg).catch(() => [])
          : canFetchBanners
            ? fetchPublishedBlogPosts(60).catch(() => [])
            : Promise.resolve([]),
        canFetchBanners ? adminFetchAllHomeBanners(40, scopeArg).catch(() => []) : Promise.resolve([]),
        fetchCustomClassLevels().catch(() => []),
        fetchCustomExamCategories().catch(() => []),
      ]);
      setUsers(uList);
      setCourses(cList);
      setTests(tList);
      setTopics(topList);
      setSchedules(sList);
      setAnnouncements(aList);
      setAdmins(admList);
      setAuditLogs(logList);
      setOrders(oList);
      setXpLevels(xpList);
      setCustomRoles(roleList);
      setTestSubjects(subjList);
      setPyqs(pyqList);
      setStaffMembers(staffList);
      setBlogPosts(blogList);
      setHomeBanners(bannerList);
      setCustomClasses(clsList);
      setCustomExamCategories(examCatList);
      if (tList.length > 0 && !selectedQuestionTestId) {
        setSelectedQuestionTestId(tList[0].id);
      }
      if (allowedTabs.includes('live_classes') || allowedTabs.includes('overview')) {
        adminFetchAllLiveLectures(cList)
          .then(allLive => {
            setLiveNowCount(allLive.filter(r => r.item.liveStatus === 'live').length);
          })
          .catch(() => {});
      } else {
        setLiveNowCount(0);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load admin data from Firestore.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, adminScope.role, roleDef, isExamRestricted, isGlobalRole, allowedExamIds, allowedTabs, selectedQuestionTestId, showToast]);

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

  const handleSeedXpLevels = async (examId: 'global' | Parameters<typeof adminSeedStarterXpLevels>[0] = 'global') => {
    setSeedingKey('xp_levels');
    try {
      const count = await adminSeedStarterXpLevels(examId);
      showToast(`Loaded ${count} default XP Hub levels`);
      await loadAllData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load default XP levels.', 'error');
    } finally {
      setSeedingKey(null);
    }
  };

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <div className="text-sm text-slate-600">Checking administrator session...</div>
      </div>
    );
  }

  if (!isFirebaseConnected || !isAdmin) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 space-y-6">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-[#0F172A] text-white flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <h1 className="font-display text-xl font-bold text-slate-900 tracking-tight">PrepVault Admin</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isFirebaseConnected
                ? `Signed in as ${auth.currentUser?.email || 'another account'}, which does not have administrator access.`
                : `Sign in with a verified Google administrator account (${BOOTSTRAPPED_ADMIN_EMAIL} or an authorized admin) to manage live data.`}
            </p>
          </div>

          {firebaseAuthError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
              {firebaseAuthError}
            </p>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={async () => {
                await signInWithGoogle(true);
              }}
              className="w-full h-11 px-4 bg-[#0F172A] hover:bg-emerald-600 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Sign in with Google
            </button>
            <button
              type="button"
              onClick={handleBackToApp}
              className="w-full h-11 px-4 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to student app
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeNav = visibleNavItems.find(n => n.id === activeTab) || visibleNavItems[0] || ALL_NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Modern Dark Command Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0F172A] text-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500 text-slate-950 flex items-center justify-center font-display font-bold text-sm">
              PV
            </div>
            <div className="leading-tight">
              <div className="font-display text-sm font-bold text-white">PrepVault</div>
              <div className="text-[11px] text-slate-400">Admin Console</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {visibleNavGroups.map(group => (
            <div key={group.label} className="space-y-1">
              <div className="px-3 text-[11px] font-medium text-slate-500">{group.label}</div>
              {group.items.map(item => {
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
                    className={`w-full px-3 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-white/10 text-white'
                        : 'text-slate-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-400' : 'text-slate-500'}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'live_classes' && liveNowCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-400 shrink-0 tabular-nums">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                        {liveNowCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3 shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="text-xs font-semibold text-white truncate">
              {auth.currentUser?.displayName || 'Administrator'}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {auth.currentUser?.email}
            </div>
            <div className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-semibold text-emerald-300 max-w-full truncate">
              {formatScopeBadge(adminScope)}
            </div>
          </div>
          <button
            type="button"
            onClick={handleBackToApp}
            className="w-full h-9 px-3 bg-white/10 hover:bg-white/15 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Student app
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-sm border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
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
              <span className="text-slate-400 whitespace-nowrap">Admin</span>
              <span className="text-slate-300">/</span>
              <h1 className="font-display font-bold text-slate-900 whitespace-nowrap truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {liveNowCount > 0 && activeTab !== 'live_classes' && (
              <button
                type="button"
                onClick={() => setActiveTab('live_classes')}
                className="h-9 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                {liveNowCount} Live
              </button>
            )}
            <button
              type="button"
              onClick={loadAllData}
              disabled={loading}
              className="h-9 px-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="max-w-6xl mx-auto space-y-5">
            {(isExamRestricted || roleDef.isReadOnly) && (
              <div
                className={`rounded-xl border px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                  roleDef.isReadOnly
                    ? 'bg-slate-100 border-slate-200 text-slate-700'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <span>
                  <strong>{roleDef.label}</strong>
                  {isExamRestricted
                    ? ` · Scoped strictly to: ${formatExamShortNames(allowedExamIds)}`
                    : ''}
                  {roleDef.isReadOnly ? ' · Read-only viewing permissions' : ''}
                </span>
                {!roleDef.canDeleteContent && !roleDef.isReadOnly && (
                  <span className="text-[11px] opacity-80">Delete disabled for this role</span>
                )}
              </div>
            )}

            {activeTab === 'overview' && (
              <AdminOverview
                users={users}
                coursesCount={courses.length}
                liveNowCount={liveNowCount}
                orders={orders}
                tests={tests}
                topics={topics}
                schedules={schedules}
                announcements={announcements}
                auditLogs={auditLogs}
                loading={loading}
                seedingKey={seedingKey}
                allowedTabs={allowedTabs}
                allowedExamIds={allowedExamIds}
                roleLabel={roleDef.shortLabel}
                scopeSummary={
                  isExamRestricted
                    ? `Showing data strictly for ${formatExamShortNames(allowedExamIds)}.`
                    : roleDef.description
                }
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

            {activeTab === 'live_classes' && (
              <LiveClassesManager
                courses={courses}
                canEndLiveClasses={roleDef.canEndLiveClasses}
                onToast={showToast}
                onOpenCourseContent={courseId => {
                  setSelectedCourseForAction(courseId);
                  setActiveTab('course_content');
                }}
                onLiveCountChange={setLiveNowCount}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersManager
                orders={orders}
                courses={courses}
                users={users}
                loading={loading}
                onRefresh={loadAllData}
                onToast={showToast}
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
                staffMembers={staffMembers}
                customClasses={customClasses}
                loading={loading}
                allowedExamIds={allowedExamIds}
                canDelete={roleDef.canDeleteContent}
                canManageTeachers={roleDef.canManageTeachers}
                isReadOnly={!roleDef.canEditContent}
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
                canEndLiveClasses={roleDef.canEndLiveClasses}
                onRefreshCourses={loadAllData}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'tests' && (
              <TestsManager
                tests={tests}
                courses={courses}
                subjects={testSubjects}
                loading={loading}
                allowedExamIds={allowedExamIds}
                canDelete={roleDef.canDeleteContent}
                isReadOnly={!roleDef.canEditContent}
                openCreateNonce={newTestNonce}
                defaultCourseId={selectedCourseForAction}
                onRefresh={loadAllData}
                onRefreshSubjects={loadAllData}
                onRefreshTestTabs={refreshCloudCatalog}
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
                allowedExamIds={allowedExamIds}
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
                allowedExamIds={allowedExamIds}
                canDelete={roleDef.canDeleteContent}
                onRefresh={loadAllData}
                onSeedTopics={handleSeedTopics}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'pyqs' && (
              <PyqManager
                pyqs={pyqs}
                subjects={testSubjects}
                customClasses={customClasses}
                loading={loading}
                allowedExamIds={allowedExamIds}
                canDelete={roleDef.canDeleteContent}
                isReadOnly={!roleDef.canEditContent}
                onRefresh={loadAllData}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'catalog' && (
              <AcademicCatalogManager
                customClasses={customClasses}
                customExamCategories={customExamCategories}
                isReadOnly={!roleDef.canEditContent}
                onRefresh={async () => {
                  await loadAllData();
                  await refreshCloudCatalog();
                }}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'schedules' && (
              <SchedulesManager
                schedules={schedules}
                loading={loading}
                allowedExamIds={allowedExamIds}
                onRefresh={loadAllData}
                onSeedSchedules={handleSeedSchedules}
                onToast={showToast}
              />
            )}

            {activeTab === 'announcements' && (
              <AnnouncementsManager
                announcements={announcements}
                courses={courses}
                users={users}
                loading={loading}
                allowedExamIds={allowedExamIds}
                allowAllTarget={!isExamRestricted}
                canUseBatchTab={adminScope.role !== 'support_agent'}
                canUseStudentTab={
                  isGlobalRole ||
                  adminScope.role === 'community_manager' ||
                  adminScope.role === 'support_agent' ||
                  Boolean(adminScope.role === 'custom' && roleDef.canManageAnnouncements)
                }
                openCreateNonce={newAnnNonce}
                onRefresh={loadAllData}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'banners' && (
              <HomeBannersManager
                banners={homeBanners}
                courses={courses}
                blogPosts={blogPosts}
                loading={loading}
                allowedExamIds={allowedExamIds}
                allowAllTarget={!isExamRestricted}
                canDelete={roleDef.canDeleteContent}
                isReadOnly={roleDef.isReadOnly || !roleDef.canManageBanners}
                onRefresh={async () => {
                  await loadAllData();
                  await refreshCloudCatalog();
                }}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'blogs' && (
              <BlogsManager
                blogPosts={blogPosts}
                loading={loading}
                allowedExamIds={allowedExamIds}
                allowAllTarget={!isExamRestricted}
                canDelete={roleDef.canDeleteContent}
                isReadOnly={roleDef.isReadOnly || !roleDef.canManageBlogs}
                onRefresh={async () => {
                  await loadAllData();
                  await refreshCloudCatalog();
                }}
                onOpenPublicBlog={postId => openBlog(postId)}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'xp_levels' && (
              <XpLevelsManager
                levels={xpLevels}
                courses={courses}
                users={users}
                loading={loading}
                allowedExamIds={allowedExamIds}
                isGlobalRole={isGlobalRole}
                onRefresh={loadAllData}
                onSeedLevels={handleSeedXpLevels}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}

            {activeTab === 'access' && (
              <AccessAndLogsManager
                admins={admins}
                staffMembers={staffMembers}
                users={users}
                customRoles={customRoles}
                auditLogs={auditLogs}
                loading={loading}
                canManageRoles={roleDef.canManageRoles}
                onRefresh={loadAllData}
                onToast={showToast}
                onConfirm={setConfirmState}
              />
            )}
          </div>
        </main>
      </div>

      {/* Confirmation Modal */}
      {confirmState && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900">{confirmState.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{confirmState.message}</p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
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
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl disabled:opacity-60 cursor-pointer"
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
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl border text-xs font-medium shadow-lg ${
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
