import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { WeeklyTask } from '../../types';
import {
  Bell,
  BellOff,
  Calendar,
  Check,
  Clock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getNext7Days(): { dateStr: string; dayShort: string; dayNum: string; isToday: boolean }[] {
  const result = [];
  const now = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    result.push({
      dateStr: toDateStr(d),
      dayShort: i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' }),
      dayNum: String(d.getDate()),
      isToday: i === 0,
    });
  }
  return result;
}

export const WeeklyGoalsPlanner: React.FC = () => {
  const { weeklyTasks, addWeeklyTask, toggleWeeklyTask, deleteWeeklyTask, markWeeklyTaskReminded } = useApp();
  const days = useMemo(() => getNext7Days(), []);
  const [selectedDate, setSelectedDate] = useState(days[0].dateStr);
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [reminderTime, setReminderTime] = useState('');
  const [activeAlert, setActiveAlert] = useState<WeeklyTask | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  // Live 30s reminder checker for today's uncompleted tasks
  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();
      const todayStr = toDateStr(now);
      const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      const due = weeklyTasks.find(
        t =>
          !t.isCompleted &&
          !t.reminded &&
          t.dateStr === todayStr &&
          Boolean(t.reminderTime) &&
          (t.reminderTime as string) <= currentHHMM
      );

      if (due) {
        setActiveAlert(due);
        markWeeklyTaskReminded(due.id);
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification('PrepVault Goal Reminder', {
              body: due.title,
            });
          } catch {
            // Ignore browser notification restrictions inside iframes
          }
        }
      }
    };

    checkReminders();
    const interval = setInterval(checkReminders, 30000);
    return () => clearInterval(interval);
  }, [weeklyTasks, markWeeklyTaskReminded]);

  const requestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
    } catch {
      // Ignore if blocked in sandbox
    }
  };

  const dayTasks = useMemo(
    () => weeklyTasks.filter(t => t.dateStr === selectedDate),
    [weeklyTasks, selectedDate]
  );

  const countByDate = useMemo(() => {
    const map: Record<string, { total: number; done: number }> = {};
    weeklyTasks.forEach(t => {
      if (!map[t.dateStr]) map[t.dateStr] = { total: 0, done: 0 };
      map[t.dateStr].total += 1;
      if (t.isCompleted) map[t.dateStr].done += 1;
    });
    return map;
  }, [weeklyTasks]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addWeeklyTask(title.trim(), selectedDate, reminderTime || undefined);
    setTitle('');
    setReminderTime('');
    setShowAddForm(false);
  };

  const selectedDayObj = days.find(d => d.dateStr === selectedDate) || days[0];
  const weekTotal = days.reduce((acc, d) => acc + (countByDate[d.dateStr]?.total || 0), 0);
  const weekDone = days.reduce((acc, d) => acc + (countByDate[d.dateStr]?.done || 0), 0);

  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-indigo-600" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Daily Goals & 1-Week Planner
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {weekDone}/{weekTotal} tasks done this week · Plan up to 7 days ahead
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {notifPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={requestNotificationPermission}
              title={
                notifPermission === 'granted'
                  ? 'Browser reminders active'
                  : 'Enable browser reminders'
              }
              className={`p-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                notifPermission === 'granted'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {notifPermission === 'granted' ? (
                <Bell className="w-3.5 h-3.5" />
              ) : (
                <BellOff className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddForm(prev => !prev)}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {showAddForm ? 'Close' : 'Add Goal'}
          </button>
        </div>
      </div>

      {/* Live Reminder Banner */}
      {activeAlert && (
        <div className="flex items-center justify-between gap-3 p-3 bg-amber-50 border border-amber-200 rounded-xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="w-4 h-4 text-amber-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                Reminder · {activeAlert.reminderTime}
              </div>
              <div className="text-xs font-semibold text-slate-900 truncate">
                {activeAlert.title}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveAlert(null)}
            className="p-1 text-amber-700 hover:text-amber-900 cursor-pointer shrink-0"
            aria-label="Dismiss reminder"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 7-Day Selector Strip */}
      <div className="grid grid-cols-7 gap-1.5">
        {days.map(d => {
          const isSelected = d.dateStr === selectedDate;
          const counts = countByDate[d.dateStr];
          const hasPending = counts && counts.total > counts.done;
          const allDone = counts && counts.total > 0 && counts.total === counts.done;

          return (
            <button
              key={d.dateStr}
              type="button"
              onClick={() => setSelectedDate(d.dateStr)}
              className={`py-2 px-1 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                isSelected
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-slate-50/70 border-slate-200/70 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className={`text-[10px] font-semibold ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                {d.dayShort}
              </span>
              <span className="font-mono text-sm font-bold tabular-nums">{d.dayNum}</span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  allDone
                    ? 'bg-emerald-500'
                    : hasPending
                    ? isSelected
                      ? 'bg-amber-400'
                      : 'bg-indigo-500'
                    : 'bg-transparent'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Add Task Form */}
      {showAddForm && (
        <form onSubmit={handleAdd} className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-2.5">
          <div className="text-[11px] font-semibold text-slate-600">
            New goal for <span className="text-slate-900">{selectedDayObj.dayShort} ({selectedDate})</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Solve 25 Electrostatics MCQs"
              className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
            />
            <div className="flex items-center gap-2">
              <div className="relative">
                <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="time"
                  value={reminderTime}
                  onChange={e => setReminderTime(e.target.value)}
                  className="pl-8 pr-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500 font-mono"
                  title="Optional reminder time"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Selected Day Task List */}
      <div className="space-y-2">
        {dayTasks.length === 0 ? (
          <div className="py-5 text-center border border-dashed border-slate-200 rounded-xl">
            <p className="text-xs text-slate-500">
              No goals set for {selectedDayObj.dayShort}. Tap <strong>Add Goal</strong> to plan your study.
            </p>
          </div>
        ) : (
          dayTasks.map(task => (
            <div
              key={task.id}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border transition-colors ${
                task.isCompleted
                  ? 'bg-emerald-50/40 border-emerald-200/70'
                  : 'bg-white border-slate-200/80 hover:border-slate-300'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleWeeklyTask(task.id)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
              >
                <span
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                    task.isCompleted
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {task.isCompleted && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-xs font-semibold truncate ${
                      task.isCompleted ? 'line-through text-slate-400' : 'text-slate-800'
                    }`}
                  >
                    {task.title}
                  </div>
                  {task.reminderTime && (
                    <div className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-500 mt-0.5">
                      <Bell className="w-2.5 h-2.5 text-amber-600" />
                      Reminder at {task.reminderTime}
                    </div>
                  )}
                </div>
              </button>
              <button
                type="button"
                onClick={() => deleteWeeklyTask(task.id)}
                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                aria-label="Delete task"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
