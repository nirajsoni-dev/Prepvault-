import React, { useEffect, useState } from 'react';
import { Announcement, ExamType } from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import {
  adminDeleteAnnouncement,
  adminSaveAnnouncement,
} from '../../firebase/adminService';
import { Edit2, Megaphone, Plus, Trash2, X } from 'lucide-react';

interface AnnouncementsManagerProps {
  announcements: Announcement[];
  loading: boolean;
  openCreateNonce?: number;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

export const AnnouncementsManager: React.FC<AnnouncementsManagerProps> = ({
  announcements,
  loading,
  openCreateNonce,
  onRefresh,
  onToast,
  onConfirm,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    message: '',
    targetExam: 'all' as ExamType | 'all',
    priority: 'important' as Announcement['priority'],
    isActive: true,
  });

  useEffect(() => {
    if (openCreateNonce && openCreateNonce > 0) {
      openCreate();
    }
  }, [openCreateNonce]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      message: '',
      targetExam: 'all',
      priority: 'important',
      isActive: true,
    });
    setShowModal(true);
  };

  const openEdit = (ann: Announcement) => {
    setEditing(ann);
    setForm({
      title: ann.title,
      message: ann.message,
      targetExam: ann.targetExam,
      priority: ann.priority,
      isActive: ann.isActive,
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminSaveAnnouncement(form, editing?.id);
      onToast(editing ? `Updated "${form.title}"` : `Published "${form.title}"`);
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save announcement.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (ann: Announcement) => {
    try {
      await adminSaveAnnouncement(
        {
          title: ann.title,
          message: ann.message,
          targetExam: ann.targetExam,
          priority: ann.priority,
          isActive: !ann.isActive,
        },
        ann.id
      );
      onToast(ann.isActive ? 'Announcement paused' : 'Announcement live');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleDelete = (ann: Announcement) => {
    onConfirm({
      title: 'Delete announcement',
      message: `Remove "${ann.title}" permanently?`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await adminDeleteAnnouncement(ann.id, ann.title);
          onToast(`Deleted "${ann.title}"`);
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete announcement.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Active notices appear directly at the top of the student Home screen for the selected exam cohort.
        </p>
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New announcement
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-16 px-6 animate-pulse flex items-center gap-4">
                <div className="h-4 w-72 bg-slate-200 rounded" />
              </div>
            ))}
          </div>
        ) : announcements.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <Megaphone className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-800">No announcements posted yet</p>
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Post first announcement
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {announcements.map(ann => (
              <div key={ann.id} className="p-5 flex items-start justify-between gap-4 hover:bg-slate-50/60 transition-colors">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="text-sm font-semibold text-slate-900">{ann.title}</span>
                    <span aria-hidden="true">·</span>
                    <span className={
                      ann.priority === 'urgent'
                        ? 'text-red-700 font-medium'
                        : ann.priority === 'important'
                        ? 'text-amber-700 font-medium'
                        : 'text-sky-700 font-medium'
                    }>
                      {ann.priority === 'urgent' ? 'Urgent' : ann.priority === 'important' ? 'Important' : 'Info'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {ann.targetExam === 'all'
                        ? 'All students'
                        : EXAMS_LIST.find(e => e.id === ann.targetExam)?.shortName || ann.targetExam}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={ann.isActive ? 'text-emerald-700' : 'text-slate-400'}>
                      {ann.isActive ? 'Live' : 'Paused'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">{ann.message}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleActive(ann)}
                    className="px-2.5 py-1 text-xs font-medium border border-slate-200 bg-white hover:bg-slate-50 rounded-md text-slate-700 cursor-pointer"
                  >
                    {ann.isActive ? 'Pause' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(ann)}
                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                    title="Edit"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(ann)}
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

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? 'Edit announcement' : 'New announcement'}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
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
                  value={form.message}
                  onChange={e => setForm({ ...form, message: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Target audience</label>
                  <select
                    value={form.targetExam}
                    onChange={e => setForm({ ...form, targetExam: e.target.value as ExamType | 'all' })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="all">All students</option>
                    {EXAMS_LIST.map(ex => (
                      <option key={ex.id} value={ex.id}>{ex.shortName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={e => setForm({ ...form, priority: e.target.value as Announcement['priority'] })}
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
                  checked={form.isActive}
                  onChange={e => setForm({ ...form, isActive: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600"
                />
                Publish immediately
              </label>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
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
                  {saving ? 'Saving...' : 'Save announcement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
