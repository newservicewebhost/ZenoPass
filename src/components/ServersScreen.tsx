import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Bitcoin,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  CreditCard,
  Gamepad2,
  Globe,
  LayoutGrid,
  List,
  Lock,
  Power,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Star,
  Tag,
  Tv,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { getTranslations } from '../data/i18n';
import { DEFAULT_PAYMENT_CONFIG } from '../data/mockVpnData';
import { lookupPromoCoupon, normalizeCouponCode, redeemPromoCouponUse } from '../services/vpnDataService';
import {
  AccountPlan,
  BillingCycle,
  ConnectionState,
  PaymentConfig,
  PaymentMethodType,
  PromoCouponRecord,
  RealIpInfo,
  ServerCategory,
  ServerContinent,
  SupportedLanguage,
  VpnServer,
} from '../types/vpn';
import { detectLocalContinentHint } from '../utils/geoRegion';
import { ActionMenu } from './ActionMenu';

interface ServersScreenProps {
  servers: VpnServer[];
  selectedServerId: string;
  favoriteIds: string[];
  currentPlan: AccountPlan;
  language: SupportedLanguage;
  realIpInfo?: RealIpInfo | null;
  isRefreshingPing: boolean;
  connectionState?: ConnectionState;
  activeAccessTier?: 'free' | 'pro';
  paymentConfig?: PaymentConfig;
  isSignedInVerified?: boolean;
  variant?: 'page' | 'drawer';
  onSelectServer: (server: VpnServer, accessTier?: 'free' | 'pro') => void;
  onToggleFavorite: (serverId: string) => void;
  onRefreshLatency: () => void;
  onRequireUpgrade: () => void;
  onDisconnect?: () => void;
  onActivateProPlan?: (targetServer: VpnServer) => Promise<void>;
  onSubmitPaymentRequest?: (params: {
    method: 'crypto' | 'manual';
    assetLabel: string;
    billingCycle: BillingCycle;
    amountUsd: number;
    transactionRef: string;
    note: string;
  }) => Promise<void>;
  onOpenAuth?: () => void;
  onCloseDrawer?: () => void;
}

type SortOption = 'ping' | 'load' | 'name';
type TierMode = 'all' | 'free' | 'pro';
type ContinentTab = 'all' | 'near' | ServerContinent | 'pinned';
type ViewStyle = 'cards' | 'list';
type CryptoAsset = 'USDT (TRC20)' | 'BTC' | 'ETH';

const PURPOSE_OPTIONS: Array<{ id: ServerCategory; label: string }> = [
  { id: 'all', label: 'All Purposes' },
  { id: 'fast', label: 'Fastest Speed' },
  { id: 'streaming', label: 'Movies & 4K TV' },
  { id: 'gaming', label: 'Low-Ping Gaming' },
  { id: 'multihop', label: 'Privacy Multi-Hop' },
];

const SEARCH_ALIASES: Record<string, string> = {
  usa: 'united states',
  america: 'united states',
  uk: 'united kingdom',
  britain: 'united kingdom',
  england: 'united kingdom',
  holland: 'netherlands',
  uae: 'uae dubai emirates',
  emirates: 'uae dubai',
  ksa: 'saudi arabia',
  korea: 'south korea',
  nz: 'new zealand',
  czech: 'czechia',
};

function getLatencyTone(pingMs: number): { textClass: string; label: string } {
  if (pingMs <= 45) return { textClass: 'text-[#00E5FF]', label: 'Ultra Fast' };
  if (pingMs <= 90) return { textClass: 'text-emerald-300', label: 'Smooth' };
  return { textClass: 'text-amber-300', label: 'Standard' };
}

function getLoadBarColor(loadPercent: number): string {
  if (loadPercent <= 30) return 'bg-[#00E5FF]';
  if (loadPercent <= 60) return 'bg-[#7C3AED]';
  return 'bg-amber-400';
}

function matchesSearch(server: VpnServer, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const expanded = SEARCH_ALIASES[q] ? `${q} ${SEARCH_ALIASES[q]}` : q;
  const hay = `${server.country} ${server.city} ${server.regionCode} ${server.continent || ''} ${server.tags.join(' ')}`.toLowerCase();
  return expanded.split(/\s+/).some((token) => token.length > 0 && hay.includes(token));
}

