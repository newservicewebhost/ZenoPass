import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Gift,
  Link2,
  Share2,
  Sparkles,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  AffiliateConfig,
  AffiliatePartnerRecord,
  AffiliatePayoutMethod,
  AffiliatePayoutRecord,
  ReferralRecord,
} from '../types/vpn';
import { normalizeRefCode } from '../services/vpnDataService';

interface AffiliateScreenProps {
  affiliateConfig: AffiliateConfig;
  isSignedInVerified: boolean;
  userDisplayName: string | null;
  userUsername: string | null;
  userEmail: string | null;
  myPartner: AffiliatePartnerRecord | null;
  myReferrals: ReferralRecord[];
  myInboundReferral: ReferralRecord | null;
  myPayouts: AffiliatePayoutRecord[];
  onJoinAffiliate: (params: {
    preferredCode: string;
    payoutMethod: AffiliatePayoutMethod;
    payoutAddress: string;
    promotionChannel: string;
  }) => Promise<void>;
  onUpdatePartnerPrefs: (params: {
    payoutMethod: AffiliatePayoutMethod;
    payoutAddress: string;
    promotionChannel: string;
  }) => Promise<void>;
  onClaimReferralCode: (code: string) => Promise<{
    status: string;
    code: string;
    rewardUsd: number;
    bonusDays: number;
  } | null>;
  onRequestPayout: (params: {
    amountUsd: number;
    method: AffiliatePayoutMethod;
    destination: string;
    note: string;
  }) => Promise<void>;
  onOpenAuth: (mode?: 'login' | 'register') => void;
}

