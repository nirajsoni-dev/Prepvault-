import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { TestResult, Test } from '../../types';
import { getAccessToken, googleSignIn } from '../../services/googleAuth';
import { sendGmailEmail } from '../../services/gmailService';
import { GmailConfirmModal } from './GmailConfirmModal';
import { GoogleSignInButton } from '../common/GoogleSignInButton';
import { 
  Mail, 
  Send, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  User, 
  Award, 
  Sparkles,
  FileText
} from 'lucide-react';

interface EmailScorecardModalProps {
  isOpen: boolean;
  onClose: () => void;
  result: TestResult;
  test?: Test;
}

export const EmailScorecardModal: React.FC<EmailScorecardModalProps> = ({
  isOpen,
  onClose,
  result,
  test,
}) => {
  const { currentUser } = useApp();

  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientName, setRecipientName] = useState('Mentor / Parent');
  const [personalNote, setPersonalNote] = useState('Here is my latest mock test analysis from PrepVault. Please review my accuracy and subject-wise performance.');
  const [isSending, setIsSending] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Mandatory confirmation dialog state
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  if (!isOpen) return null;

  const testTitle = test?.title || result.testTitle || 'Competitive Mock Test';
  const defaultSubject = `[PrepVault Report] ${currentUser?.name || 'Student'} - ${testTitle} Scorecard (${result.score}/${result.maxMarks})`;

  const generateEmailHtml = () => {
    const studentName = currentUser?.name || 'PrepVault Student';
    const examName = result.examId.toUpperCase();
    const subjects = Object.entries(result.subjectBreakdown || {});

    const subjectRows = subjects.map(([sub, perf]) => `
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 10px; font-weight: bold; text-transform: capitalize; color: #1e293b;">${sub}</td>
        <td style="padding: 10px; text-align: center; color: #059669; font-weight: bold;">${perf.correct}</td>
        <td style="padding: 10px; text-align: center; color: #dc2626; font-weight: bold;">${perf.incorrect}</td>
        <td style="padding: 10px; text-align: center; color: #64748b;">${perf.unattempted}</td>
        <td style="padding: 10px; text-align: right; font-weight: bold; color: #0f172a;">${perf.score}/${perf.maxScore}</td>
      </tr>
    `).join('');

    return `
      <!DOCTYPE html>
      <html>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 20px; color: #334155;">
        <div style="max-width: 560px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
          
          <div style="background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%); padding: 24px; color: #ffffff; text-align: center;">
            <div style="font-size: 13px; text-transform: uppercase; letter-spacing: 1.5px; color: #a5b4fc; font-weight: bold; margin-bottom: 6px;">PrepVault Test Report</div>
            <h1 style="font-size: 20px; margin: 0; font-weight: 800; color: #ffffff;">${testTitle}</h1>
            <p style="margin: 8px 0 0 0; font-size: 13px; color: #cbd5e1;">Aspirant: <strong>${studentName}</strong> (${examName})</p>
          </div>

          <div style="padding: 24px;">
            ${personalNote ? `
              <div style="padding: 12px 16px; background-color: #f1f5f9; border-left: 4px solid #4f46e5; border-radius: 6px; font-size: 13px; font-style: italic; color: #475569; margin-bottom: 20px;">
                "${personalNote}"
              </div>
            ` : ''}

            <div style="display: flex; gap: 10px; margin-bottom: 24px;">
              <table style="width: 100%; border-collapse: separate; border-spacing: 8px;">
                <tr>
                  <td style="background-color: #ecfdf5; border: 1px solid #a7f3d0; padding: 12px; border-radius: 12px; text-align: center;">
                    <div style="font-size: 11px; color: #065f46; font-weight: bold; text-transform: uppercase;">Final Score</div>
                    <div style="font-size: 22px; font-weight: 900; color: #047857; margin-top: 2px;">${result.score} <span style="font-size: 14px; font-weight: 600; color: #065f46;">/ ${result.maxMarks}</span></div>
                  </td>
                  <td style="background-color: #f0fdf4; border: 1px solid #bbf7d0; padding: 12px; border-radius: 12px; text-align: center;">
                    <div style="font-size: 11px; color: #166534; font-weight: bold; text-transform: uppercase;">Accuracy</div>
                    <div style="font-size: 22px; font-weight: 900; color: #15803d; margin-top: 2px;">${result.accuracy}%</div>
                  </td>
                  <td style="background-color: #eff6ff; border: 1px solid #bfdbfe; padding: 12px; border-radius: 12px; text-align: center;">
                    <div style="font-size: 11px; color: #1e40af; font-weight: bold; text-transform: uppercase;">Rank Est.</div>
                    <div style="font-size: 22px; font-weight: 900; color: #2563eb; margin-top: 2px;">AIR ${result.rankEstimate || 8}</div>
                  </td>
                </tr>
              </table>
            </div>

            <h3 style="font-size: 14px; font-weight: bold; color: #0f172a; margin: 0 0 12px 0;">Subject Performance Breakdown</h3>
            <table style="width: 100%; border-collapse: collapse; font-size: 12px; text-align: left; margin-bottom: 20px;">
              <thead>
                <tr style="background-color: #f8fafc; border-bottom: 2px solid #e2e8f0; color: #64748b;">
                  <th style="padding: 8px 10px;">Subject</th>
                  <th style="padding: 8px 10px; text-align: center;">Correct</th>
                  <th style="padding: 8px 10px; text-align: center;">Wrong</th>
                  <th style="padding: 8px 10px; text-align: center;">Skip</th>
                  <th style="padding: 8px 10px; text-align: right;">Score</th>
                </tr>
              </thead>
              <tbody>
                ${subjectRows}
              </tbody>
            </table>

            <div style="padding: 12px; background-color: #f8fafc; border-radius: 12px; font-size: 11px; color: #64748b; text-align: center;">
              Sent via <strong>PrepVault Mobile Test Series</strong> with Gmail Integration
            </div>
          </div>
        </div>
      </body>
      </html>
    `;
  };

  const handleInitiateSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientEmail.trim() || !recipientEmail.includes('@')) {
      setErrorMsg('Please enter a valid recipient email address.');
      return;
    }
    setErrorMsg(null);
    // Open mandatory user confirmation modal!
    setShowConfirmModal(true);
  };

  const executeSend = async () => {
    setShowConfirmModal(false);
    setIsSending(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      let token = await getAccessToken();

      // If not authenticated, prompt sign in
      if (!token) {
        setIsAuthenticating(true);
        const authRes = await googleSignIn();
        token = authRes?.accessToken || null;
        setIsAuthenticating(false);
      }

      if (!token) {
        throw new Error('Google authorization is required to send this email.');
      }

      const bodyHtml = generateEmailHtml();
      const bodyText = `PrepVault Test Report: ${testTitle}\nStudent: ${currentUser?.name || 'Aspirant'}\nScore: ${result.score}/${result.maxMarks}\nAccuracy: ${result.accuracy}%\nRank Est: AIR ${result.rankEstimate || 8}\n\nNote: ${personalNote}`;

      await sendGmailEmail(token, {
        to: recipientEmail.trim(),
        subject: defaultSubject,
        bodyText,
        bodyHtml,
      });

      setSuccessMsg(`Scorecard successfully emailed to ${recipientEmail.trim()}!`);
      setTimeout(() => {
        onClose();
      }, 1800);
    } catch (err: any) {
      console.error('Failed to send scorecard:', err);
      setErrorMsg(err.message || 'Failed to dispatch email via Gmail API.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
        <div className="w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150">
          
          {/* Header */}
          <div className="p-4 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-red-500/20 border border-red-400/30 flex items-center justify-center">
                <Mail className="w-4 h-4 text-red-400" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Email Test Scorecard</h3>
                <p className="text-[11px] text-slate-300">Dispatch via your Gmail account</p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <form onSubmit={handleInitiateSend} className="p-4 space-y-3.5 overflow-y-auto flex-1 text-xs">
            
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-rose-700 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-emerald-800 text-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Test Summary Preview Banner */}
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-bold text-slate-800 truncate max-w-[200px] text-xs">
                  {testTitle}
                </span>
                <span className="font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                  {result.score}/{result.maxMarks} Marks
                </span>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span>Accuracy: <strong className="text-slate-700">{result.accuracy}%</strong></span>
                <span>Rank: <strong className="text-blue-600">AIR {result.rankEstimate || 8}</strong></span>
              </div>
            </div>

            {/* Recipient Email */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Recipient Email (Mentor, Teacher, Parent or Self)
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="mentor@example.com or parent@gmail.com"
                  className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  required
                />
              </div>
              {/* Quick Self / Mentor suggestion */}
              <div className="flex items-center gap-1.5 mt-1.5">
                <span className="text-[10px] text-slate-400 font-medium">Quick fill:</span>
                <button
                  type="button"
                  onClick={() => setRecipientEmail(currentUser?.email || 'nirajsoni9336ns@gmail.com')}
                  className="text-[10px] font-bold text-indigo-600 hover:underline bg-indigo-50 px-1.5 py-0.2 rounded"
                >
                  My Email ({currentUser?.email || 'Student'})
                </button>
              </div>
            </div>

            {/* Note / Message */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Personal Note / Feedback Request (Optional)
              </label>
              <textarea
                value={personalNote}
                onChange={(e) => setPersonalNote(e.target.value)}
                rows={2}
                placeholder="Add comments or ask for guidance on weak subjects..."
                className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 resize-none"
              />
            </div>

            {/* Email Contents Transparency */}
            <div className="p-2.5 bg-amber-50/70 border border-amber-200/80 rounded-xl text-[11px] text-amber-900 flex items-start gap-2">
              <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>
                PrepVault will format an official scorecard with accuracy metrics and subject breakdown, sending it through your Gmail address with explicit confirmation.
              </span>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSending || isAuthenticating}
              className="w-full py-2.5 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm shadow-red-500/20 active:scale-98 transition-transform cursor-pointer disabled:opacity-60"
            >
              {isSending ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Preparing & Sending...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Scorecard via Gmail</span>
                </>
              )}
            </button>
          </form>

        </div>
      </div>

      {/* MANDATORY USER CONFIRMATION DIALOG */}
      <GmailConfirmModal
        isOpen={showConfirmModal}
        type="send"
        title="Confirm Scorecard Email"
        description="Are you sure you want to send your test scorecard email via Gmail?"
        details={[
          { label: 'Recipient', value: recipientEmail },
          { label: 'Subject', value: defaultSubject },
          { label: 'Score', value: `${result.score}/${result.maxMarks} (${result.accuracy}% Acc)` },
        ]}
        confirmLabel="Confirm & Send via Gmail"
        confirmButtonColor="emerald"
        onConfirm={executeSend}
        onCancel={() => setShowConfirmModal(false)}
        isLoading={isSending}
      />
    </>
  );
};
