import React from 'react';
import {
  Announcement,
  AuditLog,
  ManagedExamSchedule,
  ManagedTest,
  ManagedTopic,
  User,
} from '../../types';
import { EXAMS_LIST } from '../../data/mockData';
import {
  ArrowRight,
  Database,
  FileText,
  FileUp,
  GraduationCap,
  Megaphone,
  Plus,
  Users,
} from 'lucide-react';

interface AdminOverviewProps {
  users: User[];
  coursesCount?: number;
  tests: ManagedTest[];
  topics: ManagedTopic[];
  schedules: ManagedExamSchedule[];
  announcements: Announcement[];
  auditLogs: AuditLog[];
  loading: boolean;
  seedingKey: string | null;
  onNavigate: (tab: string) => void;
  onSeedTests: () => void;
  onSeedTopics: () => void;
  onSeedSchedules: () => void;
  onOpenNewTest: () => void;
  onOpenNewAnnouncement: () => void;
  onOpenCourses?: () => void;
  onOpenPdf?: () => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  users,
  coursesCount = 0,
  tests,
  topics,
  schedules,
  announcements,
  auditLogs,
  loading,
  seedingKey,
  onNavigate,
  onSeedTests,
  onSeedTopics,
  onSeedSchedules,
  onOpenNewTest,
  onOpenNewAnnouncement,
  onOpenCourses,
  onOpenPdf,
}) => {
  const publishedTestsCount = tests.filter(t => t.isPublished).length;
  const activeTopicsCount = topics.filter(t => t.isActive).length;
  const activeAlertsCount = announcements.filter(a => a.isActive).length;

  const avgAccuracy =
    users.length > 0
      ? Math.round(users.reduce((acc, u) => acc + (u.accuracy || 0), 0) / users.length)
      : 0;

  const examCounts = EXAMS_LIST.map(exam => ({
    id: exam.id,
    label: exam.shortName,
    count: users.filter(u => u.selectedExam === exam.id).length,
    testsCount: tests.filter(t => t.examId === exam.id).length,
  }));
  const maxExamCount = Math.max(1, ...examCounts.map(e => e.count));

  const needsSeed = tests.length === 0 || topics.length === 0 || schedules.length === 0;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 h-28 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl h-72 animate-pulse" />
          <div className="bg-white border border-slate-200 rounded-xl h-72 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* KPI Strip (Full-width 4-column row) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('students')}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 text-left transition-colors cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">Registered students</span>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{users.length}</span>
            <span className="text-xs text-slate-500 tabular-nums">Avg accuracy {avgAccuracy}%</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tests')}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 text-left transition-colors cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">Mock tests &amp; courses</span>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{tests.length}</span>
            <span className="text-xs text-emerald-700 tabular-nums">
              {publishedTestsCount} live · {coursesCount} courses
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('topics')}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 text-left transition-colors cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">Practice topics</span>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{topics.length}</span>
            <span className="text-xs text-slate-500 tabular-nums">{activeTopicsCount} active</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('announcements')}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 text-left transition-colors cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">Broadcast notices</span>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{activeAlertsCount}</span>
            <span className="text-xs text-slate-500 tabular-nums">{announcements.length} total</span>
          </div>
        </button>
      </div>

      {/* Starter Seed Helper (Only shown when collections are empty) */}
      {needsSeed && (
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">Populate starter catalog</h2>
              <p className="text-sm text-slate-600 max-w-2xl">
                Copy PrepVault&apos;s starter mock tests, practice topics, and official exam schedules into Firestore so you can edit and publish them live to students.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {tests.length === 0 && (
                <button
                  type="button"
                  onClick={onSeedTests}
                  disabled={seedingKey !== null}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  {seedingKey === 'tests' ? 'Seeding tests...' : 'Seed 6 tests'}
                </button>
              )}
              {topics.length === 0 && (
                <button
                  type="button"
                  onClick={onSeedTopics}
                  disabled={seedingKey !== null}
                  className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  {seedingKey === 'topics' ? 'Seeding topics...' : 'Seed 10 topics'}
                </button>
              )}
              {schedules.length === 0 && (
                <button
                  type="button"
                  onClick={onSeedSchedules}
                  disabled={seedingKey !== null}
                  className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  {seedingKey === 'schedules' ? 'Seeding dates...' : 'Seed exam dates'}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Main Split: Exam Distribution & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Left: Exam Distribution Table/Bars */}
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Target exam breakdown</h2>
              <p className="text-xs text-slate-500 mt-0.5">Student enrollment and cloud mock test coverage per exam</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('schedules')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              Manage dates
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {examCounts.map(item => {
              const widthPct = users.length > 0 ? Math.max(4, Math.round((item.count / maxExamCount) * 100)) : 0;
              return (
                <div key={item.id} className="py-3 flex items-center gap-4">
                  <div className="w-28 text-sm font-medium text-slate-800 truncate shrink-0">
                    {item.label}
                  </div>
                  <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <div className="w-40 text-right text-xs text-slate-600 tabular-nums shrink-0">
                    <span className="font-semibold text-slate-900">{item.count}</span> students · {item.testsCount} tests
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Quick Actions */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <h2 className="text-base font-semibold text-slate-900">Quick actions</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">Common administration tasks</p>

          <div className="divide-y divide-slate-100 flex-1">
            {onOpenPdf && (
              <button
                type="button"
                onClick={onOpenPdf}
                className="w-full py-3.5 flex items-center justify-between text-left hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <FileUp className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <span className="text-sm font-medium text-slate-900 block">Import PDF to test</span>
                    <span className="text-xs text-slate-500">Convert question paper PDF</span>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            )}

            {onOpenCourses && (
              <button
                type="button"
                onClick={onOpenCourses}
                className="w-full py-3.5 flex items-center justify-between text-left hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <GraduationCap className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <span className="text-sm font-medium text-slate-900 block">Create course / series</span>
                    <span className="text-xs text-slate-500">Group mock tests &amp; pricing</span>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenNewTest}
              className="w-full py-3.5 flex items-center justify-between text-left hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Plus className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <span className="text-sm font-medium text-slate-900 block">Create mock test</span>
                  <span className="text-xs text-slate-500">Add a full or chapter test</span>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onOpenNewAnnouncement}
              className="w-full py-3.5 flex items-center justify-between text-left hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Megaphone className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <span className="text-sm font-medium text-slate-900 block">Post announcement</span>
                  <span className="text-xs text-slate-500">Show banner on student Home</span>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('questions')}
              className="w-full py-3.5 flex items-center justify-between text-left hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <span className="text-sm font-medium text-slate-900 block">Edit question bank</span>
                  <span className="text-xs text-slate-500">Add MCQs & numerical items</span>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="w-full py-3.5 flex items-center justify-between text-left hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Users className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <span className="text-sm font-medium text-slate-900 block">Inspect students</span>
                  <span className="text-xs text-slate-500">Profiles, XP & attempt logs</span>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          </div>
        </section>
      </div>

      {/* Recent Admin Audit Log */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent activity</h2>
            <p className="text-xs text-slate-500 mt-0.5">Latest recorded administrator changes</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('access')}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            View all logs
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {auditLogs.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <Database className="w-5 h-5 text-slate-400" />
            <span>No admin actions recorded yet. Changes you save will appear here automatically.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-6">Action</th>
                  <th className="py-2.5 px-4">Summary</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-6 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.slice(0, 6).map(log => (
                  <tr key={log.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-2.5 px-6 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 max-w-md truncate">{log.summary}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">{log.actorEmail}</td>
                    <td className="py-2.5 px-6 text-right text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString() : 'Just now'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
