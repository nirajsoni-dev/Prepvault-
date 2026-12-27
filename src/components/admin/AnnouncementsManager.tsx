import React, { useEffect, useMemo, useState } from 'react';
import {
  Announcement,
  BatchNotice,
  ExamType,
  ManagedCourse,
  StudentNotice,
  User,
} from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import {
  adminDeleteAnnouncement,
  adminDeleteBatchNotice,
  adminDeleteStudentNotice,
  adminFetchStudentNotices,
  adminSaveAnnouncement,
  adminSaveBatchNotice,
  adminSaveStudentNotice,
  fetchBatchNotices,
} from '../../firebase/adminService';
import {
  BookOpen,
  Edit2,
  Megaphone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';

type NoticeTab = 'public' | 'batch' | 'student';

interface AnnouncementsManagerProps {
  announcements: Announcement[];
  courses: ManagedCourse[];
  users: User[];
  loading: boolean;
  allowedExamIds?: ExamType[];
  allowAllTarget?: boolean;
  canUseBatchTab?: boolean;
  canUseStudentTab?: boolean;
  openCreateNonce?: number;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

export const AnnouncementsManager: React.FC<AnnouncementsManagerProps> = ({
  announcements,
  courses,
  users,
  loading,
  allowedExamIds,
  allowAllTarget = true,
  canUseBatchTab = true,
  canUseStudentTab = true,
  openCreateNonce,
  onRefresh,
  onToast,
  onConfirm,
}) => {
  const availableExams = useMemo(
    () => (allowedExamIds && allowedExamIds.length > 0
      ? EXAMS_LIST.filter(ex => allowedExamIds.includes(ex.id))
      : EXAMS_LIST),
    [allowedExamIds]
  );
  const [activeTab, setActiveTab] = useState<NoticeTab>('public');

  // Public/Exam notice modal state
  const [showPublicModal, setShowPublicModal] = useState(false);
  const [editingPublic, setEditingPublic] = useState<Announcement | null>(null);
  const [saving, setSaving] = useState(false);
  const [publicForm, setPublicForm] = useState({
    title: '',
    message: '',
    targetExam: 'all' as ExamType | 'all',
    priority: 'important' as Announcement['priority'],
    isActive: true,
  });

  // Batch notice state
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [batchNotices, setBatchNotices] = useState<BatchNotice[]>([]);
  const [loadingBatch, setLoadingBatch] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [editingBatch, setEditingBatch] = useState<BatchNotice | null>(null);
  const [batchForm, setBatchForm] = useState({
    title: '',
    message: '',
    priority: 'important' as BatchNotice['priority'],
    isActive: true,
  });

  // Direct student notice state
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [studentNotices, setStudentNotices] = useState<StudentNotice[]>([]);
  const [loadingStudent, setLoadingStudent] = useState(false);
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentNotice | null>(null);
  const [studentForm, setStudentForm] = useState({
    title: '',
    message: '',
    priority: 'important' as StudentNotice['priority'],
    isActive: true,
  });

  useEffect(() => {
    if (!selectedCourseId && courses.length > 0) {
      setSelectedCourseId(courses[0].id);
    }
  }, [courses, selectedCourseId]);

  useEffect(() => {
    if (!selectedStudentId && users.length > 0) {
      setSelectedStudentId(users[0].id);
    }
  }, [users, selectedStudentId]);

  const loadBatchNotices = async (courseId: string) => {
    if (!courseId) {
      setBatchNotices([]);
      return;
    }
    setLoadingBatch(true);
    try {
      const list = await fetchBatchNotices(courseId, 50);
      setBatchNotices(list);
    } finally {
      setLoadingBatch(false);
    }
  };

  const loadStudentNotices = async (userId: string) => {
    if (!userId) {
      setStudentNotices([]);
      return;
    }
    setLoadingStudent(true);
    try {
      const list = await adminFetchStudentNotices(userId, 50);
      setStudentNotices(list);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not load student notices.', 'error');
      setStudentNotices([]);
    } finally {
      setLoadingStudent(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'batch' && selectedCourseId) {
      loadBatchNotices(selectedCourseId);
    }
  }, [activeTab, selectedCourseId]);

  useEffect(() => {
    if (activeTab === 'student' && selectedStudentId) {
      loadStudentNotices(selectedStudentId);
    }
  }, [activeTab, selectedStudentId]);

  useEffect(() => {
    if (openCreateNonce && openCreateNonce > 0) {
      setActiveTab('public');
      openCreatePublic();
    }
  }, [openCreateNonce]);

  const filteredUsers = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      u =>
        (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.phoneNumber || '').toLowerCase().includes(q)
    );
  }, [users, studentSearch]);

  const selectedCourse = courses.find(c => c.id === selectedCourseId);
  const selectedStudent = users.find(u => u.id === selectedStudentId);

  // Public handlers
  const openCreatePublic = () => {
    setEditingPublic(null);
    const defaultTarget: ExamType | 'all' = allowAllTarget
      ? 'all'
      : availableExams[0]?.id || 'jee-main';
    setPublicForm({ title: '', message: '', targetExam: defaultTarget, priority: 'important', isActive: true });
    setShowPublicModal(true);
  };

  const handleSavePublic = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminSaveAnnouncement(publicForm, editingPublic?.id);
      onToast(editingPublic ? `Updated "${publicForm.title}"` : `Published "${publicForm.title}"`);
      setShowPublicModal(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save notice.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Batch handlers
  const openCreateBatch = () => {
    if (!selectedCourseId) {
      onToast('Select a batch first.', 'error');
      return;
    }
    setEditingBatch(null);
    setBatchForm({ title: '', message: '', priority: 'important', isActive: true });
    setShowBatchModal(true);
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    setSaving(true);
    try {
      await adminSaveBatchNotice(selectedCourseId, batchForm, editingBatch?.id);
      onToast(editingBatch ? 'Updated batch notice' : `Posted notice to "${selectedCourse?.title || 'batch'}"`);
      setShowBatchModal(false);
      await loadBatchNotices(selectedCourseId);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save batch notice.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Direct student handlers
  const openCreateStudent = () => {
    if (!selectedStudentId) {
      onToast('Select a student first.', 'error');
      return;
    }
    setEditingStudent(null);
    setStudentForm({ title: '', message: '', priority: 'important', isActive: true });
    setShowStudentModal(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId) return;
    setSaving(true);
    try {
      await adminSaveStudentNotice(selectedStudentId, studentForm, editingStudent?.id);
      onToast(editingStudent ? 'Updated direct notice' : `Sent notice to ${selectedStudent?.name || 'student'}`);
      setShowStudentModal(false);
      await loadStudentNotices(selectedStudentId);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to send direct notice.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const priorityTone = (p: 'info' | 'important' | 'urgent') =>
    p === 'urgent' ? 'text-red-700 font-medium' : p === 'important' ? 'text-amber-700 font-medium' : 'text-sky-700 font-medium';

  return (
    <div className="space-y-5">
      {/* 3-Tab Switcher */}
      <div className="inline-flex p-1 bg-slate-200/70 rounded-xl flex-wrap">
        {[
          { id: 'public' as const, label: 'Public / Exam', icon: Megaphone, show: true },
          { id: 'batch' as const, label: 'Batch Notices', icon: BookOpen, show: canUseBatchTab },
          { id: 'student' as const, label: 'Direct to Student', icon: UserCheck, show: canUseStudentTab },
        ].filter(tab => tab.show).map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* PUBLIC / EXAM TAB */}
      {activeTab === 'public' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-slate-600">
              Exam-targeted notices appear only for students who selected that target exam (or All Students).
            </p>
            <button
              type="button"
              onClick={openCreatePublic}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New public notice
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3].map(i => <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />)}
              </div>
            ) : announcements.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-3">
                <Megaphone className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-800">No public notices posted yet</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {announcements.map(ann => (
                  <div key={ann.id} className="p-5 flex items-start justify-between gap-4 hover:bg-slate-50/60 transition-colors">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="text-sm font-semibold text-slate-900">{ann.title}</span>
                        <span>·</span>
                        <span className={priorityTone(ann.priority)}>{ann.priority}</span>
                        <span>·</span>
                        <span className="font-medium text-slate-700">
                          {ann.targetExam === 'all'
                            ? 'All students'
                            : `${EXAMS_LIST.find(e => e.id === ann.targetExam)?.shortName || ann.targetExam} only`}
                        </span>
                        <span>·</span>
                        <span className={ann.isActive ? 'text-emerald-700' : 'text-slate-400'}>
                          {ann.isActive ? 'Live' : 'Paused'}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">{ann.message}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await adminSaveAnnouncement(
                              { title: ann.title, message: ann.message, targetExam: ann.targetExam, priority: ann.priority, isActive: !ann.isActive },
                              ann.id
                            );
                            onToast(ann.isActive ? 'Notice paused' : 'Notice live');
                            await onRefresh();
                          } catch (err) {
                            onToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
                          }
                        }}
                        className="px-2.5 py-1 text-xs font-medium border border-slate-200 bg-white hover:bg-slate-50 rounded-md text-slate-700 cursor-pointer"
                      >
                        {ann.isActive ? 'Pause' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPublic(ann);
                          setPublicForm({ title: ann.title, message: ann.message, targetExam: ann.targetExam, priority: ann.priority, isActive: ann.isActive });
                          setShowPublicModal(true);
                        }}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                        title="Edit"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onConfirm({
                            title: 'Delete public notice',
                            message: `Remove "${ann.title}" permanently?`,
                            confirmLabel: 'Delete',
                            onConfirm: async () => {
                              await adminDeleteAnnouncement(ann.id, ann.title);
                              onToast(`Deleted "${ann.title}"`);
                              await onRefresh();
                            },
                          })
                        }
                        className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* BATCH NOTICES TAB */}
      {activeTab === 'batch' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1 max-w-md">
              <label className="text-xs font-semibold text-slate-700 whitespace-nowrap">Batch:</label>
              <select
                value={selectedCourseId}
                onChange={e => setSelectedCourseId(e.target.value)}
                className="flex-1 h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg text-slate-900"
              >
                {courses.length === 0 && <option value="">No batches created yet</option>}
                {courses.map(c => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={!selectedCourseId}
              onClick={openCreateBatch}
              className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Post batch notice
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Private to students with an active enrollment in <strong>{selectedCourse?.title || 'this batch'}</strong>. Other students cannot read these notices.
          </p>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loadingBatch ? (
              <div className="p-6 space-y-3">
                {[1, 2].map(i => <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />)}
              </div>
            ) : batchNotices.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-2">
                <BookOpen className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-800">No private notices for this batch yet</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {batchNotices.map(n => (
                  <div key={n.id} className="p-5 flex items-start justify-between gap-4 hover:bg-slate-50/60">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                        <span>·</span>
                        <span className={priorityTone(n.priority)}>{n.priority}</span>
                        <span>·</span>
                        <span className={n.isActive ? 'text-emerald-700' : 'text-slate-400'}>
                          {n.isActive ? 'Visible to enrolled' : 'Paused'}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">{n.message}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminSaveBatchNotice(selectedCourseId, { title: n.title, message: n.message, priority: n.priority, isActive: !n.isActive }, n.id);
                          onToast(n.isActive ? 'Batch notice paused' : 'Batch notice live');
                          await loadBatchNotices(selectedCourseId);
                        }}
                        className="px-2.5 py-1 text-xs font-medium border border-slate-200 bg-white hover:bg-slate-50 rounded-md text-slate-700 cursor-pointer"
                      >
                        {n.isActive ? 'Pause' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBatch(n);
                          setBatchForm({ title: n.title, message: n.message, priority: n.priority, isActive: n.isActive });
                          setShowBatchModal(true);
                        }}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onConfirm({
                            title: 'Delete batch notice',
                            message: `Remove "${n.title}" from this batch?`,
                            confirmLabel: 'Delete',
                            onConfirm: async () => {
                              await adminDeleteBatchNotice(selectedCourseId, n.id, n.title);
                              onToast('Batch notice deleted');
                              await loadBatchNotices(selectedCourseId);
                            },
                          })
                        }
                        className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* DIRECT TO STUDENT TAB */}
      {activeTab === 'student' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={e => setStudentSearch(e.target.value)}
                  placeholder="Filter student..."
                  className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <select
                value={selectedStudentId}
                onChange={e => setSelectedStudentId(e.target.value)}
                className="flex-1 max-w-md h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg text-slate-900"
              >
                {filteredUsers.length === 0 && <option value="">No matching students</option>}
                {filteredUsers.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.name} {u.username ? `(@${u.username})` : u.phoneNumber ? `(${u.phoneNumber})` : u.email ? `(${u.email})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={!selectedStudentId}
              onClick={openCreateStudent}
              className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Send personal notice
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Strictly private to <strong>{selectedStudent?.name || 'the selected student'}</strong>. No other student can read this notice.
          </p>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loadingStudent ? (
              <div className="p-6 space-y-3">
                {[1, 2].map(i => <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />)}
              </div>
            ) : studentNotices.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-2">
                <UserCheck className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-800">No personal notices sent to this student</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {studentNotices.map(n => (
                  <div key={n.id} className="p-5 flex items-start justify-between gap-4 hover:bg-slate-50/60">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                        <span>·</span>
                        <span className={priorityTone(n.priority)}>{n.priority}</span>
                        <span>·</span>
                        <span className={n.isRead ? 'text-emerald-700' : 'text-amber-700 font-medium'}>
                          {n.isRead ? 'Read' : 'Unread'}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">{n.message}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStudent(n);
                          setStudentForm({ title: n.title, message: n.message, priority: n.priority, isActive: n.isActive });
                          setShowStudentModal(true);
                        }}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onConfirm({
                            title: 'Delete personal notice',
                            message: `Remove "${n.title}" for this student?`,
                            confirmLabel: 'Delete',
                            onConfirm: async () => {
                              await adminDeleteStudentNotice(selectedStudentId, n.id, n.title);
                              onToast('Personal notice deleted');
                              await loadStudentNotices(selectedStudentId);
                            },
                          })
                        }
                        className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PUBLIC MODAL */}
      {showPublicModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingPublic ? 'Edit public notice' : 'New public / exam notice'}
              </h3>
              <button type="button" onClick={() => setShowPublicModal(false)} className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePublic} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={publicForm.title}
                  onChange={e => setPublicForm({ ...publicForm, title: e.target.value })}
                  placeholder="e.g. Admit Card Release Window Open"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Message</label>
                <textarea
                  rows={3}
                  required
                  maxLength={400}
                  value={publicForm.message}
                  onChange={e => setPublicForm({ ...publicForm, message: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Send only to</label>
                  <select
                    value={publicForm.targetExam}
                    onChange={e => setPublicForm({ ...publicForm, targetExam: e.target.value as ExamType | 'all' })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {allowAllTarget && <option value="all">All students</option>}
                    {availableExams.map(ex => (
                      <option key={ex.id} value={ex.id}>{ex.shortName} only</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                  <select
                    value={publicForm.priority}
                    onChange={e => setPublicForm({ ...publicForm, priority: e.target.value as Announcement['priority'] })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="info">Info</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={publicForm.isActive}
                  onChange={e => setPublicForm({ ...publicForm, isActive: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600"
                />
                Publish immediately
              </label>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setShowPublicModal(false)} className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer">
                  {saving ? 'Saving...' : 'Save notice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BATCH MODAL */}
      {showBatchModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingBatch ? 'Edit batch notice' : `Notice for ${selectedCourse?.title || 'batch'}`}
              </h3>
              <button type="button" onClick={() => setShowBatchModal(false)} className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBatch} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={batchForm.title}
                  onChange={e => setBatchForm({ ...batchForm, title: e.target.value })}
                  placeholder="e.g. Tomorrow Physics class shifted to 6 PM"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Message</label>
                <textarea
                  rows={3}
                  required
                  maxLength={600}
                  value={batchForm.message}
                  onChange={e => setBatchForm({ ...batchForm, message: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                <select
                  value={batchForm.priority}
                  onChange={e => setBatchForm({ ...batchForm, priority: e.target.value as BatchNotice['priority'] })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="info">Info</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={batchForm.isActive}
                  onChange={e => setBatchForm({ ...batchForm, isActive: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600"
                />
                Visible to enrolled students
              </label>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setShowBatchModal(false)} className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer">
                  {saving ? 'Posting...' : 'Post to batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DIRECT STUDENT MODAL */}
      {showStudentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingStudent ? 'Edit personal notice' : `Send to ${selectedStudent?.name || 'student'}`}
              </h3>
              <button type="button" onClick={() => setShowStudentModal(false)} className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStudent} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={studentForm.title}
                  onChange={e => setStudentForm({ ...studentForm, title: e.target.value })}
                  placeholder="e.g. Payment receipt verified / Doubt follow-up"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Message</label>
                <textarea
                  rows={3}
                  required
                  maxLength={600}
                  value={studentForm.message}
                  onChange={e => setStudentForm({ ...studentForm, message: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                <select
                  value={studentForm.priority}
                  onChange={e => setStudentForm({ ...studentForm, priority: e.target.value as StudentNotice['priority'] })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="info">Info</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setShowStudentModal(false)} className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer">
                  {saving ? 'Sending...' : 'Send personal notice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
