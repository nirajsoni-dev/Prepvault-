import React, { useMemo, useState } from 'react';
import {
  BannerLinkType,
  BlogPost,
  ExamType,
  HomeBanner,
  ManagedCourse,
} from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import {
  adminDeleteHomeBanner,
  adminSaveHomeBanner,
  adminToggleHomeBannerActive,
  MAX_ACTIVE_HOME_BANNERS,
} from '../../firebase/bannerService';
import { getBannerPreset, isSafeImageBannerUrl } from '../../utils/banners';
import { BannerPicker } from './BannerPicker';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Edit2,
  Eye,
  EyeOff,
  GraduationCap,
  Images,
  Info,
  Plus,
  Trash2,
  X,
} from 'lucide-react';

interface HomeBannersManagerProps {
  banners: HomeBanner[];
  courses: ManagedCourse[];
  blogPosts: BlogPost[];
  loading: boolean;
  allowedExamIds?: ExamType[];
  allowAllTarget?: boolean;
  canDelete?: boolean;
  isReadOnly?: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: {
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  }) => void;
}

interface BannerFormState {
  title: string;
  subtitle: string;
  bannerMedia: string;
  ctaLabel: string;
  linkType: BannerLinkType;
  linkTargetId: string;
  targetExam: ExamType | 'all';
  orderIndex: number;
  isActive: boolean;
}

function makeEmptyForm(defaultExam: ExamType | 'all', nextOrder: number, canStartActive: boolean): BannerFormState {
  return {
    title: '',
    subtitle: '',
    bannerMedia: 'preset:midnight',
    ctaLabel: '',
    linkType: 'course',
    linkTargetId: '',
    targetExam: defaultExam,
    orderIndex: nextOrder,
    isActive: canStartActive,
  };
}

