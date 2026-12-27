import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EXAMS_LIST } from '../../data/mockData';
import { SubjectType } from '../../types';
import {
  BookOpen,
  Play,
  Atom,
  FlaskConical,
  Calculator,
  Dna,
  Languages,
  BrainCircuit,
  Search,
} from 'lucide-react';

export const PracticeScreen: React.FC = () => {
  const { selectedExam, startPracticeTopic, topics } = useApp();

  const currentExam = EXAMS_LIST.find(e => e.id === selectedExam) || EXAMS_LIST[0];
  const availableSubjects = currentExam.subjects;

  const [activeSubject, setActiveSubject] = useState<SubjectType>(availableSubjects[0] || 'physics');
  const [searchQuery, setSearchQuery] = useState('');

  const topicsForSubject = topics.filter(t => {
    const matchesSubject = t.subject === activeSubject;
    const matchesSearch = t.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSubject && matchesSearch;
  });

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
      <header className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Practice Vault
        </h1>
        <p className="text-sm text-slate-500">
          Topic-wise question banks with instant step-by-step explanations
        </p>
      </header>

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
    </div>
  );
};
