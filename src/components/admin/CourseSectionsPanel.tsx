import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CourseSection,
  CourseSectionAccent,
  CourseSectionFolder,
  CourseSectionIconKey,
  CourseSectionItem,
  CourseSectionItemType,
  DppSheetQuestion,
  ExamType,
  ManagedCourse,
} from '../../types';
import {
  adminBulkUploadDppSheetQuestions,
  adminClearDppSheetQuestions,
  adminDeleteCourseSection,
  adminDeleteCourseSectionFolder,
  adminDeleteCourseSectionItem,
  adminDeleteDppSheetQuestion,
  adminFetchCourseSectionFolders,
  adminFetchCourseSectionItems,
  adminFetchCourseSections,
  adminSaveCourseSection,
  adminSaveCourseSectionFolder,
  adminSaveCourseSectionItem,
  adminToggleCourseSectionFolderFreePreview,
  adminToggleCourseSectionFreePreview,
  adminToggleCourseSectionItemFreePreview,
  adminUpdateDppSheetQuestionImage,
  fetchDppSheetQuestions,
} from '../../firebase/courseSectionService';
import {
  COURSE_SECTION_ACCENTS,
  COURSE_SECTION_ICONS,
  COURSE_SECTION_ITEM_TYPES,
  QUICK_SECTION_PRESETS,
  getCourseSectionIcon,
  getCourseSectionTint,
} from '../../utils/courseSections';
import { parseBulkQuestionsInput } from '../../utils/bulkQuestionParser';
import { buildQuestionCode } from '../../utils/identifiers';
import { EXAMS_LIST } from '../../data/mockData';
import { QuestionImagePicker } from './QuestionImagePicker';
import {
  ChevronRight,
  Edit2,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  Link2,
  ListChecks,
  Loader2,
  Lock,
  Plus,
  Trash2,
  Upload,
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

const EMPTY_FOLDER_FORM = {
  title: '',
  description: '',
  orderIndex: 1,
  isFreePreview: false,
  isPublished: true,
};

const EMPTY_ITEM_FORM = {
  folderId: '',
  itemType: 'resource' as CourseSectionItemType,
  title: '',
  body: '',
  url: '',
  durationLabel: '',
  orderIndex: 1,
  isFreePreview: false,
  isPublished: true,
};

function buildFolderPath(
  allFolders: CourseSectionFolder[],
  currentFolderId: string
): CourseSectionFolder[] {
  const byId = new Map(allFolders.map(f => [f.id, f]));
  const chain: CourseSectionFolder[] = [];
  const seen = new Set<string>();
  let cursor = currentFolderId;
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const node = byId.get(cursor);
    if (!node) break;
    chain.unshift(node);
    cursor = node.parentFolderId || '';
  }
  return chain;
}

