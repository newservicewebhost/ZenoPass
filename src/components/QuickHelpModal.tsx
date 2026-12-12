import React from 'react';
import {
  ChevronRight,
  Fingerprint,
  Gauge,
  Globe,
  HelpCircle,
  Power,
  ShieldCheck,
  Tv,
  X,
} from 'lucide-react';
import { NavTab } from '../types/vpn';

interface QuickHelpModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
  onConnectFastest: () => void;
  onEnableEasyMode: () => void;
}

export const QuickHelpModal: React.FC<QuickHelpModalProps> = ({
  open,
  onClose,
  onNavigate,
  onConnectFastest,
  onEnableEasyMode,
}) => {
  if (!open) return null;

  const guides = [
    {
      icon: <Power className="h-4 w-4 text-[#00E5FF]" />,
      title: '1. How do I connect my phone or computer to the VPN?',
      answer:
        'Tap Connect on the Home screen to start your session and generate your encrypted WireGuard keys. Because web browsers cannot change your phone/PC system network directly, tap "Download Tunnel (.conf)" or "Scan Phone QR" right below Connect to activate system-wide VPN across all apps.',
      actionLabel: 'Auto-Connect Fastest Now',
      onAction: () => {
        onConnectFastest();
        onClose();
      },
    },
    {
      icon: <Globe className="h-4 w-4 text-[#00E5FF]" />,
      title: '2. Can I use any country for free?',
      answer:
        'Yes — open Countries & Servers and tap Activate Free on any of the 60 global countries, or unlock Pro 10 Gbps anytime for unthrottled 4K streaming and Multi-Hop.',
      actionLabel: 'Browse All 60 Countries',
      onAction: () => {
        onNavigate('servers');
        onClose();
      },
    },
    {
      icon: <Fingerprint className="h-4 w-4 text-[#00E5FF]" />,
      title: '3. How can I check if my real IP or DNS is leaking?',
      answer:
        'Open My IP Details and tap "Run Full Privacy Audit". You get a simple A+ to D grade, live DNS/WebRTC leak check, and a 1-click button to fix shields.',
      actionLabel: 'Check My IP Now',
      onAction: () => {
        onNavigate('ipcheck');
        onClose();
      },
    },
    {
      icon: <Gauge className="h-4 w-4 text-[#A78BFA]" />,
      title: '4. Is my internet fast enough for 4K movies or gaming?',
      answer:
        'Use Speed Check Lab to measure your live download speed, upload speed, jitter, and ping, with instant plain-language grades for 4K TV, gaming, and video calls.',
      actionLabel: 'Run Speed Check',
      onAction: () => {
        onNavigate('speed');
        onClose();
      },
    },
    {
      icon: <Tv className="h-4 w-4 text-[#00E5FF]" />,
      title: '5. How do I use ZenoPass on Phone, PC, Router, or Smart TV?',
      answer:
        'Open TV & Device Apps to install the standalone web app, pair your Smart TV with a 6-digit code, or export a custom WireGuard .conf / QR code for Android, iPhone, Windows, macOS, and Wi-Fi routers.',
      actionLabel: 'Open TV & Mobile Apps',
      onAction: () => {
        onNavigate('apps');
        onClose();
      },
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Beginner Quick Help"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0E1420] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.08] bg-[#0E1420]/95 px-5 py-4 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="h-5 w-5 text-[#00E5FF]" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-white">
                Easy Guide — Everything Made Simple
              </h2>
              <p className="text-xs text-slate-400">
                Plain-language answers and 1-tap shortcuts to get protected fast
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help guide"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          {guides.map((g) => (
            <div
              key={g.title}
              className="rounded-xl border border-white/[0.08] bg-[#090D16] p-4 space-y-2.5"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                {g.icon}
                <span>{g.title}</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{g.answer}</p>
              <button
                type="button"
                onClick={g.onAction}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 transition-colors"
              >
                <span>{g.actionLabel}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-[#090D16] px-5 py-3.5">
          <button
            type="button"
            onClick={() => {
              onEnableEasyMode();
              onClose();
            }}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-[#0E1420] px-3.5 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#00E5FF]" />
            <span>Switch to Easy View</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#070B12] hover:bg-cyan-300"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
