import React, { useMemo } from 'react';
import {
  AdminTab,
  Announcement,
  AuditLog,
  EnrollmentOrder,
  ExamType,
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
  Radio,
  Receipt,
  Users,
} from 'lucide-react';

interface AdminOverviewProps {
  users: User[];
  coursesCount: number;
  liveNowCount: number;
  orders: EnrollmentOrder[];
  tests: ManagedTest[];
  topics: ManagedTopic[];
  schedules: ManagedExamSchedule[];
  announcements: Announcement[];
  auditLogs: AuditLog[];
  loading: boolean;
  seedingKey: string | null;
  allowedTabs?: AdminTab[];
  allowedExamIds?: ExamType[];
  roleLabel?: string;
  scopeSummary?: string;
  onNavigate: (tab: string) => void;
  onSeedTests: () => void;
  onSeedTopics: () => void;
  onSeedSchedules: () => void;
  onOpenNewTest: () => void;
  onOpenNewAnnouncement: () => void;
  onOpenCourses: () => void;
  onOpenPdf: () => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  users,
  coursesCount,
  liveNowCount,
  orders,
  tests,
  topics,
  schedules,
  announcements,
  auditLogs,
  loading,
  seedingKey,
  allowedTabs,
  allowedExamIds,
  roleLabel,
  scopeSummary,
  onNavigate,
  onSeedTests,
  onSeedTopics,
  onSeedSchedules,
  onOpenNewTest,
  onOpenNewAnnouncement,
  onOpenCourses,
  onOpenPdf,
}) => {
  const canOpen = (tab: AdminTab) => !allowedTabs || allowedTabs.includes(tab);
  const publishedTestsCount = tests.filter(t => t.isPublished).length;
  const activeAlertsCount = announcements.filter(a => a.isActive).length;

  const orderStats = useMemo(() => {
    const active = orders.filter(o => o.status === 'active');
    const revenue = active.reduce((sum, o) => sum + (o.pricePaid || 0), 0);
    return { activeCount: active.length, revenue };
  }, [orders]);

  const avgAccuracy =
    users.length > 0
      ? Math.round(users.reduce((acc, u) => acc + (u.accuracy || 0), 0) / users.length)
      : 0;

  const scopedExamsList =
    allowedExamIds && allowedExamIds.length > 0
      ? EXAMS_LIST.filter(ex => allowedExamIds.includes(ex.id))
      : EXAMS_LIST;

  const examCounts = scopedExamsList.map(exam => ({
    id: exam.id,
    label: exam.shortName,
    count: users.filter(u => u.selectedExam === exam.id).length,
    testsCount: tests.filter(t => t.examId === exam.id).length,
  }));
  const maxExamCount = Math.max(1, ...examCounts.map(e => e.count));

  const needsSeed =
    (!allowedExamIds || allowedExamIds.length === 0) &&
    canOpen('tests') &&
    canOpen('topics') &&
    canOpen('schedules') &&
    (tests.length === 0 || topics.length === 0 || schedules.length === 0);

  if (loading && users.length === 0 && tests.length === 0) {
    return (
      <div className="space-y-6">
        <div className="h-24 bg-white border border-slate-200 rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="bg-white border border-slate-200 rounded-2xl p-5 h-28 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl h-72 animate-pulse" />
          <div className="bg-white border border-slate-200 rounded-2xl h-72 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Modern Welcome Command Strip */}
      <div className="bg-[#0F172A] text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold tracking-tight">
            {roleLabel ? `${roleLabel} Workspace` : 'Command Center'}
          </h2>
          <p className="text-sm text-slate-300 max-w-xl">
            {scopeSummary || 'Manage live classes, batch pricing, student enrollments, mock tests, and broadcasts from one workspace.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {canOpen('live_classes') && (
            <button
              type="button"
              onClick={() => onNavigate('live_classes')}
              className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Radio className="w-3.5 h-3.5" />
              {liveNowCount > 0 ? `Live Classes (${liveNowCount})` : 'Host Live Class'}
            </button>
          )}
          {canOpen('courses') && (
            <button
              type="button"
              onClick={onOpenCourses}
              className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors border border-white/15"
            >
              <Plus className="w-3.5 h-3.5" />
              Open Batches
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('students')}
          className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl p-5 text-left transition-colors cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">Registered students</span>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">{users.length}</span>
            <span className="text-xs text-slate-500 tabular-nums">Avg {avgAccuracy}% acc</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl p-5 text-left transition-colors cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">Revenue &amp; orders</span>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              ₹{orderStats.revenue.toLocaleString('en-IN')}
            </span>
            <span className="text-xs text-emerald-700 font-medium tabular-nums">
              {orderStats.activeCount} active
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('courses')}
          className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl p-5 text-left transition-colors cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">Batches &amp; live</span>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">{coursesCount}</span>
            <span className="text-xs text-slate-600 tabular-nums">
              {liveNowCount > 0 ? `${liveNowCount} live now` : `${activeAlertsCount} notices`}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tests')}
          className="bg-white border border-slate-200/80 hover:border-slate-300 rounded-2xl p-5 text-left transition-colors cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500">Mock tests &amp; topics</span>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">{tests.length}</span>
            <span className="text-xs text-emerald-700 font-medium tabular-nums">
              {publishedTestsCount} live · {topics.length} topics
            </span>
          </div>
        </button>
      </div>

      {/* Starter Seed Helper (Only when collections are empty) */}
      {needsSeed && (
        <section className="bg-white border border-slate-200/80 rounded-2xl p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">Populate starter catalog</h2>
              <p className="text-sm text-slate-600 max-w-2xl">
                Copy starter mock tests, practice topics, and exam schedules into Firestore so you can edit and publish them live.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {tests.length === 0 && (
                <button
                  type="button"
                  onClick={onSeedTests}
                  disabled={seedingKey !== null}
                  className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  {seedingKey === 'tests' ? 'Seeding...' : 'Seed 6 tests'}
                </button>
              )}
              {topics.length === 0 && (
                <button
                  type="button"
                  onClick={onSeedTopics}
                  disabled={seedingKey !== null}
                  className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  {seedingKey === 'topics' ? 'Seeding...' : 'Seed 10 topics'}
                </button>
              )}
              {schedules.length === 0 && (
                <button
                  type="button"
                  onClick={onSeedSchedules}
                  disabled={seedingKey !== null}
                  className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  {seedingKey === 'schedules' ? 'Seeding...' : 'Seed exam dates'}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Main Split: Exam Breakdown & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <section className="lg:col-span-2 bg-white border border-slate-200/80 rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-bold text-slate-900">Target exam breakdown</h2>
              <p className="text-xs text-slate-500 mt-0.5">Student base and mock test coverage across exams</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('schedules')}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              Manage dates
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {examCounts.map(item => {
              const widthPct = users.length > 0 ? Math.max(4, Math.round((item.count / maxExamCount) * 100)) : 0;
              return (
                <div key={item.id} className="py-3.5 flex items-center gap-4">
                  <div className="w-28 text-sm font-semibold text-slate-800 truncate shrink-0">
                    {item.label}
                  </div>
                  <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-900 rounded-full transition-all duration-300"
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

        <section className="bg-white border border-slate-200/80 rounded-2xl p-6 flex flex-col">
          <h2 className="text-base font-bold text-slate-900">Quick actions</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Common admin workflows</p>

          <div className="divide-y divide-slate-100 flex-1">
            {[
              { tab: 'live_classes' as AdminTab, label: 'Live Classes Studio', sub: 'Go live, polls & doubt desk', icon: Radio, onClick: () => onNavigate('live_classes') },
              { tab: 'orders' as AdminTab, label: 'Orders & Revenue', sub: 'Verify payments & grant access', icon: Receipt, onClick: () => onNavigate('orders') },
              { tab: 'courses' as AdminTab, label: 'Manage Batches & Pricing', sub: 'MRP, discounts & coupon codes', icon: GraduationCap, onClick: onOpenCourses },
              { tab: 'pdf_import' as AdminTab, label: 'Import PDF to Test', sub: 'Extract MCQs from question PDF', icon: FileUp, onClick: onOpenPdf },
              { tab: 'tests' as AdminTab, label: 'Create Mock Test', sub: 'Full or chapter CBT test', icon: FileText, onClick: onOpenNewTest },
              { tab: 'announcements' as AdminTab, label: 'Post Notice / Alert', sub: 'Broadcast to student Home', icon: Megaphone, onClick: onOpenNewAnnouncement },
              { tab: 'students' as AdminTab, label: 'Inspect Students', sub: 'Profiles, XP & attempt logs', icon: Users, onClick: () => onNavigate('students') },
            ].filter(action => canOpen(action.tab)).map(action => {
              const Icon = action.icon;
              return (
                <button
                  key={action.label}
                  type="button"
                  onClick={action.onClick}
                  className="w-full py-3 flex items-center justify-between text-left hover:bg-slate-50 -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 text-slate-700 shrink-0" />
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-slate-900 block truncate">{action.label}</span>
                      <span className="text-[11px] text-slate-500 block truncate">{action.sub}</span>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Recent Enrollments & Activity Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent enrollments</h2>
              <p className="text-[11px] text-slate-500">Latest batch purchases &amp; joins</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
            >
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {orders.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-slate-500">
              No enrollments recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {orders.slice(0, 5).map(o => (
                <div key={o.id} className="px-6 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">{o.studentName}</div>
                    <div className="text-[11px] text-slate-500 truncate">{o.courseTitle}</div>
                  </div>
                  <div className="text-right font-mono text-xs font-semibold tabular-nums shrink-0">
                    {o.pricePaid === 0 ? (
                      <span className="text-emerald-700">Free</span>
                    ) : (
                      <span className="text-slate-900">₹{o.pricePaid.toLocaleString('en-IN')}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent activity</h2>
              <p className="text-[11px] text-slate-500">Latest administrator changes</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('access')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
            >
              View logs
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {auditLogs.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <Database className="w-5 h-5 text-slate-400" />
              <span>No admin actions recorded yet.</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {auditLogs.slice(0, 5).map(log => (
                <div key={log.id} className="px-6 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">{log.summary}</div>
                    <div className="text-[11px] text-slate-500 truncate">{log.actorEmail}</div>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                    {log.createdAt ? new Date(log.createdAt).toLocaleDateString() : 'Now'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
