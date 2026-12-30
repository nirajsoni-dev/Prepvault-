import React, { useMemo, useState } from 'react';
import { CourseTeacher, CourseType, CustomClassLevel, ExamType, ManagedCourse, ManagedTest, StaffMember } from '../../types';
import { useApp } from '../../context/AppContext';
import {
  adminDeleteCourse,
  adminSaveCourse,
  adminUpdateCourseTeachers,
  isSafeHttpUrl,
} from '../../firebase/adminService';
import {
  formatCourseExamsLabel,
  getCourseExamIds,
  getCourseSubjectLabel,
  getCourseSubjects,
  getDefaultSubjectsForExams,
  QUICK_SUBJECT_SUGGESTIONS,
  toCourseSubjectId,
} from '../../utils/courseMeta';
import { getBannerPreset, isSafeImageBannerUrl } from '../../utils/banners';
import {
  BATCH_CLASS_OPTIONS,
  computeNextBatchCode,
  getBatchDisplayCode,
} from '../../utils/identifiers';
import { BannerImage } from '../common/BannerImage';
import { BannerPicker } from './BannerPicker';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Edit2,
  Eye,
  EyeOff,
  FileUp,
  FolderOpen,
  GraduationCap,
  Hash,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';

interface CoursesManagerProps {
  courses: ManagedCourse[];
  tests: ManagedTest[];
  staffMembers?: StaffMember[];
  customClasses?: CustomClassLevel[];
  loading: boolean;
  allowedExamIds?: ExamType[];
  canDelete?: boolean;
  canManageTeachers?: boolean;
  isReadOnly?: boolean;
  onRefresh: () => Promise<void>;
  onOpenContentForCourse: (courseId: string) => void;
  onOpenPdfForCourse: (courseId: string) => void;
  onOpenNewTestForCourse: (courseId: string) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

const COURSE_TYPES: { id: CourseType; label: string }[] = [
  { id: 'full-course', label: 'Full Batch' },
  { id: 'test-series', label: 'Test Series' },
  { id: 'crash-course', label: 'Crash Course' },
  { id: 'revision', label: 'Revision Batch' },
  { id: 'other', label: 'Other Course' },
];

const DEFAULT_FORM = {
  title: '',
  description: '',
  exploreDescription: '',
  courseType: 'full-course' as CourseType,
  examIds: ['jee-main'] as ExamType[],
  classLevel: 'Class 12',
  subjects: ['physics', 'chemistry', 'mathematics'] as string[],
  isFree: true,
  price: 0,
  originalPrice: 0,
  durationLabel: 'Till Exam',
  batchTag: '',
  teacherSubtitle: '',
  upiId: '',
  couponCode: '',
  couponDiscountPercent: 0,
  enrollmentsEnabled: true,
  highlightsText:
    'Live interactive classes with chat, doubts & polls\nRecorded replays & chapter PDF notes\nFull-length CBT mock tests with rank analysis',
  bannerUrl: '',
  isPublished: true,
};

const EMPTY_TEACHER_DRAFT = {
  id: '',
  name: '',
  subject: '',
  roleTitle: '',
  experience: '',
  scheduleNote: '',
  bio: '',
  photoUrl: '',
  staffCode: '',
};

export const CoursesManager: React.FC<CoursesManagerProps> = ({
  courses,
  tests,
  staffMembers = [],
  customClasses = [],
  loading,
  allowedExamIds,
  canDelete = true,
  canManageTeachers = false,
  isReadOnly = false,
  onRefresh,
  onOpenContentForCourse,
  onOpenPdfForCourse,
  onOpenNewTestForCourse,
  onToast,
  onConfirm,
}) => {
  const classOptions = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const c of BATCH_CLASS_OPTIONS) {
      if (!seen.has(c.toLowerCase())) {
        seen.add(c.toLowerCase());
        out.push(c);
      }
    }
    for (const custom of customClasses) {
      if (!custom.isActive) continue;
      const name = (custom.name || '').trim();
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        out.push(name);
      }
    }
    return out;
  }, [customClasses]);
  const { availableExams: catalogExams } = useApp();
  const availableExams = useMemo(
    () => (allowedExamIds && allowedExamIds.length > 0
      ? catalogExams.filter(ex => allowedExamIds.includes(ex.id))
      : catalogExams),
    [allowedExamIds, catalogExams]
  );
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [pricingFilter, setPricingFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ManagedCourse | null>(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Batch Teachers modal state (accessible when canManageTeachers is true, even if general edit is read-only)
  const [teacherCourse, setTeacherCourse] = useState<ManagedCourse | null>(null);
  const [draftTeachers, setDraftTeachers] = useState<CourseTeacher[]>([]);
  const [draftTeacherSubtitle, setDraftTeacherSubtitle] = useState('');
  const [teacherForm, setTeacherForm] = useState(EMPTY_TEACHER_DRAFT);
  const [editingTeacherIdx, setEditingTeacherIdx] = useState<number | null>(null);
  const [savingTeachers, setSavingTeachers] = useState(false);
  const [staffPickerId, setStaffPickerId] = useState('');

  const sortedStaffForPicker = useMemo(() => {
    return [...staffMembers].sort((a, b) => {
      const aTeacher = a.category === 'teacher' ? 0 : 1;
      const bTeacher = b.category === 'teacher' ? 0 : 1;
      if (aTeacher !== bTeacher) return aTeacher - bTeacher;
      return a.name.localeCompare(b.name);
    });
  }, [staffMembers]);

  const openTeachersModal = (course: ManagedCourse) => {
    setTeacherCourse(course);
    setDraftTeachers((course.teachers || []).map(t => ({ ...t })));
    setDraftTeacherSubtitle(course.teacherSubtitle || '');
    setTeacherForm(EMPTY_TEACHER_DRAFT);
    setEditingTeacherIdx(null);
    setStaffPickerId('');
  };

  const applyStaffToTeacherForm = (staffId: string) => {
    setStaffPickerId(staffId);
    const member = staffMembers.find(m => m.id === staffId);
    if (!member) return;
    // Copy strictly public display fields — never copy email or phoneNumber
    setTeacherForm({
      id: `tch_${member.id.slice(0, 12)}`,
      name: member.name,
      subject: (member.subjects && member.subjects[0]) || '',
      roleTitle: member.designation || (member.category === 'teacher' ? 'Faculty' : 'Mentor'),
      experience: '',
      scheduleNote: '',
      bio: '',
      photoUrl: '',
      staffCode: member.staffCode || '',
    });
  };

  const handleStageTeacher = () => {
    const cleanName = teacherForm.name.trim();
    const cleanSubject = teacherForm.subject.trim();
    if (cleanName.length < 2) {
      onToast('Teacher name must be at least 2 characters.', 'error');
      return;
    }
    if (!cleanSubject) {
      onToast('Please enter which subject this teacher will teach.', 'error');
      return;
    }
    const cleanPhoto = teacherForm.photoUrl.trim();
    if (cleanPhoto && !isSafeHttpUrl(cleanPhoto)) {
      onToast('Photo URL must start with https:// or http://', 'error');
      return;
    }
    if (editingTeacherIdx === null && draftTeachers.length >= 15) {
      onToast('Maximum 15 teachers allowed per batch.', 'error');
      return;
    }

    const entry: CourseTeacher = {
      id: teacherForm.id.trim() || `tch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.slice(0, 100),
      subject: cleanSubject.slice(0, 80),
      ...(teacherForm.roleTitle.trim() ? { roleTitle: teacherForm.roleTitle.trim().slice(0, 80) } : {}),
      ...(teacherForm.experience.trim() ? { experience: teacherForm.experience.trim().slice(0, 60) } : {}),
      ...(teacherForm.scheduleNote.trim() ? { scheduleNote: teacherForm.scheduleNote.trim().slice(0, 100) } : {}),
      ...(teacherForm.bio.trim() ? { bio: teacherForm.bio.trim().slice(0, 300) } : {}),
      ...(cleanPhoto ? { photoUrl: cleanPhoto } : {}),
      ...(teacherForm.staffCode.trim() ? { staffCode: teacherForm.staffCode.trim().slice(0, 40) } : {}),
    };

    if (editingTeacherIdx !== null) {
      setDraftTeachers(prev => prev.map((t, i) => (i === editingTeacherIdx ? entry : t)));
    } else {
      setDraftTeachers(prev => [...prev, entry]);
    }
    setTeacherForm(EMPTY_TEACHER_DRAFT);
    setEditingTeacherIdx(null);
    setStaffPickerId('');
  };

  const handleEditStagedTeacher = (idx: number) => {
    const t = draftTeachers[idx];
    if (!t) return;
    setEditingTeacherIdx(idx);
    setStaffPickerId('');
    setTeacherForm({
      id: t.id,
      name: t.name,
      subject: t.subject,
      roleTitle: t.roleTitle || '',
      experience: t.experience || '',
      scheduleNote: t.scheduleNote || '',
      bio: t.bio || '',
      photoUrl: t.photoUrl || '',
      staffCode: t.staffCode || '',
    });
  };

  const moveStagedTeacher = (idx: number, dir: -1 | 1) => {
    setDraftTeachers(prev => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return next;
    });
  };

  const handleSaveBatchTeachers = async () => {
    if (!teacherCourse) return;
    setSavingTeachers(true);
    try {
      await adminUpdateCourseTeachers(
        teacherCourse.id,
        draftTeachers,
        draftTeacherSubtitle,
        teacherCourse.title
      );
      onToast(`Saved ${draftTeachers.length} teacher${draftTeachers.length === 1 ? '' : 's'} for "${teacherCourse.title}"`);
      setTeacherCourse(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save teachers.', 'error');
    } finally {
      setSavingTeachers(false);
    }
  };

  const copyBatchCode = (code: string) => {
    navigator.clipboard?.writeText(code).then(() => {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(prev => (prev === code ? null : prev)), 1800);
    }).catch(() => {});
  };

  const previewBatchCodeInfo = useMemo(() => {
    if (editing?.batchCode) {
      return {
        batchCode: editing.batchCode.toUpperCase(),
        batchOrder: editing.batchOrder || 1,
        isExisting: true,
      };
    }
    const primaryExam: ExamType = form.examIds[0] || 'jee-main';
    const otherCourses = editing ? courses.filter(c => c.id !== editing.id) : courses;
    const next = computeNextBatchCode(primaryExam, form.classLevel, otherCourses);
    return { ...next, isExisting: false };
  }, [editing, form.examIds, form.classLevel, courses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c, idx) => {
      const matchType = typeFilter === 'all' || c.courseType === typeFilter;
      const matchPricing =
        pricingFilter === 'all' || (pricingFilter === 'free' ? c.isFree || c.price <= 0 : !c.isFree && c.price > 0);
      const examsText = formatCourseExamsLabel(c).toLowerCase();
      const batchCodeStr = getBatchDisplayCode(c, idx + 1).toLowerCase();
      const matchQ =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.batchTag || '').toLowerCase().includes(q) ||
        (c.classLevel || '').toLowerCase().includes(q) ||
        batchCodeStr.includes(q) ||
        examsText.includes(q) ||
        getCourseExamIds(c).some(id => id.toLowerCase().includes(q));
      return matchType && matchPricing && matchQ;
    });
  }, [courses, search, typeFilter, pricingFilter]);

  const liveDiscountPct = useMemo(() => {
    if (form.isFree || form.price <= 0 || form.originalPrice <= form.price) return 0;
    return Math.round(((form.originalPrice - form.price) / form.originalPrice) * 100);
  }, [form.isFree, form.price, form.originalPrice]);

  const openCreate = () => {
    setEditing(null);
    setNewSubjectInput('');
    const defaultExam = availableExams[0]?.id || 'jee-main';
    setForm({
      ...DEFAULT_FORM,
      examIds: [defaultExam],
      classLevel: 'Class 12',
      subjects: getDefaultSubjectsForExams([defaultExam]),
    });
    setShowModal(true);
  };

  const openEdit = (course: ManagedCourse) => {
    setEditing(course);
    setNewSubjectInput('');
    setForm({
      title: course.title,
      description: course.description,
      exploreDescription: course.exploreDescription || '',
      courseType: course.courseType,
      examIds: getCourseExamIds(course),
      classLevel: course.classLevel || 'All',
      subjects: getCourseSubjects(course),
      isFree: course.isFree,
      price: course.price,
      originalPrice: course.originalPrice ?? course.price,
      durationLabel: course.durationLabel,
      batchTag: course.batchTag || '',
      teacherSubtitle: course.teacherSubtitle || '',
      upiId: course.upiId || '',
      couponCode: course.couponCode || '',
      couponDiscountPercent: course.couponDiscountPercent || 0,
      enrollmentsEnabled: course.enrollmentsEnabled !== false,
      highlightsText: (course.highlights || []).join('\n'),
      bannerUrl: course.bannerUrl || '',
      isPublished: course.isPublished,
    });
    setShowModal(true);
  };

  const toggleExamId = (examId: ExamType) => {
    setForm(prev => {
      const exists = prev.examIds.includes(examId);
      if (exists && prev.examIds.length === 1) {
        return prev; // Keep at least 1 target exam selected
      }
      const nextExamIds = exists
        ? prev.examIds.filter(id => id !== examId)
        : [...prev.examIds, examId];
      // When adding a new exam, conveniently merge its default subjects if not present
      if (!exists && !editing) {
        const merged = Array.from(new Set([...prev.subjects, ...getDefaultSubjectsForExams([examId])])).slice(0, 20);
        return { ...prev, examIds: nextExamIds, subjects: merged };
      }
      return { ...prev, examIds: nextExamIds };
    });
  };

  const addSubjectToForm = (rawName: string) => {
    const slug = toCourseSubjectId(rawName);
    if (!slug) return;
    setForm(prev => {
      if (prev.subjects.includes(slug)) return prev;
      if (prev.subjects.length >= 20) return prev;
      return { ...prev, subjects: [...prev.subjects, slug] };
    });
    setNewSubjectInput('');
  };

  const removeSubjectFromForm = (slug: string) => {
    setForm(prev => ({
      ...prev,
      subjects: prev.subjects.filter(s => s !== slug),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 2) {
      onToast('Course title must be at least 2 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      const highlights = form.highlightsText
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean)
        .slice(0, 12);
      const sellPrice = form.isFree ? 0 : Math.max(0, Number(form.price) || 0);
      const mrp = form.isFree ? 0 : Math.max(sellPrice, Number(form.originalPrice) || sellPrice);
      const safeExamIds: ExamType[] = form.examIds.length > 0 ? form.examIds : ['jee-main'];
      await adminSaveCourse(
        {
          title: form.title,
          description: form.description,
          exploreDescription: form.exploreDescription,
          courseType: form.courseType,
          examId: safeExamIds[0],
          examIds: safeExamIds,
          classLevel: form.classLevel,
          batchCode: previewBatchCodeInfo.batchCode,
          batchOrder: previewBatchCodeInfo.batchOrder,
          subjects: form.subjects,
          isFree: form.isFree,
          price: sellPrice,
          originalPrice: mrp,
          durationLabel: form.durationLabel,
          batchTag: form.batchTag,
          teacherSubtitle: form.teacherSubtitle,
          teachers: editing?.teachers,
          upiId: form.upiId,
          couponCode: form.isFree ? '' : form.couponCode,
          couponDiscountPercent: form.isFree ? 0 : Number(form.couponDiscountPercent) || 0,
          enrollmentsEnabled: form.enrollmentsEnabled,
          highlights,
          bannerUrl: form.bannerUrl,
          isPublished: form.isPublished,
        },
        editing?.id
      );
      onToast(
        editing
          ? `Updated "${form.title}"`
          : `Created batch "${form.title}" (${previewBatchCodeInfo.batchCode})`
      );
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save course.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (course: ManagedCourse) => {
    try {
      await adminSaveCourse(
        {
          title: course.title,
          description: course.description,
          exploreDescription: course.exploreDescription,
          courseType: course.courseType,
          examId: course.examId,
          examIds: getCourseExamIds(course),
          classLevel: course.classLevel,
          batchCode: course.batchCode,
          batchOrder: course.batchOrder,
          subjects: getCourseSubjects(course),
          price: course.price,
          originalPrice: course.originalPrice,
          isFree: course.isFree,
          durationLabel: course.durationLabel,
          batchTag: course.batchTag,
          teacherSubtitle: course.teacherSubtitle,
          teachers: course.teachers,
          upiId: course.upiId,
          couponCode: course.couponCode,
          couponDiscountPercent: course.couponDiscountPercent,
          enrollmentsEnabled: course.enrollmentsEnabled,
          highlights: course.highlights || [],
          bannerUrl: course.bannerUrl || '',
          isPublished: !course.isPublished,
        },
        course.id
      );
      onToast(course.isPublished ? `Moved "${course.title}" to drafts` : `Published "${course.title}"`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleDelete = (course: ManagedCourse) => {
    onConfirm({
      title: 'Delete batch',
      message: `Remove "${course.title}" from Firestore? Linked tests will remain in Mock Tests.`,
      confirmLabel: 'Delete batch',
      onConfirm: async () => {
        try {
          await adminDeleteCourse(course.id, course.title);
          onToast(`Deleted "${course.title}"`);
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete course.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search batch title, code (e.g. JEEM-12-001), class..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
            />
          </div>

          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
          >
            <option value="all">All types</option>
            {COURSE_TYPES.map(ct => (
              <option key={ct.id} value={ct.id}>{ct.label}</option>
            ))}
          </select>

          <select
            value={pricingFilter}
            onChange={e => setPricingFilter(e.target.value as 'all' | 'free' | 'paid')}
            className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
          >
            <option value="all">Free &amp; Paid</option>
            <option value="paid">Paid only</option>
            <option value="free">Free only</option>
          </select>
        </div>

        {!isReadOnly && (
          <button
            type="button"
            onClick={openCreate}
            className="h-9 px-4 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            New batch
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-16 px-6 animate-pulse flex items-center gap-4">
                <div className="h-4 w-56 bg-slate-200 rounded" />
                <div className="h-4 w-24 bg-slate-100 rounded ml-auto" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <GraduationCap className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-800">
              {courses.length === 0 ? 'No batches created yet' : 'No batches match your search'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Configure selling price, MRP discount, promo coupon codes, live classes, and mock tests for every batch.
            </p>
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
            >
              Create first batch
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Batch</th>
                  <th className="py-3 px-4">Type · Exam</th>
                  <th className="py-3 px-4 text-right">Tests</th>
                  <th className="py-3 px-4 text-right">Price &amp; Offer</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c, idx) => {
                  const linkedCount = tests.filter(t => t.courseId === c.id).length;
                  const typeLabel = COURSE_TYPES.find(ct => ct.id === c.courseType)?.label || c.courseType;
                  const examLabel = formatCourseExamsLabel(c);
                  const displayBatchCode = getBatchDisplayCode(c, idx + 1);
                  const subjectCount = getCourseSubjects(c).length;
                  const disc =
                    !c.isFree && c.originalPrice && c.originalPrice > c.price
                      ? Math.round(((c.originalPrice - c.price) / c.originalPrice) * 100)
                      : 0;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-12 h-8 rounded-lg overflow-hidden shrink-0 border border-slate-200/80 ${getBannerPreset(c.bannerUrl).gradientClass}`}>
                            {isSafeImageBannerUrl(c.bannerUrl) ? (
                              <BannerImage
                                src={c.bannerUrl}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-900 text-xs truncate">
                                {c.title}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyBatchCode(displayBatchCode)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 border border-slate-200 font-mono text-[10px] font-bold text-slate-700 cursor-pointer shrink-0"
                                title="Copy unique batch code"
                              >
                                {displayBatchCode}
                                {copiedCode === displayBatchCode ? (
                                  <Check className="w-2.5 h-2.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-2.5 h-2.5 text-slate-400" />
                                )}
                              </button>
                            </div>
                            <div className="text-[11px] text-slate-500 max-w-md truncate mt-0.5">
                              {[
                                c.classLevel,
                                c.batchTag,
                                `${subjectCount} subjects`,
                                (c.teachers?.length || 0) > 0 ? `${c.teachers?.length} faculty` : '',
                                c.teacherSubtitle,
                                c.durationLabel,
                              ]
                                .filter(Boolean)
                                .join(' · ') || c.description}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 max-w-[200px]">
                        <div className="font-medium text-slate-800">{typeLabel}</div>
                        <div className="text-[11px] text-slate-500 truncate">{examLabel}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                        {linkedCount}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap tabular-nums">
                        {c.isFree || c.price <= 0 ? (
                          <span className="text-xs font-semibold text-emerald-700">Free</span>
                        ) : (
                          <div className="space-y-0.5">
                            <div className="font-mono text-xs font-bold text-slate-900">
                              ₹{c.price.toLocaleString('en-IN')}
                              {disc > 0 && (
                                <span className="text-[11px] font-sans text-emerald-700 font-semibold ml-1.5">
                                  {disc}% off
                                </span>
                              )}
                            </div>
                            {c.couponCode && (c.couponDiscountPercent || 0) > 0 && (
                              <div className="text-[10px] font-mono text-slate-500">
                                Code {c.couponCode} (-{c.couponDiscountPercent}%)
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        <span className={c.isPublished ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                          {c.isPublished ? 'Published' : 'Draft'}
                        </span>
                        {c.enrollmentsEnabled === false && (
                          <span className="text-rose-600 text-[11px] block">Paused</span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canManageTeachers && (
                            <button
                              type="button"
                              onClick={() => openTeachersModal(c)}
                              className="px-2 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 rounded-md inline-flex items-center gap-1 cursor-pointer"
                              title="Manage teachers (who teaches what)"
                            >
                              <Users className="w-3 h-3" />
                              <span>Teachers ({c.teachers?.length || 0})</span>
                            </button>
                          )}
                          {isReadOnly ? (
                            !canManageTeachers ? <span className="text-xs text-slate-400">View only</span> : null
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenContentForCourse(c.id)}
                                className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-md cursor-pointer"
                                title="Manage chapters, live classes, notes & resource folders"
                              >
                                <FolderOpen className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenPdfForCourse(c.id)}
                                className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                                title="Import test PDF into this batch"
                              >
                                <FileUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenNewTestForCourse(c.id)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                                title="Add manual test to this batch"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => togglePublish(c)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                                title={c.isPublished ? 'Unpublish' : 'Publish'}
                              >
                                {c.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEdit(c)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                                title="Edit batch & pricing"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDelete(c)}
                                  className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                                  title="Delete batch"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? 'Edit batch & pricing' : 'Create new batch'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Batch title</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Arjuna JEE 2027 Live Batch"
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <BannerPicker
                value={form.bannerUrl}
                onChange={val => setForm(prev => ({ ...prev, bannerUrl: val }))}
                label="Batch Banner"
                purpose="course"
              />

              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Batch type</label>
                    <select
                      value={form.courseType}
                      onChange={e => setForm({ ...form, courseType: e.target.value as CourseType })}
                      className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-white text-xs"
                    >
                      {COURSE_TYPES.map(ct => (
                        <option key={ct.id} value={ct.id}>{ct.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Class / Level</label>
                    <select
                      value={form.classLevel}
                      onChange={e => setForm({ ...form, classLevel: e.target.value })}
                      className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-white text-xs"
                    >
                      {classOptions.map(cls => (
                        <option key={cls} value={cls}>{cls}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Live Unique Batch Code Preview */}
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Hash className="w-4 h-4 text-emerald-700 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-emerald-800">
                        {previewBatchCodeInfo.isExisting ? 'Assigned Unique Batch Code' : 'Auto-Generated Unique Batch Code'}
                      </p>
                      <p className="text-[10px] text-emerald-700/80">
                        Format: EXAM + CLASS + CREATION ORDER
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 font-mono text-xs font-bold text-emerald-900 shrink-0 tracking-wide">
                    {previewBatchCodeInfo.batchCode}
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Target Exams (select 1 or more)
                    </label>
                    <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {form.examIds.length} selected
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {availableExams.map(ex => {
                      const active = form.examIds.includes(ex.id);
                      return (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => toggleExamId(ex.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {ex.shortName}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-900">
                      Batch Subjects ({form.subjects.length})
                    </label>
                    <span className="text-[11px] text-slate-500">Add or remove anytime</span>
                  </div>

                  {form.subjects.length === 0 ? (
                    <p className="text-[11px] text-slate-500">No subjects added yet. Add below.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {form.subjects.map(sub => (
                        <span
                          key={sub}
                          className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800"
                        >
                          <span>{getCourseSubjectLabel(sub)}</span>
                          <button
                            type="button"
                            onClick={() => removeSubjectFromForm(sub)}
                            className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            aria-label={`Remove ${getCourseSubjectLabel(sub)}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={50}
                      value={newSubjectInput}
                      onChange={e => setNewSubjectInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addSubjectToForm(newSubjectInput);
                        }
                      }}
                      placeholder="Add custom subject (e.g. Hindi, Botany, Computer)..."
                      className="flex-1 min-w-0 h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      disabled={!toCourseSubjectId(newSubjectInput) || form.subjects.length >= 20}
                      onClick={() => addSubjectToForm(newSubjectInput)}
                      className="h-9 px-3 bg-slate-900 hover:bg-emerald-600 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {QUICK_SUBJECT_SUGGESTIONS.filter(
                      label => !form.subjects.includes(toCourseSubjectId(label))
                    )
                      .slice(0, 7)
                      .map(label => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => addSubjectToForm(label)}
                          className="text-[11px] font-medium text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 px-2 py-0.5 rounded border border-slate-200 bg-white cursor-pointer"
                        >
                          + {label}
                        </button>
                      ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Validity</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.durationLabel}
                    onChange={e => setForm({ ...form, durationLabel: e.target.value })}
                    placeholder="Till Exam"
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Batch tag</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.batchTag}
                    onChange={e => setForm({ ...form, batchTag: e.target.value })}
                    placeholder="e.g. New Batch"
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Faculty / Language</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={form.teacherSubtitle}
                    onChange={e => setForm({ ...form, teacherSubtitle: e.target.value })}
                    placeholder="Hinglish · Top Faculty"
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Short Card Description</label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={form.description}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                  placeholder="Short summary shown on the batch card"
                  className="w-full p-3 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Explore Description (Detailed Overview)
                  </label>
                  <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                    {form.exploreDescription.length}/4000
                  </span>
                </div>
                <textarea
                  rows={5}
                  maxLength={4000}
                  value={form.exploreDescription}
                  onChange={e => setForm({ ...form, exploreDescription: e.target.value })}
                  placeholder={'Shown when students click "Explore" on this batch.\nWrite syllabus plan, class timings, doubt support, study material, validity & refund info...'}
                  className="w-full p-3 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500 leading-relaxed"
                />
              </div>

              {/* Pricing & Offers Box */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">Pricing &amp; Offers</span>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isFree}
                      onChange={e => setForm({ ...form, isFree: e.target.checked })}
                      className="w-4 h-4 rounded text-emerald-600"
                    />
                    Free batch
                  </label>
                </div>

                {!form.isFree && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Selling Price (INR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={500000}
                          value={form.price}
                          onChange={e => setForm({ ...form, price: Number(e.target.value) })}
                          className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg font-mono text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Original MRP (INR) {liveDiscountPct > 0 ? `· ${liveDiscountPct}% off` : ''}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={500000}
                          value={form.originalPrice}
                          onChange={e => setForm({ ...form, originalPrice: Number(e.target.value) })}
                          className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg font-mono text-xs tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Coupon Code
                        </label>
                        <input
                          type="text"
                          maxLength={32}
                          value={form.couponCode}
                          onChange={e => setForm({ ...form, couponCode: e.target.value.toUpperCase() })}
                          placeholder="SAVE20"
                          className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg font-mono uppercase text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Coupon Discount (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={90}
                          value={form.couponDiscountPercent}
                          onChange={e => setForm({ ...form, couponDiscountPercent: Number(e.target.value) })}
                          className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg font-mono text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          UPI ID (optional)
                        </label>
                        <input
                          type="text"
                          maxLength={100}
                          value={form.upiId}
                          onChange={e => setForm({ ...form, upiId: e.target.value })}
                          placeholder="name@upi"
                          className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Key highlights (one per line, up to 12)
                </label>
                <textarea
                  rows={3}
                  value={form.highlightsText}
                  onChange={e => setForm({ ...form, highlightsText: e.target.value })}
                  className="w-full p-3 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isPublished}
                    onChange={e => setForm({ ...form, isPublished: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  Published (students can view)
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.enrollmentsEnabled}
                    onChange={e => setForm({ ...form, enrollmentsEnabled: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  Enrollments open
                </label>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl disabled:opacity-60 cursor-pointer transition-colors"
                >
                  {saving ? 'Saving...' : editing ? 'Save changes' : 'Create batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Batch Teachers Modal */}
      {teacherCourse && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 truncate">
                  Batch Teachers · {teacherCourse.title}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Manage who teaches each subject inside the batch Explore page. Only public display info is stored here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTeacherCourse(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Faculty Tagline (shown on batch card)
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={draftTeacherSubtitle}
                  onChange={e => setDraftTeacherSubtitle(e.target.value)}
                  placeholder="e.g. Hinglish · Top Kota & IIT Faculty"
                  className="w-full h-9 px-3 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Current Teacher Roster */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    Assigned Teachers ({draftTeachers.length}/15)
                  </span>
                </div>
                {draftTeachers.length === 0 ? (
                  <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                    No teachers added yet. Add faculty below so students can see who teaches what in Explore.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {draftTeachers.map((t, idx) => (
                      <div key={t.id} className="p-3 bg-white flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          {t.photoUrl && isSafeHttpUrl(t.photoUrl) ? (
                            <img
                              src={t.photoUrl}
                              alt={t.name}
                              className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
                              {t.name
                                .split(/\s+/)
                                .slice(0, 2)
                                .map(p => p[0]?.toUpperCase() || '')
                                .join('') || 'T'}
                            </div>
                          )}
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900">{t.name}</span>
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                                {t.subject}
                              </span>
                              {t.roleTitle && (
                                <span className="text-[11px] text-slate-500">{t.roleTitle}</span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {[t.experience, t.scheduleNote, t.staffCode ? `ID: ${t.staffCode}` : ''].filter(Boolean).join(' · ')}
                            </div>
                            {t.bio && <p className="text-[11px] text-slate-600 line-clamp-2">{t.bio}</p>}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveStagedTeacher(idx, -1)}
                            className="p-1 text-slate-400 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draftTeachers.length - 1}
                            onClick={() => moveStagedTeacher(idx, 1)}
                            className="p-1 text-slate-400 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditStagedTeacher(idx)}
                            className="p-1 text-slate-400 hover:text-indigo-700 cursor-pointer"
                            title="Edit teacher"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDraftTeachers(prev => prev.filter((_, i) => i !== idx));
                              if (editingTeacherIdx === idx) {
                                setEditingTeacherIdx(null);
                                setTeacherForm(EMPTY_TEACHER_DRAFT);
                              }
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Remove teacher"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Add / Edit Teacher Form */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    {editingTeacherIdx !== null ? 'Edit Teacher' : 'Add Teacher to Batch'}
                  </span>
                  {editingTeacherIdx !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTeacherIdx(null);
                        setTeacherForm(EMPTY_TEACHER_DRAFT);
                      }}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Cancel edit
                    </button>
                  )}
                </div>

                {sortedStaffForPicker.length > 0 && editingTeacherIdx === null && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Quick Fill from Staff Directory (public info only — no email/phone copied)
                    </label>
                    <select
                      value={staffPickerId}
                      onChange={e => applyStaffToTeacherForm(e.target.value)}
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="">— Select teacher / staff member —</option>
                      {sortedStaffForPicker.map(m => (
                        <option key={m.id} value={m.id}>
                          {m.name} · {m.category === 'teacher' ? 'Teacher' : 'Staff'}
                          {m.subjects?.length ? ` (${m.subjects.join(', ')})` : ''}
                          {m.staffCode ? ` · ${m.staffCode}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Teacher Name *</label>
                    <input
                      type="text"
                      maxLength={100}
                      value={teacherForm.name}
                      onChange={e => setTeacherForm({ ...teacherForm, name: e.target.value })}
                      placeholder="e.g. Rajesh Verma Sir"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Subject / What they teach *</label>
                    <input
                      type="text"
                      maxLength={80}
                      value={teacherForm.subject}
                      onChange={e => setTeacherForm({ ...teacherForm, subject: e.target.value })}
                      placeholder="e.g. Physics (Mechanics & Electrodynamics)"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Role / Title</label>
                    <input
                      type="text"
                      maxLength={80}
                      value={teacherForm.roleTitle}
                      onChange={e => setTeacherForm({ ...teacherForm, roleTitle: e.target.value })}
                      placeholder="Senior Faculty"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Experience</label>
                    <input
                      type="text"
                      maxLength={60}
                      value={teacherForm.experience}
                      onChange={e => setTeacherForm({ ...teacherForm, experience: e.target.value })}
                      placeholder="8+ yrs experience"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Schedule Note</label>
                    <input
                      type="text"
                      maxLength={100}
                      value={teacherForm.scheduleNote}
                      onChange={e => setTeacherForm({ ...teacherForm, scheduleNote: e.target.value })}
                      placeholder="Mon/Wed/Fri · 6 PM"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Photo URL (optional, https:// only)</label>
                  <input
                    type="url"
                    maxLength={600}
                    value={teacherForm.photoUrl}
                    onChange={e => setTeacherForm({ ...teacherForm, photoUrl: e.target.value })}
                    placeholder="https://..."
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Short Bio / Topics Covered</label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={teacherForm.bio}
                    onChange={e => setTeacherForm({ ...teacherForm, bio: e.target.value })}
                    placeholder="e.g. Ex-Kota faculty mentoring 1000+ selections. Covers full Class 11 & 12 Physics with numericals."
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleStageTeacher}
                    className="h-9 px-4 bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {editingTeacherIdx !== null ? 'Update Teacher' : 'Add to List'}
                  </button>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50/70">
              <button
                type="button"
                onClick={() => setTeacherCourse(null)}
                className="px-4 py-2 border border-slate-200 bg-white text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingTeachers}
                onClick={handleSaveBatchTeachers}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl disabled:opacity-60 cursor-pointer"
              >
                {savingTeachers ? 'Saving...' : 'Save Teachers'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
