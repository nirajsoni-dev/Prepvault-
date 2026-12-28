import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logoutGoogle,
} from '../../services/googleAuth';
import {
  fetchGmailProfile,
  fetchMultipleGmailMessages,
  GmailProfile,
  listGmailMessages,
  ParsedEmail,
  sendGmailEmail,
  trashGmailMessage,
} from '../../services/gmailService';
import { GmailConfirmModal } from '../modals/GmailConfirmModal';
import { GoogleSignInButton } from '../common/GoogleSignInButton';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  FileText,
  Inbox,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

type MailFilter = 'all' | 'exam' | 'scorecard' | 'unread';
type ScreenTab = 'gmail' | 'notices';

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err || '');

  if (code === 'auth/popup-blocked') {
    return 'Browser popup was blocked. Please allow popups for this site and tap Connect Gmail again.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in popup was closed before completing.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'current domain';
    return `This domain (${host}) is not authorized in Firebase Auth. Add it in Firebase Console → first-display-vvxch → Authentication → Settings → Authorized domains.`;
  }
  if (msg.includes('401')) {
    return 'Your Gmail session expired. Please reconnect your Gmail account.';
  }
  if (msg.includes('403')) {
    return 'Gmail access was denied or the Gmail API is not enabled for this account. Please reconnect and approve permissions.';
  }
  return msg || 'Failed to connect to Gmail. Please try again.';
}

