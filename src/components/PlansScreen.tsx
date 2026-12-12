import React, { useEffect, useMemo, useState } from 'react';
import {
  AtSign,
  Banknote,
  Bitcoin,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  KeyRound,
  Laptop,
  LogOut,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  UserCheck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  checkUsernameAvailable,
  isValidUsernameFormat,
  lookupPromoCoupon,
  normalizeCouponCode,
  normalizeUsername,
  redeemPromoCouponUse,
} from '../services/vpnDataService';
import {
  AccountPlan,
  BillingCycle,
  PaymentConfig,
  PaymentMethodType,
  PaymentRequestRecord,
  PromoCouponRecord,
} from '../types/vpn';

interface PlansScreenProps {
  currentPlan: AccountPlan;
  billingCycle: BillingCycle;
  userUid: string | null;
  userEmail: string | null;
  userName: string | null;
  username: string | null;
  isSignedInVerified: boolean;
  isAdmin: boolean;
  paymentConfig: PaymentConfig;
  myPaymentRequests: PaymentRequestRecord[];
  upgradePromptTrigger?: number;
  onChangeBillingCycle: (cycle: BillingCycle) => void;
  onUpdatePlan: (plan: AccountPlan) => Promise<void>;
  onSaveProfileIdentity: (params: { displayName: string; username: string }) => Promise<void>;
  onSendPasswordReset: () => Promise<void>;
  onSubmitPaymentRequest: (params: {
    method: 'crypto' | 'manual';
    assetLabel: string;
    billingCycle: BillingCycle;
    amountUsd: number;
    transactionRef: string;
    note: string;
  }) => Promise<void>;
  onOpenAuth: () => void;
  onNavigateAffiliate?: () => void;
  onSignOut: () => Promise<void>;
}

type CryptoAsset = 'USDT (TRC20)' | 'BTC' | 'ETH';

interface ActiveDevice {
  id: string;
  name: string;
  platform: 'desktop' | 'mobile';
  protocol: string;
  lastActive: string;
}

