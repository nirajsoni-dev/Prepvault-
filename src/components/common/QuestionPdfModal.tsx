import React, { useEffect, useState } from 'react';
import {
  GeneratedQuestionPdf,
  generateQuestionPracticePdf,
  QuestionPdfOptions,
} from '../../utils/questionPdfGenerator';
import { Download, ExternalLink, FileText, Loader2, X } from 'lucide-react';

interface QuestionPdfModalProps {
  payload: QuestionPdfOptions | null;
  onClose: () => void;
}

export const QuestionPdfModal: React.FC<QuestionPdfModalProps> = ({ payload, onClose }) => {
  const [pdf, setPdf] = useState<GeneratedQuestionPdf | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!payload) {
      setPdf(null);
      setError(null);
      return;
    }
    let activeUrl: string | null = null;
    let cancelled = false;
    setGenerating(true);
    setError(null);

    const timer = window.setTimeout(async () => {
      try {
        const result = await generateQuestionPracticePdf(payload);
        if (cancelled) {
          URL.revokeObjectURL(result.url);
          return;
        }
        activeUrl = result.url;
        setPdf(result);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to generate practice PDF.');
        }
      } finally {
        if (!cancelled) {
          setGenerating(false);
        }
      }
    }, 30);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [payload]);

  if (!payload) return null;

  const handleDownload = () => {
    if (!pdf) return;
    const link = document.createElement('a');
    link.href = pdf.url;
    link.download = pdf.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-4xl h-[92vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">{payload.title}</h3>
              <p className="text-[11px] text-slate-500">
                Practice Mode PDF · {payload.questions.length}{' '}
                {payload.questions.length === 1 ? 'question' : 'questions'} · PrepVault Watermark + Solutions
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {pdf && (
              <>
                <a
                  href={pdf.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-3 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Open PDF</span>
                </a>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
              aria-label="Close PDF viewer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="flex-1 bg-slate-100 relative overflow-hidden">
          {generating ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              <p className="text-xs font-semibold">Generating watermarked Practice PDF...</p>
            </div>
          ) : error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
              <p className="text-sm font-semibold text-rose-700">{error}</p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : pdf ? (
            <iframe
              src={pdf.url}
              title={payload.title}
              className="w-full h-full border-0 bg-white"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};
