import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CourseChapter,
  CourseItem,
  LiveLectureStatus,
  ManagedCourse,
} from '../../types';
import {
  adminFetchAllLiveLectures,
  adminFetchCourseChapters,
  adminSaveCourseItem,
  adminSetLectureLiveStatus,
  isSafeHttpUrl,
} from '../../firebase/adminService';
import { auth } from '../../firebase/config';
import { formatScheduledDate } from '../../utils/lectureVideo';
import { LecturePlayerModal } from '../course/LecturePlayerModal';
import {
  CalendarClock,
  FolderOpen,
  Link2,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Square,
  Video,
  X,
} from 'lucide-react';

interface LiveClassesManagerProps {
  courses: ManagedCourse[];
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onOpenCourseContent: (courseId: string) => void;
  onLiveCountChange?: (liveCount: number) => void;
}

type LiveRow = { item: CourseItem; course: ManagedCourse; chapterTitle: string };

export const LiveClassesManager: React.FC<LiveClassesManagerProps> = ({
  courses,
  onToast,
  onOpenCourseContent,
  onLiveCountChange,
}) => {
  const [rows, setRows] = useState<LiveRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | LiveLectureStatus>('all');
  const [hostingRow, setHostingRow] = useState<LiveRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Schedule new live class modal
  const [showCreate, setShowCreate] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id || '');
  const [chapters, setChapters] = useState<CourseChapter[]>([]);
  const [loadingCh, setLoadingCh] = useState(false);
  const [form, setForm] = useState({
    chapterId: '',
    title: '',
    teacherName: '',
    scheduledAt: '',
    durationLabel: '60 min',
    broadcastMode: 'native' as 'native' | 'external',
    url: '',
    body: '',
    liveStatus: 'scheduled' as LiveLectureStatus,
  });
  const [saving, setSaving] = useState(false);

  // Quick Replay URL modal
  const [replayRow, setReplayRow] = useState<LiveRow | null>(null);
  const [replayUrl, setReplayUrl] = useState('');
  const [savingReplay, setSavingReplay] = useState(false);

  const loadLiveHub = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetchAllLiveLectures(courses);
      setRows(data);
      const liveNow = data.filter(r => r.item.liveStatus === 'live').length;
      onLiveCountChange?.(liveNow);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load live classes.', 'error');
    } finally {
      setLoading(false);
    }
  }, [courses, onToast, onLiveCountChange]);

  useEffect(() => {
    loadLiveHub();
  }, [loadLiveHub]);

  useEffect(() => {
    if (!showCreate || !selectedCourseId) {
      setChapters([]);
      return;
    }
    let cancelled = false;
    setLoadingCh(true);
    adminFetchCourseChapters(selectedCourseId)
      .then(list => {
        if (!cancelled) {
          setChapters(list);
          setForm(prev => ({
            ...prev,
            chapterId: list[0]?.id || '',
          }));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingCh(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showCreate, selectedCourseId]);

  const counts = useMemo(() => {
    return {
      live: rows.filter(r => r.item.liveStatus === 'live').length,
      scheduled: rows.filter(r => !r.item.liveStatus || r.item.liveStatus === 'scheduled').length,
      ended: rows.filter(r => r.item.liveStatus === 'ended').length,
      replays: rows.filter(r => r.item.liveStatus === 'ended' && isSafeHttpUrl(r.item.recordingUrl)).length,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    if (statusFilter === 'all') return rows;
    return rows.filter(r => (r.item.liveStatus || 'scheduled') === statusFilter);
  }, [rows, statusFilter]);

  const handleStatusChange = async (row: LiveRow, next: LiveLectureStatus) => {
    setBusyId(row.item.id);
    try {
      await adminSetLectureLiveStatus(row.course.id, row.item.id, next, row.item.title);
      onToast(
        next === 'live'
          ? `"${row.item.title}" is now LIVE`
          : next === 'ended'
          ? `Ended "${row.item.title}"`
          : `Moved "${row.item.title}" to Scheduled`
      );
      await loadLiveHub();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateLiveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !form.chapterId) {
      onToast('Select a course and chapter first. Create a chapter in Course Content if needed.', 'error');
      return;
    }
    const ch = chapters.find(c => c.id === form.chapterId);
    const subject: string = ch?.subject || 'physics';
    setSaving(true);
    try {
      await adminSaveCourseItem(selectedCourseId, {
        chapterId: form.chapterId,
        subject,
        itemType: 'lecture',
        title: form.title.trim(),
        orderIndex: 1,
        body: form.body.trim(),
        url: form.broadcastMode === 'external' ? form.url.trim() : '',
        durationLabel: form.durationLabel.trim(),
        isLive: true,
        liveStatus: form.liveStatus,
        broadcastMode: form.broadcastMode,
        scheduledAt: form.scheduledAt,
        teacherName: form.teacherName.trim(),
        isPublished: true,
      });
      onToast(`Scheduled live class "${form.title.trim()}"`);
      setShowCreate(false);
      setForm({
        chapterId: '',
        title: '',
        teacherName: '',
        scheduledAt: '',
        durationLabel: '60 min',
        broadcastMode: 'native',
        url: '',
        body: '',
        liveStatus: 'scheduled',
      });
      await loadLiveHub();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create live class.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReplay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replayRow) return;
    if (replayUrl.trim() && !isSafeHttpUrl(replayUrl.trim())) {
      onToast('Replay URL must start with https:// or http://', 'error');
      return;
    }
    setSavingReplay(true);
    try {
      await adminSaveCourseItem(
        replayRow.course.id,
        {
          chapterId: replayRow.item.chapterId,
          subject: replayRow.item.subject,
          itemType: 'lecture',
          title: replayRow.item.title,
          orderIndex: replayRow.item.orderIndex,
          body: replayRow.item.body,
          url: replayRow.item.url,
          durationLabel: replayRow.item.durationLabel,
          isLive: true,
          liveStatus: replayRow.item.liveStatus || 'ended',
          scheduledAt: replayRow.item.scheduledAt,
          teacherName: replayRow.item.teacherName,
          recordingUrl: replayUrl.trim(),
          isPublished: replayRow.item.isPublished,
        },
        replayRow.item.id
      );
      onToast('Replay URL saved');
      setReplayRow(null);
      await loadLiveHub();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save replay URL.', 'error');
    } finally {
      setSavingReplay(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Live Now</div>
          <div className="mt-2 flex items-center gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">{counts.live}</span>
            {counts.live > 0 && <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />}
          </div>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Scheduled</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">{counts.scheduled}</div>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Completed</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">{counts.ended}</div>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Replays Ready</div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">{counts.replays}</div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-200/70 rounded-xl self-start">
          {[
            { id: 'all' as const, label: `All (${rows.length})` },
            { id: 'live' as const, label: `Live (${counts.live})` },
            { id: 'scheduled' as const, label: `Scheduled (${counts.scheduled})` },
            { id: 'ended' as const, label: `Ended (${counts.ended})` },
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                statusFilter === tab.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadLiveHub}
            disabled={loading}
            className="h-9 px-3 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            disabled={courses.length === 0}
            onClick={() => {
              setSelectedCourseId(courses[0]?.id || '');
              setShowCreate(true);
            }}
            className="h-9 px-4 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Schedule Live Class
          </button>
        </div>
      </div>

      {/* Live Classes List */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden divide-y divide-slate-100">
        {loading && rows.length === 0 ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-16 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <Radio className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-900">
              {rows.length === 0 ? 'No live classes created yet' : 'No classes match this filter'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Schedule an in-app live broadcast with Camera, Screen Share, Live Blackboard, chat, doubts, and instant A/B/C/D polls.
            </p>
          </div>
        ) : (
          filteredRows.map(row => {
            const st = row.item.liveStatus || 'scheduled';
            const isLiveNow = st === 'live';
            const isEnded = st === 'ended';
            const hasReplay = isSafeHttpUrl(row.item.recordingUrl);

            return (
              <div
                key={`${row.course.id}_${row.item.id}`}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isLiveNow ? 'bg-rose-50 text-rose-600' : isEnded ? 'bg-slate-100 text-slate-500' : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {isLiveNow ? <Radio className="w-5 h-5" /> : isEnded ? <Video className="w-5 h-5" /> : <CalendarClock className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-medium text-slate-500">
                      {isLiveNow ? (
                        <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                          Live Now
                        </span>
                      ) : isEnded ? (
                        <span className="text-slate-600 font-semibold">Ended</span>
                      ) : (
                        <span className="text-amber-700 font-semibold">Scheduled</span>
                      )}
                      <span>· {row.course.title}</span>
                      <span>· {row.chapterTitle}</span>
                      {hasReplay && <span className="text-emerald-700 font-semibold">· Replay Ready</span>}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 truncate">{row.item.title}</h3>
                    <p className="text-xs text-slate-500 truncate">
                      {[
                        row.item.teacherName,
                        row.item.scheduledAt ? formatScheduledDate(row.item.scheduledAt) : '',
                        row.item.durationLabel,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'No schedule metadata yet'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setHostingRow(row)}
                    className={`h-9 px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      !isLiveNow && !(row.item.broadcastMode === 'external' && row.item.url)
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-slate-900 hover:bg-emerald-600'
                    }`}
                  >
                    {!isLiveNow && !(row.item.broadcastMode === 'external' && row.item.url) ? (
                      <Radio className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3 h-3 fill-current" />
                    )}
                    {row.item.broadcastMode === 'external' && row.item.url
                      ? 'Host Classroom'
                      : isLiveNow
                      ? 'Resume Studio'
                      : 'Go Live in Studio'}
                  </button>

                  {!isLiveNow && row.item.broadcastMode === 'external' && row.item.url ? (
                    <button
                      type="button"
                      disabled={busyId === row.item.id}
                      onClick={() => handleStatusChange(row, 'live')}
                      className="h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Radio className="w-3.5 h-3.5" />
                      Go Live
                    </button>
                  ) : isLiveNow ? (
                    <button
                      type="button"
                      disabled={busyId === row.item.id}
                      onClick={() => handleStatusChange(row, 'ended')}
                      className="h-9 px-3 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      End Live
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      setReplayRow(row);
                      setReplayUrl(row.item.recordingUrl || '');
                    }}
                    className="h-9 px-3 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    title="Set recording replay URL"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Replay
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenCourseContent(row.course.id)}
                    className="h-9 w-9 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center cursor-pointer"
                    title="Open Course Content"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Schedule Live Class Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Schedule Live Class</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateLiveClass} className="p-6 space-y-4 overflow-y-auto text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Course / Batch</label>
                  <select
                    value={selectedCourseId}
                    onChange={e => setSelectedCourseId(e.target.value)}
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-white text-xs"
                  >
                    {courses.map(c => (
                      <option key={c.id} value={c.id}>{c.title}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Chapter</label>
                  <select
                    required
                    disabled={loadingCh || chapters.length === 0}
                    value={form.chapterId}
                    onChange={e => setForm({ ...form, chapterId: e.target.value })}
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-white text-xs disabled:bg-slate-50"
                  >
                    {loadingCh ? (
                      <option value="">Loading chapters...</option>
                    ) : chapters.length === 0 ? (
                      <option value="">Create a chapter first</option>
                    ) : (
                      chapters.map(ch => (
                        <option key={ch.id} value={ch.id}>{ch.title}</option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Class Title</label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Kinematics Lecture 04 — Projectile Motion Live"
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Teacher / Faculty</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={form.teacherName}
                    onChange={e => setForm({ ...form, teacherName: e.target.value })}
                    placeholder="e.g. Rajeev Sir"
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Duration</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.durationLabel}
                    onChange={e => setForm({ ...form, durationLabel: e.target.value })}
                    placeholder="e.g. 90 min"
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Scheduled Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    value={form.scheduledAt}
                    onChange={e => setForm({ ...form, scheduledAt: e.target.value })}
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Status</label>
                  <select
                    value={form.liveStatus}
                    onChange={e => setForm({ ...form, liveStatus: e.target.value as LiveLectureStatus })}
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-white text-xs"
                  >
                    <option value="scheduled">Scheduled (Waiting room)</option>
                    <option value="live">Go Live Immediately</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2.5 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <label className="block text-xs font-semibold text-slate-800">Broadcast Mode</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setForm(prev => ({ ...prev, broadcastMode: 'native', url: '' }))}
                    className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      form.broadcastMode === 'native'
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold">Own Live Studio</div>
                    <div className={`text-[10px] mt-0.5 ${form.broadcastMode === 'native' ? 'text-slate-300' : 'text-slate-500'}`}>
                      Camera, Screen &amp; Board
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm(prev => ({ ...prev, broadcastMode: 'external' }))}
                    className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      form.broadcastMode === 'external'
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold">External Stream</div>
                    <div className={`text-[10px] mt-0.5 ${form.broadcastMode === 'external' ? 'text-slate-300' : 'text-slate-500'}`}>
                      YouTube Live / MP4 URL
                    </div>
                  </button>
                </div>

                {form.broadcastMode === 'native' ? (
                  <p className="text-[11px] text-emerald-700 font-medium">
                    No link needed. Open Live Studio when ready to broadcast directly to enrolled students.
                  </p>
                ) : (
                  <input
                    type="url"
                    maxLength={600}
                    value={form.url}
                    onChange={e => setForm({ ...form, url: e.target.value })}
                    placeholder="https://youtube.com/live/... or direct video stream URL"
                    className="w-full h-10 px-3 bg-white border border-slate-200 rounded-xl text-xs"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Class Description / Agenda</label>
                <textarea
                  rows={2}
                  maxLength={4000}
                  value={form.body}
                  onChange={e => setForm({ ...form, body: e.target.value })}
                  placeholder="Topics covered, DPP info, or prerequisites..."
                  className="w-full p-3 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !form.chapterId}
                  className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {saving ? 'Saving...' : 'Save Live Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Replay URL Modal */}
      {replayRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveReplay}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900">Set Recording Replay URL</h3>
              <p className="text-xs text-slate-500">{replayRow.item.title}</p>
            </div>
            <input
              type="url"
              maxLength={600}
              value={replayUrl}
              onChange={e => setReplayUrl(e.target.value)}
              placeholder="https://youtube.com/watch?v=... or .mp4 URL"
              className="w-full h-10 px-3 border border-slate-200 rounded-xl text-xs"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplayRow(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingReplay}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {savingReplay ? 'Saving...' : 'Save Replay'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PW-Style Live Classroom Host Modal */}
      {hostingRow && (
        <LecturePlayerModal
          courseId={hostingRow.course.id}
          chapterTitle={hostingRow.chapterTitle}
          lecture={hostingRow.item}
          playlist={[hostingRow.item]}
          chapterNotes={[]}
          isAdmin
          viewerName={hostingRow.item.teacherName || auth.currentUser?.displayName || 'Teacher'}
          watchedIds={[]}
          onToggleWatched={() => {}}
          onSelectLecture={() => {}}
          onClose={() => setHostingRow(null)}
          onStatusChanged={loadLiveHub}
        />
      )}
    </div>
  );
};
