import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EXAMS_LIST } from '../../data/mockData';
import { PyqQuestion, SubjectType } from '../../types';
import { QuestionPdfModal } from '../common/QuestionPdfModal';
import { QuestionPdfOptions } from '../../utils/questionPdfGenerator';
import {
  Archive,
  Atom,
  BookOpen,
  BrainCircuit,
  Calculator,
  Dna,
  FileText,
  FlaskConical,
  Languages,
  Play,
  Search,
} from 'lucide-react';

export const PracticeScreen: React.FC = () => {
  const {
    selectedExam,
    startPracticeTopic,
    topics,
    pyqs,
    testSubjects,
    practicePyqFilter,
    setPracticePyqFilter,
    startPyqPracticeSession,
  } = useApp();

  const currentExam = EXAMS_LIST.find(e => e.id === selectedExam) || EXAMS_LIST[0];
  const availableSubjects = currentExam.subjects;

  const [mode, setMode] = useState<'topics' | 'pyq'>('topics');
  const [activeSubject, setActiveSubject] = useState<SubjectType>(availableSubjects[0] || 'physics');
  const [searchQuery, setSearchQuery] = useState('');

  // PYQ / DPP Archive filters
  const [pyqKind, setPyqKind] = useState<'all' | 'pyq' | 'dpp'>('all');
  const [pyqSubject, setPyqSubject] = useState<string>('all');
  const [pyqChapter, setPyqChapter] = useState<string>('all');
  const [pyqYear, setPyqYear] = useState<string>('all');
  const [pdfPayload, setPdfPayload] = useState<QuestionPdfOptions | null>(null);

  useEffect(() => {
    if (!practicePyqFilter) return;
    if (practicePyqFilter.mode) {
      setMode(practicePyqFilter.mode);
    }
    if (practicePyqFilter.subject) {
      setPyqSubject(practicePyqFilter.subject);
    } else if (practicePyqFilter.mode === 'pyq') {
      setPyqSubject('all');
    }
    if (practicePyqFilter.chapter) {
      setPyqChapter(practicePyqFilter.chapter);
    } else {
      setPyqChapter('all');
    }
    if (practicePyqFilter.year) {
      setPyqYear(String(practicePyqFilter.year));
    } else {
      setPyqYear('all');
    }
    setPracticePyqFilter(null);
  }, [practicePyqFilter, setPracticePyqFilter]);

  const topicsForSubject = topics.filter(t => {
    const matchesSubject = t.subject === activeSubject;
    const matchesSearch = t.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSubject && matchesSearch;
  });

  const examPyqs = useMemo(
    () => pyqs.filter(q => q.isActive && q.examId === selectedExam),
    [pyqs, selectedExam]
  );

  const pyqSubjectOptions = useMemo(() => {
    const set = new Set<string>();
    testSubjects
      .filter(s => s.isActive && (s.examId === 'all' || s.examId === selectedExam))
      .forEach(s => set.add(s.name.trim()));
    examPyqs.forEach(q => {
      if (q.subject.trim()) set.add(q.subject.trim());
    });
    return Array.from(set);
  }, [testSubjects, examPyqs, selectedExam]);

  const pyqChapterOptions = useMemo(() => {
    const set = new Set<string>();
    examPyqs
      .filter(q => pyqSubject === 'all' || q.subject.trim().toLowerCase() === pyqSubject.toLowerCase())
      .forEach(q => {
        if (q.chapter.trim()) set.add(q.chapter.trim());
      });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [examPyqs, pyqSubject]);

  const pyqYearOptions = useMemo(() => {
    const set = new Set<number>();
    examPyqs
      .filter(
        q =>
          (pyqSubject === 'all' || q.subject.trim().toLowerCase() === pyqSubject.toLowerCase()) &&
          (pyqChapter === 'all' || q.chapter.trim().toLowerCase() === pyqChapter.toLowerCase())
      )
      .forEach(q => set.add(q.year));
    return Array.from(set).sort((a, b) => b - a);
  }, [examPyqs, pyqSubject, pyqChapter]);

  const filteredPyqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return examPyqs.filter(item => {
      const itemKind = item.setKind === 'dpp' ? 'dpp' : 'pyq';
      const matchKind = pyqKind === 'all' || itemKind === pyqKind;
      const matchSub = pyqSubject === 'all' || item.subject.trim().toLowerCase() === pyqSubject.toLowerCase();
      const matchCh = pyqChapter === 'all' || item.chapter.trim().toLowerCase() === pyqChapter.toLowerCase();
      const matchYear = pyqYear === 'all' || String(item.year) === pyqYear;
      const matchSearch =
        !q ||
        item.chapter.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.questionText.toLowerCase().includes(q) ||
        (item.questionCode || '').toLowerCase().includes(q) ||
        String(item.year).includes(q);
      return matchKind && matchSub && matchCh && matchYear && matchSearch;
    });
  }, [examPyqs, pyqKind, pyqSubject, pyqChapter, pyqYear, searchQuery]);

  const pyqGroups = useMemo(() => {
    const map = new Map<
      string,
      { key: string; setKind: 'pyq' | 'dpp'; subject: string; chapter: string; year: number; questions: PyqQuestion[] }
    >();
    filteredPyqs.forEach(item => {
      const kind: 'pyq' | 'dpp' = item.setKind === 'dpp' ? 'dpp' : 'pyq';
      const key = `${kind}__${item.subject.trim().toLowerCase()}__${item.chapter.trim().toLowerCase()}__${item.year}`;
      const existing = map.get(key);
      if (existing) {
        existing.questions.push(item);
      } else {
        map.set(key, {
          key,
          setKind: kind,
          subject: item.subject.trim(),
          chapter: item.chapter.trim(),
          year: item.year,
          questions: [item],
        });
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => b.year - a.year || a.subject.localeCompare(b.subject) || a.chapter.localeCompare(b.chapter)
    );
  }, [filteredPyqs]);

  const getSubjectIcon = (sub: SubjectType) => {
    switch (sub) {
      case 'physics': return Atom;
      case 'chemistry': return FlaskConical;
      case 'mathematics': return Calculator;
      case 'biology': return Dna;
      case 'english': return Languages;
      case 'reasoning': return BrainCircuit;
      default: return BookOpen;
    }
  };

  return (
    <div className="flex-1 px-4 sm:px-6 lg:px-10 py-5 lg:py-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Practice Vault
          </h1>
          <p className="text-sm text-slate-500">
            Topic-wise question banks &amp; {currentExam.shortName} previous year questions with explanations
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex p-1 bg-slate-200/70 rounded-xl self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setMode('topics')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
              mode === 'topics' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Chapter Topics
          </button>
          <button
            type="button"
            onClick={() => setMode('pyq')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 tabular-nums ${
              mode === 'pyq' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            PYQ &amp; DPP ({examPyqs.length})
          </button>
        </div>
      </header>

      {mode === 'topics' ? (
        <>
          {/* Subject Switcher + Search */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              {availableSubjects.map(sub => {
                const Icon = getSubjectIcon(sub);
                const isActive = activeSubject === sub;
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setActiveSubject(sub)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold capitalize whitespace-nowrap transition-colors shrink-0 cursor-pointer border ${
                      isActive
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200/80 text-slate-600 hover:text-slate-900 hover:border-slate-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{sub}</span>
                  </button>
                );
              })}
            </div>

            <div className="relative md:w-72 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={`Search ${activeSubject} chapters...`}
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200/80 rounded-xl focus:border-emerald-500 text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Chapters List */}
          <section className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold text-slate-700 capitalize">{activeSubject} chapters</span>
              <span className="tabular-nums">{topicsForSubject.length} available</span>
            </div>

            {topicsForSubject.length === 0 ? (
              <div className="bg-white rounded-2xl p-10 border border-dashed border-slate-300 text-center space-y-2">
                <BookOpen className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-700">
                  {topics.length === 0 ? 'No practice chapters added yet' : 'No matching chapters'}
                </p>
                <p className="text-xs text-slate-500">
                  {topics.length === 0
                    ? 'Add chapters in your Course or from the Admin Panel to start practicing.'
                    : 'Try clearing your search term or switching subjects.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {topicsForSubject.map(topic => {
                  const mastery = topic.masteryPercentage ?? 0;
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => startPracticeTopic(topic)}
                      className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl p-5 text-left transition-colors cursor-pointer flex items-center justify-between gap-4 group"
                    >
                      <div className="flex-1 min-w-0 space-y-2">
                        <h3 className="font-display text-base font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors truncate">
                          {topic.name}
                        </h3>

                        <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                          <span>{topic.questionCount} questions</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-emerald-700">{mastery}% mastery</span>
                        </div>

                        <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                            style={{ width: `${mastery}%` }}
                          />
                        </div>
                      </div>

                      <div className="w-10 h-10 rounded-xl bg-slate-100 group-hover:bg-emerald-600 group-hover:text-white text-slate-600 flex items-center justify-center shrink-0 transition-colors">
                        <Play className="w-4 h-4 fill-current" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : (
        /* PYQ & DPP Archive Mode: Quiz Mode + Auto-Generated Watermarked PDF Practice Mode */
        <div className="space-y-4">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3.5">
            {/* Kind Filter: All / PYQ / DPP */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                {([
                  { id: 'all', label: 'All Sets' },
                  { id: 'pyq', label: 'PYQ Sets' },
                  { id: 'dpp', label: 'DPP Sets' },
                ] as const).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPyqKind(tab.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      pyqKind === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-500">
                Choose <strong className="text-slate-700">Quiz Mode</strong> (interactive) or{' '}
                <strong className="text-emerald-700">Practice Mode</strong> (auto PDF with answers)
              </span>
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Subject Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                <button
                  type="button"
                  onClick={() => {
                    setPyqSubject('all');
                    setPyqChapter('all');
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border cursor-pointer shrink-0 ${
                    pyqSubject === 'all'
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  All Subjects
                </button>
                {pyqSubjectOptions.map(subj => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => {
                      setPyqSubject(subj);
                      setPyqChapter('all');
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border cursor-pointer shrink-0 ${
                      pyqSubject.toLowerCase() === subj.toLowerCase()
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {subj}
                  </button>
                ))}
              </div>

              <div className="relative md:w-64 shrink-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search PYQ chapter or keyword..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 text-slate-900"
                />
              </div>
            </div>

            {/* Chapter Chips */}
            {pyqChapterOptions.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <span className="text-[11px] font-semibold text-slate-500 pr-1 shrink-0">Chapter:</span>
                <button
                  type="button"
                  onClick={() => setPyqChapter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap border cursor-pointer shrink-0 ${
                    pyqChapter === 'all'
                      ? 'bg-slate-800 border-slate-800 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  All
                </button>
                {pyqChapterOptions.map(ch => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setPyqChapter(ch)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap border cursor-pointer shrink-0 ${
                      pyqChapter.toLowerCase() === ch.toLowerCase()
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            )}

            {/* Year Pills */}
            {pyqYearOptions.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <span className="text-[11px] font-semibold text-slate-500 pr-1 shrink-0">Year:</span>
                <button
                  type="button"
                  onClick={() => setPyqYear('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold font-mono whitespace-nowrap border cursor-pointer shrink-0 ${
                    pyqYear === 'all'
                      ? 'bg-slate-800 border-slate-800 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  All Years
                </button>
                {pyqYearOptions.map(yr => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setPyqYear(String(yr))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold font-mono whitespace-nowrap border cursor-pointer shrink-0 ${
                      pyqYear === String(yr)
                        ? 'bg-amber-500 border-amber-500 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            )}
          </div>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span className="tabular-nums">
                {filteredPyqs.length} {filteredPyqs.length === 1 ? 'question' : 'questions'} across{' '}
                {pyqGroups.length} {pyqGroups.length === 1 ? 'set' : 'sets'}
              </span>
              {filteredPyqs.length > 0 && pyqGroups.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      startPyqPracticeSession({
                        title: `${currentExam.shortName} ${pyqKind === 'dpp' ? 'DPP' : pyqKind === 'pyq' ? 'PYQ' : 'PYQ & DPP'} Quiz`,
                        subject: pyqSubject === 'all' ? 'Mixed Subjects' : pyqSubject,
                        chapter: pyqChapter === 'all' ? undefined : pyqChapter,
                        year: pyqYear === 'all' ? undefined : Number(pyqYear),
                        questions: filteredPyqs,
                      })
                    }
                    className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    Quiz Mode ({filteredPyqs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPdfPayload({
                        title: `${currentExam.shortName} ${pyqKind === 'dpp' ? 'DPP' : pyqKind === 'pyq' ? 'PYQ' : 'PYQ & DPP'} Practice`,
                        examShortName: currentExam.shortName,
                        subject: pyqSubject === 'all' ? 'Mixed Subjects' : pyqSubject,
                        chapter: pyqChapter === 'all' ? undefined : pyqChapter,
                        year: pyqYear === 'all' ? undefined : Number(pyqYear),
                        setKind: pyqKind === 'all' ? 'mixed' : pyqKind,
                        questions: filteredPyqs,
                      })
                    }
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3 h-3" />
                    Practice Mode PDF ({filteredPyqs.length})
                  </button>
                </div>
              )}
            </div>

            {pyqGroups.length === 0 ? (
              <div className="bg-white rounded-2xl p-10 border border-dashed border-slate-300 text-center space-y-2">
                <Archive className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-700">
                  {examPyqs.length === 0
                    ? `No ${currentExam.shortName} PYQs uploaded yet`
                    : 'No PYQs match your selected filters'}
                </p>
                <p className="text-xs text-slate-500">
                  {examPyqs.length === 0
                    ? 'Previous year questions uploaded from the Admin Panel (PYQ Bank) will appear here.'
                    : 'Try resetting Subject, Chapter, Year, or Search filters.'}
                </p>
                {examPyqs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPyqSubject('all');
                      setPyqChapter('all');
                      setPyqYear('all');
                      setSearchQuery('');
                    }}
                    className="mt-1 px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {pyqGroups.map(group => {
                  const isDpp = group.setKind === 'dpp';
                  return (
                    <div
                      key={group.key}
                      className="bg-white border border-slate-200/80 hover:border-indigo-300 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                          <span
                            className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                              isDpp
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {isDpp ? 'DPP' : 'PYQ'}
                          </span>
                          <span className="text-indigo-700">{group.subject}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-amber-700">{group.year}</span>
                        </div>
                        <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                          {group.chapter}
                        </h3>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {group.questions.length} {group.questions.length === 1 ? 'question' : 'questions'} · Unique IDs + Video &amp; Text Solutions
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            startPyqPracticeSession({
                              title: `${group.subject} · ${group.chapter}`,
                              subject: group.subject,
                              chapter: group.chapter,
                              year: group.year,
                              questions: group.questions,
                            })
                          }
                          className="px-3 py-2.5 bg-slate-900 hover:bg-indigo-600 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          Quiz Mode
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPdfPayload({
                              title: `${group.subject} · ${group.chapter} (${isDpp ? 'DPP' : 'PYQ'})`,
                              examShortName: currentExam.shortName,
                              subject: group.subject,
                              chapter: group.chapter,
                              year: group.year,
                              setKind: group.setKind,
                              questions: group.questions,
                            })
                          }
                          className="px-3 py-2.5 bg-emerald-50 hover:bg-emerald-600 text-emerald-800 hover:text-white border border-emerald-200 hover:border-emerald-600 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Practice Mode
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      <QuestionPdfModal payload={pdfPayload} onClose={() => setPdfPayload(null)} />
    </div>
  );
};
