import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EXAMS_LIST } from '../../data/mockData';
import { TestCard } from './HomeScreen';
import { ExamSelectionModal } from './ExamSelectionModal';
import {
  Search,
  FileText,
  GraduationCap,
  ChevronDown,
  X,
} from 'lucide-react';

export const TestsScreen: React.FC = () => {
  const {
    selectedExam,
    startTest,
    getFilteredTests,
    courses,
    tests,
  } = useApp();

  const [activeFilter, setActiveFilter] = useState<'All' | 'New' | 'Attempted' | 'Unattempted'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [showExamModal, setShowExamModal] = useState(false);

  const activeExam = EXAMS_LIST.find(e => e.id === selectedExam) || EXAMS_LIST[0];
  const examCourses = courses.filter(c => c.examId === selectedExam || selectedExam === 'other');
  const selectedCourse = examCourses.find(c => c.id === selectedCourseId) || null;
  const testsList = getFilteredTests(activeFilter);

  const filteredBySearch = testsList.filter(t => {
    const matchesCourse = !selectedCourseId || t.courseId === selectedCourseId;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      t.title.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      (t.subject && t.subject.toLowerCase().includes(q));
    return matchesCourse && matchesSearch;
  });

  const formatCourseType = (type: string) => {
    switch (type) {
      case 'test-series': return 'Test Series';
      case 'full-course': return 'Full Course';
      case 'crash-course': return 'Crash Course';
      case 'revision': return 'Revision Batch';
      default: return 'Course';
    }
  };

  return (
    <div className="flex-1 px-4 sm:px-6 lg:px-10 py-5 lg:py-8 space-y-6">
      {/* Header */}
      <header className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Test Series
          </h1>
          <p className="text-sm text-slate-500">
            Full-length and sectional mock exams for {activeExam.name}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowExamModal(true)}
          className="px-4 py-2 bg-white border border-slate-200/80 hover:border-slate-300 rounded-xl text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{activeExam.shortName}</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </button>
      </header>

      {/* Published Courses & Test Series (Read-only for students) */}
      {examCourses.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-slate-900 inline-flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-emerald-600" />
              Courses &amp; Test Series
            </h2>
            {selectedCourseId && (
              <button
                type="button"
                onClick={() => setSelectedCourseId(null)}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Show all tests
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {examCourses.map(course => {
              const linkedCount = tests.filter(t => t.courseId === course.id).length;
              const isSelected = selectedCourseId === course.id;
              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => setSelectedCourseId(isSelected ? null : course.id)}
                  className={`text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50/70 border-emerald-500'
                      : 'bg-white border-slate-200/80 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{formatCourseType(course.courseType)}</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {course.isFree ? 'Free' : `₹${course.price}`}
                    </span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-slate-900 mt-1.5 line-clamp-2">
                    {course.title}
                  </h3>
                  <p className="text-xs text-slate-500 mt-2 tabular-nums">
                    {linkedCount} {linkedCount === 1 ? 'test' : 'tests'}
                    {course.durationLabel ? ` · ${course.durationLabel}` : ''}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Search + Segmented Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={`Search ${activeExam.shortName} tests...`}
            className="w-full pl-10 pr-14 py-2.5 text-sm bg-white border border-slate-200/80 rounded-xl focus:border-emerald-500 text-slate-900 placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/60 rounded-xl shrink-0">
          {(['All', 'New', 'Attempted', 'Unattempted'] as const).map(filter => {
            const isActive = activeFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setActiveFilter(filter)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {filter}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Header & List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums truncate">
            {selectedCourse ? `${selectedCourse.title} · ` : ''}
            {filteredBySearch.length} {filteredBySearch.length === 1 ? 'test' : 'tests'}
          </span>
          <span className="font-medium text-slate-700 shrink-0">{activeExam.shortName}</span>
        </div>

        {filteredBySearch.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-3">
            <FileText className="w-8 h-8 text-slate-300 mx-auto" />
            <h3 className="font-display text-base font-bold text-slate-900">No tests found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
              {selectedCourse
                ? `No tests are linked to "${selectedCourse.title}" under the "${activeFilter}" filter yet.`
                : `No test matches "${activeFilter}". Try adjusting your filter or search query.`}
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveFilter('All');
                setSearchQuery('');
                setSelectedCourseId(null);
              }}
              className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {filteredBySearch.map(test => (
              <TestCard key={test.id} test={test} onStart={() => startTest(test.id)} />
            ))}
          </div>
        )}
      </section>

      {showExamModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl max-h-[85vh] flex flex-col">
            <ExamSelectionModal onClose={() => setShowExamModal(false)} />
          </div>
        </div>
      )}
    </div>
  );
};