export const AffiliateScreen: React.FC<AffiliateScreenProps> = ({
  affiliateConfig,
  isSignedInVerified,
  userDisplayName,
  userUsername,
  myPartner,
  myReferrals,
  myInboundReferral,
  myPayouts,
  onJoinAffiliate,
  onUpdatePartnerPrefs,
  onClaimReferralCode,
  onRequestPayout,
  onOpenAuth,
}) => {
  const [preferredCode, setPreferredCode] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<AffiliatePayoutMethod>('crypto');
  const [payoutAddress, setPayoutAddress] = useState('');
  const [promotionChannel, setPromotionChannel] = useState('');
  const [prefsOpen, setPrefsOpen] = useState(false);

  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutDest, setPayoutDest] = useState('');
  const [payoutNote, setPayoutNote] = useState('');

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (myPartner) {
      setPayoutMethod(myPartner.payoutMethod);
      setPayoutAddress(myPartner.payoutAddress);
      setPromotionChannel(myPartner.promotionChannel);
      setPayoutDest(myPartner.payoutAddress || '');
    }
  }, [myPartner]);

  const approvedEarningsUsd = useMemo(
    () =>
      myReferrals
        .filter((r) => r.status === 'approved')
        .reduce((sum, r) => sum + (Number(r.rewardUsd) || 0), 0),
    [myReferrals]
  );

  const pendingEarningsUsd = useMemo(
    () =>
      myReferrals
        .filter((r) => r.status === 'pending')
        .reduce((sum, r) => sum + (Number(r.rewardUsd) || 0), 0),
    [myReferrals]
  );

  const reservedOrPaidUsd = useMemo(
    () =>
      myPayouts
        .filter((p) => p.status !== 'rejected')
        .reduce((sum, p) => sum + (Number(p.amountUsd) || 0), 0),
    [myPayouts]
  );

  const availableBalanceUsd = Math.max(0, approvedEarningsUsd - reservedOrPaidUsd);

  const referralUrl = myPartner
    ? `${window.location.origin}/?ref=${myPartner.referralCode}`
    : '';

  const handleCopy = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard errors
    }
    if (kind === 'code') {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  const handleShareInvite = async () => {
    if (!referralUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join me on ZenoPass VPN',
          text: `Use my ZenoPass invite link to get +${affiliateConfig.signupBonusDays} Pro bonus days!`,
          url: referralUrl,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopy(referralUrl, 'link');
    setNotice('Invite link copied to clipboard!');
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);
    setBusyAction('join');
    try {
      await onJoinAffiliate({
        preferredCode: normalizeRefCode(preferredCode),
        payoutMethod,
        payoutAddress: payoutAddress.trim(),
        promotionChannel: promotionChannel.trim(),
      });
      setNotice(
        affiliateConfig.approvalMode === 'automatic'
          ? 'Your Affiliate Partner profile is approved and active immediately!'
          : 'Application submitted! It is now in the admin manual approval queue.'
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to join affiliate program.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);
    setBusyAction('prefs');
    try {
      await onUpdatePartnerPrefs({
        payoutMethod,
        payoutAddress: payoutAddress.trim(),
        promotionChannel: promotionChannel.trim(),
      });
      setNotice('Affiliate payout preferences saved.');
      setPrefsOpen(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update preferences.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleClaimFriendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);
    if (!friendCodeInput.trim()) return;
    setBusyAction('claim');
    try {
      const res = await onClaimReferralCode(friendCodeInput);
      if (res) {
        setFriendCodeInput('');
        setNotice(
          res.status === 'approved'
            ? `Invite code ${res.code} applied & auto-approved (+${res.bonusDays} Pro bonus days)!`
            : `Invite code ${res.code} submitted for manual admin approval.`
        );
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to apply referral code.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRequestPayoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);
    const amt = Number(payoutAmount || availableBalanceUsd);
    if (amt < affiliateConfig.minPayoutUsd) {
      setErrorMsg(`Minimum payout is $${affiliateConfig.minPayoutUsd.toFixed(2)}.`);
      return;
    }
    if (amt > availableBalanceUsd) {
      setErrorMsg('Requested amount exceeds your approved available balance.');
      return;
    }
    const dest = payoutDest.trim() || (payoutMethod === 'credit' ? 'Apply to ZenoPass Pro Plan' : '');
    if (!dest) {
      setErrorMsg('Enter your payout wallet address or account destination.');
      return;
    }
    setBusyAction('payout');
    try {
      await onRequestPayout({
        amountUsd: amt,
        method: payoutMethod,
        destination: dest,
        note: payoutNote.trim(),
      });
      setPayoutAmount('');
      setPayoutNote('');
      setNotice('Payout request submitted for admin release.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit payout request.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
          Affiliate &amp; Refer Program
        </h2>
        <p className="mt-0.5 text-sm text-slate-400">
          Invite friends to ZenoPass with your personal link and earn cash rewards or Pro bonuses.
        </p>
      </div>

      {!affiliateConfig.programEnabled && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-400/35 bg-amber-400/10 px-5 py-4 text-xs sm:text-sm text-amber-200 leading-relaxed"
        >
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-amber-300" />
          <div>
            <div className="font-semibold text-white">Affiliate &amp; Refer Program Paused</div>
            <p className="mt-0.5">
              New partner enrollments and referral redemptions are currently turned OFF by the site
              administrator. Existing balances remain safely recorded.
            </p>
          </div>
        </div>
      )}

      {/* Program Highlights Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.08]">
        <div className="bg-[#0E1420] p-4 sm:p-5">
          <div className="text-xs text-slate-400">Reward / Referral</div>
          <div className="mt-1 font-mono text-xl sm:text-2xl font-bold text-[#00E5FF] tabular-nums">
            ${affiliateConfig.rewardPerReferralUsd.toFixed(0)}
          </div>
        </div>
        <div className="bg-[#0E1420] p-4 sm:p-5">
          <div className="text-xs text-slate-400">Recurring Share</div>
          <div className="mt-1 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
            {affiliateConfig.commissionPercent}%
          </div>
        </div>
        <div className="bg-[#0E1420] p-4 sm:p-5">
          <div className="text-xs text-slate-400">Friend Welcome Bonus</div>
          <div className="mt-1 font-mono text-xl sm:text-2xl font-bold text-[#A78BFA] tabular-nums">
            +{affiliateConfig.signupBonusDays}d Pro
          </div>
        </div>
        <div className="bg-[#0E1420] p-4 sm:p-5">
          <div className="text-xs text-slate-400">Approval Mode</div>
          <div className="mt-1 text-sm sm:text-base font-semibold text-white capitalize">
            {affiliateConfig.approvalMode === 'automatic'
              ? 'Automatic (Instant)'
              : 'Manual Admin Review'}
          </div>
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 p-4 text-xs text-[#00E5FF]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {!isSignedInVerified ? (
        <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-semibold text-white">
                Sign in to get your personal invite link
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 max-w-xl leading-relaxed">
                {affiliateConfig.termsSummary}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="min-h-[44px] shrink-0 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#0A0E17] hover:brightness-110"
            >
              Sign In / Create Account
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/[0.07] pt-5 text-xs">
            <div className="rounded-xl border border-white/[0.06] bg-[#090D16] p-4 space-y-1">
              <div className="font-semibold text-[#00E5FF]">1. Activate Your Code</div>
              <p className="text-slate-400 leading-relaxed">
                Pick a custom invite code like ALEX2026 or generate one automatically.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-[#090D16] p-4 space-y-1">
              <div className="font-semibold text-[#A78BFA]">2. Share Anywhere</div>
              <p className="text-slate-400 leading-relaxed">
                Send your link to friends, viewers, or social followers.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-[#090D16] p-4 space-y-1">
              <div className="font-semibold text-white">3. Withdraw or Redeem</div>
              <p className="text-slate-400 leading-relaxed">
                Cash out via Crypto, Bank transfer, or convert rewards to ZenoPass Pro.
              </p>
            </div>
          </div>
        </section>
      ) : !myPartner ? (
        <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-semibold text-white">
                {affiliateConfig.approvalMode === 'automatic'
                  ? 'Activate Your Instant Affiliate Link'
                  : 'Apply to Join the Affiliate Program'}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {affiliateConfig.approvalMode === 'automatic'
                  ? 'Automatic approval is ON — your referral code goes live immediately.'
                  : 'Manual review is active — submit below and an admin will approve your partner status.'}
              </p>
            </div>
            <span className="text-xs font-mono text-[#00E5FF]">
              {userUsername ? `@${userUsername}` : userDisplayName || 'Verified Member'}
            </span>
          </div>

          <form onSubmit={handleJoinSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="aff-custom-code"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Preferred Invite Code (Optional)
              </label>
              <input
                id="aff-custom-code"
                type="text"
                maxLength={20}
                value={preferredCode}
                onChange={(e) => setPreferredCode(normalizeRefCode(e.target.value))}
                placeholder="Leave blank to auto-generate (e.g. ZENO88)"
                className="h-11 w-full rounded-xl border border-white/10 bg-[#090D16] px-3.5 text-xs font-mono text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="aff-payout-method"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Preferred Reward Payout Method
              </label>
              <select
                id="aff-payout-method"
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value as AffiliatePayoutMethod)}
                className="zeno-select h-11 w-full rounded-xl border border-white/10 bg-[#090D16] px-3.5 text-xs text-white focus:border-[#00E5FF]/60 focus:outline-none"
              >
                <option value="crypto">Crypto (USDT / BTC / ETH)</option>
                <option value="manual">Manual Bank / Wire Transfer</option>
                <option value="credit">ZenoPass Pro Account Credit</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="aff-payout-addr"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Payout Wallet or Transfer Details (Optional)
              </label>
              <input
                id="aff-payout-addr"
                type="text"
                maxLength={160}
                value={payoutAddress}
                onChange={(e) => setPayoutAddress(e.target.value)}
                placeholder="USDT TRC20 wallet or bank account tag"
                className="h-11 w-full rounded-xl border border-white/10 bg-[#090D16] px-3.5 text-xs font-mono text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="aff-channel"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Where will you share? (Optional)
              </label>
              <input
                id="aff-channel"
                type="text"
                maxLength={160}
                value={promotionChannel}
                onChange={(e) => setPromotionChannel(e.target.value)}
                placeholder="Friends, YouTube, Telegram, Blog..."
                className="h-11 w-full rounded-xl border border-white/10 bg-[#090D16] px-3.5 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-xs text-slate-400">{affiliateConfig.termsSummary}</p>
              <button
                type="submit"
                disabled={!affiliateConfig.programEnabled || busyAction === 'join'}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] px-6 text-xs sm:text-sm font-semibold text-[#0A0E17] hover:brightness-110 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {busyAction === 'join'
                    ? 'Submitting...'
                    : affiliateConfig.approvalMode === 'automatic'
                      ? 'Activate Affiliate Link Now'
                      : 'Submit Partner Application'}
                </span>
              </button>
            </div>
          </form>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Partner Status & Share Link Card */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                    myPartner.status === 'approved'
                      ? 'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]'
                      : myPartner.status === 'rejected'
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                        : 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                  }`}
                >
                  {myPartner.status === 'approved' ? (
                    <CheckCircle2 className="h-5 w-5" />
                  ) : myPartner.status === 'rejected' ? (
                    <XCircle className="h-5 w-5" />
                  ) : (
                    <Clock className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <div className="text-sm sm:text-base font-semibold text-white">
                    Partner Status:{' '}
                    <span
                      className={
                        myPartner.status === 'approved'
                          ? 'text-[#00E5FF]'
                          : myPartner.status === 'rejected'
                            ? 'text-rose-300'
                            : 'text-amber-300'
                      }
                    >
                      {myPartner.status === 'approved'
                        ? 'Approved & Active'
                        : myPartner.status === 'rejected'
                          ? 'Declined'
                          : 'Pending Admin Approval'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Mode: {myPartner.approvalType === 'automatic' ? 'Auto-Approved' : 'Manual Review'}
                    {myPartner.adminNote ? ` · Note: ${myPartner.adminNote}` : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPrefsOpen((v) => !v)}
                className="inline-flex min-h-[38px] items-center gap-1.5 self-start sm:self-auto rounded-xl border border-white/10 bg-[#090D16] px-3.5 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40"
              >
                <span>Payout Preferences</span>
                {prefsOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>

            {prefsOpen && (
              <form
                onSubmit={handleSavePrefs}
                className="rounded-xl border border-white/[0.08] bg-[#090D16] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
              >
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Payout Method</label>
                  <select
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value as AffiliatePayoutMethod)}
                    className="zeno-select h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white"
                  >
                    <option value="crypto">Crypto</option>
                    <option value="manual">Manual Bank / Wire</option>
                    <option value="credit">Pro Account Credit</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Wallet / Destination
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={payoutAddress}
                    onChange={(e) => setPayoutAddress(e.target.value)}
                    placeholder="Wallet or transfer tag"
                    className="h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs font-mono text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyAction === 'prefs'}
                  className="min-h-[40px] rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300"
                >
                  {busyAction === 'prefs' ? 'Saving...' : 'Save Preferences'}
                </button>
              </form>
            )}

            {/* Share Code & Invite Link */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
              <div className="md:col-span-4 rounded-xl border border-white/[0.08] bg-[#090D16] p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-400">Your Referral Code</div>
                  <div className="font-mono text-base font-bold text-[#00E5FF] tracking-wider truncate">
                    {myPartner.referralCode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(myPartner.referralCode, 'code')}
                  aria-label="Copy referral code"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0E1420] text-slate-300 hover:text-[#00E5FF]"
                >
                  {copiedCode ? <Check className="h-4 w-4 text-[#00E5FF]" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>

              <div className="md:col-span-8 rounded-xl border border-white/[0.08] bg-[#090D16] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Link2 className="h-3 w-3 text-[#A78BFA]" />
                    <span>Direct Invite Link</span>
                  </div>
                  <div className="font-mono text-xs text-slate-200 truncate">{referralUrl}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy(referralUrl, 'link')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#0E1420] px-3 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareInvite()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3.5 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Earnings Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="rounded-xl border border-white/[0.06] bg-[#090D16] p-3.5">
                <div className="text-[11px] text-slate-400">Invited Signups</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-white tabular-nums">
                  {myReferrals.length}
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-[#090D16] p-3.5">
                <div className="text-[11px] text-slate-400">Approved Rewards</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#00E5FF] tabular-nums">
                  ${approvedEarningsUsd.toFixed(2)}
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-[#090D16] p-3.5">
                <div className="text-[11px] text-slate-400">Pending Review</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-amber-300 tabular-nums">
                  ${pendingEarningsUsd.toFixed(2)}
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-[#090D16] p-3.5">
                <div className="text-[11px] text-slate-400">Available to Withdraw</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-emerald-300 tabular-nums">
                  ${availableBalanceUsd.toFixed(2)}
                </div>
              </div>
            </div>
          </section>

          {/* Request Payout Section */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Wallet className="h-4 w-4 text-[#00E5FF]" />
                <h3 className="font-display text-base font-semibold text-white">
                  Request Affiliate Payout
                </h3>
              </div>
              <span className="text-xs font-mono text-slate-400">
                Min threshold: ${affiliateConfig.minPayoutUsd.toFixed(2)}
              </span>
            </div>

            <form
              onSubmit={handleRequestPayoutSubmit}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-3">
                <label className="block text-[11px] text-slate-400 mb-1">Amount (USD)</label>
                <input
                  type="number"
                  min={affiliateConfig.minPayoutUsd}
                  step="0.5"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder={`${Math.max(affiliateConfig.minPayoutUsd, availableBalanceUsd).toFixed(0)}`}
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] text-slate-400 mb-1">Method</label>
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value as AffiliatePayoutMethod)}
                  className="zeno-select h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white"
                >
                  <option value="crypto">Crypto Transfer</option>
                  <option value="manual">Manual Bank / Wise</option>
                  <option value="credit">Pro Plan Credit</option>
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] text-slate-400 mb-1">
                  Destination Wallet / Account
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={payoutDest}
                  onChange={(e) => setPayoutDest(e.target.value)}
                  placeholder={
                    payoutMethod === 'credit'
                      ? 'Apply to my Pro account'
                      : 'USDT address or Bank / IBAN'
                  }
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={
                    myPartner.status !== 'approved' ||
                    availableBalanceUsd < affiliateConfig.minPayoutUsd ||
                    busyAction === 'payout'
                  }
                  className="w-full min-h-[40px] rounded-xl bg-[#00E5FF] px-3 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300 disabled:opacity-50"
                >
                  {busyAction === 'payout' ? 'Sending...' : 'Withdraw'}
                </button>
              </div>
            </form>
          </section>

          {/* Referred Users List */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#A78BFA]" />
                <h3 className="font-display text-base font-semibold text-white">
                  Referred Friends Activity
                </h3>
              </div>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {myReferrals.length} total
              </span>
            </div>

            {myReferrals.length === 0 ? (
              <div className="p-6 text-center text-xs sm:text-sm text-slate-400">
                No referred signups yet. Share your link above to start earning!
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {myReferrals.map((ref) => (
                  <li
                    key={ref.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5"
                  >
                    <div>
                      <div className="text-xs sm:text-sm font-medium text-white">
                        {ref.referredEmail}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        Reward: ${ref.rewardUsd.toFixed(2)} · +{ref.bonusDays}d friend bonus · Mode:{' '}
                        {ref.approvalType}
                      </div>
                      {ref.adminNote && (
                        <div className="text-xs text-slate-300 mt-0.5">Note: {ref.adminNote}</div>
                      )}
                    </div>
                    <span
                      className={`text-xs font-semibold capitalize shrink-0 ${
                        ref.status === 'approved'
                          ? 'text-[#00E5FF]'
                          : ref.status === 'rejected'
                            ? 'text-rose-300'
                            : 'text-amber-300'
                      }`}
                    >
                      {ref.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Payout History */}
          {myPayouts.length > 0 && (
            <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
                <h3 className="font-display text-base font-semibold text-white">Payout History</h3>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {myPayouts.length} requests
                </span>
              </div>
              <ul className="divide-y divide-white/[0.06]">
                {myPayouts.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5"
                  >
                    <div>
                      <div className="text-xs sm:text-sm font-medium text-white">
                        ${p.amountUsd.toFixed(2)} via{' '}
                        <span className="capitalize text-[#00E5FF]">{p.method}</span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate">
                        Destination: {p.destination}
                      </div>
                      {p.adminNote && (
                        <div className="text-xs text-slate-300 mt-0.5">Admin: {p.adminNote}</div>
                      )}
                    </div>
                    <span
                      className={`text-xs font-semibold capitalize shrink-0 ${
                        p.status === 'approved'
                          ? 'text-[#00E5FF]'
                          : p.status === 'rejected'
                            ? 'text-rose-300'
                            : 'text-amber-300'
                      }`}
                    >
                      {p.status}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* Redeem a Friend's Invite Code Card (if signed in & not yet referred) */}
      {isSignedInVerified && !myInboundReferral && affiliateConfig.programEnabled && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#7C3AED]/40 bg-[#7C3AED]/15 text-[#C4B5FD]">
              <Gift className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">Have a friend&apos;s invite code?</h3>
              <p className="text-xs text-slate-400">
                Enter their referral code below to claim your +{affiliateConfig.signupBonusDays}-day
                Pro welcome bonus.
              </p>
            </div>
          </div>

          <form onSubmit={handleClaimFriendCode} className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={friendCodeInput}
              onChange={(e) => setFriendCodeInput(normalizeRefCode(e.target.value))}
              placeholder="FRIEND2026"
              maxLength={20}
              className="h-10 w-40 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono text-white placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={!friendCodeInput.trim() || busyAction === 'claim'}
              className="min-h-[40px] rounded-xl bg-[#7C3AED] px-4 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-50"
            >
              {busyAction === 'claim' ? 'Applying...' : 'Apply Code'}
            </button>
          </form>
        </section>
      )}

      {isSignedInVerified && myInboundReferral && (
        <div className="rounded-xl border border-white/[0.08] bg-[#0E1420] px-4 py-3 text-xs text-slate-300 flex items-center justify-between gap-2">
          <span>
            Referred by code <strong className="font-mono text-[#00E5FF]">{myInboundReferral.referrerCode}</strong>{' '}
            (+{myInboundReferral.bonusDays}d Pro bonus)
          </span>
          <span
            className={`font-semibold capitalize ${
              myInboundReferral.status === 'approved'
                ? 'text-[#00E5FF]'
                : myInboundReferral.status === 'rejected'
                  ? 'text-rose-300'
                  : 'text-amber-300'
            }`}
          >
            {myInboundReferral.status}
          </span>
        </div>
      )}
    </div>
  );
};
