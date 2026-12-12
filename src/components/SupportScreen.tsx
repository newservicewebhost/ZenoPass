import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  LifeBuoy,
  MessageSquare,
  Send,
} from 'lucide-react';
import {
  ConnectionState,
  IssueCategory,
  IssueReportRecord,
  IssueSeverity,
  RealIpInfo,
  SecuritySettings,
  VpnServer,
} from '../types/vpn';

interface SupportScreenProps {
  isSignedInVerified: boolean;
  reports: IssueReportRecord[];
  selectedServer: VpnServer;
  securitySettings: SecuritySettings;
  connectionState: ConnectionState;
  realIpInfo: RealIpInfo | null;
  onSubmitReport: (payload: {
    category: IssueCategory;
    severity: IssueSeverity;
    subject: string;
    description: string;
    attachDiagnostics: boolean;
  }) => Promise<void>;
  onOpenAuth: () => void;
}

const CATEGORIES: Array<{ id: IssueCategory; label: string }> = [
  { id: 'connection', label: 'Connection Drop / Handshake' },
  { id: 'speed', label: 'Slow Speed / High Latency' },
  { id: 'streaming', label: 'Streaming / Regional Access' },
  { id: 'leak', label: 'IP / DNS / WebRTC Leak' },
  { id: 'billing', label: 'Account & Billing' },
  { id: 'bug', label: 'App Bug or UI Issue' },
];

const SEVERITIES: Array<{ id: IssueSeverity; label: string }> = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'critical', label: 'Critical' },
];

export const SupportScreen: React.FC<SupportScreenProps> = ({
  isSignedInVerified,
  reports,
  selectedServer,
  securitySettings,
  connectionState,
  realIpInfo,
  onSubmitReport,
  onOpenAuth,
}) => {
  const [category, setCategory] = useState<IssueCategory>('connection');
  const [severity, setSeverity] = useState<IssueSeverity>('medium');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [attachDiagnostics, setAttachDiagnostics] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!isSignedInVerified) {
      onOpenAuth();
      return;
    }

    if (subject.trim().length < 3 || description.trim().length < 10) {
      setErrorMsg(
        'Please enter a subject (at least 3 characters) and describe the issue in at least 10 characters.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitReport({
        category,
        severity,
        subject: subject.trim(),
        description: description.trim(),
        attachDiagnostics,
      });
      setSubject('');
      setDescription('');
      setSuccessMsg('Issue report submitted. Our engineering team can review it immediately.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit issue report.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
          Report an Issue & Support
        </h2>
        <p className="mt-0.5 text-sm text-slate-400">
          Experiencing connection drops, slow nodes, or app bugs? Send a report directly to the
          ZenoPass operations team.
        </p>
      </div>

      {!isSignedInVerified && (
        <div className="rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/[0.07] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <LifeBuoy className="h-4 w-4 text-[#00E5FF] shrink-0" />
            <span className="text-xs sm:text-sm font-medium text-slate-100">
              Sign in to submit tickets and track live admin replies.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="min-h-[40px] rounded-lg bg-[#00E5FF] px-3.5 py-1.5 text-xs font-semibold text-[#070B12] hover:bg-cyan-300 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Sign In / Register
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Submit Issue Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 rounded-2xl border border-white/[0.07] bg-[#0E1420] p-5 sm:p-6 space-y-4"
        >
          <h3 className="font-display text-base font-semibold text-white">
            New Issue Report
          </h3>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 p-3 text-xs text-[#00E5FF]">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="issue-category" className="block text-xs font-medium text-slate-300 mb-1.5">
                Issue Category
              </label>
              <select
                id="issue-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
                className="zeno-select h-11 w-full rounded-xl border border-white/10 bg-[#090D16] px-3.5 text-sm text-white focus:border-[#00E5FF]/60 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="issue-severity" className="block text-xs font-medium text-slate-300 mb-1.5">
                Severity
              </label>
              <select
                id="issue-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
                className="zeno-select h-11 w-full rounded-xl border border-white/10 bg-[#090D16] px-3.5 text-sm text-white focus:border-[#00E5FF]/60 focus:outline-none"
              >
                {SEVERITIES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="issue-subject" className="block text-xs font-medium text-slate-300 mb-1.5">
              Subject
            </label>
            <input
              id="issue-subject"
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., WireGuard stalls when switching to Tokyo node"
              className="h-11 w-full rounded-xl border border-white/10 bg-[#090D16] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="issue-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
              Detailed Description
            </label>
            <textarea
              id="issue-desc"
              rows={4}
              required
              minLength={10}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened, steps to reproduce, and your network type (Wi-Fi / 5G)..."
              className="w-full rounded-xl border border-white/10 bg-[#090D16] p-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
            />
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-[#090D16] p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={attachDiagnostics}
              onChange={(e) => setAttachDiagnostics(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#00E5FF]"
            />
            <div className="min-w-0 flex-1 text-xs">
              <span className="font-medium text-white block">
                Attach live tunnel diagnostics (no browsing logs)
              </span>
              <span className="mt-0.5 block text-slate-400 font-mono break-words">
                Node: {selectedServer.regionCode} · Protocol: {securitySettings.protocol} · State:{' '}
                {connectionState} · IP: {realIpInfo?.detectedIp || 'Pending'}
              </span>
            </div>
          </label>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-[#0A0E17] hover:brightness-110 disabled:opacity-60 transition-all"
          >
            <Send className="h-4 w-4" />
            <span>
              {isSubmitting
                ? 'Submitting Report...'
                : isSignedInVerified
                  ? 'Submit Issue Report'
                  : 'Sign In to Submit Report'}
            </span>
          </button>
        </form>

        {/* User's Submitted Reports */}
        <section className="lg:col-span-5 rounded-2xl border border-white/[0.07] bg-[#0E1420] overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#00E5FF]" />
              <h3 className="font-display text-base font-semibold text-white">
                Your Support Tickets
              </h3>
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {reports.length} total
            </span>
          </div>

          {reports.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-400">
              {isSignedInVerified
                ? 'You have no submitted issue reports yet.'
                : 'Sign in to view your submitted tickets and admin replies.'}
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.07] max-h-[540px] overflow-y-auto">
              {reports.map((report) => (
                <li key={report.id} className="p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="text-sm font-semibold text-white">{report.subject}</h4>
                    <span
                      className={`text-xs font-medium capitalize shrink-0 ${
                        report.status === 'resolved'
                          ? 'text-[#00E5FF]'
                          : report.status === 'investigating'
                            ? 'text-[#A78BFA]'
                            : 'text-amber-300'
                      }`}
                    >
                      {report.status}
                    </span>
                  </div>

                  <div className="text-xs text-slate-400 capitalize">
                    {report.category}
                    <span className="mx-1.5">·</span>
                    Severity: {report.severity}
                    {report.serverCode && (
                      <>
                        <span className="mx-1.5">·</span>
                        <span className="font-mono">{report.serverCode}</span>
                      </>
                    )}
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">{report.description}</p>

                  {report.adminResponse && (
                    <div className="rounded-xl border border-[#00E5FF]/25 bg-[#00E5FF]/[0.06] p-3 text-xs space-y-1">
                      <div className="font-medium text-[#00E5FF]">Admin Response</div>
                      <p className="text-slate-200 leading-relaxed">{report.adminResponse}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
