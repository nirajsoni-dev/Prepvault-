import {
  AdminRole,
  AdminScope,
  AdminTab,
  CustomRoleDefinition,
  ExamType,
  RoleAccent,
} from '../types';
import { EXAMS_LIST } from '../data/mockData';

export const ALL_EXAM_IDS: ExamType[] = EXAMS_LIST.map(e => e.id);

export type RoleGroup = 'global' | 'exam_scoped' | 'specialized';

export interface RoleDefinition {
  id: AdminRole;
  label: string;
  shortLabel: string;
  group: RoleGroup;
  description: string;
  badgeClass: string;
  requiresExamScope: boolean;
  supportsOptionalExamScope: boolean;
  allowedTabs: AdminTab[];
  canDeleteContent: boolean;
  canManageRoles: boolean;
  canManageOrders: boolean;
  canManageStudents: boolean;
  canManageXpLevels: boolean;
  canManageSchedules: boolean;
  canManageAnnouncements: boolean;
  canEditContent: boolean;
  canHostLive: boolean;
  canEndLiveClasses: boolean;
  canManageTeachers: boolean;
  canManageBlogs: boolean;
  canManageBanners: boolean;
  isReadOnly: boolean;
}

export const ROLE_ACCENT_STYLES: Record<RoleAccent, { label: string; badgeClass: string; dotClass: string }> = {
  emerald: { label: 'Emerald', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200', dotClass: 'bg-emerald-500' },
  indigo: { label: 'Indigo', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200', dotClass: 'bg-indigo-500' },
  amber: { label: 'Amber', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200', dotClass: 'bg-amber-500' },
  sky: { label: 'Sky', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200', dotClass: 'bg-sky-500' },
  rose: { label: 'Rose', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200', dotClass: 'bg-rose-500' },
  violet: { label: 'Violet', badgeClass: 'bg-violet-50 text-violet-700 border-violet-200', dotClass: 'bg-violet-500' },
  teal: { label: 'Teal', badgeClass: 'bg-teal-50 text-teal-700 border-teal-200', dotClass: 'bg-teal-500' },
  orange: { label: 'Orange', badgeClass: 'bg-orange-50 text-orange-700 border-orange-200', dotClass: 'bg-orange-500' },
  slate: { label: 'Slate', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200', dotClass: 'bg-slate-500' },
};

export const ADMIN_TAB_OPTIONS: { id: AdminTab; label: string; hint: string }[] = [
  { id: 'overview', label: 'Overview', hint: 'Summary KPIs & quick actions' },
  { id: 'live_classes', label: 'Live Classes', hint: 'Built-in live class studio' },
  { id: 'courses', label: 'Batches & Pricing', hint: 'Courses, test series & banners' },
  { id: 'course_content', label: 'Course Content', hint: 'Chapters, lectures, PDFs & notes' },
  { id: 'tests', label: 'Mock Tests', hint: 'Tests, subjects & banners' },
  { id: 'pdf_import', label: 'PDF to Test', hint: 'Convert PDFs into tests' },
  { id: 'questions', label: 'Question Bank', hint: 'Test questions CRUD' },
  { id: 'topics', label: 'Practice Topics', hint: 'Subject chapter practice sets' },
  { id: 'pyqs', label: 'PYQ Bank', hint: 'Previous Year Questions upload' },
  { id: 'orders', label: 'Orders & Revenue', hint: 'Payment approvals & ledger' },
  { id: 'students', label: 'Students', hint: 'Student directory & stats' },
  { id: 'schedules', label: 'Exam Schedules', hint: 'Countdowns & prep dates' },
  { id: 'announcements', label: 'Announcements', hint: 'Public, batch & direct notices' },
  { id: 'banners', label: 'Home Banners', hint: 'Front slider banners (1-6) with links' },
  { id: 'blogs', label: 'Blog Posts', hint: 'Uniform informational blog articles' },
  { id: 'xp_levels', label: 'XP Hub Levels', hint: 'Exam ladders, leaderboards & leagues' },
  { id: 'catalog', label: 'Target Exams & Classes', hint: 'Add custom Target Exam categories & classes' },
  { id: 'access', label: 'Team, Roles & Logs', hint: 'Teachers, staff, custom roles & audit log' },
];

export const ROLE_DEFINITIONS: Record<Exclude<AdminRole, 'custom'>, RoleDefinition> = {
  super_admin: {
    id: 'super_admin',
    label: 'Super Admin (Owner)',
    shortLabel: 'Super Admin',
    group: 'global',
    description: 'Full unrestricted control over all exams, custom roles, PYQs, revenue, XP Hub, and audit logs.',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    requiresExamScope: false,
    supportsOptionalExamScope: false,
    allowedTabs: [
      'overview', 'live_classes', 'courses', 'course_content', 'tests',
      'pdf_import', 'questions', 'topics', 'pyqs', 'orders', 'students',
      'schedules', 'announcements', 'banners', 'blogs', 'xp_levels', 'catalog', 'access',
    ],
    canDeleteContent: true,
    canManageRoles: true,
    canManageOrders: true,
    canManageStudents: true,
    canManageXpLevels: true,
    canManageSchedules: true,
    canManageAnnouncements: true,
    canEditContent: true,
    canHostLive: true,
    canEndLiveClasses: true,
    canManageTeachers: true,
    canManageBlogs: true,
    canManageBanners: true,
    isReadOnly: false,
  },
  admin: {
    id: 'admin',
    label: 'Global Admin',
    shortLabel: 'Global Admin',
    group: 'global',
    description: 'Manage all exams, batches, mock tests, PYQs, live classes, orders, students, notices, and XP levels.',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    requiresExamScope: false,
    supportsOptionalExamScope: false,
    allowedTabs: [
      'overview', 'live_classes', 'courses', 'course_content', 'tests',
      'pdf_import', 'questions', 'topics', 'pyqs', 'orders', 'students',
      'schedules', 'announcements', 'banners', 'blogs', 'xp_levels', 'catalog', 'access',
    ],
    canDeleteContent: true,
    canManageRoles: false,
    canManageOrders: true,
    canManageStudents: true,
    canManageXpLevels: true,
    canManageSchedules: true,
    canManageAnnouncements: true,
    canEditContent: true,
    canHostLive: true,
    canEndLiveClasses: true,
    canManageTeachers: true,
    canManageBlogs: true,
    canManageBanners: true,
    isReadOnly: false,
  },
  exam_admin: {
    id: 'exam_admin',
    label: 'Exam Admin',
    shortLabel: 'Exam Admin',
    group: 'exam_scoped',
    description: 'Full view, create, edit, and delete access ONLY for their assigned exam(s). Cannot access other exams or admin roles.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    requiresExamScope: true,
    supportsOptionalExamScope: false,
    allowedTabs: [
      'overview', 'live_classes', 'courses', 'course_content', 'tests',
      'pdf_import', 'questions', 'topics', 'pyqs', 'schedules', 'announcements', 'banners', 'blogs', 'xp_levels', 'catalog',
    ],
    canDeleteContent: true,
    canManageRoles: false,
    canManageOrders: false,
    canManageStudents: false,
    canManageXpLevels: true,
    canManageSchedules: true,
    canManageAnnouncements: true,
    canEditContent: true,
    canHostLive: true,
    canEndLiveClasses: true,
    canManageTeachers: true,
    canManageBlogs: true,
    canManageBanners: true,
    isReadOnly: false,
  },
  exam_editor: {
    id: 'exam_editor',
    label: 'Exam Editor',
    shortLabel: 'Exam Editor',
    group: 'exam_scoped',
    description: 'Create and edit batches, tests, PDF-to-Test, questions, topics, and PYQs ONLY for assigned exam(s). Cannot delete.',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    requiresExamScope: true,
    supportsOptionalExamScope: false,
    allowedTabs: [
      'overview', 'courses', 'course_content', 'tests',
      'pdf_import', 'questions', 'topics', 'pyqs',
    ],
    canDeleteContent: false,
    canManageRoles: false,
    canManageOrders: false,
    canManageStudents: false,
    canManageXpLevels: false,
    canManageSchedules: false,
    canManageAnnouncements: false,
    canEditContent: true,
    canHostLive: false,
    canEndLiveClasses: false,
    canManageTeachers: false,
    canManageBlogs: false,
    canManageBanners: false,
    isReadOnly: false,
  },
  live_host: {
    id: 'live_host',
    label: 'Live Class Faculty',
    shortLabel: 'Faculty Host',
    group: 'exam_scoped',
    description: 'Host built-in live classes, manage chat/doubts/polls, and update course lectures for assigned exam(s) or all.',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    requiresExamScope: false,
    supportsOptionalExamScope: true,
    allowedTabs: ['live_classes', 'courses', 'course_content'],
    canDeleteContent: false,
    canManageRoles: false,
    canManageOrders: false,
    canManageStudents: false,
    canManageXpLevels: false,
    canManageSchedules: false,
    canManageAnnouncements: false,
    canEditContent: true,
    canHostLive: true,
    canEndLiveClasses: false,
    canManageTeachers: false,
    canManageBlogs: false,
    canManageBanners: false,
    isReadOnly: false,
  },
  test_manager: {
    id: 'test_manager',
    label: 'Test Series Manager',
    shortLabel: 'Test Manager',
    group: 'specialized',
    description: 'Dedicated manager for Mock Tests, Subjects, PDF-to-Test, Question Bank, Practice Topics, and PYQ Bank.',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    requiresExamScope: false,
    supportsOptionalExamScope: true,
    allowedTabs: ['overview', 'tests', 'pdf_import', 'questions', 'topics', 'pyqs'],
    canDeleteContent: true,
    canManageRoles: false,
    canManageOrders: false,
    canManageStudents: false,
    canManageXpLevels: false,
    canManageSchedules: false,
    canManageAnnouncements: false,
    canEditContent: true,
    canHostLive: false,
    canEndLiveClasses: false,
    canManageTeachers: false,
    canManageBlogs: false,
    canManageBanners: false,
    isReadOnly: false,
  },
  editor: {
    id: 'editor',
    label: 'Content Editor (Global)',
    shortLabel: 'Editor',
    group: 'specialized',
    description: 'Create and edit batches, course content, tests, questions, topics, PYQs, home banners, and blog posts across all exams. Cannot delete.',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    requiresExamScope: false,
    supportsOptionalExamScope: true,
    allowedTabs: [
      'overview', 'courses', 'course_content', 'tests',
      'pdf_import', 'questions', 'topics', 'pyqs', 'banners', 'blogs',
    ],
    canDeleteContent: false,
    canManageRoles: false,
    canManageOrders: false,
    canManageStudents: false,
    canManageXpLevels: false,
    canManageSchedules: false,
    canManageAnnouncements: false,
    canEditContent: true,
    canHostLive: false,
    canEndLiveClasses: false,
    canManageTeachers: false,
    canManageBlogs: true,
    canManageBanners: true,
    isReadOnly: false,
  },
  finance_manager: {
    id: 'finance_manager',
    label: 'Finance & Orders Manager',
    shortLabel: 'Finance',
    group: 'specialized',
    description: 'Manage enrollments, approve/revoke orders, track revenue, and view student payment records.',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    requiresExamScope: false,
    supportsOptionalExamScope: false,
    allowedTabs: ['overview', 'orders', 'students', 'courses'],
    canDeleteContent: false,
    canManageRoles: false,
    canManageOrders: true,
    canManageStudents: false,
    canManageXpLevels: false,
    canManageSchedules: false,
    canManageAnnouncements: false,
    canEditContent: false,
    canHostLive: false,
    canEndLiveClasses: false,
    canManageTeachers: false,
    canManageBlogs: false,
    canManageBanners: false,
    isReadOnly: false,
  },
  community_manager: {
    id: 'community_manager',
    label: 'Notices & Community Lead',
    shortLabel: 'Community',
    group: 'specialized',
    description: 'Publish public, batch, and direct student notices, manage exam schedules, and configure XP Hub levels.',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    requiresExamScope: false,
    supportsOptionalExamScope: true,
    allowedTabs: ['overview', 'announcements', 'banners', 'blogs', 'schedules', 'xp_levels'],
    canDeleteContent: true,
    canManageRoles: false,
    canManageOrders: false,
    canManageStudents: false,
    canManageXpLevels: true,
    canManageSchedules: true,
    canManageAnnouncements: true,
    canEditContent: false,
    canHostLive: false,
    canEndLiveClasses: false,
    canManageTeachers: false,
    canManageBlogs: true,
    canManageBanners: true,
    isReadOnly: false,
  },
  support_agent: {
    id: 'support_agent',
    label: 'Student Support Agent',
    shortLabel: 'Support',
    group: 'specialized',
    description: 'View students and order status, help resolve access issues, and send direct personal notices.',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    requiresExamScope: false,
    supportsOptionalExamScope: false,
    allowedTabs: ['students', 'orders', 'announcements'],
    canDeleteContent: false,
    canManageRoles: false,
    canManageOrders: true,
    canManageStudents: false,
    canManageXpLevels: false,
    canManageSchedules: false,
    canManageAnnouncements: true,
    canEditContent: false,
    canHostLive: false,
    canEndLiveClasses: false,
    canManageTeachers: false,
    canManageBlogs: false,
    canManageBanners: false,
    isReadOnly: false,
  },
  analyst: {
    id: 'analyst',
    label: 'Read-Only Analyst',
    shortLabel: 'Analyst',
    group: 'specialized',
    description: 'View dashboards, batches, mock tests, orders, and student metrics with zero edit or delete permissions.',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    requiresExamScope: false,
    supportsOptionalExamScope: true,
    allowedTabs: ['overview', 'courses', 'tests', 'orders', 'students'],
    canDeleteContent: false,
    canManageRoles: false,
    canManageOrders: false,
    canManageStudents: false,
    canManageXpLevels: false,
    canManageSchedules: false,
    canManageAnnouncements: false,
    canEditContent: false,
    canHostLive: false,
    canEndLiveClasses: false,
    canManageTeachers: false,
    canManageBlogs: false,
    canManageBanners: false,
    isReadOnly: true,
  },
};

export const ROLE_GROUPS: { id: RoleGroup; label: string; roles: RoleDefinition[] }[] = [
  {
    id: 'global',
    label: 'Global Administration',
    roles: [ROLE_DEFINITIONS.super_admin, ROLE_DEFINITIONS.admin],
  },
  {
    id: 'exam_scoped',
    label: 'Exam-Specific Roles',
    roles: [
      ROLE_DEFINITIONS.exam_admin,
      ROLE_DEFINITIONS.exam_editor,
      ROLE_DEFINITIONS.live_host,
    ],
  },
  {
    id: 'specialized',
    label: 'Department & Specialized Roles',
    roles: [
      ROLE_DEFINITIONS.test_manager,
      ROLE_DEFINITIONS.editor,
      ROLE_DEFINITIONS.finance_manager,
      ROLE_DEFINITIONS.community_manager,
      ROLE_DEFINITIONS.support_agent,
      ROLE_DEFINITIONS.analyst,
    ],
  },
];

export const DEFAULT_ADMIN_SCOPE: AdminScope = {
  role: null,
  assignedExams: [],
  isActive: false,
};

export function customRoleToRoleDefinition(custom: CustomRoleDefinition): RoleDefinition {
  const accentStyle = ROLE_ACCENT_STYLES[custom.accent] || ROLE_ACCENT_STYLES.slate;
  const canManageTeachers = Boolean(custom.canManageTeachers) && !custom.isReadOnly;
  const canEndLiveClasses = Boolean(custom.canEndLiveClasses) && !custom.isReadOnly;
  const canManageBlogs = Boolean(custom.canManageBlogs) && !custom.isReadOnly;
  const canManageBanners = Boolean(custom.canManageBanners) && !custom.isReadOnly;
  const baseTabs: AdminTab[] = custom.allowedTabs.length > 0 ? [...custom.allowedTabs] : ['overview'];
  if (canManageTeachers && !baseTabs.includes('courses')) {
    baseTabs.push('courses');
  }
  if (canEndLiveClasses && !baseTabs.includes('live_classes')) {
    baseTabs.push('live_classes');
  }
  if (canManageBlogs && !baseTabs.includes('blogs')) {
    baseTabs.push('blogs');
  }
  if (canManageBanners && !baseTabs.includes('banners')) {
    baseTabs.push('banners');
  }
  return {
    id: 'custom',
    label: custom.name,
    shortLabel: custom.shortLabel || custom.name.slice(0, 18),
    group: 'specialized',
    description: custom.description || 'Custom owner-defined role.',
    badgeClass: accentStyle.badgeClass,
    requiresExamScope: Boolean(custom.requiresExamScope),
    supportsOptionalExamScope: !custom.requiresExamScope,
    allowedTabs: baseTabs,
    canDeleteContent: Boolean(custom.canDeleteContent) && !custom.isReadOnly,
    canManageRoles: false,
    canManageOrders: Boolean(custom.canManageOrders) && !custom.isReadOnly,
    canManageStudents: Boolean(custom.canManageStudents) && !custom.isReadOnly,
    canManageXpLevels: Boolean(custom.canManageXpLevels) && !custom.isReadOnly,
    canManageSchedules: Boolean(custom.canManageSchedules) && !custom.isReadOnly,
    canManageAnnouncements: Boolean(custom.canManageAnnouncements) && !custom.isReadOnly,
    canEditContent: Boolean(custom.canEditContent) && !custom.isReadOnly,
    canHostLive: Boolean(custom.canHostLive) && !custom.isReadOnly,
    canEndLiveClasses,
    canManageTeachers,
    canManageBlogs,
    canManageBanners,
    isReadOnly: Boolean(custom.isReadOnly),
  };
}

export function getRoleDefinition(
  role: AdminRole | null | undefined,
  customRole?: CustomRoleDefinition | null
): RoleDefinition {
  if (role === 'custom' && customRole) {
    return customRoleToRoleDefinition(customRole);
  }
  if (role && role !== 'custom' && role in ROLE_DEFINITIONS) {
    return ROLE_DEFINITIONS[role];
  }
  return ROLE_DEFINITIONS.analyst;
}

export function getAllowedTabsForRole(
  role: AdminRole | null | undefined,
  customRole?: CustomRoleDefinition | null
): AdminTab[] {
  return getRoleDefinition(role, customRole).allowedTabs;
}

export function getAllowedTabsForScope(scope: AdminScope): AdminTab[] {
  return getRoleDefinition(scope.role, scope.customRole).allowedTabs;
}

export function isExamRestrictedScope(scope: AdminScope): boolean {
  if (!scope.role) return true;
  if (scope.role === 'super_admin' || scope.role === 'admin') return false;
  const def = getRoleDefinition(scope.role, scope.customRole);
  if (def.requiresExamScope) return true;
  return def.supportsOptionalExamScope && scope.assignedExams.length > 0;
}

export function getAccessibleExams(scope: AdminScope): ExamType[] {
  if (!isExamRestrictedScope(scope)) return ALL_EXAM_IDS;
  return scope.assignedExams.filter(ex => ALL_EXAM_IDS.includes(ex));
}

export function canAccessExam(scope: AdminScope, examId: ExamType | 'all'): boolean {
  if (!isExamRestrictedScope(scope)) return true;
  if (examId === 'all') return false;
  return scope.assignedExams.includes(examId);
}

export function formatExamShortNames(examIds?: ExamType[]): string {
  if (!examIds || examIds.length === 0) return 'All Exams';
  return examIds
    .map(id => EXAMS_LIST.find(e => e.id === id)?.shortName || id)
    .join(', ');
}

export function formatScopeBadge(scope: AdminScope): string {
  const def = getRoleDefinition(scope.role, scope.customRole);
  if (!isExamRestrictedScope(scope)) return def.shortLabel;
  const examsText = formatExamShortNames(scope.assignedExams);
  return `${def.shortLabel} · ${examsText}`;
}
