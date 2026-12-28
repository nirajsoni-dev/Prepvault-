import React, { useMemo, useState } from 'react';
import {
  AdminRole,
  AdminTab,
  AdminUser,
  AuditLog,
  CustomRoleDefinition,
  ExamType,
  RoleAccent,
  StaffCategory,
  StaffMember,
  User,
} from '../../types';
import {
  adminDeleteCustomRole,
  adminDeleteStaffMember,
  adminGrantAdmin,
  adminRevokeAdmin,
  adminSaveCustomRole,
  adminSaveStaffMember,
  adminUpdateAdmin,
  BOOTSTRAPPED_ADMIN_EMAIL,
} from '../../firebase/adminService';
import { auth } from '../../firebase/config';
import { EXAMS_LIST } from '../../data/mockData';
import {
  ADMIN_TAB_OPTIONS,
  ROLE_ACCENT_STYLES,
  ROLE_DEFINITIONS,
  ROLE_GROUPS,
  formatExamShortNames,
  getRoleDefinition,
} from '../../utils/rbac';
import {
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  GraduationCap,
  Lock,
  Mail,
  Pencil,
  Plus,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';

interface AccessAndLogsManagerProps {
  admins: AdminUser[];
  staffMembers: StaffMember[];
  users: User[];
  customRoles: CustomRoleDefinition[];
  auditLogs: AuditLog[];
  loading: boolean;
  canManageRoles: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

interface RoleFormState {
  uid: string;
  name: string;
  email: string;
  title: string;
  role: AdminRole;
  customRoleId: string;
  assignedExams: ExamType[];
  isActive: boolean;
}

interface CustomRoleFormState {
  name: string;
  shortLabel: string;
  description: string;
  accent: RoleAccent;
  allowedTabs: AdminTab[];
  requiresExamScope: boolean;
  canEditContent: boolean;
  canDeleteContent: boolean;
  canManageOrders: boolean;
  canManageStudents: boolean;
  canManageXpLevels: boolean;
  canManageSchedules: boolean;
  canManageAnnouncements: boolean;
  canHostLive: boolean;
  canEndLiveClasses: boolean;
  canManageTeachers: boolean;
  canManageBlogs: boolean;
  canManageBanners: boolean;
  isReadOnly: boolean;
}

const EMPTY_FORM: RoleFormState = {
  uid: '',
  name: '',
  email: '',
  title: '',
  role: 'exam_admin',
  customRoleId: '',
  assignedExams: ['jee-main'],
  isActive: true,
};

const EMPTY_CUSTOM_ROLE: CustomRoleFormState = {
  name: '',
  shortLabel: '',
  description: '',
  accent: 'violet',
  allowedTabs: ['overview', 'tests', 'pyqs'],
  requiresExamScope: true,
  canEditContent: true,
  canDeleteContent: false,
  canManageOrders: false,
  canManageStudents: false,
  canManageXpLevels: false,
  canManageSchedules: false,
  canManageAnnouncements: false,
  canHostLive: false,
  canEndLiveClasses: false,
  canManageTeachers: false,
  canManageBlogs: false,
  canManageBanners: false,
  isReadOnly: false,
};

const ACCENT_KEYS = Object.keys(ROLE_ACCENT_STYLES) as RoleAccent[];

interface StaffFormState {
  category: StaffCategory;
  name: string;
  email: string;
  phoneNumber: string;
  designation: string;
  subjectsText: string;
  assignedExams: ExamType[];
  isActive: boolean;
}

const EMPTY_STAFF_FORM: StaffFormState = {
  category: 'teacher',
  name: '',
  email: '',
  phoneNumber: '',
  designation: '',
  subjectsText: '',
  assignedExams: [],
  isActive: true,
};

export const AccessAndLogsManager: React.FC<AccessAndLogsManagerProps> = ({
  admins,
  staffMembers,
  users,
  customRoles,
  auditLogs,
  loading,
  canManageRoles,
  onRefresh,
  onToast,
  onConfirm,
}) => {
  const [sectionTab, setSectionTab] = useState<'staff' | 'roles' | 'logs'>('staff');
  const [showModal, setShowModal] = useState(false);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [editingCustomRoleId, setEditingCustomRoleId] = useState<string | null>(null);
  const [customForm, setCustomForm] = useState<CustomRoleFormState>(EMPTY_CUSTOM_ROLE);
  const [savingCustom, setSavingCustom] = useState(false);
  const [showCatalog, setShowCatalog] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [examFilter, setExamFilter] = useState<string>('all');
  const [form, setForm] = useState<RoleFormState>(EMPTY_FORM);

  // Teachers & Staff (Email + Phone) directory state
  const [staffSearch, setStaffSearch] = useState('');
  const [staffCategoryFilter, setStaffCategoryFilter] = useState<'all' | StaffCategory>('all');
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffForm, setStaffForm] = useState<StaffFormState>(EMPTY_STAFF_FORM);
  const [savingStaff, setSavingStaff] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const copyStaffCode = (val: string) => {
    navigator.clipboard?.writeText(val).then(() => {
      setCopiedCode(val);
      setTimeout(() => setCopiedCode(prev => (prev === val ? null : prev)), 1800);
    }).catch(() => {});
  };

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staffMembers.filter(m => {
      if (staffCategoryFilter !== 'all' && m.category !== staffCategoryFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.phoneNumber.toLowerCase().includes(q) ||
        m.staffCode.toLowerCase().includes(q) ||
        (m.designation || '').toLowerCase().includes(q) ||
        (m.subjects || []).some(s => s.toLowerCase().includes(q))
      );
    });
  }, [staffMembers, staffSearch, staffCategoryFilter]);

  const findMatchedUser = (member: StaffMember): User | undefined => {
    const emailLower = member.email.trim().toLowerCase();
    const phoneDigits = member.phoneNumber.replace(/\D/g, '').slice(-10);
    return users.find(u => {
      const uEmail = (u.email || '').trim().toLowerCase();
      const uPhone = (u.phoneNumber || '').replace(/\D/g, '').slice(-10);
      return (emailLower && uEmail === emailLower) || (phoneDigits.length >= 10 && uPhone === phoneDigits);
    });
  };

  const openAddStaff = (defaultCat: StaffCategory = 'teacher') => {
    setEditingStaffId(null);
    setStaffForm({ ...EMPTY_STAFF_FORM, category: defaultCat });
    setShowStaffModal(true);
  };

  const openEditStaff = (member: StaffMember) => {
    setEditingStaffId(member.id);
    setStaffForm({
      category: member.category,
      name: member.name,
      email: member.email,
      phoneNumber: member.phoneNumber,
      designation: member.designation || '',
      subjectsText: (member.subjects || []).join(', '),
      assignedExams: member.assignedExams ? [...member.assignedExams] : [],
      isActive: member.isActive !== false,
    });
    setShowStaffModal(true);
  };

  const toggleStaffExam = (examId: ExamType) => {
    setStaffForm(prev => ({
      ...prev,
      assignedExams: prev.assignedExams.includes(examId)
        ? prev.assignedExams.filter(id => id !== examId)
        : [...prev.assignedExams, examId],
    }));
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStaff(true);
    try {
      const subjects = staffForm.subjectsText
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .slice(0, 10);
      await adminSaveStaffMember(
        {
          category: staffForm.category,
          name: staffForm.name,
          email: staffForm.email,
          phoneNumber: staffForm.phoneNumber,
          designation: staffForm.designation,
          subjects,
          assignedExams: staffForm.assignedExams,
          isActive: staffForm.isActive,
        },
        editingStaffId || undefined
      );
      onToast(
        editingStaffId
          ? `Updated ${staffForm.category} "${staffForm.name}"`
          : `Added ${staffForm.category} "${staffForm.name}"`
      );
      setShowStaffModal(false);
      setEditingStaffId(null);
      setStaffForm(EMPTY_STAFF_FORM);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save teacher/staff member.', 'error');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleToggleStaffActive = async (member: StaffMember) => {
    try {
      await adminSaveStaffMember(
        {
          category: member.category,
          name: member.name,
          email: member.email,
          phoneNumber: member.phoneNumber,
          designation: member.designation,
          subjects: member.subjects,
          assignedExams: member.assignedExams,
          isActive: member.isActive === false,
        },
        member.id
      );
      onToast(`${member.name} is now ${member.isActive === false ? 'active' : 'inactive'}`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleDeleteStaff = (member: StaffMember) => {
    onConfirm({
      title: `Remove ${member.category}`,
      message: `Remove ${member.name} (${member.email} · ${member.phoneNumber}) from the Teachers & Staff directory?`,
      confirmLabel: 'Remove',
      onConfirm: async () => {
        try {
          await adminDeleteStaffMember(member.id, member.name, member.category);
          onToast(`Removed ${member.name}`);
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to remove member.', 'error');
        }
      },
    });
  };

  const openGrantRoleForMatched = (member: StaffMember, matched: User) => {
    setSectionTab('roles');
    setEditingUid(null);
    setForm({
      uid: matched.id,
      name: member.name || matched.name,
      email: member.email || matched.email,
      title: member.designation || (member.category === 'teacher' ? 'Faculty' : 'Staff'),
      role: 'exam_admin',
      customRoleId: '',
      assignedExams: member.assignedExams && member.assignedExams.length > 0 ? [...member.assignedExams] : ['jee-main'],
      isActive: true,
    });
    setShowModal(true);
  };

  const customRoleMap = useMemo(() => {
    const map = new Map<string, CustomRoleDefinition>();
    customRoles.forEach(r => map.set(r.id, r));
    return map;
  }, [customRoles]);

  const selectedCustomRole = form.role === 'custom' ? customRoleMap.get(form.customRoleId) || null : null;
  const selectedRoleDef = getRoleDefinition(form.role, selectedCustomRole);
  const showExamPicker = selectedRoleDef.requiresExamScope || selectedRoleDef.supportsOptionalExamScope;

  const filteredAdmins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return admins.filter(a => {
      if (roleFilter !== 'all') {
        if (roleFilter.startsWith('custom:')) {
          const targetId = roleFilter.slice(7);
          if (a.role !== 'custom' || a.customRoleId !== targetId) return false;
        } else if (a.role !== roleFilter) {
          return false;
        }
      }
      if (examFilter !== 'all') {
        const assigned = a.assignedExams || [];
        if (assigned.length === 0) return false;
        if (!assigned.includes(examFilter as ExamType)) return false;
      }
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.uid.toLowerCase().includes(q) ||
        (a.title || '').toLowerCase().includes(q)
      );
    });
  }, [admins, search, roleFilter, examFilter]);

  const openAddModal = (presetRole?: AdminRole, presetCustomRoleId?: string) => {
    const role = presetRole || 'exam_admin';
    const custom = role === 'custom' && presetCustomRoleId ? customRoleMap.get(presetCustomRoleId) || null : null;
    const def = getRoleDefinition(role, custom);
    setEditingUid(null);
    setForm({
      ...EMPTY_FORM,
      role,
      customRoleId: presetCustomRoleId || '',
      assignedExams: def.requiresExamScope ? ['jee-main'] : [],
    });
    setShowModal(true);
  };

  const openEditModal = (admin: AdminUser) => {
    setEditingUid(admin.uid);
    setForm({
      uid: admin.uid,
      name: admin.name,
      email: admin.email,
      title: admin.title || '',
      role: admin.role,
      customRoleId: admin.customRoleId || '',
      assignedExams: admin.assignedExams ? [...admin.assignedExams] : [],
      isActive: admin.isActive !== false,
    });
    setShowModal(true);
  };

  const openCreateCustomRole = () => {
    setEditingCustomRoleId(null);
    setCustomForm(EMPTY_CUSTOM_ROLE);
    setShowCustomModal(true);
  };

  const openEditCustomRole = (cr: CustomRoleDefinition) => {
    setEditingCustomRoleId(cr.id);
    setCustomForm({
      name: cr.name,
      shortLabel: cr.shortLabel,
      description: cr.description,
      accent: cr.accent,
      allowedTabs: [...cr.allowedTabs],
      requiresExamScope: Boolean(cr.requiresExamScope),
      canEditContent: Boolean(cr.canEditContent),
      canDeleteContent: Boolean(cr.canDeleteContent),
      canManageOrders: Boolean(cr.canManageOrders),
      canManageStudents: Boolean(cr.canManageStudents),
      canManageXpLevels: Boolean(cr.canManageXpLevels),
      canManageSchedules: Boolean(cr.canManageSchedules),
      canManageAnnouncements: Boolean(cr.canManageAnnouncements),
      canHostLive: Boolean(cr.canHostLive),
      canEndLiveClasses: Boolean(cr.canEndLiveClasses),
      canManageTeachers: Boolean(cr.canManageTeachers),
      canManageBlogs: Boolean(cr.canManageBlogs),
      canManageBanners: Boolean(cr.canManageBanners),
      isReadOnly: Boolean(cr.isReadOnly),
    });
    setShowCustomModal(true);
  };

  const handleSaveCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (customForm.name.trim().length < 2) {
      onToast('Role name must be at least 2 characters.', 'error');
      return;
    }
    if (customForm.allowedTabs.length === 0) {
      onToast('Please select at least one allowed admin section.', 'error');
      return;
    }
    setSavingCustom(true);
    try {
      await adminSaveCustomRole(
        {
          name: customForm.name.trim(),
          shortLabel: (customForm.shortLabel || customForm.name.slice(0, 14)).trim(),
          description: customForm.description.trim(),
          accent: customForm.accent,
          allowedTabs: customForm.allowedTabs,
          requiresExamScope: customForm.requiresExamScope,
          canEditContent: customForm.isReadOnly ? false : customForm.canEditContent,
          canDeleteContent: customForm.isReadOnly ? false : customForm.canDeleteContent,
          canManageOrders: customForm.isReadOnly ? false : customForm.canManageOrders,
          canManageStudents: customForm.canManageStudents,
          canManageXpLevels: customForm.isReadOnly ? false : customForm.canManageXpLevels,
          canManageSchedules: customForm.isReadOnly ? false : customForm.canManageSchedules,
          canManageAnnouncements: customForm.isReadOnly ? false : customForm.canManageAnnouncements,
          canHostLive: customForm.isReadOnly ? false : customForm.canHostLive,
          canEndLiveClasses: customForm.isReadOnly ? false : customForm.canEndLiveClasses,
          canManageTeachers: customForm.isReadOnly ? false : customForm.canManageTeachers,
          canManageBlogs: customForm.isReadOnly ? false : customForm.canManageBlogs,
          canManageBanners: customForm.isReadOnly ? false : customForm.canManageBanners,
          isReadOnly: customForm.isReadOnly,
        },
        editingCustomRoleId || undefined
      );
      onToast(editingCustomRoleId ? `Updated custom role "${customForm.name}"` : `Created custom role "${customForm.name}"`);
      setShowCustomModal(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save custom role.', 'error');
    } finally {
      setSavingCustom(false);
    }
  };

  const handleDeleteCustomRole = (cr: CustomRoleDefinition) => {
    const assignedCount = admins.filter(a => a.role === 'custom' && a.customRoleId === cr.id).length;
    if (assignedCount > 0) {
      onToast(`Cannot delete "${cr.name}" while ${assignedCount} member(s) are assigned to it.`, 'error');
      return;
    }
    onConfirm({
      title: 'Delete custom role',
      message: `Delete custom role "${cr.name}"? This cannot be undone.`,
      confirmLabel: 'Delete role',
      onConfirm: async () => {
        try {
          await adminDeleteCustomRole(cr.id, cr.name);
          onToast(`Deleted custom role "${cr.name}"`);
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete custom role.', 'error');
        }
      },
    });
  };

  const toggleCustomTab = (tabId: AdminTab) => {
    setCustomForm(prev => ({
      ...prev,
      allowedTabs: prev.allowedTabs.includes(tabId)
        ? prev.allowedTabs.filter(t => t !== tabId)
        : [...prev.allowedTabs, tabId],
    }));
  };

  const toggleExam = (examId: ExamType) => {
    setForm(prev => {
      const exists = prev.assignedExams.includes(examId);
      return {
        ...prev,
        assignedExams: exists
          ? prev.assignedExams.filter(id => id !== examId)
          : [...prev.assignedExams, examId],
      };
    });
  };

  const handleRoleSelectValue = (val: string) => {
    if (val.startsWith('custom:')) {
      const crId = val.slice(7);
      const custom = customRoleMap.get(crId) || null;
      const def = getRoleDefinition('custom', custom);
      setForm(prev => ({
        ...prev,
        role: 'custom',
        customRoleId: crId,
        assignedExams:
          def.requiresExamScope && prev.assignedExams.length === 0
            ? ['jee-main']
            : prev.assignedExams,
      }));
      return;
    }
    const nextRole = val as AdminRole;
    const def = getRoleDefinition(nextRole);
    setForm(prev => ({
      ...prev,
      role: nextRole,
      customRoleId: '',
      assignedExams:
        !def.requiresExamScope && !def.supportsOptionalExamScope
          ? []
          : def.requiresExamScope && prev.assignedExams.length === 0
            ? ['jee-main']
            : prev.assignedExams,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.role === 'custom' && !customRoleMap.has(form.customRoleId)) {
      onToast('Please pick a valid custom role.', 'error');
      return;
    }
    if (selectedRoleDef.requiresExamScope && form.assignedExams.length === 0) {
      onToast(`Please select at least one exam for ${selectedRoleDef.label}.`, 'error');
      return;
    }
    setSaving(true);
    try {
      const examsToSave = showExamPicker ? form.assignedExams : [];
      if (editingUid) {
        await adminUpdateAdmin({
          uid: editingUid,
          name: form.name,
          email: form.email,
          title: form.title,
          role: form.role,
          customRoleId: form.role === 'custom' ? form.customRoleId : '',
          requiresExamScope: selectedRoleDef.requiresExamScope,
          assignedExams: examsToSave,
          isActive: form.isActive,
        });
        onToast(`Updated role for ${form.email}`);
      } else {
        await adminGrantAdmin({
          uid: form.uid,
          name: form.name,
          email: form.email,
          title: form.title,
          role: form.role,
          customRoleId: form.role === 'custom' ? form.customRoleId : '',
          requiresExamScope: selectedRoleDef.requiresExamScope,
          assignedExams: examsToSave,
          isActive: form.isActive,
        });
        onToast(`Granted ${selectedRoleDef.label} access to ${form.email}`);
      }
      setShowModal(false);
      setEditingUid(null);
      setForm(EMPTY_FORM);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save role assignment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (admin: AdminUser) => {
    const nextActive = admin.isActive === false;
    const custom = admin.role === 'custom' && admin.customRoleId ? customRoleMap.get(admin.customRoleId) || null : null;
    try {
      await adminUpdateAdmin({
        uid: admin.uid,
        name: admin.name,
        email: admin.email,
        title: admin.title || '',
        role: admin.role,
        customRoleId: admin.customRoleId || '',
        requiresExamScope: custom?.requiresExamScope,
        assignedExams: admin.assignedExams || [],
        isActive: nextActive,
      });
      onToast(`${admin.email} is now ${nextActive ? 'active' : 'suspended'}`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleRevoke = (admin: AdminUser) => {
    const custom = admin.role === 'custom' && admin.customRoleId ? customRoleMap.get(admin.customRoleId) || null : null;
    onConfirm({
      title: 'Revoke admin access',
      message: `Remove ${admin.email} (${getRoleDefinition(admin.role, custom).label})? They will immediately lose all Admin Panel access.`,
      confirmLabel: 'Revoke access',
      onConfirm: async () => {
        try {
          await adminRevokeAdmin(admin.uid, admin.email);
          onToast(`Revoked access for ${admin.email}`);
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to revoke admin.', 'error');
        }
      },
    });
  };

  const activeCount = admins.filter(a => a.isActive !== false).length;
  const examScopedCount = admins.filter(a => {
    const cr = a.role === 'custom' && a.customRoleId ? customRoleMap.get(a.customRoleId) : null;
    return a.role === 'exam_admin' || a.role === 'exam_editor' || cr?.requiresExamScope || (a.assignedExams && a.assignedExams.length > 0);
  }).length;

  const teacherCount = staffMembers.filter(m => m.category === 'teacher').length;
  const staffOnlyCount = staffMembers.filter(m => m.category === 'staff').length;
  const activeStaffCount = staffMembers.filter(m => m.isActive !== false).length;

  return (
    <div className="space-y-6">
      {/* Top Section Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
        <button
          type="button"
          onClick={() => setSectionTab('staff')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            sectionTab === 'staff'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5" />
          Teachers &amp; Staff
          <span className="ml-0.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
            {staffMembers.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('roles')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            sectionTab === 'roles'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          Roles &amp; Permissions
          <span className="ml-0.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
            {activeCount + 1}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('logs')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            sectionTab === 'logs'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Audit Logs
          <span className="ml-0.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
            {auditLogs.length}
          </span>
        </button>
      </div>

      {/* TEACHERS & STAFF DIRECTORY (Email + Phone) */}
      {sectionTab === 'staff' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500">Total directory</div>
              <div className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">{staffMembers.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500">Teachers</div>
              <div className="text-2xl font-display font-bold text-emerald-700 mt-1 tabular-nums">{teacherCount}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500">Staff</div>
              <div className="text-2xl font-display font-bold text-sky-700 mt-1 tabular-nums">{staffOnlyCount}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500">Active</div>
              <div className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">{activeStaffCount}</div>
            </div>
          </div>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Teachers &amp; Staff (Email + Phone)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add teachers and staff directly using email and mobile number — no Firebase UID required. Auto-matched when they sign up.
                </p>
              </div>
              {canManageRoles && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openAddStaff('teacher')}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Teacher
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddStaff('staff')}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Staff
                  </button>
                </div>
              )}
            </div>

            <div className="px-6 py-3 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={staffSearch}
                  onChange={e => setStaffSearch(e.target.value)}
                  placeholder="Search name, ID code, email, phone, subject..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <select
                value={staffCategoryFilter}
                onChange={e => setStaffCategoryFilter(e.target.value as 'all' | StaffCategory)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="all">All members</option>
                <option value="teacher">Teachers only</option>
                <option value="staff">Staff only</option>
              </select>
            </div>

            {filteredStaff.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-2">
                <GraduationCap className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-800">No teachers or staff added yet</p>
                <p className="text-xs text-slate-500">
                  Use &ldquo;Add Teacher&rdquo; or &ldquo;Add Staff&rdquo; to register team members by their email and mobile number.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-5">Member</th>
                      <th className="py-2.5 px-4">ID Code</th>
                      <th className="py-2.5 px-4">Contact (Email + Phone)</th>
                      <th className="py-2.5 px-4">Exams / Subjects</th>
                      <th className="py-2.5 px-4">Account Link</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStaff.map(m => {
                      const matched = findMatchedUser(m);
                      const alreadyAdmin = matched ? admins.some(a => a.uid === matched.id) : false;
                      const isTeacher = m.category === 'teacher';
                      return (
                        <tr key={m.id} className={`hover:bg-slate-50/70 transition-colors ${m.isActive === false ? 'opacity-60' : ''}`}>
                          <td className="py-3 px-5">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-slate-900">{m.name}</span>
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded border ${
                                  isTeacher
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-sky-50 text-sky-700 border-sky-200'
                                }`}
                              >
                                {isTeacher ? <GraduationCap className="w-3 h-3" /> : <Briefcase className="w-3 h-3" />}
                                {isTeacher ? 'Teacher' : 'Staff'}
                              </span>
                            </div>
                            {m.designation && (
                              <div className="text-xs text-slate-500 mt-0.5">{m.designation}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => copyStaffCode(m.staffCode || m.id)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 font-mono text-[11px] font-semibold text-slate-800 cursor-pointer"
                            >
                              <span>{m.staffCode || '—'}</span>
                              {copiedCode === (m.staffCode || m.id) ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3 text-slate-400" />
                              )}
                            </button>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-xs">
                            <div className="text-slate-800 flex items-center gap-1.5">
                              <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{m.email}</span>
                            </div>
                            <div className="text-slate-600 font-mono flex items-center gap-1.5 mt-0.5">
                              <Smartphone className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{m.phoneNumber}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            {(m.assignedExams || []).length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {(m.assignedExams || []).map(exId => (
                                  <span
                                    key={exId}
                                    className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-50 text-amber-800 border border-amber-200"
                                  >
                                    {EXAMS_LIST.find(e => e.id === exId)?.shortName || exId}
                                  </span>
                                ))}
                              </div>
                            )}
                            {(m.subjects || []).length > 0 && (
                              <div className="text-[11px] text-slate-500 mt-1">{(m.subjects || []).join(', ')}</div>
                            )}
                            {(m.assignedExams || []).length === 0 && (m.subjects || []).length === 0 && (
                              <span className="text-slate-400">All / Unspecified</span>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-xs">
                            {matched ? (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                  <UserCheck className="w-3.5 h-3.5" />
                                  Registered
                                </span>
                                {canManageRoles && !alreadyAdmin && (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => openGrantRoleForMatched(m, matched)}
                                      className="text-[11px] font-semibold text-violet-700 hover:underline cursor-pointer"
                                    >
                                      + Assign admin role
                                    </button>
                                  </div>
                                )}
                                {alreadyAdmin && (
                                  <div className="text-[10px] text-slate-500">Has panel role</div>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">Pending signup</span>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {canManageRoles ? (
                              <button
                                type="button"
                                onClick={() => handleToggleStaffActive(m)}
                                className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border cursor-pointer ${
                                  m.isActive !== false
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                                }`}
                              >
                                {m.isActive !== false ? 'Active' : 'Inactive'}
                              </button>
                            ) : (
                              <span className="text-xs text-slate-600">{m.isActive !== false ? 'Active' : 'Inactive'}</span>
                            )}
                          </td>
                          <td className="py-3 px-5 text-right whitespace-nowrap">
                            {canManageRoles && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditStaff(m)}
                                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                                  title="Edit"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteStaff(m)}
                                  className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                                  title="Remove"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ROLES & PERMISSIONS TAB */}
      {sectionTab === 'roles' && (
      <div className="space-y-6">
      {/* Header Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Available roles</div>
          <div className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">
            {Object.keys(ROLE_DEFINITIONS).length + customRoles.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {Object.keys(ROLE_DEFINITIONS).length} built-in · {customRoles.length} custom
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Active team members</div>
          <div className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">
            {activeCount + 1}
          </div>
          <div className="text-xs text-slate-500 mt-1">Includes verified project owner</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Exam-scoped assignments</div>
          <div className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">
            {examScopedCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Restricted to assigned exam(s) only</div>
        </div>
      </div>

      {!canManageRoles && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-amber-800">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            You are viewing roles as Global Admin. Only the <strong>Super Admin (Owner)</strong> can assign, edit, suspend, or revoke admin roles.
          </span>
        </div>
      )}

      {/* Roles & Permissions Directory */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowCatalog(v => !v)}
          className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/60 transition-colors cursor-pointer"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">Roles &amp; permissions directory</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Server-enforced RBAC roles. Click &ldquo;Assign&rdquo; on any role card to grant it to a team member.
            </p>
          </div>
          {showCatalog ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {showCatalog && (
          <div className="px-6 pb-6 space-y-6 border-t border-slate-100 pt-5">
            {/* Owner-Created Custom Roles */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-violet-700 uppercase tracking-wider inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Owner Custom Roles ({customRoles.length})
                </h3>
                {canManageRoles && (
                  <button
                    type="button"
                    onClick={openCreateCustomRole}
                    className="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Custom Role
                  </button>
                )}
              </div>

              {customRoles.length === 0 ? (
                <div className="border border-dashed border-violet-200 bg-violet-50/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-slate-600">
                    No custom roles created yet. Define your own role (e.g. &ldquo;PYQ Uploader&rdquo;, &ldquo;JEE Batch Lead&rdquo;, &ldquo;Banner Designer&rdquo;) with exact tabs and permissions.
                  </p>
                  {canManageRoles && (
                    <button
                      type="button"
                      onClick={openCreateCustomRole}
                      className="text-xs font-semibold text-violet-700 hover:text-violet-900 whitespace-nowrap cursor-pointer"
                    >
                      + New role
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {customRoles.map(cr => {
                    const accentStyle = ROLE_ACCENT_STYLES[cr.accent] || ROLE_ACCENT_STYLES.slate;
                    const memberCount = admins.filter(a => a.role === 'custom' && a.customRoleId === cr.id).length;
                    return (
                      <div
                        key={cr.id}
                        className="border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-3 bg-white"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border ${accentStyle.badgeClass}`}>
                              {cr.shortLabel}
                            </span>
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {memberCount} user{memberCount === 1 ? '' : 's'}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-slate-900">{cr.name}</div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">{cr.description || 'Custom RBAC role.'}</p>
                          <div className="text-[10px] text-slate-500">
                            {cr.allowedTabs.length} module{cr.allowedTabs.length === 1 ? '' : 's'}
                            {cr.isReadOnly ? ' · Read-only' : ''}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-500">
                            {cr.requiresExamScope ? 'Exam scope required' : 'Optional exam scope'}
                          </span>
                          {canManageRoles && (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditCustomRole(cr)}
                                className="text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomRole(cr)}
                                className="text-rose-600 hover:text-rose-800 font-medium cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => openAddModal('custom', cr.id)}
                                className="text-emerald-700 hover:text-emerald-800 font-semibold cursor-pointer"
                              >
                                + Assign
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {ROLE_GROUPS.map(group => (
              <div key={group.id} className="space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  {group.label}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {group.roles.map(role => {
                    const memberCount = admins.filter(a => a.role === role.id).length;
                    return (
                      <div
                        key={role.id}
                        className="border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-3 bg-slate-50/30"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border ${role.badgeClass}`}
                            >
                              {role.shortLabel}
                            </span>
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {role.id === 'super_admin' ? memberCount + 1 : memberCount} user{(role.id === 'super_admin' ? memberCount + 1 : memberCount) === 1 ? '' : 's'}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-slate-900">{role.label}</div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">{role.description}</p>
                        </div>

                        <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-500">
                            {role.requiresExamScope
                              ? 'Exam scope required'
                              : role.supportsOptionalExamScope
                                ? 'Optional exam scope'
                                : 'Global scope'}
                          </span>
                          {canManageRoles && (
                            <button
                              type="button"
                              onClick={() => openAddModal(role.id)}
                              className="text-emerald-700 hover:text-emerald-800 font-semibold cursor-pointer"
                            >
                              + Assign
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Team Members Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Assigned administrators</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enforced server-side by Firestore security rules. Owner ({BOOTSTRAPPED_ADMIN_EMAIL}) is always protected.
            </p>
          </div>
          {canManageRoles && (
            <button
              type="button"
              onClick={() => openAddModal('exam_admin')}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Assign role
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="px-6 py-3 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search name, email, title, or UID..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            />
          </div>
          <select
            value={roleFilter}
            onChange={e => setRoleFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">All roles</option>
            {customRoles.length > 0 && (
              <optgroup label="Owner Custom Roles">
                {customRoles.map(cr => (
                  <option key={cr.id} value={`custom:${cr.id}`}>{cr.name}</option>
                ))}
              </optgroup>
            )}
            {ROLE_GROUPS.map(g => (
              <optgroup key={g.id} label={g.label}>
                {g.roles.map(r => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </optgroup>
            ))}
          </select>
          <select
            value={examFilter}
            onChange={e => setExamFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">All exam scopes</option>
            {EXAMS_LIST.map(ex => (
              <option key={ex.id} value={ex.id}>{ex.shortName}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-6">Team Member</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4">Exam Scope</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr className="bg-emerald-50/25">
                <td className="py-3 px-6">
                  <div className="font-medium text-slate-900">Project Owner</div>
                  <div className="text-xs text-slate-500">{BOOTSTRAPPED_ADMIN_EMAIL}</div>
                </td>
                <td className="py-3 px-4">
                  <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border bg-emerald-50 text-emerald-700 border-emerald-200">
                    Super Admin
                  </span>
                </td>
                <td className="py-3 px-4 text-xs text-slate-600">All Exams</td>
                <td className="py-3 px-4 text-xs font-medium text-emerald-700">Active</td>
                <td className="py-3 px-6 text-right text-xs text-slate-400">Protected</td>
              </tr>

              {filteredAdmins.map(a => {
                const custom = a.role === 'custom' && a.customRoleId ? customRoleMap.get(a.customRoleId) || null : null;
                const def = getRoleDefinition(a.role, custom);
                const isSelf = a.uid === auth.currentUser?.uid;
                const active = a.isActive !== false;
                return (
                  <tr key={a.uid} className={`hover:bg-slate-50/70 transition-colors ${!active ? 'opacity-65' : ''}`}>
                    <td className="py-3 px-6">
                      <div className="font-medium text-slate-900 flex items-center gap-2">
                        <span>{a.name}</span>
                        {a.title && (
                          <span className="text-[11px] font-normal text-slate-500">· {a.title}</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">{a.email}</div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">{a.uid}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border ${def.badgeClass}`}>
                        {def.shortLabel}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {a.assignedExams && a.assignedExams.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {a.assignedExams.map(exId => {
                            const ex = EXAMS_LIST.find(e => e.id === exId);
                            return (
                              <span
                                key={exId}
                                className="inline-flex px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-50 text-amber-800 border border-amber-200"
                              >
                                {ex?.shortName || exId}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">{formatExamShortNames(a.assignedExams)}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {canManageRoles && !isSelf ? (
                        <button
                          type="button"
                          onClick={() => handleToggleActive(a)}
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border cursor-pointer ${
                            active
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                          }`}
                          title="Click to toggle active status"
                        >
                          {active ? 'Active' : 'Suspended'}
                        </button>
                      ) : (
                        <span className={`text-xs font-medium ${active ? 'text-emerald-700' : 'text-slate-500'}`}>
                          {active ? 'Active' : 'Suspended'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      {canManageRoles ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(a)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                            title="Edit role & exam scope"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {isSelf ? (
                            <span className="text-[11px] text-slate-400 pl-1">You</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRevoke(a)}
                              className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                              title="Revoke access"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Read-only</span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filteredAdmins.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                    No matching team members found for these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      </div>
      )}

      {/* Immutable Audit Log */}
      {sectionTab === 'logs' && (
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Audit log</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Append-only log of administrator actions across all roles. Entries cannot be modified or deleted.
          </p>
        </div>

        {loading ? (
          <div className="p-6 text-sm text-slate-500">Loading audit logs...</div>
        ) : auditLogs.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <Shield className="w-5 h-5 text-slate-400" />
            <span>No audit entries recorded yet.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-6">Action</th>
                  <th className="py-2.5 px-4">Resource</th>
                  <th className="py-2.5 px-4">Summary</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-6 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-2.5 px-6 font-mono text-xs text-slate-800 whitespace-nowrap">{log.action}</td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {log.resourceType}/{log.resourceId}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 max-w-sm truncate">{log.summary}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">{log.actorEmail}</td>
                    <td className="py-2.5 px-6 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString() : 'Just now'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}

      {/* Add / Edit Teacher or Staff Modal (Email + Phone) */}
      {showStaffModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl overflow-hidden my-6">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {editingStaffId ? 'Edit member' : `Add ${staffForm.category === 'teacher' ? 'Teacher' : 'Staff Member'}`}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  A unique {staffForm.category === 'teacher' ? 'PVT' : 'PVS'} ID code is assigned automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowStaffModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                {(['teacher', 'staff'] as StaffCategory[]).map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setStaffForm(prev => ({ ...prev, category: cat }))}
                    className={`py-2 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                      staffForm.category === cat ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {cat === 'teacher' ? 'Teacher / Faculty' : 'Staff Member'}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full name *</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={staffForm.name}
                    onChange={e => setStaffForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Dr. Ankit Verma"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Designation</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={staffForm.designation}
                    onChange={e => setStaffForm(prev => ({ ...prev, designation: e.target.value }))}
                    placeholder={staffForm.category === 'teacher' ? 'e.g. Senior Physics Faculty' : 'e.g. Student Coordinator'}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email address *</label>
                  <input
                    type="email"
                    required
                    maxLength={150}
                    value={staffForm.email}
                    onChange={e => setStaffForm(prev => ({ ...prev, email: e.target.value }))}
                    placeholder="teacher@example.com"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mobile number *</label>
                  <input
                    type="tel"
                    required
                    maxLength={20}
                    value={staffForm.phoneNumber}
                    onChange={e => setStaffForm(prev => ({ ...prev, phoneNumber: e.target.value }))}
                    placeholder="9876543210 or +91..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs"
                  />
                </div>
              </div>

              {staffForm.category === 'teacher' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subjects <span className="font-normal text-slate-400">(comma-separated)</span>
                  </label>
                  <input
                    type="text"
                    value={staffForm.subjectsText}
                    onChange={e => setStaffForm(prev => ({ ...prev, subjectsText: e.target.value }))}
                    placeholder="Physics, Mechanics, Optics"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Assigned Exams (optional)</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {EXAMS_LIST.map(ex => {
                    const checked = staffForm.assignedExams.includes(ex.id);
                    return (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => toggleStaffExam(ex.id)}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center justify-between gap-1 cursor-pointer ${
                          checked
                            ? 'bg-amber-50 border-amber-400 text-amber-900'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{ex.shortName}</span>
                        {checked && <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={staffForm.isActive}
                  onChange={e => setStaffForm(prev => ({ ...prev, isActive: e.target.checked }))}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                />
                Active member
              </label>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowStaffModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingStaff}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingStaff ? 'Saving...' : editingStaffId ? 'Save changes' : `Add ${staffForm.category}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Role Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl overflow-hidden my-6">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {editingUid ? 'Edit role & permissions' : 'Assign admin role'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Permissions take effect immediately via Firestore rules.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-sm max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Firebase Auth UID</label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingUid)}
                  value={form.uid}
                  onChange={e => setForm({ ...form, uid: e.target.value })}
                  placeholder="Copy UID from Students table"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full name</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.name}
                    onChange={e => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Rahul Verma"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Designation (optional)</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.title}
                    onChange={e => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. NEET Biology Head"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email address (must be Google-verified)</label>
                <input
                  type="email"
                  required
                  maxLength={150}
                  value={form.email}
                  onChange={e => setForm({ ...form, email: e.target.value })}
                  placeholder="member@example.com"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                <select
                  value={form.role === 'custom' ? `custom:${form.customRoleId}` : form.role}
                  onChange={e => handleRoleSelectValue(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-xs font-medium"
                >
                  {customRoles.length > 0 && (
                    <optgroup label="Owner Custom Roles">
                      {customRoles.map(cr => (
                        <option key={cr.id} value={`custom:${cr.id}`}>
                          {cr.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {ROLE_GROUPS.map(group => (
                    <optgroup key={group.id} label={group.label}>
                      {group.roles.map(role => (
                        <option key={role.id} value={role.id}>
                          {role.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                <div className="mt-2 p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex px-2 py-0.5 text-[10px] font-semibold rounded border ${selectedRoleDef.badgeClass}`}>
                      {selectedRoleDef.shortLabel}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {selectedRoleDef.allowedTabs.length} admin modules
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {selectedRoleDef.description}
                  </p>
                </div>
              </div>

              {showExamPicker && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-slate-700">
                      Assigned Exams{' '}
                      <span className="text-slate-400 font-normal">
                        {selectedRoleDef.requiresExamScope ? '(required — select 1 or more)' : '(optional — leave empty for all exams)'}
                      </span>
                    </label>
                    {form.assignedExams.length > 0 && !selectedRoleDef.requiresExamScope && (
                      <button
                        type="button"
                        onClick={() => setForm(prev => ({ ...prev, assignedExams: [] }))}
                        className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Clear (All)
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {EXAMS_LIST.map(ex => {
                      const checked = form.assignedExams.includes(ex.id);
                      return (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => toggleExam(ex.id)}
                          className={`px-2.5 py-2 rounded-lg border text-xs font-medium flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                            checked
                              ? 'bg-amber-50 border-amber-400 text-amber-900'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <span className="truncate">{ex.shortName}</span>
                          {checked && <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={e => setForm({ ...form, isActive: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                />
                <span className="text-xs font-medium text-slate-700">
                  Account active (uncheck to temporarily suspend access without deleting)
                </span>
              </label>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingUid ? 'Save changes' : 'Grant access'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Owner Custom Role Creator / Editor Modal */}
      {showCustomModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl overflow-hidden my-6">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {editingCustomRoleId ? 'Edit custom role' : 'Create custom admin role'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Choose exactly which tabs and permissions this role gets. Enforced by Firestore security rules.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomRole} className="p-6 space-y-4 text-sm max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Role name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={customForm.name}
                    onChange={e => setCustomForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. PYQ Content Lead"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Short badge</label>
                  <input
                    type="text"
                    required
                    maxLength={24}
                    value={customForm.shortLabel}
                    onChange={e => setCustomForm(prev => ({ ...prev, shortLabel: e.target.value }))}
                    placeholder="e.g. PYQ Lead"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  maxLength={300}
                  value={customForm.description}
                  onChange={e => setCustomForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Describe what this role is responsible for..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Badge color</label>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_KEYS.map(key => {
                    const style = ROLE_ACCENT_STYLES[key];
                    const selected = customForm.accent === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setCustomForm(prev => ({ ...prev, accent: key }))}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                          selected ? `${style.badgeClass} ring-2 ring-slate-900/15` : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${style.dotClass}`} />
                        {style.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    Allowed Admin Sections ({customForm.allowedTabs.length} selected)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomForm(prev => ({
                        ...prev,
                        allowedTabs:
                          prev.allowedTabs.length === ADMIN_TAB_OPTIONS.length
                            ? ['overview']
                            : ADMIN_TAB_OPTIONS.map(t => t.id),
                      }))
                    }
                    className="text-[11px] font-medium text-violet-700 hover:underline cursor-pointer"
                  >
                    {customForm.allowedTabs.length === ADMIN_TAB_OPTIONS.length ? 'Clear all' : 'Select all'}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {ADMIN_TAB_OPTIONS.map(opt => {
                    const checked = customForm.allowedTabs.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleCustomTab(opt.id)}
                        className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                          checked ? 'bg-violet-50 border-violet-300 text-violet-900' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                          <span className="truncate">{opt.label}</span>
                          {checked && <Check className="w-3.5 h-3.5 text-violet-600 shrink-0" />}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5 truncate">{opt.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-2.5">
                <div className="text-xs font-semibold text-slate-700">Scope &amp; action permissions</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label className="flex items-center gap-2 p-2 rounded-lg border border-amber-200 bg-amber-50/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={customForm.requiresExamScope}
                      onChange={e => setCustomForm(prev => ({ ...prev, requiresExamScope: e.target.checked }))}
                      className="rounded border-slate-300"
                    />
                    <span className="font-medium text-amber-900">Require assigned exam(s)</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={customForm.isReadOnly}
                      onChange={e => setCustomForm(prev => ({ ...prev, isReadOnly: e.target.checked }))}
                      className="rounded border-slate-300"
                    />
                    <span className="font-medium text-slate-800">Read-only (no create/edit/delete)</span>
                  </label>

                  {!customForm.isReadOnly && (
                    <>
                      {[
                        { key: 'canEditContent', label: 'Create & edit tests, batches, PYQs & subjects' },
                        { key: 'canDeleteContent', label: 'Delete tests, batches & PYQs' },
                        { key: 'canHostLive', label: 'Host live classes & classroom polls' },
                        { key: 'canEndLiveClasses', label: 'End / close live classes' },
                        { key: 'canManageTeachers', label: 'Manage batch teachers & faculty section' },
                        { key: 'canManageOrders', label: 'Approve / revoke orders & payments' },
                        { key: 'canManageStudents', label: 'View student directory & stats' },
                        { key: 'canManageXpLevels', label: 'Manage XP Hub levels & batch leagues' },
                        { key: 'canManageSchedules', label: 'Edit exam countdown schedules' },
                        { key: 'canManageAnnouncements', label: 'Publish notices & announcements' },
                        { key: 'canManageBanners', label: 'Manage front-page slider banners' },
                        { key: 'canManageBlogs', label: 'Create, edit & publish blog posts' },
                      ].map(item => (
                        <label
                          key={item.key}
                          className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(customForm[item.key as keyof CustomRoleFormState])}
                            onChange={e =>
                              setCustomForm(prev => ({ ...prev, [item.key]: e.target.checked }))
                            }
                            className="rounded border-slate-300 text-emerald-600"
                          />
                          <span className="text-slate-700">{item.label}</span>
                        </label>
                      ))}
                    </>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCustomModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCustom}
                  className="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingCustom ? 'Saving...' : editingCustomRoleId ? 'Save role' : 'Create role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
