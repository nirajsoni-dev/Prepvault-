import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CourseSection,
  CourseSectionAccent,
  CourseSectionIconKey,
  CourseSectionItem,
  CourseSectionItemType,
  ManagedCourse,
} from '../../types';
import {
  adminDeleteCourseSection,
  adminDeleteCourseSectionItem,
  adminFetchCourseSectionItems,
  adminFetchCourseSections,
  adminSaveCourseSection,
  adminSaveCourseSectionItem,
  adminToggleCourseSectionFreePreview,
  adminToggleCourseSectionItemFreePreview,
} from '../../firebase/courseSectionService';
import {
  COURSE_SECTION_ACCENTS,
  COURSE_SECTION_ICONS,
  COURSE_SECTION_ITEM_TYPES,
  QUICK_SECTION_PRESETS,
  getCourseSectionIcon,
  getCourseSectionTint,
} from '../../utils/courseSections';
import {
  Edit2,
  ExternalLink,
  Eye,
  FileText,
  FolderPlus,
  Link2,
  Lock,
  Plus,
  Trash2,
  Video,
  X,
} from 'lucide-react';

interface CourseSectionsPanelProps {
  course: ManagedCourse;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

const EMPTY_SECTION_FORM = {
  title: '',
  subtitle: '',
  iconKey: 'folder' as CourseSectionIconKey,
  accentColor: 'indigo' as CourseSectionAccent,
  orderIndex: 1,
  isFreePreview: false,
  isPublished: true,
};

const EMPTY_ITEM_FORM = {
  itemType: 'resource' as CourseSectionItemType,
  title: '',
  body: '',
  url: '',
  durationLabel: '',
  orderIndex: 1,
  isFreePreview: false,
  isPublished: true,
};

export const CourseSectionsPanel: React.FC<CourseSectionsPanelProps> = ({
  course,
  onToast,
  onConfirm,
}) => {
  const [sections, setSections] = useState<CourseSection[]>([]);
  const [items, setItems] = useState<CourseSectionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedSectionId, setSelectedSectionId] = useState('');

  // Section modal
  const [showSectionModal, setShowSectionModal] = useState(false);
  const [editingSection, setEditingSection] = useState<CourseSection | null>(null);
  const [sectionForm, setSectionForm] = useState(EMPTY_SECTION_FORM);
  const [savingSection, setSavingSection] = useState(false);