export const GmailScreen: React.FC = () => {
  const { setCurrentScreen, currentUser, announcements, selectedExam } = useApp();

  const [screenTab, setScreenTab] = useState<ScreenTab>('gmail');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<GmailProfile | null>(null);
  const [emails, setEmails] = useState<ParsedEmail[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<MailFilter>('all');
  const [selectedEmail, setSelectedEmail] = useState<ParsedEmail | null>(null);
  const [showHtmlEmail, setShowHtmlEmail] = useState(false);

  // Compose State
  const [showComposeModal, setShowComposeModal] = useState(false);
  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');

  // Mandatory Confirmation Dialog State
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    type: 'send' | 'trash';
    title: string;
    description: string;
    details: { label: string; value: string }[];
    onConfirm: () => void;
  }>({
    isOpen: false,
    type: 'send',
    title: '',
    description: '',
    details: [],
    onConfirm: () => {},
  });

  const activeNotices = announcements.filter(
    a => a.isActive && (a.targetExam === 'all' || a.targetExam === selectedExam)
  );

  const loadGmailData = useCallback(
    async (token: string, opts?: { query?: string; filter?: MailFilter }) => {
      setIsLoading(true);
      setErrorMsg(null);
      const effectiveFilter = opts?.filter ?? activeFilter;
      const baseQuery = (opts?.query ?? searchQuery).trim();

      try {
        try {
          const prof = await fetchGmailProfile(token);
          setProfile(prof);
        } catch (profileErr) {
          const pMsg = profileErr instanceof Error ? profileErr.message : '';
          if (pMsg.includes('401') || pMsg.includes('403')) {
            throw profileErr;
          }
          console.warn('Could not fetch Gmail profile:', profileErr);
        }

        let q = baseQuery;
        if (effectiveFilter === 'exam') {
          q = `${q ? q + ' ' : ''}(NTA OR NEET OR JEE OR CUET OR SSC OR Admit OR "Hall Ticket" OR Exam OR Examination)`;
        } else if (effectiveFilter === 'scorecard') {
          q = `${q ? q + ' ' : ''}(Scorecard OR PrepVault OR Marks OR Report OR Result)`;
        } else if (effectiveFilter === 'unread') {
          q = `${q ? q + ' ' : ''}is:unread`;
        }

        const listRes = await listGmailMessages(token, {
          query: q || undefined,
          maxResults: 12,
        });

        if (listRes.messages && listRes.messages.length > 0) {
          const fullMessages = await fetchMultipleGmailMessages(
            token,
            listRes.messages.map(m => m.id),
            12
          );
          setEmails(fullMessages);
        } else {
          setEmails([]);
        }
      } catch (err) {
        console.error('Error fetching Gmail messages:', err);
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('401')) {
          clearAccessToken();
          setAccessToken(null);
          setProfile(null);
          setEmails([]);
        }
        setErrorMsg(formatAuthError(err));
      } finally {
        setIsLoading(false);
      }
    },
    [activeFilter, searchQuery]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (_user, token) => {
        setAccessToken(token);
        loadGmailData(token, { filter: 'all', query: '' });
      },
      () => {
        setAccessToken(null);
        setProfile(null);
        setEmails([]);
      }
    );

    getAccessToken().then(token => {
      if (token) {
        setAccessToken(token);
        loadGmailData(token, { filter: 'all', query: '' });
      }
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignIn = async () => {
    setIsAuthenticating(true);
    setErrorMsg(null);
    try {
      const res = await googleSignIn();
      if (res?.accessToken) {
        setAccessToken(res.accessToken);
        await loadGmailData(res.accessToken, { filter: activeFilter, query: searchQuery });
      }
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleDisconnect = async () => {
    await logoutGoogle();
    setAccessToken(null);
    setProfile(null);
    setEmails([]);
    setSelectedEmail(null);
    setErrorMsg(null);
  };

  const handleFilterClick = (filter: MailFilter) => {
    setActiveFilter(filter);
    if (accessToken) {
      loadGmailData(accessToken, { filter, query: searchQuery });
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (accessToken) {
      loadGmailData(accessToken, { filter: activeFilter, query: searchQuery });
    }
  };

  const handleInitiateComposeSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeTo.trim() || !composeTo.includes('@')) {
      setErrorMsg('Please specify a valid recipient email.');
      return;
    }
    if (!composeSubject.trim()) {
      setErrorMsg('Please enter a subject.');
      return;
    }
    if (!composeBody.trim()) {
      setErrorMsg('Please enter message text.');
      return;
    }

    setErrorMsg(null);
    setConfirmDialog({
      isOpen: true,
      type: 'send',
      title: 'Confirm Send Email',
      description: 'Are you sure you want to send this email through your Gmail account?',
      details: [
        { label: 'To', value: composeTo.trim() },
        { label: 'Subject', value: composeSubject.trim() },
      ],
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setIsLoading(true);
        try {
          if (!accessToken) throw new Error('Not authenticated with Gmail.');
          await sendGmailEmail(accessToken, {
            to: composeTo.trim(),
            subject: composeSubject.trim(),
            bodyText: composeBody.trim(),
          });
          setSuccessMsg('Email sent successfully via Gmail.');
          setShowComposeModal(false);
          setComposeTo('');
          setComposeSubject('');
          setComposeBody('');
          setTimeout(() => setSuccessMsg(null), 3000);
          loadGmailData(accessToken);
        } catch (err) {
          setErrorMsg(formatAuthError(err));
        } finally {
          setIsLoading(false);
        }
      },
    });
  };

  const handleInitiateTrashEmail = (email: ParsedEmail) => {
    setConfirmDialog({
      isOpen: true,
      type: 'trash',
      title: 'Confirm Move to Trash',
      description: 'Are you sure you want to move this email to Trash in your Gmail account?',
      details: [
        { label: 'Sender', value: email.fromName || email.from },
        { label: 'Subject', value: email.subject },
        { label: 'Date', value: email.date },
      ],
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setIsLoading(true);
        try {
          if (!accessToken) throw new Error('Not authenticated with Gmail.');
          await trashGmailMessage(accessToken, email.id);
          setSuccessMsg('Email moved to Trash.');
          setEmails(prev => prev.filter(e => e.id !== email.id));
          if (selectedEmail?.id === email.id) {
            setSelectedEmail(null);
          }
          setTimeout(() => setSuccessMsg(null), 3000);
        } catch (err) {
          setErrorMsg(formatAuthError(err));
        } finally {
          setIsLoading(false);
        }
      },
    });
  };

  const applyTemplate = (type: 'doubt' | 'admit' | 'mentor') => {
    const studentName = currentUser?.name || 'Student';
    if (type === 'doubt') {
      setComposeSubject('[PrepVault Doubt] Question Help Request');
      setComposeBody(
        `Respected Sir/Madam,\n\nI have a doubt in my ${selectedExam.toUpperCase()} preparation. Could you please review and guide me?\n\nThank you,\n${studentName}`
      );
    } else if (type === 'admit') {
      setComposeSubject(`[Exam Helpdesk] ${selectedExam.toUpperCase()} Query`);
      setComposeBody(
        `Dear Helpdesk,\n\nI am reaching out regarding the upcoming ${selectedExam.toUpperCase()} examination details.\n\nCandidate: ${studentName}`
      );
    } else if (type === 'mentor') {
      setComposeSubject('[Weekly Study Progress] Preparation Update');
      setComposeBody(
        `Hi Mentor,\n\nI have attempted ${currentUser?.testsAttempted ?? 0} test(s) so far with ${currentUser?.accuracy ?? 0}% accuracy and a ${currentUser?.streakDays ?? 0}-day study streak.\n\nBest regards,\n${studentName}`
      );
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#F6F7F9] text-slate-800 overflow-hidden">
      {/* Top App Header */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setCurrentScreen('main')}
            className="p-1.5 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer shrink-0"
            aria-label="Back to Main"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 border border-rose-200/80 flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 leading-tight truncate">Gmail &amp; Notices</h2>
              <p className="text-[10px] text-slate-500 font-medium truncate">Exam Alerts, Scorecards &amp; Doubts</p>
            </div>
          </div>
        </div>

        {screenTab === 'gmail' && accessToken && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => loadGmailData(accessToken)}
              disabled={isLoading}
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              aria-label="Refresh Inbox"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-rose-600' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setShowComposeModal(true)}
              className="px-3 py-1.5 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Compose</span>
            </button>
          </div>
        )}
      </div>

      {/* Screen Tab Switcher */}
      <div className="px-4 py-2.5 bg-white border-b border-slate-200/80 shrink-0">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setScreenTab('gmail')}
            className={`py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              screenTab === 'gmail' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Gmail Inbox</span>
          </button>
          <button
            type="button"
            onClick={() => setScreenTab('notices')}
            className={`py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              screenTab === 'notices' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Exam Notices</span>
            {activeNotices.length > 0 && (
              <span className="text-[10px] font-mono text-emerald-700 font-bold tabular-nums">
                ({activeNotices.length})
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Error / Success Alerts */}
      {errorMsg && (
        <div className="mx-4 mt-3 p-3 bg-rose-50 border border-rose-200 rounded-2xl flex items-start justify-between gap-2 text-rose-800 text-xs shrink-0">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span className="leading-relaxed">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-500 hover:text-rose-700 p-0.5 shrink-0 cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="mx-4 mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-2 text-emerald-800 text-xs shrink-0">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* TAB: EXAM NOTICES (Always works, reads live Firestore announcements) */}
      {screenTab === 'notices' ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {activeNotices.length === 0 ? (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-10 text-center space-y-2">
              <Bell className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">No notices right now</p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Announcements published from the Admin Panel for {selectedExam.toUpperCase()} or all exams will appear here.
              </p>
            </div>
          ) : (
            activeNotices.map(notice => (
              <div
                key={notice.id}
                className={`rounded-2xl p-4 border space-y-1.5 ${
                  notice.priority === 'urgent'
                    ? 'bg-rose-50/80 border-rose-200'
                    : notice.priority === 'important'
                    ? 'bg-amber-50/80 border-amber-200'
                    : 'bg-white border-slate-200/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900">{notice.title}</span>
                  <span className="text-[11px] font-semibold capitalize text-slate-600 shrink-0">
                    {notice.priority}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{notice.message}</p>
              </div>
            ))
          )}
        </div>
      ) : !accessToken ? (
        /* TAB: GMAIL — NOT CONNECTED */
        <div className="flex-1 overflow-y-auto p-5 flex flex-col justify-center items-center text-center">
          <div className="w-16 h-16 rounded-3xl bg-rose-50 text-rose-600 border border-rose-200/80 flex items-center justify-center mb-4">
            <Mail className="w-8 h-8" />
          </div>

          <h3 className="text-lg font-bold text-slate-900 tracking-tight mb-1">
            Connect Your Gmail Account
          </h3>
          <p className="text-xs text-slate-500 max-w-xs mb-6 leading-relaxed">
            Read exam admit card emails, send test scorecards to parents or mentors, and manage exam messages right inside PrepVault.
          </p>

          <div className="w-full max-w-xs space-y-2.5 mb-6 text-left">
            <div className="p-3 bg-white border border-slate-200/80 rounded-2xl flex items-start gap-3">
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl shrink-0 mt-0.5">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">Send Test Scorecards</h4>
                <p className="text-[11px] text-slate-500">Email performance summaries directly from your Gmail.</p>
              </div>
            </div>

            <div className="p-3 bg-white border border-slate-200/80 rounded-2xl flex items-start gap-3">
              <div className="p-2 bg-sky-50 text-sky-600 rounded-xl shrink-0 mt-0.5">
                <Inbox className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">Filter Exam Updates</h4>
                <p className="text-[11px] text-slate-500">Quickly find NTA, JEE, NEET, CUET &amp; SSC emails.</p>
              </div>
            </div>

            <div className="p-3 bg-white border border-slate-200/80 rounded-2xl flex items-start gap-3">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl shrink-0 mt-0.5">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">Permission Always Required</h4>
                <p className="text-[11px] text-slate-500">Every send or delete action asks for your confirmation first.</p>
              </div>
            </div>
          </div>

          <div className="w-full max-w-xs">
            <GoogleSignInButton
              onClick={handleSignIn}
              isLoading={isAuthenticating}
              text="Connect Gmail with Google"
            />
          </div>

          <p className="text-[10px] text-slate-400 mt-4 max-w-xs">
            Uses only in-memory session access for reading, managing, and sending emails with your permission.
          </p>
        </div>
      ) : (
        /* TAB: GMAIL — CONNECTED */
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Connected Account Strip */}
          <div className="px-4 py-2 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between text-xs shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-full bg-rose-600 text-white font-bold flex items-center justify-center text-[10px] shrink-0">
                {profile?.emailAddress ? profile.emailAddress.charAt(0).toUpperCase() : 'G'}
              </div>
              <span className="font-semibold text-slate-700 truncate text-[11px]">
                {profile?.emailAddress || 'Connected to Gmail'}
              </span>
              {profile?.messagesTotal !== undefined && (
                <span className="text-[10px] text-slate-500 font-mono tabular-nums shrink-0">
                  · {profile.messagesTotal.toLocaleString()} msgs
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleDisconnect}
              className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 hover:underline shrink-0 cursor-pointer"
            >
              Disconnect
            </button>
          </div>

          {/* Search & Filters */}
          <div className="p-3 bg-white border-b border-slate-200 space-y-2 shrink-0">
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search emails or exam notices..."
                className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    loadGmailData(accessToken, { query: '', filter: activeFilter });
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: 'All Mail' },
                  { id: 'exam', label: 'Exam & Admit Cards' },
                  { id: 'scorecard', label: 'Scorecards' },
                  { id: 'unread', label: 'Unread' },
                ] as { id: MailFilter; label: string }[]
              ).map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => handleFilterClick(f.id)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    activeFilter === f.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Email List */}
          <div className="flex-1 overflow-y-auto bg-white">
            {isLoading ? (
              <div className="p-8 text-center space-y-3">
                <div className="w-7 h-7 border-2 border-slate-900 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs text-slate-500 font-medium">Loading emails from Gmail...</p>
              </div>
            ) : emails.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Inbox className="w-7 h-7 text-slate-300 mx-auto" />
                <h4 className="text-xs font-bold text-slate-700">No emails found</h4>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  {searchQuery ? `No results matching "${searchQuery}"` : 'Your inbox has no messages for this filter.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {emails.map(email => (
                  <div
                    key={email.id}
                    onClick={() => {
                      setSelectedEmail(email);
                      setShowHtmlEmail(false);
                    }}
                    className={`p-3.5 hover:bg-slate-50 transition-colors cursor-pointer flex items-start gap-3 ${
                      email.isUnread ? 'bg-rose-50/30' : 'bg-white'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                        email.isUnread ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {(email.fromName || '?').charAt(0).toUpperCase()}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span
                          className={`text-xs truncate ${
                            email.isUnread ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'
                          }`}
                        >
                          {email.fromName}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0 font-mono">
                          {email.date.split(',')[0]}
                        </span>
                      </div>

                      <h4
                        className={`text-xs truncate leading-snug ${
                          email.isUnread ? 'font-bold text-slate-900' : 'font-medium text-slate-800'
                        }`}
                      >
                        {email.subject}
                      </h4>

                      <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{email.snippet}</p>
                    </div>

                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleInitiateTrashEmail(email);
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0 cursor-pointer"
                      aria-label="Move to Trash"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Email Reader Modal (Safe sandboxed HTML / plain text viewer) */}
      {selectedEmail && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-lg bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col max-h-[85vh]">
            <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setSelectedEmail(null)}
                className="p-1.5 text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
                aria-label="Close email"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5">
                {selectedEmail.bodyHtml && (
                  <button
                    type="button"
                    onClick={() => setShowHtmlEmail(v => !v)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    {showHtmlEmail ? 'Plain Text' : 'Rich View'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setComposeTo(selectedEmail.from.match(/<(.*?)>/)?.[1] || selectedEmail.from);
                    setComposeSubject(`Re: ${selectedEmail.subject}`);
                    setComposeBody(`\n\n--- On ${selectedEmail.date}, wrote ---\n${selectedEmail.snippet}`);
                    setSelectedEmail(null);
                    setShowComposeModal(true);
                  }}
                  className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Send className="w-3 h-3" />
                  <span>Reply</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleInitiateTrashEmail(selectedEmail)}
                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  aria-label="Move to Trash"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedEmail(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 border-b border-slate-100 space-y-1.5 shrink-0 bg-slate-50/50">
              <h3 className="text-sm font-bold text-slate-900 leading-snug">{selectedEmail.subject}</h3>
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-800 block truncate">{selectedEmail.fromName}</span>
                  <span className="text-slate-500 text-[11px] block truncate">{selectedEmail.from}</span>
                </div>
                <span className="text-[10px] text-slate-400 text-right shrink-0">{selectedEmail.date}</span>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 text-xs text-slate-800 leading-relaxed font-sans select-text">
              {showHtmlEmail && selectedEmail.bodyHtml ? (
                <iframe
                  sandbox=""
                  srcDoc={selectedEmail.bodyHtml}
                  title="Email message"
                  className="w-full min-h-[300px] border-0 bg-white rounded-lg"
                />
              ) : (
                <pre className="whitespace-pre-wrap font-sans text-xs break-words">
                  {selectedEmail.bodyText || selectedEmail.snippet}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compose Email Modal */}
      {showComposeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold">New Message</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowComposeModal(false)}
                className="p-1 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 cursor-pointer"
                aria-label="Close compose"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto">
              <span className="text-[10px] text-slate-400 font-bold uppercase shrink-0">Templates:</span>
              <button
                type="button"
                onClick={() => applyTemplate('doubt')}
                className="px-2.5 py-1 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 text-[10px] font-semibold rounded-lg whitespace-nowrap cursor-pointer"
              >
                Ask Doubt
              </button>
              <button
                type="button"
                onClick={() => applyTemplate('admit')}
                className="px-2.5 py-1 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 text-[10px] font-semibold rounded-lg whitespace-nowrap cursor-pointer"
              >
                Exam Query
              </button>
              <button
                type="button"
                onClick={() => applyTemplate('mentor')}
                className="px-2.5 py-1 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 text-[10px] font-semibold rounded-lg whitespace-nowrap cursor-pointer"
              >
                Progress Update
              </button>
            </div>

            <form onSubmit={handleInitiateComposeSend} className="p-4 space-y-3 overflow-y-auto flex-1 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">To</label>
                <input
                  type="email"
                  value={composeTo}
                  onChange={e => setComposeTo(e.target.value)}
                  placeholder="mentor@example.com or teacher@school.edu"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  value={composeSubject}
                  onChange={e => setComposeSubject(e.target.value)}
                  placeholder="e.g. Physics Doubt regarding Question 14"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Message</label>
                <textarea
                  value={composeBody}
                  onChange={e => setComposeBody(e.target.value)}
                  rows={6}
                  placeholder="Write your email here..."
                  className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-emerald-500 resize-none font-sans"
                  required
                />
              </div>

              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800 flex items-start gap-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>You will be asked to confirm before this email is sent through your Gmail account.</span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowComposeModal(false)}
                  className="px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white font-semibold rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Email</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mandatory Explicit User Confirmation Modal */}
      <GmailConfirmModal
        isOpen={confirmDialog.isOpen}
        type={confirmDialog.type}
        title={confirmDialog.title}
        description={confirmDialog.description}
        details={confirmDialog.details}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
        isLoading={isLoading}
      />
    </div>
  );
};