export const PlansScreen: React.FC<PlansScreenProps> = ({
  currentPlan,
  billingCycle,
  userUid,
  userEmail,
  userName,
  username,
  isSignedInVerified,
  isAdmin,
  paymentConfig,
  myPaymentRequests,
  upgradePromptTrigger = 0,
  onChangeBillingCycle,
  onUpdatePlan,
  onSaveProfileIdentity,
  onSendPasswordReset,
  onSubmitPaymentRequest,
  onOpenAuth,
  onNavigateAffiliate,
  onSignOut,
}) => {
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('card');
  const [cryptoAsset, setCryptoAsset] = useState<CryptoAsset>('USDT (TRC20)');
  const [txRef, setTxRef] = useState('');
  const [payerNote, setPayerNote] = useState('');
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<PromoCouponRecord | null>(null);
  const [couponStatus, setCouponStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [confirmationNote, setConfirmationNote] = useState<string | null>(null);

  const [nameDraft, setNameDraft] = useState(userName || '');
  const [handleDraft, setHandleDraft] = useState(username || '');
  const [identitySaving, setIdentitySaving] = useState(false);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [handleHint, setHandleHint] = useState<{ available?: boolean; text: string } | null>(null);

  useEffect(() => {
    setNameDraft(userName || '');
  }, [userName]);

  useEffect(() => {
    setHandleDraft(username || '');
  }, [username]);

  useEffect(() => {
    if (!isSignedInVerified) return;
    const clean = normalizeUsername(handleDraft);
    if (!clean) {
      setHandleHint(null);
      return;
    }
    if (!isValidUsernameFormat(clean)) {
      setHandleHint({
        available: false,
        text: 'Use 3–24 lowercase letters, numbers, or underscores (_).',
      });
      return;
    }
    if (clean === username) {
      setHandleHint({ available: true, text: `Current handle: @${clean}` });
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const check = await checkUsernameAvailable(clean, userUid || undefined);
      if (cancelled) return;
      setHandleHint({
        available: check.available,
        text: check.available
          ? `@${check.normalized} is available!`
          : check.reason || 'That @username is already taken.',
      });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [handleDraft, isSignedInVerified, userUid, username]);
  const [devices, setDevices] = useState<ActiveDevice[]>([
    {
      id: 'dev-1',
      name: 'Current Browser Session',
      platform: 'desktop',
      protocol: 'WireGuard Web',
      lastActive: 'Active now',
    },
    {
      id: 'dev-2',
      name: 'iPhone 16 Pro · iOS 20',
      platform: 'mobile',
      protocol: 'WireGuard Mobile',
      lastActive: '2 hours ago',
    },
  ]);

  const enabledMethods = useMemo(() => {
    const list: Array<{ id: PaymentMethodType; label: string; icon: React.ReactNode }> = [];
    if (paymentConfig.cardEnabled) {
      list.push({ id: 'card', label: 'Card', icon: <CreditCard className="h-3.5 w-3.5" /> });
    }
    if (paymentConfig.walletEnabled) {
      list.push({ id: 'wallet', label: 'Wallet Pay', icon: <Wallet className="h-3.5 w-3.5" /> });
    }
    if (paymentConfig.cryptoEnabled) {
      list.push({ id: 'crypto', label: 'Crypto', icon: <Bitcoin className="h-3.5 w-3.5" /> });
    }
    if (paymentConfig.manualEnabled) {
      list.push({ id: 'manual', label: 'Manual', icon: <Banknote className="h-3.5 w-3.5" /> });
    }
    return list;
  }, [paymentConfig]);

  useEffect(() => {
    if (enabledMethods.length > 0 && !enabledMethods.some((m) => m.id === paymentMethod)) {
      setPaymentMethod(enabledMethods[0].id);
    }
  }, [enabledMethods, paymentMethod]);

  useEffect(() => {
    if (upgradePromptTrigger > 0 && currentPlan !== 'pro') {
      setUpgradeModalOpen(true);
    }
  }, [upgradePromptTrigger, currentPlan]);

  useEffect(() => {
    if (!upgradeModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing) {
        setUpgradeModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [upgradeModalOpen, isProcessing]);

  const isPro = currentPlan === 'pro';
  const monthlyPrice = paymentConfig.monthlyPriceUsd;
  const yearlyPrice = paymentConfig.yearlyPriceUsd;
  const yearlyMonthlyEquiv = (yearlyPrice / 12).toFixed(2);
  const savingsPct =
    monthlyPrice > 0
      ? Math.max(0, Math.round((1 - yearlyPrice / (monthlyPrice * 12)) * 100))
      : 42;

  const baseAmount = billingCycle === 'yearly' ? yearlyPrice : monthlyPrice;
  const activeAmount = appliedCoupon
    ? Number(Math.max(0, baseAmount * (1 - appliedCoupon.discountPercent / 100)).toFixed(2))
    : baseAmount;
  const proMonthlyDisplay =
    billingCycle === 'yearly' ? `$${yearlyMonthlyEquiv}` : `$${monthlyPrice.toFixed(2)}`;
  const proBillingCaption =
    billingCycle === 'yearly'
      ? `Billed $${yearlyPrice.toFixed(2)} annually · Save ${savingsPct}%`
      : 'Billed monthly · Cancel anytime';

  const activeCryptoAddress =
    cryptoAsset === 'BTC'
      ? paymentConfig.btcAddress
      : cryptoAsset === 'ETH'
        ? paymentConfig.ethAddress
        : paymentConfig.usdtTrc20Address;

  const handleCopyAddress = async () => {
    if (!activeCryptoAddress) return;
    try {
      await navigator.clipboard.writeText(activeCryptoAddress);
    } catch {
      // ignore clipboard fallback
    }
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1800);
  };

  const handleApplyCoupon = async () => {
    const clean = normalizeCouponCode(couponInput);
    setCouponInput(clean);
    if (!clean) {
      setAppliedCoupon(null);
      setCouponStatus({ ok: false, text: 'Enter a promo code first.' });
      return;
    }
    setCheckingCoupon(true);
    setCouponStatus(null);
    try {
      const result = await lookupPromoCoupon(clean);
      if (result.valid && result.coupon) {
        setAppliedCoupon(result.coupon);
        setCouponStatus({
          ok: true,
          text: `${result.coupon.code} applied — ${result.coupon.discountPercent}% OFF`,
        });
      } else {
        setAppliedCoupon(null);
        setCouponStatus({ ok: false, text: result.reason || 'Invalid coupon code.' });
      }
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleConfirmUpgrade = async () => {
    setModalError(null);
    if (enabledMethods.length === 0) return;

    if (paymentMethod === 'crypto' || paymentMethod === 'manual') {
      if (!isSignedInVerified) {
        setModalError('Please sign in with a verified account to submit crypto or manual payment proof.');
        return;
      }
      if (txRef.trim().length < 3) {
        setModalError(
          paymentMethod === 'crypto'
            ? 'Enter your blockchain transaction hash (TXID) of at least 3 characters.'
            : 'Enter your bank/transfer reference ID of at least 3 characters.'
        );
        return;
      }

      setIsProcessing(true);
      try {
        const couponTag = appliedCoupon
          ? ` [Coupon: ${appliedCoupon.code} -${appliedCoupon.discountPercent}%]`
          : '';
        await onSubmitPaymentRequest({
          method: paymentMethod,
          assetLabel: paymentMethod === 'crypto' ? cryptoAsset : 'Bank / Manual',
          billingCycle,
          amountUsd: activeAmount,
          transactionRef: txRef.trim(),
          note: `${payerNote.trim()}${couponTag}`.trim(),
        });
        if (appliedCoupon) {
          try {
            await redeemPromoCouponUse(appliedCoupon);
          } catch {
            // do not block already-submitted payment proof if redemption race occurred
          }
        }
        setTxRef('');
        setPayerNote('');
        setAppliedCoupon(null);
        setCouponInput('');
        setCouponStatus(null);
        setUpgradeModalOpen(false);
        setConfirmationNote(
          'Payment proof submitted! An administrator will review and activate ZenoPass Pro shortly.'
        );
      } catch (err: unknown) {
        setModalError(err instanceof Error ? err.message : 'Unable to submit payment request.');
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    setIsProcessing(true);
    try {
      if (appliedCoupon && isSignedInVerified) {
        try {
          await redeemPromoCouponUse(appliedCoupon);
        } catch {
          // ignore if anonymous or race
        }
      }
      await onUpdatePlan('pro');
      setAppliedCoupon(null);
      setCouponInput('');
      setCouponStatus(null);
      setUpgradeModalOpen(false);
      setConfirmationNote('ZenoPass Pro is now active on your account.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSwitchToFreemium = async () => {
    await onUpdatePlan('freemium');
    setConfirmationNote('Account switched to Freemium tier.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            Plans, Billing &amp; Devices
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            Free VPN countries for everyone · Upgrade to Pro via Card, Wallet, Crypto, or Manual
            transfer.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#0E1420] p-1 self-start sm:self-auto"
          role="tablist"
          aria-label="Billing cycle"
        >
          <button
            type="button"
            role="tab"
            aria-selected={billingCycle === 'monthly'}
            onClick={() => onChangeBillingCycle('monthly')}
            className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              billingCycle === 'monthly'
                ? 'bg-white/10 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={billingCycle === 'yearly'}
            onClick={() => onChangeBillingCycle('yearly')}
            className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
              billingCycle === 'yearly'
                ? 'bg-[#7C3AED] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>Yearly</span>
            <span className="font-mono text-[11px] text-[#00E5FF]">Save {savingsPct}%</span>
          </button>
        </div>
      </div>

      {/* Account Overview Strip */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#090D16] text-[#00E5FF]">
            <UserCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
              <span className="truncate">
                {isSignedInVerified ? userName || 'Member' : 'Guest Session (Not Signed In)'}
              </span>
              {isSignedInVerified && username && (
                <span className="font-mono text-xs text-[#00E5FF]">@{username}</span>
              )}
              {isSignedInVerified && userEmail && (
                <span className="text-xs font-normal text-slate-400 truncate">({userEmail})</span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
              <span className={isPro ? 'text-[#00E5FF] font-medium' : 'text-slate-300 font-medium'}>
                {isPro ? 'ZenoPass Pro' : 'Free VPN Plan'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {devices.length} of {isPro ? '10' : '1'} device slots
              </span>
              {isAdmin && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#A78BFA] font-medium">Admin Privileges</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
          {isPro && (
            <button
              type="button"
              onClick={handleSwitchToFreemium}
              className="min-h-[44px] sm:min-h-[40px] rounded-xl border border-white/10 bg-[#090D16] px-4 py-2 text-xs font-medium text-slate-300 hover:border-white/25 hover:text-white"
            >
              Reset to Free Tier
            </button>
          )}

          {isSignedInVerified ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#090D16] px-4 py-2 text-xs font-medium text-slate-300 hover:border-rose-500/40 hover:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[44px] sm:min-h-[40px] rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300"
            >
              Sign In / Register Username
            </button>
          )}
        </div>
      </section>

      {/* Account Username & Profile Editor */}
      {isSignedInVerified && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Your Public @Username &amp; Account Profile
              </h3>
              <p className="text-xs text-slate-400">
                Register or update your unique @username handle across ZenoPass apps and support tickets.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                setIdentityError(null);
                try {
                  await onSendPasswordReset();
                  setConfirmationNote(`Password reset email sent to ${userEmail}.`);
                } catch (err: unknown) {
                  setIdentityError(err instanceof Error ? err.message : 'Unable to send reset email.');
                }
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 self-start sm:self-auto rounded-lg border border-white/10 bg-[#090D16] px-3 text-xs font-medium text-slate-300 hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Send Password Reset</span>
            </button>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setIdentityError(null);
              const cleanName = nameDraft.trim();
              const cleanHandle = normalizeUsername(handleDraft);
              if (!cleanName) {
                setIdentityError('Display name cannot be empty.');
                return;
              }
              if (cleanHandle && !isValidUsernameFormat(cleanHandle)) {
                setIdentityError(
                  'Username must be 3–24 characters using lowercase letters, numbers, or underscores (_).'
                );
                return;
              }
              setIdentitySaving(true);
              try {
                await onSaveProfileIdentity({ displayName: cleanName, username: cleanHandle });
                setConfirmationNote(
                  cleanHandle
                    ? `Profile saved! Your username is @${cleanHandle}.`
                    : 'Display name updated.'
                );
              } catch (err: unknown) {
                setIdentityError(err instanceof Error ? err.message : 'Unable to save profile.');
              } finally {
                setIdentitySaving(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start"
          >
            <div className="sm:col-span-4">
              <label htmlFor="profile-display-name" className="block text-xs text-slate-400 mb-1.5">
                Display Name
              </label>
              <input
                id="profile-display-name"
                type="text"
                maxLength={80}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="Your display name"
                className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs text-white focus:border-[#00E5FF]/60 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-5">
              <label htmlFor="profile-username" className="block text-xs text-slate-400 mb-1.5">
                Unique @Username
              </label>
              <div className="relative">
                <AtSign className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#00E5FF]" />
                <input
                  id="profile-username"
                  type="text"
                  maxLength={24}
                  value={handleDraft}
                  onChange={(e) => setHandleDraft(normalizeUsername(e.target.value))}
                  placeholder="your_username"
                  className="h-10 w-full rounded-xl border border-white/10 bg-[#090D16] pl-8 pr-3 text-xs font-mono text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
                />
              </div>
              {handleHint && (
                <div
                  className={`mt-1 text-[11px] ${
                    handleHint.available ? 'text-[#00E5FF]' : 'text-rose-300'
                  }`}
                >
                  {handleHint.text}
                </div>
              )}
            </div>

            <div className="sm:col-span-3 sm:pt-6">
              <button
                type="submit"
                disabled={identitySaving}
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 text-xs font-semibold text-[#0A0E17] hover:bg-cyan-300 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{identitySaving ? 'Saving...' : 'Save Profile'}</span>
              </button>
            </div>
          </form>

          {identityError && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
              {identityError}
            </div>
          )}
        </section>
      )}

      {confirmationNote && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/[0.08] px-4 py-3 text-sm text-[#00E5FF]"
        >
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{confirmationNote}</span>
          </div>
          <button
            type="button"
            onClick={() => setConfirmationNote(null)}
            aria-label="Dismiss message"
            className="text-cyan-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Comparison Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0E1420] p-6 sm:p-7">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-white">Free VPN</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Worldwide free access across major continents
                </p>
              </div>
              {!isPro && <span className="text-xs font-medium text-[#00E5FF]">Current Plan</span>}
            </div>

            <div className="mt-6 flex items-baseline gap-1.5">
              <span className="font-display text-4xl font-bold text-white tabular-nums">$0</span>
              <span className="text-sm text-slate-400">/ month</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Free forever · Up to {paymentConfig.freeUserSpeedCapMbps} Mbps throughput cap
            </p>

            <ul className="mt-6 space-y-3 border-t border-white/[0.07] pt-6 text-sm text-slate-300">
              <li className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-slate-400" />
                <span>6 Free global countries (US, Germany, Netherlands, Brazil, Singapore, Japan)</span>
              </li>
              <li className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-slate-400" />
                <span>1 simultaneous encrypted device</span>
              </li>
              <li className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-slate-400" />
                <span>Live Speed Check &amp; Real IP Inspector</span>
              </li>
              <li className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-slate-400" />
                <span>WireGuard &amp; OpenVPN protocol support</span>
              </li>
            </ul>
          </div>

          <div className="mt-8 pt-4">
            <button
              type="button"
              disabled={!isPro}
              onClick={handleSwitchToFreemium}
              className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#090D16] px-4 py-2.5 text-sm font-medium text-slate-300 disabled:opacity-50 hover:border-white/25 hover:text-white transition-colors"
            >
              {isPro ? 'Switch to Free Tier' : 'Active Plan'}
            </button>
          </div>
        </div>

        <div
          className={`flex flex-col justify-between rounded-2xl border p-6 sm:p-7 ${
            isPro
              ? 'border-[#00E5FF]/60 bg-gradient-to-b from-[#132235] to-[#0E1420]'
              : 'border-[#7C3AED]/60 bg-gradient-to-b from-[#1A1632] to-[#0E1420]'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-white">ZenoPass Pro</h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  All global Paid countries, 10 Gbps unthrottled &amp; Multi-Hop
                </p>
              </div>
              <span className="text-xs font-medium text-[#00E5FF]">
                {isPro ? 'Active Plan' : billingCycle === 'yearly' ? `Save ${savingsPct}%` : 'Recommended'}
              </span>
            </div>

            <div className="mt-6 flex items-baseline gap-1.5">
              <span className="font-display text-4xl font-bold text-white tabular-nums">
                {proMonthlyDisplay}
              </span>
              <span className="text-sm text-slate-300">/ month</span>
            </div>
            <p className="mt-1 text-xs text-[#00E5FF] font-mono">{proBillingCaption}</p>

            <ul className="mt-6 space-y-3 border-t border-white/[0.08] pt-6 text-sm text-slate-200">
              <li className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                <span>Every country unlocked worldwide (UK, Switzerland, UAE, India, Korea &amp; more)</span>
              </li>
              <li className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                <span>Unthrottled 10 Gbps speed + 10 simultaneous desktop &amp; mobile devices</span>
              </li>
              <li className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                <span>Multi-Hop Double VPN &amp; ZenoStealth anti-DPI obfuscation</span>
              </li>
              <li className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                <span>
                  Enabled methods:{' '}
                  {enabledMethods.length > 0
                    ? enabledMethods.map((m) => m.label).join(' · ')
                    : 'Paused by Admin'}
                </span>
              </li>
            </ul>
          </div>

          <div className="mt-8 pt-4">
            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setUpgradeModalOpen(true);
              }}
              disabled={isPro}
              className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                isPro
                  ? 'border border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF] cursor-default'
                  : 'bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] text-[#0A0E17] hover:brightness-110'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              <span>{isPro ? 'Pro Active on Account' : 'Upgrade to ZenoPass Pro'}</span>
            </button>
          </div>
        </div>
      </section>

      {onNavigateAffiliate && (
        <section className="rounded-2xl border border-[#7C3AED]/30 bg-[#0E1420] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-white">
              Invite Friends &amp; Earn Affiliate Rewards
            </div>
            <p className="text-xs text-slate-400">
              Share your ZenoPass referral link to earn cash rewards or Pro credits.
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateAffiliate}
            className="min-h-[40px] shrink-0 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20"
          >
            Open Affiliate &amp; Refer Hub
          </button>
        </section>
      )}

      {/* Submitted Crypto / Manual Payment Requests */}
      {myPaymentRequests.length > 0 && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
            <h3 className="font-display text-base font-semibold text-white">
              Crypto &amp; Manual Payment Verification Status
            </h3>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {myPaymentRequests.length} submitted
            </span>
          </div>

          <ul className="divide-y divide-white/[0.06]">
            {myPaymentRequests.map((req) => (
              <li
                key={req.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-white">
                    <span className="capitalize">{req.method}</span>
                    <span className="text-slate-500">·</span>
                    <span>{req.assetLabel}</span>
                    <span className="text-slate-500">·</span>
                    <span className="font-mono text-[#00E5FF]">${req.amountUsd.toFixed(2)}</span>
                    <span className="text-xs text-slate-400 capitalize">({req.billingCycle})</span>
                  </div>
                  <div className="text-xs font-mono text-slate-400 truncate">
                    Ref: {req.transactionRef}
                  </div>
                  {req.adminNote && (
                    <div className="text-xs text-slate-300">Admin note: {req.adminNote}</div>
                  )}
                </div>

                <div className="inline-flex items-center gap-1.5 text-xs font-semibold shrink-0">
                  {req.status === 'approved' ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-[#00E5FF]" />
                      <span className="text-[#00E5FF]">Approved</span>
                    </>
                  ) : req.status === 'rejected' ? (
                    <>
                      <XCircle className="h-4 w-4 text-rose-400" />
                      <span className="text-rose-300">Rejected</span>
                    </>
                  ) : (
                    <>
                      <Clock className="h-4 w-4 text-amber-400" />
                      <span className="text-amber-300">Pending Review</span>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Active Devices Section */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <h3 className="font-display text-base font-semibold text-white">Connected Devices</h3>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {devices.length} registered
          </span>
        </div>

        <ul className="divide-y divide-white/[0.06]">
          {devices.map((dev) => (
            <li key={dev.id} className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#090D16] text-slate-300">
                  {dev.platform === 'mobile' ? (
                    <Smartphone className="h-4 w-4" />
                  ) : (
                    <Laptop className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <div className="text-sm font-medium text-white">{dev.name}</div>
                  <div className="text-xs text-slate-400">
                    {dev.protocol} · {dev.lastActive}
                  </div>
                </div>
              </div>

              {dev.id !== 'dev-1' && (
                <button
                  type="button"
                  onClick={() => setDevices((prev) => prev.filter((d) => d.id !== dev.id))}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:border-rose-500/40 hover:text-rose-300"
                >
                  Revoke
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* Upgrade Checkout Modal */}
      {upgradeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upgrade-modal-title"
          onClick={() => !isProcessing && setUpgradeModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#0E1420] shadow-2xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-5">
              <div>
                <h3 id="upgrade-modal-title" className="font-display text-lg font-bold text-white">
                  Upgrade to ZenoPass Pro
                </h3>
                <p className="text-xs text-slate-400">
                  Choose an admin-enabled payment gateway below
                </p>
              </div>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => setUpgradeModalOpen(false)}
                aria-label="Close upgrade modal"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#090D16] text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onChangeBillingCycle('monthly')}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    billingCycle === 'monthly'
                      ? 'border-[#00E5FF] bg-[#00E5FF]/10'
                      : 'border-white/10 bg-[#090D16] hover:border-white/25'
                  }`}
                >
                  <div className="text-xs text-slate-400">Monthly Plan</div>
                  <div className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
                    ${monthlyPrice.toFixed(2)} / mo
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeBillingCycle('yearly')}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    billingCycle === 'yearly'
                      ? 'border-[#00E5FF] bg-[#00E5FF]/10'
                      : 'border-white/10 bg-[#090D16] hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Yearly Plan</span>
                    <span className="font-medium text-[#00E5FF]">Save {savingsPct}%</span>
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
                    ${yearlyPrice.toFixed(2)} / yr
                  </div>
                </button>
              </div>

              {enabledMethods.length === 0 ? (
                <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 p-4 text-xs text-amber-200 leading-relaxed">
                  All checkout payment methods are currently turned off by the site administrator.
                  Please check back soon or contact support.
                </div>
              ) : (
                <>
                  {/* Promo / Discount Coupon Field */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#090D16] p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                        <Tag className="h-3.5 w-3.5 text-[#00E5FF]" />
                        <span>Promo / Discount Code</span>
                      </span>
                      {appliedCoupon && (
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedCoupon(null);
                            setCouponInput('');
                            setCouponStatus(null);
                          }}
                          className="text-[11px] text-rose-300 hover:underline"
                        >
                          Remove ({appliedCoupon.code})
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={24}
                        value={couponInput}
                        onChange={(e) => setCouponInput(normalizeCouponCode(e.target.value))}
                        placeholder="e.g. ZENO25"
                        className="h-9 flex-1 rounded-lg border border-white/10 bg-[#0E1420] px-3 text-xs font-mono text-white placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        disabled={checkingCoupon}
                        onClick={() => void handleApplyCoupon()}
                        className="min-h-[36px] rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3.5 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 disabled:opacity-60"
                      >
                        {checkingCoupon ? 'Checking...' : 'Apply'}
                      </button>
                    </div>
                    {couponStatus && (
                      <div
                        className={`text-[11px] ${
                          couponStatus.ok ? 'text-[#00E5FF]' : 'text-rose-300'
                        }`}
                      >
                        {couponStatus.text}
                      </div>
                    )}
                  </div>
                  <div className="space-y-2.5">
                    <span className="block text-xs font-medium text-slate-400">
                      Available Payment Methods
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {enabledMethods.map((method) => (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => {
                            setPaymentMethod(method.id);
                            setModalError(null);
                          }}
                          className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                            paymentMethod === method.id
                              ? 'border-[#7C3AED] bg-[#7C3AED]/20 text-white'
                              : 'border-white/10 bg-[#090D16] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {method.icon}
                          <span className="truncate">{method.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Crypto Deposit Flow */}
                  {paymentMethod === 'crypto' && (
                    <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#090D16] p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        {(['USDT (TRC20)', 'BTC', 'ETH'] as CryptoAsset[]).map((asset) => (
                          <button
                            key={asset}
                            type="button"
                            onClick={() => setCryptoAsset(asset)}
                            className={`min-h-[34px] rounded-lg border px-3 text-xs font-medium transition-colors ${
                              cryptoAsset === asset
                                ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                                : 'border-white/10 bg-[#0E1420] text-slate-300'
                            }`}
                          >
                            {asset}
                          </button>
                        ))}
                      </div>

                      <div className="space-y-1">
                        <div className="text-[11px] text-slate-400">
                          Send <strong className="text-white">${activeAmount.toFixed(2)}</strong>{' '}
                          equivalent in {cryptoAsset} to:
                        </div>
                        <div className="flex items-center gap-2 min-w-0">
                          <code className="flex-1 min-w-0 truncate rounded-lg border border-white/10 bg-[#0E1420] px-3 py-2 text-xs font-mono text-[#00E5FF]">
                            {activeCryptoAddress || 'Wallet address not set by admin'}
                          </code>
                          <button
                            type="button"
                            onClick={handleCopyAddress}
                            className="flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0E1420] text-slate-300 hover:text-[#00E5FF]"
                            aria-label="Copy crypto address"
                          >
                            {copiedAddr ? (
                              <Check className="h-4 w-4 text-[#00E5FF]" />
                            ) : (
                              <Copy className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={txRef}
                        onChange={(e) => setTxRef(e.target.value)}
                        placeholder="Paste Transaction Hash / TXID (required)"
                        maxLength={160}
                        className="h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs font-mono text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
                      />

                      <input
                        type="text"
                        value={payerNote}
                        onChange={(e) => setPayerNote(e.target.value)}
                        placeholder="Optional note or sender wallet tag"
                        maxLength={300}
                        className="h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Manual Payment Flow */}
                  {paymentMethod === 'manual' && (
                    <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#090D16] p-4">
                      <div className="text-xs text-slate-300 leading-relaxed">
                        {paymentConfig.manualInstructions}
                      </div>

                      <input
                        type="text"
                        value={txRef}
                        onChange={(e) => setTxRef(e.target.value)}
                        placeholder="Transfer Reference / Receipt Number (required)"
                        maxLength={160}
                        className="h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs font-mono text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
                      />

                      <input
                        type="text"
                        value={payerNote}
                        onChange={(e) => setPayerNote(e.target.value)}
                        placeholder="Sender bank / account name (optional)"
                        maxLength={300}
                        className="h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Instant Card / Wallet Summary */}
                  {(paymentMethod === 'card' || paymentMethod === 'wallet') && (
                    <div className="rounded-xl border border-white/[0.08] bg-[#090D16] p-4 space-y-2 text-sm">
                      <div className="flex items-center justify-between text-slate-300">
                        <span>
                          ZenoPass Pro ({billingCycle === 'yearly' ? 'Annual' : 'Monthly'})
                        </span>
                        <span className="font-mono tabular-nums text-white">
                          ${activeAmount.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>Encrypted instant activation</span>
                        <span>{isSignedInVerified ? 'Syncs Across Devices' : 'Session Access'}</span>
                      </div>
                    </div>
                  )}
                </>
              )}

              {modalError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
                >
                  {modalError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setUpgradeModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                {enabledMethods.length > 0 && (
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleConfirmUpgrade}
                    className="min-h-[44px] flex-1 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-[#0A0E17] hover:brightness-110 disabled:opacity-70 transition-all"
                  >
                    {isProcessing
                      ? 'Submitting...'
                      : paymentMethod === 'crypto' || paymentMethod === 'manual'
                        ? `Submit ${paymentMethod === 'crypto' ? 'Crypto' : 'Manual'} Proof ($${activeAmount.toFixed(2)})`
                        : `Activate Pro ($${activeAmount.toFixed(2)}/${billingCycle === 'yearly' ? 'yr' : 'mo'})`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
