import React, { useMemo, useState } from 'react';
import { ExamType, TestResult, User } from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import {
  adminDeleteUser,
  adminFetchUserResults,
  adminUpdateUser,
} from '../../firebase/adminService';
import { generateAdminUserCode, STUDENT_CLASS_OPTIONS } from '../../utils/identifiers';
import { Check, Copy, Edit2, RefreshCw, Search, Smartphone, Trash2, Users, X } from 'lucide-react';

interface StudentsManagerProps {
  users: User[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

export const StudentsManager: React.FC<StudentsManagerProps> = ({
  users,
  loading,
  onRefresh,
  onToast,
  onConfirm,
}) => {
  const [search, setSearch] = useState('');
  const [examFilter, setExamFilter] = useState<string>('all');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [userResults, setUserResults] = useState<TestResult[]>([]);
  const [loadingResults, setLoadingResults] = useState(false);

  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    phoneNumber: '',
    adminUserCode: '',
    selectedExam: 'jee-main' as ExamType,
    classGrade: 'Class 12',
    xp: 0,
    streakDays: 0,
    level: 1,
    streakFreezes: 1,
  });
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = (value: string, key: string) => {
    navigator.clipboard?.writeText(value).then(() => {
      setCopiedId(key);
      setTimeout(() => setCopiedId(prev => (prev === key ? null : prev)), 1800);
    }).catch(() => {});
  };

  const handleAssignMissingCode = async (user: User) => {
    const newCode = generateAdminUserCode();
    try {
      await adminUpdateUser(user.id, { adminUserCode: newCode });
      onToast(`Assigned Admin ID ${newCode} to ${user.name}`);
      if (selectedUser?.id === user.id) {
        setSelectedUser({ ...selectedUser, adminUserCode: newCode });
      }
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not assign Admin ID.', 'error');
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(u => {
      const matchesExam = examFilter === 'all' || u.selectedExam === examFilter;
      const matchesQuery =
        !q ||
        u.name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.phoneNumber?.toLowerCase().includes(q) ||
        u.username?.toLowerCase().includes(q) ||
        u.adminUserCode?.toLowerCase().includes(q) ||
        u.id?.toLowerCase().includes(q);
      return matchesExam && matchesQuery;
    });
  }, [users, search, examFilter]);

  const openDetails = async (user: User) => {
    setSelectedUser(user);
    setLoadingResults(true);
    try {
      const res = await adminFetchUserResults(user.id);
      setUserResults(res);
    } catch {
      onToast('Could not load student test results.', 'error');
      setUserResults([]);
    } finally {
      setLoadingResults(false);
    }
  };

