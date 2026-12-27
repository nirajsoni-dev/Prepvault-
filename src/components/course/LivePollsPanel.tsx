import React, { useEffect, useMemo, useState } from 'react';
import { LiveLecturePoll, LiveLecturePollVote } from '../../types';
import {
  adminCreateLivePoll,
  adminDeleteLivePoll,
  adminUpdateLivePoll,
  castPollVote,
  subscribeLivePolls,
  subscribePollVotes,
} from '../../firebase/adminService';
import { auth } from '../../firebase/config';
import { BarChart3, CheckCircle2, Plus, Square, Trash2 } from 'lucide-react';

interface LivePollsPanelProps {
  courseId: string;
  itemId: string;
  isAdmin: boolean;
}

const QUICK_OPTIONS = [
  { id: 'A', text: 'Option A' },
  { id: 'B', text: 'Option B' },
  { id: 'C', text: 'Option C' },
  { id: 'D', text: 'Option D' },
];

const PollCard: React.FC<{
  courseId: string;
  itemId: string;
  poll: LiveLecturePoll;
  isAdmin: boolean;
}> = ({ courseId, itemId, poll, isAdmin }) => {
  const [votes, setVotes] = useState<LiveLecturePollVote[]>([]);
  const [voting, setVoting] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!auth.currentUser) {
      setVotes([]);
      return;
    }
    const unsub = subscribePollVotes(courseId, itemId, poll.id, setVotes);
    return () => unsub();
  }, [courseId, itemId, poll.id]);

  const myVote = useMemo(
    () => votes.find(v => v.voterUid === auth.currentUser?.uid)?.optionId || '',
    [votes]
  );

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    poll.options.forEach(o => {
      map[o.id] = 0;
    });
    votes.forEach(v => {
      if (map[v.optionId] !== undefined) map[v.optionId] += 1;
    });
    return map;
  }, [poll.options, votes]);

  const totalVotes = votes.length;
  const showResults = Boolean(myVote || !poll.isActive || isAdmin);

  const handleVote = async (optionId: string) => {
    if (!auth.currentUser || !poll.isActive || voting) return;
    setVoting(true);
    try {
      await castPollVote(courseId, itemId, poll.id, optionId);
    } finally {
      setVoting(false);
    }
  };

  const handleToggleActive = async () => {
    setBusy(true);
    try {
      await adminUpdateLivePoll(courseId, itemId, poll.id, { isActive: !poll.isActive });
    } finally {
      setBusy(false);
    }
  };

  const handleSetCorrect = async (optionId: string) => {
    setBusy(true);
    try {
      await adminUpdateLivePoll(courseId, itemId, poll.id, {
        correctOptionId: poll.correctOptionId === optionId ? '' : optionId,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await adminDeleteLivePoll(courseId, itemId, poll.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium">
            {poll.isActive ? (
              <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                Live Poll
              </span>
            ) : (
              <span className="text-slate-500">Closed</span>
            )}
            <span className="text-slate-400">·</span>
            <span className="text-slate-500 tabular-nums">
              {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
            </span>
          </div>
          <p className="text-xs font-semibold text-slate-900 leading-snug">{poll.question}</p>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleActive}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer disabled:opacity-50"
              title={poll.isActive ? 'Close poll' : 'Reopen poll'}
            >
              {poll.isActive ? (
                <span className="inline-flex items-center gap-1">
                  <Square className="w-2.5 h-2.5 fill-current" />
                  End
                </span>
              ) : (
                'Reopen'
              )}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDelete}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
              title="Delete poll"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="space-y-2">
        {poll.options.map(opt => {
          const count = counts[opt.id] || 0;
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const isMine = myVote === opt.id;
          const isCorrect = Boolean(poll.correctOptionId && poll.correctOptionId === opt.id);

          return (
            <div key={opt.id} className="space-y-1">
              <button
                type="button"
                disabled={!auth.currentUser || !poll.isActive || voting}
                onClick={() => handleVote(opt.id)}
                className={`relative w-full overflow-hidden rounded-lg border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer disabled:cursor-default ${
                  isCorrect
                    ? 'border-emerald-500 bg-emerald-50/40'
                    : isMine
                    ? 'border-slate-900 bg-slate-50'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                {showResults && (
                  <div
                    className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                      isCorrect ? 'bg-emerald-100/80' : isMine ? 'bg-slate-200/70' : 'bg-slate-100/90'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                )}
                <div className="relative flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-bold text-slate-700 shrink-0">{opt.id}.</span>
                    <span className="font-medium text-slate-900 truncate">{opt.text}</span>
                    {isCorrect && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                  </span>
                  {showResults && (
                    <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums shrink-0">
                      {pct}%
                    </span>
                  )}
                </div>
              </button>

              {isAdmin && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSetCorrect(opt.id)}
                    className={`text-[11px] font-medium cursor-pointer ${
                      isCorrect ? 'text-emerald-700' : 'text-slate-400 hover:text-emerald-700'
                    }`}
                  >
                    {isCorrect ? 'Marked correct' : 'Mark correct'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!auth.currentUser && (
        <p className="text-[11px] text-slate-500">Sign in to vote in this poll.</p>
      )}
    </div>
  );
};

export const LivePollsPanel: React.FC<LivePollsPanelProps> = ({ courseId, itemId, isAdmin }) => {
  const [polls, setPolls] = useState<LiveLecturePoll[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '', '', '']);
  const [correctId, setCorrectId] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!auth.currentUser) {
      setPolls([]);
      return;
    }
    const unsub = subscribeLivePolls(
      courseId,
      itemId,
      list => {
        setPolls(list);
        setError(null);
      },
      err => setError(err.message)
    );
    return () => unsub();
  }, [courseId, itemId]);

  const handleLaunchQuickAbcd = async () => {
    setCreating(true);
    setError(null);
    try {
      await adminCreateLivePoll(courseId, itemId, 'Select the correct option', QUICK_OPTIONS);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start quick poll.');
    } finally {
      setCreating(false);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const ids = ['A', 'B', 'C', 'D'];
    const built = options
      .map((text, idx) => ({ id: ids[idx], text: text.trim() }))
      .filter(o => o.text.length > 0);
    if (built.length < 2) {
      setError('Enter at least 2 options.');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      await adminCreateLivePoll(
        courseId,
        itemId,
        question.trim() || 'Choose the correct option',
        built,
        correctId
      );
      setQuestion('');
      setOptions(['', '', '', '']);
      setCorrectId('');
      setShowCreate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create poll.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {isAdmin && (
        <div className="p-3 border-b border-slate-200 bg-slate-50/70 space-y-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={creating}
              onClick={handleLaunchQuickAbcd}
              className="flex-1 h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Quick A/B/C/D Poll
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(s => !s)}
              className="h-9 px-3 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Custom
            </button>
          </div>

          {showCreate && (
            <form onSubmit={handleCreateCustom} className="space-y-2 pt-1">
              <input
                type="text"
                maxLength={240}
                value={question}
                onChange={e => setQuestion(e.target.value)}
                placeholder="Poll question..."
                className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
              />
              <div className="grid grid-cols-2 gap-1.5">
                {['A', 'B', 'C', 'D'].map((label, idx) => (
                  <input
                    key={label}
                    type="text"
                    maxLength={120}
                    value={options[idx]}
                    onChange={e => {
                      const next = [...options];
                      next[idx] = e.target.value;
                      setOptions(next);
                    }}
                    placeholder={`Option ${label}${idx < 2 ? ' *' : ''}`}
                    className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={correctId}
                  onChange={e => setCorrectId(e.target.value)}
                  className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
                >
                  <option value="">No answer key yet</option>
                  <option value="A">Correct: A</option>
                  <option value="B">Correct: B</option>
                  <option value="C">Correct: C</option>
                  <option value="D">Correct: D</option>
                </select>
                <button
                  type="submit"
                  disabled={creating}
                  className="ml-auto h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Launch Poll
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {error && (
        <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-[11px] text-rose-700 shrink-0">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {polls.length === 0 ? (
          <div className="py-12 text-center space-y-1.5">
            <BarChart3 className="w-6 h-6 text-slate-300 mx-auto" />
            <p className="text-xs font-semibold text-slate-700">No live polls yet</p>
            <p className="text-[11px] text-slate-500 max-w-[230px] mx-auto">
              {isAdmin
                ? 'Launch a Quick A/B/C/D poll or a custom question to test students live during class.'
                : 'When your teacher starts a live poll during class, it will appear right here.'}
            </p>
          </div>
        ) : (
          polls.map(poll => (
            <PollCard
              key={poll.id}
              courseId={courseId}
              itemId={itemId}
              poll={poll}
              isAdmin={isAdmin}
            />
          ))
        )}
      </div>
    </div>
  );
};
