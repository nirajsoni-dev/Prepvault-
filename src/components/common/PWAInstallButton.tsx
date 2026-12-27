import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, MoreVertical, X, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { canPrompt, isInstalled, isIOS, isNativeCapacitor, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isNativeCapacitor) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-2xl p-6">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Android app active</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              You are using the installed PrepVault Android app.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (isInstalled) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-2xl p-6">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">App installed</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              PrepVault is running in standalone app mode on this device.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const handleInstallClick = async () => {
    if (canPrompt) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <div className="bg-white border border-slate-200/80 rounded-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Install Android app</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Add PrepVault to your phone home screen for full-screen tests and faster access.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
        >
          <Download className="w-4 h-4 text-emerald-400" />
          <span>{canPrompt ? 'Install PrepVault App' : 'How to install on phone'}</span>
        </button>
      </div>

      {showGuide && (
        <div
          className="fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install PrepVault guide"
        >
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center">
                  <Smartphone className="w-4 h-4" />
                </div>
                <h4 className="font-display text-base font-bold text-slate-900">
                  Install PrepVault
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-xs text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-700 font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Open this page in <strong>Safari</strong> and tap the{' '}
                    <Share className="w-3.5 h-3.5 inline mx-0.5 text-slate-700" />{' '}
                    <strong>Share</strong> button.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-700 font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Scroll down and select{' '}
                    <PlusSquare className="w-3.5 h-3.5 inline mx-0.5 text-slate-700" />{' '}
                    <strong>Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-700 font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    Tap <strong>Add</strong> in the top corner to install PrepVault.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-xs text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-700 font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Open this app in <strong>Google Chrome</strong> on your Android phone.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-700 font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Tap the{' '}
                    <MoreVertical className="w-3.5 h-3.5 inline mx-0.5 text-slate-700" />{' '}
                    <strong>three-dots menu</strong> in the top right corner.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-700 font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    Choose <strong>Install app</strong> or <strong>Add to Home screen</strong> and confirm.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