export const HomeBannersManager: React.FC<HomeBannersManagerProps> = ({
  banners,
  courses,
  blogPosts,
  loading,
  allowedExamIds,
  allowAllTarget = true,
  canDelete = true,
  isReadOnly = false,
  onRefresh,
  onToast,
  onConfirm,
}) => {
  const availableExams = useMemo(
    () =>
      allowedExamIds && allowedExamIds.length > 0
        ? EXAMS_LIST.filter(e => allowedExamIds.includes(e.id))
        : EXAMS_LIST,
    [allowedExamIds]
  );
  const defaultExam: ExamType | 'all' = allowAllTarget
    ? 'all'
    : availableExams[0]?.id || 'jee-main';

  const activeBanners = useMemo(() => banners.filter(b => b.isActive), [banners]);
  const activeCount = activeBanners.length;
  const activeCapReached = activeCount >= MAX_ACTIVE_HOME_BANNERS;

  const [showModal, setShowModal] = useState(false);
  const [editingBanner, setEditingBanner] = useState<HomeBanner | null>(null);
  const [form, setForm] = useState<BannerFormState>(() =>
    makeEmptyForm(defaultExam, 1, true)
  );
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewImgBroken, setPreviewImgBroken] = useState(false);

  const courseOptions = useMemo(
    () => [...courses].sort((a, b) => a.title.localeCompare(b.title)),
    [courses]
  );
  const blogOptions = useMemo(
    () => [...blogPosts].sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')),
    [blogPosts]
  );

  const openCreate = () => {
    const nextOrder =
      banners.length > 0
        ? Math.min(60, Math.max(...banners.map(b => b.orderIndex)) + 1)
        : 1;
    setEditingBanner(null);
    setPreviewImgBroken(false);
    setForm(makeEmptyForm(defaultExam, nextOrder, !activeCapReached));
    setShowModal(true);
  };

  const openEdit = (banner: HomeBanner) => {
    setEditingBanner(banner);
    setPreviewImgBroken(false);
    setForm({
      title: banner.title,
      subtitle: banner.subtitle,
      bannerMedia: banner.bannerMedia || 'preset:midnight',
      ctaLabel: banner.ctaLabel || '',
      linkType: banner.linkType,
      linkTargetId: banner.linkTargetId || '',
      targetExam: banner.targetExam,
      orderIndex: banner.orderIndex,
      isActive: banner.isActive,
    });
    setShowModal(true);
  };

  const resolveLinkTargetTitle = (linkType: BannerLinkType, targetId: string): string => {
    if (linkType === 'course') {
      return courses.find(c => c.id === targetId)?.title || '';
    }
    if (linkType === 'blog') {
      return blogPosts.find(p => p.id === targetId)?.title || '';
    }
    return '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;

    const activatingNewOrInactive =
      form.isActive && (!editingBanner || !editingBanner.isActive);
    if (activatingNewOrInactive && activeCount >= MAX_ACTIVE_HOME_BANNERS) {
      onToast(
        `Maximum ${MAX_ACTIVE_HOME_BANNERS} active banners allowed on the front slider. Deactivate one first.`,
        'error'
      );
      return;
    }

    if (form.linkType !== 'none' && !form.linkTargetId) {
      onToast(
        `Please select a ${form.linkType === 'course' ? 'course' : 'blog post'} to redirect to.`,
        'error'
      );
      return;
    }

    setSaving(true);
    try {
      const linkTargetTitle = resolveLinkTargetTitle(form.linkType, form.linkTargetId);
      await adminSaveHomeBanner(
        {
          title: form.title,
          subtitle: form.subtitle,
          bannerMedia: form.bannerMedia,
          ctaLabel: form.ctaLabel,
          linkType: form.linkType,
          linkTargetId: form.linkType === 'none' ? '' : form.linkTargetId,
          linkTargetTitle,
          targetExam: form.targetExam,
          orderIndex: form.orderIndex,
          isActive: form.isActive,
        },
        editingBanner?.id
      );
      onToast(editingBanner ? 'Banner updated' : 'Banner added to slider');
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save banner.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (banner: HomeBanner) => {
    if (isReadOnly) return;
    const nextActive = !banner.isActive;
    if (nextActive && activeCount >= MAX_ACTIVE_HOME_BANNERS) {
      onToast(
        `Front slider allows up to ${MAX_ACTIVE_HOME_BANNERS} active banners. Deactivate another banner first.`,
        'error'
      );
      return;
    }
    setBusyId(banner.id);
    try {
      await adminToggleHomeBannerActive(banner.id, nextActive, banner.title);
      onToast(nextActive ? 'Banner activated on Home slider' : 'Banner hidden from Home slider');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update banner status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveOrder = async (index: number, direction: -1 | 1) => {
    if (isReadOnly) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= banners.length) return;
    const current = banners[index];
    const neighbor = banners[targetIdx];
    const currentOrder = current.orderIndex;
    const neighborOrder = neighbor.orderIndex === currentOrder
      ? Math.max(1, Math.min(60, currentOrder + direction))
      : neighbor.orderIndex;

    setBusyId(current.id);
    try {
      await Promise.all([
        adminSaveHomeBanner(
          {
            title: current.title,
            subtitle: current.subtitle,
            bannerMedia: current.bannerMedia,
            ctaLabel: current.ctaLabel,
            linkType: current.linkType,
            linkTargetId: current.linkTargetId,
            linkTargetTitle: current.linkTargetTitle,
            targetExam: current.targetExam,
            orderIndex: neighborOrder,
            isActive: current.isActive,
          },
          current.id
        ),
        adminSaveHomeBanner(
          {
            title: neighbor.title,
            subtitle: neighbor.subtitle,
            bannerMedia: neighbor.bannerMedia,
            ctaLabel: neighbor.ctaLabel,
            linkType: neighbor.linkType,
            linkTargetId: neighbor.linkTargetId,
            linkTargetTitle: neighbor.linkTargetTitle,
            targetExam: neighbor.targetExam,
            orderIndex: currentOrder === neighborOrder
              ? Math.max(1, Math.min(60, neighborOrder - direction))
              : currentOrder,
            isActive: neighbor.isActive,
          },
          neighbor.id
        ),
      ]);
      onToast('Banner order updated');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to reorder banners.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = (banner: HomeBanner) => {
    onConfirm({
      title: 'Delete banner?',
      message: `"${banner.title}" will be permanently removed from the Home slider list.`,
      confirmLabel: 'Delete banner',
      onConfirm: async () => {
        try {
          await adminDeleteHomeBanner(banner.id, banner.title);
          onToast('Banner deleted');
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete banner.', 'error');
        }
      },
    });
  };

  const previewPreset = getBannerPreset(form.bannerMedia);
  const previewHasSafeImg = isSafeImageBannerUrl(form.bannerMedia) && !previewImgBroken;
  const previewCta = (
    form.ctaLabel ||
    (form.linkType === 'course'
      ? 'Explore Course'
      : form.linkType === 'blog'
        ? 'Read Article'
        : '')
  ).trim();
  const previewTypeCaption =
    form.linkType === 'course'
      ? 'Featured Course'
      : form.linkType === 'blog'
        ? 'Latest Update'
        : 'Announcement';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Images className="w-4 h-4 text-emerald-600" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              Home Banner Slider
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Display 1 to {MAX_ACTIVE_HOME_BANNERS} rectangular banners on the front page. Clicking a banner redirects students directly to the linked course or blog post.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div
            className={`px-3 py-2 rounded-xl border text-xs font-semibold tabular-nums whitespace-nowrap ${
              activeCapReached
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          >
            {activeCount} / {MAX_ACTIVE_HOME_BANNERS} Active
          </div>

          {!isReadOnly && (
            <button
              type="button"
              onClick={openCreate}
              className="h-9 px-4 bg-[#0F172A] hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Banner
            </button>
          )}
        </div>
      </div>

      {/* Banners List */}
      {loading && banners.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
          Loading slider banners...
        </div>
      ) : banners.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Images className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-slate-900">
              No front-page banners yet
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Add 1 to 6 rectangular banners to highlight new batches, important announcements, or featured blog guides on the student home screen.
            </p>
          </div>
          {!isReadOnly && (
            <button
              type="button"
              onClick={openCreate}
              className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create First Banner
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {banners.map((banner, idx) => {
            const preset = getBannerPreset(banner.bannerMedia);
            const hasImg = isSafeImageBannerUrl(banner.bannerMedia);
            const examLabel =
              banner.targetExam === 'all'
                ? 'All Exams'
                : EXAMS_LIST.find(e => e.id === banner.targetExam)?.shortName || banner.targetExam;
            const liveTargetTitle =
              resolveLinkTargetTitle(banner.linkType, banner.linkTargetId) ||
              banner.linkTargetTitle ||
              banner.linkTargetId;
            const isBusy = busyId === banner.id;

            return (
              <div
                key={banner.id}
                className={`bg-white border rounded-2xl p-4 flex flex-col md:flex-row md:items-center gap-4 transition-colors ${
                  banner.isActive ? 'border-slate-200' : 'border-slate-200/70 opacity-80'
                }`}
              >
                {/* Rectangular Thumbnail */}
                <div
                  className={`relative w-full md:w-56 aspect-[16/7] rounded-xl overflow-hidden shrink-0 border border-slate-200 ${preset.gradientClass}`}
                >
                  {hasImg && (
                    <img
                      src={banner.bannerMedia}
                      alt={banner.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      onError={e => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/45 to-transparent pointer-events-none" />
                  <div className="absolute inset-x-3 bottom-2 text-white">
                    <div className="text-[11px] font-bold leading-snug line-clamp-1">
                      {banner.title}
                    </div>
                  </div>
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span className="font-mono font-semibold text-slate-700">
                      #{banner.orderIndex}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={banner.isActive ? 'font-semibold text-emerald-700' : 'font-semibold text-slate-500'}>
                      {banner.isActive ? 'Active' : 'Hidden'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{examLabel}</span>
                  </div>

                  <h3 className="font-display text-sm font-bold text-slate-900 truncate">
                    {banner.title}
                  </h3>
                  {banner.subtitle && (
                    <p className="text-xs text-slate-500 line-clamp-1">{banner.subtitle}</p>
                  )}

                  <div className="flex items-center gap-1.5 text-xs text-slate-600 pt-0.5 min-w-0">
                    {banner.linkType === 'course' ? (
                      <>
                        <GraduationCap className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="font-medium text-indigo-700 shrink-0">Course:</span>
                        <span className="truncate">{liveTargetTitle || 'Unlinked'}</span>
                      </>
                    ) : banner.linkType === 'blog' ? (
                      <>
                        <BookOpen className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="font-medium text-emerald-700 shrink-0">Blog:</span>
                        <span className="truncate">{liveTargetTitle || 'Unlinked'}</span>
                      </>
                    ) : (
                      <>
                        <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="text-slate-500">Info only (no redirect)</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Actions */}
                {!isReadOnly && (
                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      disabled={isBusy || idx === 0}
                      onClick={() => handleMoveOrder(idx, -1)}
                      title="Move earlier"
                      className="w-8 h-8 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || idx === banners.length - 1}
                      onClick={() => handleMoveOrder(idx, 1)}
                      title="Move later"
                      className="w-8 h-8 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleActive(banner)}
                      className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        banner.isActive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {banner.isActive ? (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Hide</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Show</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEdit(banner)}
                      className="w-8 h-8 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center justify-center cursor-pointer"
                      aria-label="Edit banner"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(banner)}
                        className="w-8 h-8 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                        aria-label="Delete banner"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingBanner ? 'Edit Home Banner' : 'Add Home Banner'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto p-5 space-y-4">
              {/* Live Rectangular Preview */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500">
                  Live Front-Page Preview
                </div>
                <div
                  className={`relative w-full aspect-[21/7] min-h-[140px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 ${previewPreset.gradientClass}`}
                >
                  {previewHasSafeImg && (
                    <img
                      src={form.bannerMedia}
                      alt="Banner preview"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                      onError={() => setPreviewImgBroken(true)}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-r from-slate-950/88 via-slate-950/58 to-slate-950/20 pointer-events-none" />
                  <div className="relative z-10 h-full flex flex-col justify-between p-5">
                    <span className="text-[11px] font-semibold text-emerald-300">
                      {previewTypeCaption}
                    </span>
                    <div className="max-w-md space-y-1">
                      <div className="font-display text-lg font-bold text-white leading-tight line-clamp-2">
                        {form.title.trim() || 'Banner headline appears here'}
                      </div>
                      {(form.subtitle.trim() || !form.title.trim()) && (
                        <div className="text-xs text-slate-200 line-clamp-1">
                          {form.subtitle.trim() || 'Add a crisp supporting message for students.'}
                        </div>
                      )}
                      {form.linkType !== 'none' && previewCta && (
                        <div className="inline-flex items-center gap-1 pt-0.5 text-xs font-semibold text-emerald-300">
                          <span>{previewCta}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Headline <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.title}
                    onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                    placeholder="e.g. New JEE Main 2026 Crash Batch Open"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Important Information / Subtitle
                  </label>
                  <input
                    type="text"
                    maxLength={180}
                    value={form.subtitle}
                    onChange={e => setForm(f => ({ ...f, subtitle: e.target.value }))}
                    placeholder="e.g. Live classes start Monday · Tap to view syllabus & enroll"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Target Exam</label>
                  <select
                    value={form.targetExam}
                    onChange={e => setForm(f => ({ ...f, targetExam: e.target.value as ExamType | 'all' }))}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  >
                    {allowAllTarget && <option value="all">All Exams</option>}
                    {availableExams.map(ex => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Slide Position (1–60)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={form.orderIndex}
                    onChange={e =>
                      setForm(f => ({
                        ...f,
                        orderIndex: Math.max(1, Math.min(60, Number(e.target.value) || 1)),
                      }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Redirect Target */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="text-xs font-bold text-slate-900">
                  Redirect Destination (On Tap)
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'course', label: 'Course' },
                      { id: 'blog', label: 'Blog Post' },
                      { id: 'none', label: 'Info Only' },
                    ] as { id: BannerLinkType; label: string }[]
                  ).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setForm(f => ({
                          ...f,
                          linkType: opt.id,
                          linkTargetId: f.linkType === opt.id ? f.linkTargetId : '',
                        }))
                      }
                      className={`h-9 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        form.linkType === opt.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {form.linkType === 'course' && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">
                      Select Linked Course <span className="text-red-500">*</span>
                    </label>
                    <select
                      required
                      value={form.linkTargetId}
                      onChange={e => setForm(f => ({ ...f, linkTargetId: e.target.value }))}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    >
                      <option value="">Choose a course...</option>
                      {courseOptions.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.title} {c.batchCode ? `(${c.batchCode})` : ''}
                        </option>
                      ))}
                    </select>
                    {courseOptions.length === 0 && (
                      <p className="text-[11px] text-amber-700">
                        No courses found yet. Create a course first under Batches &amp; Pricing.
                      </p>
                    )}
                  </div>
                )}

                {form.linkType === 'blog' && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">
                      Select Linked Blog Post <span className="text-red-500">*</span>
                    </label>
                    <select
                      required
                      value={form.linkTargetId}
                      onChange={e => setForm(f => ({ ...f, linkTargetId: e.target.value }))}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    >
                      <option value="">Choose a blog post...</option>
                      {blogOptions.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.title} {!p.isPublished ? '(Draft)' : ''}
                        </option>
                      ))}
                    </select>
                    {blogOptions.length === 0 && (
                      <p className="text-[11px] text-amber-700">
                        No blog posts found yet. Create one under Blog Posts.
                      </p>
                    )}
                  </div>
                )}

                {form.linkType !== 'none' && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">
                      Action Label (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      value={form.ctaLabel}
                      onChange={e => setForm(f => ({ ...f, ctaLabel: e.target.value }))}
                      placeholder={
                        form.linkType === 'course' ? 'Explore Course' : 'Read Article'
                      }
                      className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    />
                  </div>
                )}
              </div>

              {/* Banner Background Image / Gradient Preset */}
              <BannerPicker
                label="Banner Background (HTTPS Image URL or Preset Theme)"
                value={form.bannerMedia}
                onChange={next => {
                  setPreviewImgBroken(false);
                  setForm(f => ({ ...f, bannerMedia: next }));
                }}
              />

              {/* Active Toggle */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  disabled={
                    !form.isActive &&
                    activeCount >= MAX_ACTIVE_HOME_BANNERS &&
                    (!editingBanner || !editingBanner.isActive)
                  }
                  onChange={e => setForm(f => ({ ...f, isActive: e.target.checked }))}
                  className="mt-0.5 w-4 h-4 accent-emerald-600 rounded"
                />
                <span className="space-y-0.5 text-xs">
                  <span className="font-semibold text-slate-900 block">
                    Show on Home Slider
                  </span>
                  <span className="text-slate-500 block">
                    {!form.isActive &&
                    activeCount >= MAX_ACTIVE_HOME_BANNERS &&
                    (!editingBanner || !editingBanner.isActive)
                      ? `Limit reached (${MAX_ACTIVE_HOME_BANNERS} active). Hide an existing banner to activate this one.`
                      : `${activeCount} of ${MAX_ACTIVE_HOME_BANNERS} active slots currently used.`}
                  </span>
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-9 px-4 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-5 bg-[#0F172A] hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl disabled:opacity-60 cursor-pointer transition-colors"
                >
                  {saving ? 'Saving...' : editingBanner ? 'Save Changes' : 'Save Banner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
