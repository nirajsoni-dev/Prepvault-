import React, { useEffect, useRef, useState } from 'react';
import { apiUrl } from '../../utils/apiBase';
import {
  ExamType,
  ManagedCourse,
  ManagedQuestion,
  ManagedTest,
  QuestionType,
  SubjectType,
} from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import { adminBatchSaveQuestions, adminCreateTest } from '../../firebase/adminService';
import {
  Edit2,
  FileText,
  FileUp,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';

interface PdfToTestConverterProps {
  courses: ManagedCourse[];
  allowedExamIds?: ExamType[];
  defaultCourseId?: string;
  onSaved: (testId: string) => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

type DraftQuestion = Omit<ManagedQuestion, 'id' | 'testId' | 'updatedAt'>;

const SUBJECTS: SubjectType[] = [
  'physics',
  'chemistry',
  'mathematics',
  'biology',
  'english',
  'reasoning',
  'general-awareness',
];

const MAX_PDF_BYTES = 12 * 1024 * 1024;

export const PdfToTestConverter: React.FC<PdfToTestConverterProps> = ({
  courses,
  allowedExamIds,
  defaultCourseId,
  onSaved,
  onToast,
}) => {
  const availableExams =
    allowedExamIds && allowedExamIds.length > 0
      ? EXAMS_LIST.filter(ex => allowedExamIds.includes(ex.id))
      : EXAMS_LIST;
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Upload & extraction state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);

  // Pre-upload config
  const [examId, setExamId] = useState<ExamType>(availableExams[0]?.id || 'jee-main');
  const [courseId, setCourseId] = useState<string>(defaultCourseId || '');
  const [category, setCategory] = useState<ManagedTest['category']>('Full Test');
  const [testSubject, setTestSubject] = useState('');
  const [testChapter, setTestChapter] = useState('');
  const [defaultPosMarks, setDefaultPosMarks] = useState(4);
  const [defaultNegMarks, setDefaultNegMarks] = useState(1);

  // Extracted draft test state (editable before saving)
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDifficulty, setDraftDifficulty] = useState<ManagedTest['difficulty']>('Moderate');
  const [draftDuration, setDraftDuration] = useState(45);
  const [draftXpReward, setDraftXpReward] = useState(100);
  const [draftInstructions, setDraftInstructions] = useState('');
  const [draftPublished, setDraftPublished] = useState(true);
  const [draftQuestions, setDraftQuestions] = useState<DraftQuestion[]>([]);
  const [hasConverted, setHasConverted] = useState(false);
  const [savingToDb, setSavingToDb] = useState(false);

  // Add/Edit question modal inside review step
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [showQModal, setShowQModal] = useState(false);
  const [qForm, setQForm] = useState({
    questionNumber: 1,
    questionText: '',
    questionType: 'single' as QuestionType,
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctAnswerText: 'a',
    numericalTolerance: 0.1,
    explanation: '',
    marks: 4,
    negativeMarks: 1,
    subject: 'physics' as SubjectType,
    topic: '',
    difficulty: 'Moderate' as ManagedQuestion['difficulty'],
  });

  useEffect(() => {
    if (defaultCourseId) {
      setCourseId(defaultCourseId);
      const match = courses.find(c => c.id === defaultCourseId);
      if (match) setExamId(match.examId);
    }
  }, [defaultCourseId, courses]);

  const handleFilePick = (file: File | null) => {
    setExtractError(null);
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setExtractError('Please choose a valid .pdf file.');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setExtractError('File exceeds the 12 MB limit. Please upload a smaller PDF.');
      return;
    }
    setSelectedFile(file);
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read the PDF file.'));
      reader.readAsDataURL(file);
    });
  };

  const handleConvertPdf = async () => {
    if (!selectedFile) {
      setExtractError('Select a PDF question paper first.');
      return;
    }
    setExtractError(null);
    setExtracting(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 120_000);
    try {
      const base64Data = await fileToBase64(selectedFile);
      const safePos = Number.isFinite(defaultPosMarks) ? Math.max(0, Math.min(20, defaultPosMarks)) : 4;
      const safeNeg = Number.isFinite(defaultNegMarks) ? Math.max(0, Math.min(10, defaultNegMarks)) : 1;

      const res = await fetch(apiUrl('/api/parse-test-pdf'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          pdfBase64: base64Data,
          mimeType: 'application/pdf',
          examId,
          defaultPositiveMarks: safePos,
          defaultNegativeMarks: safeNeg,
          maxQuestions: 50,
        }),
      });

      const rawText = await res.text();
      let data: {
        error?: string;
        suggestedTitle?: string;
        difficulty?: ManagedTest['difficulty'];
        durationMinutes?: number;
        instructions?: string[];
        questions?: DraftQuestion[];
      } | null = null;

      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
      }

      if (!res.ok) {
        if (data?.error) {
          throw new Error(data.error);
        }
        if (res.status === 404) {
          throw new Error('PDF conversion API (/api/parse-test-pdf) is unavailable in this environment. Open the web app server to use PDF extraction.');
        }
        if (res.status === 413) {
          throw new Error('PDF file is too large. Please upload a PDF under 12 MB.');
        }
        if (res.status === 429) {
          throw new Error('Gemini API quota or rate limit reached. Please wait a moment or check Settings > Secrets.');
        }
        if (res.status === 502 || res.status === 503 || res.status === 504) {
          throw new Error('Server timed out or is temporarily busy while parsing the PDF. Try a smaller PDF and retry.');
        }
        throw new Error(`PDF conversion failed (HTTP ${res.status}).`);
      }

      if (!data || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error('No questions could be read from the API response. Please retry or try a clearer PDF.');
      }

      setDraftTitle(data.suggestedTitle || selectedFile.name.replace(/\.pdf$/i, ''));
      setDraftDifficulty(data.difficulty || 'Moderate');
      setDraftDuration(data.durationMinutes || 45);
      setDraftInstructions((Array.isArray(data.instructions) ? data.instructions : []).join('\n'));
      setDraftQuestions(data.questions);
      setHasConverted(true);
      onToast(`Extracted ${data.questions.length} questions from PDF`);
    } catch (err) {
      let msg = 'Failed to convert PDF.';
      if (err instanceof DOMException && err.name === 'AbortError') {
        msg = 'Request timed out while analyzing the PDF. Please try a smaller PDF with fewer pages.';
      } else if (err instanceof TypeError && /fetch/i.test(err.message)) {
        msg = 'Could not reach the PDF conversion server. Check your internet connection and retry.';
      } else if (err instanceof Error && err.message) {
        msg = err.message;
      }
      setExtractError(msg);
      onToast(msg, 'error');
    } finally {
      window.clearTimeout(timeoutId);
      setExtracting(false);
    }
  };

  const openAddQuestion = () => {
    setEditingIndex(null);
    setQForm({
      questionNumber: draftQuestions.length + 1,
      questionText: '',
      questionType: 'single',
      optionA: '',
      optionB: '',
      optionC: '',
      optionD: '',
      correctAnswerText: 'a',
      numericalTolerance: 0.1,
      explanation: '',
      marks: defaultPosMarks,
      negativeMarks: defaultNegMarks,
      subject: 'physics',
      topic: '',
      difficulty: 'Moderate',
    });
    setShowQModal(true);
  };

  const openEditQuestion = (index: number) => {
    const q = draftQuestions[index];
    const findOpt = (id: string) => q.options?.find(o => o.id === id)?.text || '';
    setEditingIndex(index);
    setQForm({
      questionNumber: q.questionNumber,
      questionText: q.questionText,
      questionType: q.questionType,
      optionA: findOpt('a'),
      optionB: findOpt('b'),
      optionC: findOpt('c'),
      optionD: findOpt('d'),
      correctAnswerText: q.correctAnswerText,
      numericalTolerance: q.numericalTolerance ?? 0.1,
      explanation: q.explanation,
      marks: q.marks,
      negativeMarks: q.negativeMarks,
      subject: q.subject,
      topic: q.topic,
      difficulty: q.difficulty,
    });
    setShowQModal(true);
  };

  const saveQuestionToDraft = (e: React.FormEvent) => {
    e.preventDefault();
    const options =
      qForm.questionType === 'numerical'
        ? []
        : [
            { id: 'a', text: qForm.optionA },
            { id: 'b', text: qForm.optionB },
            { id: 'c', text: qForm.optionC },
            { id: 'd', text: qForm.optionD },
          ].filter(o => o.text.trim().length > 0);

    const built: DraftQuestion = {
      questionNumber: Number(qForm.questionNumber) || draftQuestions.length + 1,
      questionText: qForm.questionText.trim(),
      questionType: qForm.questionType,
      options,
      correctAnswerText: qForm.correctAnswerText.trim(),
      numericalTolerance: qForm.questionType === 'numerical' ? Number(qForm.numericalTolerance) : undefined,
      explanation: qForm.explanation.trim(),
      marks: Number(qForm.marks),
      negativeMarks: Number(qForm.negativeMarks),
      subject: qForm.subject,
      topic: qForm.topic.trim() || 'General',
      difficulty: qForm.difficulty,
    };

    if (editingIndex !== null) {
      setDraftQuestions(prev => prev.map((item, idx) => (idx === editingIndex ? built : item)));
    } else {
      setDraftQuestions(prev => [...prev, built]);
    }
    setShowQModal(false);
  };

  const removeQuestion = (index: number) => {
    setDraftQuestions(prev =>
      prev.filter((_, idx) => idx !== index).map((q, idx) => ({ ...q, questionNumber: idx + 1 }))
    );
  };

  const handleSaveTestToFirestore = async () => {
    if (draftTitle.trim().length < 2) {
      onToast('Please enter a valid test title.', 'error');
      return;
    }
    if (draftQuestions.length === 0) {
      onToast('Add at least one question before saving.', 'error');
      return;
    }
    setSavingToDb(true);
    try {
      const totalMarks = draftQuestions.reduce((acc, q) => acc + (Number(q.marks) || 0), 0);
      const instructions = draftInstructions
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean)
        .slice(0, 15);

      const newTestId = await adminCreateTest({
        title: draftTitle.trim(),
        examId,
        category,
        courseId: courseId || undefined,
        subject: testSubject.trim() || undefined,
        chapter: testChapter.trim() || undefined,
        totalQuestions: draftQuestions.length,
        durationMinutes: Math.max(1, Math.min(360, Number(draftDuration) || 45)),
        totalMarks,
        positiveMarks: defaultPosMarks,
        negativeMarks: defaultNegMarks,
        difficulty: draftDifficulty,
        isNew: true,
        isPublished: draftPublished,
        xpReward: Math.max(0, Math.min(5000, Math.round(Number(draftXpReward) || 0))),
        instructions:
          instructions.length > 0
            ? instructions
            : [`Total questions: ${draftQuestions.length}`, `Time limit: ${draftDuration} minutes`],
      });

      await adminBatchSaveQuestions(newTestId, draftQuestions);
      onToast(`Saved "${draftTitle.trim()}" with ${draftQuestions.length} questions`);

      // Reset draft
      setSelectedFile(null);
      setHasConverted(false);
      setDraftQuestions([]);
      setDraftTitle('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await onSaved(newTestId);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save converted test.', 'error');
    } finally {
      setSavingToDb(false);
    }
  };

  return (
    <div className="space-y-6">
      {!hasConverted ? (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Convert test PDF into a live mock test</h2>
              <p className="text-sm text-slate-600 mt-1">
                Upload a question paper PDF (up to 12 MB). Questions, options, answers, and explanations will be extracted for your review before saving to Firestore.
              </p>
            </div>

            {/* Defaults row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Attach to course</label>
                <select
                  value={courseId}
                  onChange={e => setCourseId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                >
                  <option value="">Standalone test</option>
                  {courses.map(c => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Target exam</label>
                <select
                  value={examId}
                  onChange={e => setExamId(e.target.value as ExamType)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                >
                  {availableExams.map(ex => (
                    <option key={ex.id} value={ex.id}>{ex.shortName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={e => setCategory(e.target.value as ManagedTest['category'])}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                >
                  <option value="Full Test">Mock Test (Full Syllabus)</option>
                  <option value="Part Test">Part Test</option>
                  <option value="Subject Test">Subject Wise Test</option>
                  <option value="Chapter Test">Chapter Wise Test</option>
                  <option value="Practice Test">Practice Test</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Subject (optional)</label>
                <input
                  type="text"
                  maxLength={60}
                  value={testSubject}
                  onChange={e => setTestSubject(e.target.value)}
                  placeholder="e.g. Physics"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Chapter (optional)</label>
                <input
                  type="text"
                  maxLength={120}
                  value={testChapter}
                  onChange={e => setTestChapter(e.target.value)}
                  placeholder="e.g. Optics"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Default +Marks</label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={defaultPosMarks}
                  onChange={e => setDefaultPosMarks(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Default -Marks</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step="0.25"
                  value={defaultNegMarks}
                  onChange={e => setDefaultNegMarks(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                />
              </div>
            </div>

            {/* Dropzone */}
            <div
              onDragOver={e => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={e => {
                e.preventDefault();
                setDragActive(false);
                handleFilePick(e.dataTransfer.files?.[0] || null);
              }}
              className={`border border-dashed rounded-xl p-10 text-center transition-colors ${
                dragActive ? 'border-emerald-500 bg-emerald-50/40' : 'border-slate-300 bg-slate-50/60'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={e => handleFilePick(e.target.files?.[0] || null)}
              />

              <FileUp className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              {selectedFile ? (
                <div className="space-y-2">
                  <div className="text-sm font-semibold text-slate-900">{selectedFile.name}</div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · PDF ready
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    Choose a different file
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-slate-800">
                    Drop your test paper PDF here, or browse from your device
                  </p>
                  <p className="text-xs text-slate-500">Supports text and scanned PDFs up to 12 MB</p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-2 px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Select PDF
                  </button>
                </div>
              )}
            </div>

            {extractError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                {extractError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setDraftTitle('');
                  setDraftDuration(45);
                  setDraftInstructions(`Total duration is 45 minutes.\nEach correct answer carries +${defaultPosMarks} marks.`);
                  setDraftQuestions([]);
                  setHasConverted(true);
                }}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Or start a blank test and add questions manually
              </button>

              <button
                type="button"
                disabled={!selectedFile || extracting}
                onClick={handleConvertPdf}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {extracting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Converting PDF...
                  </>
                ) : (
                  <>
                    <FileText className="w-4 h-4" />
                    Convert PDF to test
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-6">
          {/* Review Metadata */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Review & publish test</h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {draftQuestions.length} questions ready · Total {draftQuestions.reduce((a, q) => a + (Number(q.marks) || 0), 0)} marks
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHasConverted(false)}
                  className="px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Upload another
                </button>
                <button
                  type="button"
                  disabled={savingToDb || draftQuestions.length === 0}
                  onClick={handleSaveTestToFirestore}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {savingToDb ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save test to Firestore'
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Test title</label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={draftTitle}
                  onChange={e => setDraftTitle(e.target.value)}
                  placeholder="Enter test title"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Course / Test Series</label>
                <select
                  value={courseId}
                  onChange={e => setCourseId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">Standalone test</option>
                  {courses.map(c => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Duration (minutes)</label>
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={draftDuration}
                  onChange={e => setDraftDuration(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Exam</label>
                <select
                  value={examId}
                  onChange={e => setExamId(e.target.value as ExamType)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {availableExams.map(ex => (
                    <option key={ex.id} value={ex.id}>{ex.shortName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Difficulty</label>
                <select
                  value={draftDifficulty}
                  onChange={e => setDraftDifficulty(e.target.value as ManagedTest['difficulty'])}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Easy">Easy</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-amber-800 mb-1">Max XP reward</label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  step={5}
                  value={draftXpReward}
                  onChange={e => setDraftXpReward(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-lg font-mono tabular-nums"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftPublished}
                    onChange={e => setDraftPublished(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  Publish immediately
                </label>
              </div>
            </div>
          </div>

          {/* Review Questions List */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Extracted & manual questions ({draftQuestions.length})
              </h3>
              <button
                type="button"
                onClick={openAddQuestion}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add question
              </button>
            </div>

            {draftQuestions.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-2">
                <p className="text-sm text-slate-600">No questions yet. Add questions manually to build this test.</p>
                <button
                  type="button"
                  onClick={openAddQuestion}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Add first question
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {draftQuestions.map((q, idx) => (
                  <div key={idx} className="p-5 flex items-start justify-between gap-4 hover:bg-slate-50/60">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="text-xs font-mono text-slate-500 flex flex-wrap items-center gap-2 tabular-nums">
                        <span className="font-semibold text-slate-900">Q{q.questionNumber}</span>
                        <span>·</span>
                        <span className="capitalize">{q.subject}</span>
                        <span>·</span>
                        <span>{q.topic}</span>
                        <span>·</span>
                        <span>{q.questionType}</span>
                        <span>·</span>
                        <span>+{q.marks}/-{q.negativeMarks}</span>
                      </div>
                      <p className="text-sm text-slate-900 leading-relaxed">{q.questionText}</p>
                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-slate-600 pt-1">
                          {q.options.map(o => (
                            <div
                              key={o.id}
                              className={q.correctAnswerText.split(',').map(s => s.trim()).includes(o.id) ? 'font-semibold text-emerald-700' : ''}
                            >
                              ({o.id.toUpperCase()}) {o.text}
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="text-xs text-slate-500 pt-0.5">
                        Answer: <span className="font-mono font-semibold text-emerald-700">{q.correctAnswerText}</span>
                        {q.explanation ? ` · ${q.explanation}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditQuestion(idx)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                        title="Edit question"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeQuestion(idx)}
                        className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                        title="Remove question"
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

      {/* Question Add/Edit Modal */}
      {showQModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingIndex !== null ? `Edit Q${qForm.questionNumber}` : 'Add question'}
              </h3>
              <button
                type="button"
                onClick={() => setShowQModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={saveQuestionToDraft} className="p-6 space-y-4 overflow-y-auto text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Number</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={qForm.questionNumber}
                    onChange={e => setQForm({ ...qForm, questionNumber: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={qForm.questionType}
                    onChange={e => setQForm({ ...qForm, questionType: e.target.value as QuestionType })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="single">Single MCQ</option>
                    <option value="multiple">Multiple MCQ</option>
                    <option value="numerical">Numerical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">+ Marks</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={qForm.marks}
                    onChange={e => setQForm({ ...qForm, marks: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">- Marks</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step="0.25"
                    value={qForm.negativeMarks}
                    onChange={e => setQForm({ ...qForm, negativeMarks: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                  <select
                    value={qForm.subject}
                    onChange={e => setQForm({ ...qForm, subject: e.target.value as SubjectType })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white capitalize"
                  >
                    {SUBJECTS.map(s => (
                      <option key={s} value={s} className="capitalize">{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Topic</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={qForm.topic}
                    onChange={e => setQForm({ ...qForm, topic: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Difficulty</label>
                  <select
                    value={qForm.difficulty}
                    onChange={e => setQForm({ ...qForm, difficulty: e.target.value as ManagedQuestion['difficulty'] })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Question prompt</label>
                <textarea
                  rows={3}
                  required
                  maxLength={2000}
                  value={qForm.questionText}
                  onChange={e => setQForm({ ...qForm, questionText: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              {qForm.questionType !== 'numerical' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Option A"
                    value={qForm.optionA}
                    onChange={e => setQForm({ ...qForm, optionA: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Option B"
                    value={qForm.optionB}
                    onChange={e => setQForm({ ...qForm, optionB: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Option C"
                    value={qForm.optionC}
                    onChange={e => setQForm({ ...qForm, optionC: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Option D"
                    value={qForm.optionD}
                    onChange={e => setQForm({ ...qForm, optionD: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {qForm.questionType === 'numerical' ? 'Correct numeric answer' : 'Correct option ID (e.g. a or a,c)'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={qForm.correctAnswerText}
                  onChange={e => setQForm({ ...qForm, correctAnswerText: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Explanation</label>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={qForm.explanation}
                  onChange={e => setQForm({ ...qForm, explanation: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowQModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Save question
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
