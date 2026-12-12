import React, { useEffect } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { LEGAL_DOCUMENTS } from '../data/mockVpnData';
import { LegalDocType } from '../types/vpn';

interface LegalModalProps {
  docType: LegalDocType;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ docType, onClose }) => {
  useEffect(() => {
    if (!docType) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [docType, onClose]);

  if (!docType) return null;

  const doc = LEGAL_DOCUMENTS[docType];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0E1420] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/10 text-[#00E5FF]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 id="legal-modal-title" className="font-display text-lg font-bold text-white">
                {doc.title}
              </h3>
              <p className="text-xs text-slate-400">{doc.updated}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#090D16] text-slate-300 hover:border-white/25 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <p className="text-sm text-slate-300 leading-relaxed border-b border-white/[0.06] pb-4">
            {doc.summary}
          </p>

          <div className="space-y-4">
            {doc.sections.map((section) => (
              <div key={section.heading} className="space-y-1.5">
                <h4 className="text-sm font-semibold text-white">{section.heading}</h4>
                <p className="text-sm text-slate-400 leading-relaxed">{section.body}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-white/[0.08] px-6 py-4 bg-[#090D16]/50">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl bg-[#00E5FF] px-5 py-2 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300 transition-colors"
          >
            Close Document
          </button>
        </div>
      </div>
    </div>
  );
};