  const openEdit = (user: User) => {
    setEditingUser(user);
    setEditForm({
      name: user.name || '',
      phoneNumber: user.phoneNumber || '',
      adminUserCode: user.adminUserCode || '',
      selectedExam: user.selectedExam || 'jee-main',
      classGrade: user.classGrade || 'Class 12',
      xp: user.xp ?? 0,
      streakDays: user.streakDays ?? 0,
      level: user.level ?? 1,
      streakFreezes: user.streakFreezes ?? 1,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSaving(true);
    try {
      await adminUpdateUser(editingUser.id, editForm);
      onToast(`Updated profile for ${editForm.name}`);
      setEditingUser(null);
      if (selectedUser?.id === editingUser.id) {
        setSelectedUser({ ...selectedUser, ...editForm });
      }
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update student.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (user: User) => {
    onConfirm({
      title: 'Delete student profile',
      message: `Remove ${user.name} (${user.email}) from the Firestore users collection? This does not delete their Google Auth account.`,
      confirmLabel: 'Delete profile',
      onConfirm: async () => {
        try {
          await adminDeleteUser(user.id, user.name);
          onToast(`Deleted ${user.name}`);
          if (selectedUser?.id === user.id) setSelectedUser(null);
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete student.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name, Admin ID, mobile, @username, email, or UID..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-900"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={examFilter}
            onChange={e => setExamFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-emerald-500"
          >
            <option value="all">All exams</option>
            {EXAMS_LIST.map(ex => (
              <option key={ex.id} value={ex.id}>
                {ex.shortName}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {filtered.length} of {users.length}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4, 5].map(i => (
              <div key={i} className="h-12 px-6 flex items-center gap-4 animate-pulse">
                <div className="h-3.5 w-40 bg-slate-200 rounded" />
                <div className="h-3.5 w-48 bg-slate-100 rounded" />
                <div className="h-3.5 w-20 bg-slate-100 rounded ml-auto" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-2">
            <Users className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-800">No students match this filter</p>
            <p className="text-xs text-slate-500">
              Students appear here automatically after signing in with Google in PrepVault.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Student</th>
                  <th className="py-2.5 px-4">Admin User ID</th>
                  <th className="py-2.5 px-4">Mobile / Auth</th>
                  <th className="py-2.5 px-4">Target exam</th>
                  <th className="py-2.5 px-4 text-right">Tests</th>
                  <th className="py-2.5 px-4 text-right">Accuracy</th>
                  <th className="py-2.5 px-4 text-right">XP</th>
                  <th className="py-2.5 px-4">Joined</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(u => {
                  const examLabel = EXAMS_LIST.find(e => e.id === u.selectedExam)?.shortName || u.selectedExam;
                  const providerLabel =
                    u.authProvider === 'phone' ? 'OTP' : u.authProvider === 'password' ? 'Password' : 'Google';
                  const providerStyle =
                    u.authProvider === 'phone'
                      ? 'bg-sky-50 text-sky-700 border-sky-200'
                      : u.authProvider === 'password'
                        ? 'bg-violet-50 text-violet-700 border-violet-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-5">
                        <button
                          type="button"
                          onClick={() => openDetails(u)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-medium text-slate-900 group-hover:text-emerald-700">
                            {u.name || 'Unnamed student'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {u.username ? `@${u.username}` : ''}{u.username && u.email ? ' · ' : ''}{u.email || (u.username ? '' : 'No email')}
                          </div>
                        </button>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {u.adminUserCode ? (
                          <button
                            type="button"
                            onClick={() => copyText(u.adminUserCode!, `code-${u.id}`)}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] font-mono font-semibold text-slate-800 cursor-pointer"
                            title="Copy unique internal Admin User ID"
                          >
                            <span>{u.adminUserCode}</span>
                            {copiedId === `code-${u.id}` ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3 text-slate-400" />
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAssignMissingCode(u)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed border-amber-300 bg-amber-50 hover:bg-amber-100 text-[11px] font-semibold text-amber-800 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Generate ID
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="text-xs font-mono text-slate-800 flex items-center gap-1">
                          {u.phoneNumber ? (
                            <>
                              <Smartphone className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{u.phoneNumber}</span>
                            </>
                          ) : (
                            <span className="text-slate-400 font-sans">No mobile</span>
                          )}
                        </div>
                        <span className={`inline-flex mt-0.5 px-1.5 py-0.25 text-[10px] font-semibold rounded border ${providerStyle}`}>
                          {providerLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {examLabel} · {u.classGrade || 'Class 12'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-800 tabular-nums">
                        {u.testsAttempted ?? 0}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-800 tabular-nums">
                        {u.accuracy ?? 0}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-900 tabular-nums">
                        {(u.xp ?? 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {u.joinedDate || '—'}
                      </td>
                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          title="Edit student"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(u)}
                          className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors ml-1 cursor-pointer"
                          title="Delete student profile"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Student Detail Drawer */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
          <div className="w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-900 truncate">{selectedUser.name}</h3>
                <p className="text-xs text-slate-500 truncate">{selectedUser.email} · {selectedUser.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Close details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium">Internal Admin User ID</span>
                  {selectedUser.adminUserCode ? (
                    <button
                      type="button"
                      onClick={() => copyText(selectedUser.adminUserCode!, `drawer-code-${selectedUser.id}`)}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-900 cursor-pointer"
                    >
                      {selectedUser.adminUserCode}
                      {copiedId === `drawer-code-${selectedUser.id}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-slate-400" />}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleAssignMissingCode(selectedUser)}
                      className="text-amber-700 font-semibold hover:underline cursor-pointer"
                    >
                      Generate now
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium">Mobile Number</span>
                  <span className="font-mono text-slate-900">{selectedUser.phoneNumber || 'Not provided'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium">Username</span>
                  <span className="font-mono text-slate-900">{selectedUser.username ? `@${selectedUser.username}` : '—'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium">Sign-in Method</span>
                  <span className="capitalize font-semibold text-slate-800">{selectedUser.authProvider || 'google'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium">Joined</span>
                  <span className="text-slate-800">{selectedUser.joinedDate || '—'}</span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200">
                  <span className="text-slate-500 font-medium">Firebase UID</span>
                  <button
                    type="button"
                    onClick={() => copyText(selectedUser.id, `drawer-uid-${selectedUser.id}`)}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <span className="truncate max-w-[180px]">{selectedUser.id}</span>
                    {copiedId === `drawer-uid-${selectedUser.id}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-slate-400" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 pb-5 border-b border-slate-200">
                <div>
                  <span className="text-xs text-slate-500 block">XP</span>
                  <span className="text-lg font-bold font-mono text-slate-900 tabular-nums">
                    {(selectedUser.xp ?? 0).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Streak</span>
                  <span className="text-lg font-bold font-mono text-slate-900 tabular-nums">
                    {selectedUser.streakDays ?? 0}d
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Accuracy</span>
                  <span className="text-lg font-bold font-mono text-slate-900 tabular-nums">
                    {selectedUser.accuracy ?? 0}%
                  </span>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-3">Saved test results</h4>
                {loadingResults ? (
                  <p className="text-xs text-slate-500">Loading attempts...</p>
                ) : userResults.length === 0 ? (
                  <p className="text-xs text-slate-500">No cloud test submissions saved for this student yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {userResults.map(res => (
                      <div key={res.attemptId} className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">
                            {res.testTitle || res.testId}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {res.completedAt} · Accuracy {res.accuracy}%
                          </div>
                        </div>
                        <div className="text-right font-mono text-sm font-semibold text-slate-900 tabular-nums shrink-0">
                          {res.score}/{res.maxMarks || 0}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => openEdit(selectedUser)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Edit profile
              </button>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Edit student</h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full name</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={editForm.name}
                    onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mobile number</label>
                  <input
                    type="tel"
                    maxLength={20}
                    placeholder="+919876543210"
                    value={editForm.phoneNumber}
                    onChange={e => setEditForm({ ...editForm, phoneNumber: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-700">Unique Internal Admin ID</label>
                  <button
                    type="button"
                    onClick={() => setEditForm({ ...editForm, adminUserCode: generateAdminUserCode() })}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Regenerate
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={32}
                  placeholder="PVU-26-XXXXX"
                  value={editForm.adminUserCode}
                  onChange={e => setEditForm({ ...editForm, adminUserCode: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs uppercase focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Target exam</label>
                  <select
                    value={editForm.selectedExam}
                    onChange={e => setEditForm({ ...editForm, selectedExam: e.target.value as ExamType })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {EXAMS_LIST.map(ex => (
                      <option key={ex.id} value={ex.id}>{ex.shortName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Class / grade</label>
                  <select
                    value={editForm.classGrade}
                    onChange={e => setEditForm({ ...editForm, classGrade: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {!STUDENT_CLASS_OPTIONS.includes(editForm.classGrade as typeof STUDENT_CLASS_OPTIONS[number]) && editForm.classGrade && (
                      <option value={editForm.classGrade}>{editForm.classGrade}</option>
                    )}
                    {STUDENT_CLASS_OPTIONS.map(cls => (
                      <option key={cls} value={cls}>{cls}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">XP balance</label>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    value={editForm.xp}
                    onChange={e => setEditForm({ ...editForm, xp: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Streak days</label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={editForm.streakDays}
                    onChange={e => setEditForm({ ...editForm, streakDays: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Level</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={editForm.level}
                    onChange={e => setEditForm({ ...editForm, level: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Streak freezes</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={editForm.streakFreezes}
                    onChange={e => setEditForm({ ...editForm, streakFreezes: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
