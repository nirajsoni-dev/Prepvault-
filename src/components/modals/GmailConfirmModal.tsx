import React from 'react';
import { AlertTriangle, Send, Trash2, X, Check } from 'lucide-react';

export interface GmailConfirmModalProps {
  isOpen: boolean;
  type: 'send' | 'trash' | 'delete';
  title: string;
  description: string;
  details?: {
    label: string;
    value: string;
  }[];
  confirmLabel?: string;
  confirmButtonColor?: 'emerald' | 'rose' | 'amber';
  onConfirm: () => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export const GmailConfirmModal: React.FC<GmailConfirmModalProps> = ({
  isOpen,
  type,
  title,
  description,
  details = [],
  confirmLabel,
  confirmButtonColor = type === 'send' ? 'emerald' : 'rose',
  onConfirm,
  onCancel,
  isLoading = false,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150">
        
        {/* Header Icon & Title */}
        <div className="p-4 bg-slate-50 border-b border-slate-100 flex items-start gap-3">
          <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
            confirmButtonColor === 'rose'
              ? 'bg-rose-100 text-rose-600'
              : confirmButtonColor === 'amber'
              ? 'bg-amber-100 text-amber-600'
              : 'bg-emerald-100 text-emerald-600'
          }`}>
            {type === 'send' && <Send className="w-5 h-5" />}
            {type === 'trash' && <Trash2 className="w-5 h-5" />}
            {type === 'delete' && <AlertTriangle className="w-5 h-5" />}
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-bold text-slate-900 leading-tight">
              {title}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {description}
            </p>
          </div>

          <button
            onClick={onCancel}
            disabled={isLoading}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Details Summary */}
        {details.length > 0 && (
          <div className="p-4 space-y-2 text-xs border-b border-slate-100 bg-slate-50/50">
            {details.map((d, i) => (
              <div key={i} className="flex items-start justify-between gap-2">
                <span className="text-slate-400 font-medium shrink-0">{d.label}:</span>
                <span className="text-slate-800 font-semibold truncate text-right">{d.value}</span>
              </div>
            ))}
          </div>
        )}

        {/* Warning Note */}
        <div className="px-4 py-3 bg-amber-50/70 border-b border-amber-100/80 flex items-start gap-2 text-[11px] text-amber-800">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            {type === 'send'
              ? 'This will immediately dispatch an email on your behalf using your connected Google account.'
              : 'This email will be removed from your inbox and moved to your Gmail Trash folder.'}
          </span>
        </div>

        {/* Action Buttons */}
        <div className="p-4 flex items-center justify-end gap-2 bg-white">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`px-4 py-2 text-xs font-bold text-white rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer ${
              confirmButtonColor === 'rose'
                ? 'bg-rose-600 hover:bg-rose-700'
                : confirmButtonColor === 'amber'
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-emerald-600 hover:bg-emerald-700'
            } ${isLoading ? 'opacity-70 cursor-not-allowed' : 'active:scale-95'}`}
          >
            {isLoading ? (
              <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            )}
            <span>{confirmLabel || (type === 'send' ? 'Confirm & Send' : 'Confirm & Delete')}</span>
          </button>
        </div>

      </div>
    </div>
  );
};