export const ServersScreen: React.FC<ServersScreenProps> = ({
  servers,
  selectedServerId,
  favoriteIds,
  currentPlan,
  language,
  realIpInfo,
  isRefreshingPing,
  connectionState = 'disconnected',
  activeAccessTier,
  paymentConfig = DEFAULT_PAYMENT_CONFIG,
  isSignedInVerified = false,
  variant = 'page',
  onSelectServer,
  onToggleFavorite,
  onRefreshLatency,
  onRequireUpgrade,
  onDisconnect,
  onActivateProPlan,
  onSubmitPaymentRequest,
  onOpenAuth,
  onCloseDrawer,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<ServerCategory>('all');
  const [tierMode, setTierMode] = useState<TierMode>('all');
  const [continentTab, setContinentTab] = useState<ContinentTab>('all');
  const [sortBy, setSortBy] = useState<SortOption>('ping');
  const [viewStyle, setViewStyle] = useState<ViewStyle>(variant === 'drawer' ? 'list' : 'cards');

  // In-page Easy Pro Activation Modal state
  const [proModalServer, setProModalServer] = useState<VpnServer | null>(null);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('yearly');
  const [payMethod, setPayMethod] = useState<PaymentMethodType>('card');
  const [cryptoAsset, setCryptoAsset] = useState<CryptoAsset>('USDT (TRC20)');
  const [txRef, setTxRef] = useState('');
  const [payerNote, setPayerNote] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<PromoCouponRecord | null>(null);
  const [couponFeedback, setCouponFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [activatingPro, setActivatingPro] = useState(false);
  const [modalFeedback, setModalFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedAddr, setCopiedAddr] = useState(false);

  const t = getTranslations(language);
  const recommendedContinent = useMemo(() => detectLocalContinentHint(realIpInfo), [realIpInfo]);
  const effectiveActiveTier: 'free' | 'pro' =
    activeAccessTier ?? (currentPlan === 'pro' ? 'pro' : 'free');
  const activeServer = useMemo(
    () => servers.find((s) => s.id === selectedServerId) ?? servers[0],
    [servers, selectedServerId]
  );

  const onlineCount = useMemo(
    () => servers.filter((s) => s.status === 'online').length,
    [servers]
  );

  const continentCounts = useMemo(() => {
    const counts: Record<ServerContinent, number> = {
      Americas: 0,
      Europe: 0,
      'Middle East & Africa': 0,
      'Asia-Pacific': 0,
    };
    for (const s of servers) {
      const c = s.continent || 'Europe';
      counts[c] = (counts[c] || 0) + 1;
    }
    return counts;
  }, [servers]);

  const filteredServers = useMemo(() => {
    return servers
      .filter((server) => {
        if (continentTab === 'pinned' && !favoriteIds.includes(server.id)) return false;
        if (continentTab === 'near' && (server.continent || 'Europe') !== recommendedContinent) {
          return false;
        }
        if (
          continentTab !== 'all' &&
          continentTab !== 'near' &&
          continentTab !== 'pinned' &&
          (server.continent || 'Europe') !== continentTab
        ) {
          return false;
        }
        if (
          activeCategory === 'multihop' &&
          !server.multiHopSupported &&
          !server.tags.includes('multihop')
        ) {
          return false;
        }
        if (
          activeCategory !== 'all' &&
          activeCategory !== 'multihop' &&
          !server.tags.includes(activeCategory)
        ) {
          return false;
        }
        return matchesSearch(server, searchQuery);
      })
      .sort((a, b) => {
        // Keep pinned countries slightly prioritized only if names/pings tie? Keep explicit user sort clean:
        if (sortBy === 'ping') return a.pingMs - b.pingMs;
        if (sortBy === 'load') return a.loadPercent - b.loadPercent;
        return a.country.localeCompare(b.country);
      });
  }, [servers, continentTab, recommendedContinent, favoriteIds, activeCategory, searchQuery, sortBy]);

  const handleQuickGoalPick = (goal: 'nearest' | 'streaming' | 'gaming' | 'multihop') => {
    const online = servers.filter((s) => s.status === 'online');
    let pool = online;
    if (goal === 'nearest') {
      const near = online.filter((s) => (s.continent || 'Europe') === recommendedContinent);
      if (near.length > 0) pool = near;
    } else if (goal === 'streaming') {
      const stream = online.filter((s) => s.tags.includes('streaming'));
      if (stream.length > 0) pool = stream;
    } else if (goal === 'gaming') {
      const game = online.filter((s) => s.tags.includes('gaming'));
      if (game.length > 0) pool = game;
    } else if (goal === 'multihop') {
      const mh = online.filter((s) => s.multiHopSupported || s.tags.includes('multihop'));
      if (mh.length > 0) pool = mh;
    }
    const best = [...pool].sort((a, b) => a.pingMs - b.pingMs)[0];
    if (best) {
      const desiredTier =
        tierMode === 'pro' && currentPlan === 'pro'
          ? 'pro'
          : tierMode === 'free'
            ? 'free'
            : currentPlan === 'pro'
              ? 'pro'
              : 'free';
      onSelectServer(best, desiredTier);
    }
  };

  const handleClickFreeActivate = (server: VpnServer) => {
    if (server.status === 'maintenance') return;
    onSelectServer(server, 'free');
  };

  const handleClickProActivate = (server: VpnServer) => {
    if (server.status === 'maintenance') return;
    if (currentPlan === 'pro') {
      onSelectServer(server, 'pro');
      return;
    }
    if (onActivateProPlan) {
      setProModalServer(server);
      setModalFeedback(null);
      setTxRef('');
      setPayerNote('');
      if (paymentConfig.cardEnabled) setPayMethod('card');
      else if (paymentConfig.walletEnabled) setPayMethod('wallet');
      else if (paymentConfig.cryptoEnabled) setPayMethod('crypto');
      else setPayMethod('manual');
    } else {
      onRequireUpgrade();
    }
  };

  const basePrice =
    billingCycle === 'yearly' ? paymentConfig.yearlyPriceUsd : paymentConfig.monthlyPriceUsd;
  const discountPercent = appliedCoupon ? appliedCoupon.discountPercent : 0;
  const finalPrice = Number((basePrice * (1 - discountPercent / 100)).toFixed(2));

  const activeCryptoAddress =
    cryptoAsset === 'BTC'
      ? paymentConfig.btcAddress
      : cryptoAsset === 'ETH'
        ? paymentConfig.ethAddress
        : paymentConfig.usdtTrc20Address;

  const handleApplyCoupon = async () => {
    const clean = normalizeCouponCode(couponInput);
    if (!clean) {
      setCouponFeedback({ ok: false, text: 'Enter a promo code first.' });
      return;
    }
    setCheckingCoupon(true);
    setCouponFeedback(null);
    const res = await lookupPromoCoupon(clean);
    setCheckingCoupon(false);
    if (!res.valid || !res.coupon) {
      setAppliedCoupon(null);
      setCouponFeedback({ ok: false, text: res.reason || 'Coupon is not valid.' });
      return;
    }
    setAppliedCoupon(res.coupon);
    setCouponFeedback({
      ok: true,
      text: `${res.coupon.code} applied: ${res.coupon.discountPercent}% off!`,
    });
  };

  const handleConfirmProActivation = async () => {
    if (!proModalServer || !onActivateProPlan) return;
    setModalFeedback(null);

    if (payMethod === 'card' || payMethod === 'wallet') {
      setActivatingPro(true);
      try {
        if (appliedCoupon) {
          await redeemPromoCouponUse(appliedCoupon).catch(() => {});
        }
        await onActivateProPlan(proModalServer);
        setProModalServer(null);
      } catch (err) {
        setModalFeedback({
          ok: false,
          text: err instanceof Error ? err.message : 'Unable to activate Pro right now.',
        });
      } finally {
        setActivatingPro(false);
      }
      return;
    }

    if (!isSignedInVerified) {
      onOpenAuth?.();
      return;
    }
    if (!txRef.trim() || txRef.trim().length < 3) {
      setModalFeedback({
        ok: false,
        text: 'Enter your payment reference or transaction ID first.',
      });
      return;
    }
    if (!onSubmitPaymentRequest) return;
    setActivatingPro(true);
    try {
      await onSubmitPaymentRequest({
        method: payMethod === 'crypto' ? 'crypto' : 'manual',
        assetLabel: payMethod === 'crypto' ? cryptoAsset : 'Bank / Manual',
        billingCycle,
        amountUsd: finalPrice,
        transactionRef: txRef.trim(),
        note: `${payerNote.trim()} (Requested country: ${proModalServer.country})`.trim(),
      });
      setModalFeedback({
        ok: true,
        text: `Payment reference submitted! You can connect to ${proModalServer.country} Free VPN right now while admin approves Pro.`,
      });
    } catch (err) {
      setModalFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to submit payment request.',
      });
    } finally {
      setActivatingPro(false);
    }
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setActiveCategory('all');
    setTierMode('all');
    setContinentTab('all');
  };

  const continentPills: Array<{ id: ContinentTab; label: string }> = [
    { id: 'all', label: `Worldwide (${servers.length})` },
    { id: 'near', label: `Near You` },
    { id: 'Americas', label: `Americas (${continentCounts.Americas})` },
    { id: 'Europe', label: `Europe (${continentCounts.Europe})` },
    { id: 'Middle East & Africa', label: `Middle East & Africa (${continentCounts['Middle East & Africa']})` },
    { id: 'Asia-Pacific', label: `Asia-Pacific (${continentCounts['Asia-Pacific']})` },
    { id: 'pinned', label: `Pinned (${favoriteIds.length})` },
  ];

  return (
    <div className={variant === 'drawer' ? 'flex h-full flex-col' : 'space-y-5'} dir={t.dir}>
      {/* Header Row */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 ${
          variant === 'drawer' ? 'border-b border-white/[0.08] px-4 sm:px-6 py-4' : ''
        }`}
      >
        <div className="min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            All {onlineCount} Countries · Free &amp; Pro VPN
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-400">
            Every country works in Free VPN right away · Paid Pro unlocks 10 Gbps speed &amp; 4K · Nearest:{' '}
            <span className="text-[#00E5FF] font-medium">{recommendedContinent}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleQuickGoalPick('nearest')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#00E5FF] px-3.5 py-2 text-xs font-semibold text-[#070B12] hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            <Compass className="h-3.5 w-3.5" />
            <span>Connect Fastest</span>
          </button>

          <button
            type="button"
            onClick={onRefreshLatency}
            disabled={isRefreshingPing}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#0E1420] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingPing ? 'animate-spin text-[#00E5FF]' : ''}`} />
            <span>{isRefreshingPing ? 'Testing...' : 'Refresh Ping'}</span>
          </button>

          {variant === 'drawer' && onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Close server drawer"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#0E1420] text-slate-300 hover:border-white/25 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Live Connected Banner (only visible when connecting or protected) */}
      {activeServer && connectionState !== 'disconnected' && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#00E5FF]/35 bg-[#0E1420] px-4 py-3 ${
            variant === 'drawer' ? 'mx-4 sm:mx-6 mt-3' : ''
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-2xl shrink-0" role="img" aria-label={activeServer.country}>
              {activeServer.flag}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">
                {connectionState === 'connecting' ? 'Activating' : 'Active'}: {activeServer.country} —{' '}
                {activeServer.city}
              </div>
              <div className="text-xs text-slate-400 font-mono tabular-nums truncate">
                {effectiveActiveTier === 'pro' ? 'Pro 10 Gbps' : 'Free VPN'}
                <span className="mx-1.5 text-slate-600" aria-hidden="true">
                  ·
                </span>
                {activeServer.pingMs} ms
                <span className="mx-1.5 text-slate-600" aria-hidden="true">
                  ·
                </span>
                IP {activeServer.maskedIp}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {effectiveActiveTier === 'free' && currentPlan !== 'pro' && (
              <button
                type="button"
                onClick={() => handleClickProActivate(activeServer)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 text-xs font-semibold text-white hover:bg-[#6D28D9] transition-colors whitespace-nowrap"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Boost to Pro</span>
              </button>
            )}
            {onDisconnect && (
              <button
                type="button"
                onClick={onDisconnect}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#090D16] px-3 text-xs font-medium text-slate-200 hover:border-rose-400/50 hover:text-rose-200 transition-colors whitespace-nowrap"
              >
                <Power className="h-3.5 w-3.5" />
                <span>Disconnect</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 1-Tap Quick-Pick Goal Strip (Full Page Only for Ultra-Easy Start) */}
      {variant === 'page' && (
        <section aria-label="One-tap quick country presets" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {(
            [
              {
                id: 'nearest' as const,
                title: 'Fastest Near Me',
                hint: `Best ping in ${recommendedContinent}`,
                icon: <Zap className="h-4 w-4 text-[#00E5FF]" />,
              },
              {
                id: 'streaming' as const,
                title: 'Movies & 4K TV',
                hint: 'Smooth HD & streaming countries',
                icon: <Tv className="h-4 w-4 text-[#00E5FF]" />,
              },
              {
                id: 'gaming' as const,
                title: 'Smooth Gaming',
                hint: 'Lowest jitter & response time',
                icon: <Gamepad2 className="h-4 w-4 text-[#A78BFA]" />,
              },
              {
                id: 'multihop' as const,
                title: 'Extra Privacy Hop',
                hint: 'Multi-Hop hardened countries',
                icon: <Shield className="h-4 w-4 text-[#A78BFA]" />,
              },
            ] as const
          ).map((goal) => (
            <button
              key={goal.id}
              type="button"
              onClick={() => handleQuickGoalPick(goal.id)}
              className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0E1420] px-4 py-3 text-left hover:border-[#00E5FF]/45 hover:bg-white/[0.03] transition-colors min-h-[60px]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#090D16]">
                {goal.icon}
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-white truncate">{goal.title}</div>
                <div className="text-[11px] text-slate-400 truncate">{goal.hint}</div>
              </div>
            </button>
          ))}
        </section>
      )}

      {/* Filters & Access Mode Controls */}
      <div
        className={`space-y-3 ${
          variant === 'drawer' ? 'border-b border-white/[0.08] px-4 sm:px-6 py-3.5' : ''
        }`}
      >
        {/* Access Mode Tabs + View / Sort Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div
            className="grid grid-cols-3 sm:inline-flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#0E1420] p-1"
            role="tablist"
            aria-label="VPN tier mode across all countries"
          >
            {(
              [
                { id: 'all', label: `All Modes (${servers.length})` },
                { id: 'free', label: `Free VPN (${servers.length})` },
                { id: 'pro', label: `Paid & Pro (${servers.length})` },
              ] as Array<{ id: TierMode; label: string }>
            ).map((tab) => {
              const active = tierMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTierMode(tab.id)}
                  className={`min-h-[38px] rounded-lg px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap truncate ${
                    active
                      ? tab.id === 'pro'
                        ? 'bg-[#7C3AED] text-white font-semibold'
                        : 'bg-[#00E5FF] text-[#070B12] font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={`purpose-${variant}`} className="sr-only">
              Purpose filter
            </label>
            <select
              id={`purpose-${variant}`}
              value={activeCategory}
              onChange={(e) => setActiveCategory(e.target.value as ServerCategory)}
              className="zeno-select h-10 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs font-medium text-slate-200 focus:border-[#00E5FF]/60 focus:outline-none"
            >
              {PURPOSE_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>

            <label htmlFor={`sort-${variant}`} className="sr-only">
              Sort countries
            </label>
            <select
              id={`sort-${variant}`}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="zeno-select h-10 rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs font-medium text-slate-200 focus:border-[#00E5FF]/60 focus:outline-none"
            >
              <option value="ping">Fastest First (Ping)</option>
              <option value="name">Country Name (A–Z)</option>
              <option value="load">Least Busy Load</option>
            </select>

            {variant === 'page' && (
              <div
                className="inline-flex items-center rounded-xl border border-white/10 bg-[#0E1420] p-1"
                role="group"
                aria-label="Layout view"
              >
                <button
                  type="button"
                  onClick={() => setViewStyle('cards')}
                  aria-label="Cards view"
                  aria-pressed={viewStyle === 'cards'}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                    viewStyle === 'cards' ? 'bg-[#00E5FF] text-[#070B12]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewStyle('list')}
                  aria-label="Compact list view"
                  aria-pressed={viewStyle === 'list'}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                    viewStyle === 'list' ? 'bg-[#00E5FF] text-[#070B12]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Type any country or city (e.g. USA, UK, Pakistan, Dubai, Japan, Brazil)..."
            aria-label="Search country or city"
            className="h-11 w-full rounded-xl border border-white/10 bg-[#0E1420] pl-10 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-[#00E5FF]/60 focus:outline-none focus:ring-1 focus:ring-[#00E5FF]/50"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear country search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Continent Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {continentPills.map((c) => {
            const active = continentTab === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setContinentTab(c.id)}
                className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                    : 'border-white/[0.08] bg-[#0E1420] text-slate-300 hover:border-white/20 hover:text-white'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results List / Grid */}
      <div className={variant === 'drawer' ? 'flex-1 overflow-y-auto px-4 sm:px-6 py-4' : ''}>
        {filteredServers.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E1420] flex flex-col items-center justify-center py-14 px-6 text-center">
            <Globe className="h-8 w-8 text-slate-500 mb-3" />
            <p className="text-base font-medium text-white">No countries matched that filter</p>
            <p className="mt-1 text-sm text-slate-400 max-w-sm">
              Reset filters to view all {servers.length} worldwide countries available in Free and Pro.
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-5 inline-flex min-h-[40px] items-center rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#070B12] hover:bg-cyan-300"
            >
              Show All {servers.length} Countries
            </button>
          </div>
        ) : viewStyle === 'cards' && variant === 'page' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredServers.map((server) => {
              const isSelected = server.id === selectedServerId;
              const isFav = favoriteIds.includes(server.id);
              const isMaint = server.status === 'maintenance';
              const isFreeActive = isSelected && effectiveActiveTier === 'free';
              const isProActive = isSelected && effectiveActiveTier === 'pro';
              const latency = getLatencyTone(server.pingMs);

              return (
                <article
                  key={server.id}
                  className={`flex flex-col justify-between gap-3.5 rounded-2xl border p-4 transition-colors ${
                    isSelected
                      ? 'border-[#00E5FF]/55 bg-[#00E5FF]/[0.06]'
                      : 'border-white/[0.08] bg-[#0E1420] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#090D16] text-2xl"
                        role="img"
                        aria-label={server.country}
                      >
                        {server.flag}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-semibold text-white truncate">
                          {server.country}
                        </h3>
                        <p className="text-xs text-slate-400 truncate">
                          {server.city} · <span className="font-mono">{server.regionCode}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(server.id)}
                        aria-label={isFav ? `Unpin ${server.country}` : `Pin ${server.country}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#090D16] text-slate-400 hover:text-[#00E5FF] transition-colors"
                      >
                        <Star className={`h-4 w-4 ${isFav ? 'fill-[#00E5FF] text-[#00E5FF]' : ''}`} />
                      </button>

                      <ActionMenu
                        ariaLabel={`Actions for ${server.country}`}
                        items={[
                          {
                            id: 'free-connect',
                            label: 'Activate Free VPN',
                            icon: <Power className="h-3.5 w-3.5" />,
                            onSelect: () => handleClickFreeActivate(server),
                          },
                          {
                            id: 'pro-connect',
                            label: currentPlan === 'pro' ? 'Activate Pro (10 Gbps)' : 'Unlock & Activate Pro',
                            icon: currentPlan === 'pro' ? <Zap className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />,
                            onSelect: () => handleClickProActivate(server),
                          },
                          {
                            id: 'copy-ip',
                            label: `Copy IP (${server.maskedIp})`,
                            icon: <Copy className="h-3.5 w-3.5" />,
                            onSelect: () => {
                              void navigator.clipboard?.writeText(server.maskedIp);
                            },
                          },
                        ]}
                      />
                    </div>
                  </div>

                  {/* Clean Zero-Pill Metadata Line & Load Bar */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                      <span className="truncate">
                        {server.continent || 'Europe'}
                        <span className="mx-1.5 text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="capitalize">{server.tags.slice(0, 2).join(', ')}</span>
                      </span>
                      <span className={`font-mono font-semibold tabular-nums ${latency.textClass}`}>
                        {isMaint ? 'Maintenance' : `${server.pingMs} ms`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full ${getLoadBarColor(server.loadPercent)}`}
                          style={{ width: `${server.loadPercent}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        {server.loadPercent}% load · {server.bandwidthGbps}G
                      </span>
                    </div>
                  </div>

                  {/* Instant 1-Tap Free & Pro Activation Controls */}
                  {tierMode === 'free' ? (
                    <button
                      type="button"
                      disabled={isMaint}
                      onClick={() => handleClickFreeActivate(server)}
                      className={`inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                        isFreeActive
                          ? 'bg-[#00E5FF] text-[#070B12]'
                          : 'border border-[#00E5FF]/45 bg-[#00E5FF]/12 text-[#00E5FF] hover:bg-[#00E5FF] hover:text-[#070B12]'
                      }`}
                    >
                      {isMaint ? (
                        <span>Maintenance</span>
                      ) : isFreeActive ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Free VPN Active</span>
                        </>
                      ) : (
                        <>
                          <Power className="h-3.5 w-3.5" />
                          <span>Activate Free VPN</span>
                        </>
                      )}
                    </button>
                  ) : tierMode === 'pro' ? (
                    <button
                      type="button"
                      disabled={isMaint}
                      onClick={() => handleClickProActivate(server)}
                      className={`inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                        isProActive
                          ? 'bg-[#7C3AED] text-white'
                          : 'border border-[#7C3AED]/55 bg-[#7C3AED]/20 text-[#E9D5FF] hover:bg-[#7C3AED] hover:text-white'
                      }`}
                    >
                      {isMaint ? (
                        <span>Maintenance</span>
                      ) : isProActive ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Pro 10G Active</span>
                        </>
                      ) : currentPlan === 'pro' ? (
                        <>
                          <Zap className="h-3.5 w-3.5" />
                          <span>Activate Pro 10 Gbps</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Unlock &amp; Activate Pro</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isMaint}
                        onClick={() => handleClickFreeActivate(server)}
                        className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                          isFreeActive
                            ? 'bg-[#00E5FF] text-[#070B12]'
                            : 'border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF] hover:bg-[#00E5FF] hover:text-[#070B12]'
                        }`}
                      >
                        {isFreeActive ? (
                          <>
                            <Check className="h-3.5 w-3.5 shrink-0" />
                            <span>Free Active</span>
                          </>
                        ) : (
                          <span>Activate Free</span>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isMaint}
                        onClick={() => handleClickProActivate(server)}
                        className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                          isProActive
                            ? 'bg-[#7C3AED] text-white'
                            : 'border border-[#7C3AED]/50 bg-[#7C3AED]/18 text-[#DDD6FE] hover:bg-[#7C3AED] hover:text-white'
                        }`}
                      >
                        {isProActive ? (
                          <>
                            <Check className="h-3.5 w-3.5 shrink-0" />
                            <span>Pro Active</span>
                          </>
                        ) : currentPlan === 'pro' ? (
                          <>
                            <Zap className="h-3.5 w-3.5 shrink-0" />
                            <span>Pro 10G</span>
                          </>
                        ) : (
                          <>
                            <Lock className="h-3 w-3 shrink-0" />
                            <span>Pro 10G</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          /* Compact List View (for List Toggle & Slide Drawer) */
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E1420] overflow-hidden">
            <ul className="divide-y divide-white/[0.06]">
              {filteredServers.map((server) => {
                const isSelected = server.id === selectedServerId;
                const isFav = favoriteIds.includes(server.id);
                const isMaint = server.status === 'maintenance';
                const isFreeActive = isSelected && effectiveActiveTier === 'free';
                const isProActive = isSelected && effectiveActiveTier === 'pro';
                const latency = getLatencyTone(server.pingMs);

                return (
                  <li
                    key={server.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 transition-colors ${
                      isSelected ? 'bg-[#00E5FF]/[0.06]' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#090D16] text-xl"
                        role="img"
                        aria-label={server.country}
                      >
                        {server.flag}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-white truncate">
                          {server.country} — {server.city}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400 truncate">
                          <span className="font-mono">{server.regionCode}</span>
                          <span className="mx-1.5 text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span>{server.continent || 'Europe'}</span>
                          <span className="mx-1.5 text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className={`font-mono font-semibold tabular-nums ${latency.textClass}`}>
                            {server.pingMs} ms
                          </span>
                          <span className="mx-1.5 text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono tabular-nums">{server.loadPercent}% load</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 justify-end">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(server.id)}
                        aria-label={isFav ? `Unpin ${server.country}` : `Pin ${server.country}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#090D16] text-slate-400 hover:text-[#00E5FF]"
                      >
                        <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-[#00E5FF] text-[#00E5FF]' : ''}`} />
                      </button>

                      {tierMode !== 'pro' && (
                        <button
                          type="button"
                          disabled={isMaint}
                          onClick={() => handleClickFreeActivate(server)}
                          className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                            isFreeActive
                              ? 'bg-[#00E5FF] text-[#070B12]'
                              : 'border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF] hover:bg-[#00E5FF] hover:text-[#070B12]'
                          }`}
                        >
                          {isFreeActive && <Check className="h-3.5 w-3.5" />}
                          <span>{isFreeActive ? 'Free Active' : 'Free'}</span>
                        </button>
                      )}

                      {tierMode !== 'free' && (
                        <button
                          type="button"
                          disabled={isMaint}
                          onClick={() => handleClickProActivate(server)}
                          className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                            isProActive
                              ? 'bg-[#7C3AED] text-white'
                              : 'border border-[#7C3AED]/50 bg-[#7C3AED]/18 text-[#DDD6FE] hover:bg-[#7C3AED] hover:text-white'
                          }`}
                        >
                          {isProActive ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : currentPlan !== 'pro' ? (
                            <Lock className="h-3 w-3" />
                          ) : (
                            <Zap className="h-3.5 w-3.5" />
                          )}
                          <span>{isProActive ? 'Pro Active' : 'Pro 10G'}</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* In-Page Instant Pro Activation Modal */}
      {proModalServer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Activate Pro for ${proModalServer.country}`}
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0E1420] p-5 sm:p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#090D16] text-2xl">
                  {proModalServer.flag}
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-base sm:text-lg font-bold text-white truncate">
                    Activate Pro · {proModalServer.country}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {proModalServer.city} · Unlocks 10 Gbps speed, 4K streaming &amp; Multi-Hop across all {servers.length} countries
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setProModalServer(null)}
                aria-label="Close activation modal"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Billing Cycle Switch */}
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/[0.08] bg-[#090D16] p-1">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`min-h-[40px] rounded-lg px-3 text-xs font-medium transition-colors ${
                  billingCycle === 'monthly'
                    ? 'bg-[#7C3AED] text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Monthly · ${paymentConfig.monthlyPriceUsd.toFixed(2)}/mo
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`min-h-[40px] rounded-lg px-3 text-xs font-medium transition-colors ${
                  billingCycle === 'yearly'
                    ? 'bg-[#00E5FF] text-[#070B12] font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Yearly · ${paymentConfig.yearlyPriceUsd.toFixed(0)}/yr (Save 42%)
              </button>
            </div>

            {/* Promo Coupon */}
            <div className="space-y-1.5">
              <label htmlFor="srv-promo-code" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <Tag className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span>Have a Promo Code? (Optional)</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="srv-promo-code"
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Enter promo code"
                  className="h-10 flex-1 rounded-xl border border-white/10 bg-[#090D16] px-3 text-xs font-mono uppercase text-white placeholder:text-slate-500"
                />
                <button
                  type="button"
                  disabled={checkingCoupon}
                  onClick={() => void handleApplyCoupon()}
                  className="min-h-[40px] rounded-xl border border-white/15 bg-[#090D16] px-4 text-xs font-semibold text-white hover:border-[#00E5FF]/50 disabled:opacity-60 whitespace-nowrap"
                >
                  {checkingCoupon ? 'Checking...' : 'Apply'}
                </button>
              </div>
              {couponFeedback && (
                <p className={`text-xs ${couponFeedback.ok ? 'text-[#00E5FF]' : 'text-rose-300'}`}>
                  {couponFeedback.text}
                </p>
              )}
            </div>

            {/* Payment Method Picker */}
            <div className="space-y-2.5">
              <div className="text-xs font-medium text-slate-300">Choose Easy Activation Method</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {paymentConfig.cardEnabled && (
                  <button
                    type="button"
                    onClick={() => setPayMethod('card')}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium transition-colors ${
                      payMethod === 'card'
                        ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'border-white/10 bg-[#090D16] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>Card</span>
                  </button>
                )}
                {paymentConfig.walletEnabled && (
                  <button
                    type="button"
                    onClick={() => setPayMethod('wallet')}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium transition-colors ${
                      payMethod === 'wallet'
                        ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'border-white/10 bg-[#090D16] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    <span>Wallet</span>
                  </button>
                )}
                {paymentConfig.cryptoEnabled && (
                  <button
                    type="button"
                    onClick={() => setPayMethod('crypto')}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium transition-colors ${
                      payMethod === 'crypto'
                        ? 'border-[#7C3AED] bg-[#7C3AED]/20 text-[#DDD6FE]'
                        : 'border-white/10 bg-[#090D16] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <Bitcoin className="h-3.5 w-3.5" />
                    <span>Crypto</span>
                  </button>
                )}
                {paymentConfig.manualEnabled && (
                  <button
                    type="button"
                    onClick={() => setPayMethod('manual')}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium transition-colors ${
                      payMethod === 'manual'
                        ? 'border-[#7C3AED] bg-[#7C3AED]/20 text-[#DDD6FE]'
                        : 'border-white/10 bg-[#090D16] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    <span>Bank / Transfer</span>
                  </button>
                )}
              </div>

              {(payMethod === 'crypto' || payMethod === 'manual') && (
                <div className="rounded-xl border border-white/[0.08] bg-[#090D16] p-3.5 space-y-3">
                  {payMethod === 'crypto' ? (
                    <>
                      <div className="flex gap-1.5">
                        {(['USDT (TRC20)', 'BTC', 'ETH'] as CryptoAsset[]).map((asset) => (
                          <button
                            key={asset}
                            type="button"
                            onClick={() => setCryptoAsset(asset)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                              cryptoAsset === asset
                                ? 'bg-[#7C3AED] text-white'
                                : 'bg-[#0E1420] text-slate-400 hover:text-white'
                            }`}
                          >
                            {asset}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0E1420] px-3 py-2">
                        <span className="font-mono text-[11px] text-slate-200 truncate">
                          {activeCryptoAddress}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(activeCryptoAddress);
                            setCopiedAddr(true);
                            setTimeout(() => setCopiedAddr(false), 1600);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-[#00E5FF] shrink-0"
                        >
                          {copiedAddr ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          <span>{copiedAddr ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-300 leading-relaxed">{paymentConfig.manualInstructions}</p>
                  )}

                  <input
                    type="text"
                    value={txRef}
                    onChange={(e) => setTxRef(e.target.value)}
                    placeholder="Enter transaction hash / transfer reference"
                    className="h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white placeholder:text-slate-500"
                  />
                  <input
                    type="text"
                    value={payerNote}
                    onChange={(e) => setPayerNote(e.target.value)}
                    placeholder="Optional note for quick admin approval"
                    className="h-10 w-full rounded-xl border border-white/10 bg-[#0E1420] px-3 text-xs text-white placeholder:text-slate-500"
                  />
                </div>
              )}
            </div>

            {modalFeedback && (
              <div
                className={`rounded-xl border p-3 text-xs ${
                  modalFeedback.ok
                    ? 'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                }`}
              >
                {modalFeedback.text}
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={activatingPro}
                onClick={() => void handleConfirmProActivation()}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7C3AED] px-4 text-sm font-semibold text-[#070B12] hover:brightness-110 disabled:opacity-60 transition-all"
              >
                <Zap className="h-4 w-4" />
                <span>
                  {activatingPro
                    ? 'Activating...'
                    : payMethod === 'card' || payMethod === 'wallet'
                      ? `Activate Pro ($${finalPrice.toFixed(2)}) & Connect ${proModalServer.country}`
                      : `Submit Pro Payment ($${finalPrice.toFixed(2)})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const srv = proModalServer;
                  setProModalServer(null);
                  onSelectServer(srv, 'free');
                }}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#090D16] px-4 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/45 hover:text-[#00E5FF] transition-colors"
              >
                <Power className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span>Use {proModalServer.country} Free VPN ($0) Right Now</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