export const CourseSectionsPanel: React.FC<CourseSectionsPanelProps> = ({
  course,
  onToast,
  onConfirm,
}) => {
  const [sections, setSections] = useState<CourseSection[]>([]);
  const [folders, setFolders] = useState<CourseSectionFolder[]>([]);
  const [items, setItems] = useState<CourseSectionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [currentFolderId, setCurrentFolderId] = useState('');

  // Section modal
  const [showSectionModal, setShowSectionModal] = useState(false);
  const [editingSection, setEditingSection] = useState<CourseSection | null>(null);
  const [sectionForm, setSectionForm] = useState(EMPTY_SECTION_FORM);
  const [savingSection, setSavingSection] = useState(false);

  // Folder modal
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [editingFolder, setEditingFolder] = useState<CourseSectionFolder | null>(null);
  const [folderForm, setFolderForm] = useState(EMPTY_FOLDER_FORM);
  const [savingFolder, setSavingFolder] = useState(false);

  // Section item modal
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<CourseSectionItem | null>(null);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM_FORM);
  const [savingItem, setSavingItem] = useState(false);

  const [busyPreviewId, setBusyPreviewId] = useState<string | null>(null);

  // DPP Sheet Questions modal state
  const [dppModalItem, setDppModalItem] = useState<CourseSectionItem | null>(null);
  const [dppQuestions, setDppQuestions] = useState<DppSheetQuestion[]>([]);
  const [loadingDppQs, setLoadingDppQs] = useState(false);
  const [dppBulkMode, setDppBulkMode] = useState<'pipe' | 'json'>('pipe');
  const [dppBulkText, setDppBulkText] = useState('');
  const [dppExamId, setDppExamId] = useState<ExamType>(
    (course.examIds && course.examIds[0]) || course.examId || 'jee-main'
  );
  const [dppSubject, setDppSubject] = useState('Physics');
  const [uploadingDppQs, setUploadingDppQs] = useState(false);
  const [editingDppImgQ, setEditingDppImgQ] = useState<DppSheetQuestion | null>(null);
  const [dppImgDraft, setDppImgDraft] = useState('');
  const [savingDppImg, setSavingDppImg] = useState(false);

  const loadData = useCallback(async () => {
    if (!course.id) return;
    setLoading(true);
    try {
      const [secList, folderList, itemList] = await Promise.all([
        adminFetchCourseSections(course.id),
        adminFetchCourseSectionFolders(course.id),
        adminFetchCourseSectionItems(course.id),
      ]);
      setSections(secList);
      setFolders(folderList);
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
      setCurrentFolderId('');
    } else if (!sections.some(s => s.id === selectedSectionId)) {
      setSelectedSectionId(sections[0].id);
      setCurrentFolderId('');
    }
  }, [sections, selectedSectionId]);

  const selectedSection = useMemo(
    () => sections.find(s => s.id === selectedSectionId) || null,
    [sections, selectedSectionId]
  );

  const sectionFolders = useMemo(
    () => folders.filter(f => f.sectionId === selectedSectionId),
    [folders, selectedSectionId]
  );

  const activeFolderPath = useMemo(
    () => buildFolderPath(sectionFolders, currentFolderId),
    [sectionFolders, currentFolderId]
  );

  const activeFolder = activeFolderPath.length > 0 ? activeFolderPath[activeFolderPath.length - 1] : null;

  // Folders directly inside current folder (or root if currentFolderId === '')
  const visibleFolders = useMemo(
    () =>
      sectionFolders.filter(f => (f.parentFolderId || '') === currentFolderId),
    [sectionFolders, currentFolderId]
  );

  // Items directly inside current folder (or root if currentFolderId === '')
  const visibleItems = useMemo(
    () =>
      items.filter(
        i => i.sectionId === selectedSectionId && (i.folderId || '') === currentFolderId
      ),
    [items, selectedSectionId, currentFolderId]
  );

  const selectSection = (sectionId: string) => {
    setSelectedSectionId(sectionId);
    setCurrentFolderId('');
  };

  // --- Section CRUD ---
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
      if (!editingSection) setCurrentFolderId('');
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
      message: `Remove "${sec.title}" from "${course.title}"? Folders and items inside this section will no longer be visible.`,
      confirmLabel: 'Delete section',
      onConfirm: async () => {
        try {
          await adminDeleteCourseSection(course.id, sec.id, sec.title);
          onToast(`Deleted section "${sec.title}"`);
          if (selectedSectionId === sec.id) setCurrentFolderId('');
          await loadData();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete section.', 'error');
        }
      },
    });
  };

  // --- Folder CRUD ---
  const openCreateFolder = () => {
    if (!selectedSection) return;
    setEditingFolder(null);
    setFolderForm({
      ...EMPTY_FOLDER_FORM,
      orderIndex: visibleFolders.length + 1,
      isFreePreview: Boolean(activeFolder?.isFreePreview ?? selectedSection.isFreePreview),
    });
    setShowFolderModal(true);
  };

  const openEditFolder = (fld: CourseSectionFolder) => {
    setEditingFolder(fld);
    setFolderForm({
      title: fld.title,
      description: fld.description || '',
      orderIndex: fld.orderIndex,
      isFreePreview: Boolean(fld.isFreePreview),
      isPublished: fld.isPublished,
    });
    setShowFolderModal(true);
  };

  const handleSaveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSection) return;
    if (!folderForm.title.trim()) {
      onToast('Folder name is required.', 'error');
      return;
    }
    setSavingFolder(true);
    try {
      await adminSaveCourseSectionFolder(
        course.id,
        {
          sectionId: selectedSection.id,
          parentFolderId: editingFolder ? editingFolder.parentFolderId || '' : currentFolderId,
          ...folderForm,
        },
        editingFolder?.id
      );
      onToast(
        editingFolder
          ? `Updated folder "${folderForm.title}"`
          : `Created folder "${folderForm.title}"`
      );
      setShowFolderModal(false);
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save folder.', 'error');
    } finally {
      setSavingFolder(false);
    }
  };

  const handleToggleFolderPreview = async (fld: CourseSectionFolder) => {
    const next = !fld.isFreePreview;
    setBusyPreviewId(`fld_${fld.id}`);
    try {
      await adminToggleCourseSectionFolderFreePreview(course.id, fld.id, next, fld.title);
      setFolders(prev => prev.map(row => (row.id === fld.id ? { ...row, isFreePreview: next } : row)));
      onToast(next ? `Folder "${fld.title}" marked as Free Preview` : `Folder "${fld.title}" set to paid default`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update folder.', 'error');
    } finally {
      setBusyPreviewId(null);
    }
  };

  const handleDeleteFolder = (fld: CourseSectionFolder) => {
    const nestedFolders = sectionFolders.filter(f => f.parentFolderId === fld.id).length;
    const nestedItems = items.filter(i => i.sectionId === fld.sectionId && i.folderId === fld.id).length;
    const extra =
      nestedFolders + nestedItems > 0
        ? ` Inside this folder there are ${nestedFolders} subfolder(s) and ${nestedItems} item(s); consider deleting or moving them first.`
        : '';
    onConfirm({
      title: 'Delete folder',
      message: `Remove folder "${fld.title}"?${extra}`,
      confirmLabel: 'Delete folder',
      onConfirm: async () => {
        try {
          await adminDeleteCourseSectionFolder(course.id, fld.id, fld.title);
          onToast(`Deleted folder "${fld.title}"`);
          if (currentFolderId === fld.id) {
            setCurrentFolderId(fld.parentFolderId || '');
          }
          await loadData();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete folder.', 'error');
        }
      },
    });
  };

  // --- Item CRUD ---
  const openCreateItem = () => {
    if (!selectedSection) return;
    setEditingItem(null);
    setItemForm({
      ...EMPTY_ITEM_FORM,
      folderId: currentFolderId,
      orderIndex: visibleItems.length + 1,
      isFreePreview: Boolean(activeFolder?.isFreePreview ?? selectedSection.isFreePreview),
    });
    setShowItemModal(true);
  };

  const openEditItem = (item: CourseSectionItem) => {
    setEditingItem(item);
    setItemForm({
      folderId: item.folderId || '',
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
      onToast(
        editingItem
          ? 'Section item updated'
          : `Added "${itemForm.title}"`
      );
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
      message: `Remove "${item.title}"?`,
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

  const openDppQuestionsModal = async (item: CourseSectionItem) => {
    setDppModalItem(item);
    setDppQuestions([]);
    setDppBulkText('');
    setDppExamId((course.examIds && course.examIds[0]) || course.examId || 'jee-main');
    setLoadingDppQs(true);
    try {
      const qs = await fetchDppSheetQuestions(course.id, item.id);
      setDppQuestions(qs);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load DPP questions.', 'error');
    } finally {
      setLoadingDppQs(false);
    }
  };

  const dppParsedPreview = useMemo(
    () => parseBulkQuestionsInput(dppBulkText, dppBulkMode),
    [dppBulkText, dppBulkMode]
  );

  const dppStartOrder = useMemo(
    () => dppQuestions.reduce((max, q) => Math.max(max, q.questionOrder || 0), 0) + 1,
    [dppQuestions]
  );

  const handleBulkUploadDpp = async () => {
    if (!dppModalItem) return;
    if (dppParsedPreview.error) {
      onToast(dppParsedPreview.error, 'error');
      return;
    }
    if (dppParsedPreview.items.length === 0) {
      onToast('Paste at least one valid question first.', 'error');
      return;
    }
    setUploadingDppQs(true);
    try {
      const count = await adminBulkUploadDppSheetQuestions(
        course.id,
        dppModalItem.id,
        {
          examId: dppExamId,
          subject: dppSubject.trim() || 'General',
          classLevel: course.classLevel || 'All',
          startOrder: dppStartOrder,
        },
        dppParsedPreview.items
      );
      setDppBulkText('');
      onToast(`Uploaded ${count} questions to "${dppModalItem.title}"`);
      const qs = await fetchDppSheetQuestions(course.id, dppModalItem.id);
      setDppQuestions(qs);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to upload DPP questions.', 'error');
    } finally {
      setUploadingDppQs(false);
    }
  };

  const handleDeleteDppQ = async (q: DppSheetQuestion) => {
    if (!dppModalItem) return;
    try {
      await adminDeleteDppSheetQuestion(course.id, dppModalItem.id, q.id);
      setDppQuestions(prev => prev.filter(row => row.id !== q.id));
      onToast('Question removed');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to remove question.', 'error');
    }
  };

  const handleSaveDppQImage = async () => {
    if (!dppModalItem || !editingDppImgQ) return;
    setSavingDppImg(true);
    try {
      await adminUpdateDppSheetQuestionImage(
        course.id,
        dppModalItem.id,
        editingDppImgQ.id,
        dppImgDraft
      );
      setDppQuestions(prev =>
        prev.map(row => (row.id === editingDppImgQ.id ? { ...row, imageUrl: dppImgDraft } : row))
      );
      setEditingDppImgQ(null);
      onToast(dppImgDraft ? 'Question image saved' : 'Question image removed');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save question image.', 'error');
    } finally {
      setSavingDppImg(false);
    }
  };

  const handleClearDppQs = () => {
    if (!dppModalItem || dppQuestions.length === 0) return;
    onConfirm({
      title: 'Clear all DPP questions',
      message: `Remove all ${dppQuestions.length} questions from "${dppModalItem.title}"?`,
      confirmLabel: 'Clear all',
      onConfirm: async () => {
        try {
          await adminClearDppSheetQuestions(course.id, dppModalItem.id, dppQuestions);
          setDppQuestions([]);
          onToast('All DPP questions cleared');
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to clear questions.', 'error');
        }
      },
    });
  };

  const getItemIcon = (type: CourseSectionItemType) => {
    if (type === 'video') return Video;
    if (type === 'link') return Link2;
    if (type === 'dpp') return ListChecks;
    return FileText;
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="text-sm font-semibold text-slate-900">
            Custom Sections &amp; Folders for {course.title}
          </div>
          <p className="text-xs text-slate-500">
            Add new sections alongside Subjects, Tests, Resources &amp; Notices — create nested folders inside any section to organize PDFs, videos, notes &amp; links.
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

      {/* Quick Presets */}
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

      {/* Main Split: Sections List (Left) | Folder Explorer & Items (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Sections ({sections.length})</h3>
              <p className="text-[11px] text-slate-500">Pick a section to manage folders &amp; files</p>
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
                const folderCount = folders.filter(f => f.sectionId === sec.id).length;
                const itemCount = items.filter(i => i.sectionId === sec.id).length;
                return (
                  <div
                    key={sec.id}
                    className={`px-4 py-3 flex items-center justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectSection(sec.id)}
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
                          {folderCount > 0 && <span>{folderCount} folders ·</span>}
                          <span>{itemCount} items</span>
                          <span>·</span>
                          <span className={sec.isPublished ? 'text-emerald-700' : 'text-amber-700'}>
                            {sec.isPublished ? 'Live' : 'Draft'}
                          </span>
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
                        title={sec.isFreePreview ? 'Free Preview default ON' : 'Paid only default'}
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
                Create folders &amp; subfolders and add PDFs, videos, text notes, or external links inside any section.
              </p>
            </div>
          ) : (
            <>
              <div className="px-5 py-4 border-b border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                      Custom Section #{selectedSection.orderIndex}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 truncate">
                      {activeFolder ? activeFolder.title : selectedSection.title}
                    </h3>
                    {selectedSection.subtitle && !activeFolder && (
                      <p className="text-xs text-slate-500 truncate mt-0.5">{selectedSection.subtitle}</p>
                    )}
                    {activeFolder?.description && (
                      <p className="text-xs text-slate-500 truncate mt-0.5">{activeFolder.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={openCreateFolder}
                      className="px-3 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                      New Folder
                    </button>
                    <button
                      type="button"
                      onClick={openCreateItem}
                      className="px-3.5 py-2 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Item
                    </button>
                  </div>
                </div>

                {/* Folder Breadcrumb */}
                <div className="flex flex-wrap items-center gap-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setCurrentFolderId('')}
                    className={`font-semibold cursor-pointer hover:text-emerald-700 ${
                      !currentFolderId ? 'text-slate-900' : 'text-slate-500'
                    }`}
                  >
                    {selectedSection.title}
                  </button>
                  {activeFolderPath.map((node, idx) => {
                    const isLast = idx === activeFolderPath.length - 1;
                    return (
                      <React.Fragment key={node.id}>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <button
                          type="button"
                          onClick={() => setCurrentFolderId(node.id)}
                          className={`font-semibold truncate max-w-[180px] cursor-pointer hover:text-emerald-700 ${
                            isLast ? 'text-slate-900' : 'text-slate-500'
                          }`}
                        >
                          {node.title}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {visibleFolders.length === 0 && visibleItems.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <Folder className="w-6 h-6 text-slate-300 mx-auto" />
                  <p className="text-sm font-medium text-slate-700">
                    {activeFolder
                      ? `Folder "${activeFolder.title}" is empty`
                      : `No folders or items in "${selectedSection.title}" yet`}
                  </p>
                  <p className="text-xs text-slate-500">
                    Click <strong>New Folder</strong> to organize into subfolders, or <strong>Add Item</strong> to upload PDFs, videos, notes &amp; links here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {/* Subfolders */}
                  {visibleFolders.map(fld => {
                    const childFolders = sectionFolders.filter(f => f.parentFolderId === fld.id).length;
                    const childItems = items.filter(i => i.sectionId === fld.sectionId && i.folderId === fld.id).length;
                    return (
                      <div
                        key={fld.id}
                        className="px-5 py-3.5 flex items-center justify-between gap-3 bg-amber-50/30 hover:bg-amber-50/70 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => setCurrentFolderId(fld.id)}
                          className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                            <Folder className="w-4 h-4 fill-amber-200/70" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-mono text-slate-400">#{fld.orderIndex}</span>
                              <span className="font-bold text-slate-900 truncate">{fld.title}</span>
                              {!fld.isPublished && (
                                <span className="text-[10px] font-semibold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                                  Draft
                                </span>
                              )}
                              {fld.isFreePreview && (
                                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                  Preview Default
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5 truncate">
                              {[
                                childFolders > 0 ? `${childFolders} subfolder${childFolders === 1 ? '' : 's'}` : '',
                                `${childItems} item${childItems === 1 ? '' : 's'}`,
                                fld.description || 'Tap to open folder',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={busyPreviewId === `fld_${fld.id}`}
                            onClick={() => handleToggleFolderPreview(fld)}
                            className={`p-1.5 rounded-md cursor-pointer disabled:opacity-50 ${
                              fld.isFreePreview
                                ? 'text-emerald-700 bg-emerald-50'
                                : 'text-slate-400 hover:text-emerald-700'
                            }`}
                            title={fld.isFreePreview ? 'Free Preview default ON' : 'Paid only default'}
                          >
                            {fld.isFreePreview ? <Eye className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditFolder(fld)}
                            className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
                            title="Edit folder"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFolder(fld)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer"
                            title="Delete folder"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <ChevronRight className="w-4 h-4 text-slate-400 ml-0.5 pointer-events-none" />
                        </div>
                      </div>
                    );
                  })}

                  {/* Items at current level */}
                  {visibleItems.map(item => {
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
                          {item.itemType === 'dpp' && (
                            <button
                              type="button"
                              onClick={() => openDppQuestionsModal(item)}
                              className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer mr-1"
                              title="Bulk upload or manage DPP Sheet questions"
                            >
                              <Upload className="w-3 h-3" />
                              Bulk Qs
                            </button>
                          )}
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

      {/* Create/Edit Folder Modal */}
      {showFolderModal && selectedSection && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingFolder
                  ? 'Edit Folder'
                  : activeFolder
                  ? `New Subfolder in ${activeFolder.title}`
                  : `New Folder in ${selectedSection.title}`}
              </h3>
              <button
                type="button"
                onClick={() => setShowFolderModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveFolder} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Folder Name</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={folderForm.title}
                  onChange={e => setFolderForm({ ...folderForm, title: e.target.value })}
                  placeholder="e.g. Physics, Chapter 1 - Kinematics, Week 1"
                  className="w-full h-9 px-3 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Description (optional)</label>
                  <input
                    type="text"
                    maxLength={300}
                    value={folderForm.description}
                    onChange={e => setFolderForm({ ...folderForm, description: e.target.value })}
                    placeholder="Short note about what's inside"
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Order</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={folderForm.orderIndex}
                    onChange={e => setFolderForm({ ...folderForm, orderIndex: Number(e.target.value) || 1 })}
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={folderForm.isPublished}
                    onChange={e => setFolderForm({ ...folderForm, isPublished: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  Published (visible to students)
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={folderForm.isFreePreview}
                    onChange={e => setFolderForm({ ...folderForm, isFreePreview: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 mt-0.5 shrink-0"
                  />
                  <span>
                    <span className="font-semibold text-emerald-900 block">
                      Default new items as Free Preview
                    </span>
                    <span className="text-[11px] text-emerald-700">
                      Each file/item inside still has its own Free Preview lock.
                    </span>
                  </span>
                </label>
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowFolderModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingFolder}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingFolder ? 'Saving...' : editingFolder ? 'Save Folder' : 'Create Folder'}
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
                {editingItem ? 'Edit Item' : `Add Item to ${activeFolder ? activeFolder.title : selectedSection.title}`}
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

              {sectionFolders.length > 0 && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Folder Location</label>
                  <select
                    value={itemForm.folderId}
                    onChange={e => setItemForm({ ...itemForm, folderId: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">{selectedSection.title} (Root)</option>
                    {sectionFolders.map(fld => (
                      <option key={fld.id} value={fld.id}>
                        {buildFolderPath(sectionFolders, fld.id).map(n => n.title).join(' / ')}
                      </option>
                    ))}
                  </select>
                </div>
              )}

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

              {itemForm.itemType === 'dpp' && (
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-[11px] text-indigo-900 leading-relaxed">
                  <strong>Quiz Mode + Auto PDF Mode:</strong> After saving this DPP Sheet, click{' '}
                  <strong>Bulk Qs</strong> on its row to paste questions (with options, answers, explanations &amp; video solution links).
                  Students will automatically get both <strong>Quiz Mode</strong> and a 2-column watermarked <strong>PDF</strong>.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    {itemForm.itemType === 'video'
                      ? 'Video Link (YouTube, Vimeo, Drive, MP4)'
                      : itemForm.itemType === 'note'
                      ? 'Attachment Link (optional HTTPS)'
                      : itemForm.itemType === 'dpp'
                      ? 'External PDF Link (optional — auto PDF is built from Qs)'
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

      {/* Bulk Upload & Manage DPP Sheet Questions Modal */}
      {dppModalItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 truncate">
                  DPP Sheet Questions · {dppModalItem.title}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Bulk upload questions for both Quiz Mode &amp; Auto 2-Column Watermarked PDF with QR video solutions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDppModalItem(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Bulk upload panel */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/60">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Exam (for ID)</label>
                    <select
                      value={dppExamId}
                      onChange={e => setDppExamId(e.target.value as ExamType)}
                      className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white"
                    >
                      {EXAMS_LIST.map(ex => (
                        <option key={ex.id} value={ex.id}>{ex.shortName}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Subject (for ID)</label>
                    <input
                      type="text"
                      value={dppSubject}
                      onChange={e => setDppSubject(e.target.value)}
                      placeholder="e.g. Physics"
                      className="w-full h-9 px-3 border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Next Auto ID</label>
                    <div className="h-9 px-3 border border-indigo-200 bg-indigo-50 rounded-lg flex items-center font-mono font-bold text-indigo-800 truncate">
                      {buildQuestionCode(dppExamId, dppSubject || 'General', course.classLevel || 'All', dppStartOrder)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDppBulkMode('pipe')}
                      className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                        dppBulkMode === 'pipe'
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      Pipe Lines
                    </button>
                    <button
                      type="button"
                      onClick={() => setDppBulkMode('json')}
                      className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                        dppBulkMode === 'json'
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      JSON Array
                    </button>
                  </div>
                  {dppParsedPreview.items.length > 0 && (
                    <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                      Ready: {dppParsedPreview.items.length} Qs
                      {dppParsedPreview.items.some(i => i.videoSolutionUrl)
                        ? ` · ${dppParsedPreview.items.filter(i => i.videoSolutionUrl).length} video links`
                        : ''}
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 font-mono leading-relaxed">
                  {dppBulkMode === 'pipe'
                    ? 'question | optA | optB | optC | optD | correct(a/b/c/d) | explanation | videoUrl(optional) | imageUrl(optional)'
                    : '[{"questionText":"...","options":["A","B","C","D"],"correctAnswerText":"a","explanation":"...","videoSolutionUrl":"https://...","imageUrl":"https://..."}]'}
                </p>

                <textarea
                  rows={5}
                  value={dppBulkText}
                  onChange={e => setDppBulkText(e.target.value)}
                  placeholder={
                    dppBulkMode === 'pipe'
                      ? 'SI unit of force is?|Joule|Newton|Watt|Pascal|b|Force is measured in Newton (N).|https://youtu.be/example'
                      : '[{"questionText":"SI unit of force is?","options":["Joule","Newton","Watt","Pascal"],"correctAnswerText":"b","explanation":"Force is measured in Newton."}]'
                  }
                  className="w-full p-3 border border-slate-200 rounded-lg bg-white font-mono text-[11px] focus:outline-none focus:border-emerald-500"
                />

                {dppParsedPreview.error && (
                  <p className="text-[11px] font-semibold text-rose-600">{dppParsedPreview.error}</p>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={uploadingDppQs || dppParsedPreview.items.length === 0}
                    onClick={handleBulkUploadDpp}
                    className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    {uploadingDppQs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    {uploadingDppQs
                      ? 'Uploading...'
                      : `Upload ${dppParsedPreview.items.length || ''} Questions`.trim()}
                  </button>
                </div>
              </div>

              {/* Existing questions list */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900">
                    Uploaded Questions ({dppQuestions.length})
                  </h4>
                  {dppQuestions.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearDppQs}
                      className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {loadingDppQs ? (
                  <div className="p-6 text-center text-slate-500 inline-flex items-center gap-2 w-full justify-center">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading questions...
                  </div>
                ) : dppQuestions.length === 0 ? (
                  <div className="p-6 text-center border border-dashed border-slate-200 rounded-xl text-slate-500">
                    No questions uploaded in this DPP sheet yet.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {dppQuestions.map((q, idx) => (
                      <div key={q.id} className="p-3 flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span className="font-mono font-bold text-slate-500">Q{idx + 1}</span>
                            <span className="font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded">
                              {q.questionCode}
                            </span>
                            <span className="font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                              Ans: {q.correctAnswerText.toUpperCase()}
                            </span>
                            {q.imageUrl && (
                              <span className="inline-flex items-center gap-0.5 text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded font-semibold">
                                <ImageIcon className="w-2.5 h-2.5" />
                                Image
                              </span>
                            )}
                            {q.videoSolutionUrl && (
                              <span className="inline-flex items-center gap-0.5 text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded font-semibold">
                                <Video className="w-2.5 h-2.5" />
                                Video
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-800 line-clamp-2">{q.questionText}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDppImgQ(q);
                              setDppImgDraft(q.imageUrl || '');
                            }}
                            className={`px-2 py-1 rounded-md border text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                              q.imageUrl
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-400 hover:text-emerald-700'
                            }`}
                            title={q.imageUrl ? 'Change or remove question image' : 'Add diagram/image to question'}
                          >
                            <ImageIcon className="w-3 h-3" />
                            {q.imageUrl ? 'Edit Img' : 'Add Img'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDppQ(q)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer"
                            title="Delete question"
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
          </div>
        </div>
      )}

      {/* Attach/Edit Image for a single DPP Sheet Question */}
      {editingDppImgQ && dppModalItem && (
        <div className="fixed inset-0 z-[60] bg-slate-900/55 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-slate-900 truncate">
                  Diagram for {editingDppImgQ.questionCode || 'Question'}
                </h4>
                <p className="text-[11px] text-slate-500 line-clamp-1">{editingDppImgQ.questionText}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDppImgQ(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <QuestionImagePicker
                value={dppImgDraft}
                onChange={setDppImgDraft}
                label="Upload from Gallery or Paste URL"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingDppImgQ(null)}
                  className="px-3.5 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingDppImg}
                  onClick={handleSaveDppQImage}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingDppImg ? 'Saving...' : 'Save Image'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
