import React, { useMemo, useState } from 'react';
import { CustomClassLevel, ExamType, ManagedSubject, PyqQuestion } from '../../types';
import { useApp } from '../../context/AppContext';
import {
  adminBulkUploadPyqs,
  adminDeletePyq,
  adminSavePyq,
} from '../../firebase/adminService';
import {
  isUploadedVideoRef,
  sanitizeVideoSolutionUrl,
  uploadVideoSolutionFromFile,
} from '../../firebase/videoSolutionService';
import { VideoSolutionPlayer } from '../common/VideoSolutionPlayer';
import { QuestionImagePicker } from './QuestionImagePicker';
import { sanitizeQuestionImageUrl } from '../../utils/banners';
import {
  BATCH_CLASS_OPTIONS,
  computeNextQuestionCode,
  getQuestionDisplayCode,
} from '../../utils/identifiers';
import {
  Archive,
  Edit2,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';

interface PyqManagerProps {
  pyqs: PyqQuestion[];
  subjects: ManagedSubject[];
  customClasses?: CustomClassLevel[];
  loading: boolean;
  allowedExamIds?: ExamType[];
  canDelete?: boolean;
  isReadOnly?: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

const DEFAULT_SUBJECT_OPTIONS = [
  'Physics',
  'Chemistry',
  'Mathematics',
  'Biology',
  'English',
  'Reasoning',
  'General Awareness',
];

const EMPTY_FORM = {
  setKind: 'pyq' as 'pyq' | 'dpp',
  classLevel: 'Class 12',
  examId: 'jee-main' as ExamType,
  subject: 'Physics',
  chapter: '',
  year: new Date().getFullYear(),
  shift: '',
  difficulty: 'Moderate' as PyqQuestion['difficulty'],
  questionType: 'single' as PyqQuestion['questionType'],
  questionText: '',
  optA: '',
  optB: '',
  optC: '',
  optD: '',
  correctAnswerText: 'a',
  explanation: '',
  imageUrl: '',
  videoSolutionUrl: '',
  isActive: true,
};

type BulkInputItem = Omit<PyqQuestion, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>;

export const PyqManager: React.FC<PyqManagerProps> = ({
  pyqs,
  subjects,
  customClasses = [],
  loading,
  allowedExamIds,
  canDelete = true,
  isReadOnly = false,
  onRefresh,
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
    () =>
      allowedExamIds && allowedExamIds.length > 0
        ? catalogExams.filter(ex => allowedExamIds.includes(ex.id))
        : catalogExams,
    [allowedExamIds, catalogExams]
  );

  const subjectChoices = useMemo(() => {
    const names = new Set<string>();
    subjects.filter(s => s.isActive).forEach(s => names.add(s.name));
    if (names.size === 0) DEFAULT_SUBJECT_OPTIONS.forEach(n => names.add(n));
    pyqs.forEach(p => {
      if (p.subject) names.add(p.subject);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [subjects, pyqs]);

  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'pyq' | 'dpp'>('all');
  const [examFilter, setExamFilter] = useState('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<PyqQuestion | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoUploadInfo, setVideoUploadInfo] = useState<string | null>(null);
  const [videoUploadError, setVideoUploadError] = useState<string | null>(null);
  const videoFileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkMode, setBulkMode] = useState<'pipe' | 'json'>('pipe');
  const [bulkSetKind, setBulkSetKind] = useState<'pyq' | 'dpp'>('pyq');
  const [bulkClassLevel, setBulkClassLevel] = useState('Class 12');
  const [bulkExamId, setBulkExamId] = useState<ExamType>(availableExams[0]?.id || 'jee-main');
  const [bulkSubject, setBulkSubject] = useState('Physics');
  const [bulkChapter, setBulkChapter] = useState('');
  const [bulkYear, setBulkYear] = useState(new Date().getFullYear());
  const [bulkText, setBulkText] = useState('');
  const [uploadingBulk, setUploadingBulk] = useState(false);

  const yearsList = useMemo(() => {
    return Array.from(new Set(pyqs.map(p => p.year))).sort((a, b) => b - a);
  }, [pyqs]);

  const uniqueChaptersCount = useMemo(() => {
    return new Set(pyqs.map(p => `${p.examId}|${p.subject}|${p.chapter.toLowerCase()}`)).size;
  }, [pyqs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pyqs.filter(p => {
      const k = p.setKind === 'dpp' ? 'dpp' : 'pyq';
      if (kindFilter !== 'all' && k !== kindFilter) return false;
      if (examFilter !== 'all' && p.examId !== examFilter) return false;
      if (subjectFilter !== 'all' && p.subject.toLowerCase() !== subjectFilter.toLowerCase()) return false;
      if (yearFilter !== 'all' && String(p.year) !== yearFilter) return false;
      if (!q) return true;
      return (
        p.questionText.toLowerCase().includes(q) ||
        p.chapter.toLowerCase().includes(q) ||
        p.subject.toLowerCase().includes(q) ||
        (p.shift || '').toLowerCase().includes(q) ||
        (p.questionCode || '').toLowerCase().includes(q)
      );
    });
  }, [pyqs, search, kindFilter, examFilter, subjectFilter, yearFilter]);

  const dppCount = useMemo(() => pyqs.filter(p => p.setKind === 'dpp').length, [pyqs]);

  const singleNextCode = useMemo(() => {
    if (editing?.questionCode) return editing.questionCode;
    return computeNextQuestionCode(form.examId, form.subject, form.classLevel, pyqs).questionCode;
  }, [editing, form.examId, form.subject, form.classLevel, pyqs]);

  const bulkStartCode = useMemo(
    () => computeNextQuestionCode(bulkExamId, bulkSubject, bulkClassLevel, pyqs).questionCode,
    [bulkExamId, bulkSubject, bulkClassLevel, pyqs]
  );

  const openCreate = () => {
    setEditing(null);
    setVideoUploadInfo(null);
    setVideoUploadError(null);
    setForm({
      ...EMPTY_FORM,
      examId: availableExams[0]?.id || 'jee-main',
      subject: subjectChoices[0] || 'Physics',
    });
    setShowModal(true);
  };

  const openEdit = (item: PyqQuestion) => {
    const optMap = new Map((item.options || []).map(o => [o.id.toLowerCase(), o.text]));
    setEditing(item);
    setVideoUploadInfo(null);
    setVideoUploadError(null);
    setForm({
      setKind: item.setKind === 'dpp' ? 'dpp' : 'pyq',
      classLevel: item.classLevel || 'All',
      examId: item.examId,
      subject: item.subject,
      chapter: item.chapter,
      year: item.year,
      shift: item.shift || '',
      difficulty: item.difficulty,
      questionType: item.questionType,
      questionText: item.questionText,
      optA: optMap.get('a') || '',
      optB: optMap.get('b') || '',
      optC: optMap.get('c') || '',
      optD: optMap.get('d') || '',
      correctAnswerText: item.correctAnswerText,
      explanation: item.explanation || '',
      imageUrl: item.imageUrl || '',
      videoSolutionUrl: item.videoSolutionUrl || '',
      isActive: item.isActive !== false,
    });
    setShowModal(true);
  };

  const handleVideoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setVideoUploadError(null);
    setVideoUploadInfo(null);
    setUploadingVideo(true);
    try {
      const res = await uploadVideoSolutionFromFile(file);
      setForm(prev => ({ ...prev, videoSolutionUrl: res.uri }));
      setVideoUploadInfo(
        `Uploaded "${res.fileName}" (${Math.max(1, Math.round(res.sizeBytes / 1024))} KB)`
      );
      onToast('Video solution uploaded');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to upload video solution.';
      setVideoUploadError(msg);
      onToast(msg, 'error');
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.chapter.trim()) {
      onToast('Chapter name is required.', 'error');
      return;
    }
    if (form.questionText.trim().length < 2) {
      onToast('Question text is required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const options =
        form.questionType === 'single'
          ? [
              { id: 'a', text: form.optA.trim() },
              { id: 'b', text: form.optB.trim() },
              { id: 'c', text: form.optC.trim() },
              { id: 'd', text: form.optD.trim() },
            ].filter(o => o.text)
          : [];
      if (form.questionType === 'single' && options.length < 2) {
        onToast('Provide at least 2 MCQ options.', 'error');
        setSaving(false);
        return;
      }
      const cleanVideo = form.videoSolutionUrl.trim();
      if (cleanVideo && !sanitizeVideoSolutionUrl(cleanVideo)) {
        onToast('Video solution link must be a valid HTTPS URL (YouTube, Vimeo, Drive, or MP4).', 'error');
        setSaving(false);
        return;
      }
      await adminSavePyq(
        {
          setKind: form.setKind,
          classLevel: form.classLevel,
          questionCode: editing?.questionCode || undefined,
          questionOrder: editing?.questionOrder || undefined,
          examId: form.examId,
          subject: form.subject.trim() || 'General',
          chapter: form.chapter.trim(),
          year: Number(form.year) || new Date().getFullYear(),
          shift: form.shift.trim(),
          difficulty: form.difficulty,
          questionType: form.questionType,
          questionText: form.questionText.trim(),
          options,
          correctAnswerText: form.correctAnswerText.trim(),
          explanation: form.explanation.trim(),
          imageUrl: sanitizeQuestionImageUrl(form.imageUrl),
          videoSolutionUrl: sanitizeVideoSolutionUrl(cleanVideo),
          isActive: form.isActive,
        },
        editing?.id,
        pyqs
      );
      onToast(editing ? `Updated ${form.setKind.toUpperCase()} question` : `Added ${form.setKind.toUpperCase()} question (${singleNextCode})`);
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save PYQ.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const parsedBulkPreview = useMemo<{ items: BulkInputItem[]; error?: string }>(() => {
    const raw = bulkText.trim();
    if (!raw) return { items: [] };

    if (bulkMode === 'json') {
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
          return { items: [], error: 'JSON must be an array of question objects.' };
        }
        const items: BulkInputItem[] = parsed
          .map((row: Record<string, unknown>) => {
            const qType: PyqQuestion['questionType'] =
              row.questionType === 'numerical' ? 'numerical' : 'single';
            const rawOpts = Array.isArray(row.options) ? row.options : [];
            const options =
              qType === 'single'
                ? rawOpts
                    .map((o, idx) => {
                      if (typeof o === 'string') {
                        return { id: String.fromCharCode(97 + idx), text: o.trim() };
                      }
                      if (o && typeof o === 'object') {
                        const obj = o as Record<string, unknown>;
                        return {
                          id: String(obj.id || String.fromCharCode(97 + idx)).trim().toLowerCase(),
                          text: String(obj.text || '').trim(),
                        };
                      }
                      return null;
                    })
                    .filter((o): o is { id: string; text: string } => Boolean(o && o.text))
                : [];
            const examRaw = String(row.examId || bulkExamId) as ExamType;
            const validExam = availableExams.some(e => e.id === examRaw) ? examRaw : bulkExamId;
            const rawKind = String(row.setKind || row.kind || bulkSetKind).trim().toLowerCase();
            const setKind: 'pyq' | 'dpp' = rawKind === 'dpp' ? 'dpp' : 'pyq';
            const classLevel = String(row.classLevel || row.class || bulkClassLevel || 'All').trim();
            return {
              setKind,
              classLevel,
              examId: validExam,
              subject: String(row.subject || bulkSubject || 'General').trim(),
              chapter: String(row.chapter || bulkChapter || 'General').trim(),
              year: Number(row.year) || bulkYear,
              shift: String(row.shift || '').trim(),
              difficulty: (['Easy', 'Moderate', 'Hard'].includes(String(row.difficulty))
                ? String(row.difficulty)
                : 'Moderate') as PyqQuestion['difficulty'],
              questionType: qType,
              questionText: String(row.questionText || row.question || '').trim(),
              options,
              correctAnswerText: String(row.correctAnswerText || row.correctAnswer || row.answer || '').trim(),
              explanation: String(row.explanation || '').trim(),
              imageUrl: sanitizeQuestionImageUrl(
                String(row.imageUrl || row.image || '').trim()
              ),
              videoSolutionUrl: sanitizeVideoSolutionUrl(
                String(row.videoSolutionUrl || row.videoUrl || '').trim()
              ),
              isActive: row.isActive !== false,
            };
          })
          .filter(it => it.questionText.length >= 2 && it.correctAnswerText.length >= 1);
        return { items };
      } catch (e) {
        return { items: [], error: e instanceof Error ? e.message : 'Invalid JSON syntax.' };
      }
    }

    // Pipe format: year|shift|question|A|B|C|D|correct(a/b/c/d)|explanation
    const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
    const items: BulkInputItem[] = [];
    lines.forEach(line => {
      const parts = line.split('|').map(p => p.trim());
      if (parts.length < 3) return;
      const maybeYear = parseInt(parts[0], 10);
      const hasYear = Number.isFinite(maybeYear) && maybeYear >= 1990 && maybeYear <= 2035;
      if (hasYear && parts.length >= 8) {
        const [, shift, questionText, a, b, c, d, correct, explanation = '', videoUrl = '', imageUrl = ''] = parts;
        const options = [
          { id: 'a', text: a },
          { id: 'b', text: b },
          { id: 'c', text: c },
          { id: 'd', text: d },
        ].filter(o => o.text);
        if (questionText && correct) {
          items.push({
            setKind: bulkSetKind,
            classLevel: bulkClassLevel,
            examId: bulkExamId,
            subject: bulkSubject || 'General',
            chapter: bulkChapter || 'General',
            year: maybeYear,
            shift,
            difficulty: 'Moderate',
            questionType: options.length >= 2 ? 'single' : 'numerical',
            questionText,
            options,
            correctAnswerText: options.length >= 2 ? correct.toLowerCase() : correct,
            explanation,
            imageUrl: sanitizeQuestionImageUrl(imageUrl),
            videoSolutionUrl: sanitizeVideoSolutionUrl(videoUrl),
            isActive: true,
          });
        }
      } else if (parts.length >= 6) {
        const [questionText, a, b, c, d, correct, explanation = '', videoUrl = '', imageUrl = ''] = parts;
        const options = [
          { id: 'a', text: a },
          { id: 'b', text: b },
          { id: 'c', text: c },
          { id: 'd', text: d },
        ].filter(o => o.text);
        if (questionText && correct) {
          items.push({
            setKind: bulkSetKind,
            classLevel: bulkClassLevel,
            examId: bulkExamId,
            subject: bulkSubject || 'General',
            chapter: bulkChapter || 'General',
            year: bulkYear,
            shift: '',
            difficulty: 'Moderate',
            questionType: options.length >= 2 ? 'single' : 'numerical',
            questionText,
            options,
            correctAnswerText: options.length >= 2 ? correct.toLowerCase() : correct,
            explanation,
            imageUrl: sanitizeQuestionImageUrl(imageUrl),
            videoSolutionUrl: sanitizeVideoSolutionUrl(videoUrl),
            isActive: true,
          });
        }
      }
    });
    return { items };
  }, [bulkText, bulkMode, bulkSetKind, bulkClassLevel, bulkExamId, bulkSubject, bulkChapter, bulkYear, availableExams]);

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedBulkPreview.items.length === 0) {
      onToast(parsedBulkPreview.error || 'No valid PYQ/DPP rows parsed.', 'error');
      return;
    }
    setUploadingBulk(true);
    try {
      const count = await adminBulkUploadPyqs(parsedBulkPreview.items, pyqs);
      onToast(`Uploaded ${count} ${bulkSetKind.toUpperCase()} question${count === 1 ? '' : 's'} with unique IDs`);
      setShowBulkModal(false);
      setBulkText('');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Bulk upload failed.', 'error');
    } finally {
      setUploadingBulk(false);
    }
  };

  const handleDelete = (item: PyqQuestion) => {
    onConfirm({
      title: 'Delete PYQ question',
      message: `Remove "${item.questionText.slice(0, 80)}..." (${item.subject} · ${item.year}) from the PYQ Archive?`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        try {
          await adminDeletePyq(item.id, item.questionText);
          onToast('Deleted PYQ question');
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete PYQ.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Total PYQ / DPP</div>
          <div className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">{pyqs.length}</div>
          <div className="text-xs text-slate-500 mt-0.5">{pyqs.length - dppCount} PYQ · {dppCount} DPP live</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Chapters Covered</div>
          <div className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">{uniqueChaptersCount}</div>
          <div className="text-xs text-slate-500 mt-0.5">Quiz Mode + Auto PDF</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Years Archived</div>
          <div className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">{yearsList.length}</div>
          <div className="text-xs text-slate-500 mt-0.5">
            {yearsList.length > 0 ? `${yearsList[yearsList.length - 1]} – ${yearsList[0]}` : 'Upload to start'}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search ID, question, chapter..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>
          <select
            value={kindFilter}
            onChange={e => setKindFilter(e.target.value as 'all' | 'pyq' | 'dpp')}
            className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg font-medium"
          >
            <option value="all">All (PYQ + DPP)</option>
            <option value="pyq">PYQ Only</option>
            <option value="dpp">DPP Only</option>
          </select>
          <select
            value={examFilter}
            onChange={e => setExamFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">All exams</option>
            {availableExams.map(ex => (
              <option key={ex.id} value={ex.id}>{ex.shortName}</option>
            ))}
          </select>
          <select
            value={subjectFilter}
            onChange={e => setSubjectFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">All subjects</option>
            {subjectChoices.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            value={yearFilter}
            onChange={e => setYearFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">All years</option>
            {yearsList.map(y => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
        </div>

        {!isReadOnly && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setBulkExamId(availableExams[0]?.id || 'jee-main');
                setBulkSubject(subjectChoices[0] || 'Physics');
                setShowBulkModal(true);
              }}
              className="h-9 px-3.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Bulk Upload
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add PYQ
            </button>
          </div>
        )}
      </div>

      {/* List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 text-xs text-slate-500">Loading PYQ bank...</div>
        ) : filtered.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <Archive className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-800">
              {pyqs.length === 0 ? 'No Previous Year Questions uploaded yet' : 'No PYQs match your filters'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Upload PYQs subject-wise, chapter-wise, and year-wise. Students will see them immediately on Home and inside Practice → PYQ Archive.
            </p>
            {!isReadOnly && (
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={openCreate}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Add single PYQ
                </button>
                <button
                  type="button"
                  onClick={() => setShowBulkModal(true)}
                  className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Bulk upload
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Question</th>
                  <th className="py-2.5 px-4">Subject · Chapter</th>
                  <th className="py-2.5 px-4">Exam · Year</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item, idx) => {
                  const examLabel = catalogExams.find(e => e.id === item.examId)?.shortName || item.examId;
                  const code = getQuestionDisplayCode(item, idx + 1);
                  const isDpp = item.setKind === 'dpp';
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-5 max-w-md">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="text-[10px] font-mono font-bold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                            {code}
                          </span>
                          <span
                            className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                              isDpp ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {isDpp ? 'DPP' : 'PYQ'}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-slate-900 line-clamp-2">{item.questionText}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5 font-mono flex flex-wrap items-center gap-x-1.5">
                          <span>Ans: {item.correctAnswerText} · {item.difficulty}</span>
                          {item.imageUrl && (
                            <span className="text-emerald-700 font-semibold font-sans inline-flex items-center gap-0.5">
                              · <ImageIcon className="w-2.5 h-2.5" /> Image
                            </span>
                          )}
                          {item.videoSolutionUrl && (
                            <span className="text-indigo-700 font-semibold font-sans inline-flex items-center gap-0.5">
                              · <Video className="w-2.5 h-2.5" /> Video Solution
                            </span>
                          )}
                          {!item.isActive ? <span>· Hidden</span> : null}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-semibold text-slate-800">{item.subject}</div>
                        <div className="text-[11px] text-slate-500">{item.chapter}</div>
                        {item.classLevel && <div className="text-[10px] text-slate-400">{item.classLevel}</div>}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{examLabel} · {item.year}</div>
                        {item.shift && <div className="text-[11px] text-slate-500">{item.shift}</div>}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-600 capitalize whitespace-nowrap">
                        {item.questionType === 'numerical' ? 'Numerical' : 'MCQ'}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        {!isReadOnly && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                              title="Edit PYQ"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDelete(item)}
                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md ml-1 cursor-pointer"
                                title="Delete PYQ"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Single PYQ Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl overflow-hidden my-6">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? 'Edit PYQ Question' : 'Add Previous Year Question'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">Unique Question ID:</span>
                  <span className="font-mono text-xs font-bold text-slate-900 bg-white border border-slate-200 px-2 py-0.5 rounded">
                    {singleNextCode}
                  </span>
                </div>
                <span className="text-[10px] text-slate-500">Auto-assigned (Exam-Subject-Class-SrNo)</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={form.setKind}
                    onChange={e => setForm({ ...form, setKind: e.target.value as 'pyq' | 'dpp' })}
                    className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    <option value="pyq">PYQ</option>
                    <option value="dpp">DPP</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Class</label>
                  <select
                    value={form.classLevel}
                    onChange={e => setForm({ ...form, classLevel: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white"
                  >
                    {classOptions.map(cl => (
                      <option key={cl} value={cl}>{cl}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Exam</label>
                  <select
                    value={form.examId}
                    onChange={e => setForm({ ...form, examId: e.target.value as ExamType })}
                    className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white"
                  >
                    {availableExams.map(ex => (
                      <option key={ex.id} value={ex.id}>{ex.shortName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Subject</label>
                  <input
                    list="pyq-subject-list"
                    required
                    maxLength={60}
                    value={form.subject}
                    onChange={e => setForm({ ...form, subject: e.target.value })}
                    placeholder="e.g. Physics"
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg"
                  />
                  <datalist id="pyq-subject-list">
                    {subjectChoices.map(s => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Chapter</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={form.chapter}
                    onChange={e => setForm({ ...form, chapter: e.target.value })}
                    placeholder="e.g. Electrostatics"
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Year</label>
                  <input
                    type="number"
                    min={1990}
                    max={2035}
                    required
                    value={form.year}
                    onChange={e => setForm({ ...form, year: Number(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Shift / Paper</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.shift}
                    onChange={e => setForm({ ...form, shift: e.target.value })}
                    placeholder="Jan 27 Shift 1"
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Difficulty</label>
                  <select
                    value={form.difficulty}
                    onChange={e => setForm({ ...form, difficulty: e.target.value as PyqQuestion['difficulty'] })}
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Type</label>
                  <select
                    value={form.questionType}
                    onChange={e => setForm({ ...form, questionType: e.target.value as PyqQuestion['questionType'] })}
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="single">MCQ (Single)</option>
                    <option value="numerical">Numerical</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Question Text</label>
                <textarea
                  rows={3}
                  required
                  maxLength={2000}
                  value={form.questionText}
                  onChange={e => setForm({ ...form, questionText: e.target.value })}
                  placeholder="Enter full previous year question..."
                  className="w-full p-3 border border-slate-200 rounded-lg"
                />
              </div>

              {form.questionType === 'single' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Option A</label>
                    <input
                      type="text"
                      maxLength={500}
                      value={form.optA}
                      onChange={e => setForm({ ...form, optA: e.target.value })}
                      className="w-full h-9 px-3 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Option B</label>
                    <input
                      type="text"
                      maxLength={500}
                      value={form.optB}
                      onChange={e => setForm({ ...form, optB: e.target.value })}
                      className="w-full h-9 px-3 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Option C</label>
                    <input
                      type="text"
                      maxLength={500}
                      value={form.optC}
                      onChange={e => setForm({ ...form, optC: e.target.value })}
                      className="w-full h-9 px-3 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Option D</label>
                    <input
                      type="text"
                      maxLength={500}
                      value={form.optD}
                      onChange={e => setForm({ ...form, optD: e.target.value })}
                      className="w-full h-9 px-3 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Correct Answer {form.questionType === 'single' ? '(a / b / c / d)' : '(value)'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={form.correctAnswerText}
                    onChange={e => setForm({ ...form, correctAnswerText: e.target.value })}
                    placeholder={form.questionType === 'single' ? 'a' : '42'}
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div className="sm:col-span-2 flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={e => setForm({ ...form, isActive: e.target.checked })}
                      className="w-4 h-4 rounded text-emerald-600"
                    />
                    Visible in student Home &amp; Practice PYQ Archive
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Text Solution / Explanation</label>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={form.explanation}
                  onChange={e => setForm({ ...form, explanation: e.target.value })}
                  placeholder="Step-by-step text explanation shown after answering..."
                  className="w-full p-3 border border-slate-200 rounded-lg"
                />
              </div>

              <QuestionImagePicker
                value={form.imageUrl}
                onChange={next => setForm(prev => ({ ...prev, imageUrl: next }))}
              />

              {/* Video Solution: Link OR Compact Clip Upload */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5 text-indigo-600" />
                    Video Solution (Optional)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      ref={videoFileInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/ogg"
                      onChange={handleVideoFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingVideo}
                      onClick={() => videoFileInputRef.current?.click()}
                      className="h-7 px-2.5 rounded-lg bg-slate-900 hover:bg-indigo-600 disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {uploadingVideo ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Uploading...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3 h-3" />
                          <span>Upload Video</span>
                        </>
                      )}
                    </button>
                    {form.videoSolutionUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setVideoUploadInfo(null);
                          setVideoUploadError(null);
                          setForm(prev => ({ ...prev, videoSolutionUrl: '' }));
                        }}
                        className="text-[11px] font-medium text-slate-500 hover:text-rose-600 inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <input
                  type="url"
                  maxLength={500}
                  value={isUploadedVideoRef(form.videoSolutionUrl) ? '' : form.videoSolutionUrl}
                  onChange={e => {
                    setVideoUploadInfo(null);
                    setVideoUploadError(null);
                    setForm(prev => ({ ...prev, videoSolutionUrl: e.target.value }));
                  }}
                  placeholder={
                    isUploadedVideoRef(form.videoSolutionUrl)
                      ? 'Using uploaded video clip (or paste YouTube/Drive link to replace)'
                      : 'Paste YouTube, Vimeo, Google Drive, or MP4 video link...'
                  }
                  className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-indigo-500"
                />

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Direct video upload supports short MP4/WebM/OGG clips up to <strong>650 KB</strong>. For longer video solutions, upload to YouTube (Unlisted) or Google Drive and paste the link above.
                </p>

                {videoUploadError && (
                  <p className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                    {videoUploadError}
                  </p>
                )}
                {videoUploadInfo && !videoUploadError && (
                  <p className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                    {videoUploadInfo}
                  </p>
                )}

                {form.videoSolutionUrl && (
                  <div className="pt-1">
                    <VideoSolutionPlayer
                      src={form.videoSolutionUrl}
                      title="PYQ Video Solution Preview"
                      compact
                    />
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Save PYQ' : 'Add PYQ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Upload Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl overflow-hidden my-6">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Bulk Upload PYQs</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Paste multiple questions at once using Pipe-delimited lines or a JSON array.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleBulkSubmit} className="p-6 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200/70">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-indigo-900">Auto IDs start from:</span>
                  <span className="font-mono text-xs font-bold text-indigo-800 bg-white border border-indigo-200 px-2 py-0.5 rounded">
                    {bulkStartCode}
                  </span>
                </div>
                <span className="text-[10px] text-indigo-700">Practice Mode PDF auto-generated with PrepVault watermark</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={bulkSetKind}
                    onChange={e => setBulkSetKind(e.target.value as 'pyq' | 'dpp')}
                    className="w-full h-9 px-2 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    <option value="pyq">PYQ</option>
                    <option value="dpp">DPP</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Class</label>
                  <select
                    value={bulkClassLevel}
                    onChange={e => setBulkClassLevel(e.target.value)}
                    className="w-full h-9 px-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {classOptions.map(cl => (
                      <option key={cl} value={cl}>{cl}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Exam</label>
                  <select
                    value={bulkExamId}
                    onChange={e => setBulkExamId(e.target.value as ExamType)}
                    className="w-full h-9 px-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {availableExams.map(ex => (
                      <option key={ex.id} value={ex.id}>{ex.shortName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Subject</label>
                  <input
                    list="pyq-bulk-subjects"
                    value={bulkSubject}
                    onChange={e => setBulkSubject(e.target.value)}
                    className="w-full h-9 px-2 border border-slate-200 rounded-lg"
                  />
                  <datalist id="pyq-bulk-subjects">
                    {subjectChoices.map(s => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Chapter / Set</label>
                  <input
                    type="text"
                    value={bulkChapter}
                    onChange={e => setBulkChapter(e.target.value)}
                    placeholder="e.g. Optics"
                    className="w-full h-9 px-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Year</label>
                  <input
                    type="number"
                    min={1990}
                    max={2035}
                    value={bulkYear}
                    onChange={e => setBulkYear(Number(e.target.value))}
                    className="w-full h-9 px-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setBulkMode('pipe')}
                  className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                    bulkMode === 'pipe' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Pipe / CSV Lines
                </button>
                <button
                  type="button"
                  onClick={() => setBulkMode('json')}
                  className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                    bulkMode === 'json' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  JSON Array
                </button>
              </div>

              <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5 font-mono space-y-1 break-all">
                {bulkMode === 'pipe' ? (
                  <>
                    <div>With year: year|shift|question|A|B|C|D|correct|explanation|videoUrl|imageUrl</div>
                    <div className="text-slate-500">Without year: question|A|B|C|D|correct|explanation|videoUrl|imageUrl</div>
                  </>
                ) : (
                  <div>{'[{"year":2024,"shift":"Shift 1","chapter":"Optics","questionText":"...","options":["A","B","C","D"],"correctAnswerText":"a","explanation":"...","videoSolutionUrl":"https://youtu.be/...","imageUrl":"https://..."}]'}</div>
                )}
              </div>

              <textarea
                rows={8}
                value={bulkText}
                onChange={e => setBulkText(e.target.value)}
                placeholder={
                  bulkMode === 'pipe'
                    ? '2024|Jan 27 Shift 1|SI unit of electric flux is?|V·m|N·m|V/m|C/m|a|Electric flux = E·A = V·m|https://youtu.be/VIDEO_ID'
                    : 'Paste JSON array here...'
                }
                className="w-full p-3 border border-slate-200 rounded-lg font-mono text-[11px]"
              />

              <div className="flex items-center justify-between text-xs">
                <span className={parsedBulkPreview.error ? 'text-rose-600 font-medium' : 'text-emerald-700 font-semibold'}>
                  {parsedBulkPreview.error
                    ? `Parse error: ${parsedBulkPreview.error}`
                    : (() => {
                        const withVideo = parsedBulkPreview.items.filter(it => Boolean(it.videoSolutionUrl)).length;
                        const base = `${parsedBulkPreview.items.length} valid PYQ question${parsedBulkPreview.items.length === 1 ? '' : 's'} ready to upload`;
                        return withVideo > 0 ? `${base} · ${withVideo} with video solution` : base;
                      })()}
                </span>
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingBulk || parsedBulkPreview.items.length === 0}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {uploadingBulk ? 'Uploading...' : `Upload ${parsedBulkPreview.items.length} PYQs`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
