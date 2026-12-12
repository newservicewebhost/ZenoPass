import React, { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
  showFallbackInfo?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  showFallbackInfo = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (!showFallbackInfo) return null;
    return (
      <div className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3.5 text-xs font-medium text-emerald-300">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>Installed as Standalone App</span>
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'full'
            ? 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-[#070B12] hover:brightness-110 transition-all whitespace-nowrap shrink-0'
            : 'inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS || showFallbackInfo) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={
            variant === 'full'
              ? 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 transition-colors whitespace-nowrap shrink-0'
              : 'inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#090D16] px-3 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors whitespace-nowrap shrink-0'
          }
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          <span>{isIOS ? 'Install on iOS' : 'Install App Guide'}</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0E1420] p-6 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#00E5FF]">
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-white">
                      Install ZenoPass App
                    </h3>
                    <p className="text-xs text-slate-400">Works offline &amp; full-screen</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install guide"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#090D16] text-slate-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#090D16] p-4 text-xs text-slate-300 leading-relaxed list-decimal list-inside">
                  <li>
                    Tap the <strong className="text-white inline-flex items-center gap-1"><Share className="h-3 w-3 text-[#00E5FF]" /> Share</strong> button in Safari&apos;s toolbar.
                  </li>
                  <li>
                    Scroll down and select <strong className="text-white">Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong className="text-[#00E5FF]">Add</strong> to launch ZenoPass like a native iOS/iPadOS app.
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#090D16] p-4 text-xs text-slate-300 leading-relaxed list-decimal list-inside">
                  <li>
                    Open this page directly in Chrome, Edge, or Brave (outside embedded frames if needed).
                  </li>
                  <li>
                    Click the <strong className="text-white">Install ZenoPass</strong> icon in the address bar or browser menu (<strong className="text-white">Install App</strong>).
                  </li>
                  <li>
                    Pin ZenoPass to your desktop dock or mobile home screen for instant launch.
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[42px] w-full rounded-xl bg-[#00E5FF] text-xs font-semibold text-[#070B12] hover:bg-cyan-300 transition-colors"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 md:bottom-5 md:left-6 z-50 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-[#0E1420]/95 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-2xl backdrop-blur-md"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-400 shrink-0" />
      <span>Offline Mode — Cached shell &amp; settings active</span>
    </div>
  );
};
