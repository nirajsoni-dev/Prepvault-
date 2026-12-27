import React, { useEffect, useState } from 'react';
import { ManagedQuestion, ManagedTest, QuestionType, SubjectType } from '../../types';
import {
  adminDeleteQuestion,
  adminSaveQuestion,
  fetchQuestionsForTest,
} from '../../firebase/adminService';
import { Edit2, ListChecks, Plus, Trash2, X } from 'lucide-react';

interface QuestionsManagerProps {
  tests: ManagedTest[];
  selectedTestId: string;
  onSelectTest: (id: string) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

const SUBJECTS: SubjectType[] = [
  'physics',
  'chemistry',
  'mathematics',
  'biology',
  'english',
  'reasoning',
  'general-awareness',
];

export const QuestionsManager: React.FC<QuestionsManagerProps> = ({
  tests,
  selectedTestId,
  onSelectTest,
  onToast,
  onConfirm,
}) => {
  const [questions, setQuestions] = useState<ManagedQuestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ManagedQuestion | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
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

  const activeTestId = selectedTestId || tests[0]?.id || '';

  const loadQuestions = async (tId: string) => {
    if (!tId) {
      setQuestions([]);
      return;
    }
    setLoading(true);
    try {
      const list = await fetchQuestionsForTest(tId);
      setQuestions(list);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load questions.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTestId) {
      loadQuestions(activeTestId);
    }
  }, [activeTestId]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      questionNumber: questions.length + 1,
      questionText: '',
      questionType: 'single',
      optionA: '',
      optionB: '',
      optionC: '',
      optionD: '',
      correctAnswerText: 'a',
      numericalTolerance: 0.1,
      explanation: '',
      marks: 4,
      negativeMarks: 1,
      subject: 'physics',
      topic: '',
      difficulty: 'Moderate',
    });
    setShowModal(true);
  };

  const openEdit = (q: ManagedQuestion) => {
    setEditing(q);
    const findOpt = (id: string) => q.options?.find(o => o.id === id)?.text || '';
    setForm({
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
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTestId) return;
    setSaving(true);
    try {
      const options =
        form.questionType === 'numerical'
          ? []
          : [
              { id: 'a', text: form.optionA },
              { id: 'b', text: form.optionB },
              { id: 'c', text: form.optionC },
              { id: 'd', text: form.optionD },
            ].filter(o => o.text.trim().length > 0);

      await adminSaveQuestion(
        activeTestId,
        {
          questionNumber: Number(form.questionNumber),
          questionText: form.questionText,
          questionType: form.questionType,
          options,
          correctAnswerText: form.correctAnswerText,
          numericalTolerance: form.questionType === 'numerical' ? Number(form.numericalTolerance) : undefined,
          explanation: form.explanation,
          marks: Number(form.marks),
          negativeMarks: Number(form.negativeMarks),
          subject: form.subject,
          topic: form.topic || 'General',
          difficulty: form.difficulty,
        },
        editing?.id
      );
      onToast(editing ? `Updated question #${form.questionNumber}` : `Added question #${form.questionNumber}`);
      setShowModal(false);
      await loadQuestions(activeTestId);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save question.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (q: ManagedQuestion) => {
    onConfirm({
      title: 'Delete question',
      message: `Remove Question #${q.questionNumber} from this test?`,
      confirmLabel: 'Delete question',
      onConfirm: async () => {
        try {
          await adminDeleteQuestion(activeTestId, q.id);
          onToast(`Deleted Q${q.questionNumber}`);
          await loadQuestions(activeTestId);
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to delete question.', 'error');
        }
      },
    });
  };

  if (tests.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl py-16 px-6 text-center space-y-2">
        <ListChecks className="w-6 h-6 text-slate-400 mx-auto" />
        <p className="text-sm font-medium text-slate-800">Create a mock test first</p>
        <p className="text-xs text-slate-500">
          Questions are stored under each test document in Firestore. Head to Test Series to create or seed tests.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Test Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 max-w-lg">
          <label htmlFor="qb-test-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Active test
          </label>
          <select
            id="qb-test-select"
            value={activeTestId}
            onChange={e => onSelectTest(e.target.value)}
            className="flex-1 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
          >
            {tests.map(t => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.examId})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add question
        </button>
      </div>

      {/* Question List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-16 px-6 animate-pulse flex items-center gap-4">
                <div className="h-4 w-full max-w-xl bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : questions.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <ListChecks className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-800">No questions added to this test yet</p>
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Add first question
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {questions.map(q => (
              <div key={q.id} className="p-5 hover:bg-slate-50/60 transition-colors flex items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 font-mono tabular-nums">
                    <span className="font-semibold text-slate-900">Q{q.questionNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{q.subject}</span>
                    <span aria-hidden="true">·</span>
                    <span>{q.topic}</span>
                    <span aria-hidden="true">·</span>
                    <span>{q.questionType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{q.difficulty}</span>
                    <span aria-hidden="true">·</span>
                    <span>+{q.marks}/-{q.negativeMarks}</span>
                  </div>
                  <p className="text-sm text-slate-900 leading-relaxed">{q.questionText}</p>
                  {q.options && q.options.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-xs text-slate-600">
                      {q.options.map(o => (
                        <div key={o.id} className={q.correctAnswerText.split(',').includes(o.id) ? 'font-semibold text-emerald-700' : ''}>
                          ({o.id.toUpperCase()}) {o.text}
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="text-xs text-slate-500 pt-1">
                    Answer: <span className="font-mono font-semibold text-emerald-700">{q.correctAnswerText}</span>
                    {q.explanation ? ` · ${q.explanation}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(q)}
                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                    title="Edit question"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(q)}
                    className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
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

      {/* Add/Edit Question Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? `Edit Q${editing.questionNumber}` : 'Add question'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Number</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={form.questionNumber}
                    onChange={e => setForm({ ...form, questionNumber: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={form.questionType}
                    onChange={e => setForm({ ...form, questionType: e.target.value as QuestionType })}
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
                    value={form.marks}
                    onChange={e => setForm({ ...form, marks: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">- Marks</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={form.negativeMarks}
                    onChange={e => setForm({ ...form, negativeMarks: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                  <select
                    value={form.subject}
                    onChange={e => setForm({ ...form, subject: e.target.value as SubjectType })}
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
                    value={form.topic}
                    onChange={e => setForm({ ...form, topic: e.target.value })}
                    placeholder="e.g. Electrostatics"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Difficulty</label>
                  <select
                    value={form.difficulty}
                    onChange={e => setForm({ ...form, difficulty: e.target.value as ManagedQuestion['difficulty'] })}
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
                  value={form.questionText}
                  onChange={e => setForm({ ...form, questionText: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                />
              </div>

              {form.questionType !== 'numerical' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Option A"
                    value={form.optionA}
                    onChange={e => setForm({ ...form, optionA: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Option B"
                    value={form.optionB}
                    onChange={e => setForm({ ...form, optionB: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Option C"
                    value={form.optionC}
                    onChange={e => setForm({ ...form, optionC: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Option D"
                    value={form.optionD}
                    onChange={e => setForm({ ...form, optionD: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {form.questionType === 'numerical'
                      ? 'Correct numeric value'
                      : form.questionType === 'multiple'
                      ? 'Correct option IDs (e.g. a,c)'
                      : 'Correct option ID (a, b, c, d)'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={form.correctAnswerText}
                    onChange={e => setForm({ ...form, correctAnswerText: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                {form.questionType === 'numerical' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Tolerance (±)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      value={form.numericalTolerance}
                      onChange={e => setForm({ ...form, numericalTolerance: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Step-by-step explanation</label>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={form.explanation}
                  onChange={e => setForm({ ...form, explanation: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>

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
                  {saving ? 'Saving...' : editing ? 'Save question' : 'Add question'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