  // Section item modal
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<CourseSectionItem | null>(null);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM_FORM);
  const [savingItem, setSavingItem] = useState(false);

  const [busyPreviewId, setBusyPreviewId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!course.id) return;
    setLoading(true);
    try {
      const [secList, itemList] = await Promise.all([
        adminFetchCourseSections(course.id),
        adminFetchCourseSectionItems(course.id),
      ]);
      setSections(secList);
      setItems(itemList);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load custom sections.', 'error');
    } finally {
      setLoading(false);
    }
  }, [course.id, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (sections.length === 0) {
      setSelectedSectionId('');
    } else if (!sections.some(s => s.id === selectedSectionId)) {
      setSelectedSectionId(sections[0].id);
    }
  }, [sections, selectedSectionId]);

  const selectedSection = useMemo(
    () => sections.find(s => s.id === selectedSectionId) || null,
    [sections, selectedSectionId]
  );

  const sectionItems = useMemo(
    () => items.filter(i => i.sectionId === selectedSectionId),
    [items, selectedSectionId]
  );

  const openCreateSection = (preset?: (typeof QUICK_SECTION_PRESETS)[number]) => {
    setEditingSection(null);
    setSectionForm({
      title: preset?.title || '',
      subtitle: preset?.subtitle || '',
      iconKey: preset?.iconKey || 'folder',
      accentColor: preset?.accentColor || 'indigo',
      orderIndex: sections.length + 1,
      isFreePreview: false,
      isPublished: true,
    });
    setShowSectionModal(true);
  };

  const openEditSection = (sec: CourseSection) => {
    setEditingSection(sec);
    setSectionForm({
      title: sec.title,
      subtitle: sec.subtitle || '',
      iconKey: sec.iconKey,
      accentColor: sec.accentColor,
      orderIndex: sec.orderIndex,
      isFreePreview: Boolean(sec.isFreePreview),
      isPublished: sec.isPublished,
    });
    setShowSectionModal(true);
  };

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sectionForm.title.trim().length < 2) {
      onToast('Section title must be at least 2 characters.', 'error');
      return;
    }
    setSavingSection(true);
    try {
      const savedId = await adminSaveCourseSection(
        course.id,
        sectionForm,
        editingSection?.id
      );
      onToast(
        editingSection
          ? `Updated section "${sectionForm.title}"`
          : `Added section "${sectionForm.title}" to course`
      );
      setShowSectionModal(false);
      await loadData();
      setSelectedSectionId(savedId);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save section.', 'error');
    } finally {
      setSavingSection(false);
    }
  };

  const handleToggleSectionPreview = async (sec: CourseSection) => {
    const next = !sec.isFreePreview;
    setBusyPreviewId(`sec_${sec.id}`);
    try {
      await adminToggleCourseSectionFreePreview(course.id, sec.id, next, sec.title);
      setSections(prev => prev.map(row => (row.id === sec.id ? { ...row, isFreePreview: next } : row)));
      onToast(next ? `"${sec.title}" marked as Free Preview` : `"${sec.title}" locked for paid students`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update preview.', 'error');
    } finally {
      setBusyPreviewId(null);
    }
  };

  const handleDeleteSection = (sec: CourseSection) => {
    onConfirm({
      title: 'Delete custom section',
      message: `Remove "${sec.title}" from "${course.title}"? Items inside this section will no longer be shown to students.`,
      confirmLabel: 'Delete section',
      onConfirm: async () => {
        try {
          await adminDeleteCourseSection(course.id, sec.id, sec.title);
          onToast(`Deleted section "${sec.title}"`);
          await loadData();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete section.', 'error');
        }
      },
    });
  };

  const openCreateItem = () => {
    if (!selectedSection) return;
    setEditingItem(null);
    setItemForm({
      ...EMPTY_ITEM_FORM,
      orderIndex: sectionItems.length + 1,
      isFreePreview: Boolean(selectedSection.isFreePreview),
    });
    setShowItemModal(true);
  };

  const openEditItem = (item: CourseSectionItem) => {
    setEditingItem(item);
    setItemForm({
      itemType: item.itemType,
      title: item.title,
      body: item.body || '',
      url: item.url || '',
      durationLabel: item.durationLabel || '',
      orderIndex: item.orderIndex,
      isFreePreview: Boolean(item.isFreePreview),
      isPublished: item.isPublished,
    });
    setShowItemModal(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSection) return;
    if (!itemForm.title.trim()) {
      onToast('Item title is required.', 'error');
      return;
    }
    setSavingItem(true);
    try {
      await adminSaveCourseSectionItem(
        course.id,
        {
          sectionId: selectedSection.id,
          ...itemForm,
        },
        editingItem?.id
      );
      onToast(editingItem ? 'Section item updated' : `Added "${itemForm.title}" to ${selectedSection.title}`);
      setShowItemModal(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save item.', 'error');
    } finally {
      setSavingItem(false);
    }
  };

  const handleToggleItemPreview = async (item: CourseSectionItem) => {
    const next = !item.isFreePreview;
    setBusyPreviewId(`it_${item.id}`);
    try {
      await adminToggleCourseSectionItemFreePreview(course.id, item.id, next, item.title);
      setItems(prev => prev.map(row => (row.id === item.id ? { ...row, isFreePreview: next } : row)));
      onToast(next ? `"${item.title}" unlocked as Free Preview` : `"${item.title}" locked for buyers only`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update preview.', 'error');
    } finally {
      setBusyPreviewId(null);
    }
  };

  const handleDeleteItem = (item: CourseSectionItem) => {
    onConfirm({
      title: 'Delete item',
      message: `Remove "${item.title}" from "${selectedSection?.title || 'this section'}"?`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await adminDeleteCourseSectionItem(course.id, item.id, item.title);
          onToast('Item deleted');
          await loadData();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete item.', 'error');
        }
      },
    });
  };

  const getItemIcon = (type: CourseSectionItemType) => {
    if (type === 'video') return Video;
    if (type === 'link') return Link2;
    return FileText;
  };

  return (
    <div className="space-y-4">
      {/* Quick Add Presets Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="text-sm font-semibold text-slate-900">
            Custom Sections for {course.title}
          </div>
          <p className="text-xs text-slate-500">
            Add new sections alongside Subjects, Tests, Resources &amp; Notices — students see them right inside this course.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCreateSection()}
          className="h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          New Section
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-slate-500 mr-1">Quick add:</span>
        {QUICK_SECTION_PRESETS.filter(
          preset => !sections.some(s => s.title.toLowerCase() === preset.title.toLowerCase())
        ).map(preset => (
          <button
            key={preset.title}
            type="button"
            onClick={() => openCreateSection(preset)}
            className="px-2.5 py-1 bg-white border border-slate-200 hover:border-emerald-400 hover:text-emerald-700 rounded-lg text-[11px] font-semibold text-slate-700 cursor-pointer transition-colors"
          >
            + {preset.title}
          </button>
        ))}
      </div>

      {/* Main Split: Sections List (Left) | Items inside Section (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Sections ({sections.length})</h3>
              <p className="text-[11px] text-slate-500">Select a section to add content</p>
            </div>
            <button
              type="button"
              onClick={() => openCreateSection()}
              className="px-2.5 py-1.5 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>

          {loading ? (
            <div className="p-4 space-y-2.5">
              {[1, 2].map(i => (
                <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : sections.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <FolderPlus className="w-6 h-6 text-slate-300 mx-auto" />
              <p className="text-xs font-semibold text-slate-700">No custom sections yet</p>
              <p className="text-[11px] text-slate-500">
                Create sections like DPP Sheets, Formula Revision, Class Schedule, or Doubt Sessions.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sections.map(sec => {
                const Icon = getCourseSectionIcon(sec.iconKey);
                const tint = getCourseSectionTint(sec.accentColor);
                const isSelected = sec.id === selectedSectionId;
                const count = items.filter(i => i.sectionId === sec.id).length;
                return (
                  <div
                    key={sec.id}
                    className={`px-4 py-3 flex items-center justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedSectionId(sec.id)}
                      className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                    >
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${tint}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          <span className="font-mono text-slate-400 mr-1">#{sec.orderIndex}</span>
                          {sec.title}
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1 tabular-nums">
                          <span>{count} {count === 1 ? 'item' : 'items'}</span>
                          <span>·</span>
                          <span className={sec.isPublished ? 'text-emerald-700' : 'text-amber-700'}>
                            {sec.isPublished ? 'Live' : 'Draft'}
                          </span>
                          {sec.isFreePreview && (
                            <span className="text-emerald-700 font-semibold">· Preview</span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyPreviewId === `sec_${sec.id}`}
                        onClick={() => handleToggleSectionPreview(sec)}
                        className={`p-1.5 rounded-md cursor-pointer disabled:opacity-50 ${
                          sec.isFreePreview
                            ? 'text-emerald-700 bg-emerald-50'
                            : 'text-slate-400 hover:text-emerald-700'
                        }`}
                        title={sec.isFreePreview ? 'Free Preview enabled (click to lock)' : 'Paid only (click for Free Preview)'}
                      >
                        {sec.isFreePreview ? <Eye className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditSection(sec)}
                        className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
                        title="Edit section"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSection(sec)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer"
                        title="Delete section"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {!selectedSection ? (
            <div className="p-12 text-center space-y-2">
              <FolderPlus className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-800">Select or create a custom section</p>
              <p className="text-xs text-slate-500">
                Add PDFs, videos, text notes, or external links inside any custom section.
              </p>
            </div>
          ) : (
            <>
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                    Custom Section #{selectedSection.orderIndex}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 truncate">{selectedSection.title}</h3>
                  {selectedSection.subtitle && (
                    <p className="text-xs text-slate-500 truncate mt-0.5">{selectedSection.subtitle}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={openCreateItem}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Item
                </button>
              </div>

              {sectionItems.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-700">No items in &ldquo;{selectedSection.title}&rdquo; yet</p>
                  <p className="text-xs text-slate-500">
                    Click &ldquo;Add Item&rdquo; above to add a PDF/file, video, text note, or link.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {sectionItems.map(item => {
                    const ItemIcon = getItemIcon(item.itemType);
                    return (
                      <div key={item.id} className="px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-slate-50/70">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                            <ItemIcon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-mono text-slate-400">#{item.orderIndex}</span>
                              <span className="font-semibold text-slate-900 truncate">{item.title}</span>
                              <span className="text-[10px] font-semibold uppercase text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                {item.itemType}
                              </span>
                              {!item.isPublished && (
                                <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                  Draft
                                </span>
                              )}
                              {item.isFreePreview ? (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                  <Eye className="w-2.5 h-2.5" />
                                  Preview
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                  <Lock className="w-2.5 h-2.5" />
                                  Paid Only
                                </span>
                              )}
                            </div>
                            {item.body && (
                              <p className="text-xs text-slate-600 line-clamp-2">{item.body}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              {item.durationLabel && <span>{item.durationLabel}</span>}
                              {item.url && (
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-emerald-700 hover:underline truncate max-w-xs"
                                >
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                  Open link
                                </a>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={busyPreviewId === `it_${item.id}`}
                            onClick={() => handleToggleItemPreview(item)}
                            className={`p-1.5 rounded-md cursor-pointer disabled:opacity-50 ${
                              item.isFreePreview
                                ? 'text-emerald-700 bg-emerald-50'
                                : 'text-slate-400 hover:text-emerald-700'
                            }`}
                            title={item.isFreePreview ? 'Visible before purchase (click to lock)' : 'Paid only (click for Free Preview)'}
                          >
                            {item.isFreePreview ? <Eye className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditItem(item)}
                            className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
                            title="Edit item"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer"
                            title="Delete item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Create/Edit Section Modal */}
      {showSectionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingSection ? 'Edit Custom Section' : 'Add New Course Section'}
              </h3>
              <button
                type="button"
                onClick={() => setShowSectionModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSection} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Section Title</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={sectionForm.title}
                  onChange={e => setSectionForm({ ...sectionForm, title: e.target.value })}
                  placeholder="e.g. DPP Sheets, Formula Revision, Class Schedule"
                  className="w-full h-9 px-3 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Short Description</label>
                <input
                  type="text"
                  maxLength={200}
                  value={sectionForm.subtitle}
                  onChange={e => setSectionForm({ ...sectionForm, subtitle: e.target.value })}
                  placeholder="Shown below the section name in the course"
                  className="w-full h-9 px-3 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Icon</label>
                  <select
                    value={sectionForm.iconKey}
                    onChange={e =>
                      setSectionForm({ ...sectionForm, iconKey: e.target.value as CourseSectionIconKey })
                    }
                    className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white"
                  >
                    {COURSE_SECTION_ICONS.map(ic => (
                      <option key={ic.id} value={ic.id}>{ic.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Display Order</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={sectionForm.orderIndex}
                    onChange={e =>
                      setSectionForm({ ...sectionForm, orderIndex: Number(e.target.value) || 1 })
                    }
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Color Theme</label>
                <div className="flex flex-wrap gap-1.5">
                  {COURSE_SECTION_ACCENTS.map(acc => {
                    const active = sectionForm.accentColor === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setSectionForm({ ...sectionForm, accentColor: acc.id })}
                        className={`px-2.5 py-1.5 rounded-lg border inline-flex items-center gap-1.5 font-semibold cursor-pointer ${
                          active
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${acc.dotClass}`} />
                        {acc.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sectionForm.isPublished}
                    onChange={e => setSectionForm({ ...sectionForm, isPublished: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  Published (visible inside Course Sections)
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sectionForm.isFreePreview}
                    onChange={e => setSectionForm({ ...sectionForm, isFreePreview: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 mt-0.5 shrink-0"
                  />
                  <span>
                    <span className="font-semibold text-emerald-900 block">
                      Default items as Free Preview
                    </span>
                    <span className="text-[11px] text-emerald-700">
                      Each item still has its own Free Preview / Paid Only lock.
                    </span>
                  </span>
                </label>
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSectionModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSection}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingSection ? 'Saving...' : editingSection ? 'Save Section' : 'Create Section'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create/Edit Section Item Modal */}
      {showItemModal && selectedSection && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingItem ? 'Edit Item' : `Add Item to ${selectedSection.title}`}
              </h3>
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveItem} className="p-6 space-y-4 text-xs overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Content Type</label>
                  <select
                    value={itemForm.itemType}
                    onChange={e =>
                      setItemForm({ ...itemForm, itemType: e.target.value as CourseSectionItemType })
                    }
                    className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white"
                  >
                    {COURSE_SECTION_ITEM_TYPES.map(t => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Order</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={itemForm.orderIndex}
                    onChange={e => setItemForm({ ...itemForm, orderIndex: Number(e.target.value) || 1 })}
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Title</label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={itemForm.title}
                  onChange={e => setItemForm({ ...itemForm, title: e.target.value })}
                  placeholder="e.g. Kinematics DPP #1 with Solutions"
                  className="w-full h-9 px-3 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    {itemForm.itemType === 'video'
                      ? 'Video Link (YouTube, Vimeo, Drive, MP4)'
                      : itemForm.itemType === 'note'
                      ? 'Attachment Link (optional HTTPS)'
                      : 'PDF / Resource / External URL (HTTPS)'}
                  </label>
                  <input
                    type="url"
                    maxLength={600}
                    required={itemForm.itemType === 'link'}
                    value={itemForm.url}
                    onChange={e => setItemForm({ ...itemForm, url: e.target.value })}
                    placeholder="https://..."
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tag / Duration</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={itemForm.durationLabel}
                    onChange={e => setItemForm({ ...itemForm, durationLabel: e.target.value })}
                    placeholder={itemForm.itemType === 'video' ? '18 min' : 'PDF · 8 pg'}
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {itemForm.itemType === 'note' ? 'Text Content' : 'Description (optional)'}
                </label>
                <textarea
                  rows={itemForm.itemType === 'note' ? 5 : 3}
                  maxLength={4000}
                  value={itemForm.body}
                  onChange={e => setItemForm({ ...itemForm, body: e.target.value })}
                  placeholder={
                    itemForm.itemType === 'note'
                      ? 'Write formulas, schedule, instructions, or notes...'
                      : 'Short details shown to students...'
                  }
                  className="w-full p-3 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-2">
                <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={itemForm.isPublished}
                    onChange={e => setItemForm({ ...itemForm, isPublished: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  Published (visible to students)
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={itemForm.isFreePreview}
                    onChange={e => setItemForm({ ...itemForm, isFreePreview: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 mt-0.5 shrink-0"
                  />
                  <span>
                    <span className="font-semibold text-emerald-900 block">
                      Free Preview (visible before buying course)
                    </span>
                    <span className="text-[11px] text-emerald-700">
                      When off, only enrolled students can view this item.
                    </span>
                  </span>
                </label>
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingItem ? 'Saving...' : editingItem ? 'Save Item' : 'Add Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
